/**
 * =========================================================================
 * TIER LIST MAKER v1.4 · PERSISTENCIA, BIBLIOTECA, PACKS, ETIQUETAS, NOTAS Y EXPORTACIÓN PNG HD
 * - localStorage key: rdev_tierlist_v1 (migración automática v1.0–v1.3 -> v1.4)
 * - Biblioteca de hasta 24 Tier Lists guardadas con categorías
 * - Formatos de exportación PNG HD 2x: Auto, 1:1, 16:9, 9:16 + marcas de agua opcionales
 * - Compresión local de imágenes (<= 240px) sin subir nada a servidores externos
 * =========================================================================
 */
window.TIER_STORAGE = (function () {
  'use strict';

  const STORAGE_KEY = 'rdev_tierlist_v1';
  const MAX_LISTS = 24;
  const LIST_CATEGORIES = ['General', 'Juegos', 'Cine y TV', 'Comida', 'Tecnología', 'Otros'];
  const DEFAULT_WATERMARK = 'Creado con Tier List Maker · RDev × Gemini • Hub';

  const EXPORT_FORMATS = [
    { id: 'auto', label: 'Auto', sub: 'Altura libre', w: 1080, h: 0, fileTag: 'auto' },
    { id: '1:1', label: '1:1', sub: 'Post / Cuadrado', w: 1080, h: 1080, fileTag: '1x1' },
    { id: '16:9', label: '16:9', sub: 'Video / Horizontal', w: 1280, h: 720, fileTag: '16x9' },
    { id: '9:16', label: '9:16', sub: 'Story / Vertical', w: 1080, h: 1920, fileTag: '9x16' },
  ];

  const EXPORT_THEMES = [
    { id: 'cyber', label: 'Estudio Cian', base: '#080d1a', glowA: 'rgba(34,211,238,0.16)', glowB: 'rgba(99,102,241,0.10)', rowBg: '#0b1224', stroke: 'rgba(148,163,184,0.22)', swatch: 'linear-gradient(135deg,#080d1a,#0ea5e9)' },
    { id: 'midnight', label: 'Noche Índigo', base: '#0b0a1f', glowA: 'rgba(129,140,248,0.22)', glowB: 'rgba(192,132,252,0.12)', rowBg: '#121030', stroke: 'rgba(165,180,252,0.24)', swatch: 'linear-gradient(135deg,#0b0a1f,#6366f1)' },
    { id: 'obsidian', label: 'Obsidiana', base: '#050507', glowA: 'rgba(148,163,184,0.10)', glowB: 'rgba(71,85,105,0.08)', rowBg: '#0f1014', stroke: 'rgba(255,255,255,0.14)', swatch: 'linear-gradient(135deg,#050507,#334155)' },
    { id: 'sunset', label: 'Atardecer Neón', base: '#120718', glowA: 'rgba(244,63,94,0.20)', glowB: 'rgba(251,146,60,0.14)', rowBg: '#1b0d24', stroke: 'rgba(251,113,133,0.24)', swatch: 'linear-gradient(135deg,#120718,#f43f5e)' },
  ];

  const TIER_PALETTE = [
    '#f43f5e',
    '#fb923c',
    '#fbbf24',
    '#eab308',
    '#34d399',
    '#22d3ee',
    '#818cf8',
    '#c084fc',
  ];

  const CARD_COLORS = [
    '#1e293b',
    '#312e81',
    '#164e63',
    '#064e3b',
    '#78350f',
    '#881337',
    '#4c1d95',
    '#1e3a8a',
  ];

  function makeId(prefix, idx) {
    return prefix + '_' + Date.now().toString(36) + '_' + (idx || 0) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function sanitizeCategory(cat) {
    const clean = String(cat || '').trim();
    return LIST_CATEGORIES.indexOf(clean) !== -1 ? clean : 'General';
  }

  function getDefaultExportSettings() {
    return {
      format: 'auto',
      bgTheme: 'cyber',
      watermarkEnabled: true,
      watermarkText: DEFAULT_WATERMARK,
      watermarkPos: 'footer',
      watermarkOpacity: 0.65,
      showCounter: true,
    };
  }

  function sanitizeExportSettings(raw) {
    const base = getDefaultExportSettings();
    if (!raw || typeof raw !== 'object') return base;
    const validFormats = EXPORT_FORMATS.map(function (f) { return f.id; });
    const validThemes = EXPORT_THEMES.map(function (t) { return t.id; });
    const validPositions = ['footer', 'corner', 'diagonal'];
    const opacityNum = Number(raw.watermarkOpacity);
    return {
      format: validFormats.indexOf(raw.format) !== -1 ? raw.format : base.format,
      bgTheme: validThemes.indexOf(raw.bgTheme) !== -1 ? raw.bgTheme : base.bgTheme,
      watermarkEnabled: raw.watermarkEnabled !== false,
      watermarkText: typeof raw.watermarkText === 'string' ? raw.watermarkText.slice(0, 64) : base.watermarkText,
      watermarkPos: validPositions.indexOf(raw.watermarkPos) !== -1 ? raw.watermarkPos : base.watermarkPos,
      watermarkOpacity: Number.isFinite(opacityNum) ? Math.max(0.15, Math.min(1, opacityNum)) : base.watermarkOpacity,
      showCounter: raw.showCounter !== false,
    };
  }

  function parseTagsInput(raw) {
    const arr = Array.isArray(raw)
      ? raw
      : (typeof raw === 'string' ? raw.split(/[,;#\n]+/) : []);
    const seen = {};
    const out = [];
    for (let i = 0; i < arr.length && out.length < 5; i++) {
      const clean = String(arr[i] || '').replace(/^#+/, '').trim().slice(0, 20);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      out.push(clean);
    }
    return out;
  }

  function sanitizeItem(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 48) : '';
    const image = typeof raw.image === 'string' ? raw.image : '';
    if (!text && !image) return null;
    return {
      id: (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.trim().slice(0, 64) : makeId('it', idx),
      text: text,
      image: image,
      color: (typeof raw.color === 'string' && raw.color.trim()) ? raw.color.trim().slice(0, 24) : CARD_COLORS[(idx || 0) % CARD_COLORS.length],
      tags: parseTagsInput(raw.tags),
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 240) : '',
    };
  }

  function sanitizeTier(raw, idx) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const items = Array.isArray(obj.items)
      ? obj.items.map(function (it, i) { return sanitizeItem(it, i); }).filter(Boolean)
      : [];
    return {
      id: (typeof obj.id === 'string' && obj.id.trim()) ? obj.id.trim().slice(0, 64) : makeId('t', idx),
      label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 24) : ('N' + ((idx || 0) + 1)),
      color: (typeof obj.color === 'string' && obj.color.trim()) ? obj.color.trim().slice(0, 24) : TIER_PALETTE[(idx || 0) % TIER_PALETTE.length],
      items: items,
    };
  }

  function getDefaultState() {
    return {
      id: 'tl_main',
      title: 'Mi Tier List',
      category: 'General',
      cardStyle: 'square',
      tiers: [
        { id: 't_s', label: 'S', color: '#f43f5e', items: [] },
        { id: 't_a', label: 'A', color: '#fb923c', items: [] },
        { id: 't_b', label: 'B', color: '#fbbf24', items: [] },
        { id: 't_c', label: 'C', color: '#34d399', items: [] },
        { id: 't_d', label: 'D', color: '#22d3ee', items: [] },
      ],
      pool: [],
      updatedAt: Date.now(),
    };
  }

  function sanitizeList(raw, fallbackId) {
    const base = getDefaultState();
    if (!raw || typeof raw !== 'object') {
      base.id = fallbackId || makeId('tl', 0);
      return base;
    }
    const tiers = (Array.isArray(raw.tiers) && raw.tiers.length)
      ? raw.tiers.slice(0, 20).map(function (t, i) { return sanitizeTier(t, i); })
      : base.tiers;
    const pool = Array.isArray(raw.pool)
      ? raw.pool.map(function (it, i) { return sanitizeItem(it, i); }).filter(Boolean)
      : [];
    const id = (typeof raw.id === 'string' && raw.id.trim())
      ? raw.id.trim().slice(0, 64)
      : (fallbackId || makeId('tl', 0));
    return {
      id: id,
      title: (typeof raw.title === 'string' && raw.title.trim()) ? raw.title.trim().slice(0, 60) : 'Mi Tier List',
      category: sanitizeCategory(raw.category),
      cardStyle: raw.cardStyle === 'pill' ? 'pill' : 'square',
      tiers: tiers,
      pool: pool,
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    };
  }

  function sanitizeCustomTemplates(raw) {
    if (!Array.isArray(raw)) return [];
    const max = (window.TIER_PACKS && window.TIER_PACKS.MAX_CUSTOM_TEMPLATES) || 20;
    const out = [];
    for (let i = 0; i < raw.length && out.length < max; i++) {
      if (window.TIER_PACKS && typeof window.TIER_PACKS.sanitizeCustomTemplate === 'function') {
        const clean = window.TIER_PACKS.sanitizeCustomTemplate(raw[i], i);
        if (clean) out.push(clean);
      } else if (raw[i] && typeof raw[i] === 'object') {
        out.push(Object.assign({}, raw[i]));
      }
    }
    return out;
  }

  function getDefaultLibrary() {
    const main = getDefaultState();
    return {
      version: 'v1.4',
      activeListId: main.id,
      exportSettings: getDefaultExportSettings(),
      customTemplates: [],
      lists: [main],
    };
  }

  function normalizeLibrary(raw) {
    if (!raw || typeof raw !== 'object') return getDefaultLibrary();
    const exportSettings = sanitizeExportSettings(raw.exportSettings);
    const customTemplates = sanitizeCustomTemplates(raw.customTemplates);

    if (Array.isArray(raw.lists) && raw.lists.length > 0) {
      const seen = {};
      const lists = [];
      for (let i = 0; i < raw.lists.length && lists.length < MAX_LISTS; i++) {
        const clean = sanitizeList(raw.lists[i], makeId('tl', i));
        let uid = clean.id;
        let suffix = 2;
        while (seen[uid]) {
          uid = clean.id.slice(0, 56) + '_' + suffix;
          suffix++;
        }
        seen[uid] = true;
        clean.id = uid;
        lists.push(clean);
      }
      if (!lists.length) return getDefaultLibrary();
      const activeId = (typeof raw.activeListId === 'string' && lists.some(function (l) { return l.id === raw.activeListId; }))
        ? raw.activeListId
        : lists[0].id;
      return {
        version: 'v1.4',
        activeListId: activeId,
        exportSettings: exportSettings,
        customTemplates: customTemplates,
        lists: lists,
      };
    }

    if (Array.isArray(raw.tiers) && raw.tiers.length > 0) {
      const migrated = sanitizeList(raw, 'tl_main');
      return {
        version: 'v1.4',
        activeListId: migrated.id,
        exportSettings: exportSettings,
        customTemplates: customTemplates,
        lists: [migrated],
      };
    }

    return getDefaultLibrary();
  }

  function loadLibrary() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultLibrary();
      const parsed = JSON.parse(raw);
      return normalizeLibrary(parsed);
    } catch (_) {
      return getDefaultLibrary();
    }
  }

  function saveLibrary(lib) {
    try {
      const clean = normalizeLibrary(lib);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 'v1.4',
        activeListId: clean.activeListId,
        exportSettings: clean.exportSettings,
        customTemplates: clean.customTemplates,
        lists: clean.lists,
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function getActiveList(lib) {
    if (!lib || !Array.isArray(lib.lists) || !lib.lists.length) return getDefaultState();
    const found = lib.lists.find(function (l) { return l.id === lib.activeListId; });
    return found || lib.lists[0];
  }

  function createNewList(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const base = getDefaultState();
    const tiers = (Array.isArray(o.tiers) && o.tiers.length)
      ? o.tiers.map(function (t, i) { return sanitizeTier(t, i); })
      : base.tiers.map(function (t, i) { return sanitizeTier(Object.assign({}, t, { id: makeId('t', i), items: [] }), i); });
    const pool = Array.isArray(o.pool)
      ? o.pool.map(function (it, i) { return sanitizeItem(it, i); }).filter(Boolean)
      : [];
    return {
      id: makeId('tl', 0),
      title: (typeof o.title === 'string' && o.title.trim()) ? o.title.trim().slice(0, 60) : 'Nueva Tier List',
      category: sanitizeCategory(o.category || 'General'),
      cardStyle: o.cardStyle === 'pill' ? 'pill' : 'square',
      tiers: tiers,
      pool: pool,
      updatedAt: Date.now(),
    };
  }

  function duplicateList(list) {
    const src = sanitizeList(list, makeId('tl', 0));
    const baseTitle = String(src.title || 'Tier List').replace(/\s*\(copia(?:\s+\d+)?\)\s*$/i, '').trim();
    const copyTitle = (baseTitle + ' (copia)').slice(0, 60);
    return {
      id: makeId('tl', 0),
      title: copyTitle,
      category: src.category,
      cardStyle: src.cardStyle,
      tiers: src.tiers.map(function (t, ti) {
        return {
          id: makeId('t', ti),
          label: t.label,
          color: t.color,
          items: t.items.map(function (it, ii) {
            return {
              id: makeId('it', ii),
              text: it.text,
              image: it.image,
              color: it.color,
              tags: Array.isArray(it.tags) ? it.tags.slice() : [],
              note: typeof it.note === 'string' ? it.note : '',
            };
          }),
        };
      }),
      pool: src.pool.map(function (it, ii) {
        return {
          id: makeId('it', ii),
          text: it.text,
          image: it.image,
          color: it.color,
          tags: Array.isArray(it.tags) ? it.tags.slice() : [],
          note: typeof it.note === 'string' ? it.note : '',
        };
      }),
      updatedAt: Date.now(),
    };
  }

  function loadState() {
    return getActiveList(loadLibrary());
  }

  function saveState(state) {
    const lib = loadLibrary();
    const clean = sanitizeList(state, state && state.id ? state.id : lib.activeListId);
    const idx = lib.lists.findIndex(function (l) { return l.id === clean.id; });
    if (idx !== -1) lib.lists[idx] = clean;
    else lib.lists.unshift(clean);
    lib.activeListId = clean.id;
    return saveLibrary(lib);
  }

  function compressImageFile(file, maxSize) {
    const limit = maxSize || 240;
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('No se pudo leer la imagen.')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Formato de imagen inválido.')); };
        img.onload = function () {
          const canvas = document.createElement('canvas');
          const ratio = Math.min(limit / img.width, limit / img.height, 1);
          const w = Math.max(1, Math.round(img.width * ratio));
          const h = Math.max(1, Math.round(img.height * ratio));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try {
            const out = canvas.toDataURL('image/webp', 0.82);
            resolve(out && out.startsWith('data:image/webp') ? out : canvas.toDataURL('image/jpeg', 0.82));
          } catch (_) {
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function loadImageElement(src) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const candidate = current ? (current + ' ' + words[i]) : words[i];
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = words[i];
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  }

  function getFormatDef(id) {
    return EXPORT_FORMATS.find(function (f) { return f.id === id; }) || EXPORT_FORMATS[0];
  }

  function getThemeDef(id) {
    return EXPORT_THEMES.find(function (t) { return t.id === id; }) || EXPORT_THEMES[0];
  }

  function computeLayout(tiers, width, fixedHeight, isPill, fitScale) {
    const padX = Math.round(28 * Math.max(0.8, fitScale));
    const headerH = fixedHeight > 0 ? Math.round((fixedHeight >= 1500 ? 116 : 78) * Math.max(0.82, fitScale)) : 82;
    const footerH = fixedHeight > 0 ? Math.round((fixedHeight >= 1500 ? 64 : 46) * Math.max(0.82, fitScale)) : 46;
    const labelW = Math.round(118 * fitScale);
    const rowGap = Math.max(5, Math.round(10 * fitScale));
    const innerPad = Math.max(5, Math.round(10 * fitScale));
    const cardGap = Math.max(5, Math.round(10 * fitScale));
    const cardW = Math.max(40, Math.round((isPill ? 168 : 92) * fitScale));
    const cardH = Math.max(24, Math.round((isPill ? 44 : 92) * fitScale));
    const minRowH = Math.max(42, Math.round(102 * fitScale));
    const contentW = Math.max(80, width - padX * 2 - labelW - innerPad * 2);
    const cardsPerRow = Math.max(1, Math.floor((contentW + cardGap) / (cardW + cardGap)));

    const rowMetrics = tiers.map(function (t) {
      const len = (t.items && t.items.length) || 0;
      const linesCount = Math.max(1, Math.ceil(len / cardsPerRow));
      const h = Math.max(minRowH, innerPad * 2 + linesCount * cardH + Math.max(0, linesCount - 1) * cardGap);
      return { height: h };
    });

    const totalRowsH = rowMetrics.reduce(function (s, m) { return s + m.height; }, 0) +
      Math.max(0, tiers.length - 1) * rowGap;

    return {
      padX: padX,
      headerH: headerH,
      footerH: footerH,
      labelW: labelW,
      rowGap: rowGap,
      innerPad: innerPad,
      cardGap: cardGap,
      cardW: cardW,
      cardH: cardH,
      cardsPerRow: cardsPerRow,
      rowMetrics: rowMetrics,
      totalRowsH: totalRowsH,
      fitScale: fitScale,
    };
  }

  async function renderTierListCanvas(state, options) {
    const cfg = sanitizeExportSettings(options);
    const scale = Math.max(1, Math.min(2, Number(options && options.scale) || 2));
    const fmt = getFormatDef(cfg.format);
    const theme = getThemeDef(cfg.bgTheme);
    const tiers = Array.isArray(state && state.tiers) ? state.tiers : [];
    const isPill = Boolean(state && state.cardStyle === 'pill');
    const width = fmt.w;

    const imgMap = {};
    const urls = [];
    tiers.forEach(function (t) {
      (t.items || []).forEach(function (it) {
        if (it.image && !imgMap[it.id]) urls.push({ id: it.id, src: it.image });
      });
    });
    await Promise.all(urls.map(async function (u) {
      imgMap[u.id] = await loadImageElement(u.src);
    }));

    let layout = computeLayout(tiers, width, fmt.h, isPill, fmt.id === '9:16' ? 1.0 : 1.0);
    if (fmt.h > 0) {
      let fitScale = fmt.id === '9:16' ? 1.06 : 1.0;
      while (fitScale >= 0.40) {
        layout = computeLayout(tiers, width, fmt.h, isPill, fitScale);
        const availH = fmt.h - layout.headerH - layout.footerH;
        if (layout.totalRowsH <= availH) break;
        fitScale = Math.round((fitScale - 0.06) * 100) / 100;
      }
    }

    const height = fmt.h > 0 ? fmt.h : (layout.headerH + layout.totalRowsH + layout.footerH);
    const availH = height - layout.headerH - layout.footerH;
    const startY = fmt.h > 0 ? (layout.headerH + Math.max(0, Math.round((availH - layout.totalRowsH) / 2))) : layout.headerH;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Fondo temático
    ctx.fillStyle = theme.base;
    ctx.fillRect(0, 0, width, height);

    const bgGrad = ctx.createRadialGradient(width * 0.16, height * 0.04, 20, width * 0.5, height * 0.45, Math.max(width, height) * 0.85);
    bgGrad.addColorStop(0, theme.glowA);
    bgGrad.addColorStop(0.5, theme.glowB);
    bgGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Encabezado
    const titleSize = Math.round((fmt.id === '9:16' ? 36 : 28) * Math.max(0.82, layout.fitScale));
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + titleSize + 'px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const headerMidY = layout.headerH / 2;
    ctx.fillText(String((state && state.title) || 'Mi Tier List'), layout.padX, headerMidY);

    if (cfg.showCounter !== false) {
      const totalRanked = tiers.reduce(function (s, t) { return s + ((t.items && t.items.length) || 0); }, 0);
      ctx.fillStyle = '#67e8f9';
      ctx.font = '700 ' + Math.max(11, Math.round(13 * Math.max(0.85, layout.fitScale))) + 'px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(totalRanked + (totalRanked === 1 ? ' elemento clasificado' : ' elementos clasificados'), width - layout.padX, headerMidY);
    }

    // Filas y tarjetas
    let y = startY;
    const rowRadius = Math.max(8, Math.round(14 * layout.fitScale));
    const cardRadius = Math.max(6, Math.round(10 * layout.fitScale));
    const labelFont = Math.max(12, Math.round(20 * layout.fitScale));
    const cardFont = Math.max(8, Math.round(12 * layout.fitScale));

    tiers.forEach(function (tier, rIdx) {
      const rh = layout.rowMetrics[rIdx].height;
      const rx = layout.padX;
      const rw = width - layout.padX * 2;

      drawRoundRect(ctx, rx, y, rw, rh, rowRadius);
      ctx.fillStyle = theme.rowBg;
      ctx.fill();
      ctx.strokeStyle = theme.stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.save();
      drawRoundRect(ctx, rx, y, rw, rh, rowRadius);
      ctx.clip();
      ctx.fillStyle = tier.color || '#38bdf8';
      ctx.fillRect(rx, y, layout.labelW, rh);
      ctx.restore();

      ctx.fillStyle = '#080d1a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + labelFont + 'px Inter, system-ui, sans-serif';
      const lblLines = wrapCanvasText(ctx, tier.label || '?', layout.labelW - 12, 3);
      const lh = Math.round(labelFont * 1.12);
      const lStartY = y + rh / 2 - ((lblLines.length - 1) * lh) / 2;
      lblLines.forEach(function (ln, li) {
        ctx.fillText(ln, rx + layout.labelW / 2, lStartY + li * lh);
      });

      (tier.items || []).forEach(function (item, idx) {
        const col = idx % layout.cardsPerRow;
        const row = Math.floor(idx / layout.cardsPerRow);
        const cx = rx + layout.labelW + layout.innerPad + col * (layout.cardW + layout.cardGap);
        const cy = y + layout.innerPad + row * (layout.cardH + layout.cardGap);

        ctx.save();
        drawRoundRect(ctx, cx, cy, layout.cardW, layout.cardH, cardRadius);
        ctx.fillStyle = item.color || '#1e293b';
        ctx.fill();
        ctx.clip();

        const loadedImg = imgMap[item.id];
        if (isPill) {
          let tx = cx + Math.round(10 * layout.fitScale);
          if (loadedImg) {
            const icoS = Math.max(16, layout.cardH - Math.round(14 * layout.fitScale));
            const icoY = cy + Math.round((layout.cardH - icoS) / 2);
            ctx.drawImage(loadedImg, cx + Math.round(7 * layout.fitScale), icoY, icoS, icoS);
            tx = cx + icoS + Math.round(14 * layout.fitScale);
          }
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 ' + cardFont + 'px Inter, system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(item.text || '').slice(0, 18), tx, cy + layout.cardH / 2);
        } else if (loadedImg) {
          const ir = loadedImg.width / Math.max(1, loadedImg.height);
          let dw = layout.cardW;
          let dh = layout.cardH;
          let dx = cx;
          let dy = cy;
          if (ir > 1) {
            dw = layout.cardH * ir;
            dx = cx - (dw - layout.cardW) / 2;
          } else {
            dh = layout.cardW / ir;
            dy = cy - (dh - layout.cardH) / 2;
          }
          ctx.drawImage(loadedImg, dx, dy, dw, dh);
          if (item.text) {
            const capH = Math.max(14, Math.round(20 * layout.fitScale));
            ctx.fillStyle = 'rgba(2,6,23,0.82)';
            ctx.fillRect(cx, cy + layout.cardH - capH, layout.cardW, capH);
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 ' + Math.max(8, Math.round(10 * layout.fitScale)) + 'px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(item.text).slice(0, 15), cx + layout.cardW / 2, cy + layout.cardH - capH / 2);
          }
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 ' + cardFont + 'px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tLines = wrapCanvasText(ctx, item.text || '', layout.cardW - 8, 4);
          const tlh = Math.round(cardFont * 1.18);
          const tStartY = cy + layout.cardH / 2 - ((tLines.length - 1) * tlh) / 2;
          tLines.forEach(function (ln, li) {
            ctx.fillText(ln, cx + layout.cardW / 2, tStartY + li * tlh);
          });
        }
        ctx.restore();

        drawRoundRect(ctx, cx, cy, layout.cardW, layout.cardH, cardRadius);
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      y += rh + layout.rowGap;
    });

    // Marca de agua opcional
    const wmText = String(cfg.watermarkText || '').trim();
    if (cfg.watermarkEnabled && wmText) {
      ctx.save();
      if (cfg.watermarkPos === 'diagonal') {
        ctx.globalAlpha = Math.max(0.06, cfg.watermarkOpacity * 0.22);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '800 ' + Math.round(width * 0.024) + 'px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.translate(width / 2, height / 2);
        ctx.rotate((-24 * Math.PI) / 180);
        const stepX = Math.max(260, width * 0.42);
        const stepY = Math.max(180, height * 0.24);
        for (let dy = -height; dy <= height; dy += stepY) {
          for (let dx = -width; dx <= width; dx += stepX) {
            ctx.fillText(wmText, dx, dy);
          }
        }
      } else if (cfg.watermarkPos === 'corner') {
        ctx.font = '700 12px Inter, system-ui, sans-serif';
        const metrics = ctx.measureText(wmText);
        const pillW = Math.min(width - layout.padX * 2, metrics.width + 24);
        const pillH = 26;
        const px = width - layout.padX - pillW;
        const py = height - pillH - 12;
        ctx.globalAlpha = Math.max(0.2, cfg.watermarkOpacity * 0.92);
        drawRoundRect(ctx, px, py, pillW, pillH, 999);
        ctx.fillStyle = 'rgba(2,6,23,0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.38)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wmText, px + pillW / 2, py + pillH / 2);
      } else {
        ctx.globalAlpha = cfg.watermarkOpacity;
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wmText, width / 2, height - Math.round(layout.footerH / 2));
      }
      ctx.restore();
    }

    return {
      canvas: canvas,
      width: width,
      height: height,
      pixelWidth: width * scale,
      pixelHeight: height * scale,
      format: fmt,
    };
  }

  async function exportTierListPNG(state, options) {
    const rendered = await renderTierListCanvas(state, Object.assign({}, options, { scale: 2 }));
    const slug = String((state && state.title) || 'tierlist').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'tierlist';
    const filename = slug + '_' + rendered.format.fileTag + '_' + new Date().toISOString().slice(0, 10) + '.png';
    const dataUrl = rendered.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return filename;
  }

  async function copyTierListPNG(state, options) {
    if (typeof navigator === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof ClipboardItem !== 'function') {
      return false;
    }
    try {
      const rendered = await renderTierListCanvas(state, Object.assign({}, options, { scale: 2 }));
      const blob = await new Promise(function (resolve) {
        if (typeof rendered.canvas.toBlob === 'function') {
          rendered.canvas.toBlob(resolve, 'image/png');
        } else {
          resolve(null);
        }
      });
      if (!blob) return false;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch (_) {
      return false;
    }
  }

  function exportJSON(stateOrLib, opts) {
    const isLibrary = Boolean(opts && opts.isLibrary);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = (isLibrary ? 'tierlist_biblioteca_' : 'tierlist_respaldo_') + dateStr + '.json';
    const payload = isLibrary
      ? {
          app: 'tierlist',
          version: 'v1.4',
          kind: 'library',
          exportedAt: new Date().toISOString(),
          library: normalizeLibrary(stateOrLib),
        }
      : {
          app: 'tierlist',
          version: 'v1.4',
          kind: 'single',
          exportedAt: new Date().toISOString(),
          state: sanitizeList(stateOrLib, stateOrLib && stateOrLib.id ? stateOrLib.id : makeId('tl', 0)),
        };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return filename;
  }

  function parseImportedJSON(rawText) {
    const parsed = JSON.parse(String(rawText || ''));
    if (!parsed || typeof parsed !== 'object') return null;

    if (parsed.kind === 'tierpack' || (parsed.pack && Array.isArray(parsed.pack.templates))) {
      return { kind: 'tierpack', raw: String(rawText || '') };
    }
    if (parsed.library && Array.isArray(parsed.library.lists) && parsed.library.lists.length) {
      return { kind: 'library', library: normalizeLibrary(parsed.library) };
    }
    if (Array.isArray(parsed.lists) && parsed.lists.length) {
      return { kind: 'library', library: normalizeLibrary(parsed) };
    }
    if (parsed.state && Array.isArray(parsed.state.tiers)) {
      return { kind: 'single', list: sanitizeList(parsed.state, makeId('tl', 0)) };
    }
    if (Array.isArray(parsed.tiers)) {
      return { kind: 'single', list: sanitizeList(parsed, makeId('tl', 0)) };
    }
    return null;
  }

  function formatWhatsApp(state) {
    const lines = ['*' + (state.title || 'Mi Tier List') + '*'];
    state.tiers.forEach(function (t) {
      const names = t.items.map(function (it) { return it.text || '(Imagen)'; }).join(', ');
      lines.push('*' + t.label + ':* ' + (names || '—'));
    });
    return lines.join('\n');
  }

  function copyTextReliable(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return false; });
    }
    return new Promise(function (resolve) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        resolve(Boolean(ok));
      } catch (_) {
        resolve(false);
      }
    });
  }

  return {
    MAX_LISTS,
    LIST_CATEGORIES,
    DEFAULT_WATERMARK,
    EXPORT_FORMATS,
    EXPORT_THEMES,
    TIER_PALETTE,
    CARD_COLORS,
    sanitizeCategory,
    parseTagsInput,
    getDefaultExportSettings,
    sanitizeExportSettings,
    sanitizeList,
    getDefaultState,
    getDefaultLibrary,
    normalizeLibrary,
    loadLibrary,
    saveLibrary,
    getActiveList,
    createNewList,
    duplicateList,
    loadState,
    saveState,
    compressImageFile,
    renderTierListCanvas,
    exportTierListPNG,
    copyTierListPNG,
    exportJSON,
    parseImportedJSON,
    formatWhatsApp,
    copyTextReliable,
  };
})();
