/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS · AUDIO PROCEDURAL (Web Audio API)
 * =========================================================================
 */
window.LOGIC_AUDIO = (function () {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (_) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, delay, endFreq) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.05, t0 + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    setEnabled(v) { enabled = Boolean(v); },
    isEnabled() { return enabled; },
    unlock() { ensureCtx(); },
    click() { tone(540, 0.04, 'triangle', 0.04, 0, 620); },
    toggle(isOn) {
      if (isOn) tone(520, 0.06, 'triangle', 0.06, 0, 760);
      else tone(380, 0.06, 'triangle', 0.055, 0, 220);
    },
    connect() {
      tone(440, 0.055, 'sine', 0.045, 0);
      tone(660, 0.08, 'sine', 0.05, 0.045);
    },
    disconnect() {
      tone(300, 0.09, 'triangle', 0.045, 0, 150);
    },
    place() {
      tone(420, 0.055, 'sine', 0.045, 0, 560);
    },
    preset() {
      tone(392, 0.09, 'triangle', 0.05, 0);
      tone(493.88, 0.09, 'triangle', 0.05, 0.055);
      tone(587.33, 0.14, 'sine', 0.055, 0.11);
    },
    chip() {
      tone(392, 0.08, 'triangle', 0.05, 0);
      tone(523.25, 0.09, 'triangle', 0.055, 0.055);
      tone(783.99, 0.16, 'sine', 0.06, 0.11);
    },
    buzzer() {
      tone(880, 0.11, 'square', 0.032, 0, 860);
    },
  };
})();
