/**
 * =========================================================================
 * IATLAS v1.4 · COMPARADOR DE PRECIOS $/1M TOKENS Y CALCULADORA DE COSTOS
 * - Calcula costos mensuales, por petición y anuales con Prompt Cache
 * - Compara flagships o todos los niveles (tiers) con precios vivos de OpenRouter
 *   y respaldo de referencia Dic 2026
 * - Soporta USD / MXN / EUR con tipo de cambio editable, estimador de tokens,
 *   punto de equilibrio API vs suscripción, copiado rápido y exportación CSV
 * =========================================================================
 */
(function () {
  'use strict';

  const CALC_STORAGE_KEY = 'atlas_ia_calc_v1';

  const SVG_STAR_XS = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const SVG_COPY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const SVG_CSV = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const SVG_EXT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

  const DEFAULT_CALC_STATE = {
    presetId: 'dev-coding',
    inputTokens: 12000,
    outputTokens: 1800,
    requestsPerDay: 60,
    daysPerMonth: 22,
    cachePct: 50,
    currency: 'USD',
    fxMxn: 18.5,
    fxEur: 0.92,
    scope: 'flagships',
    showLegacy: false,
    onlyFav: false,
    onlyOwned: false,
    search: '',
    sortBy: 'monthly',
    sortDir: 'asc',
    selectedRowKey: 'claude::flagship'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function loadCalcState() {
    try {
      const raw = localStorage.getItem(CALC_STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_CALC_STATE);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return Object.assign({}, DEFAULT_CALC_STATE);
      return {
        presetId: typeof parsed.presetId === 'string' ? parsed.presetId : DEFAULT_CALC_STATE.presetId,
        inputTokens: Math.round(clampNum(parsed.inputTokens, 100, 1000000, DEFAULT_CALC_STATE.inputTokens)),
        outputTokens: Math.round(clampNum(parsed.outputTokens, 50, 200000, DEFAULT_CALC_STATE.outputTokens)),
        requestsPerDay: Math.round(clampNum(parsed.requestsPerDay, 1, 100000, DEFAULT_CALC_STATE.requestsPerDay)),
        daysPerMonth: Math.round(clampNum(parsed.daysPerMonth, 1, 31, DEFAULT_CALC_STATE.daysPerMonth)),
        cachePct: Math.round(clampNum(parsed.cachePct, 0, 95, DEFAULT_CALC_STATE.cachePct)),
        currency: (parsed.currency === 'MXN' || parsed.currency === 'EUR') ? parsed.currency : 'USD',
        fxMxn: clampNum(parsed.fxMxn, 0.01, 500, DEFAULT_CALC_STATE.fxMxn),
        fxEur: clampNum(parsed.fxEur, 0.01, 50, DEFAULT_CALC_STATE.fxEur),
        scope: parsed.scope === 'all' ? 'all' : 'flagships',
        showLegacy: Boolean(parsed.showLegacy),
        onlyFav: Boolean(parsed.onlyFav),
        onlyOwned: Boolean(parsed.onlyOwned),
        search: typeof parsed.search === 'string' ? parsed.search : '',
        sortBy: ['name', 'input', 'output', 'cache', 'blended', 'aa', 'monthly'].includes(parsed.sortBy) ? parsed.sortBy : 'monthly',
        sortDir: parsed.sortDir === 'desc' ? 'desc' : 'asc',
        selectedRowKey: typeof parsed.selectedRowKey === 'string' ? parsed.selectedRowKey : DEFAULT_CALC_STATE.selectedRowKey
      };
    } catch (_) {
      return Object.assign({}, DEFAULT_CALC_STATE);
    }
  }

  function saveCalcState() {
    try {
      localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify(calcState));
    } catch (_) {}
  }

  const calcState = loadCalcState();

  function getApi() {
    return window.IATLAS_API || null;
  }

  function getPresets() {
    const api = getApi();
    if (api && typeof api.getPricingPresets === 'function') {
      const list = api.getPricingPresets();
      if (Array.isArray(list)) return list;
    }
    return (window.IATLAS_DATA && Array.isArray(window.IATLAS_DATA.PRICING_PRESETS))
      ? window.IATLAS_DATA.PRICING_PRESETS
      : [];
  }

  function getFxRate(st) {
    const cur = st || calcState;
    if (cur.currency === 'MXN') return clampNum(cur.fxMxn, 0.01, 500, 18.5);
    if (cur.currency === 'EUR') return clampNum(cur.fxEur, 0.01, 50, 0.92);
    return 1;
  }

  function getCurrencySymbol(st) {
    const cur = st || calcState;
    if (cur.currency === 'MXN') return 'MX$';
    if (cur.currency === 'EUR') return '€';
    return '$';
  }

  function formatMoney(usdAmount, decimals) {
    const rate = getFxRate(calcState);
    const sym = getCurrencySymbol(calcState);
    const val = Number(usdAmount) * rate;
    if (!Number.isFinite(val)) return 'N/D';
    let dec = decimals;
    if (typeof dec !== 'number') {
      if (val === 0) dec = 2;
      else if (Math.abs(val) < 0.01) dec = 4;
      else if (Math.abs(val) < 1) dec = 3;
      else dec = 2;
    }
    const fixed = val.toFixed(dec);
    const parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return sym + parts.join('.');
  }

  function formatRate(usdPerM) {
    if (typeof usdPerM !== 'number' || !Number.isFinite(usdPerM)) return 'N/D';
    const rate = getFxRate(calcState);
    const sym = getCurrencySymbol(calcState);
    const val = usdPerM * rate;
    if (val === 0) return sym + '0.00';
    if (val < 0.1) return sym + val.toFixed(3);
    if (val < 10) return sym + val.toFixed(2);
    return sym + val.toFixed(val % 1 === 0 ? 0 : 2);
  }

  function formatCompactTokens(tokens) {
    if (!Number.isFinite(tokens)) return '0';
    if (tokens >= 1000000) {
      const m = tokens / 1000000;
      return (m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2)).replace(/\.0+$/, '') + 'M';
    }
    if (tokens >= 1000) {
      const k = tokens / 1000;
      return (k >= 100 ? k.toFixed(0) : k.toFixed(1)).replace(/\.0$/, '') + 'K';
    }
    return String(Math.round(tokens));
  }

  function formatInt(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function estimateTokensFromText(text) {
    const raw = String(text == null ? '' : text);
    const chars = raw.length;
    const trimmed = raw.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const tokens = trimmed ? Math.max(1, Math.ceil(chars / 4)) : 0;
    return { chars: chars, words: words, tokens: tokens };
  }

  function calculateRowCost(row, stateOverride) {
    const st = stateOverride || calcState;
    const inputTokens = clampNum(st.inputTokens, 0, 10000000, 0);
    const outputTokens = clampNum(st.outputTokens, 0, 10000000, 0);
    const requestsPerDay = clampNum(st.requestsPerDay, 0, 1000000, 0);
    const daysPerMonth = clampNum(st.daysPerMonth, 0, 31, 0);
    const cachePct = clampNum(st.cachePct, 0, 95, 0);

    const monthlyRequests = requestsPerDay * daysPerMonth;
    const monthlyInputTokens = monthlyRequests * inputTokens;
    const monthlyOutputTokens = monthlyRequests * outputTokens;
    const monthlyInputM = monthlyInputTokens / 1000000;
    const monthlyOutputM = monthlyOutputTokens / 1000000;

    const hasCache = typeof row.cachedInputPerM === 'number' && Number.isFinite(row.cachedInputPerM);
    const cacheFrac = hasCache ? (cachePct / 100) : 0;
    const uncachedInputM = monthlyInputM * (1 - cacheFrac);
    const cachedInputM = monthlyInputM * cacheFrac;

    const fullInputCostUsd = monthlyInputM * row.inputPerM;
    const inputCostUsd = uncachedInputM * row.inputPerM + (hasCache ? cachedInputM * row.cachedInputPerM : 0);
    const outputCostUsd = monthlyOutputM * row.outputPerM;
    const cacheSavingsUsd = Math.max(0, fullInputCostUsd - inputCostUsd);
    const monthlyUsd = inputCostUsd + outputCostUsd;
    const perRequestUsd = monthlyRequests > 0 ? monthlyUsd / monthlyRequests : 0;
    const annualUsd = monthlyUsd * 12;
    const blendedPerM = Number((row.inputPerM * 0.75 + row.outputPerM * 0.25).toFixed(4));
    const valueScore = typeof row.aaIndex === 'number'
      ? Number((row.aaIndex / Math.max(0.05, blendedPerM)).toFixed(1))
      : null;

    const subMonthlyUsd = typeof row.subMonthlyUsd === 'number' ? row.subMonthlyUsd : 0;
    const breakEvenReqPerDay = (subMonthlyUsd > 0 && perRequestUsd > 0 && daysPerMonth > 0)
      ? Math.max(1, Math.ceil(subMonthlyUsd / (perRequestUsd * daysPerMonth)))
      : null;

    return {
      monthlyRequests: monthlyRequests,
      monthlyInputTokens: monthlyInputTokens,
      monthlyOutputTokens: monthlyOutputTokens,
      monthlyInputM: monthlyInputM,
      monthlyOutputM: monthlyOutputM,
      inputCostUsd: Number(inputCostUsd.toFixed(6)),
      outputCostUsd: Number(outputCostUsd.toFixed(6)),
      cacheSavingsUsd: Number(cacheSavingsUsd.toFixed(6)),
      monthlyUsd: Number(monthlyUsd.toFixed(6)),
      perRequestUsd: Number(perRequestUsd.toFixed(8)),
      annualUsd: Number(annualUsd.toFixed(6)),
      blendedPerM: blendedPerM,
      valueScore: valueScore,
      breakEvenReqPerDay: breakEvenReqPerDay
    };
  }

  function isOwnedPlatform(id) {
    try {
      const raw = localStorage.getItem('atlas_ia_owned_v5');
      if (!raw) return false;
      const arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.includes(id);
    } catch (_) {
      return false;
    }
  }

  function buildPricingRows(opts) {
    const api = getApi();
    if (!api || typeof api.getPlatforms !== 'function' || typeof api.getEffectivePricing !== 'function') {
      return [];
    }
    const ignoreFilters = Boolean(opts && opts.ignoreFilters);
    const platforms = api.getPlatforms();
    const rows = [];
    const q = ignoreFilters ? '' : calcState.search.trim().toLowerCase();

    platforms.forEach(function (tool) {
      const ep = api.getEffectivePricing(tool);
      if (!ep) return;
      const isFav = typeof api.isFavorite === 'function' ? api.isFavorite(tool.id) : false;
      const isOwned = isOwnedPlatform(tool.id);

      if (!ignoreFilters) {
        if (calcState.onlyFav && !isFav) return;
        if (calcState.onlyOwned && !isOwned) return;
      }

      const tiers = Array.isArray(ep.tiers) && ep.tiers.length
        ? ep.tiers
        : [{
            id: tool.id + '-flagship',
            label: tool.model || tool.name,
            tier: 'Flagship',
            inputPerM: ep.inputPerM,
            outputPerM: ep.outputPerM,
            cachedInputPerM: ep.cachedInputPerM,
            isLive: ep.isLive
          }];

      const activeTiers = tiers.filter(function (t) { return t.isActive !== false; });
      const firstActive = activeTiers[0] || tiers[0];
      const includeLegacy = Boolean(calcState.showLegacy || (opts && opts.includeLegacy));
      const targetTiers = (calcState.scope === 'all' && !(opts && opts.flagshipsOnly))
        ? (includeLegacy ? tiers : (activeTiers.length ? activeTiers : [firstActive]))
        : [firstActive];

      targetTiers.forEach(function (tierObj, idx) {
        const isFlagship = tierObj === firstActive;
        const rowKey = isFlagship ? (tool.id + '::flagship') : (tool.id + '::' + (tierObj.id || idx));
        const rowAa = typeof tierObj.aaIndex === 'number'
          ? tierObj.aaIndex
          : (isFlagship && typeof tool.aaIndex === 'number' ? tool.aaIndex : null);
        const row = {
          rowKey: rowKey,
          platformId: tool.id,
          platformName: tool.name,
          company: tool.company || '',
          brandColor: tool.brandColor || '#38bdf8',
          modelLabel: tierObj.label || tool.model || tool.name,
          tierLabel: tierObj.tier || (isFlagship ? 'Flagship' : 'Nivel'),
          isFlagship: isFlagship,
          isActive: tierObj.isActive !== false,
          isFavorite: isFav,
          isOwned: isOwned,
          isLive: Boolean(tierObj.isLive),
          aaIndex: rowAa,
          aaEstimated: Boolean(tierObj.aaEstimated),
          inputPerM: tierObj.inputPerM,
          outputPerM: tierObj.outputPerM,
          cachedInputPerM: typeof tierObj.cachedInputPerM === 'number' ? tierObj.cachedInputPerM : null,
          subMonthlyUsd: ep.subMonthlyUsd || 0,
          subLabel: ep.subLabel || ''
        };

        if (q) {
          const hay = (row.platformName + ' ' + row.company + ' ' + row.modelLabel + ' ' + row.tierLabel).toLowerCase();
          if (!hay.includes(q)) return;
        }

        row.calc = calculateRowCost(row, calcState);
        rows.push(row);
      });
    });

    return rows;
  }

  function sortRows(rows) {
    const dir = calcState.sortDir === 'desc' ? -1 : 1;
    const copy = rows.slice();
    copy.sort(function (a, b) {
      let cmp = 0;
      if (calcState.sortBy === 'name') {
        cmp = (a.platformName + ' ' + a.modelLabel).localeCompare(b.platformName + ' ' + b.modelLabel, 'es');
      } else if (calcState.sortBy === 'input') {
        cmp = a.inputPerM - b.inputPerM;
      } else if (calcState.sortBy === 'output') {
        cmp = a.outputPerM - b.outputPerM;
      } else if (calcState.sortBy === 'cache') {
        const av = a.cachedInputPerM !== null ? a.cachedInputPerM : Number.POSITIVE_INFINITY;
        const bv = b.cachedInputPerM !== null ? b.cachedInputPerM : Number.POSITIVE_INFINITY;
        cmp = av - bv;
      } else if (calcState.sortBy === 'blended') {
        cmp = a.calc.blendedPerM - b.calc.blendedPerM;
      } else if (calcState.sortBy === 'aa') {
        const av = a.calc.valueScore !== null ? a.calc.valueScore : -1;
        const bv = b.calc.valueScore !== null ? b.calc.valueScore : -1;
        cmp = av - bv;
      } else {
        cmp = a.calc.monthlyUsd - b.calc.monthlyUsd;
      }
      if (cmp !== 0) return cmp * dir;
      return a.platformName.localeCompare(b.platformName, 'es');
    });
    return copy;
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function renderPresets() {
    const container = getEl('calc-presets-row');
    if (!container) return;
    const presets = getPresets();
    container.innerHTML = presets.map(function (p) {
      const act = calcState.presetId === p.id ? ' active-cyan' : '';
      return '<button type="button" class="chip' + act + '" data-calc-preset="' + escapeHtml(p.id) + '" title="' + escapeHtml(p.desc || '') + '">' + escapeHtml(p.label) + '</button>';
    }).join('');
  }

  function syncControlsFromState() {
    const mapPairs = [
      ['calc-in-range', 'calc-in-num', calcState.inputTokens, 200000],
      ['calc-out-range', 'calc-out-num', calcState.outputTokens, 32000],
      ['calc-req-range', 'calc-req-num', calcState.requestsPerDay, 5000],
      ['calc-days-range', 'calc-days-num', calcState.daysPerMonth, 31],
      ['calc-cache-range', 'calc-cache-num', calcState.cachePct, 95]
    ];

    mapPairs.forEach(function (pair) {
      const rangeEl = getEl(pair[0]);
      const numEl = getEl(pair[1]);
      if (rangeEl) rangeEl.value = String(Math.min(pair[3], pair[2]));
      if (numEl && document.activeElement !== numEl) numEl.value = String(pair[2]);
    });

    const inHint = getEl('calc-in-hint');
    if (inHint) inHint.textContent = '~' + formatInt(Math.round(calcState.inputTokens * 0.75)) + ' palabras';
    const outHint = getEl('calc-out-hint');
    if (outHint) outHint.textContent = '~' + formatInt(Math.round(calcState.outputTokens * 0.75)) + ' palabras';
    const cacheHint = getEl('calc-cache-hint');
    if (cacheHint) {
      cacheHint.textContent = calcState.cachePct > 0
        ? calcState.cachePct + '% de entrada leída desde caché'
        : 'Sin lectura desde caché';
    }

    const curSel = getEl('calc-currency-select');
    if (curSel) curSel.value = calcState.currency;
    const fxWrap = getEl('calc-fx-wrap');
    const fxInput = getEl('calc-fx-input');
    if (fxWrap && fxInput) {
      const showFx = calcState.currency !== 'USD';
      fxWrap.classList.toggle('hidden', !showFx);
      if (showFx && document.activeElement !== fxInput) {
        fxInput.value = String(calcState.currency === 'MXN' ? calcState.fxMxn : calcState.fxEur);
      }
    }

    const scopeFlag = getEl('pricing-scope-flagships');
    const scopeAll = getEl('pricing-scope-all');
    if (scopeFlag) scopeFlag.classList.toggle('active', calcState.scope === 'flagships');
    if (scopeAll) scopeAll.classList.toggle('active', calcState.scope === 'all');

    const favBtn = getEl('pricing-filter-fav');
    if (favBtn) {
      favBtn.classList.toggle('active-amber', calcState.onlyFav);
      favBtn.setAttribute('aria-pressed', String(calcState.onlyFav));
    }
    const ownedBtn = getEl('pricing-filter-owned');
    if (ownedBtn) {
      ownedBtn.classList.toggle('active-emerald', calcState.onlyOwned);
      ownedBtn.setAttribute('aria-pressed', String(calcState.onlyOwned));
    }
    const legacyBtn = getEl('pricing-show-legacy');
    if (legacyBtn) {
      legacyBtn.classList.toggle('active-amber', calcState.showLegacy);
      legacyBtn.setAttribute('aria-pressed', String(calcState.showLegacy));
    }

    const searchEl = getEl('pricing-search-input');
    if (searchEl && document.activeElement !== searchEl) searchEl.value = calcState.search;
  }

  function renderWorkloadStrip() {
    const strip = getEl('calc-workload-strip');
    if (!strip) return;
    const monthlyReq = calcState.requestsPerDay * calcState.daysPerMonth;
    const monthlyIn = monthlyReq * calcState.inputTokens;
    const monthlyOut = monthlyReq * calcState.outputTokens;
    const monthlyTotal = monthlyIn + monthlyOut;

    strip.innerHTML =
      '<div class="wl-cell"><span class="wl-label">Peticiones / mes</span><strong class="wl-val">' + formatInt(monthlyReq) + '</strong></div>' +
      '<div class="wl-cell"><span class="wl-label">Entrada / mes</span><strong class="wl-val">' + formatCompactTokens(monthlyIn) + '</strong></div>' +
      '<div class="wl-cell"><span class="wl-label">Salida / mes</span><strong class="wl-val">' + formatCompactTokens(monthlyOut) + '</strong></div>' +
      '<div class="wl-cell"><span class="wl-label">Total / mes</span><strong class="wl-val cyan">' + formatCompactTokens(monthlyTotal) + '</strong></div>';
  }

  function ensureSelectedRow(allRows) {
    if (!allRows.length) return null;
    const exact = allRows.find(function (r) { return r.rowKey === calcState.selectedRowKey; });
    if (exact) return exact;
    calcState.selectedRowKey = allRows[0].rowKey;
    return allRows[0];
  }

  function renderModelSelect(rows, selectedRow) {
    const sel = getEl('calc-model-select');
    if (!sel) return;
    if (!rows.length) {
      sel.innerHTML = '<option value="">Sin modelos visibles</option>';
      return;
    }
    sel.innerHTML = rows.map(function (r) {
      const tag = r.isFlagship ? '' : ' [' + r.tierLabel + ']';
      return '<option value="' + escapeHtml(r.rowKey) + '">' + escapeHtml(r.platformName + ' · ' + r.modelLabel + tag) + '</option>';
    }).join('');
    if (selectedRow) sel.value = selectedRow.rowKey;
  }

  function renderDeepDive(rows, selectedRow) {
    const box = getEl('calc-deepdive');
    if (!box) return;
    if (!selectedRow || !rows.length) {
      box.innerHTML = '<div class="note-box">No hay modelos que coincidan con los filtros de la calculadora. Ajusta búsqueda o filtros rápidos.</div>';
      return;
    }

    const c = selectedRow.calc;
    const byCost = rows.slice().sort(function (a, b) { return a.calc.monthlyUsd - b.calc.monthlyUsd; });
    const cheapest = byCost[0];
    const priciest = byCost[byCost.length - 1];

    let verdictClass = 'is-free';
    let verdictTitle = 'Sin suscripción fija de referencia';
    let verdictText = 'Esta plataforma se consume por API o cuenta con app gratuita / pesos abiertos.';

    if (selectedRow.subMonthlyUsd > 0) {
      if (c.monthlyUsd < selectedRow.subMonthlyUsd) {
        verdictClass = 'is-api-wins';
        verdictTitle = 'API más económica que suscripción';
        verdictText = 'Pagas ' + formatMoney(c.monthlyUsd) + '/mes en API frente a ' + formatMoney(selectedRow.subMonthlyUsd) + '/mes en ' + selectedRow.subLabel +
          (c.breakEvenReqPerDay ? '. Punto de equilibrio: ~' + formatInt(c.breakEvenReqPerDay) + ' peticiones/día.' : '.');
      } else {
        verdictClass = 'is-sub-wins';
        verdictTitle = 'Suscripción conviene más por volumen';
        verdictText = 'Con este uso, ' + selectedRow.subLabel + ' (' + formatMoney(selectedRow.subMonthlyUsd) + '/mes) ahorra ' +
          formatMoney(c.monthlyUsd - selectedRow.subMonthlyUsd) + '/mes frente a API' +
          (c.breakEvenReqPerDay ? ' (equilibrio: ~' + formatInt(c.breakEvenReqPerDay) + ' peticiones/día).' : '.');
      }
    }

    const diffVsCheapest = Math.max(0, c.monthlyUsd - cheapest.calc.monthlyUsd);
    const compareText = cheapest.rowKey === selectedRow.rowKey
      ? 'Es la opción más económica de la vista actual' + (priciest.rowKey !== selectedRow.rowKey ? ' (ahorra ' + formatMoney(priciest.calc.monthlyUsd - c.monthlyUsd) + '/mes frente a ' + priciest.platformName + ').' : '.')
      : 'Vs más económica (' + cheapest.platformName + ' · ' + cheapest.modelLabel + '): +' + formatMoney(diffVsCheapest) + '/mes.';

    box.innerHTML =
      '<div class="calc-dd-head">' +
        '<div>' +
          '<div class="calc-dd-name">' + escapeHtml(selectedRow.platformName) + ' · <span>' + escapeHtml(selectedRow.modelLabel) + '</span></div>' +
          '<div class="calc-dd-sub">' + escapeHtml(selectedRow.tierLabel) + ' · ' + escapeHtml(selectedRow.isLive ? 'Tarifa en vivo (OpenRouter)' : 'Tarifa de referencia Dic 2026') + '</div>' +
        '</div>' +
        '<span class="badge ' + (selectedRow.isLive ? 'badge-live-tag' : 'badge-rank') + '">' + escapeHtml(selectedRow.isLive ? 'En vivo' : 'Ref.') + '</span>' +
      '</div>' +

      '<div class="calc-kpi-grid">' +
        '<div class="calc-kpi-cell is-primary"><span class="wl-label">Costo mensual estimado</span><strong class="calc-kpi-big">' + escapeHtml(formatMoney(c.monthlyUsd)) + '</strong><span class="calc-kpi-sub">Entrada ' + escapeHtml(formatMoney(c.inputCostUsd)) + ' · Salida ' + escapeHtml(formatMoney(c.outputCostUsd)) + '</span></div>' +
        '<div class="calc-kpi-cell"><span class="wl-label">Costo por petición</span><strong class="calc-kpi-val">' + escapeHtml(formatMoney(c.perRequestUsd, c.perRequestUsd * getFxRate(calcState) < 0.01 ? 5 : 4)) + '</strong><span class="calc-kpi-sub">' + escapeHtml(formatMoney(c.annualUsd)) + ' / año</span></div>' +
        '<div class="calc-kpi-cell"><span class="wl-label">Ahorro por caché</span><strong class="calc-kpi-val emerald">' + escapeHtml(formatMoney(c.cacheSavingsUsd)) + '</strong><span class="calc-kpi-sub">' + (selectedRow.cachedInputPerM !== null ? ('Caché ' + escapeHtml(formatRate(selectedRow.cachedInputPerM)) + ' / 1M') : 'Sin caché reportado') + '</span></div>' +
      '</div>' +

      '<div class="calc-breakeven-box ' + verdictClass + '">' +
        '<strong>' + escapeHtml(verdictTitle) + '</strong>' +
        '<p>' + escapeHtml(verdictText) + '</p>' +
        '<p class="calc-compare-note">' + escapeHtml(compareText) + '</p>' +
      '</div>' +

      '<div class="calc-dd-actions">' +
        '<button type="button" class="btn-secondary" data-calc-action="detail" data-platform-id="' + escapeHtml(selectedRow.platformId) + '">' + SVG_EXT + '<span>Abrir ficha</span></button>' +
        '<button type="button" class="btn-secondary" data-calc-action="copy">' + SVG_COPY + '<span>Copiar resumen</span></button>' +
        '<button type="button" class="btn-primary" data-calc-action="csv">' + SVG_CSV + '<span>Exportar CSV</span></button>' +
      '</div>';
  }

  function renderTable(rows, selectedRow) {
    const tbody = getEl('pricing-table-body');
    const summaryEl = getEl('pricing-meta-summary');
    if (!tbody) return;

    const liveCount = rows.filter(function (r) { return r.isLive; }).length;
    const refCount = rows.length - liveCount;
    if (summaryEl) {
      summaryEl.innerHTML =
        '<strong>' + rows.length + (rows.length === 1 ? ' modelo' : ' modelos') + '</strong>' +
        ' · <span class="pricing-live-pill"><span class="pricing-live-dot"></span>' + liveCount + ' en vivo</span>' +
        ' · <span class="pricing-ref-pill">' + refCount + ' ref. Dic 2026</span>' +
        ' · <span style="color:var(--text-muted);">Moneda: ' + escapeHtml(calcState.currency) + (calcState.currency !== 'USD' ? ' (1 USD = ' + getFxRate(calcState) + ' ' + calcState.currency + ')' : '') + '</span>';
    }

    document.querySelectorAll('.pricing-sort-btn').forEach(function (btn) {
      const col = btn.dataset.priceSort;
      const isAct = calcState.sortBy === col;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('data-sort-dir', isAct ? calcState.sortDir : '');
    });

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="pricing-empty-cell">No hay modelos que coincidan con el filtro actual.</td></tr>';
      return;
    }

    const minMonthly = Math.min.apply(null, rows.map(function (r) { return r.calc.monthlyUsd; }));
    const maxMonthly = Math.max.apply(null, rows.map(function (r) { return r.calc.monthlyUsd; }));

    tbody.innerHTML = rows.map(function (row) {
      const isSel = selectedRow && row.rowKey === selectedRow.rowKey;
      const isCheapest = row.calc.monthlyUsd === minMonthly;
      const pct = maxMonthly > 0 ? Math.max(4, Math.round((row.calc.monthlyUsd / maxMonthly) * 100)) : 0;

      return (
        '<tr class="pricing-row' + (isSel ? ' is-selected' : '') + '" data-select-price-row="' + escapeHtml(row.rowKey) + '">' +
          '<td>' +
            '<div class="pricing-model-cell">' +
              '<span class="pricing-brand-dot" style="background:' + escapeHtml(row.brandColor) + ';"></span>' +
              '<div class="pricing-model-info">' +
                '<div class="pricing-model-top">' +
                  '<strong>' + escapeHtml(row.platformName) + '</strong>' +
                  (row.isFavorite ? '<span class="podium-fav-star" title="Favorita">' + SVG_STAR_XS + '</span>' : '') +
                  '<span class="pricing-tier-pill">' + escapeHtml(row.tierLabel) + '</span>' +
                  (row.isActive === false ? '<span class="badge-legacy-model">No disponible</span>' : '') +
                  '<span class="pricing-src-pill ' + (row.isLive ? 'is-live' : 'is-ref') + '">' + escapeHtml(row.isLive ? 'En vivo' : 'Ref.') + '</span>' +
                  (isCheapest ? '<span class="pricing-cheapest-pill">Más económico</span>' : '') +
                '</div>' +
                '<div class="pricing-model-sub">' + escapeHtml(row.modelLabel) + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td class="num-col">' + escapeHtml(formatRate(row.inputPerM)) + '</td>' +
          '<td class="num-col">' + escapeHtml(formatRate(row.outputPerM)) + '</td>' +
          '<td class="num-col">' + escapeHtml(row.cachedInputPerM !== null ? formatRate(row.cachedInputPerM) : '—') + '</td>' +
          '<td class="num-col"><span class="pricing-blended">' + escapeHtml(formatRate(row.calc.blendedPerM)) + '</span></td>' +
          '<td class="num-col">' + (row.calc.valueScore !== null ? escapeHtml(row.calc.valueScore.toFixed(1)) : '—') + '</td>' +
          '<td class="num-col bar-col">' +
            '<div class="pricing-cost-wrap">' +
              '<strong class="pricing-monthly-val' + (isCheapest ? ' is-best' : '') + '">' + escapeHtml(formatMoney(row.calc.monthlyUsd)) + '</strong>' +
              '<div class="pricing-bar-track"><div class="pricing-bar-fill' + (isCheapest ? ' is-best' : '') + '" style="width:' + pct + '%;"></div></div>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function buildCsv(rowsOverride) {
    const rows = rowsOverride || sortRows(buildPricingRows());
    const cur = calcState.currency;
    const header = [
      'Plataforma', 'Modelo', 'Nivel', 'Fuente',
      'Entrada_1M_' + cur, 'Salida_1M_' + cur, 'Cache_1M_' + cur,
      'Mix_3a1_1M_' + cur, 'AA_por_USD',
      'Costo_Mensual_' + cur, 'Costo_Anual_' + cur, 'Ahorro_Cache_' + cur,
      'Peticiones_Mes', 'Tokens_Entrada_Mes', 'Tokens_Salida_Mes'
    ];
    const rate = getFxRate(calcState);
    const esc = function (v) {
      const s = String(v == null ? '' : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [header.join(',')];
    rows.forEach(function (r) {
      lines.push([
        esc(r.platformName),
        esc(r.modelLabel),
        esc(r.tierLabel),
        esc(r.isLive ? 'En vivo (OpenRouter)' : 'Referencia Dic 2026'),
        (r.inputPerM * rate).toFixed(4),
        (r.outputPerM * rate).toFixed(4),
        r.cachedInputPerM !== null ? (r.cachedInputPerM * rate).toFixed(4) : '',
        (r.calc.blendedPerM * rate).toFixed(4),
        r.calc.valueScore !== null ? r.calc.valueScore.toFixed(1) : '',
        (r.calc.monthlyUsd * rate).toFixed(2),
        (r.calc.annualUsd * rate).toFixed(2),
        (r.calc.cacheSavingsUsd * rate).toFixed(2),
        Math.round(r.calc.monthlyRequests),
        Math.round(r.calc.monthlyInputTokens),
        Math.round(r.calc.monthlyOutputTokens)
      ].join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  function exportCsv() {
    const csv = buildCsv();
    const api = getApi();
    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'iatlas_costos_api.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (api && api.showToast) api.showToast('CSV de costos API exportado.');
    } catch (_) {
      if (api && api.showToast) api.showToast('No se pudo descargar el CSV.');
    }
  }

  function copySelectedSummary() {
    const rows = sortRows(buildPricingRows());
    const sel = ensureSelectedRow(rows);
    const api = getApi();
    if (!sel) return;
    const c = sel.calc;
    const appVer = (window.IATLAS_DATA && window.IATLAS_DATA.APP_VERSION) || 'v2.0';
    const text = [
      'IAtlas ' + appVer + ' · Estimación de costos API',
      'Modelo: ' + sel.platformName + ' — ' + sel.modelLabel + ' (' + sel.tierLabel + ')',
      'Escenario: ' + formatInt(calcState.inputTokens) + ' in / ' + formatInt(calcState.outputTokens) + ' out · ' + formatInt(calcState.requestsPerDay) + ' req/día × ' + calcState.daysPerMonth + ' días (' + formatInt(c.monthlyRequests) + ' req/mes) · Caché ' + calcState.cachePct + '%',
      'Tarifas (' + calcState.currency + ' / 1M tok): ' + formatRate(sel.inputPerM) + ' entrada · ' + formatRate(sel.outputPerM) + ' salida' + (sel.cachedInputPerM !== null ? ' · ' + formatRate(sel.cachedInputPerM) + ' caché' : ''),
      'Costo mensual: ' + formatMoney(c.monthlyUsd) + ' (Entrada ' + formatMoney(c.inputCostUsd) + ' + Salida ' + formatMoney(c.outputCostUsd) + ')',
      'Costo anual: ' + formatMoney(c.annualUsd) + ' · Ahorro caché: ' + formatMoney(c.cacheSavingsUsd)
    ].join('\n');

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        if (api && api.showToast) api.showToast('Resumen de costos copiado al portapapeles.');
      }).catch(function () {
        if (api && api.showToast) api.showToast('No se pudo copiar automáticamente.');
      });
    } else if (api && api.showToast) {
      api.showToast('Portapapeles no disponible en este navegador.');
    }
  }

  function refresh() {
    renderPresets();
    syncControlsFromState();
    renderWorkloadStrip();
    const rows = sortRows(buildPricingRows());
    const sel = ensureSelectedRow(rows);
    renderModelSelect(rows, sel);
    renderDeepDive(rows, sel);
    renderTable(rows, sel);
  }

  function applyPreset(presetId) {
    const preset = getPresets().find(function (p) { return p.id === presetId; });
    if (!preset) return false;
    calcState.presetId = preset.id;
    calcState.inputTokens = preset.inputTokens;
    calcState.outputTokens = preset.outputTokens;
    calcState.requestsPerDay = preset.requestsPerDay;
    calcState.daysPerMonth = preset.daysPerMonth;
    calcState.cachePct = preset.cachePct;
    saveCalcState();
    refresh();
    return true;
  }

  function setState(patch) {
    if (!patch || typeof patch !== 'object') return;
    if (patch.inputTokens !== undefined) calcState.inputTokens = Math.round(clampNum(patch.inputTokens, 100, 1000000, calcState.inputTokens));
    if (patch.outputTokens !== undefined) calcState.outputTokens = Math.round(clampNum(patch.outputTokens, 50, 200000, calcState.outputTokens));
    if (patch.requestsPerDay !== undefined) calcState.requestsPerDay = Math.round(clampNum(patch.requestsPerDay, 1, 100000, calcState.requestsPerDay));
    if (patch.daysPerMonth !== undefined) calcState.daysPerMonth = Math.round(clampNum(patch.daysPerMonth, 1, 31, calcState.daysPerMonth));
    if (patch.cachePct !== undefined) calcState.cachePct = Math.round(clampNum(patch.cachePct, 0, 95, calcState.cachePct));
    if (patch.currency === 'USD' || patch.currency === 'MXN' || patch.currency === 'EUR') calcState.currency = patch.currency;
    if (patch.fxMxn !== undefined) calcState.fxMxn = clampNum(patch.fxMxn, 0.01, 500, calcState.fxMxn);
    if (patch.fxEur !== undefined) calcState.fxEur = clampNum(patch.fxEur, 0.01, 50, calcState.fxEur);
    if (patch.scope === 'flagships' || patch.scope === 'all') calcState.scope = patch.scope;
    if (patch.showLegacy !== undefined) calcState.showLegacy = Boolean(patch.showLegacy);
    if (patch.onlyFav !== undefined) calcState.onlyFav = Boolean(patch.onlyFav);
    if (patch.onlyOwned !== undefined) calcState.onlyOwned = Boolean(patch.onlyOwned);
    if (patch.search !== undefined) calcState.search = String(patch.search);
    if (patch.sortBy !== undefined && ['name', 'input', 'output', 'cache', 'blended', 'aa', 'monthly'].includes(patch.sortBy)) calcState.sortBy = patch.sortBy;
    if (patch.sortDir === 'asc' || patch.sortDir === 'desc') calcState.sortDir = patch.sortDir;
    if (typeof patch.selectedRowKey === 'string') calcState.selectedRowKey = patch.selectedRowKey;
    if (patch.presetId !== undefined) calcState.presetId = patch.presetId;
    saveCalcState();
    refresh();
  }

  function focusPlatform(platformId, modelLabel) {
    const key = platformId + '::flagship';
    let rows = buildPricingRows();
    if (!rows.some(function (r) { return r.platformId === platformId; })) {
      calcState.onlyFav = false;
      calcState.onlyOwned = false;
      calcState.search = '';
      rows = buildPricingRows();
    }

    if (modelLabel) {
      const targetLow = String(modelLabel).trim().toLowerCase();
      let exact = rows.find(function (r) {
        return r.platformId === platformId && r.modelLabel.toLowerCase() === targetLow;
      });
      if (!exact && calcState.scope !== 'all') {
        calcState.scope = 'all';
        rows = buildPricingRows();
        exact = rows.find(function (r) {
          return r.platformId === platformId && r.modelLabel.toLowerCase() === targetLow;
        });
      }
      if (!exact && !calcState.showLegacy) {
        calcState.scope = 'all';
        calcState.showLegacy = true;
        rows = buildPricingRows();
        exact = rows.find(function (r) {
          return r.platformId === platformId && r.modelLabel.toLowerCase() === targetLow;
        });
      }
      if (exact) {
        calcState.selectedRowKey = exact.rowKey;
      } else if (rows.some(function (r) { return r.rowKey === key; })) {
        calcState.selectedRowKey = key;
      } else if (rows.some(function (r) { return r.platformId === platformId; })) {
        calcState.selectedRowKey = rows.find(function (r) { return r.platformId === platformId; }).rowKey;
      }
    } else if (rows.some(function (r) { return r.rowKey === key; })) {
      calcState.selectedRowKey = key;
    } else if (rows.some(function (r) { return r.platformId === platformId; })) {
      calcState.selectedRowKey = rows.find(function (r) { return r.platformId === platformId; }).rowKey;
    }

    saveCalcState();
    refresh();
    const api = getApi();
    if (api && typeof api.setActiveTab === 'function') {
      api.setActiveTab('pricing', { preserveScroll: true });
    }
    const sec = getEl('pricing-section');
    if (sec && typeof sec.scrollIntoView === 'function') {
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function bindPricingEvents() {
    const section = getEl('pricing-section');
    if (!section) return;

    function bindPair(rangeId, numId, key, min, max) {
      const rangeEl = getEl(rangeId);
      const numEl = getEl(numId);
      if (rangeEl) {
        rangeEl.addEventListener('input', function () {
          const val = Math.round(clampNum(rangeEl.value, min, max, calcState[key]));
          calcState[key] = val;
          calcState.presetId = '';
          if (numEl) numEl.value = String(val);
          saveCalcState();
          refresh();
        });
      }
      if (numEl) {
        numEl.addEventListener('input', function () {
          const raw = numEl.value.trim();
          if (!raw) return;
          const val = Math.round(clampNum(raw, min, max, calcState[key]));
          calcState[key] = val;
          calcState.presetId = '';
          saveCalcState();
          refresh();
        });
      }
    }

    bindPair('calc-in-range', 'calc-in-num', 'inputTokens', 100, 1000000);
    bindPair('calc-out-range', 'calc-out-num', 'outputTokens', 50, 200000);
    bindPair('calc-req-range', 'calc-req-num', 'requestsPerDay', 1, 100000);
    bindPair('calc-days-range', 'calc-days-num', 'daysPerMonth', 1, 31);
    bindPair('calc-cache-range', 'calc-cache-num', 'cachePct', 0, 95);

    const curSel = getEl('calc-currency-select');
    if (curSel) {
      curSel.addEventListener('change', function () {
        setState({ currency: curSel.value });
      });
    }

    const fxInput = getEl('calc-fx-input');
    if (fxInput) {
      fxInput.addEventListener('input', function () {
        const val = parseFloat(fxInput.value);
        if (!Number.isFinite(val) || val <= 0) return;
        if (calcState.currency === 'MXN') calcState.fxMxn = val;
        else if (calcState.currency === 'EUR') calcState.fxEur = val;
        saveCalcState();
        refresh();
      });
    }

    const modelSel = getEl('calc-model-select');
    if (modelSel) {
      modelSel.addEventListener('change', function () {
        if (modelSel.value) setState({ selectedRowKey: modelSel.value });
      });
    }

    const searchEl = getEl('pricing-search-input');
    if (searchEl) {
      searchEl.addEventListener('input', function () {
        calcState.search = searchEl.value;
        saveCalcState();
        refresh();
      });
    }

    const estToggle = getEl('calc-estimator-toggle');
    const estBody = getEl('calc-estimator-body');
    const estCaret = getEl('calc-estimator-caret');
    const estText = getEl('calc-estimator-text');
    const estStats = getEl('calc-estimator-stats');
    const applyInBtn = getEl('calc-apply-in-btn');
    const applyOutBtn = getEl('calc-apply-out-btn');

    if (estToggle && estBody) {
      estToggle.addEventListener('click', function () {
        const hidden = estBody.classList.toggle('hidden');
        estToggle.setAttribute('aria-expanded', String(!hidden));
        if (estCaret) estCaret.textContent = hidden ? 'Abrir' : 'Ocultar';
      });
    }

    if (estText && estStats) {
      estText.addEventListener('input', function () {
        const res = estimateTokensFromText(estText.value);
        estStats.textContent = formatInt(res.chars) + ' caracteres · ' + formatInt(res.words) + ' palabras · ~' + formatInt(res.tokens) + ' tokens';
      });
    }

    if (applyInBtn && estText) {
      applyInBtn.addEventListener('click', function () {
        const res = estimateTokensFromText(estText.value);
        if (res.tokens > 0) {
          setState({ inputTokens: Math.max(100, res.tokens), presetId: '' });
          const api = getApi();
          if (api && api.showToast) api.showToast('Entrada actualizada a ~' + formatInt(Math.max(100, res.tokens)) + ' tokens.');
        }
      });
    }

    if (applyOutBtn && estText) {
      applyOutBtn.addEventListener('click', function () {
        const res = estimateTokensFromText(estText.value);
        if (res.tokens > 0) {
          setState({ outputTokens: Math.max(50, res.tokens), presetId: '' });
          const api = getApi();
          if (api && api.showToast) api.showToast('Salida actualizada a ~' + formatInt(Math.max(50, res.tokens)) + ' tokens.');
        }
      });
    }

    section.addEventListener('click', function (ev) {
      const presetBtn = ev.target.closest('[data-calc-preset]');
      if (presetBtn) {
        applyPreset(presetBtn.dataset.calcPreset);
        return;
      }

      const scopeBtn = ev.target.closest('[data-pricing-scope]');
      if (scopeBtn) {
        setState({ scope: scopeBtn.dataset.pricingScope });
        return;
      }

      if (ev.target.closest('#pricing-filter-fav')) {
        setState({ onlyFav: !calcState.onlyFav });
        return;
      }

      if (ev.target.closest('#pricing-filter-owned')) {
        setState({ onlyOwned: !calcState.onlyOwned });
        return;
      }

      if (ev.target.closest('#pricing-show-legacy')) {
        setState({ showLegacy: !calcState.showLegacy, scope: (!calcState.showLegacy ? 'all' : calcState.scope) });
        return;
      }

      const sortBtn = ev.target.closest('[data-price-sort]');
      if (sortBtn) {
        const col = sortBtn.dataset.priceSort;
        if (calcState.sortBy === col) {
          calcState.sortDir = calcState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          calcState.sortBy = col;
          calcState.sortDir = col === 'aa' ? 'desc' : 'asc';
        }
        saveCalcState();
        refresh();
        return;
      }

      const actBtn = ev.target.closest('[data-calc-action]');
      if (actBtn) {
        const action = actBtn.dataset.calcAction;
        if (action === 'detail') {
          const api = getApi();
          if (api && typeof api.openDetail === 'function') api.openDetail(actBtn.dataset.platformId);
        } else if (action === 'copy') {
          copySelectedSummary();
        } else if (action === 'csv') {
          exportCsv();
        }
        return;
      }

      const rowEl = ev.target.closest('[data-select-price-row]');
      if (rowEl) {
        setState({ selectedRowKey: rowEl.dataset.selectPriceRow });
      }
    });
  }

  window.IATLAS_PRICING = {
    focusPlatform: focusPlatform,
    calculateRowCost: calculateRowCost,
    getRows: function (opts) { return sortRows(buildPricingRows(opts)); },
    getState: function () { return Object.assign({}, calcState); },
    setState: setState,
    applyPreset: applyPreset,
    estimateTokensFromText: estimateTokensFromText,
    buildCsv: buildCsv,
    refresh: refresh
  };

  function initPricing() {
    bindPricingEvents();
    refresh();
    window.addEventListener('iatlas:updated', refresh);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initPricing);
  } else {
    initPricing();
  }
})();
