/**
 * =========================================================================
 * IATLAS v1.5 · HISTORIAL AUTOMÁTICO DE CAMBIOS Y ALERTAS DE LANZAMIENTOS
 * - Crea una instantánea base en la primera visita y siembra hitos recientes
 * - En cada sincronización detecta nuevos modelos públicos, cambios de Top,
 *   variaciones de precio API (>= 3%) y cambios de AA Index
 * - Soporta watchlist (Todas / Favoritas / Mi lista), filtros, avisos
 *   opcionales del navegador, exportación JSON y sync en Google Sheets
 * =========================================================================
 */
(function () {
  'use strict';

  const SNAPSHOT_KEY = 'atlas_ia_snapshot_v1';
  const HISTORY_KEY = 'atlas_ia_history_v1';
  const ALERTS_PREFS_KEY = 'atlas_ia_alerts_v1';
  const MAX_HISTORY_EVENTS = 120;

  const DEFAULT_PREFS = {
    scope: 'all',
    trackNewModel: true,
    trackFlagship: true,
    trackPrice: true,
    browserNotify: false,
    lastSeenAt: 0,
    lastCheckAt: 0
  };

  const KIND_META = {
    new_model: { label: 'Nuevo modelo', cls: 'kind-new' },
    flagship_upgrade: { label: 'Cambio de Top', cls: 'kind-flagship' },
    price_drop: { label: 'Baja de precio', cls: 'kind-drop' },
    price_rise: { label: 'Alza de precio', cls: 'kind-rise' },
    aa_change: { label: 'Cambio AA Index', cls: 'kind-aa' },
    launch: { label: 'Lanzamiento', cls: 'kind-launch' }
  };

  let clearArmed = false;
  let clearArmTimer = null;

  const viewState = {
    kind: 'all',
    platformId: 'all',
    search: ''
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function formatDateLabel(ms) {
    try {
      const d = new Date(ms || Date.now());
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    } catch (_) {
      return 'Hoy';
    }
  }

  function formatShortTime(ms) {
    if (!ms) return 'Sin chequeo';
    try {
      const d = new Date(ms);
      return formatDateLabel(ms) + ' · ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return formatDateLabel(ms);
    }
  }

  function dayStamp(ms) {
    const d = new Date(ms || Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function sanitizePrefs(raw) {
    if (!raw || typeof raw !== 'object') return Object.assign({}, DEFAULT_PREFS);
    const scope = (raw.scope === 'favorites' || raw.scope === 'owned') ? raw.scope : 'all';
    return {
      scope: scope,
      trackNewModel: raw.trackNewModel !== false,
      trackFlagship: raw.trackFlagship !== false,
      trackPrice: raw.trackPrice !== false,
      browserNotify: Boolean(raw.browserNotify),
      lastSeenAt: typeof raw.lastSeenAt === 'number' ? raw.lastSeenAt : 0,
      lastCheckAt: typeof raw.lastCheckAt === 'number' ? raw.lastCheckAt : 0
    };
  }

  function sanitizeEvents(raw) {
    if (!Array.isArray(raw)) return [];
    const seenIds = new Set();
    const out = [];
    raw.forEach(function (ev) {
      if (!ev || typeof ev !== 'object' || !ev.id || !ev.title) return;
      const idStr = String(ev.id);
      if (seenIds.has(idStr)) return;
      seenIds.add(idStr);
      out.push({
        id: idStr,
        ts: typeof ev.ts === 'number' ? ev.ts : Date.now(),
        dateLabel: ev.dateLabel ? String(ev.dateLabel) : formatDateLabel(ev.ts),
        platformId: ev.platformId ? String(ev.platformId) : '',
        platformName: ev.platformName ? String(ev.platformName) : 'Plataforma',
        brandColor: ev.brandColor ? String(ev.brandColor) : '#38bdf8',
        kind: KIND_META[ev.kind] ? ev.kind : 'launch',
        title: String(ev.title),
        detail: ev.detail ? String(ev.detail) : '',
        modelName: ev.modelName ? String(ev.modelName) : '',
        unread: Boolean(ev.unread),
        source: ev.source ? String(ev.source) : 'auto'
      });
    });
    out.sort(function (a, b) { return b.ts - a.ts; });
    return out.slice(0, MAX_HISTORY_EVENTS);
  }

  let historyEvents = sanitizeEvents(readJson(HISTORY_KEY, []));
  let alertPrefs = sanitizePrefs(readJson(ALERTS_PREFS_KEY, null));

  function getApi() {
    return window.IATLAS_API || null;
  }

  function buildSnapshotFromPlatforms(platformsList) {
    const api = getApi();
    const now = Date.now();
    const snap = {};
    (platformsList || []).forEach(function (tool) {
      if (!tool || !tool.id) return;
      const avail = api && typeof api.getAvailableModels === 'function'
        ? api.getAvailableModels(tool.id)
        : [];
      const activeNames = avail
        .filter(function (m) { return m.isActive !== false; })
        .map(function (m) { return m.name; });
      const ep = api && typeof api.getEffectivePricing === 'function'
        ? api.getEffectivePricing(tool.id)
        : null;
      snap[tool.id] = {
        model: tool.model || (activeNames[0] || ''),
        activeModelNames: activeNames,
        inputPerM: ep ? ep.inputPerM : null,
        outputPerM: ep ? ep.outputPerM : null,
        blendedPerM: ep ? ep.blendedPerM : null,
        aaIndex: typeof tool.aaIndex === 'number' ? tool.aaIndex : null,
        releaseDate: tool.releaseDate || '',
        capturedAt: now
      };
    });
    return snap;
  }

  function buildSeedEvents(liveCache) {
    const api = getApi();
    const platforms = api && typeof api.getPlatforms === 'function' ? api.getPlatforms() : [];
    const byId = {};
    platforms.forEach(function (p) { byId[p.id] = p; });

    if (liveCache && Array.isArray(liveCache.radarItems) && liveCache.radarItems.length > 0) {
      return liveCache.radarItems.slice(0, 8).map(function (item) {
        const plat = byId[item.primaryToolId];
        const ts = item.created ? item.created * 1000 : Date.now();
        return {
          id: 'radar|' + (item.primaryToolId || 'ia') + '|' + (item.modelId || item.modelName),
          ts: ts,
          dateLabel: formatDateLabel(ts),
          platformId: item.primaryToolId || '',
          platformName: plat ? plat.name : item.labLabel,
          brandColor: plat ? plat.brandColor : '#38bdf8',
          kind: 'launch',
          title: 'Lanzamiento: ' + item.modelName,
          detail: (item.pricingText ? ('API: ' + item.pricingText) : 'Modelo detectado en OpenRouter') +
            (item.contextLength ? (' · Contexto: ' + Math.round(item.contextLength / 1000) + 'K') : ''),
          modelName: item.modelName,
          unread: false,
          source: 'radar'
        };
      });
    }

    const baseSeeds = (window.IATLAS_DATA && Array.isArray(window.IATLAS_DATA.INITIAL_HISTORY_EVENTS))
      ? window.IATLAS_DATA.INITIAL_HISTORY_EVENTS
      : [];
    return sanitizeEvents(baseSeeds);
  }

  function fmtUsd(v) {
    const api = getApi();
    if (api && typeof api.formatUsdPerM === 'function') return api.formatUsdPerM(v);
    return '$' + Number(v).toFixed(2);
  }

  function detectDiffs(prevSnap, platformsList, liveCache, opts) {
    const now = (opts && typeof opts.now === 'number') ? opts.now : Date.now();
    const today = dayStamp(now);
    const nextSnap = buildSnapshotFromPlatforms(platformsList);
    const detected = [];

    if (!prevSnap || typeof prevSnap !== 'object' || Object.keys(prevSnap).length === 0) {
      return { nextSnap: nextSnap, events: detected, isBaseline: true };
    }

    const existingIds = new Set(historyEvents.map(function (e) { return e.id; }));

    function pushEvent(ev) {
      if (existingIds.has(ev.id)) return;
      existingIds.add(ev.id);
      detected.push(ev);
    }

    (platformsList || []).forEach(function (tool) {
      const prev = prevSnap[tool.id];
      const next = nextSnap[tool.id];
      if (!prev || !next) return;

      // 1. Nuevos modelos públicos disponibles
      const prevSet = new Set((prev.activeModelNames || []).map(function (n) { return String(n).toLowerCase(); }));
      (next.activeModelNames || []).forEach(function (modelName) {
        if (!prevSet.has(String(modelName).toLowerCase())) {
          pushEvent({
            id: 'new_model|' + tool.id + '|' + modelName + '|' + today,
            ts: now,
            dateLabel: formatDateLabel(now),
            platformId: tool.id,
            platformName: tool.name,
            brandColor: tool.brandColor || '#38bdf8',
            kind: 'new_model',
            title: 'Nuevo modelo en ' + tool.name + ': ' + modelName,
            detail: 'Se incorporó a la lista de modelos públicos disponibles.',
            modelName: modelName,
            unread: true,
            source: (opts && opts.source) || 'auto'
          });
        }
      });

      // 2. Cambio de modelo Top público
      if (prev.model && next.model && prev.model.toLowerCase() !== next.model.toLowerCase()) {
        pushEvent({
          id: 'flagship_upgrade|' + tool.id + '|' + next.model + '|' + today,
          ts: now,
          dateLabel: formatDateLabel(now),
          platformId: tool.id,
          platformName: tool.name,
          brandColor: tool.brandColor || '#38bdf8',
          kind: 'flagship_upgrade',
          title: 'Cambio de Top en ' + tool.name + ': ' + next.model,
          detail: 'Antes: ' + prev.model + ' -> Ahora: ' + next.model + '.',
          modelName: next.model,
          unread: true,
          source: (opts && opts.source) || 'auto'
        });
      }

      // 3. Variación de precio API >= 3%
      if (typeof prev.blendedPerM === 'number' && prev.blendedPerM > 0 &&
          typeof next.blendedPerM === 'number' && next.blendedPerM >= 0) {
        const pct = ((next.blendedPerM - prev.blendedPerM) / prev.blendedPerM) * 100;
        if (Math.abs(pct) >= 3) {
          const isDrop = pct < 0;
          const kind = isDrop ? 'price_drop' : 'price_rise';
          const pctLabel = (pct > 0 ? '+' : '') + pct.toFixed(1) + '%';
          pushEvent({
            id: kind + '|' + tool.id + '|' + next.model + '|' + today,
            ts: now,
            dateLabel: formatDateLabel(now),
            platformId: tool.id,
            platformName: tool.name,
            brandColor: tool.brandColor || '#38bdf8',
            kind: kind,
            title: (isDrop ? 'Baja de precio API en ' : 'Alza de precio API en ') + tool.name + ' (' + pctLabel + ')',
            detail: 'Mix 3:1: ' + fmtUsd(prev.blendedPerM) + ' -> ' + fmtUsd(next.blendedPerM) + ' por 1M (' + next.model + ').',
            modelName: next.model,
            unread: true,
            source: (opts && opts.source) || 'auto'
          });
        }
      }

      // 4. Cambio numérico en AA Index
      if (typeof prev.aaIndex === 'number' && typeof next.aaIndex === 'number' && prev.aaIndex !== next.aaIndex) {
        const diff = next.aaIndex - prev.aaIndex;
        pushEvent({
          id: 'aa_change|' + tool.id + '|' + next.aaIndex + '|' + today,
          ts: now,
          dateLabel: formatDateLabel(now),
          platformId: tool.id,
          platformName: tool.name,
          brandColor: tool.brandColor || '#38bdf8',
          kind: 'aa_change',
          title: 'AA Index actualizado en ' + tool.name + ': ' + next.aaIndex + ' pts (' + (diff > 0 ? '+' : '') + diff + ')',
          detail: 'Antes: ' + prev.aaIndex + ' pts -> Ahora: ' + next.aaIndex + ' pts.',
          modelName: next.model,
          unread: true,
          source: (opts && opts.source) || 'auto'
        });
      }
    });

    return { nextSnap: nextSnap, events: detected, isBaseline: false };
  }

  function matchesAlertPrefs(ev) {
    if (!ev) return false;
    const api = getApi();
    if (alertPrefs.scope === 'favorites') {
      if (!api || typeof api.isFavorite !== 'function' || !api.isFavorite(ev.platformId)) return false;
    } else if (alertPrefs.scope === 'owned') {
      if (!api || typeof api.isOwned !== 'function' || !api.isOwned(ev.platformId)) return false;
    }
    if (ev.kind === 'new_model' || ev.kind === 'launch') return alertPrefs.trackNewModel;
    if (ev.kind === 'flagship_upgrade' || ev.kind === 'aa_change') return alertPrefs.trackFlagship;
    if (ev.kind === 'price_drop' || ev.kind === 'price_rise') return alertPrefs.trackPrice;
    return true;
  }

  function getUnreadAlerts() {
    return historyEvents.filter(function (ev) {
      return ev.unread && matchesAlertPrefs(ev);
    });
  }

  function maybeNotifyBrowser(newEvents) {
    if (!alertPrefs.browserNotify) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const relevant = newEvents.filter(matchesAlertPrefs);
    if (!relevant.length) return;
    try {
      const first = relevant[0];
      const body = relevant.length === 1
        ? (first.title + (first.detail ? '\n' + first.detail : ''))
        : (relevant.length + ' cambios nuevos detectados (ej. ' + first.title + ').');
      new Notification('IAtlas · Alertas de modelos', { body: body });
    } catch (_) {}
  }

  function recordSync(platformsList, liveCache, opts) {
    const prevSnap = readJson(SNAPSHOT_KEY, null);
    const res = detectDiffs(prevSnap, platformsList, liveCache, opts);
    writeJson(SNAPSHOT_KEY, res.nextSnap);
    alertPrefs.lastCheckAt = Date.now();
    writeJson(ALERTS_PREFS_KEY, alertPrefs);

    if (res.isBaseline && historyEvents.length === 0) {
      historyEvents = sanitizeEvents(buildSeedEvents(liveCache));
      writeJson(HISTORY_KEY, historyEvents);
    } else if (res.events.length > 0) {
      historyEvents = sanitizeEvents(res.events.concat(historyEvents));
      writeJson(HISTORY_KEY, historyEvents);
      maybeNotifyBrowser(res.events);
      const api = getApi();
      if (api && typeof api.triggerCloudAutoSave === 'function') api.triggerCloudAutoSave();
    }

    refresh();
    return res.events;
  }

  function markAllRead() {
    let changed = false;
    historyEvents.forEach(function (ev) {
      if (ev.unread) {
        ev.unread = false;
        changed = true;
      }
    });
    alertPrefs.lastSeenAt = Date.now();
    writeJson(HISTORY_KEY, historyEvents);
    writeJson(ALERTS_PREFS_KEY, alertPrefs);
    refresh();
    if (changed) {
      const api = getApi();
      if (api && typeof api.triggerCloudAutoSave === 'function') api.triggerCloudAutoSave();
      if (api && typeof api.showToast === 'function') api.showToast('Alertas marcadas como leídas.');
    }
  }

  function setAlertPrefs(patch) {
    if (!patch || typeof patch !== 'object') return;
    alertPrefs = sanitizePrefs(Object.assign({}, alertPrefs, patch));
    writeJson(ALERTS_PREFS_KEY, alertPrefs);
    refresh();
    const api = getApi();
    if (api && typeof api.triggerCloudAutoSave === 'function') api.triggerCloudAutoSave();
  }

  function getCloudData() {
    return {
      historyEvents: historyEvents.slice(0, 60),
      alertPrefs: Object.assign({}, alertPrefs)
    };
  }

  function applyCloudData(data) {
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.historyEvents) && data.historyEvents.length > 0) {
      historyEvents = sanitizeEvents(data.historyEvents.concat(historyEvents));
      writeJson(HISTORY_KEY, historyEvents);
    }
    if (data.alertPrefs && typeof data.alertPrefs === 'object') {
      alertPrefs = sanitizePrefs(Object.assign({}, alertPrefs, data.alertPrefs));
      writeJson(ALERTS_PREFS_KEY, alertPrefs);
    }
    refresh();
  }

  function exportHistoryJson() {
    const api = getApi();
    try {
      const payload = {
        app: 'IAtlas',
        section: 'Historial y Alertas',
        exportedAt: new Date().toISOString(),
        alertPrefs: alertPrefs,
        events: historyEvents
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'iatlas_historial.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (api && api.showToast) api.showToast('Historial JSON exportado (' + historyEvents.length + ' eventos).');
    } catch (_) {
      if (api && api.showToast) api.showToast('No se pudo exportar el historial.');
    }
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function renderHeaderAndBanner() {
    const unread = getUnreadAlerts();
    const count = unread.length;

    const pill = getEl('header-alerts-pill');
    const badge = getEl('header-alerts-badge');
    const navBadge = getEl('nav-tab-alerts-badge');
    if (pill) pill.classList.toggle('has-unread', count > 0);
    if (badge) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.toggle('hidden', count === 0);
    }
    if (navBadge) {
      navBadge.textContent = count > 99 ? '99+' : String(count);
      navBadge.classList.toggle('hidden', count === 0);
    }

    const banner = getEl('launch-alert-banner');
    const bannerText = getEl('launch-alert-text');
    if (banner && bannerText) {
      if (count > 0) {
        banner.classList.remove('hidden');
        bannerText.textContent = count === 1
          ? ('1 novedad detectada: ' + unread[0].title)
          : (count + ' novedades detectadas en tus plataformas (reciente: ' + unread[0].title + ').');
      } else {
        banner.classList.add('hidden');
      }
    }
  }

  function getFilteredEvents() {
    const q = viewState.search.trim().toLowerCase();
    return historyEvents.filter(function (ev) {
      if (viewState.kind === 'unread' && !(ev.unread && matchesAlertPrefs(ev))) return false;
      else if (viewState.kind === 'price' && ev.kind !== 'price_drop' && ev.kind !== 'price_rise') return false;
      else if (viewState.kind === 'flagship' && ev.kind !== 'flagship_upgrade' && ev.kind !== 'aa_change') return false;
      else if (viewState.kind === 'new_model' && ev.kind !== 'new_model') return false;
      else if (viewState.kind === 'launch' && ev.kind !== 'launch') return false;

      if (viewState.platformId !== 'all' && ev.platformId !== viewState.platformId) return false;

      if (q) {
        const hay = (ev.platformName + ' ' + ev.title + ' ' + ev.detail + ' ' + ev.modelName).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderHistorySection() {
    const section = getEl('history-section');
    if (!section) return;

    const api = getApi();
    const platforms = api && typeof api.getPlatforms === 'function' ? api.getPlatforms() : [];
    const unreadCount = getUnreadAlerts().length;
    const launchCount = historyEvents.filter(function (e) { return e.kind === 'launch' || e.kind === 'new_model'; }).length;

    const kpiGrid = getEl('history-kpi-grid');
    if (kpiGrid) {
      kpiGrid.innerHTML =
        '<div class="wl-cell"><span class="wl-label">Eventos</span><strong class="wl-val">' + historyEvents.length + '</strong></div>' +
        '<div class="wl-cell"><span class="wl-label">Sin leer</span><strong class="wl-val' + (unreadCount > 0 ? ' cyan' : '') + '">' + unreadCount + '</strong></div>' +
        '<div class="wl-cell"><span class="wl-label">Lanzamientos</span><strong class="wl-val">' + launchCount + '</strong></div>' +
        '<div class="wl-cell"><span class="wl-label">Último chequeo</span><strong class="wl-val history-time-val">' + escapeHtml(formatShortTime(alertPrefs.lastCheckAt)) + '</strong></div>';
    }

    const kindChips = getEl('history-kind-chips');
    if (kindChips) {
      const defs = [
        { id: 'all', label: 'Todos (' + historyEvents.length + ')' },
        { id: 'unread', label: 'Sin leer (' + unreadCount + ')' },
        { id: 'new_model', label: 'Nuevos modelos' },
        { id: 'flagship', label: 'Cambios de Top' },
        { id: 'price', label: 'Precios API' },
        { id: 'launch', label: 'Lanzamientos' }
      ];
      kindChips.innerHTML = defs.map(function (d) {
        const cls = viewState.kind === d.id ? ' active-cyan' : '';
        return '<button type="button" class="chip' + cls + '" data-history-kind="' + d.id + '">' + escapeHtml(d.label) + '</button>';
      }).join('');
    }

    const platSel = getEl('history-platform-filter');
    if (platSel) {
      const prevVal = viewState.platformId;
      const opts = ['<option value="all">Todas las plataformas</option>'];
      platforms.forEach(function (p) {
        opts.push('<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.name) + '</option>');
      });
      platSel.innerHTML = opts.join('');
      platSel.value = prevVal;
    }

    const feedList = getEl('history-feed-list');
    if (feedList) {
      const filtered = getFilteredEvents();
      if (!filtered.length) {
        feedList.innerHTML = '<div class="history-empty">No hay eventos que coincidan con este filtro.</div>';
      } else {
        feedList.innerHTML = filtered.map(function (ev) {
          const km = KIND_META[ev.kind] || KIND_META.launch;
          return (
            '<article class="history-event-row' + (ev.unread ? ' is-unread' : '') + '">' +
              '<div class="history-event-dot" style="background:' + escapeHtml(ev.brandColor) + ';"></div>' +
              '<div class="history-event-body">' +
                '<div class="history-event-top">' +
                  '<span class="history-kind-badge ' + km.cls + '">' + escapeHtml(km.label) + '</span>' +
                  '<span class="history-event-plat">' + escapeHtml(ev.platformName) + '</span>' +
                  (ev.unread ? '<span class="history-unread-pill">Nuevo</span>' : '') +
                  '<span class="history-event-date">' + escapeHtml(ev.dateLabel) + '</span>' +
                '</div>' +
                '<h4 class="history-event-title">' + escapeHtml(ev.title) + '</h4>' +
                (ev.detail ? '<p class="history-event-detail">' + escapeHtml(ev.detail) + '</p>' : '') +
              '</div>' +
              (ev.platformId
                ? '<button type="button" class="btn-secondary calc-est-btn" data-open-detail="' + escapeHtml(ev.platformId) + '">Ver ficha</button>'
                : '') +
            '</article>'
          );
        }).join('');
      }
    }

    const scopePills = getEl('history-scope-pills');
    if (scopePills) {
      const scopes = [
        { id: 'all', label: 'Todas (25)' },
        { id: 'favorites', label: 'Solo Favoritas' },
        { id: 'owned', label: 'Solo mi lista' }
      ];
      scopePills.innerHTML = scopes.map(function (s) {
        const cls = alertPrefs.scope === s.id ? ' active-violet' : '';
        return '<button type="button" class="chip' + cls + '" data-alert-scope="' + s.id + '">' + escapeHtml(s.label) + '</button>';
      }).join('');
    }

    const cbNew = getEl('alert-type-new');
    const cbFlag = getEl('alert-type-flagship');
    const cbPrice = getEl('alert-type-price');
    if (cbNew) cbNew.checked = alertPrefs.trackNewModel;
    if (cbFlag) cbFlag.checked = alertPrefs.trackFlagship;
    if (cbPrice) cbPrice.checked = alertPrefs.trackPrice;

    const notifyBtn = getEl('alert-browser-notify-btn');
    const notifyStatus = getEl('alert-browser-notify-status');
    if (notifyBtn && notifyStatus) {
      const supported = typeof Notification !== 'undefined';
      if (!supported) {
        notifyBtn.disabled = true;
        notifyStatus.textContent = 'No soportados en este navegador';
      } else if (Notification.permission === 'denied') {
        notifyBtn.disabled = true;
        notifyStatus.textContent = 'Bloqueados por el navegador';
      } else if (alertPrefs.browserNotify && Notification.permission === 'granted') {
        notifyBtn.disabled = false;
        notifyBtn.textContent = 'Desactivar avisos';
        notifyStatus.textContent = 'Activos';
      } else {
        notifyBtn.disabled = false;
        notifyBtn.textContent = 'Activar avisos del navegador';
        notifyStatus.textContent = 'Desactivados';
      }
    }

    const radarBox = getEl('history-radar-top5');
    if (radarBox) {
      const top5 = platforms
        .filter(function (p) { return p.category === 'Asistentes' && typeof p.aaIndex === 'number' && !p.isMultiModel; })
        .sort(function (a, b) { return (b.aaExact || b.aaIndex) - (a.aaExact || a.aaIndex); })
        .slice(0, 5);
      radarBox.innerHTML = top5.map(function (p, i) {
        return (
          '<button type="button" class="history-radar-row" data-open-detail="' + escapeHtml(p.id) + '">' +
            '<span class="history-radar-rank">#' + (i + 1) + '</span>' +
            '<span class="history-radar-name">' + escapeHtml(p.name) + ' <small>' + escapeHtml(p.model) + '</small></span>' +
            '<span class="history-radar-score">' + p.aaIndex + ' pts</span>' +
          '</button>'
        );
      }).join('');
    }
  }

  function refresh() {
    renderHeaderAndBanner();
    renderHistorySection();
  }

  function bindEvents() {
    const dismissBtn = getEl('launch-alert-dismiss-btn');
    if (dismissBtn) dismissBtn.addEventListener('click', markAllRead);

    const markBtn = getEl('history-mark-read-btn');
    if (markBtn) markBtn.addEventListener('click', markAllRead);

    const exportBtn = getEl('history-export-btn');
    if (exportBtn) exportBtn.addEventListener('click', exportHistoryJson);

    const clearBtn = getEl('history-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!clearArmed) {
          clearArmed = true;
          clearBtn.textContent = 'Confirmar limpieza';
          clearTimeout(clearArmTimer);
          clearArmTimer = setTimeout(function () {
            clearArmed = false;
            clearBtn.textContent = 'Limpiar historial';
          }, 3500);
          return;
        }
        clearTimeout(clearArmTimer);
        clearArmed = false;
        clearBtn.textContent = 'Limpiar historial';
        historyEvents = [];
        writeJson(HISTORY_KEY, historyEvents);
        refresh();
        const api = getApi();
        if (api && typeof api.showToast === 'function') api.showToast('Historial limpiado.');
      });
    }

    const platSel = getEl('history-platform-filter');
    if (platSel) {
      platSel.addEventListener('change', function () {
        viewState.platformId = platSel.value || 'all';
        renderHistorySection();
      });
    }

    const searchInput = getEl('history-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        viewState.search = searchInput.value;
        renderHistorySection();
      });
    }

    const cbNew = getEl('alert-type-new');
    if (cbNew) cbNew.addEventListener('change', function () { setAlertPrefs({ trackNewModel: cbNew.checked }); });
    const cbFlag = getEl('alert-type-flagship');
    if (cbFlag) cbFlag.addEventListener('change', function () { setAlertPrefs({ trackFlagship: cbFlag.checked }); });
    const cbPrice = getEl('alert-type-price');
    if (cbPrice) cbPrice.addEventListener('change', function () { setAlertPrefs({ trackPrice: cbPrice.checked }); });

    const notifyBtn = getEl('alert-browser-notify-btn');
    if (notifyBtn) {
      notifyBtn.addEventListener('click', function () {
        if (typeof Notification === 'undefined') return;
        if (alertPrefs.browserNotify && Notification.permission === 'granted') {
          setAlertPrefs({ browserNotify: false });
          return;
        }
        Notification.requestPermission().then(function (perm) {
          setAlertPrefs({ browserNotify: perm === 'granted' });
        }).catch(function () {});
      });
    }

    const section = getEl('history-section');
    if (section) {
      section.addEventListener('click', function (ev) {
        const kindBtn = ev.target.closest('[data-history-kind]');
        if (kindBtn) {
          viewState.kind = kindBtn.dataset.historyKind;
          renderHistorySection();
          return;
        }
        const scopeBtn = ev.target.closest('[data-alert-scope]');
        if (scopeBtn) {
          setAlertPrefs({ scope: scopeBtn.dataset.alertScope });
        }
      });
    }
  }

  window.IATLAS_HISTORY = {
    recordSync: recordSync,
    detectDiffs: detectDiffs,
    getEvents: function () { return historyEvents.slice(); },
    getUnreadAlerts: getUnreadAlerts,
    markAllRead: markAllRead,
    setAlertPrefs: setAlertPrefs,
    getAlertPrefs: function () { return Object.assign({}, alertPrefs); },
    getCloudData: getCloudData,
    applyCloudData: applyCloudData,
    refresh: refresh
  };

  function initHistory() {
    bindEvents();
    const api = getApi();
    if (api && typeof api.getPlatforms === 'function') {
      const prevSnap = readJson(SNAPSHOT_KEY, null);
      if (!prevSnap || historyEvents.length === 0) {
        recordSync(api.getPlatforms(), api.getLiveCache ? api.getLiveCache() : null, { source: 'init' });
      } else {
        refresh();
      }
    } else {
      refresh();
    }
    window.addEventListener('iatlas:updated', function () {
      refresh();
    });
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initHistory);
  } else {
    initHistory();
  }
})();
