/**
 * =========================================================================
 * TIER LIST MAKER v2.0 · LÓGICA PRINCIPAL (RDev × Gemini • Hub)
 * - Tier Lists colaborativas y votación comunitaria con promedio en vivo (live.html)
 * - Modo Presentación paso a paso (revelar con suspense y clasificar en directo)
 * - Importar/exportar packs completos de plantillas con imágenes (.tierpack.json) y enlaces #tpl=
 * - Etiquetas en chips, búsqueda/filtro en vivo, notas por tarjeta y comparación A vs B
 * - Estudio de Exportación PNG HD (Auto, 1:1, 16:9, 9:16), fondos y marcas de agua opcionales
 * - Biblioteca de múltiples Tier Lists guardadas con categorías, búsqueda y duplicación
 * - 10 plantillas rápidas (5 escalas y 5 packs listos para clasificar)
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
  const TEMPLATES = window.TIER_TEMPLATES;
  const PACKS = window.TIER_PACKS;
  const COMPARE = window.TIER_COMPARE;
  const PRESENT = window.TIER_PRESENT;
  const COLLAB = window.TIER_COLLAB;
  let library = STORAGE.getDefaultLibrary();
  let state = STORAGE.getActiveList(library);
  let draggedInfo = null; // { zoneId, itemId }
  let activeQuickCard = null; // { zoneId, itemId }
  let qrDraftTags = [];
  let libSearchQuery = '';
  let libCategoryFilter = 'Todas';
  let tplCategoryFilter = 'Todas';
  let pendingPackImport = null;
  let packSelectedIds = {};
  let cardSearchQuery = '';
  let activeTagFilter = '';
  let filterHideNonMatches = false;
  let compareTab = 'duel';
  let duelScope = 'all';
  let duelSession = null;
  let cmpListAId = '';
  let cmpListBId = '';
  let presentState = null;
  let presentAutoTimer = null;
  let collabRoomCode = '';
  let collabRoomClosed = false;
  let collabVotes = [];
  let collabIncludeHost = true;
  let collabChannel = null;
  let collabAutoTimer = null;
  let collabOrgMode = 'login';

  const el = {
    editableTitle: document.getElementById('editable-title'),
    openLibraryBtn: document.getElementById('open-library-btn'),
    libraryCountBadge: document.getElementById('library-count-badge'),
    openTemplatesBtn: document.getElementById('open-templates-btn'),
    openPresentBtn: document.getElementById('open-present-btn'),
    openCollabBtn: document.getElementById('open-collab-btn'),
    collabLiveDot: document.getElementById('collab-live-dot'),
    openCompareBtn: document.getElementById('open-compare-btn'),
    exportPngBtn: document.getElementById('export-png-btn'),
    copyWhatsappBtn: document.getElementById('copy-whatsapp-btn'),
    resetRanksBtn: document.getElementById('reset-ranks-btn'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    openDataBtn: document.getElementById('open-data-btn'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    listSwitcherWrap: document.getElementById('list-switcher-wrap'),
    listSwitcherTrigger: document.getElementById('list-switcher-trigger'),
    listSwitcherTitle: document.getElementById('list-switcher-title'),
    listSwitcherMeta: document.getElementById('list-switcher-meta'),
    listSwitcherChevron: document.getElementById('list-switcher-chevron'),
    listSwitcherMenu: document.getElementById('list-switcher-menu'),
    listSwitcherOptions: document.getElementById('list-switcher-options'),
    switcherNewBtn: document.getElementById('switcher-new-btn'),
    switcherOpenLibBtn: document.getElementById('switcher-open-lib-btn'),
    quickNewListBtn: document.getElementById('quick-new-list-btn'),
    quickDupListBtn: document.getElementById('quick-dup-list-btn'),

    cardSearchInput: document.getElementById('card-search-input'),
    cardSearchClear: document.getElementById('card-search-clear'),
    cardSearchStatus: document.getElementById('card-search-status'),
    cardFilterModeBtn: document.getElementById('card-filter-mode-btn'),
    cardTagsBar: document.getElementById('card-tags-bar'),

    compareModal: document.getElementById('compare-modal'),
    cmpCloseX: document.getElementById('cmp-close-x'),
    cmpDoneBtn: document.getElementById('cmp-done-btn'),
    cmpTabDuel: document.getElementById('cmp-tab-duel'),
    cmpTabLists: document.getElementById('cmp-tab-lists'),
    cmpPanelDuel: document.getElementById('cmp-panel-duel'),
    cmpPanelLists: document.getElementById('cmp-panel-lists'),
    cmpScopeAll: document.getElementById('cmp-scope-all'),
    cmpScopePool: document.getElementById('cmp-scope-pool'),
    cmpDuelVotes: document.getElementById('cmp-duel-votes'),
    cmpDuelReset: document.getElementById('cmp-duel-reset'),
    cmpDuelEmpty: document.getElementById('cmp-duel-empty'),
    cmpDuelArena: document.getElementById('cmp-duel-arena'),
    cmpCardA: document.getElementById('cmp-card-a'),
    cmpCardB: document.getElementById('cmp-card-b'),
    cmpPickA: document.getElementById('cmp-pick-a'),
    cmpPickTie: document.getElementById('cmp-pick-tie'),
    cmpPickB: document.getElementById('cmp-pick-b'),
    cmpPickSkip: document.getElementById('cmp-pick-skip'),
    cmpApplyRankingBtn: document.getElementById('cmp-apply-ranking-btn'),
    cmpDuelPreview: document.getElementById('cmp-duel-preview'),
    cmpListARow: document.getElementById('cmp-list-a-row'),
    cmpListBRow: document.getElementById('cmp-list-b-row'),
    cmpAffinityVal: document.getElementById('cmp-affinity-val'),
    cmpCommonCount: document.getElementById('cmp-common-count'),
    cmpExactCount: document.getElementById('cmp-exact-count'),
    cmpDiffCount: document.getElementById('cmp-diff-count'),
    cmpListsResults: document.getElementById('cmp-lists-results'),

    libraryModal: document.getElementById('library-modal'),
    libCloseX: document.getElementById('lib-close-x'),
    libDoneBtn: document.getElementById('lib-done-btn'),
    libModalCount: document.getElementById('lib-modal-count'),
    libSearchInput: document.getElementById('lib-search-input'),
    libNewBlankBtn: document.getElementById('lib-new-blank-btn'),
    libFromTemplateBtn: document.getElementById('lib-from-template-btn'),
    libExportAllBtn: document.getElementById('lib-export-all-btn'),
    libCatFilterRow: document.getElementById('lib-cat-filter-row'),
    libCardsGrid: document.getElementById('lib-cards-grid'),
    libEmptyMsg: document.getElementById('lib-empty-msg'),

    templatesModal: document.getElementById('templates-modal'),
    tplCloseX: document.getElementById('tpl-close-x'),
    tplDoneBtn: document.getElementById('tpl-done-btn'),
    tplSaveCurrentBtn: document.getElementById('tpl-save-current-btn'),
    tplImportPackBtn: document.getElementById('tpl-import-pack-btn'),
    tplImportPackFile: document.getElementById('tpl-import-pack-file'),
    tplExportPackBtn: document.getElementById('tpl-export-pack-btn'),
    tplPackBuilder: document.getElementById('tpl-pack-builder'),
    packSizeSummary: document.getElementById('pack-size-summary'),
    packNameInput: document.getElementById('pack-name-input'),
    packAuthorInput: document.getElementById('pack-author-input'),
    packSelectList: document.getElementById('pack-select-list'),
    packCancelBtn: document.getElementById('pack-cancel-btn'),
    packDownloadBtn: document.getElementById('pack-download-btn'),
    tplPackImportPreview: document.getElementById('tpl-pack-import-preview'),
    packImpTitle: document.getElementById('pack-imp-title'),
    packImpMeta: document.getElementById('pack-imp-meta'),
    packImpSaveBtn: document.getElementById('pack-imp-save-btn'),
    packImpOpenBtn: document.getElementById('pack-imp-open-btn'),
    packImpCancelBtn: document.getElementById('pack-imp-cancel-btn'),
    tplCatFilterRow: document.getElementById('tpl-cat-filter-row'),
    tplCardsGrid: document.getElementById('tpl-cards-grid'),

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
    qrTagsBox: document.getElementById('qr-tags-box'),
    qrTagsChips: document.getElementById('qr-tags-chips'),
    qrTagsCounter: document.getElementById('qr-tags-counter'),
    qrTagsInput: document.getElementById('qr-tags-input'),
    qrExistingTags: document.getElementById('qr-existing-tags'),
    qrNoteInput: document.getElementById('qr-note-input'),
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
    exportLibraryJsonBtn: document.getElementById('export-library-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),

    exportModal: document.getElementById('export-modal'),
    expCloseX: document.getElementById('exp-close-x'),
    expDoneBtn: document.getElementById('exp-done-btn'),
    expDimsBadge: document.getElementById('exp-dims-badge'),
    expPreviewImg: document.getElementById('exp-preview-img'),
    expPreviewLoading: document.getElementById('exp-preview-loading'),
    expFormatsGrid: document.getElementById('exp-formats-grid'),
    expThemesRow: document.getElementById('exp-themes-row'),
    expWmToggle: document.getElementById('exp-wm-toggle'),
    expWmOptions: document.getElementById('exp-wm-options'),
    expWmText: document.getElementById('exp-wm-text'),
    expWmReset: document.getElementById('exp-wm-reset'),
    expWmPosRow: document.getElementById('exp-wm-pos-row'),
    expWmOpacityRow: document.getElementById('exp-wm-opacity-row'),
    expCounterToggle: document.getElementById('exp-counter-toggle'),
    expCopyImgBtn: document.getElementById('exp-copy-img-btn'),
    expDownloadBtn: document.getElementById('exp-download-btn'),

    presentOverlay: document.getElementById('present-overlay'),
    presTitle: document.getElementById('pres-title'),
    presProgressPill: document.getElementById('pres-progress-pill'),
    presModeReveal: document.getElementById('pres-mode-reveal'),
    presModeLive: document.getElementById('pres-mode-live'),
    presOrderWrap: document.getElementById('pres-order-wrap'),
    presOrderBottom: document.getElementById('pres-order-bottom'),
    presOrderTop: document.getElementById('pres-order-top'),
    presOrderRandom: document.getElementById('pres-order-random'),
    presNotesBtn: document.getElementById('pres-notes-btn'),
    presSoundBtn: document.getElementById('pres-sound-btn'),
    presFullscreenBtn: document.getElementById('pres-fullscreen-btn'),
    presExitBtn: document.getElementById('pres-exit-btn'),
    presProgressFill: document.getElementById('pres-progress-fill'),
    presSpotlight: document.getElementById('pres-spotlight'),
    presBoard: document.getElementById('pres-board'),
    presControlsBar: document.getElementById('pres-controls-bar'),
    presPrevBtn: document.getElementById('pres-prev-btn'),
    presNextBtn: document.getElementById('pres-next-btn'),
    presAutoplayBtn: document.getElementById('pres-autoplay-btn'),
    presRevealAllBtn: document.getElementById('pres-reveal-all-btn'),
    presResetBtn: document.getElementById('pres-reset-btn'),

    collabModal: document.getElementById('collab-modal'),
    collabCloseX: document.getElementById('collab-close-x'),
    collabDoneBtn: document.getElementById('collab-done-btn'),
    collabStatusPill: document.getElementById('collab-status-pill'),
    collabCodeDisplay: document.getElementById('collab-code-display'),
    collabStartBtn: document.getElementById('collab-start-btn'),
    collabCopyLinkBtn: document.getElementById('collab-copy-link-btn'),
    collabOpenLiveLink: document.getElementById('collab-open-live-link'),
    collabActiveActions: document.getElementById('collab-active-actions'),
    collabIncludeHostToggle: document.getElementById('collab-include-host-toggle'),
    collabToggleCloseBtn: document.getElementById('collab-toggle-close-btn'),
    collabStopBtn: document.getElementById('collab-stop-btn'),
    collabOrgBox: document.getElementById('collab-org-box'),
    collabOrgStatus: document.getElementById('collab-org-status'),
    collabOrgModeLogin: document.getElementById('collab-org-mode-login'),
    collabOrgModeReg: document.getElementById('collab-org-mode-reg'),
    collabOrgLogoutBtn: document.getElementById('collab-org-logout-btn'),
    collabOrgForm: document.getElementById('collab-org-form'),
    collabOrgUser: document.getElementById('collab-org-user'),
    collabOrgPass: document.getElementById('collab-org-pass'),
    collabOrgDisplay: document.getElementById('collab-org-display'),
    collabOrgSubmitBtn: document.getElementById('collab-org-submit-btn'),
    collabVotersSummary: document.getElementById('collab-voters-summary'),
    collabVotersList: document.getElementById('collab-voters-list'),
    collabApplyAvgBtn: document.getElementById('collab-apply-avg-btn'),
    collabSaveAvgListBtn: document.getElementById('collab-save-avg-list-btn'),
    collabImportCodesInput: document.getElementById('collab-import-codes-input'),
    collabImportCodesBtn: document.getElementById('collab-import-codes-btn'),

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

  function countListItems(list) {
    const ranked = (list.tiers || []).reduce(function (s, t) { return s + ((t.items && t.items.length) || 0); }, 0);
    const total = ranked + ((list.pool && list.pool.length) || 0);
    return { ranked: ranked, total: total };
  }

  function resetTierHistory() {
    tierHistory.undo.length = 0;
    tierHistory.redo.length = 0;
    tierHistory.lastSnap = JSON.stringify({ title: state.title, cardStyle: state.cardStyle, tiers: state.tiers, pool: state.pool });
  }

  function saveState() {
    state.updatedAt = Date.now();
    recordTierHistory();
    const ok = STORAGE.saveLibrary(library);
    if (!ok) showToast('Advertencia: almacenamiento local lleno. Quita algunas imágenes.');
    if (isAdminMode() && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
      window.RDEV_CLOUD.scheduleAutoSave(
        'tierlist',
        function () { return library; },
        {
          onStart: function () { setCloudStatus('syncing', 'Auto-Sync...'); },
          onSuccess: function () { setCloudStatus('online', 'Auto-Sync OK'); },
          onError: function () { setCloudStatus('warn', 'Error Sync'); },
        },
        2400
      );
    }
    if (collabRoomCode && COLLAB) {
      scheduleCollabRepublish();
    }
  }

  function closeListSwitcherMenu() {
    if (!el.listSwitcherMenu || !el.listSwitcherTrigger) return;
    el.listSwitcherMenu.classList.add('hidden');
    el.listSwitcherTrigger.setAttribute('aria-expanded', 'false');
    if (el.listSwitcherChevron) el.listSwitcherChevron.style.transform = '';
  }

  function toggleListSwitcherMenu() {
    if (!el.listSwitcherMenu || !el.listSwitcherTrigger) return;
    const willOpen = el.listSwitcherMenu.classList.contains('hidden');
    if (willOpen) {
      renderListSwitcher();
      el.listSwitcherMenu.classList.remove('hidden');
      el.listSwitcherTrigger.setAttribute('aria-expanded', 'true');
      if (el.listSwitcherChevron) el.listSwitcherChevron.style.transform = 'rotate(180deg)';
    } else {
      closeListSwitcherMenu();
    }
  }

  function renderListSwitcher() {
    if (el.libraryCountBadge) el.libraryCountBadge.textContent = String(library.lists.length);
    if (el.listSwitcherTitle) el.listSwitcherTitle.textContent = state.title || 'Mi Tier List';
    if (el.listSwitcherMeta) {
      const cnt = countListItems(state);
      el.listSwitcherMeta.textContent = cnt.ranked + '/' + cnt.total + ' · ' + (state.category || 'General');
    }
    if (!el.listSwitcherOptions) return;
    el.listSwitcherOptions.innerHTML = library.lists.map(function (list) {
      const active = list.id === state.id;
      const cnt = countListItems(list);
      const dots = (list.tiers || []).slice(0, 5).map(function (t) {
        return '<span class="w-2 h-2 rounded-full" style="background:' + escapeHtml(t.color || '#22d3ee') + ';"></span>';
      }).join('');
      return (
        '<button type="button" class="list-switcher-option' + (active ? ' is-active' : '') + '" role="option" data-switch-list="' + escapeHtml(list.id) + '">' +
          '<div class="min-w-0 flex-1">' +
            '<p class="text-xs font-black text-white truncate">' + escapeHtml(list.title || 'Sin título') + '</p>' +
            '<div class="flex items-center gap-1.5 mt-0.5">' +
              '<span class="inline-flex items-center gap-0.5">' + dots + '</span>' +
              '<span class="text-[10px] font-bold text-slate-400 truncate">' + escapeHtml(list.category || 'General') + '</span>' +
            '</div>' +
          '</div>' +
          '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-cyan-200 tabular-nums shrink-0">' + cnt.ranked + '/' + cnt.total + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function renderLibraryModal() {
    if (!el.libraryModal) return;
    if (el.libModalCount) el.libModalCount.textContent = library.lists.length + ' / ' + STORAGE.MAX_LISTS;

    if (el.libCatFilterRow) {
      const cats = ['Todas'].concat(STORAGE.LIST_CATEGORIES);
      el.libCatFilterRow.innerHTML = cats.map(function (cat) {
        const active = libCategoryFilter === cat;
        return '<button type="button" class="cat-filter-pill' + (active ? ' is-active' : '') + '" data-lib-cat="' + escapeHtml(cat) + '">' + escapeHtml(cat) + '</button>';
      }).join('');
    }

    const q = libSearchQuery.trim().toLowerCase();
    const filtered = library.lists.filter(function (list) {
      if (libCategoryFilter !== 'Todas' && (list.category || 'General') !== libCategoryFilter) return false;
      if (q) {
        const hay = ((list.title || '') + ' ' + (list.category || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (!el.libCardsGrid || !el.libEmptyMsg) return;
    if (!filtered.length) {
      el.libCardsGrid.innerHTML = '';
      el.libEmptyMsg.classList.remove('hidden');
      return;
    }
    el.libEmptyMsg.classList.add('hidden');
    const canDelete = library.lists.length > 1;
    el.libCardsGrid.innerHTML = filtered.map(function (list) {
      const isAct = list.id === state.id;
      const cnt = countListItems(list);
      const strip = (list.tiers || []).slice(0, 8).map(function (t) {
        return '<span style="background:' + escapeHtml(t.color || '#22d3ee') + ';"></span>';
      }).join('');
      const dt = list.updatedAt
        ? new Date(list.updatedAt).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })
        : '';
      return (
        '<div class="lib-card' + (isAct ? ' is-active' : '') + '">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="min-w-0 flex-1">' +
              '<p class="text-sm font-black text-white truncate">' + escapeHtml(list.title || 'Sin título') + '</p>' +
              '<div class="flex flex-wrap items-center gap-1.5 mt-1">' +
                '<button type="button" data-lib-cycle-cat="' + escapeHtml(list.id) + '" class="px-2 py-0.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-cyan-200 transition" title="Clic para cambiar categoría">' + escapeHtml(list.category || 'General') + '</button>' +
                '<span class="text-[10px] font-semibold text-slate-400 tabular-nums">' + cnt.ranked + '/' + cnt.total + ' tarjetas</span>' +
                (dt ? '<span class="text-[10px] text-slate-500">· ' + escapeHtml(dt) + '</span>' : '') +
              '</div>' +
            '</div>' +
            (isAct ? '<span class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-[9px] font-black uppercase shrink-0">Activa</span>' : '') +
          '</div>' +
          '<div class="lib-tier-strip">' + strip + '</div>' +
          '<div class="flex items-center gap-1.5 pt-0.5">' +
            '<button type="button" data-lib-open="' + escapeHtml(list.id) + '" class="flex-1 py-1.5 px-2.5 rounded-xl ' + (isAct ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-100' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white') + ' border text-[11px] font-extrabold transition">' + (isAct ? 'Seguir editando' : 'Abrir') + '</button>' +
            '<button type="button" data-lib-dup="' + escapeHtml(list.id) + '" class="py-1.5 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold transition" title="Duplicar lista">Duplicar</button>' +
            (canDelete ? '<button type="button" data-lib-del="' + escapeHtml(list.id) + '" class="py-1.5 px-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-[11px] font-bold transition" title="Eliminar lista">Eliminar</button>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openLibraryModal() {
    if (!el.libraryModal) return;
    closeListSwitcherMenu();
    renderLibraryModal();
    el.libraryModal.classList.remove('hidden');
    el.libraryModal.classList.add('flex');
  }

  function closeLibraryModal() {
    if (!el.libraryModal) return;
    el.libraryModal.classList.add('hidden');
    el.libraryModal.classList.remove('flex');
  }

  function getCustomTemplates() {
    if (!Array.isArray(library.customTemplates)) library.customTemplates = [];
    return library.customTemplates;
  }

  function buildCandidatePackTemplates() {
    const out = [];
    if (PACKS) {
      const activeAsTpl = PACKS.buildCustomTemplateFromList(state, { name: state.title || 'Lista actual' });
      activeAsTpl.id = '__active_list__';
      out.push({ tpl: activeAsTpl, label: (state.title || 'Lista actual') + ' (actual)' });
    }
    getCustomTemplates().forEach(function (ct) {
      out.push({ tpl: ct, label: ct.name });
    });
    return out;
  }

  function renderPackBuilder() {
    if (!PACKS || !el.tplPackBuilder || !el.packSelectList) return;
    const candidates = buildCandidatePackTemplates();
    const selected = [];
    el.packSelectList.innerHTML = candidates.map(function (c) {
      const st = PACKS.computeTemplateStats(c.tpl);
      const checked = Boolean(packSelectedIds[c.tpl.id]);
      if (checked) selected.push(c.tpl);
      return (
        '<label class="pack-check-item">' +
          '<span class="flex items-center gap-2 min-w-0">' +
            '<input type="checkbox" data-pack-pick="' + escapeHtml(c.tpl.id) + '" ' + (checked ? 'checked' : '') + ' class="w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0" />' +
            '<span class="font-bold truncate">' + escapeHtml(c.label) + '</span>' +
          '</span>' +
          '<span class="text-[10px] font-bold text-slate-400 shrink-0 tabular-nums">' + st.itemCount + ' tarj · ' + st.imageCount + ' img</span>' +
        '</label>'
      );
    }).join('');
    const stats = PACKS.computePackStats(selected);
    if (el.packSizeSummary) {
      el.packSizeSummary.textContent = stats.templateCount + ' plantillas · ' + stats.itemCount + ' tarjetas · ' + stats.imageCount + ' imágenes · ' + PACKS.formatBytes(stats.approxBytes);
    }
    if (el.packDownloadBtn) el.packDownloadBtn.disabled = stats.templateCount === 0;
  }

  function openPackBuilder() {
    if (!el.tplPackBuilder) return;
    packSelectedIds = { '__active_list__': true };
    getCustomTemplates().forEach(function (ct) { packSelectedIds[ct.id] = true; });
    if (el.packNameInput && !el.packNameInput.value) el.packNameInput.value = (state.title || 'Mi Pack') + ' Pack';
    if (el.tplPackImportPreview) el.tplPackImportPreview.classList.add('hidden');
    el.tplPackBuilder.classList.remove('hidden');
    renderPackBuilder();
  }

  function closePackBuilder() {
    if (el.tplPackBuilder) el.tplPackBuilder.classList.add('hidden');
  }

  function showPackImportPreview(pack, stats) {
    if (!el.tplPackImportPreview || !PACKS) return;
    pendingPackImport = pack;
    closePackBuilder();
    if (el.packImpTitle) el.packImpTitle.textContent = pack.name + (pack.author ? (' · por ' + pack.author) : '');
    if (el.packImpMeta) {
      el.packImpMeta.textContent = stats.templateCount + (stats.templateCount === 1 ? ' plantilla' : ' plantillas') +
        ' · ' + stats.itemCount + ' tarjetas · ' + stats.imageCount + ' imágenes · ' + PACKS.formatBytes(stats.approxBytes);
    }
    el.tplPackImportPreview.classList.remove('hidden');
  }

  function hidePackImportPreview() {
    pendingPackImport = null;
    if (el.tplPackImportPreview) el.tplPackImportPreview.classList.add('hidden');
  }

  function handlePackFileImport(rawText, openModalAfter) {
    if (!PACKS) return false;
    const res = PACKS.parsePackJSON(rawText);
    if (!res.ok) {
      showToast(res.error || 'No se pudo leer el pack.');
      return false;
    }
    if (openModalAfter) openTemplatesModal();
    showPackImportPreview(res.pack, res.stats);
    return true;
  }

  function commitPendingPackImport(openFirstList) {
    if (!pendingPackImport || !PACKS) return;
    const customList = getCustomTemplates();
    let added = 0;
    let firstTpl = null;
    for (let i = 0; i < pendingPackImport.templates.length; i++) {
      if (customList.length >= PACKS.MAX_CUSTOM_TEMPLATES) break;
      const cloned = PACKS.sanitizeCustomTemplate(Object.assign({}, pendingPackImport.templates[i], {
        id: 'ctpl_' + Date.now().toString(36) + '_' + i + '_' + Math.random().toString(36).slice(2, 6),
        createdAt: Date.now(),
      }), i);
      customList.unshift(cloned);
      if (!firstTpl) firstTpl = cloned;
      added++;
    }
    if (!added) {
      showToast('Límite de plantillas personalizadas alcanzado (' + PACKS.MAX_CUSTOM_TEMPLATES + ').');
      hidePackImportPreview();
      return;
    }
    saveState();
    hidePackImportPreview();
    tplCategoryFilter = 'Mis Plantillas';
    if (openFirstList && firstTpl) {
      if (library.lists.length < STORAGE.MAX_LISTS) {
        const newList = PACKS.buildListFromCustomTemplate(firstTpl);
        library.lists.unshift(newList);
        library.activeListId = newList.id;
        state = newList;
        resetTierHistory();
        saveState();
        closeTemplatesModal();
        renderAll();
        showToast('Pack guardado y abierto: ' + newList.title);
        return;
      }
    }
    renderTemplatesModal();
    showToast(added + (added === 1 ? ' plantilla importada.' : ' plantillas importadas.'));
  }

  function saveActiveListAsTemplate() {
    if (!PACKS) return;
    const customList = getCustomTemplates();
    if (customList.length >= PACKS.MAX_CUSTOM_TEMPLATES) {
      showToast('Límite alcanzado (' + PACKS.MAX_CUSTOM_TEMPLATES + ' plantillas). Elimina una primero.');
      return;
    }
    const tpl = PACKS.buildCustomTemplateFromList(state, { name: state.title || 'Mi plantilla' });
    const stats = PACKS.computeTemplateStats(tpl);
    customList.unshift(tpl);
    saveState();
    tplCategoryFilter = 'Mis Plantillas';
    renderTemplatesModal();
    showToast('Guardada en Mis Plantillas (' + stats.itemCount + ' tarjetas, ' + stats.imageCount + ' imágenes).');
  }

  function renderTemplatesModal() {
    if (!el.templatesModal || !TEMPLATES) return;
    const customList = getCustomTemplates();
    const allCats = ['Todas', 'Mis Plantillas'].concat(TEMPLATES.CATEGORIES.filter(function (c) { return c !== 'Todas'; }));
    if (el.tplCatFilterRow) {
      el.tplCatFilterRow.innerHTML = allCats.map(function (cat) {
        const active = tplCategoryFilter === cat;
        const lbl = cat === 'Mis Plantillas' && customList.length ? (cat + ' (' + customList.length + ')') : cat;
        return '<button type="button" class="cat-filter-pill' + (active ? ' is-active' : '') + '" data-tpl-cat="' + escapeHtml(cat) + '">' + escapeHtml(lbl) + '</button>';
      }).join('');
    }
    if (!el.tplCardsGrid) return;

    const cards = [];

    if (tplCategoryFilter === 'Todas' || tplCategoryFilter === 'Mis Plantillas') {
      customList.forEach(function (tpl) {
        const stats = PACKS ? PACKS.computeTemplateStats(tpl) : { itemCount: (tpl.items || []).length, imageCount: 0 };
        const strip = (tpl.tiers || []).map(function (t) {
          return '<span style="background:' + escapeHtml(t.color) + ';" title="' + escapeHtml(t.label) + '"></span>';
        }).join('');
        const imgItems = (tpl.items || []).filter(function (it) { return Boolean(it && it.image); });
        const thumbHtml = imgItems.length
          ? '<div class="tpl-thumb-strip">' +
              imgItems.slice(0, 4).map(function (it) { return '<img src="' + it.image + '" alt="" />'; }).join('') +
              (imgItems.length > 4 ? '<span class="text-[10px] font-black text-slate-400">+' + (imgItems.length - 4) + '</span>' : '') +
            '</div>'
          : '';
        cards.push(
          '<div class="tpl-card border-emerald-400/35">' +
            '<div class="min-w-0">' +
              '<p class="text-sm font-black text-white truncate">' + escapeHtml(tpl.name) + '</p>' +
              '<p class="text-[11px] text-slate-400 mt-0.5 leading-snug truncate">' + escapeHtml(tpl.description || 'Plantilla personalizada') + '</p>' +
            '</div>' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              '<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[10px] font-bold">Propia</span>' +
              '<span class="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 text-[10px] font-semibold">' + stats.itemCount + ' tarj · ' + stats.imageCount + ' img</span>' +
            '</div>' +
            thumbHtml +
            '<div class="lib-tier-strip">' + strip + '</div>' +
            '<div class="flex flex-wrap items-center gap-1.5 pt-0.5">' +
              '<button type="button" data-ctpl-create="' + escapeHtml(tpl.id) + '" class="flex-1 py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 hover:from-cyan-500/35 hover:to-emerald-500/35 border border-cyan-400/45 text-cyan-100 text-[11px] font-extrabold transition">Crear lista</button>' +
              '<button type="button" data-ctpl-apply="' + escapeHtml(tpl.id) + '" class="py-1.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold transition">Filas</button>' +
              '<button type="button" data-ctpl-export="' + escapeHtml(tpl.id) + '" class="py-1.5 px-2 rounded-xl bg-indigo-500/18 hover:bg-indigo-500/28 border border-indigo-400/40 text-indigo-100 text-[10px] font-bold transition" title="Exportar esta plantilla con imágenes (.tierpack.json)">Pack</button>' +
              '<button type="button" data-ctpl-link="' + escapeHtml(tpl.id) + '" class="py-1.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-200 text-[10px] font-bold transition" title="Copiar enlace directo (solo sin imágenes)">Enlace</button>' +
              '<button type="button" data-ctpl-del="' + escapeHtml(tpl.id) + '" class="py-1.5 px-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-[10px] font-bold transition">Borrar</button>' +
            '</div>' +
          '</div>'
        );
      });
    }

    if (tplCategoryFilter !== 'Mis Plantillas') {
      const builtIn = TEMPLATES.TEMPLATES.filter(function (tpl) {
        return tplCategoryFilter === 'Todas' || tpl.category === tplCategoryFilter;
      });
      builtIn.forEach(function (tpl) {
        const strip = tpl.tiers.map(function (t) {
          return '<span style="background:' + escapeHtml(t.color) + ';" title="' + escapeHtml(t.label) + '"></span>';
        }).join('');
        const badge = tpl.kind === 'scale'
          ? '<span class="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/35 text-indigo-200 text-[10px] font-bold">Solo escala (' + tpl.tiers.length + ')</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[10px] font-bold">' + tpl.items.length + ' tarjetas listas</span>';
        cards.push(
          '<div class="tpl-card">' +
            '<div class="min-w-0">' +
              '<p class="text-sm font-black text-white">' + escapeHtml(tpl.name) + '</p>' +
              '<p class="text-[11px] text-slate-400 mt-0.5 leading-snug">' + escapeHtml(tpl.description) + '</p>' +
            '</div>' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              badge +
              '<span class="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 text-[10px] font-semibold">' + escapeHtml(tpl.category) + '</span>' +
            '</div>' +
            '<div class="lib-tier-strip">' + strip + '</div>' +
            '<div class="flex items-center gap-2 pt-0.5">' +
              '<button type="button" data-tpl-create="' + escapeHtml(tpl.id) + '" class="flex-1 py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 hover:from-cyan-500/35 hover:to-emerald-500/35 border border-cyan-400/45 text-cyan-100 text-[11px] font-extrabold transition">Crear lista</button>' +
              '<button type="button" data-tpl-apply="' + escapeHtml(tpl.id) + '" class="py-1.5 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold transition" title="Reemplaza solo los nombres y colores de filas conservando tus tarjetas">Aplicar filas</button>' +
            '</div>' +
          '</div>'
        );
      });
    }

    if (!cards.length) {
      el.tplCardsGrid.innerHTML = '<p class="col-span-full py-8 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-800">Aún no tienes plantillas propias. Pulsa "+ Guardar actual como plantilla" o importa un archivo .tierpack.json.</p>';
    } else {
      el.tplCardsGrid.innerHTML = cards.join('');
    }
  }

  function openTemplatesModal() {
    if (!el.templatesModal) return;
    closeListSwitcherMenu();
    closeLibraryModal();
    renderTemplatesModal();
    el.templatesModal.classList.remove('hidden');
    el.templatesModal.classList.add('flex');
  }

  function closeTemplatesModal() {
    if (!el.templatesModal) return;
    el.templatesModal.classList.add('hidden');
    el.templatesModal.classList.remove('flex');
  }

  function switchActiveList(listId) {
    const found = library.lists.find(function (l) { return l.id === listId; });
    if (!found) return false;
    library.activeListId = found.id;
    state = found;
    cardSearchQuery = '';
    activeTagFilter = '';
    if (el.cardSearchInput) el.cardSearchInput.value = '';
    resetTierHistory();
    STORAGE.saveLibrary(library);
    closeListSwitcherMenu();
    renderAll();
    if (el.libraryModal && !el.libraryModal.classList.contains('hidden')) renderLibraryModal();
    return true;
  }

  function createBlankList() {
    if (library.lists.length >= STORAGE.MAX_LISTS) {
      showToast('Límite alcanzado (' + STORAGE.MAX_LISTS + ' listas). Elimina una para crear otra.');
      return;
    }
    const created = STORAGE.createNewList({ title: 'Nueva Tier List', category: 'General' });
    library.lists.unshift(created);
    library.activeListId = created.id;
    state = created;
    resetTierHistory();
    saveState();
    closeListSwitcherMenu();
    closeLibraryModal();
    renderAll();
    showToast('Nueva Tier List creada.');
    if (el.editableTitle) {
      el.editableTitle.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(el.editableTitle);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      } catch (_) {}
    }
  }

  function duplicateListById(listId) {
    if (library.lists.length >= STORAGE.MAX_LISTS) {
      showToast('Límite alcanzado (' + STORAGE.MAX_LISTS + ' listas).');
      return;
    }
    const src = library.lists.find(function (l) { return l.id === listId; }) || state;
    const copy = STORAGE.duplicateList(src);
    library.lists.unshift(copy);
    library.activeListId = copy.id;
    state = copy;
    resetTierHistory();
    saveState();
    renderAll();
    if (el.libraryModal && !el.libraryModal.classList.contains('hidden')) renderLibraryModal();
    showToast('Lista duplicada: ' + copy.title);
  }

  function deleteListById(listId) {
    if (library.lists.length <= 1) {
      showToast('Debe quedar al menos 1 Tier List en tu biblioteca.');
      return;
    }
    const idx = library.lists.findIndex(function (l) { return l.id === listId; });
    if (idx === -1) return;
    const removed = library.lists.splice(idx, 1)[0];
    if (state.id === removed.id) {
      state = library.lists[0];
      library.activeListId = state.id;
      resetTierHistory();
    }
    saveState();
    renderAll();
    if (el.libraryModal && !el.libraryModal.classList.contains('hidden')) renderLibraryModal();
    showToast('Eliminada: ' + removed.title);
  }

  function cycleListCategory(listId) {
    const target = library.lists.find(function (l) { return l.id === listId; });
    if (!target) return;
    const cats = STORAGE.LIST_CATEGORIES;
    const cur = cats.indexOf(target.category || 'General');
    target.category = cats[(cur + 1) % cats.length];
    target.updatedAt = Date.now();
    saveState();
    renderListSwitcher();
    renderLibraryModal();
  }

  function createListFromTemplate(tplId) {
    if (!TEMPLATES) return;
    if (library.lists.length >= STORAGE.MAX_LISTS) {
      showToast('Límite alcanzado (' + STORAGE.MAX_LISTS + ' listas).');
      return;
    }
    const created = TEMPLATES.buildListFromTemplate(tplId);
    library.lists.unshift(created);
    library.activeListId = created.id;
    state = created;
    resetTierHistory();
    saveState();
    closeTemplatesModal();
    renderAll();
    showToast('Plantilla creada: ' + created.title);
  }

  function applyTemplateScaleToActive(tplId) {
    if (!TEMPLATES) return;
    const newTiers = TEMPLATES.buildTiersFromTemplate(tplId);
    const oldTiers = state.tiers || [];
    for (let i = 0; i < oldTiers.length; i++) {
      const items = Array.isArray(oldTiers[i].items) ? oldTiers[i].items : [];
      if (!items.length) continue;
      if (i < newTiers.length) {
        newTiers[i].items.push.apply(newTiers[i].items, items);
      } else {
        state.pool.push.apply(state.pool, items);
      }
    }
    state.tiers = newTiers;
    saveState();
    closeTemplatesModal();
    renderAll();
    showToast('Escala aplicada conservando todas tus tarjetas.');
  }

  function getZoneList(zoneId) {
    if (zoneId === 'pool') return state.pool;
    const tier = state.tiers.find(function (t) { return t.id === zoneId; });
    return tier ? tier.items : null;
  }

  function buildCardHtml(item, zoneId) {
    const isPill = state.cardStyle === 'pill';
    const isFilterActive = Boolean(cardSearchQuery.trim() || activeTagFilter);
    const matched = !isFilterActive || !COMPARE || COMPARE.matchesItemFilter(item, cardSearchQuery, activeTagFilter);
    if (isFilterActive && filterHideNonMatches && !matched) return '';

    const tags = Array.isArray(item.tags) ? item.tags : [];
    const noteText = typeof item.note === 'string' ? item.note.trim() : '';
    const filterCls = isFilterActive ? (matched ? ' is-filter-match' : ' is-filter-dim') : '';
    const cls = 'tier-card ' + (isPill ? 'is-pill' : 'is-square') + filterCls;
    const bgStyle = item.image ? '' : (' style="background:' + escapeHtml(item.color || '#1e293b') + ';"');

    const titleParts = [item.text || 'Tarjeta'];
    if (tags.length) titleParts.push('Etiquetas: ' + tags.join(', '));
    if (noteText) titleParts.push('Nota: ' + noteText);
    const tooltip = titleParts.join(' · ');

    const noteBadge = noteText ? '<span class="card-note-dot" aria-hidden="true"></span>' : '';
    const tagMini = (!isPill && tags.length) ? '<span class="card-tag-mini">' + escapeHtml(tags[0]) + '</span>' : '';

    let inner = '';
    if (isPill) {
      inner = (item.image ? '<img src="' + item.image + '" alt="" />' : '') +
              '<span class="card-text-only">' + escapeHtml(item.text || 'Imagen') + '</span>' +
              noteBadge;
    } else if (item.image) {
      inner = '<img src="' + item.image + '" alt="" />' +
              tagMini +
              noteBadge +
              (item.text ? '<span class="card-caption-overlay">' + escapeHtml(item.text) + '</span>' : '');
    } else {
      inner = tagMini + noteBadge + '<span class="card-text-only">' + escapeHtml(item.text || '') + '</span>';
    }
    return (
      '<div class="' + cls + '" draggable="true" data-card-id="' + escapeHtml(item.id) + '" data-zone-id="' + escapeHtml(zoneId) + '"' + bgStyle + ' title="' + escapeHtml(tooltip) + '">' +
        inner +
      '</div>'
    );
  }

  function renderFilterBar() {
    const allTags = COMPARE ? COMPARE.collectAllTags(state) : [];
    if (activeTagFilter && !allTags.some(function (t) { return t.key === activeTagFilter; })) {
      activeTagFilter = '';
    }
    if (el.cardSearchClear) el.cardSearchClear.classList.toggle('hidden', !cardSearchQuery);
    if (el.cardFilterModeBtn) {
      el.cardFilterModeBtn.textContent = filterHideNonMatches ? 'Ocultar resto' : 'Resaltar';
      el.cardFilterModeBtn.classList.toggle('text-cyan-200', filterHideNonMatches);
      el.cardFilterModeBtn.classList.toggle('border-cyan-400/45', filterHideNonMatches);
    }

    const isFilterActive = Boolean(cardSearchQuery.trim() || activeTagFilter);
    if (el.cardSearchStatus) {
      if (!isFilterActive || !COMPARE) {
        el.cardSearchStatus.classList.add('hidden');
      } else {
        let matchCount = 0;
        let totalCount = 0;
        (state.tiers || []).forEach(function (t) {
          (t.items || []).forEach(function (it) {
            totalCount++;
            if (COMPARE.matchesItemFilter(it, cardSearchQuery, activeTagFilter)) matchCount++;
          });
        });
        (state.pool || []).forEach(function (it) {
          totalCount++;
          if (COMPARE.matchesItemFilter(it, cardSearchQuery, activeTagFilter)) matchCount++;
        });
        el.cardSearchStatus.textContent = matchCount + ' / ' + totalCount;
        el.cardSearchStatus.classList.remove('hidden');
      }
    }

    if (el.cardTagsBar) {
      if (!allTags.length) {
        el.cardTagsBar.classList.add('hidden');
        el.cardTagsBar.innerHTML = '';
      } else {
        el.cardTagsBar.classList.remove('hidden');
        const pills = ['<button type="button" class="cat-filter-pill' + (!activeTagFilter ? ' is-active' : '') + '" data-filter-tag="">Todas</button>'];
        allTags.forEach(function (tg) {
          pills.push('<button type="button" class="cat-filter-pill' + (activeTagFilter === tg.key ? ' is-active' : '') + '" data-filter-tag="' + escapeHtml(tg.key) + '">#' + escapeHtml(tg.label) + ' <span class="opacity-70">' + tg.count + '</span></button>');
        });
        el.cardTagsBar.innerHTML = pills.join('');
      }
    }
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
    renderListSwitcher();
    renderFilterBar();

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
      tags: [],
      note: '',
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
          tags: [],
          note: '',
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

  function renderQuickTagsEditor() {
    if (el.qrTagsCounter) el.qrTagsCounter.textContent = qrDraftTags.length + '/5';
    if (el.qrTagsChips) {
      el.qrTagsChips.innerHTML = qrDraftTags.map(function (tag, idx) {
        return '<span class="tag-chip-pill"><span>#' + escapeHtml(tag) + '</span><button type="button" class="tag-chip-remove" data-qr-remove-tag="' + idx + '" aria-label="Quitar etiqueta ' + escapeHtml(tag) + '">×</button></span>';
      }).join('');
    }
    if (el.qrTagsInput) {
      el.qrTagsInput.placeholder = qrDraftTags.length >= 5
        ? 'Límite de 5 etiquetas'
        : (qrDraftTags.length ? 'Añadir otra...' : 'Escribe una etiqueta y pulsa Enter...');
    }
    if (el.qrExistingTags && COMPARE) {
      const existing = COMPARE.collectAllTags(state);
      el.qrExistingTags.innerHTML = existing.slice(0, 12).map(function (tg) {
        const isAdded = qrDraftTags.some(function (t) { return t.toLowerCase() === tg.key; });
        return '<button type="button" data-qr-add-tag="' + escapeHtml(tg.label) + '" class="px-2 py-0.5 rounded-full border text-[10px] font-bold transition ' +
          (isAdded
            ? 'bg-cyan-500/25 border-cyan-400/55 text-cyan-100'
            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300') +
          '">' + (isAdded ? '− ' : '+ ') + '#' + escapeHtml(tg.label) + '</button>';
      }).join('');
    }
  }

  function addDraftTag(raw) {
    const clean = String(raw || '').replace(/^#+/, '').replace(/[,;]+/g, '').trim().slice(0, 20);
    if (!clean) return false;
    if (qrDraftTags.length >= 5) {
      showToast('Máximo 5 etiquetas por tarjeta.');
      return false;
    }
    const exists = qrDraftTags.some(function (t) { return t.toLowerCase() === clean.toLowerCase(); });
    if (exists) return false;
    qrDraftTags.push(clean);
    renderQuickTagsEditor();
    return true;
  }

  function openQuickRankModal(zoneId, itemId) {
    const list = getZoneList(zoneId);
    const item = list && list.find(function (x) { return x.id === itemId; });
    if (!item) return;
    activeQuickCard = { zoneId: zoneId, itemId: itemId };
    el.qrTextInput.value = item.text || '';
    qrDraftTags = Array.isArray(item.tags) ? item.tags.slice(0, 5) : [];
    if (el.qrTagsInput) el.qrTagsInput.value = '';
    if (el.qrNoteInput) el.qrNoteInput.value = typeof item.note === 'string' ? item.note : '';
    renderQuickTagsEditor();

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
          library = STORAGE.normalizeLibrary(resp.data);
          state = STORAGE.getActiveList(library);
          resetTierHistory();
          STORAGE.saveLibrary(library);
          renderAll();
          showToast('Biblioteca cargada desde App_tierlist.');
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
      const resp = await cloud.saveApp('tierlist', library);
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

  let exportPreviewTimer = null;

  function getExportSettings() {
    library.exportSettings = STORAGE.sanitizeExportSettings(library.exportSettings);
    return library.exportSettings;
  }

  function renderExportControls() {
    if (!el.exportModal) return;
    const cfg = getExportSettings();

    if (el.expFormatsGrid) {
      el.expFormatsGrid.innerHTML = STORAGE.EXPORT_FORMATS.map(function (fmt) {
        const active = cfg.format === fmt.id;
        return (
          '<button type="button" class="exp-format-card' + (active ? ' is-active' : '') + '" data-exp-format="' + escapeHtml(fmt.id) + '">' +
            '<span class="exp-ratio-box is-' + escapeHtml(fmt.fileTag) + '"></span>' +
            '<span class="min-w-0">' +
              '<span class="block text-xs font-black leading-tight">' + escapeHtml(fmt.label) + '</span>' +
              '<span class="block text-[10px] text-slate-400 truncate">' + escapeHtml(fmt.sub) + '</span>' +
            '</span>' +
          '</button>'
        );
      }).join('');
    }

    if (el.expThemesRow) {
      el.expThemesRow.innerHTML = STORAGE.EXPORT_THEMES.map(function (t) {
        const active = cfg.bgTheme === t.id;
        return (
          '<button type="button" class="exp-format-card' + (active ? ' is-active' : '') + '" data-exp-theme="' + escapeHtml(t.id) + '">' +
            '<span class="w-5 h-5 rounded-md border border-white/25 shrink-0" style="background:' + escapeHtml(t.swatch) + ';"></span>' +
            '<span class="text-[11px] font-extrabold truncate">' + escapeHtml(t.label) + '</span>' +
          '</button>'
        );
      }).join('');
    }

    if (el.expWmToggle) el.expWmToggle.checked = Boolean(cfg.watermarkEnabled);
    if (el.expWmOptions) {
      el.expWmOptions.classList.toggle('opacity-45', !cfg.watermarkEnabled);
      el.expWmOptions.classList.toggle('pointer-events-none', !cfg.watermarkEnabled);
    }
    if (el.expWmText && el.expWmText !== document.activeElement) {
      el.expWmText.value = cfg.watermarkText;
    }
    if (el.expWmPosRow) {
      el.expWmPosRow.querySelectorAll('[data-wm-pos]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-wm-pos') === cfg.watermarkPos);
      });
    }
    if (el.expWmOpacityRow) {
      el.expWmOpacityRow.querySelectorAll('[data-wm-op]').forEach(function (btn) {
        const val = Number(btn.getAttribute('data-wm-op'));
        btn.classList.toggle('is-active', Math.abs(val - cfg.watermarkOpacity) < 0.08);
      });
    }
    if (el.expCounterToggle) el.expCounterToggle.checked = cfg.showCounter !== false;
  }

  function refreshExportPreview(immediate) {
    if (!el.exportModal || el.exportModal.classList.contains('hidden')) return;
    if (exportPreviewTimer) clearTimeout(exportPreviewTimer);
    const run = async function () {
      try {
        if (el.expPreviewLoading) el.expPreviewLoading.classList.remove('hidden');
        const rendered = await STORAGE.renderTierListCanvas(state, Object.assign({}, getExportSettings(), { scale: 1 }));
        if (el.expPreviewImg) {
          el.expPreviewImg.src = rendered.canvas.toDataURL('image/png');
          el.expPreviewImg.classList.remove('hidden');
        }
        if (el.expPreviewLoading) el.expPreviewLoading.classList.add('hidden');
        if (el.expDimsBadge) {
          el.expDimsBadge.textContent = (rendered.width * 2) + ' × ' + (rendered.height * 2) + ' px · 2× HD';
        }
      } catch (_) {
        if (el.expPreviewLoading) el.expPreviewLoading.textContent = 'No se pudo generar la vista previa.';
      }
    };
    if (immediate) run();
    else exportPreviewTimer = setTimeout(run, 90);
  }

  function updateExportSetting(patch, immediate) {
    library.exportSettings = STORAGE.sanitizeExportSettings(Object.assign({}, getExportSettings(), patch));
    STORAGE.saveLibrary(library);
    renderExportControls();
    refreshExportPreview(Boolean(immediate));
  }

  function openExportModal() {
    if (!el.exportModal) return;
    closeListSwitcherMenu();
    renderExportControls();
    el.exportModal.classList.remove('hidden');
    el.exportModal.classList.add('flex');
    refreshExportPreview(true);
  }

  function closeExportModal() {
    if (!el.exportModal) return;
    if (exportPreviewTimer) {
      clearTimeout(exportPreviewTimer);
      exportPreviewTimer = null;
    }
    el.exportModal.classList.add('hidden');
    el.exportModal.classList.remove('flex');
  }

  function getDuelItemsForScope() {
    const out = [];
    if (duelScope === 'all') {
      (state.tiers || []).forEach(function (t) {
        (t.items || []).forEach(function (it) { out.push(it); });
      });
    }
    (state.pool || []).forEach(function (it) { out.push(it); });
    return out;
  }

  function findItemZoneLabel(itemId) {
    for (let i = 0; i < (state.tiers || []).length; i++) {
      const t = state.tiers[i];
      if ((t.items || []).some(function (it) { return it.id === itemId; })) {
        return t.label;
      }
    }
    return 'Bandeja';
  }

  function initOrResetDuel() {
    if (!COMPARE) return;
    duelSession = COMPARE.createDuelSession(getDuelItemsForScope());
    renderDuelTab();
  }

  function renderDuelCardInner(item, tagLabel) {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const zoneLbl = findItemZoneLabel(item.id);
    return (
      '<span class="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[9px] font-black uppercase text-cyan-200">' + escapeHtml(tagLabel) + ' · ' + escapeHtml(zoneLbl) + '</span>' +
      (item.image ? '<img src="' + item.image + '" alt="" />' : '') +
      '<span class="text-sm sm:text-base font-black text-white leading-tight break-words max-w-full">' + escapeHtml(item.text || 'Imagen') + '</span>' +
      (tags.length ? '<span class="text-[10px] font-bold text-slate-400">#' + tags.map(escapeHtml).join(' · #') + '</span>' : '') +
      (item.note ? '<span class="text-[10px] italic text-amber-200/85 line-clamp-2 max-w-full">' + escapeHtml(item.note) + '</span>' : '')
    );
  }

  function renderDuelTab() {
    if (!COMPARE || !el.cmpPanelDuel) return;
    if (el.cmpScopeAll) el.cmpScopeAll.classList.toggle('is-active', duelScope === 'all');
    if (el.cmpScopePool) el.cmpScopePool.classList.toggle('is-active', duelScope === 'pool');

    const items = getDuelItemsForScope();
    if (!duelSession || duelSession.items.length !== items.length) {
      duelSession = COMPARE.createDuelSession(items);
    }
    if (el.cmpDuelVotes) {
      el.cmpDuelVotes.textContent = duelSession.votes + (duelSession.votes === 1 ? ' duelo' : ' duelos');
    }
    const hasPair = Boolean(items.length >= 2 && duelSession.currentPair && duelSession.currentPair.length === 2);
    if (el.cmpDuelEmpty) el.cmpDuelEmpty.classList.toggle('hidden', hasPair);
    if (el.cmpDuelArena) el.cmpDuelArena.classList.toggle('hidden', !hasPair);
    if (!hasPair) return;

    if (el.cmpCardA) el.cmpCardA.innerHTML = renderDuelCardInner(duelSession.currentPair[0], 'Opción A');
    if (el.cmpCardB) el.cmpCardB.innerHTML = renderDuelCardInner(duelSession.currentPair[1], 'Opción B');

    if (el.cmpDuelPreview) {
      const ranked = COMPARE.getDuelRanking(duelSession);
      el.cmpDuelPreview.innerHTML = ranked.slice(0, 12).map(function (it, idx) {
        const rating = duelSession.ratings[it.id] || 1000;
        return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-200"><strong class="text-cyan-300">' + (idx + 1) + '.</strong> ' + escapeHtml(it.text || 'Imagen') + ' <span class="text-slate-500">(' + rating + ')</span></span>';
      }).join('');
    }
  }

  function applyDuelRankingToBoard() {
    if (!COMPARE || !duelSession || !duelSession.items.length) return;
    const ranked = COMPARE.getDuelRanking(duelSession);
    const rankedIds = {};
    ranked.forEach(function (it) { rankedIds[it.id] = true; });
    const leftoverPool = (state.pool || []).filter(function (it) { return !rankedIds[it.id]; });
    if (duelScope === 'pool') {
      const existingByTier = state.tiers.map(function (t) { return (t.items || []).slice(); });
      const dist = COMPARE.distributeRankingToTiers(ranked, state.tiers);
      dist.forEach(function (t, i) { t.items = existingByTier[i].concat(t.items); });
      state.tiers = dist;
    } else {
      state.tiers = COMPARE.distributeRankingToTiers(ranked, state.tiers);
    }
    state.pool = leftoverPool;
    saveState();
    renderAll();
    closeCompareModal();
    showToast('Ranking del duelo aplicado al tablero.');
  }

  function renderListsCompareTab() {
    if (!COMPARE || !el.cmpPanelLists) return;
    const lists = library.lists;
    if (!cmpListAId || !lists.some(function (l) { return l.id === cmpListAId; })) cmpListAId = state.id;
    if (!cmpListBId || !lists.some(function (l) { return l.id === cmpListBId; })) {
      const alt = lists.find(function (l) { return l.id !== cmpListAId; });
      cmpListBId = alt ? alt.id : cmpListAId;
    }

    if (el.cmpListARow) {
      el.cmpListARow.innerHTML = lists.map(function (l) {
        return '<button type="button" class="cat-filter-pill' + (l.id === cmpListAId ? ' is-active' : '') + '" data-cmp-a="' + escapeHtml(l.id) + '">' + escapeHtml(l.title) + '</button>';
      }).join('');
    }
    if (el.cmpListBRow) {
      el.cmpListBRow.innerHTML = lists.map(function (l) {
        return '<button type="button" class="cat-filter-pill' + (l.id === cmpListBId ? ' is-active' : '') + '" data-cmp-b="' + escapeHtml(l.id) + '">' + escapeHtml(l.title) + '</button>';
      }).join('');
    }

    const listA = lists.find(function (l) { return l.id === cmpListAId; }) || state;
    const listB = lists.find(function (l) { return l.id === cmpListBId; }) || state;
    const diff = COMPARE.compareTwoLists(listA, listB);

    if (el.cmpAffinityVal) el.cmpAffinityVal.textContent = diff.affinityPct + '%';
    if (el.cmpCommonCount) el.cmpCommonCount.textContent = String(diff.common.length);
    if (el.cmpExactCount) el.cmpExactCount.textContent = String(diff.exactMatches);
    if (el.cmpDiffCount) el.cmpDiffCount.textContent = String(diff.onlyA.length + diff.onlyB.length);

    if (!el.cmpListsResults) return;
    if (!diff.common.length && !diff.onlyA.length && !diff.onlyB.length) {
      el.cmpListsResults.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-800">Clasifica tarjetas con nombre en ambas listas para comparar coincidencias y diferencias.</p>';
      return;
    }
    const parts = [];
    if (diff.common.length) {
      parts.push('<p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">En común (' + diff.common.length + ')</p>');
      diff.common.forEach(function (c) {
        const badge = c.exact
          ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black">Igual</span>'
          : (c.diff > 0
              ? '<span class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-black">Sube +' + c.diff + ' en B</span>'
              : '<span class="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-black">Baja ' + c.diff + ' en B</span>');
        parts.push(
          '<div class="px-3 py-2 rounded-xl bg-slate-950/75 border border-slate-800 flex flex-wrap items-center justify-between gap-2">' +
            '<span class="text-xs font-bold text-white">' + escapeHtml(c.text) + '</span>' +
            '<div class="flex items-center gap-1.5 text-[10px] font-black">' +
              '<span class="px-2 py-0.5 rounded-md text-slate-950" style="background:' + escapeHtml(c.colorA) + ';">A: ' + escapeHtml(c.tierA) + '</span>' +
              '<span class="text-slate-500">→</span>' +
              '<span class="px-2 py-0.5 rounded-md text-slate-950" style="background:' + escapeHtml(c.colorB) + ';">B: ' + escapeHtml(c.tierB) + '</span>' +
              badge +
            '</div>' +
          '</div>'
        );
      });
    }
    if (diff.onlyA.length) {
      parts.push('<p class="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300 pt-2">Solo en A (' + diff.onlyA.length + ')</p>');
      parts.push('<div class="flex flex-wrap gap-1.5">' + diff.onlyA.map(function (it) {
        return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-200">' + escapeHtml(it.text) + ' · ' + escapeHtml(it.tierLabel) + '</span>';
      }).join('') + '</div>');
    }
    if (diff.onlyB.length) {
      parts.push('<p class="text-[10px] font-extrabold uppercase tracking-wider text-indigo-300 pt-2">Solo en B (' + diff.onlyB.length + ')</p>');
      parts.push('<div class="flex flex-wrap gap-1.5">' + diff.onlyB.map(function (it) {
        return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-200">' + escapeHtml(it.text) + ' · ' + escapeHtml(it.tierLabel) + '</span>';
      }).join('') + '</div>');
    }
    el.cmpListsResults.innerHTML = parts.join('');
  }

  function setCompareTab(tab) {
    compareTab = tab === 'lists' ? 'lists' : 'duel';
    const isDuel = compareTab === 'duel';
    if (el.cmpPanelDuel) el.cmpPanelDuel.classList.toggle('hidden', !isDuel);
    if (el.cmpPanelLists) el.cmpPanelLists.classList.toggle('hidden', isDuel);
    if (el.cmpTabDuel) {
      el.cmpTabDuel.className = isDuel
        ? 'py-2 rounded-xl text-xs font-black transition bg-cyan-500/20 border border-cyan-400/45 text-cyan-200'
        : 'py-2 rounded-xl text-xs font-bold transition text-slate-400 border border-transparent hover:text-white';
    }
    if (el.cmpTabLists) {
      el.cmpTabLists.className = !isDuel
        ? 'py-2 rounded-xl text-xs font-black transition bg-indigo-500/20 border border-indigo-400/45 text-indigo-200'
        : 'py-2 rounded-xl text-xs font-bold transition text-slate-400 border border-transparent hover:text-white';
    }
    if (isDuel) renderDuelTab();
    else renderListsCompareTab();
  }

  function openCompareModal(tab) {
    if (!el.compareModal) return;
    closeListSwitcherMenu();
    setCompareTab(tab || compareTab);
    el.compareModal.classList.remove('hidden');
    el.compareModal.classList.add('flex');
  }

  function closeCompareModal() {
    if (!el.compareModal) return;
    el.compareModal.classList.add('hidden');
    el.compareModal.classList.remove('flex');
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

  // =========================================================================
  // v2.0 · SALAS COLABORATIVAS Y VOTACIÓN COMUNITARIA EN VIVO
  // =========================================================================
  function getCollabPayload() {
    return COLLAB.buildRoomPayload(state, {
      roomCode: collabRoomCode,
      roomClosed: collabRoomClosed,
      votes: collabVotes,
      includeHostVote: collabIncludeHost,
    });
  }

  function bindCollabChannel(code) {
    if (collabChannel && typeof collabChannel.close === 'function') {
      try { collabChannel.close(); } catch (_) {}
    }
    collabChannel = COLLAB ? COLLAB.createChannel(code) : null;
    if (!collabChannel) return;
    collabChannel.onmessage = function (ev) {
      const msg = ev && ev.data;
      if (!msg || msg.roomCode !== collabRoomCode) return;
      if (msg.type === 'tierlist_vote_submit' && msg.vote) {
        collabVotes = COLLAB.mergeVote(collabVotes, msg.vote, state.tiers.length);
        renderCollabModal();
        scheduleCollabRepublish();
        showToast('Nuevo voto recibido de ' + (msg.vote.voterName || 'Invitado'));
      }
    };
  }

  function scheduleCollabRepublish() {
    if (!COLLAB || !collabRoomCode) return;
    if (collabAutoTimer) clearTimeout(collabAutoTimer);
    collabAutoTimer = setTimeout(async function () {
      if (!collabRoomCode) return;
      await COLLAB.publishRoom(collabRoomCode, getCollabPayload(), collabChannel);
      renderCollabModal();
    }, 900);
  }

  function setCollabOrgMode(mode) {
    collabOrgMode = mode === 'register' ? 'register' : 'login';
    const isReg = collabOrgMode === 'register';
    if (el.collabOrgModeLogin) el.collabOrgModeLogin.classList.toggle('is-active', !isReg);
    if (el.collabOrgModeReg) el.collabOrgModeReg.classList.toggle('is-active', isReg);
    if (el.collabOrgDisplay) el.collabOrgDisplay.classList.toggle('hidden', !isReg);
    if (el.collabOrgSubmitBtn) el.collabOrgSubmitBtn.textContent = isReg ? 'Crear cuenta' : 'Conectar cuenta';
  }

  function renderCollabModal() {
    if (!COLLAB) return;
    const hasRoom = Boolean(collabRoomCode);
    if (el.collabLiveDot) el.collabLiveDot.classList.toggle('hidden', !hasRoom);
    if (el.collabCodeDisplay) el.collabCodeDisplay.textContent = hasRoom ? collabRoomCode : '—';
    if (el.collabStatusPill) {
      if (!hasRoom) {
        el.collabStatusPill.className = 'text-[10px] font-black px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300';
        el.collabStatusPill.textContent = 'Sin sala';
      } else if (collabRoomClosed) {
        el.collabStatusPill.className = 'text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200';
        el.collabStatusPill.textContent = 'Cerrada';
      } else {
        el.collabStatusPill.className = 'text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-200';
        el.collabStatusPill.textContent = COLLAB.hasEditorSession() ? 'En vivo · Nube' : 'En vivo · Local';
      }
    }
    if (el.collabStartBtn) el.collabStartBtn.textContent = hasRoom ? 'Sincronizar ahora' : 'Publicar sala';
    if (el.collabCopyLinkBtn) el.collabCopyLinkBtn.classList.toggle('hidden', !hasRoom);
    if (el.collabOpenLiveLink) {
      el.collabOpenLiveLink.classList.toggle('hidden', !hasRoom);
      if (hasRoom) el.collabOpenLiveLink.href = COLLAB.buildLiveUrl(collabRoomCode, window.location.href);
    }
    if (el.collabActiveActions) el.collabActiveActions.classList.toggle('hidden', !hasRoom);
    if (el.collabIncludeHostToggle) el.collabIncludeHostToggle.checked = collabIncludeHost;
    if (el.collabToggleCloseBtn) el.collabToggleCloseBtn.textContent = collabRoomClosed ? 'Reabrir votación' : 'Cerrar votación';

    // Org session UI
    const isMaster = COLLAB.isMasterAdmin();
    const org = COLLAB.getOrgUser();
    if (el.collabOrgBox) el.collabOrgBox.classList.toggle('hidden', isMaster);
    if (el.collabOrgForm) el.collabOrgForm.classList.toggle('hidden', Boolean(org));
    if (el.collabOrgLogoutBtn) el.collabOrgLogoutBtn.classList.toggle('hidden', !org);
    if (el.collabOrgModeLogin) el.collabOrgModeLogin.classList.toggle('hidden', Boolean(org));
    if (el.collabOrgModeReg) el.collabOrgModeReg.classList.toggle('hidden', Boolean(org));
    if (el.collabOrgStatus) {
      el.collabOrgStatus.textContent = org
        ? ('Conectado como ' + (org.displayName || org.username) + ' · Tus salas se sincronizan en Google Sheets.')
        : 'Sin sesión se sincroniza al instante en este navegador y por códigos de voto.';
    }

    // Consensus summary
    const items = COLLAB.extractAllItems(state);
    const consensus = COLLAB.computeCommunityAverage(state.tiers, items, collabVotes, { includeHostVote: collabIncludeHost });
    if (el.collabVotersSummary) {
      el.collabVotersSummary.textContent = consensus.totalVoters + (consensus.totalVoters === 1 ? ' votante' : ' votantes') + ' · ' + consensus.totalBallots + ' votos';
    }
    if (el.collabVotersList) {
      if (!consensus.ballots.length) {
        el.collabVotersList.innerHTML = '<span class="text-[11px] text-slate-500">Comparte el enlace o importa códigos TLVOTE1:... para ver votos aquí.</span>';
      } else {
        el.collabVotersList.innerHTML = consensus.ballots.map(function (b) {
          return '<span class="px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-200">' +
            escapeHtml(b.voterName || 'Invitado') + ' <span class="text-emerald-300">(' + Object.keys(b.rankings || {}).length + ')</span></span>';
        }).join('');
      }
    }
    const canApply = consensus.totalBallots > 0;
    if (el.collabApplyAvgBtn) el.collabApplyAvgBtn.disabled = !canApply;
    if (el.collabSaveAvgListBtn) el.collabSaveAvgListBtn.disabled = !canApply;
  }

  function openCollabModal() {
    if (!COLLAB || !el.collabModal) return;
    closeListSwitcherMenu();
    renderCollabModal();
    el.collabModal.classList.remove('hidden');
    el.collabModal.classList.add('flex');
  }

  function closeCollabModal() {
    if (!el.collabModal) return;
    el.collabModal.classList.add('hidden');
    el.collabModal.classList.remove('flex');
  }

  async function publishOrSyncCollabRoom() {
    if (!COLLAB) return;
    if (!collabRoomCode) {
      collabRoomCode = COLLAB.generateRoomCode();
      collabRoomClosed = false;
      bindCollabChannel(collabRoomCode);
    }
    const payload = getCollabPayload();
    const res = await COLLAB.publishRoom(collabRoomCode, payload, collabChannel);
    COLLAB.setActiveRoom(collabRoomCode);
    renderCollabModal();
    if (res && res.cloudSynced) {
      showToast('Sala publicada en la nube: ' + collabRoomCode);
    } else if (res && res.localOnly) {
      showToast('Sala activa localmente: ' + collabRoomCode);
    } else {
      showToast((res && res.error) || 'No se pudo sincronizar la sala.');
    }
  }

  function importCollabVoteCodes(rawText) {
    if (!COLLAB) return 0;
    const decoded = COLLAB.decodeVoteCode(rawText, state.tiers.length);
    if (!decoded.length) {
      showToast('No se encontraron códigos TLVOTE1 válidos.');
      return 0;
    }
    decoded.forEach(function (entry) {
      collabVotes = COLLAB.mergeVote(collabVotes, entry.vote, state.tiers.length);
    });
    if (collabRoomCode) scheduleCollabRepublish();
    renderCollabModal();
    showToast(decoded.length + (decoded.length === 1 ? ' voto sumado.' : ' votos sumados.'));
    return decoded.length;
  }

  function applyCommunityAverageToBoard(asNewList) {
    if (!COLLAB) return;
    const items = COLLAB.extractAllItems(state);
    const consensus = COLLAB.computeCommunityAverage(state.tiers, items, collabVotes, { includeHostVote: collabIncludeHost });
    if (!consensus.totalBallots) {
      showToast('Aún no hay votos para calcular el promedio.');
      return;
    }
    if (asNewList) {
      if (library.lists.length >= STORAGE.MAX_LISTS) {
        showToast('Límite de biblioteca alcanzado (' + STORAGE.MAX_LISTS + ').');
        return;
      }
      const created = STORAGE.createNewList({
        title: ((state.title || 'Tier List') + ' · Comunidad').slice(0, 60),
        category: state.category || 'General',
        cardStyle: state.cardStyle,
        tiers: consensus.consensusTiers,
        pool: consensus.unvotedItems,
      });
      library.lists.unshift(created);
      library.activeListId = created.id;
      state = created;
      resetTierHistory();
      saveState();
      renderAll();
      closeCollabModal();
      showToast('Nueva lista creada con el promedio comunitario.');
      return;
    }
    state.tiers = consensus.consensusTiers;
    state.pool = consensus.unvotedItems;
    saveState();
    renderAll();
    closeCollabModal();
    showToast('Promedio comunitario aplicado al tablero.');
  }

  function isPresentationOpen() {
    return Boolean(el.presentOverlay && !el.presentOverlay.classList.contains('hidden'));
  }

  function stopPresentAutoPlay() {
    if (presentAutoTimer) {
      clearInterval(presentAutoTimer);
      presentAutoTimer = null;
    }
    if (presentState) presentState.autoPlay = false;
  }

  function startPresentAutoPlay() {
    stopPresentAutoPlay();
    if (!presentState || presentState.mode !== 'reveal') return;
    const prog = PRESENT.getProgress(presentState);
    if (!prog.total || prog.done) return;
    presentState.autoPlay = true;
    presentAutoTimer = setInterval(function () {
      if (!isPresentationOpen() || !presentState || presentState.mode !== 'reveal') {
        stopPresentAutoPlay();
        return;
      }
      handlePresentNext();
      if (!presentState || PRESENT.getProgress(presentState).done) {
        stopPresentAutoPlay();
        renderPresentation();
      }
    }, Math.round((presentState.intervalSec || 3.5) * 1000));
  }

  function togglePresentAutoPlay() {
    if (!presentState || presentState.mode !== 'reveal') return;
    if (presentState.autoPlay) {
      stopPresentAutoPlay();
    } else {
      startPresentAutoPlay();
    }
    renderPresentation();
  }

  function togglePresentFullscreen() {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(function () {});
      } else if (el.presentOverlay && typeof el.presentOverlay.requestFullscreen === 'function') {
        el.presentOverlay.requestFullscreen().catch(function () {});
      }
    } catch (_) {}
  }

  function openPresentationMode(forcedMode) {
    if (!PRESENT || !el.presentOverlay) return;
    closeListSwitcherMenu();
    stopPresentAutoPlay();
    const prevSound = presentState ? presentState.soundEnabled : true;
    const prevNotes = presentState ? presentState.showNotes : true;
    const prevOrder = presentState ? presentState.order : 'bottom_up';
    presentState = PRESENT.createPresentationState(state, {
      mode: forcedMode,
      order: prevOrder,
      soundEnabled: prevSound,
      showNotes: prevNotes,
    });
    PRESENT.audio.setEnabled(presentState.soundEnabled);
    PRESENT.audio.unlock();
    el.presentOverlay.classList.remove('hidden');
    el.presentOverlay.classList.add('flex');
    renderPresentation();
  }

  function closePresentationMode() {
    stopPresentAutoPlay();
    if (el.presentOverlay) {
      el.presentOverlay.classList.add('hidden');
      el.presentOverlay.classList.remove('flex');
    }
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    } catch (_) {}
  }

  function handlePresentNext() {
    if (!PRESENT || !presentState) return;
    if (presentState.mode === 'live_rank') {
      skipLivePresentCard();
      return;
    }
    const res = PRESENT.stepRevealNext(presentState);
    if (res.step) {
      PRESENT.audio.playReveal(res.step.isTopTier);
      if (res.done) {
        stopPresentAutoPlay();
        setTimeout(function () { PRESENT.audio.playComplete(); }, 220);
      }
    } else if (res.done) {
      stopPresentAutoPlay();
    }
    renderPresentation();
  }

  function handlePresentPrev() {
    if (!PRESENT || !presentState || presentState.mode !== 'reveal') return;
    stopPresentAutoPlay();
    PRESENT.stepRevealPrev(presentState);
    renderPresentation();
  }

  function assignLivePresentCardToTier(tierIndex) {
    if (!PRESENT || !presentState || presentState.mode !== 'live_rank') return;
    const tier = state.tiers && state.tiers[tierIndex];
    const current = presentState.liveQueue && presentState.liveQueue[presentState.liveCursor];
    if (!tier || !current) return;

    const poolIdx = state.pool.findIndex(function (it) { return it.id === current.id; });
    if (poolIdx !== -1) {
      const moved = state.pool.splice(poolIdx, 1)[0];
      tier.items.push(moved);
      saveState();
      renderAll();
    }
    PRESENT.audio.playPlace();
    presentState.liveCursor += 1;
    if (presentState.liveCursor >= presentState.liveQueue.length) {
      setTimeout(function () { PRESENT.audio.playComplete(); }, 180);
    }
    renderPresentation();
  }

  function skipLivePresentCard() {
    if (!PRESENT || !presentState || presentState.mode !== 'live_rank') return;
    if (presentState.liveCursor < presentState.liveQueue.length) {
      presentState.liveCursor += 1;
      renderPresentation();
    }
  }

  function buildPresItemMetaHtml(item) {
    if (!presentState || !presentState.showNotes) return '';
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const note = typeof item.note === 'string' ? item.note.trim() : '';
    const parts = [];
    if (tags.length) {
      parts.push('<div class="flex flex-wrap items-center justify-center gap-1.5">' +
        tags.map(function (t) {
          return '<span class="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[10px] font-extrabold">#' + escapeHtml(t) + '</span>';
        }).join('') +
      '</div>');
    }
    if (note) {
      parts.push('<p class="text-xs sm:text-sm italic text-amber-200/90 max-w-xl leading-snug">' + escapeHtml(note) + '</p>');
    }
    return parts.join('');
  }

  function renderPresentation() {
    if (!PRESENT || !presentState || !el.presentOverlay) return;
    const isReveal = presentState.mode === 'reveal';
    const prog = PRESENT.getProgress(presentState);

    if (el.presTitle) el.presTitle.textContent = state.title || 'Mi Tier List';
    if (el.presProgressPill) el.presProgressPill.textContent = prog.current + ' / ' + prog.total;
    if (el.presProgressFill) el.presProgressFill.style.width = prog.pct + '%';

    if (el.presModeReveal) {
      el.presModeReveal.className = isReveal
        ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition bg-violet-500/28 border border-violet-400/50 text-violet-100'
        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.presModeLive) {
      el.presModeLive.className = !isReveal
        ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition bg-emerald-500/25 border border-emerald-400/50 text-emerald-100'
        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.presOrderWrap) el.presOrderWrap.classList.toggle('hidden', !isReveal);

    const setOrderBtn = function (btn, active) {
      if (!btn) return;
      btn.className = active
        ? 'px-2 py-1 rounded-lg text-[10px] font-extrabold transition bg-cyan-500/25 border border-cyan-400/45 text-cyan-200'
        : 'px-2 py-1 rounded-lg text-[10px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    };
    setOrderBtn(el.presOrderBottom, presentState.order === 'bottom_up');
    setOrderBtn(el.presOrderTop, presentState.order === 'top_down');
    setOrderBtn(el.presOrderRandom, presentState.order === 'random');

    if (el.presNotesBtn) {
      const notesOn = Boolean(presentState.showNotes);
      el.presNotesBtn.title = notesOn ? 'Ocultar notas y etiquetas' : 'Mostrar notas y etiquetas';
      el.presNotesBtn.setAttribute('aria-pressed', String(notesOn));
      el.presNotesBtn.className = notesOn
        ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/45 text-amber-200 transition active:scale-95 shrink-0'
        : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-500 transition active:scale-95 shrink-0';
    }
    if (el.presSoundBtn) {
      const soundOn = Boolean(presentState.soundEnabled);
      el.presSoundBtn.title = soundOn ? 'Silenciar audio' : 'Activar audio';
      el.presSoundBtn.setAttribute('aria-pressed', String(soundOn));
      el.presSoundBtn.className = soundOn
        ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 transition active:scale-95 shrink-0'
        : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-500 transition active:scale-95 shrink-0';
      el.presSoundBtn.innerHTML = soundOn
        ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
        : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
    }
    if (el.presFullscreenBtn) {
      const isFs = Boolean(typeof document !== 'undefined' && document.fullscreenElement);
      el.presFullscreenBtn.title = isFs ? 'Salir de pantalla completa' : 'Pantalla completa';
      el.presFullscreenBtn.setAttribute('aria-pressed', String(isFs));
      el.presFullscreenBtn.className = isFs
        ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-cyan-500/18 hover:bg-cyan-500/28 border border-cyan-400/45 text-cyan-200 transition active:scale-95 shrink-0'
        : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition active:scale-95 shrink-0';
      el.presFullscreenBtn.innerHTML = isFs
        ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
        : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
    }
    if (el.presAutoplayBtn) {
      const autoOn = Boolean(presentState.autoPlay);
      el.presAutoplayBtn.title = autoOn ? 'Pausar auto-play' : 'Auto-play (' + (presentState.intervalSec || 3.5) + 's)';
      el.presAutoplayBtn.setAttribute('aria-pressed', String(autoOn));
      el.presAutoplayBtn.className = autoOn
        ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 transition active:scale-95 shrink-0'
        : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/45 text-indigo-200 transition active:scale-95 shrink-0';
      el.presAutoplayBtn.innerHTML = autoOn
        ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>'
        : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
    }
    if (el.presControlsBar) {
      el.presControlsBar.classList.toggle('hidden', !isReveal);
    }
    if (el.presPrevBtn) el.presPrevBtn.disabled = presentState.cursor < 0;
    if (el.presNextBtn) el.presNextBtn.disabled = !prog.total || prog.done;

    // Spotlight
    if (el.presSpotlight) {
      el.presSpotlight.classList.remove('is-top-tier');
      if (isReveal) {
        if (!presentState.queue.length) {
          el.presSpotlight.innerHTML =
            '<p class="text-sm sm:text-base font-black text-white">Aún no hay elementos clasificados para revelar.</p>' +
            '<p class="text-xs text-slate-400">Clasifica tarjetas en el tablero o cambia al modo <strong>Clasificar en directo</strong> para ordenar tu bandeja paso a paso.</p>' +
            (state.pool.length ? '<button id="pres-switch-live-btn" type="button" class="px-4 py-2 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-100 text-xs font-black transition">Clasificar bandeja (' + state.pool.length + ')</button>' : '');
        } else if (presentState.cursor < 0) {
          el.presSpotlight.innerHTML =
            '<span class="px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-black uppercase tracking-wider">Listo para empezar</span>' +
            '<p class="text-lg sm:text-2xl font-black text-white">' + prog.total + (prog.total === 1 ? ' elemento listo' : ' elementos listos') + ' para revelar</p>' +
            '<p class="text-xs text-slate-400">Pulsa <strong>Siguiente</strong>, <strong>Espacio</strong> o <strong>Flecha derecha</strong> para iniciar el suspense.</p>';
        } else {
          const step = presentState.queue[presentState.cursor];
          if (step && step.isTopTier) el.presSpotlight.classList.add('is-top-tier');
          const imgHtml = step && step.item && step.item.image
            ? '<img src="' + step.item.image + '" alt="" class="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-white/25 shadow-2xl pres-card-pop" />'
            : '<div class="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center p-2 border border-white/25 shadow-xl pres-card-pop text-xs sm:text-sm font-black text-white" style="background:' + escapeHtml((step && step.item && step.item.color) || '#1e293b') + ';">' + escapeHtml((step && step.item && step.item.text) || '') + '</div>';
          el.presSpotlight.innerHTML =
            '<div class="flex flex-wrap items-center justify-center gap-2">' +
              '<span class="px-3 py-1 rounded-full text-slate-950 text-xs font-black" style="background:' + escapeHtml(step.tierColor) + ';">Tier ' + escapeHtml(step.tierLabel) + '</span>' +
              (step.isTopTier ? '<span class="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black uppercase">Máxima categoría</span>' : '') +
              '<span class="text-[11px] font-bold text-slate-400 tabular-nums">#' + prog.current + ' de ' + prog.total + '</span>' +
            '</div>' +
            '<div class="flex flex-col sm:flex-row items-center justify-center gap-4">' +
              imgHtml +
              '<div class="space-y-2 max-w-lg text-center sm:text-left">' +
                '<h3 class="text-xl sm:text-3xl font-black text-white leading-tight break-words">' + escapeHtml((step && step.item && step.item.text) || 'Imagen') + '</h3>' +
                buildPresItemMetaHtml(step.item) +
              '</div>' +
            '</div>';
        }
      } else {
        const current = presentState.liveQueue[presentState.liveCursor];
        if (!presentState.liveQueue.length) {
          el.presSpotlight.innerHTML =
            '<p class="text-sm sm:text-base font-black text-white">No hay tarjetas pendientes en la bandeja.</p>' +
            '<p class="text-xs text-slate-400">Añade tarjetas a "Elementos sin clasificar" o cambia al modo <strong>Revelar</strong>.</p>' +
            '<button id="pres-switch-reveal-btn" type="button" class="px-4 py-2 rounded-xl bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/45 text-violet-100 text-xs font-black transition">Ir a Revelar ranking</button>';
        } else if (!current) {
          el.presSpotlight.innerHTML =
            '<span class="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-black uppercase tracking-wider">Clasificación completada</span>' +
            '<p class="text-lg sm:text-2xl font-black text-white">Terminaste de recorrer la bandeja</p>' +
            '<button id="pres-switch-reveal-btn" type="button" class="px-4 py-2 rounded-xl bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/45 text-violet-100 text-xs font-black transition">Revelar ranking final</button>';
        } else {
          const imgHtml = current.image
            ? '<img src="' + current.image + '" alt="" class="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-white/25 shadow-2xl pres-card-pop" />'
            : '';
          const tierBtns = (state.tiers || []).map(function (t, i) {
            const keyHint = i < 9 ? ('[' + (i + 1) + '] ') : '';
            return '<button type="button" data-pres-tier-idx="' + i + '" class="px-3.5 py-2 rounded-xl font-black text-xs text-slate-950 transition active:scale-95 shadow-md" style="background:' + escapeHtml(t.color) + ';">' + keyHint + escapeHtml(t.label) + '</button>';
          }).join('');
          el.presSpotlight.innerHTML =
            '<div class="flex flex-wrap items-center justify-center gap-2">' +
              '<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-black uppercase">Clasificar en directo</span>' +
              '<span class="text-[11px] font-bold text-slate-400 tabular-nums">Tarjeta ' + (presentState.liveCursor + 1) + ' de ' + presentState.liveQueue.length + '</span>' +
            '</div>' +
            '<div class="flex flex-col sm:flex-row items-center justify-center gap-3">' +
              imgHtml +
              '<div class="space-y-1.5">' +
                '<h3 class="text-xl sm:text-3xl font-black text-white leading-tight break-words">' + escapeHtml(current.text || 'Imagen') + '</h3>' +
                buildPresItemMetaHtml(current) +
              '</div>' +
            '</div>' +
            '<div id="pres-live-tier-btns" class="flex flex-wrap items-center justify-center gap-2 pt-1">' +
              tierBtns +
              '<button id="pres-live-skip-btn" type="button" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold transition">Saltar (Espacio)</button>' +
            '</div>';
        }
      }
    }

    // Tablero
    if (el.presBoard) {
      const currentRevealItemId = (isReveal && presentState.cursor >= 0 && presentState.queue[presentState.cursor] && presentState.queue[presentState.cursor].item)
        ? presentState.queue[presentState.cursor].item.id
        : '';
      el.presBoard.innerHTML = (state.tiers || []).map(function (tier) {
        const items = Array.isArray(tier.items) ? tier.items : [];
        let cardsHtml = '';
        let hiddenCount = 0;

        items.forEach(function (it) {
          if (isReveal && !presentState.revealedIds[it.id]) {
            hiddenCount++;
            return;
          }
          const isCur = isReveal && it.id === currentRevealItemId;
          const cls = 'pres-card' + (it.image ? ' has-image' : '') + (isCur ? ' is-current pres-card-pop' : '');
          const bg = it.image ? '' : (' style="background:' + escapeHtml(it.color || '#1e293b') + ';"');
          cardsHtml +=
            '<div class="' + cls + '"' + bg + '>' +
              (it.image ? '<img src="' + it.image + '" alt="" />' : '') +
              (it.text ? '<span class="pres-card-caption">' + escapeHtml(it.text) + '</span>' : '') +
            '</div>';
        });

        if (isReveal && hiddenCount > 0) {
          cardsHtml += '<span class="pres-hidden-badge">' + hiddenCount + (hiddenCount === 1 ? ' oculto' : ' ocultos') + '</span>';
        }

        return (
          '<div class="pres-row">' +
            '<div class="pres-row-label" style="background:' + escapeHtml(tier.color) + ';">' + escapeHtml(tier.label) + '</div>' +
            '<div class="pres-row-items">' + cardsHtml + '</div>' +
          '</div>'
        );
      }).join('');
    }
  }

  function bindEvents() {
    el.editableTitle.addEventListener('blur', function () {
      state.title = el.editableTitle.textContent.trim().slice(0, 60) || 'Mi Tier List';
      el.editableTitle.textContent = state.title;
      saveState();
      renderListSwitcher();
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

    el.exportPngBtn.addEventListener('click', function () {
      if (el.exportModal) {
        openExportModal();
        return;
      }
      STORAGE.exportTierListPNG(state, getExportSettings()).then(function (filename) {
        showToast('Imagen descargada: ' + filename);
      }).catch(function () {
        showToast('No se pudo generar la imagen PNG.');
      });
    });

    // Estudio de Exportación PNG HD (v1.2, sin cierre al clic afuera)
    if (el.expCloseX) el.expCloseX.addEventListener('click', closeExportModal);
    if (el.expDoneBtn) el.expDoneBtn.addEventListener('click', closeExportModal);
    if (el.expFormatsGrid) {
      el.expFormatsGrid.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-exp-format]');
        if (!btn) return;
        updateExportSetting({ format: btn.getAttribute('data-exp-format') }, true);
      });
    }
    if (el.expThemesRow) {
      el.expThemesRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-exp-theme]');
        if (!btn) return;
        updateExportSetting({ bgTheme: btn.getAttribute('data-exp-theme') }, true);
      });
    }
    if (el.expWmToggle) {
      el.expWmToggle.addEventListener('change', function () {
        updateExportSetting({ watermarkEnabled: el.expWmToggle.checked }, true);
      });
    }
    if (el.expWmText) {
      el.expWmText.addEventListener('input', function () {
        updateExportSetting({ watermarkText: el.expWmText.value }, false);
      });
    }
    if (el.expWmReset) {
      el.expWmReset.addEventListener('click', function () {
        if (el.expWmText) el.expWmText.value = STORAGE.DEFAULT_WATERMARK;
        updateExportSetting({ watermarkText: STORAGE.DEFAULT_WATERMARK }, true);
      });
    }
    if (el.expWmPosRow) {
      el.expWmPosRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-wm-pos]');
        if (!btn) return;
        updateExportSetting({ watermarkPos: btn.getAttribute('data-wm-pos') }, true);
      });
    }
    if (el.expWmOpacityRow) {
      el.expWmOpacityRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-wm-op]');
        if (!btn) return;
        updateExportSetting({ watermarkOpacity: Number(btn.getAttribute('data-wm-op')) }, true);
      });
    }
    if (el.expCounterToggle) {
      el.expCounterToggle.addEventListener('change', function () {
        updateExportSetting({ showCounter: el.expCounterToggle.checked }, true);
      });
    }
    if (el.expDownloadBtn) {
      el.expDownloadBtn.addEventListener('click', async function () {
        el.expDownloadBtn.disabled = true;
        try {
          const filename = await STORAGE.exportTierListPNG(state, getExportSettings());
          showToast('PNG HD descargado: ' + filename);
        } catch (_) {
          showToast('No se pudo generar la imagen PNG.');
        } finally {
          el.expDownloadBtn.disabled = false;
        }
      });
    }
    if (el.expCopyImgBtn) {
      el.expCopyImgBtn.addEventListener('click', async function () {
        el.expCopyImgBtn.disabled = true;
        const ok = await STORAGE.copyTierListPNG(state, getExportSettings());
        el.expCopyImgBtn.disabled = false;
        showToast(ok ? 'Imagen copiada al portapapeles.' : 'Tu navegador no permitió copiar la imagen. Usa Descargar PNG HD.');
      });
    }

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

    // Búsqueda y filtro por etiquetas en el tablero (v1.3)
    if (el.cardSearchInput) {
      el.cardSearchInput.addEventListener('input', function () {
        cardSearchQuery = el.cardSearchInput.value || '';
        renderAll();
      });
    }
    if (el.cardSearchClear) {
      el.cardSearchClear.addEventListener('click', function () {
        cardSearchQuery = '';
        if (el.cardSearchInput) el.cardSearchInput.value = '';
        renderAll();
      });
    }
    if (el.cardFilterModeBtn) {
      el.cardFilterModeBtn.addEventListener('click', function () {
        filterHideNonMatches = !filterHideNonMatches;
        renderAll();
      });
    }
    if (el.cardTagsBar) {
      el.cardTagsBar.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-filter-tag]');
        if (!btn) return;
        activeTagFilter = btn.getAttribute('data-filter-tag') || '';
        renderAll();
      });
    }

    // Modal Comparación A vs B (v1.3, sin cierre al clic afuera)
    if (el.openCompareBtn) el.openCompareBtn.addEventListener('click', function () { openCompareModal('duel'); });
    if (el.cmpCloseX) el.cmpCloseX.addEventListener('click', closeCompareModal);
    if (el.cmpDoneBtn) el.cmpDoneBtn.addEventListener('click', closeCompareModal);
    if (el.cmpTabDuel) el.cmpTabDuel.addEventListener('click', function () { setCompareTab('duel'); });
    if (el.cmpTabLists) el.cmpTabLists.addEventListener('click', function () { setCompareTab('lists'); });
    if (el.cmpScopeAll) el.cmpScopeAll.addEventListener('click', function () { duelScope = 'all'; initOrResetDuel(); });
    if (el.cmpScopePool) el.cmpScopePool.addEventListener('click', function () { duelScope = 'pool'; initOrResetDuel(); });
    if (el.cmpDuelReset) el.cmpDuelReset.addEventListener('click', initOrResetDuel);
    const voteDuel = function (w) {
      if (!COMPARE || !duelSession) return;
      COMPARE.recordDuelVote(duelSession, w);
      renderDuelTab();
    };
    if (el.cmpCardA) el.cmpCardA.addEventListener('click', function () { voteDuel('a'); });
    if (el.cmpCardB) el.cmpCardB.addEventListener('click', function () { voteDuel('b'); });
    if (el.cmpPickA) el.cmpPickA.addEventListener('click', function () { voteDuel('a'); });
    if (el.cmpPickB) el.cmpPickB.addEventListener('click', function () { voteDuel('b'); });
    if (el.cmpPickTie) el.cmpPickTie.addEventListener('click', function () { voteDuel('tie'); });
    if (el.cmpPickSkip) el.cmpPickSkip.addEventListener('click', function () { voteDuel('skip'); });
    if (el.cmpApplyRankingBtn) el.cmpApplyRankingBtn.addEventListener('click', applyDuelRankingToBoard);
    if (el.cmpListARow) {
      el.cmpListARow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-cmp-a]');
        if (!btn) return;
        cmpListAId = btn.getAttribute('data-cmp-a');
        renderListsCompareTab();
      });
    }
    if (el.cmpListBRow) {
      el.cmpListBRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-cmp-b]');
        if (!btn) return;
        cmpListBId = btn.getAttribute('data-cmp-b');
        renderListsCompareTab();
      });
    }

    // Quick-rank modal (sin cierre al clic afuera)
    el.qrCloseX.addEventListener('click', closeQuickRankModal);
    if (el.qrTagsBox && el.qrTagsInput) {
      el.qrTagsBox.addEventListener('click', function (e) {
        const rmBtn = e.target.closest('[data-qr-remove-tag]');
        if (rmBtn) {
          const rmIdx = parseInt(rmBtn.getAttribute('data-qr-remove-tag'), 10);
          if (Number.isInteger(rmIdx) && rmIdx >= 0 && rmIdx < qrDraftTags.length) {
            qrDraftTags.splice(rmIdx, 1);
            renderQuickTagsEditor();
          }
          return;
        }
        el.qrTagsInput.focus();
      });
      el.qrTagsInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ',') {
          e.preventDefault();
          const val = el.qrTagsInput.value;
          if (val.trim()) {
            STORAGE.parseTagsInput(val).forEach(function (tg) { addDraftTag(tg); });
            el.qrTagsInput.value = '';
          }
        } else if (e.key === 'Backspace' && !el.qrTagsInput.value && qrDraftTags.length) {
          qrDraftTags.pop();
          renderQuickTagsEditor();
        }
      });
    }
    if (el.qrExistingTags) {
      el.qrExistingTags.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-qr-add-tag]');
        if (!btn) return;
        const pick = btn.getAttribute('data-qr-add-tag');
        const idx = qrDraftTags.findIndex(function (t) { return t.toLowerCase() === pick.toLowerCase(); });
        if (idx !== -1) {
          qrDraftTags.splice(idx, 1);
          renderQuickTagsEditor();
        } else {
          addDraftTag(pick);
        }
      });
    }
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
        if (el.qrTagsInput && el.qrTagsInput.value.trim()) {
          STORAGE.parseTagsInput(el.qrTagsInput.value).forEach(function (tg) { addDraftTag(tg); });
          el.qrTagsInput.value = '';
        }
        item.text = el.qrTextInput.value.trim().slice(0, 48);
        item.tags = qrDraftTags.slice(0, 5);
        if (el.qrNoteInput) item.note = el.qrNoteInput.value.trim().slice(0, 240);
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

    // Biblioteca multi-lista y Plantillas (v1.1)
    if (el.openLibraryBtn) el.openLibraryBtn.addEventListener('click', openLibraryModal);
    if (el.switcherOpenLibBtn) el.switcherOpenLibBtn.addEventListener('click', openLibraryModal);
    if (el.openTemplatesBtn) el.openTemplatesBtn.addEventListener('click', openTemplatesModal);
    if (el.quickNewListBtn) el.quickNewListBtn.addEventListener('click', createBlankList);
    if (el.switcherNewBtn) el.switcherNewBtn.addEventListener('click', createBlankList);
    if (el.quickDupListBtn) el.quickDupListBtn.addEventListener('click', function () { duplicateListById(state.id); });

    if (el.listSwitcherTrigger) {
      el.listSwitcherTrigger.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleListSwitcherMenu();
      });
    }
    if (el.listSwitcherOptions) {
      el.listSwitcherOptions.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-switch-list]');
        if (!btn) return;
        switchActiveList(btn.getAttribute('data-switch-list'));
      });
    }
    document.addEventListener('click', function (e) {
      if (el.listSwitcherWrap && !el.listSwitcherWrap.contains(e.target)) {
        closeListSwitcherMenu();
      }
    });

    if (el.libCloseX) el.libCloseX.addEventListener('click', closeLibraryModal);
    if (el.libDoneBtn) el.libDoneBtn.addEventListener('click', closeLibraryModal);
    if (el.libNewBlankBtn) el.libNewBlankBtn.addEventListener('click', createBlankList);
    if (el.libFromTemplateBtn) el.libFromTemplateBtn.addEventListener('click', openTemplatesModal);
    if (el.libExportAllBtn) {
      el.libExportAllBtn.addEventListener('click', function () {
        const file = STORAGE.exportJSON(library, { isLibrary: true });
        showToast('Biblioteca respaldada: ' + file);
      });
    }
    if (el.libSearchInput) {
      el.libSearchInput.addEventListener('input', function () {
        libSearchQuery = el.libSearchInput.value || '';
        renderLibraryModal();
      });
    }
    if (el.libCatFilterRow) {
      el.libCatFilterRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-lib-cat]');
        if (!btn) return;
        libCategoryFilter = btn.getAttribute('data-lib-cat') || 'Todas';
        renderLibraryModal();
      });
    }
    if (el.libCardsGrid) {
      el.libCardsGrid.addEventListener('click', function (e) {
        const openBtn = e.target.closest('[data-lib-open]');
        if (openBtn) {
          switchActiveList(openBtn.getAttribute('data-lib-open'));
          closeLibraryModal();
          return;
        }
        const dupBtn = e.target.closest('[data-lib-dup]');
        if (dupBtn) {
          duplicateListById(dupBtn.getAttribute('data-lib-dup'));
          return;
        }
        const delBtn = e.target.closest('[data-lib-del]');
        if (delBtn) {
          deleteListById(delBtn.getAttribute('data-lib-del'));
          return;
        }
        const catBtn = e.target.closest('[data-lib-cycle-cat]');
        if (catBtn) {
          cycleListCategory(catBtn.getAttribute('data-lib-cycle-cat'));
        }
      });
    }

    if (el.tplCloseX) el.tplCloseX.addEventListener('click', closeTemplatesModal);
    if (el.tplDoneBtn) el.tplDoneBtn.addEventListener('click', closeTemplatesModal);
    if (el.tplCatFilterRow) {
      el.tplCatFilterRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-tpl-cat]');
        if (!btn) return;
        tplCategoryFilter = btn.getAttribute('data-tpl-cat') || 'Todas';
        renderTemplatesModal();
      });
    }
    if (el.tplSaveCurrentBtn) el.tplSaveCurrentBtn.addEventListener('click', saveActiveListAsTemplate);
    if (el.tplExportPackBtn) el.tplExportPackBtn.addEventListener('click', openPackBuilder);
    if (el.packCancelBtn) el.packCancelBtn.addEventListener('click', closePackBuilder);
    if (el.packSelectList) {
      el.packSelectList.addEventListener('change', function (e) {
        const chk = e.target.closest('[data-pack-pick]');
        if (!chk) return;
        packSelectedIds[chk.getAttribute('data-pack-pick')] = Boolean(chk.checked);
        renderPackBuilder();
      });
    }
    if (el.packDownloadBtn) {
      el.packDownloadBtn.addEventListener('click', function () {
        if (!PACKS) return;
        const selected = buildCandidatePackTemplates()
          .filter(function (c) { return Boolean(packSelectedIds[c.tpl.id]); })
          .map(function (c) { return c.tpl; });
        if (!selected.length) { showToast('Marca al menos una plantilla.'); return; }
        const res = PACKS.exportPackFile(selected, {
          name: el.packNameInput ? el.packNameInput.value : 'Pack de Plantillas',
          author: el.packAuthorInput ? el.packAuthorInput.value : '',
        });
        closePackBuilder();
        showToast('Pack descargado: ' + res.filename + ' (' + PACKS.formatBytes(res.stats.approxBytes) + ')');
      });
    }
    if (el.tplImportPackBtn && el.tplImportPackFile) {
      el.tplImportPackBtn.addEventListener('click', function () {
        el.tplImportPackFile.value = '';
        el.tplImportPackFile.click();
      });
      el.tplImportPackFile.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () { handlePackFileImport(reader.result, false); };
        reader.readAsText(file, 'utf-8');
      });
    }
    if (el.packImpSaveBtn) el.packImpSaveBtn.addEventListener('click', function () { commitPendingPackImport(false); });
    if (el.packImpOpenBtn) el.packImpOpenBtn.addEventListener('click', function () { commitPendingPackImport(true); });
    if (el.packImpCancelBtn) el.packImpCancelBtn.addEventListener('click', hidePackImportPreview);

    if (el.tplCardsGrid) {
      el.tplCardsGrid.addEventListener('click', function (e) {
        const cCreate = e.target.closest('[data-ctpl-create]');
        if (cCreate && PACKS) {
          const ct = getCustomTemplates().find(function (x) { return x.id === cCreate.getAttribute('data-ctpl-create'); });
          if (!ct) return;
          if (library.lists.length >= STORAGE.MAX_LISTS) { showToast('Límite alcanzado (' + STORAGE.MAX_LISTS + ' listas).'); return; }
          const newList = PACKS.buildListFromCustomTemplate(ct);
          library.lists.unshift(newList);
          library.activeListId = newList.id;
          state = newList;
          resetTierHistory();
          saveState();
          closeTemplatesModal();
          renderAll();
          showToast('Lista creada desde plantilla propia: ' + newList.title);
          return;
        }
        const cApply = e.target.closest('[data-ctpl-apply]');
        if (cApply) {
          const ct = getCustomTemplates().find(function (x) { return x.id === cApply.getAttribute('data-ctpl-apply'); });
          if (!ct) return;
          const newTiers = ct.tiers.map(function (t, i) {
            return { id: 't_' + Date.now().toString(36) + '_' + i, label: t.label, color: t.color, items: [] };
          });
          (state.tiers || []).forEach(function (ot, i) {
            if (i < newTiers.length) newTiers[i].items.push.apply(newTiers[i].items, ot.items || []);
            else state.pool.push.apply(state.pool, ot.items || []);
          });
          state.tiers = newTiers;
          saveState();
          closeTemplatesModal();
          renderAll();
          showToast('Filas aplicadas conservando tus tarjetas.');
          return;
        }
        const cExport = e.target.closest('[data-ctpl-export]');
        if (cExport && PACKS) {
          const ct = getCustomTemplates().find(function (x) { return x.id === cExport.getAttribute('data-ctpl-export'); });
          if (!ct) return;
          const res = PACKS.exportPackFile([ct], { name: ct.name, description: ct.description });
          showToast('Plantilla exportada: ' + res.filename);
          return;
        }
        const cLink = e.target.closest('[data-ctpl-link]');
        if (cLink && PACKS) {
          const ct = getCustomTemplates().find(function (x) { return x.id === cLink.getAttribute('data-ctpl-link'); });
          if (!ct) return;
          const enc = PACKS.encodeCompactTemplateHash(ct);
          if (!enc.ok) { showToast(enc.error); return; }
          const shareUrl = window.location.href.split('#')[0] + enc.hash;
          STORAGE.copyTextReliable(shareUrl).then(function (ok) {
            showToast(ok ? 'Enlace de plantilla copiado.' : 'No se pudo copiar el enlace.');
          });
          return;
        }
        const cDel = e.target.closest('[data-ctpl-del]');
        if (cDel) {
          const id = cDel.getAttribute('data-ctpl-del');
          const list = getCustomTemplates();
          const idx = list.findIndex(function (x) { return x.id === id; });
          if (idx !== -1) {
            list.splice(idx, 1);
            saveState();
            renderTemplatesModal();
            showToast('Plantilla eliminada.');
          }
          return;
        }
        const createBtn = e.target.closest('[data-tpl-create]');
        if (createBtn) {
          createListFromTemplate(createBtn.getAttribute('data-tpl-create'));
          return;
        }
        const applyBtn = e.target.closest('[data-tpl-apply]');
        if (applyBtn) {
          applyTemplateScaleToActive(applyBtn.getAttribute('data-tpl-apply'));
        }
      });
    }

    // Data modal (sin cierre al clic afuera)
    el.openDataBtn.addEventListener('click', openDataModal);
    el.dataCloseX.addEventListener('click', closeDataModal);
    el.tierCloudSaveBtn.addEventListener('click', saveToCloudManual);
    el.tierCloudLoadBtn.addEventListener('click', function () { syncFromCloud(true); });
    el.exportJsonBtn.addEventListener('click', function () {
      const file = STORAGE.exportJSON(state);
      showToast('Respaldo descargado: ' + file);
    });
    if (el.exportLibraryJsonBtn) {
      el.exportLibraryJsonBtn.addEventListener('click', function () {
        const file = STORAGE.exportJSON(library, { isLibrary: true });
        showToast('Biblioteca descargada: ' + file);
      });
    }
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
          if (parsed.kind === 'tierpack') {
            closeDataModal();
            handlePackFileImport(parsed.raw, true);
          } else if (parsed.kind === 'library') {
            library = STORAGE.normalizeLibrary(parsed.library);
            state = STORAGE.getActiveList(library);
            resetTierHistory();
            saveState();
            renderAll();
            closeDataModal();
            showToast('Biblioteca importada (' + library.lists.length + ' listas).');
          } else {
            if (library.lists.length >= STORAGE.MAX_LISTS) {
              showToast('Límite de biblioteca alcanzado. Elimina una lista antes de importar.');
              return;
            }
            library.lists.unshift(parsed.list);
            library.activeListId = parsed.list.id;
            state = parsed.list;
            resetTierHistory();
            saveState();
            renderAll();
            closeDataModal();
            showToast('Tier List añadida a tu biblioteca: ' + parsed.list.title);
          }
        } catch (_) {
          showToast('No se pudo leer el JSON.');
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    // Modo Presentación Paso a Paso (v1.5)
    if (el.openPresentBtn) el.openPresentBtn.addEventListener('click', function () { openPresentationMode(); });
    if (el.presExitBtn) el.presExitBtn.addEventListener('click', closePresentationMode);
    if (el.presModeReveal) {
      el.presModeReveal.addEventListener('click', function () {
        if (!PRESENT) return;
        stopPresentAutoPlay();
        presentState = PRESENT.createPresentationState(state, {
          mode: 'reveal',
          order: presentState ? presentState.order : 'bottom_up',
          soundEnabled: presentState ? presentState.soundEnabled : true,
          showNotes: presentState ? presentState.showNotes : true,
        });
        renderPresentation();
      });
    }
    if (el.presModeLive) {
      el.presModeLive.addEventListener('click', function () {
        if (!PRESENT) return;
        stopPresentAutoPlay();
        presentState = PRESENT.createPresentationState(state, {
          mode: 'live_rank',
          order: presentState ? presentState.order : 'bottom_up',
          soundEnabled: presentState ? presentState.soundEnabled : true,
          showNotes: presentState ? presentState.showNotes : true,
        });
        renderPresentation();
      });
    }
    const setPresentOrder = function (order) {
      if (!PRESENT || !presentState) return;
      stopPresentAutoPlay();
      presentState = PRESENT.createPresentationState(state, {
        mode: 'reveal',
        order: order,
        soundEnabled: presentState.soundEnabled,
        showNotes: presentState.showNotes,
      });
      renderPresentation();
    };
    if (el.presOrderBottom) el.presOrderBottom.addEventListener('click', function () { setPresentOrder('bottom_up'); });
    if (el.presOrderTop) el.presOrderTop.addEventListener('click', function () { setPresentOrder('top_down'); });
    if (el.presOrderRandom) el.presOrderRandom.addEventListener('click', function () { setPresentOrder('random'); });
    if (el.presNotesBtn) {
      el.presNotesBtn.addEventListener('click', function () {
        if (!presentState) return;
        presentState.showNotes = !presentState.showNotes;
        renderPresentation();
      });
    }
    if (el.presSoundBtn) {
      el.presSoundBtn.addEventListener('click', function () {
        if (!PRESENT || !presentState) return;
        presentState.soundEnabled = !presentState.soundEnabled;
        PRESENT.audio.setEnabled(presentState.soundEnabled);
        if (presentState.soundEnabled) PRESENT.audio.unlock();
        renderPresentation();
      });
    }
    if (el.presFullscreenBtn) el.presFullscreenBtn.addEventListener('click', togglePresentFullscreen);
    document.addEventListener('fullscreenchange', function () {
      if (isPresentationOpen()) renderPresentation();
    });
    if (el.presPrevBtn) el.presPrevBtn.addEventListener('click', handlePresentPrev);
    if (el.presNextBtn) el.presNextBtn.addEventListener('click', handlePresentNext);
    if (el.presAutoplayBtn) el.presAutoplayBtn.addEventListener('click', togglePresentAutoPlay);
    if (el.presRevealAllBtn) {
      el.presRevealAllBtn.addEventListener('click', function () {
        if (!PRESENT || !presentState) return;
        stopPresentAutoPlay();
        PRESENT.revealAll(presentState);
        renderPresentation();
      });
    }
    if (el.presResetBtn) {
      el.presResetBtn.addEventListener('click', function () {
        if (!PRESENT || !presentState) return;
        stopPresentAutoPlay();
        PRESENT.resetReveal(presentState);
        renderPresentation();
      });
    }
    if (el.presSpotlight) {
      el.presSpotlight.addEventListener('click', function (e) {
        const tierBtn = e.target.closest('[data-pres-tier-idx]');
        if (tierBtn) {
          const idx = parseInt(tierBtn.getAttribute('data-pres-tier-idx'), 10);
          if (Number.isInteger(idx)) assignLivePresentCardToTier(idx);
          return;
        }
        if (e.target.closest('#pres-live-skip-btn')) {
          skipLivePresentCard();
          return;
        }
        if (e.target.closest('#pres-switch-live-btn')) {
          openPresentationMode('live_rank');
          return;
        }
        if (e.target.closest('#pres-switch-reveal-btn')) {
          openPresentationMode('reveal');
        }
      });
    }

    // Sala Colaborativa y Votación en Vivo (v2.0)
    if (el.openCollabBtn) el.openCollabBtn.addEventListener('click', openCollabModal);
    if (el.collabCloseX) el.collabCloseX.addEventListener('click', closeCollabModal);
    if (el.collabDoneBtn) el.collabDoneBtn.addEventListener('click', closeCollabModal);
    if (el.collabStartBtn) el.collabStartBtn.addEventListener('click', publishOrSyncCollabRoom);
    if (el.collabCopyLinkBtn) {
      el.collabCopyLinkBtn.addEventListener('click', function () {
        if (!collabRoomCode) return;
        const link = COLLAB.buildLiveUrl(collabRoomCode, window.location.href);
        STORAGE.copyTextReliable(link).then(function (ok) {
          if (ok) showToast('Enlace en vivo copiado.');
        });
      });
    }
    if (el.collabIncludeHostToggle) {
      el.collabIncludeHostToggle.addEventListener('change', function () {
        collabIncludeHost = Boolean(el.collabIncludeHostToggle.checked);
        renderCollabModal();
        if (collabRoomCode) scheduleCollabRepublish();
      });
    }
    if (el.collabToggleCloseBtn) {
      el.collabToggleCloseBtn.addEventListener('click', async function () {
        if (!collabRoomCode) return;
        if (collabRoomClosed) {
          const res = await COLLAB.reopenRoom(collabRoomCode, getCollabPayload(), collabChannel);
          collabRoomClosed = false;
          showToast(res && res.cloudSynced ? 'Votación reabierta.' : 'Votación reabierta localmente.');
        } else {
          const res = await COLLAB.closeRoom(collabRoomCode, getCollabPayload(), collabChannel);
          collabRoomClosed = true;
          showToast(res && res.cloudSynced ? 'Votación cerrada.' : 'Votación cerrada localmente.');
        }
        renderCollabModal();
      });
    }
    if (el.collabStopBtn) {
      el.collabStopBtn.addEventListener('click', function () {
        if (collabAutoTimer) { clearTimeout(collabAutoTimer); collabAutoTimer = null; }
        if (collabChannel && typeof collabChannel.close === 'function') {
          try { collabChannel.close(); } catch (_) {}
        }
        collabChannel = null;
        collabRoomCode = '';
        collabRoomClosed = false;
        COLLAB.setActiveRoom('');
        renderCollabModal();
        showToast('Sala desconectada.');
      });
    }
    if (el.collabOrgModeLogin) el.collabOrgModeLogin.addEventListener('click', function () { setCollabOrgMode('login'); });
    if (el.collabOrgModeReg) el.collabOrgModeReg.addEventListener('click', function () { setCollabOrgMode('register'); });
    if (el.collabOrgLogoutBtn) {
      el.collabOrgLogoutBtn.addEventListener('click', function () {
        COLLAB.logoutOrg();
        renderCollabModal();
        showToast('Sesión de organizador cerrada.');
      });
    }
    if (el.collabOrgForm) {
      el.collabOrgForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const u = el.collabOrgUser ? el.collabOrgUser.value.trim() : '';
        const p = el.collabOrgPass ? el.collabOrgPass.value : '';
        const d = el.collabOrgDisplay ? el.collabOrgDisplay.value.trim() : '';
        if (!u || !p) { showToast('Ingresa usuario y contraseña.'); return; }
        const res = collabOrgMode === 'register'
          ? await COLLAB.registerOrg(u, d || u, p)
          : await COLLAB.loginOrg(u, p);
        if (res && res.ok) {
          if (el.collabOrgPass) el.collabOrgPass.value = '';
          renderCollabModal();
          showToast('Cuenta conectada: ' + (res.user.displayName || res.user.username));
        } else {
          showToast((res && res.error) || 'No se pudo autenticar.');
        }
      });
    }
    if (el.collabImportCodesBtn) {
      el.collabImportCodesBtn.addEventListener('click', function () {
        const raw = el.collabImportCodesInput ? el.collabImportCodesInput.value : '';
        if (importCollabVoteCodes(raw) > 0 && el.collabImportCodesInput) {
          el.collabImportCodesInput.value = '';
        }
      });
    }
    if (el.collabApplyAvgBtn) el.collabApplyAvgBtn.addEventListener('click', function () { applyCommunityAverageToBoard(false); });
    if (el.collabSaveAvgListBtn) el.collabSaveAvgListBtn.addEventListener('click', function () { applyCommunityAverageToBoard(true); });

    window.addEventListener('storage', function (e) {
      if (!COLLAB || !collabRoomCode) return;
      if (e.key === COLLAB.LOCAL_ROOM_PREFIX + collabRoomCode && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && parsed.app === 'tierlist' && Array.isArray(parsed.votes)) {
            parsed.votes.forEach(function (v) {
              collabVotes = COLLAB.mergeVote(collabVotes, v, state.tiers.length);
            });
            renderCollabModal();
          }
        } catch (_) {}
      }
    });

    document.addEventListener('keydown', function (e) {
      if (isPresentationOpen()) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closePresentationMode();
          return;
        }
        if (presentState && presentState.mode === 'reveal') {
          if (e.key === ' ' || e.key === 'ArrowRight') {
            e.preventDefault();
            handlePresentNext();
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handlePresentPrev();
            return;
          }
        } else if (presentState && presentState.mode === 'live_rank') {
          if (e.key >= '1' && e.key <= '9') {
            const idx = parseInt(e.key, 10) - 1;
            if (idx < state.tiers.length) {
              e.preventDefault();
              assignLivePresentCardToTier(idx);
            }
            return;
          }
          if (e.key === ' ' || e.key === 'ArrowRight') {
            e.preventDefault();
            skipLivePresentCard();
            return;
          }
        }
        return;
      }
      if (e.key === 'Escape') {
        if (el.listSwitcherMenu && !el.listSwitcherMenu.classList.contains('hidden')) closeListSwitcherMenu();
        else if (el.collabModal && !el.collabModal.classList.contains('hidden')) closeCollabModal();
        else if (el.compareModal && !el.compareModal.classList.contains('hidden')) closeCompareModal();
        else if (el.exportModal && !el.exportModal.classList.contains('hidden')) closeExportModal();
        else if (el.templatesModal && !el.templatesModal.classList.contains('hidden')) closeTemplatesModal();
        else if (el.libraryModal && !el.libraryModal.classList.contains('hidden')) closeLibraryModal();
        else if (!el.quickRankModal.classList.contains('hidden')) closeQuickRankModal();
        else if (!el.dataModal.classList.contains('hidden')) closeDataModal();
        return;
      }
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
      if (editing) return;
      if (el.compareModal && !el.compareModal.classList.contains('hidden') && compareTab === 'duel' && duelSession && duelSession.currentPair) {
        if (e.key === '1') { e.preventDefault(); COMPARE.recordDuelVote(duelSession, 'a'); renderDuelTab(); return; }
        if (e.key === '2') { e.preventDefault(); COMPARE.recordDuelVote(duelSession, 'b'); renderDuelTab(); return; }
      }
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
    library = STORAGE.loadLibrary();
    state = STORAGE.getActiveList(library);
    resetTierHistory();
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

    // Detectar plantilla compartida (#tpl=) o voto remoto (#vote=)
    if (window.location && window.location.hash) {
      if (COLLAB && window.location.hash.indexOf('#vote=') === 0) {
        openCollabModal();
        importCollabVoteCodes(window.location.hash);
        try { window.history.replaceState({}, '', window.location.pathname + window.location.search); } catch (_) {}
      } else if (PACKS && window.location.hash.indexOf('#tpl=') === 0) {
        const sharedTpl = PACKS.decodeCompactTemplateHash(window.location.hash);
        if (sharedTpl) {
          const stats = PACKS.computePackStats([sharedTpl]);
          openTemplatesModal();
          showPackImportPreview({ name: sharedTpl.name, author: '', description: sharedTpl.description, templates: [sharedTpl] }, stats);
          try { window.history.replaceState({}, '', window.location.pathname + window.location.search); } catch (_) {}
        }
      }
    }

    // Restaurar sala colaborativa activa si existe en caché
    if (COLLAB) {
      const savedCode = COLLAB.getActiveRoom();
      if (savedCode) {
        collabRoomCode = savedCode;
        const cached = COLLAB.readLocal(savedCode);
        if (cached && cached.app === 'tierlist') {
          collabRoomClosed = Boolean(cached.roomClosed);
          collabVotes = Array.isArray(cached.votes) ? cached.votes : [];
          collabIncludeHost = cached.includeHostVote !== false;
        }
        bindCollabChannel(savedCode);
        renderCollabModal();
      }
    }
  }

  init();
})();
