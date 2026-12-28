/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · MÚSICA ESPACIAL (window.COSMOS_AUDIO)
 * - Composición original en Re Lidio / Fa# menor pentatónica (distinta de
 *   Sandbox de Gravedad):
 *   1. Drone profundo de quintas (D2 / A2) con LFO respiratorio lento
 *   2. Pad coral/vítreo suave (sine + triangle) + reverb estéreo 4.8 s
 *   3. Gotas cristalinas de arpa/campana espaciales con delay 520 ms
 *   4. Destellos armónicos de octava alta etéreos
 * - Efecto whoosh() al viajar entre escalas cósmicas
 * =========================================================================
 */
window.COSMOS_AUDIO = (function () {
  'use strict';

  let ctx = null;
  let masterBus = null;
  let mediaDest = null;
  let enabled = true;
  let ambientEnabled = true;
  let ambientVolume = 0.65;

  let ambientMaster = null;
  let ambientFilter = null;
  let ambientOscs = [];
  let chordTimer = null;
  let chimeTimer = null;
  let swellTimer = null;
  let chordIdx = 0;

  // Progresión serena y etérea en Re Lidio: Dmaj9(#11) -> Bm9 -> Gmaj7(#11) -> Aadd9/E
  const CHORDS = [
    {
      bass: [73.42, 110.0], // D2 + A2
      pad: [146.83, 220.0, 277.18, 369.99, 415.30], // D3 A3 C#4 F#4 G#4
      chimes: [369.99, 415.30, 440.0, 554.37, 587.33, 659.25, 739.99],
      swell: 880.0,
    },
    {
      bass: [61.74, 92.5], // B1 + F#2
      pad: [123.47, 185.0, 220.0, 293.66, 369.99], // B2 F#3 A3 D4 F#4
      chimes: [293.66, 369.99, 440.0, 493.88, 554.37, 659.25, 739.99],
      swell: 739.99,
    },
    {
      bass: [49.0, 73.42], // G1 + D2
      pad: [98.0, 146.83, 185.0, 246.94, 277.18], // G2 D3 F#3 B3 C#4
      chimes: [293.66, 369.99, 415.30, 493.88, 554.37, 587.33, 739.99],
      swell: 830.61,
    },
    {
      bass: [82.41, 110.0], // E2 + A2 (Aadd9/E)
      pad: [164.81, 220.0, 246.94, 277.18, 329.63], // E3 A3 B3 C#4 E4
      chimes: [329.63, 440.0, 493.88, 554.37, 659.25, 739.99, 880.0],
      swell: 659.25,
    },
  ];

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx) ensureMasterBus(ctx);
    return ctx;
  }

  function ensureMasterBus(ac) {
    if (!ac) return null;
    if (!masterBus) {
      masterBus = ac.createGain();
      masterBus.gain.setValueAtTime(1.0, ac.currentTime);
      masterBus.connect(ac.destination);
    }
    return masterBus;
  }

  function getAudioStream() {
    const ac = ensureCtx();
    const bus = ensureMasterBus(ac);
    if (!ac || !bus || typeof ac.createMediaStreamDestination !== 'function') return null;
    try {
      if (!mediaDest) {
        mediaDest = ac.createMediaStreamDestination();
        bus.connect(mediaDest);
      }
      return mediaDest.stream || null;
    } catch (_) {
      return null;
    }
  }

  function createShimmerReverb(ac, duration) {
    const dur = duration || 4.8;
    const rate = ac.sampleRate;
    const len = Math.floor(rate * dur);
    const impulse = ac.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / len;
        const env = Math.pow(1 - t, 1.85) * Math.min(1, t * 20);
        // Ruido suavemente filtrado para una cola aterciopelada espacial
        const raw = (Math.random() * 2 - 1);
        prev = prev * 0.42 + raw * 0.58;
        data[i] = prev * env;
      }
    }
    const convolver = ac.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  function targetGain() {
    return Math.max(0.0001, Math.min(0.48, ambientVolume * 0.42));
  }

  function startAmbient() {
    if (!enabled || !ambientEnabled) return;
    const ac = ensureCtx();
    if (!ac || ambientMaster) return;

    const now = ac.currentTime;

    ambientMaster = ac.createGain();
    ambientMaster.gain.setValueAtTime(0.0001, now);
    ambientMaster.gain.linearRampToValueAtTime(targetGain(), now + 2.4);

    // Filtro cálido tipo vidrio (950–2100 Hz)
    ambientFilter = ac.createBiquadFilter();
    ambientFilter.type = 'lowpass';
    ambientFilter.frequency.setValueAtTime(1450, now);
    ambientFilter.Q.setValueAtTime(0.55, now);

    const reverb = createShimmerReverb(ac, 4.8);
    const wetGain = ac.createGain();
    wetGain.gain.setValueAtTime(0.72, now);
    const dryGain = ac.createGain();
    dryGain.gain.setValueAtTime(0.36, now);

    // Delay estéreo largo de 520 ms para campanas cristalinas
    const delay = ac.createDelay(1.2);
    delay.delayTime.setValueAtTime(0.52, now);
    const delayFb = ac.createGain();
    delayFb.gain.setValueAtTime(0.44, now);
    const delayFilter = ac.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(2200, now);
    const delayWet = ac.createGain();
    delayWet.gain.setValueAtTime(0.5, now);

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
    ambientMaster.connect(ensureMasterBus(ac) || ac.destination);

    // LFO muy lento (0.04 Hz = 25s por ciclo)
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.04, now);
    lfoGain.gain.setValueAtTime(520, now);
    lfo.connect(lfoGain);
    lfoGain.connect(ambientFilter.frequency);
    lfo.start();
    ambientOscs.push({ osc: lfo, gain: lfoGain });

    const chord = CHORDS[chordIdx % CHORDS.length];

    // Capa 1: Drone profundo de quintas (D2 / A2)
    chord.bass.forEach((bFreq, bIdx) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bFreq, now);
      g.gain.setValueAtTime(bIdx === 0 ? 0.24 : 0.09, now);
      osc.connect(g);
      g.connect(ambientMaster);
      osc.start();
      ambientOscs.push({ osc, gain: g, bassIdx: bIdx });
    });

    // Capa 2: Pad coral / cristalino (pares sine + triangle suavemente desafinados)
    chord.pad.forEach((freq, i) => {
      const oscSin = ac.createOscillator();
      const oscTri = ac.createOscillator();
      const gSin = ac.createGain();
      const gTri = ac.createGain();
      oscSin.type = 'sine';
      oscTri.type = 'triangle';
      oscSin.frequency.setValueAtTime(freq, now);
      oscTri.frequency.setValueAtTime(freq * 1.0018, now);
      oscSin.detune.setValueAtTime(-5 + (i % 3) * 3, now);
      oscTri.detune.setValueAtTime(6 - (i % 2) * 3, now);
      gSin.gain.setValueAtTime(0.078, now);
      gTri.gain.setValueAtTime(0.036, now);
      oscSin.connect(gSin);
      oscTri.connect(gTri);
      gSin.connect(ambientFilter);
      gTri.connect(ambientFilter);
      oscSin.start();
      oscTri.start();
      ambientOscs.push({ osc: oscSin, gain: gSin, padIdx: i });
      ambientOscs.push({ osc: oscTri, gain: gTri, padIdx: i });
    });

    // Transición lenta y fluida cada 12.8 segundos
    chordTimer = setInterval(() => {
      if (!ctx || !ambientMaster) return;
      chordIdx = (chordIdx + 1) % CHORDS.length;
      const next = CHORDS[chordIdx];
      const t = ctx.currentTime;
      ambientOscs.forEach((v) => {
        if (typeof v.bassIdx === 'number' && next.bass[v.bassIdx]) {
          v.osc.frequency.exponentialRampToValueAtTime(next.bass[v.bassIdx], t + 4.8);
        } else if (typeof v.padIdx === 'number' && next.pad[v.padIdx]) {
          v.osc.frequency.exponentialRampToValueAtTime(next.pad[v.padIdx], t + 5.2);
        }
      });
    }, 12800);

    // Capa 3: Gotas espaciadas de arpa/vidrio pentatónicas (~1150 ms)
    let lastNote = -1;
    const playChime = () => {
      if (!ctx || !ambientMaster || !enabled || !ambientEnabled) return;
      const cur = CHORDS[chordIdx % CHORDS.length];
      let pick = Math.floor(Math.random() * cur.chimes.length);
      if (pick === lastNote) pick = (pick + 2) % cur.chimes.length;
      lastNote = pick;
      const freq = cur.chimes[pick];
      const t = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 2, t);
      g1.gain.setValueAtTime(0.0001, t);
      g1.gain.linearRampToValueAtTime(0.068, t + 0.04);
      g1.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(0.018, t + 0.025);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(delay);
      g1.connect(reverb);
      g2.connect(delay);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 2.55);
      osc2.stop(t + 1.4);
    };
    setTimeout(playChime, 600);
    chimeTimer = setInterval(playChime, 1150);

    // Capa 4: Destello etéreo de octava alta cada 7.8 s
    const playSwell = () => {
      if (!ctx || !ambientMaster || !enabled || !ambientEnabled) return;
      const cur = CHORDS[chordIdx % CHORDS.length];
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      oscSub.type = 'sine';
      osc.frequency.setValueAtTime(cur.swell, t);
      oscSub.frequency.setValueAtTime(cur.swell * 0.5, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048, t + 2.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 6.4);
      osc.connect(g);
      oscSub.connect(g);
      g.connect(delay);
      g.connect(reverb);
      osc.start(t);
      oscSub.start(t);
      osc.stop(t + 6.6);
      oscSub.stop(t + 6.6);
    };
    setTimeout(playSwell, 2400);
    swellTimer = setInterval(playSwell, 7800);
  }

  function stopAmbient() {
    if (chordTimer) { clearInterval(chordTimer); chordTimer = null; }
    if (chimeTimer) { clearInterval(chimeTimer); chimeTimer = null; }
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
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      } catch (_) {}
      setTimeout(() => {
        oscs.forEach((v) => { try { v.osc.stop(); } catch (_) {} });
        try { master.disconnect(); } catch (_) {}
      }, 700);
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
    ambientVolume = Number.isFinite(num) ? num : 0.65;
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
    gain.gain.linearRampToValueAtTime(vol || 0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ensureMasterBus(ac) || ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function click() {
    tone(587.33, 440, 0.06, 'sine', 0.036);
  }

  function select() {
    tone(587.33, 880, 0.11, 'sine', 0.04);
  }

  function whoosh(dir) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const dur = 0.5;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, now);
    const startF = dir >= 0 ? 190 : 980;
    const endF = dir >= 0 ? 940 : 185;
    filter.frequency.setValueAtTime(startF, now);
    filter.frequency.exponentialRampToValueAtTime(endF, now + dur);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(ensureMasterBus(ac) || ac.destination);
    src.start(now);
    src.stop(now + dur + 0.02);

    tone(dir >= 0 ? 293.66 : 440, dir >= 0 ? 440 : 293.66, 0.34, 'sine', 0.022);
  }

  return {
    unlock,
    getAudioStream,
    setEnabled,
    setAmbient,
    isAmbient,
    setAmbientVolume,
    getAmbientVolume,
    click,
    select,
    whoosh,
  };
})();
