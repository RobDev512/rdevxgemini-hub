(function () {
  'use strict';

  const CHANNELS = [
    { id: 'rain', label: 'Lluvia suave', desc: 'Gotas constantes sobre cristal', color: '#38bdf8' },
    { id: 'thunder', label: 'Trueno lejano', desc: 'Retumbos graves ocasionales', color: '#818cf8' },
    { id: 'brown', label: 'Ruido café', desc: 'Bloqueo profundo y cálido', color: '#f59e0b' },
    { id: 'pink', label: 'Ruido rosa', desc: 'Espectro suave equilibrado', color: '#f472b6' },
    { id: 'wind', label: 'Viento nocturno', desc: 'Brisa filtrada en movimiento', color: '#2dd4bf' },
    { id: 'fire', label: 'Fogata', desc: 'Brasas y chasquidos cálidos', color: '#fb923c' },
    { id: 'night', label: 'Bosque nocturno', desc: 'Grillos suaves en estéreo', color: '#34d399' },
    { id: 'space', label: 'Cabina espacial', desc: 'Acordes etéreos Major9', color: '#a78bfa' },
  ];

  const SOUND_PRESETS = [
    {
      id: 'storm',
      label: 'Tormenta de Código',
      levels: { rain: 0.68, thunder: 0.42, brown: 0.25 },
    },
    {
      id: 'cabin',
      label: 'Cabaña y Fogata',
      levels: { fire: 0.72, rain: 0.35, wind: 0.28 },
    },
    {
      id: 'deep',
      label: 'Enfoque Profundo',
      levels: { brown: 0.65, pink: 0.22 },
    },
    {
      id: 'forest',
      label: 'Noche en el Bosque',
      levels: { night: 0.58, wind: 0.45, fire: 0.22 },
    },
    {
      id: 'space',
      label: 'Cabina Espacial',
      levels: { space: 0.65, brown: 0.32 },
    },
    {
      id: 'silence',
      label: 'Silencio',
      levels: {},
    },
  ];

  let ctx = null;
  let masterGain = null;
  let ambientBus = null;
  let sfxBus = null;
  let analyser = null;
  let reverbNode = null;

  const volumes = {};
  const nodes = {};
  CHANNELS.forEach((ch) => { volumes[ch.id] = 0; });

  let masterVolume = 0.75;
  let ambientMuted = false;
  let sfxEnabled = true;

  let thunderTimer = null;
  let fireCrackleTimer = null;
  let nightChirpTimer = null;
  let spaceChordTimer = null;
  let spaceChordIdx = 0;

  function clamp01(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    ambientBus = ctx.createGain();
    sfxBus = ctx.createGain();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.82;

    masterGain.gain.value = masterVolume;
    ambientBus.gain.value = ambientMuted ? 0 : 1;
    sfxBus.gain.value = sfxEnabled ? 0.65 : 0;

    ambientBus.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);
    sfxBus.connect(ctx.destination);

    // Reverb impulse for ethereal warmth
    reverbNode = buildReverb(ctx, 2.8, 2.2);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.45;
    reverbNode.connect(reverbGain);
    reverbGain.connect(ambientBus);

    return ctx;
  }

  function buildReverb(audioCtx, duration, decay) {
    const length = Math.floor(audioCtx.sampleRate * duration);
    const impulse = audioCtx.createBuffer(2, length, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.6;
      }
    }
    const convolver = audioCtx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  function createNoiseBuffer(audioCtx, type, seconds) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(2, len, audioCtx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const out = buffer.getChannelData(ch);
      if (type === 'brown') {
        let lastOut = 0;
        for (let i = 0; i < len; i += 1) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          out[i] = lastOut * 3.1;
        }
      } else if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
      } else {
        for (let i = 0; i < len; i += 1) {
          out[i] = (Math.random() * 2 - 1) * 0.55;
        }
      }
    }
    return buffer;
  }

  function startLoopNoise(audioCtx, buffer, setupFn) {
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    setupFn(src, gain);
    gain.connect(ambientBus);
    src.start();
    return { src, gain };
  }

  function ensureChannel(id) {
    if (nodes[id]) return nodes[id];
    const audioCtx = ensureContext();
    if (!audioCtx) return null;

    if (id === 'rain') {
      const buf = createNoiseBuffer(audioCtx, 'pink', 5);
      nodes.rain = startLoopNoise(audioCtx, buf, (src, gain) => {
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 520;
        const lp = audioCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3400;
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = 0.14;
        lfoGain.gain.value = 520;
        lfo.connect(lfoGain);
        lfoGain.connect(lp.frequency);
        lfo.start();
        src.connect(hp);
        hp.connect(lp);
        lp.connect(gain);
      });
    } else if (id === 'brown') {
      const buf = createNoiseBuffer(audioCtx, 'brown', 6);
      nodes.brown = startLoopNoise(audioCtx, buf, (src, gain) => {
        const lp = audioCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 460;
        src.connect(lp);
        lp.connect(gain);
      });
    } else if (id === 'pink') {
      const buf = createNoiseBuffer(audioCtx, 'pink', 5);
      nodes.pink = startLoopNoise(audioCtx, buf, (src, gain) => {
        const lp = audioCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1800;
        src.connect(lp);
        lp.connect(gain);
      });
    } else if (id === 'wind') {
      const buf = createNoiseBuffer(audioCtx, 'pink', 6);
      nodes.wind = startLoopNoise(audioCtx, buf, (src, gain) => {
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 360;
        bp.Q.value = 2.6;
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = 0.09;
        lfoGain.gain.value = 220;
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);
        lfo.start();
        src.connect(bp);
        bp.connect(gain);
      });
    } else if (id === 'thunder') {
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      gain.connect(ambientBus);
      const buf = createNoiseBuffer(audioCtx, 'brown', 5);
      nodes.thunder = { gain, buf };
      scheduleThunder();
    } else if (id === 'fire') {
      const buf = createNoiseBuffer(audioCtx, 'brown', 5);
      const base = startLoopNoise(audioCtx, buf, (src, gain) => {
        const lp = audioCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 240;
        const boost = audioCtx.createGain();
        boost.gain.value = 0.9;
        src.connect(lp);
        lp.connect(boost);
        boost.connect(gain);
      });
      const crackleBus = audioCtx.createGain();
      crackleBus.gain.value = 0;
      crackleBus.connect(ambientBus);
      nodes.fire = { gain: base.gain, crackleBus };
      scheduleFireCrackle();
    } else if (id === 'night') {
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      gain.connect(ambientBus);
      nodes.night = { gain };
      scheduleNightChirp();
    } else if (id === 'space') {
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1450;
      const lfo = audioCtx.createOscillator();
      const lfoGain = audioCtx.createGain();
      lfo.frequency.value = 0.07;
      lfoGain.gain.value = 480;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();

      gain.connect(lp);
      lp.connect(ambientBus);
      if (reverbNode) lp.connect(reverbNode);

      nodes.space = { gain };
      playSpaceChord();
      scheduleSpaceChord();
    }

    return nodes[id] || null;
  }

  function scheduleThunder() {
    if (thunderTimer) return;
    const loop = () => {
      const delay = 7500 + Math.random() * 11500;
      thunderTimer = setTimeout(() => {
        thunderTimer = null;
        if (ctx && nodes.thunder && volumes.thunder > 0.02 && !ambientMuted && ctx.state === 'running') {
          triggerThunderRumble();
        }
        if (nodes.thunder) scheduleThunder();
      }, delay);
    };
    loop();
  }

  function triggerThunderRumble() {
    const audioCtx = ctx;
    if (!audioCtx || !nodes.thunder) return;
    const now = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = nodes.thunder.buf;
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 4.2);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(1.1, now + 0.32);
    env.gain.exponentialRampToValueAtTime(0.28, now + 1.4);
    env.gain.exponentialRampToValueAtTime(0.001, now + 4.6);

    src.connect(lp);
    lp.connect(env);
    env.connect(nodes.thunder.gain);
    src.start(now);
    src.stop(now + 4.8);
  }

  function scheduleFireCrackle() {
    if (fireCrackleTimer) return;
    const loop = () => {
      const delay = 90 + Math.random() * 340;
      fireCrackleTimer = setTimeout(() => {
        fireCrackleTimer = null;
        if (ctx && nodes.fire && volumes.fire > 0.02 && !ambientMuted && ctx.state === 'running') {
          triggerFirePop();
        }
        if (nodes.fire) scheduleFireCrackle();
      }, delay);
    };
    loop();
  }

  function triggerFirePop() {
    const audioCtx = ctx;
    if (!audioCtx || !nodes.fire) return;
    const now = audioCtx.currentTime;
    const len = Math.floor(audioCtx.sampleRate * (0.01 + Math.random() * 0.022));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400 + Math.random() * 2600;
    bp.Q.value = 2.0;

    const env = audioCtx.createGain();
    env.gain.value = 0.25 + Math.random() * 0.65;
    src.connect(bp);
    bp.connect(env);
    env.connect(nodes.fire.crackleBus);
    src.start(now);
  }

  function scheduleNightChirp() {
    if (nightChirpTimer) return;
    const loop = () => {
      const delay = 480 + Math.random() * 980;
      nightChirpTimer = setTimeout(() => {
        nightChirpTimer = null;
        if (ctx && nodes.night && volumes.night > 0.02 && !ambientMuted && ctx.state === 'running') {
          triggerCricketChirp();
        }
        if (nodes.night) scheduleNightChirp();
      }, delay);
    };
    loop();
  }

  function triggerCricketChirp() {
    const audioCtx = ctx;
    if (!audioCtx || !nodes.night) return;
    const baseFreq = 3750 + Math.random() * 650;
    const pulses = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pulses; i += 1) {
      const start = audioCtx.currentTime + i * 0.085;
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      const env = audioCtx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.09, start + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.068);
      osc.connect(env);
      env.connect(nodes.night.gain);
      osc.start(start);
      osc.stop(start + 0.075);
    }
  }

  // Warm Major9 chords: Cmaj9 -> Am9 -> Fmaj9 (lush, serene, never eerie)
  const SPACE_CHORDS = [
    [130.81, 196.0, 246.94, 293.66, 329.63],
    [110.0, 164.81, 196.0, 246.94, 329.63],
    [87.31, 130.81, 164.81, 196.0, 220.0],
  ];

  function playSpaceChord() {
    const audioCtx = ctx;
    if (!audioCtx || !nodes.space) return;
    const chord = SPACE_CHORDS[spaceChordIdx % SPACE_CHORDS.length];
    spaceChordIdx += 1;
    const now = audioCtx.currentTime;
    const dur = 7.4;

    chord.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i % 2 === 0 ? -5 : 5), now);

      const env = audioCtx.createGain();
      const peak = i === 0 ? 0.12 : 0.062;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 1.8);
      env.gain.setValueAtTime(peak * 0.9, now + dur - 2.2);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(env);
      env.connect(nodes.space.gain);
      osc.start(now);
      osc.stop(now + dur + 0.1);
    });
  }

  function scheduleSpaceChord() {
    if (spaceChordTimer) return;
    spaceChordTimer = setInterval(() => {
      if (ctx && nodes.space && volumes.space > 0.01 && !ambientMuted && ctx.state === 'running') {
        playSpaceChord();
      }
    }, 6200);
  }

  function applyChannelGain(id, v) {
    const node = nodes[id];
    if (!ctx || !node) return;
    const now = ctx.currentTime;
    const target = clamp01(v);

    if (id === 'rain') node.gain.setTargetAtTime(target * 0.58, now, 0.08);
    else if (id === 'brown') node.gain.setTargetAtTime(target * 0.65, now, 0.08);
    else if (id === 'pink') node.gain.setTargetAtTime(target * 0.42, now, 0.08);
    else if (id === 'wind') node.gain.setTargetAtTime(target * 0.68, now, 0.08);
    else if (id === 'thunder') node.gain.setTargetAtTime(target * 0.95, now, 0.12);
    else if (id === 'fire') {
      node.gain.setTargetAtTime(target * 0.42, now, 0.08);
      node.crackleBus.gain.setTargetAtTime(target * 0.65, now, 0.08);
    } else if (id === 'night') node.gain.setTargetAtTime(target * 0.5, now, 0.1);
    else if (id === 'space') node.gain.setTargetAtTime(target * 0.9, now, 0.15);
  }

  function unlock() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    CHANNELS.forEach((ch) => {
      if (volumes[ch.id] > 0.005) {
        ensureChannel(ch.id);
        applyChannelGain(ch.id, volumes[ch.id]);
      }
    });
  }

  function setChannelVolume(id, val) {
    if (!(id in volumes)) return;
    const clamped = clamp01(val);
    volumes[id] = clamped;
    if (clamped > 0.005) {
      const audioCtx = ensureContext();
      if (audioCtx) {
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        ensureChannel(id);
        applyChannelGain(id, clamped);
      }
    } else if (nodes[id]) {
      applyChannelGain(id, 0);
    }
  }

  function setMasterVolume(val) {
    masterVolume = clamp01(val);
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(masterVolume, ctx.currentTime, 0.05);
    }
  }

  function setAmbientMuted(muted) {
    ambientMuted = Boolean(muted);
    if (ctx && ambientBus) {
      ambientBus.gain.setTargetAtTime(ambientMuted ? 0 : 1, ctx.currentTime, 0.06);
    }
  }

  function setSfxEnabled(enabled) {
    sfxEnabled = Boolean(enabled);
    if (ctx && sfxBus) {
      sfxBus.gain.setTargetAtTime(sfxEnabled ? 0.65 : 0, ctx.currentTime, 0.04);
    }
  }

  function click() {
    if (!sfxEnabled) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const env = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
    env.gain.setValueAtTime(0.08, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(env);
    env.connect(sfxBus);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  function chime(phase) {
    if (!sfxEnabled) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const notes = phase === 'focus'
      ? [523.25, 659.25, 783.99]
      : phase === 'short'
        ? [587.33, 739.99, 880.0]
        : [392.0, 493.88, 587.33, 783.99];

    notes.forEach((freq, i) => {
      const start = now + i * 0.14;
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(0.24, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, start + 1.15);
      osc.connect(env);
      env.connect(sfxBus);
      osc.start(start);
      osc.stop(start + 1.2);
    });
  }

  function setInitialLevels(map) {
    if (!map || typeof map !== 'object') return;
    CHANNELS.forEach((ch) => {
      if (ch.id in map) {
        volumes[ch.id] = clamp01(map[ch.id]);
      }
    });
  }

  function isAnyChannelActive() {
    if (ambientMuted || masterVolume <= 0.01) return false;
    return CHANNELS.some((ch) => volumes[ch.id] > 0.01);
  }

  function getVisualizerData(targetUint8Array) {
    if (!analyser || !targetUint8Array) return false;
    if (!ctx || ctx.state !== 'running' || !isAnyChannelActive()) {
      targetUint8Array.fill(0);
      return false;
    }
    analyser.getByteFrequencyData(targetUint8Array);
    return true;
  }

  window.FOCUSLAB_AUDIO = {
    CHANNELS,
    SOUND_PRESETS,
    unlock,
    setChannelVolume,
    setInitialLevels,
    setMasterVolume,
    setAmbientMuted,
    setSfxEnabled,
    chime,
    click,
    getVisualizerData,
    isAnyChannelActive,
  };
})();
