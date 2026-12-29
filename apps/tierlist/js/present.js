/**
 * =========================================================================
 * TIER LIST MAKER v1.5 · MODO PRESENTACIÓN PASO A PASO
 * - Submodo 'reveal': Revelar ranking con suspense (abajo->arriba, arriba->abajo, aleatorio)
 * - Submodo 'live_rank': Clasificar elementos de la bandeja en directo (1..9 o clic)
 * - Audio procedural opcional vía Web Audio API (seguro en Node VM sin DOM)
 * =========================================================================
 */
window.TIER_PRESENT = (function () {
  'use strict';

  const VALID_ORDERS = ['bottom_up', 'top_down', 'random'];

  function shuffleArray(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function buildRevealQueue(tiers, order) {
    const safeTiers = Array.isArray(tiers) ? tiers : [];
    const safeOrder = VALID_ORDERS.indexOf(order) !== -1 ? order : 'bottom_up';
    const steps = [];

    if (safeOrder === 'top_down') {
      for (let ti = 0; ti < safeTiers.length; ti++) {
        const tier = safeTiers[ti];
        const items = Array.isArray(tier && tier.items) ? tier.items : [];
        for (let ii = 0; ii < items.length; ii++) {
          steps.push({
            tierId: tier.id,
            tierIndex: ti,
            tierLabel: tier.label,
            tierColor: tier.color,
            item: items[ii],
            isTopTier: ti === 0,
          });
        }
      }
      return steps;
    }

    if (safeOrder === 'random') {
      for (let ti = 0; ti < safeTiers.length; ti++) {
        const tier = safeTiers[ti];
        const items = Array.isArray(tier && tier.items) ? tier.items : [];
        for (let ii = 0; ii < items.length; ii++) {
          steps.push({
            tierId: tier.id,
            tierIndex: ti,
            tierLabel: tier.label,
            tierColor: tier.color,
            item: items[ii],
            isTopTier: ti === 0,
          });
        }
      }
      return shuffleArray(steps);
    }

    // Default: 'bottom_up' (máximo suspense revelando del último tier al S)
    for (let ti = safeTiers.length - 1; ti >= 0; ti--) {
      const tier = safeTiers[ti];
      const items = Array.isArray(tier && tier.items) ? tier.items : [];
      for (let ii = 0; ii < items.length; ii++) {
        steps.push({
          tierId: tier.id,
          tierIndex: ti,
          tierLabel: tier.label,
          tierColor: tier.color,
          item: items[ii],
          isTopTier: ti === 0,
        });
      }
    }
    return steps;
  }

  function createPresentationState(list, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const safeList = list && typeof list === 'object' ? list : {};
    const tiers = Array.isArray(safeList.tiers) ? safeList.tiers : [];
    const pool = Array.isArray(safeList.pool) ? safeList.pool.slice() : [];
    const order = VALID_ORDERS.indexOf(o.order) !== -1 ? o.order : 'bottom_up';
    const queue = buildRevealQueue(tiers, order);

    let mode = (o.mode === 'reveal' || o.mode === 'live_rank') ? o.mode : '';
    if (!mode) {
      if (queue.length > 0) mode = 'reveal';
      else if (pool.length > 0) mode = 'live_rank';
      else mode = 'reveal';
    }

    const intervalNum = Number(o.intervalSec);
    return {
      mode: mode,
      order: order,
      queue: queue,
      cursor: -1,
      revealedIds: {},
      liveQueue: pool,
      liveCursor: 0,
      autoPlay: false,
      intervalSec: (Number.isFinite(intervalNum) && intervalNum >= 1 && intervalNum <= 15) ? intervalNum : 3.5,
      soundEnabled: o.soundEnabled !== false,
      showNotes: o.showNotes !== false,
    };
  }

  function stepRevealNext(pState) {
    if (!pState || !Array.isArray(pState.queue)) {
      return { state: pState, step: null, done: true };
    }
    if (pState.cursor + 1 >= pState.queue.length) {
      pState.autoPlay = false;
      return { state: pState, step: null, done: true };
    }
    pState.cursor += 1;
    const step = pState.queue[pState.cursor];
    if (step && step.item && step.item.id) {
      pState.revealedIds[step.item.id] = true;
    }
    const done = pState.cursor >= pState.queue.length - 1;
    if (done) pState.autoPlay = false;
    return { state: pState, step: step, done: done };
  }

  function stepRevealPrev(pState) {
    if (!pState || !Array.isArray(pState.queue) || pState.cursor < 0) {
      return { state: pState, step: null, done: false };
    }
    const current = pState.queue[pState.cursor];
    if (current && current.item && current.item.id) {
      delete pState.revealedIds[current.item.id];
    }
    pState.cursor -= 1;
    const step = pState.cursor >= 0 ? pState.queue[pState.cursor] : null;
    return { state: pState, step: step, done: false };
  }

  function revealAll(pState) {
    if (!pState || !Array.isArray(pState.queue)) return pState;
    pState.revealedIds = {};
    for (let i = 0; i < pState.queue.length; i++) {
      const it = pState.queue[i] && pState.queue[i].item;
      if (it && it.id) pState.revealedIds[it.id] = true;
    }
    pState.cursor = pState.queue.length - 1;
    pState.autoPlay = false;
    return pState;
  }

  function resetReveal(pState) {
    if (!pState) return pState;
    pState.revealedIds = {};
    pState.cursor = -1;
    pState.autoPlay = false;
    return pState;
  }

  function getProgress(pState) {
    if (!pState) return { current: 0, total: 0, pct: 0, done: false };
    if (pState.mode === 'live_rank') {
      const total = Array.isArray(pState.liveQueue) ? pState.liveQueue.length : 0;
      const current = Math.max(0, Math.min(total, Number(pState.liveCursor) || 0));
      return {
        current: current,
        total: total,
        pct: total > 0 ? Math.round((current / total) * 100) : 0,
        done: total > 0 && current >= total,
      };
    }
    const total = Array.isArray(pState.queue) ? pState.queue.length : 0;
    const current = Math.max(0, Math.min(total, (Number(pState.cursor) || 0) + 1));
    return {
      current: current,
      total: total,
      pct: total > 0 ? Math.round((current / total) * 100) : 0,
      done: total > 0 && current >= total,
    };
  }

  // Audio procedural opcional (Web Audio API)
  const audio = (function () {
    let ctx = null;
    let enabled = true;

    function getCtx() {
      if (typeof window === 'undefined') return null;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      if (!ctx) {
        try { ctx = new AudioCtor(); } catch (_) { return null; }
      }
      return ctx;
    }

    function playTone(freqStart, freqEnd, durationSec, type, gainPeak, delaySec) {
      if (!enabled) return;
      try {
        const ac = getCtx();
        if (!ac) return;
        if (ac.state === 'suspended') {
          ac.resume().catch(function () {});
        }
        const now = ac.currentTime + (delaySec || 0);
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd && freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(gainPeak || 0.08, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch (_) {}
    }

    return {
      setEnabled: function (val) {
        enabled = Boolean(val);
      },
      unlock: function () {
        try {
          const ac = getCtx();
          if (ac && ac.state === 'suspended') ac.resume().catch(function () {});
        } catch (_) {}
      },
      playReveal: function (isTopTier) {
        if (!enabled) return;
        if (isTopTier) {
          playTone(523.25, 523.25, 0.28, 'triangle', 0.09, 0);
          playTone(659.25, 659.25, 0.30, 'triangle', 0.08, 0.06);
          playTone(783.99, 783.99, 0.34, 'triangle', 0.08, 0.12);
          playTone(1046.5, 1046.5, 0.48, 'sine', 0.09, 0.18);
        } else {
          playTone(329.63, 440.0, 0.18, 'triangle', 0.07, 0);
          playTone(523.25, 587.33, 0.22, 'sine', 0.05, 0.04);
        }
      },
      playPlace: function () {
        if (!enabled) return;
        playTone(260, 420, 0.10, 'triangle', 0.08, 0);
        playTone(520, 620, 0.12, 'sine', 0.04, 0.03);
      },
      playComplete: function () {
        if (!enabled) return;
        playTone(392.0, 392.0, 0.22, 'triangle', 0.08, 0);
        playTone(523.25, 523.25, 0.24, 'triangle', 0.08, 0.09);
        playTone(659.25, 659.25, 0.28, 'triangle', 0.08, 0.18);
        playTone(783.99, 783.99, 0.50, 'sine', 0.10, 0.27);
      },
    };
  })();

  return {
    VALID_ORDERS,
    buildRevealQueue,
    createPresentationState,
    stepRevealNext,
    stepRevealPrev,
    revealAll,
    resetReveal,
    getProgress,
    audio,
  };
})();
