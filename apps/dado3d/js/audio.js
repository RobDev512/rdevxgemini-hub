/**
 * =========================================================================
 * DADO 3D & RETOS v1.5 · AUDIO PROCEDURAL WEB AUDIO (window.DADO_AUDIO)
 * - Sacudida de dados, rebotes dependientes de intensidad y material, crítico, pifia, reloj y cámara lenta
 * =========================================================================
 */
window.DADO_AUDIO = (function () {
  'use strict';

  let ctx = null;
  let enabled = true;
  let lastBounceAt = 0;
  let currentMaterial = 'classic';

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function isUnlocked() {
    return Boolean(enabled && ctx && ctx.state === 'running');
  }

  function unlock() {
    const c = ensureContext();
    if (c && c.state === 'suspended' && typeof c.resume === 'function') {
      return c.resume().then(function () { return isUnlocked(); }).catch(function () { return isUnlocked(); });
    }
    return isUnlocked();
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function setMaterial(skinId) {
    currentMaterial = String(skinId || 'classic');
  }

  function tone(freq, endFreq, dur, type, gainVal, delay) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal || 0.12, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  function playClick() {
    tone(540, 320, 0.045, 'sine', 0.08);
  }

  function playAdd() {
    tone(480, 720, 0.075, 'triangle', 0.09);
  }

  function playRemove() {
    tone(320, 190, 0.07, 'sine', 0.08);
  }

  function playShake() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.045;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(140 + Math.random() * 140, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.03);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.03, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.04);
    }
  }

  function playBounce(intensity) {
    const c = ensureContext();
    if (!c) return;
    const nowMs = performance.now();
    if (nowMs - lastBounceAt < 38) return;
    lastBounceAt = nowMs;

    const k = Math.max(0.12, Math.min(1, Number(intensity) || 0.4));
    if (currentMaterial === 'wood') {
      const f = 135 + k * 125 + Math.random() * 35;
      tone(f, f * 0.42, 0.048 + k * 0.02, 'triangle', 0.045 + k * 0.08);
    } else if (currentMaterial === 'crystal') {
      const f = 680 + k * 470 + Math.random() * 90;
      tone(f, f * 0.82, 0.065 + k * 0.03, 'sine', 0.03 + k * 0.06);
    } else if (currentMaterial === 'metal') {
      const f = 440 + k * 320 + Math.random() * 60;
      tone(f, f * 0.72, 0.07 + k * 0.03, 'triangle', 0.03 + k * 0.055);
      tone(f * 1.6, f * 1.25, 0.055, 'sine', 0.02 + k * 0.03);
    } else if (currentMaterial === 'neon') {
      const f = 320 + k * 220 + Math.random() * 50;
      tone(f, f * 0.65, 0.05 + k * 0.025, 'sine', 0.03 + k * 0.055);
    } else {
      const baseFreq = 165 + k * 210 + Math.random() * 65;
      tone(baseFreq, baseFreq * 0.45, 0.055 + k * 0.03, 'triangle', 0.035 + k * 0.075);
    }
  }

  function playResult() {
    tone(523.25, 523.25, 0.14, 'sine', 0.09, 0);
    tone(659.25, 659.25, 0.2, 'sine', 0.1, 0.07);
  }

  function playCrit() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function (n, idx) {
      tone(n, n * 1.01, 0.26, 'triangle', 0.11, idx * 0.07);
    });
  }

  function playFumble() {
    tone(290, 220, 0.22, 'sawtooth', 0.08, 0);
    tone(190, 120, 0.34, 'triangle', 0.1, 0.16);
  }

  function playTimerTick() {
    tone(880, 620, 0.04, 'sine', 0.065, 0);
  }

  function playTimerEnd() {
    tone(660, 660, 0.14, 'triangle', 0.11, 0);
    tone(440, 330, 0.28, 'triangle', 0.12, 0.15);
  }

  function playSlowMoWhoosh() {
    tone(220, 72, 0.55, 'sine', 0.12, 0);
    tone(140, 56, 0.65, 'triangle', 0.06, 0.05);
  }

  return {
    unlock,
    isUnlocked,
    setEnabled,
    setMaterial,
    playClick,
    playAdd,
    playRemove,
    playShake,
    playBounce,
    playResult,
    playCrit,
    playFumble,
    playTimerTick,
    playTimerEnd,
    playSlowMoWhoosh,
  };
})();
