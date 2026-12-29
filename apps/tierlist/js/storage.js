/**
 * =========================================================================
 * TIER LIST MAKER v1.1 · PERSISTENCIA, BIBLIOTECA, IMÁGENES Y EXPORTACIÓN PNG
 * - localStorage key: rdev_tierlist_v1 (migración automática v1.0 -> v1.1)
 * - Biblioteca de hasta 24 Tier Lists guardadas con categorías
 * - Compresión local de imágenes (<= 240px) sin subir nada a servidores externos
 * - Exportador nativo a imagen .png en alta definición (2x Canvas, sin CDNs)
 * =========================================================================
 */
window.TIER_STORAGE = (function () {
  'use strict';

  const STORAGE_KEY = 'rdev_tierlist_v1';
  const MAX_LISTS = 24;
  const LIST_CATEGORIES = ['General', 'Juegos', 'Cine y TV', 'Comida', 'Tecnología', 'Otros'];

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

  function getDefaultLibrary() {
    const main = getDefaultState();
    return {
      version: 'v1.1',
      activeListId: main.id,
      lists: [main],
    };
  }

  function normalizeLibrary(raw) {
    if (!raw || typeof raw !== 'object') return getDefaultLibrary();

    // Formato v1.1 (biblioteca con multiples listas)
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
        version: 'v1.1',
        activeListId: activeId,
        lists: lists,
      };
    }

    // Migracion automatica desde formato legado v1.0 (lista unica)
    if (Array.isArray(raw.tiers) && raw.tiers.length > 0) {
      const migrated = sanitizeList(raw, 'tl_main');
      return {
        version: 'v1.1',
        activeListId: migrated.id,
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
        version: 'v1.1',
        activeListId: clean.activeListId,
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
        };
      }),
      updatedAt: Date.now(),
    };
  }

  // Compatibilidad con callers v1.0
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

  async function exportTierListPNG(state) {
    const scale = 2;
    const width = 1080;
    const padX = 28;
    const headerH = 82;
    const footerH = 44;
    const labelW = 118;
    const rowGap = 10;
    const innerPad = 10;
    const cardGap = 10;
    const isPill = state.cardStyle === 'pill';
    const cardW = isPill ? 168 : 92;
    const cardH = isPill ? 44 : 92;
    const contentW = width - padX * 2 - labelW - innerPad * 2;
    const cardsPerRow = Math.max(1, Math.floor((contentW + cardGap) / (cardW + cardGap)));

    const imgMap = {};
    const urls = [];
    state.tiers.forEach(function (t) {
      t.items.forEach(function (it) {
        if (it.image && !imgMap[it.id]) urls.push({ id: it.id, src: it.image });
      });
    });
    await Promise.all(urls.map(async function (u) {
      imgMap[u.id] = await loadImageElement(u.src);
    }));

    const rowMetrics = state.tiers.map(function (t) {
      const linesCount = Math.max(1, Math.ceil(t.items.length / cardsPerRow));
      const h = Math.max(106, innerPad * 2 + linesCount * cardH + Math.max(0, linesCount - 1) * cardGap);
      return { height: h };
    });

    const totalRowsH = rowMetrics.reduce(function (s, m) { return s + m.height; }, 0) +
      Math.max(0, state.tiers.length - 1) * rowGap;
    const height = headerH + totalRowsH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#080d1a';
    ctx.fillRect(0, 0, width, height);

    const bgGrad = ctx.createRadialGradient(width * 0.15, 0, 20, width * 0.5, height * 0.4, width * 0.9);
    bgGrad.addColorStop(0, 'rgba(34,211,238,0.12)');
    bgGrad.addColorStop(0.5, 'rgba(99,102,241,0.06)');
    bgGrad.addColorStop(1, 'rgba(8,13,26,0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.title || 'Mi Tier List', padX, 42);

    ctx.fillStyle = '#67e8f9';
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    const totalRanked = state.tiers.reduce(function (s, t) { return s + t.items.length; }, 0);
    ctx.fillText(totalRanked + ' elementos clasificados', width - padX, 42);

    let y = headerH;
    state.tiers.forEach(function (tier, rIdx) {
      const rh = rowMetrics[rIdx].height;
      const rx = padX;
      const rw = width - padX * 2;

      drawRoundRect(ctx, rx, y, rw, rh, 14);
      ctx.fillStyle = '#0b1224';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.save();
      drawRoundRect(ctx, rx, y, rw, rh, 14);
      ctx.clip();
      ctx.fillStyle = tier.color || '#38bdf8';
      ctx.fillRect(rx, y, labelW, rh);
      ctx.restore();

      ctx.fillStyle = '#080d1a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 20px Inter, system-ui, sans-serif';
      const lblLines = wrapCanvasText(ctx, tier.label || '?', labelW - 16, 3);
      const lh = 22;
      const lStartY = y + rh / 2 - ((lblLines.length - 1) * lh) / 2;
      lblLines.forEach(function (ln, li) {
        ctx.fillText(ln, rx + labelW / 2, lStartY + li * lh);
      });

      tier.items.forEach(function (item, idx) {
        const col = idx % cardsPerRow;
        const row = Math.floor(idx / cardsPerRow);
        const cx = rx + labelW + innerPad + col * (cardW + cardGap);
        const cy = y + innerPad + row * (cardH + cardGap);

        ctx.save();
        drawRoundRect(ctx, cx, cy, cardW, cardH, 10);
        ctx.fillStyle = item.color || '#1e293b';
        ctx.fill();
        ctx.clip();

        const loadedImg = imgMap[item.id];
        if (isPill) {
          let tx = cx + 10;
          if (loadedImg) {
            ctx.drawImage(loadedImg, cx + 8, cy + 8, 28, 28);
            tx = cx + 44;
          }
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const shortTxt = String(item.text || '').slice(0, 18);
          ctx.fillText(shortTxt, tx, cy + cardH / 2);
        } else if (loadedImg) {
          const ir = loadedImg.width / Math.max(1, loadedImg.height);
          let dw = cardW;
          let dh = cardH;
          let dx = cx;
          let dy = cy;
          if (ir > 1) {
            dw = cardH * ir;
            dx = cx - (dw - cardW) / 2;
          } else {
            dh = cardW / ir;
            dy = cy - (dh - cardH) / 2;
          }
          ctx.drawImage(loadedImg, dx, dy, dw, dh);
          if (item.text) {
            ctx.fillStyle = 'rgba(2,6,23,0.8)';
            ctx.fillRect(cx, cy + cardH - 20, cardW, 20);
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 10px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(item.text).slice(0, 15), cx + cardW / 2, cy + cardH - 10);
          }
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tLines = wrapCanvasText(ctx, item.text || '', cardW - 12, 4);
          const tlh = 14;
          const tStartY = cy + cardH / 2 - ((tLines.length - 1) * tlh) / 2;
          tLines.forEach(function (ln, li) {
            ctx.fillText(ln, cx + cardW / 2, tStartY + li * tlh);
          });
        }
        ctx.restore();

        drawRoundRect(ctx, cx, cy, cardW, cardH, 10);
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      y += rh + rowGap;
    });

    ctx.fillStyle = 'rgba(148,163,184,0.65)';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Creado con Tier List Maker v1.1 · RDev × Gemini • Hub', width / 2, height - 22);

    const slug = String(state.title || 'tierlist').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'tierlist';
    const filename = slug + '_' + new Date().toISOString().slice(0, 10) + '.png';
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return filename;
  }

  function exportJSON(stateOrLib, opts) {
    const isLibrary = Boolean(opts && opts.isLibrary);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = (isLibrary ? 'tierlist_biblioteca_' : 'tierlist_respaldo_') + dateStr + '.json';
    const payload = isLibrary
      ? {
          app: 'tierlist',
          version: 'v1.1',
          kind: 'library',
          exportedAt: new Date().toISOString(),
          library: normalizeLibrary(stateOrLib),
        }
      : {
          app: 'tierlist',
          version: 'v1.1',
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
    TIER_PALETTE,
    CARD_COLORS,
    sanitizeCategory,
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
    exportTierListPNG,
    exportJSON,
    parseImportedJSON,
    formatWhatsApp,
    copyTextReliable,
  };
})();
