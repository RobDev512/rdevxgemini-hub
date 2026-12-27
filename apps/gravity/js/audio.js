/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · AUDIO Y MÚSICA ESPACIAL (window.GRAVITY_AUDIO)
 * - Web Audio API procedural sin archivos externos
 * - Efectos de lanzamiento/fusión + pad ambiental espacial generativo
 * =========================================================================
 */
window.GRAVITY_AUDIO = (function () {
  'use strict';

  let ctx = null;
  let enabled = true;
  let ambientEnabled = true;

  // Ambient synthesizer nodes
  let ambientMaster = null;
  let ambientFilter = null;
  let ambientOscs = [];
  let chordTimer = null;
  let shimmerTimer = null;
  let chordIdx = 0;

  const CHORDS = [
    [73.42, 110.0, 146.83, 185.0],   // Dmaj (D2 A2 D3 F#3)
    [65.41, 98.0, 130.81, 164.81],   // Cmaj (C2 G2 C3 E3)
    [58.27, 87.31, 116.54, 174.61],  // Bb   (Bb1 F2 Bb2 F3)
    [61.74, 92.5, 138.59, 164.81],   // Bm/sus
  ];
  const SHIMMER_NOTES = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];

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

  function startAmbient() {
    if (!enabled || !ambientEnabled) return;
    const ac = ensureCtx();
    if (!ac || ambientMaster) return;

    ambientMaster = ac.createGain();
    ambientMaster.gain.setValueAtTime(0.0001, ac.currentTime);
    ambientMaster.gain.linearRampToValueAtTime(0.28, ac.currentTime + 1.4);

    ambientFilter = ac.createBiquadFilter();
    ambientFilter.type = 'lowpass';
    ambientFilter.frequency.setValueAtTime(820, ac.currentTime);
    ambientFilter.Q.setValueAtTime(1.15, ac.currentTime);

    ambientFilter.connect(ambientMaster);
    ambientMaster.connect(ac.destination);

    // Gentle LFO breathing on the low-pass cutoff
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.09, ac.currentTime);
    lfoGain.gain.setValueAtTime(260, ac.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(ambientFilter.frequency);
    lfo.start();
    ambientOscs.push({ osc: lfo, gain: lfoGain });

    // 4 evolving pad voices
    const baseChord = CHORDS[chordIdx % CHORDS.length];
    baseChord.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      osc.detune.setValueAtTime((i % 2 === 0 ? -5.5 : 5.5), ac.currentTime);
      g.gain.setValueAtTime(i < 2 ? 0.38 : 0.18, ac.currentTime);
      osc.connect(g);
      g.connect(ambientFilter);
      osc.start();
      ambientOscs.push({ osc, gain: g, voiceIdx: i });
    });

    // Immediate welcoming crystalline shimmer
    const welcome = ac.createOscillator();
    const wGain = ac.createGain();
    welcome.type = 'sine';
    welcome.frequency.setValueAtTime(587.33, ac.currentTime);
    wGain.gain.setValueAtTime(0.0001, ac.currentTime);
    wGain.gain.linearRampToValueAtTime(0.075, ac.currentTime + 0.15);
    wGain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 2.2);
    welcome.connect(wGain);
    wGain.connect(ambientMaster);
    welcome.start();
    welcome.stop(ac.currentTime + 2.4);

    // Slowly morph chords every 9 seconds
    chordTimer = setInterval(() => {
      if (!ctx || !ambientMaster) return;
      chordIdx = (chordIdx + 1) % CHORDS.length;
      const chord = CHORDS[chordIdx];
      const now = ctx.currentTime;
      ambientOscs.forEach((v) => {
        if (typeof v.voiceIdx === 'number' && chord[v.voiceIdx]) {
          v.osc.frequency.exponentialRampToValueAtTime(chord[v.voiceIdx], now + 3.8);
        }
      });
    }, 9000);

    // Delicate crystalline star shimmer every 4–7 seconds
    shimmerTimer = setInterval(() => {
      if (!ctx || !ambientMaster || !enabled || !ambientEnabled) return;
      if (Math.random() < 0.35) return;
      const freq = SHIMMER_NOTES[Math.floor(Math.random() * SHIMMER_NOTES.length)];
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.32);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      osc.connect(g);
      g.connect(ambientMaster);
      osc.start(now);
      osc.stop(now + 3.4);
    }, 4800);
  }

  function stopAmbient() {
    if (chordTimer) { clearInterval(chordTimer); chordTimer = null; }
    if (shimmerTimer) { clearInterval(shimmerTimer); shimmerTimer = null; }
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
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      } catch (_) {}
      setTimeout(() => {
        oscs.forEach((v) => { try { v.osc.stop(); } catch (_) {} });
        try { master.disconnect(); } catch (_) {}
      }, 650);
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
    const startFreq = Math.max(110, 440 - Math.log10(m + 1) * 85);
    tone(startFreq, startFreq * 1.35, 0.14, 'sine', 0.06);
  }

  function merge(mass) {
    const m = Math.max(2, mass || 20);
    const base = Math.max(55, 190 - Math.log10(m + 1) * 32);
    tone(base, base * 0.42, 0.34, 'triangle', 0.11);
    setTimeout(() => tone(base * 2.5, base * 3.1, 0.24, 'sine', 0.042), 25);
  }

  function preset() {
    tone(330, 440, 0.09, 'sine', 0.045);
    setTimeout(() => tone(495, 660, 0.14, 'sine', 0.045), 60);
  }

  function deleteBody() {
    tone(260, 110, 0.12, 'sawtooth', 0.038);
  }

  return {
    unlock,
    setEnabled,
    setAmbient,
    isAmbient,
    click,
    launch,
    merge,
    preset,
    deleteBody,
  };
})();
