/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · AUDIO Y MÚSICA ESPACIAL CINEMÁTICA (window.GRAVITY_AUDIO)
 * - 4 capas generativas en Web Audio API sin archivos externos:
 *   1. Sub-bajo cálido  2. Pad de cuerdas brillante (sawtooth+triangle detuned)
 *   3. Arpegio cósmico con delay estéreo  4. Destellos melódicos etéreos
 * - Reverb espacial estéreo (3.6 s) + filtro sweeping luminoso
 * =========================================================================
 */
window.GRAVITY_AUDIO = (function () {
  'use strict';

  let ctx = null;
  let enabled = true;
  let ambientEnabled = true;
  let ambientVolume = 0.7; // 0..1

  let ambientMaster = null;
  let ambientFilter = null;
  let ambientOscs = [];
  let chordTimer = null;
  let arpTimer = null;
  let swellTimer = null;
  let chordIdx = 0;
  let arpStep = 0;

  // Uplifting cinematic space progression: Cmaj9 -> Am9 -> Fmaj9 -> G6/D
  const CHORDS = [
    { bass: 65.41, pad: [130.81, 196.0, 246.94, 293.66], arp: [261.63, 329.63, 392.0, 493.88, 587.33, 392.0], swell: 659.25 },
    { bass: 55.00, pad: [110.00, 164.81, 196.0, 246.94], arp: [220.00, 261.63, 329.63, 392.0, 493.88, 329.63], swell: 587.33 },
    { bass: 43.65, pad: [174.61, 220.00, 261.63, 329.63], arp: [261.63, 329.63, 392.0, 440.0, 523.25, 392.0], swell: 659.25 },
    { bass: 49.00, pad: [146.83, 196.00, 246.94, 293.66], arp: [293.66, 329.63, 392.0, 493.88, 587.33, 493.88], swell: 783.99 },
  ];

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function createSpaceReverb(ac, duration) {
    const dur = duration || 3.6;
    const rate = ac.sampleRate;
    const len = Math.floor(rate * dur);
    const impulse = ac.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.1) * Math.min(1, t * 28);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    const convolver = ac.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  function targetGain() {
    return Math.max(0.0001, Math.min(0.5, ambientVolume * 0.44));
  }

  function startAmbient() {
    if (!enabled || !ambientEnabled) return;
    const ac = ensureCtx();
    if (!ac || ambientMaster) return;

    const now = ac.currentTime;

    ambientMaster = ac.createGain();
    ambientMaster.gain.setValueAtTime(0.0001, now);
    ambientMaster.gain.linearRampToValueAtTime(targetGain(), now + 1.6);

    // Bright sweeping low-pass filter (1400–2900 Hz) so strings shimmer warmly
    ambientFilter = ac.createBiquadFilter();
    ambientFilter.type = 'lowpass';
    ambientFilter.frequency.setValueAtTime(2150, now);
    ambientFilter.Q.setValueAtTime(0.7, now);

    const reverb = createSpaceReverb(ac, 3.6);
    const wetGain = ac.createGain();
    wetGain.gain.setValueAtTime(0.58, now);
    const dryGain = ac.createGain();
    dryGain.gain.setValueAtTime(0.52, now);

    // 360ms cosmic feedback delay bus for arpeggio & swells
    const delay = ac.createDelay(1.0);
    delay.delayTime.setValueAtTime(0.36, now);
    const delayFb = ac.createGain();
    delayFb.gain.setValueAtTime(0.38, now);
    const delayFilter = ac.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(2400, now);
    const delayWet = ac.createGain();
    delayWet.gain.setValueAtTime(0.46, now);

    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayWet);
    delayWet.connect(reverb);
    delayWet.connect(ambientMaster);

    ambientFilter.connect(dryGain);
    dryGain.connect(ambientMaster);
    ambientFilter.connect(reverb);
    reverb.connect(wetGain);
    wetGain.connect(ambientMaster);
    ambientMaster.connect(ac.destination);

    // Slow filter breathing LFO (1400 Hz <-> 2900 Hz)
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.08, now);
    lfoGain.gain.setValueAtTime(750, now);
    lfo.connect(lfoGain);
    lfoGain.connect(ambientFilter.frequency);
    lfo.start();
    ambientOscs.push({ osc: lfo, gain: lfoGain });

    const chord = CHORDS[chordIdx % CHORDS.length];

    // Layer 1: Warm sub-bass sine
    const subOsc = ac.createOscillator();
    const subGain = ac.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(chord.bass, now);
    subGain.gain.setValueAtTime(0.3, now);
    subOsc.connect(subGain);
    subGain.connect(ambientMaster);
    subOsc.start();
    ambientOscs.push({ osc: subOsc, gain: subGain, role: 'bass' });

    // Layer 2: Lush chorused string pad (paired detuned sawtooth + triangle ±9 cents)
    chord.pad.forEach((freq, i) => {
      const oscSaw = ac.createOscillator();
      const oscTri = ac.createOscillator();
      const gSaw = ac.createGain();
      const gTri = ac.createGain();
      oscSaw.type = 'sawtooth';
      oscTri.type = 'triangle';
      oscSaw.frequency.setValueAtTime(freq, now);
      oscTri.frequency.setValueAtTime(freq, now);
      oscSaw.detune.setValueAtTime(-9 + (i % 2) * 2, now);
      oscTri.detune.setValueAtTime(9 - (i % 2) * 2, now);
      gSaw.gain.setValueAtTime(0.052, now);
      gTri.gain.setValueAtTime(0.085, now);
      oscSaw.connect(gSaw);
      oscTri.connect(gTri);
      gSaw.connect(ambientFilter);
      gTri.connect(ambientFilter);
      oscSaw.start();
      oscTri.start();
      ambientOscs.push({ osc: oscSaw, gain: gSaw, padIdx: i });
      ambientOscs.push({ osc: oscTri, gain: gTri, padIdx: i });
    });

    // Smooth chord morph every 9.6s
    chordTimer = setInterval(() => {
      if (!ctx || !ambientMaster) return;
      chordIdx = (chordIdx + 1) % CHORDS.length;
      const next = CHORDS[chordIdx];
      const t = ctx.currentTime;
      ambientOscs.forEach((v) => {
        if (v.role === 'bass') {
          v.osc.frequency.exponentialRampToValueAtTime(next.bass, t + 3.2);
        } else if (typeof v.padIdx === 'number' && next.pad[v.padIdx]) {
          v.osc.frequency.exponentialRampToValueAtTime(next.pad[v.padIdx], t + 3.6);
        }
      });
    }, 9600);

    // Layer 3: Hypnotic cosmic arpeggio pulse (~420ms) into stereo delay + reverb
    const playArpNote = () => {
      if (!ctx || !ambientMaster || !enabled || !ambientEnabled) return;
      const cur = CHORDS[chordIdx % CHORDS.length];
      const freq = cur.arp[arpStep % cur.arp.length];
      arpStep = (arpStep + 1) % cur.arp.length;
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.078, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(g);
      g.connect(delay);
      g.connect(ambientFilter);
      osc.start(t);
      osc.stop(t + 1.05);
    };
    playArpNote();
    arpTimer = setInterval(playArpNote, 420);

    // Layer 4: Soaring ethereal melodic swells every ~5.5s
    const playSwell = () => {
      if (!ctx || !ambientMaster || !enabled || !ambientEnabled) return;
      const cur = CHORDS[chordIdx % CHORDS.length];
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const oscOct = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      oscOct.type = 'triangle';
      osc.frequency.setValueAtTime(cur.swell, t);
      oscOct.frequency.setValueAtTime(cur.swell * 0.5, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.072, t + 1.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.4);
      osc.connect(g);
      oscOct.connect(g);
      g.connect(delay);
      g.connect(reverb);
      osc.start(t);
      oscOct.start(t);
      osc.stop(t + 4.6);
      oscOct.stop(t + 4.6);
    };
    setTimeout(playSwell, 900);
    swellTimer = setInterval(playSwell, 5500);
  }

  function stopAmbient() {
    if (chordTimer) { clearInterval(chordTimer); chordTimer = null; }
    if (arpTimer) { clearInterval(arpTimer); arpTimer = null; }
    if (swellTimer) { clearInterval(swellTimer); swellTimer = null; }
    const master = ambientMaster;
    const oscs = ambientOscs;
    ambientMaster = null;
    ambientFilter = null;
    ambientOscs = [];
    if (master && ctx) {
      const now = ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      } catch (_) {}
      setTimeout(() => {
        oscs.forEach((v) => { try { v.osc.stop(); } catch (_) {} });
        try { master.disconnect(); } catch (_) {}
      }, 550);
    }
  }

  function unlock() {
    ensureCtx();
    if (enabled && ambientEnabled) startAmbient();
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (!enabled) stopAmbient();
    else if (ambientEnabled && ctx && ctx.state === 'running') startAmbient();
  }

  function setAmbient(flag) {
    ambientEnabled = Boolean(flag);
    if (!ambientEnabled) stopAmbient();
    else if (enabled && ctx) startAmbient();
  }

  function isAmbient() {
    return ambientEnabled;
  }

  function setAmbientVolume(v) {
    const num = Math.max(0, Math.min(1, Number(v)));
    ambientVolume = Number.isFinite(num) ? num : 0.7;
    if (ambientMaster && ctx) {
      const now = ctx.currentTime;
      try {
        ambientMaster.gain.cancelScheduledValues(now);
        ambientMaster.gain.setTargetAtTime(targetGain(), now, 0.08);
      } catch (_) {}
    }
  }

  function getAmbientVolume() {
    return ambientVolume;
  }

  function tone(freq, endFreq, dur, type, vol) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol || 0.08, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function click() {
    tone(520, 420, 0.055, 'triangle', 0.045);
  }

  function launch(mass) {
    const m = Math.max(1, mass || 10);
    const startFreq = Math.max(120, 440 - Math.log10(m + 1) * 80);
    tone(startFreq, startFreq * 1.32, 0.14, 'sine', 0.055);
  }

  function merge(mass) {
    const m = Math.max(2, mass || 20);
    const base = Math.max(65, 200 - Math.log10(m + 1) * 32);
    tone(base, base * 0.48, 0.34, 'triangle', 0.1);
    setTimeout(() => tone(base * 2.5, base * 3.0, 0.24, 'sine', 0.045), 25);
  }

  function preset() {
    tone(392, 494, 0.1, 'sine', 0.045);
    setTimeout(() => tone(587, 784, 0.15, 'sine', 0.045), 60);
  }

  function deleteBody() {
    tone(260, 130, 0.12, 'triangle', 0.038);
  }

  return {
    unlock,
    setEnabled,
    setAmbient,
    isAmbient,
    setAmbientVolume,
    getAmbientVolume,
    click,
    launch,
    merge,
    preset,
    deleteBody,
  };
})();
