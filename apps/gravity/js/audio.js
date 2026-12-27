/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · AUDIO Y MÚSICA ESPACIAL (window.GRAVITY_AUDIO)
 * - Web Audio API procedural sin archivos externos
 * - Pad cósmico luminoso (acordes Maj9 / Add9) + reverb estéreo procedural
 * - Destellos cristalinos suaves y control de volumen independiente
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
  let shimmerTimer = null;
  let chordIdx = 0;

  // Lush, uplifting cosmic Major9 / Add9 progression (warm, dreamy, zero scary low drones)
  const CHORDS = [
    [130.81, 196.0, 246.94, 293.66, 392.0], // Cmaj9
    [110.0,  164.81, 196.0, 246.94, 329.63], // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [146.83, 196.0, 246.94, 293.66, 392.0], // G/D airy
  ];
  const SHIMMER_NOTES = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99];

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
    const dur = duration || 3.0;
    const rate = ac.sampleRate;
    const len = Math.floor(rate * dur);
    const impulse = ac.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        const env = Math.pow(1 - i / len, 2.35);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    const convolver = ac.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  function targetGain() {
    return Math.max(0.0001, Math.min(0.45, ambientVolume * 0.42));
  }

  function startAmbient() {
    if (!enabled || !ambientEnabled) return;
    const ac = ensureCtx();
    if (!ac || ambientMaster) return;

    ambientMaster = ac.createGain();
    ambientMaster.gain.setValueAtTime(0.0001, ac.currentTime);
    ambientMaster.gain.linearRampToValueAtTime(targetGain(), ac.currentTime + 1.8);

    ambientFilter = ac.createBiquadFilter();
    ambientFilter.type = 'lowpass';
    ambientFilter.frequency.setValueAtTime(1250, ac.currentTime);
    ambientFilter.Q.setValueAtTime(0.65, ac.currentTime);

    const reverb = createSpaceReverb(ac, 3.0);
    const wetGain = ac.createGain();
    wetGain.gain.setValueAtTime(0.55, ac.currentTime);
    const dryGain = ac.createGain();
    dryGain.gain.setValueAtTime(0.55, ac.currentTime);

    ambientFilter.connect(dryGain);
    dryGain.connect(ambientMaster);
    ambientFilter.connect(reverb);
    reverb.connect(wetGain);
    wetGain.connect(ambientMaster);
    ambientMaster.connect(ac.destination);

    // Slow airy filter breathing
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.06, ac.currentTime);
    lfoGain.gain.setValueAtTime(320, ac.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(ambientFilter.frequency);
    lfo.start();
    ambientOscs.push({ osc: lfo, gain: lfoGain });

    // 5 warm silky pad voices
    const baseChord = CHORDS[chordIdx % CHORDS.length];
    baseChord.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'sine' : (i % 2 === 0 ? 'triangle' : 'sine');
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      osc.detune.setValueAtTime((i % 2 === 0 ? -4 : 4), ac.currentTime);
      g.gain.setValueAtTime(i === 0 ? 0.24 : 0.12, ac.currentTime);
      osc.connect(g);
      g.connect(ambientFilter);
      osc.start();
      ambientOscs.push({ osc, gain: g, voiceIdx: i });
    });

    // Gentle chord progression every 10s
    chordTimer = setInterval(() => {
      if (!ctx || !ambientMaster) return;
      chordIdx = (chordIdx + 1) % CHORDS.length;
      const chord = CHORDS[chordIdx];
      const now = ctx.currentTime;
      ambientOscs.forEach((v) => {
        if (typeof v.voiceIdx === 'number' && chord[v.voiceIdx]) {
          v.osc.frequency.exponentialRampToValueAtTime(chord[v.voiceIdx], now + 4.5);
        }
      });
    }, 10000);

    // Soft shimmering celestial swells
    const triggerShimmer = () => {
      if (!ctx || !ambientMaster || !ambientFilter || !enabled || !ambientEnabled) return;
      const freq = SHIMMER_NOTES[Math.floor(Math.random() * SHIMMER_NOTES.length)];
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.095, now + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 4.0);
      osc.connect(g);
      g.connect(ambientFilter);
      osc.start(now);
      osc.stop(now + 4.2);
    };
    setTimeout(triggerShimmer, 450);
    shimmerTimer = setInterval(() => {
      if (Math.random() > 0.22) triggerShimmer();
    }, 3600);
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
