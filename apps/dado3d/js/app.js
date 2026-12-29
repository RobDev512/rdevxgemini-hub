/**
 * =========================================================================
 * DADO 3D & RETOS v2.0 · LÓGICA PRINCIPAL (RDev × Gemini • Hub)
 * - Salas multijugador en vivo sincronizadas (live.html) con cierre y reapertura
 * - Dados 3D interactivos (D4..D20 + Jenga, hasta 12, modificador -99..+99)
 * - Modo Mesa: puntuaciones, contadores de vida HP, rondas y temporizador
 * - Mazos de retos temáticos editables y compartibles por enlace (#deck=)
 * - Macros RPG: parser de fórmulas, ventaja/desventaja, kh/kl, críticos y CD
 * - 6 materiales/skins PBR (madera, cristal, metal, neón, mármol, clásico) y 6 tapetes 3D
 * - Historial, WhatsApp, JSON y Auto-Sync Admin (App_dado3d)
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.DADO_AUDIO;
  const SKINS = window.DADO_SKINS;
  const MACROS = window.DADO_MACROS;
  const DECKS = window.DADO_DECKS;
  const TABLE = window.DADO_TABLE;
  const ENGINE = window.DADO_ENGINE;
  const STORAGE = window.DADO_STORAGE;
  const ROOMS = window.DADO_ROOMS;
  const MAX_DICE = 12;

  let state = STORAGE.getDefaultState();
  let liveRoomCode = '';
  let liveRoomClosed = false;
  let liveRoomOwner = '';
  let liveRoomClosedAt = '';
  let liveRoomClosedBy = '';
  let liveChannel = null;
  let liveSyncTimer = null;
  let liveLastRollEvent = null;
  let activeLiveRollId = '';
  let liveLastSaveMs = 950;
  let livePendingRollTimer = null;
  let liveAuthTab = 'login';
  let activeTab = 'turns';
  let activeChallenge = null;
  let lastRollEntry = null;
  let lastTurnRollContext = null;
  let isBusy = false;
  let macroCatFilter = 'all';
  let sharedDeckPreview = null;
  let deckDraftTheme = 'fiesta';
  let timerRemaining = 0;
  let timerRunning = false;
  let timerIntervalId = null;
  let macroDraft = {
    cat: 'ataque',
    mode: 'normal',
    critThreshold: 20,
    critRule: 'standard',
  };

  const el = {
    editableTitle: document.getElementById('editable-title'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),
    openTableBtn: document.getElementById('open-table-btn'),
    openLiveBtn: document.getElementById('open-live-btn'),
    liveBtnDot: document.getElementById('live-btn-dot'),
    liveRoomPill: document.getElementById('live-room-pill'),
    liveRoomModal: document.getElementById('live-room-modal'),
    liveModalCloseX: document.getElementById('live-modal-close-x'),
    liveModalDoneBtn: document.getElementById('live-modal-done-btn'),
    liveSessionTitle: document.getElementById('live-session-title'),
    liveSessionDesc: document.getElementById('live-session-desc'),
    liveOrgLogoutBtn: document.getElementById('live-org-logout-btn'),
    liveOrgAuthBox: document.getElementById('live-org-auth-box'),
    liveAuthTabLogin: document.getElementById('live-auth-tab-login'),
    liveAuthTabRegister: document.getElementById('live-auth-tab-register'),
    liveOrgForm: document.getElementById('live-org-form'),
    liveOrgUser: document.getElementById('live-org-user'),
    liveOrgDisplay: document.getElementById('live-org-display'),
    liveOrgPass: document.getElementById('live-org-pass'),
    liveOrgError: document.getElementById('live-org-error'),
    liveOrgSubmitBtn: document.getElementById('live-org-submit-btn'),
    liveCodeInput: document.getElementById('live-code-input'),
    liveGenCodeBtn: document.getElementById('live-gen-code-btn'),
    liveStartBtn: document.getElementById('live-start-btn'),
    liveActiveBox: document.getElementById('live-active-box'),
    liveActiveStatusBadge: document.getElementById('live-active-status-badge'),
    liveSyncModeNote: document.getElementById('live-sync-mode-note'),
    liveUrlInput: document.getElementById('live-url-input'),
    liveCopyUrlBtn: document.getElementById('live-copy-url-btn'),
    liveOpenTabLink: document.getElementById('live-open-tab-link'),
    liveToggleCloseBtn: document.getElementById('live-toggle-close-btn'),
    liveStopBtn: document.getElementById('live-stop-btn'),
    openStyleBtn: document.getElementById('open-style-btn'),
    openDataBtn: document.getElementById('open-data-btn'),
    cinematicToggleBtn: document.getElementById('cinematic-toggle-btn'),
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    soundIconOn: document.getElementById('sound-icon-on'),
    soundIconOff: document.getElementById('sound-icon-off'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    activeTurnPill: document.getElementById('active-turn-pill'),
    arenaStylePill: document.getElementById('arena-style-pill'),
    diceArenaWrap: document.getElementById('dice-arena-wrap'),
    diceCanvas: document.getElementById('dice-canvas'),
    webglFallback: document.getElementById('webgl-fallback'),
    resultHud: document.getElementById('result-hud'),
    resultHudCard: document.getElementById('result-hud-card'),
    hudTotal: document.getElementById('hud-total'),
    hudDiceBreakdown: document.getElementById('hud-dice-breakdown'),
    hudSpecialBadge: document.getElementById('hud-special-badge'),
    cinemaOverlay: document.getElementById('cinema-overlay'),
    cinemaBadge: document.getElementById('cinema-badge'),
    skipReplayBtn: document.getElementById('skip-replay-btn'),
    replayControls: document.getElementById('replay-controls'),
    replayRollBtn: document.getElementById('replay-roll-btn'),
    arenaChallengeBanner: document.getElementById('arena-challenge-banner'),
    arenaChallengeText: document.getElementById('arena-challenge-text'),
    dismissChallengeBtn: document.getElementById('dismiss-challenge-btn'),
    turnRepeatBanner: document.getElementById('turn-repeat-banner'),
    turnRepeatText: document.getElementById('turn-repeat-text'),
    jengaFellBtn: document.getElementById('jenga-fell-btn'),
    repeatRollBtn: document.getElementById('repeat-roll-btn'),
    confirmNextTurnBtn: document.getElementById('confirm-next-turn-btn'),

    trayFormulaLabel: document.getElementById('tray-formula-label'),
    dicePickerGrid: document.getElementById('dice-picker-grid'),
    trayPillsWrap: document.getElementById('tray-pills-wrap'),
    quickMacrosBar: document.getElementById('quick-macros-bar'),
    quickMacroTrigger: document.getElementById('quick-macro-trigger'),
    quickMacroTriggerLabel: document.getElementById('quick-macro-trigger-label'),
    quickMacroChevron: document.getElementById('quick-macro-chevron'),
    quickMacroMenu: document.getElementById('quick-macro-menu'),
    quickMacroOptions: document.getElementById('quick-macro-options'),
    quickNewMacroBtn: document.getElementById('quick-new-macro-btn'),
    quickOpenMacrosBtn: document.getElementById('quick-open-macros-btn'),
    openRpgGuideBtn: document.getElementById('open-rpg-guide-btn'),
    rpgGuideModal: document.getElementById('rpg-guide-modal'),
    rpgGuideCloseX: document.getElementById('rpg-guide-close-x'),
    rpgGuideDoneBtn: document.getElementById('rpg-guide-done-btn'),
    modDec5Btn: document.getElementById('mod-dec5-btn'),
    modDecBtn: document.getElementById('mod-dec-btn'),
    modIncBtn: document.getElementById('mod-inc-btn'),
    modInc5Btn: document.getElementById('mod-inc5-btn'),
    modValue: document.getElementById('mod-value'),
    d20ModeWrap: document.getElementById('d20-mode-wrap'),
    clearTrayBtn: document.getElementById('clear-tray-btn'),
    copyRollBtn: document.getElementById('copy-roll-btn'),
    rollBtn: document.getElementById('roll-btn'),

    tabTurnsBtn: document.getElementById('tab-turns-btn'),
    tabMacrosBtn: document.getElementById('tab-macros-btn'),
    tabChallengesBtn: document.getElementById('tab-challenges-btn'),
    tabHistoryBtn: document.getElementById('tab-history-btn'),
    panelTurns: document.getElementById('panel-turns'),
    panelMacros: document.getElementById('panel-macros'),
    panelChallenges: document.getElementById('panel-challenges'),
    panelHistory: document.getElementById('panel-history'),

    formulaForm: document.getElementById('formula-form'),
    formulaInput: document.getElementById('formula-input'),
    formulaSaveBtn: document.getElementById('formula-save-btn'),
    formulaPreview: document.getElementById('formula-preview'),
    rpgCritThresholdRow: document.getElementById('rpg-crit-threshold-row'),
    rpgCritRuleRow: document.getElementById('rpg-crit-rule-row'),
    dcDecBtn: document.getElementById('dc-dec-btn'),
    dcValue: document.getElementById('dc-value'),
    dcIncBtn: document.getElementById('dc-inc-btn'),
    dcClearBtn: document.getElementById('dc-clear-btn'),
    resetMacrosBtn: document.getElementById('reset-macros-btn'),
    newMacroBtn: document.getElementById('new-macro-btn'),
    macroCatFilterRow: document.getElementById('macro-cat-filter-row'),
    macrosList: document.getElementById('macros-list'),
    macrosEmpty: document.getElementById('macros-empty'),

    macroModal: document.getElementById('macro-modal'),
    macroModalTitle: document.getElementById('macro-modal-title'),
    macroCloseX: document.getElementById('macro-close-x'),
    macroCancelBtn: document.getElementById('macro-cancel-btn'),
    macroForm: document.getElementById('macro-form'),
    macroIdInput: document.getElementById('macro-id-input'),
    macroNameInput: document.getElementById('macro-name-input'),
    macroFormulaInput: document.getElementById('macro-formula-input'),
    macroFormulaFeedback: document.getElementById('macro-formula-feedback'),
    macroModalCatRow: document.getElementById('macro-modal-cat-row'),
    macroModalModeRow: document.getElementById('macro-modal-mode-row'),
    macroKeepCountWrap: document.getElementById('macro-keep-count-wrap'),
    macroKeepCountInput: document.getElementById('macro-keep-count-input'),
    macroModalCritRow: document.getElementById('macro-modal-crit-row'),
    macroModalRuleRow: document.getElementById('macro-modal-rule-row'),
    macroDcInput: document.getElementById('macro-dc-input'),
    macroPinnedToggle: document.getElementById('macro-pinned-toggle'),

    currentPlayerName: document.getElementById('current-player-name'),
    roundPill: document.getElementById('round-pill'),
    panelOpenTableBtn: document.getElementById('panel-open-table-btn'),
    turnsPresetRow: document.getElementById('turns-preset-row'),
    turnTimerBar: document.getElementById('turn-timer-bar'),
    timerDisplay: document.getElementById('timer-display'),
    timerActiveControls: document.getElementById('timer-active-controls'),
    timerToggleBtn: document.getElementById('timer-toggle-btn'),
    timerResetBtn: document.getElementById('timer-reset-btn'),
    timerProgressFill: document.getElementById('timer-progress-fill'),
    hpModeToggle: document.getElementById('hp-mode-toggle'),
    resetMatchBtn: document.getElementById('reset-match-btn'),
    nextTurnBtn: document.getElementById('next-turn-btn'),
    rollInitiativeBtn: document.getElementById('roll-initiative-btn'),
    clearPlayersBtn: document.getElementById('clear-players-btn'),
    addPlayerForm: document.getElementById('add-player-form'),
    playerInput: document.getElementById('player-input'),
    playersList: document.getElementById('players-list'),
    playersEmpty: document.getElementById('players-empty'),

    tableModeModal: document.getElementById('table-mode-modal'),
    tableCloseX: document.getElementById('table-close-x'),
    tableDoneBtn: document.getElementById('table-done-btn'),
    tableRoundBadge: document.getElementById('table-round-badge'),
    tableLeaderPill: document.getElementById('table-leader-pill'),
    tableActiveTurnLabel: document.getElementById('table-active-turn-label'),
    tableNextTurnBtn: document.getElementById('table-next-turn-btn'),
    tableRollBtn: document.getElementById('table-roll-btn'),
    tableResetBtn: document.getElementById('table-reset-btn'),
    tableTimerPanel: document.getElementById('table-timer-panel'),
    tableSettingsCol: document.getElementById('table-settings-col'),
    tableModalTimer: document.getElementById('table-modal-timer'),
    tableTimerToggleBtn: document.getElementById('table-timer-toggle-btn'),
    tableTimerResetBtn: document.getElementById('table-timer-reset-btn'),
    tableAutostartToggle: document.getElementById('table-autostart-toggle'),
    tableAutoadvanceToggle: document.getElementById('table-autoadvance-toggle'),
    tableAutonextToggle: document.getElementById('table-autonext-toggle'),
    tableGamePresetsRow: document.getElementById('table-game-presets-row'),
    tableHpModeRow: document.getElementById('table-hp-mode-row'),
    tableHpPresetsWrap: document.getElementById('table-hp-presets-wrap'),
    tableHpPresetsRow: document.getElementById('table-hp-presets-row'),
    tableAddPlayerForm: document.getElementById('table-add-player-form'),
    tablePlayerInput: document.getElementById('table-player-input'),
    tablePlayersGrid: document.getElementById('table-players-grid'),
    tablePlayersEmpty: document.getElementById('table-players-empty'),

    sharedDeckBanner: document.getElementById('shared-deck-banner'),
    sharedDeckLabel: document.getElementById('shared-deck-label'),
    saveSharedDeckBtn: document.getElementById('save-shared-deck-btn'),
    dismissSharedDeckBtn: document.getElementById('dismiss-shared-deck-btn'),

    deckSelectorWrap: document.getElementById('deck-selector-wrap'),
    deckSelectorTrigger: document.getElementById('deck-selector-trigger'),
    deckSelectorDot: document.getElementById('deck-selector-dot'),
    deckSelectorLabel: document.getElementById('deck-selector-label'),
    deckSelectorCount: document.getElementById('deck-selector-count'),
    deckSelectorChevron: document.getElementById('deck-selector-chevron'),
    deckSelectorMenu: document.getElementById('deck-selector-menu'),
    deckSelectorOptions: document.getElementById('deck-selector-options'),
    deckMenuNewBtn: document.getElementById('deck-menu-new-btn'),
    deckMenuResetBtn: document.getElementById('deck-menu-reset-btn'),
    editDeckBtn: document.getElementById('edit-deck-btn'),
    shareDeckBtn: document.getElementById('share-deck-btn'),
    shuffleDeckBtn: document.getElementById('shuffle-deck-btn'),
    newDeckBtn: document.getElementById('new-deck-btn'),
    drawChallengeBtn: document.getElementById('draw-challenge-btn'),
    deckRemainingPill: document.getElementById('deck-remaining-pill'),
    autoChallengeToggle: document.getElementById('auto-challenge-toggle'),
    noRepeatDeckToggle: document.getElementById('no-repeat-deck-toggle'),
    addChallengeForm: document.getElementById('add-challenge-form'),
    challengeInput: document.getElementById('challenge-input'),
    challengesList: document.getElementById('challenges-list'),

    deckEditorModal: document.getElementById('deck-editor-modal'),
    deckEditorTitle: document.getElementById('deck-editor-title'),
    deckEditorCloseX: document.getElementById('deck-editor-close-x'),
    deckForm: document.getElementById('deck-form'),
    deckIdInput: document.getElementById('deck-id-input'),
    deckNameInput: document.getElementById('deck-name-input'),
    deckDescInput: document.getElementById('deck-desc-input'),
    deckThemeRow: document.getElementById('deck-theme-row'),
    deckCardsCount: document.getElementById('deck-cards-count'),
    deckFillBankBtn: document.getElementById('deck-fill-bank-btn'),
    deckCardsTextarea: document.getElementById('deck-cards-textarea'),
    deckEditorDeleteBtn: document.getElementById('deck-editor-delete-btn'),
    deckEditorShareBtn: document.getElementById('deck-editor-share-btn'),
    deckEditorCancelBtn: document.getElementById('deck-editor-cancel-btn'),

    statRolls: document.getElementById('stat-rolls'),
    statAvg: document.getElementById('stat-avg'),
    statMax: document.getElementById('stat-max'),
    statCrits: document.getElementById('stat-crits'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),

    dataModal: document.getElementById('data-modal'),
    dataCloseX: document.getElementById('data-close-x'),
    dadoCloudBox: document.getElementById('dado-cloud-box'),
    dadoCloudStatus: document.getElementById('dado-cloud-status'),
    dadoCloudSaveBtn: document.getElementById('dado-cloud-save-btn'),
    dadoCloudLoadBtn: document.getElementById('dado-cloud-load-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),

    styleModal: document.getElementById('style-modal'),
    styleCloseX: document.getElementById('style-close-x'),
    styleDoneBtn: document.getElementById('style-done-btn'),
    diceSkinsGrid: document.getElementById('dice-skins-grid'),
    diceAccentsRow: document.getElementById('dice-accents-row'),
    tableMatsGrid: document.getElementById('table-mats-grid'),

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

  function buildCurrentLivePayload(rollEventOverride) {
    if (!ROOMS || !liveRoomCode) return null;
    return ROOMS.buildLivePayload(state, {
      roomCode: liveRoomCode,
      roomClosed: liveRoomClosed,
      roomClosedAt: liveRoomClosedAt,
      roomClosedBy: liveRoomClosedBy,
      roomOwner: liveRoomOwner,
      activeChallenge: activeChallenge || '',
      lastRoll: lastRollEntry,
      rollEvent: rollEventOverride !== undefined ? rollEventOverride : liveLastRollEvent,
      timerRemaining: timerRemaining,
      timerRunning: timerRunning,
      timerSyncedAt: Date.now(),
    });
  }

  function updateLiveIndicators() {
    const active = Boolean(liveRoomCode);
    if (el.liveBtnDot) {
      el.liveBtnDot.classList.toggle('hidden', !active);
      el.liveBtnDot.className = active
        ? (liveRoomClosed
            ? 'absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-400 border-2 border-[#060a14]'
            : 'absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#060a14] live-dot-pulse')
        : 'hidden';
    }
    if (el.liveRoomPill) {
      el.liveRoomPill.classList.toggle('hidden', !active);
      if (active) {
        el.liveRoomPill.className = 'px-2 py-0.5 rounded-full border text-[10px] font-black tracking-wide uppercase transition truncate max-w-[155px] ' +
          (liveRoomClosed ? 'live-pill-closed' : 'live-pill-active');
        el.liveRoomPill.textContent = (liveRoomClosed ? 'CERRADA · ' : 'EN VIVO · ') + liveRoomCode;
      }
    }
  }

  function renderLiveRoomModal() {
    if (!ROOMS || !el.liveRoomModal) return;
    const isMaster = ROOMS.isMasterAdmin();
    const org = ROOMS.getOrgUser();
    const cloudOk = ROOMS.isCloudConfigured();

    if (el.liveSessionTitle && el.liveSessionDesc) {
      if (isMaster) {
        el.liveSessionTitle.textContent = 'Admin Maestro · ' + ROOMS.getCurrentActorName();
        el.liveSessionDesc.textContent = 'Transmitiendo directo en la nube de RDev Hub y en este navegador.';
      } else if (org) {
        el.liveSessionTitle.textContent = 'Organizador · @' + org.username;
        el.liveSessionDesc.textContent = 'Tus salas se sincronizan en la nube para invitados remotos y en vivo local.';
      } else {
        el.liveSessionTitle.textContent = 'Modo local';
        el.liveSessionDesc.textContent = cloudOk
          ? 'En este navegador la sala es instantanea. Inicia sesion abajo para compartir por internet.'
          : 'Sincronizacion instantanea en este navegador (nube no disponible).';
      }
    }
    if (el.liveOrgLogoutBtn) el.liveOrgLogoutBtn.classList.toggle('hidden', !org || isMaster);
    if (el.liveOrgAuthBox) el.liveOrgAuthBox.classList.toggle('hidden', isMaster || Boolean(org) || !cloudOk);

    if (el.liveAuthTabLogin && el.liveAuthTabRegister && el.liveOrgDisplay && el.liveOrgSubmitBtn) {
      const isReg = liveAuthTab === 'register';
      el.liveAuthTabLogin.className = !isReg
        ? 'py-1.5 rounded-lg text-[11px] font-extrabold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 transition'
        : 'py-1.5 rounded-lg text-[11px] font-extrabold text-slate-400 border border-transparent hover:text-white transition';
      el.liveAuthTabRegister.className = isReg
        ? 'py-1.5 rounded-lg text-[11px] font-extrabold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 transition'
        : 'py-1.5 rounded-lg text-[11px] font-extrabold text-slate-400 border border-transparent hover:text-white transition';
      el.liveOrgDisplay.classList.toggle('hidden', !isReg);
      el.liveOrgSubmitBtn.textContent = isReg ? 'Crear cuenta y activar nube' : 'Iniciar sesion para salas en la nube';
    }

    if (el.liveCodeInput && !el.liveCodeInput.value) {
      el.liveCodeInput.value = liveRoomCode || ROOMS.generateRoomCode();
    }

    if (el.liveActiveBox) {
      const active = Boolean(liveRoomCode);
      el.liveActiveBox.classList.toggle('hidden', !active);
      if (active) {
        const liveUrl = ROOMS.buildLiveUrl(liveRoomCode, window.location.href);
        if (el.liveUrlInput) el.liveUrlInput.value = liveUrl;
        if (el.liveOpenTabLink) el.liveOpenTabLink.setAttribute('href', './live.html?room=' + encodeURIComponent(liveRoomCode));
        if (el.liveActiveStatusBadge) {
          el.liveActiveStatusBadge.className = liveRoomClosed
            ? 'px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/45 text-rose-200 text-[10px] font-black uppercase tracking-wider'
            : 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-black uppercase tracking-wider';
          el.liveActiveStatusBadge.textContent = liveRoomClosed ? ('Cerrada · ' + liveRoomCode) : ('Transmitiendo · ' + liveRoomCode);
        }
        if (el.liveSyncModeNote) {
          el.liveSyncModeNote.textContent = ROOMS.hasEditorSession() && cloudOk
            ? 'Local + Nube'
            : 'Solo este navegador';
        }
        if (el.liveToggleCloseBtn) {
          el.liveToggleCloseBtn.textContent = liveRoomClosed ? 'Reabrir sala' : 'Cerrar sala';
          el.liveToggleCloseBtn.className = liveRoomClosed
            ? 'py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-100 text-xs font-extrabold transition'
            : 'py-2 px-3 rounded-xl bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-xs font-extrabold transition';
        }
      }
    }
    updateLiveIndicators();
  }

  function openLiveRoomModal() {
    if (!el.liveRoomModal) return;
    if (el.liveOrgError) el.liveOrgError.classList.add('hidden');
    if (el.liveCodeInput && liveRoomCode) el.liveCodeInput.value = liveRoomCode;
    renderLiveRoomModal();
    el.liveRoomModal.classList.remove('hidden');
    el.liveRoomModal.classList.add('flex');
  }

  function closeLiveRoomModal() {
    if (!el.liveRoomModal) return;
    el.liveRoomModal.classList.add('hidden');
    el.liveRoomModal.classList.remove('flex');
  }

  function attachLiveChannel(code) {
    if (liveChannel && typeof liveChannel.close === 'function') {
      liveChannel.close();
      liveChannel = null;
    }
    if (!ROOMS || !code) return;
    liveChannel = ROOMS.createChannel(code);
    if (!liveChannel) return;
    liveChannel.onmessage = function (ev) {
      const msg = ev && ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'dado3d_live_hello' && liveRoomCode) {
        const snap = buildCurrentLivePayload();
        if (snap) ROOMS.publishLocal(liveRoomCode, snap, liveChannel);
      }
    };
  }

  function broadcastLiveNow(rollEventOverride, pushCloud) {
    if (!ROOMS || !liveRoomCode) return;
    const payload = buildCurrentLivePayload(rollEventOverride);
    if (!payload) return;
    ROOMS.publishLocal(liveRoomCode, payload, liveChannel);
    if (pushCloud && !liveRoomClosed) {
      ROOMS.publishRoom(liveRoomCode, payload, liveChannel).then(function (res) {
        if (res && res.cloudSynced && Number.isFinite(res.saveMs)) {
          liveLastSaveMs = Math.round(liveLastSaveMs * 0.4 + res.saveMs * 0.6);
        }
        if (el.liveSyncModeNote && res) {
          el.liveSyncModeNote.textContent = res.cloudSynced ? 'Local + Nube OK' : 'Local instantáneo';
        }
      }).catch(function () {});
    }
  }

  function scheduleLiveCloudSync(delayMs) {
    if (!ROOMS || !liveRoomCode || liveRoomClosed) return;
    const payload = buildCurrentLivePayload();
    if (payload) ROOMS.publishLocal(liveRoomCode, payload, liveChannel);
    if (liveSyncTimer) clearTimeout(liveSyncTimer);
    liveSyncTimer = setTimeout(function () {
      liveSyncTimer = null;
      if (!liveRoomCode || liveRoomClosed) return;
      const latest = buildCurrentLivePayload();
      if (!latest) return;
      ROOMS.publishRoom(liveRoomCode, latest, liveChannel).then(function (res) {
        if (res && res.cloudSynced && Number.isFinite(res.saveMs)) {
          liveLastSaveMs = Math.round(liveLastSaveMs * 0.4 + res.saveMs * 0.6);
        }
        if (el.liveSyncModeNote && res) {
          el.liveSyncModeNote.textContent = res.cloudSynced ? 'Local + Nube OK' : 'Local instantáneo';
        }
      }).catch(function () {});
    }, typeof delayMs === 'number' ? delayMs : 450);
  }

  async function activateLiveRoom(requestedCode) {
    if (!ROOMS) return;
    const code = ROOMS.sanitizeRoomCode(requestedCode) || ROOMS.generateRoomCode();
    liveRoomCode = code;
    liveRoomClosed = false;
    liveRoomClosedAt = '';
    liveRoomClosedBy = '';
    liveRoomOwner = ROOMS.isMasterAdmin()
      ? ((window.RDEV_CLOUD && typeof window.RDEV_CLOUD.getAdminUser === 'function') ? window.RDEV_CLOUD.getAdminUser() : 'admin')
      : ((ROOMS.getOrgUser() && ROOMS.getOrgUser().username) || '');
    ROOMS.setActiveRoom(code);
    attachLiveChannel(code);
    if (el.liveCodeInput) el.liveCodeInput.value = code;
    renderLiveRoomModal();
    const payload = buildCurrentLivePayload();
    const res = await ROOMS.publishRoom(code, payload, liveChannel);
    if (res && res.cloudSynced && Number.isFinite(res.saveMs)) {
      liveLastSaveMs = Math.round(liveLastSaveMs * 0.4 + res.saveMs * 0.6);
    }
    renderLiveRoomModal();
    AUDIO.playAdd();
    if (res && res.cloudSynced) {
      showToast('Sala ' + code + ' en vivo (Local + Nube).');
    } else if (res && res.error) {
      showToast('Sala ' + code + ' activa en modo local: ' + res.error);
    } else {
      showToast('Sala ' + code + ' activa en este navegador.');
    }
  }

  async function toggleCloseLiveRoom() {
    if (!ROOMS || !liveRoomCode) return;
    if (el.liveToggleCloseBtn) el.liveToggleCloseBtn.disabled = true;
    const payload = buildCurrentLivePayload();
    if (!liveRoomClosed) {
      const res = await ROOMS.closeRoom(liveRoomCode, payload, liveChannel);
      liveRoomClosed = true;
      liveRoomClosedAt = (res && res.closedAt) || new Date().toISOString();
      liveRoomClosedBy = ROOMS.getCurrentActorName();
      showToast('Sala ' + liveRoomCode + ' cerrada.');
    } else {
      await ROOMS.reopenRoom(liveRoomCode, payload, liveChannel);
      liveRoomClosed = false;
      liveRoomClosedAt = '';
      liveRoomClosedBy = '';
      showToast('Sala ' + liveRoomCode + ' reabierta.');
    }
    if (el.liveToggleCloseBtn) el.liveToggleCloseBtn.disabled = false;
    renderLiveRoomModal();
  }

  function disconnectLiveRoom() {
    if (liveSyncTimer) {
      clearTimeout(liveSyncTimer);
      liveSyncTimer = null;
    }
    if (livePendingRollTimer) {
      clearTimeout(livePendingRollTimer);
      livePendingRollTimer = null;
    }
    if (liveChannel && typeof liveChannel.close === 'function') {
      liveChannel.close();
      liveChannel = null;
    }
    liveRoomCode = '';
    liveRoomClosed = false;
    liveRoomClosedAt = '';
    liveRoomClosedBy = '';
    liveLastRollEvent = null;
    if (ROOMS) ROOMS.setActiveRoom('');
    renderLiveRoomModal();
    showToast('Desconectado de la sala en vivo.');
  }

  function restoreLiveRoomOnLoad() {
    if (!ROOMS) return;
    const saved = ROOMS.getActiveRoom();
    if (!saved) {
      updateLiveIndicators();
      return;
    }
    liveRoomCode = saved;
    const local = ROOMS.readLocal(saved);
    if (local) {
      liveRoomClosed = Boolean(local.roomClosed);
      liveRoomClosedAt = String(local.roomClosedAt || '');
      liveRoomClosedBy = String(local.roomClosedBy || '');
      liveRoomOwner = String(local.roomOwner || '');
    }
    attachLiveChannel(saved);
    updateLiveIndicators();
    if (ROOMS.isCloudConfigured()) {
      ROOMS.fetchRoom(saved).then(function (res) {
        if (res && res.ok && res.data && liveRoomCode === saved) {
          liveRoomClosed = Boolean(res.data.roomClosed);
          liveRoomClosedAt = String(res.data.roomClosedAt || '');
          liveRoomClosedBy = String(res.data.roomClosedBy || '');
          liveRoomOwner = String(res.data.roomOwner || liveRoomOwner);
          updateLiveIndicators();
        }
      }).catch(function () {});
    }
  }

  function saveState() {
    STORAGE.saveState(state);
    scheduleLiveCloudSync(450);
    if (isAdminMode() && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
      window.RDEV_CLOUD.scheduleAutoSave(
        'dado3d',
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

  function setCloudStatus(kind, text) {
    if (!el.dadoCloudStatus) return;
    const map = {
      online: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300',
      syncing: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200',
      warn: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200',
    };
    el.dadoCloudStatus.className = map[kind] || map.online;
    el.dadoCloudStatus.textContent = text;
  }

  function getJengaFaceInfo(val) {
    if (SKINS && typeof SKINS.getJengaFace === 'function') return SKINS.getJengaFace(val);
    const fallback = [
      { id: 1, name: 'Rojo', hex: '#ef4444', text: '#ffffff' },
      { id: 2, name: 'Azul', hex: '#3b82f6', text: '#ffffff' },
      { id: 3, name: 'Verde', hex: '#22c55e', text: '#ffffff' },
      { id: 4, name: 'Amarillo', hex: '#eab308', text: '#0f172a' },
      { id: 5, name: 'Naranja', hex: '#f97316', text: '#ffffff' },
      { id: 6, name: 'Morado', hex: '#a855f7', text: '#ffffff' },
    ];
    return fallback[(parseInt(val, 10) || 1) - 1] || fallback[0];
  }

  function isMarathonMode() {
    return ensureTableConfig().gamePreset === 'trivia';
  }

  function formatFormula() {
    const counts = {};
    state.tray.forEach(function (s) {
      const k = s === 'jenga' ? 'jenga' : String(s);
      counts[k] = (counts[k] || 0) + 1;
    });
    const parts = Object.keys(counts)
      .sort(function (a, b) {
        if (a === 'jenga') return 1;
        if (b === 'jenga') return -1;
        return Number(a) - Number(b);
      })
      .map(function (k) {
        return k === 'jenga'
          ? (counts[k] + '× Jenga (colores)')
          : (counts[k] + '× ' + k + ' caras');
      });
    let txt = parts.join(' + ') || '1× 6 caras';
    if (state.tray.length === 1 && state.tray[0] !== 'jenga' && (state.d20Mode === 'adv' || state.d20Mode === 'dis')) {
      txt = '2× ' + state.tray[0] + ' caras (' + (state.d20Mode === 'adv' ? 'Ventaja' : 'Desventaja') + ')';
    } else if (state.d20Mode === 'kh' && state.tray.length >= 2) {
      txt += ' (Mejores ' + (state.keepCount || 1) + ')';
    } else if (state.d20Mode === 'kl' && state.tray.length >= 2) {
      txt += ' (Menores ' + (state.keepCount || 1) + ')';
    }
    if (state.tray.some(function (s) { return s !== 'jenga'; })) {
      if (state.modifier > 0) txt += ' +' + state.modifier;
      else if (state.modifier < 0) txt += ' ' + state.modifier;
    }
    if (state.critThreshold && state.critThreshold < 20) txt += ' · Crit ' + state.critThreshold + '+';
    if (state.targetDC) txt += ' · CD ' + state.targetDC;
    return txt;
  }

  function getActivePlayer() {
    if (!state.players.length) return null;
    if (state.turnIdx >= state.players.length) state.turnIdx = 0;
    return state.players[state.turnIdx];
  }

  function updateSoundUI() {
    AUDIO.setEnabled(state.soundEnabled);
    el.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    el.soundIconOn.classList.toggle('hidden', !state.soundEnabled);
    el.soundIconOff.classList.toggle('hidden', state.soundEnabled);
    el.soundToggleBtn.className = state.soundEnabled
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';
  }

  function updateCinematicUI() {
    if (!el.cinematicToggleBtn) return;
    const on = state.cinematicEnabled !== false;
    el.cinematicToggleBtn.setAttribute('aria-pressed', String(on));
    el.cinematicToggleBtn.className = on
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';
  }

  function renderReplayControls() {
    const canReplay = Boolean(ENGINE && typeof ENGINE.hasReplay === 'function' && ENGINE.hasReplay());
    if (el.replayControls) {
      el.replayControls.classList.toggle('hidden', !canReplay);
      el.replayControls.querySelectorAll('[data-replay-speed]').forEach(function (btn) {
        const s = Number(btn.getAttribute('data-replay-speed'));
        btn.classList.toggle('is-active', s === (Number(state.replaySpeed) || 0.5));
      });
    }
  }

  function stopCinemaReplay() {
    if (ENGINE && typeof ENGINE.stopReplay === 'function') ENGINE.stopReplay();
    if (el.cinemaOverlay) el.cinemaOverlay.classList.add('hidden');
  }

  function startCinemaReplay(opts) {
    if (!ENGINE || typeof ENGINE.replayLastRoll !== 'function' || !ENGINE.hasReplay()) return;
    const o = opts && typeof opts === 'object' ? opts : {};
    const speed = Number(o.speed) || Number(state.replaySpeed) || 0.5;
    const kind = o.kind || 'normal';
    if (el.cinemaBadge) {
      if (kind === 'crit') {
        el.cinemaBadge.className = 'cinema-badge is-crit';
        el.cinemaBadge.textContent = 'CRÍTICO · CÁMARA LENTA ' + speed + '×';
      } else if (kind === 'fumble') {
        el.cinemaBadge.className = 'cinema-badge is-fumble';
        el.cinemaBadge.textContent = 'PIFIA · CÁMARA LENTA ' + speed + '×';
      } else {
        el.cinemaBadge.className = 'cinema-badge is-replay';
        el.cinemaBadge.textContent = 'REPETICIÓN · ' + speed + '×';
      }
    }
    if (el.cinemaOverlay) el.cinemaOverlay.classList.remove('hidden');
    ENGINE.replayLastRoll({
      speed: speed,
      tailSeconds: Number(o.tailSeconds) || 0,
      focusIndex: Number.isInteger(o.focusIndex) ? o.focusIndex : -1,
      kind: kind,
      onDone: function () {
        if (el.cinemaOverlay) el.cinemaOverlay.classList.add('hidden');
      },
    });
  }

  function setTab(tab) {
    activeTab = tab;
    const map = [
      { id: 'turns', btn: el.tabTurnsBtn, panel: el.panelTurns },
      { id: 'macros', btn: el.tabMacrosBtn, panel: el.panelMacros },
      { id: 'challenges', btn: el.tabChallengesBtn, panel: el.panelChallenges },
      { id: 'history', btn: el.tabHistoryBtn, panel: el.panelHistory },
    ];
    map.forEach(function (t) {
      if (!t.btn || !t.panel) return;
      const on = t.id === tab;
      t.panel.classList.toggle('hidden', !on);
      t.btn.className = on
        ? 'py-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow'
        : 'py-2 rounded-xl text-[11px] sm:text-xs font-bold transition text-slate-400 hover:text-white';
    });
  }

  function renderTray() {
    el.trayFormulaLabel.textContent = formatFormula();
    el.modValue.textContent = state.modifier > 0 ? '+' + state.modifier : String(state.modifier);

    const isSingleDie = state.tray.length === 1 && state.tray[0] !== 'jenga';
    const isKeepMode = (state.d20Mode === 'kh' || state.d20Mode === 'kl') && state.tray.length >= 2;
    el.d20ModeWrap.classList.toggle('hidden', !isSingleDie && !isKeepMode);
    el.d20ModeWrap.querySelectorAll('[data-d20-mode]').forEach(function (btn) {
      const m = btn.getAttribute('data-d20-mode');
      if (m === 'adv' || m === 'dis') btn.classList.toggle('hidden', !isSingleDie);
      if (m === 'kh' || m === 'kl') {
        btn.classList.toggle('hidden', !isKeepMode || state.d20Mode !== m);
        if (m === 'kh') btn.textContent = 'Mejores ' + (state.keepCount || 1);
        if (m === 'kl') btn.textContent = 'Menores ' + (state.keepCount || 1);
      }
      const active = m === state.d20Mode;
      btn.className = (btn.classList.contains('hidden') ? 'hidden ' : '') + (active
        ? 'px-2 py-1 rounded-lg text-[10px] font-extrabold transition bg-rose-500/25 border border-rose-400/45 text-rose-200'
        : 'px-2 py-1 rounded-lg text-[10px] font-bold transition text-slate-400 hover:text-white');
    });

    const counts = {};
    state.tray.forEach(function (s) {
      const k = s === 'jenga' ? 'jenga' : String(s);
      counts[k] = (counts[k] || 0) + 1;
    });
    el.dicePickerGrid.querySelectorAll('[data-die-count]').forEach(function (badge) {
      const k = badge.getAttribute('data-die-count');
      const n = counts[k] || 0;
      badge.classList.toggle('hidden', n === 0);
      if (n > 0) badge.textContent = '×' + n;
    });

    const hasJenga = state.tray.indexOf('jenga') !== -1;
    el.dicePickerGrid.querySelectorAll('[data-add-die]').forEach(function (btn) {
      btn.classList.toggle('opacity-45', hasJenga);
    });

    el.trayPillsWrap.innerHTML = state.tray.map(function (sides, idx) {
      const c = ENGINE.getDieColor(sides).edge;
      const label = sides === 'jenga' ? 'Jenga' : (sides + ' caras');
      return (
        '<button type="button" class="die-pill" data-rm-die="' + idx + '" style="--die-accent:' + c + ';" title="Clic para quitar este dado">' +
          '<span class="w-2 h-2 rounded-full" style="background:' + c + ';"></span>' +
          '<span>' + label + '</span>' +
          '<span class="text-slate-400 text-[10px]">×</span>' +
        '</button>'
      );
    }).join('');
  }

  function ensureTableConfig() {
    state.table = TABLE ? TABLE.sanitizeTableConfig(state.table) : {
      gamePreset: 'classic', hpMode: false, startingHp: 20, startingScore: 0, round: 1, timerSeconds: 0, autoStartTimer: true, autoAdvanceOnTimeout: false, autoNextTurn: false,
    };
    return state.table;
  }

  function getActiveGamePreset() {
    const cfg = ensureTableConfig();
    if (TABLE && typeof TABLE.getGamePreset === 'function') return TABLE.getGamePreset(cfg.gamePreset);
    return { id: 'classic', label: 'Clásico', scoreLabel: 'Puntos', hpMode: false, scoreSteps: [-5, -1, 1, 5], quickStep: 1, bonusAction: null, addRollToScore: true };
  }

  function formatPlayerScore(val) {
    const cfg = ensureTableConfig();
    if (TABLE && typeof TABLE.formatScore === 'function') return TABLE.formatScore(val, cfg);
    return String(val || 0);
  }

  function applyPreset(presetId) {
    if (!TABLE || typeof TABLE.applyGamePreset !== 'function') return;
    const res = TABLE.applyGamePreset(state.players, ensureTableConfig(), presetId);
    state.players = res.players;
    state.table = res.table;

    if (Array.isArray(res.preset.trayPreset) && res.preset.trayPreset.length) {
      state.tray = res.preset.trayPreset.slice();
      state.modifier = 0;
      state.d20Mode = 'normal';
      renderTray();
      ENGINE.setPreviewDice(state.tray);
    } else if (state.tray.indexOf('jenga') !== -1) {
      state.tray = [6, 6];
      renderTray();
      ENGINE.setPreviewDice(state.tray);
    }

    if (res.preset.id === 'trivia') {
      timerRemaining = state.table.timerSeconds || 66;
      startTimer();
    } else {
      stopTimerInterval();
      timerRemaining = 0;
      renderTimerUI();
    }

    if (el.jengaFellBtn) el.jengaFellBtn.classList.toggle('hidden', res.preset.id !== 'jenga');
    saveState();
    renderPlayers();
    AUDIO.playClick();
    if (res.preset.id === 'trivia') {
      showToast('Modo Maratón activado: reloj iniciado (01:06).');
    } else if (res.preset.id === 'jenga') {
      showToast('Modo Jenga activado: dado especial de colores listo.');
    } else {
      showToast('Modo ' + res.preset.label + (res.scoresReset ? ' activado (saldos reiniciados).' : ' activado.'));
    }
  }

  function renderPresetButtons() {
    if (!TABLE || !Array.isArray(TABLE.GAME_PRESETS)) return;
    const cfg = ensureTableConfig();
    const html = TABLE.GAME_PRESETS.map(function (pr) {
      const active = cfg.gamePreset === pr.id;
      return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-set-gamepreset="' + escapeHtml(pr.id) + '">' + escapeHtml(pr.label) + '</button>';
    }).join('');
    if (el.turnsPresetRow) el.turnsPresetRow.innerHTML = html;
    if (el.tableGamePresetsRow) el.tableGamePresetsRow.innerHTML = html;
  }

  function formatTimerText(secs) {
    if (TABLE && typeof TABLE.formatTime === 'function') return TABLE.formatTime(secs);
    const s = Math.max(0, Math.floor(Number(secs) || 0));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function stopTimerInterval() {
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
    timerRunning = false;
  }

  function renderTimerUI() {
    const cfg = ensureTableConfig();
    const showTimer = cfg.gamePreset === 'trivia' && cfg.timerSeconds > 0;
    const text = showTimer ? formatTimerText(timerRemaining) : '01:06';

    if (el.turnTimerBar) el.turnTimerBar.classList.toggle('hidden', !showTimer);
    if (el.tableTimerPanel) el.tableTimerPanel.classList.toggle('hidden', !showTimer);
    if (el.tableSettingsCol) {
      el.tableSettingsCol.className = showTimer ? 'md:col-span-7 space-y-2' : 'md:col-span-12 space-y-2';
    }

    if (!showTimer) {
      stopTimerInterval();
      return;
    }

    if (el.timerDisplay) {
      el.timerDisplay.textContent = text;
      el.timerDisplay.className = 'text-sm font-black tabular-nums ' + (
        timerRemaining <= 5 ? 'text-rose-300' : (timerRemaining <= 10 ? 'text-amber-300' : 'text-cyan-200')
      );
    }
    if (el.tableModalTimer) {
      el.tableModalTimer.textContent = text;
      el.tableModalTimer.className = 'text-3xl font-black tabular-nums leading-none mt-0.5 ' + (
        timerRemaining <= 5 ? 'text-rose-300' : (timerRemaining <= 10 ? 'text-amber-300' : 'text-cyan-200')
      );
    }
    if (el.timerActiveControls) el.timerActiveControls.classList.remove('hidden');
    if (el.timerProgressFill) {
      const pct = Math.max(0, Math.min(100, (timerRemaining / cfg.timerSeconds) * 100));
      el.timerProgressFill.style.width = pct + '%';
      el.timerProgressFill.className = 'timer-bar-fill' + (
        timerRemaining <= 5 ? ' is-danger' : (timerRemaining <= 10 ? ' is-warn' : '')
      );
    }
    const btnLabel = timerRunning ? 'Pausar' : 'Iniciar';
    if (el.timerToggleBtn) {
      el.timerToggleBtn.textContent = btnLabel;
      el.timerToggleBtn.disabled = false;
    }
    if (el.tableTimerToggleBtn) {
      el.tableTimerToggleBtn.textContent = btnLabel;
      el.tableTimerToggleBtn.disabled = false;
    }
    if (el.timerResetBtn) el.timerResetBtn.disabled = false;
    if (el.tableTimerResetBtn) el.tableTimerResetBtn.disabled = false;
  }

  function startTimer() {
    const cfg = ensureTableConfig();
    if (cfg.timerSeconds <= 0) return;
    stopTimerInterval();
    if (timerRemaining <= 0) timerRemaining = cfg.timerSeconds;
    timerRunning = true;
    renderTimerUI();
    scheduleLiveCloudSync(250);
    timerIntervalId = setInterval(function () {
      timerRemaining = Math.max(0, timerRemaining - 1);
      if (timerRemaining > 0 && timerRemaining <= 5 && AUDIO && typeof AUDIO.playTimerTick === 'function') {
        AUDIO.playTimerTick();
      }
      renderTimerUI();
      if (timerRemaining <= 0) {
        stopTimerInterval();
        if (AUDIO && typeof AUDIO.playTimerEnd === 'function') AUDIO.playTimerEnd();
        renderTimerUI();
        showToast('Tiempo agotado.');
        if (cfg.autoAdvanceOnTimeout && state.players.length >= 2) {
          advanceTurn();
        }
      }
    }, 1000);
  }

  function pauseTimer() {
    stopTimerInterval();
    renderTimerUI();
    scheduleLiveCloudSync(250);
  }

  function resetTimer(autoStart) {
    const cfg = ensureTableConfig();
    stopTimerInterval();
    timerRemaining = cfg.timerSeconds;
    renderTimerUI();
    if (autoStart && cfg.timerSeconds > 0) startTimer();
    else scheduleLiveCloudSync(250);
  }

  function advanceTurn() {
    if (state.players.length < 2) return;
    const cfg = ensureTableConfig();
    state.turnIdx = (state.turnIdx + 1) % state.players.length;
    if (state.turnIdx === 0) {
      cfg.round = (cfg.round || 1) + 1;
      showToast('Inicia Ronda ' + cfg.round + '.');
    }
    saveState();
    renderPlayers();
    if (cfg.timerSeconds > 0) resetTimer(Boolean(cfg.autoStartTimer));
    AUDIO.playClick();
  }

  function resetMatchAll() {
    const cfg = ensureTableConfig();
    if (TABLE && typeof TABLE.resetTableMatch === 'function') {
      const res = TABLE.resetTableMatch(state.players, cfg);
      state.players = res.players;
      state.table = res.table;
      state.turnIdx = res.turnIdx;
    } else {
      state.table.round = 1;
      state.turnIdx = 0;
      state.players.forEach(function (p) {
        p.score = 0;
        p.lastRoll = null;
        p.hp = cfg.startingHp;
        p.maxHp = cfg.startingHp;
      });
    }
    resetTimer(false);
    saveState();
    renderPlayers();
    AUDIO.playRemove();
    showToast('Partida reiniciada: Ronda 1.');
  }

  function openTableModal() {
    renderTableModal();
    if (el.tableModeModal) {
      el.tableModeModal.classList.remove('hidden');
      el.tableModeModal.classList.add('flex');
    }
  }

  function closeTableModal() {
    if (el.tableModeModal) {
      el.tableModeModal.classList.add('hidden');
      el.tableModeModal.classList.remove('flex');
    }
  }

  function renderTableModal() {
    const cfg = ensureTableConfig();
    const preset = getActiveGamePreset();
    const quickStep = preset.quickStep || 1;
    renderPresetButtons();
    const active = getActivePlayer();
    if (el.tableRoundBadge) el.tableRoundBadge.textContent = 'Ronda ' + (cfg.round || 1);
    if (el.tableActiveTurnLabel) el.tableActiveTurnLabel.textContent = active ? active.name : 'Sin jugadores';
    if (el.tableAutostartToggle) el.tableAutostartToggle.checked = Boolean(cfg.autoStartTimer);
    if (el.tableAutoadvanceToggle) el.tableAutoadvanceToggle.checked = Boolean(cfg.autoAdvanceOnTimeout);
    if (el.tableAutonextToggle) el.tableAutonextToggle.checked = Boolean(cfg.autoNextTurn);
    if (el.tableNextTurnBtn) el.tableNextTurnBtn.disabled = state.players.length < 2;
    if (el.tableHpPresetsWrap) el.tableHpPresetsWrap.classList.toggle('hidden', !cfg.hpMode);
    renderPresetButtons();

    if (el.tableLeaderPill) {
      const lb = TABLE ? TABLE.getLeaderboard(state.players, cfg.hpMode) : [];
      el.tableLeaderPill.textContent = lb.length ? ('Líder: ' + lb[0].name + ' (' + formatPlayerScore(lb[0].score) + ')') : 'Sin líder';
    }

    if (el.tableHpModeRow) {
      el.tableHpModeRow.innerHTML = [
        { val: true, label: 'Vida + Puntos' },
        { val: false, label: 'Solo Puntos' },
      ].map(function (opt) {
        const isAct = Boolean(cfg.hpMode) === opt.val;
        return '<button type="button" class="rpg-pill-btn' + (isAct ? ' is-active' : '') + '" data-set-hpmode="' + (opt.val ? '1' : '0') + '">' + opt.label + '</button>';
      }).join('');
    }
    if (el.tableHpPresetsRow && TABLE) {
      el.tableHpPresetsRow.innerHTML = TABLE.HP_PRESETS.map(function (hpVal) {
        const isAct = cfg.startingHp === hpVal;
        return '<button type="button" class="rpg-pill-btn' + (isAct ? ' is-active' : '') + '" data-set-starthp="' + hpVal + '">' + hpVal + ' HP</button>';
      }).join('');
    }

    renderTimerUI();

    if (!el.tablePlayersGrid || !el.tablePlayersEmpty) return;
    el.tablePlayersEmpty.classList.toggle('hidden', state.players.length > 0);
    const steps = preset.scoreSteps || [-5, -1, 1, 5];
    const fmtStep = function (d) {
      if (preset.id === 'bank') return (d > 0 ? '+$' : '-$') + Math.abs(d);
      return (d > 0 ? '+' : '') + d;
    };
    el.tablePlayersGrid.innerHTML = state.players.map(function (rawP, idx) {
      const p = TABLE ? TABLE.sanitizePlayer(rawP, idx, cfg.startingHp) : rawP;
      const isTurn = idx === state.turnIdx;
      const hpPct = TABLE ? TABLE.getHpPercent(p) : 100;
      const isKo = cfg.hpMode && p.hp <= 0;
      const hpBarClass = 'hp-bar-fill' + (hpPct <= 25 ? ' is-critical' : (hpPct <= 50 ? ' is-low' : ''));
      return (
        '<div class="table-player-card' + (isTurn ? ' is-turn' : '') + (isKo ? ' is-ko' : '') + '" style="--player-color:' + escapeHtml(p.color || '#22d3ee') + ';">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<button type="button" class="flex items-center gap-2 min-w-0 flex-1 text-left" data-select-player="' + idx + '">' +
              '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + escapeHtml(p.color || '#22d3ee') + ';"></span>' +
              '<span class="text-sm font-black text-white truncate">' + escapeHtml(p.name) + '</span>' +
            '</button>' +
            '<div class="flex items-center gap-1 shrink-0">' +
              (isTurn ? '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">Turno</span>' : '') +
              (isKo ? '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-400/45">KO</span>' : '') +
              '<button type="button" data-rm-player="' + escapeHtml(p.id) + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition" aria-label="Quitar jugador">' +
                '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="space-y-1.5">' +
            '<div class="flex items-center justify-between text-[10px] font-bold text-slate-400">' +
              '<span>' + escapeHtml(preset.scoreLabel || 'Puntos') + '</span>' +
              '<span class="text-sm font-black text-emerald-300 tabular-nums">' + escapeHtml(formatPlayerScore(p.score)) + '</span>' +
            '</div>' +
            '<div class="grid grid-cols-4 gap-1">' +
              steps.map(function (d) {
                const isPos = d > 0;
                const cls = isPos
                  ? 'py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-[10px] font-extrabold transition'
                  : 'py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-extrabold transition';
                return '<button type="button" data-score-id="' + escapeHtml(p.id) + '" data-score-delta="' + d + '" class="' + cls + '">' + fmtStep(d) + '</button>';
              }).join('') +
            '</div>' +
            (preset.bonusAction
              ? '<button type="button" data-score-id="' + escapeHtml(p.id) + '" data-score-delta="' + preset.bonusAction.delta + '" class="w-full py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[10px] font-extrabold transition">' + escapeHtml(preset.bonusAction.label) + '</button>'
              : '') +
          '</div>' +
          (cfg.hpMode
            ? '<div class="space-y-1.5 pt-1 border-t border-slate-800/80">' +
                '<div class="flex items-center justify-between text-[10px] font-bold text-slate-400">' +
                  '<span>Vida (HP)</span>' +
                  '<span class="text-xs font-black tabular-nums ' + (p.hp <= 0 ? 'text-rose-300' : 'text-white') + '">' + p.hp + ' / ' + p.maxHp + '</span>' +
                '</div>' +
                '<div class="hp-bar-track"><div class="' + hpBarClass + '" style="width:' + hpPct + '%;"></div></div>' +
                '<div class="grid grid-cols-4 gap-1">' +
                  '<button type="button" data-hp-id="' + escapeHtml(p.id) + '" data-hp-delta="-5" class="py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-[11px] font-extrabold transition">-5</button>' +
                  '<button type="button" data-hp-id="' + escapeHtml(p.id) + '" data-hp-delta="-1" class="py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-200 text-[11px] font-extrabold transition">-1</button>' +
                  '<button type="button" data-hp-id="' + escapeHtml(p.id) + '" data-hp-delta="1" class="py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 text-[11px] font-extrabold transition">+1</button>' +
                  '<button type="button" data-hp-id="' + escapeHtml(p.id) + '" data-hp-delta="5" class="py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 text-[11px] font-extrabold transition">+5</button>' +
                '</div>' +
              '</div>'
            : '') +
        '</div>'
      );
    }).join('');
  }

  function renderPlayers() {
    const cfg = ensureTableConfig();
    const preset = getActiveGamePreset();
    const quickStep = preset.quickStep || 1;
    renderPresetButtons();
    const active = getActivePlayer();
    el.currentPlayerName.textContent = active ? active.name : 'Sin jugadores';
    el.activeTurnPill.textContent = active ? ('Turno de: ' + active.name) : 'Modo libre (sin turnos)';
    if (el.roundPill) el.roundPill.textContent = 'Ronda ' + (cfg.round || 1);
    if (el.hpModeToggle) el.hpModeToggle.checked = Boolean(cfg.hpMode);
    el.playersEmpty.classList.toggle('hidden', state.players.length > 0);
    el.nextTurnBtn.disabled = state.players.length < 2;
    el.rollInitiativeBtn.disabled = state.players.length < 2 || isBusy;
    if (el.clearPlayersBtn) el.clearPlayersBtn.disabled = state.players.length === 0;

    el.playersList.innerHTML = state.players.map(function (rawP, idx) {
      const p = TABLE ? TABLE.sanitizePlayer(rawP, idx, cfg.startingHp) : rawP;
      const isTurn = idx === state.turnIdx;
      const hpPct = TABLE ? TABLE.getHpPercent(p) : 100;
      const isKo = cfg.hpMode && p.hp <= 0;
      const hpBarClass = 'hp-bar-fill' + (hpPct <= 25 ? ' is-critical' : (hpPct <= 50 ? ' is-low' : ''));
      return (
        '<div class="px-3 py-2 rounded-xl border transition space-y-1.5 ' + (isTurn ? 'bg-indigo-500/15 border-cyan-400/45' : 'bg-slate-900/85 border-slate-800') + (isKo ? ' opacity-65' : '') + '">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<button type="button" class="flex items-center gap-2 min-w-0 flex-1 text-left" data-select-player="' + idx + '">' +
              '<span class="w-2 h-2 rounded-full shrink-0 ' + (isTurn ? 'animate-pulse' : '') + '" style="background:' + escapeHtml(p.color || '#22d3ee') + ';"></span>' +
              '<span class="text-xs sm:text-sm font-bold ' + (isTurn ? 'text-white' : 'text-slate-300') + ' truncate">' + escapeHtml(p.name) + '</span>' +
              (isKo ? '<span class="text-[9px] font-black uppercase px-1 rounded bg-rose-500/20 text-rose-200 shrink-0">KO</span>' : '') +
              (p.lastRoll !== null && p.lastRoll !== undefined
                ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-800 text-cyan-200 tabular-nums shrink-0">' + p.lastRoll + '</span>'
                : '') +
            '</button>' +
            '<div class="flex items-center gap-1 shrink-0">' +
              '<button type="button" data-score-id="' + escapeHtml(p.id) + '" data-score-delta="' + (-quickStep) + '" class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black">-</button>' +
              '<span class="min-w-[32px] px-0.5 text-center text-xs font-black text-emerald-300 tabular-nums">' + escapeHtml(formatPlayerScore(p.score)) + '</span>' +
              '<button type="button" data-score-id="' + escapeHtml(p.id) + '" data-score-delta="' + quickStep + '" class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black">+</button>' +
              '<button type="button" data-rm-player="' + escapeHtml(p.id) + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition ml-0.5" aria-label="Quitar jugador">' +
                '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          (cfg.hpMode
            ? '<div class="flex items-center gap-2">' +
                '<span class="text-[9px] font-extrabold uppercase text-slate-400 w-5 shrink-0">HP</span>' +
                '<div class="hp-bar-track flex-1"><div class="' + hpBarClass + '" style="width:' + hpPct + '%;"></div></div>' +
                '<button type="button" data-hp-id="' + escapeHtml(p.id) + '" data-hp-delta="-1" class="w-5 h-5 rounded bg-slate-800 hover:bg-rose-500/25 text-rose-200 text-[10px] font-black leading-none">-</button>' +
                '<span class="min-w-[34px] text-center text-[10px] font-black tabular-nums ' + (p.hp <= 0 ? 'text-rose-300' : 'text-slate-200') + '">' + p.hp + '/' + p.maxHp + '</span>' +
                '<button type="button" data-hp-id="' + escapeHtml(p.id) + '" data-hp-delta="1" class="w-5 h-5 rounded bg-slate-800 hover:bg-cyan-500/25 text-cyan-200 text-[10px] font-black leading-none">+</button>' +
              '</div>'
            : '') +
        '</div>'
      );
    }).join('');

    if (el.tableModeModal && !el.tableModeModal.classList.contains('hidden')) {
      renderTableModal();
    }
  }

  function closeDeckSelectorMenu() {
    if (el.deckSelectorMenu) el.deckSelectorMenu.classList.add('hidden');
    if (el.deckSelectorTrigger) el.deckSelectorTrigger.setAttribute('aria-expanded', 'false');
    if (el.deckSelectorChevron) el.deckSelectorChevron.style.transform = '';
  }

  function toggleDeckSelectorMenu() {
    if (!el.deckSelectorMenu) return;
    const willOpen = el.deckSelectorMenu.classList.contains('hidden');
    el.deckSelectorMenu.classList.toggle('hidden', !willOpen);
    if (el.deckSelectorTrigger) el.deckSelectorTrigger.setAttribute('aria-expanded', String(willOpen));
    if (el.deckSelectorChevron) el.deckSelectorChevron.style.transform = willOpen ? 'rotate(180deg)' : '';
  }

  function getAllDecks() {
    return Array.isArray(state.decks) ? state.decks : [];
  }

  function getActiveDeck() {
    if (state.activeDeckId === 'all') return null;
    const list = getAllDecks();
    return list.find(function (d) { return d.id === state.activeDeckId; }) || (list[0] || null);
  }

  function getActiveDeckCards() {
    const out = [];
    if (state.activeDeckId === 'all') {
      getAllDecks().forEach(function (deck) {
        (deck.cards || []).forEach(function (c) {
          out.push({ deckId: deck.id, deckName: deck.name, color: deck.color || '#22d3ee', id: c.id, text: c.text });
        });
      });
      return out;
    }
    const active = getActiveDeck();
    if (!active) return out;
    (active.cards || []).forEach(function (c) {
      out.push({ deckId: active.id, deckName: active.name, color: active.color || '#22d3ee', id: c.id, text: c.text });
    });
    return out;
  }

  function isCardDrawn(deckId, cardId) {
    const map = state.drawnCardIds || {};
    return Array.isArray(map[deckId]) && map[deckId].indexOf(cardId) !== -1;
  }

  function markCardDrawn(deckId, cardId) {
    if (!state.drawnCardIds || typeof state.drawnCardIds !== 'object') state.drawnCardIds = {};
    if (!Array.isArray(state.drawnCardIds[deckId])) state.drawnCardIds[deckId] = [];
    if (state.drawnCardIds[deckId].indexOf(cardId) === -1) state.drawnCardIds[deckId].push(cardId);
  }

  function resetActiveDeckDrawn(silent) {
    if (!state.drawnCardIds || typeof state.drawnCardIds !== 'object') state.drawnCardIds = {};
    if (state.activeDeckId === 'all') {
      state.drawnCardIds = {};
    } else {
      const active = getActiveDeck();
      if (active) delete state.drawnCardIds[active.id];
    }
    saveState();
    renderChallenges();
    if (!silent) {
      AUDIO.playAdd();
      showToast('Mazo barajado: todas las cartas están disponibles.');
    }
  }

  function renderDeckSelector() {
    const list = getAllDecks();
    const active = state.activeDeckId === 'all' ? null : getActiveDeck();
    const totalAll = list.reduce(function (s, d) { return s + ((d.cards && d.cards.length) || 0); }, 0);

    if (el.deckSelectorDot) {
      el.deckSelectorDot.style.background = active ? (active.color || '#22d3ee') : '#38bdf8';
    }
    if (el.deckSelectorLabel) {
      el.deckSelectorLabel.textContent = active ? active.name : 'Todos los mazos';
    }
    if (el.deckSelectorCount) {
      const cnt = active ? ((active.cards && active.cards.length) || 0) : totalAll;
      el.deckSelectorCount.textContent = cnt + (cnt === 1 ? ' reto' : ' retos');
    }
    if (el.editDeckBtn) el.editDeckBtn.disabled = !active;
    if (el.shareDeckBtn) el.shareDeckBtn.disabled = !active || !(active.cards && active.cards.length);

    if (!el.deckSelectorOptions) return;
    const allActive = state.activeDeckId === 'all';
    const itemsHtml = [
      '<button type="button" class="deck-selector-option' + (allActive ? ' is-active' : '') + '" role="option" data-pick-deck="all" style="--deck-color:#38bdf8;">' +
        '<div class="min-w-0 flex-1">' +
          '<div class="flex items-center gap-1.5">' +
            '<span class="w-2 h-2 rounded-full bg-sky-400 shrink-0"></span>' +
            '<span class="text-xs font-black text-white truncate">Todos los mazos</span>' +
          '</div>' +
          '<p class="text-[10px] text-slate-400 truncate pl-3.5">Mezcla las cartas de todos tus mazos</p>' +
        '</div>' +
        '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-sky-200 shrink-0">' + totalAll + '</span>' +
      '</button>',
    ];

    list.forEach(function (deck) {
      const isAct = active && active.id === deck.id;
      const count = (deck.cards && deck.cards.length) || 0;
      const theme = DECKS ? DECKS.getTheme(deck.theme) : { label: 'Mazo' };
      itemsHtml.push(
        '<button type="button" class="deck-selector-option' + (isAct ? ' is-active' : '') + '" role="option" data-pick-deck="' + escapeHtml(deck.id) + '" style="--deck-color:' + escapeHtml(deck.color || '#22d3ee') + ';">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex items-center gap-1.5">' +
              '<span class="w-2 h-2 rounded-full shrink-0" style="background:' + escapeHtml(deck.color || '#22d3ee') + ';"></span>' +
              '<span class="text-xs font-black text-white truncate">' + escapeHtml(deck.name) + '</span>' +
            '</div>' +
            '<p class="text-[10px] text-slate-400 truncate pl-3.5">' + escapeHtml(deck.desc || theme.label) + '</p>' +
          '</div>' +
          '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-cyan-200 shrink-0">' + count + '</span>' +
        '</button>'
      );
    });
    el.deckSelectorOptions.innerHTML = itemsHtml.join('');
  }

  function renderChallenges() {
    renderDeckSelector();
    if (el.autoChallengeToggle) el.autoChallengeToggle.checked = Boolean(state.autoChallenge);
    if (el.noRepeatDeckToggle) el.noRepeatDeckToggle.checked = state.noRepeatDeck !== false;

    const cards = getActiveDeckCards();
    const availableCount = state.noRepeatDeck !== false
      ? cards.filter(function (c) { return !isCardDrawn(c.deckId, c.id); }).length
      : cards.length;
    if (el.deckRemainingPill) {
      el.deckRemainingPill.textContent = availableCount + ' / ' + cards.length;
    }

    if (!el.challengesList) return;
    if (!cards.length) {
      el.challengesList.innerHTML = '<p class="py-6 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-800">Este mazo está vacío. Añade un reto abajo o pulsa <strong>Editar</strong>.</p>';
      return;
    }

    el.challengesList.innerHTML = cards.map(function (c) {
      const drawn = state.noRepeatDeck !== false && isCardDrawn(c.deckId, c.id);
      return (
        '<div class="flex items-start justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-800 ' + (drawn ? 'card-drawn' : '') + '">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex items-center gap-1.5 mb-1">' +
              '<span class="inline-block w-1.5 h-1.5 rounded-full shrink-0" style="background:' + escapeHtml(c.color) + ';"></span>' +
              '<span class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 truncate">' + escapeHtml(c.deckName) + '</span>' +
              (drawn ? '<span class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 uppercase">Usada</span>' : '') +
            '</div>' +
            '<p class="text-xs text-slate-200 leading-snug break-words">' + escapeHtml(c.text) + '</p>' +
          '</div>' +
          '<button type="button" data-rm-card-deck="' + escapeHtml(c.deckId) + '" data-rm-card-id="' + escapeHtml(c.id) + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition shrink-0" aria-label="Eliminar reto">' +
            '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
          '</button>' +
        '</div>'
      );
    }).join('');
  }

  function renderDeckThemePills() {
    if (!el.deckThemeRow || !DECKS) return;
    el.deckThemeRow.innerHTML = DECKS.DECK_THEMES.map(function (t) {
      const active = deckDraftTheme === t.id;
      return (
        '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-draft-deck-theme="' + escapeHtml(t.id) + '">' +
          '<span class="w-2 h-2 rounded-full" style="background:' + t.color + ';"></span>' +
          '<span>' + escapeHtml(t.label) + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function updateDeckCardsCounter() {
    if (!el.deckCardsTextarea || !el.deckCardsCount || !DECKS) return;
    const count = DECKS.parseBulkCards(el.deckCardsTextarea.value).length;
    el.deckCardsCount.textContent = count + ' / ' + DECKS.MAX_CARDS_PER_DECK;
  }

  function openDeckEditorModal(deckToEdit) {
    closeDeckSelectorMenu();
    if (!el.deckEditorModal || !DECKS) return;
    const isEdit = Boolean(deckToEdit && deckToEdit.id);
    if (el.deckEditorTitle) el.deckEditorTitle.textContent = isEdit ? 'Editar mazo de retos' : 'Nuevo mazo de retos';
    if (el.deckIdInput) el.deckIdInput.value = isEdit ? deckToEdit.id : '';
    if (el.deckNameInput) el.deckNameInput.value = isEdit ? deckToEdit.name : '';
    if (el.deckDescInput) el.deckDescInput.value = isEdit ? (deckToEdit.desc || '') : '';
    deckDraftTheme = isEdit ? DECKS.sanitizeTheme(deckToEdit.theme) : 'fiesta';
    if (el.deckCardsTextarea) {
      el.deckCardsTextarea.value = isEdit
        ? (deckToEdit.cards || []).map(function (c) { return c.text; }).join('\n')
        : '';
    }
    if (el.deckEditorDeleteBtn) el.deckEditorDeleteBtn.classList.toggle('hidden', !isEdit);
    renderDeckThemePills();
    updateDeckCardsCounter();
    el.deckEditorModal.classList.remove('hidden');
    el.deckEditorModal.classList.add('flex');
    if (el.deckNameInput) setTimeout(function () { el.deckNameInput.focus(); }, 40);
  }

  function closeDeckEditorModal() {
    if (!el.deckEditorModal) return;
    el.deckEditorModal.classList.add('hidden');
    el.deckEditorModal.classList.remove('flex');
  }

  function shareDeckByLink(deck) {
    if (!DECKS || !deck) return;
    const res = DECKS.buildShareUrl(deck, window.location.href);
    if (!res.ok) {
      showToast(res.error || 'El mazo no tiene retos para compartir.');
      return;
    }
    STORAGE.copyTextReliable(res.url).then(function (ok) {
      if (ok) {
        AUDIO.playAdd();
        showToast('Enlace del mazo copiado (' + res.cardCount + ' retos).');
      } else {
        showToast('No se pudo copiar el enlace.');
      }
    });
  }

  function checkIncomingSharedDeck() {
    if (!DECKS) return;
    const decoded = DECKS.extractDeckFromHash(window.location.hash);
    if (!decoded) return;
    sharedDeckPreview = decoded;
    if (el.sharedDeckLabel) {
      el.sharedDeckLabel.textContent = decoded.name + ' (' + decoded.cards.length + (decoded.cards.length === 1 ? ' reto)' : ' retos)');
    }
    if (el.sharedDeckBanner) el.sharedDeckBanner.classList.remove('hidden');
    showToast('Mazo compartido listo para guardar: ' + decoded.name);
  }

  function clearSharedDeckHash() {
    try {
      if (window.history && typeof window.history.replaceState === 'function') {
        const cleanUrl = window.location.href.split('#')[0];
        window.history.replaceState(null, '', cleanUrl);
      }
    } catch (_) {}
  }

  function renderHistory() {
    const h = state.history;
    el.statRolls.textContent = String(h.length);
    el.copyRollBtn.disabled = !lastRollEntry && !h.length;

    if (!h.length) {
      el.statAvg.textContent = '—';
      el.statMax.textContent = '—';
      el.statCrits.textContent = '0';
      el.historyList.innerHTML = '';
      el.historyEmpty.classList.remove('hidden');
      return;
    }

    el.historyEmpty.classList.add('hidden');
    const sum = h.reduce(function (acc, e) { return acc + (Number(e.total) || 0); }, 0);
    const maxVal = h.reduce(function (acc, e) { return Math.max(acc, Number(e.total) || 0); }, -Infinity);
    const crits = h.filter(function (e) { return e.crit; }).length;
    el.statAvg.textContent = (sum / h.length).toFixed(1);
    el.statMax.textContent = String(maxVal);
    el.statCrits.textContent = String(crits);

    el.historyList.innerHTML = h.map(function (e) {
      const isJengaOnly = Array.isArray(e.dice) && e.dice.length > 0 && e.dice.every(function (d) { return d.sides === 'jenga'; });
      const diceStr = (e.dice || []).map(function (d) {
        if (d.sides === 'jenga') return 'Jenga: ' + getJengaFaceInfo(d.value).name;
        return d.dropped ? ('~D' + d.sides + ':' + d.value + '~') : ('D' + d.sides + ':' + d.value);
      }).join(' · ');
      const modStr = !isJengaOnly && e.modifier ? (e.modifier > 0 ? ' +' + e.modifier : ' ' + e.modifier) : '';
      const bonusStr = !isJengaOnly && e.critBonus > 0 ? (' [+' + e.critBonus + ' Crit]') : '';
      const mainLabel = isJengaOnly ? getJengaFaceInfo(e.dice[0].value).name : String(e.total);
      const hasBadges = e.player || e.macroName || (!isJengaOnly && (e.crit || e.fumble || e.dc)) || e.challenge;
      return (
        '<div class="p-2.5 rounded-xl bg-slate-900/85 border border-slate-800 space-y-1">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<span class="text-sm font-black tabular-nums ' + (e.crit && !isJengaOnly ? 'text-emerald-300' : (e.fumble && !isJengaOnly ? 'text-rose-300' : 'text-white')) + '">' + escapeHtml(mainLabel) + '</span>' +
              '<span class="text-[11px] font-semibold text-slate-400 truncate">' + escapeHtml(diceStr + modStr + bonusStr) + '</span>' +
            '</div>' +
            '<span class="text-[10px] text-slate-500 shrink-0">' + escapeHtml(e.time || '') + '</span>' +
          '</div>' +
          (hasBadges
            ? '<div class="flex flex-wrap items-center gap-1.5">' +
                (e.player ? '<span class="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-200 text-[9px] font-bold">' + escapeHtml(e.player) + '</span>' : '') +
                (e.macroName ? '<span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[9px] font-bold">' + escapeHtml(e.macroName) + '</span>' : '') +
                (!isJengaOnly && e.crit ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[9px] font-black uppercase">Crítico</span>' : '') +
                (!isJengaOnly && e.fumble ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[9px] font-black uppercase">Pifia</span>' : '') +
                (!isJengaOnly && e.dc ? '<span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ' + (e.dcPassed ? 'dc-badge-pass' : 'dc-badge-fail') + '">CD ' + e.dc + ' · ' + escapeHtml(e.dcLabel || (e.dcPassed ? 'ÉXITO' : 'FALLO')) + '</span>' : '') +
                (e.challenge ? '<span class="text-[10px] text-slate-300 truncate max-w-full">' + escapeHtml(e.challenge) + '</span>' : '') +
              '</div>'
            : '') +
        '</div>'
      );
    }).join('');
  }

  function closeQuickMacroMenu() {
    if (el.quickMacroMenu) el.quickMacroMenu.classList.add('hidden');
    if (el.quickMacroTrigger) el.quickMacroTrigger.setAttribute('aria-expanded', 'false');
    if (el.quickMacroChevron) el.quickMacroChevron.style.transform = '';
  }

  function toggleQuickMacroMenu() {
    if (!el.quickMacroMenu) return;
    const willOpen = el.quickMacroMenu.classList.contains('hidden');
    el.quickMacroMenu.classList.toggle('hidden', !willOpen);
    if (el.quickMacroTrigger) el.quickMacroTrigger.setAttribute('aria-expanded', String(willOpen));
    if (el.quickMacroChevron) el.quickMacroChevron.style.transform = willOpen ? 'rotate(180deg)' : '';
  }

  function openRpgGuideModal() {
    closeQuickMacroMenu();
    if (!el.rpgGuideModal) return;
    el.rpgGuideModal.classList.remove('hidden');
    el.rpgGuideModal.classList.add('flex');
  }

  function closeRpgGuideModal() {
    if (!el.rpgGuideModal) return;
    el.rpgGuideModal.classList.add('hidden');
    el.rpgGuideModal.classList.remove('flex');
  }

  function renderQuickMacros() {
    if (!el.quickMacroOptions || !MACROS) return;
    const pinned = (state.macros || []).filter(function (m) { return m && m.pinned !== false; });
    const list = pinned.length ? pinned : (state.macros || []);
    if (el.quickMacroTriggerLabel) {
      el.quickMacroTriggerLabel.textContent = list.length
        ? ('Tiradas rápidas (' + list.length + ')')
        : 'Tiradas rápidas (0)';
    }
    if (!list.length) {
      el.quickMacroOptions.innerHTML = '<p class="px-3 py-4 text-center text-[11px] text-slate-400">Aún no hay tiradas guardadas. Pulsa <strong>+ Nueva tirada</strong>.</p>';
      return;
    }
    el.quickMacroOptions.innerHTML = list.map(function (m) {
      const cat = MACROS.getCategory(m.cat);
      const human = MACROS.describeFormulaHuman(m.formula, m.mode, m.keepCount, m.dc) || m.formula;
      return (
        '<button type="button" class="quick-macro-option" role="option" data-run-macro="' + escapeHtml(m.id) + '" style="--macro-color:' + cat.color + ';">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex items-center gap-1.5">' +
              '<span class="w-2 h-2 rounded-full shrink-0" style="background:' + cat.color + ';"></span>' +
              '<span class="text-xs font-black text-white truncate">' + escapeHtml(m.name) + '</span>' +
            '</div>' +
            '<p class="text-[10px] text-slate-400 truncate mt-0.5 pl-3.5">' + escapeHtml(human) + '</p>' +
          '</div>' +
          '<span class="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700/80 text-cyan-200 shrink-0">' + escapeHtml(m.formula) + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function renderRpgRules() {
    if (!MACROS) return;
    if (el.rpgCritThresholdRow) {
      el.rpgCritThresholdRow.innerHTML = MACROS.CRIT_THRESHOLDS.map(function (t) {
        const active = (state.critThreshold || 20) === t;
        const label = t === 20 ? 'Solo 20' : (t === 19 ? '19 o 20' : '18 a 20');
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-set-crit-th="' + t + '">' + label + '</button>';
      }).join('');
    }
    if (el.rpgCritRuleRow) {
      el.rpgCritRuleRow.innerHTML = MACROS.CRIT_RULES.map(function (r) {
        const active = (state.critRule || 'standard') === r.id;
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-set-crit-rule="' + escapeHtml(r.id) + '" title="' + escapeHtml(r.desc) + '">' + escapeHtml(r.label) + '</button>';
      }).join('');
    }
    if (el.dcValue) {
      el.dcValue.textContent = state.targetDC ? ('CD ' + state.targetDC) : 'Off';
    }
  }

  function renderMacros() {
    if (!MACROS) return;
    renderQuickMacros();
    renderRpgRules();

    if (el.macroCatFilterRow) {
      const filters = [{ id: 'all', label: 'Todas' }].concat(MACROS.CATEGORIES);
      el.macroCatFilterRow.innerHTML = filters.map(function (c) {
        const active = macroCatFilter === c.id;
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-filter-macro-cat="' + escapeHtml(c.id) + '">' + escapeHtml(c.label) + '</button>';
      }).join('');
    }

    if (!el.macrosList) return;
    const list = (state.macros || []).filter(function (m) {
      return macroCatFilter === 'all' || m.cat === macroCatFilter;
    });
    if (el.macrosEmpty) el.macrosEmpty.classList.toggle('hidden', list.length > 0);
    if (!list.length) {
      el.macrosList.innerHTML = '';
      return;
    }

    el.macrosList.innerHTML = list.map(function (m) {
      const cat = MACROS.getCategory(m.cat);
      const rule = MACROS.getCritRule(m.critRule);
      const meta = [m.formula];
      if (m.mode === 'adv') meta.push('Ventaja');
      else if (m.mode === 'dis') meta.push('Desventaja');
      else if (m.mode === 'kh') meta.push('Mejores ' + (m.keepCount || 1));
      else if (m.mode === 'kl') meta.push('Menores ' + (m.keepCount || 1));
      if (m.critThreshold && m.critThreshold < 20) meta.push('Crit ' + m.critThreshold + '+');
      if (m.critRule && m.critRule !== 'standard') meta.push(rule.label);
      if (m.dc) meta.push('CD ' + m.dc);

      const human = MACROS.describeFormulaHuman(m.formula, m.mode, m.keepCount, m.dc) || meta.join(' · ');
      return (
        '<div class="macro-card space-y-2" style="--macro-color:' + cat.color + ';">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="min-w-0 flex-1">' +
              '<div class="flex items-center gap-1.5">' +
                '<span class="w-2 h-2 rounded-full shrink-0" style="background:' + cat.color + ';"></span>' +
                '<p class="text-xs font-black text-white truncate">' + escapeHtml(m.name) + '</p>' +
                '<span class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">' + escapeHtml(cat.label) + '</span>' +
              '</div>' +
              '<p class="text-[11px] font-semibold text-slate-300 mt-1 leading-snug">' + escapeHtml(human) + '</p>' +
              '<p class="text-[10px] font-semibold text-cyan-300/80 mt-0.5 truncate">' + escapeHtml(meta.join(' · ')) + '</p>' +
            '</div>' +
            '<div class="flex items-center gap-1 shrink-0">' +
              '<button type="button" data-pin-macro="' + escapeHtml(m.id) + '" class="p-1.5 rounded-lg border text-[10px] font-bold transition ' + (m.pinned ? 'bg-amber-500/20 border-amber-400/45 text-amber-200' : 'bg-slate-900 border-slate-700 text-slate-500 hover:text-slate-200') + '" title="' + (m.pinned ? 'Quitar de barra rápida' : 'Fijar en barra rápida') + '" aria-label="Fijar macro">' +
                '<svg class="w-3 h-3 pointer-events-none" viewBox="0 0 24 24" fill="' + (m.pinned ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>' +
              '</button>' +
              '<button type="button" data-edit-macro="' + escapeHtml(m.id) + '" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition" title="Editar macro" aria-label="Editar macro">' +
                '<svg class="w-3 h-3 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>' +
              '</button>' +
              '<button type="button" data-rm-macro="' + escapeHtml(m.id) + '" class="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-400/40 text-slate-400 hover:text-rose-200 transition" title="Eliminar macro" aria-label="Eliminar macro">' +
                '<svg class="w-3 h-3 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            '<button type="button" data-run-macro="' + escapeHtml(m.id) + '" class="flex-1 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500/85 to-cyan-500/85 hover:from-indigo-400 hover:to-cyan-400 text-slate-950 text-[11px] font-black transition active:scale-95">Lanzar</button>' +
            '<button type="button" data-load-macro="' + escapeHtml(m.id) + '" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold transition">Cargar</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderMacroModalPills() {
    if (!MACROS) return;
    if (el.macroModalCatRow) {
      el.macroModalCatRow.innerHTML = MACROS.CATEGORIES.map(function (c) {
        const active = macroDraft.cat === c.id;
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-draft-cat="' + escapeHtml(c.id) + '">' + escapeHtml(c.label) + '</button>';
      }).join('');
    }
    if (el.macroModalModeRow) {
      el.macroModalModeRow.innerHTML = MACROS.ROLL_MODES.map(function (m) {
        const active = macroDraft.mode === m.id;
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-draft-mode="' + escapeHtml(m.id) + '">' + escapeHtml(m.label) + '</button>';
      }).join('');
    }
    if (el.macroKeepCountWrap) {
      el.macroKeepCountWrap.classList.toggle('hidden', macroDraft.mode !== 'kh' && macroDraft.mode !== 'kl');
    }
    if (el.macroModalCritRow) {
      el.macroModalCritRow.innerHTML = MACROS.CRIT_THRESHOLDS.map(function (t) {
        const active = macroDraft.critThreshold === t;
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-draft-crit="' + t + '">' + (t === 20 ? '20' : (t + '–20')) + '</button>';
      }).join('');
    }
    if (el.macroModalRuleRow) {
      el.macroModalRuleRow.innerHTML = MACROS.CRIT_RULES.map(function (r) {
        const active = macroDraft.critRule === r.id;
        return '<button type="button" class="rpg-pill-btn' + (active ? ' is-active' : '') + '" data-draft-rule="' + escapeHtml(r.id) + '" title="' + escapeHtml(r.desc) + '">' + escapeHtml(r.label) + '</button>';
      }).join('');
    }
  }

  function updateFormulaFeedback(inputEl, feedbackEl) {
    if (!inputEl || !feedbackEl || !MACROS) return;
    const val = inputEl.value.trim();
    if (!val) {
      feedbackEl.className = 'text-[10px] font-semibold text-slate-400';
      feedbackEl.textContent = 'Escribe los dados que quieres lanzar y aquí verás la explicación.';
      return;
    }
    const parsed = MACROS.parseFormula(val);
    if (parsed.ok) {
      feedbackEl.className = 'text-[10px] font-semibold text-emerald-300';
      const human = MACROS.describeFormulaHuman(parsed);
      feedbackEl.textContent = 'Tirada: ' + (human || parsed.normalized);
    } else {
      feedbackEl.className = 'text-[10px] font-semibold text-rose-300';
      feedbackEl.textContent = parsed.error;
    }
  }

  function openMacroModal(macroToEdit, prefillFormula) {
    if (!el.macroModal || !MACROS) return;
    const isEdit = Boolean(macroToEdit && macroToEdit.id);
    if (el.macroModalTitle) el.macroModalTitle.textContent = isEdit ? 'Editar macro RPG' : 'Nueva macro RPG';
    if (el.macroIdInput) el.macroIdInput.value = isEdit ? macroToEdit.id : '';
    if (el.macroNameInput) el.macroNameInput.value = isEdit ? macroToEdit.name : '';
    if (el.macroFormulaInput) {
      el.macroFormulaInput.value = isEdit ? macroToEdit.formula : (prefillFormula || '1d20+5');
    }
    if (el.macroKeepCountInput) {
      el.macroKeepCountInput.value = String(isEdit ? (macroToEdit.keepCount || 1) : 1);
    }
    if (el.macroDcInput) {
      el.macroDcInput.value = isEdit && macroToEdit.dc ? String(macroToEdit.dc) : '';
    }
    if (el.macroPinnedToggle) {
      el.macroPinnedToggle.checked = isEdit ? (macroToEdit.pinned !== false) : true;
    }
    macroDraft = {
      cat: isEdit ? MACROS.sanitizeCategory(macroToEdit.cat) : 'ataque',
      mode: isEdit ? MACROS.sanitizeMode(macroToEdit.mode) : 'normal',
      critThreshold: isEdit ? MACROS.sanitizeCritThreshold(macroToEdit.critThreshold) : (state.critThreshold || 20),
      critRule: isEdit ? MACROS.sanitizeCritRule(macroToEdit.critRule) : (state.critRule || 'standard'),
    };
    if (!isEdit && prefillFormula) {
      const p = MACROS.parseFormula(prefillFormula);
      if (p.ok) {
        macroDraft.mode = p.mode;
        if (el.macroKeepCountInput) el.macroKeepCountInput.value = String(p.keepCount || 1);
      }
    }
    renderMacroModalPills();
    updateFormulaFeedback(el.macroFormulaInput, el.macroFormulaFeedback);
    el.macroModal.classList.remove('hidden');
    el.macroModal.classList.add('flex');
    if (el.macroNameInput) setTimeout(function () { el.macroNameInput.focus(); }, 40);
  }

  function closeMacroModal() {
    if (!el.macroModal) return;
    el.macroModal.classList.add('hidden');
    el.macroModal.classList.remove('flex');
  }

  function loadMacroToTray(macro) {
    if (!macro || !MACROS) return;
    const parsed = MACROS.parseFormula(macro.formula);
    if (!parsed.ok) {
      showToast(parsed.error);
      return;
    }
    state.tray = parsed.tray.slice();
    state.modifier = parsed.modifier;
    state.d20Mode = macro.mode || parsed.mode || 'normal';
    state.keepCount = macro.keepCount || parsed.keepCount || 1;
    state.critThreshold = MACROS.sanitizeCritThreshold(macro.critThreshold);
    state.critRule = MACROS.sanitizeCritRule(macro.critRule);
    state.targetDC = MACROS.sanitizeDC(macro.dc);
    saveState();
    renderTray();
    renderMacros();
    ENGINE.setPreviewDice(state.tray);
    AUDIO.playClick();
    showToast('Macro cargada: ' + macro.name);
  }

  function runMacro(macro) {
    if (!macro || !MACROS || isBusy) return;
    const parsed = MACROS.parseFormula(macro.formula);
    if (!parsed.ok) {
      showToast(parsed.error);
      return;
    }
    const mode = macro.mode || parsed.mode || 'normal';
    const keepCount = macro.keepCount || parsed.keepCount || 1;
    state.tray = parsed.tray.slice();
    state.modifier = parsed.modifier;
    state.d20Mode = mode;
    state.keepCount = keepCount;
    renderTray();
    executeRoll({
      tray: parsed.tray,
      modifier: parsed.modifier,
      mode: mode,
      keepCount: keepCount,
      critThreshold: MACROS.sanitizeCritThreshold(macro.critThreshold),
      critRule: MACROS.sanitizeCritRule(macro.critRule),
      dc: MACROS.sanitizeDC(macro.dc),
      macroName: macro.name,
      formula: macro.formula,
    });
  }

  function rollFromFormula(expr) {
    if (!MACROS || isBusy) return;
    const parsed = MACROS.parseFormula(expr);
    if (!parsed.ok) {
      updateFormulaFeedback(el.formulaInput, el.formulaPreview);
      showToast(parsed.error);
      return;
    }
    state.tray = parsed.tray.slice();
    state.modifier = parsed.modifier;
    state.d20Mode = parsed.mode;
    state.keepCount = parsed.keepCount;
    renderTray();
    executeRoll({
      tray: parsed.tray,
      modifier: parsed.modifier,
      mode: parsed.mode,
      keepCount: parsed.keepCount,
      critThreshold: state.critThreshold || 20,
      critRule: state.critRule || 'standard',
      dc: state.targetDC,
      macroName: parsed.normalized,
      formula: parsed.normalized,
    });
  }

  function showChallengeBanner(text) {
    activeChallenge = text;
    el.arenaChallengeText.textContent = text;
    el.arenaChallengeBanner.classList.remove('hidden');
    scheduleLiveCloudSync(350);
  }

  function drawRandomChallenge(silent) {
    const allCards = getActiveDeckCards();
    if (!allCards.length) {
      if (!silent) showToast('No hay retos en este mazo.');
      return null;
    }
    let pool = allCards;
    if (state.noRepeatDeck !== false) {
      pool = allCards.filter(function (c) { return !isCardDrawn(c.deckId, c.id); });
      if (!pool.length) {
        resetActiveDeckDrawn(true);
        pool = allCards;
        showToast('Mazo completado: barajado automáticamente.');
      }
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (state.noRepeatDeck !== false) {
      markCardDrawn(pick.deckId, pick.id);
      saveState();
      renderChallenges();
    }
    showChallengeBanner(pick.text);
    if (!silent) {
      AUDIO.playAdd();
      showToast('Nuevo reto listo.');
    }
    return pick.text;
  }

  function showRollHud(entry) {
    const isJengaOnly = Array.isArray(entry.dice) && entry.dice.length > 0 && entry.dice.every(function (d) { return d.sides === 'jenga'; });
    el.resultHud.classList.remove('hidden');
    el.resultHudCard.className = 'result-hud-card result-pop rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2' +
      (!isJengaOnly && entry.crit ? ' is-crit' : (!isJengaOnly && entry.fumble ? ' is-fumble' : ''));

    if (isJengaOnly) {
      const firstFace = getJengaFaceInfo(entry.dice[0].value);
      el.hudTotal.textContent = entry.dice.length === 1
        ? firstFace.name.toUpperCase()
        : (entry.dice.length + '× JENGA');
      el.hudDiceBreakdown.innerHTML = entry.dice.map(function (d) {
        const f = getJengaFaceInfo(d.value);
        return '<span class="px-2.5 py-0.5 rounded-lg border text-[11px] font-black uppercase" style="background:' + f.hex + '22;border-color:' + f.hex + ';color:' + f.hex + ';">' + escapeHtml(f.name) + '</span>';
      }).join('');
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border';
      el.hudSpecialBadge.style.background = firstFace.hex + '26';
      el.hudSpecialBadge.style.borderColor = firstFace.hex;
      el.hudSpecialBadge.style.color = firstFace.hex;
      el.hudSpecialBadge.textContent = 'Saca bloque ' + firstFace.name;
      return;
    }

    el.hudSpecialBadge.style.background = '';
    el.hudSpecialBadge.style.borderColor = '';
    el.hudSpecialBadge.style.color = '';
    el.hudTotal.textContent = String(entry.total);

    const chips = (entry.dice || []).map(function (d) {
      if (d.sides === 'jenga') {
        const f = getJengaFaceInfo(d.value);
        return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border text-[11px] font-extrabold" style="border-color:' + f.hex + ';color:' + f.hex + ';">Jenga: ' + escapeHtml(f.name) + '</span>';
      }
      const c = ENGINE.getDieColor(d.sides).edge;
      const faded = d.dropped ? 'opacity-40 line-through' : '';
      return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border text-[11px] font-extrabold tabular-nums ' + faded + '" style="border-color:' + c + '66;color:' + c + ';">D' + d.sides + ': ' + d.value + '</span>';
    });
    if (entry.modifier) {
      chips.push('<span class="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-slate-200 tabular-nums">' + (entry.modifier > 0 ? '+' : '') + entry.modifier + '</span>');
    }
    if (entry.critBonus > 0) {
      chips.push('<span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/45 text-[11px] font-black text-emerald-200 tabular-nums">+' + entry.critBonus + ' Crítico</span>');
    }
    el.hudDiceBreakdown.innerHTML = chips.join('');

    const badges = [];
    if (entry.macroName) {
      badges.push(entry.macroName);
    }
    if (entry.dc) {
      const dcCls = entry.dcPassed ? 'dc-badge-pass' : 'dc-badge-fail';
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ' + dcCls;
      el.hudSpecialBadge.textContent = 'CD ' + entry.dc + ' · ' + (entry.dcLabel || (entry.dcPassed ? 'ÉXITO' : 'FALLO'));
    } else if (entry.crit) {
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/50 text-emerald-200';
      el.hudSpecialBadge.textContent = entry.critBonus > 0 ? ('¡Crítico! +' + entry.critBonus) : '¡Crítico!';
    } else if (entry.fumble) {
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/20 border border-rose-400/50 text-rose-200';
      el.hudSpecialBadge.textContent = '¡Pifia!';
    } else if (badges.length) {
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-500/20 border border-indigo-400/40 text-indigo-200';
      el.hudSpecialBadge.textContent = badges[0];
    } else {
      el.hudSpecialBadge.className = 'hidden';
    }
  }

  async function executeRoll(overrideSpec) {
    if (isBusy || ENGINE.isRolling()) return;
    AUDIO.unlock();
    isBusy = true;
    el.rollBtn.disabled = true;

    const spec = overrideSpec && typeof overrideSpec === 'object' ? {
      tray: Array.isArray(overrideSpec.tray) && overrideSpec.tray.length ? overrideSpec.tray.slice() : state.tray.slice(),
      modifier: Number.isFinite(Number(overrideSpec.modifier)) ? Number(overrideSpec.modifier) : state.modifier,
      mode: overrideSpec.mode || 'normal',
      keepCount: overrideSpec.keepCount || 1,
      critThreshold: overrideSpec.critThreshold || state.critThreshold || 20,
      critRule: overrideSpec.critRule || state.critRule || 'standard',
      dc: overrideSpec.dc !== undefined ? overrideSpec.dc : state.targetDC,
      macroName: overrideSpec.macroName || '',
    } : {
      tray: state.tray.slice(),
      modifier: state.modifier,
      mode: state.d20Mode || 'normal',
      keepCount: state.keepCount || 1,
      critThreshold: state.critThreshold || 20,
      critRule: state.critRule || 'standard',
      dc: state.targetDC,
      macroName: '',
    };

    const launchSpecs = MACROS
      ? MACROS.buildLaunchSpecs(spec.tray, spec.mode)
      : ((spec.tray.length === 1 && (spec.mode === 'adv' || spec.mode === 'dis')) ? [spec.tray[0], spec.tray[0]] : spec.tray.slice());

    const liveRollId = 'roll_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const useScheduledLive = Boolean(liveRoomCode && !liveRoomClosed && ROOMS && typeof ENGINE.precomputeRoll === 'function');
    let outcome = null;
    let preComputed = null;

    if (useScheduledLive) {
      if (livePendingRollTimer) {
        clearTimeout(livePendingRollTimer);
        livePendingRollTimer = null;
      }
      preComputed = ENGINE.precomputeRoll(launchSpecs);
      if (!preComputed) {
        isBusy = false;
        el.rollBtn.disabled = false;
        return;
      }
      outcome = { results: preComputed.results, total: preComputed.total };
    } else {
      AUDIO.playShake();
      outcome = await ENGINE.roll(launchSpecs);
      if (!outcome) {
        isBusy = false;
        el.rollBtn.disabled = false;
        return;
      }
    }

    const evaluated = MACROS ? MACROS.evaluateRoll(outcome.results, spec) : {
      dice: outcome.results.slice(),
      modifier: spec.modifier,
      critBonus: 0,
      total: outcome.total + spec.modifier,
      crit: false,
      fumble: false,
      critRule: 'standard',
      critThreshold: 20,
      mode: spec.mode,
      keepCount: spec.keepCount,
      dc: null,
      dcPassed: null,
      dcLabel: '',
    };

    const total = evaluated.total;
    const crit = evaluated.crit;
    const fumble = evaluated.fumble;

    const isJengaOnly = Array.isArray(evaluated.dice) && evaluated.dice.length > 0 && evaluated.dice.every(function (d) { return d.sides === 'jenga'; });
    const playerIdx = state.turnIdx;
    const player = getActivePlayer();
    const cfg = ensureTableConfig();
    const preset = getActiveGamePreset();
    const challengeTxt = state.autoChallenge ? drawRandomChallenge(true) : null;
    const prevLastRoll = player ? player.lastRoll : null;
    const addedScore = (player && !isJengaOnly && preset.addRollToScore !== false) ? total : 0;

    if (player) {
      player.lastRoll = isJengaOnly ? getJengaFaceInfo(evaluated.dice[0].value).name : total;
      if (addedScore !== 0) {
        player.score = (player.score || 0) + addedScore;
      }
    }

    if (cfg.gamePreset === 'trivia' && !timerRunning) {
      if (!useScheduledLive) resetTimer(true);
    }

    const entry = {
      id: 'r_' + Date.now(),
      time: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      dice: evaluated.dice,
      modifier: evaluated.modifier,
      critBonus: evaluated.critBonus,
      critRule: evaluated.critRule,
      critThreshold: evaluated.critThreshold,
      mode: evaluated.mode,
      keepCount: evaluated.keepCount,
      dc: evaluated.dc,
      dcPassed: evaluated.dcPassed,
      dcLabel: evaluated.dcLabel,
      macroName: spec.macroName,
      total: total,
      player: player ? player.name : '',
      challenge: challengeTxt || '',
      crit: crit,
      fumble: fumble,
    };
    lastRollEntry = entry;
    state.history.unshift(entry);
    if (state.history.length > STORAGE.MAX_HISTORY) state.history.length = STORAGE.MAX_HISTORY;

    function finalizeRollUI() {
      // Flujo de turno realista: permanece en el jugador actual hasta que termine su jugada (salvo autoNextTurn)
      if (player && state.players.length >= 2) {
        const prevRound = cfg.round || 1;
        let turnAlreadyAdvanced = false;
        if (cfg.autoNextTurn) {
          state.turnIdx = (playerIdx + 1) % state.players.length;
          if (state.turnIdx === 0) cfg.round = prevRound + 1;
          turnAlreadyAdvanced = true;
          if (cfg.timerSeconds > 0) resetTimer(Boolean(cfg.autoStartTimer));
        }
        const nextPlayer = state.players[turnAlreadyAdvanced ? state.turnIdx : ((playerIdx + 1) % state.players.length)];
        lastTurnRollContext = {
          playerIdx: playerIdx,
          playerId: player.id,
          rollId: entry.id,
          addedScore: addedScore,
          prevLastRoll: prevLastRoll,
          prevRound: prevRound,
          turnAlreadyAdvanced: turnAlreadyAdvanced,
        };
        if (el.jengaFellBtn) {
          el.jengaFellBtn.classList.toggle('hidden', cfg.gamePreset !== 'jenga');
        }
        if (el.turnRepeatText && el.turnRepeatBanner) {
          const rollSummary = isJengaOnly ? getJengaFaceInfo(evaluated.dice[0].value).name : String(total);
          el.turnRepeatText.textContent = turnAlreadyAdvanced
            ? ('Tirada de ' + player.name + ' (' + rollSummary + '). Siguiente: ' + (nextPlayer ? nextPlayer.name : '') + '.')
            : (cfg.gamePreset === 'jenga'
                ? (player.name + ': saca bloque ' + rollSummary + '. Al terminar pulsa Terminar turno.')
                : ('Tirada de ' + player.name + ' (' + rollSummary + '). Termina tu jugada y pasa el turno.'));
          el.turnRepeatBanner.classList.remove('hidden');
        }
      } else {
        lastTurnRollContext = null;
        if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');
      }

      if (useScheduledLive && cfg.gamePreset === 'trivia' && !timerRunning) {
        resetTimer(true);
      }

      if (crit) AUDIO.playCrit();
      else if (fumble) AUDIO.playFumble();
      else AUDIO.playResult();

      showRollHud(entry);
      renderReplayControls();
      if (useScheduledLive) {
        STORAGE.saveState(state);
        if (isAdminMode() && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
          window.RDEV_CLOUD.scheduleAutoSave('dado3d', function () { return state; }, {
            onStart: function () { setCloudStatus('syncing', 'Auto-Sync...'); },
            onSuccess: function () { setCloudStatus('online', 'Auto-Sync OK'); },
            onError: function () { setCloudStatus('warn', 'Error Sync'); },
          }, 2400);
        }
      } else {
        saveState();
      }
      renderPlayers();
      renderHistory();

      if ((crit || fumble) && !isJengaOnly && state.cinematicEnabled !== false && ENGINE.hasReplay()) {
        let focusIdx = 0;
        const th = spec.critThreshold || 20;
        const hitIdx = (evaluated.dice || []).findIndex(function (d) {
          if (d.dropped) return false;
          if (crit) return (d.sides === 20 && d.value >= th) || d.value === d.sides;
          return d.sides === 20 && d.value === 1;
        });
        if (hitIdx !== -1) focusIdx = hitIdx;
        if (AUDIO && typeof AUDIO.playSlowMoWhoosh === 'function') AUDIO.playSlowMoWhoosh();
        startCinemaReplay({
          speed: 0.35,
          tailSeconds: 1.5,
          focusIndex: focusIdx,
          kind: crit ? 'crit' : 'fumble',
        });
      }
    }

    if (useScheduledLive && preComputed) {
      const canCloudSync = Boolean(ROOMS.hasEditorSession() && ROOMS.isCloudConfigured());
      const leadMs = canCloudSync
        ? Math.min(3400, Math.max(2000, Math.round((liveLastSaveMs || 950) + 1150)))
        : 80;
      const scheduledStartAt = Date.now() + leadMs;
      const origRollBtnHtml = el.rollBtn.innerHTML;
      const scheduledEv = {
        id: liveRollId,
        phase: 'scheduled',
        startedAt: scheduledStartAt,
        scheduledStartAt: scheduledStartAt,
        duration: preComputed.compactRecording ? preComputed.compactRecording.duration : 1.5,
        specs: launchSpecs,
        entry: entry,
        recording: preComputed.compactRecording,
      };
      liveLastRollEvent = scheduledEv;
      broadcastLiveNow(scheduledEv, true);
      el.rollBtn.textContent = 'Sincronizando...';

      livePendingRollTimer = setTimeout(async function () {
        livePendingRollTimer = null;
        el.rollBtn.innerHTML = origRollBtnHtml;
        AUDIO.playShake();
        if (preComputed.recording && typeof ENGINE.replayLastRoll === 'function') {
          await ENGINE.replayLastRoll({ speed: 1, staticCamera: true });
        } else if (preComputed.compactRecording && typeof ENGINE.playExternalRecording === 'function') {
          await ENGINE.playExternalRecording(preComputed.compactRecording, { speed: 1, staticCamera: true });
        }
        isBusy = false;
        el.rollBtn.disabled = false;
        finalizeRollUI();
      }, Math.max(0, scheduledStartAt - Date.now()));
      return;
    }

    isBusy = false;
    el.rollBtn.disabled = false;
    finalizeRollUI();
  }

  function rollInitiativeForAll() {
    if (isBusy || state.players.length < 2) return;
    AUDIO.unlock();
    AUDIO.playShake();
    state.players.forEach(function (p) {
      const r = Math.floor(Math.random() * 20) + 1;
      p.lastRoll = r;
    });
    state.players.sort(function (a, b) { return (b.lastRoll || 0) - (a.lastRoll || 0); });
    state.turnIdx = 0;
    AUDIO.playResult();
    saveState();
    renderPlayers();
    showToast('Iniciativa sorteada: inicia ' + state.players[0].name + ' (' + state.players[0].lastRoll + ').');
  }

  function updateAdminUI() {
    if (el.dadoCloudBox) el.dadoCloudBox.classList.toggle('hidden', !isAdminMode());
  }

  async function syncFromCloud(manual) {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) return;
    setCloudStatus('syncing', 'Sincronizando...');
    try {
      const resp = await cloud.fetchApp('dado3d');
      if (resp && resp.ok && !resp.empty && resp.data) {
        if (manual) {
          state = Object.assign(STORAGE.getDefaultState(), resp.data);
          STORAGE.saveState(state);
          applyAllUI();
          showToast('Datos cargados desde App_dado3d.');
        }
        setCloudStatus('online', 'En línea');
      } else {
        setCloudStatus('online', 'Hoja vacía');
        if (manual) showToast('La hoja App_dado3d aún no tiene datos.');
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
      const resp = await cloud.saveApp('dado3d', state);
      if (resp && resp.ok) {
        setCloudStatus('online', 'Guardado OK');
        AUDIO.playAdd();
        showToast('Guardado en Google Sheets (App_dado3d).');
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

  function applyAppearanceUI() {
    if (!SKINS) return;
    const skin = SKINS.getSkin(state.diceSkin);
    const mat = SKINS.getMat(state.tableMat);
    const accent = SKINS.getAccent(state.diceAccent);
    state.diceSkin = skin.id;
    state.tableMat = mat.id;
    state.diceAccent = accent.id;

    if (ENGINE && typeof ENGINE.setAppearance === 'function') {
      ENGINE.setAppearance({ diceSkin: skin.id, tableMat: mat.id, diceAccent: accent.id });
    }
    if (AUDIO && typeof AUDIO.setMaterial === 'function') {
      AUDIO.setMaterial(skin.id);
    }
    if (el.diceArenaWrap) {
      el.diceArenaWrap.setAttribute('data-mat', mat.id);
    }
    if (el.arenaStylePill) {
      el.arenaStylePill.textContent = skin.name.split(' · ')[0] + ' · ' + mat.name;
    }
    renderStyleModal();
  }

  function renderStyleModal() {
    if (!SKINS) return;
    if (el.diceSkinsGrid) {
      el.diceSkinsGrid.innerHTML = SKINS.DICE_SKINS.map(function (s) {
        const active = s.id === state.diceSkin;
        return (
          '<button type="button" class="style-swatch-card' + (active ? ' is-active' : '') + '" data-pick-skin="' + escapeHtml(s.id) + '">' +
            '<div class="style-swatch-preview" style="background:' + s.swatch + ';"></div>' +
            '<div>' +
              '<p class="text-xs font-black text-white leading-tight">' + escapeHtml(s.name) + '</p>' +
              '<p class="text-[10px] text-slate-400 leading-snug mt-0.5">' + escapeHtml(s.desc) + '</p>' +
            '</div>' +
          '</button>'
        );
      }).join('');
    }
    if (el.diceAccentsRow) {
      el.diceAccentsRow.innerHTML = SKINS.DICE_ACCENTS.map(function (a) {
        const active = a.id === state.diceAccent;
        return (
          '<button type="button" class="style-accent-pill' + (active ? ' is-active' : '') + '" data-pick-accent="' + escapeHtml(a.id) + '">' +
            '<span class="w-3 h-3 rounded-full border border-white/25" style="background:' + a.hex + ';"></span>' +
            '<span>' + escapeHtml(a.name) + '</span>' +
          '</button>'
        );
      }).join('');
    }
    if (el.tableMatsGrid) {
      el.tableMatsGrid.innerHTML = SKINS.TABLE_MATS.map(function (m) {
        const active = m.id === state.tableMat;
        return (
          '<button type="button" class="style-swatch-card' + (active ? ' is-active' : '') + '" data-pick-mat="' + escapeHtml(m.id) + '">' +
            '<div class="style-swatch-preview" style="background:' + m.swatch + ';"></div>' +
            '<div>' +
              '<p class="text-xs font-black text-white leading-tight">' + escapeHtml(m.name) + '</p>' +
              '<p class="text-[10px] text-slate-400 leading-snug mt-0.5">' + escapeHtml(m.desc) + '</p>' +
            '</div>' +
          '</button>'
        );
      }).join('');
    }
  }

  function openStyleModal() {
    renderStyleModal();
    if (el.styleModal) {
      el.styleModal.classList.remove('hidden');
      el.styleModal.classList.add('flex');
    }
  }

  function closeStyleModal() {
    if (el.styleModal) {
      el.styleModal.classList.add('hidden');
      el.styleModal.classList.remove('flex');
    }
  }

  function applyAllUI() {
    ensureTableConfig();
    timerRemaining = state.table.timerSeconds;
    stopTimerInterval();
    el.editableTitle.textContent = state.title;
    updateSoundUI();
    updateCinematicUI();
    renderReplayControls();
    applyAppearanceUI();
    renderTray();
    renderMacros();
    renderTimerUI();
    renderPlayers();
    renderChallenges();
    renderHistory();
    ENGINE.setPreviewDice(state.tray);
  }

  function bindEvents() {
    document.addEventListener('pointerdown', function () { AUDIO.unlock(); }, { once: true });

    el.editableTitle.addEventListener('blur', function () {
      state.title = el.editableTitle.textContent.trim().slice(0, 48) || 'Dado 3D · Mesa de Retos';
      el.editableTitle.textContent = state.title;
      saveState();
    });
    el.editableTitle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.editableTitle.blur(); }
    });

    if (el.cinematicToggleBtn) {
      el.cinematicToggleBtn.addEventListener('click', function () {
        state.cinematicEnabled = state.cinematicEnabled === false;
        updateCinematicUI();
        saveState();
        AUDIO.playClick();
        showToast(state.cinematicEnabled ? 'Cámara lenta en críticos activada.' : 'Cámara lenta en críticos desactivada.');
      });
    }
    if (el.skipReplayBtn) {
      el.skipReplayBtn.addEventListener('click', function () {
        stopCinemaReplay();
        AUDIO.playClick();
      });
    }
    if (el.replayRollBtn) {
      el.replayRollBtn.addEventListener('click', function () {
        if (!ENGINE.hasReplay() || isBusy) return;
        AUDIO.unlock();
        if (AUDIO && typeof AUDIO.playSlowMoWhoosh === 'function') AUDIO.playSlowMoWhoosh();
        startCinemaReplay({
          speed: Number(state.replaySpeed) || 0.5,
          tailSeconds: 0,
          focusIndex: -1,
          kind: 'normal',
        });
      });
    }
    if (el.replayControls) {
      el.replayControls.addEventListener('click', function (e) {
        const spBtn = e.target.closest('[data-replay-speed]');
        if (!spBtn) return;
        const speed = Number(spBtn.getAttribute('data-replay-speed'));
        if (speed === 0.25 || speed === 0.5 || speed === 1) {
          state.replaySpeed = speed;
          saveState();
          renderReplayControls();
          AUDIO.playClick();
        }
      });
    }

    el.soundToggleBtn.addEventListener('click', function () {
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      saveState();
      if (state.soundEnabled) AUDIO.playAdd();
    });

    el.clearHistoryBtn.addEventListener('click', function () {
      if (!state.history.length) return;
      state.history = [];
      lastRollEntry = null;
      el.resultHud.classList.add('hidden');
      saveState();
      renderHistory();
      AUDIO.playRemove();
      showToast('Historial limpiado.');
    });

    // Bandeja de dados
    el.dicePickerGrid.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-add-die]');
      if (!btn || isBusy) return;
      const rawDie = btn.getAttribute('data-add-die');
      const hasJenga = state.tray.indexOf('jenga') !== -1;
      if (rawDie === 'jenga') {
        if (hasJenga) {
          showToast('El dado Jenga solo permite 1 dado a la vez.');
          return;
        }
        state.tray = ['jenga'];
        state.modifier = 0;
        state.d20Mode = 'normal';
        saveState();
        renderTray();
        ENGINE.setPreviewDice(state.tray);
        AUDIO.playAdd();
        showToast('Dado Jenga activado (exclusivo).');
        return;
      }
      if (hasJenga) {
        showToast('El dado Jenga no se mezcla con otros dados. Quítalo o reinicia la bandeja.');
        return;
      }
      if (state.tray.length >= MAX_DICE) {
        showToast('Máximo ' + MAX_DICE + ' dados simultáneos.');
        return;
      }
      state.tray.push(parseInt(rawDie, 10));
      saveState();
      renderTray();
      ENGINE.setPreviewDice(state.tray);
      AUDIO.playAdd();
    });

    el.trayPillsWrap.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-rm-die]');
      if (!btn || isBusy) return;
      const rmIdx = parseInt(btn.getAttribute('data-rm-die'), 10);
      if (state.tray.length === 1 && state.tray[0] === 'jenga') {
        state.tray = [6];
        saveState();
        renderTray();
        ENGINE.setPreviewDice(state.tray);
        AUDIO.playRemove();
        showToast('Dado Jenga retirado.');
        return;
      }
      if (state.tray.length <= 1) {
        showToast('Debe haber al menos 1 dado en la bandeja.');
        return;
      }
      state.tray.splice(rmIdx, 1);
      saveState();
      renderTray();
      ENGINE.setPreviewDice(state.tray);
      AUDIO.playRemove();
    });

    if (el.modDec5Btn) {
      el.modDec5Btn.addEventListener('click', function () {
        state.modifier = Math.max(-99, state.modifier - 5);
        saveState();
        renderTray();
        AUDIO.playClick();
      });
    }
    el.modDecBtn.addEventListener('click', function () {
      state.modifier = Math.max(-99, state.modifier - 1);
      saveState();
      renderTray();
      AUDIO.playClick();
    });
    el.modIncBtn.addEventListener('click', function () {
      state.modifier = Math.min(99, state.modifier + 1);
      saveState();
      renderTray();
      AUDIO.playClick();
    });
    if (el.modInc5Btn) {
      el.modInc5Btn.addEventListener('click', function () {
        state.modifier = Math.min(99, state.modifier + 5);
        saveState();
        renderTray();
        AUDIO.playClick();
      });
    }

    el.d20ModeWrap.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-d20-mode]');
      if (!btn) return;
      state.d20Mode = btn.getAttribute('data-d20-mode');
      saveState();
      renderTray();
      AUDIO.playClick();
    });

    el.clearTrayBtn.addEventListener('click', function () {
      if (isBusy) return;
      state.tray = [6];
      state.modifier = 0;
      state.d20Mode = 'normal';
      state.keepCount = 1;
      saveState();
      renderTray();
      ENGINE.setPreviewDice(state.tray);
      AUDIO.playRemove();
    });

    el.copyRollBtn.addEventListener('click', function () {
      const entry = lastRollEntry || state.history[0];
      if (!entry) return;
      STORAGE.copyTextReliable(STORAGE.formatRollWhatsApp(entry, state.title)).then(function (ok) {
        if (ok) { AUDIO.playAdd(); showToast('Tirada copiada para WhatsApp.'); }
      });
    });

    el.rollBtn.addEventListener('click', function () { executeRoll(); });
    el.dismissChallengeBtn.addEventListener('click', function () {
      activeChallenge = null;
      el.arenaChallengeBanner.classList.add('hidden');
      scheduleLiveCloudSync(300);
    });
    if (el.jengaFellBtn) {
      el.jengaFellBtn.addEventListener('click', function () {
        const pl = getActivePlayer();
        lastTurnRollContext = null;
        if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');
        AUDIO.playFumble();
        showToast(pl ? ('¡Cayó la torre en el turno de ' + pl.name + '!') : '¡Cayó la torre!');
        if (state.players.length >= 2) advanceTurn();
      });
    }
    if (el.confirmNextTurnBtn) {
      el.confirmNextTurnBtn.addEventListener('click', function () {
        const ctx = lastTurnRollContext;
        const cfg = ensureTableConfig();
        lastTurnRollContext = null;
        if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');
        if (cfg.gamePreset === 'jenga' && ctx) {
          const pl = state.players.find(function (x) { return x.id === ctx.playerId; });
          if (pl) {
            if (TABLE) TABLE.applyScoreDelta(pl, 1);
            else pl.score = (pl.score || 0) + 1;
          }
        }
        if (ctx && !ctx.turnAlreadyAdvanced && state.players.length >= 2) {
          advanceTurn();
        } else {
          saveState();
          renderPlayers();
          AUDIO.playClick();
        }
      });
    }
    if (el.repeatRollBtn) {
      el.repeatRollBtn.addEventListener('click', function () {
        if (!lastTurnRollContext || isBusy) return;
        const ctx = lastTurnRollContext;
        lastTurnRollContext = null;
        if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');

        // Revertir turno, puntaje e historial de la tirada anterior antes de repetir
        const pl = state.players.find(function (x) { return x.id === ctx.playerId; });
        if (pl) {
          pl.score = (pl.score || 0) - ctx.addedScore;
          pl.lastRoll = ctx.prevLastRoll;
        }
        state.history = state.history.filter(function (h) { return h.id !== ctx.rollId; });
        state.turnIdx = Math.max(0, Math.min(state.players.length - 1, ctx.playerIdx));
        if (ctx.prevRound) ensureTableConfig().round = ctx.prevRound;
        saveState();
        renderPlayers();
        renderHistory();
        executeRoll();
      });
    }

    // Pestañas
    el.tabTurnsBtn.addEventListener('click', function () { setTab('turns'); AUDIO.playClick(); });
    if (el.tabMacrosBtn) el.tabMacrosBtn.addEventListener('click', function () { setTab('macros'); AUDIO.playClick(); });
    el.tabChallengesBtn.addEventListener('click', function () { setTab('challenges'); AUDIO.playClick(); });
    el.tabHistoryBtn.addEventListener('click', function () { setTab('history'); AUDIO.playClick(); });

    // Selector desplegable de tiradas rápidas, guía RPG y panel Macros
    if (el.quickMacroTrigger) {
      el.quickMacroTrigger.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleQuickMacroMenu();
        AUDIO.playClick();
      });
    }
    if (el.quickMacroOptions) {
      el.quickMacroOptions.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-run-macro]');
        if (!btn) return;
        closeQuickMacroMenu();
        const m = (state.macros || []).find(function (x) { return x.id === btn.getAttribute('data-run-macro'); });
        if (m) runMacro(m);
      });
    }
    if (el.quickNewMacroBtn) {
      el.quickNewMacroBtn.addEventListener('click', function () {
        closeQuickMacroMenu();
        openMacroModal(null);
      });
    }
    if (el.quickOpenMacrosBtn) {
      el.quickOpenMacrosBtn.addEventListener('click', function () {
        closeQuickMacroMenu();
        setTab('macros');
        AUDIO.playClick();
      });
    }
    document.addEventListener('click', function (e) {
      if (!el.quickMacroMenu || el.quickMacroMenu.classList.contains('hidden')) return;
      if (el.quickMacrosBar && !el.quickMacrosBar.contains(e.target)) {
        closeQuickMacroMenu();
      }
    });
    if (el.openRpgGuideBtn) el.openRpgGuideBtn.addEventListener('click', openRpgGuideModal);
    document.querySelectorAll('[data-open-rpg-guide]').forEach(function (btn) {
      btn.addEventListener('click', openRpgGuideModal);
    });
    if (el.rpgGuideCloseX) el.rpgGuideCloseX.addEventListener('click', closeRpgGuideModal);
    if (el.rpgGuideDoneBtn) el.rpgGuideDoneBtn.addEventListener('click', closeRpgGuideModal);
    if (el.formulaInput) {
      el.formulaInput.addEventListener('input', function () {
        updateFormulaFeedback(el.formulaInput, el.formulaPreview);
      });
    }
    if (el.formulaForm) {
      el.formulaForm.addEventListener('submit', function (e) {
        e.preventDefault();
        rollFromFormula(el.formulaInput ? el.formulaInput.value : '');
      });
    }
    if (el.formulaSaveBtn) {
      el.formulaSaveBtn.addEventListener('click', function () {
        openMacroModal(null, el.formulaInput ? el.formulaInput.value.trim() : '');
      });
    }
    if (el.rpgCritThresholdRow) {
      el.rpgCritThresholdRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-set-crit-th]');
        if (!btn) return;
        state.critThreshold = MACROS.sanitizeCritThreshold(btn.getAttribute('data-set-crit-th'));
        saveState();
        renderTray();
        renderRpgRules();
        AUDIO.playClick();
      });
    }
    if (el.rpgCritRuleRow) {
      el.rpgCritRuleRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-set-crit-rule]');
        if (!btn) return;
        state.critRule = MACROS.sanitizeCritRule(btn.getAttribute('data-set-crit-rule'));
        saveState();
        renderRpgRules();
        AUDIO.playClick();
      });
    }
    if (el.dcDecBtn) {
      el.dcDecBtn.addEventListener('click', function () {
        const cur = state.targetDC || 10;
        state.targetDC = cur <= 1 ? null : cur - 1;
        saveState();
        renderTray();
        renderRpgRules();
        AUDIO.playClick();
      });
    }
    if (el.dcIncBtn) {
      el.dcIncBtn.addEventListener('click', function () {
        const cur = state.targetDC || 9;
        state.targetDC = Math.min(99, cur + 1);
        saveState();
        renderTray();
        renderRpgRules();
        AUDIO.playClick();
      });
    }
    if (el.dcClearBtn) {
      el.dcClearBtn.addEventListener('click', function () {
        state.targetDC = null;
        saveState();
        renderTray();
        renderRpgRules();
        AUDIO.playRemove();
      });
    }
    if (el.newMacroBtn) el.newMacroBtn.addEventListener('click', function () { openMacroModal(null); });
    if (el.resetMacrosBtn) {
      el.resetMacrosBtn.addEventListener('click', function () {
        if (!MACROS) return;
        state.macros = MACROS.getStarterMacros();
        macroCatFilter = 'all';
        saveState();
        renderMacros();
        AUDIO.playAdd();
        showToast('Presets RPG restaurados.');
      });
    }
    if (el.macroCatFilterRow) {
      el.macroCatFilterRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-filter-macro-cat]');
        if (!btn) return;
        macroCatFilter = btn.getAttribute('data-filter-macro-cat') || 'all';
        renderMacros();
        AUDIO.playClick();
      });
    }
    if (el.macrosList) {
      el.macrosList.addEventListener('click', function (e) {
        const runBtn = e.target.closest('[data-run-macro]');
        if (runBtn) {
          const m = (state.macros || []).find(function (x) { return x.id === runBtn.getAttribute('data-run-macro'); });
          if (m) runMacro(m);
          return;
        }
        const loadBtn = e.target.closest('[data-load-macro]');
        if (loadBtn) {
          const m = (state.macros || []).find(function (x) { return x.id === loadBtn.getAttribute('data-load-macro'); });
          if (m) loadMacroToTray(m);
          return;
        }
        const pinBtn = e.target.closest('[data-pin-macro]');
        if (pinBtn) {
          const m = (state.macros || []).find(function (x) { return x.id === pinBtn.getAttribute('data-pin-macro'); });
          if (m) { m.pinned = !m.pinned; saveState(); renderMacros(); AUDIO.playClick(); }
          return;
        }
        const editBtn = e.target.closest('[data-edit-macro]');
        if (editBtn) {
          const m = (state.macros || []).find(function (x) { return x.id === editBtn.getAttribute('data-edit-macro'); });
          if (m) openMacroModal(m);
          return;
        }
        const rmBtn = e.target.closest('[data-rm-macro]');
        if (rmBtn) {
          const id = rmBtn.getAttribute('data-rm-macro');
          state.macros = (state.macros || []).filter(function (x) { return x.id !== id; });
          saveState();
          renderMacros();
          AUDIO.playRemove();
          showToast('Macro eliminada.');
        }
      });
    }

    // Modal crear / editar macro RPG (SIN cierre al clic afuera)
    if (el.macroCloseX) el.macroCloseX.addEventListener('click', closeMacroModal);
    if (el.macroCancelBtn) el.macroCancelBtn.addEventListener('click', closeMacroModal);
    if (el.macroFormulaInput) {
      el.macroFormulaInput.addEventListener('input', function () {
        updateFormulaFeedback(el.macroFormulaInput, el.macroFormulaFeedback);
      });
    }
    if (el.macroModalCatRow) {
      el.macroModalCatRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-draft-cat]');
        if (!btn) return;
        macroDraft.cat = btn.getAttribute('data-draft-cat');
        renderMacroModalPills();
        AUDIO.playClick();
      });
    }
    if (el.macroModalModeRow) {
      el.macroModalModeRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-draft-mode]');
        if (!btn) return;
        macroDraft.mode = btn.getAttribute('data-draft-mode');
        renderMacroModalPills();
        AUDIO.playClick();
      });
    }
    if (el.macroModalCritRow) {
      el.macroModalCritRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-draft-crit]');
        if (!btn) return;
        macroDraft.critThreshold = MACROS.sanitizeCritThreshold(btn.getAttribute('data-draft-crit'));
        renderMacroModalPills();
        AUDIO.playClick();
      });
    }
    if (el.macroModalRuleRow) {
      el.macroModalRuleRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-draft-rule]');
        if (!btn) return;
        macroDraft.critRule = MACROS.sanitizeCritRule(btn.getAttribute('data-draft-rule'));
        renderMacroModalPills();
        AUDIO.playClick();
      });
    }
    if (el.macroForm) {
      el.macroForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!MACROS) return;
        const name = (el.macroNameInput ? el.macroNameInput.value.trim() : '').slice(0, 32);
        const rawFormula = el.macroFormulaInput ? el.macroFormulaInput.value.trim() : '';
        const parsed = MACROS.parseFormula(rawFormula);
        if (!parsed.ok) {
          updateFormulaFeedback(el.macroFormulaInput, el.macroFormulaFeedback);
          showToast(parsed.error);
          return;
        }
        const editId = el.macroIdInput ? el.macroIdInput.value : '';
        const newMacro = MACROS.sanitizeMacro({
          id: editId || ('m_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
          name: name || parsed.normalized,
          cat: macroDraft.cat,
          formula: parsed.normalized,
          mode: macroDraft.mode,
          keepCount: el.macroKeepCountInput ? parseInt(el.macroKeepCountInput.value, 10) || parsed.keepCount : parsed.keepCount,
          critThreshold: macroDraft.critThreshold,
          critRule: macroDraft.critRule,
          dc: el.macroDcInput ? el.macroDcInput.value : null,
          pinned: el.macroPinnedToggle ? el.macroPinnedToggle.checked : true,
        });
        if (!Array.isArray(state.macros)) state.macros = [];
        if (editId) {
          const idx = state.macros.findIndex(function (x) { return x.id === editId; });
          if (idx !== -1) state.macros[idx] = newMacro;
          else state.macros.unshift(newMacro);
          showToast('Macro actualizada.');
        } else {
          state.macros.unshift(newMacro);
          showToast('Macro creada: ' + newMacro.name);
        }
        saveState();
        renderMacros();
        closeMacroModal();
        AUDIO.playAdd();
      });
    }

    // Turnos y Modo Mesa
    el.nextTurnBtn.addEventListener('click', advanceTurn);
    el.rollInitiativeBtn.addEventListener('click', rollInitiativeForAll);
    if (el.openTableBtn) el.openTableBtn.addEventListener('click', openTableModal);
    if (el.panelOpenTableBtn) el.panelOpenTableBtn.addEventListener('click', openTableModal);
    if (el.tableCloseX) el.tableCloseX.addEventListener('click', closeTableModal);
    if (el.tableDoneBtn) el.tableDoneBtn.addEventListener('click', closeTableModal);
    if (el.tableNextTurnBtn) el.tableNextTurnBtn.addEventListener('click', advanceTurn);
    if (el.tableRollBtn) {
      el.tableRollBtn.addEventListener('click', function () {
        closeTableModal();
        executeRoll();
      });
    }
    if (el.tableResetBtn) el.tableResetBtn.addEventListener('click', resetMatchAll);
    if (el.resetMatchBtn) el.resetMatchBtn.addEventListener('click', resetMatchAll);
    if (el.hpModeToggle) {
      el.hpModeToggle.addEventListener('change', function (e) {
        ensureTableConfig().hpMode = e.target.checked;
        saveState();
        renderPlayers();
      });
    }
    if (el.tableAutostartToggle) {
      el.tableAutostartToggle.addEventListener('change', function (e) {
        ensureTableConfig().autoStartTimer = e.target.checked;
        saveState();
      });
    }
    if (el.tableAutoadvanceToggle) {
      el.tableAutoadvanceToggle.addEventListener('change', function (e) {
        ensureTableConfig().autoAdvanceOnTimeout = e.target.checked;
        saveState();
      });
    }
    if (el.tableAutonextToggle) {
      el.tableAutonextToggle.addEventListener('change', function (e) {
        ensureTableConfig().autoNextTurn = e.target.checked;
        saveState();
      });
    }
    function handleGamePresetClick(e) {
      const btn = e.target.closest('[data-set-gamepreset]');
      if (!btn) return;
      applyPreset(btn.getAttribute('data-set-gamepreset'));
    }
    if (el.turnsPresetRow) el.turnsPresetRow.addEventListener('click', handleGamePresetClick);
    if (el.tableGamePresetsRow) el.tableGamePresetsRow.addEventListener('click', handleGamePresetClick);
    if (el.timerToggleBtn) el.timerToggleBtn.addEventListener('click', function () { timerRunning ? pauseTimer() : startTimer(); });
    if (el.timerResetBtn) el.timerResetBtn.addEventListener('click', function () { resetTimer(true); AUDIO.playClick(); });
    if (el.tableTimerToggleBtn) el.tableTimerToggleBtn.addEventListener('click', function () { timerRunning ? pauseTimer() : startTimer(); });
    if (el.tableTimerResetBtn) el.tableTimerResetBtn.addEventListener('click', function () { resetTimer(true); AUDIO.playClick(); });

    if (el.tableHpModeRow) {
      el.tableHpModeRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-set-hpmode]');
        if (!btn) return;
        ensureTableConfig().hpMode = btn.getAttribute('data-set-hpmode') === '1';
        saveState();
        renderPlayers();
        AUDIO.playClick();
      });
    }
    if (el.tableHpPresetsRow) {
      el.tableHpPresetsRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-set-starthp]');
        if (!btn) return;
        const hpVal = parseInt(btn.getAttribute('data-set-starthp'), 10);
        if (!Number.isFinite(hpVal)) return;
        ensureTableConfig().startingHp = hpVal;
        state.players.forEach(function (p) { p.hp = hpVal; p.maxHp = hpVal; });
        saveState();
        renderPlayers();
        AUDIO.playClick();
        showToast('Vida inicial ajustada a ' + hpVal + ' HP.');
      });
    }

    function addPlayerByName(rawName) {
      const name = String(rawName || '').trim().slice(0, 32);
      if (!name) return false;
      const cfg = ensureTableConfig();
      const idx = state.players.length;
      const newP = TABLE
        ? TABLE.sanitizePlayer({ id: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), name: name, score: cfg.startingScore || 0, lastRoll: null, hp: cfg.startingHp, maxHp: cfg.startingHp }, idx, cfg.startingHp)
        : { id: 'pl_' + Date.now(), name: name, score: cfg.startingScore || 0, lastRoll: null, hp: cfg.startingHp, maxHp: cfg.startingHp, color: '#22d3ee' };
      state.players.push(newP);
      saveState();
      renderPlayers();
      AUDIO.playAdd();
      return true;
    }

    if (el.clearPlayersBtn) {
      el.clearPlayersBtn.addEventListener('click', function () {
        if (!state.players.length) return;
        state.players = [];
        state.turnIdx = 0;
        ensureTableConfig().round = 1;
        resetTimer(false);
        saveState();
        renderPlayers();
        AUDIO.playRemove();
        showToast('Lista de jugadores limpiada.');
      });
    }

    el.addPlayerForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (addPlayerByName(el.playerInput.value)) el.playerInput.value = '';
    });
    if (el.tableAddPlayerForm) {
      el.tableAddPlayerForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (addPlayerByName(el.tablePlayerInput ? el.tablePlayerInput.value : '')) {
          if (el.tablePlayerInput) el.tablePlayerInput.value = '';
        }
      });
    }

    function handlePlayerActionClick(e) {
      const sel = e.target.closest('[data-select-player]');
      if (sel) {
        state.turnIdx = parseInt(sel.getAttribute('data-select-player'), 10);
        saveState();
        renderPlayers();
        AUDIO.playClick();
        return;
      }
      const hpBtn = e.target.closest('[data-hp-id]');
      if (hpBtn) {
        const p = state.players.find(function (x) { return x.id === hpBtn.getAttribute('data-hp-id'); });
        if (p) {
          const d = parseInt(hpBtn.getAttribute('data-hp-delta'), 10) || 0;
          if (TABLE) TABLE.applyHpDelta(p, d);
          else p.hp = (p.hp || 0) + d;
          saveState();
          renderPlayers();
          AUDIO.playClick();
        }
        return;
      }
      const scoreDeltaBtn = e.target.closest('[data-score-id]');
      if (scoreDeltaBtn) {
        const p = state.players.find(function (x) { return x.id === scoreDeltaBtn.getAttribute('data-score-id'); });
        if (p) {
          const d = parseInt(scoreDeltaBtn.getAttribute('data-score-delta'), 10) || 0;
          if (TABLE) TABLE.applyScoreDelta(p, d);
          else p.score = (p.score || 0) + d;
          saveState();
          renderPlayers();
          AUDIO.playClick();
        }
        return;
      }
      const inc = e.target.closest('[data-score-inc]');
      if (inc) {
        const p = state.players.find(function (x) { return x.id === inc.getAttribute('data-score-inc'); });
        if (p) {
          if (TABLE) TABLE.applyScoreDelta(p, 1);
          else p.score = (p.score || 0) + 1;
          saveState();
          renderPlayers();
          AUDIO.playClick();
        }
        return;
      }
      const dec = e.target.closest('[data-score-dec]');
      if (dec) {
        const p = state.players.find(function (x) { return x.id === dec.getAttribute('data-score-dec'); });
        if (p) {
          if (TABLE) TABLE.applyScoreDelta(p, -1);
          else p.score = Math.max(-999, (p.score || 0) - 1);
          saveState();
          renderPlayers();
          AUDIO.playClick();
        }
        return;
      }
      const rm = e.target.closest('[data-rm-player]');
      if (rm) {
        const id = rm.getAttribute('data-rm-player');
        state.players = state.players.filter(function (x) { return x.id !== id; });
        if (state.turnIdx >= state.players.length) state.turnIdx = 0;
        saveState();
        renderPlayers();
        AUDIO.playRemove();
      }
    }
    el.playersList.addEventListener('click', handlePlayerActionClick);
    if (el.tablePlayersGrid) el.tablePlayersGrid.addEventListener('click', handlePlayerActionClick);

    // Banner de mazo compartido (#deck=)
    if (el.saveSharedDeckBtn) {
      el.saveSharedDeckBtn.addEventListener('click', function () {
        if (!sharedDeckPreview || !DECKS) return;
        const copy = DECKS.sanitizeDeck(Object.assign({}, sharedDeckPreview, {
          id: 'deck_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
        }), 0);
        if (!Array.isArray(state.decks)) state.decks = [];
        state.decks.unshift(copy);
        state.activeDeckId = copy.id;
        sharedDeckPreview = null;
        if (el.sharedDeckBanner) el.sharedDeckBanner.classList.add('hidden');
        clearSharedDeckHash();
        saveState();
        renderChallenges();
        setTab('challenges');
        AUDIO.playAdd();
        showToast('Mazo guardado en tu biblioteca: ' + copy.name);
      });
    }
    if (el.dismissSharedDeckBtn) {
      el.dismissSharedDeckBtn.addEventListener('click', function () {
        sharedDeckPreview = null;
        if (el.sharedDeckBanner) el.sharedDeckBanner.classList.add('hidden');
        clearSharedDeckHash();
        AUDIO.playClick();
      });
    }
    window.addEventListener('hashchange', checkIncomingSharedDeck);

    // Mazos y Retos
    if (el.deckSelectorTrigger) {
      el.deckSelectorTrigger.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleDeckSelectorMenu();
        AUDIO.playClick();
      });
    }
    if (el.deckSelectorOptions) {
      el.deckSelectorOptions.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-deck]');
        if (!btn) return;
        state.activeDeckId = btn.getAttribute('data-pick-deck') || 'all';
        closeDeckSelectorMenu();
        saveState();
        renderChallenges();
        AUDIO.playClick();
      });
    }
    if (el.deckMenuNewBtn) el.deckMenuNewBtn.addEventListener('click', function () { openDeckEditorModal(null); });
    if (el.deckMenuResetBtn) {
      el.deckMenuResetBtn.addEventListener('click', function () {
        if (!DECKS) return;
        state.decks = DECKS.getStarterDecks();
        state.activeDeckId = state.decks.length ? state.decks[0].id : 'all';
        state.drawnCardIds = {};
        closeDeckSelectorMenu();
        saveState();
        renderChallenges();
        AUDIO.playAdd();
        showToast('Mazos iniciales restaurados.');
      });
    }
    document.addEventListener('click', function (e) {
      if (!el.deckSelectorMenu || el.deckSelectorMenu.classList.contains('hidden')) return;
      if (el.deckSelectorWrap && !el.deckSelectorWrap.contains(e.target)) {
        closeDeckSelectorMenu();
      }
    });
    if (el.editDeckBtn) {
      el.editDeckBtn.addEventListener('click', function () {
        const active = getActiveDeck();
        if (active) openDeckEditorModal(active);
      });
    }
    if (el.shareDeckBtn) {
      el.shareDeckBtn.addEventListener('click', function () {
        const active = getActiveDeck();
        if (active) shareDeckByLink(active);
      });
    }
    if (el.shuffleDeckBtn) {
      el.shuffleDeckBtn.addEventListener('click', function () { resetActiveDeckDrawn(false); });
    }
    if (el.newDeckBtn) el.newDeckBtn.addEventListener('click', function () { openDeckEditorModal(null); });
    if (el.autoChallengeToggle) {
      el.autoChallengeToggle.addEventListener('change', function (e) {
        state.autoChallenge = e.target.checked;
        saveState();
      });
    }
    if (el.noRepeatDeckToggle) {
      el.noRepeatDeckToggle.addEventListener('change', function (e) {
        state.noRepeatDeck = e.target.checked;
        saveState();
        renderChallenges();
      });
    }
    if (el.drawChallengeBtn) el.drawChallengeBtn.addEventListener('click', function () { drawRandomChallenge(false); });
    if (el.addChallengeForm) {
      el.addChallengeForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const txt = el.challengeInput.value.trim().slice(0, 140);
        if (!txt) return;
        let target = getActiveDeck();
        if (!target) {
          if (!Array.isArray(state.decks)) state.decks = [];
          target = state.decks[0];
          if (!target && DECKS) {
            target = DECKS.sanitizeDeck({ id: 'deck_custom_' + Date.now().toString(36), name: 'Mazo Propio', theme: 'custom', desc: '', cards: [] }, 0);
            state.decks.push(target);
            state.activeDeckId = target.id;
          }
        }
        if (!target) return;
        if (!Array.isArray(target.cards)) target.cards = [];
        const maxCards = DECKS ? DECKS.MAX_CARDS_PER_DECK : 60;
        if (target.cards.length >= maxCards) {
          showToast('Este mazo ya alcanzó el máximo de ' + maxCards + ' retos.');
          return;
        }
        target.cards.unshift({ id: 'card_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5), text: txt });
        target.updatedAt = Date.now();
        el.challengeInput.value = '';
        saveState();
        renderChallenges();
        AUDIO.playAdd();
        showToast('Reto añadido a ' + target.name + '.');
      });
    }
    if (el.challengesList) {
      el.challengesList.addEventListener('click', function (e) {
        const rm = e.target.closest('[data-rm-card-id]');
        if (!rm) return;
        const deckId = rm.getAttribute('data-rm-card-deck');
        const cardId = rm.getAttribute('data-rm-card-id');
        const deck = getAllDecks().find(function (d) { return d.id === deckId; });
        if (!deck) return;
        deck.cards = (deck.cards || []).filter(function (c) { return c.id !== cardId; });
        deck.updatedAt = Date.now();
        if (state.drawnCardIds && Array.isArray(state.drawnCardIds[deckId])) {
          state.drawnCardIds[deckId] = state.drawnCardIds[deckId].filter(function (id) { return id !== cardId; });
        }
        saveState();
        renderChallenges();
        AUDIO.playRemove();
      });
    }

    // Modal Editor de Mazos (SIN cierre al clic afuera)
    if (el.deckEditorCloseX) el.deckEditorCloseX.addEventListener('click', closeDeckEditorModal);
    if (el.deckEditorCancelBtn) el.deckEditorCancelBtn.addEventListener('click', closeDeckEditorModal);
    if (el.deckThemeRow) {
      el.deckThemeRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-draft-deck-theme]');
        if (!btn) return;
        deckDraftTheme = DECKS.sanitizeTheme(btn.getAttribute('data-draft-deck-theme'));
        renderDeckThemePills();
        AUDIO.playClick();
      });
    }
    if (el.deckCardsTextarea) {
      el.deckCardsTextarea.addEventListener('input', updateDeckCardsCounter);
    }
    if (el.deckFillBankBtn) {
      el.deckFillBankBtn.addEventListener('click', function () {
        if (!DECKS || !el.deckCardsTextarea) return;
        const existing = DECKS.parseBulkCards(el.deckCardsTextarea.value).map(function (c) { return c.text; });
        const picked = DECKS.pickRandomCardsFromTheme(deckDraftTheme, 5, existing);
        if (!picked.length) {
          showToast('Ya añadiste todos los retos disponibles de este tema.');
          return;
        }
        const cur = el.deckCardsTextarea.value.trim();
        el.deckCardsTextarea.value = cur ? (cur + '\n' + picked.join('\n')) : picked.join('\n');
        updateDeckCardsCounter();
        AUDIO.playAdd();
        showToast('Se añadieron ' + picked.length + ' retos sugeridos.');
      });
    }
    if (el.deckEditorShareBtn) {
      el.deckEditorShareBtn.addEventListener('click', function () {
        if (!DECKS) return;
        const tempDeck = DECKS.sanitizeDeck({
          id: (el.deckIdInput && el.deckIdInput.value) || ('deck_' + Date.now().toString(36)),
          name: (el.deckNameInput ? el.deckNameInput.value.trim() : '') || 'Mazo Compartido',
          theme: deckDraftTheme,
          desc: el.deckDescInput ? el.deckDescInput.value.trim() : '',
          cards: DECKS.parseBulkCards(el.deckCardsTextarea ? el.deckCardsTextarea.value : ''),
        }, 0);
        shareDeckByLink(tempDeck);
      });
    }
    if (el.deckEditorDeleteBtn) {
      el.deckEditorDeleteBtn.addEventListener('click', function () {
        const editId = el.deckIdInput ? el.deckIdInput.value : '';
        if (!editId) return;
        state.decks = getAllDecks().filter(function (d) { return d.id !== editId; });
        if (state.drawnCardIds) delete state.drawnCardIds[editId];
        if (state.activeDeckId === editId) {
          state.activeDeckId = state.decks.length ? state.decks[0].id : 'all';
        }
        saveState();
        renderChallenges();
        closeDeckEditorModal();
        AUDIO.playRemove();
        showToast('Mazo eliminado.');
      });
    }
    if (el.deckForm) {
      el.deckForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!DECKS) return;
        const editId = el.deckIdInput ? el.deckIdInput.value : '';
        const name = (el.deckNameInput ? el.deckNameInput.value.trim() : '').slice(0, 36);
        const desc = (el.deckDescInput ? el.deckDescInput.value.trim() : '').slice(0, 96);
        const cards = DECKS.parseBulkCards(el.deckCardsTextarea ? el.deckCardsTextarea.value : '');
        const cleanDeck = DECKS.sanitizeDeck({
          id: editId || ('deck_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5)),
          name: name || 'Mazo sin título',
          theme: deckDraftTheme,
          desc: desc,
          cards: cards,
          updatedAt: Date.now(),
        }, 0);
        if (!Array.isArray(state.decks)) state.decks = [];
        if (editId) {
          const idx = state.decks.findIndex(function (d) { return d.id === editId; });
          if (idx !== -1) state.decks[idx] = cleanDeck;
          else state.decks.unshift(cleanDeck);
          showToast('Mazo actualizado: ' + cleanDeck.name);
        } else {
          state.decks.unshift(cleanDeck);
          state.activeDeckId = cleanDeck.id;
          showToast('Mazo creado: ' + cleanDeck.name);
        }
        saveState();
        renderChallenges();
        closeDeckEditorModal();
        AUDIO.playAdd();
      });
    }

    // Modal materiales / skins / tapetes (SIN cierre al clic afuera)
    if (el.openStyleBtn) el.openStyleBtn.addEventListener('click', openStyleModal);
    if (el.arenaStylePill) el.arenaStylePill.addEventListener('click', openStyleModal);
    if (el.styleCloseX) el.styleCloseX.addEventListener('click', closeStyleModal);
    if (el.styleDoneBtn) el.styleDoneBtn.addEventListener('click', closeStyleModal);
    if (el.diceSkinsGrid) {
      el.diceSkinsGrid.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-skin]');
        if (!btn) return;
        state.diceSkin = btn.getAttribute('data-pick-skin');
        applyAppearanceUI();
        saveState();
        AUDIO.playBounce(0.65);
      });
    }
    if (el.diceAccentsRow) {
      el.diceAccentsRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-accent]');
        if (!btn) return;
        state.diceAccent = btn.getAttribute('data-pick-accent');
        applyAppearanceUI();
        saveState();
        AUDIO.playClick();
      });
    }
    if (el.tableMatsGrid) {
      el.tableMatsGrid.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-mat]');
        if (!btn) return;
        state.tableMat = btn.getAttribute('data-pick-mat');
        applyAppearanceUI();
        saveState();
        AUDIO.playClick();
      });
    }

    // Modal Sala multijugador en vivo (SIN cierre al clic afuera)
    if (el.openLiveBtn) el.openLiveBtn.addEventListener('click', openLiveRoomModal);
    if (el.liveRoomPill) el.liveRoomPill.addEventListener('click', openLiveRoomModal);
    if (el.liveModalCloseX) el.liveModalCloseX.addEventListener('click', closeLiveRoomModal);
    if (el.liveModalDoneBtn) el.liveModalDoneBtn.addEventListener('click', closeLiveRoomModal);
    if (el.liveGenCodeBtn) {
      el.liveGenCodeBtn.addEventListener('click', function () {
        if (ROOMS && el.liveCodeInput) el.liveCodeInput.value = ROOMS.generateRoomCode();
        AUDIO.playClick();
      });
    }
    if (el.liveStartBtn) {
      el.liveStartBtn.addEventListener('click', function () {
        activateLiveRoom(el.liveCodeInput ? el.liveCodeInput.value : '');
      });
    }
    if (el.liveCopyUrlBtn) {
      el.liveCopyUrlBtn.addEventListener('click', function () {
        if (!liveRoomCode || !ROOMS) return;
        const url = ROOMS.buildLiveUrl(liveRoomCode, window.location.href);
        STORAGE.copyTextReliable(url).then(function (ok) {
          if (ok) { AUDIO.playAdd(); showToast('Enlace de sala copiado.'); }
        });
      });
    }
    if (el.liveToggleCloseBtn) el.liveToggleCloseBtn.addEventListener('click', toggleCloseLiveRoom);
    if (el.liveStopBtn) el.liveStopBtn.addEventListener('click', disconnectLiveRoom);
    if (el.liveAuthTabLogin) {
      el.liveAuthTabLogin.addEventListener('click', function () {
        liveAuthTab = 'login';
        if (el.liveOrgError) el.liveOrgError.classList.add('hidden');
        renderLiveRoomModal();
      });
    }
    if (el.liveAuthTabRegister) {
      el.liveAuthTabRegister.addEventListener('click', function () {
        liveAuthTab = 'register';
        if (el.liveOrgError) el.liveOrgError.classList.add('hidden');
        renderLiveRoomModal();
      });
    }
    if (el.liveOrgLogoutBtn) {
      el.liveOrgLogoutBtn.addEventListener('click', function () {
        if (ROOMS) ROOMS.logoutOrg();
        renderLiveRoomModal();
        showToast('Sesion de organizador cerrada.');
      });
    }
    if (el.liveOrgForm) {
      el.liveOrgForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!ROOMS) return;
        const u = el.liveOrgUser ? el.liveOrgUser.value.trim() : '';
        const d = el.liveOrgDisplay ? el.liveOrgDisplay.value.trim() : '';
        const p = el.liveOrgPass ? el.liveOrgPass.value : '';
        if (!u || !p) {
          if (el.liveOrgError) {
            el.liveOrgError.textContent = 'Completa usuario y contrasena.';
            el.liveOrgError.classList.remove('hidden');
          }
          return;
        }
        if (el.liveOrgError) el.liveOrgError.classList.add('hidden');
        if (el.liveOrgSubmitBtn) el.liveOrgSubmitBtn.disabled = true;
        const res = liveAuthTab === 'register'
          ? await ROOMS.registerOrg(u, d, p)
          : await ROOMS.loginOrg(u, p);
        if (el.liveOrgSubmitBtn) el.liveOrgSubmitBtn.disabled = false;
        if (res && res.ok) {
          if (el.liveOrgPass) el.liveOrgPass.value = '';
          renderLiveRoomModal();
          showToast('Conectado como @' + res.user.username + '.');
        } else if (el.liveOrgError) {
          el.liveOrgError.textContent = (res && res.error) || 'No se pudo iniciar sesion.';
          el.liveOrgError.classList.remove('hidden');
        }
      });
    }
    window.addEventListener('dado3d:org-changed', function () {
      if (el.liveRoomModal && !el.liveRoomModal.classList.contains('hidden')) renderLiveRoomModal();
    });

    // Modal datos / nube (SIN cierre al clic afuera)
    el.openDataBtn.addEventListener('click', openDataModal);
    el.dataCloseX.addEventListener('click', closeDataModal);
    el.dadoCloudSaveBtn.addEventListener('click', saveToCloudManual);
    el.dadoCloudLoadBtn.addEventListener('click', function () { syncFromCloud(true); });
    el.exportJsonBtn.addEventListener('click', function () {
      const file = STORAGE.exportJSON(state);
      AUDIO.playAdd();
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
          applyAllUI();
          closeDataModal();
          showToast('Datos importados.');
        } catch (_) {
          showToast('No se pudo leer el JSON.');
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    // Atajos de teclado
    document.addEventListener('keydown', function (e) {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
      if (e.key === 'Escape') {
        if (ENGINE && typeof ENGINE.isReplaying === 'function' && ENGINE.isReplaying()) {
          stopCinemaReplay();
          return;
        }
        if (el.deckSelectorMenu && !el.deckSelectorMenu.classList.contains('hidden')) {
          closeDeckSelectorMenu();
          return;
        }
        if (el.quickMacroMenu && !el.quickMacroMenu.classList.contains('hidden')) {
          closeQuickMacroMenu();
          return;
        }
        if (el.liveRoomModal && !el.liveRoomModal.classList.contains('hidden')) {
          closeLiveRoomModal();
          return;
        }
        if (el.tableModeModal && !el.tableModeModal.classList.contains('hidden')) {
          closeTableModal();
          return;
        }
        if (el.deckEditorModal && !el.deckEditorModal.classList.contains('hidden')) {
          closeDeckEditorModal();
          return;
        }
        if (el.rpgGuideModal && !el.rpgGuideModal.classList.contains('hidden')) {
          closeRpgGuideModal();
          return;
        }
        if (el.macroModal && !el.macroModal.classList.contains('hidden')) {
          closeMacroModal();
          return;
        }
        if (el.styleModal && !el.styleModal.classList.contains('hidden')) {
          closeStyleModal();
          return;
        }
        if (!el.dataModal.classList.contains('hidden')) {
          closeDataModal();
          return;
        }
      }
      const noModal = el.dataModal.classList.contains('hidden')
        && (!el.styleModal || el.styleModal.classList.contains('hidden'))
        && (!el.macroModal || el.macroModal.classList.contains('hidden'))
        && (!el.rpgGuideModal || el.rpgGuideModal.classList.contains('hidden'))
        && (!el.deckEditorModal || el.deckEditorModal.classList.contains('hidden'))
        && (!el.tableModeModal || el.tableModeModal.classList.contains('hidden'))
        && (!el.liveRoomModal || el.liveRoomModal.classList.contains('hidden'));
      if (e.code === 'Space' && !editing && noModal) {
        e.preventDefault();
        if (ENGINE && typeof ENGINE.isReplaying === 'function' && ENGINE.isReplaying()) {
          stopCinemaReplay();
        }
        executeRoll();
      }
    });
  }

  function init() {
    state = STORAGE.loadState();
    const ok3d = ENGINE.init(el.diceCanvas, {
      onBounce: function (intensity) {
        AUDIO.playBounce(intensity);
        if (liveRoomCode && !liveRoomClosed && liveChannel && activeLiveRollId) {
          try {
            liveChannel.postMessage({
              type: 'dado3d_live_bounce',
              roomCode: liveRoomCode,
              rollId: activeLiveRollId,
              intensity: Math.round(intensity * 100) / 100,
            });
          } catch (_) {}
        }
      },
      onLiveFrame: function (poses, specs, elapsed) {
        if (liveRoomCode && !liveRoomClosed && liveChannel && activeLiveRollId) {
          try {
            liveChannel.postMessage({
              type: 'dado3d_live_frame',
              roomCode: liveRoomCode,
              rollId: activeLiveRollId,
              specs: specs,
              poses: poses,
              t: Math.round(elapsed * 1000) / 1000,
            });
          } catch (_) {}
        }
      },
      onFlick: function () { executeRoll(); },
      onTap: function () { executeRoll(); },
    });
    if (!ok3d) el.webglFallback.classList.remove('hidden');

    setTab('turns');
    applyAllUI();
    bindEvents();
    checkIncomingSharedDeck();
    restoreLiveRoomOnLoad();
    updateAdminUI();

    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function (isAdmin) {
        updateAdminUI();
        renderLiveRoomModal();
        if (isAdmin) syncFromCloud(false);
      }, { variant: 'header' });
    }
    if (isAdminMode()) syncFromCloud(false);
  }

  init();
})();
