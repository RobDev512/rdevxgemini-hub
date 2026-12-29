/**
 * =========================================================================
 * RULETA UNIVERSAL v3.5 · MOTOR GRÁFICO CANVAS ULTRA-HD, ANILLOS CONCÉNTRICOS, MATERIALES Y FÍSICA
 * (window.RULETA_WHEEL)
 * - Agrupación inteligente de 1 a 8 ruletas en máximo 4 ruedas concéntricas (máx. 2 anillos por rueda):
 *   • 1 -> [[0]]                     (1 rueda, 1 anillo)
 *   • 2 -> [[0, 1]]                  (1 rueda, 2 anillos)
 *   • 3 -> [[0, 1], [2]]             (2 ruedas: 2 + 1)
 *   • 4 -> [[0, 1], [2, 3]]          (2 ruedas: 2 + 2)
 *   • 5 -> [[0, 1], [2, 3], [4]]     (3 ruedas: 2 + 2 + 1)
 *   • 6 -> [[0, 1], [2, 3], [4, 5]]  (3 ruedas: 2 + 2 + 2)
 *   • 7 -> [[0,1],[2,3],[4,5],[6]]   (4 ruedas: 2 + 2 + 2 + 1)
 *   • 8 -> [[0,1],[2,3],[4,5],[6,7]] (4 ruedas: 2 + 2 + 2 + 2)
 * - Rebanadas proporcionales por peso (×1..×20) y selección ponderada exacta
 * - Física polígono ↔ pivotes en tiempo real en cada anillo (exterior e interiores)
 * =========================================================================
 */
