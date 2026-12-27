/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS · AUDIO PROCEDURAL (Web Audio API)
 * =========================================================================
 */
window.PATH_AUDIO = (function () {
  'use strict';

  const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
  let ctx = null;
  let enabled = true;
  let lastStepAt = 0;
  let lastWallAt = 0;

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

  function unlock() {
    ensureCtx();
  }

  function tone(freq, duration, type, volume, delay, endFreq) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume || 0.05, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  return {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    isEnabled() {
      return enabled;
    },
    unlock,
    click() {
      tone(520, 0.045, 'triangle', 0.04, 0, 620);
    },
    wall() {
      const now = performance.now();
      if (now - lastWallAt < 35) return;
      lastWallAt = now;
      tone(190 + Math.random() * 45, 0.035, 'square', 0.015, 0, 120);
    },
    step(proximityRatio) {
      const now = performance.now();
      if (now - lastStepAt < 48) return;
      lastStepAt = now;
      const r = Math.max(0, Math.min(1, Number(proximityRatio) || 0));
      const idx = Math.min(PENTATONIC.length - 1, Math.floor(r * PENTATONIC.length));
      tone(PENTATONIC[idx], 0.075, 'sine', 0.03, 0);
    },
    maze() {
      tone(220, 0.14, 'triangle', 0.045, 0, 520);
      tone(330, 0.14, 'sine', 0.03, 0.05, 660);
    },
    found() {
      tone(523.25, 0.16, 'triangle', 0.06, 0);
      tone(659.25, 0.18, 'triangle', 0.06, 0.07);
      tone(783.99, 0.22, 'sine', 0.065, 0.14);
      tone(1046.5, 0.34, 'sine', 0.055, 0.21);
    },
    noPath() {
      tone(280, 0.18, 'sawtooth', 0.035, 0, 190);
      tone(200, 0.28, 'sawtooth', 0.035, 0.14, 110);
    },
  };
})();
