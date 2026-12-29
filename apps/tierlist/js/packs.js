/**
 * =========================================================================
 * TIER LIST MAKER v1.4 · PACKS DE PLANTILLAS CON IMÁGENES (window.TIER_PACKS)
 * - Empaqueta y desempaqueta plantillas completas (.tierpack.json) con imágenes Base64,
 *   etiquetas, notas y escalas personalizadas
 * - Enlace compartible compacto (#tpl=) para plantillas ligeras de solo texto
 * - Funciones puras compatibles con Node VM sin DOM
 * =========================================================================
 */
window.TIER_PACKS = (function () {
  'use strict';

  const MAX_CUSTOM_TEMPLATES = 20;
  const TIER_PALETTE = ['#f43f5e', '#fb923c', '#fbbf24', '#eab308', '#34d399', '#22d3ee', '#818cf8', '#c084fc'];
  const ITEM_COLORS = ['#1e293b', '#312e81', '#164e63', '#064e3b', '#78350f', '#881337', '#4c1d95', '#1e3a8a'];

  function makeId(prefix, idx) {
    return prefix + '_' + Date.now().toString(36) + '_' + (idx || 0) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function cleanTags(raw) {
    const arr = Array.isArray(raw)
      ? raw
      : (typeof raw === 'string' ? raw.split(/[,;#\n]+/) : []);
    const seen = {};
    const out = [];
    for (let i = 0; i < arr.length && out.length < 5; i++) {
      const clean = String(arr[i] || '').replace(/^#+/, '').trim().slice(0, 20);
      if (!clean) continue;
      const k = clean.toLowerCase();
      if (seen[k]) continue;
      seen[k] = true;
      out.push(clean);
    }
    return out;
  }

  function sanitizePackItem(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 48) : '';
    const image = typeof raw.image === 'string' ? raw.image : '';
    if (!text && !image) return null;
    return {
      text: text,
      image: image,
      color: (typeof raw.color === 'string' && raw.color.trim()) ? raw.color.trim().slice(0, 24) : ITEM_COLORS[(idx || 0) % ITEM_COLORS.length],
      tags: cleanTags(raw.tags),
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 240) : '',
    };
  }

  function sanitizePackTier(raw, idx) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
      label: (typeof obj.label === 'string' && obj.label.trim()) ? obj.label.trim().slice(0, 24) : ('N' + ((idx || 0) + 1)),
      color: (typeof obj.color === 'string' && obj.color.trim()) ? obj.color.trim().slice(0, 24) : TIER_PALETTE[(idx || 0) % TIER_PALETTE.length],
    };
  }

  function sanitizeCustomTemplate(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const defaultTiers = [
      { label: 'S', color: '#f43f5e' },
      { label: 'A', color: '#fb923c' },
      { label: 'B', color: '#fbbf24' },
      { label: 'C', color: '#34d399' },
      { label: 'D', color: '#22d3ee' },
    ];
    const tiers = (Array.isArray(raw.tiers) && raw.tiers.length)
      ? raw.tiers.slice(0, 20).map(sanitizePackTier)
      : defaultTiers;
    const items = Array.isArray(raw.items)
      ? raw.items.slice(0, 120).map(sanitizePackItem).filter(Boolean)
      : [];
    const name = (typeof raw.name === 'string' && raw.name.trim())
      ? raw.name.trim().slice(0, 60)
      : ((typeof raw.title === 'string' && raw.title.trim()) ? raw.title.trim().slice(0, 60) : ('Plantilla ' + ((idx || 0) + 1)));
    return {
      id: (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.trim().slice(0, 64) : makeId('ctpl', idx),
      name: name,
      description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 140) : '',
      author: typeof raw.author === 'string' ? raw.author.trim().slice(0, 32) : '',
      category: 'Mis Plantillas',
      listCategory: typeof raw.listCategory === 'string' && raw.listCategory.trim() ? raw.listCategory.trim().slice(0, 24) : 'General',
      cardStyle: raw.cardStyle === 'pill' ? 'pill' : 'square',
      tiers: tiers,
      items: items,
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    };
  }

  function buildCustomTemplateFromList(list, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const src = list && typeof list === 'object' ? list : {};
    const gatheredItems = [];
    (src.tiers || []).forEach(function (t) {
      (t.items || []).forEach(function (it) {
        const clean = sanitizePackItem(it, gatheredItems.length);
        if (clean) gatheredItems.push(clean);
      });
    });
    (src.pool || []).forEach(function (it) {
      const clean = sanitizePackItem(it, gatheredItems.length);
      if (clean) gatheredItems.push(clean);
    });
    const imgCount = gatheredItems.filter(function (it) { return Boolean(it.image); }).length;
    const desc = o.description || (
      gatheredItems.length
        ? (gatheredItems.length + ' tarjetas' + (imgCount ? (' · ' + imgCount + (imgCount === 1 ? ' imagen' : ' imágenes')) : ''))
        : 'Escala personalizada sin tarjetas'
    );
    return sanitizeCustomTemplate({
      id: makeId('ctpl', 0),
      name: o.name || src.title || 'Mi plantilla',
      description: desc,
      author: o.author || '',
      listCategory: src.category || 'General',
      cardStyle: src.cardStyle || 'square',
      tiers: (src.tiers || []).map(function (t, i) { return sanitizePackTier(t, i); }),
      items: gatheredItems,
      createdAt: Date.now(),
    }, 0);
  }

  function buildListFromCustomTemplate(tpl) {
    const clean = sanitizeCustomTemplate(tpl, 0);
    return {
      id: makeId('tl', 0),
      title: clean.name,
      category: clean.listCategory || 'General',
      cardStyle: clean.cardStyle || 'square',
      tiers: clean.tiers.map(function (t, i) {
        return {
          id: makeId('t', i),
          label: t.label,
          color: t.color,
          items: [],
        };
      }),
      pool: clean.items.map(function (it, i) {
        return {
          id: makeId('it', i),
          text: it.text,
          image: it.image,
          color: it.color,
          tags: Array.isArray(it.tags) ? it.tags.slice() : [],
          note: it.note || '',
        };
      }),
      updatedAt: Date.now(),
    };
  }

  function computeTemplateStats(tpl) {
    const items = tpl && Array.isArray(tpl.items) ? tpl.items : [];
    const imageCount = items.filter(function (it) { return Boolean(it && it.image); }).length;
    let approxBytes = 0;
    try { approxBytes = JSON.stringify(tpl).length; } catch (_) {}
    return {
      templateCount: 1,
      itemCount: items.length,
      imageCount: imageCount,
      approxBytes: approxBytes,
    };
  }

  function computePackStats(templates) {
    const list = Array.isArray(templates) ? templates : [];
    let itemCount = 0;
    let imageCount = 0;
    let approxBytes = 0;
    list.forEach(function (tpl) {
      const s = computeTemplateStats(tpl);
      itemCount += s.itemCount;
      imageCount += s.imageCount;
      approxBytes += s.approxBytes;
    });
    return {
      templateCount: list.length,
      itemCount: itemCount,
      imageCount: imageCount,
      approxBytes: approxBytes,
    };
  }

  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return Math.round(n) + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function buildPackPayload(templates, meta) {
    const m = meta && typeof meta === 'object' ? meta : {};
    const cleanTemplates = (Array.isArray(templates) ? templates : [])
      .slice(0, MAX_CUSTOM_TEMPLATES)
      .map(sanitizeCustomTemplate)
      .filter(Boolean);
    return {
      app: 'tierlist',
      version: 'v1.4',
      kind: 'tierpack',
      exportedAt: new Date().toISOString(),
      pack: {
        name: (typeof m.name === 'string' && m.name.trim()) ? m.name.trim().slice(0, 60) : 'Pack de Plantillas',
        author: typeof m.author === 'string' ? m.author.trim().slice(0, 32) : '',
        description: typeof m.description === 'string' ? m.description.trim().slice(0, 140) : '',
        templates: cleanTemplates,
      },
    };
  }

  function parsePackJSON(rawText) {
    try {
      const parsed = JSON.parse(String(rawText || ''));
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'El archivo no tiene formato JSON válido.' };
      }
      let packObj = null;
      if (parsed.pack && Array.isArray(parsed.pack.templates)) {
        packObj = parsed.pack;
      } else if (Array.isArray(parsed.templates)) {
        packObj = { name: parsed.name || 'Pack importado', author: parsed.author || '', description: parsed.description || '', templates: parsed.templates };
      } else if (parsed.state && Array.isArray(parsed.state.tiers)) {
        packObj = { name: parsed.state.title || 'Plantilla importada', author: '', description: '', templates: [buildCustomTemplateFromList(parsed.state)] };
      } else if (Array.isArray(parsed.tiers)) {
        packObj = { name: parsed.title || 'Plantilla importada', author: '', description: '', templates: [buildCustomTemplateFromList(parsed)] };
      }

      if (!packObj || !Array.isArray(packObj.templates) || !packObj.templates.length) {
        return { ok: false, error: 'El archivo no contiene plantillas válidas.' };
      }
      const cleanTemplates = packObj.templates
        .slice(0, MAX_CUSTOM_TEMPLATES)
        .map(sanitizeCustomTemplate)
        .filter(Boolean);
      if (!cleanTemplates.length) {
        return { ok: false, error: 'No se encontraron plantillas utilizables.' };
      }
      const pack = {
        name: (typeof packObj.name === 'string' && packObj.name.trim()) ? packObj.name.trim().slice(0, 60) : 'Pack importado',
        author: typeof packObj.author === 'string' ? packObj.author.trim().slice(0, 32) : '',
        description: typeof packObj.description === 'string' ? packObj.description.trim().slice(0, 140) : '',
        templates: cleanTemplates,
      };
      return {
        ok: true,
        pack: pack,
        stats: computePackStats(cleanTemplates),
      };
    } catch (_) {
      return { ok: false, error: 'No se pudo leer el archivo .tierpack.json.' };
    }
  }

  function exportPackFile(templates, meta) {
    const payload = buildPackPayload(templates, meta);
    const stats = computePackStats(payload.pack.templates);
    const slug = String(payload.pack.name || 'pack')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'pack';
    const filename = slug + '_' + new Date().toISOString().slice(0, 10) + '.tierpack.json';
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return { filename: filename, stats: stats };
  }

  function utf8ToB64Url(str) {
    let b64 = '';
    if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      b64 = btoa(bin);
    } else if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(str, 'utf8').toString('base64');
    } else {
      throw new Error('Base64 no disponible');
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64UrlToUtf8(b64url) {
    let b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    throw new Error('Base64 no disponible');
  }

  function encodeCompactTemplateHash(tpl) {
    const clean = sanitizeCustomTemplate(tpl, 0);
    const stats = computeTemplateStats(clean);
    if (stats.imageCount > 0) {
      return { ok: false, reason: 'has_images', error: 'Esta plantilla contiene imágenes. Usa Exportar (.tierpack.json) para compartirla completa.' };
    }
    const compact = {
      n: clean.name,
      d: clean.description,
      c: clean.listCategory,
      s: clean.cardStyle === 'pill' ? 'p' : 's',
      t: clean.tiers.map(function (t) { return [t.label, t.color]; }),
      i: clean.items.map(function (it) { return [it.text, it.color, it.tags, it.note]; }),
    };
    return { ok: true, hash: '#tpl=' + utf8ToB64Url(JSON.stringify(compact)) };
  }

  function decodeCompactTemplateHash(hashStr) {
    try {
      const h = String(hashStr || '');
      if (h.indexOf('#tpl=') !== 0) return null;
      const raw = h.slice('#tpl='.length).split('&')[0];
      if (!raw) return null;
      const data = JSON.parse(b64UrlToUtf8(raw));
      if (!data || typeof data !== 'object' || !Array.isArray(data.t)) return null;
      return sanitizeCustomTemplate({
        name: data.n || 'Plantilla compartida',
        description: data.d || '',
        listCategory: data.c || 'General',
        cardStyle: data.s === 'p' ? 'pill' : 'square',
        tiers: data.t.map(function (pair) { return { label: pair[0], color: pair[1] }; }),
        items: (Array.isArray(data.i) ? data.i : []).map(function (arr) {
          return { text: arr[0], image: '', color: arr[1], tags: arr[2], note: arr[3] };
        }),
      }, 0);
    } catch (_) {
      return null;
    }
  }

  return {
    MAX_CUSTOM_TEMPLATES,
    sanitizeCustomTemplate,
    buildCustomTemplateFromList,
    buildListFromCustomTemplate,
    computeTemplateStats,
    computePackStats,
    formatBytes,
    buildPackPayload,
    parsePackJSON,
    exportPackFile,
    encodeCompactTemplateHash,
    decodeCompactTemplateHash,
  };
})();