(function () {
  'use strict';

  const PALETTES = [
    // R1: Índigo / Rosa / Ámbar / Violeta
    ['#6366f1', '#ec4899', '#f59e0b', '#8b5cf6', '#f43f5e', '#f97316', '#a855f7', '#e11d48', '#3b82f6', '#d946ef'],
    // R2: Cian / Esmeralda / Azul / Turquesa
    ['#06b6d4', '#10b981', '#3b82f6', '#14b8a6', '#0284c7', '#059669', '#0ea5e9', '#22c55e'],
    // R3: Ámbar / Naranja / Coral / Dorado
    ['#f59e0b', '#f97316', '#eab308', '#ef4444', '#fb923c', '#d97706', '#f43f5e', '#fbbf24'],
    // R4: Esmeralda / Lima / Jade / Cian
    ['#10b981', '#22c55e', '#14b8a6', '#84cc16', '#059669', '#06b6d4', '#16a34a', '#2dd4bf'],
    // R5: Fucsia / Violeta / Rosa / Púrpura
    ['#ec4899', '#a855f7', '#d946ef', '#f43f5e', '#8b5cf6', '#e11d48', '#c026d3', '#fb7185'],
    // R6: Cielo / Azul Real / Índigo / Turquesa
    ['#38bdf8', '#3b82f6', '#6366f1', '#06b6d4', '#0284c7', '#818cf8', '#0ea5e9', '#2dd4bf'],
    // R7: Violeta / Coral / Índigo / Púrpura
    ['#a855f7', '#fb7185', '#8b5cf6', '#f43f5e', '#c084fc', '#6366f1', '#e879f9', '#fb923c'],
    // R8: Lima / Verde / Turquesa / Cielo
    ['#84cc16', '#22c55e', '#14b8a6', '#38bdf8', '#a3e635', '#10b981', '#06b6d4', '#4ade80'],
  ];

  const WHEEL_ACCENTS = [
    { hex: '#6366f1', text: '#a5b4fc', border: 'rgba(129, 140, 248, 0.45)', glow: 'rgba(250, 204, 21, 0.95)', dot: '#818cf8' },
    { hex: '#06b6d4', text: '#67e8f9', border: 'rgba(34, 211, 238, 0.48)', glow: 'rgba(103, 232, 249, 0.95)', dot: '#22d3ee' },
    { hex: '#f59e0b', text: '#fcd34d', border: 'rgba(251, 191, 36, 0.48)', glow: 'rgba(253, 224, 71, 0.95)', dot: '#fbbf24' },
    { hex: '#10b981', text: '#6ee7b7', border: 'rgba(52, 211, 153, 0.48)', glow: 'rgba(110, 231, 183, 0.95)', dot: '#34d399' },
    { hex: '#ec4899', text: '#f9a8d4', border: 'rgba(244, 114, 182, 0.48)', glow: 'rgba(249, 168, 212, 0.95)', dot: '#f472b6' },
    { hex: '#38bdf8', text: '#bae6fd', border: 'rgba(125, 211, 252, 0.48)', glow: 'rgba(186, 230, 253, 0.95)', dot: '#38bdf8' },
    { hex: '#a855f7', text: '#d8b4fe', border: 'rgba(192, 132, 252, 0.48)', glow: 'rgba(216, 180, 254, 0.95)', dot: '#c084fc' },
    { hex: '#84cc16', text: '#bef264', border: 'rgba(163, 230, 53, 0.48)', glow: 'rgba(190, 242, 100, 0.95)', dot: '#a3e635' },
  ];

  const OUTER_PTR_SHAPE = [
    [24, 53], [6, 16], [5.2, 11], [8, 7.2], [12, 6],
    [36, 6], [40, 7.2], [42.8, 11], [42, 16],
  ];
  const PTR_MAX_DEG = 85;
  const PTR_STEP_DEG = 0.5;

  let deps = null;
  let mainCtx = null;
  let mainCanvasSize = 440;
  let mainOuterPtrGeom = null;
  let mainZoneCache = { key: '', zones: {} };

  // Hasta 2 slots para modo 4..6 ruletas (Rueda A y Rueda B concéntricas)
  let multiSlots = [];
  let resizeObservers = [];

  let idleRaf = null;
  let idleUntil = 0;
  let resizeRaf = null;
  let confettiParticles = [];
  let confettiAnimId = null;

  function secureRandom() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] / 4294967296;
    }
    return Math.random();
  }

  /**
   * Agrupa 1..8 ruletas en pares concéntricos (máximo 2 anillos por rueda, hasta 4 ruedas: A..D).
   */
  function getWheelGroups(wheelCount) {
    const n = Math.max(1, Math.min(8, Math.round(Number(wheelCount) || 1)));
    const groups = [];
    for (let i = 0; i < n; i += 2) {
      groups.push(i + 1 < n ? [i, i + 1] : [i]);
    }
    return groups;
  }

  function findWheelPlacement(wheelIdx) {
    const groups = getWheelGroups(deps ? deps.state.wheelCount : 1);
    for (let g = 0; g < groups.length; g++) {
      const ringPos = groups[g].indexOf(wheelIdx);
      if (ringPos !== -1) {
        return {
          groupIdx: g,
          ringPos,
          ringCount: groups[g].length,
          groupCount: groups.length,
        };
      }
    }
    return { groupIdx: 0, ringPos: 0, ringCount: 1, groupCount: 1 };
  }

  function getWheelDirection(wheelIdx) {
    const placement = findWheelPlacement(wheelIdx);
    // Alterna dirección entre anillos dentro de la misma rueda: Exterior ↻, Medio ↺, Interior ↻
    return placement.ringPos % 2 === 0 ? 1 : -1;
  }

  function getWheelAccent(wheelIdx) {
    return WHEEL_ACCENTS[wheelIdx % WHEEL_ACCENTS.length];
  }

  const VISUAL_THEMES = {
    studio: {
      id: 'studio',
      name: 'Estudio',
      desc: 'Neón oscuro clásico equilibrado',
      preview: ['#6366f1', '#ec4899', '#f59e0b', '#06b6d4', '#10b981'],
      rim: ['#334155', '#1e293b', '#0f172a'],
      rimStroke: null,
      sep: ['#0f172a', '#1e293b', '#080d1a'],
      hubFill: '#080d1a',
      sliceStroke: 'rgba(8, 13, 26, 0.65)',
      pinFill: '#f8fafc',
      pinStroke: 'rgba(8, 13, 26, 0.82)',
      emptyBg: '#0f172a',
      glowColor: 'rgba(6, 182, 212, 0.18)',
      highlightStroke: '#fef08a',
      finishedGrad: ['#0f172a', '#0d262b', '#0f1e36'],
      beamColors: ['rgba(251, 191, 36, 0.75)', 'rgba(34, 211, 238, 0.6)', 'rgba(251, 191, 36, 0.25)'],
      palettes: PALETTES,
    },
    neon: {
      id: 'neon',
      name: 'Neón',
      desc: 'Cyberpunk eléctrico de alto brillo',
      preview: ['#ff2a85', '#00f5d4', '#9b5de5', '#00bbf9', '#fee440'],
      rim: ['#3b0764', '#0f172a', '#083344'],
      rimStroke: 'rgba(0, 245, 212, 0.72)',
      sep: ['#09031a', '#1e1b4b', '#04020d'],
      hubFill: '#060312',
      sliceStroke: 'rgba(4, 2, 13, 0.82)',
      pinFill: '#00f5d4',
      pinStroke: 'rgba(4, 2, 13, 0.9)',
      emptyBg: '#09031a',
      glowColor: 'rgba(255, 42, 133, 0.28)',
      highlightStroke: '#ffffff',
      finishedGrad: ['#09031a', '#0d1b3d', '#042f2e'],
      beamColors: ['rgba(0, 245, 212, 0.9)', 'rgba(255, 42, 133, 0.75)', 'rgba(155, 93, 229, 0.35)'],
      palettes: [
        ['#ff2a85', '#00f5d4', '#9b5de5', '#00bbf9', '#fee440', '#f15bb5', '#39ff14', '#ff6b00', '#00e5ff', '#d946ef'],
        ['#00f5d4', '#00bbf9', '#7209b7', '#39ff14', '#00e5ff', '#4361ee', '#4cc9f0', '#b5179e'],
        ['#fee440', '#ff6b00', '#ff2a85', '#ffbe0b', '#fb5607', '#ff006e', '#f72585', '#ffd60a'],
        ['#39ff14', '#00f5d4', '#00bbf9', '#aaff00', '#06d6a0', '#00f0b5', '#00d4ff', '#80ffdb'],
        ['#f15bb5', '#9b5de5', '#ff2a85', '#c77dff', '#ff4d94', '#7b2cbf', '#e0aaff', '#ff006e'],
        ['#00bbf9', '#4cc9f0', '#4361ee', '#00f5d4', '#7209b7', '#4895ef', '#56cfe1', '#80ffdb'],
      ],
    },
    casino: {
      id: 'casino',
      name: 'Casino',
      desc: 'Terciopelo esmeralda, carmesí y oro',
      preview: ['#b91c1c', '#111827', '#047857', '#b45309', '#ca8a04'],
      rim: ['#fcd34d', '#b45309', '#78350f'],
      rimStroke: 'rgba(251, 191, 36, 0.85)',
      sep: ['#1c1917', '#451a03', '#041510'],
      hubFill: '#071c15',
      sliceStroke: 'rgba(251, 191, 36, 0.55)',
      pinFill: '#fde68a',
      pinStroke: 'rgba(69, 26, 3, 0.92)',
      emptyBg: '#062018',
      glowColor: 'rgba(245, 158, 11, 0.24)',
      highlightStroke: '#fef08a',
      finishedGrad: ['#041510', '#064e3b', '#1c1917'],
      beamColors: ['rgba(253, 224, 71, 0.88)', 'rgba(217, 119, 6, 0.65)', 'rgba(251, 191, 36, 0.25)'],
      palettes: [
        ['#b91c1c', '#111827', '#047857', '#b45309', '#991b1b', '#1e293b', '#065f46', '#ca8a04'],
        ['#065f46', '#0f172a', '#b45309', '#047857', '#991b1b', '#1f2937', '#a16207', '#0d9488'],
        ['#ca8a04', '#7f1d1d', '#1c1917', '#d97706', '#991b1b', '#064e3b', '#b45309', '#292524'],
        ['#047857', '#1e293b', '#a16207', '#7f1d1d', '#065f46', '#111827', '#ca8a04', '#14532d'],
        ['#9f1239', '#111827', '#b45309', '#881337', '#065f46', '#1c1917', '#d97706', '#7f1d1d'],
        ['#1e3a8a', '#111827', '#b45309', '#047857', '#172554', '#991b1b', '#ca8a04', '#1e293b'],
      ],
    },
    minimal: {
      id: 'minimal',
      name: 'Minimal',
      desc: 'Grafito limpio de alto contraste',
      preview: ['#27272a', '#52525b', '#0f766e', '#0369a1', '#64748b'],
      rim: ['#52525b', '#27272a', '#18181b'],
      rimStroke: 'rgba(226, 232, 240, 0.36)',
      sep: ['#18181b', '#27272a', '#09090b'],
      hubFill: '#09090b',
      sliceStroke: 'rgba(255, 255, 255, 0.16)',
      pinFill: '#e4e4e7',
      pinStroke: 'rgba(9, 9, 11, 0.9)',
      emptyBg: '#121215',
      glowColor: 'rgba(148, 163, 184, 0.14)',
      highlightStroke: '#f8fafc',
      finishedGrad: ['#09090b', '#18181b', '#27272a'],
      beamColors: ['rgba(248, 250, 252, 0.72)', 'rgba(148, 163, 184, 0.48)', 'rgba(248, 250, 252, 0.18)'],
      palettes: [
        ['#27272a', '#52525b', '#334155', '#0f766e', '#3f3f46', '#0369a1', '#64748b', '#1e293b'],
        ['#0f766e', '#1e293b', '#0284c7', '#334155', '#115e59', '#475569', '#0369a1', '#27272a'],
        ['#3f3f46', '#71717a', '#1e293b', '#52525b', '#334155', '#a1a1aa', '#27272a', '#475569'],
        ['#1e293b', '#475569', '#0f766e', '#27272a', '#334155', '#0d9488', '#52525b', '#0369a1'],
        ['#27272a', '#3b82f6', '#475569', '#1e293b', '#6366f1', '#334155', '#64748b', '#3f3f46'],
        ['#18181b', '#334155', '#52525b', '#0f766e', '#3f3f46', '#0369a1', '#71717a', '#27272a'],
      ],
    },
    pastel: {
      id: 'pastel',
      name: 'Pastel',
      desc: 'Tonos suaves luminosos con texto oscuro',
      preview: ['#f9a8d4', '#a5f3fc', '#fde68a', '#c4b5fd', '#86efac'],
      rim: ['#fbcfe8', '#c4b5fd', '#a5f3fc'],
      rimStroke: 'rgba(249, 168, 212, 0.72)',
      sep: ['#1e1b33', '#2d284b', '#151427'],
      hubFill: '#1a1830',
      sliceStroke: 'rgba(21, 20, 39, 0.45)',
      pinFill: '#fdf2f8',
      pinStroke: 'rgba(30, 27, 51, 0.78)',
      emptyBg: '#1c1b32',
      glowColor: 'rgba(249, 168, 212, 0.25)',
      highlightStroke: '#ffffff',
      finishedGrad: ['#1c1b32', '#262344', '#1d3240'],
      beamColors: ['rgba(249, 168, 212, 0.85)', 'rgba(165, 243, 252, 0.75)', 'rgba(253, 230, 138, 0.35)'],
      palettes: [
        ['#f9a8d4', '#a5f3fc', '#fde68a', '#c4b5fd', '#86efac', '#fdba74', '#fbcfe8', '#93c5fd'],
        ['#a5f3fc', '#86efac', '#93c5fd', '#99f6e4', '#bae6fd', '#bbf7d0', '#c4b5fd', '#a7f3d0'],
        ['#fde68a', '#fdba74', '#fecaca', '#f9a8d4', '#fef08a', '#fed7aa', '#fbcfe8', '#e9d5ff'],
        ['#86efac', '#99f6e4', '#bef264', '#a7f3d0', '#bae6fd', '#fde68a', '#bbf7d0', '#a5f3fc'],
        ['#c4b5fd', '#f9a8d4', '#e9d5ff', '#fbcfe8', '#ddd6fe', '#fecdd3', '#bae6fd', '#f5d0fe'],
        ['#93c5fd', '#a5f3fc', '#c4b5fd', '#bae6fd', '#99f6e4', '#ddd6fe', '#fbcfe8', '#a7f3d0'],
      ],
    },
  };

  const CURATED_CUSTOM_PALETTES = [
    { id: 'sunset', name: 'Atardecer', colors: ['#ff595e', '#ff924c', '#ffca3a', '#d81159', '#8f2d56', '#ffbe0b'] },
    { id: 'ocean', name: 'Océano', colors: ['#023e8a', '#0077b6', '#0096c7', '#00b4d8', '#48cae4', '#2ec4b6'] },
    { id: 'forest', name: 'Bosque', colors: ['#1b4332', '#2d6a4f', '#40916c', '#52b788', '#74c69d', '#b7e4c7'] },
    { id: 'cyber', name: 'Cyber', colors: ['#ff006e', '#8338ec', '#3a86ff', '#00f5d4', '#ffbe0b', '#fb5607'] },
    { id: 'retro', name: 'Retro', colors: ['#e76f51', '#f4a261', '#e9c46a', '#2a9d8f', '#264653', '#d62828'] },
    { id: 'mono', name: 'Monocromo', colors: ['#0f172a', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1'] },
  ];

  const WHEEL_MATERIALS = {
    classic: { id: 'classic', name: 'Clásico', desc: 'Acabado satinado radial' },
    wood: { id: 'wood', name: 'Madera', desc: 'Vetas cálidas de roble y latón' },
    glass: { id: 'glass', name: 'Cristal', desc: 'Vidrio translúcido con reflejo' },
    metal: { id: 'metal', name: 'Metálico', desc: 'Acero cepillado con brillo cónico' },
    matte: { id: 'matte', name: 'Mate', desc: 'Terciopelo suave sin reflejos' },
  };

  const materialPatternCache = {};
  let woodBaseCanvasCache = null;
  let metalDiscCanvasCache = null;
  const imageCache = new Map();
  const ringSpriteCache = new Map();
  let ringCacheVersion = 0;

  function getWoodBasePattern(ctx) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;
    if (materialPatternCache.woodBase && materialPatternCache.woodBaseCtx === ctx) {
      return materialPatternCache.woodBase;
    }
    const woodCanvas = getWoodBaseCanvas();
    if (!woodCanvas) return null;
    try {
      const pat = ctx.createPattern(woodCanvas, 'repeat');
      if (pat) {
        materialPatternCache.woodBase = pat;
        materialPatternCache.woodBaseCtx = ctx;
      }
      return pat;
    } catch (_) {
      return null;
    }
  }

  function getRingCacheKey(size, scale, wheelIdx, ringPos, ringCount, compact, wheel) {
    const themeId = getActiveTheme().id;
    const matId = getActiveMaterial().id;
    const cp = deps && deps.state && deps.state.customPalette;
    const cpKey = cp && cp.enabled && Array.isArray(cp.colors) ? ('1:' + cp.colors.join(',')) : '0';
    const itemsKey = ((wheel && wheel.items) || [])
      .map((it) => `${it && it.text ? it.text : ''}:${(it && it.weight) || 1}:${it && it.image ? it.image.length : 0}`)
      .join('|');
    return `${size}|${Math.round(scale * 100)}|${wheelIdx}|${ringPos}|${ringCount}|${compact ? 1 : 0}|${themeId}|${matId}|${cpKey}|v${ringCacheVersion}|${itemsKey}`;
  }

  function getOrBuildRingSprite(key, size, scale, drawFn) {
    if (ringSpriteCache.has(key)) return ringSpriteCache.get(key);
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    try {
      const cv = document.createElement('canvas');
      cv.width = Math.round(size * scale);
      cv.height = Math.round(size * scale);
      const sctx = cv.getContext && cv.getContext('2d');
      if (
        !sctx ||
        typeof sctx.setTransform !== 'function' ||
        typeof sctx.clearRect !== 'function' ||
        typeof sctx.save !== 'function' ||
        typeof sctx.restore !== 'function'
      ) {
        return null;
      }
      sctx.setTransform(scale, 0, 0, scale, 0, 0);
      sctx.clearRect(0, 0, size, size);
      drawFn(sctx);
      if (ringSpriteCache.size >= 24) {
        const oldestKey = ringSpriteCache.keys().next().value;
        ringSpriteCache.delete(oldestKey);
      }
      ringSpriteCache.set(key, cv);
      return cv;
    } catch (_) {
      return null;
    }
  }

  function parseHexRgb(hex) {
    const raw = String(hex || '#6366f1').replace('#', '').trim();
    const full = raw.length === 3
      ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2]
      : raw.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return [99, 102, 241];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function mixHex(hexA, hexB, t) {
    const k = Math.max(0, Math.min(1, Number(t) || 0));
    const [r1, g1, b1] = parseHexRgb(hexA);
    const [r2, g2, b2] = parseHexRgb(hexB);
    const r = Math.round(r1 + (r2 - r1) * k);
    const g = Math.round(g1 + (g2 - g1) * k);
    const b = Math.round(b1 + (b2 - b1) * k);
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function hexToRgba(hex, alpha) {
    const [r, g, b] = parseHexRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getActiveMaterial() {
    const id = deps && deps.state ? deps.state.wheelMaterial : 'classic';
    return WHEEL_MATERIALS[id] || WHEEL_MATERIALS.classic;
  }

  function getWoodBaseCanvas() {
    if (woodBaseCanvasCache) return woodBaseCanvasCache;
    if (typeof document === 'undefined') return null;
    try {
      const size = 256;
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const tctx = cv.getContext && cv.getContext('2d');
      if (!tctx) return null;

      if (typeof tctx.createImageData === 'function' && typeof tctx.putImageData === 'function') {
        const img = tctx.createImageData(size, size);
        const data = img.data;
        const stops = [
          [59, 29, 10],
          [102, 51, 18],
          [124, 63, 20],
          [180, 105, 43],
          [217, 155, 86],
          [138, 74, 24],
        ];
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const nx = x / size;
            const ny = y / size;
            const warp = Math.sin(ny * Math.PI * 2 + Math.cos(nx * Math.PI * 2) * 0.5) * 0.45
              + Math.sin(ny * Math.PI * 6 + nx * Math.PI * 2) * 0.12;
            const dist = Math.hypot((nx - 0.5) * 0.6, (ny - 0.5) * 2.1);
            const ringVal = (dist * 10 + warp + Math.sin(nx * 24) * 0.03) % 1;
            const ring = Math.abs(ringVal < 0 ? ringVal + 1 : ringVal);
            const cathedral = Math.pow(Math.sin(ring * Math.PI), 1.35);
            const pores = (Math.sin(x * 1.9 + y * 0.22) * Math.cos(y * 0.85)) * 0.06;
            const f = Math.max(0, Math.min(0.999, cathedral * 0.88 + 0.06 + pores));
            const scaled = f * (stops.length - 1);
            const idx0 = Math.floor(scaled);
            const frac = scaled - idx0;
            const c0 = stops[idx0];
            const c1 = stops[Math.min(stops.length - 1, idx0 + 1)];
            const p = (y * size + x) * 4;
            data[p] = Math.round(c0[0] + (c1[0] - c0[0]) * frac);
            data[p + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * frac);
            data[p + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * frac);
            data[p + 3] = 255;
          }
        }
        tctx.putImageData(img, 0, 0);
      } else {
        const g = tctx.createLinearGradient(0, 0, size, size);
        g.addColorStop(0, '#3b1d0a');
        g.addColorStop(0.35, '#7c3f14');
        g.addColorStop(0.7, '#b4692b');
        g.addColorStop(1, '#5a2d0f');
        tctx.fillStyle = g;
        tctx.fillRect(0, 0, size, size);
      }
      woodBaseCanvasCache = cv;
      return cv;
    } catch (_) {
      return null;
    }
  }

  function getWoodStainPattern(ctx) {
    if (!ctx || typeof ctx.createPattern !== 'function' || typeof document === 'undefined') return null;
    if (materialPatternCache.woodStain) return materialPatternCache.woodStain;
    try {
      const size = 256;
      const tile = document.createElement('canvas');
      tile.width = size;
      tile.height = size;
      const tctx = tile.getContext && tile.getContext('2d');
      if (!tctx) return null;

      if (typeof tctx.createImageData === 'function' && typeof tctx.putImageData === 'function') {
        const img = tctx.createImageData(size, size);
        const data = img.data;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const nx = x / size;
            const ny = y / size;
            const warp = Math.sin(ny * Math.PI * 2) * 0.55 + Math.cos(nx * Math.PI * 4 + ny * Math.PI * 2) * 0.16;
            const ringRaw = ((nx * 3.8 + warp) + Math.sin(ny * Math.PI * 8) * 0.04) % 1;
            const ring = ringRaw < 0 ? ringRaw + 1 : ringRaw;
            const vein = Math.pow(0.5 + 0.5 * Math.sin(ring * Math.PI * 2), 2.4);
            const micro = 0.05 * Math.sin(x * 0.7 + y * 3.1);
            // High-contrast gray-warm wood grain mask for 'multiply'
            const shade = Math.max(0.32, Math.min(1.0, 0.96 - vein * 0.54 + micro));
            const p = (y * size + x) * 4;
            data[p] = Math.round(255 * shade);
            data[p + 1] = Math.round(238 * shade);
            data[p + 2] = Math.round(212 * shade);
            data[p + 3] = 255;
          }
        }
        tctx.putImageData(img, 0, 0);
      } else {
        tctx.fillStyle = '#e8d5bd';
        tctx.fillRect(0, 0, size, size);
      }
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) materialPatternCache.woodStain = pat;
      return pat;
    } catch (_) {
      return null;
    }
  }

  function getMetalDiscCanvas() {
    if (metalDiscCanvasCache) return metalDiscCanvasCache;
    if (typeof document === 'undefined') return null;
    try {
      const size = 512;
      const half = size / 2;
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const mctx = cv.getContext && cv.getContext('2d');
      if (!mctx) return null;

      // Base neutral mid-gray for overlay/screen compositing
      mctx.fillStyle = '#808080';
      mctx.fillRect(0, 0, size, size);

      // 1. Authentic conic anisotropic bow-tie reflection lobes (-45/+135 bright, +45/-135 dark)
      if (typeof mctx.createConicGradient === 'function') {
        const cg = mctx.createConicGradient(-Math.PI / 4, half, half);
        cg.addColorStop(0.00, '#f8fafc');
        cg.addColorStop(0.12, '#cbd5e1');
        cg.addColorStop(0.25, '#334155');
        cg.addColorStop(0.38, '#cbd5e1');
        cg.addColorStop(0.50, '#f8fafc');
        cg.addColorStop(0.62, '#cbd5e1');
        cg.addColorStop(0.75, '#334155');
        cg.addColorStop(0.88, '#cbd5e1');
        cg.addColorStop(1.00, '#f8fafc');
        mctx.fillStyle = cg;
        mctx.beginPath();
        mctx.arc(half, half, half, 0, Math.PI * 2);
        mctx.fill();
      } else {
        const wedges = 36;
        for (let i = 0; i < wedges; i++) {
          const a0 = (i / wedges) * Math.PI * 2;
          const a1 = ((i + 1) / wedges) * Math.PI * 2;
          const wave = 0.5 + 0.5 * Math.cos(2 * (a0 + Math.PI / 4));
          const v = Math.round(52 + wave * 196);
          mctx.beginPath();
          mctx.moveTo(half, half);
          mctx.arc(half, half, half, a0, a1 + 0.02);
          mctx.closePath();
          mctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 6)})`;
          mctx.fill();
        }
      }

      // 2. Concentric lathe-turned brushed circular micro-grooves
      for (let r = 8; r < half; r += 2.2) {
        const alpha = 0.06 + 0.05 * Math.sin(r * 0.65);
        mctx.beginPath();
        mctx.arc(half, half, r, 0, Math.PI * 2);
        mctx.strokeStyle = (Math.floor(r) % 4 === 0)
          ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
          : `rgba(15, 23, 42, ${(alpha * 0.9).toFixed(3)})`;
        mctx.lineWidth = 0.85;
        mctx.stroke();
      }

      metalDiscCanvasCache = cv;
      return cv;
    } catch (_) {
      return null;
    }
  }

  function getMatteGrainPattern(ctx) {
    if (!ctx || typeof ctx.createPattern !== 'function' || typeof document === 'undefined') return null;
    if (materialPatternCache.matteGrain) return materialPatternCache.matteGrain;
    try {
      const size = 128;
      const tile = document.createElement('canvas');
      tile.width = size;
      tile.height = size;
      const tctx = tile.getContext && tile.getContext('2d');
      if (!tctx) return null;

      tctx.clearRect(0, 0, size, size);
      for (let i = 0; i < 620; i++) {
        const x = (i * 53 + Math.floor(i / 17) * 7) % size;
        const y = (i * 97 + Math.floor(i / 23) * 11) % size;
        tctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.042)' : 'rgba(0, 0, 0, 0.065)';
        tctx.fillRect(x, y, 1.5, 1.5);
      }
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) materialPatternCache.matteGrain = pat;
      return pat;
    } catch (_) {
      return null;
    }
  }

  function getCachedSliceImage(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return null;
    const existing = imageCache.get(dataUrl);
    if (existing) return existing.loaded ? existing.img : null;
    if (typeof Image !== 'function') return null;
    const entry = { img: new Image(), loaded: false, error: false };
    entry.img.onload = () => {
      entry.loaded = true;
      ringCacheVersion++;
      drawWheel();
    };
    entry.img.onerror = () => {
      entry.error = true;
    };
    imageCache.set(dataUrl, entry);
    entry.img.src = dataUrl;
    return null;
  }

  function drawMaterialSliceOverlay(c, cx, cy, rInner, rOuter, startA, endA, materialId, baseColor) {
    if (!materialId || materialId === 'classic') return;
    c.save();
    c.beginPath();
    c.arc(cx, cy, rOuter, startA, endA);
    c.arc(cx, cy, rInner, endA, startA, true);
    c.closePath();
    if (typeof c.clip === 'function') c.clip();

    if (materialId === 'wood') {
      const pat = getWoodStainPattern(c);
      if (pat) {
        c.save();
        c.translate(cx, cy);
        c.rotate((startA + endA) / 2);
        c.globalCompositeOperation = 'multiply';
        c.globalAlpha = 0.58;
        c.fillStyle = pat;
        c.fillRect(rInner - 8, -(rOuter + 8), rOuter - rInner + 16, (rOuter + 8) * 2);
        c.restore();
      }
      // Subtle warm satin varnish edge highlight
      c.strokeStyle = 'rgba(254, 215, 170, 0.24)';
      c.lineWidth = 2.6;
      c.stroke();
    } else if (materialId === 'glass') {
      // Diagonal refractive specular bands
      const bandGrad = c.createLinearGradient(cx - rOuter, cy - rOuter, cx + rOuter, cy + rOuter);
      bandGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.30)');
      bandGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
      bandGrad.addColorStop(0.55, 'rgba(224, 242, 254, 0.16)');
      bandGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.02)');
      bandGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.22)');
      c.fillStyle = bandGrad;
      c.fill();

      // Crisp beveled inner prism facet highlight
      c.beginPath();
      c.arc(cx, cy, Math.max(rInner + 2, rOuter - 2.5), startA, endA);
      c.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      c.lineWidth = 2.0;
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, rInner + 2, startA, endA);
      c.strokeStyle = hexToRgba(baseColor || '#e0f2fe', 0.45);
      c.lineWidth = 1.6;
      c.stroke();
    } else if (materialId === 'metal') {
      // Subtle machined chamfer highlight along inner divider
      c.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      c.lineWidth = 1.4;
      c.stroke();
    } else if (materialId === 'matte') {
      const pat = getMatteGrainPattern(c);
      if (pat) {
        c.fillStyle = pat;
        c.fillRect(cx - rOuter, cy - rOuter, rOuter * 2, rOuter * 2);
      }
    }
    c.restore();
  }

  function drawGlassBackdrop(c, cx, cy, outerR, hubR) {
    c.save();
    c.beginPath();
    c.arc(cx, cy, outerR, 0, Math.PI * 2);
    c.arc(cx, cy, hubR, 0, Math.PI * 2, true);
    c.closePath();
    if (typeof c.clip === 'function') c.clip();

    const bg = c.createRadialGradient(cx - outerR * 0.25, cy - outerR * 0.25, hubR * 0.5, cx, cy, outerR);
    bg.addColorStop(0, 'rgba(30, 41, 59, 0.92)');
    bg.addColorStop(0.55, 'rgba(15, 23, 42, 0.96)');
    bg.addColorStop(1, 'rgba(2, 6, 23, 0.98)');
    c.fillStyle = bg;
    c.fillRect(cx - outerR, cy - outerR, outerR * 2, outerR * 2);

    // Subtle refraction grid beneath translucent glass slices
    const step = Math.max(16, Math.round(outerR / 8));
    c.strokeStyle = 'rgba(186, 230, 253, 0.08)';
    c.lineWidth = 1;
    for (let g = -outerR; g <= outerR; g += step) {
      c.beginPath();
      c.moveTo(cx + g, cy - outerR);
      c.lineTo(cx + g, cy + outerR);
      c.stroke();
      c.beginPath();
      c.moveTo(cx - outerR, cy + g);
      c.lineTo(cx + outerR, cy + g);
      c.stroke();
    }
    c.restore();
  }

  function drawWheelDomeFinish(c, cx, cy, outerRimOuter, outerR, hubR, materialId) {
    if (!materialId || materialId === 'classic') return;
    c.save();
    if (materialId === 'metal') {
      const disc = getMetalDiscCanvas();
      if (disc && typeof c.clip === 'function') {
        c.beginPath();
        c.arc(cx, cy, outerR, 0, Math.PI * 2);
        c.arc(cx, cy, hubR, 0, Math.PI * 2, true);
        c.closePath();
        c.clip();

        c.globalCompositeOperation = 'overlay';
        c.globalAlpha = 0.52;
        c.drawImage(disc, cx - outerR, cy - outerR, outerR * 2, outerR * 2);

        c.globalCompositeOperation = 'screen';
        c.globalAlpha = 0.22;
        c.drawImage(disc, cx - outerR, cy - outerR, outerR * 2, outerR * 2);
      }
    } else if (materialId === 'glass') {
      // Curved upper-left dome specular lens crescent
      c.beginPath();
      c.arc(cx, cy, outerR - 1, Math.PI * 1.03, Math.PI * 1.88);
      c.arc(cx, cy, outerR * 0.64, Math.PI * 1.88, Math.PI * 1.03, true);
      c.closePath();
      const sheen = c.createLinearGradient(cx - outerR * 0.9, cy - outerR, cx + outerR * 0.35, cy * 0.95);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      sheen.addColorStop(0.5, 'rgba(224, 242, 254, 0.12)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.fillStyle = sheen;
      c.fill();

      // Razor-sharp top-left rim highlight arc
      c.beginPath();
      c.arc(cx, cy, outerR - 2, Math.PI * 1.08, Math.PI * 1.72);
      c.strokeStyle = 'rgba(255, 255, 255, 0.68)';
      c.lineWidth = 2.2;
      c.stroke();

      // Soft lower-right internal refraction bounce
      c.beginPath();
      c.arc(cx, cy, outerR * 0.92, Math.PI * 0.12, Math.PI * 0.44);
      c.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      c.lineWidth = 5;
      c.stroke();
    } else if (materialId === 'wood') {
      // Warm lacquer varnish sheen over upper-left rim
      c.beginPath();
      c.arc(cx, cy, outerRimOuter - 1, Math.PI * 1.05, Math.PI * 1.8);
      c.strokeStyle = 'rgba(254, 215, 170, 0.28)';
      c.lineWidth = 3;
      c.stroke();

      // Subtle warm inner shadow lip
      c.beginPath();
      c.arc(cx, cy, outerR - 1, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(42, 18, 6, 0.45)';
      c.lineWidth = 4;
      c.stroke();
    } else if (materialId === 'matte') {
      // Zero glare soft inner vignette
      const vig = c.createRadialGradient(cx, cy, Math.max(hubR, outerR * 0.6), cx, cy, outerR);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
      c.beginPath();
      c.arc(cx, cy, outerR, 0, Math.PI * 2);
      c.fillStyle = vig;
      c.fill();
    }
    c.restore();
  }

  function getActiveTheme() {
    const id = deps && deps.state ? deps.state.visualTheme : 'studio';
    return VISUAL_THEMES[id] || VISUAL_THEMES.studio;
  }

  function getSliceTextColor(hex) {
    const raw = String(hex || '#6366f1').replace('#', '');
    const full = raw.length === 3
      ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2]
      : raw.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return { fill: '#ffffff', shadow: 'rgba(0, 0, 0, 0.55)' };
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum > 0.60) {
      return { fill: '#0f172a', shadow: 'rgba(255, 255, 255, 0.55)' };
    }
    return { fill: '#ffffff', shadow: 'rgba(0, 0, 0, 0.55)' };
  }

  function getWheelColor(wheelIdx, itemIdx, total) {
    const cp = deps && deps.state && deps.state.customPalette;
    if (cp && cp.enabled && Array.isArray(cp.colors) && cp.colors.length >= 2) {
      const pal = cp.colors;
      const offset = (wheelIdx % 8) * (pal.length > 2 ? 2 : 1);
      const idx = (itemIdx + offset) % pal.length;
      if (total > 1 && itemIdx === total - 1 && idx === offset % pal.length) {
        return pal[(idx + 1) % pal.length];
      }
      return pal[idx];
    }
    const theme = getActiveTheme();
    const pal = (theme.palettes && theme.palettes[wheelIdx % theme.palettes.length]) || PALETTES[wheelIdx % PALETTES.length];
    if (total > 1 && itemIdx === total - 1 && itemIdx % pal.length === 0) {
      return pal[2 % pal.length];
    }
    return pal[itemIdx % pal.length];
  }

  function shadeColor(hex, percent) {
    const num = parseInt(String(hex || '#6366f1').replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.min(255, Math.max(0, (num >> 16) + amt));
    const G = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amt));
    const B = Math.min(255, Math.max(0, (num & 0x0000ff) + amt));
    return `rgb(${R}, ${G}, ${B})`;
  }

  /**
   * Geometría radial exacta para 1, 2 o 3 anillos concéntricos dentro de un Canvas cuadrado.
   */
  function getWheelOuterMargin(size) {
    return Math.min(34, Math.max(22, Math.round((Number(size) || 440) * 0.065)));
  }

  function getConcentricLayout(size, ringCount) {
    const cx = size / 2;
    const cy = size / 2;
    const totalR = size / 2 - getWheelOuterMargin(size);
    const outerRimOuter = totalR;
    const outerR = totalR * 0.945;

    if (ringCount === 1) {
      const hubR = totalR * 0.215;
      return {
        cx,
        cy,
        totalR,
        outerRimOuter,
        outerR,
        hubR,
        rings: [
          {
            rInner: hubR,
            rOuter: outerR,
            sepOuter: outerRimOuter,
            pinOrbit: (outerR + outerRimOuter) / 2,
            pinR: Math.max(2.4, totalR * 0.015),
            isOuter: true,
          },
        ],
      };
    }

    if (ringCount === 2) {
      const hubR = totalR * 0.215;
      const outerInnerR = totalR * 0.600;
      const innerOuterR = totalR * 0.565;
      return {
        cx,
        cy,
        totalR,
        outerRimOuter,
        outerR,
        hubR,
        rings: [
          {
            rInner: outerInnerR,
            rOuter: outerR,
            sepOuter: outerRimOuter,
            pinOrbit: (outerR + outerRimOuter) / 2,
            pinR: Math.max(2.4, totalR * 0.015),
            isOuter: true,
          },
          {
            rInner: hubR,
            rOuter: innerOuterR,
            sepOuter: outerInnerR,
            pinOrbit: (innerOuterR + outerInnerR) / 2,
            pinR: Math.max(1.9, totalR * 0.0115),
            isOuter: false,
          },
        ],
      };
    }

    // 3 anillos concéntricos equilibrados
    const hubR = totalR * 0.175;
    const r0Inner = totalR * 0.710;
    const r1Outer = totalR * 0.680;
    const r1Inner = totalR * 0.445;
    const r2Outer = totalR * 0.415;
    return {
      cx,
      cy,
      totalR,
      outerRimOuter,
      outerR,
      hubR,
      rings: [
        {
          rInner: r0Inner,
          rOuter: outerR,
          sepOuter: outerRimOuter,
          pinOrbit: (outerR + outerRimOuter) / 2,
          pinR: Math.max(2.3, totalR * 0.0145),
          isOuter: true,
        },
        {
          rInner: r1Inner,
          rOuter: r1Outer,
          sepOuter: r0Inner,
          pinOrbit: (r1Outer + r0Inner) / 2,
          pinR: Math.max(1.8, totalR * 0.011),
          isOuter: false,
        },
        {
          rInner: hubR,
          rOuter: r2Outer,
          sepOuter: r1Inner,
          pinOrbit: (r2Outer + r1Inner) / 2,
          pinR: Math.max(1.7, totalR * 0.010),
          isOuter: false,
        },
      ],
    };
  }

  /**
   * Calcula la geometría angular acumulada de cada opción según su peso.
   */
  function getSlices(items) {
    if (!Array.isArray(items) || items.length === 0) return [];
    let totalWeight = 0;
    const weights = items.map((it) => {
      const w = it && typeof it === 'object' ? Math.max(1, Number(it.weight) || 1) : 1;
      totalWeight += w;
      return w;
    });
    if (totalWeight <= 0) return [];

    const twoPi = 2 * Math.PI;
    const slices = [];
    let cursor = 0;
    for (let i = 0; i < items.length; i++) {
      const span = (weights[i] / totalWeight) * twoPi;
      const obj = items[i] && typeof items[i] === 'object' ? items[i] : { text: String(items[i]), weight: 1 };
      slices.push({
        index: i,
        item: obj,
        text: obj.text,
        weight: weights[i],
        totalWeight,
        startOffset: cursor,
        endOffset: i === items.length - 1 ? twoPi : cursor + span,
        span,
      });
      cursor += span;
    }
    return slices;
  }

  function getIndexAtTop(angle, items) {
    if (!Array.isArray(items) || items.length === 0) return -1;
    if (items.length === 1) return 0;
    const slices = getSlices(items);
    if (!slices.length) return -1;
    const twoPi = 2 * Math.PI;
    const localAngle = (((-Math.PI / 2 - angle) % twoPi) + twoPi) % twoPi;
    for (let i = 0; i < slices.length; i++) {
      if (localAngle >= slices[i].startOffset && localAngle < slices[i].endOffset) {
        return i;
      }
    }
    return slices.length - 1;
  }

  function truncateText(context, text, maxWidth) {
    if (context.measureText(text).width <= maxWidth) return text;
    let trimmed = text;
    while (trimmed.length > 1 && context.measureText(trimmed + '…').width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + '…';
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4.3);
  }

  function computeSvgPointerPlacement(size, wrap, pointer, stage) {
    if (!wrap || !pointer) return null;
    const cw = pointer.clientWidth || wrap.offsetWidth;
    const ch = pointer.clientHeight || wrap.offsetHeight;
    if (!cw || !ch) return null;

    const sc = Math.min(cw / 48, ch / 56);
    const offX = (cw - 48 * sc) / 2;
    const offY = (ch - 56 * sc) / 2;

    const totalR = size / 2 - getWheelOuterMargin(size);
    const tipY = size / 2 - totalR * 0.915;
    const top = tipY - (offY + 53 * sc);
    wrap.style.top = `${top.toFixed(1)}px`;
    if (stage) stage.style.marginTop = `${Math.max(4, Math.ceil(-top) + 4)}px`;

    const pivotX = size / 2;
    const pivotY = top + ch * 0.18;
    return {
      px: pivotX,
      py: pivotY,
      pad: 1.5 * sc,
      poly: OUTER_PTR_SHAPE.map(([vx, vy]) => [offX + vx * sc - cw / 2, offY + vy * sc - ch * 0.18]),
      pinOrbit: (totalR * 0.945 + totalR) / 2,
      pinR: Math.max(2.3, totalR * 0.015),
    };
  }

  function getEffectiveCanvasScale(cssSize) {
    const baseDpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const vvScale = (window.visualViewport && Number(window.visualViewport.scale) > 1)
      ? Number(window.visualViewport.scale)
      : 1;
    const desired = Math.min(8, Math.max(2, baseDpr * vvScale));
    const maxByPixels = 3072 / Math.max(180, Number(cssSize) || 440);
    return Math.max(1, Math.min(desired, maxByPixels));
  }

  function resizeCanvas() {
    if (!deps) return;
    const groups = getWheelGroups(deps.state.wheelCount);

    if (groups.length === 1) {
      if (deps.canvasWrapper && mainCtx) {
        const rect = deps.canvasWrapper.getBoundingClientRect();
        if (rect.width > 20 && rect.height > 20) {
          const size = Math.max(190, Math.floor(Math.min(rect.width, rect.height)));
          const scale = getEffectiveCanvasScale(size);
          mainCanvasSize = size;
          deps.canvas.width = Math.round(size * scale);
          deps.canvas.height = Math.round(size * scale);
          mainCtx.setTransform(scale, 0, 0, scale, 0, 0);
          mainOuterPtrGeom = computeSvgPointerPlacement(size, deps.pointerWrap, deps.pointer, deps.stage);
        }
      }
    } else {
      for (let g = 0; g < groups.length; g++) {
        const slot = multiSlots[g];
        if (!slot || !slot.wrapper || !slot.ctx) continue;
        const rect = slot.wrapper.getBoundingClientRect();
        if (rect.width <= 20 || rect.height <= 20) continue;
        const size = Math.max(180, Math.floor(Math.min(rect.width, rect.height)));
        const scale = getEffectiveCanvasScale(size);
        slot.size = size;
        slot.canvas.width = Math.round(size * scale);
        slot.canvas.height = Math.round(size * scale);
        slot.ctx.setTransform(scale, 0, 0, scale, 0, 0);
        slot.ptrGeom = computeSvgPointerPlacement(size, slot.pointerWrap, slot.pointer, slot.stage);
      }
    }

    drawWheel();
    kickIdlePhysics();
  }

  function scheduleResize() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = null;
      resizeCanvas();
    });
  }

  function getInnerPointerGeom(size, ringSpec) {
    const cx = size / 2;
    const cy = size / 2;
    const totalR = size / 2 - getWheelOuterMargin(size);
    const t = Math.max(4.6, totalR * 0.029);
    const tipY = cy - ringSpec.rOuter + t * 0.55;
    const pivotY = cy - ringSpec.sepOuter - t * 0.68;
    const len = tipY - pivotY;
    const halfW = t * 0.78;
    return {
      t,
      px: cx,
      py: pivotY,
      tipY,
      pivotY,
      len,
      halfW,
      pad: 0.7,
      poly: [[0, len], [-halfW, 0], [halfW, 0]],
      pinOrbit: ringSpec.pinOrbit,
      pinR: ringSpec.pinR,
    };
  }

  // =========================================================================
  // RENDERIZADO DE ANILLOS Y RUEDAS EN CANVAS HD
  // =========================================================================

  function drawEmptySingleWheel(c, cx, cy, rOuter, size, accentBorder, shortHint) {
    const theme = getActiveTheme();
    c.save();
    c.beginPath();
    c.arc(cx, cy, rOuter, 0, Math.PI * 2);
    c.fillStyle = theme.emptyBg || '#0f172a';
    c.fill();

    c.beginPath();
    c.arc(cx, cy, Math.max(20, rOuter - 12), 0, Math.PI * 2);
    c.setLineDash([7, 7]);
    c.lineWidth = 1.8;
    c.strokeStyle = accentBorder || 'rgba(129, 140, 248, 0.35)';
    c.stroke();
    c.setLineDash([]);

    c.fillStyle = '#e2e8f0';
    c.font = `800 ${Math.max(11, size * 0.04)}px Inter, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(shortHint ? '+ Mínimo 2 opciones' : '+ Agrega al menos 2 opciones', cx, cy - rOuter * 0.5);

    c.fillStyle = '#94a3b8';
    c.font = `600 ${Math.max(9.5, size * 0.031)}px Inter, sans-serif`;
    c.fillText(shortHint ? 'Edita esta ruleta →' : 'Agrega opciones en el panel →', cx, cy + rOuter * 0.5);
    c.restore();
  }

  function drawEmptyRingBand(c, cx, cy, rInner, rOuter, label, strokeHex, compact) {
    const theme = getActiveTheme();
    c.save();
    c.beginPath();
    c.arc(cx, cy, rOuter, 0, Math.PI * 2);
    c.arc(cx, cy, rInner, 0, Math.PI * 2, true);
    c.fillStyle = theme.emptyBg || '#0f172a';
    c.fill();

    const midR = (rInner + rOuter) / 2;
    c.beginPath();
    c.arc(cx, cy, midR, 0, Math.PI * 2);
    c.setLineDash([6, 7]);
    c.lineWidth = 1.4;
    c.strokeStyle = strokeHex;
    c.globalAlpha = 0.35;
    c.stroke();
    c.globalAlpha = 1;
    c.setLineDash([]);

    const band = rOuter - rInner;
    const fSize = Math.max(compact ? 7.8 : 8.5, Math.min(13, band * 0.17));
    c.fillStyle = '#94a3b8';
    c.font = `700 ${fSize}px Inter, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(truncateText(c, label, Math.max(40, rOuter * 1.15)), cx, cy - midR);
    c.restore();
  }

  function drawFinishedCanvasState(c, layout, size, compact, ringCount) {
    const theme = getActiveTheme();
    const { cx, cy, outerR, hubR, rings } = layout;
    c.save();
    const grad = c.createRadialGradient(cx, cy, hubR, cx, cy, outerR);
    grad.addColorStop(0, theme.finishedGrad[0]);
    grad.addColorStop(0.55, theme.finishedGrad[1]);
    grad.addColorStop(1, theme.finishedGrad[2]);
    c.beginPath();
    c.arc(cx, cy, outerR, 0, Math.PI * 2);
    c.fillStyle = grad;
    c.fill();

    // Solo dibujar anillos separadores reales cuando la rueda tiene 2 o 3 anillos
    if (ringCount >= 2) {
      for (let r = 1; r < rings.length; r++) {
        c.beginPath();
        c.arc(cx, cy, rings[r].sepOuter, 0, Math.PI * 2);
        c.lineWidth = 1.4;
        c.strokeStyle = 'rgba(52, 211, 153, 0.28)';
        c.stroke();
      }
    }

    c.fillStyle = '#34d399';
    c.font = `900 ${Math.max(12, size * (compact ? 0.05 : 0.046))}px Inter, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = 'rgba(16, 185, 129, 0.45)';
    c.shadowBlur = 10;
    const topY = ringCount >= 3 ? cy - outerR * 0.56 : cy - outerR * 0.48;
    c.fillText(compact ? '¡Terminado! ✓' : '¡Sorteo Terminado! ✓', cx, topY);

    c.shadowBlur = 0;
    c.fillStyle = '#cbd5e1';
    c.font = `600 ${Math.max(9.2, size * 0.03)}px Inter, sans-serif`;
    const botY = ringCount >= 3 ? cy + outerR * 0.56 : cy + outerR * 0.48;
    c.fillText(compact ? 'Ver resumen' : 'Revisa el resumen o inicia uno nuevo', cx, botY);
    c.restore();
  }

  function drawRingPins(c, cx, cy, orbitR, slices, angle, pinR, fillColor, strokeColor) {
    if (!slices || slices.length <= 1) return;
    const isNeon = getActiveTheme().id === 'neon';
    const matId = getActiveMaterial().id;

    for (let i = 0; i < slices.length; i++) {
      const a = angle + slices[i].startOffset;
      const px = cx + Math.cos(a) * orbitR;
      const py = cy + Math.sin(a) * orbitR;
      c.save();

      if (isNeon) {
        const aura = c.createRadialGradient(px, py, 0, px, py, pinR * 3.2);
        aura.addColorStop(0, 'rgba(0, 245, 212, 0.65)');
        aura.addColorStop(0.45, 'rgba(0, 245, 212, 0.20)');
        aura.addColorStop(1, 'rgba(0, 245, 212, 0)');
        c.fillStyle = aura;
        c.beginPath();
        c.arc(px, py, pinR * 3.2, 0, Math.PI * 2);
        c.fill();

        c.beginPath();
        c.arc(px, py, pinR, 0, Math.PI * 2);
        c.fillStyle = '#ffffff';
        c.shadowColor = '#00f5d4';
        c.shadowBlur = 10;
        c.fill();
      } else if (matId === 'wood') {
        const brass = c.createRadialGradient(px - pinR * 0.3, py - pinR * 0.3, pinR * 0.1, px, py, pinR * 1.15);
        brass.addColorStop(0, '#fef08a');
        brass.addColorStop(0.55, '#d97706');
        brass.addColorStop(1, '#78350f');
        c.beginPath();
        c.arc(px, py, pinR * 1.12, 0, Math.PI * 2);
        c.fillStyle = brass;
        c.fill();
        c.lineWidth = 0.9;
        c.strokeStyle = 'rgba(42, 18, 6, 0.85)';
        c.stroke();
      } else if (matId === 'glass') {
        const bead = c.createRadialGradient(px - pinR * 0.35, py - pinR * 0.35, 0, px, py, pinR * 1.15);
        bead.addColorStop(0, '#ffffff');
        bead.addColorStop(0.5, 'rgba(186, 230, 253, 0.72)');
        bead.addColorStop(1, 'rgba(15, 23, 42, 0.55)');
        c.beginPath();
        c.arc(px, py, pinR * 1.12, 0, Math.PI * 2);
        c.fillStyle = bead;
        c.fill();
        c.lineWidth = 0.8;
        c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        c.stroke();
      } else if (matId === 'metal') {
        const rivet = c.createRadialGradient(px - pinR * 0.35, py - pinR * 0.35, 0, px, py, pinR * 1.15);
        rivet.addColorStop(0, '#ffffff');
        rivet.addColorStop(0.4, '#cbd5e1');
        rivet.addColorStop(0.8, '#475569');
        rivet.addColorStop(1, '#0f172a');
        c.beginPath();
        c.arc(px, py, pinR * 1.12, 0, Math.PI * 2);
        c.fillStyle = rivet;
        c.fill();
        c.lineWidth = 0.9;
        c.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        c.stroke();
      } else if (matId === 'matte') {
        c.beginPath();
        c.arc(px, py, pinR, 0, Math.PI * 2);
        c.fillStyle = '#334155';
        c.fill();
        c.lineWidth = 1.1;
        c.strokeStyle = 'rgba(9, 11, 18, 0.9)';
        c.stroke();
      } else {
        c.beginPath();
        c.arc(px, py, pinR, 0, Math.PI * 2);
        c.fillStyle = fillColor;
        c.fill();
        c.lineWidth = 0.9;
        c.strokeStyle = strokeColor || 'rgba(8, 13, 26, 0.82)';
        c.stroke();
      }
      c.restore();
    }
  }

  function formatSliceLabel(itemObj) {
    if (!itemObj) return '';
    if (typeof itemObj === 'string') return itemObj;
    return itemObj.weight > 1 ? `${itemObj.text} ×${itemObj.weight}` : itemObj.text;
  }

  function drawRingSegments({
    c,
    size,
    cx,
    cy,
    rInner,
    rOuter,
    items,
    slices,
    angle,
    wheelIdx,
    highlightIdx,
    ringPos,
    ringCount,
    isCompact,
  }) {
    const state = deps.state;
    const theme = getActiveTheme();
    const material = getActiveMaterial();
    const isNeon = theme.id === 'neon';
    const shadeAmt = theme.id === 'minimal' ? -8 : isNeon ? -26 : -16;
    const n = items.length;
    const bandThickness = rOuter - rInner;
    const accent = getWheelAccent(wheelIdx);
    const isSingleRing = ringCount === 1;
    const isDeepInner = ringCount >= 3 && ringPos === 2;

    let blinkWave = 1;
    if (state.isCelebrating) {
      const elapsed = performance.now() - state.celebrationStart;
      blinkWave = 0.5 + 0.5 * Math.sin((elapsed / 1000) * Math.PI * 7.5);
    }

    if (n === 1) {
      const rawBase = getWheelColor(wheelIdx, 0, 1);
      const baseColor = material.id === 'wood'
        ? mixHex(rawBase, isNeon ? '#1a0c05' : '#5c2d0c', isNeon ? 0.35 : 0.26)
        : material.id === 'matte'
        ? mixHex(rawBase, theme.id === 'pastel' ? '#e2e8f0' : '#1e293b', 0.14)
        : rawBase;
      const txtStyle = isNeon ? { fill: '#ffffff', shadow: rawBase } : getSliceTextColor(baseColor);
      const isHighlighted = !state.isSpinning && highlightIdx === 0;
      c.save();
      c.beginPath();
      c.arc(cx, cy, rOuter, 0, Math.PI * 2);
      c.arc(cx, cy, rInner, 0, Math.PI * 2, true);
      if (material.id === 'glass') c.globalAlpha = 0.72;
      if (material.id === 'matte' && !isNeon) {
        c.fillStyle = baseColor;
      } else if (isNeon) {
        const grad = c.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, mixHex('#060312', rawBase, 0.16));
        grad.addColorStop(1, mixHex('#060312', rawBase, 0.44));
        c.fillStyle = grad;
      } else {
        const grad = c.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, isHighlighted ? shadeColor(baseColor, Math.round(14 + 14 * blinkWave)) : (material.id === 'metal' ? shadeColor(baseColor, 10) : baseColor));
        grad.addColorStop(1, isHighlighted ? shadeColor(baseColor, Math.round(2 + 8 * blinkWave)) : shadeColor(baseColor, material.id === 'metal' ? -24 : shadeAmt));
        c.fillStyle = grad;
      }
      c.fill();
      c.globalAlpha = 1;
      drawMaterialSliceOverlay(c, cx, cy, rInner, rOuter, 0, Math.PI * 2, material.id, rawBase);

      if (isNeon && !isHighlighted) {
        c.strokeStyle = rawBase;
        c.shadowColor = rawBase;
        c.shadowBlur = 20;
        c.lineWidth = 3.4;
        c.stroke();
        c.strokeStyle = shadeColor(rawBase, 35);
        c.shadowBlur = 8;
        c.lineWidth = 1.8;
        c.stroke();
        c.strokeStyle = '#ffffff';
        c.shadowBlur = 0;
        c.lineWidth = 0.95;
        c.stroke();
      } else if (isHighlighted) {
        c.lineWidth = state.isCelebrating ? 2.8 + 2.2 * blinkWave : 2.8;
        c.strokeStyle = state.isCelebrating
          ? `rgba(254, 240, 138, ${0.45 + 0.55 * blinkWave})`
          : (theme.highlightStroke || '#fef08a');
        c.shadowColor = accent.glow;
        c.shadowBlur = state.isCelebrating ? 10 + 14 * blinkWave : 14;
        c.stroke();
        c.shadowBlur = 0;
      }

      const singleImg = items[0] && items[0].image ? getCachedSliceImage(items[0].image) : null;
      const singleLabelY = cy - (rInner + rOuter) / 2;
      if (singleImg && bandThickness >= 36 && typeof c.clip === 'function') {
        const avR = Math.max(10, Math.min(20, bandThickness * 0.2));
        const avX = cx - Math.min(rOuter * 0.42, 62);
        c.save();
        c.beginPath();
        c.arc(avX, singleLabelY, avR, 0, Math.PI * 2);
        c.closePath();
        c.clip();
        c.drawImage(singleImg, avX - avR, singleLabelY - avR, avR * 2, avR * 2);
        c.restore();
        c.beginPath();
        c.arc(avX, singleLabelY, avR, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        c.lineWidth = 1.6;
        c.stroke();
      }

      c.fillStyle = txtStyle.fill;
      const fontSize = Math.max(8.5, Math.min(isSingleRing ? (isCompact ? 15 : 20) : isDeepInner ? 11.5 : 15, bandThickness * 0.22));
      c.font = `800 ${fontSize}px Inter, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.shadowColor = txtStyle.shadow;
      c.shadowBlur = isNeon ? 10 : 4;
      c.fillText(truncateText(c, formatSliceLabel(items[0]), rOuter * 1.1), cx, singleLabelY);

      if (!deps.isAutoAssignReady() && !deps.canSpinWithRemaining()) {
        const noticeText = isSingleRing && !isCompact ? 'Agrega al menos 2 opciones (tienes 1)' : 'Mín. 2 opciones (1)';
        const noticeFont = Math.max(7.8, Math.min(isSingleRing ? 11.5 : 9.2, bandThickness * 0.145));
        c.font = `700 ${noticeFont}px Inter, sans-serif`;
        const textW = Math.min(c.measureText(noticeText).width + 14, rOuter * 1.5);
        const pillH = noticeFont + 8;
        const pillY = cy + (rInner + rOuter) / 2;

        c.shadowBlur = 0;
        c.fillStyle = 'rgba(8, 13, 26, 0.86)';
        c.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        c.lineWidth = 1.2;
        c.beginPath();
        if (typeof c.roundRect === 'function') {
          c.roundRect(cx - textW / 2, pillY - pillH / 2, textW, pillH, pillH / 2);
        } else {
          c.rect(cx - textW / 2, pillY - pillH / 2, textW, pillH);
        }
        c.fill();
        c.stroke();

        c.fillStyle = '#fde68a';
        c.fillText(truncateText(c, noticeText, textW - 10), cx, pillY);
      }

      c.restore();
      return;
    }

    for (let i = 0; i < slices.length; i++) {
      const sl = slices[i];
      const startA = angle + sl.startOffset;
      const endA = angle + sl.endOffset;
      const rawBase = getWheelColor(wheelIdx, i, n);
      const baseColor = material.id === 'wood'
        ? mixHex(rawBase, isNeon ? '#1a0c05' : '#5c2d0c', isNeon ? 0.35 : 0.26)
        : material.id === 'matte'
        ? mixHex(rawBase, theme.id === 'pastel' ? '#e2e8f0' : '#1e293b', 0.14)
        : rawBase;
      const isHighlighted = !state.isSpinning && i === highlightIdx;

      c.save();
      c.beginPath();
      c.arc(cx, cy, rOuter, startA, endA);
      c.arc(cx, cy, rInner, endA, startA, true);
      c.closePath();

      if (material.id === 'glass') c.globalAlpha = isHighlighted ? 0.88 : 0.72;
      if (isNeon) {
        const grad = c.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, isHighlighted ? mixHex('#140826', rawBase, 0.45) : mixHex('#060312', rawBase, 0.16));
        grad.addColorStop(1, isHighlighted ? mixHex('#0b041a', rawBase, 0.72) : mixHex('#060312', rawBase, 0.44));
        c.fillStyle = grad;
      } else if (material.id === 'matte') {
        c.fillStyle = isHighlighted ? shadeColor(baseColor, 10) : baseColor;
      } else if (material.id === 'glass') {
        const grad = c.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, shadeColor(baseColor, isHighlighted ? 22 : 12));
        grad.addColorStop(1, shadeColor(baseColor, isHighlighted ? -4 : -14));
        c.fillStyle = grad;
      } else if (material.id === 'metal') {
        const grad = c.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, isHighlighted ? shadeColor(baseColor, 20) : shadeColor(baseColor, 10));
        grad.addColorStop(1, isHighlighted ? shadeColor(baseColor, -8) : shadeColor(baseColor, -24));
        c.fillStyle = grad;
      } else {
        const grad = c.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, isHighlighted ? shadeColor(baseColor, Math.round(14 + 16 * blinkWave)) : baseColor);
        grad.addColorStop(1, isHighlighted ? shadeColor(baseColor, Math.round(2 + 10 * blinkWave)) : shadeColor(baseColor, shadeAmt));
        c.fillStyle = grad;
      }
      c.fill();
      c.globalAlpha = 1;

      // Soft inner neon bleed clipped inside the slice
      if (isNeon) {
        c.save();
        if (typeof c.clip === 'function') c.clip();
        c.strokeStyle = hexToRgba(rawBase, isHighlighted ? 0.45 : 0.24);
        c.lineWidth = 9;
        c.stroke();
        c.restore();
      }

      drawMaterialSliceOverlay(c, cx, cy, rInner, rOuter, startA, endA, material.id, rawBase);

      if (isHighlighted && state.isCelebrating) {
        c.fillStyle = `rgba(255, 255, 255, ${(0.06 + 0.22 * blinkWave).toFixed(3)})`;
        c.fill();
      }

      if (isNeon && !isHighlighted) {
        // Multi-pass glowing neon tube border
        c.strokeStyle = rawBase;
        c.shadowColor = rawBase;
        c.shadowBlur = 20;
        c.lineWidth = 3.4;
        c.stroke();

        c.strokeStyle = shadeColor(rawBase, 35);
        c.shadowBlur = 8;
        c.lineWidth = 1.8;
        c.stroke();

        c.strokeStyle = '#ffffff';
        c.shadowBlur = 0;
        c.lineWidth = 0.95;
        c.stroke();
      } else {
        c.lineWidth = isHighlighted
          ? (state.isCelebrating ? 2.6 + 2.4 * blinkWave : 2.6)
          : material.id === 'matte'
          ? 2.2
          : material.id === 'wood'
          ? 2.0
          : material.id === 'metal'
          ? 1.8
          : Math.max(1.0, size * 0.0028);
        c.strokeStyle = isHighlighted
          ? (state.isCelebrating ? `rgba(254, 249, 195, ${0.42 + 0.58 * blinkWave})` : (theme.highlightStroke || '#fef08a'))
          : material.id === 'wood'
          ? 'rgba(36, 16, 4, 0.82)'
          : material.id === 'metal'
          ? 'rgba(0, 0, 0, 0.75)'
          : material.id === 'matte'
          ? 'rgba(9, 11, 18, 0.78)'
          : material.id === 'glass'
          ? 'rgba(255, 255, 255, 0.52)'
          : (theme.sliceStroke || 'rgba(8, 13, 26, 0.65)');
        if (isHighlighted) {
          c.shadowColor = accent.glow;
          c.shadowBlur = state.isCelebrating ? 10 + 14 * blinkWave : 11;
        }
        c.stroke();
      }
      c.restore();

      c.save();
      c.translate(cx, cy);
      const midA = startA + sl.span / 2;
      c.rotate(midA);

      const midR = (rInner + rOuter) / 2;
      const arcSpan = 2 * midR * Math.sin(Math.min(sl.span / 2, Math.PI / 5));

      const maxFont = isSingleRing
        ? Math.min(isCompact ? 16 : 22, bandThickness * 0.145)
        : ringCount === 2
        ? Math.min(ringPos === 0 ? 17.5 : 13.5, bandThickness * 0.24)
        : Math.min(ringPos === 0 ? 13 : ringPos === 1 ? 11.8 : 10.5, bandThickness * 0.24);

      const minFont = isDeepInner ? 7.2 : (ringCount >= 3 || isCompact) ? 7.8 : 9.2;
      let fontSize = Math.max(minFont, Math.min(maxFont, arcSpan * 0.44));

      const paddingOuter = Math.max(6, bandThickness * 0.095);
      const paddingInner = Math.max(6, bandThickness * 0.105);
      const sliceImg = sl.item && sl.item.image ? getCachedSliceImage(sl.item.image) : null;
      let textAnchorX = rOuter - paddingOuter;
      let maxTextW = Math.max(20, bandThickness - paddingOuter - paddingInner);

      if (sliceImg && arcSpan >= 18 && bandThickness >= 34 && typeof c.clip === 'function') {
        const avatarR = Math.max(8, Math.min(bandThickness * 0.24, arcSpan * 0.34, isSingleRing ? 22 : 14));
        const avatarX = rOuter - paddingOuter - avatarR;
        c.save();
        c.beginPath();
        c.arc(avatarX, 0, avatarR, 0, Math.PI * 2);
        c.closePath();
        c.clip();
        c.drawImage(sliceImg, avatarX - avatarR, -avatarR, avatarR * 2, avatarR * 2);
        c.restore();
        c.beginPath();
        c.arc(avatarX, 0, avatarR, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        c.lineWidth = 1.5;
        c.stroke();
        const reserved = avatarR * 2 + 6;
        textAnchorX -= reserved;
        maxTextW = Math.max(16, maxTextW - reserved);
      }

      const label = formatSliceLabel(sl.item);
      c.font = `700 ${fontSize}px Inter, sans-serif`;
      const measured = c.measureText(label).width;

      if (measured > maxTextW && fontSize > minFont) {
        const scale = Math.max(0.7, maxTextW / measured);
        fontSize = Math.max(minFont, fontSize * scale);
        c.font = `700 ${fontSize}px Inter, sans-serif`;
      }

      const displayText = truncateText(c, label, maxTextW);

      const txtStyle = isNeon ? { fill: '#ffffff', shadow: rawBase } : getSliceTextColor(baseColor);
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.fillStyle = txtStyle.fill;
      c.shadowColor = txtStyle.shadow;
      c.shadowBlur = isNeon ? 14 : (material.id === 'matte' ? 0 : 4);
      c.shadowOffsetY = (isNeon || material.id === 'matte') ? 0 : 1;

      c.fillText(displayText, textAnchorX, 0);
      c.restore();
    }
  }

  function drawInnerPointer(c, size, ringSpec, wheelIdx) {
    const state = deps.state;
    const accent = getWheelAccent(wheelIdx);
    const ip = getInnerPointerGeom(size, ringSpec);
    const ptrAngle = state.pointers[wheelIdx] ? state.pointers[wheelIdx].angle : 0;

    c.save();
    c.translate(ip.px, ip.pivotY);
    c.rotate((ptrAngle * Math.PI) / 180);

    c.beginPath();
    c.moveTo(0, ip.len);
    c.lineTo(-ip.halfW, 0);
    c.lineTo(ip.halfW, 0);
    c.closePath();
    c.fillStyle = accent.dot;
    c.shadowColor = accent.dot;
    c.shadowBlur = 7;
    c.fill();
    c.lineWidth = 1.3;
    c.strokeStyle = '#080d1a';
    c.stroke();

    c.beginPath();
    c.arc(0, ip.t * 0.22, Math.max(1.6, ip.t * 0.22), 0, Math.PI * 2);
    c.fillStyle = '#080d1a';
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = '#f8fafc';
    c.stroke();
    c.restore();
  }

  function drawConcentricWheelCanvas(c, size, wheelIndices, compact) {
    const state = deps.state;
    const theme = getActiveTheme();
    const material = getActiveMaterial();
    const isNeon = theme.id === 'neon';
    const ringCount = wheelIndices.length;
    const layout = getConcentricLayout(size, ringCount);
    const { cx, cy, outerRimOuter, outerR, hubR, rings } = layout;
    const outerGlowBlur = Math.min(20, Math.max(12, Math.round(getWheelOuterMargin(size) * 0.65)));
    const canUseFullSpinCache = Boolean(
      state.isSpinning &&
      !state.isCelebrating &&
      !state.gameFinished &&
      typeof c.drawImage === 'function'
    );
    const spinScale = canUseFullSpinCache ? getEffectiveCanvasScale(size) : 1;

    function drawStaticUnderlay(uc) {
      uc.save();
      uc.beginPath();
      uc.arc(cx, cy, outerRimOuter, 0, Math.PI * 2);
      uc.shadowColor = isNeon ? '#00f5d4' : 'rgba(0, 0, 0, 0.56)';
      uc.shadowBlur = isNeon ? outerGlowBlur : Math.min(outerGlowBlur, compact ? 16 : 20);
      uc.fillStyle = theme.emptyBg || '#0f172a';
      uc.fill();
      uc.restore();

      const rimGrad = uc.createLinearGradient(0, 0, size, size);
      if (material.id === 'metal') {
        rimGrad.addColorStop(0, '#f8fafc');
        rimGrad.addColorStop(0.25, '#64748b');
        rimGrad.addColorStop(0.5, '#1e293b');
        rimGrad.addColorStop(0.75, '#e2e8f0');
        rimGrad.addColorStop(1, '#334155');
      } else if (material.id === 'glass') {
        rimGrad.addColorStop(0, 'rgba(224, 242, 254, 0.34)');
        rimGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.52)');
        rimGrad.addColorStop(1, 'rgba(186, 230, 253, 0.28)');
      } else if (material.id === 'matte') {
        rimGrad.addColorStop(0, '#1e2433');
        rimGrad.addColorStop(1, '#0f1420');
      } else {
        rimGrad.addColorStop(0, isNeon ? '#070414' : theme.rim[0]);
        rimGrad.addColorStop(0.5, isNeon ? '#0c0622' : theme.rim[1]);
        rimGrad.addColorStop(1, isNeon ? '#04020d' : theme.rim[2]);
      }
      uc.save();
      uc.beginPath();
      uc.arc(cx, cy, outerRimOuter, 0, Math.PI * 2);
      const woodPat = material.id === 'wood' ? getWoodBasePattern(uc) : null;
      uc.fillStyle = woodPat || rimGrad;
      uc.fill();
      if (material.id === 'wood') {
        uc.lineWidth = 2.4;
        uc.strokeStyle = isNeon ? '#22d3ee' : '#d97706';
        if (isNeon && !state.gameFinished) {
          uc.shadowColor = '#00f5d4';
          uc.shadowBlur = outerGlowBlur;
        }
        uc.stroke();
        uc.beginPath();
        uc.arc(cx, cy, outerR + 0.5, 0, Math.PI * 2);
        uc.lineWidth = 1.6;
        uc.strokeStyle = '#fde047';
        uc.stroke();
      } else if (isNeon && !state.gameFinished) {
        uc.strokeStyle = '#00f5d4';
        uc.shadowColor = '#00f5d4';
        uc.shadowBlur = outerGlowBlur;
        uc.lineWidth = 3.2;
        uc.stroke();
        uc.strokeStyle = '#ffffff';
        uc.shadowBlur = 0;
        uc.lineWidth = 1.0;
        uc.stroke();
      } else {
        uc.lineWidth = 2;
        uc.strokeStyle = state.gameFinished
          ? 'rgba(52, 211, 153, 0.65)'
          : material.id === 'glass'
          ? 'rgba(255, 255, 255, 0.72)'
          : material.id === 'metal'
          ? 'rgba(241, 245, 249, 0.72)'
          : material.id === 'matte'
          ? 'rgba(15, 23, 42, 0.95)'
          : (theme.rimStroke || getWheelAccent(wheelIndices[0]).border);
        uc.stroke();
      }
      uc.restore();

      if (isNeon && !state.gameFinished) {
        uc.save();
        uc.beginPath();
        uc.arc(cx, cy, outerR + 1.5, 0, Math.PI * 2);
        uc.strokeStyle = '#e879f9';
        uc.lineWidth = 2.0;
        uc.shadowColor = '#e879f9';
        uc.shadowBlur = 16;
        uc.stroke();
        uc.strokeStyle = '#fdf4ff';
        uc.shadowBlur = 0;
        uc.lineWidth = 0.75;
        uc.stroke();
        uc.restore();
      }

      if (material.id === 'glass' && !state.gameFinished) {
        drawGlassBackdrop(uc, cx, cy, outerR, hubR);
      }

      if (!state.gameFinished && canUseFullSpinCache) {
        for (let r = 1; r < ringCount; r++) {
          const spec = rings[r];
          const accent = getWheelAccent(wheelIndices[r]);
          drawRingSeparator(uc, cx, cy, spec, wheelIndices[r - 1], accent);
        }
      }
    }

    function drawRingSeparator(sc, scx, scy, spec, prevWheelIdx, accent) {
      sc.save();
      sc.beginPath();
      sc.arc(scx, scy, spec.sepOuter, 0, Math.PI * 2);
      sc.arc(scx, scy, spec.rOuter, 0, Math.PI * 2, true);
      const sepGrad = sc.createRadialGradient(scx, scy, spec.rOuter, scx, scy, spec.sepOuter);
      sepGrad.addColorStop(0, theme.sep[0]);
      sepGrad.addColorStop(0.5, theme.sep[1]);
      sepGrad.addColorStop(1, theme.sep[2]);
      sc.fillStyle = sepGrad;
      sc.fill();

      sc.beginPath();
      sc.arc(scx, scy, spec.sepOuter, 0, Math.PI * 2);
      sc.lineWidth = 1.4;
      sc.strokeStyle = isNeon ? '#e879f9' : getWheelAccent(prevWheelIdx).border;
      if (isNeon) {
        sc.shadowColor = '#e879f9';
        sc.shadowBlur = 12;
      }
      sc.stroke();

      sc.beginPath();
      sc.arc(scx, scy, spec.rOuter, 0, Math.PI * 2);
      sc.lineWidth = 1.6;
      sc.strokeStyle = isNeon ? '#00f5d4' : accent.border;
      if (isNeon) {
        sc.shadowColor = '#00f5d4';
        sc.shadowBlur = 12;
      }
      sc.stroke();
      sc.restore();
    }

    function drawStaticOverlay(oc) {
      drawWheelDomeFinish(oc, cx, cy, outerRimOuter, outerR, hubR, material.id);

      oc.save();
      oc.beginPath();
      oc.arc(cx, cy, hubR, 0, Math.PI * 2);
      if (material.id === 'wood') {
        oc.fillStyle = getWoodBasePattern(oc) || theme.hubFill || '#3b1d0a';
      } else if (material.id === 'metal') {
        const hg = oc.createRadialGradient(cx - hubR * 0.3, cy - hubR * 0.3, 2, cx, cy, hubR);
        hg.addColorStop(0, '#475569');
        hg.addColorStop(1, '#0f172a');
        oc.fillStyle = hg;
      } else {
        oc.fillStyle = theme.hubFill || '#080d1a';
      }
      oc.fill();
      oc.lineWidth = isNeon ? 2.8 : 2;
      oc.strokeStyle = isNeon
        ? '#00f5d4'
        : (material.id === 'wood'
          ? '#fde047'
          : material.id === 'metal'
          ? '#e2e8f0'
          : material.id === 'glass'
          ? 'rgba(255,255,255,0.75)'
          : getWheelAccent(wheelIndices[ringCount - 1]).border);
      if (isNeon) {
        oc.shadowColor = '#00f5d4';
        oc.shadowBlur = 18;
      }
      oc.stroke();
      oc.restore();

      if (ringCount >= 2) {
        oc.save();
        const beamGrad = oc.createLinearGradient(cx, cy - outerR, cx, cy - hubR);
        beamGrad.addColorStop(0, theme.beamColors[0]);
        beamGrad.addColorStop(0.5, theme.beamColors[1]);
        beamGrad.addColorStop(1, theme.beamColors[2]);
        oc.beginPath();
        oc.moveTo(cx, cy - outerR - 2);
        oc.lineTo(cx, cy - hubR - 2);
        oc.strokeStyle = beamGrad;
        oc.lineWidth = 1.8;
        oc.setLineDash([4, 4]);
        oc.stroke();
        oc.setLineDash([]);
        oc.restore();
      }
    }

    c.clearRect(0, 0, size, size);

    let drewUnderlaySprite = false;
    if (canUseFullSpinCache) {
      const underlayKey = `underlay|${size}|${Math.round(spinScale * 100)}|${wheelIndices.join(',')}|${compact ? 1 : 0}|${theme.id}|${material.id}`;
      const underlaySprite = getOrBuildRingSprite(underlayKey, size, spinScale, drawStaticUnderlay);
      if (underlaySprite) {
        c.drawImage(underlaySprite, 0, 0, size, size);
        drewUnderlaySprite = true;
      }
    }
    if (!drewUnderlaySprite) {
      drawStaticUnderlay(c);
    }

    if (state.gameFinished) {
      drawFinishedCanvasState(c, layout, size, compact, ringCount);
      c.save();
      c.beginPath();
      c.arc(cx, cy, hubR, 0, Math.PI * 2);
      c.fillStyle = theme.hubFill || '#080d1a';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(52, 211, 153, 0.5)';
      c.stroke();
      c.restore();
      return;
    }

    // Dibujar cada anillo (exterior -> medio -> interior)
    for (let r = 0; r < ringCount; r++) {
      const wheelIdx = wheelIndices[r];
      const wheel = state.wheels[wheelIdx];
      const spec = rings[r];
      const accent = getWheelAccent(wheelIdx);

      if (r > 0 && !drewUnderlaySprite) {
        drawRingSeparator(c, cx, cy, spec, wheelIndices[r - 1], accent);
      }

      if (!wheel || wheel.items.length === 0) {
        if (ringCount === 1) {
          drawEmptySingleWheel(c, cx, cy, spec.rOuter, size, accent.border, compact);
        } else {
          const shortLbl = ringCount >= 3 ? `Mín. 2 · ${deps.getWheelName(wheelIdx)}` : `Mín. 2 en ${deps.getWheelName(wheelIdx)}`;
          drawEmptyRingBand(c, cx, cy, spec.rInner, spec.rOuter, shortLbl, accent.dot, compact);
        }
      } else {
        const slices = getSlices(wheel.items);
        const canUseSprite = Boolean(
          state.isSpinning &&
          !state.isCelebrating &&
          state.highlights[wheelIdx] === -1 &&
          wheel.items.length >= 2 &&
          typeof c.drawImage === 'function'
        );
        let drewSprite = false;
        if (canUseSprite) {
          const scale = getEffectiveCanvasScale(size);
          const cacheKey = getRingCacheKey(size, scale, wheelIdx, r, ringCount, compact, wheel);
          const sprite = getOrBuildRingSprite(cacheKey, size, scale, (sctx) => {
            drawRingSegments({
              c: sctx,
              size,
              cx,
              cy,
              rInner: spec.rInner,
              rOuter: spec.rOuter,
              items: wheel.items,
              slices,
              angle: 0,
              wheelIdx,
              highlightIdx: -1,
              ringPos: r,
              ringCount,
              isCompact: compact,
            });
            drawRingPins(
              sctx,
              cx,
              cy,
              spec.pinOrbit,
              slices,
              0,
              spec.pinR,
              r === 0 ? (theme.pinFill || '#f8fafc') : accent.text,
              theme.pinStroke
            );
          });
          if (sprite) {
            c.save();
            c.translate(cx, cy);
            c.rotate(state.angles[wheelIdx]);
            c.drawImage(sprite, -cx, -cy, size, size);
            c.restore();
            drewSprite = true;
          }
        }
        if (!drewSprite) {
          drawRingSegments({
            c,
            size,
            cx,
            cy,
            rInner: spec.rInner,
            rOuter: spec.rOuter,
            items: wheel.items,
            slices,
            angle: state.angles[wheelIdx],
            wheelIdx,
            highlightIdx: state.highlights[wheelIdx],
            ringPos: r,
            ringCount,
            isCompact: compact,
          });
          drawRingPins(
            c,
            cx,
            cy,
            spec.pinOrbit,
            slices,
            state.angles[wheelIdx],
            spec.pinR,
            r === 0 ? (theme.pinFill || '#f8fafc') : accent.text,
            theme.pinStroke
          );
        }
      }
    }

    // Acabado superficial del material + centro (Hub) + guía vertical (cacheados durante el giro)
    let drewOverlaySprite = false;
    if (canUseFullSpinCache) {
      const overlayKey = `overlay|${size}|${Math.round(spinScale * 100)}|${wheelIndices.join(',')}|${compact ? 1 : 0}|${theme.id}|${material.id}`;
      const overlaySprite = getOrBuildRingSprite(overlayKey, size, spinScale, drawStaticOverlay);
      if (overlaySprite) {
        c.drawImage(overlaySprite, 0, 0, size, size);
        drewOverlaySprite = true;
      }
    }
    if (!drewOverlaySprite) {
      drawStaticOverlay(c);
    }

    // Punteros físicos en vivo para anillos interiores (medio e interior)
    if (ringCount >= 2) {
      for (let r = 1; r < ringCount; r++) {
        drawInnerPointer(c, size, rings[r], wheelIndices[r]);
      }
    }
  }

  function drawWheel() {
    if (!deps) return;
    const groups = getWheelGroups(deps.state.wheelCount);
    if (groups.length === 1) {
      if (mainCtx) {
        drawConcentricWheelCanvas(mainCtx, mainCanvasSize, groups[0], false);
      }
    } else {
      for (let g = 0; g < groups.length; g++) {
        const slot = multiSlots[g];
        if (slot && slot.ctx) {
          drawConcentricWheelCanvas(slot.ctx, slot.size || 280, groups[g], true);
        }
      }
    }
  }

  // =========================================================================
  // FÍSICA DE COLISIÓN FLECHAS ↔ PIVOTES
  // =========================================================================

  function getNearPins(geom, size, wheelAngle, items) {
    if (!geom || !deps || !items || items.length <= 1 || deps.state.gameFinished) return [];
    const c = size / 2;
    const slices = getSlices(items);
    const pins = [];
    for (let i = 0; i < slices.length; i++) {
      const a = wheelAngle + slices[i].startOffset;
      let d = (a + Math.PI / 2) % (2 * Math.PI);
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < 0.75) {
        pins.push([c + Math.cos(a) * geom.pinOrbit, c + Math.sin(a) * geom.pinOrbit]);
      }
    }
    return pins;
  }

  function distToSegmentSq(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    let t = len > 0 ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + t * dx - px;
    const qy = ay + t * dy - py;
    return qx * qx + qy * qy;
  }

  function pointerOverlaps(geom, deg, pins) {
    if (!pins.length) return false;
    const rad = (deg * Math.PI) / 180;
    const cs = Math.cos(rad);
    const sn = Math.sin(rad);
    const pts = geom.poly.map(([x, y]) => [geom.px + x * cs - y * sn, geom.py + x * sn + y * cs]);
    const r = geom.pinR + geom.pad;
    const r2 = r * r;
    for (const [qx, qy] of pins) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if ((yi > qy) !== (yj > qy) && qx < ((xj - xi) * (qy - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) return true;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if (distToSegmentSq(qx, qy, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) < r2) return true;
      }
    }
    return false;
  }

  function stepPointer(ptr, geom, pins, pushSign, dt) {
    if (!geom) {
      ptr.angle = 0;
      ptr.vel = 0;
      return;
    }

    if (pointerOverlaps(geom, ptr.angle, pins)) {
      let found = null;
      for (let m = PTR_STEP_DEG; m <= 2 * PTR_MAX_DEG; m += PTR_STEP_DEG) {
        const a = ptr.angle + pushSign * m;
        if (Math.abs(a) > PTR_MAX_DEG) break;
        if (!pointerOverlaps(geom, a, pins)) { found = a; break; }
      }
      if (found === null) {
        for (let m = PTR_STEP_DEG; m <= 2 * PTR_MAX_DEG; m += PTR_STEP_DEG) {
          const a = ptr.angle - pushSign * m;
          if (Math.abs(a) > PTR_MAX_DEG) break;
          if (!pointerOverlaps(geom, a, pins)) { found = a; break; }
        }
      }
      if (found !== null) {
        ptr.angle = found;
        if (ptr.vel * pushSign < 0) ptr.vel = 0;
      }
    }

    const stiffness = 380;
    const damping = 17;
    ptr.vel += (-stiffness * ptr.angle - damping * ptr.vel) * dt;
    let target = ptr.angle + ptr.vel * dt;
    target = Math.max(-PTR_MAX_DEG, Math.min(PTR_MAX_DEG, target));

    if (pins.length) {
      const delta = target - ptr.angle;
      const steps = Math.max(1, Math.ceil(Math.abs(delta) / PTR_STEP_DEG));
      for (let k = 1; k <= steps; k++) {
        const a = ptr.angle + (delta * k) / steps;
        if (pointerOverlaps(geom, a, pins)) {
          target = ptr.angle + (delta * (k - 1)) / steps;
          ptr.vel = -ptr.vel * 0.18;
          break;
        }
      }
    }
    ptr.angle = target;

    if (Math.abs(ptr.angle) < 0.05 && Math.abs(ptr.vel) < 0.6) {
      ptr.angle = 0;
      ptr.vel = 0;
    }
  }

  function applyPointerTransforms() {
    if (!deps) return;
    const state = deps.state;
    const groups = getWheelGroups(state.wheelCount);
    if (groups.length === 1) {
      if (deps.pointer) {
        const outerIdx = groups[0][0];
        deps.pointer.style.transform = `rotate(${state.pointers[outerIdx].angle.toFixed(2)}deg)`;
      }
    } else {
      for (let g = 0; g < groups.length; g++) {
        const slot = multiSlots[g];
        if (slot && slot.pointer) {
          const outerIdx = groups[g][0];
          slot.pointer.style.transform = `rotate(${state.pointers[outerIdx].angle.toFixed(2)}deg)`;
        }
      }
    }
  }

  function runPointerPhysics(dt) {
    if (!deps) return;
    const state = deps.state;
    const groups = getWheelGroups(state.wheelCount);

    for (let g = 0; g < groups.length; g++) {
      const wheelIndices = groups[g];
      const isMain = groups.length === 1;
      const size = isMain ? mainCanvasSize : (multiSlots[g] ? multiSlots[g].size || 280 : 280);
      const outerGeom = isMain ? mainOuterPtrGeom : (multiSlots[g] ? multiSlots[g].ptrGeom : null);
      const layout = getConcentricLayout(size, wheelIndices.length);

      for (let r = 0; r < wheelIndices.length; r++) {
        const wheelIdx = wheelIndices[r];
        const dir = r % 2 === 0 ? 1 : -1;
        const pushSign = dir > 0 ? -1 : 1;
        const geom = r === 0 ? outerGeom : getInnerPointerGeom(size, layout.rings[r]);
        stepPointer(
          state.pointers[wheelIdx],
          geom,
          getNearPins(geom, size, state.angles[wheelIdx], state.wheels[wheelIdx].items),
          pushSign,
          dt
        );
      }
    }

    applyPointerTransforms();
  }

  function pointersAtRest() {
    if (!deps) return true;
    const state = deps.state;
    for (let i = 0; i < state.wheelCount; i++) {
      if (state.pointers[i].angle !== 0 || state.pointers[i].vel !== 0) return false;
    }
    return true;
  }

  function idleTick(now) {
    idleRaf = null;
    if (!deps) return;
    const state = deps.state;
    if (state.isSpinning || state.isCelebrating) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;
    const wasResting = pointersAtRest();
    runPointerPhysics(dt);
    if (!(wasResting && pointersAtRest())) drawWheel();
    if (now < idleUntil) idleRaf = requestAnimationFrame(idleTick);
  }

  function kickIdlePhysics() {
    if (!deps) return;
    const state = deps.state;
    if (state.isSpinning || state.isCelebrating) return;
    idleUntil = performance.now() + 1600;
    if (!idleRaf) {
      state.lastFrameTime = performance.now();
      idleRaf = requestAnimationFrame(idleTick);
    }
  }

  function triggerPointerSnap(wheelIdx, speedFactor) {
    if (!deps) return;
    const state = deps.state;
    const ptr = state.pointers[wheelIdx];
    if (!ptr) return;
    const dir = getWheelDirection(wheelIdx);
    const pushSign = dir > 0 ? -1 : 1;
    ptr.vel += pushSign * speedFactor * 240;

    if (window.RULETA_AUDIO) {
      if (state.wheelCount <= 2) {
        window.RULETA_AUDIO.playTick(wheelIdx === 0 ? 'outer' : 'inner', speedFactor);
      } else {
        window.RULETA_AUDIO.playTick(wheelIdx, speedFactor);
      }
    }
  }

  function measurePointerZone(geom, size, pushSign, travelSign) {
    if (!geom) return { reach: 0.04, slip: 0.04 };
    const c = size / 2;
    const pinAt = (d) => {
      const a = -Math.PI / 2 + travelSign * d;
      return [[c + Math.cos(a) * geom.pinOrbit, c + Math.sin(a) * geom.pinOrbit]];
    };
    let reach = null;
    let ang = 0;
    let touched = false;
    for (let d = -0.5; d <= 0.9; d += 0.0025) {
      const pins = pinAt(d);
      if (pointerOverlaps(geom, ang, pins)) {
        if (reach === null) reach = -d;
        touched = true;
        let freed = false;
        for (let m = PTR_STEP_DEG; m <= 170; m += PTR_STEP_DEG) {
          const a2 = ang + pushSign * m;
          if (!pointerOverlaps(geom, a2, pins)) { ang = a2; freed = true; break; }
        }
        if (!freed) return { reach: reach || 0, slip: 0.9 };
      }
      while (Math.abs(ang) > 1e-6) {
        const next = Math.abs(ang) <= PTR_STEP_DEG ? 0 : ang - Math.sign(ang) * PTR_STEP_DEG;
        if (pointerOverlaps(geom, next, pins)) break;
        ang = next;
      }
      if (touched && ang === 0 && d > 0) return { reach: Math.max(0, reach || 0), slip: d };
    }
    return { reach: Math.max(0, reach || 0), slip: 0.9 };
  }

  function getZoneForWheel(wheelIdx) {
    const placement = findWheelPlacement(wheelIdx);
    const isMain = placement.groupCount === 1;
    const slot = isMain ? null : multiSlots[placement.groupIdx];
    const size = isMain ? mainCanvasSize : (slot ? slot.size || 280 : 280);
    const outerGeom = isMain ? mainOuterPtrGeom : (slot ? slot.ptrGeom : null);
    const layout = getConcentricLayout(size, placement.ringCount);
    const ringSpec = layout.rings[placement.ringPos];
    const dir = placement.ringPos % 2 === 0 ? 1 : -1;
    const pushSign = dir > 0 ? -1 : 1;

    const cacheKey = `${size}_${placement.ringCount}`;
    if (isMain) {
      if (mainZoneCache.key !== cacheKey) {
        mainZoneCache = { key: cacheKey, zones: {} };
      }
      if (!mainZoneCache.zones[placement.ringPos]) {
        const geom = placement.ringPos === 0 ? outerGeom : getInnerPointerGeom(size, ringSpec);
        mainZoneCache.zones[placement.ringPos] = measurePointerZone(geom, size, pushSign, dir);
      }
      return mainZoneCache.zones[placement.ringPos];
    }

    if (!slot) return { reach: 0.04, slip: 0.04 };
    if (!slot.zoneCache || slot.zoneCache.key !== cacheKey) {
      slot.zoneCache = { key: cacheKey, zones: {} };
    }
    if (!slot.zoneCache.zones[placement.ringPos]) {
      const geom = placement.ringPos === 0 ? outerGeom : getInnerPointerGeom(size, ringSpec);
      slot.zoneCache.zones[placement.ringPos] = measurePointerZone(geom, size, pushSign, dir);
    }
    return slot.zoneCache.zones[placement.ringPos];
  }

  /**
   * Selecciona primero la opción ganadora con probabilidad exacta proporcional a su peso,
   * y luego calcula el ángulo destino seguro dentro de su arco evitando colisión de pivotes.
   */
  function computeTargetAngle(currentAngle, items, direction, minSpins, maxSpins, zone = null) {
    if (!Array.isArray(items) || items.length <= 1) return currentAngle;
    const slices = getSlices(items);
    if (slices.length <= 1) return currentAngle;

    const totalWeight = slices[0].totalWeight;
    let r = secureRandom() * totalWeight;
    let winIdx = slices.length - 1;
    for (let i = 0; i < slices.length; i++) {
      r -= slices[i].weight;
      if (r <= 0) {
        winIdx = i;
        break;
      }
    }

    const winSlice = slices[winIdx];
    const span = winSlice.span;
    const edge = span * 0.08;
    const reach = (zone ? zone.reach : 0) + 0.012;
    const slip = (zone ? zone.slip : 0) + 0.012;
    let lo = Math.max(edge, direction > 0 ? reach : slip);
    let hi = span - Math.max(edge, direction > 0 ? slip : reach);
    if (lo > hi) {
      lo = hi = span / 2;
    }
    const posInSlice = lo + secureRandom() * Math.max(0, hi - lo);
    const desiredLocal = winSlice.startOffset + posInSlice;

    const twoPi = 2 * Math.PI;
    const desiredAngleMod = (((-Math.PI / 2 - desiredLocal) % twoPi) + twoPi) % twoPi;
    const currMod = ((currentAngle % twoPi) + twoPi) % twoPi;
    const spins = minSpins + Math.floor(secureRandom() * (maxSpins - minSpins + 1));

    if (direction > 0) {
      let forwardDelta = desiredAngleMod - currMod;
      if (forwardDelta <= 0) forwardDelta += twoPi;
      return currentAngle + spins * twoPi + forwardDelta;
    }
    let backwardDelta = currMod - desiredAngleMod;
    if (backwardDelta <= 0) backwardDelta += twoPi;
    return currentAngle - (spins * twoPi + backwardDelta);
  }

  // =========================================================================
  // CONFETI EN PANTALLA COMPLETA
  // =========================================================================

  function launchConfetti(extraFestive = false) {
    if (!deps || !deps.confettiCanvas) return;
    const cCanvas = deps.confettiCanvas;
    const cCtx = cCanvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    cCanvas.width = window.innerWidth * dpr;
    cCanvas.height = window.innerHeight * dpr;
    cCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cCanvas.classList.remove('hidden');

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cp = deps && deps.state && deps.state.customPalette;
    const theme = getActiveTheme();
    const colors = (cp && cp.enabled && Array.isArray(cp.colors) && cp.colors.length >= 2)
      ? [...cp.colors, '#facc15', '#ffffff']
      : [...(theme.palettes[0] || PALETTES[0]), ...(theme.palettes[1] || PALETTES[1]), '#facc15', '#34d399'];
    confettiParticles = [];

    const baseCount = extraFestive ? 180 : 115;
    const count = Math.min(baseCount, Math.max(75, Math.floor(w / 8)));
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      confettiParticles.push({
        x: fromLeft ? w * 0.12 + Math.random() * w * 0.25 : w * 0.63 + Math.random() * w * 0.25,
        y: h * 0.35 + (Math.random() - 0.5) * 120,
        vx: (Math.random() - 0.5) * 15 + (fromLeft ? 3.2 : -3.2),
        vy: -Math.random() * (extraFestive ? 14.5 : 12.5) - 5,
        size: 6 + Math.random() * 6.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        vRot: (Math.random() - 0.5) * 15,
        opacity: 1,
        shape: Math.random() > 0.35 ? 'rect' : 'circle',
      });
    }

    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);

    function tick() {
      cCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = 0;
      for (const p of confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.31;
        p.vx *= 0.99;
        p.rotation += p.vRot;
        if (p.y > window.innerHeight * 0.72) p.opacity -= 0.022;

        if (p.opacity > 0.02 && p.y < window.innerHeight + 40) {
          alive++;
          cCtx.save();
          cCtx.globalAlpha = Math.max(0, p.opacity);
          cCtx.translate(p.x, p.y);
          cCtx.rotate((p.rotation * Math.PI) / 180);
          cCtx.fillStyle = p.color;
          if (p.shape === 'rect') {
            cCtx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
          } else {
            cCtx.beginPath();
            cCtx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
            cCtx.fill();
          }
          cCtx.restore();
        }
      }
      if (alive > 0) {
        confettiAnimId = requestAnimationFrame(tick);
      } else {
        cCanvas.classList.add('hidden');
        confettiAnimId = null;
      }
    }
    confettiAnimId = requestAnimationFrame(tick);
  }

  function registerMultiSlots(slotDefs) {
    multiSlots = (slotDefs || []).map((s, idx) => ({
      index: idx,
      wrapper: s.wrapper,
      stage: s.stage,
      canvas: s.canvas,
      ctx: s.canvas ? s.canvas.getContext('2d') : null,
      pointerWrap: s.pointerWrap,
      pointer: s.pointer,
      size: 280,
      ptrGeom: null,
      zoneCache: null,
    }));

    if ('ResizeObserver' in window) {
      multiSlots.forEach((slot) => {
        if (slot.wrapper) {
          const ro = new ResizeObserver(scheduleResize);
          ro.observe(slot.wrapper);
          resizeObservers.push(ro);
        }
      });
    }
  }

  function init(options) {
    deps = options;
    mainCtx = deps.canvas ? deps.canvas.getContext('2d') : null;

    if (Array.isArray(deps.multiSlots)) {
      registerMultiSlots(deps.multiSlots);
    }

    window.addEventListener('resize', scheduleResize);
    window.addEventListener('orientationchange', scheduleResize);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      let vvTimer = null;
      window.visualViewport.addEventListener('resize', () => {
        if (vvTimer) clearTimeout(vvTimer);
        vvTimer = setTimeout(() => {
          vvTimer = null;
          scheduleResize();
        }, 80);
      });
    }
    if ('ResizeObserver' in window && deps.canvasWrapper) {
      const ro = new ResizeObserver(scheduleResize);
      ro.observe(deps.canvasWrapper);
      resizeObservers.push(ro);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => drawWheel());
    }
  }

  window.RULETA_WHEEL = {
    PALETTES,
    VISUAL_THEMES,
    WHEEL_MATERIALS,
    CURATED_CUSTOM_PALETTES,
    WHEEL_ACCENTS,
    mixHex,
    hexToRgba,
    getWoodBaseCanvas,
    getMetalDiscCanvas,
    getActiveTheme,
    getActiveMaterial,
    getCachedSliceImage,
    getSliceTextColor,
    getWheelGroups,
    init,
    registerMultiSlots,
    secureRandom,
    getWheelDirection,
    getWheelAccent,
    getWheelColor,
    getSlices,
    getIndexAtTop,
    easeOutQuart,
    getEffectiveCanvasScale,
    resizeCanvas,
    scheduleResize,
    drawWheel,
    runPointerPhysics,
    kickIdlePhysics,
    applyPointerTransforms,
    triggerPointerSnap,
    getZoneForWheel,
    computeTargetAngle,
    launchConfetti,
    clearRingSpriteCache: () => ringSpriteCache.clear(),
  };
})();
