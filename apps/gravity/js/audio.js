/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · AUDIO PROCEDURAL (window.GRAVITY_AUDIO)
 * - Web Audio API sin archivos externos
 * =========================================================================
 */
window.GRAVITY_AUDIO = (function () {
  'use strict';

  let ctx = null;
  let enabled = true;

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

  function unlock() {
    ensureCtx();
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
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
    tone(520, 420, 0.055, 'triangle', 0.05);
  }

  function launch(mass) {
    const m = Math.max(1, mass || 10);
    const startFreq = Math.max(110, 440 - Math.log10(m + 1) * 85);
    tone(startFreq, startFreq * 1.35, 0.14, 'sine', 0.065);
  }

  function merge(mass) {
    const m = Math.max(2, mass || 20);
    const base = Math.max(55, 190 - Math.log10(m + 1) * 32);
    tone(base, base * 0.42, 0.34, 'triangle', 0.12);
    setTimeout(() => {
      tone(base * 2.5, base * 3.1, 0.24, 'sine', 0.045);
    }, 25);
  }

  function preset() {
    tone(330, 440, 0.09, 'sine', 0.05);
    setTimeout(() => tone(495, 660, 0.14, 'sine', 0.05), 60);
  }

  function deleteBody() {
    tone(260, 110, 0.12, 'sawtooth', 0.04);
  }

  return {
    unlock,
    setEnabled,
    click,
    launch,
    merge,
    preset,
    deleteBody,
  };
})();
