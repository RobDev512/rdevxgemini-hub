/**
 * =========================================================================
 * DADO 3D & RETOS v1.1 · MATERIALES, SKINS PBR Y TAPETES (window.DADO_SKINS)
 * - 6 skins procedurales en Canvas 2D: classic, wood, crystal, metal, neon, marble
 * - 6 acentos de color: by_type, ivory, gold, cyan, emerald, ruby
 * - 6 tapetes 3D con iluminación, textura y física propia (fricción/restitución)
 * - Mapa equirectangular de estudio para reflejos reales en Three.js r128
 * =========================================================================
 */
window.DADO_SKINS = (function () {
  'use strict';

  const BASE_DIE_COLORS = {
    4:  { body: '#064e3b', edge: '#34d399', text: '#ecfdf5', pip: '#ecfdf5', pipOne: '#6ee7b7' },
    6:  { body: '#f8fafc', edge: '#cbd5e1', text: '#0f172a', pip: '#0f172a', pipOne: '#dc2626' },
    8:  { body: '#1e3a8a', edge: '#60a5fa', text: '#eff6ff', pip: '#eff6ff', pipOne: '#93c5fd' },
    10: { body: '#4c1d95', edge: '#c084fc', text: '#faf5ff', pip: '#faf5ff', pipOne: '#d8b4fe' },
    12: { body: '#78350f', edge: '#fbbf24', text: '#fffbeb', pip: '#fffbeb', pipOne: '#fde68a' },
    20: { body: '#881337', edge: '#fb7185', text: '#fff1f2', pip: '#fff1f2', pipOne: '#fda4af' },
  };

  const DICE_SKINS = [
    {
      id: 'classic',
      name: 'Clásico · Estudio',
      desc: 'Acrílico brillante con puntos rojos y colores joya',
      roughness: 0.20,
      metalness: 0.06,
      transparent: false,
      opacity: 1.0,
      emissive: false,
      edgeOpacity: 0.72,
      swatch: 'linear-gradient(135deg,#f8fafc 0%,#cbd5e1 48%,#1e3a8a 100%)',
    },
    {
      id: 'wood',
      name: 'Madera Tallada',
      desc: 'Vetas de nogal satinado con grabados en oro cálido',
      roughness: 0.62,
      metalness: 0.04,
      transparent: false,
      opacity: 1.0,
      emissive: false,
      edgeOpacity: 0.55,
      swatch: 'linear-gradient(135deg,#9a6338 0%,#6c3f1d 52%,#3e220e 100%)',
    },
    {
      id: 'crystal',
      name: 'Cristal Gema',
      desc: 'Traslúcido con destellos internos y aristas luminosas',
      roughness: 0.05,
      metalness: 0.16,
      transparent: true,
      opacity: 0.86,
      emissive: false,
      edgeOpacity: 0.62,
      swatch: 'linear-gradient(135deg,rgba(165,243,252,.92) 0%,rgba(56,189,248,.65) 55%,rgba(99,102,241,.85) 100%)',
    },
    {
      id: 'metal',
      name: 'Metal Forjado',
      desc: 'Acero y titanio cepillado con reflejos metálicos',
      roughness: 0.20,
      metalness: 0.88,
      transparent: false,
      opacity: 1.0,
      emissive: false,
      edgeOpacity: 0.78,
      swatch: 'linear-gradient(135deg,#f1f5f9 0%,#94a3b8 42%,#334155 78%,#64748b 100%)',
    },
    {
      id: 'neon',
      name: 'Neón Cyber',
      desc: 'Carbono oscuro con bordes y números incandescentes',
      roughness: 0.24,
      metalness: 0.25,
      transparent: false,
      opacity: 1.0,
      emissive: true,
      edgeOpacity: 0.98,
      swatch: 'linear-gradient(135deg,#050814 0%,#0f172a 55%,#22d3ee 100%)',
    },
    {
      id: 'marble',
      name: 'Mármol Real',
      desc: 'Vetas minerales pulidas con detalles en hoja de oro',
      roughness: 0.14,
      metalness: 0.12,
      transparent: false,
      opacity: 1.0,
      emissive: false,
      edgeOpacity: 0.65,
      swatch: 'linear-gradient(135deg,#e2e8f0 0%,#64748b 45%,#0f172a 85%,#fbbf24 100%)',
    },
  ];

  const DICE_ACCENTS = [
    { id: 'by_type', name: 'Por dado',  hex: '#22d3ee', body: null,      edge: null,      text: null,      pipOne: null },
    { id: 'ivory',   name: 'Marfil',    hex: '#f8fafc', body: '#f1f5f9', edge: '#e2e8f0', text: '#0f172a', pipOne: '#dc2626' },
    { id: 'gold',    name: 'Oro',       hex: '#fbbf24', body: '#b45309', edge: '#fcd34d', text: '#fef3c7', pipOne: '#fde68a' },
    { id: 'cyan',    name: 'Cian',      hex: '#22d3ee', body: '#0e7490', edge: '#67e8f9', text: '#ecfeff', pipOne: '#a5f3fc' },
    { id: 'emerald', name: 'Esmeralda', hex: '#34d399', body: '#065f46', edge: '#6ee7b7', text: '#ecfdf5', pipOne: '#a7f3d0' },
    { id: 'ruby',    name: 'Rubí',      hex: '#fb7185', body: '#9f1239', edge: '#fda4af', text: '#fff1f2', pipOne: '#fecdd3' },
  ];

  const TABLE_MATS = [
    {
      id: 'studio',
      name: 'Estudio Azul',
      desc: 'Fieltro equilibrado',
      friction: 0.36,
      restitution: 0.44,
      ringColor: '#38bdf8',
      ringOpacity: 0.16,
      hemiSky: '#dbeafe',
      hemiGround: '#0f172a',
      rimLeft: '#22d3ee',
      rimRight: '#818cf8',
      floorBase: '#0b1e2e',
      floorMid: '#0f2c42',
      floorLine: '#38bdf8',
      swatch: 'radial-gradient(circle at 50% 40%,#143c54 0%,#081926 70%,#040b14 100%)',
    },
    {
      id: 'casino',
      name: 'Casino Verde',
      desc: 'Paño suave con mayor agarre',
      friction: 0.44,
      restitution: 0.38,
      ringColor: '#fbbf24',
      ringOpacity: 0.24,
      hemiSky: '#dcfce7',
      hemiGround: '#052e16',
      rimLeft: '#34d399',
      rimRight: '#fbbf24',
      floorBase: '#0a3322',
      floorMid: '#0f4c32',
      floorLine: '#fbbf24',
      swatch: 'radial-gradient(circle at 50% 40%,#145c3c 0%,#093320 72%,#051b11 100%)',
    },
    {
      id: 'tavern',
      name: 'Taberna Madera',
      desc: 'Tablones rústicos con rebote vivo',
      friction: 0.30,
      restitution: 0.50,
      ringColor: '#f59e0b',
      ringOpacity: 0.18,
      hemiSky: '#fef3c7',
      hemiGround: '#29150a',
      rimLeft: '#fb923c',
      rimRight: '#fbbf24',
      floorBase: '#331c0e',
      floorMid: '#4c2a15',
      floorLine: '#d97706',
      swatch: 'linear-gradient(135deg,#5a3319 0%,#3a1f0f 55%,#241208 100%)',
    },
    {
      id: 'neon',
      name: 'Arena Neón',
      desc: 'Rejilla cyber de alto contraste',
      friction: 0.32,
      restitution: 0.48,
      ringColor: '#22d3ee',
      ringOpacity: 0.34,
      hemiSky: '#e0e7ff',
      hemiGround: '#0a0518',
      rimLeft: '#22d3ee',
      rimRight: '#e879f9',
      floorBase: '#060713',
      floorMid: '#110f29',
      floorLine: '#22d3ee',
      swatch: 'radial-gradient(circle at 50% 45%,#1d1140 0%,#08091a 68%,#020309 100%)',
    },
    {
      id: 'royal',
      name: 'Terciopelo Real',
      desc: 'Superficie densa de gran control',
      friction: 0.48,
      restitution: 0.36,
      ringColor: '#fcd34d',
      ringOpacity: 0.25,
      hemiSky: '#fae8ff',
      hemiGround: '#1e0b2e',
      rimLeft: '#c084fc',
      rimRight: '#fbbf24',
      floorBase: '#210c34',
      floorMid: '#371454',
      floorLine: '#fcd34d',
      swatch: 'radial-gradient(circle at 50% 40%,#431866 0%,#220c36 72%,#11051d 100%)',
    },
    {
      id: 'slate',
      name: 'Pizarra Minimal',
      desc: 'Piedra lisa con deslizamiento rápido',
      friction: 0.28,
      restitution: 0.54,
      ringColor: '#94a3b8',
      ringOpacity: 0.16,
      hemiSky: '#f1f5f9',
      hemiGround: '#0f172a',
      rimLeft: '#cbd5e1',
      rimRight: '#64748b',
      floorBase: '#18202c',
      floorMid: '#242f3f',
      floorLine: '#94a3b8',
      swatch: 'radial-gradient(circle at 50% 40%,#2d3848 0%,#1a222d 70%,#0f141c 100%)',
    },
  ];

  function sanitizeSkin(id) {
    return DICE_SKINS.some(function (s) { return s.id === id; }) ? id : 'classic';
  }

  function sanitizeMat(id) {
    return TABLE_MATS.some(function (m) { return m.id === id; }) ? id : 'studio';
  }

  function sanitizeAccent(id) {
    return DICE_ACCENTS.some(function (a) { return a.id === id; }) ? id : 'by_type';
  }

  function getSkin(id) {
    const clean = sanitizeSkin(id);
    return DICE_SKINS.find(function (s) { return s.id === clean; }) || DICE_SKINS[0];
  }

  function getMat(id) {
    const clean = sanitizeMat(id);
    return TABLE_MATS.find(function (m) { return m.id === clean; }) || TABLE_MATS[0];
  }

  function getAccent(id) {
    const clean = sanitizeAccent(id);
    return DICE_ACCENTS.find(function (a) { return a.id === clean; }) || DICE_ACCENTS[0];
  }

  function resolveDiePalette(sides, skinId, accentId) {
    const base = BASE_DIE_COLORS[sides] || BASE_DIE_COLORS[6];
    const skin = sanitizeSkin(skinId);
    const accent = getAccent(accentId);

    const body = accent.body || base.body;
    const edge = accent.edge || base.edge;
    const text = accent.text || base.text;
    const pip = accent.body ? accent.text : base.pip;
    const pipOne = accent.pipOne || base.pipOne;

    if (skin === 'wood') {
      return {
        body: accent.id === 'by_type' ? (sides === 6 ? '#7b4823' : '#5e3518') : body,
        edge: accent.id === 'by_type' ? '#f5c27b' : edge,
        text: '#fef3c7',
        pip: '#fef3c7',
        pipOne: '#fbbf24',
      };
    }
    if (skin === 'crystal') {
      return {
        body: accent.id === 'by_type' ? (sides === 6 ? '#0ea5e9' : body) : body,
        edge: accent.id === 'by_type' ? (sides === 6 ? '#bae6fd' : edge) : edge,
        text: '#ffffff',
        pip: '#ffffff',
        pipOne: '#fde047',
      };
    }
    if (skin === 'metal') {
      return {
        body: accent.id === 'by_type' ? (sides === 6 ? '#64748b' : body) : (accent.id === 'ivory' ? '#cbd5e1' : body),
        edge: accent.id === 'by_type' ? '#e2e8f0' : edge,
        text: accent.id === 'ivory' ? '#0f172a' : '#f8fafc',
        pip: accent.id === 'ivory' ? '#0f172a' : '#f8fafc',
        pipOne: '#fbbf24',
      };
    }
    if (skin === 'neon') {
      const glow = accent.id === 'by_type' ? (sides === 6 ? '#22d3ee' : base.edge) : accent.hex;
      return {
        body: '#090d18',
        edge: glow,
        text: glow,
        pip: glow,
        pipOne: '#f472b6',
      };
    }
    if (skin === 'marble') {
      return {
        body: accent.id === 'by_type' ? (sides === 6 ? '#e5e7eb' : body) : body,
        edge: accent.id === 'by_type' ? '#d4af37' : edge,
        text: (accent.id === 'by_type' && sides === 6) || accent.id === 'ivory' ? '#1e293b' : '#fef3c7',
        pip: (accent.id === 'by_type' && sides === 6) || accent.id === 'ivory' ? '#1e293b' : '#fef3c7',
        pipOne: '#d97706',
      };
    }

    return { body: body, edge: edge, text: text, pip: pip, pipOne: pipOne };
  }

  function hexToRgba(hex, alpha) {
    if (typeof hex !== 'string') return 'rgba(34,211,238,' + alpha + ')';
    const clean = hex.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 'rgba(34,211,238,' + alpha + ')';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function paintFaceBackground(ctx, size, skinId, pal, seed) {
    const rng = seededRand(seed || 101);
    ctx.fillStyle = pal.body;
    ctx.fillRect(0, 0, size, size);

    if (skinId === 'wood') {
      for (let i = 0; i < 34; i++) {
        const yBase = (i / 34) * size;
        ctx.beginPath();
        ctx.moveTo(0, yBase);
        for (let x = 0; x <= size; x += 24) {
          const wave = Math.sin(x * 0.025 + i * 0.45) * (4 + rng() * 4);
          ctx.lineTo(x, yBase + wave);
        }
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(36,18,6,0.34)' : 'rgba(245,194,123,0.12)';
        ctx.lineWidth = 2 + rng() * 3.5;
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(251,191,36,0.22)';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, size - 20, size - 20);
      return;
    }

    if (skinId === 'crystal') {
      const g = ctx.createRadialGradient(size * 0.34, size * 0.28, 12, size * 0.5, size * 0.5, size * 0.78);
      g.addColorStop(0, 'rgba(255,255,255,0.44)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0.20)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      // Destello suave de faceta interna (sin marco cuadrado rígido)
      const glint = ctx.createLinearGradient(0, 0, size * 0.7, size * 0.7);
      glint.addColorStop(0, 'rgba(255,255,255,0.26)');
      glint.addColorStop(0.55, 'rgba(255,255,255,0.04)');
      glint.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glint;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(size * 0.74, 0);
      ctx.lineTo(0, size * 0.68);
      ctx.closePath();
      ctx.fill();
      // Brillo interior redondeado sutil
      const pad = 20;
      const r = 34;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(size - pad - r, pad);
      ctx.quadraticCurveTo(size - pad, pad, size - pad, pad + r);
      ctx.lineTo(size - pad, size - pad - r);
      ctx.quadraticCurveTo(size - pad, size - pad, size - pad - r, size - pad);
      ctx.lineTo(pad + r, size - pad);
      ctx.quadraticCurveTo(pad, size - pad, pad, size - pad - r);
      ctx.lineTo(pad, pad + r);
      ctx.quadraticCurveTo(pad, pad, pad + r, pad);
      ctx.closePath();
      ctx.stroke();
      return;
    }

    if (skinId === 'metal') {
      const g = ctx.createLinearGradient(0, 0, size, size);
      g.addColorStop(0, 'rgba(255,255,255,0.36)');
      g.addColorStop(0.48, 'rgba(255,255,255,0.04)');
      g.addColorStop(1, 'rgba(255,255,255,0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(0, y, size, 1.5);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, size - 20, size - 20);
      return;
    }

    if (skinId === 'neon') {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, size, size);
      // Trama carbono sutil
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let y = 0; y < size; y += 16) {
        for (let x = (y % 32 === 0 ? 0 : 8); x < size; x += 16) {
          ctx.fillRect(x, y, 6, 6);
        }
      }
      const glowBg = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size * 0.48);
      glowBg.addColorStop(0, hexToRgba(pal.edge, 0.20));
      glowBg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowBg;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 9;
      ctx.shadowColor = pal.edge;
      ctx.shadowBlur = 14;
      ctx.strokeRect(14, 14, size - 28, size - 28);
      ctx.shadowBlur = 0;
      return;
    }

    if (skinId === 'marble') {
      const g = ctx.createRadialGradient(size * 0.4, size * 0.35, 16, size * 0.5, size * 0.5, size * 0.72);
      g.addColorStop(0, 'rgba(255,255,255,0.26)');
      g.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      for (let v = 0; v < 7; v++) {
        ctx.beginPath();
        let x = 0;
        let y = rng() * size;
        ctx.moveTo(x, y);
        while (x < size) {
          x += 20;
          y += (rng() - 0.5) * 34;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = v % 3 === 0 ? 'rgba(212,175,55,0.42)' : 'rgba(148,163,184,0.34)';
        ctx.lineWidth = v % 3 === 0 ? 2.2 : (1.5 + rng() * 3.2);
        ctx.stroke();
      }
      return;
    }

    // Classic
    const cg = ctx.createRadialGradient(size * 0.42, size * 0.36, 14, size * 0.5, size * 0.5, size * 0.72);
    cg.addColorStop(0, 'rgba(255,255,255,0.22)');
    cg.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, size, size);
  }

  function paintNeonBorderEmissive(ctx, size, color) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
    const glowEm = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.45);
    glowEm.addColorStop(0, hexToRgba(color, 0.14));
    glowEm.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowEm;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.shadowColor = color;
    ctx.shadowBlur = 13;
    ctx.strokeRect(14, 14, size - 28, size - 28);
    ctx.shadowBlur = 0;
  }

  function drawD6FaceCanvas(value, skinId, accentId) {
    const size = 256;
    const skin = sanitizeSkin(skinId);
    const pal = resolveDiePalette(6, skin, accentId);
    const mapCanvas = makeCanvas(size, size);
    const ctx = mapCanvas.getContext('2d');
    paintFaceBackground(ctx, size, skin, pal, value * 37 + 11);

    const lo = size * 0.28;
    const mid = size * 0.5;
    const hi = size * 0.72;
    const layouts = {
      1: [[mid, mid]],
      2: [[lo, lo], [hi, hi]],
      3: [[lo, lo], [mid, mid], [hi, hi]],
      4: [[lo, lo], [hi, lo], [lo, hi], [hi, hi]],
      5: [[lo, lo], [hi, lo], [mid, mid], [lo, hi], [hi, hi]],
      6: [[lo, lo], [hi, lo], [lo, mid], [hi, mid], [lo, hi], [hi, hi]],
    };
    const pts = layouts[value] || layouts[1];
    const pipR = value === 1 ? 28 : 21;
    const pipColor = value === 1 ? pal.pipOne : pal.pip;

    let emissiveCanvas = null;
    let ectx = null;
    if (skin === 'neon') {
      emissiveCanvas = makeCanvas(size, size);
      ectx = emissiveCanvas.getContext('2d');
      paintNeonBorderEmissive(ectx, size, pal.edge);
    }

    pts.forEach(function (pt) {
      const x = pt[0];
      const y = pt[1];
      if (skin === 'neon') {
        ctx.shadowColor = pipColor;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(x, y, pipR, 0, Math.PI * 2);
        ctx.fillStyle = pipColor;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.beginPath();
        ctx.arc(x, y, pipR, 0, Math.PI * 2);
        ctx.fillStyle = pipColor;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, pipR * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fill();

        ectx.shadowColor = pipColor;
        ectx.shadowBlur = 13;
        ectx.beginPath();
        ectx.arc(x, y, pipR, 0, Math.PI * 2);
        ectx.fillStyle = pipColor;
        ectx.fill();
        ectx.shadowBlur = 0;
      } else {
        ctx.beginPath();
        ctx.arc(x + 1.5, y + 2.5, pipR + 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, pipR, 0, Math.PI * 2);
        ctx.fillStyle = pipColor;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - pipR * 0.28, y - pipR * 0.28, pipR * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fill();
      }
    });

    return { mapCanvas: mapCanvas, emissiveCanvas: emissiveCanvas };
  }

  function drawPolyFaceCanvas(label, sides, skinId, accentId) {
    const size = 256;
    const skin = sanitizeSkin(skinId);
    const pal = resolveDiePalette(sides, skin, accentId);
    const mapCanvas = makeCanvas(size, size);
    const ctx = mapCanvas.getContext('2d');
    const numSeed = (parseInt(label, 10) || 1) * 53 + sides * 7;
    paintFaceBackground(ctx, size, skin, pal, numSeed);

    const txt = String(label);
    let fontSize = 112;
    if (sides === 20) fontSize = txt.length > 1 ? 74 : 84;
    else if (sides === 12) fontSize = txt.length > 1 ? 80 : 92;
    else if (sides === 10) fontSize = txt.length > 1 ? 68 : 78;
    else if (sides === 8) fontSize = 78;
    else if (sides === 4) fontSize = 86;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fontSize + 'px Inter, system-ui, sans-serif';

    let emissiveCanvas = null;
    if (skin === 'neon') {
      const neonFontSize = Math.round(fontSize * 0.94);
      const neonFont = '800 ' + neonFontSize + 'px Inter, system-ui, sans-serif';
      const underlineY = size / 2 + neonFontSize * 0.44;
      ctx.font = neonFont;

      // Halo de neón coloreado
      ctx.shadowColor = pal.edge;
      ctx.shadowBlur = 14;
      ctx.fillStyle = pal.edge;
      ctx.fillText(txt, size / 2, size / 2);
      if (sides > 6 && (txt === '6' || txt === '9')) {
        ctx.shadowBlur = 10;
        ctx.fillRect(size / 2 - 20, underlineY, 40, 6);
      }
      ctx.shadowBlur = 0;

      // Cuerpo nítido saturado
      ctx.fillStyle = pal.edge;
      ctx.fillText(txt, size / 2, size / 2);
      if (sides > 6 && (txt === '6' || txt === '9')) {
        ctx.fillRect(size / 2 - 20, underlineY, 40, 6);
      }

      // Núcleo luminoso translúcido
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.fillText(txt, size / 2, size / 2);
      if (sides > 6 && (txt === '6' || txt === '9')) {
        ctx.fillRect(size / 2 - 20, underlineY, 40, 6);
      }

      emissiveCanvas = makeCanvas(size, size);
      const ectx = emissiveCanvas.getContext('2d');
      paintNeonBorderEmissive(ectx, size, pal.edge);
      ectx.textAlign = 'center';
      ectx.textBaseline = 'middle';
      ectx.font = neonFont;
      ectx.shadowColor = pal.edge;
      ectx.shadowBlur = 13;
      ectx.fillStyle = pal.edge;
      ectx.fillText(txt, size / 2, size / 2);
      if (sides > 6 && (txt === '6' || txt === '9')) {
        ectx.shadowBlur = 10;
        ectx.fillRect(size / 2 - 20, underlineY, 40, 6);
      }
      ectx.shadowBlur = 0;

      ectx.fillStyle = pal.edge;
      ectx.fillText(txt, size / 2, size / 2);
      if (sides > 6 && (txt === '6' || txt === '9')) {
        ectx.fillRect(size / 2 - 20, underlineY, 40, 6);
      }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(txt, size / 2 + 3, size / 2 + 4);
      ctx.fillStyle = pal.text;
      ctx.fillText(txt, size / 2, size / 2);
      if (sides > 6 && (txt === '6' || txt === '9')) {
        ctx.fillStyle = pal.edge;
        ctx.fillRect(size / 2 - 22, size / 2 + fontSize * 0.44, 44, 7);
      }
    }

    return { mapCanvas: mapCanvas, emissiveCanvas: emissiveCanvas };
  }

  function drawMatFloorCanvas(matId) {
    const mat = getMat(matId);
    const size = 512;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = seededRand(777 + mat.id.length * 13);

    const rg = ctx.createRadialGradient(size / 2, size / 2, 24, size / 2, size / 2, size * 0.62);
    rg.addColorStop(0, mat.floorMid);
    rg.addColorStop(1, mat.floorBase);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);

    if (mat.id === 'tavern') {
      const planks = 8;
      const ph = size / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,200,120,0.06)';
        ctx.fillRect(0, i * ph, size, ph);
        ctx.fillStyle = 'rgba(15,8,3,0.48)';
        ctx.fillRect(0, i * ph, size, 3);
        for (let j = 0; j < 10; j++) {
          ctx.beginPath();
          ctx.moveTo(0, i * ph + (j / 10) * ph);
          ctx.lineTo(size, i * ph + ((j + (rng() - 0.5)) / 10) * ph);
          ctx.strokeStyle = 'rgba(20,10,4,0.2)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    } else if (mat.id === 'neon') {
      ctx.strokeStyle = 'rgba(34,211,238,0.18)';
      ctx.lineWidth = 1.5;
      for (let p = 0; p <= size; p += 32) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
      }
    } else if (mat.id === 'casino' || mat.id === 'royal' || mat.id === 'studio') {
      // Micro-trama de fieltro
      for (let i = 0; i < 1600; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(x, y, 2, 2);
      }
    } else if (mat.id === 'slate') {
      for (let i = 0; i < 900; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 4 + rng() * 14;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(x, y, w, 2);
      }
    }

    return c;
  }

  function drawStudioEnvCanvas() {
    const w = 256;
    const h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#dbeafe');
    bg.addColorStop(0.45, '#334155');
    bg.addColorStop(0.55, '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Paneles luminosos de estudio para reflejos en metal y cristal
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(36, 12, 60, 20);
    ctx.fillStyle = 'rgba(103,232,249,0.75)';
    ctx.fillRect(150, 18, 72, 18);
    ctx.fillStyle = 'rgba(251,191,36,0.55)';
    ctx.fillRect(96, 40, 48, 12);
    return c;
  }

  const JENGA_FACES = [
    { id: 1, name: 'Rojo',     hex: '#ef4444', dark: '#991b1b', text: '#ffffff' },
    { id: 2, name: 'Azul',     hex: '#3b82f6', dark: '#1e3a8a', text: '#ffffff' },
    { id: 3, name: 'Verde',    hex: '#22c55e', dark: '#14532d', text: '#ffffff' },
    { id: 4, name: 'Amarillo', hex: '#eab308', dark: '#a16207', text: '#0f172a' },
    { id: 5, name: 'Naranja',  hex: '#f97316', dark: '#9a3412', text: '#ffffff' },
    { id: 6, name: 'Morado',   hex: '#a855f7', dark: '#581c87', text: '#ffffff' },
  ];

  function getJengaFace(val) {
    const idx = parseInt(val, 10) - 1;
    if (idx >= 0 && idx < JENGA_FACES.length) return JENGA_FACES[idx];
    return JENGA_FACES[0];
  }

  function roundedRectPath(ctx, pad, size, r) {
    ctx.beginPath();
    ctx.moveTo(pad + r, pad);
    ctx.lineTo(size - pad - r, pad);
    ctx.quadraticCurveTo(size - pad, pad, size - pad, pad + r);
    ctx.lineTo(size - pad, size - pad - r);
    ctx.quadraticCurveTo(size - pad, size - pad, size - pad - r, size - pad);
    ctx.lineTo(pad + r, size - pad);
    ctx.quadraticCurveTo(pad, size - pad, pad, size - pad - r);
    ctx.lineTo(pad, pad + r);
    ctx.quadraticCurveTo(pad, pad, pad + r, pad);
    ctx.closePath();
  }

  function drawJengaFaceCanvas(faceId, skinId) {
    const size = 256;
    const face = getJengaFace(faceId);
    const skin = sanitizeSkin(skinId);
    const rng = seededRand(face.id * 97 + 13);
    const mapCanvas = makeCanvas(size, size);
    const ctx = mapCanvas.getContext('2d');
    const pad = 8;
    const r = 16;
    let emissiveCanvas = null;

    if (skin === 'neon') {
      // Fondo oscuro con tinte neón vivo ocupando casi toda la cara
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, size, size);

      roundedRectPath(ctx, pad, size, r);
      ctx.fillStyle = hexToRgba(face.hex, 0.36);
      ctx.fill();

      // Trama carbono muy sutil
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let y = 0; y < size; y += 16) {
        for (let x = (y % 32 === 0 ? 0 : 8); x < size; x += 16) {
          ctx.fillRect(x, y, 5, 5);
        }
      }

      // Borde neón saturado cerca de la orilla
      roundedRectPath(ctx, 10, size, 14);
      ctx.strokeStyle = face.hex;
      ctx.lineWidth = 9;
      ctx.shadowColor = face.hex;
      ctx.shadowBlur = 13;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Texto neón equilibrado (color saturado + núcleo translúcido)
      const label = face.name.toUpperCase();
      const fontSize = label.length >= 8 ? 38 : (label.length >= 7 ? 42 : 50);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + fontSize + 'px Inter, system-ui, sans-serif';
      ctx.shadowColor = face.hex;
      ctx.shadowBlur = 12;
      ctx.fillStyle = face.hex;
      ctx.fillText(label, size / 2, size / 2);
      ctx.shadowBlur = 0;
      ctx.fillStyle = face.hex;
      ctx.fillText(label, size / 2, size / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.fillText(label, size / 2, size / 2);

      emissiveCanvas = makeCanvas(size, size);
      const ectx = emissiveCanvas.getContext('2d');
      ectx.fillStyle = '#000000';
      ectx.fillRect(0, 0, size, size);
      const glowEm = ectx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.56);
      glowEm.addColorStop(0, hexToRgba(face.hex, 0.24));
      glowEm.addColorStop(1, 'rgba(0,0,0,0)');
      ectx.fillStyle = glowEm;
      ectx.fillRect(0, 0, size, size);
      roundedRectPath(ectx, 10, size, 14);
      ectx.strokeStyle = face.hex;
      ectx.lineWidth = 8;
      ectx.shadowColor = face.hex;
      ectx.shadowBlur = 12;
      ectx.stroke();
      ectx.shadowBlur = 0;
      ectx.textAlign = 'center';
      ectx.textBaseline = 'middle';
      ectx.font = '900 ' + fontSize + 'px Inter, system-ui, sans-serif';
      ectx.shadowColor = face.hex;
      ectx.shadowBlur = 12;
      ectx.fillStyle = face.hex;
      ectx.fillText(label, size / 2, size / 2);
      ectx.shadowBlur = 0;
      ectx.fillStyle = face.hex;
      ectx.fillText(label, size / 2, size / 2);

      return { mapCanvas: mapCanvas, emissiveCanvas: emissiveCanvas };
    }

    // Orilla fina según material (madera fina en wood, tono oscuro sutil en los demás)
    ctx.fillStyle = skin === 'wood' ? '#7a4a24' : face.dark;
    ctx.fillRect(0, 0, size, size);

    // Superficie amplia del color Jenga
    const pg = ctx.createLinearGradient(pad, pad, size - pad, size - pad);
    if (skin === 'metal') {
      pg.addColorStop(0, face.hex);
      pg.addColorStop(0.5, face.dark);
      pg.addColorStop(1, face.hex);
    } else {
      pg.addColorStop(0, face.hex);
      pg.addColorStop(1, face.dark);
    }
    roundedRectPath(ctx, pad, size, r);
    ctx.fillStyle = pg;
    ctx.fill();

    if (skin === 'wood') {
      for (let i = 0; i < 28; i++) {
        const yBase = pad + (i / 28) * (size - pad * 2);
        ctx.beginPath();
        ctx.moveTo(pad, yBase);
        for (let x = pad; x <= size - pad; x += 24) {
          ctx.lineTo(x, yBase + Math.sin(x * 0.025 + i * 0.45) * (3 + rng() * 3));
        }
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(36,18,6,0.22)' : 'rgba(255,235,195,0.14)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (skin === 'crystal') {
      const sheen = ctx.createRadialGradient(size * 0.34, size * 0.28, 12, size * 0.5, size * 0.5, size * 0.72);
      sheen.addColorStop(0, 'rgba(255,255,255,0.46)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.08)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
      roundedRectPath(ctx, pad, size, r);
      ctx.fillStyle = sheen;
      ctx.fill();
      // Faceta diagonal suave
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(pad, pad);
      ctx.lineTo(size * 0.68, pad);
      ctx.lineTo(pad, size * 0.64);
      ctx.closePath();
      ctx.fill();
    } else if (skin === 'metal') {
      for (let y = pad; y < size - pad; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(pad, y, size - pad * 2, 1.5);
      }
      const mSheen = ctx.createLinearGradient(0, 0, size, size);
      mSheen.addColorStop(0, 'rgba(255,255,255,0.28)');
      mSheen.addColorStop(0.5, 'rgba(255,255,255,0)');
      mSheen.addColorStop(1, 'rgba(255,255,255,0.22)');
      roundedRectPath(ctx, pad, size, r);
      ctx.fillStyle = mSheen;
      ctx.fill();
    } else if (skin === 'marble') {
      for (let v = 0; v < 7; v++) {
        ctx.beginPath();
        let x = pad;
        let y = pad + rng() * (size - pad * 2);
        ctx.moveTo(x, y);
        while (x < size - pad) {
          x += 20;
          y += (rng() - 0.5) * 30;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = v % 3 === 0 ? 'rgba(212,175,55,0.44)' : 'rgba(255,255,255,0.24)';
        ctx.lineWidth = v % 3 === 0 ? 2.4 : (1.5 + rng() * 2.5);
        ctx.stroke();
      }
    } else {
      // Classic acrílico brillante
      const sheen = ctx.createRadialGradient(size * 0.36, size * 0.3, 10, size * 0.5, size * 0.5, size * 0.62);
      sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      roundedRectPath(ctx, pad, size, r);
      ctx.fillStyle = sheen;
      ctx.fill();
    }

    roundedRectPath(ctx, pad, size, r);
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Nombre del color nítido
    const label = face.name.toUpperCase();
    const fontSize = label.length >= 8 ? 38 : (label.length >= 7 ? 42 : 50);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fontSize + 'px Inter, system-ui, sans-serif';
    ctx.fillStyle = face.text === '#0f172a' ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.42)';
    ctx.fillText(label, size / 2 + 2, size / 2 + 3);
    ctx.fillStyle = face.text;
    ctx.fillText(label, size / 2, size / 2);

    return { mapCanvas: mapCanvas, emissiveCanvas: null };
  }

  return {
    DICE_SKINS: DICE_SKINS,
    DICE_ACCENTS: DICE_ACCENTS,
    TABLE_MATS: TABLE_MATS,
    JENGA_FACES: JENGA_FACES,
    getJengaFace: getJengaFace,
    drawJengaFaceCanvas: drawJengaFaceCanvas,
    sanitizeSkin: sanitizeSkin,
    sanitizeMat: sanitizeMat,
    sanitizeAccent: sanitizeAccent,
    getSkin: getSkin,
    getMat: getMat,
    getAccent: getAccent,
    resolveDiePalette: resolveDiePalette,
    drawD6FaceCanvas: drawD6FaceCanvas,
    drawPolyFaceCanvas: drawPolyFaceCanvas,
    drawMatFloorCanvas: drawMatFloorCanvas,
    drawStudioEnvCanvas: drawStudioEnvCanvas,
  };
})();
