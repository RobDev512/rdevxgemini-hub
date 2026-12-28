/**
 * =========================================================================
 * IATLAS v1.5 · LÓGICA PRINCIPAL Y MOTOR DE AUTO-ACTUALIZACIÓN EN VIVO
 * - Lee las 25 plataformas desde window.IATLAS_DATA y herramientas desde window.IATLAS_TOOLS
 * - Orden por inteligencia (AA Index) en Disponibles y Retirados
 * - Historial automático de cambios de modelos y alertas de lanzamientos
 * - Comparador de precios $/1M tokens y calculadora de costos integrada con OpenRouter
 * - Favoritos, notas personales y etiquetas propias por plataforma (localStorage + Sheets)
 * - Auto-hidrata nombres de modelos, alineaciones, fechas, ventanas de contexto,
 *   textos, podio, recomendador y flujos directo desde OpenRouter (sin editar código)
 * - Conserva checklist (atlas_ia_owned_v5), logos SVG, comparador y Fuentes/JSON
 * =========================================================================
 */
(function () {
  'use strict';

  const DATA = window.IATLAS_DATA;
  const TOOLS_DATA = window.IATLAS_TOOLS || { TOOL_CATEGORIES: [], AI_TOOLS: [], WORKFLOWS: [] };
  if (!DATA) {
    console.error('IAtlas: No se encontró window.IATLAS_DATA.');
    return;
  }

  const {
    APP_VERSION,
    APP_RELEASE_NAME,
    DATA_SNAPSHOT_LABEL,
    DEFAULT_PLATFORMS,
    RECOMMENDATIONS,
    CATEGORIES,
    PRICE_FILTERS,
    CAT_CLASS_MAP,
    ACCESS_CLASS_MAP,
    OPENROUTER_LABS,
    MODEL_AA_SCORES
  } = DATA;

  const AA_SCORES_MAP = MODEL_AA_SCORES && typeof MODEL_AA_SCORES === 'object' ? MODEL_AA_SCORES : {};

  const { TOOL_CATEGORIES, AI_TOOLS, WORKFLOWS } = TOOLS_DATA;

  // =========================================================================
  // 1. CONSTANTES DE ALMACENAMIENTO LOCAL
  // =========================================================================
  const OWNED_KEY = 'atlas_ia_owned_v5';
  const LEGACY_OWNED_KEYS = ['atlas_ia_owned_v4', 'atlas_ia_owned_v3', 'atlas_ia_owned_v2'];
  const DEFAULT_OWNED = ['chatgpt', 'claude', 'gemini', 'muse'];
  const FAVORITES_KEY = 'atlas_ia_favorites_v1';
  const USER_META_KEY = 'atlas_ia_user_meta_v1';
  const PRESET_USER_TAGS = ['Diario', 'Trabajo', 'Estudio', 'Código', 'Creativo', 'API', 'Local', 'Probar'];

  const SVG_STAR_OUTLINE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const SVG_STAR_FILLED = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const SVG_STAR_XS = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const SVG_NOTE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const SVG_TAG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>';
  const SVG_CLOSE_SM = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const SVG_CALC = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>';
  const SVG_DOLLAR = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>';
  const SVG_LAYERS = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>';
  const SVG_CLOCK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

  const LIVE_CACHE_KEY = 'atlas_ia_live_cache_v8';
  const SOURCES_CONFIG_KEY = 'atlas_ia_sources_cfg_v1';
  const CUSTOM_CATALOG_KEY = 'atlas_ia_custom_catalog_v1';
  const ACTIVE_TAB_KEY = 'atlas_ia_active_tab_v2';
  const LEGACY_ACTIVE_TAB_KEY = 'atlas_ia_active_tab_v1';
  const VALID_TABS = ['catalog', 'stacks', 'map', 'pricing', 'history', 'tools'];
  const AUTO_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 horas

  function clearUrlHash() {
    try {
      if (window.location && window.location.hash && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', (window.location.pathname || '') + (window.location.search || ''));
      }
    } catch (_) {}
  }

  function readSavedTab() {
    try {
      const saved = localStorage.getItem(ACTIVE_TAB_KEY);
      if (saved && VALID_TABS.indexOf(saved) !== -1) return saved;
    } catch (_) {}
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        const s = sessionStorage.getItem(ACTIVE_TAB_KEY);
        if (s && VALID_TABS.indexOf(s) !== -1) return s;
      }
    } catch (_) {}
    return null;
  }

  function saveActiveTab(tabId) {
    try { localStorage.setItem(ACTIVE_TAB_KEY, tabId); } catch (_) {}
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        sessionStorage.setItem(ACTIVE_TAB_KEY, tabId);
      }
    } catch (_) {}
  }

  function resolveInitialTab() {
    try { localStorage.removeItem(LEGACY_ACTIVE_TAB_KEY); } catch (_) {}
    try {
      const h = (window.location && window.location.hash) ? String(window.location.hash).trim() : '';
      if (h.indexOf('#stack=') === 0) return { tab: 'stacks', fromHash: true };
      if (h.indexOf('#tab=') === 0) {
        const requested = h.slice(5).split('&')[0].toLowerCase();
        if (VALID_TABS.indexOf(requested) !== -1) return { tab: requested, fromHash: true };
      }
      if (/^#(stacks|iatlas-map|pricing|history|tools)-section$/i.test(h)) {
        clearUrlHash();
      }
    } catch (_) {}
    return { tab: readSavedTab() || 'catalog', fromHash: false };
  }

  // =========================================================================
  // 2. UTILIDADES SEGURAS Y PLANTILLAS AUTO-ACTUALIZABLES
  // =========================================================================
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function deepClone(val) {
    if (val === null || typeof val !== 'object') return val;
    if (val instanceof RegExp) return new RegExp(val.source, val.flags);
    if (Array.isArray(val)) return val.map(deepClone);
    const copy = {};
    Object.keys(val).forEach(function (k) {
      copy[k] = deepClone(val[k]);
    });
    return copy;
  }

  function safeReadJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function safeWriteJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Ignorar si el navegador restringe almacenamiento local
    }
  }

  function cleanModelName(rawName, id) {
    let name = String(rawName || id || '').trim();
    name = name.replace(/^[^:]{2,28}:\s*/i, '');
    name = name.replace(/\s*\(free\)\s*$/i, '').trim();
    return name;
  }

  function formatContextLength(tokens) {
    if (!tokens || typeof tokens !== 'number') return 'N/D';
    if (tokens >= 1000000) {
      const m = tokens / 1000000;
      return (Number.isInteger(m) ? m : m.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')) + 'M tokens';
    }
    if (tokens >= 1000) {
      return Math.round(tokens / 1000) + 'K tokens';
    }
    return tokens + ' tokens';
  }

  function formatApiPricing(pricing) {
    if (!pricing || typeof pricing !== 'object') return null;
    const pIn = parseFloat(pricing.prompt);
    const pOut = parseFloat(pricing.completion);
    if (isNaN(pIn) || isNaN(pOut) || pIn < 0 || pOut < 0) return null;
    if (pIn === 0 && pOut === 0) return 'Gratis (API)';
    const fmt = function (v) { return v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : String(Math.round(v)); };
    return '$' + fmt(pIn * 1000000) + ' / $' + fmt(pOut * 1000000) + ' por 1M tok';
  }

  function parseApiPricingNumbers(pricing) {
    if (!pricing || typeof pricing !== 'object') return null;
    const pIn = parseFloat(pricing.prompt);
    const pOut = parseFloat(pricing.completion);
    if (!Number.isFinite(pIn) || !Number.isFinite(pOut) || pIn < 0 || pOut < 0) return null;
    if (pIn >= 0.05 || pOut >= 0.05) return null;
    if (pIn === 0 && pOut === 0) return null;
    const rawCache = pricing.input_cache_read !== undefined && pricing.input_cache_read !== null
      ? parseFloat(pricing.input_cache_read)
      : NaN;
    const cachedPerM = Number.isFinite(rawCache) && rawCache >= 0 && rawCache < 0.05
      ? Number((rawCache * 1000000).toFixed(4))
      : null;
    return {
      inputPerM: Number((pIn * 1000000).toFixed(4)),
      outputPerM: Number((pOut * 1000000).toFixed(4)),
      cachedInputPerM: cachedPerM
    };
  }

  function formatUsdPerM(val) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/D';
    if (val === 0) return '$0.00';
    if (val < 0.1) return '$' + val.toFixed(3);
    if (val < 10) return '$' + val.toFixed(2);
    return '$' + val.toFixed(val % 1 === 0 ? 0 : 2);
  }

  function getEffectivePricing(toolOrId) {
    const tool = typeof toolOrId === 'string'
      ? platforms.find(function (t) { return t.id === toolOrId; })
      : toolOrId;
    if (!tool) return null;

    const base = tool.apiPricing && typeof tool.apiPricing === 'object' ? tool.apiPricing : null;
    const live = tool.livePricingNums && typeof tool.livePricingNums === 'object' ? tool.livePricingNums : null;
    if (!base && !live) return null;

    const inputPerM = live && typeof live.inputPerM === 'number' ? live.inputPerM : base.inputPerM;
    const outputPerM = live && typeof live.outputPerM === 'number' ? live.outputPerM : base.outputPerM;
    if (typeof inputPerM !== 'number' || typeof outputPerM !== 'number') return null;

    const cachedInputPerM = live && typeof live.cachedInputPerM === 'number'
      ? live.cachedInputPerM
      : (base && typeof base.cachedInputPerM === 'number' ? base.cachedInputPerM : null);

    const isLive = Boolean(live && typeof live.inputPerM === 'number' && typeof live.outputPerM === 'number');

    const rawTiers = [];
    const seenKeys = new Set();
    const primaryLabel = tool.model || (base && base.tiers && base.tiers[0] && base.tiers[0].label) || tool.name;
    const basePrimaryTier = base && Array.isArray(base.tiers)
      ? base.tiers.find(function (bt) { return bt && bt.label && bt.label.toLowerCase() === primaryLabel.toLowerCase(); })
      : null;

    rawTiers.push({
      id: tool.id + '-flagship',
      label: primaryLabel,
      tier: (basePrimaryTier && basePrimaryTier.tier) || 'Máxima inteligencia',
      inputPerM: inputPerM,
      outputPerM: outputPerM,
      cachedInputPerM: cachedInputPerM,
      aaIndex: basePrimaryTier && typeof basePrimaryTier.aaIndex === 'number' ? basePrimaryTier.aaIndex : undefined,
      isActive: true,
      isLive: isLive
    });
    seenKeys.add(primaryLabel.toLowerCase());

    if (live && Array.isArray(live.tiers)) {
      live.tiers.forEach(function (lt, idx) {
        if (!lt || !lt.label || typeof lt.inputPerM !== 'number' || typeof lt.outputPerM !== 'number') return;
        const low = lt.label.toLowerCase();
        if (seenKeys.has(low)) return;
        seenKeys.add(low);
        rawTiers.push({
          id: lt.id || (tool.id + '-live-' + idx),
          label: lt.label,
          tier: lt.tier || 'Variante',
          inputPerM: lt.inputPerM,
          outputPerM: lt.outputPerM,
          cachedInputPerM: typeof lt.cachedInputPerM === 'number' ? lt.cachedInputPerM : null,
          aaIndex: typeof lt.aaIndex === 'number' ? lt.aaIndex : undefined,
          isActive: lt.isActive !== false,
          isLive: true
        });
      });
    }

    if (base && Array.isArray(base.tiers)) {
      base.tiers.forEach(function (bt, idx) {
        if (!bt || !bt.label || typeof bt.inputPerM !== 'number' || typeof bt.outputPerM !== 'number') return;
        const low = bt.label.toLowerCase();
        if (seenKeys.has(low)) return;
        if (rawTiers.length === 1 && idx === 0 && !isLive) return;
        seenKeys.add(low);
        rawTiers.push({
          id: bt.id || (tool.id + '-tier-' + idx),
          label: bt.label,
          tier: bt.tier || 'Nivel',
          inputPerM: bt.inputPerM,
          outputPerM: bt.outputPerM,
          cachedInputPerM: typeof bt.cachedInputPerM === 'number' ? bt.cachedInputPerM : null,
          aaIndex: typeof bt.aaIndex === 'number' ? bt.aaIndex : undefined,
          isActive: bt.isActive !== false,
          isLive: false
        });
      });
    }

    // Activos primero, cada grupo ordenado por inteligencia (AA Index desc)
    const activeTiers = rawTiers.filter(function (t) { return t.isActive !== false; });
    const legacyTiers = rawTiers.filter(function (t) { return t.isActive === false; });
    function enrichAndSortTiers(list, baseOffset) {
      return list.map(function (t, i) {
        const aa = resolveModelAaScore(tool, { id: t.id, name: t.label, tier: t.tier, aaIndex: t.aaIndex, isActive: t.isActive }, baseOffset + i);
        return {
          obj: Object.assign({}, t, {
            aaIndex: aa ? aa.score : null,
            aaEstimated: aa ? aa.isEstimated : false
          }),
          idx: i
        };
      }).sort(function (a, b) {
        const cmp = compareModelsByIntelligence(a.obj, b.obj, 0, 0);
        return cmp !== 0 ? cmp : (a.idx - b.idx);
      }).map(function (wrap) { return wrap.obj; });
    }
    const orderedTiers = enrichAndSortTiers(activeTiers, 0).concat(enrichAndSortTiers(legacyTiers, activeTiers.length));

    const lead = orderedTiers[0];
    const leadIn = lead ? lead.inputPerM : inputPerM;
    const leadOut = lead ? lead.outputPerM : outputPerM;
    const leadCache = lead ? lead.cachedInputPerM : cachedInputPerM;
    const blendedPerM = Number((leadIn * 0.75 + leadOut * 0.25).toFixed(4));

    return {
      inputPerM: leadIn,
      outputPerM: leadOut,
      cachedInputPerM: leadCache,
      blendedPerM: blendedPerM,
      isLive: isLive,
      sourceLabel: isLive ? 'En vivo · OpenRouter' : 'Ref. Dic 2026',
      subMonthlyUsd: base && typeof base.subMonthlyUsd === 'number' ? base.subMonthlyUsd : 0,
      subLabel: base && base.subLabel ? base.subLabel : (tool.priceText || ''),
      tiers: orderedTiers
    };
  }

  function formatEpochDate(sec) {
    if (!sec || typeof sec !== 'number') return 'Reciente';
    try {
      const d = new Date(sec * 1000);
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    } catch (_) {
      return 'Reciente';
    }
  }

  function formatTimeStamp(ms) {
    if (!ms) return '';
    try {
      const d = new Date(ms);
      return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  /**
   * Resuelve plantillas dinámicas {{model}}, {{lineup}}, {{context}} y {{releaseDate}}
   * para que todas las descripciones se refresquen solas al sincronizar con OpenRouter.
   */
  function resolvePlatformTemplates(tool) {
    const lineupStr = Array.isArray(tool.lineup) && tool.lineup.length
      ? tool.lineup.slice(0, 3).join(', ')
      : tool.model;
    const ctxStr = tool.contextText || 'contexto amplio';
    const relStr = tool.releaseDate || DATA_SNAPSHOT_LABEL;

    function applyTokens(tpl) {
      return String(tpl)
        .replace(/\{\{model\}\}/g, tool.model || '')
        .replace(/\{\{lineup\}\}/g, lineupStr)
        .replace(/\{\{context\}\}/g, ctxStr)
        .replace(/\{\{releaseDate\}\}/g, relStr);
    }

    if (tool.summaryTemplate) {
      tool.summary = applyTokens(tool.summaryTemplate);
    }
    if (tool.subModelsTemplate) {
      tool.subModels = applyTokens(tool.subModelsTemplate);
    }
  }

  /**
   * Resuelve referencias {{id}} en textos globales (Recomendador, Nota de Transparencia, etc.)
   */
  function resolveGlobalText(template) {
    return String(template || '').replace(/\{\{([a-z0-9_-]+)\}\}/gi, function (_, id) {
      const found = platforms.find(function (p) { return p.id === id; });
      if (!found) return id;
      return found.name + ' (' + found.model + ')';
    });
  }

  function mergePlatformOverrides(baseList, incomingList) {
    const map = new Map();
    baseList.forEach(function (item) {
      map.set(item.id, item);
    });
    incomingList.forEach(function (inc) {
      if (!inc || typeof inc !== 'object' || !inc.id) return;
      const existing = map.get(inc.id);
      if (existing) {
        const merged = Object.assign({}, existing, inc);
        if (!Array.isArray(merged.pros)) merged.pros = existing.pros;
        if (!Array.isArray(merged.cons)) merged.cons = existing.cons;
        if (!Array.isArray(merged.priceTags)) merged.priceTags = existing.priceTags;
        map.set(inc.id, merged);
      } else if (inc.name && inc.category) {
        map.set(inc.id, Object.assign({
          rank: null,
          rank3d: null,
          isMultiModel: false,
          company: inc.company || 'Independiente',
          domain: inc.domain || '',
          monogram: (inc.name || 'IA').slice(0, 2).toUpperCase(),
          brandColor: '#38bdf8',
          logoType: 'favicon',
          desktopApp: Boolean(inc.desktopApp),
          desktopNote: inc.desktopNote || 'Plataforma Web',
          openRouterPrefixes: [],
          model: inc.model || 'Modelo actual',
          lineup: [inc.model || 'Modelo actual'],
          subModels: inc.subModels || '',
          contextText: inc.contextText || '',
          aaIndex: typeof inc.aaIndex === 'number' ? inc.aaIndex : null,
          aaExact: typeof inc.aaExact === 'number' ? inc.aaExact : (typeof inc.aaIndex === 'number' ? inc.aaIndex : null),
          aaDetail: inc.aaDetail || '',
          lmArena: typeof inc.lmArena === 'number' ? inc.lmArena : null,
          lmArenaNote: inc.lmArenaNote || '',
          rankBadge: inc.rankBadge || inc.category,
          releaseDate: inc.releaseDate || DATA_SNAPSHOT_LABEL,
          pricingType: inc.pricingType || 'Freemium',
          priceTags: Array.isArray(inc.priceTags) ? inc.priceTags : [inc.pricingType || 'Freemium'],
          priceText: inc.priceText || 'Consultar sitio',
          summary: inc.summary || '',
          pros: Array.isArray(inc.pros) ? inc.pros : [],
          cons: Array.isArray(inc.cons) ? inc.cons : [],
          url: inc.url || '#'
        }, inc));
      }
    });
    return Array.from(map.values());
  }

  function loadCatalog() {
    const saved = safeReadJson(CUSTOM_CATALOG_KEY);
    const list = (Array.isArray(saved) && saved.length > 0)
      ? mergePlatformOverrides(deepClone(DEFAULT_PLATFORMS), saved)
      : deepClone(DEFAULT_PLATFORMS);
    list.forEach(resolvePlatformTemplates);
    return list;
  }

  let platforms = loadCatalog();

  function sanitizeOwnedIds(ids) {
    const validSet = new Set(platforms.map(function (t) { return t.id; }));
    const seen = new Set();
    const out = [];
    ids.forEach(function (rawId) {
      const id = rawId === 'mistral' ? 'lechat' : rawId;
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    });
    return out;
  }

  function loadOwnedIds() {
    const v5 = safeReadJson(OWNED_KEY);
    if (Array.isArray(v5)) {
      return sanitizeOwnedIds(v5);
    }
    for (let i = 0; i < LEGACY_OWNED_KEYS.length; i++) {
      const legacy = safeReadJson(LEGACY_OWNED_KEYS[i]);
      if (Array.isArray(legacy)) {
        const migrated = sanitizeOwnedIds(legacy);
        safeWriteJson(OWNED_KEY, migrated);
        return migrated;
      }
    }
    safeWriteJson(OWNED_KEY, DEFAULT_OWNED);
    return DEFAULT_OWNED.slice();
  }

  function sanitizeFavoriteIds(ids) {
    if (!Array.isArray(ids)) return [];
    const validSet = new Set(platforms.map(function (t) { return t.id; }));
    const seen = new Set();
    const out = [];
    ids.forEach(function (rawId) {
      const id = rawId === 'mistral' ? 'lechat' : rawId;
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    });
    return out;
  }

  function loadFavoriteIds() {
    return sanitizeFavoriteIds(safeReadJson(FAVORITES_KEY));
  }

  function sanitizeTagText(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^#+/, '')
      .trim()
      .slice(0, 28);
  }

  function sanitizeUserMeta(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const validSet = new Set(platforms.map(function (t) { return t.id; }));
    const out = {};
    Object.keys(raw).forEach(function (rawKey) {
      const id = rawKey === 'mistral' ? 'lechat' : rawKey;
      if (!validSet.has(id)) return;
      const entry = raw[rawKey];
      if (!entry || typeof entry !== 'object') return;
      const note = String(entry.note == null ? '' : entry.note).replace(/\r\n/g, '\n').trim().slice(0, 600);
      const seenLower = new Set();
      const tags = [];
      if (Array.isArray(entry.tags)) {
        entry.tags.forEach(function (t) {
          const clean = sanitizeTagText(t);
          const low = clean.toLowerCase();
          if (clean && !seenLower.has(low) && tags.length < 10) {
            seenLower.add(low);
            tags.push(clean);
          }
        });
      }
      if (note || tags.length > 0) {
        out[id] = {
          note: note,
          tags: tags,
          updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now()
        };
      }
    });
    return out;
  }

  function loadUserMeta() {
    return sanitizeUserMeta(safeReadJson(USER_META_KEY));
  }

  function getUserMeta(id) {
    const entry = state.userMeta && state.userMeta[id];
    if (!entry) return { note: '', tags: [], updatedAt: 0 };
    return {
      note: entry.note || '',
      tags: Array.isArray(entry.tags) ? entry.tags.slice() : [],
      updatedAt: entry.updatedAt || 0
    };
  }

  function getAllCustomTags() {
    const map = new Map();
    Object.keys(state.userMeta || {}).forEach(function (id) {
      const entry = state.userMeta[id];
      if (!entry || !Array.isArray(entry.tags)) return;
      entry.tags.forEach(function (tag) {
        const low = tag.toLowerCase();
        const prev = map.get(low);
        if (prev) prev.count += 1;
        else map.set(low, { tag: tag, count: 1 });
      });
    });
    return Array.from(map.values()).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.tag.localeCompare(b.tag, 'es');
    });
  }

  function notifyUserDataChanged() {
    try { window.dispatchEvent(new CustomEvent('iatlas:updated', { detail: { source: 'user-meta' } })); } catch (_) {}
  }

  function saveFavorites() {
    safeWriteJson(FAVORITES_KEY, state.favoriteIds);
    notifyUserDataChanged();
    triggerIAtlasCloudAutoSave();
  }

  function saveUserMeta() {
    safeWriteJson(USER_META_KEY, state.userMeta);
    notifyUserDataChanged();
    triggerIAtlasCloudAutoSave();
  }

  function toggleFavorite(id) {
    if (!platforms.some(function (t) { return t.id === id; })) return false;
    const idx = state.favoriteIds.indexOf(id);
    const added = idx === -1;
    if (added) state.favoriteIds.push(id);
    else state.favoriteIds.splice(idx, 1);
    saveFavorites();
    return added;
  }

  function addUserTags(id, rawText) {
    if (!platforms.some(function (t) { return t.id === id; })) return 0;
    const parts = String(rawText == null ? '' : rawText).split(',');
    const meta = getUserMeta(id);
    const seenLower = new Set(meta.tags.map(function (t) { return t.toLowerCase(); }));
    let added = 0;
    parts.forEach(function (p) {
      const clean = sanitizeTagText(p);
      const low = clean.toLowerCase();
      if (clean && !seenLower.has(low) && meta.tags.length < 10) {
        seenLower.add(low);
        meta.tags.push(clean);
        added += 1;
      }
    });
    if (added > 0) {
      state.userMeta[id] = { note: meta.note, tags: meta.tags, updatedAt: Date.now() };
      saveUserMeta();
    }
    return added;
  }

  function removeUserTag(id, tagToRemove) {
    const meta = getUserMeta(id);
    const targetLow = String(tagToRemove || '').toLowerCase();
    const nextTags = meta.tags.filter(function (t) { return t.toLowerCase() !== targetLow; });
    if (nextTags.length === meta.tags.length) return false;
    if (meta.note || nextTags.length > 0) {
      state.userMeta[id] = { note: meta.note, tags: nextTags, updatedAt: Date.now() };
    } else {
      delete state.userMeta[id];
    }
    if (state.customTag && state.customTag.toLowerCase() === targetLow) {
      const stillExists = getAllCustomTags().some(function (x) { return x.tag.toLowerCase() === targetLow; });
      if (!stillExists) state.customTag = '';
    }
    saveUserMeta();
    return true;
  }

  function saveUserNote(id, rawNote) {
    if (!platforms.some(function (t) { return t.id === id; })) return false;
    const clean = String(rawNote == null ? '' : rawNote).replace(/\r\n/g, '\n').trim().slice(0, 600);
    const meta = getUserMeta(id);
    if (clean || meta.tags.length > 0) {
      state.userMeta[id] = { note: clean, tags: meta.tags, updatedAt: Date.now() };
    } else {
      delete state.userMeta[id];
    }
    saveUserMeta();
    return true;
  }

  function clearUserNote(id) {
    return saveUserNote(id, '');
  }

  function loadSourcesConfig() {
    const cfg = safeReadJson(SOURCES_CONFIG_KEY);
    return {
      feedUrl: cfg && typeof cfg.feedUrl === 'string' ? cfg.feedUrl : '',
      aaApiKey: cfg && typeof cfg.aaApiKey === 'string' ? cfg.aaApiKey : ''
    };
  }

  function loadLiveCache() {
    const cache = safeReadJson(LIVE_CACHE_KEY);
    if (!cache || typeof cache !== 'object') return null;
    return cache;
  }

  // =========================================================================
  // 3. ESTADO GLOBAL Y REFERENCIAS AL DOM
  // =========================================================================
  const initialTabInfo = resolveInitialTab();

  const state = {
    activeTab: initialTabInfo.tab,
    search: '',
    category: 'Todas',
    status: 'all',
    customTag: '',
    price: 'Todos',
    onlyDesktop: false,
    sort: 'aa-desc',
    podiumTab: 'llm',
    activeRecId: null,
    toolCategory: 'all',
    ownedIds: loadOwnedIds(),
    favoriteIds: loadFavoriteIds(),
    userMeta: loadUserMeta(),
    compareIds: [],
    cardPreviewModel: {},
    sourcesCfg: loadSourcesConfig(),
    liveCache: loadLiveCache(),
    syncStatus: 'local',
    syncNotes: [],
    hydratedCount: 0,
    latestSyncDateLabel: DATA_SNAPSHOT_LABEL,
    radarOpen: false,
    isSyncing: false
  };

  const el = {
    appVersionText: document.getElementById('app-version-text'),
    headerOwnedPill: document.getElementById('header-owned-pill'),
    headerFavPill: document.getElementById('header-fav-pill'),
    headerFavCount: document.getElementById('header-fav-count'),
    syncStatusBadge: document.getElementById('sync-status-badge'),
    syncStatusMeta: document.getElementById('sync-status-meta'),
    radarToggleBtn: document.getElementById('radar-toggle-btn'),
    radarDrawer: document.getElementById('radar-drawer'),
    radarTimestamp: document.getElementById('radar-timestamp'),
    radarGrid: document.getElementById('radar-grid'),
    syncNowBtn: document.getElementById('sync-now-btn'),
    sourcesOpenBtn: document.getElementById('sources-open-btn'),
    transparencyToggle: document.getElementById('transparency-toggle'),
    transparencyLabel: document.getElementById('transparency-label'),
    transparencyBody: document.getElementById('transparency-body'),
    transparencyMuseText: document.getElementById('transparency-muse-text'),
    progressPercent: document.getElementById('progress-percent'),
    progressHeadline: document.getElementById('progress-headline'),
    progressBarFill: document.getElementById('progress-bar-fill'),
    statusFilterChips: document.getElementById('status-filter-chips'),
    podiumTitle: document.getElementById('podium-title'),
    podiumDataBadge: document.getElementById('podium-data-badge'),
    podiumSubtitle: document.getElementById('podium-subtitle'),
    tabPodiumLlm: document.getElementById('tab-podium-llm'),
    tabPodium3d: document.getElementById('tab-podium-3d'),
    podiumList: document.getElementById('podium-list'),
    podiumBlenderTip: document.getElementById('podium-blender-tip'),
    recommenderButtons: document.getElementById('recommender-buttons'),
    recommenderBanner: document.getElementById('recommender-banner'),
    clearRecBtn: document.getElementById('clear-rec-btn'),
    searchInput: document.getElementById('search-input'),
    sortSelect: document.getElementById('sort-select'),
    categoryChips: document.getElementById('category-chips'),
    priceChips: document.getElementById('price-chips'),
    desktopFilterBtn: document.getElementById('desktop-filter-btn'),
    userTagsFilterBlock: document.getElementById('user-tags-filter-block'),
    userTagsChips: document.getElementById('user-tags-chips'),
    resultsCounter: document.getElementById('results-counter'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    cardsGrid: document.getElementById('cards-grid'),
    emptyState: document.getElementById('empty-state'),
    emptyResetBtn: document.getElementById('empty-reset-btn'),
    toolsCategoryChips: document.getElementById('tools-category-chips'),
    toolsGrid: document.getElementById('tools-grid'),
    workflowsGrid: document.getElementById('workflows-grid'),
    appFooter: document.getElementById('app-footer'),
    compareBar: document.getElementById('compare-bar'),
    compareChips: document.getElementById('compare-chips'),
    compareClearBtn: document.getElementById('compare-clear-btn'),
    compareOpenBtn: document.getElementById('compare-open-btn'),
    detailModal: document.getElementById('detail-modal'),
    detailModalContent: document.getElementById('detail-modal-content'),
    compareModal: document.getElementById('compare-modal'),
    compareModalClose: document.getElementById('compare-modal-close'),
    compareModalBody: document.getElementById('compare-modal-body'),
    sourcesModal: document.getElementById('sources-modal'),
    sourcesModalClose: document.getElementById('sources-modal-close'),
    feedUrlInput: document.getElementById('feed-url-input'),
    aaKeyInput: document.getElementById('aa-key-input'),
    saveSourcesBtn: document.getElementById('save-sources-btn'),
    clearSourcesBtn: document.getElementById('clear-sources-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),
    restoreSnapshotBtn: document.getElementById('restore-snapshot-btn'),
    iatlasCloudSaveBtn: document.getElementById('iatlas-cloud-save-btn'),
    iatlasCloudBox: document.getElementById('iatlas-cloud-box'),
    iatlasCloudStatus: document.getElementById('iatlas-cloud-status'),
    iatlasModalCloudSave: document.getElementById('iatlas-modal-cloud-save'),
    iatlasModalCloudLoad: document.getElementById('iatlas-modal-cloud-load'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  function showToast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.add('hidden');
    }, 2600);
  }

  function applyBrandingLabels() {
    const versionBadgeLabel = APP_VERSION + ' · ' + APP_RELEASE_NAME;
    const isLive = state.syncStatus === 'live' && state.hydratedCount > 0;
    const refLabel = isLive
      ? '🟢 En vivo · ' + state.latestSyncDateLabel
      : '📊 Base ' + DATA_SNAPSHOT_LABEL;

    if (el.appVersionText) el.appVersionText.textContent = versionBadgeLabel;
    if (el.podiumDataBadge) el.podiumDataBadge.textContent = refLabel;

    if (el.transparencyMuseText) {
      const museObj = platforms.find(function (p) { return p.id === 'muse'; }) || {};
      const metaObj = platforms.find(function (p) { return p.id === 'meta-ai'; }) || {};
      el.transparencyMuseText.innerHTML =
        '<strong>Muse</strong> es la app agente autónoma de Meta (' +
        escapeHtml(museObj.model || 'Muse Wonder Full') +
        '). Por separado, <strong>Meta AI</strong> (' +
        escapeHtml(metaObj.model || 'Meta AI Chat') +
        ') es el chat rápido gratuito en WhatsApp, Instagram y Web. Ambos se mantienen separados en IAtlas.';
    }

    if (el.appFooter) {
      el.appFooter.innerHTML =
        '<strong>IAtlas ' + escapeHtml(versionBadgeLabel) + '</strong> · RDev × Gemini • Hub · ' +
        platforms.length + ' IAs + ' + AI_TOOLS.length + ' Herramientas · ' +
        (isLive
          ? 'Auto-actualizado en vivo (' + escapeHtml(state.latestSyncDateLabel) + ')'
          : 'Base verificada: ' + escapeHtml(DATA_SNAPSHOT_LABEL));
    }
  }

  // =========================================================================
  // 4. AUTO-SYNC EN VIVO + AUTO-HIDRATACIÓN DE MODELOS Y TEXTOS
  // =========================================================================
  function fetchWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
    const opts = Object.assign({}, options || {});
    if (controller) opts.signal = controller.signal;
    return fetch(url, opts).finally(function () {
      if (timer) clearTimeout(timer);
    });
  }

  function isRestrictedOrPrivateModel(m) {
    if (!m || typeof m.id !== 'string') return true;
    const idLow = m.id.toLowerCase();
    const nameLow = String(m.name || '').toLowerCase();
    const descLow = String(m.description || '').toLowerCase();
    if (/(:free|:beta|:extended|:batch|:tee|embedding|moderation|guard)/i.test(idLow)) return true;
    if (/(^|[^a-z0-9])(cyber|mythos|model[-_ ]?7|gpt[-_ ]?ada|ada[-_ ]?enterprise|enterprise[-_ ]?only|private|internal|restricted|invite[-_ ]?only)([^a-z0-9]|$)/i.test(idLow + ' ' + nameLow)) {
      return true;
    }
    if (/(authorized security research|approved defenders|verification program|cyber verification|access is limited|enterprise[- ]only|by invitation only|not publicly available|internal only|is the same underlying model as)/i.test(descLow)) {
      return true;
    }
    return false;
  }

  function extractModelVersionNum(id, name) {
    const text = String(id || '') + ' ' + String(name || '');
    const m = text.match(/(?:gpt|claude|gemini|muse|kimi|qwen|grok|deepseek|mistral|llama)(?:[-_ /]+(?:opus|sonnet|fable|haiku|large|medium|small|mini|flash|pro|nano|max|omni|coder|v|k|r))*[-_ /]*(?:v|k|r)?(\d+(?:\.\d+)?)(?![bBtTkKmM]|\d)/i);
    if (m) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val) && val > 0 && val < 100) {
        return Math.round(val * 100);
      }
    }
    const fb = text.match(/(?:^|[-_ /])v?(\d+\.\d+)(?!\d)/i);
    if (fb) {
      const val = parseFloat(fb[1]);
      if (Number.isFinite(val) && val > 0 && val < 100) {
        return Math.round(val * 100);
      }
    }
    return 0;
  }

  function classifyModelTier(m, rule) {
    const idRaw = String((m && m.id) || '').replace(/^[^/]+\//, '');
    const nameRaw = String((m && m.name) || '');
    const hay = idRaw + ' ' + nameRaw;
    const labels = ['Máxima inteligencia', 'Flagship / Pro', 'Equilibrado', 'Rápido / Ligero'];

    if (rule && Array.isArray(rule.tierOrder) && rule.tierOrder.length > 0) {
      for (let i = 0; i < rule.tierOrder.length; i++) {
        const rx = rule.tierOrder[i];
        if (rx && typeof rx.test === 'function' && (rx.test(idRaw) || rx.test(nameRaw))) {
          return {
            rankIndex: i,
            tierLabel: labels[Math.min(i, labels.length - 1)]
          };
        }
      }
      return { rankIndex: rule.tierOrder.length, tierLabel: 'Estándar' };
    }

    if (/(fable|astra|carbon|argon|ultra|wonder|\bmax\b|\bpro\b|large)/i.test(hay)) {
      return { rankIndex: 0, tierLabel: 'Máxima inteligencia' };
    }
    if (/(opus|spark|medium|sonnet|neon|coder|plus|reasoning)/i.test(hay)) {
      return { rankIndex: 1, tierLabel: 'Flagship / Pro' };
    }
    if (/(flash|helium|hydrogen|glimmer|small|sol|terra)/i.test(hay)) {
      return { rankIndex: 2, tierLabel: 'Equilibrado' };
    }
    if (/(haiku|nano|mini|lite|ember|scout|8b|3b|9b)/i.test(hay)) {
      return { rankIndex: 3, tierLabel: 'Rápido / Ligero' };
    }
    return { rankIndex: 2, tierLabel: 'Estándar' };
  }

  function scoreModelIntelligence(m, rule) {
    const tierInfo = classifyModelTier(m, rule);
    const versionNum = extractModelVersionNum(m.id, m.name);
    const nums = parseApiPricingNumbers(m.pricing);
    const blended = nums ? (nums.inputPerM * 0.75 + nums.outputPerM * 0.25) : 0;
    const priceBonus = Math.min(50, blended);
    const recencyBonus = Math.max(0, Math.min(0.99, ((typeof m.created === 'number' ? m.created : 0) / 1e10)));
    return ((10 - tierInfo.rankIndex) * 10000) + (versionNum * 10) + priceBonus + recencyBonus;
  }

  function normalizeModelSlug(raw) {
    return String(raw == null ? '' : raw)
      .toLowerCase()
      .replace(/^[^/]+\//, '')
      .replace(/[:()]/g, ' ')
      .replace(/[\s_]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function isModelActive(m, rule) {
    if (!m) return false;
    const idRaw = String(m.id || '').replace(/^[^/]+\//, '');
    const nameRaw = String(m.name || '');
    if (rule && rule.legacyRx && typeof rule.legacyRx.test === 'function') {
      if (rule.legacyRx.test(idRaw) || rule.legacyRx.test(nameRaw)) return false;
    }
    if (rule && rule.activeRx && typeof rule.activeRx.test === 'function') {
      return rule.activeRx.test(idRaw) || rule.activeRx.test(nameRaw);
    }
    return true;
  }

  function resolveModelAaScore(tool, modelObj, idx) {
    if (!tool || typeof tool.aaIndex !== 'number') return null;
    if (!modelObj || typeof modelObj !== 'object') {
      return idx === 0
        ? { score: tool.aaIndex, exact: typeof tool.aaExact === 'number' ? tool.aaExact : tool.aaIndex, isEstimated: false, source: 'Ref.' }
        : null;
    }
    if (typeof modelObj.aaLive === 'number' && Number.isFinite(modelObj.aaLive)) {
      return { score: Math.round(modelObj.aaLive), exact: Number(modelObj.aaLive.toFixed(1)), isEstimated: false, source: 'API AA' };
    }
    if (typeof modelObj.aaIndex === 'number' && Number.isFinite(modelObj.aaIndex)) {
      return { score: Math.round(modelObj.aaIndex), exact: modelObj.aaIndex, isEstimated: false, source: 'Ref.' };
    }

    const candidates = [
      normalizeModelSlug(modelObj.id),
      normalizeModelSlug(modelObj.name)
    ].filter(Boolean);

    let bestKeyLen = 0;
    let bestScore = null;
    const mapKeys = Object.keys(AA_SCORES_MAP);
    for (let i = 0; i < candidates.length; i++) {
      const slug = candidates[i];
      if (Object.prototype.hasOwnProperty.call(AA_SCORES_MAP, slug)) {
        return { score: AA_SCORES_MAP[slug], exact: AA_SCORES_MAP[slug], isEstimated: false, source: 'Ref.' };
      }
      for (let j = 0; j < mapKeys.length; j++) {
        const key = mapKeys[j];
        if (key.length > bestKeyLen && slug.indexOf(key) !== -1) {
          bestKeyLen = key.length;
          bestScore = AA_SCORES_MAP[key];
        }
      }
    }
    if (bestScore !== null) {
      return { score: bestScore, exact: bestScore, isEstimated: false, source: 'Ref.' };
    }

    if (idx === 0 && modelObj.isActive !== false) {
      return { score: tool.aaIndex, exact: typeof tool.aaExact === 'number' ? tool.aaExact : tool.aaIndex, isEstimated: false, source: 'Ref.' };
    }

    const tierStr = String(modelObj.tier || '').toLowerCase();
    let offset = -5;
    if (tierStr.indexOf('máxima') !== -1 || tierStr.indexOf('maxima') !== -1) offset = -1;
    else if (tierStr.indexOf('flagship') !== -1 || tierStr.indexOf('pro') !== -1) offset = -3;
    else if (tierStr.indexOf('equilibrado') !== -1) offset = -7;
    else if (tierStr.indexOf('rápido') !== -1 || tierStr.indexOf('rapido') !== -1 || tierStr.indexOf('ligero') !== -1) offset = -13;
    if (modelObj.isActive === false) offset -= 4;
    const est = Math.max(10, Math.round(tool.aaIndex + offset));
    return { score: est, exact: est, isEstimated: true, source: 'Est.' };
  }

  function compareModelsByIntelligence(a, b, aFallback, bFallback) {
    const aAa = typeof a.aaIndex === 'number' ? a.aaIndex : -1;
    const bAa = typeof b.aaIndex === 'number' ? b.aaIndex : -1;
    if (bAa !== aAa) return bAa - aAa;
    const af = typeof aFallback === 'number' ? aFallback : 0;
    const bf = typeof bFallback === 'number' ? bFallback : 0;
    if (bf !== af) return bf - af;
    if (Boolean(b.isTopPublic) !== Boolean(a.isTopPublic)) return b.isTopPublic ? 1 : -1;
    const aOut = typeof a.outputPerM === 'number' ? a.outputPerM : -1;
    const bOut = typeof b.outputPerM === 'number' ? b.outputPerM : -1;
    if (bOut !== aOut) return bOut - aOut;
    return String(a.name || a.label || '').localeCompare(String(b.name || b.label || ''), 'es');
  }

  function getAvailableModels(toolOrId) {
    const tool = typeof toolOrId === 'string'
      ? platforms.find(function (t) { return t.id === toolOrId; })
      : toolOrId;
    if (!tool) return [];

    let rawList = [];
    if (Array.isArray(tool.availableModels) && tool.availableModels.length > 0) {
      rawList = tool.availableModels.map(function (item) {
        return Object.assign({}, item, { isActive: item.isActive !== false });
      });
    } else {
      const seen = new Set();
      const baseTiers = tool.apiPricing && Array.isArray(tool.apiPricing.tiers) ? tool.apiPricing.tiers : [];
      baseTiers.forEach(function (t) {
        if (!t || !t.label) return;
        const low = t.label.toLowerCase();
        if (seen.has(low)) return;
        seen.add(low);
        rawList.push({
          id: t.id || (tool.id + '-' + rawList.length),
          name: t.label,
          tier: t.tier || (rawList.length === 0 ? 'Máxima inteligencia' : 'Nivel'),
          contextText: tool.contextText || '',
          releaseDate: tool.releaseDate || '',
          inputPerM: typeof t.inputPerM === 'number' ? t.inputPerM : null,
          outputPerM: typeof t.outputPerM === 'number' ? t.outputPerM : null,
          cachedInputPerM: typeof t.cachedInputPerM === 'number' ? t.cachedInputPerM : null,
          aaIndex: typeof t.aaIndex === 'number' ? t.aaIndex : undefined,
          isActive: t.isActive !== false,
          isLive: false
        });
      });

      const fallbackNames = [];
      if (tool.model) fallbackNames.push(tool.model);
      if (Array.isArray(tool.lineup)) {
        tool.lineup.forEach(function (nm) { if (nm) fallbackNames.push(nm); });
      }
      fallbackNames.forEach(function (nm) {
        const low = String(nm).toLowerCase();
        if (seen.has(low)) return;
        seen.add(low);
        rawList.push({
          id: tool.id + '-base-' + rawList.length,
          name: String(nm),
          tier: rawList.length === 0 ? 'Máxima inteligencia' : 'Disponible',
          contextText: tool.contextText || '',
          releaseDate: tool.releaseDate || '',
          inputPerM: null,
          outputPerM: null,
          cachedInputPerM: null,
          isActive: true,
          isLive: false
        });
      });
    }

    function sortGroupByIntelligence(group, offset) {
      return group.map(function (item, idx) {
        const aa = resolveModelAaScore(tool, item, offset + idx);
        return {
          obj: Object.assign({}, item, {
            isActive: item.isActive !== false,
            aaIndex: aa ? aa.score : null,
            aaEstimated: aa ? aa.isEstimated : false
          }),
          idx: idx
        };
      }).sort(function (a, b) {
        const cmp = compareModelsByIntelligence(a.obj, b.obj, 0, 0);
        return cmp !== 0 ? cmp : (a.idx - b.idx);
      }).map(function (w) { return w.obj; });
    }

    const active = sortGroupByIntelligence(rawList.filter(function (x) { return x.isActive !== false; }), 0);
    const legacy = sortGroupByIntelligence(rawList.filter(function (x) { return x.isActive === false; }), active.length);
    const ordered = active.concat(legacy);
    let topAssigned = false;

    return ordered.map(function (item) {
      const isTopPublic = !topAssigned && (active.length === 0 || item.isActive !== false);
      if (isTopPublic) topAssigned = true;
      return Object.assign({}, item, { isTopPublic: isTopPublic });
    });
  }

  function processOpenRouterModels(rawModels) {
    const byToolId = {};
    const radarItems = [];
    const hydrationById = {};

    const validModels = rawModels
      .filter(function (m) {
        return !isRestrictedOrPrivateModel(m);
      })
      .sort(function (a, b) {
        const ca = typeof a.created === 'number' ? a.created : 0;
        const cb = typeof b.created === 'number' ? b.created : 0;
        return cb - ca;
      });

    // 1. Radar de Lanzamientos por laboratorio (solo modelos públicos, Muse y Meta AI separados)
    OPENROUTER_LABS.forEach(function (lab) {
      const matches = validModels.filter(function (m) {
        const lower = m.id.toLowerCase();
        return lab.prefixes.some(function (pref) { return lower.indexOf(pref) === 0; });
      });
      if (matches.length === 0) return;

      const newest = matches[0];
      const entry = {
        labLabel: lab.label,
        modelId: newest.id,
        modelName: cleanModelName(newest.name, newest.id),
        created: typeof newest.created === 'number' ? newest.created : null,
        contextLength: typeof newest.context_length === 'number' ? newest.context_length : null,
        pricingText: formatApiPricing(newest.pricing),
        primaryToolId: lab.toolIds[0]
      };

      radarItems.push(entry);
      lab.toolIds.forEach(function (tid) {
        byToolId[tid] = entry;
      });
    });

    radarItems.sort(function (a, b) {
      return (b.created || 0) - (a.created || 0);
    });

    // 2. Auto-hidratación por máxima inteligencia pública (nunca privados ni el más débil reciente)
    const baseRuleById = {};
    DEFAULT_PLATFORMS.forEach(function (dp) {
      if (dp && dp.id && dp.syncRule) baseRuleById[dp.id] = dp.syncRule;
    });

    platforms.forEach(function (tool) {
      const candidateRule = tool.syncRule;
      const hasValidRule = candidateRule &&
        Array.isArray(candidateRule.prefixes) &&
        (!candidateRule.flagshipRx || typeof candidateRule.flagshipRx.test === 'function') &&
        (!candidateRule.excludeRx || typeof candidateRule.excludeRx.test === 'function');
      const rule = hasValidRule ? candidateRule : baseRuleById[tool.id];
      if (!rule || !Array.isArray(rule.prefixes) || !rule.prefixes.length) return;

      const providerModels = validModels.filter(function (m) {
        const lower = m.id.toLowerCase();
        const matchPref = rule.prefixes.some(function (p) { return lower.indexOf(p) === 0; });
        if (!matchPref) return false;
        if (rule.excludeRx && typeof rule.excludeRx.test === 'function' && rule.excludeRx.test(lower)) return false;
        return true;
      });

      if (!providerModels.length) return;

      const rankedPool = providerModels.slice().sort(function (a, b) {
        return scoreModelIntelligence(b, rule) - scoreModelIntelligence(a, rule);
      });

      const dedupedModels = [];
      const seenNames = new Set();
      for (let i = 0; i < rankedPool.length; i++) {
        const cand = rankedPool[i];
        const cname = cleanModelName(cand.name, cand.id);
        const low = cname.toLowerCase();
        if (seenNames.has(low)) continue;
        seenNames.add(low);
        dedupedModels.push({ raw: cand, name: cname });
      }

      if (!dedupedModels.length) return;

      const activeDeduped = dedupedModels.filter(function (d) { return isModelActive(d.raw, rule); });
      const legacyDeduped = dedupedModels.filter(function (d) { return !isModelActive(d.raw, rule); });
      const primaryPool = activeDeduped.length > 0 ? activeDeduped : dedupedModels;

      function mapModelRecord(d, isActiveFlag, orderIdx) {
        const raw = d.raw;
        const nums = parseApiPricingNumbers(raw.pricing);
        const tierInfo = classifyModelTier(raw, rule);
        const aa = resolveModelAaScore(tool, { id: raw.id, name: d.name, tier: tierInfo.tierLabel, isActive: isActiveFlag }, orderIdx);
        return {
          raw: raw,
          intelScore: scoreModelIntelligence(raw, rule),
          record: {
            id: raw.id,
            name: d.name,
            tier: tierInfo.tierLabel,
            contextText: raw.context_length ? formatContextLength(raw.context_length) : '',
            releaseDate: raw.created ? formatEpochDate(raw.created) : '',
            inputPerM: nums ? nums.inputPerM : null,
            outputPerM: nums ? nums.outputPerM : null,
            cachedInputPerM: nums ? nums.cachedInputPerM : null,
            aaIndex: aa ? aa.score : null,
            aaEstimated: aa ? aa.isEstimated : false,
            isActive: isActiveFlag,
            isTopPublic: false,
            isLive: true
          }
        };
      }

      const activeSorted = activeDeduped.map(function (d, idx) {
        return mapModelRecord(d, true, idx);
      }).sort(function (a, b) {
        return compareModelsByIntelligence(a.record, b.record, a.intelScore, b.intelScore);
      });

      const legacySorted = legacyDeduped.map(function (d, idx) {
        return mapModelRecord(d, false, activeSorted.length + idx);
      }).sort(function (a, b) {
        return compareModelsByIntelligence(a.record, b.record, a.intelScore, b.intelScore);
      });

      const activeMapped = activeSorted.slice(0, 16).map(function (wrap, idx) {
        return Object.assign({}, wrap.record, { isTopPublic: idx === 0 });
      });
      const legacyMapped = legacySorted.slice(0, 10).map(function (wrap, idx) {
        return Object.assign({}, wrap.record, { isTopPublic: activeMapped.length === 0 && idx === 0 });
      });
      const availableModels = activeMapped.concat(legacyMapped);

      const leadWrap = activeSorted.length > 0 ? activeSorted[0] : (legacySorted[0] || null);
      const topModel = leadWrap ? leadWrap.raw : primaryPool[0].raw;
      const topEntryName = leadWrap ? leadWrap.record.name : primaryPool[0].name;
      const uniqueLineup = (activeMapped.length > 0 ? activeMapped : legacyMapped).slice(0, 4).map(function (m) { return m.name; });

      const topNums = parseApiPricingNumbers(topModel.pricing);
      const liveTiers = [];
      for (let j = 0; j < availableModels.length && liveTiers.length < 18; j++) {
        const am = availableModels[j];
        if (typeof am.inputPerM !== 'number' || typeof am.outputPerM !== 'number') continue;
        liveTiers.push({
          id: am.id,
          label: am.name,
          tier: am.tier,
          inputPerM: am.inputPerM,
          outputPerM: am.outputPerM,
          cachedInputPerM: am.cachedInputPerM,
          aaIndex: am.aaIndex,
          isActive: am.isActive
        });
      }

      hydrationById[tool.id] = {
        model: topEntryName,
        lineup: uniqueLineup,
        contextText: topModel.context_length ? formatContextLength(topModel.context_length) : null,
        releaseDate: topModel.created ? formatEpochDate(topModel.created) : null,
        liveModelId: topModel.id,
        livePricing: formatApiPricing(topModel.pricing),
        liveInputPerM: topNums ? topNums.inputPerM : null,
        liveOutputPerM: topNums ? topNums.outputPerM : null,
        liveCachedInputPerM: topNums ? topNums.cachedInputPerM : null,
        liveTiers: liveTiers,
        availableModels: availableModels
      };
    });

    return {
      syncedAt: Date.now(),
      totalScanned: rawModels.length,
      latestDateLabel: radarItems[0] && radarItems[0].created
        ? formatEpochDate(radarItems[0].created)
        : DATA_SNAPSHOT_LABEL,
      byToolId: byToolId,
      radarItems: radarItems,
      hydrationById: hydrationById
    };
  }

  function applyHydrationFromCache(cache) {
    if (!cache || !cache.hydrationById) return 0;
    let count = 0;
    platforms.forEach(function (tool) {
      const h = cache.hydrationById[tool.id];
      if (!h) return;
      if (h.model) tool.model = h.model;
      if (Array.isArray(h.lineup) && h.lineup.length) tool.lineup = h.lineup;
      if (h.contextText) tool.contextText = h.contextText;
      if (h.releaseDate) tool.releaseDate = h.releaseDate;
      tool.liveSynced = true;
      tool.liveModelId = h.liveModelId || '';
      if (h.livePricing) tool.livePricing = h.livePricing;
      if (typeof h.liveInputPerM === 'number' && typeof h.liveOutputPerM === 'number') {
        tool.livePricingNums = {
          inputPerM: h.liveInputPerM,
          outputPerM: h.liveOutputPerM,
          cachedInputPerM: typeof h.liveCachedInputPerM === 'number' ? h.liveCachedInputPerM : null,
          tiers: Array.isArray(h.liveTiers) ? h.liveTiers : []
        };
      }
      if (Array.isArray(h.availableModels) && h.availableModels.length > 0) {
        tool.availableModels = h.availableModels;
      }
      resolvePlatformTemplates(tool);
      count++;
    });

    state.hydratedCount = count;
    if (cache.latestDateLabel) {
      state.latestSyncDateLabel = cache.latestDateLabel;
    }
    try {
      window.dispatchEvent(new CustomEvent('iatlas:updated', { detail: { count: count } }));
    } catch (_) {}
    return count;
  }

  function applyArtificialAnalysisModels(aaData) {
    if (!Array.isArray(aaData) || aaData.length === 0) return 0;
    const matcherMap = {
      claude: ['claude', 'anthropic'],
      chatgpt: ['gpt-', 'openai'],
      gemini: ['gemini', 'google'],
      muse: ['muse'],
      kimi: ['kimi', 'moonshot'],
      qwen: ['qwen'],
      grok: ['grok'],
      deepseek: ['deepseek'],
      lechat: ['mistral']
    };

    let updatedCount = 0;
    Object.keys(matcherMap).forEach(function (toolId) {
      const keywords = matcherMap[toolId];
      const candidates = aaData.filter(function (m) {
        const name = String((m && (m.name || m.slug || '')) || '').toLowerCase();
        const creator = String((m && m.model_creator && m.model_creator.name) || '').toLowerCase();
        const score = m && m.evaluations && typeof m.evaluations.artificial_analysis_intelligence_index === 'number'
          ? m.evaluations.artificial_analysis_intelligence_index
          : null;
        if (score === null) return false;
        return keywords.some(function (k) { return name.indexOf(k) !== -1 || creator.indexOf(k) !== -1; });
      });

      if (candidates.length === 0) return;

      candidates.sort(function (a, b) {
        return b.evaluations.artificial_analysis_intelligence_index - a.evaluations.artificial_analysis_intelligence_index;
      });

      const best = candidates[0];
      const tool = platforms.find(function (t) { return t.id === toolId; });
      if (tool) {
        const rawScore = best.evaluations.artificial_analysis_intelligence_index;
        tool.model = best.name || tool.model;
        tool.aaExact = Number(rawScore.toFixed(1));
        tool.aaIndex = Math.round(rawScore);
        tool.aaDetail = rawScore.toFixed(1) + '% (API AA)';
        if (Array.isArray(tool.availableModels) && tool.availableModels.length > 0) {
          tool.availableModels.forEach(function (am) {
            const amSlug = normalizeModelSlug(am.id || am.name);
            const match = candidates.find(function (c) {
              const cSlug = normalizeModelSlug(c.slug || c.name);
              return cSlug && amSlug && (cSlug === amSlug || cSlug.indexOf(amSlug) !== -1 || amSlug.indexOf(cSlug) !== -1);
            });
            if (match && match.evaluations && typeof match.evaluations.artificial_analysis_intelligence_index === 'number') {
              am.aaLive = match.evaluations.artificial_analysis_intelligence_index;
            }
          });
        }
        resolvePlatformTemplates(tool);
        updatedCount++;
      }
    });

    return updatedCount;
  }

  async function runLiveSync(force) {
    if (state.isSyncing) return;

    const now = Date.now();
    const cached = state.liveCache;
    const hasFreshCache = cached && cached.syncedAt && (now - cached.syncedAt) < AUTO_SYNC_INTERVAL_MS && cached.hydrationById;

    if (!force && hasFreshCache && !state.sourcesCfg.feedUrl && !state.sourcesCfg.aaApiKey) {
      applyHydrationFromCache(cached);
      state.syncStatus = 'live';
      state.syncNotes = ['Auto-hidratado (' + state.hydratedCount + ' IAs)'];
      renderAll();
      return;
    }

    state.isSyncing = true;
    state.syncStatus = 'loading';
    state.syncNotes = [];
    renderSyncBar();

    let openRouterOk = false;
    let feedOk = false;
    let aaOk = false;

    try {
      const res = await fetchWithTimeout('https://openrouter.ai/api/v1/models', {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }, 9000);

      if (res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.data) && json.data.length > 0) {
          const processed = processOpenRouterModels(json.data);
          state.liveCache = processed;
          safeWriteJson(LIVE_CACHE_KEY, processed);
          const count = applyHydrationFromCache(processed);
          openRouterOk = true;
          state.syncNotes.push(count + ' IAs auto-actualizadas');
        }
      }
    } catch (_) {
      // Respaldo silencioso si no hay conexión o CORS bloqueado
    }

    if (state.sourcesCfg.feedUrl) {
      try {
        const feedRes = await fetchWithTimeout(state.sourcesCfg.feedUrl, {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        }, 8000);
        if (feedRes.ok) {
          const feedJson = await feedRes.json();
          const incoming = Array.isArray(feedJson)
            ? feedJson
            : (feedJson && Array.isArray(feedJson.platforms) ? feedJson.platforms : null);
          if (incoming && incoming.length > 0) {
            platforms = mergePlatformOverrides(deepClone(DEFAULT_PLATFORMS), incoming);
            platforms.forEach(resolvePlatformTemplates);
            safeWriteJson(CUSTOM_CATALOG_KEY, platforms);
            feedOk = true;
            state.syncNotes.push('Feed JSON aplicado');
          }
        }
      } catch (_) {
        state.syncNotes.push('Feed JSON inaccesible');
      }
    }

    if (state.sourcesCfg.aaApiKey) {
      try {
        const aaRes = await fetchWithTimeout('https://artificialanalysis.ai/api/v2/language/models', {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'x-api-key': state.sourcesCfg.aaApiKey
          }
        }, 8000);
        if (aaRes.ok) {
          const aaJson = await aaRes.json();
          const list = Array.isArray(aaJson) ? aaJson : (aaJson && Array.isArray(aaJson.data) ? aaJson.data : []);
          const changed = applyArtificialAnalysisModels(list);
          if (changed > 0) {
            aaOk = true;
            state.syncNotes.push('AA API (' + changed + ' modelos)');
          }
        }
      } catch (_) {
        state.syncNotes.push('AA API bloqueada por CORS/clave');
      }
    }

    state.isSyncing = false;

    if (openRouterOk || feedOk || aaOk) {
      state.syncStatus = 'live';
      if (window.IATLAS_HISTORY && typeof window.IATLAS_HISTORY.recordSync === 'function') {
        try { window.IATLAS_HISTORY.recordSync(platforms, state.liveCache, { source: openRouterOk ? 'openrouter' : (aaOk ? 'aa' : 'feed') }); } catch (_) {}
      }
      if (feedOk || aaOk) {
        try { window.dispatchEvent(new CustomEvent('iatlas:updated', { detail: { count: state.hydratedCount } })); } catch (_) {}
      }
      if (force) {
        showToast('Auto-Sync listo: textos y modelos actualizados en vivo.');
      }
    } else {
      if (cached && cached.hydrationById) {
        applyHydrationFromCache(cached);
      }
      state.syncStatus = 'local';
      if (force) {
        showToast('Modo local activo · Base: ' + DATA_SNAPSHOT_LABEL);
      }
    }

    renderAll();
  }

  function renderSyncBar() {
    if (!el.syncNowBtn) return;
    el.syncNowBtn.disabled = state.isSyncing;
    el.syncNowBtn.classList.toggle('is-spinning', state.isSyncing);
    el.syncNowBtn.title = state.isSyncing ? 'Sincronizando modelos en vivo...' : 'Sincronizar modelos en vivo';
    el.syncNowBtn.setAttribute('aria-label', state.isSyncing ? 'Sincronizando modelos en vivo' : 'Sincronizar modelos en vivo');

    const cache = state.liveCache;
    const radarCount = cache && Array.isArray(cache.radarItems) ? cache.radarItems.length : 0;

    if (state.syncStatus === 'loading') {
      el.syncStatusBadge.className = 'sync-badge loading';
      el.syncStatusBadge.textContent = '📡 Auto-Sync · Actualizando modelos y textos...';
      el.syncStatusMeta.textContent = 'Consultando OpenRouter API en tiempo real';
    } else if (state.syncStatus === 'live' && cache && cache.syncedAt) {
      el.syncStatusBadge.className = 'sync-badge live';
      el.syncStatusBadge.textContent = '📡 Auto-Sync · En vivo · ' + formatTimeStamp(cache.syncedAt);
      const extra = state.syncNotes.length > 0 ? ' · ' + state.syncNotes.join(' · ') : '';
      el.syncStatusMeta.textContent = (cache.totalScanned || 0) + ' modelos rastreados' + extra;
    } else {
      el.syncStatusBadge.className = 'sync-badge local';
      el.syncStatusBadge.textContent = '📡 Snapshot local · ' + DATA_SNAPSHOT_LABEL;
      el.syncStatusMeta.textContent = cache && cache.syncedAt
        ? 'Último radar guardado: ' + formatTimeStamp(cache.syncedAt)
        : 'Catálogo verificado · ' + DATA_SNAPSHOT_LABEL;
    }

    if (radarCount > 0) {
      el.radarToggleBtn.classList.remove('hidden');
      el.radarToggleBtn.setAttribute('aria-expanded', String(state.radarOpen));
      el.radarToggleBtn.textContent = '🆕 Radar de Lanzamientos (' + radarCount + ') ' + (state.radarOpen ? '▴' : '▾');
      el.radarTimestamp.textContent = 'Actualizado a las ' + formatTimeStamp(cache.syncedAt);

      el.radarGrid.innerHTML = cache.radarItems.map(function (item) {
        return (
          '<button type="button" class="radar-item" data-open-detail="' + escapeHtml(item.primaryToolId) + '">' +
            '<div class="radar-item-top">' +
              '<span class="radar-lab">' + escapeHtml(item.labLabel) + '</span>' +
              '<span class="radar-date">' + escapeHtml(formatEpochDate(item.created)) + '</span>' +
            '</div>' +
            '<div class="radar-model">' + escapeHtml(item.modelName) + '</div>' +
            '<div class="radar-ctx">Contexto: ' + escapeHtml(formatContextLength(item.contextLength)) + (item.pricingText ? ' · ' + escapeHtml(item.pricingText) : '') + '</div>' +
          '</button>'
        );
      }).join('');
    } else {
      el.radarToggleBtn.classList.add('hidden');
      state.radarOpen = false;
    }

    el.radarDrawer.classList.toggle('hidden', !state.radarOpen || radarCount === 0);
  }

  // =========================================================================
  // 5. LOGOS OFICIALES (MUSE SVG, GITHUB COPILOT, MS COPILOT + FALLBACK JS)
  // =========================================================================
  function getMedalLabel(rank) {
    if (rank === 1) return '🥇 #1';
    if (rank === 2) return '🥈 #2';
    if (rank === 3) return '🥉 #3';
    return '#' + rank;
  }

  function getRankBadgeClass(rank) {
    if (rank === 1) return 'badge-rank-gold';
    if (rank === 2) return 'badge-rank-silver';
    if (rank === 3) return 'badge-rank-bronze';
    return 'badge-rank';
  }

  function getMuseSvg() {
    return (
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-label="Logo oficial de Muse">' +
        '<path d="M 15 47 C 22 33, 30 21, 34 21 C 38 21, 29 75, 34 75 C 39 75, 52 24, 57 24 C 61 24, 53 75, 57 75 C 62 75, 71 31, 75 31 C 79 31, 72 75, 76 75 C 80 75, 86 60, 90 52" ' +
        'fill="none" stroke="url(#museGradGlobal)" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round" />' +
      '</svg>'
    );
  }

  function getGithubCopilotSvg() {
    return (
      '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="#1f2328" aria-label="Logo oficial de GitHub Copilot">' +
        '<path d="M9.75 14a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 .75-.75Z"/>' +
        '<path d="M14.25 14a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 .75-.75Z"/>' +
        '<path d="M23.922 16.992c-.861 1.495-5.859 5.023-11.922 5.023-6.063 0-11.061-3.528-11.922-5.023A.641.641 0 0 1 0 16.736v-2.869a.841.841 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.195 10.195 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952 1.399-1.136 3.392-2.093 6.122-2.093 2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.832.832 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256ZM12.172 11h-.344a4.323 4.323 0 0 1-.355.508C10.703 12.455 9.555 13 7.965 13c-1.725 0-2.989-.359-3.782-1.259a2.005 2.005 0 0 1-.085-.104L4 11.741v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.323 4.323 0 0 1-.355-.508h-.016.016Zm.641-2.935c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z"/>' +
      '</svg>'
    );
  }

  function getMsCopilotFallbackSvg() {
    return (
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-label="Logo de Microsoft Copilot">' +
        '<path d="M 24 68 C 14 50, 22 24, 46 22 C 62 20, 68 34, 56 46 C 46 56, 36 74, 24 68 Z" fill="url(#msCopGrad1)" />' +
        '<path d="M 76 32 C 86 50, 78 76, 54 78 C 38 80, 32 66, 44 54 C 54 44, 64 26, 76 32 Z" fill="url(#msCopGrad2)" />' +
        '<path d="M 38 28 C 52 18, 72 22, 76 36 C 64 38, 52 44, 44 52 C 34 44, 30 34, 38 28 Z" fill="url(#msCopGrad3)" opacity="0.92" />' +
      '</svg>'
    );
  }

  function getMonogramSvg(monogram, color) {
    return (
      '<svg class="mono-svg" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<rect width="64" height="64" rx="14" fill="' + escapeHtml(color || '#334155') + '" />' +
        '<text x="32" y="34" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="25" font-weight="800">' +
          escapeHtml(monogram || 'IA') +
        '</text>' +
      '</svg>'
    );
  }

  function getLogoHtml(tool, sizeClass) {
    const cls = 'logo-box' + (sizeClass ? ' ' + sizeClass : '');
    if (tool.logoType === 'muse-svg' || tool.id === 'muse') {
      return '<div class="' + cls + '">' + getMuseSvg() + '</div>';
    }
    if (tool.logoType === 'github-copilot-svg' || tool.id === 'github-copilot') {
      return '<div class="' + cls + '">' + getGithubCopilotSvg() + '</div>';
    }
    const faviconUrl = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(tool.domain || '') + '&sz=128';
    const fallbackAttr = (tool.logoType === 'ms-copilot' || tool.id === 'ms-copilot') ? ' data-fallback-svg="ms-copilot"' : '';
    return (
      '<div class="' + cls + '">' +
        '<img class="js-favicon" src="' + faviconUrl + '" alt="Logo de ' + escapeHtml(tool.name) + '" ' +
        'data-monogram="' + escapeHtml(tool.monogram || 'IA') + '" data-color="' + escapeHtml(tool.brandColor || '#334155') + '"' + fallbackAttr + ' loading="lazy" />' +
      '</div>'
    );
  }

  function attachFaviconFallbacks(container) {
    if (!container) return;
    const imgs = container.querySelectorAll('img.js-favicon');
    imgs.forEach(function (img) {
      function applyFallback() {
        const parent = img.parentElement;
        if (!parent) return;
        if (img.dataset.fallbackSvg === 'ms-copilot') {
          parent.innerHTML = getMsCopilotFallbackSvg();
          return;
        }
        parent.innerHTML = getMonogramSvg(img.dataset.monogram, img.dataset.color);
      }

      img.addEventListener('error', applyFallback);
      img.addEventListener('load', function () {
        if (img.naturalWidth <= 16 || img.naturalHeight <= 16) applyFallback();
      });

      if (img.complete && (img.naturalWidth <= 16 || img.naturalHeight <= 16)) {
        applyFallback();
      }
    });
  }

  // =========================================================================
  // 6. RENDERIZADO DE COLECCIÓN, PODIO, RECOMENDADOR, FILTROS Y TARJETAS
  // =========================================================================
  function renderCollection() {
    const total = platforms.length;
    const ownedCount = state.ownedIds.length;
    const favCount = state.favoriteIds.length;
    const notesCount = platforms.filter(function (t) {
      const m = getUserMeta(t.id);
      return Boolean(m.note || m.tags.length > 0);
    }).length;
    const pct = total > 0 ? Math.round((ownedCount / total) * 100) : 0;

    el.headerOwnedPill.textContent = ownedCount + ' / ' + total + ' en tu lista';
    if (el.headerFavCount) {
      el.headerFavCount.textContent = favCount + (favCount === 1 ? ' favorita' : ' favoritas');
    }
    if (el.headerFavPill) {
      const activeFav = state.status === 'favorites';
      el.headerFavPill.classList.toggle('is-active', activeFav);
      el.headerFavPill.setAttribute('aria-pressed', String(activeFav));
      const starSvg = el.headerFavPill.querySelector('svg');
      if (starSvg) starSvg.setAttribute('fill', favCount > 0 || activeFav ? 'currentColor' : 'none');
    }

    el.progressPercent.textContent = pct + '%';
    el.progressHeadline.textContent = 'Tienes ' + ownedCount + ' de ' + total + ' IAs';
    el.progressBarFill.style.width = pct + '%';

    const statusOptions = [
      { id: 'all', label: 'Todas (' + total + ')', cls: ' active-emerald', icon: '' },
      { id: 'owned', label: '✓ Las que tengo (' + ownedCount + ')', cls: ' active-emerald', icon: '' },
      { id: 'favorites', label: 'Favoritas (' + favCount + ')', cls: ' active-amber', icon: (state.status === 'favorites' || favCount > 0 ? SVG_STAR_XS : SVG_STAR_OUTLINE) },
      { id: 'notes', label: 'Con notas (' + notesCount + ')', cls: ' active-violet', icon: SVG_NOTE },
      { id: 'discover', label: '○ Por descubrir (' + (total - ownedCount) + ')', cls: ' active-emerald', icon: '' }
    ];

    el.statusFilterChips.innerHTML = statusOptions.map(function (opt) {
      const activeCls = state.status === opt.id ? opt.cls : '';
      return '<button type="button" class="chip' + activeCls + '" data-status="' + opt.id + '">' +
        (opt.icon ? opt.icon + ' ' : '') + escapeHtml(opt.label) + '</button>';
    }).join('');
  }

  function getTop6DistinctLLMs() {
    const seenIds = new Set();
    return platforms
      .filter(function (item) {
        return item.category === 'Asistentes' && typeof item.aaIndex === 'number' && !item.isMultiModel;
      })
      .sort(function (a, b) {
        const aScore = typeof a.aaExact === 'number' ? a.aaExact : a.aaIndex;
        const bScore = typeof b.aaExact === 'number' ? b.aaExact : b.aaIndex;
        return bScore - aScore;
      })
      .filter(function (item) {
        if (seenIds.has(item.id)) return false;
        seenIds.add(item.id);
        return true;
      })
      .slice(0, 6);
  }

  function renderPodium() {
    const is3d = state.podiumTab === '3d';
    el.tabPodiumLlm.className = 'podium-tab' + (is3d ? '' : ' active-llm');
    el.tabPodium3d.className = 'podium-tab' + (is3d ? ' active-3d' : '');
    el.podiumBlenderTip.classList.toggle('hidden', !is3d);
    el.podiumList.className = 'podium-list ' + (is3d ? 'grid-4' : 'grid-6');

    if (!is3d) {
      el.podiumTitle.textContent = '🏆 Podio Top 6 LLMs';
      el.podiumSubtitle.textContent = '1 modelo flagship por plataforma · Auto-actualizado en vivo · Clic para abrir ficha';

      const top6 = getTop6DistinctLLMs();

      el.podiumList.innerHTML = top6.map(function (tool, idx) {
        const rank = idx + 1;
        const widthPct = Math.min(100, Math.round((tool.aaIndex / 70) * 100));
        const isOwned = state.ownedIds.includes(tool.id);
        const medalCardCls = rank <= 3 ? ' medal-' + rank : '';
        const rankColorCls = rank === 1 ? ' gold' : rank === 2 ? ' silver' : rank === 3 ? ' bronze' : ' regular';
        const barCls = rank === 1 ? ' gold' : rank === 2 ? ' silver' : rank === 3 ? ' bronze' : '';

        return (
          '<button type="button" class="podium-card' + medalCardCls + '" data-open-detail="' + escapeHtml(tool.id) + '">' +
            '<div class="podium-card-top">' +
              '<span class="podium-rank' + rankColorCls + '">' + getMedalLabel(rank) + '</span>' +
              '<span class="podium-score">' + tool.aaIndex + ' pts</span>' +
            '</div>' +
            '<div class="podium-card-mid">' +
              getLogoHtml(tool, 'sm') +
              '<div class="podium-info">' +
                '<div class="podium-name-wrap">' +
                  '<span class="podium-name">' + escapeHtml(tool.name) + '</span>' +
                  (state.favoriteIds.includes(tool.id) ? '<span class="podium-fav-star" title="Favorita">' + SVG_STAR_XS + '</span>' : '') +
                  (isOwned ? '<span class="badge badge-tuya">✓</span>' : '') +
                '</div>' +
                '<div class="podium-model">' + (tool.liveSynced ? '🟢 ' : '') + escapeHtml(tool.model) + '</div>' +
                '<div class="podium-subnote">' + escapeHtml(tool.releaseDate || tool.aaDetail || '') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="mini-bar-track"><div class="mini-bar-fill' + barCls + '" style="width:' + widthPct + '%;"></div></div>' +
          '</button>'
        );
      }).join('');
    } else {
      el.podiumTitle.textContent = '🧊 Podio 3D & Blender';
      el.podiumSubtitle.textContent = 'Top 4 plataformas independientes para modelado 3D y exportación a Blender';

      const seen3d = new Set();
      const top3d = platforms
        .filter(function (item) {
          if (item.rank3d === null || seen3d.has(item.id)) return false;
          seen3d.add(item.id);
          return true;
        })
        .sort(function (a, b) { return a.rank3d - b.rank3d; });

      el.podiumList.innerHTML = top3d.map(function (tool) {
        const isOwned = state.ownedIds.includes(tool.id);
        const rankColorCls = tool.rank3d === 1 ? ' gold' : tool.rank3d === 2 ? ' silver' : tool.rank3d === 3 ? ' bronze' : ' regular';
        return (
          '<button type="button" class="podium-card is-3d" data-open-detail="' + escapeHtml(tool.id) + '">' +
            '<span class="podium-rank' + rankColorCls + '">' + getMedalLabel(tool.rank3d) + '</span>' +
            getLogoHtml(tool, 'sm') +
            '<div class="podium-info">' +
              '<div class="podium-3d-row">' +
                '<div class="podium-name-wrap">' +
                  '<span class="podium-name">' + escapeHtml(tool.name) + '</span>' +
                  (state.favoriteIds.includes(tool.id) ? '<span class="podium-fav-star" title="Favorita">' + SVG_STAR_XS + '</span>' : '') +
                  (isOwned ? '<span class="badge badge-tuya">✓</span>' : '') +
                '</div>' +
              '</div>' +
              '<div class="podium-3d-model">' + escapeHtml(tool.model) + '</div>' +
              '<div class="podium-3d-desc">' + escapeHtml(tool.summary) + '</div>' +
            '</div>' +
          '</button>'
        );
      }).join('');
    }

    attachFaviconFallbacks(el.podiumList);
  }

  function renderRecommender() {
    el.recommenderButtons.innerHTML = RECOMMENDATIONS.map(function (rec) {
      const isActive = state.activeRecId === rec.id;
      let activeCls = '';
      if (isActive) {
        if (rec.id === '3d-blender') activeCls = ' active-orange';
        else if (rec.id === 'coding') activeCls = ' active-emerald';
        else if (rec.id === 'research') activeCls = ' active-violet';
        else if (rec.id === 'images') activeCls = ' active-pink';
        else if (rec.id === 'video-audio') activeCls = ' active-amber';
        else activeCls = ' active-cyan';
      }
      return '<button type="button" class="chip' + activeCls + '" data-rec="' + rec.id + '">' + escapeHtml(rec.label) + '</button>';
    }).join('');

    const activeRec = RECOMMENDATIONS.find(function (r) { return r.id === state.activeRecId; });
    if (activeRec) {
      const text = resolveGlobalText(activeRec.explanationTemplate || activeRec.explanation || '');
      el.recommenderBanner.innerHTML = '<strong>Recomendación:</strong> ' + escapeHtml(text);
      el.recommenderBanner.classList.remove('hidden');
      el.clearRecBtn.classList.remove('hidden');
    } else {
      el.recommenderBanner.classList.add('hidden');
      el.clearRecBtn.classList.add('hidden');
    }
  }

  function renderFilterChips() {
    el.categoryChips.innerHTML = CATEGORIES.map(function (cat) {
      const cls = state.category === cat.id ? ' ' + cat.activeCls : '';
      return '<button type="button" class="chip' + cls + '" data-category="' + escapeHtml(cat.id) + '">' + cat.icon + ' ' + escapeHtml(cat.label) + '</button>';
    }).join('');

    el.priceChips.innerHTML = PRICE_FILTERS.map(function (price) {
      const cls = state.price === price ? ' active-cyan' : '';
      return '<button type="button" class="chip' + cls + '" data-price="' + escapeHtml(price) + '">' + escapeHtml(price) + '</button>';
    }).join('');

    if (el.desktopFilterBtn) {
      el.desktopFilterBtn.className = 'chip' + (state.onlyDesktop ? ' active-violet' : '');
      el.desktopFilterBtn.setAttribute('aria-pressed', String(state.onlyDesktop));
    }

    if (el.userTagsFilterBlock && el.userTagsChips) {
      const allTags = getAllCustomTags();
      if (state.customTag && !allTags.some(function (t) { return t.tag.toLowerCase() === state.customTag.toLowerCase(); })) {
        state.customTag = '';
      }
      if (allTags.length === 0) {
        el.userTagsFilterBlock.classList.add('hidden');
        el.userTagsChips.innerHTML = '';
      } else {
        el.userTagsFilterBlock.classList.remove('hidden');
        el.userTagsChips.innerHTML = allTags.map(function (entry) {
          const isAct = state.customTag && state.customTag.toLowerCase() === entry.tag.toLowerCase();
          return '<button type="button" class="user-tag-chip' + (isAct ? ' is-active' : '') + '" data-filter-tag="' + escapeHtml(entry.tag) + '">' +
            SVG_TAG + '<span>' + escapeHtml(entry.tag) + '</span><span class="user-tag-count">' + entry.count + '</span></button>';
        }).join('');
      }
    }
  }

  function getFilteredPlatforms() {
    const q = state.search.trim().toLowerCase();
    const activeRec = RECOMMENDATIONS.find(function (r) { return r.id === state.activeRecId; });

    const list = platforms.filter(function (tool) {
      const meta = getUserMeta(tool.id);
      if (state.status === 'owned' && !state.ownedIds.includes(tool.id)) return false;
      if (state.status === 'discover' && state.ownedIds.includes(tool.id)) return false;
      if (state.status === 'favorites' && !state.favoriteIds.includes(tool.id)) return false;
      if (state.status === 'notes' && !meta.note && meta.tags.length === 0) return false;
      if (state.customTag) {
        const targetTag = state.customTag.toLowerCase();
        if (!meta.tags.some(function (t) { return t.toLowerCase() === targetTag; })) return false;
      }
      if (state.category !== 'Todas' && tool.category !== state.category) return false;
      if (state.onlyDesktop && !tool.desktopApp) return false;
      if (state.price !== 'Todos') {
        const tags = Array.isArray(tool.priceTags) ? tool.priceTags : [tool.pricingType];
        if (!tags.includes(state.price)) return false;
      }
      if (activeRec && !activeRec.ids.includes(tool.id)) return false;

      if (q) {
        const haystack = [
          tool.name,
          tool.company,
          tool.model,
          (tool.lineup || []).join(' '),
          tool.subModels || '',
          tool.formats3d || '',
          tool.category,
          tool.summary,
          tool.desktopNote || '',
          (tool.pros || []).join(' '),
          tool.rankBadge || '',
          tool.extraBadge || '',
          tool.pricingType,
          tool.priceText,
          meta.note || '',
          meta.tags.join(' ')
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort(function (a, b) {
      if (state.sort === 'aa-desc') {
        const aVal = typeof a.aaExact === 'number' ? a.aaExact : (typeof a.aaIndex === 'number' ? a.aaIndex : -1);
        const bVal = typeof b.aaExact === 'number' ? b.aaExact : (typeof b.aaIndex === 'number' ? b.aaIndex : -1);
        if (bVal !== aVal) return bVal - aVal;
        if (a.isMultiModel !== b.isMultiModel) return a.isMultiModel ? -1 : 1;
        if (a.rank3d !== null && b.rank3d !== null) return a.rank3d - b.rank3d;
        if (a.rank3d !== null) return -1;
        if (b.rank3d !== null) return 1;
        return a.name.localeCompare(b.name);
      }
      if (state.sort === 'elo-desc') {
        const aVal = typeof a.lmArena === 'number' ? a.lmArena : -1;
        const bVal = typeof b.lmArena === 'number' ? b.lmArena : -1;
        if (bVal !== aVal) return bVal - aVal;
        return a.name.localeCompare(b.name);
      }
      if (state.sort === 'fav-first') {
        const aFav = state.favoriteIds.includes(a.id) ? 1 : 0;
        const bFav = state.favoriteIds.includes(b.id) ? 1 : 0;
        if (bFav !== aFav) return bFav - aFav;
        const aVal = typeof a.aaExact === 'number' ? a.aaExact : -1;
        const bVal = typeof b.aaExact === 'number' ? b.aaExact : -1;
        if (bVal !== aVal) return bVal - aVal;
        return a.name.localeCompare(b.name);
      }
      if (state.sort === 'price-asc') {
        const aP = getEffectivePricing(a);
        const bP = getEffectivePricing(b);
        if (aP && !bP) return -1;
        if (!aP && bP) return 1;
        if (aP && bP && aP.blendedPerM !== bP.blendedPerM) return aP.blendedPerM - bP.blendedPerM;
        const aVal = typeof a.aaExact === 'number' ? a.aaExact : -1;
        const bVal = typeof b.aaExact === 'number' ? b.aaExact : -1;
        if (bVal !== aVal) return bVal - aVal;
        return a.name.localeCompare(b.name);
      }
      if (state.sort === 'owned-first') {
        const aOwned = state.ownedIds.includes(a.id) ? 1 : 0;
        const bOwned = state.ownedIds.includes(b.id) ? 1 : 0;
        if (bOwned !== aOwned) return bOwned - aOwned;
        const aVal = typeof a.aaExact === 'number' ? a.aaExact : -1;
        const bVal = typeof b.aaExact === 'number' ? b.aaExact : -1;
        if (bVal !== aVal) return bVal - aVal;
        return a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });

    return list;
  }

  function renderCards() {
    const list = getFilteredPlatforms();
    const hasFilters = Boolean(
      state.search.trim() ||
      state.category !== 'Todas' ||
      state.status !== 'all' ||
      state.customTag ||
      state.price !== 'Todos' ||
      state.onlyDesktop ||
      state.activeRecId
    );

    el.resultsCounter.textContent = list.length + (list.length === 1 ? ' plataforma' : ' plataformas');
    el.resetFiltersBtn.classList.toggle('hidden', !hasFilters);

    if (list.length === 0) {
      el.cardsGrid.innerHTML = '';
      el.emptyState.classList.remove('hidden');
      return;
    }

    el.emptyState.classList.add('hidden');
    const liveByTool = (state.liveCache && state.liveCache.byToolId) ? state.liveCache.byToolId : {};

    el.cardsGrid.innerHTML = list.map(function (tool) {
      const isOwned = state.ownedIds.includes(tool.id);
      const isFav = state.favoriteIds.includes(tool.id);
      const meta = getUserMeta(tool.id);
      const hasMeta = Boolean(meta.note || meta.tags.length > 0);
      const isCompared = state.compareIds.includes(tool.id);
      const catStyles = CAT_CLASS_MAP[tool.category] || { card: 'cat-asistentes', badge: 'badge-cat-asistentes', accent: 'cyan' };
      const accessCls = ACCESS_CLASS_MAP[tool.pricingType] || 'badge-access-freemium';
      const liveInfo = liveByTool[tool.id];

      let primaryBadge = '';
      if (tool.rank !== null) {
        primaryBadge = '<span class="badge ' + getRankBadgeClass(tool.rank) + '">' + escapeHtml(tool.rankBadge || (getMedalLabel(tool.rank) + ' LLM')) + '</span>';
      } else if (tool.rank3d !== null) {
        primaryBadge = '<span class="badge badge-rank-3d">' + escapeHtml(tool.rankBadge || (getMedalLabel(tool.rank3d) + ' 3D')) + '</span>';
      } else if (tool.isMultiModel) {
        primaryBadge = '<span class="badge badge-multi">Multi-modelo</span>';
      } else if (tool.rankBadge) {
        primaryBadge = '<span class="badge ' + catStyles.badge + '">' + escapeHtml(tool.rankBadge) + '</span>';
      }

      const availModels = getAvailableModels(tool);
      const activeModels = availModels.filter(function (m) { return m.isActive !== false; });
      const legacyModels = availModels.filter(function (m) { return m.isActive === false; });
      const topPublicModel = activeModels[0] || availModels[0] || null;
      const previewName = state.cardPreviewModel[tool.id] || (topPublicModel ? topPublicModel.name : '');
      const selectedPreview = availModels.find(function (m) { return m.name === previewName; }) || topPublicModel;
      const activeModel = selectedPreview || topPublicModel;
      const isNonTopPreview = Boolean(activeModel && topPublicModel && activeModel.name !== topPublicModel.name);
      const isLegacyPreview = Boolean(activeModel && activeModel.isActive === false);

      function formatAaOption(m) {
        if (typeof m.aaIndex !== 'number') return '';
        return m.aaEstimated ? (' · ~' + m.aaIndex + ' pts est.') : (' · ' + m.aaIndex + ' pts');
      }

      let metricsHtml = '';
      if (typeof tool.aaIndex === 'number') {
        const shownAa = (activeModel && typeof activeModel.aaIndex === 'number') ? activeModel.aaIndex : tool.aaIndex;
        const shownEst = Boolean(activeModel && activeModel.aaEstimated);
        const shownAaLabel = shownEst ? ('~' + shownAa + ' pts est.') : (shownAa + ' pts');
        const shownDate = (activeModel && activeModel.releaseDate) || tool.releaseDate || tool.aaDetail;
        const shownCtx = (activeModel && activeModel.contextText) || tool.contextText || (tool.lmArena ? String(tool.lmArena) : 'N/A');
        metricsHtml =
          '<div class="metrics-box">' +
            '<div class="metric-cell"><div class="metric-label">AA Index / Fecha</div><div class="metric-val cyan">' + escapeHtml(shownAaLabel) + ' <span style="font-size:0.71rem;color:#94a3b8;font-weight:600;">(' + escapeHtml(shownDate) + ')</span></div></div>' +
            '<div class="metric-cell"><div class="metric-label">' + (isNonTopPreview ? 'Contexto / Nivel' : 'Contexto / Elo') + '</div><div class="metric-val">' + escapeHtml(isNonTopPreview && activeModel && activeModel.tier ? (shownCtx + ' · ' + activeModel.tier) : shownCtx) + '</div></div>' +
          '</div>';
      } else {
        metricsHtml =
          '<div class="metrics-box">' +
            '<div class="metric-cell"><div class="metric-label">Especialidad</div><div class="metric-val ' + catStyles.accent + '" style="font-size:0.78rem;">' + escapeHtml(tool.aaDetail || tool.category) + '</div></div>' +
            '<div class="metric-cell"><div class="metric-label">' + (tool.formats3d ? 'Formatos 3D' : 'Precio') + '</div><div class="metric-val" style="font-size:0.78rem;">' + escapeHtml(tool.formats3d || tool.priceText) + '</div></div>' +
          '</div>';
      }

      const userTagsHtml = meta.tags.length > 0
        ? '<div class="card-user-tags">' + meta.tags.map(function (tag) {
            const act = state.customTag && state.customTag.toLowerCase() === tag.toLowerCase();
            return '<button type="button" class="user-tag-chip' + (act ? ' is-active' : '') + '" data-filter-tag="' + escapeHtml(tag) + '">' + SVG_TAG + '<span>' + escapeHtml(tag) + '</span></button>';
          }).join('') + '</div>'
        : '';

      const userNoteHtml = meta.note
        ? '<div class="card-user-note" title="' + escapeHtml(meta.note) + '">' + SVG_NOTE + '<span>' + escapeHtml(meta.note) + '</span></div>'
        : '';

      const effPricing = getEffectivePricing(tool);
      const cardInPrice = (activeModel && typeof activeModel.inputPerM === 'number')
        ? activeModel.inputPerM
        : (effPricing ? effPricing.inputPerM : null);
      const cardOutPrice = (activeModel && typeof activeModel.outputPerM === 'number')
        ? activeModel.outputPerM
        : (effPricing ? effPricing.outputPerM : null);
      const apiPriceBadgeHtml = (typeof cardInPrice === 'number' && typeof cardOutPrice === 'number')
        ? '<span class="badge badge-api-price" title="Costo API por 1M de tokens (entrada / salida)">' +
            escapeHtml(formatUsdPerM(cardInPrice) + ' / ' + formatUsdPerM(cardOutPrice) + ' · 1M') +
          '</span>'
        : '';

      function renderOptionItem(m, suffixTag) {
        const priceTag = (typeof m.inputPerM === 'number' && typeof m.outputPerM === 'number')
          ? ' · ' + formatUsdPerM(m.inputPerM) + '/' + formatUsdPerM(m.outputPerM)
          : '';
        const selAttr = activeModel && m.name === activeModel.name ? ' selected' : '';
        return '<option value="' + escapeHtml(m.name) + '"' + selAttr + '>' + escapeHtml(m.name + suffixTag + formatAaOption(m) + priceTag) + '</option>';
      }

      const topAaNote = topPublicModel && typeof topPublicModel.aaIndex === 'number'
        ? ' (' + (topPublicModel.aaEstimated ? '~' : '') + topPublicModel.aaIndex + ' pts)'
        : '';

      const modelPickerHtml = availModels.length > 0
        ? '<div class="card-model-picker">' +
            '<div class="card-model-picker-head">' +
              SVG_LAYERS +
              '<span>Disponibles (' + activeModels.length + ')' +
                (legacyModels.length > 0 ? ' <span class="card-legacy-count">· ' + legacyModels.length + ' retirados</span>' : '') +
              '</span>' +
            '</div>' +
            '<select class="card-model-select" data-card-model-select="' + escapeHtml(tool.id) + '" aria-label="Modelos públicos de ' + escapeHtml(tool.name) + '">' +
              (activeModels.length > 0
                ? '<optgroup label="Disponibles (' + activeModels.length + ')">' +
                    activeModels.map(function (m, idx) { return renderOptionItem(m, idx === 0 ? ' [Top público]' : ''); }).join('') +
                  '</optgroup>'
                : '') +
              (legacyModels.length > 0
                ? '<optgroup label="Ya no disponibles / Retirados (' + legacyModels.length + ')">' +
                    legacyModels.map(function (m) { return renderOptionItem(m, ' [No disponible]'); }).join('') +
                  '</optgroup>'
                : '') +
            '</select>' +
            (isNonTopPreview
              ? '<div class="card-model-preview">' +
                  '<div class="card-model-preview-row">' +
                    '<span class="card-model-cmp-note">Comparación oficial: ' + escapeHtml(topPublicModel.name + topAaNote) + '</span>' +
                    '<button type="button" class="btn-reset-top-model" data-reset-card-model="' + escapeHtml(tool.id) + '">Volver al Top</button>' +
                  '</div>' +
                '</div>'
              : '') +
          '</div>'
        : '';

      const cardModelSubtitle = activeModel ? activeModel.name : tool.model;
      const previewStatusBadge = isLegacyPreview
        ? ' <span class="card-preview-badge is-legacy">Ya no disponible</span>'
        : (isNonTopPreview ? ' <span class="card-preview-badge">Vista previa</span>' : '');

      return (
        '<article class="ai-card ' + catStyles.card + (isOwned ? ' is-owned' : '') + (isFav ? ' is-favorite' : '') + (state.activeRecId ? ' is-highlighted' : '') + '" data-card-id="' + escapeHtml(tool.id) + '">' +
          '<div>' +
            '<div class="card-head">' +
              getLogoHtml(tool, '') +
              '<div class="card-title-block">' +
                '<div class="card-name-row">' +
                  '<h3 class="card-name">' + escapeHtml(tool.name) + '</h3>' +
                  primaryBadge +
                '</div>' +
                '<div class="card-company">' + escapeHtml(tool.company) + ' · <strong style="color:#e2e8f0;">' + escapeHtml(cardModelSubtitle) + '</strong>' + previewStatusBadge + '</div>' +
              '</div>' +
              '<button type="button" class="btn-fav-star' + (isFav ? ' is-fav' : '') + '" data-toggle-fav="' + escapeHtml(tool.id) + '" aria-pressed="' + String(isFav) + '" title="' + (isFav ? 'Quitar de favoritos' : 'Añadir a favoritos') + '" aria-label="' + (isFav ? 'Quitar de favoritos' : 'Añadir a favoritos') + '">' +
                (isFav ? SVG_STAR_FILLED : SVG_STAR_OUTLINE) +
              '</button>' +
            '</div>' +

            '<div class="card-badges-row">' +
              '<span class="badge ' + catStyles.badge + '">' + escapeHtml(tool.category) + '</span>' +
              '<span class="badge ' + accessCls + '">' + escapeHtml(tool.pricingType) + '</span>' +
              apiPriceBadgeHtml +
              (tool.desktopApp ? '<span class="badge badge-desktop">💻 App Escritorio</span>' : '') +
              (tool.extraBadge ? '<span class="badge badge-special">' + escapeHtml(tool.extraBadge) + '</span>' : '') +
              ((tool.liveSynced || liveInfo) ? '<span class="badge badge-live-tag">🟢 Auto-Sync</span>' : '') +
            '</div>' +

            '<p class="card-desc">' + escapeHtml(tool.summary) + '</p>' +
            modelPickerHtml +
            metricsHtml +
            userTagsHtml +
            userNoteHtml +
          '</div>' +

          '<div class="card-actions has-notes-btn">' +
            '<button type="button" class="btn-card' + (isOwned ? ' owned-active' : '') + '" data-toggle-owned="' + escapeHtml(tool.id) + '">' +
              (isOwned ? 'Ya la tengo ✓' : 'Marcar') +
            '</button>' +
            '<button type="button" class="btn-card' + (isCompared ? ' compare-active' : '') + '" data-toggle-compare="' + escapeHtml(tool.id) + '">' +
              (isCompared ? '✓ Comparando' : '+ Comparar') +
            '</button>' +
            '<button type="button" class="btn-card btn-card-icon' + (hasMeta ? ' has-meta' : '') + '" data-open-notes="' + escapeHtml(tool.id) + '" title="Notas y etiquetas personales" aria-label="Notas y etiquetas personales">' +
              SVG_NOTE +
            '</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    attachFaviconFallbacks(el.cardsGrid);
  }

  // =========================================================================
  // 7. SUBSECCIÓN INDEPENDIENTE: HERRAMIENTAS POTENCIADAS POR IA + WORKFLOWS
  // =========================================================================
  function setActiveTab(tabId, opts) {
    const nextTab = VALID_TABS.indexOf(tabId) !== -1 ? tabId : 'catalog';
    state.activeTab = nextTab;
    if (!(opts && opts.skipPersist)) {
      saveActiveTab(nextTab);
    }
    if (!(opts && opts.keepHash)) {
      clearUrlHash();
    }

    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-view-panel]').forEach(function (panel) {
        panel.classList.toggle('hidden', panel.dataset.viewPanel !== nextTab);
      });
      document.querySelectorAll('[data-view-tab]').forEach(function (btn) {
        const isAct = btn.dataset.viewTab === nextTab;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-selected', String(isAct));
      });
    }

    if (!(opts && opts.preserveScroll) && typeof window.scrollTo === 'function') {
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { window.scrollTo(0, 0); }
    }

    try {
      window.dispatchEvent(new CustomEvent('iatlas:tabchange', { detail: { tab: nextTab } }));
    } catch (_) {}
    return nextTab;
  }

  function addOwnedIds(ids) {
    if (!Array.isArray(ids) || !ids.length) return 0;
    const validSet = new Set(platforms.map(function (t) { return t.id; }));
    let added = 0;
    ids.forEach(function (rawId) {
      const id = rawId === 'mistral' ? 'lechat' : rawId;
      if (validSet.has(id) && !state.ownedIds.includes(id)) {
        state.ownedIds.push(id);
        added += 1;
      }
    });
    if (added > 0) {
      safeWriteJson(OWNED_KEY, state.ownedIds);
      renderAll();
      triggerIAtlasCloudAutoSave();
    }
    return added;
  }

  function jumpToToolCard(toolId) {
    if (el.detailModal) el.detailModal.classList.add('hidden');
    setActiveTab('tools', { preserveScroll: true });
    state.toolCategory = 'all';
    renderToolsSubsection();
    const target = document.getElementById(toolId);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function renderToolsSubsection() {
    if (!el.toolsGrid) return;

    if (el.toolsCategoryChips) {
      el.toolsCategoryChips.innerHTML = TOOL_CATEGORIES.map(function (tc) {
        const cls = state.toolCategory === tc.id ? ' active-amber' : '';
        return '<button type="button" class="chip' + cls + '" data-tool-cat="' + escapeHtml(tc.id) + '">' + tc.icon + ' ' + escapeHtml(tc.label) + '</button>';
      }).join('');
    }

    const list = state.toolCategory === 'all'
      ? AI_TOOLS
      : AI_TOOLS.filter(function (t) { return t.category === state.toolCategory; });

    el.toolsGrid.innerHTML = list.map(function (tool) {
      const chipsHtml = (tool.aiLinks || []).map(function (aiId) {
        const ai = platforms.find(function (p) { return p.id === aiId; });
        if (!ai) return '';
        return (
          '<button type="button" class="tool-ai-chip" data-open-detail="' + escapeHtml(ai.id) + '" title="Abrir ficha de ' + escapeHtml(ai.name) + ' (' + escapeHtml(ai.model) + ')">' +
            escapeHtml(ai.name) +
          '</button>'
        );
      }).join('');

      return (
        '<article class="tool-card" id="' + escapeHtml(tool.id) + '">' +
          '<div style="display:flex;flex-direction:column;gap:10px;">' +
            '<div class="tool-card-top">' +
              '<div class="tool-id-row">' +
                '<div class="tool-emoji-box">' + escapeHtml(tool.emoji || '🧰') + '</div>' +
                '<div style="min-width:0;">' +
                  '<h3 class="card-name" style="font-size:0.98rem;">' + escapeHtml(tool.name) + '</h3>' +
                  '<div class="card-company">' + escapeHtml(tool.category) + '</div>' +
                '</div>' +
              '</div>' +
              '<span class="tool-type-pill">' + escapeHtml(tool.typeLabel) + '</span>' +
            '</div>' +

            '<p class="card-desc" style="margin-top:0;">' + escapeHtml(tool.desc) + '</p>' +

            '<div class="tool-conn-box"><strong>🔌 Conexión:</strong> ' + escapeHtml(tool.connection) + '</div>' +

            '<div>' +
              '<span class="filter-label" style="margin-bottom:5px;">IAs compatibles (clic para abrir ficha):</span>' +
              '<div class="tool-ai-links">' + chipsHtml + '</div>' +
            '</div>' +
          '</div>' +

          '<a href="' + escapeHtml(tool.url) + '" target="_blank" rel="noopener noreferrer" class="btn-tool-visit">Abrir sitio oficial ↗</a>' +
        '</article>'
      );
    }).join('');

    if (el.workflowsGrid) {
      el.workflowsGrid.innerHTML = WORKFLOWS.map(function (wf) {
        const stepsHtml = wf.steps.map(function (step, idx) {
          let label = step.role || '';
          let attrs = '';
          let cls = 'wf-pill';
          if (step.refType === 'ai') {
            const ai = platforms.find(function (p) { return p.id === step.refId; });
            if (ai) {
              label = ai.name + ' (' + ai.model + ')';
              attrs = 'data-open-detail="' + escapeHtml(ai.id) + '"';
            }
          } else {
            const tool = AI_TOOLS.find(function (t) { return t.id === step.refId; });
            cls += ' is-tool';
            if (tool) {
              label = tool.emoji + ' ' + tool.name;
              attrs = 'data-jump-tool="' + escapeHtml(tool.id) + '"';
            }
          }
          return '<button type="button" class="' + cls + '" ' + attrs + '>' + escapeHtml(label) + '</button>' +
            (idx < wf.steps.length - 1 ? '<span class="wf-arrow">→</span>' : '');
        }).join('');

        return (
          '<article class="workflow-card">' +
            '<div>' +
              '<h4 style="font-size:0.9rem;font-weight:800;color:#ffffff;">' + escapeHtml(wf.title) + '</h4>' +
              '<p style="font-size:0.77rem;color:var(--text-muted);margin-top:2px;">' + escapeHtml(wf.desc) + '</p>' +
            '</div>' +
            '<div class="workflow-steps">' + stepsHtml + '</div>' +
            '<div style="display:flex;justify-content:flex-end;margin-top:4px;">' +
              '<button type="button" class="btn-secondary calc-est-btn" data-open-wf-in-stacks="' + escapeHtml(wf.id) + '">Personalizar en Stacks</button>' +
            '</div>' +
          '</article>'
        );
      }).join('');
    }
  }

  function renderCompareBar() {
    if (state.compareIds.length === 0) {
      el.compareBar.classList.add('hidden');
      return;
    }
    el.compareBar.classList.remove('hidden');

    el.compareChips.innerHTML = state.compareIds.map(function (id) {
      const tool = platforms.find(function (t) { return t.id === id; });
      if (!tool) return '';
      return (
        '<span class="compare-chip">' +
          escapeHtml(tool.name) +
          ' <button type="button" data-toggle-compare="' + escapeHtml(tool.id) + '" aria-label="Quitar">✕</button>' +
        '</span>'
      );
    }).join('');

    el.compareOpenBtn.textContent = 'Comparar (' + state.compareIds.length + '/3)';
  }

  // =========================================================================
  // 8. MODALES (FICHA DETALLADA, COMPARADOR Y FUENTES / JSON)
  // =========================================================================
  function refreshDetailUserMeta(toolId) {
    const tagsListEl = document.getElementById('detail-tags-list');
    const suggestEl = document.getElementById('detail-tags-suggestions');
    const noteCountEl = document.getElementById('detail-note-count');
    const noteInputEl = document.getElementById('detail-note-input');
    const favFooterBtn = document.getElementById('detail-fav-footer-btn');
    const meta = getUserMeta(toolId);

    if (tagsListEl) {
      if (meta.tags.length === 0) {
        tagsListEl.innerHTML = '<span style="font-size:0.73rem;color:#94a3b8;">Aún sin etiquetas propias.</span>';
      } else {
        tagsListEl.innerHTML = meta.tags.map(function (tag) {
          return '<span class="user-tag-removable">' +
            '<span>' + escapeHtml(tag) + '</span>' +
            '<button type="button" class="user-tag-remove-btn" data-detail-remove-tag="' + escapeHtml(tag) + '" aria-label="Quitar etiqueta ' + escapeHtml(tag) + '">' + SVG_CLOSE_SM + '</button>' +
          '</span>';
        }).join('');
      }
    }

    if (suggestEl) {
      const currentLow = new Set(meta.tags.map(function (t) { return t.toLowerCase(); }));
      const combined = [];
      const seen = new Set();
      getAllCustomTags().map(function (e) { return e.tag; }).concat(PRESET_USER_TAGS).forEach(function (tag) {
        const low = tag.toLowerCase();
        if (!currentLow.has(low) && !seen.has(low) && combined.length < 8) {
          seen.add(low);
          combined.push(tag);
        }
      });
      if (combined.length === 0) {
        suggestEl.innerHTML = '';
      } else {
        suggestEl.innerHTML = '<span style="font-size:0.67rem;color:#94a3b8;font-weight:700;">Sugerencias:</span>' +
          combined.map(function (tag) {
            return '<button type="button" class="tag-suggest-btn" data-detail-add-suggest="' + escapeHtml(tag) + '">+ ' + escapeHtml(tag) + '</button>';
          }).join('');
      }
    }

    if (noteCountEl && noteInputEl) {
      noteCountEl.textContent = noteInputEl.value.length + ' / 600';
    }

    if (favFooterBtn) {
      const isFavNow = state.favoriteIds.includes(toolId);
      favFooterBtn.className = 'btn-card' + (isFavNow ? ' fav-active' : '');
      favFooterBtn.innerHTML = (isFavNow ? SVG_STAR_FILLED + '<span>Favorita</span>' : SVG_STAR_OUTLINE + '<span>Favorita</span>');
      favFooterBtn.setAttribute('aria-pressed', String(isFavNow));
    }
  }

  function openDetailModal(toolId, opts) {
    const tool = platforms.find(function (t) { return t.id === toolId; });
    if (!tool) return;

    const isOwned = state.ownedIds.includes(tool.id);
    const isFav = state.favoriteIds.includes(tool.id);
    const isCompared = state.compareIds.includes(tool.id);
    const meta = getUserMeta(tool.id);
    const catStyles = CAT_CLASS_MAP[tool.category] || { badge: 'badge-cat-asistentes', accent: 'cyan' };
    const accessCls = ACCESS_CLASS_MAP[tool.pricingType] || 'badge-access-freemium';
    const liveInfo = (state.liveCache && state.liveCache.byToolId) ? state.liveCache.byToolId[tool.id] : null;
    const compatTools = AI_TOOLS.filter(function (t) { return Array.isArray(t.aiLinks) && t.aiLinks.indexOf(tool.id) !== -1; });

    const availForDetail = getAvailableModels(tool);
    const activeForDetail = availForDetail.filter(function (m) { return m.isActive !== false; });
    const legacyForDetail = availForDetail.filter(function (m) { return m.isActive === false; });
    const initialInspName = state.cardPreviewModel[tool.id] || (activeForDetail[0] && activeForDetail[0].name) || (availForDetail[0] && availForDetail[0].name) || tool.model;
    const inspectedModel = availForDetail.find(function (m) { return m.name === initialInspName; }) || activeForDetail[0] || availForDetail[0] || null;
    const openLegacyByDefault = Boolean(inspectedModel && inspectedModel.isActive === false);
    const effPricingDetail = getEffectivePricing(tool);

    const initAaVal = (inspectedModel && typeof inspectedModel.aaIndex === 'number')
      ? ((inspectedModel.aaEstimated ? '~' : '') + inspectedModel.aaIndex + ' pts' + (inspectedModel.aaEstimated ? ' est.' : ''))
      : (typeof tool.aaIndex === 'number' ? (tool.aaIndex + ' pts (' + (tool.aaDetail || (tool.aaExact + '%')) + ')') : '');
    const initCtxVal = ((tool.lmArena && inspectedModel && inspectedModel.isTopPublic) ? tool.lmArena + ' · ' : '') +
      ((inspectedModel && inspectedModel.contextText) || tool.contextText || '');
    const initInP = (inspectedModel && typeof inspectedModel.inputPerM === 'number') ? inspectedModel.inputPerM : (effPricingDetail ? effPricingDetail.inputPerM : null);
    const initOutP = (inspectedModel && typeof inspectedModel.outputPerM === 'number') ? inspectedModel.outputPerM : (effPricingDetail ? effPricingDetail.outputPerM : null);
    const initCacheP = (inspectedModel && typeof inspectedModel.cachedInputPerM === 'number') ? inspectedModel.cachedInputPerM : (effPricingDetail ? effPricingDetail.cachedInputPerM : null);
    const initMixP = (typeof initInP === 'number' && typeof initOutP === 'number') ? Number((initInP * 0.75 + initOutP * 0.25).toFixed(4)) : null;

    function renderDetailModelRow(m, isLegacyRow) {
      const hasPrice = typeof m.inputPerM === 'number' && typeof m.outputPerM === 'number';
      const hasAa = typeof m.aaIndex === 'number';
      const isInsp = Boolean(inspectedModel && m.name === inspectedModel.name);
      const aaPct = hasAa ? Math.min(100, Math.max(8, Math.round((m.aaIndex / 70) * 100))) : 0;
      const metaParts = [];
      if (m.contextText) metaParts.push(m.contextText);
      if (m.releaseDate) metaParts.push(m.releaseDate);
      if (hasPrice) metaParts.push(formatUsdPerM(m.inputPerM) + ' / ' + formatUsdPerM(m.outputPerM) + ' · 1M');
      return (
        '<div class="detail-model-row' + (m.isTopPublic ? ' is-top' : '') + (isLegacyRow ? ' is-legacy' : '') + (isInsp ? ' is-inspecting' : '') + '" data-detail-inspect-model="' + escapeHtml(m.name) + '">' +
          '<div class="detail-model-info">' +
            '<div class="detail-model-title">' +
              '<strong>' + escapeHtml(m.name) + '</strong>' +
              (m.isTopPublic ? '<span class="badge-top-public">Top público</span>' : '') +
              (isLegacyRow ? '<span class="badge-legacy-model">No disponible</span>' : '') +
              '<span class="pricing-tier-pill">' + escapeHtml(m.tier || 'Disponible') + '</span>' +
              (hasAa ? '<span class="badge-model-aa' + (m.aaEstimated ? ' is-est' : '') + '">' + escapeHtml((m.aaEstimated ? '~' : '') + m.aaIndex + ' pts' + (m.aaEstimated ? ' est.' : '')) + '</span>' : '') +
            '</div>' +
            (metaParts.length ? '<div class="detail-model-meta">' + escapeHtml(metaParts.join(' · ')) + '</div>' : '') +
            (hasAa ? '<div class="detail-model-aa-track"><div class="detail-model-aa-fill" style="width:' + aaPct + '%;"></div></div>' : '') +
          '</div>' +
          (hasPrice
            ? '<button type="button" class="btn-secondary detail-model-calc-btn" data-calc-platform="' + escapeHtml(tool.id) + '" data-calc-model="' + escapeHtml(m.name) + '">Calcular</button>'
            : '') +
        '</div>'
      );
    }

    el.detailModalContent.innerHTML =
      '<div class="modal-header">' +
        '<div class="card-head">' +
          getLogoHtml(tool, 'lg') +
          '<div>' +
            '<div class="card-name-row">' +
              '<h2 class="modal-title">' + escapeHtml(tool.name) + '</h2>' +
              (tool.rank !== null ? '<span class="badge ' + getRankBadgeClass(tool.rank) + '">' + escapeHtml(tool.rankBadge || (getMedalLabel(tool.rank) + ' LLM')) + '</span>' : '') +
              (tool.rank3d !== null ? '<span class="badge badge-rank-3d">' + escapeHtml(tool.rankBadge || (getMedalLabel(tool.rank3d) + ' 3D')) + '</span>' : '') +
              (tool.isMultiModel ? '<span class="badge badge-multi">Multi-modelo</span>' : '') +
            '</div>' +
            '<p class="brand-subtitle">' + escapeHtml(tool.company) + ' · Modelo: <strong id="detail-active-model-name" style="color:#fff;">' + escapeHtml((inspectedModel && inspectedModel.name) || tool.model) + '</strong>' +
              '<span id="detail-active-status-pill">' +
                (inspectedModel && inspectedModel.isActive === false ? ' <span class="card-preview-badge is-legacy">Ya no disponible</span>' : '') +
              '</span>' +
            '</p>' +
            '<div class="card-badges-row">' +
              '<span class="badge ' + catStyles.badge + '">' + escapeHtml(tool.category) + '</span>' +
              '<span class="badge ' + accessCls + '">' + escapeHtml(tool.pricingType) + '</span>' +
              '<span class="badge badge-rank">📅 ' + escapeHtml(tool.releaseDate) + '</span>' +
              (tool.desktopApp ? '<span class="badge badge-desktop">💻 App Escritorio</span>' : '') +
              (tool.extraBadge ? '<span class="badge badge-special">' + escapeHtml(tool.extraBadge) + '</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="modal-close" data-close-detail="1" aria-label="Cerrar">✕</button>' +
      '</div>' +

      '<div class="modal-body">' +
        '<p style="font-size:0.89rem;color:#e2e8f0;">' + escapeHtml(tool.summary) + '</p>' +

        (tool.subModels
          ? '<div class="note-box"><h4>Modelos y capacidades clave</h4><p style="font-size:0.82rem;color:var(--text-secondary);">' + escapeHtml(tool.subModels) + '</p></div>'
          : ''
        ) +

        '<div class="note-box"><strong>💻 Disponibilidad:</strong> ' + (tool.desktopApp ? 'App de escritorio — ' : '') + escapeHtml(tool.desktopNote || 'Web') + '</div>' +

        (tool.formats3d
          ? '<div class="formats-3d-box"><strong>🧊 Formatos 3D compatibles:</strong> ' + escapeHtml(tool.formats3d) + '</div>'
          : ''
        ) +

        (liveInfo
          ? '<div class="live-api-box">' +
              '<strong>🟢 Telemetría en vivo · OpenRouter API:</strong> último modelo detectado: <strong>' + escapeHtml(liveInfo.modelName) + '</strong> (<code>' + escapeHtml(liveInfo.modelId) + '</code>) · Contexto: <strong>' + escapeHtml(formatContextLength(liveInfo.contextLength)) + '</strong>' +
              (liveInfo.pricingText ? ' · Precio API: <strong>' + escapeHtml(liveInfo.pricingText) + '</strong>' : '') +
              ' · Detectado: ' + escapeHtml(formatEpochDate(liveInfo.created)) +
            '</div>'
          : ''
        ) +

        '<div class="metrics-box">' +
          (typeof tool.aaIndex === 'number'
            ? '<div class="metric-cell"><div class="metric-label">AA Index</div><div id="detail-aa-metric" class="metric-val cyan">' + escapeHtml(initAaVal) + '</div></div>' +
              '<div class="metric-cell"><div class="metric-label">LMArena Elo / Contexto</div><div id="detail-ctx-metric" class="metric-val">' + escapeHtml(initCtxVal) + '</div></div>'
            : '<div class="metric-cell"><div class="metric-label">Destacado</div><div class="metric-val ' + catStyles.accent + '" style="font-size:0.82rem;">' + escapeHtml(tool.lmArenaNote || tool.rankBadge || tool.category) + '</div></div>' +
              '<div class="metric-cell"><div class="metric-label">Referencia</div><div class="metric-val" style="font-size:0.82rem;">' + escapeHtml(tool.releaseDate) + '</div></div>'
          ) +
        '</div>' +

        '<div class="note-box"><strong>Precio / Acceso:</strong> ' + escapeHtml(tool.pricingType) + ' — ' + escapeHtml(tool.priceText) + '</div>' +

        (availForDetail.length > 0
          ? '<div id="detail-models-box" class="detail-models-box">' +
              '<div class="detail-models-head">' +
                '<h4>' + SVG_LAYERS + '<span>Disponibles (' + activeForDetail.length + ')</span></h4>' +
                '<span class="detail-policy-pill">Clic en un modelo para ver su AA Index y precio</span>' +
              '</div>' +
              '<p class="detail-models-note">Solo modelos públicos elegibles hoy entran al podio y comparador. Se excluyen modelos internos/empresariales (ej. Model 7, GPT-6.2 Cyber, GPT Ada, Claude Mythos).</p>' +
              '<div class="detail-models-list">' +
                activeForDetail.map(function (m) { return renderDetailModelRow(m, false); }).join('') +
              '</div>' +
              (legacyForDetail.length > 0
                ? '<div class="detail-legacy-wrap">' +
                    '<button type="button" id="detail-legacy-toggle" class="detail-legacy-toggle" aria-expanded="' + String(openLegacyByDefault) + '">' +
                      '<span class="detail-legacy-toggle-left">' + SVG_CLOCK + '<span>Ya no disponibles / Retirados (' + legacyForDetail.length + ')</span></span>' +
                      '<span id="detail-legacy-caret">' + (openLegacyByDefault ? 'Ocultar' : 'Mostrar') + '</span>' +
                    '</button>' +
                    '<div id="detail-legacy-list" class="detail-models-list' + (openLegacyByDefault ? '' : ' hidden') + '">' +
                      legacyForDetail.map(function (m) { return renderDetailModelRow(m, true); }).join('') +
                    '</div>' +
                  '</div>'
                : '') +
            '</div>'
          : '') +

        (effPricingDetail
          ? '<div class="api-price-detail-box">' +
              '<div class="api-price-detail-head">' +
                '<h4>' + SVG_DOLLAR + '<span>Costos API por 1M de tokens</span></h4>' +
                '<span class="badge ' + (effPricingDetail.isLive ? 'badge-live-tag' : 'badge-rank') + '">' + escapeHtml(effPricingDetail.sourceLabel) + '</span>' +
              '</div>' +
              '<div class="api-price-grid">' +
                '<div class="metric-cell"><div class="metric-label">Entrada / 1M</div><div id="detail-api-in" class="metric-val emerald">' + escapeHtml(typeof initInP === 'number' ? formatUsdPerM(initInP) : 'N/D') + '</div></div>' +
                '<div class="metric-cell"><div class="metric-label">Salida / 1M</div><div id="detail-api-out" class="metric-val cyan">' + escapeHtml(typeof initOutP === 'number' ? formatUsdPerM(initOutP) : 'N/D') + '</div></div>' +
                '<div class="metric-cell"><div class="metric-label">Caché / 1M</div><div id="detail-api-cache" class="metric-val">' + escapeHtml(typeof initCacheP === 'number' ? formatUsdPerM(initCacheP) : 'N/D') + '</div></div>' +
                '<div class="metric-cell"><div class="metric-label">Mix 3:1</div><div id="detail-api-mix" class="metric-val amber">' + escapeHtml(typeof initMixP === 'number' ? formatUsdPerM(initMixP) : 'N/D') + '</div></div>' +
              '</div>' +
              '<div class="api-price-detail-foot">' +
                '<span style="font-size:0.74rem;color:var(--text-muted);">Estima tu gasto mensual con caché y tipo de cambio.</span>' +
                '<button type="button" id="detail-calc-active-btn" class="btn-secondary" data-calc-platform="' + escapeHtml(tool.id) + '" data-calc-model="' + escapeHtml((inspectedModel && inspectedModel.name) || '') + '">' + SVG_CALC + '<span>Calcular costo</span></button>' +
              '</div>' +
            '</div>'
          : '') +

        (compatTools.length
          ? '<div class="note-box"><h4>🧰 Herramientas compatibles con ' + escapeHtml(tool.name) + '</h4>' +
              '<div class="tool-ai-links" style="margin-top:6px;">' +
                compatTools.map(function (ct) {
                  return '<button type="button" class="wf-pill is-tool" data-jump-tool="' + escapeHtml(ct.id) + '">' + escapeHtml(ct.emoji + ' ' + ct.name) + '</button>';
                }).join('') +
              '</div></div>'
          : ''
        ) +

        '<div id="detail-user-meta-box" class="user-meta-box">' +
          '<div class="user-meta-head">' +
            '<h4>' + SVG_NOTE + '<span>Notas personales y etiquetas propias</span></h4>' +
            '<span id="detail-note-status" class="note-saved-pill" style="font-size:0.7rem;"></span>' +
          '</div>' +
          '<div id="detail-tags-list" class="user-meta-tags-list"></div>' +
          '<div class="tag-input-row">' +
            '<input id="detail-tag-input" type="text" maxlength="28" class="field-input" placeholder="Añadir etiqueta (Enter o coma, ej. Trabajo, Código)..." autocomplete="off" />' +
            '<button type="button" id="detail-tag-add-btn" class="btn-secondary" style="white-space:nowrap;">Añadir</button>' +
          '</div>' +
          '<div id="detail-tags-suggestions" class="tag-suggest-row"></div>' +
          '<textarea id="detail-note-input" maxlength="600" rows="3" class="note-textarea" placeholder="Escribe tus notas privadas sobre ' + escapeHtml(tool.name) + ' (ej. mejores prompts, precios, límites, para qué la usas)...">' + escapeHtml(meta.note) + '</textarea>' +
          '<div class="note-actions-row">' +
            '<span id="detail-note-count" class="note-meta-info">' + meta.note.length + ' / 600</span>' +
            '<div style="display:flex;gap:8px;align-items:center;">' +
              '<button type="button" id="detail-note-clear-btn" class="btn-ghost" style="padding:7px 11px;font-size:0.74rem;">Limpiar</button>' +
              '<button type="button" id="detail-note-save-btn" class="btn-primary" style="padding:7px 13px;font-size:0.76rem;">Guardar nota</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="detail-grid">' +
          '<div class="list-box"><h4 class="pros-title">✓ Puntos fuertes</h4><ul>' +
            tool.pros.map(function (p) { return '<li>' + escapeHtml(p) + '</li>'; }).join('') +
          '</ul></div>' +
          '<div class="list-box"><h4 class="cons-title">✕ A considerar</h4><ul>' +
            tool.cons.map(function (c) { return '<li>' + escapeHtml(c) + '</li>'; }).join('') +
          '</ul></div>' +
        '</div>' +

        '<div class="modal-footer">' +
          '<div class="modal-footer-left">' +
            '<button type="button" id="detail-fav-footer-btn" class="btn-card' + (isFav ? ' fav-active' : '') + '" data-toggle-fav="' + escapeHtml(tool.id) + '" aria-pressed="' + String(isFav) + '">' +
              (isFav ? SVG_STAR_FILLED + '<span>Favorita</span>' : SVG_STAR_OUTLINE + '<span>Favorita</span>') +
            '</button>' +
            '<button type="button" class="btn-card' + (isOwned ? ' owned-active' : '') + '" data-toggle-owned="' + escapeHtml(tool.id) + '" data-refresh-detail="' + escapeHtml(tool.id) + '">' +
              (isOwned ? 'Ya la tengo ✓' : 'Marcar') +
            '</button>' +
            '<button type="button" class="btn-card' + (isCompared ? ' compare-active' : '') + '" data-toggle-compare="' + escapeHtml(tool.id) + '" data-refresh-detail="' + escapeHtml(tool.id) + '">' +
              (isCompared ? '✓ En comparador' : '+ Comparar') +
            '</button>' +
          '</div>' +
          '<a href="' + escapeHtml(tool.url) + '" target="_blank" rel="noopener noreferrer" class="btn-primary">Abrir sitio oficial ↗</a>' +
        '</div>' +
      '</div>';

    attachFaviconFallbacks(el.detailModalContent);
    refreshDetailUserMeta(tool.id);

    const tagInputEl = document.getElementById('detail-tag-input');
    const tagAddBtn = document.getElementById('detail-tag-add-btn');
    const noteInputEl = document.getElementById('detail-note-input');
    const noteCountEl = document.getElementById('detail-note-count');
    const noteSaveBtn = document.getElementById('detail-note-save-btn');
    const noteClearBtn = document.getElementById('detail-note-clear-btn');
    const noteStatusEl = document.getElementById('detail-note-status');
    const userMetaBox = document.getElementById('detail-user-meta-box');

    function flashDetailStatus(msg) {
      if (!noteStatusEl) return;
      noteStatusEl.textContent = msg;
      setTimeout(function () {
        if (noteStatusEl && noteStatusEl.textContent === msg) noteStatusEl.textContent = '';
      }, 2200);
    }

    function submitDetailTagInput() {
      if (!tagInputEl) return;
      const raw = tagInputEl.value;
      if (!raw.trim()) return;
      const added = addUserTags(tool.id, raw);
      tagInputEl.value = '';
      if (added > 0) {
        refreshDetailUserMeta(tool.id);
        renderCollection();
        renderFilterChips();
        renderCards();
        flashDetailStatus(added === 1 ? 'Etiqueta añadida' : added + ' etiquetas añadidas');
      } else {
        flashDetailStatus('Ya existe o límite (10)');
      }
      tagInputEl.focus();
    }

    if (tagAddBtn) tagAddBtn.addEventListener('click', submitDetailTagInput);
    if (tagInputEl) {
      tagInputEl.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ',') {
          ev.preventDefault();
          submitDetailTagInput();
        }
      });
    }

    if (userMetaBox) {
      userMetaBox.addEventListener('click', function (ev) {
        const rmBtn = ev.target.closest('[data-detail-remove-tag]');
        if (rmBtn) {
          removeUserTag(tool.id, rmBtn.dataset.detailRemoveTag);
          refreshDetailUserMeta(tool.id);
          renderCollection();
          renderFilterChips();
          renderCards();
          flashDetailStatus('Etiqueta quitada');
          return;
        }
        const sgBtn = ev.target.closest('[data-detail-add-suggest]');
        if (sgBtn) {
          const added = addUserTags(tool.id, sgBtn.dataset.detailAddSuggest);
          if (added > 0) {
            refreshDetailUserMeta(tool.id);
            renderCollection();
            renderFilterChips();
            renderCards();
            flashDetailStatus('Etiqueta añadida');
          }
        }
      });
    }

    if (noteInputEl && noteCountEl) {
      noteInputEl.addEventListener('input', function () {
        noteCountEl.textContent = noteInputEl.value.length + ' / 600';
      });
    }

    if (noteSaveBtn && noteInputEl) {
      noteSaveBtn.addEventListener('click', function () {
        saveUserNote(tool.id, noteInputEl.value);
        noteInputEl.value = getUserMeta(tool.id).note;
        refreshDetailUserMeta(tool.id);
        renderCollection();
        renderFilterChips();
        renderCards();
        flashDetailStatus('Nota guardada');
        showToast('Nota personal guardada.');
      });
    }

    if (noteClearBtn && noteInputEl) {
      noteClearBtn.addEventListener('click', function () {
        clearUserNote(tool.id);
        noteInputEl.value = '';
        refreshDetailUserMeta(tool.id);
        renderCollection();
        renderFilterChips();
        renderCards();
        flashDetailStatus('Nota eliminada');
      });
    }

    el.detailModal.classList.remove('hidden');

    const detailModelsBox = document.getElementById('detail-models-box');
    const legacyToggleBtn = document.getElementById('detail-legacy-toggle');
    const legacyListEl = document.getElementById('detail-legacy-list');
    const legacyCaretEl = document.getElementById('detail-legacy-caret');

    if (legacyToggleBtn && legacyListEl) {
      legacyToggleBtn.addEventListener('click', function () {
        const isHidden = legacyListEl.classList.toggle('hidden');
        legacyToggleBtn.setAttribute('aria-expanded', String(!isHidden));
        if (legacyCaretEl) legacyCaretEl.textContent = isHidden ? 'Mostrar' : 'Ocultar';
      });
    }

    if (detailModelsBox) {
      detailModelsBox.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-calc-platform]')) return;
        const rowEl = ev.target.closest('[data-detail-inspect-model]');
        if (!rowEl) return;
        const targetName = rowEl.dataset.detailInspectModel;
        const chosen = availForDetail.find(function (m) { return m.name === targetName; });
        if (!chosen) return;

        state.cardPreviewModel[tool.id] = chosen.name;
        detailModelsBox.querySelectorAll('.detail-model-row').forEach(function (r) {
          r.classList.toggle('is-inspecting', r.dataset.detailInspectModel === chosen.name);
        });

        const nameEl = document.getElementById('detail-active-model-name');
        const statusPillEl = document.getElementById('detail-active-status-pill');
        const aaEl = document.getElementById('detail-aa-metric');
        const ctxEl = document.getElementById('detail-ctx-metric');
        const inEl = document.getElementById('detail-api-in');
        const outEl = document.getElementById('detail-api-out');
        const cacheEl = document.getElementById('detail-api-cache');
        const mixEl = document.getElementById('detail-api-mix');
        const calcBtn = document.getElementById('detail-calc-active-btn');

        if (nameEl) nameEl.textContent = chosen.name;
        if (statusPillEl) {
          statusPillEl.innerHTML = chosen.isActive === false
            ? ' <span class="card-preview-badge is-legacy">Ya no disponible</span>'
            : (chosen.isTopPublic ? '' : ' <span class="card-preview-badge">Vista previa</span>');
        }
        if (aaEl && typeof tool.aaIndex === 'number') {
          aaEl.textContent = typeof chosen.aaIndex === 'number'
            ? ((chosen.aaEstimated ? '~' : '') + chosen.aaIndex + ' pts' + (chosen.aaEstimated ? ' est.' : ''))
            : (tool.aaIndex + ' pts');
        }
        if (ctxEl) {
          ctxEl.textContent = ((tool.lmArena && chosen.isTopPublic) ? tool.lmArena + ' · ' : '') + (chosen.contextText || tool.contextText || '');
        }
        if (inEl) inEl.textContent = typeof chosen.inputPerM === 'number' ? formatUsdPerM(chosen.inputPerM) : 'N/D';
        if (outEl) outEl.textContent = typeof chosen.outputPerM === 'number' ? formatUsdPerM(chosen.outputPerM) : 'N/D';
        if (cacheEl) cacheEl.textContent = typeof chosen.cachedInputPerM === 'number' ? formatUsdPerM(chosen.cachedInputPerM) : 'N/D';
        if (mixEl) {
          mixEl.textContent = (typeof chosen.inputPerM === 'number' && typeof chosen.outputPerM === 'number')
            ? formatUsdPerM(Number((chosen.inputPerM * 0.75 + chosen.outputPerM * 0.25).toFixed(4)))
            : 'N/D';
        }
        if (calcBtn) calcBtn.dataset.calcModel = chosen.name;

        renderCards();
      });
    }

    if (opts && opts.focusNotes && userMetaBox) {
      setTimeout(function () {
        try { userMetaBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
        if (noteInputEl) noteInputEl.focus();
      }, 60);
    }
  }

  function openCompareModal() {
    if (state.compareIds.length < 2) {
      showToast('Selecciona al menos 2 plataformas para comparar.');
      return;
    }

    const tools = state.compareIds.map(function (id) {
      return platforms.find(function (t) { return t.id === id; });
    }).filter(Boolean);

    const headerCols = tools.map(function (t) {
      return (
        '<td>' +
          '<div style="display:flex;align-items:center;gap:8px;">' +
            getLogoHtml(t, 'sm') +
            '<div><strong>' + escapeHtml(t.name) + '</strong><div style="font-size:0.73rem;color:#94a3b8;">' + escapeHtml(t.company) + '</div></div>' +
          '</div>' +
        '</td>'
      );
    }).join('');

    function row(label, fn) {
      return '<tr><th>' + escapeHtml(label) + '</th>' + tools.map(function (t) { return '<td>' + fn(t) + '</td>'; }).join('') + '</tr>';
    }

    const blendedVals = tools
      .map(function (t) { const ep = getEffectivePricing(t); return ep ? ep.blendedPerM : null; })
      .filter(function (v) { return typeof v === 'number'; });
    const minBlended = blendedVals.length ? Math.min.apply(null, blendedVals) : null;

    el.compareModalBody.innerHTML =
      '<div class="compare-table-wrap">' +
        '<table class="compare-table">' +
          '<tbody>' +
            '<tr><th>Plataforma</th>' + headerCols + '</tr>' +
            row('Categoría', function (t) { return escapeHtml(t.category); }) +
            row('Modelo comparado (Top público)', function (t) {
              const avail = getAvailableModels(t);
              const topName = (avail[0] && avail[0].name) || t.model;
              return '<strong>' + (t.liveSynced ? '🟢 ' : '') + escapeHtml(topName) + '</strong>';
            }) +
            row('Modelos públicos', function (t) {
              const avail = getAvailableModels(t);
              const activeOnly = avail.filter(function (m) { return m.isActive !== false; });
              const legacyCount = avail.length - activeOnly.length;
              const preview = activeOnly.slice(0, 5);
              const extra = Math.max(0, activeOnly.length - preview.length);
              return '<div style="font-size:0.72rem;color:#94a3b8;margin-bottom:4px;">' +
                activeOnly.length + (activeOnly.length === 1 ? ' disponible' : ' disponibles') +
                (legacyCount > 0 ? ' · ' + legacyCount + ' retirados' : '') +
                '</div>' +
                '<div class="compare-models-chips">' +
                  preview.map(function (m, idx) {
                    return '<span class="compare-model-chip' + (idx === 0 ? ' is-top' : '') + '">' + escapeHtml(m.name) + '</span>';
                  }).join('') +
                  (extra > 0 ? '<span class="compare-model-chip">+' + extra + ' más</span>' : '') +
                '</div>';
            }) +
            row('AA Index', function (t) {
              if (typeof t.aaIndex === 'number') return '<strong style="color:#7dd3fc;">' + t.aaIndex + ' pts</strong> (' + escapeHtml(t.aaDetail || (t.aaExact + '%')) + ')';
              if (t.isMultiModel) return '<strong>Multi-modelo</strong>';
              return escapeHtml(t.aaDetail || 'Especializada');
            }) +
            row('Contexto / Elo', function (t) { return escapeHtml(t.contextText || (t.lmArena ? String(t.lmArena) : 'N/A')); }) +
            row('App Escritorio', function (t) { return t.desktopApp ? '💻 Sí · ' + escapeHtml(t.desktopNote || '') : '🌐 Solo Web'; }) +
            row('Acceso / Precio', function (t) { return escapeHtml(t.pricingType + ' · ' + t.priceText); }) +
            row('API ($/1M tok)', function (t) {
              const ep = getEffectivePricing(t);
              if (!ep) return '<span style="color:#94a3b8;">Suscripción / créditos</span>';
              return '<strong>' + escapeHtml(formatUsdPerM(ep.inputPerM) + ' / ' + formatUsdPerM(ep.outputPerM)) + '</strong>' +
                '<div style="font-size:0.7rem;color:#94a3b8;margin-top:2px;">' + escapeHtml(ep.isLive ? 'En vivo' : 'Ref.') + '</div>';
            }) +
            row('Mix 3:1 ($/1M)', function (t) {
              const ep = getEffectivePricing(t);
              if (!ep) return '—';
              const isMin = minBlended !== null && ep.blendedPerM === minBlended;
              return isMin
                ? '<strong style="color:#6ee7b7;">' + escapeHtml(formatUsdPerM(ep.blendedPerM)) + '</strong> <span class="pricing-cheapest-pill">Menor</span>'
                : escapeHtml(formatUsdPerM(ep.blendedPerM));
            }) +
            row('Fecha / Formatos', function (t) { return escapeHtml(t.formats3d || t.releaseDate); }) +
            row('En tu lista', function (t) { return state.ownedIds.includes(t.id) ? '<span style="color:#6ee7b7;font-weight:700;">✓ Sí</span>' : 'No'; }) +
            row('Favorita', function (t) { return state.favoriteIds.includes(t.id) ? '<span style="color:#facc15;font-weight:700;display:inline-flex;align-items:center;gap:4px;">' + SVG_STAR_XS + ' Sí</span>' : 'No'; }) +
            row('Etiquetas y nota', function (t) {
              const m = getUserMeta(t.id);
              if (!m.note && m.tags.length === 0) return '—';
              const tagHtml = m.tags.map(function (tg) { return '<span class="user-tag-chip" style="margin:0 4px 4px 0;">' + escapeHtml(tg) + '</span>'; }).join('');
              const noteShort = m.note ? '<div style="font-size:0.74rem;color:#cbd5e1;margin-top:3px;">' + escapeHtml(m.note.length > 90 ? m.note.slice(0, 90) + '…' : m.note) + '</div>' : '';
              return (tagHtml ? '<div>' + tagHtml + '</div>' : '') + noteShort;
            }) +
          '</tbody>' +
        '</table>' +
      '</div>';

    attachFaviconFallbacks(el.compareModalBody);
    el.compareModal.classList.remove('hidden');
  }

  function openSourcesModal() {
    el.feedUrlInput.value = state.sourcesCfg.feedUrl || '';
    el.aaKeyInput.value = state.sourcesCfg.aaApiKey || '';
    el.sourcesModal.classList.remove('hidden');
  }

  function exportCatalogJson() {
    try {
      const historyCloud = window.IATLAS_HISTORY && typeof window.IATLAS_HISTORY.getCloudData === 'function'
        ? window.IATLAS_HISTORY.getCloudData()
        : null;
      const stacksCloud = window.IATLAS_STACKS && typeof window.IATLAS_STACKS.getCloudData === 'function'
        ? window.IATLAS_STACKS.getCloudData()
        : null;
      const payload = {
        app: 'IAtlas',
        version: APP_VERSION + ' · ' + APP_RELEASE_NAME,
        dataSnapshot: state.latestSyncDateLabel,
        exportedAt: new Date().toISOString(),
        favoriteIds: state.favoriteIds.slice(),
        userMeta: deepClone(state.userMeta),
        historyEvents: historyCloud ? historyCloud.historyEvents : [],
        alertPrefs: historyCloud ? historyCloud.alertPrefs : null,
        savedStacks: stacksCloud ? stacksCloud.savedStacks : [],
        platforms: platforms
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'iatlas_catalogo.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast('Catálogo JSON exportado (' + platforms.length + ' plataformas).');
    } catch (_) {
      showToast('No se pudo descargar el archivo JSON en este visor.');
    }
  }

  function renderAll() {
    applyBrandingLabels();
    renderSyncBar();
    renderCollection();
    renderPodium();
    renderRecommender();
    renderFilterChips();
    renderCards();
    renderToolsSubsection();
    renderCompareBar();
  }

  function resetAllFilters() {
    state.search = '';
    state.category = 'Todas';
    state.status = 'all';
    state.customTag = '';
    state.price = 'Todos';
    state.onlyDesktop = false;
    state.activeRecId = null;
    if (el.searchInput) el.searchInput.value = '';
    renderAll();
  }

  // Puente limpio para que el Mapa 2D/3D y pruebas accedan al estado vivo
  window.IATLAS_API = {
    setActiveTab: setActiveTab,
    getActiveTab: function () { return state.activeTab; },
    addOwnedIds: addOwnedIds,
    buildCloudPayload: buildIAtlasCloudPayload,
    openDetail: openDetailModal,
    jumpToTool: jumpToToolCard,
    getPlatforms: function () { return platforms; },
    getAvailableModels: getAvailableModels,
    isModelActive: isModelActive,
    resolveModelAaScore: resolveModelAaScore,
    isRestrictedOrPrivateModel: isRestrictedOrPrivateModel,
    scoreModelIntelligence: scoreModelIntelligence,
    processOpenRouterModels: processOpenRouterModels,
    getEffectivePricing: getEffectivePricing,
    formatUsdPerM: formatUsdPerM,
    getPricingPresets: function () { return Array.isArray(DATA.PRICING_PRESETS) ? DATA.PRICING_PRESETS : []; },
    showToast: showToast,
    isFavorite: function (id) { return state.favoriteIds.includes(id); },
    isOwned: function (id) { return state.ownedIds.includes(id); },
    getLiveCache: function () { return state.liveCache; },
    triggerCloudAutoSave: triggerIAtlasCloudAutoSave,
    compareModelsByIntelligence: compareModelsByIntelligence,
    getUserMeta: getUserMeta,
    toggleFavorite: toggleFavorite,
    addUserTags: addUserTags,
    removeUserTag: removeUserTag,
    saveUserNote: saveUserNote,
    getAllCustomTags: getAllCustomTags,
    getState: function () {
      return {
        favoriteIds: state.favoriteIds.slice(),
        userMeta: deepClone(state.userMeta),
        status: state.status,
        customTag: state.customTag
      };
    }
  };

  // =========================================================================
  // 9. EVENTOS (100% JS PURO)
  // =========================================================================
  function bindEvents() {
    if (el.transparencyToggle) {
      el.transparencyToggle.addEventListener('click', function () {
        const isHidden = el.transparencyBody.classList.toggle('hidden');
        el.transparencyToggle.setAttribute('aria-expanded', String(!isHidden));
        el.transparencyLabel.textContent = isHidden ? 'Ver detalle ▾' : 'Ocultar ▴';
      });
    }

    if (el.radarToggleBtn) {
      el.radarToggleBtn.addEventListener('click', function () {
        state.radarOpen = !state.radarOpen;
        renderSyncBar();
      });
    }

    if (el.syncNowBtn) {
      el.syncNowBtn.addEventListener('click', function () {
        runLiveSync(true);
      });
    }

    if (el.sourcesOpenBtn) el.sourcesOpenBtn.addEventListener('click', openSourcesModal);
    if (el.sourcesModalClose) {
      el.sourcesModalClose.addEventListener('click', function () { el.sourcesModal.classList.add('hidden'); });
    }

    if (el.saveSourcesBtn) {
      el.saveSourcesBtn.addEventListener('click', function () {
        state.sourcesCfg = {
          feedUrl: el.feedUrlInput.value.trim(),
          aaApiKey: el.aaKeyInput.value.trim()
        };
        safeWriteJson(SOURCES_CONFIG_KEY, state.sourcesCfg);
        triggerIAtlasCloudAutoSave();
        el.sourcesModal.classList.add('hidden');
        runLiveSync(true);
      });
    }

    if (el.clearSourcesBtn) {
      el.clearSourcesBtn.addEventListener('click', function () {
        state.sourcesCfg = { feedUrl: '', aaApiKey: '' };
        el.feedUrlInput.value = '';
        el.aaKeyInput.value = '';
        safeWriteJson(SOURCES_CONFIG_KEY, state.sourcesCfg);
        showToast('Configuración de Feed y API key limpiada.');
      });
    }

    if (el.exportJsonBtn) el.exportJsonBtn.addEventListener('click', exportCatalogJson);
    if (el.importJsonBtn) {
      el.importJsonBtn.addEventListener('click', function () {
        el.importJsonFile.value = '';
        el.importJsonFile.click();
      });
    }

    if (el.importJsonFile) {
      el.importJsonFile.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(String(reader.result || ''));
            const incoming = Array.isArray(parsed)
              ? parsed
              : (parsed && Array.isArray(parsed.platforms) ? parsed.platforms : null);
            if (!incoming || incoming.length === 0) {
              showToast('JSON inválido: debe ser un arreglo o contener "platforms".');
              return;
            }
            platforms = mergePlatformOverrides(deepClone(DEFAULT_PLATFORMS), incoming);
            platforms.forEach(resolvePlatformTemplates);
            safeWriteJson(CUSTOM_CATALOG_KEY, platforms);
            state.ownedIds = sanitizeOwnedIds(state.ownedIds);
            safeWriteJson(OWNED_KEY, state.ownedIds);
            if (Array.isArray(parsed.favoriteIds)) {
              state.favoriteIds = sanitizeFavoriteIds(parsed.favoriteIds);
              safeWriteJson(FAVORITES_KEY, state.favoriteIds);
            }
            if (parsed.userMeta && typeof parsed.userMeta === 'object') {
              state.userMeta = sanitizeUserMeta(parsed.userMeta);
              safeWriteJson(USER_META_KEY, state.userMeta);
            }
            if (window.IATLAS_HISTORY && typeof window.IATLAS_HISTORY.applyCloudData === 'function') {
              window.IATLAS_HISTORY.applyCloudData({
                historyEvents: parsed.historyEvents,
                alertPrefs: parsed.alertPrefs
              });
            }
            if (Array.isArray(parsed.savedStacks) && window.IATLAS_STACKS && typeof window.IATLAS_STACKS.applyCloudData === 'function') {
              window.IATLAS_STACKS.applyCloudData({ savedStacks: parsed.savedStacks });
            }
            renderAll();
            triggerIAtlasCloudAutoSave();
            try { window.dispatchEvent(new CustomEvent('iatlas:updated', { detail: { count: platforms.length } })); } catch (_) {}
            el.sourcesModal.classList.add('hidden');
            showToast('Catálogo importado (' + platforms.length + ' plataformas).');
          } catch (_) {
            showToast('Error al leer el archivo JSON.');
          }
        };
        reader.readAsText(file);
      });
    }

    if (el.restoreSnapshotBtn) {
      el.restoreSnapshotBtn.addEventListener('click', function () {
        try { localStorage.removeItem(CUSTOM_CATALOG_KEY); } catch (_) {}
        try { localStorage.removeItem(LIVE_CACHE_KEY); } catch (_) {}
        platforms = deepClone(DEFAULT_PLATFORMS);
        platforms.forEach(resolvePlatformTemplates);
        state.liveCache = null;
        state.hydratedCount = 0;
        state.latestSyncDateLabel = DATA_SNAPSHOT_LABEL;
        state.ownedIds = sanitizeOwnedIds(state.ownedIds);
        safeWriteJson(OWNED_KEY, state.ownedIds);
        renderAll();
        triggerIAtlasCloudAutoSave();
        try { window.dispatchEvent(new CustomEvent('iatlas:updated', { detail: { count: 0 } })); } catch (_) {}
        el.sourcesModal.classList.add('hidden');
        showToast('Snapshot base (' + DATA_SNAPSHOT_LABEL + ') restaurado.');
      });
    }

    if (el.iatlasCloudSaveBtn) el.iatlasCloudSaveBtn.addEventListener('click', saveIAtlasToCloud);
    if (el.iatlasModalCloudSave) el.iatlasModalCloudSave.addEventListener('click', saveIAtlasToCloud);
    if (el.iatlasModalCloudLoad) {
      el.iatlasModalCloudLoad.addEventListener('click', function () {
        syncIAtlasFromCloud(true);
      });
    }

    if (el.searchInput) {
      el.searchInput.addEventListener('input', function (e) {
        state.search = e.target.value;
        renderCards();
      });
    }

    if (el.sortSelect) {
      el.sortSelect.addEventListener('change', function (e) {
        state.sort = e.target.value;
        renderCards();
      });
    }

    if (el.desktopFilterBtn) {
      el.desktopFilterBtn.addEventListener('click', function () {
        state.onlyDesktop = !state.onlyDesktop;
        renderFilterChips();
        renderCards();
      });
    }

    if (el.clearRecBtn) {
      el.clearRecBtn.addEventListener('click', function () {
        state.activeRecId = null;
        renderRecommender();
        renderCards();
      });
    }

    if (el.headerFavPill) {
      el.headerFavPill.addEventListener('click', function () {
        state.status = state.status === 'favorites' ? 'all' : 'favorites';
        setActiveTab('catalog', { preserveScroll: true });
        renderCollection();
        renderCards();
        if (state.status === 'favorites' && el.cardsGrid && typeof el.cardsGrid.scrollIntoView === 'function') {
          el.cardsGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }

    const alertsPillEl = document.getElementById('header-alerts-pill');
    if (alertsPillEl) {
      alertsPillEl.addEventListener('click', function (ev) {
        ev.preventDefault();
        setActiveTab('history');
      });
    }

    const alertViewBtnEl = document.getElementById('launch-alert-view-btn');
    if (alertViewBtnEl) {
      alertViewBtnEl.addEventListener('click', function (ev) {
        ev.preventDefault();
        setActiveTab('history');
      });
    }

    if (el.resetFiltersBtn) el.resetFiltersBtn.addEventListener('click', resetAllFilters);
    if (el.emptyResetBtn) el.emptyResetBtn.addEventListener('click', resetAllFilters);

    if (el.compareClearBtn) {
      el.compareClearBtn.addEventListener('click', function () {
        state.compareIds = [];
        renderCards();
        renderCompareBar();
      });
    }

    if (el.compareOpenBtn) el.compareOpenBtn.addEventListener('click', openCompareModal);
    if (el.compareModalClose) {
      el.compareModalClose.addEventListener('click', function () { el.compareModal.classList.add('hidden'); });
    }

    if (el.detailModal) {
      el.detailModal.addEventListener('click', function (e) {
        if (e.target.closest('[data-close-detail]')) {
          el.detailModal.classList.add('hidden');
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (el.detailModal) el.detailModal.classList.add('hidden');
        if (el.compareModal) el.compareModal.classList.add('hidden');
        if (el.sourcesModal) el.sourcesModal.classList.add('hidden');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const idx = parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < VALID_TABS.length) {
          e.preventDefault();
          setActiveTab(VALID_TABS[idx]);
        }
      }
    });

    window.addEventListener('hashchange', function () {
      const h = (window.location && window.location.hash) ? String(window.location.hash) : '';
      if (h.indexOf('#stack=') === 0) {
        setActiveTab('stacks', { preserveScroll: true });
      } else if (h.indexOf('#tab=') === 0) {
        const req = h.slice(5).split('&')[0].toLowerCase();
        if (VALID_TABS.indexOf(req) !== -1) setActiveTab(req);
      }
    });

    document.addEventListener('click', function (e) {
      const viewTabBtn = e.target.closest('[data-view-tab]');
      if (viewTabBtn) {
        setActiveTab(viewTabBtn.dataset.viewTab);
        return;
      }

      const openWfBtn = e.target.closest('[data-open-wf-in-stacks]');
      if (openWfBtn) {
        if (window.IATLAS_STACKS && typeof window.IATLAS_STACKS.loadWorkflowFromTools === 'function') {
          window.IATLAS_STACKS.loadWorkflowFromTools(openWfBtn.dataset.openWfInStacks);
        } else {
          setActiveTab('stacks');
        }
        return;
      }

      const podiumTab = e.target.closest('[data-podium-tab]');
      if (podiumTab) {
        state.podiumTab = podiumTab.dataset.podiumTab;
        renderPodium();
        return;
      }

      const statusBtn = e.target.closest('[data-status]');
      if (statusBtn) {
        state.status = statusBtn.dataset.status;
        renderCollection();
        renderCards();
        return;
      }

      const recBtn = e.target.closest('[data-rec]');
      if (recBtn) {
        const id = recBtn.dataset.rec;
        state.activeRecId = state.activeRecId === id ? null : id;
        renderRecommender();
        renderCards();
        return;
      }

      const catBtn = e.target.closest('[data-category]');
      if (catBtn) {
        state.category = catBtn.dataset.category;
        renderFilterChips();
        renderCards();
        return;
      }

      const priceBtn = e.target.closest('[data-price]');
      if (priceBtn) {
        state.price = priceBtn.dataset.price;
        renderFilterChips();
        renderCards();
        return;
      }

      const toolCatBtn = e.target.closest('[data-tool-cat]');
      if (toolCatBtn) {
        state.toolCategory = toolCatBtn.dataset.toolCat;
        renderToolsSubsection();
        return;
      }

      const jumpTool = e.target.closest('[data-jump-tool]');
      if (jumpTool) {
        jumpToToolCard(jumpTool.dataset.jumpTool);
        return;
      }

      const calcTrigger = e.target.closest('[data-calc-platform]');
      if (calcTrigger) {
        e.stopPropagation();
        const cid = calcTrigger.dataset.calcPlatform;
        const modelName = calcTrigger.dataset.calcModel || '';
        if (el.detailModal) el.detailModal.classList.add('hidden');
        if (window.IATLAS_PRICING && typeof window.IATLAS_PRICING.focusPlatform === 'function') {
          window.IATLAS_PRICING.focusPlatform(cid, modelName);
        }
        return;
      }

      const favBtn = e.target.closest('[data-toggle-fav]');
      if (favBtn) {
        e.stopPropagation();
        const id = favBtn.dataset.toggleFav;
        const added = toggleFavorite(id);
        renderCollection();
        renderPodium();
        renderCards();
        if (!el.detailModal.classList.contains('hidden')) refreshDetailUserMeta(id);
        showToast(added ? 'Añadida a favoritas.' : 'Quitada de favoritas.');
        return;
      }

      const tagFilterBtn = e.target.closest('[data-filter-tag]');
      if (tagFilterBtn) {
        e.stopPropagation();
        const clickedTag = tagFilterBtn.dataset.filterTag;
        state.customTag = (state.customTag && state.customTag.toLowerCase() === clickedTag.toLowerCase()) ? '' : clickedTag;
        renderFilterChips();
        renderCards();
        return;
      }

      const openNotesBtn = e.target.closest('[data-open-notes]');
      if (openNotesBtn) {
        e.stopPropagation();
        openDetailModal(openNotesBtn.dataset.openNotes, { focusNotes: true });
        return;
      }

      const ownedBtn = e.target.closest('[data-toggle-owned]');
      if (ownedBtn) {
        e.stopPropagation();
        const id = ownedBtn.dataset.toggleOwned;
        const idx = state.ownedIds.indexOf(id);
        if (idx >= 0) state.ownedIds.splice(idx, 1);
        else state.ownedIds.push(id);
        safeWriteJson(OWNED_KEY, state.ownedIds);
        renderAll();
        triggerIAtlasCloudAutoSave();
        if (ownedBtn.dataset.refreshDetail) openDetailModal(ownedBtn.dataset.refreshDetail);
        return;
      }

      const compareBtn = e.target.closest('[data-toggle-compare]');
      if (compareBtn) {
        e.stopPropagation();
        const id = compareBtn.dataset.toggleCompare;
        const idx = state.compareIds.indexOf(id);
        if (idx >= 0) {
          state.compareIds.splice(idx, 1);
        } else {
          if (state.compareIds.length >= 3) {
            showToast('Máximo 3 IAs al mismo tiempo en el comparador.');
            return;
          }
          state.compareIds.push(id);
        }
        renderCards();
        renderCompareBar();
        if (compareBtn.dataset.refreshDetail) openDetailModal(compareBtn.dataset.refreshDetail);
        return;
      }

      const detailTrigger = e.target.closest('[data-open-detail]');
      if (detailTrigger) {
        openDetailModal(detailTrigger.dataset.openDetail);
        return;
      }

      const resetModelBtn = e.target.closest('[data-reset-card-model]');
      if (resetModelBtn) {
        e.stopPropagation();
        delete state.cardPreviewModel[resetModelBtn.dataset.resetCardModel];
        renderCards();
        return;
      }

      if (e.target.closest('[data-card-model-select]')) {
        e.stopPropagation();
        return;
      }

      const cardEl = e.target.closest('[data-card-id]');
      if (cardEl) {
        openDetailModal(cardEl.dataset.cardId);
      }
    });

    document.addEventListener('change', function (e) {
      const sel = e.target.closest('[data-card-model-select]');
      if (!sel) return;
      e.stopPropagation();
      const toolId = sel.dataset.cardModelSelect;
      state.cardPreviewModel[toolId] = sel.value;
      renderCards();
    });
  }

  function isIAtlasAdmin() {
    return Boolean(window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin());
  }

  function updateIAtlasAdminUI() {
    const admin = isIAtlasAdmin();
    if (el.iatlasCloudSaveBtn) el.iatlasCloudSaveBtn.classList.toggle('hidden', !admin);
    if (el.iatlasCloudBox) el.iatlasCloudBox.classList.toggle('hidden', !admin);
  }

  function buildIAtlasCloudPayload() {
    // Nunca enviar state.sourcesCfg.aaApiKey a Google Sheets
    const customCatalog = safeReadJson(CUSTOM_CATALOG_KEY);
    const historyCloud = window.IATLAS_HISTORY && typeof window.IATLAS_HISTORY.getCloudData === 'function'
      ? window.IATLAS_HISTORY.getCloudData()
      : null;
    const stacksCloud = window.IATLAS_STACKS && typeof window.IATLAS_STACKS.getCloudData === 'function'
      ? window.IATLAS_STACKS.getCloudData()
      : null;
    return {
      ownedIds: state.ownedIds.slice(),
      favoriteIds: state.favoriteIds.slice(),
      userMeta: deepClone(state.userMeta),
      feedUrl: state.sourcesCfg.feedUrl || '',
      customCatalog: Array.isArray(customCatalog) && customCatalog.length > 0 ? customCatalog : null,
      historyEvents: historyCloud && Array.isArray(historyCloud.historyEvents) ? historyCloud.historyEvents.slice(0, 60) : null,
      alertPrefs: historyCloud && historyCloud.alertPrefs ? historyCloud.alertPrefs : null,
      savedStacks: stacksCloud && Array.isArray(stacksCloud.savedStacks) ? stacksCloud.savedStacks.slice(0, 30) : null
    };
  }

  function triggerIAtlasCloudAutoSave() {
    if (!isIAtlasAdmin() || !window.RDEV_CLOUD || typeof window.RDEV_CLOUD.scheduleAutoSave !== 'function') return;
    window.RDEV_CLOUD.scheduleAutoSave(
      'iatlas',
      buildIAtlasCloudPayload,
      {
        onStart: function () { setIAtlasCloudStatus('loading', '☁️ Auto-Sync...'); },
        onSuccess: function () { setIAtlasCloudStatus('live', '☁️ Auto-Sync ✓'); },
        onError: function () { setIAtlasCloudStatus('local', '⚠️ Error de Sync'); }
      },
      2200
    );
  }

  function setIAtlasCloudStatus(kind, text) {
    if (!el.iatlasCloudStatus) return;
    const cls = kind === 'live' ? 'sync-badge live' : (kind === 'loading' ? 'sync-badge loading' : 'sync-badge local');
    el.iatlasCloudStatus.className = cls;
    el.iatlasCloudStatus.textContent = text;
  }

  async function syncIAtlasFromCloud(manual) {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) {
      setIAtlasCloudStatus('local', '💾 Solo local');
      return;
    }

    setIAtlasCloudStatus('loading', '🔄 Sincronizando...');
    if (el.iatlasModalCloudLoad && manual) el.iatlasModalCloudLoad.disabled = true;

    try {
      const resp = await cloud.fetchApp('iatlas');
      if (resp && resp.legacyBackend) {
        setIAtlasCloudStatus('local', '⚠️ Actualiza Code.gs');
        if (manual) showToast(resp.error);
        return;
      }

      if (resp && resp.ok) {
        if (resp.empty || !resp.data) {
          setIAtlasCloudStatus('live', '☁️ Hoja IAtlas vacía');
          if (manual) showToast('La hoja "IAtlas" en Sheets aún no tiene datos guardados.');
          return;
        }

        const data = resp.data;
        let changed = false;

        if (Array.isArray(data.customCatalog) && data.customCatalog.length > 0) {
          platforms = mergePlatformOverrides(deepClone(DEFAULT_PLATFORMS), data.customCatalog);
          platforms.forEach(resolvePlatformTemplates);
          safeWriteJson(CUSTOM_CATALOG_KEY, platforms);
          changed = true;
        }

        if (Array.isArray(data.ownedIds)) {
          state.ownedIds = sanitizeOwnedIds(data.ownedIds);
          safeWriteJson(OWNED_KEY, state.ownedIds);
          changed = true;
        }

        if (Array.isArray(data.favoriteIds)) {
          state.favoriteIds = sanitizeFavoriteIds(data.favoriteIds);
          safeWriteJson(FAVORITES_KEY, state.favoriteIds);
          changed = true;
        }

        if (data.userMeta && typeof data.userMeta === 'object') {
          state.userMeta = sanitizeUserMeta(data.userMeta);
          safeWriteJson(USER_META_KEY, state.userMeta);
          changed = true;
        }

        if ((Array.isArray(data.historyEvents) || (data.alertPrefs && typeof data.alertPrefs === 'object')) &&
            window.IATLAS_HISTORY && typeof window.IATLAS_HISTORY.applyCloudData === 'function') {
          window.IATLAS_HISTORY.applyCloudData({
            historyEvents: data.historyEvents,
            alertPrefs: data.alertPrefs
          });
          changed = true;
        }

        if (Array.isArray(data.savedStacks) && window.IATLAS_STACKS && typeof window.IATLAS_STACKS.applyCloudData === 'function') {
          if (window.IATLAS_STACKS.applyCloudData({ savedStacks: data.savedStacks })) {
            changed = true;
          }
        }

        if (typeof data.feedUrl === 'string' && data.feedUrl !== state.sourcesCfg.feedUrl && (manual || !state.sourcesCfg.feedUrl)) {
          state.sourcesCfg = Object.assign({}, state.sourcesCfg, { feedUrl: data.feedUrl });
          safeWriteJson(SOURCES_CONFIG_KEY, state.sourcesCfg);
          if (el.feedUrlInput) el.feedUrlInput.value = data.feedUrl;
          changed = true;
        }

        if (changed) {
          renderAll();
          try { window.dispatchEvent(new CustomEvent('iatlas:updated', { detail: { source: 'cloud' } })); } catch (_) {}
        }

        setIAtlasCloudStatus('live', '☁️ En línea · ' + state.ownedIds.length + ' / ' + platforms.length);
        if (manual) showToast('☁️ Colección de IAtlas cargada desde Google Sheets.');
      } else {
        setIAtlasCloudStatus('local', '⚠️ Sin respuesta');
        if (manual) showToast((resp && resp.error) || 'No se pudo leer la hoja IAtlas.');
      }
    } catch (err) {
      console.warn('Error sincronizando IAtlas con Sheets:', err);
      setIAtlasCloudStatus('local', '💾 Copia local');
      if (manual) showToast('Error de conexión con Google Sheets.');
    } finally {
      if (el.iatlasModalCloudLoad) el.iatlasModalCloudLoad.disabled = false;
    }
  }

  async function saveIAtlasToCloud() {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) {
      showToast('Nube RDev no configurada.');
      return;
    }

    if (!isIAtlasAdmin()) {
      if (typeof cloud.openAuthModal === 'function') {
        cloud.openAuthModal(function (isAdmin) {
          updateIAtlasAdminUI();
          if (isAdmin) saveIAtlasToCloud();
        });
      }
      return;
    }

    setIAtlasCloudStatus('loading', '☁️ Guardando...');
    if (el.iatlasCloudSaveBtn) el.iatlasCloudSaveBtn.disabled = true;
    if (el.iatlasModalCloudSave) el.iatlasModalCloudSave.disabled = true;

    try {
      const payload = buildIAtlasCloudPayload();
      const resp = await cloud.saveApp('iatlas', payload);

      if (resp && resp.legacyBackend) {
        setIAtlasCloudStatus('local', '⚠️ Actualiza Code.gs');
        showToast(resp.error);
        return;
      }

      if (resp && resp.ok) {
        setIAtlasCloudStatus('live', '☁️ Guardado en Sheets ✓');
        showToast('☁️ Guardado en la hoja "IAtlas" de Google Sheets.');
      } else {
        setIAtlasCloudStatus('local', '⚠️ Error al guardar');
        showToast('❌ ' + ((resp && resp.error) || 'No se pudo guardar en Sheets.'));
      }
    } catch (err) {
      console.warn('Error guardando IAtlas en Sheets:', err);
      setIAtlasCloudStatus('local', '⚠️ Error de red');
      showToast('❌ Error de conexión con Google Sheets.');
    } finally {
      if (el.iatlasCloudSaveBtn) el.iatlasCloudSaveBtn.disabled = false;
      if (el.iatlasModalCloudSave) el.iatlasModalCloudSave.disabled = false;
    }
  }

  function initApp() {
    bindEvents();
    renderAll();
    setActiveTab(state.activeTab, {
      preserveScroll: true,
      keepHash: initialTabInfo.fromHash,
      skipPersist: initialTabInfo.fromHash
    });
    updateIAtlasAdminUI();
    runLiveSync(false);
    if (isIAtlasAdmin()) {
      syncIAtlasFromCloud(false);
    }
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function (isAdmin) {
        updateIAtlasAdminUI();
        if (isAdmin) syncIAtlasFromCloud(false);
      }, { variant: 'header' });
    }
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
