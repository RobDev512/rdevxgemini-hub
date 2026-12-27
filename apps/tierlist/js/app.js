/**
 * =========================================================================
 * TIER LIST MAKER v1.0 · LÓGICA PRINCIPAL (RDev × Gemini • Hub)
 * - Filas personalizables (etiqueta, color, orden, añadir/quitar)
 * - Tarjetas de texto e imágenes locales (subir, arrastrar archivo o Ctrl+V)
 * - Drag & Drop entre filas/bandeja + modal de movimiento rápido para móvil
 * - Exportación nativa a imagen .png en alta definición (2x Canvas)
 * - Auto-Sync Admin en Google Sheets (App_tierlist)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE = window.TIER_STORAGE;
  let state = STORAGE.getDefaultState();
  let draggedInfo = null; // { zoneId, itemId }
  let activeQuickCard = null; // { zoneId, itemId }

  const el = {
    editableTitle: document.getElementById('editable-title'),
    exportPngBtn: document.getElementById('export-png-btn'),
    copyWhatsappBtn: document.getElementById('copy-whatsapp-btn'),
    resetRanksBtn: document.getElementById('reset-ranks-btn'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    openDataBtn: document.getElementById('open-data-btn'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    styleSquareBtn: document.getElementById('style-square-btn'),
    stylePillBtn: document.getElementById('style-pill-btn'),
    addTierBtn: document.getElementById('add-tier-btn'),
    tiersContainer: document.getElementById('tiers-container'),

    poolCount: document.getElementById('pool-count'),
    addCardForm: document.getElementById('add-card-form'),
    cardTextInput: document.getElementById('card-text-input'),
    uploadImagesBtn: document.getElementById('upload-images-btn'),
    uploadImagesInput: document.getElementById('upload-images-input'),
    bulkToggleBtn: document.getElementById('bulk-toggle-btn'),
    bulkBox: document.getElementById('bulk-box'),
    bulkTextarea: document.getElementById('bulk-textarea'),
    bulkAddBtn: document.getElementById('bulk-add-btn'),
    poolDropzone: document.getElementById('pool-dropzone'),
    poolEmptyHint: document.getElementById('pool-empty-hint'),

    quickRankModal: document.getElementById('quick-rank-modal'),
    qrCloseX: document.getElementById('qr-close-x'),
    qrTextInput: document.getElementById('qr-text-input'),
    qrTiersGrid: document.getElementById('qr-tiers-grid'),
    qrSaveTextBtn: document.getElementById('qr-save-text-btn'),
    qrDeleteBtn: document.getElementById('qr-delete-btn'),

    dataModal: document.getElementById('data-modal'),
    dataCloseX: document.getElementById('data-close-x'),
    tierCloudBox: document.getElementById('tier-cloud-box'),
    tierCloudStatus: document.getElementById('tier-cloud-status'),
    tierCloudSaveBtn: document.getElementById('tier-cloud-save-btn'),
    tierCloudLoadBtn: document.getElementById('tier-cloud-load-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),

    toastContainer: document.getElementById('toast-container'),
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isAdminMode() {
    return Boolean(window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin());
  }

  function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2';
    toast.textContent = msg;
    el.toastContainer.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.remove('opacity-0', 'translate-y-2'); });
    setTimeout(function () {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(function () { toast.remove(); }, 300);
    }, 2800);
  }

  function setCloudStatus(kind, text) {
    if (!el.tierCloudStatus) return;
    const map = {
      online: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300',
      syncing: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200',
      warn: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200',
    };
    el.tierCloudStatus.className = map[kind] || map.online;
    el.tierCloudStatus.textContent = text;
  }

  const tierHistory = { undo: [], redo: [], lastSnap: null, restoring: false };

  function recordTierHistory() {
    if (tierHistory.restoring) return;
    const cur = JSON.stringify({ title: state.title, cardStyle: state.cardStyle, tiers: state.tiers, pool: state.pool });
    if (tierHistory.lastSnap && tierHistory.lastSnap !== cur) {
      tierHistory.undo.push(tierHistory.lastSnap);
      if (tierHistory.undo.length > 35) tierHistory.undo.shift();
      tierHistory.redo.length = 0;
    }
    tierHistory.lastSnap = cur;
  }

  function applyTierSnapshot(raw) {
    try {
      const snap = JSON.parse(raw);
      tierHistory.restoring = true;
      state.title = snap.title;
      state.cardStyle = snap.cardStyle;
      state.tiers = snap.tiers;
      state.pool = snap.pool;
      tierHistory.lastSnap = raw;
      saveState();
      renderAll();
    } finally {
      tierHistory.restoring = false;
    }
  }

  function undoTier() {
    if (!tierHistory.undo.length) return;
    tierHistory.redo.push(tierHistory.lastSnap || JSON.stringify({ title: state.title, cardStyle: state.cardStyle, tiers: state.tiers, pool: state.pool }));
    applyTierSnapshot(tierHistory.undo.pop());
    showToast('Cambio deshecho.');
  }

  function redoTier() {
    if (!tierHistory.redo.length) return;
    tierHistory.undo.push(tierHistory.lastSnap || JSON.stringify({ title: state.title, cardStyle: state.cardStyle, tiers: state.tiers, pool: state.pool }));
    applyTierSnapshot(tierHistory.redo.pop());
    showToast('Cambio rehecho.');
  }

  function saveState() {
    recordTierHistory();
    const ok = STORAGE.saveState(state);
    if (!ok) showToast('Advertencia: almacenamiento local lleno. Quita algunas imágenes.');
    if (isAdminMode() && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
      window.RDEV_CLOUD.scheduleAutoSave(
        'tierlist',
        function () { return state; },
        {
          onStart: function () { setCloudStatus('syncing', 'Auto-Sync...'); },
          onSuccess: function () { setCloudStatus('online', 'Auto-Sync OK'); },
          onError: function () { setCloudStatus('warn', 'Error Sync'); },
        },
        2400
      );
    }
  }

  function getZoneList(zoneId) {
    if (zoneId === 'pool') return state.pool;
    const tier = state.tiers.find(function (t) { return t.id === zoneId; });
    return tier ? tier.items : null;
  }

  function buildCardHtml(item, zoneId) {
    const isPill = state.cardStyle === 'pill';
    const cls = 'tier-card ' + (isPill ? 'is-pill' : 'is-square');
    const bgStyle = item.image ? '' : (' style="background:' + escapeHtml(item.color || '#1e293b') + ';"');
    let inner = '';
    if (isPill) {
      inner = (item.image ? '<img src="' + item.image + '" alt="" />' : '') +
              '<span class="card-text-only">' + escapeHtml(item.text || 'Imagen') + '</span>';
    } else if (item.image) {
      inner = '<img src="' + item.image + '" alt="" />' +
              (item.text ? '<span class="card-caption-overlay">' + escapeHtml(item.text) + '</span>' : '');
    } else {
      inner = '<span class="card-text-only">' + escapeHtml(item.text || '') + '</span>';
    }
    return (
      '<div class="' + cls + '" draggable="true" data-card-id="' + escapeHtml(item.id) + '" data-zone-id="' + escapeHtml(zoneId) + '"' + bgStyle + ' title="Arrastra para mover o haz clic para opciones">' +
        inner +
      '</div>'
    );
  }

  function renderStyleToggle() {
    const sq = state.cardStyle === 'square';
    el.styleSquareBtn.className = sq
      ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition bg-cyan-500/25 border border-cyan-400/45 text-cyan-200'
      : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white';
    el.stylePillBtn.className = !sq
      ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition bg-cyan-500/25 border border-cyan-400/45 text-cyan-200'
      : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white';
  }

  function renderAll() {
    el.editableTitle.textContent = state.title;
    renderStyleToggle();

    el.tiersContainer.innerHTML = state.tiers.map(function (tier, idx) {
      return (
        '<div class="tier-row" data-tier-id="' + escapeHtml(tier.id) + '">' +
          '<div class="tier-label-cell" contenteditable="true" spellcheck="false" data-tier-label="' + escapeHtml(tier.id) + '" style="background:' + escapeHtml(tier.color) + ';" title="Clic para renombrar fila">' +
            escapeHtml(tier.label) +
          '</div>' +
          '<div class="tier-dropzone" data-drop-zone="' + escapeHtml(tier.id) + '">' +
            tier.items.map(function (it) { return buildCardHtml(it, tier.id); }).join('') +
          '</div>' +
          '<div class="tier-actions">' +
            '<button type="button" class="tier-row-btn" data-tier-up="' + idx + '" title="Subir fila"' + (idx === 0 ? ' disabled style="opacity:0.28;"' : '') + '>' +
              '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg>' +
            '</button>' +
            '<button type="button" class="tier-row-btn" data-tier-color="' + idx + '" title="Cambiar color">' +
              '<span class="w-3 h-3 rounded-full border border-white/40" style="background:' + escapeHtml(tier.color) + ';"></span>' +
            '</button>' +
            '<button type="button" class="tier-row-btn" data-tier-down="' + idx + '" title="Bajar fila"' + (idx === state.tiers.length - 1 ? ' disabled style="opacity:0.28;"' : '') + '>' +
              '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>' +
            '</button>' +
            '<button type="button" class="tier-row-btn is-danger" data-tier-del="' + idx + '" title="Eliminar fila (devuelve elementos a bandeja)">' +
              '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    el.poolCount.textContent = String(state.pool.length);
    if (!state.pool.length) {
      el.poolDropzone.innerHTML = '<p id="pool-empty-hint" class="w-full py-6 text-center text-xs text-slate-500">Agrega tarjetas de texto o sube imágenes locales para empezar a clasificar.</p>';
    } else {
      el.poolDropzone.innerHTML = state.pool.map(function (it) { return buildCardHtml(it, 'pool'); }).join('');
    }
  }

  function moveCard(fromZoneId, itemId, toZoneId, beforeItemId) {
    const src = getZoneList(fromZoneId);
    const dst = getZoneList(toZoneId);
    if (!src || !dst) return;
    const sIdx = src.findIndex(function (x) { return x.id === itemId; });
    if (sIdx === -1) return;
    const item = src.splice(sIdx, 1)[0];

    if (beforeItemId && beforeItemId !== itemId) {
      const bIdx = dst.findIndex(function (x) { return x.id === beforeItemId; });
      if (bIdx !== -1) {
        dst.splice(bIdx, 0, item);
        saveState();
        renderAll();
        return;
      }
    }
    dst.push(item);
    saveState();
    renderAll();
  }

  function addTextItem(text) {
    const clean = String(text || '').trim().slice(0, 48);
    if (!clean) return;
    const color = STORAGE.CARD_COLORS[Math.floor(Math.random() * STORAGE.CARD_COLORS.length)];
    state.pool.push({
      id: 'it_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      text: clean,
      image: '',
      color: color,
    });
    saveState();
    renderAll();
  }

  async function addImageFiles(fileList) {
    const files = Array.prototype.slice.call(fileList || []).filter(function (f) {
      return f && f.type && f.type.startsWith('image/');
    });
    if (!files.length) return;
    let added = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        const dataUrl = await STORAGE.compressImageFile(files[i], 240);
        const rawName = (files[i].name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        state.pool.push({
          id: 'im_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 5),
          text: rawName && rawName !== 'image' ? rawName.slice(0, 32) : '',
          image: dataUrl,
          color: '#1e293b',
        });
        added++;
      } catch (_) {}
    }
    if (added > 0) {
      saveState();
      renderAll();
      showToast(added + (added === 1 ? ' imagen añadida.' : ' imágenes añadidas.'));
    }
  }

  function openQuickRankModal(zoneId, itemId) {
    const list = getZoneList(zoneId);
    const item = list && list.find(function (x) { return x.id === itemId; });
    if (!item) return;
    activeQuickCard = { zoneId: zoneId, itemId: itemId };
    el.qrTextInput.value = item.text || '';

    const btns = state.tiers.map(function (t) {
      const isCur = zoneId === t.id;
      return '<button type="button" data-qr-move="' + escapeHtml(t.id) + '" class="py-2 px-2 rounded-xl font-black text-xs text-slate-950 transition active:scale-95 truncate" style="background:' + escapeHtml(t.color) + ';' + (isCur ? 'box-shadow:0 0 0 2px #fff;' : '') + '">' + escapeHtml(t.label) + '</button>';
    });
    btns.push('<button type="button" data-qr-move="pool" class="py-2 px-2 rounded-xl font-bold text-xs bg-slate-800 border border-slate-600 text-slate-200 transition active:scale-95">Bandeja</button>');
    el.qrTiersGrid.innerHTML = btns.join('');

    el.quickRankModal.classList.remove('hidden');
    el.quickRankModal.classList.add('flex');
  }

  function closeQuickRankModal() {
    activeQuickCard = null;
    el.quickRankModal.classList.add('hidden');
    el.quickRankModal.classList.remove('flex');
  }

  function updateAdminUI() {
    if (el.tierCloudBox) el.tierCloudBox.classList.toggle('hidden', !isAdminMode());
  }

  async function syncFromCloud(manual) {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) return;
    setCloudStatus('syncing', 'Sincronizando...');
    try {
      const resp = await cloud.fetchApp('tierlist');
      if (resp && resp.ok && !resp.empty && resp.data) {
        if (manual) {
          state = Object.assign(STORAGE.getDefaultState(), resp.data);
          STORAGE.saveState(state);
          renderAll();
          showToast('Tier List cargada desde App_tierlist.');
        }
        setCloudStatus('online', 'En línea');
      } else {
        setCloudStatus('online', 'Hoja vacía');
        if (manual) showToast('La hoja App_tierlist aún no tiene datos.');
      }
    } catch (_) {
      setCloudStatus('warn', 'Sin conexión');
      if (manual) showToast('Error de conexión con Google Sheets.');
    }
  }

  async function saveToCloudManual() {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured() || !isAdminMode()) return;
    setCloudStatus('syncing', 'Guardando...');
    try {
      const resp = await cloud.saveApp('tierlist', state);
      if (resp && resp.ok) {
        setCloudStatus('online', 'Guardado OK');
        showToast('Guardado en Google Sheets (App_tierlist).');
      } else {
        setCloudStatus('warn', 'Error al guardar');
        showToast((resp && resp.error) || 'No se pudo guardar.');
      }
    } catch (_) {
      setCloudStatus('warn', 'Error de red');
      showToast('Error de red al guardar en Sheets.');
    }
  }

  function openDataModal() {
    updateAdminUI();
    el.dataModal.classList.remove('hidden');
    el.dataModal.classList.add('flex');
  }

  function closeDataModal() {
    el.dataModal.classList.add('hidden');
    el.dataModal.classList.remove('flex');
  }

  function bindEvents() {
    el.editableTitle.addEventListener('blur', function () {
      state.title = el.editableTitle.textContent.trim().slice(0, 60) || 'Mi Tier List';
      el.editableTitle.textContent = state.title;
      saveState();
    });
    el.editableTitle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.editableTitle.blur(); }
    });

    el.styleSquareBtn.addEventListener('click', function () {
      state.cardStyle = 'square';
      saveState();
      renderAll();
    });
    el.stylePillBtn.addEventListener('click', function () {
      state.cardStyle = 'pill';
      saveState();
      renderAll();
    });

    el.addTierBtn.addEventListener('click', function () {
      const idx = state.tiers.length;
      state.tiers.push({
        id: 't_' + Date.now() + '_' + idx,
        label: 'N' + (idx + 1),
        color: STORAGE.TIER_PALETTE[idx % STORAGE.TIER_PALETTE.length],
        items: [],
      });
      saveState();
      renderAll();
    });

    el.exportPngBtn.addEventListener('click', async function () {
      el.exportPngBtn.disabled = true;
      try {
        const filename = await STORAGE.exportTierListPNG(state);
        showToast('Imagen descargada: ' + filename);
      } catch (_) {
        showToast('No se pudo generar la imagen PNG.');
      } finally {
        el.exportPngBtn.disabled = false;
      }
    });

    el.copyWhatsappBtn.addEventListener('click', function () {
      STORAGE.copyTextReliable(STORAGE.formatWhatsApp(state)).then(function (ok) {
        if (ok) showToast('Ranking copiado para WhatsApp.');
      });
    });

    el.resetRanksBtn.addEventListener('click', function () {
      let moved = 0;
      state.tiers.forEach(function (t) {
        moved += t.items.length;
        state.pool.push.apply(state.pool, t.items);
        t.items = [];
      });
      if (!moved) { showToast('No hay elementos clasificados todavía.'); return; }
      saveState();
      renderAll();
      showToast('Todos los elementos volvieron a la bandeja.');
    });

    el.clearAllBtn.addEventListener('click', function () {
      const total = state.pool.length + state.tiers.reduce(function (s, t) { return s + t.items.length; }, 0);
      if (!total) return;
      state.tiers.forEach(function (t) { t.items = []; });
      state.pool = [];
      saveState();
      renderAll();
      showToast('Se limpiaron todas las tarjetas.');
    });

    // Inline tier edits & row controls
    el.tiersContainer.addEventListener('blur', function (e) {
      const lbl = e.target.closest('[data-tier-label]');
      if (!lbl) return;
      const tid = lbl.getAttribute('data-tier-label');
      const tier = state.tiers.find(function (t) { return t.id === tid; });
      if (tier) {
        tier.label = lbl.textContent.trim().slice(0, 24) || '?';
        lbl.textContent = tier.label;
        saveState();
      }
    }, true);

    el.tiersContainer.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.closest('[data-tier-label]')) {
        e.preventDefault();
        e.target.blur();
      }
    });

    el.tiersContainer.addEventListener('click', function (e) {
      const up = e.target.closest('[data-tier-up]');
      if (up) {
        const i = parseInt(up.getAttribute('data-tier-up'), 10);
        if (i > 0) {
          const tmp = state.tiers[i - 1];
          state.tiers[i - 1] = state.tiers[i];
          state.tiers[i] = tmp;
          saveState();
          renderAll();
        }
        return;
      }
      const down = e.target.closest('[data-tier-down]');
      if (down) {
        const i = parseInt(down.getAttribute('data-tier-down'), 10);
        if (i < state.tiers.length - 1) {
          const tmp = state.tiers[i + 1];
          state.tiers[i + 1] = state.tiers[i];
          state.tiers[i] = tmp;
          saveState();
          renderAll();
        }
        return;
      }
      const col = e.target.closest('[data-tier-color]');
      if (col) {
        const i = parseInt(col.getAttribute('data-tier-color'), 10);
        const tier = state.tiers[i];
        if (tier) {
          const curIdx = STORAGE.TIER_PALETTE.indexOf(tier.color);
          tier.color = STORAGE.TIER_PALETTE[(curIdx + 1) % STORAGE.TIER_PALETTE.length];
          saveState();
          renderAll();
        }
        return;
      }
      const del = e.target.closest('[data-tier-del]');
      if (del) {
        if (state.tiers.length <= 1) { showToast('Debe quedar al menos 1 fila.'); return; }
        const i = parseInt(del.getAttribute('data-tier-del'), 10);
        const removed = state.tiers.splice(i, 1)[0];
        if (removed && removed.items.length) state.pool.push.apply(state.pool, removed.items);
        saveState();
        renderAll();
        return;
      }
      const card = e.target.closest('[data-card-id]');
      if (card) {
        openQuickRankModal(card.getAttribute('data-zone-id'), card.getAttribute('data-card-id'));
      }
    });

    el.poolDropzone.addEventListener('click', function (e) {
      const card = e.target.closest('[data-card-id]');
      if (card) {
        openQuickRankModal(card.getAttribute('data-zone-id'), card.getAttribute('data-card-id'));
      }
    });

    // Global Drag & Drop for cards (and image files dropped onto pool)
    document.addEventListener('dragstart', function (e) {
      const card = e.target.closest('[data-card-id]');
      if (!card) return;
      draggedInfo = {
        zoneId: card.getAttribute('data-zone-id'),
        itemId: card.getAttribute('data-card-id'),
      };
      card.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', draggedInfo.itemId); } catch (_) {}
      }
    });

    document.addEventListener('dragend', function () {
      draggedInfo = null;
      document.querySelectorAll('.is-dragging').forEach(function (n) { n.classList.remove('is-dragging'); });
      document.querySelectorAll('.is-drag-over').forEach(function (n) { n.classList.remove('is-drag-over'); });
    });

    document.addEventListener('dragover', function (e) {
      const zone = e.target.closest('[data-drop-zone]');
      if (!zone) return;
      const hasFiles = e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;
      if (draggedInfo || (hasFiles && zone.getAttribute('data-drop-zone') === 'pool')) {
        e.preventDefault();
        zone.classList.add('is-drag-over');
      }
    });

    document.addEventListener('dragleave', function (e) {
      const zone = e.target.closest('[data-drop-zone]');
      if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('is-drag-over');
    });

    document.addEventListener('drop', function (e) {
      const zone = e.target.closest('[data-drop-zone]');
      if (!zone) return;
      e.preventDefault();
      zone.classList.remove('is-drag-over');
      const toZoneId = zone.getAttribute('data-drop-zone');

      if (draggedInfo) {
        const targetCard = e.target.closest('[data-card-id]');
        const beforeId = targetCard ? targetCard.getAttribute('data-card-id') : null;
        moveCard(draggedInfo.zoneId, draggedInfo.itemId, toZoneId, beforeId);
        draggedInfo = null;
        return;
      }

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        addImageFiles(e.dataTransfer.files);
      }
    });

    // Añadir tarjetas de texto / imágenes / pegar lista / Ctrl+V
    el.addCardForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const val = el.cardTextInput.value;
      if (!val.trim()) return;
      addTextItem(val);
      el.cardTextInput.value = '';
      el.cardTextInput.focus();
    });

    el.uploadImagesBtn.addEventListener('click', function () {
      el.uploadImagesInput.value = '';
      el.uploadImagesInput.click();
    });
    el.uploadImagesInput.addEventListener('change', function (e) {
      if (e.target.files && e.target.files.length) addImageFiles(e.target.files);
    });

    el.bulkToggleBtn.addEventListener('click', function () {
      el.bulkBox.classList.toggle('hidden');
      if (!el.bulkBox.classList.contains('hidden')) el.bulkTextarea.focus();
    });
    el.bulkAddBtn.addEventListener('click', function () {
      const parts = String(el.bulkTextarea.value || '').split(/[\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      parts.forEach(addTextItem);
      el.bulkTextarea.value = '';
      el.bulkBox.classList.add('hidden');
      if (parts.length) showToast(parts.length + ' elementos añadidos.');
    });

    document.addEventListener('paste', function (e) {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const files = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        addImageFiles(files);
      }
    });

    // Quick-rank modal (sin cierre al clic afuera)
    el.qrCloseX.addEventListener('click', closeQuickRankModal);
    el.qrTiersGrid.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-qr-move]');
      if (!btn || !activeQuickCard) return;
      moveCard(activeQuickCard.zoneId, activeQuickCard.itemId, btn.getAttribute('data-qr-move'), null);
      closeQuickRankModal();
    });
    el.qrSaveTextBtn.addEventListener('click', function () {
      if (!activeQuickCard) return;
      const list = getZoneList(activeQuickCard.zoneId);
      const item = list && list.find(function (x) { return x.id === activeQuickCard.itemId; });
      if (item) {
        item.text = el.qrTextInput.value.trim().slice(0, 48);
        saveState();
        renderAll();
      }
      closeQuickRankModal();
    });
    el.qrDeleteBtn.addEventListener('click', function () {
      if (!activeQuickCard) return;
      const list = getZoneList(activeQuickCard.zoneId);
      if (list) {
        const idx = list.findIndex(function (x) { return x.id === activeQuickCard.itemId; });
        if (idx !== -1) list.splice(idx, 1);
        saveState();
        renderAll();
      }
      closeQuickRankModal();
    });

    // Data modal (sin cierre al clic afuera)
    el.openDataBtn.addEventListener('click', openDataModal);
    el.dataCloseX.addEventListener('click', closeDataModal);
    el.tierCloudSaveBtn.addEventListener('click', saveToCloudManual);
    el.tierCloudLoadBtn.addEventListener('click', function () { syncFromCloud(true); });
    el.exportJsonBtn.addEventListener('click', function () {
      const file = STORAGE.exportJSON(state);
      showToast('Respaldo descargado: ' + file);
    });
    el.importJsonBtn.addEventListener('click', function () {
      el.importJsonFile.value = '';
      el.importJsonFile.click();
    });
    el.importJsonFile.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = STORAGE.parseImportedJSON(reader.result);
          if (!parsed) { showToast('Archivo JSON inválido.'); return; }
          state = Object.assign(STORAGE.getDefaultState(), parsed);
          STORAGE.saveState(state);
          renderAll();
          closeDataModal();
          showToast('Tier List importada.');
        } catch (_) {
          showToast('No se pudo leer el JSON.');
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!el.quickRankModal.classList.contains('hidden')) closeQuickRankModal();
        else if (!el.dataModal.classList.contains('hidden')) closeDataModal();
        return;
      }
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
      if (editing) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoTier();
      } else if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) {
        e.preventDefault();
        redoTier();
      }
    });
  }

  function init() {
    state = STORAGE.loadState();
    renderAll();
    bindEvents();
    updateAdminUI();

    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function (isAdmin) {
        updateAdminUI();
        if (isAdmin) syncFromCloud(false);
      }, { variant: 'header' });
    }
    if (isAdminMode()) syncFromCloud(false);
  }

  init();
})();
