/**
 * =========================================================================
 * RULETA UNIVERSAL v4.0 · CONTROLADOR PRINCIPAL DE APLICACIÓN
 * - De 1 a 6 ruletas simultáneas:
 *   • 1 Ruleta: Escenario individual grande
 *   • 2 Ruletas: Escenario concéntrico clásico (Exterior ↻ + Interior ↺)
 *   • 3 a 6 Ruletas: Cuadrícula de ruletas separadas lado a lado con parada en cascada
 * - Pesos por opción (×1..×20), 3 velocidades (Rápido / Normal / Suspenso),
 *   Modo Presentación / Proyector (P) y Enlace Directo Compartible (#rdev=...)
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.RULETA_AUDIO;
  const WHEEL = window.RULETA_WHEEL;
  const STORAGE = window.RULETA_STORAGE;

  if (!AUDIO || !WHEEL || !STORAGE) {
    console.error('Ruleta Universal: Faltan módulos base (RULETA_AUDIO, RULETA_WHEEL o RULETA_STORAGE).');
    return;
  }

  const MAX_WHEELS = STORAGE.MAX_WHEELS || 8;
  const GROUP_LABELS = ['A', 'B', 'C', 'D'];
  const WHEEL_COUNT_LABELS = {
    1: '1 ruleta',
    2: '2 ruletas (1×2)',
    3: '3 ruletas (2+1)',
    4: '4 ruletas (2×2)',
    5: '5 ruletas (2×2+1)',
    6: '6 ruletas (3×2)',
    7: '7 ruletas (3×2+1)',
    8: '8 ruletas (4×2)',
  };
  const MAX_ITEMS = 120;

  const SPEED_PRESETS = {
    fast: { baseMin: 1750, baseJitter: 280, stagger: 210, minSpins: 3, maxSpins: 5 },
    normal: { baseMin: 4400, baseJitter: 650, stagger: 480, minSpins: 6, maxSpins: 8 },
    suspense: { baseMin: 7400, baseJitter: 900, stagger: 680, minSpins: 10, maxSpins: 14 },
  };

  // Estado global v4.0
  const state = {
    appTitle: 'Ruleta Universal',
    wheelCount: 1, // 1..8
    combineAllWheels: false,
    spinSpeed: 'normal', // 'fast' | 'normal' | 'suspense'
    visualTheme: 'studio', // 'studio' | 'neon' | 'casino' | 'minimal' | 'pastel'
    wheelMaterial: 'classic', // 'classic' | 'wood' | 'glass' | 'metal' | 'matte'
    fastElimination: false,
    pendingItemImage: '',
    imageTargetItemIdx: null,
    customPalette: STORAGE.normalizeCustomPalette(null),
    savedPalettes: [],
    statsHistory: [],
    statsScope: 'current', // 'current' | 'history' | 'sim'
    statsWheelIdx: 0,
    simStats: null,
    audioBankState: { bank: [], assigned: { tick: null, win: null, complete: null } },
    liveRoom: {
      active: false,
      code: '',
      lastSyncAt: 0,
      lastError: '',
      channel: null,
      pushTimer: null,
      cloudInFlight: false,
      pendingCloudPayload: null,
      activeSpinEvent: null,
      notice: null,
      lastSaveMs: 950,
      syncWaitingUntil: 0,
      pendingSpinTimer: null,
    },
    presentationMode: false,
    activeTab: 'wheels', // 'wheels' | 'results'
    editingWheelIdx: 0, // 0..5
    weightsPanelOpen: false,
    gameFinished: false,

    wheels: Array.from({ length: MAX_WHEELS }, (_, i) => STORAGE.createDefaultWheel(i)),

    // Resultados del sorteo actual: [{ id, picks: [{ wheelIdx, wheelName, val, color }], autoAssigned, time }]
    results: [],
    lastAutoResult: null,
    groupByIdx: 0,

    // Biblioteca local
    presets: [],

    // Audio
    soundEnabled: true,
    volume: 0.8,
    soundTheme: 'feria',

    // Física y animación para hasta 6 ruletas
    angles: Array.from({ length: MAX_WHEELS }, () => 0),
    highlights: Array.from({ length: MAX_WHEELS }, () => -1),
    pointers: Array.from({ length: MAX_WHEELS }, () => ({ angle: 0, vel: 0 })),
    anims: Array.from({ length: MAX_WHEELS }, () => ({
      active: false,
      start: 0,
      target: 0,
      duration: 0,
      done: true,
      lastIdx: -1,
    })),

    isSpinning: false,
    isCelebrating: false,
    celebrationStart: 0,
    celebrationDuration: 1650,
    spinTarget: 'all', // 'all' o índice numérico 0..5
    spinStartTime: 0,
    lastFrameTime: 0,

    // Confirmación previa de "Auto-eliminar al salir"
    hasConfirmedStart: false,
    pendingSpinTarget: 'all',

    pendingResult: null,
  };

  // Referencias al DOM
  const el = {
    appTitle: document.getElementById('editable-app-title'),
    wheelCountSelector: document.getElementById('wheel-count-selector'),
    wheelCountTrigger: document.getElementById('wheel-count-trigger'),
    wheelCountLabel: document.getElementById('wheel-count-label'),
    wheelCountChevron: document.getElementById('wheel-count-chevron'),
    wheelCountMenu: document.getElementById('wheel-count-menu'),
    wheelCountDec: document.getElementById('wheel-count-dec'),
    wheelCountInc: document.getElementById('wheel-count-inc'),
    combineAllWheelsBox: document.getElementById('combine-all-wheels-box'),
    combineAllWheelsToggle: document.getElementById('combine-all-wheels-toggle'),
    speedSelect: document.getElementById('speed-select'),
    openThemeBtn: document.getElementById('open-theme-btn'),
    openLiveBtn: document.getElementById('open-live-btn'),
    liveHostDot: document.getElementById('live-host-dot'),
    shareLinkBtn: document.getElementById('share-link-btn'),
    shareLinkLabel: document.getElementById('share-link-label'),
    presentationBtn: document.getElementById('presentation-btn'),
    exitPresentationBtn: document.getElementById('exit-presentation-btn'),
    openPresetsBtn: document.getElementById('open-presets-btn'),
    presetsCountBadge: document.getElementById('presets-count-badge'),
    mobileAudioToggleBtn: document.getElementById('mobile-audio-toggle-btn'),
    mobileAudioIcon: document.getElementById('mobile-audio-icon'),
    mobileAudioChevron: document.getElementById('mobile-audio-chevron'),
    audioControlsBar: document.getElementById('audio-controls-bar'),

    // Audio
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    soundIconOn: document.getElementById('sound-icon-on'),
    soundIconOff: document.getElementById('sound-icon-off'),
    soundLabel: document.getElementById('sound-label'),
    volumeSlider: document.getElementById('volume-slider'),
    volumeValue: document.getElementById('volume-value'),
    soundThemeSelect: document.getElementById('sound-theme-select'),
    testSoundBtn: document.getElementById('test-sound-btn'),
    openAudioCustomBtn: document.getElementById('open-audio-custom-btn'),
    customAudioDot: document.getElementById('custom-audio-dot'),

    // Escenario izquierdo
    statusDot: document.getElementById('status-dot'),
    statusText: document.getElementById('status-text'),
    fastElimStagePill: document.getElementById('fast-elim-stage-pill'),
    fastElimStageText: document.getElementById('fast-elim-stage-text'),
    wheelsBadgesRow: document.getElementById('wheels-badges-row'),
    finishedBanner: document.getElementById('finished-banner'),
    bannerNewGameBtn: document.getElementById('banner-new-game-btn'),

    // Escenario A: Concéntrico (1, 2 o 3 anillos en 1 rueda)
    concentricStageWrap: document.getElementById('concentric-stage-wrap'),
    concentricLegend: document.getElementById('concentric-legend'),
    wheelStage: document.getElementById('wheel-stage'),
    pointerWrap: document.getElementById('wheel-pointer-wrap'),
    canvasWrapper: document.getElementById('wheel-canvas-wrapper'),
    canvas: document.getElementById('wheel-canvas'),
    pointer: document.getElementById('wheel-pointer'),
    wheelGlow: document.getElementById('wheel-glow'),
    centerSpinBtn: document.getElementById('center-spin-btn'),
    centerSpinLabel: document.getElementById('center-spin-label'),
    liveTickersGrid: document.getElementById('live-tickers-grid'),

    // Escenario B: Máx. 2 ruedas concéntricas (4=3+1, 5=3+2, 6=3+3)
    multiWheelsGrid: document.getElementById('multi-wheels-grid'),

    // Botones de giro y utilidades
    mainSpinBtn: document.getElementById('main-spin-btn'),
    mainSpinIcon: document.getElementById('main-spin-icon'),
    mainSpinText: document.getElementById('main-spin-text'),
    quickSpinControls: document.getElementById('quick-spin-controls'),
    stageUtilityBar: document.getElementById('stage-utility-bar'),
    newGameBtn: document.getElementById('new-game-btn'),
    stageClearAllBtn: document.getElementById('stage-clear-all-btn'),

    // Panel derecho
    tabBtnWheels: document.getElementById('tab-btn-wheels'),
    tabLabelWheels: document.getElementById('tab-label-wheels'),
    tabBadgeWheels: document.getElementById('tab-badge-wheels'),
    tabBtnResults: document.getElementById('tab-btn-results'),
    tabBadgeResults: document.getElementById('tab-badge-results'),
    tabBtnStats: document.getElementById('tab-btn-stats'),
    panelWheels: document.getElementById('panel-wheels'),
    panelResults: document.getElementById('panel-results'),
    panelStats: document.getElementById('panel-stats'),
    statsWheelTabs: document.getElementById('stats-wheel-tabs'),
    statsScopeBar: document.getElementById('stats-scope-bar'),
    statsRunSimBtn: document.getElementById('stats-run-sim-btn'),
    statsClearHistoryBtn: document.getElementById('stats-clear-history-btn'),
    statsKpiSpins: document.getElementById('stats-kpi-spins'),
    statsKpiMae: document.getElementById('stats-kpi-mae'),
    statsFairnessBadge: document.getElementById('stats-fairness-badge'),
    statsKpiTop: document.getElementById('stats-kpi-top'),
    statsRowsList: document.getElementById('stats-rows-list'),
    statsEmptyState: document.getElementById('stats-empty-state'),

    // Editor unificado de ruleta activa
    wheelSelectorTabs: document.getElementById('wheel-selector-tabs'),
    wheelNameBox: document.getElementById('wheel-name-box'),
    wheelNameDot: document.getElementById('wheel-name-dot'),
    wheelNameInput: document.getElementById('wheel-name-input'),
    wheelIndexTag: document.getElementById('wheel-index-tag'),
    wheelClearSingleBtn: document.getElementById('wheel-clear-single-btn'),
    wheelAddForm: document.getElementById('wheel-add-form'),
    wheelItemInput: document.getElementById('wheel-item-input'),
    wheelItemImgBtn: document.getElementById('wheel-item-img-btn'),
    wheelItemImgFile: document.getElementById('wheel-item-img-file'),
    pendingItemImgBar: document.getElementById('pending-item-img-bar'),
    pendingItemImgPreview: document.getElementById('pending-item-img-preview'),
    pendingItemImgClear: document.getElementById('pending-item-img-clear'),
    wheelAddSubmit: document.getElementById('wheel-add-submit'),
    fastElimToggle: document.getElementById('fast-elim-toggle'),
    wheelBulkToggle: document.getElementById('wheel-bulk-toggle'),
    wheelBulkBox: document.getElementById('wheel-bulk-box'),
    wheelBulkTextarea: document.getElementById('wheel-bulk-textarea'),
    wheelBulkAppend: document.getElementById('wheel-bulk-append'),
    wheelBulkReplace: document.getElementById('wheel-bulk-replace'),
    wheelGenPrefix: document.getElementById('wheel-gen-prefix'),
    wheelGenCount: document.getElementById('wheel-gen-count'),
    wheelGenReplace: document.getElementById('wheel-gen-replace'),
    wheelGenAppend: document.getElementById('wheel-gen-append'),
    wheelAutoRemove: document.getElementById('wheel-auto-remove'),
    wheelRestoreBtn: document.getElementById('wheel-restore-btn'),
    wheelRemovedCount: document.getElementById('wheel-removed-count'),
    wheelShuffleBtn: document.getElementById('wheel-shuffle-btn'),
    wheelSortBtn: document.getElementById('wheel-sort-btn'),
    wheelResetWeightsBtn: document.getElementById('wheel-reset-weights-btn'),
    clearAllWheelsBtn: document.getElementById('clear-all-wheels-btn'),
    clearAllWheelsLabel: document.getElementById('clear-all-wheels-label'),
    wheelWeightsSection: document.getElementById('wheel-weights-section'),
    wheelWeightsToggle: document.getElementById('wheel-weights-toggle'),
    wheelWeightsBadge: document.getElementById('wheel-weights-badge'),
    wheelWeightsChevron: document.getElementById('wheel-weights-chevron'),
    wheelWeightsBody: document.getElementById('wheel-weights-body'),
    wheelWeightsList: document.getElementById('wheel-weights-list'),
    wheelWeightsEmpty: document.getElementById('wheel-weights-empty'),
    wheelItemsList: document.getElementById('wheel-items-list'),
    wheelEmptyState: document.getElementById('wheel-empty-state'),

    // Resultados
    resultsStatusPill: document.getElementById('results-status-pill'),
    copyResultsBtn: document.getElementById('copy-results-btn'),
    copyResultsLabel: document.getElementById('copy-results-label'),
    exportExcelBtn: document.getElementById('export-excel-btn'),
    resultsNewGameBtn: document.getElementById('results-new-game-btn'),
    clearResultsBtn: document.getElementById('clear-results-btn'),
    groupedResultsSection: document.getElementById('grouped-results-section'),
    groupedResultsHeading: document.getElementById('grouped-results-heading'),
    groupByTabs: document.getElementById('group-by-tabs'),
    groupedResultsCards: document.getElementById('grouped-results-cards'),
    resultsListHeading: document.getElementById('results-list-heading'),
    resultsList: document.getElementById('results-list'),
    resultsEmpty: document.getElementById('results-empty'),

    // Modales
    resultModal: document.getElementById('result-modal'),
    modalCloseX: document.getElementById('modal-close-x'),
    modalTitleHeading: document.getElementById('modal-title-heading'),
    modalPicksContainer: document.getElementById('modal-picks-container'),
    modalLastPreview: document.getElementById('modal-last-preview'),
    modalLastPreviewTitle: document.getElementById('modal-last-preview-title'),
    modalLastPreviewText: document.getElementById('modal-last-preview-text'),
    modalPrimaryBtn: document.getElementById('modal-primary-btn'),
    modalKeepBtn: document.getElementById('modal-keep-btn'),

    completeModal: document.getElementById('complete-modal'),
    completeCloseX: document.getElementById('complete-close-x'),
    completeModalHeading: document.getElementById('complete-modal-heading'),
    completeAutoBox: document.getElementById('complete-auto-box'),
    completeAutoText: document.getElementById('complete-auto-text'),
    completeSummaryList: document.getElementById('complete-summary-list'),
    completeCopyBtn: document.getElementById('complete-copy-btn'),
    completeCopyLabel: document.getElementById('complete-copy-label'),
    completeExcelBtn: document.getElementById('complete-excel-btn'),
    completeNewGameBtn: document.getElementById('complete-new-game-btn'),

    presetsModal: document.getElementById('presets-modal'),
    presetsCloseX: document.getElementById('presets-close-x'),
    savePresetForm: document.getElementById('save-preset-form'),
    presetNameInput: document.getElementById('preset-name-input'),
    presetsList: document.getElementById('presets-list'),
    presetsEmpty: document.getElementById('presets-empty'),
    ruletaCloudBox: document.getElementById('ruleta-cloud-box'),
    ruletaCloudStatus: document.getElementById('ruleta-cloud-status'),
    ruletaCloudSaveBtn: document.getElementById('ruleta-cloud-save-btn'),
    ruletaCloudLoadBtn: document.getElementById('ruleta-cloud-load-btn'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),
    presetShareLinkBtn: document.getElementById('preset-share-link-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),

    preSpinModal: document.getElementById('pre-spin-modal'),
    preSpinCloseX: document.getElementById('pre-spin-close-x'),
    preSpinList: document.getElementById('pre-spin-list'),
    preSpinConfirmBtn: document.getElementById('pre-spin-confirm-btn'),
    preSpinCancelBtn: document.getElementById('pre-spin-cancel-btn'),

    themeModal: document.getElementById('theme-modal'),
    themeCloseX: document.getElementById('theme-close-x'),
    themeDoneBtn: document.getElementById('theme-done-btn'),
    themeCardsGrid: document.getElementById('theme-cards-grid'),
    materialCardsGrid: document.getElementById('material-cards-grid'),
    customPaletteToggle: document.getElementById('custom-palette-toggle'),
    customPaletteSwatches: document.getElementById('custom-palette-swatches'),
    customPaletteAddBtn: document.getElementById('custom-palette-add-btn'),
    customPaletteShuffleBtn: document.getElementById('custom-palette-shuffle-btn'),
    customPaletteResetBtn: document.getElementById('custom-palette-reset-btn'),
    curatedPalettesRow: document.getElementById('curated-palettes-row'),
    savePaletteForm: document.getElementById('save-palette-form'),
    paletteNameInput: document.getElementById('palette-name-input'),
    savedPalettesList: document.getElementById('saved-palettes-list'),
    savedPalettesEmpty: document.getElementById('saved-palettes-empty'),
    themeActiveSummary: document.getElementById('theme-active-summary'),

    customAudioModal: document.getElementById('custom-audio-modal'),
    customAudioCloseX: document.getElementById('custom-audio-close-x'),
    customAudioDoneBtn: document.getElementById('custom-audio-done-btn'),
    customAudioFile: document.getElementById('custom-audio-file'),
    customAudioSlotsList: document.getElementById('custom-audio-slots-list'),
    audioUploadAssign: document.getElementById('audio-upload-assign'),
    audioBankUploadBtn: document.getElementById('audio-bank-upload-btn'),
    audioBankCount: document.getElementById('audio-bank-count'),
    customAudioBankList: document.getElementById('custom-audio-bank-list'),
    audioBankEmpty: document.getElementById('audio-bank-empty'),
    customAudioResetAllBtn: document.getElementById('custom-audio-reset-all-btn'),

    liveRoomModal: document.getElementById('live-room-modal'),
    liveRoomCloseX: document.getElementById('live-room-close-x'),
    liveRoomDoneBtn: document.getElementById('live-room-done-btn'),
    liveRoomStatusPill: document.getElementById('live-room-status-pill'),
    liveRoomSyncNote: document.getElementById('live-room-sync-note'),
    liveRoomCodeInput: document.getElementById('live-room-code-input'),
    liveRoomGenBtn: document.getElementById('live-room-gen-btn'),
    liveRoomToggleBtn: document.getElementById('live-room-toggle-btn'),
    liveRoomShareBox: document.getElementById('live-room-share-box'),
    liveRoomUrlInput: document.getElementById('live-room-url-input'),
    liveRoomCopyBtn: document.getElementById('live-room-copy-btn'),
    liveRoomOpenLink: document.getElementById('live-room-open-link'),
    liveRoomAuthHint: document.getElementById('live-room-auth-hint'),
    liveRoomLoginBtn: document.getElementById('live-room-login-btn'),

    confettiCanvas: document.getElementById('confetti-canvas'),
    toastContainer: document.getElementById('toast-container'),
  };

  // Referencias a las 2 tarjetas concéntricas del escenario B (4..6 ruletas)
  let multiCardDom = [];
  let lastLayoutSig = '';

  const TRASH_SVG =
    '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="3 6 5 6 21 6"></polyline>' +
    '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
    '<path d="M10 11v6"></path><path d="M14 11v6"></path>' +
    '</svg>';

  // =========================================================================
  // 1. UTILIDADES Y CONSULTAS DE ESTADO
  // =========================================================================

  function getGroups() {
    return WHEEL.getWheelGroups(state.wheelCount);
  }

  function isAdminMode() {
    return Boolean(window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin());
  }

  function targetIncludes(target, i) {
    return target === 'all' || target === i || (Array.isArray(target) && target.includes(i));
  }

  function ringLabel(pos, count) {
    if (count <= 1) return '';
    if (pos === 0) return 'Exterior';
    if (count === 3 && pos === 1) return 'Medio';
    return 'Interior';
  }

  function ringDirSymbol(pos) {
    return pos % 2 === 0 ? '↻' : '↺';
  }

  function saveState() {
    STORAGE.saveState(state);
    triggerRuletaAutoSave();
    if (state.liveRoom && state.liveRoom.active) {
      broadcastLiveRoom(undefined, false);
    }
  }

  function getWheelName(idx) {
    const w = state.wheels[idx];
    return (w && typeof w.name === 'string' && w.name.trim()) ? w.name.trim() : `Ruleta ${idx + 1}`;
  }

  function getActiveWheelNames() {
    return Array.from({ length: state.wheelCount }, (_, i) => getWheelName(i));
  }

  function getActiveWheels() {
    return state.wheels.slice(0, state.wheelCount);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function parseBulkItems(raw) {
    return String(raw || '')
      .split(/[\n,;]+/)
      .map((s) => STORAGE.normalizeItem(s, true))
      .filter(Boolean);
  }

  function getTimeStr() {
    return new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  }

  function showToast(message, options = {}) {
    const { actionLabel = null, onAction = null, duration = 3200 } = options;
    const toast = document.createElement('div');
    toast.className =
      'pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2 w-full';

    const span = document.createElement('span');
    span.textContent = message;
    toast.appendChild(span);

    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 font-bold text-xs shrink-0 transition';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        onAction();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    el.toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('opacity-0', 'translate-y-2'));

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  /**
   * Lista para auto-asignar la última combinación sin girar:
   * Todas las ruletas activas tienen autoRemove = true y exactamente 1 opción restante.
   */
  function isAutoAssignReady() {
    if (state.gameFinished || state.results.length === 0) return false;
    const active = getActiveWheels();
    return active.every((w) => w.autoRemove && w.items.length === 1);
  }

  /**
   * Permite girar cuando ya inició el sorteo y alguna ruleta quedó con 1 opción fija
   * mientras al menos otra ruleta activa todavía tiene >= 2 opciones.
   */
  function canSpinWithRemaining() {
    if (state.gameFinished || state.results.length === 0) return false;
    const active = getActiveWheels();
    return active.every((w) => w.items.length >= 1) && active.some((w) => w.items.length >= 2);
  }

  function findFirstUnderfilledWheel() {
    for (let i = 0; i < state.wheelCount; i++) {
      if (state.wheels[i].items.length < 2) return i;
    }
    return -1;
  }

  function checkIfGameFinished() {
    if (state.results.length === 0) {
      state.gameFinished = false;
      return false;
    }
    state.gameFinished = getActiveWheels().some((w) => w.items.length === 0);
    return state.gameFinished;
  }

  function hasAnyRemoved() {
    return getActiveWheels().some((w) => w.removed.length > 0);
  }

  // =========================================================================
  // 2. CONSTRUCCIÓN DE LAS 2 TARJETAS CONCÉNTRICAS (ESCENARIO B: 4..6 RULETAS)
  // =========================================================================

  function buildMultiWheelCardsDOM() {
    el.multiWheelsGrid.innerHTML = '';
    multiCardDom = [];
    const slotDefs = [];

    for (let g = 0; g < 4; g++) {
      const gradId = `ptrGradGroup_${g}`;
      const card = document.createElement('div');
      card.className =
        'hidden flex-col items-center p-3 sm:p-4 rounded-2xl bg-slate-950/65 border border-slate-800/90 relative shadow-lg transition';

      card.innerHTML = `
        <div class="w-full flex items-center justify-between gap-2 mb-1.5 z-10">
          <div class="flex items-center gap-1.5 min-w-0">
            <span data-mwg-title="${g}" class="text-xs sm:text-sm font-extrabold text-white truncate">Rueda ${GROUP_LABELS[g] || (g + 1)}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-mwg-spin="${g}"
              class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/90 text-[11px] font-bold text-cyan-200 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Girar los anillos de esta rueda"
            >
              🎯 Girar
            </button>
            <button
              type="button"
              data-clear-group="${g}"
              class="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 flex items-center justify-center transition active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
              title="Limpiar esta rueda"
              aria-label="Limpiar esta rueda"
            >
              ${TRASH_SVG}
            </button>
          </div>
        </div>

        <div data-mwg-stage="${g}" class="multi-wheel-stage relative w-full max-w-[330px] aspect-square flex items-center justify-center my-1">
          <div
            data-mwg-glow="${g}"
            class="absolute inset-3 rounded-full blur-xl pointer-events-none transition-opacity duration-500 opacity-35"
            style="background: radial-gradient(circle, rgba(99,102,241,0.35) 0%, transparent 70%);"
          ></div>

          <div data-mwg-ptr-wrap="${g}" class="absolute -top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center">
            <svg data-mwg-ptr="${g}" class="multi-wheel-pointer w-8 h-9 sm:w-9 sm:h-10" viewBox="0 0 48 56" fill="none">
              <defs>
                <linearGradient id="${gradId}" x1="24" y1="2" x2="24" y2="54" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#f8fafc" />
                  <stop offset="45%" stop-color="#f59e0b" />
                  <stop offset="100%" stop-color="#ef4444" />
                </linearGradient>
              </defs>
              <path d="M24 53L6 16C4 11.5 7 6 12 6H36C41 6 44 11.5 42 16L24 53Z" fill="url(#${gradId})" stroke="#080d1a" stroke-width="3" stroke-linejoin="round"/>
              <circle cx="24" cy="17" r="4.8" fill="#080d1a" stroke="#f8fafc" stroke-width="2.2"/>
            </svg>
          </div>

          <div data-mwg-canvas-wrap="${g}" class="relative w-full h-full">
            <canvas data-mwg-canvas="${g}" class="w-full h-full block cursor-pointer select-none"></canvas>
          </div>

          <button
            type="button"
            data-mwg-center="${g}"
            class="mini-center-spin-btn absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[19%] h-[19%] min-w-[40px] min-h-[40px] max-w-[74px] max-h-[74px] rounded-full bg-gradient-to-br from-indigo-500 via-cyan-500 to-emerald-500 text-white font-black text-[8px] sm:text-[9px] tracking-wider uppercase flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed text-center leading-tight px-0.5"
            title="Girar esta rueda"
          >
            <span data-mwg-center-lbl="${g}">VACÍA</span>
          </button>
        </div>

        <div data-mwg-tickers="${g}" class="mt-2 w-full space-y-1.5"></div>
      `;

      el.multiWheelsGrid.appendChild(card);

      const refs = {
        card,
        title: card.querySelector(`[data-mwg-title="${g}"]`),
        spinBtn: card.querySelector(`[data-mwg-spin="${g}"]`),
        clearBtn: card.querySelector(`[data-clear-group="${g}"]`),
        stage: card.querySelector(`[data-mwg-stage="${g}"]`),
        glow: card.querySelector(`[data-mwg-glow="${g}"]`),
        pointerWrap: card.querySelector(`[data-mwg-ptr-wrap="${g}"]`),
        pointer: card.querySelector(`[data-mwg-ptr="${g}"]`),
        wrapper: card.querySelector(`[data-mwg-canvas-wrap="${g}"]`),
        canvas: card.querySelector(`[data-mwg-canvas="${g}"]`),
        centerBtn: card.querySelector(`[data-mwg-center="${g}"]`),
        centerLbl: card.querySelector(`[data-mwg-center-lbl="${g}"]`),
        tickers: card.querySelector(`[data-mwg-tickers="${g}"]`),
      };

      refs.canvas.addEventListener('click', () => startSpin('all'));
      const spinThisGroup = () => {
        const grp = getGroups()[g];
        startSpin(grp ? grp.slice() : 'all');
      };
      refs.centerBtn.addEventListener('click', spinThisGroup);
      refs.spinBtn.addEventListener('click', spinThisGroup);
      refs.clearBtn.addEventListener('click', () => clearWheelGroup(g));
      refs.tickers.addEventListener('click', (e) => {
        const clearBtn = e.target.closest('[data-clear-wheel]');
        if (clearBtn) {
          clearWheel(parseInt(clearBtn.getAttribute('data-clear-wheel'), 10));
          return;
        }
        const focusBtn = e.target.closest('[data-focus-wheel]');
        if (focusBtn) {
          if (state.presentationMode) togglePresentationMode(false);
          selectEditingWheel(parseInt(focusBtn.getAttribute('data-focus-wheel'), 10), true);
        }
      });

      multiCardDom.push(refs);
      slotDefs.push({
        wrapper: refs.wrapper,
        stage: refs.stage,
        canvas: refs.canvas,
        pointerWrap: refs.pointerWrap,
        pointer: refs.pointer,
      });
    }

    return slotDefs;
  }

  function renderTickerRows(container, wheelIndices) {
    if (!container) return;
    container.innerHTML = '';
    const count = wheelIndices.length;
    wheelIndices.forEach((idx, pos) => {
      const acc = WHEEL.getWheelAccent(idx);
      const rLbl = ringLabel(pos, count);
      const labelText = rLbl ? `${rLbl} · ${getWheelName(idx)}` : getWheelName(idx);

      const row = document.createElement('div');
      row.className = 'px-3 py-2 rounded-xl bg-slate-900/90 border flex items-center gap-2 min-w-0';
      row.style.borderColor = acc.border;
      row.innerHTML = `
        <span data-live-dot="${idx}" class="w-2.5 h-2.5 rounded-full bg-slate-600 shrink-0"></span>
        <button
          type="button"
          data-focus-wheel="${idx}"
          class="min-w-0 flex-1 text-left group"
          title="Editar ${escapeHtml(getWheelName(idx))}"
        >
          <p class="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none mb-0.5 truncate group-hover:text-cyan-200 transition">${escapeHtml(labelText)}</p>
          <p data-live-val="${idx}" class="text-xs sm:text-sm font-bold text-slate-300 truncate">—</p>
        </button>
        <button
          type="button"
          data-clear-wheel="${idx}"
          class="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 flex items-center justify-center shrink-0 transition active:scale-95"
          title="Limpiar solo ${escapeHtml(getWheelName(idx))}"
          aria-label="Limpiar solo ${escapeHtml(getWheelName(idx))}"
        >
          ${TRASH_SVG}
        </button>
      `;
      container.appendChild(row);
    });
  }

  // =========================================================================
  // 3. PRESETS, ENLACE COMPARTIBLE (#RDEV=...) Y RESPALDO JSON
  // =========================================================================

  function isIndependentPairsMode() {
    return !state.combineAllWheels && state.wheelCount >= 3;
  }

  function splitPicksByWheelGroup(picks) {
    const groups = WHEEL.getWheelGroups(state.wheelCount);
    const out = [];
    groups.forEach((indices, gIdx) => {
      const groupPicks = (picks || []).filter((p) => indices.includes(p.wheelIdx));
      if (groupPicks.length > 0) {
        out.push({
          groupIdx: gIdx,
          groupLabel: `Rueda ${GROUP_LABELS[gIdx] || (gIdx + 1)}`,
          picks: groupPicks,
        });
      }
    });
    return out;
  }

  function setCombineAllWheels(enabled) {
    state.combineAllWheels = Boolean(enabled);
    saveState();
    updateUI();
    renderResults();
    if (state.liveRoom && state.liveRoom.active) {
      broadcastLiveRoom(undefined, false);
    }
    showToast(
      state.combineAllWheels
        ? 'Modo combinado activo: se unirán todas las ruedas en un solo resultado.'
        : 'Pares independientes: cada rueda (A–D) empareja solo sus 2 anillos.'
    );
    return true;
  }

  function applyConfigSnapshot(cfg, sourceLabel = 'Ruleta cargada') {
    const norm = STORAGE.normalizeConfigSnapshot(cfg);
    if (!norm) return false;

    state.appTitle = norm.appTitle;
    state.wheelCount = norm.wheelCount;
    if (typeof norm.combineAllWheels === 'boolean') {
      state.combineAllWheels = norm.combineAllWheels;
    }
    if (norm.spinSpeed) state.spinSpeed = norm.spinSpeed;
    if (norm.soundTheme && AUDIO.VALID_SOUND_THEMES.includes(norm.soundTheme)) {
      state.soundTheme = norm.soundTheme;
    }
    if (norm.visualTheme && STORAGE.VALID_VISUAL_THEMES.includes(norm.visualTheme)) {
      state.visualTheme = norm.visualTheme;
    }
    if (norm.wheelMaterial && STORAGE.VALID_WHEEL_MATERIALS.includes(norm.wheelMaterial)) {
      state.wheelMaterial = norm.wheelMaterial;
    }
    if (typeof norm.fastElimination === 'boolean') {
      state.fastElimination = norm.fastElimination;
    }
    if (norm.customPalette) {
      state.customPalette = STORAGE.normalizeCustomPalette(norm.customPalette);
    }
    state.wheels = norm.wheels;

    state.editingWheelIdx = Math.min(state.editingWheelIdx, state.wheelCount - 1);
    state.groupByIdx = 0;
    state.results = [];
    state.lastAutoResult = null;
    state.gameFinished = false;
    state.hasConfirmedStart = false;
    state.highlights.fill(-1);

    el.appTitle.textContent = state.appTitle;
    el.speedSelect.value = state.spinSpeed;

    saveState();
    updateSoundUI();
    applyVisualThemeUI();
    renderResults();
    switchTab('wheels');
    updateUI();
    WHEEL.scheduleResize();
    AUDIO.playShuffle();
    showToast(sourceLabel);
    return true;
  }

  async function copyDirectShareLink() {
    AUDIO.unlock();
    const totalItems = getActiveWheels().reduce((acc, w) => acc + w.items.length + w.removed.length, 0);
    if (totalItems === 0) {
      showToast('Agrega opciones primero para compartir el enlace.');
      return;
    }
    const url = STORAGE.buildShareUrl(state);
    const ok = await STORAGE.copyTextReliable(url);
    if (ok) {
      AUDIO.playAdd();
      if (el.shareLinkLabel) {
        const prev = el.shareLinkLabel.textContent;
        el.shareLinkLabel.textContent = '¡Copiado!';
        setTimeout(() => {
          el.shareLinkLabel.textContent = prev;
        }, 2000);
      }
      showToast('🔗 Enlace directo copiado al portapapeles.');
    } else {
      showToast('No se pudo copiar el enlace automáticamente.');
    }
  }

  function togglePresentationMode(forceValue) {
    state.presentationMode = typeof forceValue === 'boolean' ? forceValue : !state.presentationMode;
    document.body.classList.toggle('presentation-mode', state.presentationMode);
    el.presentationBtn.setAttribute('aria-pressed', String(state.presentationMode));
    el.presentationBtn.className = state.presentationMode
      ? 'flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 border border-cyan-300 text-xs font-extrabold transition active:scale-95 shrink-0 shadow-md'
      : 'flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-sky-200 text-xs font-bold transition active:scale-95 shrink-0';

    el.exitPresentationBtn.classList.toggle('hidden', !state.presentationMode);
    el.exitPresentationBtn.classList.toggle('flex', state.presentationMode);
    WHEEL.scheduleResize();
  }

  function updatePresetsBadge() {
    if (!el.presetsCountBadge) return;
    const count = state.presets.length;
    el.presetsCountBadge.textContent = count;
    el.presetsCountBadge.classList.toggle('hidden', count === 0);
  }

  function formatPresetMeta(p) {
    const count = typeof p.wheelCount === 'number' ? p.wheelCount : p.mode === 2 ? 2 : 1;
    if (Array.isArray(p.wheels) && p.wheels.length > 0) {
      const counts = p.wheels.slice(0, count).map((w) => (Array.isArray(w.items) ? w.items.length : 0)).join('/');
      return `🎡 ${count} ${count === 1 ? 'Ruleta' : 'Ruletas'} (${counts} opc.)`;
    }
    const r1c = p.r1 && Array.isArray(p.r1.items) ? p.r1.items.length : 0;
    const r2c = p.r2 && Array.isArray(p.r2.items) ? p.r2.items.length : 0;
    return count === 2 ? `🎯🎯 2 Ruletas (${r1c}/${r2c})` : `🎯 1 Ruleta (${r1c})`;
  }

  function renderPresetsList() {
    updatePresetsBadge();
    el.presetsList.innerHTML = '';

    if (state.presets.length === 0) {
      el.presetsEmpty.classList.remove('hidden');
      return;
    }

    el.presetsEmpty.classList.add('hidden');
    const frag = document.createDocumentFragment();
    state.presets.forEach((p) => {
      const metaLabel = formatPresetMeta(p);
      const card = document.createElement('div');
      card.className = 'flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90 hover:border-indigo-500/40 transition';
      card.innerHTML = `
        <div class="min-w-0 flex-1">
          <p class="text-sm font-bold text-white truncate">${escapeHtml(p.presetName)}</p>
          <p class="text-[11px] text-slate-400 truncate">${escapeHtml(metaLabel)} · ${escapeHtml(p.savedAt || '')}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-load-preset="${escapeHtml(p.id)}"
            class="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/35 text-cyan-200 font-bold text-xs transition active:scale-95"
          >
            Cargar
          </button>
          <button
            type="button"
            data-del-preset="${escapeHtml(p.id)}"
            class="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition"
            title="Eliminar ruleta guardada"
            aria-label="Eliminar ${escapeHtml(p.presetName)}"
          >
            <svg class="w-4 h-4 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      `;
      frag.appendChild(card);
    });
    el.presetsList.appendChild(frag);
  }

  function openPresetsModal() {
    if (state.isSpinning || state.isCelebrating) return;
    AUDIO.unlock();
    updateAdminUI();
    renderPresetsList();
    el.presetNameInput.value = '';
    el.presetsModal.classList.remove('hidden');
    el.presetsModal.classList.add('flex');
  }

  function closePresetsModal() {
    el.presetsModal.classList.add('hidden');
    el.presetsModal.classList.remove('flex');
  }

  function saveCurrentAsPreset(name) {
    const clean = (name || '').trim();
    if (!clean) {
      showToast('Escribe un nombre para guardar.');
      el.presetNameInput.focus();
      return;
    }
    const total = getActiveWheels().reduce((acc, w) => acc + w.items.length + w.removed.length, 0);
    if (total === 0) {
      showToast('No hay opciones que guardar.');
      return;
    }
    const snap = STORAGE.buildConfigSnapshot(state, clean);
    const existing = state.presets.findIndex((p) => p.presetName.toLowerCase() === snap.presetName.toLowerCase());
    if (existing !== -1) {
      snap.id = state.presets[existing].id;
      state.presets.splice(existing, 1);
    }
    state.presets.unshift(snap);
    if (state.presets.length > 40) state.presets.length = 40;
    STORAGE.savePresets(state.presets);
    triggerRuletaAutoSave();
    renderPresetsList();
    el.presetNameInput.value = '';
    AUDIO.playAdd();
    showToast(existing !== -1 ? `"${snap.presetName}" actualizada ✓` : `"${snap.presetName}" guardada ✓`);
  }

  function deletePreset(id) {
    const idx = state.presets.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const [removed] = state.presets.splice(idx, 1);
    STORAGE.savePresets(state.presets);
    triggerRuletaAutoSave();
    renderPresetsList();
    AUDIO.playRemove();
    showToast(`"${removed.presetName}" eliminada.`, {
      actionLabel: 'Deshacer',
      duration: 5000,
      onAction: () => {
        state.presets.splice(Math.min(idx, state.presets.length), 0, removed);
        STORAGE.savePresets(state.presets);
        triggerRuletaAutoSave();
        renderPresetsList();
      },
    });
  }

  function exportCurrentToJSON() {
    const filename = STORAGE.exportConfigJSON(state);
    AUDIO.playAdd();
    showToast(`Archivo "${filename}" descargado.`);
  }

  function importFromJSONFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const cfg = STORAGE.parseImportedConfig(ev.target.result);
        if (!cfg) {
          showToast('El archivo JSON no tiene un formato válido de Ruleta Universal.');
          return;
        }
        applyConfigSnapshot(cfg, '¡Ruleta importada desde JSON! ✓');
        closePresetsModal();
      } catch (err) {
        console.warn('Error importando JSON:', err);
        showToast('No se pudo leer el archivo JSON.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // =========================================================================
  // 4. GIRO MULTI-RULETA, MODAL PREVIO Y AUTO-ASIGNACIÓN FINAL
  // =========================================================================

  function renderPreSpinModalList() {
    el.preSpinList.innerHTML = '';
    for (let i = 0; i < state.wheelCount; i++) {
      const w = state.wheels[i];
      const accent = WHEEL.getWheelAccent(i);
      const pillCls = w.autoRemove
        ? 'text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 shrink-0'
        : 'text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 shrink-0';
      const desc = w.autoRemove
        ? 'Retirará la opción ganadora al salir para no repetir.'
        : 'Conservará todas las opciones en la ruleta (puede repetirse).';

      const row = document.createElement('label');
      row.className =
        'flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/90 border cursor-pointer hover:brightness-110 transition select-none';
      row.style.borderColor = accent.border;

      row.innerHTML = `
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 mb-0.5">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${accent.dot}"></span>
            <span class="text-sm font-extrabold text-white truncate">${escapeHtml(getWheelName(i))}</span>
            <span class="${pillCls}">${w.autoRemove ? 'ACTIVADO' : 'DESACTIVADO'}</span>
          </div>
          <p class="text-[11px] text-slate-400 leading-snug">${escapeHtml(desc)}</p>
        </div>
        <div class="relative inline-flex items-center shrink-0">
          <input type="checkbox" data-prespin-toggle="${i}" class="sr-only peer" ${w.autoRemove ? 'checked' : ''} />
          <div class="w-11 h-6 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-500"></div>
        </div>
      `;
      el.preSpinList.appendChild(row);
    }
  }

  function openPreSpinModal(requestedTarget) {
    state.pendingSpinTarget = requestedTarget;
    renderPreSpinModalList();
    el.preSpinModal.classList.remove('hidden');
    el.preSpinModal.classList.add('flex');
  }

  function closePreSpinModal() {
    el.preSpinModal.classList.add('hidden');
    el.preSpinModal.classList.remove('flex');
  }

  function triggerAutoAssignLast() {
    if (state.isSpinning || state.isCelebrating || !isAutoAssignReady()) return;

    AUDIO.unlock();
    closeResultModal();

    const picks = [];
    for (let i = 0; i < state.wheelCount; i++) {
      const w = state.wheels[i];
      const itemObj = w.items[0];
      picks.push({
        wheelIdx: i,
        wheelName: getWheelName(i),
        val: itemObj.text,
        color: WHEEL.getWheelColor(i, 0, 1),
      });
      w.items.splice(0, 1);
      w.removed.push(itemObj);
    }

    const timeStr = getTimeStr();
    const pairedAuto = isIndependentPairsMode() ? splitPicksByWheelGroup(picks) : [];
    let entry;

    if (pairedAuto.length >= 2) {
      for (let g = pairedAuto.length - 1; g >= 0; g--) {
        const grp = pairedAuto[g];
        state.results.unshift({
          id: Date.now() + Math.floor(Math.random() * 1000) + g,
          groupIdx: grp.groupIdx,
          groupLabel: grp.groupLabel,
          picks: grp.picks,
          autoAssigned: true,
          time: timeStr,
        });
      }
      entry = {
        id: Date.now(),
        picks,
        autoAssigned: true,
        time: timeStr,
      };
    } else {
      entry = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        picks,
        autoAssigned: true,
        time: timeStr,
      };
      state.results.unshift(entry);
    }
    state.lastAutoResult = entry;
    state.highlights.fill(-1);
    state.gameFinished = true;

    saveState();
    renderEditor();
    renderResults();
    WHEEL.drawWheel();
    updateUI();

    AUDIO.playCompleteFanfare();
    WHEEL.launchConfetti(true);
    openCompleteModal(entry);
  }

  /**
   * Inicia el giro de todas las ruletas ('all'), una específica (0..5) o un grupo ([0,1,2]).
   */
  function startSpin(requestedTarget = 'all', bypassPreCheck = false) {
    AUDIO.unlock();
    if (state.isSpinning || state.isCelebrating) return;

    if (state.gameFinished) {
      openCompleteModal(state.lastAutoResult);
      return;
    }

    let spinTarget = state.wheelCount === 1 ? 0 : requestedTarget;
    if (Array.isArray(spinTarget)) {
      const valid = spinTarget.filter((i) => i >= 0 && i < state.wheelCount);
      if (valid.length === 1) {
        spinTarget = valid[0];
      } else if (valid.length >= state.wheelCount) {
        spinTarget = 'all';
      } else {
        spinTarget = valid;
      }
    }

    const isAll = spinTarget === 'all';

    if (isAll && isAutoAssignReady()) {
      triggerAutoAssignLast();
      return;
    }

    const allowPartialRemaining = isAll && canSpinWithRemaining();

    if (typeof spinTarget === 'number') {
      const w = state.wheels[spinTarget];
      if (!w || w.items.length < 2) {
        if (state.wheelCount === 1 && isAutoAssignReady()) {
          triggerAutoAssignLast();
          return;
        }
        const msg =
          state.wheelCount === 1
            ? 'Agrega al menos 2 opciones para girar.'
            : `Agrega al menos 2 opciones en "${getWheelName(spinTarget)}" para girar.`;
        showToast(msg);
        if (state.presentationMode) togglePresentationMode(false);
        selectEditingWheel(spinTarget, true);
        return;
      }
    } else if (Array.isArray(spinTarget)) {
      const readyInGroup = spinTarget.filter((i) => state.wheels[i] && state.wheels[i].items.length >= 2);
      if (readyInGroup.length === 0) {
        showToast('Agrega al menos 2 opciones en esta rueda para girar.');
        if (state.presentationMode) togglePresentationMode(false);
        if (spinTarget.length > 0) selectEditingWheel(spinTarget[0], true);
        return;
      }
    } else if (!allowPartialRemaining) {
      const badIdx = findFirstUnderfilledWheel();
      if (badIdx !== -1) {
        showToast(`Agrega al menos 2 opciones en "${getWheelName(badIdx)}" para girar.`);
        if (state.presentationMode) togglePresentationMode(false);
        selectEditingWheel(badIdx, true);
        return;
      }
    }

    if (!bypassPreCheck && !state.fastElimination && !state.hasConfirmedStart && state.results.length === 0) {
      openPreSpinModal(requestedTarget);
      return;
    }

    closePreSpinModal();
    closeResultModal();
    closeCompleteModal();

    state.hasConfirmedStart = true;
    state.isSpinning = true;
    state.spinTarget = spinTarget;
    state.spinStartTime = performance.now();
    state.lastFrameTime = state.spinStartTime;
    state.highlights.fill(-1);

    const preset = SPEED_PRESETS[state.spinSpeed] || SPEED_PRESETS.normal;
    const baseDur = preset.baseMin + WHEEL.secureRandom() * preset.baseJitter;

    let activeOrder = 0;
    for (let i = 0; i < MAX_WHEELS; i++) {
      const shouldSpin =
        i < state.wheelCount &&
        targetIncludes(spinTarget, i) &&
        state.wheels[i].items.length >= 2;

      if (shouldSpin) {
        const dir = WHEEL.getWheelDirection(i);
        const zone = WHEEL.getZoneForWheel(i);
        const extraSpins = Math.min(4, Math.floor(activeOrder * 0.7));
        state.anims[i] = {
          active: true,
          start: state.angles[i],
          target: WHEEL.computeTargetAngle(
            state.angles[i],
            state.wheels[i].items,
            dir,
            preset.minSpins + extraSpins,
            preset.maxSpins + extraSpins,
            zone
          ),
          duration: baseDur + activeOrder * preset.stagger,
          done: false,
          lastIdx: WHEEL.getIndexAtTop(state.angles[i], state.wheels[i].items),
        };
        activeOrder++;
      } else {
        state.anims[i] = {
          active: false,
          start: state.angles[i],
          target: state.angles[i],
          duration: 0,
          done: true,
          lastIdx: -1,
        };
      }
    }

    if (state.liveRoom && state.liveRoom.active) {
      if (state.liveRoom.pendingSpinTimer) {
        clearTimeout(state.liveRoom.pendingSpinTimer);
        state.liveRoom.pendingSpinTimer = null;
      }
      state.liveRoom.notice = null;
      const canCloudSync = Boolean(isAdminMode() && window.RDEV_CLOUD && window.RDEV_CLOUD.isConfigured());
      const leadMs = canCloudSync
        ? Math.min(3400, Math.max(2000, Math.round((state.liveRoom.lastSaveMs || 950) + 1150)))
        : 70;
      const scheduledStartAt = Date.now() + leadMs;
      const spinEvent = {
        id: 'spin_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        startedAt: scheduledStartAt,
        spinTarget,
        spinSpeed: state.spinSpeed,
        durations: state.anims.slice(0, state.wheelCount).map((a) => (a.active ? a.duration : 0)),
        startAngles: state.anims.slice(0, state.wheelCount).map((a) => a.start),
        targetAngles: state.anims.slice(0, state.wheelCount).map((a) => a.target),
      };
      state.liveRoom.activeSpinEvent = spinEvent;
      state.liveRoom.syncWaitingUntil = scheduledStartAt;
      broadcastLiveRoom(spinEvent, true);
      updateUI();
      state.liveRoom.pendingSpinTimer = setTimeout(() => {
        state.liveRoom.pendingSpinTimer = null;
        state.liveRoom.syncWaitingUntil = 0;
        if (!state.isSpinning) return;
        AUDIO.playLaunch();
        state.spinStartTime = performance.now();
        state.lastFrameTime = state.spinStartTime;
        updateUI();
        requestAnimationFrame(animateSpin);
      }, leadMs);
      return;
    }

    AUDIO.playLaunch();
    updateUI();
    requestAnimationFrame(animateSpin);
  }

  function animateSpin(now) {
    if (!state.isSpinning) return;
    const elapsed = now - state.spinStartTime;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;

    let anyPending = false;
    let tickerDirty = false;

    for (let i = 0; i < state.wheelCount; i++) {
      const anim = state.anims[i];
      if (!anim.active || anim.done) continue;

      const p = Math.min(elapsed / anim.duration, 1);
      const eased = WHEEL.easeOutQuart(p);
      const prev = state.angles[i];
      state.angles[i] = anim.start + (anim.target - anim.start) * eased;

      const idx = WHEEL.getIndexAtTop(state.angles[i], state.wheels[i].items);
      if (idx !== anim.lastIdx && idx !== -1) {
        anim.lastIdx = idx;
        const vel = Math.abs(state.angles[i] - prev);
        WHEEL.triggerPointerSnap(i, Math.min(1, vel * 4.2));
        tickerDirty = true;
      }

      if (p >= 1) {
        state.angles[i] = ((state.angles[i] % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        anim.done = true;
      } else {
        anyPending = true;
      }
    }

    if (tickerDirty) updateLiveTickers();

    WHEEL.runPointerPhysics(dt);
    WHEEL.drawWheel();

    if (anyPending) {
      requestAnimationFrame(animateSpin);
    } else {
      state.isSpinning = false;
      finishSpin();
    }
  }

  function runCelebrationBlink(now) {
    if (!state.isCelebrating) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;

    WHEEL.runPointerPhysics(dt);
    WHEEL.drawWheel();

    if (now - state.celebrationStart < state.celebrationDuration) {
      requestAnimationFrame(runCelebrationBlink);
    } else {
      state.isCelebrating = false;
      if (state.fastElimination) {
        applyFastEliminationStep();
      } else {
        WHEEL.drawWheel();
        updateUI();
        openResultModal();
      }
    }
  }

  function applyFastEliminationStep() {
    const res = state.pendingResult;
    state.pendingResult = null;
    if (!res || !Array.isArray(res.picks) || !res.picks.length) {
      WHEEL.drawWheel();
      updateUI();
      return;
    }

    const removedNames = [];
    let removedAny = false;
    res.picks.forEach((p) => {
      const w = state.wheels[p.wheelIdx];
      if (!w) return;
      let idx = p.itemIdx;
      if (!w.items[idx] || w.items[idx].text !== p.val) {
        idx = w.items.findIndex((it) => it.text === p.val);
      }
      if (idx !== -1) {
        const [removedObj] = w.items.splice(idx, 1);
        w.removed.push(removedObj);
        state.highlights[p.wheelIdx] = -1;
        removedNames.push(removedObj.text);
        removedAny = true;
      }
    });

    if (removedAny) AUDIO.playRemove();

    if (isAutoAssignReady()) {
      saveState();
      renderEditor();
      WHEEL.drawWheel();
      updateUI();
      triggerAutoAssignLast();
      return;
    }

    const justFinished = checkIfGameFinished();
    saveState();
    renderEditor();
    renderResults();
    WHEEL.drawWheel();
    updateUI();

    if (justFinished) {
      AUDIO.playCompleteFanfare();
      WHEEL.launchConfetti(true);
      openCompleteModal(null);
      return;
    }

    const remainingMin = getActiveWheels().reduce((min, w) => Math.min(min, w.items.length), Infinity);
    const remTxt = Number.isFinite(remainingMin) ? ` · Quedan ${remainingMin}` : '';
    showToast(`Eliminado: ${removedNames.join(' · ')}${remTxt}`);
    setLiveNotice({
      id: 'ntc_elim_' + Date.now(),
      kind: 'eliminated',
      title: `Eliminado: ${removedNames.join(' · ')}`,
      subtitle: Number.isFinite(remainingMin) ? `Quedan ${remainingMin} en juego` : '',
      picks: [],
      autoAssigned: false,
    }, true);
  }

  function finishSpin() {
    const picks = [];
    const target = state.spinTarget;

    for (let i = 0; i < state.wheelCount; i++) {
      const included = targetIncludes(target, i);
      if (!included) continue;
      const w = state.wheels[i];
      if (!w || w.items.length === 0) continue;

      const idx = WHEEL.getIndexAtTop(state.angles[i], w.items);
      if (idx !== -1 && w.items[idx]) {
        state.highlights[i] = idx;
        const itemObj = w.items[idx];
        picks.push({
          wheelIdx: i,
          itemIdx: idx,
          itemObj,
          wheelName: getWheelName(i),
          val: itemObj.text,
          image: itemObj.image || '',
          color: WHEEL.getWheelColor(i, idx, w.items.length),
          willRemove: Boolean(state.fastElimination || w.autoRemove),
        });
      }
    }

    const resultId = Date.now() + Math.floor(Math.random() * 1000);
    const timeStr = getTimeStr();
    const cleanPicks = picks.map((p) => {
      const entry = {
        wheelIdx: p.wheelIdx,
        wheelName: p.wheelName,
        val: p.val,
        color: p.color,
      };
      if (p.image) entry.image = p.image;
      return entry;
    });
    const pairedGroups = splitPicksByWheelGroup(cleanPicks);

    if (isIndependentPairsMode() && pairedGroups.length >= 2) {
      for (let g = pairedGroups.length - 1; g >= 0; g--) {
        const grp = pairedGroups[g];
        state.results.unshift({
          id: `${resultId}_g${grp.groupIdx}`,
          groupIdx: grp.groupIdx,
          groupLabel: grp.groupLabel,
          picks: grp.picks,
          autoAssigned: false,
          time: timeStr,
        });
      }
    } else {
      const singleEntry = {
        id: resultId,
        picks: cleanPicks,
        autoAssigned: false,
        time: timeStr,
      };
      if (pairedGroups.length === 1 && state.wheelCount >= 3) {
        singleEntry.groupIdx = pairedGroups[0].groupIdx;
        singleEntry.groupLabel = pairedGroups[0].groupLabel;
      }
      state.results.unshift(singleEntry);
    }

    state.pendingResult = { id: resultId, picks };

    if (!Array.isArray(state.statsHistory)) state.statsHistory = [];
    picks.forEach((p) => {
      const w = state.wheels[p.wheelIdx];
      const totalW = w ? w.items.reduce((acc, it) => acc + (it.weight || 1), 0) : 1;
      state.statsHistory.push({
        wheelIdx: p.wheelIdx,
        text: p.val,
        weight: (p.itemObj && p.itemObj.weight) || 1,
        totalWeight: Math.max(1, totalW),
        ts: Date.now(),
      });
    });
    if (state.statsHistory.length > (STORAGE.MAX_STATS_HISTORY || 500)) {
      state.statsHistory.splice(0, state.statsHistory.length - (STORAGE.MAX_STATS_HISTORY || 500));
    }

    saveState();
    renderResults();
    if (state.activeTab === 'stats') renderStatsPanel();
    if (state.liveRoom && state.liveRoom.active) {
      state.liveRoom.activeSpinEvent = null;
      if (!state.fastElimination) {
        const anyWillRemove = picks.some((p) => p.willRemove);
        const nextAutoChain = anyWillRemove ? willNextBeAutoAssign(picks) : null;
        const winTitle = (isIndependentPairsMode() && pairedGroups.length >= 2)
          ? `¡Resultados por rueda (${pairedGroups.length})!`
          : (picks.length > 1 ? `¡Resultados combinados (${picks.length})!` : '¡Opción seleccionada!');
        state.liveRoom.notice = {
          id: 'ntc_win_' + resultId,
          kind: 'winner',
          title: winTitle,
          subtitle: '',
          picks: picks.map((p) => ({
            wheelIdx: p.wheelIdx,
            wheelName: p.wheelName,
            val: p.val,
            color: p.color,
          })),
          autoAssigned: false,
          combineAllWheels: Boolean(state.combineAllWheels),
          nextAutoTitle: nextAutoChain
            ? (state.wheelCount > 1 ? '¡Solo queda 1 combinación libre!' : '¡Solo queda 1 opción libre!')
            : '',
          nextAutoChain: nextAutoChain || '',
          showAt: Date.now() + 1650,
          createdAt: Date.now(),
        };
      }
      broadcastLiveRoom(null, true);
    }
    AUDIO.playWin();
    WHEEL.launchConfetti(false);

    state.isCelebrating = true;
    state.celebrationDuration = state.fastElimination ? 650 : 1650;
    state.celebrationStart = performance.now();
    state.lastFrameTime = state.celebrationStart;
    updateUI();
    requestAnimationFrame(runCelebrationBlink);
  }

  // =========================================================================
  // 5. MODALES DE RESULTADO Y SORTEO COMPLETO
  // =========================================================================

  function willNextBeAutoAssign(picks) {
    if (picks.length !== state.wheelCount) return null;
    const survivorsByIdx = {};
    const previewParts = [];
    for (let i = 0; i < state.wheelCount; i++) {
      const w = state.wheels[i];
      const pick = picks.find((p) => p.wheelIdx === i);
      if (!w.autoRemove || !pick) return null;
      const remainingCount = w.items.length - 1;
      if (remainingCount !== 1) return null;
      const survivor = w.items.find((_, idx) => idx !== pick.itemIdx);
      if (!survivor) return null;
      survivorsByIdx[i] = survivor.text;
      previewParts.push(survivor.text);
    }
    if (isIndependentPairsMode()) {
      const groups = WHEEL.getWheelGroups(state.wheelCount);
      return groups.map((indices, gIdx) => {
        const lbl = `Rueda ${GROUP_LABELS[gIdx] || (gIdx + 1)}`;
        return `${lbl}: ${indices.map((idx) => survivorsByIdx[idx]).join(' → ')}`;
      }).join('  |  ');
    }
    return previewParts.join(' → ');
  }

  function openResultModal() {
    const res = state.pendingResult;
    if (!res || !res.picks.length) return;

    const picks = res.picks;
    const pairedGroups = splitPicksByWheelGroup(picks);
    const usePairedLayout = isIndependentPairsMode() && pairedGroups.length >= 2;

    el.modalTitleHeading.textContent = usePairedLayout
      ? `¡Resultados por Rueda (${pairedGroups.length})!`
      : (picks.length > 1 ? `🎉 ¡Resultados Combinados (${picks.length})!` : '🎉 ¡Opción Seleccionada!');

    el.modalPicksContainer.innerHTML = '';

    if (usePairedLayout) {
      const grid = document.createElement('div');
      grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left';
      pairedGroups.forEach((grp) => {
        const card = document.createElement('div');
        card.className = 'p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2';
        const accColor = grp.picks[0] ? grp.picks[0].color : '#6366f1';
        const innerRows = grp.picks.map((p, k) => {
          const divider = k === 1
            ? '<div class="text-slate-500 text-[9px] font-bold flex items-center gap-1.5 py-0.5"><span class="h-[1px] flex-1 bg-slate-800"></span><span>ASIGNADO CON</span><span class="h-[1px] flex-1 bg-slate-800"></span></div>'
            : '';
          const avHtml = p.image ? `<img src="${escapeHtml(p.image)}" alt="" class="w-6 h-6 rounded-full object-cover border border-white/40 shrink-0" />` : '';
          return `${divider}<div class="flex items-center gap-2 pl-2 border-l-2" style="border-color:${p.color}">
            ${avHtml}
            <div class="min-w-0">
              <p class="text-[9.5px] uppercase tracking-wider font-extrabold truncate" style="color:${p.color}">${escapeHtml(p.wheelName)}</p>
              <p class="text-sm sm:text-base font-black text-white break-words leading-snug">${escapeHtml(p.val)}</p>
            </div>
          </div>`;
        }).join('');
        card.innerHTML = `
          <div class="flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full shrink-0" style="background:${accColor}"></span>
            <span class="text-[10.5px] font-black uppercase tracking-wider text-slate-300">${escapeHtml(grp.groupLabel)}</span>
          </div>
          ${innerRows}
        `;
        grid.appendChild(card);
      });
      el.modalPicksContainer.appendChild(grid);
    } else if (picks.length <= 2) {
      picks.forEach((p, k) => {
        if (k === 1) {
          const conn = document.createElement('div');
          conn.className = 'text-slate-400 text-xs font-bold flex items-center justify-center gap-2 py-0.5';
          conn.innerHTML = `
            <span class="h-[1px] w-8 bg-slate-700"></span>
            <span>ASIGNADO CON</span>
            <span class="h-[1px] w-8 bg-slate-700"></span>
          `;
          el.modalPicksContainer.appendChild(conn);
        }
        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-slate-900/90 border relative overflow-hidden text-center';
        card.style.borderColor = `${p.color}66`;
        const avHtml = p.image ? `<img src="${escapeHtml(p.image)}" alt="" class="w-10 h-10 rounded-full object-cover border border-white/40 mx-auto mb-1.5" />` : '';
        card.innerHTML = `
          <div class="absolute left-0 top-0 bottom-0 w-1.5" style="background:${p.color}"></div>
          ${avHtml}
          <p class="text-[11px] uppercase tracking-wider font-bold mb-1" style="color:${p.color}">${escapeHtml(p.wheelName)}</p>
          <p class="text-xl sm:text-2xl font-black text-white break-words leading-tight">${escapeHtml(p.val)}</p>
        `;
        el.modalPicksContainer.appendChild(card);
      });
    } else {
      const grid = document.createElement('div');
      grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left';
      picks.forEach((p) => {
        const card = document.createElement('div');
        card.className = 'p-3.5 rounded-2xl bg-slate-900/90 border relative overflow-hidden';
        card.style.borderColor = `${p.color}66`;
        card.innerHTML = `
          <div class="absolute left-0 top-0 bottom-0 w-1.5" style="background:${p.color}"></div>
          <p class="text-[10px] uppercase tracking-wider font-extrabold mb-0.5 pl-1.5 truncate" style="color:${p.color}">${escapeHtml(p.wheelName)}</p>
          <p class="text-base sm:text-lg font-black text-white break-words leading-snug pl-1.5">${escapeHtml(p.val)}</p>
        `;
        grid.appendChild(card);
      });
      el.modalPicksContainer.appendChild(grid);
    }

    const anyWillRemove = picks.some((p) => p.willRemove);
    const nextAutoChain = anyWillRemove ? willNextBeAutoAssign(picks) : null;

    if (nextAutoChain) {
      el.modalLastPreview.classList.remove('hidden');
      el.modalLastPreviewTitle.innerHTML =
        state.wheelCount > 1
          ? '<span>⚡</span> ¡Solo queda 1 combinación libre!'
          : '<span>⚡</span> ¡Solo queda 1 opción libre!';
      el.modalLastPreviewText.textContent = nextAutoChain;
    } else {
      el.modalLastPreview.classList.add('hidden');
    }

    if (anyWillRemove) {
      el.modalPrimaryBtn.textContent = nextAutoChain
        ? 'Aceptar y finalizar sorteo 🏆'
        : 'Aceptar y retirar de la ruleta';
      el.modalKeepBtn.classList.remove('hidden');
      el.modalKeepBtn.textContent = 'Conservar sin eliminar esta vez';
    } else {
      el.modalPrimaryBtn.textContent = 'Aceptar y continuar';
      el.modalKeepBtn.classList.add('hidden');
    }

    el.resultModal.classList.remove('hidden');
    el.resultModal.classList.add('flex');
  }

  function closeResultModal() {
    el.resultModal.classList.add('hidden');
    el.resultModal.classList.remove('flex');
  }

  function applyPendingRemovals(allowRemoval) {
    const res = state.pendingResult;
    state.pendingResult = null;
    closeResultModal();

    if (!res) return;

    let removedAny = false;
    if (allowRemoval) {
      res.picks.forEach((p) => {
        const w = state.wheels[p.wheelIdx];
        if (!w || !p.willRemove) return;
        let idx = p.itemIdx;
        if (!w.items[idx] || w.items[idx].text !== p.val) {
          idx = w.items.findIndex((it) => it.text === p.val);
        }
        if (idx !== -1) {
          const [removedObj] = w.items.splice(idx, 1);
          w.removed.push(removedObj);
          state.highlights[p.wheelIdx] = -1;
          removedAny = true;
        }
      });
    }

    if (removedAny) {
      AUDIO.playRemove();
      if (isAutoAssignReady()) {
        saveState();
        renderEditor();
        WHEEL.drawWheel();
        updateUI();
        triggerAutoAssignLast();
        return;
      }

      const justFinished = checkIfGameFinished();
      saveState();
      renderEditor();
      renderResults();
      WHEEL.drawWheel();
      updateUI();

      if (justFinished) {
        AUDIO.playCompleteFanfare();
        WHEEL.launchConfetti(true);
        openCompleteModal(null);
      } else {
        setLiveNotice({
          kind: 'info',
          title: 'Opción retirada de la ruleta',
          subtitle: 'Listo para el siguiente giro',
          picks: [],
          autoAssigned: false,
        }, true);
      }
    } else {
      setLiveNotice({
        kind: 'info',
        title: 'Opción conservada',
        subtitle: 'Listo para el siguiente giro',
        picks: [],
        autoAssigned: false,
      }, true);
      updateUI();
    }
  }

  function openCompleteModal(autoEntry) {
    if (autoEntry && Array.isArray(autoEntry.picks) && autoEntry.picks.length > 0) {
      el.completeAutoBox.classList.remove('hidden');
      if (isIndependentPairsMode()) {
        const autoGroups = splitPicksByWheelGroup(autoEntry.picks);
        el.completeAutoText.textContent = autoGroups
          .map((grp) => `${grp.groupLabel}: ${grp.picks.map((p) => p.val).join(' → ')}`)
          .join('  |  ');
      } else {
        el.completeAutoText.textContent = autoEntry.picks.map((p) => p.val).join(' → ');
      }
    } else {
      el.completeAutoBox.classList.add('hidden');
    }

    el.completeSummaryList.innerHTML = '';
    const frag = document.createDocumentFragment();

    if (isIndependentPairsMode()) {
      const byWheel = STORAGE.buildPairedResultsByWheel(state.results, state.wheelCount);
      byWheel.forEach((grp) => {
        const row = document.createElement('div');
        row.className = 'p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90';
        const badgesHtml = grp.entries
          .map(
            (e) =>
              `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 text-xs font-bold">${escapeHtml(e.picks.map((p) => p.val).join(' → '))}${
                e.autoAssigned ? ' <span class="text-[10px] text-amber-300 font-extrabold">Auto</span>' : ''
              }</span>`
          )
          .join('');
        row.innerHTML = `
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${grp.color || '#6366f1'}"></span>
              <span class="text-sm font-extrabold text-white truncate">${escapeHtml(grp.groupLabel)}</span>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">${grp.entries.length}</span>
          </div>
          <div class="flex flex-wrap gap-1.5">${badgesHtml}</div>
        `;
        frag.appendChild(row);
      });
    } else if (state.wheelCount >= 2) {
      const grouped = STORAGE.buildGroupedResults(state.results, state.groupByIdx);
      grouped.forEach((g) => {
        const row = document.createElement('div');
        row.className = 'p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90';
        const badgesHtml = g.values
          .map(
            (v) =>
              `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 text-xs font-bold">${escapeHtml(v.val)}${
                v.auto ? ' <span class="text-[10px] text-amber-300 font-extrabold">⚡Auto</span>' : ''
              }</span>`
          )
          .join('');

        row.innerHTML = `
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${g.color || '#6366f1'}"></span>
              <span class="text-sm font-extrabold text-white truncate">${escapeHtml(g.key)}</span>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">${g.values.length}</span>
          </div>
          <div class="flex flex-wrap gap-1.5">${badgesHtml}</div>
        `;
        frag.appendChild(row);
      });
    } else {
      [...state.results].reverse().forEach((r, idx) => {
        const firstPick = (r.picks && r.picks[0]) || { val: '—', color: '#6366f1' };
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/90';
        row.innerHTML = `
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="text-xs font-black text-slate-400 w-5">${idx + 1}.</span>
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${firstPick.color}"></span>
            <span class="text-sm font-bold text-white truncate">${escapeHtml(firstPick.val)}</span>
          </div>
          ${
            r.autoAssigned
              ? '<span class="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold shrink-0">⚡ Auto</span>'
              : `<span class="text-[10px] text-slate-500 font-semibold shrink-0">${escapeHtml(r.time || '')}</span>`
          }
        `;
        frag.appendChild(row);
      });
    }

    el.completeSummaryList.appendChild(frag);
    el.completeModal.classList.remove('hidden');
    el.completeModal.classList.add('flex');
    if (state.liveRoom && state.liveRoom.active) {
      state.liveRoom.notice = {
        id: 'ntc_done_' + Date.now(),
        kind: 'complete',
        title: 'Sorteo completado',
        subtitle: autoEntry ? 'Última combinación asignada automáticamente' : 'Todas las opciones fueron sorteadas',
        picks: (autoEntry && Array.isArray(autoEntry.picks))
          ? autoEntry.picks.map((p) => ({
              wheelIdx: p.wheelIdx,
              wheelName: p.wheelName,
              val: p.val,
              color: p.color,
            }))
          : [],
        autoAssigned: Boolean(autoEntry),
        createdAt: Date.now(),
      };
      broadcastLiveRoom(null, true);
    }
  }

  function closeCompleteModal() {
    el.completeModal.classList.add('hidden');
    el.completeModal.classList.remove('flex');
  }

  // =========================================================================
  // 6. EDICIÓN DE LISTAS, PESOS (×1..×20), ORDEN Y REINICIO
  // =========================================================================

  function selectEditingWheel(idx, switchToTab = false) {
    state.editingWheelIdx = Math.max(0, Math.min(state.wheelCount - 1, idx));
    if (switchToTab) switchTab('wheels');
    renderEditor();
  }

  function reopenFinishedIfApplicable() {
    if (state.gameFinished) {
      state.gameFinished = false;
    }
  }

  function setPendingItemImage(dataUrl) {
    const clean = STORAGE.sanitizeItemImage(dataUrl);
    state.pendingItemImage = clean;
    if (el.pendingItemImgBar) {
      el.pendingItemImgBar.classList.toggle('hidden', !clean);
    }
    if (el.pendingItemImgPreview && clean) {
      el.pendingItemImgPreview.src = clean;
    }
  }

  function clearPendingItemImage() {
    setPendingItemImage('');
  }

  function setItemImage(wheelIdx, itemIdx, dataUrl) {
    const wheel = state.wheels[wheelIdx];
    if (!wheel || !wheel.items[itemIdx]) return false;
    const clean = STORAGE.sanitizeItemImage(dataUrl);
    if (clean) {
      wheel.items[itemIdx].image = clean;
    } else {
      delete wheel.items[itemIdx].image;
    }
    saveState();
    renderEditor();
    WHEEL.drawWheel();
    return true;
  }

  function compressImageFileToDataUrl(file) {
    return new Promise((resolve) => {
      if (!file || typeof FileReader !== 'function' || typeof Image !== 'function') {
        resolve('');
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => resolve('');
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve('');
        img.onload = () => {
          try {
            const size = 112;
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const ctx = c.getContext('2d');
            const minSide = Math.min(img.width || size, img.height || size);
            const sx = ((img.width || minSide) - minSide) / 2;
            const sy = ((img.height || minSide) - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            let out = c.toDataURL('image/webp', 0.80);
            if (!out || !out.startsWith('data:image/webp')) {
              out = c.toDataURL('image/jpeg', 0.82);
            }
            resolve(STORAGE.sanitizeItemImage(out));
          } catch (_) {
            resolve('');
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function setFastElimination(enabled) {
    state.fastElimination = Boolean(enabled);
    if (state.fastElimination) {
      getActiveWheels().forEach((w) => {
        w.autoRemove = true;
      });
    }
    saveState();
    renderEditor();
    updateUI();
    showToast(
      state.fastElimination
        ? 'Modo eliminación rápida activo: sin pausa entre giros.'
        : 'Modo eliminación rápida desactivado.'
    );
    setLiveNotice({
      kind: 'info',
      title: state.fastElimination ? 'Eliminación rápida activada' : 'Eliminación rápida desactivada',
      subtitle: state.fastElimination ? 'Se eliminará al instante tras cada giro' : 'Vuelve la confirmación manual entre giros',
      picks: [],
      autoAssigned: false,
    }, false);
    return true;
  }

  function addItemToWheel(wheelIdx, rawValue, imageOverride) {
    const norm = STORAGE.normalizeItem(rawValue, true);
    if (!norm) return false;
    const wheel = state.wheels[wheelIdx];
    if (wheel.items.length >= MAX_ITEMS) {
      showToast(`Máximo ${MAX_ITEMS} opciones permitidas por ruleta.`);
      return false;
    }
    const img = STORAGE.sanitizeItemImage(imageOverride !== undefined ? imageOverride : state.pendingItemImage);
    if (img) norm.image = img;
    wheel.items.push(norm);
    if (imageOverride === undefined && state.pendingItemImage) {
      clearPendingItemImage();
    }
    reopenFinishedIfApplicable();
    state.highlights[wheelIdx] = -1;

    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playAdd();
    return true;
  }

  function changeItemWeight(wheelIdx, itemIdx, delta) {
    if (state.isSpinning || state.isCelebrating) return;
    const wheel = state.wheels[wheelIdx];
    if (!wheel || !wheel.items[itemIdx]) return;
    const prev = wheel.items[itemIdx].weight || 1;
    const next = STORAGE.clampWeight(prev + delta);
    if (next === prev) return;
    wheel.items[itemIdx].weight = next;
    state.highlights[wheelIdx] = -1;
    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
  }

  function resetWheelWeights(wheelIdx) {
    if (state.isSpinning || state.isCelebrating) return;
    const wheel = state.wheels[wheelIdx];
    if (!wheel) return;
    wheel.items.forEach((it) => { it.weight = 1; });
    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playShuffle();
    showToast('Pesos restablecidos a ×1.');
  }

  function removeItemFromWheel(wheelIdx, index) {
    if (state.isSpinning || state.isCelebrating) return;
    const wheel = state.wheels[wheelIdx];
    const [removed] = wheel.items.splice(index, 1);
    state.highlights[wheelIdx] = -1;

    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playRemove();

    showToast(`"${removed.text}" eliminada.`, {
      actionLabel: 'Deshacer',
      onAction: () => {
        wheel.items.splice(Math.min(index, wheel.items.length), 0, removed);
        reopenFinishedIfApplicable();
        saveState();
        renderEditor();
        WHEEL.drawWheel();
        updateUI();
      },
    });
  }

  function generateWheelOptions(wheelIdx, prefix, countRaw, replace = true) {
    if (state.isSpinning || state.isCelebrating) return;
    const wheel = state.wheels[wheelIdx];
    let count = parseInt(countRaw, 10);
    if (isNaN(count) || count < 1) {
      showToast('Ingresa una cantidad válida (1 a 60).');
      return;
    }
    count = Math.min(count, 60);
    const cleanPrefix = (prefix || '').trim();

    const startNum = replace ? 1 : wheel.items.length + 1;
    const generated = [];
    for (let i = 0; i < count; i++) {
      const n = startNum + i;
      generated.push({ text: cleanPrefix ? `${cleanPrefix} ${n}` : `${n}`, weight: 1 });
    }

    if (replace) {
      wheel.items = generated.slice(0, MAX_ITEMS);
      wheel.removed = [];
      state.results = [];
      state.lastAutoResult = null;
      state.gameFinished = false;
      state.hasConfirmedStart = false;
      renderResults();
    } else {
      const space = MAX_ITEMS - wheel.items.length;
      if (space <= 0) {
        showToast(`Límite de ${MAX_ITEMS} opciones alcanzado.`);
        return;
      }
      wheel.items.push(...generated.slice(0, space));
      reopenFinishedIfApplicable();
    }

    state.highlights[wheelIdx] = -1;
    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playShuffle();
    showToast(`${Math.min(count, MAX_ITEMS)} opciones generadas en ${getWheelName(wheelIdx)}.`);
  }

  function shuffleWheel(wheelIdx) {
    if (state.isSpinning || state.isCelebrating) return;
    const arr = state.wheels[wheelIdx].items;
    if (arr.length < 2) return;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(WHEEL.secureRandom() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    state.highlights[wheelIdx] = -1;
    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playShuffle();
  }

  function sortWheelAZ(wheelIdx) {
    if (state.isSpinning || state.isCelebrating) return;
    const arr = state.wheels[wheelIdx].items;
    if (arr.length < 2) return;
    arr.sort((a, b) => a.text.localeCompare(b.text, 'es', { numeric: true, sensitivity: 'base' }));
    state.highlights[wheelIdx] = -1;
    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playShuffle();
    showToast('Opciones ordenadas A-Z (1-9).');
  }

  function clearWheel(wheelIdx) {
    if (state.isSpinning || state.isCelebrating) return;
    const wheel = state.wheels[wheelIdx];
    if (wheel.items.length === 0 && wheel.removed.length === 0) return;

    const backupItems = [...wheel.items];
    const backupRemoved = [...wheel.removed];
    wheel.items = [];
    wheel.removed = [];
    state.gameFinished = false;
    state.hasConfirmedStart = false;
    state.highlights[wheelIdx] = -1;

    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playRemove();

    showToast(`Lista de ${getWheelName(wheelIdx)} vaciada.`, {
      actionLabel: 'Deshacer',
      duration: 5000,
      onAction: () => {
        wheel.items = backupItems;
        wheel.removed = backupRemoved;
        saveState();
        renderEditor();
        WHEEL.drawWheel();
        updateUI();
      },
    });
  }

  function clearWheelGroup(groupIdx) {
    if (state.isSpinning || state.isCelebrating) return;
    const indices = getGroups()[groupIdx] || [];
    const hasAny = indices.some((i) => state.wheels[i] && (state.wheels[i].items.length > 0 || state.wheels[i].removed.length > 0));
    if (!hasAny) return;

    const backup = indices.map((i) => ({
      idx: i,
      items: [...state.wheels[i].items],
      removed: [...state.wheels[i].removed],
    }));

    indices.forEach((i) => {
      state.wheels[i].items = [];
      state.wheels[i].removed = [];
      state.highlights[i] = -1;
    });
    state.gameFinished = false;
    state.hasConfirmedStart = false;

    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playRemove();

    showToast(`Rueda ${GROUP_LABELS[groupIdx] || (groupIdx + 1)} vaciada.`, {
      actionLabel: 'Deshacer',
      duration: 5000,
      onAction: () => {
        backup.forEach((b) => {
          state.wheels[b.idx].items = b.items;
          state.wheels[b.idx].removed = b.removed;
        });
        saveState();
        renderEditor();
        WHEEL.drawWheel();
        updateUI();
      },
    });
  }

  function clearAllWheels() {
    if (state.isSpinning || state.isCelebrating) return;
    const active = getActiveWheels();
    const anyContent = active.some((w) => w.items.length > 0 || w.removed.length > 0) || state.results.length > 0;
    if (!anyContent) return;

    const backup = {
      wheels: Array.from({ length: state.wheelCount }, (_, i) => ({
        items: state.wheels[i].items.map((it) => ({ ...it })),
        removed: state.wheels[i].removed.map((it) => ({ ...it })),
      })),
      results: [...state.results],
      lastAutoResult: state.lastAutoResult,
      gameFinished: state.gameFinished,
      hasConfirmedStart: state.hasConfirmedStart,
    };

    for (let i = 0; i < state.wheelCount; i++) {
      state.wheels[i].items = [];
      state.wheels[i].removed = [];
    }
    state.results = [];
    state.lastAutoResult = null;
    state.gameFinished = false;
    state.hasConfirmedStart = false;
    state.highlights.fill(-1);

    closeResultModal();
    closeCompleteModal();
    closePreSpinModal();

    saveState();
    renderEditor();
    renderResults();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playRemove();

    showToast('🗑️ Se limpiaron todas las ruletas.', {
      actionLabel: 'Deshacer',
      duration: 6000,
      onAction: () => {
        backup.wheels.forEach((bw, idx) => {
          state.wheels[idx].items = bw.items;
          state.wheels[idx].removed = bw.removed;
        });
        state.results = backup.results;
        state.lastAutoResult = backup.lastAutoResult;
        state.gameFinished = backup.gameFinished;
        state.hasConfirmedStart = backup.hasConfirmedStart;
        saveState();
        renderEditor();
        renderResults();
        WHEEL.drawWheel();
        updateUI();
      },
    });
  }

  function restoreRemoved(wheelIdx) {
    if (state.isSpinning || state.isCelebrating) return;
    const wheel = state.wheels[wheelIdx];
    if (wheel.removed.length === 0) return;
    wheel.items.push(...wheel.removed);
    const count = wheel.removed.length;
    wheel.removed = [];
    reopenFinishedIfApplicable();

    saveState();
    renderEditor();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playAdd();
    showToast(`${count} opciones restauradas en ${getWheelName(wheelIdx)}.`);
  }

  function startNewDraw() {
    if (state.isSpinning || state.isCelebrating) return;
    const hadSomething = hasAnyRemoved() || state.results.length > 0 || state.gameFinished;
    if (!hadSomething) return;

    const backup = {
      wheels: state.wheels.map((w) => ({
        items: w.items.map((it) => ({ ...it })),
        removed: w.removed.map((it) => ({ ...it })),
      })),
      results: [...state.results],
      finished: state.gameFinished,
      confirmed: state.hasConfirmedStart,
    };

    for (let i = 0; i < MAX_WHEELS; i++) {
      const w = state.wheels[i];
      if (w.removed.length > 0) {
        w.items.push(...w.removed);
        w.removed = [];
      }
    }

    state.results = [];
    state.lastAutoResult = null;
    state.gameFinished = false;
    state.hasConfirmedStart = false;
    state.highlights.fill(-1);

    closeCompleteModal();
    closeResultModal();
    closePreSpinModal();

    saveState();
    setLiveNotice({
      kind: 'info',
      title: 'Nuevo sorteo iniciado',
      subtitle: 'Todas las opciones están listas nuevamente',
      picks: [],
      autoAssigned: false,
    }, true);
    renderEditor();
    renderResults();
    WHEEL.drawWheel();
    updateUI();
    AUDIO.playShuffle();

    showToast('¡Nuevo sorteo listo! Opciones restauradas.', {
      actionLabel: 'Deshacer',
      duration: 5000,
      onAction: () => {
        backup.wheels.forEach((bw, idx) => {
          state.wheels[idx].items = bw.items;
          state.wheels[idx].removed = bw.removed;
        });
        state.results = backup.results;
        state.gameFinished = backup.finished;
        state.hasConfirmedStart = backup.confirmed;
        saveState();
        renderEditor();
        renderResults();
        WHEEL.drawWheel();
        updateUI();
      },
    });
  }

  // =========================================================================
  // 7. COPIAR RESULTADOS WHATSAPP Y EXPORTAR EXCEL
  // =========================================================================

  async function copyResultsToClipboard(triggerButtonLabelEl) {
    if (state.results.length === 0) return;
    const text = STORAGE.formatWhatsAppText(state);
    const ok = await STORAGE.copyTextReliable(text);

    if (ok) {
      AUDIO.playAdd();
      showToast('¡Lista copiada! Lista para pegar en WhatsApp.');
      if (triggerButtonLabelEl) {
        const original = triggerButtonLabelEl.textContent;
        triggerButtonLabelEl.textContent = '¡Copiado! ✓';
        setTimeout(() => {
          triggerButtonLabelEl.textContent = original;
        }, 2000);
      }
    } else {
      showToast('No se pudo copiar automáticamente.');
    }
  }

  function handleExportExcel() {
    if (state.results.length === 0) return;
    AUDIO.unlock();
    const res = STORAGE.exportResultsExcel(state, getActiveWheelNames());
    if (res && res.ok) {
      AUDIO.playAdd();
      showToast(
        res.format === 'xlsx'
          ? `📊 Excel "${res.filename}" descargado.`
          : `📊 CSV compatible con Excel "${res.filename}" descargado.`
      );
    }
  }

  // =========================================================================
  // 8. RENDERIZADO DEL PANEL DERECHO Y ESCENARIO DE RULETAS
  // =========================================================================

  function renderEditor() {
    if (state.editingWheelIdx >= state.wheelCount) {
      state.editingWheelIdx = Math.max(0, state.wheelCount - 1);
    }
    const idx = state.editingWheelIdx;
    const wheel = state.wheels[idx];
    const accent = WHEEL.getWheelAccent(idx);

    // Selector de ruleta dentro del editor (2..6 ruletas)
    if (state.wheelCount > 1) {
      el.wheelSelectorTabs.classList.remove('hidden');
      el.wheelSelectorTabs.classList.add('flex');
      el.wheelSelectorTabs.innerHTML = '';
      for (let i = 0; i < state.wheelCount; i++) {
        const w = state.wheels[i];
        const acc = WHEEL.getWheelAccent(i);
        const active = i === idx;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = active
          ? 'flex-1 min-w-[92px] py-1.5 px-2.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 text-white shadow-md'
          : 'flex-1 min-w-[92px] py-1.5 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800';
        if (active) {
          btn.style.background = acc.hex;
        }
        btn.innerHTML = `
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${active ? '#ffffff' : acc.dot}"></span>
          <span class="truncate">${escapeHtml(getWheelName(i))}</span>
          <span class="text-[10px] px-1.5 py-0.2 rounded-full ${active ? 'bg-black/30 text-white' : 'bg-slate-800 text-slate-300'} shrink-0">${w.items.length}</span>
        `;
        btn.addEventListener('click', () => selectEditingWheel(i, false));
        el.wheelSelectorTabs.appendChild(btn);
      }
    } else {
      el.wheelSelectorTabs.classList.add('hidden');
      el.wheelSelectorTabs.classList.remove('flex');
    }

    // Cabecera de nombre e identidad cromática
    el.wheelNameBox.style.borderColor = accent.border;
    el.wheelNameDot.style.backgroundColor = accent.dot;
    if (document.activeElement !== el.wheelNameInput) {
      el.wheelNameInput.value = getWheelName(idx);
    }
    el.wheelIndexTag.textContent = `R${idx + 1}`;
    el.wheelAddSubmit.style.backgroundColor = accent.hex;

    el.wheelAutoRemove.checked = Boolean(wheel.autoRemove);
    el.wheelRemovedCount.textContent = wheel.removed.length;
    el.wheelRestoreBtn.classList.toggle('hidden', wheel.removed.length === 0);

    const customWeightCount = wheel.items.filter((it) => (it.weight || 1) > 1).length;
    const anyWeighted = customWeightCount > 0;
    const totalWeight = wheel.items.reduce((acc, it) => acc + (it.weight || 1), 0) || 1;

    // Estado de la sección desplegable "Pesos de probabilidad"
    if (el.wheelWeightsBody) {
      el.wheelWeightsBody.classList.toggle('hidden', !state.weightsPanelOpen);
    }
    if (el.wheelWeightsToggle) {
      el.wheelWeightsToggle.setAttribute('aria-expanded', String(state.weightsPanelOpen));
    }
    if (el.wheelWeightsChevron) {
      el.wheelWeightsChevron.classList.toggle('rotate-180', state.weightsPanelOpen);
    }
    if (el.wheelWeightsBadge) {
      if (anyWeighted) {
        el.wheelWeightsBadge.textContent = `${customWeightCount} personalizada${customWeightCount === 1 ? '' : 's'}`;
        el.wheelWeightsBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-200';
      } else {
        el.wheelWeightsBadge.textContent = 'Iguales (×1)';
        el.wheelWeightsBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400';
      }
    }
    if (el.wheelResetWeightsBtn) {
      el.wheelResetWeightsBtn.classList.toggle('hidden', !anyWeighted);
    }

    // Lista interna de pesos de probabilidad (con barras de % en vivo)
    if (el.wheelWeightsList && el.wheelWeightsEmpty) {
      el.wheelWeightsList.innerHTML = '';
      if (wheel.items.length === 0) {
        el.wheelWeightsEmpty.classList.remove('hidden');
      } else {
        el.wheelWeightsEmpty.classList.add('hidden');
        const wFrag = document.createDocumentFragment();
        wheel.items.forEach((item, i) => {
          const color = WHEEL.getWheelColor(idx, i, wheel.items.length);
          const wVal = item.weight || 1;
          const pct = Math.round((wVal / totalWeight) * 100);
          const pctExact = ((wVal / totalWeight) * 100).toFixed(1).replace(/\.0$/, '');
          const weightBadgeCls =
            wVal > 1
              ? 'px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-extrabold tabular-nums'
              : 'px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400 text-[11px] font-bold tabular-nums';

          const wRow = document.createElement('div');
          wRow.className = 'px-2.5 py-2 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5';
          wRow.innerHTML = `
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
                <span class="text-xs font-semibold text-slate-100 truncate">${escapeHtml(item.text)}</span>
                <span class="text-[10px] font-bold text-cyan-300/90 tabular-nums shrink-0">${pctExact}%</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-weight-dec="${i}"
                  class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black flex items-center justify-center transition active:scale-90 disabled:opacity-30"
                  title="Reducir peso"
                  ${wVal <= 1 ? 'disabled' : ''}
                >−</button>
                <span class="${weightBadgeCls}" title="Peso ×${wVal} (${pctExact}%)">×${wVal}</span>
                <button
                  type="button"
                  data-weight-inc="${i}"
                  class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 text-xs font-black flex items-center justify-center transition active:scale-90 disabled:opacity-30"
                  title="Aumentar peso (más grande y más probable)"
                  ${wVal >= STORAGE.MAX_WEIGHT ? 'disabled' : ''}
                >+</button>
              </div>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
              <div class="h-full rounded-full transition-all duration-200" style="width:${Math.max(2, pct)}%;background:${color}"></div>
            </div>
          `;
          wFrag.appendChild(wRow);
        });
        el.wheelWeightsList.appendChild(wFrag);
      }
    }

    // Lista principal limpia de opciones (sin controles de peso expuestos)
    el.wheelItemsList.innerHTML = '';
    if (wheel.items.length === 0) {
      el.wheelEmptyState.classList.remove('hidden');
      return;
    }
    el.wheelEmptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();

    const imgIconSvg = '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
    wheel.items.forEach((item, i) => {
      const color = WHEEL.getWheelColor(idx, i, wheel.items.length);
      const wVal = item.weight || 1;
      const pct = Math.round((wVal / totalWeight) * 100);
      const leadVisual = item.image
        ? `<img src="${escapeHtml(item.image)}" alt="" class="ruleta-item-avatar" style="border-color:${color}" />`
        : `<span class="w-3 h-3 rounded-full shrink-0" style="background:${color}"></span>`;

      const row = document.createElement('div');
      row.className =
        'group flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-800/90 hover:border-slate-700 transition';
      row.innerHTML = `
        <div class="flex items-center gap-2 min-w-0 flex-1">
          ${leadVisual}
          <span class="text-[11px] font-bold text-slate-500 w-4 shrink-0">${i + 1}.</span>
          <span class="text-xs sm:text-sm font-medium text-slate-100 truncate">${escapeHtml(item.text)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${wVal > 1 ? `<button type="button" data-open-weights="true" class="px-2 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-[10px] font-extrabold tabular-nums transition" title="Peso personalizado ×${wVal} (${pct}% de probabilidad). Clic para ajustar.">×${wVal} · ${pct}%</button>` : ''}
          <button
            type="button"
            data-item-img="${i}"
            class="p-1 rounded-lg text-slate-500 hover:text-cyan-300 hover:bg-cyan-500/15 transition"
            title="${item.image ? 'Cambiar imagen de esta opción' : 'Añadir imagen a esta opción'}"
            aria-label="${item.image ? 'Cambiar imagen de' : 'Añadir imagen a'} ${escapeHtml(item.text)}"
          >${imgIconSvg}</button>
          ${item.image ? `<button type="button" data-item-img-clear="${i}" class="p-1 rounded-lg text-slate-500 hover:text-amber-300 hover:bg-amber-500/15 transition" title="Quitar imagen" aria-label="Quitar imagen de ${escapeHtml(item.text)}"><svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="8" y1="8" x2="16" y2="16"/></svg></button>` : ''}
          <button
            type="button"
            data-remove-item="${i}"
            class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition"
            aria-label="Eliminar ${escapeHtml(item.text)}"
          >
            <svg class="w-4 h-4 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      `;
      frag.appendChild(row);
    });

    el.wheelItemsList.appendChild(frag);
  }

  function renderResults() {
    el.resultsList.innerHTML = '';
    const count = state.results.length;
    el.tabBadgeResults.textContent = count;

    if (state.groupByIdx >= state.wheelCount) {
      state.groupByIdx = 0;
    }

    el.copyResultsBtn.disabled = count === 0;
    el.exportExcelBtn.disabled = count === 0;
    el.clearResultsBtn.disabled = count === 0;
    el.resultsNewGameBtn.disabled = count === 0 && !hasAnyRemoved();

    if (state.gameFinished) {
      el.resultsStatusPill.textContent = '🏆 Terminado';
      el.resultsStatusPill.className =
        'text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300';
    } else if (count > 0) {
      el.resultsStatusPill.textContent = `${count} ${count === 1 ? 'giro' : 'giros'}`;
      el.resultsStatusPill.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300';
    } else {
      el.resultsStatusPill.textContent = 'Sin giros';
      el.resultsStatusPill.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-400';
    }

    if (count === 0) {
      el.resultsEmpty.classList.remove('hidden');
      el.groupedResultsSection.classList.add('hidden');
      el.resultsListHeading.classList.add('hidden');
      return;
    }

    el.resultsEmpty.classList.add('hidden');

    if (isIndependentPairsMode()) {
      const byWheel = STORAGE.buildPairedResultsByWheel(state.results, state.wheelCount);
      if (byWheel.length > 0) {
        el.groupedResultsSection.classList.remove('hidden');
        el.resultsListHeading.classList.remove('hidden');
        el.groupedResultsHeading.textContent = 'Agrupado por rueda (pares independientes)';
        el.groupByTabs.classList.add('hidden');
        el.groupedResultsCards.innerHTML = '';
        const gFrag = document.createDocumentFragment();
        byWheel.forEach((grp) => {
          const card = document.createElement('div');
          card.className = 'p-2.5 rounded-xl bg-slate-900/95 border border-slate-800/90';
          const chips = grp.entries
            .map(
              (e) =>
                `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[11px] font-bold">${escapeHtml(e.picks.map((p) => p.val).join(' → '))}${
                  e.autoAssigned ? ' <span class="text-[9px] text-amber-300 font-black">Auto</span>' : ''
                }</span>`
            )
            .join('');
          card.innerHTML = `
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2 h-2 rounded-full shrink-0" style="background:${grp.color || '#6366f1'}"></span>
                <span class="text-xs font-extrabold text-white truncate">${escapeHtml(grp.groupLabel)}</span>
              </div>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 shrink-0">${grp.entries.length}</span>
            </div>
            <div class="flex flex-wrap gap-1">${chips}</div>
          `;
          gFrag.appendChild(card);
        });
        el.groupedResultsCards.appendChild(gFrag);
      } else {
        el.groupedResultsSection.classList.add('hidden');
        el.resultsListHeading.classList.add('hidden');
      }
    } else if (state.wheelCount >= 2) {
      el.groupByTabs.classList.remove('hidden');
      const grouped = STORAGE.buildGroupedResults(state.results, state.groupByIdx);
      if (grouped.length > 0) {
        el.groupedResultsSection.classList.remove('hidden');
        el.resultsListHeading.classList.remove('hidden');
        el.groupedResultsHeading.innerHTML = `<span>🗂️</span> Agrupado por ${escapeHtml(getWheelName(state.groupByIdx))}`;

        // Pestañas dinámicas de agrupación (Ruleta 1..N)
        el.groupByTabs.innerHTML = '';
        for (let i = 0; i < state.wheelCount; i++) {
          const active = i === state.groupByIdx;
          const acc = WHEEL.getWheelAccent(i);
          const b = document.createElement('button');
          b.type = 'button';
          b.className = active
            ? 'px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-white transition truncate max-w-[115px]'
            : 'px-2.5 py-1 rounded-lg text-[10px] font-bold text-slate-400 hover:text-white transition truncate max-w-[115px]';
          if (active) b.style.background = acc.hex;
          b.textContent = getWheelName(i);
          b.addEventListener('click', () => {
            state.groupByIdx = i;
            saveState();
            renderResults();
          });
          el.groupByTabs.appendChild(b);
        }

        el.groupedResultsCards.innerHTML = '';
        const gFrag = document.createDocumentFragment();
        grouped.forEach((g) => {
          const card = document.createElement('div');
          card.className = 'p-2.5 rounded-xl bg-slate-900/95 border border-slate-800/90';
          const chips = g.values
            .map(
              (v) =>
                `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[11px] font-bold">${escapeHtml(v.val)}${
                  v.auto ? ' <span class="text-[9px] text-amber-300 font-black">⚡Auto</span>' : ''
                }</span>`
            )
            .join('');

          card.innerHTML = `
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2 h-2 rounded-full shrink-0" style="background:${g.color || '#6366f1'}"></span>
                <span class="text-xs font-extrabold text-white truncate">${escapeHtml(g.key)}</span>
              </div>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 shrink-0">${g.values.length}</span>
            </div>
            <div class="flex flex-wrap gap-1">${chips}</div>
          `;
          gFrag.appendChild(card);
        });
        el.groupedResultsCards.appendChild(gFrag);
      } else {
        el.groupedResultsSection.classList.add('hidden');
        el.resultsListHeading.classList.add('hidden');
      }
    } else {
      el.groupedResultsSection.classList.add('hidden');
      el.resultsListHeading.classList.add('hidden');
    }

    const frag = document.createDocumentFragment();
    state.results.forEach((entry) => {
      const card = document.createElement('div');
      card.className = entry.autoAssigned
        ? 'p-3 rounded-2xl bg-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-3'
        : 'p-3 rounded-2xl bg-slate-900/85 border border-slate-800/90 flex items-center justify-between gap-3';

      const picksHtml = (entry.picks || [])
        .map((p, k) => {
          const arrow = k > 0 ? '<span class="text-slate-500 text-xs font-black mx-0.5">→</span>' : '';
          const dotOrImg = p.image
            ? `<img src="${escapeHtml(p.image)}" alt="" class="w-5 h-5 rounded-full object-cover border border-white/40 shrink-0" />`
            : `<span class="w-2 h-2 rounded-full shrink-0" style="background:${p.color}"></span>`;
          return `${arrow}<span class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">${dotOrImg}<span>${escapeHtml(p.val)}</span></span>`;
        })
        .join(' ');

      const autoBadge = entry.autoAssigned
        ? '<span class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold shrink-0">⚡ Auto</span>'
        : `<span class="text-[11px] text-slate-500 font-medium shrink-0">${escapeHtml(entry.time || '')}</span>`;

      const groupChip = entry.groupLabel
        ? `<span class="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[10px] font-extrabold text-slate-300 shrink-0">${escapeHtml(entry.groupLabel)}</span>`
        : '';
      card.innerHTML = `<div class="min-w-0 flex-1 flex flex-wrap items-center gap-1">${groupChip}${picksHtml}</div>${autoBadge}`;
      frag.appendChild(card);
    });
    el.resultsList.appendChild(frag);
  }

  function updateSoundUI() {
    AUDIO.configure({
      soundEnabled: state.soundEnabled,
      volume: state.volume,
      soundTheme: state.soundTheme,
    });

    const pct = Math.round(state.volume * 100);
    el.volumeSlider.value = pct;
    el.volumeValue.textContent = `${pct}%`;
    el.soundThemeSelect.value = state.soundTheme;

    if (el.mobileAudioIcon) {
      el.mobileAudioIcon.textContent = state.soundEnabled && state.volume > 0 ? '🔊' : '🔇';
    }

    if (state.soundEnabled) {
      el.soundIconOn.classList.remove('hidden');
      el.soundIconOff.classList.add('hidden');
      el.soundLabel.textContent = 'Sonido: ON';
      el.soundToggleBtn.setAttribute('aria-pressed', 'true');
      el.soundToggleBtn.className =
        'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold transition active:scale-95 shrink-0';
    } else {
      el.soundIconOn.classList.add('hidden');
      el.soundIconOff.classList.remove('hidden');
      el.soundLabel.textContent = 'Sonido: OFF';
      el.soundToggleBtn.setAttribute('aria-pressed', 'false');
      el.soundToggleBtn.className =
        'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/80 border border-slate-700 text-slate-400 text-xs font-bold transition active:scale-95 shrink-0';
    }
  }

  function updateLiveTickers() {
    for (let i = 0; i < state.wheelCount; i++) {
      const w = state.wheels[i];
      if (!w) continue;
      let text = '—';
      let color = '#475569';
      if (state.gameFinished) {
        text = 'Terminado ✓';
        color = '#34d399';
      } else if (w.items.length === 0) {
        text = 'Agrega opciones...';
        color = '#475569';
      } else {
        const idx = WHEEL.getIndexAtTop(state.angles[i], w.items);
        if (idx !== -1 && w.items[idx]) {
          text = w.items[idx].text;
          color = WHEEL.getWheelColor(i, idx, w.items.length);
        }
      }
      document.querySelectorAll(`[data-live-val="${i}"]`).forEach((node) => {
        node.textContent = text;
      });
      document.querySelectorAll(`[data-live-dot="${i}"]`).forEach((node) => {
        node.style.backgroundColor = color;
      });
    }
  }

  function renderWheelsBadgesRow() {
    el.wheelsBadgesRow.innerHTML = '';
    for (let i = 0; i < state.wheelCount; i++) {
      const w = state.wheels[i];
      const acc = WHEEL.getWheelAccent(i);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className =
        'px-2.5 py-0.5 rounded-full bg-slate-900/90 border text-[11px] font-bold transition hover:brightness-125 max-w-[145px] truncate';
      pill.style.borderColor = acc.border;
      pill.style.color = acc.text;
      pill.title = `Editar ${getWheelName(i)}`;
      pill.innerHTML = `${escapeHtml(getWheelName(i))}: <strong class="text-white">${w.items.length}</strong>`;
      pill.addEventListener('click', () => {
        if (state.presentationMode) togglePresentationMode(false);
        selectEditingWheel(i, true);
      });
      el.wheelsBadgesRow.appendChild(pill);
    }
  }

  function setWheelCountMenuOpen(open) {
    if (!el.wheelCountMenu || !el.wheelCountTrigger) return;
    const isOpen = Boolean(open);
    el.wheelCountMenu.classList.toggle('hidden', !isOpen);
    el.wheelCountTrigger.setAttribute('aria-expanded', String(isOpen));
    if (el.wheelCountChevron) {
      el.wheelCountChevron.classList.toggle('is-open', isOpen);
    }
  }

  function updateUI() {
    checkIfGameFinished();

    const nWheels = state.wheelCount;
    const groups = getGroups();
    const isSingleStage = groups.length === 1;
    const busy = state.isSpinning || state.isCelebrating;

    // Sincronizar toggle y pill de Modo Eliminación Rápida
    if (el.fastElimToggle) el.fastElimToggle.checked = Boolean(state.fastElimination);
    if (el.fastElimStagePill) {
      el.fastElimStagePill.classList.toggle('hidden', !state.fastElimination);
      if (el.fastElimStageText && state.fastElimination) {
        const minRem = getActiveWheels().reduce((min, w) => Math.min(min, w.items.length), Infinity);
        el.fastElimStageText.textContent = Number.isFinite(minRem) && minRem > 0
          ? `Eliminación rápida · ${minRem}`
          : 'Eliminación rápida';
      }
    }

    // Selector dinámico 1..8 (stepper + menú desplegable personalizado) en header
    if (el.wheelCountLabel) {
      el.wheelCountLabel.textContent = WHEEL_COUNT_LABELS[nWheels] || `${nWheels} ruletas`;
    }
    if (el.wheelCountTrigger) {
      el.wheelCountTrigger.disabled = busy;
      if (busy) setWheelCountMenuOpen(false);
    }
    if (el.wheelCountMenu) {
      el.wheelCountMenu.querySelectorAll('[data-wc-opt]').forEach((opt) => {
        const val = parseInt(opt.getAttribute('data-wc-opt'), 10);
        const active = val === nWheels;
        opt.classList.toggle('is-active', active);
        opt.setAttribute('aria-selected', String(active));
      });
    }
    if (el.wheelCountDec) el.wheelCountDec.disabled = busy || nWheels <= 1;
    if (el.wheelCountInc) el.wheelCountInc.disabled = busy || nWheels >= MAX_WHEELS;
    if (el.combineAllWheelsBox) {
      el.combineAllWheelsBox.classList.toggle('hidden', nWheels < 3);
    }
    if (el.combineAllWheelsToggle) {
      el.combineAllWheelsToggle.checked = Boolean(state.combineAllWheels);
      el.combineAllWheelsToggle.disabled = busy;
    }

    el.speedSelect.value = state.spinSpeed;
    renderWheelsBadgesRow();

    // Escenario A (1..3 anillos en 1 rueda) vs Escenario B (4..6 en 2 ruedas concéntricas)
    el.concentricStageWrap.classList.toggle('hidden', !isSingleStage);
    el.multiWheelsGrid.classList.toggle('hidden', isSingleStage);

    const layoutSig = nWheels + '|' + getActiveWheelNames().join('|');
    const layoutChanged = layoutSig !== lastLayoutSig;
    if (layoutChanged) lastLayoutSig = layoutSig;

    if (isSingleStage) {
      const ringIndices = groups[0];
      const showLegend = ringIndices.length >= 2;
      el.concentricLegend.classList.toggle('hidden', !showLegend);
      el.concentricLegend.classList.toggle('flex', showLegend);
      if (showLegend && layoutChanged) {
        el.concentricLegend.innerHTML = ringIndices
          .map((idx, pos) => {
            const acc = WHEEL.getWheelAccent(idx);
            return `<span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:${acc.dot}"></span>${escapeHtml(ringLabel(pos, ringIndices.length))}: <strong class="text-slate-200">${escapeHtml(getWheelName(idx))}</strong> ${ringDirSymbol(pos)}</span>`;
          })
          .join('');
      }

      const centerPct = ringIndices.length >= 3 ? '17%' : '21%';
      el.centerSpinBtn.style.width = centerPct;
      el.centerSpinBtn.style.height = centerPct;

      if (layoutChanged) {
        el.liveTickersGrid.className =
          ringIndices.length === 1
            ? 'mt-2 mb-4 w-full max-w-md grid grid-cols-1 gap-2'
            : ringIndices.length === 2
            ? 'mt-2 mb-4 w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-2'
            : 'mt-2 mb-4 w-full max-w-2xl grid grid-cols-1 sm:grid-cols-3 gap-2';
        renderTickerRows(el.liveTickersGrid, ringIndices);
      }
    } else {
      el.multiWheelsGrid.className = 'w-full grid grid-cols-1 md:grid-cols-2 gap-4 mb-4';
      for (let g = 0; g < multiCardDom.length; g++) {
        const dom = multiCardDom[g];
        const grp = groups[g];
        const visible = Boolean(grp);
        dom.card.classList.toggle('hidden', !visible);
        dom.card.classList.toggle('flex', visible);
        if (!visible) continue;

        const firstAcc = WHEEL.getWheelAccent(grp[0]);
        dom.card.style.borderColor = firstAcc.border;
        dom.title.textContent = `Rueda ${GROUP_LABELS[g] || (g + 1)} · ${grp.length} ${grp.length === 1 ? 'anillo' : 'anillos'}`;

        const grpReady = grp.some((i) => state.wheels[i].items.length >= 2);
        const grpSpinning = state.isSpinning && grp.some((i) => state.anims[i].active && !state.anims[i].done);
        const grpHasContent = grp.some((i) => state.wheels[i].items.length > 0 || state.wheels[i].removed.length > 0);
        const canSpinGrp = !busy && !state.gameFinished && grpReady;

        dom.spinBtn.disabled = !canSpinGrp;
        dom.centerBtn.disabled = !canSpinGrp;
        dom.clearBtn.disabled = busy || !grpHasContent;
        dom.centerLbl.textContent = grpSpinning ? '...' : state.gameFinished ? 'FIN' : grpReady ? 'GIRAR' : 'VACÍA';
        const cPct = grp.length >= 3 ? '19%' : '23%';
        dom.centerBtn.style.width = cPct;
        dom.centerBtn.style.height = cPct;
        dom.glow.classList.toggle('wheel-spinning-glow', grpSpinning);

        if (layoutChanged) {
          renderTickerRows(dom.tickers, grp);
        }
      }
    }

    // Botones rápidos individuales (solo en 2 o 3 anillos de 1 rueda)
    const showQuickSpin = isSingleStage && groups[0].length >= 2;
    el.quickSpinControls.classList.toggle('hidden', !showQuickSpin);
    el.quickSpinControls.classList.toggle('flex', showQuickSpin);
    if (showQuickSpin) {
      if (layoutChanged || el.quickSpinControls.children.length !== groups[0].length) {
        el.quickSpinControls.innerHTML = groups[0]
          .map((idx) => {
            const acc = WHEEL.getWheelAccent(idx);
            return `<button type="button" data-quick-spin="${idx}" class="flex-1 min-w-[110px] py-2.5 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border text-xs sm:text-sm font-bold transition active:scale-[0.98] truncate disabled:opacity-40 disabled:cursor-not-allowed" style="border-color:${acc.border};color:${acc.text}">Solo ${escapeHtml(getWheelName(idx))}</button>`;
          })
          .join('');
      }
      el.quickSpinControls.querySelectorAll('[data-quick-spin]').forEach((btn) => {
        const idx = parseInt(btn.getAttribute('data-quick-spin'), 10);
        btn.disabled = busy || state.gameFinished || !state.wheels[idx] || state.wheels[idx].items.length < 2;
      });
    }

    // Pestaña Ruletas badge
    const totalActiveItems = getActiveWheels().reduce((acc, w) => acc + w.items.length, 0);
    el.tabLabelWheels.textContent = nWheels === 1 ? getWheelName(0) : `Ruletas (${nWheels})`;
    el.tabBadgeWheels.textContent = totalActiveItems;

    // Estado de disponibilidad de giro principal
    const autoReady = isAutoAssignReady();
    const partialReady = canSpinWithRemaining();
    const badWheelIdx = findFirstUnderfilledWheel();
    const canSpinMain = !busy && !state.gameFinished && (autoReady || partialReady || badWheelIdx === -1);
    const anyRemovedOrResults = hasAnyRemoved() || state.results.length > 0;
    const anyContent = getActiveWheels().some((w) => w.items.length > 0 || w.removed.length > 0) || state.results.length > 0;

    el.finishedBanner.classList.toggle('hidden', !(state.gameFinished && !busy));

    // Barra general de utilidades: Nuevo sorteo + Limpiar todo
    el.stageUtilityBar.classList.toggle('hidden', !anyContent);
    el.stageUtilityBar.classList.toggle('grid', anyContent);
    el.newGameBtn.disabled = busy || !anyRemovedOrResults;
    el.stageClearAllBtn.disabled = busy || !anyContent;

    if (el.clearAllWheelsBtn) {
      el.clearAllWheelsBtn.disabled = busy || !anyContent;
    }
    if (el.clearAllWheelsLabel) {
      el.clearAllWheelsLabel.textContent = nWheels > 1 ? `Limpiar las ${nWheels} ruletas` : 'Limpiar ruleta';
    }
    if (el.wheelClearSingleBtn) {
      const ew = state.wheels[state.editingWheelIdx];
      el.wheelClearSingleBtn.disabled = busy || !ew || (ew.items.length === 0 && ew.removed.length === 0);
    }

    el.centerSpinBtn.disabled = !canSpinMain && !state.gameFinished;
    el.mainSpinBtn.disabled = !canSpinMain && !state.gameFinished;

    if (state.isSpinning) {
      const waitingSync = Boolean(state.liveRoom && state.liveRoom.syncWaitingUntil > Date.now());
      if (waitingSync) {
        el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse shrink-0';
        el.statusText.textContent = 'Sincronizando giro con la sala...';
        el.centerSpinLabel.textContent = 'SYNC';
        el.mainSpinIcon.textContent = '⏱';
        el.mainSpinText.textContent = 'Sincronizando sala...';
        el.wheelGlow.classList.add('wheel-spinning-glow');
      } else {
        el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping shrink-0';
        el.statusText.textContent = nWheels > 1 ? `Girando ${nWheels} ruletas...` : 'Girando... ¡suerte!';
        el.centerSpinLabel.textContent = '...';
        el.mainSpinIcon.textContent = '⏳';
        el.mainSpinText.textContent = 'Girando...';
        el.wheelGlow.classList.add('wheel-spinning-glow');
      }
    } else if (state.isCelebrating) {
      el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-yellow-300 animate-ping shrink-0';
      el.statusText.textContent = '🎉 ¡Opción ganadora seleccionada!';
      el.centerSpinLabel.textContent = '🎉';
      el.mainSpinIcon.textContent = '✨';
      el.mainSpinText.textContent = '¡Tenemos ganador!';
      el.wheelGlow.classList.add('wheel-spinning-glow');
    } else if (state.gameFinished) {
      el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0';
      el.statusText.textContent = '¡Sorteo terminado! Inicia un nuevo sorteo para continuar.';
      el.centerSpinLabel.textContent = 'RESUMEN';
      el.mainSpinIcon.textContent = '🏆';
      el.mainSpinText.textContent = 'Ver resumen final del sorteo';
      el.wheelGlow.classList.remove('wheel-spinning-glow');
    } else if (autoReady) {
      el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0';
      el.statusText.textContent =
        nWheels > 1
          ? '¡Última combinación restante! Se asignará automáticamente.'
          : '¡Última opción restante! Se asignará automáticamente.';
      el.centerSpinLabel.textContent = 'AUTO ⚡';
      el.mainSpinIcon.textContent = '⚡';
      el.mainSpinText.textContent =
        nWheels > 1 ? 'Asignar última combinación automáticamente' : 'Asignar última opción automáticamente';
      el.wheelGlow.classList.remove('wheel-spinning-glow');
    } else if (!canSpinMain) {
      el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-slate-500 shrink-0';
      const targetIdx = badWheelIdx !== -1 ? badWheelIdx : 0;
      const countHere = state.wheels[targetIdx].items.length;
      const msg =
        nWheels === 1
          ? countHere === 1
            ? 'Agrega 1 opción más (mínimo 2)'
            : 'Agrega al menos 2 opciones para comenzar'
          : `Faltan opciones en "${getWheelName(targetIdx)}" (mín. 2)`;
      el.statusText.textContent = msg;
      el.centerSpinLabel.textContent = countHere === 1 ? 'MÍN. 2' : 'VACÍA';
      el.mainSpinIcon.textContent = '➕';
      el.mainSpinText.textContent = msg;
      el.wheelGlow.classList.remove('wheel-spinning-glow');
    } else {
      el.statusDot.className = 'inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0';
      el.statusText.textContent =
        nWheels === 1
          ? 'Lista para girar'
          : nWheels <= 3
          ? `${nWheels} ruletas concéntricas listas para girar`
          : `${nWheels} ruletas en 2 ruedas listas para girar`;
      el.centerSpinLabel.textContent = 'GIRAR';
      el.mainSpinIcon.textContent = '🎡';
      el.mainSpinText.textContent =
        nWheels === 1
          ? 'Girar Ruleta (Espacio)'
          : nWheels === 2
          ? 'Girar Ambas Ruletas (Espacio)'
          : `Girar las ${nWheels} Ruletas (Espacio)`;
      el.wheelGlow.classList.remove('wheel-spinning-glow');
    }

    updateLiveTickers();
  }

  function switchTab(tab) {
    state.activeTab = (tab === 'results' || tab === 'stats') ? tab : 'wheels';
    const isWheels = state.activeTab === 'wheels';
    const isResults = state.activeTab === 'results';
    const isStats = state.activeTab === 'stats';

    el.panelWheels.classList.toggle('hidden', !isWheels);
    el.panelWheels.classList.toggle('flex', isWheels);
    el.panelResults.classList.toggle('hidden', !isResults);
    el.panelResults.classList.toggle('flex', isResults);
    if (el.panelStats) {
      el.panelStats.classList.toggle('hidden', !isStats);
      el.panelStats.classList.toggle('flex', isStats);
    }

    el.tabBtnWheels.className = isWheels
      ? 'py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 bg-indigo-500 text-white shadow-md min-w-0'
      : 'py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white min-w-0';

    el.tabBtnResults.className = isResults
      ? 'py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 bg-emerald-500 text-slate-950 shadow-md min-w-0'
      : 'py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white min-w-0';

    if (el.tabBtnStats) {
      el.tabBtnStats.className = isStats
        ? 'py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 bg-cyan-500 text-slate-950 shadow-md min-w-0'
        : 'py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white min-w-0';
    }

    if (isStats) renderStatsPanel();
  }

  // =========================================================================
  // 9A. ESTADÍSTICAS REAL VS ESPERADA, MONTE CARLO ×100 Y AUDIOS (v3.5)
  // =========================================================================

  function getStatsOptionUniverse(wheelIdx) {
    const w = state.wheels[wheelIdx];
    const map = new Map();
    if (w) {
      [...(w.items || []), ...(w.removed || [])].forEach((it) => {
        if (!it || !it.text) return;
        if (!map.has(it.text)) {
          map.set(it.text, { text: it.text, weight: Math.max(1, Number(it.weight) || 1) });
        }
      });
    }
    return Array.from(map.values());
  }

  function computeWheelStats(wheelIdx, scope) {
    const useScope = scope || state.statsScope || 'current';
    const universe = getStatsOptionUniverse(wheelIdx);
    const byText = new Map();
    universe.forEach((opt) => byText.set(opt.text, { text: opt.text, weight: opt.weight, hits: 0 }));

    let totalSpins = 0;
    if (useScope === 'sim') {
      if (state.simStats && state.simStats.wheelIdx === wheelIdx) {
        totalSpins = state.simStats.totalSpins || 0;
        Object.keys(state.simStats.counts || {}).forEach((txt) => {
          if (!byText.has(txt)) byText.set(txt, { text: txt, weight: 1, hits: 0 });
          byText.get(txt).hits = state.simStats.counts[txt];
        });
      }
    } else if (useScope === 'history') {
      (state.statsHistory || []).forEach((e) => {
        if (!e || e.wheelIdx !== wheelIdx) return;
        if (!byText.has(e.text)) byText.set(e.text, { text: e.text, weight: Math.max(1, Number(e.weight) || 1), hits: 0 });
        byText.get(e.text).hits++;
        totalSpins++;
      });
    } else {
      (state.results || []).forEach((r) => {
        const pick = (r.picks || []).find((p) => p.wheelIdx === wheelIdx);
        if (!pick || !pick.val) return;
        if (!byText.has(pick.val)) byText.set(pick.val, { text: pick.val, weight: 1, hits: 0 });
        byText.get(pick.val).hits++;
        totalSpins++;
      });
    }

    const entries = Array.from(byText.values());
    const totalWeight = entries.reduce((acc, e) => acc + e.weight, 0) || 1;

    let absErrSum = 0;
    let topOption = null;
    const rows = entries.map((e) => {
      const expectedPct = (e.weight / totalWeight) * 100;
      const actualPct = totalSpins > 0 ? (e.hits / totalSpins) * 100 : 0;
      const deltaPct = actualPct - expectedPct;
      if (totalSpins > 0) absErrSum += Math.abs(deltaPct);
      const row = { text: e.text, weight: e.weight, hits: e.hits, expectedPct, actualPct, deltaPct };
      if (!topOption || row.hits > topOption.hits) topOption = row;
      return row;
    }).sort((a, b) => (b.hits - a.hits) || (b.expectedPct - a.expectedPct));

    const mae = (totalSpins > 0 && rows.length > 0) ? (absErrSum / rows.length) : 0;
    let fairness = 'Muestra pequeña';
    if (totalSpins >= 10) {
      if (mae <= 4.5) fairness = 'Balanceado';
      else if (mae <= 9.5) fairness = 'Variación normal';
      else fairness = 'Sesgo alto';
    }

    return {
      wheelIdx,
      scope: useScope,
      totalSpins,
      totalWeight,
      mae,
      fairness,
      topOption: (topOption && topOption.hits > 0) ? topOption : null,
      rows,
    };
  }

  function runMonteCarloSim(wheelIdx, runs = 100) {
    const idx = Math.max(0, Math.min(state.wheelCount - 1, Number(wheelIdx) || 0));
    const opts = getStatsOptionUniverse(idx);
    if (opts.length < 2) {
      showToast('Agrega al menos 2 opciones para simular.');
      return null;
    }
    const slices = WHEEL.getSlices(opts);
    const twoPi = 2 * Math.PI;
    const counts = {};
    opts.forEach((o) => { counts[o.text] = 0; });

    const nRuns = Math.max(10, Math.min(2000, Math.round(Number(runs) || 100)));
    for (let i = 0; i < nRuns; i++) {
      const target = WHEEL.secureRandom() * twoPi;
      let hit = slices[slices.length - 1];
      for (let s = 0; s < slices.length; s++) {
        if (target >= slices[s].startOffset && target < slices[s].endOffset) {
          hit = slices[s];
          break;
        }
      }
      counts[hit.text] = (counts[hit.text] || 0) + 1;
    }

    state.statsWheelIdx = idx;
    state.simStats = { wheelIdx: idx, totalSpins: nRuns, counts };
    state.statsScope = 'sim';
    if (state.activeTab === 'stats') renderStatsPanel();
    return state.simStats;
  }

  function renderStatsPanel() {
    if (!el.panelStats) return;
    if (state.statsWheelIdx >= state.wheelCount) state.statsWheelIdx = 0;
    const idx = state.statsWheelIdx;

    if (el.statsWheelTabs) {
      const showTabs = state.wheelCount > 1;
      el.statsWheelTabs.classList.toggle('hidden', !showTabs);
      el.statsWheelTabs.classList.toggle('flex', showTabs);
      if (showTabs) {
        el.statsWheelTabs.innerHTML = Array.from({ length: state.wheelCount }, (_, i) => {
          const active = i === idx;
          return `<button type="button" data-stats-wheel="${i}" class="flex-1 min-w-[72px] py-1 px-2 rounded-xl text-[11px] font-bold transition truncate ${active ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'text-slate-400 hover:text-white border border-transparent'}">${escapeHtml(getWheelName(i))}</button>`;
        }).join('');
      }
    }

    if (el.statsScopeBar) {
      el.statsScopeBar.querySelectorAll('[data-stats-scope]').forEach((btn) => {
        const active = btn.getAttribute('data-stats-scope') === state.statsScope;
        btn.className = active
          ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
          : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
      });
    }

    const st = computeWheelStats(idx, state.statsScope);
    if (el.statsKpiSpins) el.statsKpiSpins.textContent = String(st.totalSpins);
    if (el.statsKpiMae) el.statsKpiMae.textContent = st.totalSpins > 0 ? st.mae.toFixed(1) + '%' : '—';
    if (el.statsFairnessBadge) {
      el.statsFairnessBadge.textContent = st.fairness;
      const clsMap = {
        'Balanceado': 'inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35',
        'Variación normal': 'inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-cyan-500/20 text-cyan-200 border border-cyan-400/35',
        'Sesgo alto': 'inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-500/20 text-amber-200 border border-amber-400/35',
      };
      el.statsFairnessBadge.className = clsMap[st.fairness] || 'inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-slate-800 text-slate-300';
    }
    if (el.statsKpiTop) {
      el.statsKpiTop.textContent = st.topOption ? `${st.topOption.text} (${st.topOption.hits})` : '—';
    }

    if (el.statsRowsList && el.statsEmptyState) {
      const hasRows = st.rows.length > 0;
      el.statsEmptyState.classList.toggle('hidden', hasRows);
      el.statsRowsList.innerHTML = st.rows.map((r) => {
        const expStr = r.expectedPct.toFixed(1).replace(/\.0$/, '') + '%';
        const actStr = r.actualPct.toFixed(1).replace(/\.0$/, '') + '%';
        const sign = r.deltaPct > 0.05 ? '+' : '';
        const highDelta = st.totalSpins >= 10 && Math.abs(r.deltaPct) > 8;
        const deltaStr = st.totalSpins > 0 ? `${sign}${r.deltaPct.toFixed(1)}%` : '—';
        return `<div class="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/90 space-y-1.5">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-bold text-slate-100 truncate">${escapeHtml(r.text)} <span class="text-[10px] text-slate-500 font-semibold">×${r.weight}</span></span>
            <span class="text-[11px] font-bold tabular-nums shrink-0 ${highDelta ? 'text-amber-300' : 'text-emerald-300'}">${r.hits} (${actStr}) <span class="text-slate-500">/ ${expStr}</span></span>
          </div>
          <div class="ruleta-stat-track" title="Esperada: ${expStr}">
            <div class="ruleta-stat-bar-exp" style="width:${Math.max(1, Math.min(100, r.expectedPct)).toFixed(1)}%"></div>
          </div>
          <div class="ruleta-stat-track" title="Real: ${actStr} (${deltaStr})">
            <div class="ruleta-stat-bar-real${highDelta ? ' is-high' : ''}" style="width:${st.totalSpins > 0 ? Math.max(1, Math.min(100, r.actualPct)).toFixed(1) : '0'}%"></div>
          </div>
        </div>`;
      }).join('');
    }
  }

  function updateCustomAudioDotUI() {
    if (!el.customAudioDot || !AUDIO.getCustomAudioInfo) return;
    const info = AUDIO.getCustomAudioInfo();
    el.customAudioDot.classList.toggle('hidden', info.count === 0);
  }

  function syncAudioEngineFromBank() {
    state.audioBankState = STORAGE.normalizeAudioBankState(state.audioBankState);
    STORAGE.saveCustomAudio(state.audioBankState);
    if (AUDIO.loadCustomAudioMap) {
      AUDIO.loadCustomAudioMap(STORAGE.resolveAssignedAudioMap(state.audioBankState));
    }
    updateCustomAudioDotUI();
    if (el.customAudioModal && !el.customAudioModal.classList.contains('hidden')) {
      renderCustomAudioModal();
    }
  }

  function addSoundToBank(name, dataUrl, assignSlot) {
    const clean = STORAGE.sanitizeAudioDataUrl(dataUrl);
    if (!clean) return { ok: false, reason: 'invalid' };
    state.audioBankState = STORAGE.normalizeAudioBankState(state.audioBankState);
    if (state.audioBankState.bank.length >= (STORAGE.MAX_AUDIO_BANK_ITEMS || 16)) {
      return { ok: false, reason: 'limit' };
    }
    const item = {
      id: 'snd_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      name: String(name || 'Audio personalizado').trim().slice(0, 48) || 'Audio personalizado',
      dataUrl: clean,
      createdAt: Date.now(),
    };
    state.audioBankState.bank.unshift(item);
    if (assignSlot && ['tick', 'win', 'complete'].includes(assignSlot)) {
      state.audioBankState.assigned[assignSlot] = item.id;
    }
    syncAudioEngineFromBank();
    return { ok: true, item };
  }

  function assignBankSound(slot, soundId) {
    if (!['tick', 'win', 'complete'].includes(slot)) return false;
    state.audioBankState = STORAGE.normalizeAudioBankState(state.audioBankState);
    if (!soundId) {
      state.audioBankState.assigned[slot] = null;
    } else if (state.audioBankState.bank.some((b) => b.id === soundId)) {
      state.audioBankState.assigned[slot] = soundId;
    } else {
      return false;
    }
    syncAudioEngineFromBank();
    return true;
  }

  function deleteBankSound(soundId) {
    state.audioBankState = STORAGE.normalizeAudioBankState(state.audioBankState);
    const idx = state.audioBankState.bank.findIndex((b) => b.id === soundId);
    if (idx === -1) return false;
    state.audioBankState.bank.splice(idx, 1);
    ['tick', 'win', 'complete'].forEach((s) => {
      if (state.audioBankState.assigned[s] === soundId) {
        state.audioBankState.assigned[s] = null;
      }
    });
    syncAudioEngineFromBank();
    return true;
  }

  function setCustomAudioSlot(slot, name, dataUrl) {
    if (!['tick', 'win', 'complete'].includes(slot)) return false;
    return addSoundToBank(name, dataUrl, slot).ok;
  }

  function clearCustomAudioSlot(slot) {
    return assignBankSound(slot, null);
  }

  function clearAllCustomAudio() {
    state.audioBankState = STORAGE.normalizeAudioBankState(state.audioBankState);
    state.audioBankState.assigned = { tick: null, win: null, complete: null };
    syncAudioEngineFromBank();
    showToast('Todos los eventos usan ahora el sintetizador (tu banco sigue intacto).');
  }

  function renderCustomAudioModal() {
    const bankState = STORAGE.normalizeAudioBankState(state.audioBankState);
    const bank = bankState.bank;
    const assigned = bankState.assigned;

    if (el.customAudioSlotsList) {
      const meta = [
        { id: 'tick', title: 'Clic de pivote (tick)' },
        { id: 'win', title: 'Ganador de giro' },
        { id: 'complete', title: 'Fanfarria final' },
      ];
      el.customAudioSlotsList.innerHTML = meta.map((m) => {
        const curId = assigned[m.id] || '';
        const options = ['<option value="">Sintetizador predeterminado</option>']
          .concat(bank.map((b) => `<option value="${escapeHtml(b.id)}"${b.id === curId ? ' selected' : ''}>${escapeHtml(b.name)}</option>`))
          .join('');
        return `<div class="ruleta-audio-slot">
          <div class="min-w-[140px] flex-1">
            <p class="text-xs font-extrabold text-white mb-1">${escapeHtml(m.title)}</p>
            <select data-slot-select="${m.id}" class="w-full px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 outline-none text-[11px] font-semibold text-cyan-100 cursor-pointer">${options}</select>
          </div>
          <button type="button" data-audio-test="${m.id}" class="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-200 text-[11px] font-bold transition shrink-0">Probar</button>
        </div>`;
      }).join('');
    }

    if (el.audioBankCount) {
      el.audioBankCount.textContent = `${bank.length} / ${STORAGE.MAX_AUDIO_BANK_ITEMS || 16}`;
    }
    if (el.audioBankEmpty) {
      el.audioBankEmpty.classList.toggle('hidden', bank.length > 0);
    }
    if (el.customAudioBankList) {
      el.customAudioBankList.innerHTML = bank.map((b) => {
        const onTick = assigned.tick === b.id;
        const onWin = assigned.win === b.id;
        const onComp = assigned.complete === b.id;
        return `<div class="ruleta-bank-item">
          <span class="text-xs font-bold text-slate-100 truncate flex-1 min-w-[120px]">${escapeHtml(b.name)}</span>
          <div class="flex flex-wrap items-center gap-1 shrink-0">
            <button type="button" data-bank-assign="tick:${escapeHtml(b.id)}" class="ruleta-slot-chip${onTick ? ' is-on' : ''}">Clic</button>
            <button type="button" data-bank-assign="win:${escapeHtml(b.id)}" class="ruleta-slot-chip${onWin ? ' is-on' : ''}">Ganador</button>
            <button type="button" data-bank-assign="complete:${escapeHtml(b.id)}" class="ruleta-slot-chip${onComp ? ' is-on' : ''}">Final</button>
            <button type="button" data-bank-play="${escapeHtml(b.id)}" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-200 text-[10px] font-bold transition">Probar</button>
            <button type="button" data-bank-del="${escapeHtml(b.id)}" class="px-2 py-0.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 text-[10px] font-bold transition">Borrar</button>
          </div>
        </div>`;
      }).join('');
    }
  }

  // =========================================================================
  // 9D. SALAS EN VIVO SINCRONIZADAS PARA ESPECTADORES (v4.0)
  // =========================================================================

  function getLiveSpectatorUrl(code) {
    const clean = STORAGE.sanitizeRoomCode(code);
    if (!clean) return '';
    try {
      const base = new URL('./live.html', window.location.href);
      base.searchParams.set('room', clean);
      return base.toString();
    } catch (_) {
      return `./live.html?room=${encodeURIComponent(clean)}`;
    }
  }

  function updateLiveHostIndicator() {
    if (el.liveHostDot) {
      el.liveHostDot.classList.toggle('hidden', !state.liveRoom.active);
    }
  }

  async function pushLiveRoomToCloud(code, payload) {
    if (!isAdminMode() || !window.RDEV_CLOUD || !window.RDEV_CLOUD.isConfigured() || typeof fetch !== 'function') {
      return { ok: false, skipped: true };
    }
    if (state.liveRoom.cloudInFlight) {
      state.liveRoom.pendingCloudPayload = { code, payload };
      return { ok: true, queued: true };
    }
    state.liveRoom.cloudInFlight = true;
    const reqStartMs = Date.now();
    try {
      const res = await fetch(window.RDEV_CLOUD.CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'room_save',
          roomCode: code,
          user: window.RDEV_CLOUD.getAdminUser(),
          password: window.RDEV_CLOUD.getSavedPassword(),
          data: payload,
        }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      if (json && json.ok) {
        state.liveRoom.lastSaveMs = Math.max(200, Math.min(2500, Date.now() - reqStartMs));
        state.liveRoom.lastSyncAt = Date.now();
        state.liveRoom.lastError = '';
        if (el.liveRoomSyncNote) el.liveRoomSyncNote.textContent = 'Sincronizado en Google Sheets · ' + getTimeStr();
        return { ok: true };
      }
      state.liveRoom.lastError = (json && json.error) || 'Error al sincronizar';
      if (el.liveRoomSyncNote) el.liveRoomSyncNote.textContent = state.liveRoom.lastError;
      return { ok: false, error: state.liveRoom.lastError };
    } catch (err) {
      state.liveRoom.lastError = String((err && err.message) || err);
      if (el.liveRoomSyncNote) el.liveRoomSyncNote.textContent = 'Solo local (error de red)';
      return { ok: false, error: state.liveRoom.lastError };
    } finally {
      state.liveRoom.cloudInFlight = false;
      const next = state.liveRoom.pendingCloudPayload;
      if (next && state.liveRoom.active) {
        state.liveRoom.pendingCloudPayload = null;
        pushLiveRoomToCloud(next.code, next.payload);
      }
    }
  }

  function broadcastLiveRoom(spinEvent, immediate = false) {
    if (!state.liveRoom.active || !state.liveRoom.code) return false;
    const code = state.liveRoom.code;
    const evToSend = spinEvent === undefined
      ? (state.isSpinning ? state.liveRoom.activeSpinEvent : null)
      : spinEvent;
    const payload = STORAGE.buildLiveRoomPayload(state, code, evToSend);
    STORAGE.saveLocalLiveRoom(code, payload);
    if (state.liveRoom.channel) {
      try { state.liveRoom.channel.postMessage(payload); } catch (_) {}
    }
    if (isAdminMode()) {
      if (state.liveRoom.pushTimer) {
        clearTimeout(state.liveRoom.pushTimer);
        state.liveRoom.pushTimer = null;
      }
      if (immediate) {
        pushLiveRoomToCloud(code, payload);
      } else {
        state.liveRoom.pushTimer = setTimeout(() => {
          state.liveRoom.pushTimer = null;
          if (state.liveRoom.active && state.liveRoom.code === code) {
            const latestEv = state.isSpinning ? state.liveRoom.activeSpinEvent : null;
            pushLiveRoomToCloud(code, STORAGE.buildLiveRoomPayload(state, code, latestEv));
          }
        }, 250);
      }
    } else if (el.liveRoomSyncNote) {
      el.liveRoomSyncNote.textContent = 'Sincronizado local · ' + getTimeStr();
    }
    return true;
  }

  function startLiveRoom(rawCode) {
    const code = STORAGE.sanitizeRoomCode(rawCode || state.liveRoom.code || STORAGE.generateRoomCode());
    if (!code) return { ok: false, reason: 'invalid' };
    if (state.liveRoom.channel) {
      try { state.liveRoom.channel.close(); } catch (_) {}
      state.liveRoom.channel = null;
    }
    state.liveRoom.code = code;
    state.liveRoom.active = true;
    state.liveRoom.lastError = '';
    if (typeof BroadcastChannel === 'function') {
      try {
        state.liveRoom.channel = new BroadcastChannel('rdev_ruleta_live_' + code);
        state.liveRoom.channel.onmessage = (ev) => {
          if (ev && ev.data && ev.data.type === 'ruleta_live_hello' && state.liveRoom.active) {
            const snap = STORAGE.buildLiveRoomPayload(
              state,
              state.liveRoom.code,
              state.isSpinning ? state.liveRoom.activeSpinEvent : null
            );
            try { state.liveRoom.channel.postMessage(snap); } catch (_) {}
          }
        };
      } catch (_) {}
    }
    updateLiveHostIndicator();
    broadcastLiveRoom(null, true);
    renderLiveRoomModal();
    return { ok: true, code, url: getLiveSpectatorUrl(code) };
  }

  function setLiveNotice(noticeObj, immediate = false) {
    state.liveRoom.notice = noticeObj
      ? Object.assign(
          {
            id: 'ntc_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            createdAt: Date.now(),
          },
          noticeObj
        )
      : null;
    if (state.liveRoom.active) {
      broadcastLiveRoom(undefined, immediate);
    }
  }

  function stopLiveRoom() {
    if (state.liveRoom.pendingSpinTimer) {
      clearTimeout(state.liveRoom.pendingSpinTimer);
      state.liveRoom.pendingSpinTimer = null;
      state.liveRoom.syncWaitingUntil = 0;
      if (state.isSpinning) {
        AUDIO.playLaunch();
        state.spinStartTime = performance.now();
        state.lastFrameTime = state.spinStartTime;
        updateUI();
        requestAnimationFrame(animateSpin);
      }
    }
    if (state.liveRoom.pushTimer) {
      clearTimeout(state.liveRoom.pushTimer);
      state.liveRoom.pushTimer = null;
    }
    if (state.liveRoom.channel) {
      try { state.liveRoom.channel.close(); } catch (_) {}
      state.liveRoom.channel = null;
    }
    state.liveRoom.active = false;
    state.liveRoom.activeSpinEvent = null;
    state.liveRoom.pendingCloudPayload = null;
    state.liveRoom.notice = null;
    updateLiveHostIndicator();
    renderLiveRoomModal();
    return true;
  }

  function renderLiveRoomModal() {
    const active = state.liveRoom.active;
    const code = state.liveRoom.code || (el.liveRoomCodeInput && el.liveRoomCodeInput.value) || '';
    if (el.liveRoomCodeInput && code && el.liveRoomCodeInput.value !== code) {
      el.liveRoomCodeInput.value = code;
    }
    if (el.liveRoomStatusPill) {
      if (active) {
        el.liveRoomStatusPill.innerHTML = `<span class="ruleta-live-dot animate-pulse"></span><span>EN VIVO · Sala ${escapeHtml(state.liveRoom.code)}</span>`;
        el.liveRoomStatusPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/45 text-rose-200 text-[11px] font-extrabold';
      } else {
        el.liveRoomStatusPill.textContent = 'Transmisión inactiva';
        el.liveRoomStatusPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-extrabold';
      }
    }
    if (el.liveRoomToggleBtn) {
      el.liveRoomToggleBtn.textContent = active ? 'Detener transmisión' : 'Iniciar sala en vivo';
      el.liveRoomToggleBtn.className = active
        ? 'w-full py-2.5 px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-100 text-xs sm:text-sm font-black transition active:scale-[0.98]'
        : 'w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 text-xs sm:text-sm font-black transition active:scale-[0.98]';
    }
    if (el.liveRoomShareBox) {
      const showShare = Boolean(active && state.liveRoom.code);
      el.liveRoomShareBox.classList.toggle('hidden', !showShare);
      if (showShare) {
        const url = getLiveSpectatorUrl(state.liveRoom.code);
        if (el.liveRoomUrlInput) el.liveRoomUrlInput.value = url;
        if (el.liveRoomOpenLink) el.liveRoomOpenLink.setAttribute('href', url);
      }
    }
    if (el.liveRoomAuthHint) {
      el.liveRoomAuthHint.classList.toggle('hidden', isAdminMode());
    }
  }

  function openLiveRoomModal() {
    if (!el.liveRoomModal) return;
    if (!state.liveRoom.code) {
      state.liveRoom.code = STORAGE.generateRoomCode();
    }
    renderLiveRoomModal();
    el.liveRoomModal.classList.remove('hidden');
    el.liveRoomModal.classList.add('flex');
  }

  function closeLiveRoomModal() {
    if (!el.liveRoomModal) return;
    el.liveRoomModal.classList.add('hidden');
    el.liveRoomModal.classList.remove('flex');
  }

  function openCustomAudioModal() {
    if (!el.customAudioModal) return;
    renderCustomAudioModal();
    el.customAudioModal.classList.remove('hidden');
    el.customAudioModal.classList.add('flex');
  }

  function closeCustomAudioModal() {
    if (!el.customAudioModal) return;
    el.customAudioModal.classList.add('hidden');
    el.customAudioModal.classList.remove('flex');
  }

  function setWheelCount(count) {
    if (state.isSpinning || state.isCelebrating) return;
    const clamped = Math.max(1, Math.min(MAX_WHEELS, count));
    if (state.wheelCount === clamped) return;

    state.wheelCount = clamped;
    state.gameFinished = false;
    state.hasConfirmedStart = false;
    if (state.editingWheelIdx >= clamped) {
      state.editingWheelIdx = clamped - 1;
    }
    if (state.groupByIdx >= clamped) {
      state.groupByIdx = 0;
    }

    saveState();
    renderEditor();
    renderResults();
    updateUI();
    WHEEL.scheduleResize();
  }

  // =========================================================================
  // 9B. TEMAS VISUALES Y PALETA PERSONALIZADA (v3.3)
  // =========================================================================

  function applyVisualThemeUI() {
    const themeId = STORAGE.VALID_VISUAL_THEMES.includes(state.visualTheme) ? state.visualTheme : 'studio';
    state.visualTheme = themeId;
    if (document.body) {
      document.body.dataset.theme = themeId;
      document.body.dataset.material = STORAGE.VALID_WHEEL_MATERIALS.includes(state.wheelMaterial)
        ? state.wheelMaterial
        : 'classic';
    }
    const themeObj = WHEEL.getActiveTheme ? WHEEL.getActiveTheme() : null;
    if (el.wheelGlow && themeObj && themeObj.glowColor) {
      el.wheelGlow.style.background = `radial-gradient(circle, ${themeObj.glowColor} 0%, transparent 72%)`;
    }
    if (el.themeActiveSummary && themeObj) {
      const matObj = WHEEL.getActiveMaterial ? WHEEL.getActiveMaterial() : null;
      const matNote = matObj ? ` · Material: ${matObj.name}` : '';
      const palNote = state.customPalette && state.customPalette.enabled
        ? ` · Paleta (${state.customPalette.colors.length})`
        : '';
      el.themeActiveSummary.textContent = `Tema: ${themeObj.name}${matNote}${palNote}`;
    }
    if (el.themeModal && !el.themeModal.classList.contains('hidden')) {
      renderThemeModal();
    }
    WHEEL.drawWheel();
    renderEditor();
  }

  function setWheelMaterial(materialId) {
    if (!STORAGE.VALID_WHEEL_MATERIALS.includes(materialId)) return false;
    state.wheelMaterial = materialId;
    saveState();
    applyVisualThemeUI();
    AUDIO.playAdd();
    const mName = (WHEEL.WHEEL_MATERIALS && WHEEL.WHEEL_MATERIALS[materialId] && WHEEL.WHEEL_MATERIALS[materialId].name) || materialId;
    showToast(`Material aplicado: ${mName}`);
    return true;
  }

  function setVisualTheme(themeId) {
    if (!STORAGE.VALID_VISUAL_THEMES.includes(themeId)) return false;
    state.visualTheme = themeId;
    saveState();
    applyVisualThemeUI();
    AUDIO.playAdd();
    const tName = (WHEEL.VISUAL_THEMES && WHEEL.VISUAL_THEMES[themeId] && WHEEL.VISUAL_THEMES[themeId].name) || themeId;
    showToast(`Tema aplicado: ${tName}`);
    return true;
  }

  function setCustomPaletteEnabled(enabled) {
    state.customPalette = STORAGE.normalizeCustomPalette({
      enabled: Boolean(enabled),
      colors: state.customPalette ? state.customPalette.colors : STORAGE.DEFAULT_CUSTOM_PALETTE_COLORS,
    });
    saveState();
    applyVisualThemeUI();
    return true;
  }

  function updateCustomColor(idx, hex) {
    if (!state.customPalette || idx < 0 || idx >= state.customPalette.colors.length) return false;
    state.customPalette.colors[idx] = STORAGE.sanitizeHexColor(hex, state.customPalette.colors[idx]);
    saveState();
    applyVisualThemeUI();
    return true;
  }

  function addCustomColor() {
    if (!state.customPalette || state.customPalette.colors.length >= STORAGE.MAX_CUSTOM_COLORS) return false;
    const pool = ['#22d3ee', '#f472b6', '#fbbf24', '#34d399', '#a78bfa', '#fb7185', '#38bdf8', '#facc15'];
    const nextColor = pool[state.customPalette.colors.length % pool.length];
    state.customPalette.colors.push(nextColor);
    state.customPalette.enabled = true;
    saveState();
    applyVisualThemeUI();
    AUDIO.playAdd();
    return true;
  }

  function removeCustomColor(idx) {
    if (!state.customPalette || state.customPalette.colors.length <= STORAGE.MIN_CUSTOM_COLORS) return false;
    if (idx < 0 || idx >= state.customPalette.colors.length) return false;
    state.customPalette.colors.splice(idx, 1);
    saveState();
    applyVisualThemeUI();
    AUDIO.playRemove();
    return true;
  }

  function shuffleCustomPalette() {
    if (!state.customPalette || state.customPalette.colors.length < 2) return false;
    const arr = state.customPalette.colors;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(WHEEL.secureRandom() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    state.customPalette.enabled = true;
    saveState();
    applyVisualThemeUI();
    AUDIO.playShuffle();
    return true;
  }

  function resetCustomPalette() {
    state.customPalette = {
      enabled: false,
      colors: STORAGE.DEFAULT_CUSTOM_PALETTE_COLORS.slice(),
    };
    saveState();
    applyVisualThemeUI();
    AUDIO.playRemove();
    showToast('Paleta restablecida al tema activo.');
    return true;
  }

  function applyCuratedPalette(colors, label) {
    state.customPalette = STORAGE.normalizeCustomPalette({
      enabled: true,
      colors,
    });
    saveState();
    applyVisualThemeUI();
    AUDIO.playAdd();
    if (label) showToast(`Paleta aplicada: ${label}`);
    return true;
  }

  function saveCurrentCustomPalette(rawName) {
    const name = String(rawName || '').trim().slice(0, 28);
    if (!name) {
      showToast('Escribe un nombre para tu paleta.');
      return false;
    }
    if (!Array.isArray(state.savedPalettes)) state.savedPalettes = [];
    const existingIdx = state.savedPalettes.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
    const entry = {
      id: existingIdx !== -1 ? state.savedPalettes[existingIdx].id : ('pal_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
      name,
      colors: state.customPalette.colors.slice(0, STORAGE.MAX_CUSTOM_COLORS),
    };
    if (existingIdx !== -1) state.savedPalettes.splice(existingIdx, 1);
    state.savedPalettes.unshift(entry);
    if (state.savedPalettes.length > STORAGE.MAX_SAVED_PALETTES) {
      state.savedPalettes.length = STORAGE.MAX_SAVED_PALETTES;
    }
    state.customPalette.enabled = true;
    if (el.paletteNameInput) el.paletteNameInput.value = '';
    saveState();
    applyVisualThemeUI();
    AUDIO.playAdd();
    showToast(existingIdx !== -1 ? `Paleta "${name}" actualizada.` : `Paleta "${name}" guardada.`);
    return true;
  }

  function applySavedPalette(id) {
    const found = (state.savedPalettes || []).find((p) => p.id === id);
    if (!found) return false;
    return applyCuratedPalette(found.colors, found.name);
  }

  function deleteSavedPalette(id) {
    if (!Array.isArray(state.savedPalettes)) return false;
    const idx = state.savedPalettes.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    const [removed] = state.savedPalettes.splice(idx, 1);
    saveState();
    renderThemeModal();
    AUDIO.playRemove();
    showToast(`Paleta "${removed.name}" eliminada.`);
    return true;
  }

  function renderThemeModal() {
    if (el.themeCardsGrid && WHEEL.VISUAL_THEMES) {
      const checkSvg = '<svg class="w-4 h-4 text-cyan-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      el.themeCardsGrid.innerHTML = STORAGE.VALID_VISUAL_THEMES.map((id) => {
        const t = WHEEL.VISUAL_THEMES[id];
        if (!t) return '';
        const active = state.visualTheme === id;
        const swatches = (t.preview || []).map((hex) =>
          `<span class="h-3.5 flex-1 first:rounded-l-md last:rounded-r-md" style="background:${escapeHtml(hex)}"></span>`
        ).join('');
        return `<button type="button" data-theme-pick="${escapeHtml(id)}" class="ruleta-theme-card${active ? ' is-active' : ''}" aria-pressed="${active}">
          <div class="w-full flex overflow-hidden rounded-md border border-white/10">${swatches}</div>
          <div class="w-full flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold text-white truncate">${escapeHtml(t.name)}</span>
            ${active ? checkSvg : ''}
          </div>
          <span class="text-[10px] text-slate-400 leading-snug">${escapeHtml(t.desc)}</span>
        </button>`;
      }).join('');
    }

    if (el.materialCardsGrid && WHEEL.WHEEL_MATERIALS) {
      const checkSvg = '<svg class="w-3.5 h-3.5 text-amber-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      el.materialCardsGrid.innerHTML = STORAGE.VALID_WHEEL_MATERIALS.map((id) => {
        const m = WHEEL.WHEEL_MATERIALS[id];
        if (!m) return '';
        const active = state.wheelMaterial === id;
        return `<button type="button" data-material-pick="${escapeHtml(id)}" class="ruleta-material-card${active ? ' is-active' : ''}" aria-pressed="${active}">
          <span class="ruleta-mat-swatch mat-${escapeHtml(id)}"></span>
          <div class="w-full flex items-center justify-between gap-1">
            <span class="text-[11px] font-extrabold text-white truncate">${escapeHtml(m.name)}</span>
            ${active ? checkSvg : ''}
          </div>
          <span class="text-[9.5px] text-slate-400 leading-tight">${escapeHtml(m.desc)}</span>
        </button>`;
      }).join('');
    }

    if (el.customPaletteToggle) {
      el.customPaletteToggle.checked = Boolean(state.customPalette && state.customPalette.enabled);
    }

    if (el.customPaletteSwatches && state.customPalette) {
      const canRemove = state.customPalette.colors.length > STORAGE.MIN_CUSTOM_COLORS;
      const xSvg = '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      el.customPaletteSwatches.innerHTML = state.customPalette.colors.map((hex, i) => `
        <div class="ruleta-swatch-chip">
          <input type="color" data-swatch-idx="${i}" value="${escapeHtml(hex)}" aria-label="Color ${i + 1}" />
          <span class="text-[11px] font-bold text-slate-200 font-mono uppercase flex-1">${escapeHtml(hex)}</span>
          ${canRemove ? `<button type="button" data-swatch-rm="${i}" class="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition" aria-label="Quitar color ${i + 1}">${xSvg}</button>` : ''}
        </div>
      `).join('');
    }

    if (el.customPaletteAddBtn && state.customPalette) {
      el.customPaletteAddBtn.disabled = state.customPalette.colors.length >= STORAGE.MAX_CUSTOM_COLORS;
    }

    if (el.curatedPalettesRow && Array.isArray(WHEEL.CURATED_CUSTOM_PALETTES)) {
      el.curatedPalettesRow.innerHTML = WHEEL.CURATED_CUSTOM_PALETTES.map((p) => {
        const dots = p.colors.slice(0, 4).map((hex) =>
          `<span class="w-2.5 h-2.5 rounded-full border border-black/30" style="background:${escapeHtml(hex)}"></span>`
        ).join('');
        return `<button type="button" data-curated-pal="${escapeHtml(p.id)}" class="ruleta-pal-pill">
          <span class="inline-flex items-center -space-x-1">${dots}</span>
          <span>${escapeHtml(p.name)}</span>
        </button>`;
      }).join('');
    }

    if (el.savedPalettesList && el.savedPalettesEmpty) {
      const list = Array.isArray(state.savedPalettes) ? state.savedPalettes : [];
      el.savedPalettesEmpty.classList.toggle('hidden', list.length > 0);
      el.savedPalettesList.innerHTML = list.map((p) => {
        const dots = p.colors.slice(0, 6).map((hex) =>
          `<span class="w-3 h-3 rounded-full border border-black/30" style="background:${escapeHtml(hex)}"></span>`
        ).join('');
        return `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800/80">
          <div class="flex items-center gap-2 min-w-0">
            <span class="inline-flex items-center -space-x-1 shrink-0">${dots}</span>
            <span class="text-xs font-bold text-slate-200 truncate">${escapeHtml(p.name)}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-pal-apply="${escapeHtml(p.id)}" class="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-200 text-[11px] font-bold transition">Aplicar</button>
            <button type="button" data-pal-del="${escapeHtml(p.id)}" class="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition" aria-label="Eliminar paleta ${escapeHtml(p.name)}">${TRASH_SVG}</button>
          </div>
        </div>`;
      }).join('');
    }

    if (el.themeActiveSummary && WHEEL.getActiveTheme) {
      const themeObj = WHEEL.getActiveTheme();
      const matObj = WHEEL.getActiveMaterial ? WHEEL.getActiveMaterial() : null;
      const matNote = matObj ? ` · Material: ${matObj.name}` : '';
      const palNote = state.customPalette && state.customPalette.enabled
        ? ` · Paleta (${state.customPalette.colors.length})`
        : '';
      el.themeActiveSummary.textContent = `Tema: ${themeObj.name}${matNote}${palNote}`;
    }
  }

  function openThemeModal() {
    if (!el.themeModal) return;
    renderThemeModal();
    el.themeModal.classList.remove('hidden');
    el.themeModal.classList.add('flex');
  }

  function closeThemeModal() {
    if (!el.themeModal) return;
    el.themeModal.classList.add('hidden');
    el.themeModal.classList.remove('flex');
  }

  function mergeCloudPalettes(cloudPalettes) {
    if (!Array.isArray(cloudPalettes) || !cloudPalettes.length) return 0;
    const valid = STORAGE.normalizeSavedPalettes(cloudPalettes);
    if (!valid.length) return 0;
    const seen = new Set();
    const merged = [];
    valid.forEach((p) => { seen.add(p.id); merged.push(p); });
    (state.savedPalettes || []).forEach((p) => {
      if (!seen.has(p.id) && merged.length < STORAGE.MAX_SAVED_PALETTES) {
        seen.add(p.id);
        merged.push(p);
      }
    });
    state.savedPalettes = merged;
    STORAGE.saveState(state);
    return valid.length;
  }

  // =========================================================================
  // 9C. NUBE RDEV (GOOGLE SHEETS · HOJA 'Ruleta')
  // =========================================================================

  function updateAdminUI() {
    if (el.ruletaCloudBox) {
      el.ruletaCloudBox.classList.toggle('hidden', !isAdminMode());
    }
  }

  function triggerRuletaAutoSave() {
    if (!isAdminMode() || !window.RDEV_CLOUD || typeof window.RDEV_CLOUD.scheduleAutoSave !== 'function') return;
    window.RDEV_CLOUD.scheduleAutoSave(
      'ruleta',
      () => ({
        presets: state.presets,
        savedPalettes: state.savedPalettes,
        activeConfig: STORAGE.buildConfigSnapshot(state, state.appTitle),
      }),
      {
        onStart: () => setCloudStatus('syncing', '☁️ Auto-Sync...'),
        onSuccess: () => setCloudStatus('online', '☁️ Auto-Sync ✓'),
        onError: () => setCloudStatus('warn', '⚠️ Error de Sync'),
      },
      2200
    );
  }

  function setCloudStatus(kind, text) {
    if (!el.ruletaCloudStatus) return;
    const styles = {
      online: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300',
      syncing: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200',
      warn: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200',
      local: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300',
    };
    el.ruletaCloudStatus.className = styles[kind] || styles.local;
    el.ruletaCloudStatus.textContent = text;
  }

  function mergeCloudPresets(cloudPresets) {
    if (!Array.isArray(cloudPresets)) return 0;
    const validCloud = cloudPresets.filter((p) => p && typeof p.id === 'string' && typeof p.presetName === 'string');
    if (!validCloud.length) return 0;

    const merged = [];
    const seenIds = new Set();
    const seenNames = new Set();

    validCloud.forEach((p) => {
      const keyName = p.presetName.trim().toLowerCase();
      seenIds.add(p.id);
      seenNames.add(keyName);
      merged.push(p);
    });

    state.presets.forEach((p) => {
      const keyName = p.presetName.trim().toLowerCase();
      if (!seenIds.has(p.id) && !seenNames.has(keyName)) {
        merged.push(p);
      }
    });

    state.presets = merged.slice(0, 40);
    STORAGE.savePresets(state.presets);
    return validCloud.length;
  }

  async function syncRuletaFromCloud(manual = false, allowApplyActive = false) {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) {
      setCloudStatus('local', '💾 Solo local');
      return;
    }

    setCloudStatus('syncing', '🔄 Sincronizando...');
    if (el.ruletaCloudLoadBtn && manual) el.ruletaCloudLoadBtn.disabled = true;

    try {
      const resp = await cloud.fetchApp('ruleta');
      if (resp && resp.legacyBackend) {
        setCloudStatus('warn', '⚠️ Actualiza Code.gs');
        if (manual) showToast(resp.error);
        return;
      }

      if (resp && resp.ok) {
        if (resp.empty || !resp.data) {
          setCloudStatus('online', '☁️ Hoja Ruleta vacía');
          if (manual) showToast('La hoja "Ruleta" en Sheets aún no tiene datos guardados.');
          return;
        }

        const mergedCount = mergeCloudPresets(resp.data.presets);
        mergeCloudPalettes(resp.data.savedPalettes);
        renderPresetsList();

        const localTotalItems = getActiveWheels().reduce((acc, w) => acc + w.items.length + w.removed.length, 0);
        if (resp.data.activeConfig && (manual || (allowApplyActive && localTotalItems === 0))) {
          applyConfigSnapshot(resp.data.activeConfig, '☁️ Ruleta cargada desde Google Sheets ✓');
        } else if (manual) {
          showToast(`☁️ Sincronizado: ${mergedCount} guardada(s) desde Sheets.`);
        }

        setCloudStatus('online', `☁️ En línea · ${state.presets.length} guard.`);
      } else {
        setCloudStatus('warn', '⚠️ Sin respuesta');
        if (manual) showToast((resp && resp.error) || 'No se pudo leer la hoja Ruleta.');
      }
    } catch (err) {
      console.warn('Error sincronizando Ruleta con Sheets:', err);
      setCloudStatus('local', '💾 Copia local');
      if (manual) showToast('Error de conexión con Google Sheets.');
    } finally {
      if (el.ruletaCloudLoadBtn) el.ruletaCloudLoadBtn.disabled = false;
    }
  }

  async function saveRuletaToCloud() {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) {
      showToast('Nube RDev no configurada.');
      return;
    }

    if (!isAdminMode()) {
      if (typeof cloud.openAuthModal === 'function') {
        cloud.openAuthModal((isAdmin) => {
          updateAdminUI();
          if (isAdmin) saveRuletaToCloud();
        });
      }
      return;
    }

    setCloudStatus('syncing', '☁️ Guardando...');
    if (el.ruletaCloudSaveBtn) el.ruletaCloudSaveBtn.disabled = true;

    try {
      const payload = {
        presets: state.presets,
        savedPalettes: state.savedPalettes,
        activeConfig: STORAGE.buildConfigSnapshot(state, state.appTitle),
      };
      const resp = await cloud.saveApp('ruleta', payload);

      if (resp && resp.legacyBackend) {
        setCloudStatus('warn', '⚠️ Actualiza Code.gs');
        showToast(resp.error);
        return;
      }

      if (resp && resp.ok) {
        setCloudStatus('online', '☁️ Guardado en Sheets ✓');
        AUDIO.playAdd();
        showToast('☁️ Guardado en la hoja "Ruleta" de Google Sheets.');
      } else {
        setCloudStatus('warn', '⚠️ Error al guardar');
        showToast('❌ ' + ((resp && resp.error) || 'No se pudo guardar en Sheets.'));
      }
    } catch (err) {
      console.warn('Error guardando Ruleta en Sheets:', err);
      setCloudStatus('warn', '⚠️ Error de red');
      showToast('❌ Error de conexión con Google Sheets.');
    } finally {
      if (el.ruletaCloudSaveBtn) el.ruletaCloudSaveBtn.disabled = false;
    }
  }

  // =========================================================================
  // 10. EVENTOS E INTERACCIÓN
  // =========================================================================

  function bindEvents() {
    document.addEventListener('pointerdown', () => AUDIO.unlock(), { once: true });

    // Título editable
    el.appTitle.addEventListener('blur', () => {
      const clean = el.appTitle.textContent.trim().slice(0, 48) || 'Ruleta Universal';
      state.appTitle = clean;
      el.appTitle.textContent = clean;
      saveState();
    });
    el.appTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.appTitle.blur();
      }
    });

    // Selector dinámico 1..8 ruletas (stepper + menú desplegable personalizado)
    if (el.wheelCountTrigger) {
      el.wheelCountTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        if (el.wheelCountMenu) {
          setWheelCountMenuOpen(el.wheelCountMenu.classList.contains('hidden'));
        }
      });
    }
    if (el.wheelCountMenu) {
      el.wheelCountMenu.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-wc-opt]');
        if (!opt) return;
        const val = parseInt(opt.getAttribute('data-wc-opt'), 10);
        setWheelCountMenuOpen(false);
        setWheelCount(val);
      });
    }
    document.addEventListener('click', (e) => {
      if (el.wheelCountMenu && !el.wheelCountMenu.classList.contains('hidden')) {
        if (!e.target.closest || !e.target.closest('#wheel-count-selector')) {
          setWheelCountMenuOpen(false);
        }
      }
    });
    if (el.wheelCountDec) {
      el.wheelCountDec.addEventListener('click', () => setWheelCount(state.wheelCount - 1));
    }
    if (el.wheelCountInc) {
      el.wheelCountInc.addEventListener('click', () => setWheelCount(state.wheelCount + 1));
    }
    if (el.combineAllWheelsToggle) {
      el.combineAllWheelsToggle.addEventListener('change', (e) => setCombineAllWheels(e.target.checked));
    }

    // Selector de velocidad
    el.speedSelect.addEventListener('change', (e) => {
      if (STORAGE.VALID_SPEEDS.includes(e.target.value)) {
        state.spinSpeed = e.target.value;
        saveState();
        const names = { fast: '⚡ Giro rápido (~2s)', normal: '🎡 Giro normal (~4.7s)', suspense: '🥁 Giro de suspenso (~7.8s)' };
        showToast(names[state.spinSpeed] || 'Velocidad actualizada');
      }
    });

    // Link compartible, Temas y Modo Presentación
    if (el.openThemeBtn) el.openThemeBtn.addEventListener('click', openThemeModal);
    if (el.themeCloseX) el.themeCloseX.addEventListener('click', closeThemeModal);
    if (el.themeDoneBtn) el.themeDoneBtn.addEventListener('click', closeThemeModal);
    if (el.themeCardsGrid) {
      el.themeCardsGrid.addEventListener('click', (e) => {
        const card = e.target.closest('[data-theme-pick]');
        if (!card) return;
        setVisualTheme(card.getAttribute('data-theme-pick'));
      });
    }
    if (el.materialCardsGrid) {
      el.materialCardsGrid.addEventListener('click', (e) => {
        const card = e.target.closest('[data-material-pick]');
        if (!card) return;
        setWheelMaterial(card.getAttribute('data-material-pick'));
      });
    }
    if (el.materialCardsGrid && WHEEL.WHEEL_MATERIALS) {
      const checkSvg = '<svg class="w-3.5 h-3.5 text-amber-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      el.materialCardsGrid.innerHTML = STORAGE.VALID_WHEEL_MATERIALS.map((id) => {
        const m = WHEEL.WHEEL_MATERIALS[id];
        if (!m) return '';
        const active = state.wheelMaterial === id;
        return `<button type="button" data-material-pick="${escapeHtml(id)}" class="ruleta-material-card${active ? ' is-active' : ''}" aria-pressed="${active}">
          <span class="ruleta-mat-swatch mat-${escapeHtml(id)}"></span>
          <div class="w-full flex items-center justify-between gap-1">
            <span class="text-[11px] font-extrabold text-white truncate">${escapeHtml(m.name)}</span>
            ${active ? checkSvg : ''}
          </div>
          <span class="text-[9.5px] text-slate-400 leading-tight">${escapeHtml(m.desc)}</span>
        </button>`;
      }).join('');
    }

    if (el.customPaletteToggle) {
      el.customPaletteToggle.addEventListener('change', (e) => {
        setCustomPaletteEnabled(e.target.checked);
      });
    }
    if (el.customPaletteSwatches) {
      el.customPaletteSwatches.addEventListener('input', (e) => {
        const inp = e.target.closest('[data-swatch-idx]');
        if (!inp) return;
        const idx = parseInt(inp.getAttribute('data-swatch-idx'), 10);
        if (state.customPalette && state.customPalette.colors[idx]) {
          state.customPalette.colors[idx] = STORAGE.sanitizeHexColor(inp.value, state.customPalette.colors[idx]);
          state.customPalette.enabled = true;
          const label = inp.parentElement && inp.parentElement.querySelector('span');
          if (label) label.textContent = state.customPalette.colors[idx];
          if (el.customPaletteToggle) el.customPaletteToggle.checked = true;
          WHEEL.drawWheel();
          renderEditor();
        }
      });
      el.customPaletteSwatches.addEventListener('change', (e) => {
        const inp = e.target.closest('[data-swatch-idx]');
        if (!inp) return;
        const idx = parseInt(inp.getAttribute('data-swatch-idx'), 10);
        updateCustomColor(idx, inp.value);
      });
      el.customPaletteSwatches.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-swatch-rm]');
        if (!rm) return;
        removeCustomColor(parseInt(rm.getAttribute('data-swatch-rm'), 10));
      });
    }
    if (el.customPaletteAddBtn) el.customPaletteAddBtn.addEventListener('click', addCustomColor);
    if (el.customPaletteShuffleBtn) el.customPaletteShuffleBtn.addEventListener('click', shuffleCustomPalette);
    if (el.customPaletteResetBtn) el.customPaletteResetBtn.addEventListener('click', resetCustomPalette);
    if (el.curatedPalettesRow) {
      el.curatedPalettesRow.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-curated-pal]');
        if (!btn || !Array.isArray(WHEEL.CURATED_CUSTOM_PALETTES)) return;
        const found = WHEEL.CURATED_CUSTOM_PALETTES.find((p) => p.id === btn.getAttribute('data-curated-pal'));
        if (found) applyCuratedPalette(found.colors, found.name);
      });
    }
    if (el.savePaletteForm) {
      el.savePaletteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        saveCurrentCustomPalette(el.paletteNameInput ? el.paletteNameInput.value : '');
      });
    }
    if (el.savedPalettesList) {
      el.savedPalettesList.addEventListener('click', (e) => {
        const ap = e.target.closest('[data-pal-apply]');
        if (ap) {
          applySavedPalette(ap.getAttribute('data-pal-apply'));
          return;
        }
        const dl = e.target.closest('[data-pal-del]');
        if (dl) {
          deleteSavedPalette(dl.getAttribute('data-pal-del'));
        }
      });
    }
    el.shareLinkBtn.addEventListener('click', copyDirectShareLink);
    el.presetShareLinkBtn.addEventListener('click', copyDirectShareLink);
    el.presentationBtn.addEventListener('click', () => togglePresentationMode());
    el.exitPresentationBtn.addEventListener('click', () => togglePresentationMode(false));

    // Audio móvil
    if (el.mobileAudioToggleBtn) {
      el.mobileAudioToggleBtn.addEventListener('click', () => {
        const isHidden = el.audioControlsBar.classList.contains('hidden');
        el.audioControlsBar.classList.toggle('hidden', !isHidden);
        el.audioControlsBar.classList.toggle('flex', isHidden);
        el.mobileAudioToggleBtn.setAttribute('aria-expanded', String(isHidden));
        if (el.mobileAudioChevron) {
          el.mobileAudioChevron.classList.toggle('rotate-180', isHidden);
        }
      });
    }

    // Ruletas Guardadas / JSON
    el.openPresetsBtn.addEventListener('click', openPresetsModal);
    el.presetsCloseX.addEventListener('click', closePresetsModal);
    el.savePresetForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveCurrentAsPreset(el.presetNameInput.value);
    });
    el.presetsList.addEventListener('click', (e) => {
      const loadBtn = e.target.closest('[data-load-preset]');
      if (loadBtn) {
        const id = loadBtn.getAttribute('data-load-preset');
        const found = state.presets.find((p) => p.id === id);
        if (found) {
          applyConfigSnapshot(found, `"${found.presetName}" cargada ✓`);
          closePresetsModal();
        }
        return;
      }
      const delBtn = e.target.closest('[data-del-preset]');
      if (delBtn) {
        deletePreset(delBtn.getAttribute('data-del-preset'));
      }
    });
    el.exportJsonBtn.addEventListener('click', exportCurrentToJSON);
    if (el.ruletaCloudSaveBtn) el.ruletaCloudSaveBtn.addEventListener('click', saveRuletaToCloud);
    if (el.ruletaCloudLoadBtn) el.ruletaCloudLoadBtn.addEventListener('click', () => syncRuletaFromCloud(true, true));
    el.importJsonBtn.addEventListener('click', () => {
      el.importJsonFile.value = '';
      el.importJsonFile.click();
    });
    el.importJsonFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importFromJSONFile(file);
    });

    // Modal Pre-Giro
    el.preSpinCloseX.addEventListener('click', closePreSpinModal);
    el.preSpinCancelBtn.addEventListener('click', closePreSpinModal);
    el.preSpinList.addEventListener('change', (e) => {
      const toggle = e.target.closest('[data-prespin-toggle]');
      if (!toggle) return;
      const wIdx = parseInt(toggle.getAttribute('data-prespin-toggle'), 10);
      if (state.wheels[wIdx]) {
        state.wheels[wIdx].autoRemove = toggle.checked;
        saveState();
        renderEditor();
        renderPreSpinModalList();
      }
    });
    el.preSpinConfirmBtn.addEventListener('click', () => {
      startSpin(state.pendingSpinTarget, true);
    });

    // Controles de Audio
    el.soundToggleBtn.addEventListener('click', () => {
      AUDIO.unlock();
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      saveState();
      if (state.soundEnabled) AUDIO.playAdd();
    });

    el.volumeSlider.addEventListener('input', (e) => {
      state.volume = parseInt(e.target.value, 10) / 100;
      if (state.volume > 0 && !state.soundEnabled) state.soundEnabled = true;
      updateSoundUI();
      AUDIO.syncVolume();
      saveState();
    });

    el.soundThemeSelect.addEventListener('change', (e) => {
      AUDIO.unlock();
      state.soundTheme = e.target.value;
      updateSoundUI();
      saveState();
      AUDIO.playTestPreview();
    });

    el.testSoundBtn.addEventListener('click', () => {
      if (!state.soundEnabled) {
        state.soundEnabled = true;
        updateSoundUI();
        saveState();
      }
      AUDIO.playTestPreview();
    });

    // Botones de giro y utilidades
    el.centerSpinBtn.addEventListener('click', () => startSpin('all'));
    el.mainSpinBtn.addEventListener('click', () => startSpin('all'));
    el.canvas.addEventListener('click', () => startSpin('all'));
    if (el.quickSpinControls) {
      el.quickSpinControls.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-quick-spin]');
        if (!btn) return;
        startSpin(parseInt(btn.getAttribute('data-quick-spin'), 10));
      });
    }
    if (el.liveTickersGrid) {
      el.liveTickersGrid.addEventListener('click', (e) => {
        const clearBtn = e.target.closest('[data-clear-wheel]');
        if (clearBtn) {
          clearWheel(parseInt(clearBtn.getAttribute('data-clear-wheel'), 10));
          return;
        }
        const focusBtn = e.target.closest('[data-focus-wheel]');
        if (focusBtn) {
          if (state.presentationMode) togglePresentationMode(false);
          selectEditingWheel(parseInt(focusBtn.getAttribute('data-focus-wheel'), 10), true);
        }
      });
    }
    if (el.newGameBtn) el.newGameBtn.addEventListener('click', startNewDraw);
    if (el.stageClearAllBtn) el.stageClearAllBtn.addEventListener('click', clearAllWheels);
    if (el.wheelClearSingleBtn) el.wheelClearSingleBtn.addEventListener('click', () => clearWheel(state.editingWheelIdx));
    if (el.clearAllWheelsBtn) el.clearAllWheelsBtn.addEventListener('click', clearAllWheels);
    el.bannerNewGameBtn.addEventListener('click', startNewDraw);
    el.resultsNewGameBtn.addEventListener('click', startNewDraw);

    // Pestañas panel derecho
    el.tabBtnWheels.addEventListener('click', () => switchTab('wheels'));
    el.tabBtnResults.addEventListener('click', () => switchTab('results'));
    if (el.tabBtnStats) el.tabBtnStats.addEventListener('click', () => switchTab('stats'));

    // Estadísticas Real vs Esperada
    if (el.statsWheelTabs) {
      el.statsWheelTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-stats-wheel]');
        if (!btn) return;
        state.statsWheelIdx = parseInt(btn.getAttribute('data-stats-wheel'), 10) || 0;
        renderStatsPanel();
      });
    }
    if (el.statsScopeBar) {
      el.statsScopeBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-stats-scope]');
        if (!btn) return;
        const sc = btn.getAttribute('data-stats-scope');
        if (sc === 'sim' && (!state.simStats || state.simStats.wheelIdx !== state.statsWheelIdx)) {
          runMonteCarloSim(state.statsWheelIdx, 100);
          return;
        }
        state.statsScope = sc;
        renderStatsPanel();
      });
    }
    if (el.statsRunSimBtn) {
      el.statsRunSimBtn.addEventListener('click', () => {
        runMonteCarloSim(state.statsWheelIdx, 100);
        AUDIO.playShuffle();
        showToast('Simulación Monte Carlo (×100 giros) actualizada.');
      });
    }
    if (el.statsClearHistoryBtn) {
      el.statsClearHistoryBtn.addEventListener('click', () => {
        state.statsHistory = [];
        saveState();
        renderStatsPanel();
        AUDIO.playRemove();
        showToast('Histórico de estadísticas borrado.');
      });
    }

    // Banco de sonidos y eventos (v4.0)
    if (el.openAudioCustomBtn) el.openAudioCustomBtn.addEventListener('click', openCustomAudioModal);
    if (el.customAudioCloseX) el.customAudioCloseX.addEventListener('click', closeCustomAudioModal);
    if (el.customAudioDoneBtn) el.customAudioDoneBtn.addEventListener('click', closeCustomAudioModal);
    if (el.customAudioResetAllBtn) el.customAudioResetAllBtn.addEventListener('click', clearAllCustomAudio);
    if (el.audioBankUploadBtn && el.customAudioFile) {
      el.audioBankUploadBtn.addEventListener('click', () => {
        el.customAudioFile.value = '';
        el.customAudioFile.click();
      });
    }
    if (el.customAudioSlotsList) {
      el.customAudioSlotsList.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-slot-select]');
        if (!sel) return;
        assignBankSound(sel.getAttribute('data-slot-select'), sel.value || null);
      });
      el.customAudioSlotsList.addEventListener('click', (e) => {
        const tst = e.target.closest('[data-audio-test]');
        if (tst && AUDIO.previewSlot) AUDIO.previewSlot(tst.getAttribute('data-audio-test'));
      });
    }
    if (el.customAudioBankList) {
      el.customAudioBankList.addEventListener('click', (e) => {
        const asg = e.target.closest('[data-bank-assign]');
        if (asg) {
          const [slot, id] = asg.getAttribute('data-bank-assign').split(':');
          const cur = state.audioBankState.assigned[slot];
          assignBankSound(slot, cur === id ? null : id);
          return;
        }
        const ply = e.target.closest('[data-bank-play]');
        if (ply && AUDIO.previewDataUrl) {
          const found = state.audioBankState.bank.find((b) => b.id === ply.getAttribute('data-bank-play'));
          if (found) AUDIO.previewDataUrl(found.dataUrl, 5);
          return;
        }
        const del = e.target.closest('[data-bank-del]');
        if (del) {
          deleteBankSound(del.getAttribute('data-bank-del'));
          showToast('Audio eliminado del banco.');
        }
      });
    }
    if (el.customAudioFile) {
      el.customAudioFile.addEventListener('change', (e) => {
        const files = Array.from((e.target.files || []));
        if (!files.length) return;
        const assignSlot = (el.audioUploadAssign && el.audioUploadAssign.value) || '';
        files.forEach((file, idx) => {
          if (file.size > 650 * 1024) {
            showToast(`"${file.name}" supera el límite de 650 KB.`);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const res = addSoundToBank(file.name, reader.result, idx === 0 ? assignSlot : '');
            if (res.ok) {
              if (idx === 0 && assignSlot && AUDIO.previewSlot) AUDIO.previewSlot(assignSlot);
              showToast(`Guardado en banco: ${file.name}`);
            } else if (res.reason === 'limit') {
              showToast(`Banco lleno (máx. ${STORAGE.MAX_AUDIO_BANK_ITEMS || 16} clips).`);
            } else {
              showToast(`Formato no compatible: ${file.name}`);
            }
          };
          reader.readAsDataURL(file);
        });
      });
    }

    // Sala en vivo (v4.0)
    if (el.openLiveBtn) el.openLiveBtn.addEventListener('click', openLiveRoomModal);
    if (el.liveRoomCloseX) el.liveRoomCloseX.addEventListener('click', closeLiveRoomModal);
    if (el.liveRoomDoneBtn) el.liveRoomDoneBtn.addEventListener('click', closeLiveRoomModal);
    if (el.liveRoomGenBtn) {
      el.liveRoomGenBtn.addEventListener('click', () => {
        const next = STORAGE.generateRoomCode();
        state.liveRoom.code = next;
        if (el.liveRoomCodeInput) el.liveRoomCodeInput.value = next;
        if (state.liveRoom.active) startLiveRoom(next);
        else renderLiveRoomModal();
      });
    }
    if (el.liveRoomToggleBtn) {
      el.liveRoomToggleBtn.addEventListener('click', () => {
        if (state.liveRoom.active) {
          stopLiveRoom();
          showToast('Transmisión detenida.');
        } else {
          const raw = el.liveRoomCodeInput ? el.liveRoomCodeInput.value : '';
          const res = startLiveRoom(raw || STORAGE.generateRoomCode());
          if (res.ok) showToast(`Sala en vivo iniciada: ${res.code}`);
          else showToast('Código inválido (4 a 12 letras o números).');
        }
      });
    }
    if (el.liveRoomCopyBtn) {
      el.liveRoomCopyBtn.addEventListener('click', async () => {
        const url = getLiveSpectatorUrl(state.liveRoom.code);
        const ok = await STORAGE.copyTextReliable(url);
        showToast(ok ? 'Enlace de sala en vivo copiado.' : 'No se pudo copiar el enlace.');
      });
    }
    if (el.liveRoomLoginBtn) {
      el.liveRoomLoginBtn.addEventListener('click', () => {
        if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.openAuthModal === 'function') {
          window.RDEV_CLOUD.openAuthModal(() => {
            renderLiveRoomModal();
            if (state.liveRoom.active) broadcastLiveRoom(null, true);
          });
        }
      });
    }

    // Editor unificado de la ruleta activa (`state.editingWheelIdx`)
    el.wheelNameInput.addEventListener('input', (e) => {
      state.wheels[state.editingWheelIdx].name = e.target.value.slice(0, 24);
      saveState();
      renderEditor();
      if (state.results.length > 0) renderResults();
      WHEEL.drawWheel();
      updateUI();
    });
    el.wheelNameInput.addEventListener('blur', () => {
      const idx = state.editingWheelIdx;
      state.wheels[idx].name = getWheelName(idx);
      el.wheelNameInput.value = state.wheels[idx].name;
      saveState();
      renderEditor();
      updateUI();
    });

    el.wheelAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (state.isSpinning || state.isCelebrating) return;
      if (addItemToWheel(state.editingWheelIdx, el.wheelItemInput.value)) {
        el.wheelItemInput.value = '';
        el.wheelItemInput.focus();
      }
    });

    if (el.wheelItemInput) {
      el.wheelItemInput.addEventListener('paste', async (e) => {
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
          if (items[i].type && items[i].type.startsWith('image/')) {
            e.preventDefault();
            const file = items[i].getAsFile();
            if (!file) return;
            const dataUrl = await compressImageFileToDataUrl(file);
            if (dataUrl) {
              setPendingItemImage(dataUrl);
              showToast('Imagen pegada. Escribe el nombre y pulsa Enter.');
            } else {
              showToast('No se pudo procesar esa imagen.');
            }
            return;
          }
        }
      });
    }

    if (el.wheelItemImgBtn && el.wheelItemImgFile) {
      el.wheelItemImgBtn.addEventListener('click', () => {
        state.imageTargetItemIdx = null;
        el.wheelItemImgFile.value = '';
        el.wheelItemImgFile.click();
      });
      el.wheelItemImgFile.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const dataUrl = await compressImageFileToDataUrl(file);
        if (!dataUrl) {
          showToast('No se pudo cargar esa imagen.');
          return;
        }
        if (typeof state.imageTargetItemIdx === 'number') {
          const targetIdx = state.imageTargetItemIdx;
          state.imageTargetItemIdx = null;
          setItemImage(state.editingWheelIdx, targetIdx, dataUrl);
          AUDIO.playAdd();
          showToast('Avatar actualizado en la opción.');
        } else {
          setPendingItemImage(dataUrl);
          showToast('Imagen lista. Escribe el nombre y agrégala.');
        }
      });
    }

    if (el.pendingItemImgClear) {
      el.pendingItemImgClear.addEventListener('click', clearPendingItemImage);
    }

    if (el.fastElimToggle) {
      el.fastElimToggle.addEventListener('change', (e) => {
        setFastElimination(e.target.checked);
      });
    }

    if (el.fastElimStagePill) {
      el.fastElimStagePill.addEventListener('click', () => {
        setFastElimination(false);
      });
    }

    el.wheelBulkToggle.addEventListener('click', () => {
      el.wheelBulkBox.classList.toggle('hidden');
      if (!el.wheelBulkBox.classList.contains('hidden')) el.wheelBulkTextarea.focus();
    });

    el.wheelBulkAppend.addEventListener('click', () => {
      if (state.isSpinning || state.isCelebrating) return;
      const idx = state.editingWheelIdx;
      const wheel = state.wheels[idx];
      const items = parseBulkItems(el.wheelBulkTextarea.value);
      if (!items.length) return;
      const space = MAX_ITEMS - wheel.items.length;
      const toAdd = items.slice(0, Math.max(0, space));
      wheel.items.push(...toAdd);
      reopenFinishedIfApplicable();
      el.wheelBulkTextarea.value = '';
      el.wheelBulkBox.classList.add('hidden');
      saveState();
      renderEditor();
      WHEEL.drawWheel();
      updateUI();
      AUDIO.playAdd();
      showToast(`${toAdd.length} opciones añadidas a ${getWheelName(idx)}.`);
    });

    el.wheelBulkReplace.addEventListener('click', () => {
      if (state.isSpinning || state.isCelebrating) return;
      const idx = state.editingWheelIdx;
      const wheel = state.wheels[idx];
      const items = parseBulkItems(el.wheelBulkTextarea.value);
      if (!items.length) return;
      wheel.items = items.slice(0, MAX_ITEMS);
      wheel.removed = [];
      state.results = [];
      state.lastAutoResult = null;
      state.gameFinished = false;
      state.hasConfirmedStart = false;
      state.highlights[idx] = -1;
      el.wheelBulkTextarea.value = '';
      el.wheelBulkBox.classList.add('hidden');
      saveState();
      renderEditor();
      renderResults();
      WHEEL.drawWheel();
      updateUI();
      AUDIO.playShuffle();
      showToast(`Lista reemplazada (${wheel.items.length} opciones).`);
    });

    el.wheelGenReplace.addEventListener('click', () =>
      generateWheelOptions(state.editingWheelIdx, el.wheelGenPrefix.value, el.wheelGenCount.value, true)
    );
    el.wheelGenAppend.addEventListener('click', () =>
      generateWheelOptions(state.editingWheelIdx, el.wheelGenPrefix.value, el.wheelGenCount.value, false)
    );
    el.wheelGenCount.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        generateWheelOptions(state.editingWheelIdx, el.wheelGenPrefix.value, el.wheelGenCount.value, true);
      }
    });

    el.wheelAutoRemove.addEventListener('change', (e) => {
      state.wheels[state.editingWheelIdx].autoRemove = e.target.checked;
      saveState();
      updateUI();
    });

    el.wheelRestoreBtn.addEventListener('click', () => restoreRemoved(state.editingWheelIdx));
    if (el.wheelWeightsToggle) {
      el.wheelWeightsToggle.addEventListener('click', () => {
        state.weightsPanelOpen = !state.weightsPanelOpen;
        renderEditor();
      });
    }
    if (el.wheelWeightsList) {
      el.wheelWeightsList.addEventListener('click', (e) => {
        const decBtn = e.target.closest('[data-weight-dec]');
        if (decBtn) {
          changeItemWeight(state.editingWheelIdx, parseInt(decBtn.getAttribute('data-weight-dec'), 10), -1);
          return;
        }
        const incBtn = e.target.closest('[data-weight-inc]');
        if (incBtn) {
          changeItemWeight(state.editingWheelIdx, parseInt(incBtn.getAttribute('data-weight-inc'), 10), +1);
        }
      });
    }
    el.wheelShuffleBtn.addEventListener('click', () => shuffleWheel(state.editingWheelIdx));
    el.wheelSortBtn.addEventListener('click', () => sortWheelAZ(state.editingWheelIdx));
    el.wheelResetWeightsBtn.addEventListener('click', () => resetWheelWeights(state.editingWheelIdx));

    el.wheelItemsList.addEventListener('click', (e) => {
      const openWeightsBtn = e.target.closest('[data-open-weights]');
      if (openWeightsBtn) {
        state.weightsPanelOpen = true;
        renderEditor();
        if (el.wheelWeightsSection) {
          el.wheelWeightsSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        return;
      }
      const imgBtn = e.target.closest('[data-item-img]');
      if (imgBtn && el.wheelItemImgFile) {
        state.imageTargetItemIdx = parseInt(imgBtn.getAttribute('data-item-img'), 10);
        el.wheelItemImgFile.value = '';
        el.wheelItemImgFile.click();
        return;
      }
      const imgClearBtn = e.target.closest('[data-item-img-clear]');
      if (imgClearBtn) {
        setItemImage(state.editingWheelIdx, parseInt(imgClearBtn.getAttribute('data-item-img-clear'), 10), '');
        AUDIO.playRemove();
        showToast('Imagen eliminada de la opción.');
        return;
      }
      const rmBtn = e.target.closest('[data-remove-item]');
      if (rmBtn) {
        removeItemFromWheel(state.editingWheelIdx, parseInt(rmBtn.getAttribute('data-remove-item'), 10));
      }
    });

    // Resultados
    el.copyResultsBtn.addEventListener('click', () => copyResultsToClipboard(el.copyResultsLabel));
    el.exportExcelBtn.addEventListener('click', handleExportExcel);

    el.clearResultsBtn.addEventListener('click', () => {
      if (state.results.length === 0) return;
      const backup = [...state.results];
      state.results = [];
      state.lastAutoResult = null;
      state.gameFinished = false;
      state.hasConfirmedStart = false;
      saveState();
      renderResults();
      WHEEL.drawWheel();
      updateUI();
      AUDIO.playRemove();
      showToast('Resultados borrados.', {
        actionLabel: 'Deshacer',
        onAction: () => {
          state.results = backup;
          checkIfGameFinished();
          saveState();
          renderResults();
          WHEEL.drawWheel();
          updateUI();
        },
      });
    });

    // Modal 1: Resultado
    el.modalPrimaryBtn.addEventListener('click', () => applyPendingRemovals(true));
    el.modalKeepBtn.addEventListener('click', () => applyPendingRemovals(false));
    el.modalCloseX.addEventListener('click', () => applyPendingRemovals(true));

    // Modal 2: Sorteo Completo
    el.completeCloseX.addEventListener('click', () => {
      closeCompleteModal();
      setLiveNotice(null, true);
    });
    el.completeCopyBtn.addEventListener('click', () => copyResultsToClipboard(el.completeCopyLabel));
    el.completeExcelBtn.addEventListener('click', handleExportExcel);
    el.completeNewGameBtn.addEventListener('click', startNewDraw);

    // Atajos de teclado: Espacio, Escape, P
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const isEditing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (document.activeElement && document.activeElement.isContentEditable);

      if (e.code === 'Space' && !isEditing) {
        if (!el.preSpinModal.classList.contains('hidden')) {
          e.preventDefault();
          startSpin(state.pendingSpinTarget, true);
          return;
        }
        if (
          el.resultModal.classList.contains('hidden') &&
          el.completeModal.classList.contains('hidden') &&
          el.presetsModal.classList.contains('hidden') &&
          (!el.themeModal || el.themeModal.classList.contains('hidden')) &&
          (!el.customAudioModal || el.customAudioModal.classList.contains('hidden')) &&
          (!el.liveRoomModal || el.liveRoomModal.classList.contains('hidden'))
        ) {
          e.preventDefault();
          startSpin('all');
        }
      } else if (e.key === 'Escape') {
        if (el.wheelCountMenu && !el.wheelCountMenu.classList.contains('hidden')) {
          setWheelCountMenuOpen(false);
        } else if (!el.preSpinModal.classList.contains('hidden')) {
          closePreSpinModal();
        } else if (el.liveRoomModal && !el.liveRoomModal.classList.contains('hidden')) {
          closeLiveRoomModal();
        } else if (el.customAudioModal && !el.customAudioModal.classList.contains('hidden')) {
          closeCustomAudioModal();
        } else if (el.themeModal && !el.themeModal.classList.contains('hidden')) {
          closeThemeModal();
        } else if (!el.presetsModal.classList.contains('hidden')) {
          closePresetsModal();
        } else if (!el.resultModal.classList.contains('hidden')) {
          applyPendingRemovals(true);
        } else if (!el.completeModal.classList.contains('hidden')) {
          closeCompleteModal();
        } else if (state.presentationMode) {
          togglePresentationMode(false);
        }
      } else if ((e.key === 't' || e.key === 'T') && !isEditing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const otherModalOpen =
          !el.preSpinModal.classList.contains('hidden') ||
          !el.presetsModal.classList.contains('hidden') ||
          !el.resultModal.classList.contains('hidden') ||
          !el.completeModal.classList.contains('hidden') ||
          (el.customAudioModal && !el.customAudioModal.classList.contains('hidden'));
        if (!otherModalOpen) {
          e.preventDefault();
          if (el.themeModal && !el.themeModal.classList.contains('hidden')) closeThemeModal();
          else openThemeModal();
        }
      } else if ((e.key === 'p' || e.key === 'P') && !isEditing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const anyModalOpen =
          !el.preSpinModal.classList.contains('hidden') ||
          !el.presetsModal.classList.contains('hidden') ||
          !el.resultModal.classList.contains('hidden') ||
          !el.completeModal.classList.contains('hidden') ||
          (el.themeModal && !el.themeModal.classList.contains('hidden')) ||
          (el.customAudioModal && !el.customAudioModal.classList.contains('hidden'));
        if (!anyModalOpen) {
          e.preventDefault();
          togglePresentationMode();
        }
      }
    });
  }

  // =========================================================================
  // 10. INICIALIZACIÓN
  // =========================================================================

  function init() {
    STORAGE.loadStateInto(state, AUDIO.VALID_SOUND_THEMES);
    state.audioBankState = STORAGE.loadCustomAudio ? STORAGE.loadCustomAudio() : STORAGE.normalizeAudioBankState(null);
    if (AUDIO.loadCustomAudioMap) AUDIO.loadCustomAudioMap(STORAGE.resolveAssignedAudioMap(state.audioBankState));

    // Si la URL trae un enlace directo compartido (#rdev=...), aplicarlo al instante
    const sharedCfg = STORAGE.readShareHash();
    if (sharedCfg) {
      state.appTitle = sharedCfg.appTitle;
      state.wheelCount = sharedCfg.wheelCount;
      if (sharedCfg.spinSpeed) state.spinSpeed = sharedCfg.spinSpeed;
      if (sharedCfg.soundTheme && AUDIO.VALID_SOUND_THEMES.includes(sharedCfg.soundTheme)) {
        state.soundTheme = sharedCfg.soundTheme;
      }
      if (sharedCfg.visualTheme && STORAGE.VALID_VISUAL_THEMES.includes(sharedCfg.visualTheme)) {
        state.visualTheme = sharedCfg.visualTheme;
      }
      if (sharedCfg.wheelMaterial && STORAGE.VALID_WHEEL_MATERIALS.includes(sharedCfg.wheelMaterial)) {
        state.wheelMaterial = sharedCfg.wheelMaterial;
      }
      if (typeof sharedCfg.fastElimination === 'boolean') {
        state.fastElimination = sharedCfg.fastElimination;
      }
      if (sharedCfg.customPalette) {
        state.customPalette = STORAGE.normalizeCustomPalette(sharedCfg.customPalette);
      }
      state.wheels = sharedCfg.wheels;
      state.results = [];
      state.gameFinished = false;
      state.hasConfirmedStart = false;
      STORAGE.saveState(state);
    }

    const slotDefs = buildMultiWheelCardsDOM();

    WHEEL.init({
      state,
      stage: el.wheelStage,
      pointerWrap: el.pointerWrap,
      canvasWrapper: el.canvasWrapper,
      canvas: el.canvas,
      pointer: el.pointer,
      confettiCanvas: el.confettiCanvas,
      multiSlots: slotDefs,
      getWheelName,
      isAutoAssignReady,
      canSpinWithRemaining,
    });

    el.appTitle.textContent = state.appTitle;
    el.speedSelect.value = state.spinSpeed;

    updateSoundUI();
    updateCustomAudioDotUI();
    updatePresetsBadge();
    applyVisualThemeUI();
    renderResults();
    switchTab('wheels');
    bindEvents();
    updateUI();
    WHEEL.resizeCanvas();

    if (sharedCfg) {
      setTimeout(() => showToast('🔗 ¡Ruleta compartida cargada desde el enlace!'), 250);
    }

    updateAdminUI();
    if (isAdminMode()) {
      syncRuletaFromCloud(false, !sharedCfg);
    }
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, (isAdmin) => {
        updateAdminUI();
        if (isAdmin) syncRuletaFromCloud(false, false);
      }, { variant: 'header' });
    }
  }

  window.RULETA_API = {
    getState: () => state,
    setWheelCount,
    setCombineAllWheels,
    setVisualTheme,
    setWheelMaterial,
    setFastElimination,
    setItemImage,
    addItemToWheel,
    applyFastEliminationStep,
    finishSpin,
    setCustomPaletteEnabled,
    computeWheelStats,
    runMonteCarloSim,
    setCustomAudioSlot,
    clearCustomAudioSlot,
    addSoundToBank,
    assignBankSound,
    deleteBankSound,
    startLiveRoom,
    stopLiveRoom,
    broadcastLiveRoom,
    switchTab,
    addCustomColor,
    removeCustomColor,
    updateCustomColor,
    applyCuratedPalette,
    saveCurrentCustomPalette,
    applySavedPalette,
    deleteSavedPalette,
    applyConfigSnapshot,
  };

  init();
})();
