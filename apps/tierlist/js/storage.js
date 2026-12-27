/**
 * =========================================================================
 * TIER LIST MAKER v1.0 · PERSISTENCIA, IMÁGENES Y EXPORTACIÓN PNG
 * - localStorage key: rdev_tierlist_v1
 * - Compresión local de imágenes (<= 240px) sin subir nada a servidores externos
 * - Exportador nativo a imagen .png en alta definición (2x Canvas, sin CDNs)
 * =========================================================================
 */
window.TIER_STORAGE = (function () {
  'use strict';

  const STORAGE_KEY = 'rdev_tierlist_v1';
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

  function getDefaultState() {
    return {
      title: 'Mi Tier List',
      cardStyle: 'square',
      tiers: [
        { id: 't_s', label: 'S', color: '#f43f5e', items: [] },
        { id: 't_a', label: 'A', color: '#fb923c', items: [] },
        { id: 't_b', label: 'B', color: '#fbbf24', items: [] },
        { id: 't_c', label: 'C', color: '#34d399', items: [] },
        { id: 't_d', label: 'D', color: '#22d3ee', items: [] },
      ],
      pool: [],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tiers) || !parsed.tiers.length) {
        return getDefaultState();
      }
      return {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 60) : 'Mi Tier List',
        cardStyle: parsed.cardStyle === 'pill' ? 'pill' : 'square',
        tiers: parsed.tiers.map(function (t, i) {
          return {
            id: t.id || ('t_' + Date.now() + '_' + i),
            label: typeof t.label === 'string' ? t.label.slice(0, 24) : ('N' + (i + 1)),
            color: typeof t.color === 'string' && t.color ? t.color : TIER_PALETTE[i % TIER_PALETTE.length],
            items: Array.isArray(t.items) ? t.items : [],
          };
        }),
        pool: Array.isArray(parsed.pool) ? parsed.pool : [],
      };
    } catch (_) {
      return getDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        title: state.title,
        cardStyle: state.cardStyle,
        tiers: state.tiers,
        pool: state.pool,
      }));
      return true;
    } catch (_) {
      return false;
    }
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

    // Preload all images in tiers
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

    // Calculate row heights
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

    // Background
    ctx.fillStyle = '#080d1a';
    ctx.fillRect(0, 0, width, height);

    const bgGrad = ctx.createRadialGradient(width * 0.15, 0, 20, width * 0.5, height * 0.4, width * 0.9);
    bgGrad.addColorStop(0, 'rgba(34,211,238,0.12)');
    bgGrad.addColorStop(0.5, 'rgba(99,102,241,0.06)');
    bgGrad.addColorStop(1, 'rgba(8,13,26,0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Header Title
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

    // Draw rows
    let y = headerH;
    state.tiers.forEach(function (tier, rIdx) {
      const rh = rowMetrics[rIdx].height;
      const rx = padX;
      const rw = width - padX * 2;

      // Row container
      drawRoundRect(ctx, rx, y, rw, rh, 14);
      ctx.fillStyle = '#0b1224';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Colored label block (left rounded)
      ctx.save();
      drawRoundRect(ctx, rx, y, rw, rh, 14);
      ctx.clip();
      ctx.fillStyle = tier.color || '#38bdf8';
      ctx.fillRect(rx, y, labelW, rh);
      ctx.restore();

      // Label text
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

      // Cards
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

    // Footer watermark
    ctx.fillStyle = 'rgba(148,163,184,0.65)';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Creado con Tier List Maker v1.0 · RDev × Gemini • Hub', width / 2, height - 22);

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

  function exportJSON(state) {
    const filename = 'tierlist_respaldo_' + new Date().toISOString().slice(0, 10) + '.json';
    const blob = new Blob([JSON.stringify({
      app: 'tierlist',
      version: 'v1.0',
      exportedAt: new Date().toISOString(),
      state: state,
    }, null, 2)], { type: 'application/json' });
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
    if (parsed.state && Array.isArray(parsed.state.tiers)) return parsed.state;
    if (Array.isArray(parsed.tiers)) return parsed;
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
    TIER_PALETTE,
    CARD_COLORS,
    getDefaultState,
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
