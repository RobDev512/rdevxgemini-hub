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
  let lastStep3dAt = 0;
  let lastBump3dAt = 0;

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
    step3d(terrainVal, progressRatio) {
      const now = performance.now();
      if (now - lastStep3dAt < 95) return;
      lastStep3dAt = now;
      const r = Math.max(0, Math.min(1, Number(progressRatio) || 0));
      if (terrainVal === 4) {
        // Swamp: deep resonant thud
        tone(125, 0.11, 'sine', 0.045, 0, 82);
        tone(190, 0.08, 'triangle', 0.015, 0.02, 130);
      } else if (terrainVal === 2) {
        // Mud: low descending pulse
        tone(175, 0.09, 'triangle', 0.038, 0, 118);
      } else if (terrainVal === 3) {
        // Sand: warm soft triangle
        tone(280 + r * 90, 0.06, 'triangle', 0.026, 0, 230);
      } else {
        // Free path: subtle crystalline step scaled by progress
        const idx = Math.min(PENTATONIC.length - 1, Math.floor(r * PENTATONIC.length));
        tone(PENTATONIC[idx] * 0.5, 0.055, 'sine', 0.022, 0);
      }
    },
    orb3d(collectedIdx, total) {
      const ratio = total > 1 ? Math.max(0, Math.min(1, (collectedIdx - 1) / (total - 1))) : 0.5;
      const base = 523.25 + ratio * 380;
      tone(base, 0.11, 'sine', 0.05, 0, base * 1.15);
      tone(base * 1.5, 0.14, 'triangle', 0.035, 0.045, base * 1.65);
    },
    goal3d() {
      tone(523.25, 0.16, 'triangle', 0.065, 0);
      tone(659.25, 0.18, 'triangle', 0.06, 0.06);
      tone(783.99, 0.22, 'sine', 0.065, 0.12);
      tone(1046.5, 0.36, 'sine', 0.07, 0.18);
      tone(1318.5, 0.42, 'sine', 0.045, 0.24);
    },
    whoosh3d() {
      tone(220, 0.11, 'sine', 0.03, 0, 460);
    },
    bump3d() {
      const now = performance.now();
      if (now - lastBump3dAt < 180) return;
      lastBump3dAt = now;
      tone(110, 0.08, 'square', 0.025, 0, 65);
    },
    jump3d() {
      tone(240, 0.11, 'triangle', 0.045, 0, 480);
      tone(320, 0.09, 'sine', 0.025, 0.02, 560);
    },
    land3d() {
      tone(140, 0.07, 'triangle', 0.036, 0, 85);
    },
  };
})();
