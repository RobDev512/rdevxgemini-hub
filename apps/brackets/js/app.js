/**
 * =========================================================================
 * TORNEO & EQUIPOS v2.0 · LÓGICA PRINCIPAL (RDev × Gemini • Hub)
 * - Modo 1: Equipos Aleatorios + Constructor Dinámico (chips, pool 1-clic, Drag & Drop)
 * - Modo 2: Fase de Grupos / Round-Robin (1-8 grupos o Liga, desempates H2H, pase a Llaves)
 * - Modo 3: Llaves de Eliminación Directa o Doble Eliminación (Winners + Losers + Reset)
 * - Modo 4: Ligas Multi-Jornada con estadísticas de jugadores, ranking MVP e Historial
 * - Modo Marcador TV para proyector / pantalla completa (atajo T)
 * - Salas en vivo multi-organizador (?room=CODIGO) vía window.BRACKETS_ROOMS
 * - Botón global "Limpiar todo" con Deshacer
 * - Guardado local + Presets + JSON + WhatsApp + Excel (.xlsx/CSV) + Auto-Sync Sheets
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.BRACKETS_AUDIO;
  const STORAGE = window.BRACKETS_STORAGE;
  const GROUPS = window.BRACKETS_GROUPS;
  const DOUBLE_ELIM = window.BRACKETS_DOUBLE_ELIM;
  const LEAGUE = window.BRACKETS_LEAGUE;
  const TV = window.BRACKETS_TV;
  const ROOMS = window.BRACKETS_ROOMS;
  const MAX_PARTICIPANTS = 64;
  const MAX_BRACKET_PARTICIPANTS = 32;
  let manualDraftMembers = [];
  let roomAutoSaveTimer = null;
  let draggedMemberInfo = null;
  let activeGroupFilter = 'all';
  const activeJornadaByGroup = {};
  let activeLeagueTab = 'table'; // 'table' | 'players' | 'history'
  let activeLeagueMdIdx = 0;
  let manualHomeId = '';
  let manualAwayId = '';
  let editingStatsRef = null; // { mdIdx, mIdx, mvp, eventsMap }

  const TEAM_COLORS = [
    { border: 'rgba(99, 102, 241, 0.45)', dot: '#818cf8', bg: 'rgba(99, 102, 241, 0.14)', text: '#c7d2fe' },
    { border: 'rgba(6, 182, 212, 0.45)', dot: '#22d3ee', bg: 'rgba(6, 182, 212, 0.14)', text: '#a5f3fc' },
    { border: 'rgba(16, 185, 129, 0.45)', dot: '#34d399', bg: 'rgba(16, 185, 129, 0.14)', text: '#a7f3d0' },
    { border: 'rgba(245, 158, 11, 0.45)', dot: '#fbbf24', bg: 'rgba(245, 158, 11, 0.14)', text: '#fde68a' },
    { border: 'rgba(244, 63, 94, 0.45)', dot: '#fb7185', bg: 'rgba(244, 63, 94, 0.14)', text: '#fecdd3' },
    { border: 'rgba(168, 85, 247, 0.45)', dot: '#c084fc', bg: 'rgba(168, 85, 247, 0.14)', text: '#e9d5ff' },
    { border: 'rgba(249, 115, 22, 0.45)', dot: '#fb923c', bg: 'rgba(249, 115, 22, 0.14)', text: '#fed7aa' },
    { border: 'rgba(20, 184, 166, 0.45)', dot: '#2dd4bf', bg: 'rgba(20, 184, 166, 0.14)', text: '#99f6e4' },
  ];

  const DEFAULT_PARTICIPANTS = [
    'Ana', 'Luis', 'Sofia', 'Mateo',
    'Carla', 'Diego', 'Elena', 'Marco',
  ];

  const state = {
    title: 'Torneo & Equipos',
    mode: 'teams',
    soundEnabled: true,
    participants: [],
    teamSettings: {
      splitMode: 'count',
      splitValue: 2,
      balance: false,
      captain: true,
    },
    teams: [],
    groupSettings: Object.assign({}, GROUPS ? GROUPS.DEFAULT_CONFIG : {
      groupCount: 2,
      qualifyPerGroup: 2,
      doubleRound: false,
      allowDraws: true,
      pointsWin: 3,
      pointsDraw: 1,
      pointsLoss: 0,
    }),
    groupStage: null,
    bracketFormat: 'single',
    doubleElim: null,
    league: null,
    history: [],
    thirdPlaceEnabled: true,
    consolationEnabled: true,
    bracket: null,
    presets: [],
  };

  const el = {
    editableTitle: document.getElementById('editable-title'),
    modeTeamsBtn: document.getElementById('mode-teams-btn'),
    modeGroupsBtn: document.getElementById('mode-groups-btn'),
    modeBracketBtn: document.getElementById('mode-bracket-btn'),
    modeLeagueBtn: document.getElementById('mode-league-btn'),
    clearEverythingBtn: document.getElementById('clear-everything-btn'),
    openPresetsBtn: document.getElementById('open-presets-btn'),
    presetsCountBadge: document.getElementById('presets-count-badge'),
    tvModeBtn: document.getElementById('tv-mode-btn'),
    openGuideBtn: document.getElementById('open-guide-btn'),
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    soundIconOn: document.getElementById('sound-icon-on'),
    soundIconOff: document.getElementById('sound-icon-off'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    participantsHeading: document.getElementById('participants-heading'),
    participantsHint: document.getElementById('participants-hint'),
    participantsCount: document.getElementById('participants-count'),
    addParticipantForm: document.getElementById('add-participant-form'),
    participantInput: document.getElementById('participant-input'),
    bulkToggleBtn: document.getElementById('bulk-toggle-btn'),
    bulkBox: document.getElementById('bulk-box'),
    bulkTextarea: document.getElementById('bulk-textarea'),
    bulkAppendBtn: document.getElementById('bulk-append-btn'),
    bulkReplaceBtn: document.getElementById('bulk-replace-btn'),
    genPrefix: document.getElementById('gen-prefix'),
    genCount: document.getElementById('gen-count'),
    genReplaceBtn: document.getElementById('gen-replace-btn'),
    genAppendBtn: document.getElementById('gen-append-btn'),
    shuffleBtn: document.getElementById('shuffle-btn'),
    sortBtn: document.getElementById('sort-btn'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    participantsList: document.getElementById('participants-list'),
    participantsEmpty: document.getElementById('participants-empty'),

    viewTeams: document.getElementById('view-teams'),
    teamSplitMode: document.getElementById('team-split-mode'),
    teamSplitLabel: document.getElementById('team-split-label'),
    teamSplitValue: document.getElementById('team-split-value'),
    teamBalanceToggle: document.getElementById('team-balance-toggle'),
    teamCaptainToggle: document.getElementById('team-captain-toggle'),
    teamsLivePreview: document.getElementById('teams-live-preview'),
    manualTeamForm: document.getElementById('manual-team-form'),
    manualTeamName: document.getElementById('manual-team-name'),
    manualMemberInput: document.getElementById('manual-member-input'),
    manualMemberAddBtn: document.getElementById('manual-member-add-btn'),
    manualTeamCreateBtn: document.getElementById('manual-team-create-btn'),
    manualDraftWrap: document.getElementById('manual-draft-wrap'),
    manualDraftChips: document.getElementById('manual-draft-chips'),
    manualPoolWrap: document.getElementById('manual-pool-wrap'),
    manualPoolChips: document.getElementById('manual-pool-chips'),
    bulkTeamsToggleBtn: document.getElementById('bulk-teams-toggle-btn'),
    bulkTeamsBox: document.getElementById('bulk-teams-box'),
    bulkTeamsTextarea: document.getElementById('bulk-teams-textarea'),
    bulkTeamsAppendBtn: document.getElementById('bulk-teams-append-btn'),
    bulkTeamsReplaceBtn: document.getElementById('bulk-teams-replace-btn'),
    generateTeamsBtn: document.getElementById('generate-teams-btn'),
    sendTeamsToGroupsBtn: document.getElementById('send-teams-to-groups-btn'),
    sendTeamsToBracketBtn: document.getElementById('send-teams-to-bracket-btn'),
    sendTeamsToLeagueBtn: document.getElementById('send-teams-to-league-btn'),
    copyTeamsBtn: document.getElementById('copy-teams-btn'),
    exportTeamsExcelBtn: document.getElementById('export-teams-excel-btn'),
    teamsGrid: document.getElementById('teams-grid'),
    teamsEmpty: document.getElementById('teams-empty'),

    viewGroups: document.getElementById('view-groups'),
    groupCountDec: document.getElementById('group-count-dec'),
    groupCountVal: document.getElementById('group-count-val'),
    groupCountInc: document.getElementById('group-count-inc'),
    groupQualifyDec: document.getElementById('group-qualify-dec'),
    groupQualifyVal: document.getElementById('group-qualify-val'),
    groupQualifyInc: document.getElementById('group-qualify-inc'),
    groupLegSingle: document.getElementById('group-leg-single'),
    groupLegDouble: document.getElementById('group-leg-double'),
    groupDrawsToggle: document.getElementById('group-draws-toggle'),
    groupPtsWin: document.getElementById('group-pts-win'),
    groupPtsDraw: document.getElementById('group-pts-draw'),
    groupPtsLoss: document.getElementById('group-pts-loss'),
    groupsLivePreview: document.getElementById('groups-live-preview'),
    generateGroupsBtn: document.getElementById('generate-groups-btn'),
    advanceGroupsToBracketBtn: document.getElementById('advance-groups-to-bracket-btn'),
    advanceGroupsLabel: document.getElementById('advance-groups-label'),
    groupsOpenLiveBtn: document.getElementById('groups-open-live-btn'),
    groupsOpenLiveLabel: document.getElementById('groups-open-live-label'),
    simulateGroupRoundBtn: document.getElementById('simulate-group-round-btn'),
    resetGroupsBtn: document.getElementById('reset-groups-btn'),
    deleteGroupsBtn: document.getElementById('delete-groups-btn'),
    copyGroupsBtn: document.getElementById('copy-groups-btn'),
    exportGroupsExcelBtn: document.getElementById('export-groups-excel-btn'),
    groupsSummaryBanner: document.getElementById('groups-summary-banner'),
    groupsFilterBar: document.getElementById('groups-filter-bar'),
    groupsContainer: document.getElementById('groups-container'),
    groupsEmpty: document.getElementById('groups-empty'),

    viewBracket: document.getElementById('view-bracket'),
    bracketFormatSingle: document.getElementById('bracket-format-single'),
    bracketFormatDouble: document.getElementById('bracket-format-double'),
    singleElimOptions: document.getElementById('single-elim-options'),
    doubleElimBadge: document.getElementById('double-elim-badge'),
    doubleElimWrap: document.getElementById('double-elim-wrap'),
    deWinnersCanvasWrap: document.getElementById('de-winners-canvas-wrap'),
    deWinnersConnectors: document.getElementById('de-winners-connectors'),
    deWinnersBoard: document.getElementById('de-winners-board'),
    deLosersCanvasWrap: document.getElementById('de-losers-canvas-wrap'),
    deLosersConnectors: document.getElementById('de-losers-connectors'),
    deLosersBoard: document.getElementById('de-losers-board'),
    deGfMatch: document.getElementById('de-gf-match'),
    deGfResetWrap: document.getElementById('de-gf-reset-wrap'),
    deGfResetMatch: document.getElementById('de-gf-reset-match'),
    generateBracketBtn: document.getElementById('generate-bracket-btn'),
    simulateRoundBtn: document.getElementById('simulate-round-btn'),
    resetBracketBtn: document.getElementById('reset-bracket-btn'),
    copyBracketBtn: document.getElementById('copy-bracket-btn'),
    exportBracketExcelBtn: document.getElementById('export-bracket-excel-btn'),
    openLiveBtn: document.getElementById('open-live-btn'),
    openLiveLabel: document.getElementById('open-live-label'),
    copyLiveLinkBtn: document.getElementById('copy-live-link-btn'),
    thirdPlaceToggle: document.getElementById('third-place-toggle'),
    consolationToggle: document.getElementById('consolation-toggle'),
    championBanner: document.getElementById('champion-banner'),
    championNameDisplay: document.getElementById('champion-name-display'),
    runnerupNameDisplay: document.getElementById('runnerup-name-display'),
    thirdBadge: document.getElementById('third-badge'),
    thirdNameDisplay: document.getElementById('third-name-display'),
    bracketBoardWrap: document.getElementById('bracket-board-wrap'),
    bracketCanvasWrap: document.getElementById('bracket-canvas-wrap'),
    bracketConnectors: document.getElementById('bracket-connectors'),
    bracketBoard: document.getElementById('bracket-board'),
    thirdPlaceWrap: document.getElementById('third-place-wrap'),
    thirdPlaceMatch: document.getElementById('third-place-match'),
    consolationWrap: document.getElementById('consolation-wrap'),
    consolationChampBadge: document.getElementById('consolation-champ-badge'),
    consolationChampName: document.getElementById('consolation-champ-name'),
    consolationCanvasWrap: document.getElementById('consolation-canvas-wrap'),
    consolationConnectors: document.getElementById('consolation-connectors'),
    consolationBoard: document.getElementById('consolation-board'),
    bracketEmpty: document.getElementById('bracket-empty'),

    presetsModal: document.getElementById('presets-modal'),
    presetsCloseX: document.getElementById('presets-close-x'),
    savePresetForm: document.getElementById('save-preset-form'),
    presetNameInput: document.getElementById('preset-name-input'),
    presetsList: document.getElementById('presets-list'),
    presetsEmpty: document.getElementById('presets-empty'),
    bracketsCloudBox: document.getElementById('brackets-cloud-box'),
    bracketsCloudStatus: document.getElementById('brackets-cloud-status'),
    bracketsCloudSaveBtn: document.getElementById('brackets-cloud-save-btn'),
    bracketsCloudLoadBtn: document.getElementById('brackets-cloud-load-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),

    championModal: document.getElementById('champion-modal'),
    championCloseX: document.getElementById('champion-close-x'),
    modalChampionName: document.getElementById('modal-champion-name'),
    modalRunnerupName: document.getElementById('modal-runnerup-name'),
    modalThirdRow: document.getElementById('modal-third-row'),
    modalThirdName: document.getElementById('modal-third-name'),
    modalChampWhatsapp: document.getElementById('modal-champ-whatsapp'),
    modalChampExcel: document.getElementById('modal-champ-excel'),
    modalChampArchive: document.getElementById('modal-champ-archive'),
    modalChampReset: document.getElementById('modal-champ-reset'),

    viewLeague: document.getElementById('view-league'),
    leagueSeasonInput: document.getElementById('league-season-input'),
    leagueTabTable: document.getElementById('league-tab-table'),
    leagueTabPlayers: document.getElementById('league-tab-players'),
    leagueTabHistory: document.getElementById('league-tab-history'),
    historyCountBadge: document.getElementById('history-count-badge'),
    leaguePanelTable: document.getElementById('league-panel-table'),
    leaguePanelPlayers: document.getElementById('league-panel-players'),
    leaguePanelHistory: document.getElementById('league-panel-history'),
    leagueDrawsToggle: document.getElementById('league-draws-toggle'),
    leaguePtsWin: document.getElementById('league-pts-win'),
    leaguePtsDraw: document.getElementById('league-pts-draw'),
    leaguePtsLoss: document.getElementById('league-pts-loss'),
    leaguePtsMvp: document.getElementById('league-pts-mvp'),
    leagueAddMatchdayBtn: document.getElementById('league-add-matchday-btn'),
    leagueToggleManualBtn: document.getElementById('league-toggle-manual-btn'),
    leagueArchiveBtn: document.getElementById('league-archive-btn'),
    leagueOpenLiveBtn: document.getElementById('league-open-live-btn'),
    leagueOpenLiveLabel: document.getElementById('league-open-live-label'),
    leagueSimBtn: document.getElementById('league-sim-btn'),
    copyLeagueBtn: document.getElementById('copy-league-btn'),
    exportLeagueExcelBtn: document.getElementById('export-league-excel-btn'),
    resetLeagueBtn: document.getElementById('reset-league-btn'),
    leagueManualBox: document.getElementById('league-manual-box'),
    leagueManualHomeChips: document.getElementById('league-manual-home-chips'),
    leagueManualAwayChips: document.getElementById('league-manual-away-chips'),
    leagueManualAddBtn: document.getElementById('league-manual-add-btn'),
    leagueManualCancelBtn: document.getElementById('league-manual-cancel-btn'),
    leagueSummaryBanner: document.getElementById('league-summary-banner'),
    leagueStandingsWrap: document.getElementById('league-standings-wrap'),
    leagueMatchdaysTabs: document.getElementById('league-matchdays-tabs'),
    leagueMatchesList: document.getElementById('league-matches-list'),
    leagueEmpty: document.getElementById('league-empty'),
    leagueMvpCards: document.getElementById('league-mvp-cards'),
    leaguePlayersTableWrap: document.getElementById('league-players-table-wrap'),
    archiveCurrentBtn: document.getElementById('archive-current-btn'),
    hallOfFameWrap: document.getElementById('hall-of-fame-wrap'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),

    matchStatsModal: document.getElementById('match-stats-modal'),
    matchStatsCloseX: document.getElementById('match-stats-close-x'),
    matchStatsTitle: document.getElementById('match-stats-title'),
    matchStatsMvpChips: document.getElementById('match-stats-mvp-chips'),
    matchStatsMvpInput: document.getElementById('match-stats-mvp-input'),
    matchStatsPlayersList: document.getElementById('match-stats-players-list'),
    matchStatsCancelBtn: document.getElementById('match-stats-cancel-btn'),
    matchStatsSaveBtn: document.getElementById('match-stats-save-btn'),

    guideModal: document.getElementById('guide-modal'),
    guideCloseX: document.getElementById('guide-close-x'),
    guideOkBtn: document.getElementById('guide-ok-btn'),

    confettiCanvas: document.getElementById('confetti-canvas'),
    toastContainer: document.getElementById('toast-container'),
  };

  // =========================================================================
  // 1. UTILIDADES
  // =========================================================================

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function secureRandom() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(secureRandom() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function showToast(message, options) {
    const opts = options || {};
    const toast = document.createElement('div');
    toast.className =
      'pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2 w-full';

    const span = document.createElement('span');
    span.textContent = message;
    toast.appendChild(span);

    if (opts.actionLabel && typeof opts.onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 font-bold text-xs shrink-0 transition';
      btn.textContent = opts.actionLabel;
      btn.addEventListener('click', function () {
        opts.onAction();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    el.toastContainer.appendChild(toast);
    requestAnimationFrame(function () {
      toast.classList.remove('opacity-0', 'translate-y-2');
    });

    setTimeout(function () {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(function () { toast.remove(); }, 300);
    }, opts.duration || 3200);
  }

  function isAdminMode() {
    return Boolean(window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin());
  }

  function saveState() {
    STORAGE.saveState(state);
    triggerCloudAutoSave();
    triggerRoomAutoSave();
    if (TV && typeof TV.refresh === 'function' && TV.isOpen()) TV.refresh();
  }

  // =========================================================================
  // 2. CONFETI LIGERO EN CANVAS
  // =========================================================================

  let confettiAnimId = null;
  function launchConfetti() {
    const canvas = el.confettiCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const palette = ['#22d3ee', '#818cf8', '#34d399', '#fbbf24', '#fb7185', '#c084fc'];
    const particles = [];

    for (let i = 0; i < 140; i++) {
      particles.push({
        x: w * (0.2 + secureRandom() * 0.6),
        y: h * 0.15 + secureRandom() * h * 0.15,
        vx: (secureRandom() - 0.5) * 11,
        vy: -secureRandom() * 10 - 3,
        size: 5 + secureRandom() * 6,
        rot: secureRandom() * Math.PI * 2,
        vrot: (secureRandom() - 0.5) * 0.25,
        color: palette[Math.floor(secureRandom() * palette.length)],
        life: 1,
      });
    }

    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);

    function frame() {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.life <= 0 || p.y > h + 30) continue;
        alive++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26;
        p.vx *= 0.992;
        p.rot += p.vrot;
        p.life -= 0.008;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (alive > 0) {
        confettiAnimId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        confettiAnimId = null;
      }
    }

    confettiAnimId = requestAnimationFrame(frame);
  }

  // =========================================================================
  // 3. MODO DE TRABAJO, TEXTOS CLAROS Y VISTA PREVIA
  // =========================================================================

  function updateModeCopyAndPreview() {
    const isTeams = state.mode === 'teams';
    const isGroups = state.mode === 'groups';
    const isLeague = state.mode === 'league';
    if (el.participantsHeading) {
      el.participantsHeading.textContent = isTeams
        ? 'Jugadores / Personas'
        : (isGroups ? 'Competidores para Grupos / Liga' : (isLeague ? 'Equipos / Jugadores de Liga' : 'Competidores (Jugadores o Equipos)'));
    }
    if (el.participantInput) {
      el.participantInput.placeholder = isTeams
        ? 'Nombre del jugador...'
        : 'Nombre del jugador o equipo...';
    }
    if (el.participantsHint) {
      el.participantsHint.innerHTML = isTeams
        ? 'Agrega <strong>personas individuales</strong>. El generador las repartirá en equipos al azar (o equilibradas por <strong>Nv 1-5</strong>).'
        : (isGroups
          ? 'Agrega <strong>jugadores o equipos</strong> para armar grupos todos contra todos (Round-Robin) con tabla automática.'
          : (isLeague
            ? 'Agrega <strong>competidores o envía equipos</strong> para abrir jornadas, registrar goles/asistencias y calcular el ranking <strong>MVP</strong>.'
            : 'Agrega <strong>jugadores o equipos ya armados</strong>. Se acomodan en llaves con <strong>BYEs</strong> y <strong>Consolación</strong> automática.'));
    }

    if (el.teamsLivePreview) {
      const total = state.participants.length;
      if (total < 2) {
        el.teamsLivePreview.textContent = 'Agrega al menos 2 jugadores a la izquierda para calcular los equipos.';
      } else {
        const val = Math.max(2, Math.min(16, parseInt(state.teamSettings.splitValue, 10) || 2));
        const numTeams = state.teamSettings.splitMode === 'count'
          ? Math.max(2, Math.min(total, val))
          : Math.max(2, Math.ceil(total / val));
        const baseSize = Math.floor(total / numTeams);
        const extra = total % numTeams;
        const sizeLabel = extra === 0
          ? baseSize + (baseSize === 1 ? ' jugador' : ' jugadores')
          : baseSize + ' a ' + (baseSize + 1) + ' jugadores';
        el.teamsLivePreview.textContent =
          'Resultado: ' + total + ' jugadores  ->  ' + numTeams + ' equipos de ' + sizeLabel +
          (state.teamSettings.balance ? ' (balanceados por nivel)' : ' (al azar)');
      }
    }

    if (el.groupsLivePreview && GROUPS) {
      const total = state.participants.length;
      if (total < 2) {
        el.groupsLivePreview.textContent = 'Agrega al menos 2 competidores a la izquierda para calcular la fase de grupos.';
      } else {
        const cfg = GROUPS.sanitizeConfig(state.groupSettings, total);
        const baseSize = Math.floor(total / cfg.groupCount);
        const extra = total % cfg.groupCount;
        let totalMatches = 0;
        let maxJornadas = 0;
        let totalQualifiers = 0;
        for (let g = 0; g < cfg.groupCount; g++) {
          const sz = baseSize + (g < extra ? 1 : 0);
          totalMatches += (sz * (sz - 1) / 2) * (cfg.doubleRound ? 2 : 1);
          const jCount = (sz % 2 === 0 ? sz - 1 : sz) * (cfg.doubleRound ? 2 : 1);
          if (jCount > maxJornadas) maxJornadas = jCount;
          totalQualifiers += Math.min(cfg.qualifyPerGroup, sz);
        }
        const gLabel = cfg.groupCount === 1
          ? 'Liga única de ' + total
          : cfg.groupCount + ' grupos de ' + (extra === 0 ? baseSize : (baseSize + '-' + (baseSize + 1)));
        el.groupsLivePreview.textContent =
          gLabel + ' · ' + totalMatches + ' partidos · ' + maxJornadas + ' jornadas' +
          (cfg.doubleRound ? ' (Ida y Vuelta)' : ' (Solo Ida)') +
          ' · Clasifican ' + totalQualifiers + ' a Llaves';
      }
    }
  }

  function setMode(mode) {
    state.mode = (mode === 'bracket' || mode === 'groups' || mode === 'league') ? mode : 'teams';
    const isTeams = state.mode === 'teams';
    const isGroups = state.mode === 'groups';
    const isBracket = state.mode === 'bracket';
    const isLeague = state.mode === 'league';

    el.viewTeams.classList.toggle('hidden', !isTeams);
    if (el.viewGroups) el.viewGroups.classList.toggle('hidden', !isGroups);
    el.viewBracket.classList.toggle('hidden', !isBracket);
    if (el.viewLeague) el.viewLeague.classList.toggle('hidden', !isLeague);

    el.modeTeamsBtn.className = isTeams
      ? 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow-md'
      : 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 text-slate-400 hover:text-white';

    if (el.modeGroupsBtn) {
      el.modeGroupsBtn.className = isGroups
        ? 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 shadow-md'
        : 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 text-slate-400 hover:text-white';
    }

    el.modeBracketBtn.className = isBracket
      ? 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 shadow-md'
      : 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 text-slate-400 hover:text-white';

    if (el.modeLeagueBtn) {
      el.modeLeagueBtn.className = isLeague
        ? 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 bg-gradient-to-r from-purple-400 to-cyan-400 text-slate-950 shadow-md'
        : 'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 text-slate-400 hover:text-white';
    }

    updateModeCopyAndPreview();
    if (isBracket) scheduleConnectorRedraw();
    if (isLeague) renderLeague();
    saveState();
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

  function parseBulk(raw) {
    return String(raw || '')
      .split(/[\n,;]+/)
      .map(function (s) { return STORAGE.normalizeParticipant(s); })
      .filter(Boolean);
  }

  function renderParticipants() {
    const count = state.participants.length;
    el.participantsCount.textContent = String(count);
    el.participantsList.innerHTML = '';
    el.participantsEmpty.classList.toggle('hidden', count > 0);

    const frag = document.createDocumentFragment();
    state.participants.forEach(function (p, idx) {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900/85 border border-slate-800/90 hover:border-slate-700 transition';
      row.innerHTML =
        '<div class="flex items-center gap-2 min-w-0 flex-1">' +
          '<span class="text-[11px] font-bold text-slate-500 w-5 text-right tabular-nums shrink-0">' + (idx + 1) + '.</span>' +
          '<span class="text-xs sm:text-sm font-semibold text-slate-100 truncate">' + escapeHtml(p.name) + '</span>' +
        '</div>' +
        '<div class="flex items-center gap-1 shrink-0">' +
          '<button type="button" data-cycle-level="' + escapeHtml(p.id) + '" class="px-1.5 py-0.5 rounded-md bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 text-[10px] font-extrabold text-cyan-200 tabular-nums transition" title="Nivel para balancear equipos (clic para cambiar 1 a 5)">Nv ' + (p.level || 3) + '</button>' +
          '<button type="button" data-remove-part="' + escapeHtml(p.id) + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition" aria-label="Eliminar ' + escapeHtml(p.name) + '">' +
            '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
          '</button>' +
        '</div>';
      frag.appendChild(row);
    });
    el.participantsList.appendChild(frag);
    updateModeCopyAndPreview();
    renderManualBuilderChips();
  }

  function clearEverything() {
    const hasAnything = state.participants.length > 0 || state.teams.length > 0 || Boolean(state.groupStage) || Boolean(state.bracket) || Boolean(state.doubleElim) || Boolean(state.league);
    if (!hasAnything) {
      showToast('No hay nada que limpiar.');
      return;
    }

    const backup = {
      participants: JSON.parse(JSON.stringify(state.participants)),
      teams: JSON.parse(JSON.stringify(state.teams)),
      groupStage: state.groupStage ? JSON.parse(JSON.stringify(state.groupStage)) : null,
      bracketFormat: state.bracketFormat,
      doubleElim: state.doubleElim ? JSON.parse(JSON.stringify(state.doubleElim)) : null,
      bracket: state.bracket ? JSON.parse(JSON.stringify(state.bracket)) : null,
      league: state.league ? JSON.parse(JSON.stringify(state.league)) : null,
    };

    state.participants = [];
    state.teams = [];
    state.groupStage = null;
    state.doubleElim = null;
    state.bracket = null;
    state.league = null;
    manualDraftMembers = [];
    activeGroupFilter = 'all';
    activeLeagueMdIdx = 0;
    closeChampionModal();
    saveState();
    renderParticipants();
    renderTeams();
    renderGroups();
    renderBracket();
    renderLeague();
    AUDIO.playRemove();

    showToast('Se limpió el torneo activo (el Historial se conserva).', {
      actionLabel: 'Deshacer',
      duration: 6000,
      onAction: function () {
        state.participants = backup.participants;
        state.teams = backup.teams;
        state.groupStage = backup.groupStage;
        state.bracketFormat = backup.bracketFormat;
        state.doubleElim = backup.doubleElim;
        state.bracket = backup.bracket;
        state.league = backup.league;
        saveState();
        renderParticipants();
        renderTeams();
        renderGroups();
        renderBracket();
        renderLeague();
      },
    });
  }

  // =========================================================================
  // 4. MOTOR DE EQUIPOS ALEATORIOS / BALANCEADOS
  // =========================================================================

  function generateTeams() {
    AUDIO.unlock();
    const list = state.participants;
    if (list.length < 2) {
      showToast('Añade al menos 2 jugadores para generar equipos.');
      el.participantInput.focus();
      return;
    }

    const mode = state.teamSettings.splitMode;
    const val = Math.max(2, Math.min(16, parseInt(state.teamSettings.splitValue, 10) || 2));
    const numTeams = mode === 'count'
      ? Math.max(2, Math.min(list.length, val))
      : Math.max(2, Math.ceil(list.length / val));

    let ordered = shuffleArray(list);
    if (state.teamSettings.balance) {
      ordered.sort(function (a, b) {
        return (b.level || 3) - (a.level || 3);
      });
    }

    const teams = Array.from({ length: numTeams }, function (_, idx) {
      return {
        id: 'team_' + idx,
        name: 'Equipo ' + (idx + 1),
        members: [],
        captainId: null,
      };
    });

    if (state.teamSettings.balance) {
      ordered.forEach(function (member, idx) {
        const round = Math.floor(idx / numTeams);
        const pos = idx % numTeams;
        const teamIdx = round % 2 === 0 ? pos : (numTeams - 1 - pos);
        teams[teamIdx].members.push({ id: member.id, name: member.name, level: member.level || 3 });
      });
    } else {
      ordered.forEach(function (member, idx) {
        teams[idx % numTeams].members.push({ id: member.id, name: member.name, level: member.level || 3 });
      });
    }

    if (state.teamSettings.captain) {
      teams.forEach(function (team) {
        if (team.members.length > 0) {
          const pick = team.members[Math.floor(secureRandom() * team.members.length)];
          team.captainId = pick.id;
        }
      });
    }

    state.teams = teams;
    saveState();
    renderTeams();
    AUDIO.playShuffle();
    showToast(numTeams + ' equipos generados.');
  }

  function renderManualBuilderChips() {
    if (el.manualDraftWrap && el.manualDraftChips) {
      el.manualDraftWrap.classList.toggle('hidden', manualDraftMembers.length === 0);
      el.manualDraftChips.innerHTML = manualDraftMembers.map(function (m) {
        return (
          '<span class="draft-chip">' +
            '<span>' + escapeHtml(m.name) + '</span>' +
            '<button type="button" data-remove-draft="' + escapeHtml(m.id) + '" aria-label="Quitar ' + escapeHtml(m.name) + '">' +
              '<svg class="w-2.5 h-2.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
            '</button>' +
          '</span>'
        );
      }).join('');
    }

    if (el.manualPoolWrap && el.manualPoolChips) {
      const usedNames = {};
      manualDraftMembers.forEach(function (m) {
        if (m && m.name) usedNames[m.name.trim().toLowerCase()] = true;
      });
      state.teams.forEach(function (t) {
        if (!Array.isArray(t.members)) return;
        t.members.forEach(function (m) {
          if (m && m.name) usedNames[m.name.trim().toLowerCase()] = true;
        });
      });

      const available = state.participants.filter(function (p) {
        return p && p.name && !usedNames[p.name.trim().toLowerCase()];
      });

      el.manualPoolWrap.classList.toggle('hidden', available.length === 0);
      el.manualPoolChips.innerHTML = available.map(function (p) {
        return (
          '<button type="button" class="pool-chip" data-pool-add="' + escapeHtml(p.id) + '" title="Añadir ' + escapeHtml(p.name) + ' al equipo">' +
            '<span>+</span><span>' + escapeHtml(p.name) + '</span>' +
          '</button>'
        );
      }).join('');
    }
  }

  function renderTeams() {
    const hasTeams = state.teams.length > 0;
    el.teamsEmpty.classList.toggle('hidden', hasTeams);
    el.teamsGrid.classList.toggle('hidden', !hasTeams);
    if (el.sendTeamsToGroupsBtn) el.sendTeamsToGroupsBtn.disabled = !hasTeams || state.teams.length < 2;
    el.sendTeamsToBracketBtn.disabled = !hasTeams || state.teams.length < 2;
    if (el.sendTeamsToLeagueBtn) el.sendTeamsToLeagueBtn.disabled = !hasTeams || state.teams.length < 2;
    el.copyTeamsBtn.disabled = !hasTeams;
    el.exportTeamsExcelBtn.disabled = !hasTeams;

    el.teamSplitMode.value = state.teamSettings.splitMode;
    el.teamSplitLabel.textContent = state.teamSettings.splitMode === 'count' ? 'Equipos:' : 'Por equipo:';
    el.teamSplitValue.value = String(state.teamSettings.splitValue);
    el.teamBalanceToggle.checked = Boolean(state.teamSettings.balance);
    el.teamCaptainToggle.checked = Boolean(state.teamSettings.captain);
    updateModeCopyAndPreview();
    renderManualBuilderChips();

    if (!hasTeams) {
      el.teamsGrid.innerHTML = '';
      return;
    }

    el.teamsGrid.innerHTML = state.teams.map(function (team, idx) {
      const c = TEAM_COLORS[idx % TEAM_COLORS.length];
      const avg = team.members.length
        ? (team.members.reduce(function (s, m) { return s + (m.level || 3); }, 0) / team.members.length).toFixed(1)
        : '0';

      const membersHtml = team.members.map(function (m, mIdx) {
        const isCap = team.captainId && team.captainId === m.id;
        return (
          '<li class="team-member-draggable flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-cyan-500/40" draggable="true" data-drag-team="' + idx + '" data-drag-member="' + escapeHtml(m.id) + '" title="Arrastra para mover a otro equipo">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<svg class="w-3 h-3 text-slate-600 shrink-0 pointer-events-none" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>' +
              '<span class="text-[10px] font-bold text-slate-500 w-3.5">' + (mIdx + 1) + '.</span>' +
              '<span class="text-xs sm:text-sm font-semibold text-slate-100 truncate">' + escapeHtml(m.name) + '</span>' +
              (isCap ? '<span class="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[9px] font-extrabold uppercase shrink-0">Cap</span>' : '') +
            '</div>' +
            '<div class="flex items-center gap-1 shrink-0">' +
              (state.teamSettings.balance
                ? '<span class="text-[10px] font-bold text-cyan-300 tabular-nums">Nv ' + (m.level || 3) + '</span>'
                : '') +
              '<button type="button" data-remove-team-member="' + idx + '" data-member-id="' + escapeHtml(m.id) + '" class="p-0.5 rounded text-slate-500 hover:text-rose-400 transition" aria-label="Quitar integrante">' +
                '<svg class="w-3 h-3 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
              '</button>' +
            '</div>' +
          '</li>'
        );
      }).join('');

      return (
        '<article class="team-card rounded-2xl p-3.5 bg-slate-900/90 border flex flex-col gap-2.5" data-team-card="' + idx + '" style="border-color:' + c.border + ';">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0 flex-1">' +
              '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + c.dot + ';"></span>' +
              '<input type="text" maxlength="28" data-team-name="' + idx + '" value="' + escapeHtml(team.name) + '" aria-label="Nombre del equipo ' + (idx + 1) + '" class="bg-transparent text-sm font-black text-white outline-none focus:ring-1 focus:ring-cyan-400/50 rounded px-1 -ml-1 min-w-0 flex-1" />' +
            '</div>' +
            '<div class="flex items-center gap-1.5 shrink-0">' +
              '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full" style="background:' + c.bg + ';color:' + c.text + ';">' +
                team.members.length + (state.teamSettings.balance ? ' · Nv ' + avg : '') +
              '</span>' +
              '<button type="button" data-delete-team="' + idx + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition" title="Eliminar equipo" aria-label="Eliminar equipo">' +
                '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          (membersHtml
            ? '<ul class="space-y-1.5">' + membersHtml + '</ul>'
            : '<p class="text-[11px] text-slate-500 italic px-1 py-2 rounded-xl border border-dashed border-slate-800 text-center">Arrastra integrantes aquí o añádelos abajo.</p>') +
          '<form data-add-member-team="' + idx + '" class="flex gap-1.5 pt-1">' +
            '<input type="text" maxlength="32" placeholder="+ Añadir integrante..." class="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 focus:border-cyan-400 outline-none text-[11px] text-white placeholder:text-slate-500" />' +
            '<button type="submit" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 text-cyan-200 text-[11px] font-bold transition">+</button>' +
          '</form>' +
        '</article>'
      );
    }).join('');
  }

  function sendTeamsToGroups() {
    if (!GROUPS) return;
    if (state.teams.length < 2) {
      showToast('Necesitas al menos 2 equipos para crear la fase de grupos.');
      return;
    }
    const entries = state.teams.map(function (t) {
      return {
        id: t.id,
        name: t.name.trim() || 'Equipo',
        members: Array.isArray(t.members) ? t.members.map(function (m) { return m.name; }).filter(Boolean) : [],
      };
    });
    state.groupSettings = GROUPS.sanitizeConfig(state.groupSettings, entries.length);
    state.groupStage = GROUPS.buildGroupStage(entries, state.groupSettings, shuffleArray);
    activeGroupFilter = 'all';
    Object.keys(activeJornadaByGroup).forEach(function (k) { delete activeJornadaByGroup[k]; });
    setMode('groups');
    renderGroups();
    AUDIO.playShuffle();
    showToast('Equipos enviados a Fase de Grupos (' + state.groupStage.groups.length + (state.groupStage.groups.length === 1 ? ' liga).' : ' grupos).'));
  }

  function sendTeamsToBracket() {
    if (state.teams.length < 2) {
      showToast('Necesitas al menos 2 equipos para crear las llaves.');
      return;
    }
    const entries = state.teams.map(function (t) {
      return {
        id: t.id,
        name: t.name.trim() || 'Equipo',
        members: Array.isArray(t.members) ? t.members.map(function (m) { return m.name; }).filter(Boolean) : [],
      };
    });
    if (state.bracketFormat === 'double' && DOUBLE_ELIM && entries.length >= 3) {
      state.doubleElim = DOUBLE_ELIM.buildDoubleElim(entries, { shuffleFn: shuffleArray });
    } else {
      if (state.bracketFormat === 'double' && entries.length < 3) {
        showToast('Doble Eliminación requiere mínimo 3 equipos; usando Eliminación Directa.');
        state.bracketFormat = 'single';
      }
      state.bracket = buildBracket(entries);
    }
    setMode('bracket');
    renderBracket();
    AUDIO.playShuffle();
    showToast('Equipos enviados a Llaves de Torneo (con integrantes).');
  }

  // =========================================================================
  // 4.6 LIGAS MULTI-JORNADA, ESTADÍSTICAS MVP E HISTORIAL (v2.0)
  // =========================================================================

  function ensureLeague() {
    if (!LEAGUE) return null;
    if (!state.league) {
      const sName = el.leagueSeasonInput ? el.leagueSeasonInput.value.trim() : 'Temporada 1';
      state.league = LEAGUE.createEmptyLeague(sName || 'Temporada 1', LEAGUE.DEFAULT_SCORING, true);
    }
    return state.league;
  }

  function sendTeamsToLeague() {
    if (!LEAGUE) return;
    if (state.teams.length < 2) {
      showToast('Necesitas al menos 2 equipos para iniciar la Liga.');
      return;
    }
    const entries = state.teams.map(function (t) {
      return {
        id: t.id,
        name: t.name.trim() || 'Equipo',
        members: Array.isArray(t.members) ? t.members.map(function (m) { return m.name; }).filter(Boolean) : [],
      };
    });
    const sName = el.leagueSeasonInput ? el.leagueSeasonInput.value.trim() : 'Temporada 1';
    state.league = LEAGUE.createEmptyLeague(sName || 'Temporada 1', state.league && state.league.scoring, state.league ? state.league.allowDraws : true);
    LEAGUE.addAutoMatchday(state.league, entries, shuffleArray);
    activeLeagueMdIdx = 0;
    activeLeagueTab = 'table';
    setMode('league');
    AUDIO.playShuffle();
    showToast('Equipos enviados a Liga · Jornada 1 creada.');
  }

  function setLeagueTab(tab) {
    activeLeagueTab = (tab === 'players' || tab === 'history') ? tab : 'table';
    const isT = activeLeagueTab === 'table';
    const isP = activeLeagueTab === 'players';
    const isH = activeLeagueTab === 'history';
    if (el.leaguePanelTable) el.leaguePanelTable.classList.toggle('hidden', !isT);
    if (el.leaguePanelPlayers) el.leaguePanelPlayers.classList.toggle('hidden', !isP);
    if (el.leaguePanelHistory) el.leaguePanelHistory.classList.toggle('hidden', !isH);

    const activeCls = 'px-3 py-1.5 rounded-lg text-xs font-extrabold transition bg-purple-500/25 text-purple-200 border border-purple-400/45 flex items-center gap-1.5';
    const idleCls = 'px-3 py-1.5 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white border border-transparent flex items-center gap-1.5';
    if (el.leagueTabTable) el.leagueTabTable.className = isT ? activeCls : idleCls;
    if (el.leagueTabPlayers) el.leagueTabPlayers.className = isP ? activeCls : idleCls;
    if (el.leagueTabHistory) el.leagueTabHistory.className = isH ? activeCls : idleCls;

    if (isP) renderLeaguePlayers();
    if (isH) renderHistory();
  }

  function buildLeagueStandingsHtml(standings) {
    return (
      '<table class="group-table">' +
        '<thead><tr>' +
          '<th>#</th><th class="col-team">Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th>' +
          '<th>GF</th><th>GC</th><th>DG</th><th>MVPs</th><th>Pts</th><th>Racha</th>' +
        '</tr></thead>' +
        '<tbody>' +
          standings.map(function (r) {
            const dg = r.dg > 0 ? ('+' + r.dg) : String(r.dg);
            const dgCls = r.dg > 0 ? 'text-emerald-300' : (r.dg < 0 ? 'text-rose-300' : 'text-slate-400');
            const formHtml = r.form.length
              ? '<span class="form-strip">' + r.form.map(function (f) {
                  return '<span class="form-dot ' + (f === 'W' ? 'is-w' : (f === 'D' ? 'is-d' : 'is-l')) + '">' + (f === 'W' ? 'G' : (f === 'D' ? 'E' : 'P')) + '</span>';
                }).join('') + '</span>'
              : '<span class="text-slate-600">-</span>';
            return (
              '<tr class="' + (r.pos === 1 && r.pj > 0 ? 'is-qualified' : '') + '">' +
                '<td><span class="pos-badge' + (r.pos === 1 && r.pj > 0 ? ' is-q' : '') + '">' + r.pos + '</span></td>' +
                '<td class="col-team" title="' + escapeHtml(r.name) + '">' + escapeHtml(r.name) + '</td>' +
                '<td>' + r.pj + '</td>' +
                '<td class="text-emerald-300/90 font-semibold">' + r.g + '</td>' +
                '<td class="text-amber-200/80">' + r.e + '</td>' +
                '<td class="text-rose-300/80">' + r.p + '</td>' +
                '<td>' + r.gf + '</td><td>' + r.gc + '</td>' +
                '<td class="font-bold ' + dgCls + '">' + dg + '</td>' +
                '<td class="text-amber-300 font-bold">' + r.mvps + '</td>' +
                '<td class="font-black text-white text-xs">' + r.pts + '</td>' +
                '<td>' + formHtml + '</td>' +
              '</tr>'
            );
          }).join('') +
        '</tbody>' +
      '</table>'
    );
  }

  function renderLeagueSummary(sum) {
    if (!el.leagueSummaryBanner) return;
    if (!sum || !sum.totalMatches) {
      el.leagueSummaryBanner.classList.add('hidden');
      return;
    }
    el.leagueSummaryBanner.classList.remove('hidden');
    const pct = Math.round((sum.playedMatches / sum.totalMatches) * 100);
    const mvpName = sum.leaderboard.seasonMvp ? sum.leaderboard.seasonMvp.name : '';
    el.leagueSummaryBanner.innerHTML =
      '<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">' +
        '<span>Progreso: <strong>' + sum.playedMatches + '/' + sum.totalMatches + '</strong> partidos (' + sum.matchdaysCount + (sum.matchdaysCount === 1 ? ' jornada' : ' jornadas') + ')' +
          (sum.leader ? ' · Líder: <strong class="text-emerald-300">' + escapeHtml(sum.leader.name) + '</strong> (' + sum.leader.pts + ' pts)' : '') +
        '</span>' +
        (mvpName ? '<span class="league-stat-pill" style="border-color:rgba(251,191,36,0.45);color:#fde68a;">MVP: ' + escapeHtml(mvpName) + '</span>' : '') +
      '</div>' +
      '<div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">' +
        '<div class="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-purple-400 to-cyan-400" style="width:' + pct + '%;"></div>' +
      '</div>';
  }

  function renderLeaguePlayers() {
    if (!LEAGUE || !el.leagueMvpCards || !el.leaguePlayersTableWrap) return;
    const sum = LEAGUE.getLeagueSummary(state.league);
    const lb = sum.leaderboard;
    function cardHtml(label, cls, item, sub) {
      return (
        '<div class="league-mvp-card ' + cls + '">' +
          '<p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">' + escapeHtml(label) + '</p>' +
          '<p class="text-lg font-black text-white truncate mt-0.5">' + escapeHtml(item ? item.name : '—') + '</p>' +
          '<p class="text-[11px] text-slate-400 truncate">' + escapeHtml(sub) + '</p>' +
        '</div>'
      );
    }
    el.leagueMvpCards.innerHTML =
      cardHtml('MVP de la Temporada', 'is-gold', lb.seasonMvp, lb.seasonMvp ? ('Índice ' + lb.seasonMvp.score + ' · ' + lb.seasonMvp.teamName) : 'Registra partidos y MVPs') +
      cardHtml('Máximo Anotador', 'is-cyan', lb.topScorer, lb.topScorer ? (lb.topScorer.goals + ' goles/pts · ' + lb.topScorer.teamName) : 'Sin goles registrados') +
      cardHtml('Máximo Asistente', 'is-purple', lb.topAssister, lb.topAssister ? (lb.topAssister.assists + ' asistencias · ' + lb.topAssister.teamName) : 'Sin asistencias registradas');

    if (!lb.players.length) {
      el.leaguePlayersTableWrap.innerHTML = '<p class="p-6 text-center text-xs text-slate-400">Agrega una jornada para comenzar a registrar estadísticas de jugadores.</p>';
      return;
    }

    el.leaguePlayersTableWrap.innerHTML =
      '<table class="group-table">' +
        '<thead><tr><th>#</th><th class="col-team">Jugador</th><th>Equipo</th><th>PJ</th><th>G</th><th>Goles</th><th>Asist.</th><th>MVPs</th><th>Índice MVP</th></tr></thead>' +
        '<tbody>' +
          lb.players.map(function (p) {
            return (
              '<tr class="' + (p.rank === 1 && p.score > 0 ? 'is-qualified' : '') + '">' +
                '<td><span class="pos-badge' + (p.rank === 1 && p.score > 0 ? ' is-q' : '') + '">' + p.rank + '</span></td>' +
                '<td class="col-team">' + escapeHtml(p.name) + '</td>' +
                '<td class="text-slate-400">' + escapeHtml(p.teamName || '—') + '</td>' +
                '<td>' + p.pj + '</td>' +
                '<td class="text-emerald-300">' + p.wins + '</td>' +
                '<td class="text-cyan-300 font-bold">' + p.goals + '</td>' +
                '<td class="text-purple-300 font-bold">' + p.assists + '</td>' +
                '<td class="text-amber-300 font-bold">' + p.mvps + '</td>' +
                '<td class="font-black text-white">' + p.score + '</td>' +
              '</tr>'
            );
          }).join('') +
        '</tbody>' +
      '</table>';
  }

  function renderHistory() {
    if (!LEAGUE || !el.historyList || !el.hallOfFameWrap) return;
    const hist = Array.isArray(state.history) ? state.history : [];
    if (el.historyCountBadge) {
      el.historyCountBadge.textContent = String(hist.length);
      el.historyCountBadge.classList.toggle('hidden', hist.length === 0);
    }
    if (el.historyEmpty) el.historyEmpty.classList.toggle('hidden', hist.length > 0);

    const hof = LEAGUE.computeHallOfFame(hist);
    el.hallOfFameWrap.innerHTML = hof.length
      ? '<p class="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Palmarés Global (Salón de la Fama)</p>' +
        '<div class="flex flex-wrap gap-2">' +
          hof.slice(0, 10).map(function (h) {
            return '<div class="hof-badge"><strong class="text-white">' + escapeHtml(h.name) + '</strong>' +
              '<span class="text-[10px] font-bold text-amber-300">' + h.titles + 'T</span>' +
              (h.runnerUps ? '<span class="text-[10px] text-slate-400">' + h.runnerUps + 'S</span>' : '') +
              (h.mvpAwards ? '<span class="text-[10px] text-purple-300">' + h.mvpAwards + ' MVP</span>' : '') +
            '</div>';
          }).join('') +
        '</div>'
      : '';

    el.historyList.innerHTML = hist.map(function (h) {
      const dateTxt = h.archivedAt ? h.archivedAt.slice(0, 10) : '';
      return (
        '<div class="history-card">' +
          '<div class="min-w-0 flex-1 space-y-1">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<p class="text-sm font-black text-white truncate">' + escapeHtml(h.title) + '</p>' +
              '<span class="league-stat-pill">' + escapeHtml(h.formatLabel || h.format) + '</span>' +
              (dateTxt ? '<span class="text-[10px] text-slate-500">' + escapeHtml(dateTxt) + '</span>' : '') +
            '</div>' +
            '<div class="flex flex-wrap gap-2 text-xs">' +
              (h.champion ? '<span class="text-amber-300 font-bold">1ro: ' + escapeHtml(h.champion) + '</span>' : '') +
              (h.runnerUp ? '<span class="text-slate-300">2do: ' + escapeHtml(h.runnerUp) + '</span>' : '') +
              (h.third ? '<span class="text-orange-300">3ro: ' + escapeHtml(h.third) + '</span>' : '') +
              (h.mvp ? '<span class="text-purple-300 font-bold">MVP: ' + escapeHtml(h.mvp) + '</span>' : '') +
              (h.topScorer ? '<span class="text-cyan-300">Goleador: ' + escapeHtml(h.topScorer) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<button type="button" data-del-history="' + escapeHtml(h.id) + '" class="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition" title="Eliminar registro" aria-label="Eliminar registro">' +
            '<svg class="w-4 h-4 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>' +
          '</button>' +
        '</div>'
      );
    }).join('');
  }

  function renderLeagueStandingsInPlace() {
    if (!LEAGUE || !state.league) return;
    const sum = LEAGUE.getLeagueSummary(state.league);
    renderLeagueSummary(sum);
    if (el.leagueStandingsWrap) el.leagueStandingsWrap.innerHTML = buildLeagueStandingsHtml(sum.standings);
  }

  function renderLeagueManualChips() {
    if (!el.leagueManualHomeChips || !el.leagueManualAwayChips) return;
    const pool = (state.league && state.league.teams && state.league.teams.length)
      ? state.league.teams
      : state.participants;
    if (!pool.length) {
      el.leagueManualHomeChips.innerHTML = '<span class="text-[11px] text-slate-500">Sin equipos disponibles</span>';
      el.leagueManualAwayChips.innerHTML = '<span class="text-[11px] text-slate-500">Sin equipos disponibles</span>';
      return;
    }
    if (!manualHomeId && pool[0]) manualHomeId = String(pool[0].id);
    if (!manualAwayId && pool[1]) manualAwayId = String(pool[1].id);
    el.leagueManualHomeChips.innerHTML = pool.map(function (t) {
      return '<button type="button" data-lm-home="' + escapeHtml(t.id) + '" class="group-pill-btn text-[10px]' + (String(t.id) === manualHomeId ? ' is-active' : '') + '">' + escapeHtml(t.name) + '</button>';
    }).join('');
    el.leagueManualAwayChips.innerHTML = pool.map(function (t) {
      return '<button type="button" data-lm-away="' + escapeHtml(t.id) + '" class="group-pill-btn text-[10px]' + (String(t.id) === manualAwayId ? ' is-active' : '') + '">' + escapeHtml(t.name) + '</button>';
    }).join('');
  }

  function renderLeague() {
    if (!LEAGUE || !el.viewLeague) return;
    const lg = state.league;
    const hasLg = Boolean(lg && Array.isArray(lg.matchdays) && lg.matchdays.length > 0);

    if (el.leagueSeasonInput && lg) el.leagueSeasonInput.value = lg.seasonName || 'Temporada 1';
    const sc = LEAGUE.sanitizeScoring(lg ? lg.scoring : LEAGUE.DEFAULT_SCORING);
    const allowD = lg ? lg.allowDraws !== false : true;
    if (el.leagueDrawsToggle) el.leagueDrawsToggle.checked = allowD;
    if (el.leaguePtsWin) el.leaguePtsWin.value = String(sc.win);
    if (el.leaguePtsDraw) { el.leaguePtsDraw.value = String(sc.draw); el.leaguePtsDraw.disabled = !allowD; }
    if (el.leaguePtsLoss) el.leaguePtsLoss.value = String(sc.loss);
    if (el.leaguePtsMvp) el.leaguePtsMvp.value = String(sc.mvpBonus);

    if (el.leagueEmpty) el.leagueEmpty.classList.toggle('hidden', hasLg);
    if (el.leagueStandingsWrap) el.leagueStandingsWrap.classList.toggle('hidden', !hasLg);
    if (el.leagueMatchdaysTabs) el.leagueMatchdaysTabs.classList.toggle('hidden', !hasLg);
    if (el.leagueMatchesList) el.leagueMatchesList.classList.toggle('hidden', !hasLg);
    if (el.leagueArchiveBtn) el.leagueArchiveBtn.disabled = !hasLg;
    if (el.leagueSimBtn) el.leagueSimBtn.disabled = !hasLg;
    if (el.copyLeagueBtn) el.copyLeagueBtn.disabled = !hasLg;
    if (el.exportLeagueExcelBtn) el.exportLeagueExcelBtn.disabled = !hasLg;
    if (el.resetLeagueBtn) el.resetLeagueBtn.disabled = !hasLg;

    renderLeagueManualChips();
    setLeagueTab(activeLeagueTab);
    renderHistory();

    if (!hasLg) {
      if (el.leagueSummaryBanner) el.leagueSummaryBanner.classList.add('hidden');
      renderLeaguePlayers();
      return;
    }

    const sum = LEAGUE.getLeagueSummary(lg);
    renderLeagueSummary(sum);
    el.leagueStandingsWrap.innerHTML = buildLeagueStandingsHtml(sum.standings);

    if (activeLeagueMdIdx >= lg.matchdays.length) activeLeagueMdIdx = lg.matchdays.length - 1;
    if (activeLeagueMdIdx < 0) activeLeagueMdIdx = 0;

    el.leagueMatchdaysTabs.innerHTML = lg.matchdays.map(function (md, idx) {
      const done = (md.matches || []).filter(function (m) { return LEAGUE.isMatchPlayed(m, allowD); }).length;
      const total = (md.matches || []).length;
      return '<button type="button" data-lg-md="' + idx + '" class="group-pill-btn text-[11px]' + (idx === activeLeagueMdIdx ? ' is-active' : '') + '">' +
        escapeHtml(md.label) + ' <span class="opacity-70">(' + done + '/' + total + ')</span></button>';
    }).join('');

    const curMd = lg.matchdays[activeLeagueMdIdx];
    el.leagueMatchesList.innerHTML = (curMd.matches || []).map(function (m, mIdx) {
      const played = LEAGUE.isMatchPlayed(m, allowD);
      const warn = LEAGUE.isMatchDrawBlocked(m, allowD);
      const sA = LEAGUE.parseScore(m.scoreA);
      const sB = LEAGUE.parseScore(m.scoreB);
      const hasStats = Boolean(m.mvp || (Array.isArray(m.events) && m.events.length));
      return (
        '<div class="league-match-row' + (played ? ' is-played' : '') + (warn ? ' is-draw-warn' : '') + '" data-l-row="' + activeLeagueMdIdx + '_' + mIdx + '">' +
          '<span class="text-xs font-bold text-right truncate ' + (played && sA > sB ? 'text-emerald-300' : 'text-slate-100') + '">' + escapeHtml(m.aName) + '</span>' +
          '<input type="number" min="0" max="99" class="league-score-input" data-l-score="' + activeLeagueMdIdx + '" data-l-midx="' + mIdx + '" data-l-side="a" value="' + escapeHtml(m.scoreA == null ? '' : m.scoreA) + '" placeholder="-" />' +
          '<span class="text-[10px] font-black text-slate-500">vs</span>' +
          '<input type="number" min="0" max="99" class="league-score-input" data-l-score="' + activeLeagueMdIdx + '" data-l-midx="' + mIdx + '" data-l-side="b" value="' + escapeHtml(m.scoreB == null ? '' : m.scoreB) + '" placeholder="-" />' +
          '<span class="text-xs font-bold text-left truncate ' + (played && sB > sA ? 'text-emerald-300' : 'text-slate-100') + '">' + escapeHtml(m.bName) + '</span>' +
          '<button type="button" class="league-mvp-btn' + (hasStats ? ' has-stats' : '') + '" data-l-stats="' + activeLeagueMdIdx + '" data-l-midx="' + mIdx + '" title="Asignar MVP y goles/asistencias">' +
            (m.mvp ? ('MVP: ' + escapeHtml(m.mvp.slice(0, 12))) : 'MVP / Stats') +
          '</button>' +
        '</div>'
      );
    }).join('') + (curMd.byeTeam ? '<p class="text-[10px] text-slate-400 italic px-1">Descansa: ' + escapeHtml(curMd.byeTeam.name) + '</p>' : '');

    if (activeLeagueTab === 'players') renderLeaguePlayers();
  }

  function archiveTournamentToHistory(sourceMode) {
    if (!LEAGUE) return;
    const entry = LEAGUE.createHistoryEntry({
      sourceMode: sourceMode,
      title: state.title,
      league: state.league,
      groupStage: state.groupStage,
      bracketFormat: state.bracketFormat,
      doubleElim: state.doubleElim,
      bracket: state.bracket,
      thirdPlaceEnabled: state.thirdPlaceEnabled,
    });
    if (!entry) {
      showToast('Aún no hay ganador o resultados suficientes para archivar.');
      return;
    }
    if (!Array.isArray(state.history)) state.history = [];
    state.history.unshift(entry);
    if (state.history.length > LEAGUE.MAX_HISTORY) state.history.length = LEAGUE.MAX_HISTORY;
    saveState();
    renderHistory();
    AUDIO.playAdd();
    showToast('Archivado en Historial: ' + entry.title);
  }

  function openMatchStatsModal(mdIdx, mIdx) {
    if (!state.league || !state.league.matchdays[mdIdx] || !state.league.matchdays[mdIdx].matches[mIdx]) return;
    const m = state.league.matchdays[mdIdx].matches[mIdx];
    const eventsMap = {};
    (m.events || []).forEach(function (ev) {
      eventsMap[ev.team + '|' + ev.player] = { player: ev.player, team: ev.team, goals: ev.goals || 0, assists: ev.assists || 0 };
    });
    editingStatsRef = { mdIdx: mdIdx, mIdx: mIdx, mvp: m.mvp || '', eventsMap: eventsMap };
    if (el.matchStatsTitle) el.matchStatsTitle.textContent = m.aName + ' vs ' + m.bName;
    if (el.matchStatsMvpInput) el.matchStatsMvpInput.value = m.mvp || '';
    drawMatchStatsModalBody();
    if (el.matchStatsModal) {
      el.matchStatsModal.classList.remove('hidden');
      el.matchStatsModal.classList.add('flex');
    }
  }

  function drawMatchStatsModalBody() {
    if (!editingStatsRef || !state.league) return;
    const m = state.league.matchdays[editingStatsRef.mdIdx].matches[editingStatsRef.mIdx];
    const aRoster = (Array.isArray(m.aMembers) && m.aMembers.length ? m.aMembers : [m.aName]).map(function (n) { return { name: n, team: 'a', teamLabel: m.aName }; });
    const bRoster = (Array.isArray(m.bMembers) && m.bMembers.length ? m.bMembers : [m.bName]).map(function (n) { return { name: n, team: 'b', teamLabel: m.bName }; });
    const all = aRoster.concat(bRoster);

    if (el.matchStatsMvpChips) {
      el.matchStatsMvpChips.innerHTML = all.map(function (p) {
        const active = editingStatsRef.mvp.trim().toLowerCase() === p.name.trim().toLowerCase();
        return '<button type="button" data-ms-mvp="' + escapeHtml(p.name) + '" class="group-pill-btn text-[11px]' + (active ? ' is-active' : '') + '">' + escapeHtml(p.name) + '</button>';
      }).join('');
    }
    if (el.matchStatsPlayersList) {
      el.matchStatsPlayersList.innerHTML = all.map(function (p) {
        const key = p.team + '|' + p.name;
        const ev = editingStatsRef.eventsMap[key] || { goals: 0, assists: 0 };
        return (
          '<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/75 border border-slate-800">' +
            '<div class="min-w-0">' +
              '<p class="text-xs font-bold text-white truncate">' + escapeHtml(p.name) + '</p>' +
              '<p class="text-[10px] text-slate-500 truncate">' + escapeHtml(p.teamLabel) + '</p>' +
            '</div>' +
            '<div class="flex items-center gap-3 shrink-0 text-[11px]">' +
              '<div class="flex items-center gap-1"><span class="text-cyan-300 font-bold">G</span>' +
                '<button type="button" class="group-stepper-btn" style="width:22px;height:22px;" data-ms-stat="' + escapeHtml(key) + '" data-ms-field="goals" data-ms-delta="-1">-</button>' +
                '<span class="w-5 text-center font-black tabular-nums">' + ev.goals + '</span>' +
                '<button type="button" class="group-stepper-btn" style="width:22px;height:22px;" data-ms-stat="' + escapeHtml(key) + '" data-ms-field="goals" data-ms-delta="1">+</button>' +
              '</div>' +
              '<div class="flex items-center gap-1"><span class="text-purple-300 font-bold">A</span>' +
                '<button type="button" class="group-stepper-btn" style="width:22px;height:22px;" data-ms-stat="' + escapeHtml(key) + '" data-ms-field="assists" data-ms-delta="-1">-</button>' +
                '<span class="w-5 text-center font-black tabular-nums">' + ev.assists + '</span>' +
                '<button type="button" class="group-stepper-btn" style="width:22px;height:22px;" data-ms-stat="' + escapeHtml(key) + '" data-ms-field="assists" data-ms-delta="1">+</button>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }
  }

  function closeMatchStatsModal() {
    editingStatsRef = null;
    if (el.matchStatsModal) {
      el.matchStatsModal.classList.add('hidden');
      el.matchStatsModal.classList.remove('flex');
    }
  }

  function saveMatchStatsModal() {
    if (!editingStatsRef || !LEAGUE || !state.league) return;
    const m = state.league.matchdays[editingStatsRef.mdIdx].matches[editingStatsRef.mIdx];
    const mvpVal = el.matchStatsMvpInput ? el.matchStatsMvpInput.value.trim() : editingStatsRef.mvp;
    const evList = Object.keys(editingStatsRef.eventsMap).map(function (k) { return editingStatsRef.eventsMap[k]; });
    LEAGUE.setMatchPlayerStats(m, mvpVal, evList);
    closeMatchStatsModal();
    saveState();
    renderLeague();
    AUDIO.playAdd();
    showToast('Estadísticas guardadas.');
  }

  // =========================================================================
  // 4.5 MOTOR DE FASE DE GRUPOS / ROUND-ROBIN (v1.4)
  // =========================================================================

  function syncGroupConfigUI() {
    if (!GROUPS) return;
    const refCount = state.participants.length >= 2 ? state.participants.length : 16;
    const cfg = GROUPS.sanitizeConfig(state.groupSettings, refCount);
    state.groupSettings = Object.assign({}, state.groupSettings, {
      doubleRound: cfg.doubleRound,
      allowDraws: cfg.allowDraws,
      pointsWin: cfg.pointsWin,
      pointsDraw: cfg.pointsDraw,
      pointsLoss: cfg.pointsLoss,
    });
    const maxG = state.participants.length >= 2 ? Math.min(8, Math.max(1, Math.floor(state.participants.length / 2))) : 8;
    const shownG = Math.max(1, Math.min(maxG, parseInt(state.groupSettings.groupCount, 10) || 2));
    const shownQ = Math.max(1, Math.min(4, parseInt(state.groupSettings.qualifyPerGroup, 10) || 2));

    if (el.groupCountVal) el.groupCountVal.textContent = String(shownG);
    if (el.groupCountDec) el.groupCountDec.disabled = shownG <= 1;
    if (el.groupCountInc) el.groupCountInc.disabled = shownG >= maxG;

    if (el.groupQualifyVal) el.groupQualifyVal.textContent = String(shownQ);
    if (el.groupQualifyDec) el.groupQualifyDec.disabled = shownQ <= 1;
    if (el.groupQualifyInc) el.groupQualifyInc.disabled = shownQ >= 4;

    if (el.groupLegSingle) {
      el.groupLegSingle.className = !cfg.doubleRound
        ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition bg-cyan-500/25 text-cyan-200 border border-cyan-400/45'
        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.groupLegDouble) {
      el.groupLegDouble.className = cfg.doubleRound
        ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition bg-cyan-500/25 text-cyan-200 border border-cyan-400/45'
        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.groupDrawsToggle) el.groupDrawsToggle.checked = cfg.allowDraws;
    if (el.groupPtsWin) el.groupPtsWin.value = String(cfg.pointsWin);
    if (el.groupPtsDraw) {
      el.groupPtsDraw.value = String(cfg.pointsDraw);
      el.groupPtsDraw.disabled = !cfg.allowDraws;
    }
    if (el.groupPtsLoss) el.groupPtsLoss.value = String(cfg.pointsLoss);

    document.querySelectorAll('[data-group-preset]').forEach(function (btn) {
      const val = parseInt(btn.getAttribute('data-group-preset'), 10);
      btn.classList.toggle('is-active', val === shownG);
      btn.disabled = val > maxG;
    });

    updateModeCopyAndPreview();
  }

  function applyGroupConfigChange(patch, recalculateStandings) {
    if (!GROUPS) return;
    state.groupSettings = Object.assign({}, state.groupSettings, patch);
    if (recalculateStandings && state.groupStage) {
      const gsCfg = state.groupStage.config;
      if (patch.qualifyPerGroup != null) gsCfg.qualifyPerGroup = Math.max(1, Math.min(4, parseInt(patch.qualifyPerGroup, 10) || 2));
      if (patch.allowDraws != null) gsCfg.allowDraws = Boolean(patch.allowDraws);
      if (patch.pointsWin != null) gsCfg.pointsWin = Math.max(0, Math.min(10, parseInt(patch.pointsWin, 10) || 0));
      if (patch.pointsDraw != null) gsCfg.pointsDraw = Math.max(0, Math.min(10, parseInt(patch.pointsDraw, 10) || 0));
      if (patch.pointsLoss != null) gsCfg.pointsLoss = Math.max(0, Math.min(10, parseInt(patch.pointsLoss, 10) || 0));
    }
    saveState();
    syncGroupConfigUI();
    if (recalculateStandings && state.groupStage) renderGroups();
  }

  function generateGroups() {
    if (!GROUPS) return;
    AUDIO.unlock();
    if (state.participants.length < 2) {
      showToast('Añade al menos 2 competidores para sortear los grupos.');
      el.participantInput.focus();
      return;
    }
    state.groupSettings = GROUPS.sanitizeConfig(state.groupSettings, state.participants.length);
    state.groupStage = GROUPS.buildGroupStage(state.participants, state.groupSettings, shuffleArray);
    activeGroupFilter = 'all';
    Object.keys(activeJornadaByGroup).forEach(function (k) { delete activeJornadaByGroup[k]; });
    saveState();
    renderGroups();
    AUDIO.playShuffle();
    const gLen = state.groupStage.groups.length;
    showToast(gLen === 1 ? 'Liga Round-Robin generada.' : (gLen + ' grupos sorteados.'));
  }

  function buildStandingsRowsHtml(standings) {
    return standings.map(function (row) {
      const dgStr = row.dg > 0 ? ('+' + row.dg) : String(row.dg);
      const dgCls = row.dg > 0 ? 'text-emerald-300' : (row.dg < 0 ? 'text-rose-300' : 'text-slate-400');
      const formHtml = row.form.length
        ? '<span class="form-strip">' + row.form.map(function (f) {
            const cls = f === 'W' ? 'is-w' : (f === 'D' ? 'is-d' : 'is-l');
            const lbl = f === 'W' ? 'G' : (f === 'D' ? 'E' : 'P');
            return '<span class="form-dot ' + cls + '">' + lbl + '</span>';
          }).join('') + '</span>'
        : '<span class="text-slate-600">-</span>';
      return (
        '<tr class="' + (row.qualified ? 'is-qualified' : '') + '">' +
          '<td><span class="pos-badge' + (row.qualified ? ' is-q' : '') + '">' + row.pos + '</span></td>' +
          '<td class="col-team" title="' + escapeHtml(row.name) + '">' + escapeHtml(row.name) + '</td>' +
          '<td>' + row.pj + '</td>' +
          '<td class="text-emerald-300/90 font-semibold">' + row.g + '</td>' +
          '<td class="text-amber-200/80">' + row.e + '</td>' +
          '<td class="text-rose-300/80">' + row.p + '</td>' +
          '<td>' + row.gf + '</td>' +
          '<td>' + row.gc + '</td>' +
          '<td class="font-bold ' + dgCls + '">' + dgStr + '</td>' +
          '<td class="font-black text-white text-xs">' + row.pts + '</td>' +
          '<td>' + formHtml + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderGroupsSummaryBanner(summary) {
    if (!el.groupsSummaryBanner) return;
    if (!summary || !summary.totalMatches) {
      el.groupsSummaryBanner.classList.add('hidden');
      return;
    }
    el.groupsSummaryBanner.classList.remove('hidden');
    const pct = Math.round((summary.playedMatches / summary.totalMatches) * 100);
    const barCls = summary.isComplete ? 'bg-gradient-to-r from-emerald-400 to-cyan-400' : 'bg-gradient-to-r from-indigo-400 to-cyan-400';

    let headline = '';
    if (summary.isComplete) {
      if (state.groupStage.groups.length === 1 && summary.leader) {
        headline = 'Liga completada · Campeón: <strong class="text-amber-300">' + escapeHtml(summary.leader.name) + '</strong> (' + summary.leader.pts + ' pts)';
      } else {
        headline = '<strong class="text-emerald-300">Fase de grupos completada</strong> · Lista para pasar los clasificados a Llaves.';
      }
    } else {
      headline = 'Progreso: <strong class="text-white">' + summary.playedMatches + ' / ' + summary.totalMatches + '</strong> partidos jugados (' + pct + '%)';
    }

    el.groupsSummaryBanner.innerHTML =
      '<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">' +
        '<span>' + headline + '</span>' +
        (summary.remainingMatches > 0
          ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300">Faltan ' + summary.remainingMatches + '</span>'
          : '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">100% Completo</span>') +
      '</div>' +
      '<div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">' +
        '<div class="h-full rounded-full transition-all duration-300 ' + barCls + '" style="width:' + pct + '%;"></div>' +
      '</div>';
  }

  function refreshGroupStandingsInPlace(gIdx) {
    if (!GROUPS || !state.groupStage) return;
    const summary = GROUPS.getGroupStageSummary(state.groupStage);
    const gt = summary.groupTables[gIdx];
    if (!gt) return;
    const tbody = el.groupsContainer && el.groupsContainer.querySelector('[data-standings-body="' + gIdx + '"]');
    if (tbody) tbody.innerHTML = buildStandingsRowsHtml(gt.standings);
    const prog = el.groupsContainer && el.groupsContainer.querySelector('[data-group-progress="' + gIdx + '"]');
    if (prog) prog.textContent = gt.played + '/' + gt.total + ' jugados';
    renderGroupsSummaryBanner(summary);
  }

  function renderGroups() {
    if (!GROUPS || !el.groupsContainer) return;
    syncGroupConfigUI();

    const gs = state.groupStage;
    const hasGroups = Boolean(gs && Array.isArray(gs.groups) && gs.groups.length > 0);
    el.groupsEmpty.classList.toggle('hidden', hasGroups);
    el.groupsContainer.classList.toggle('hidden', !hasGroups);
    if (el.advanceGroupsToBracketBtn) el.advanceGroupsToBracketBtn.disabled = !hasGroups;
    if (el.simulateGroupRoundBtn) el.simulateGroupRoundBtn.disabled = !hasGroups;
    if (el.resetGroupsBtn) el.resetGroupsBtn.disabled = !hasGroups;
    if (el.deleteGroupsBtn) el.deleteGroupsBtn.disabled = !hasGroups;
    if (el.copyGroupsBtn) el.copyGroupsBtn.disabled = !hasGroups;
    if (el.exportGroupsExcelBtn) el.exportGroupsExcelBtn.disabled = !hasGroups;

    if (!hasGroups) {
      el.groupsContainer.innerHTML = '';
      if (el.groupsSummaryBanner) el.groupsSummaryBanner.classList.add('hidden');
      if (el.groupsFilterBar) el.groupsFilterBar.classList.add('hidden');
      if (el.advanceGroupsLabel) el.advanceGroupsLabel.textContent = 'Pasar clasificados a Llaves';
      return;
    }

    const summary = GROUPS.getGroupStageSummary(gs);
    renderGroupsSummaryBanner(summary);

    const qualInfo = GROUPS.buildQualifiedEntrantsForPlayoffs(gs);
    if (el.advanceGroupsLabel) {
      el.advanceGroupsLabel.textContent = 'Pasar ' + qualInfo.entrants.length + ' clasificados a Llaves';
    }

    const groupCount = gs.groups.length;
    if (activeGroupFilter !== 'all' && !gs.groups.some(function (_, idx) { return String(idx) === activeGroupFilter; })) {
      activeGroupFilter = 'all';
    }

    if (el.groupsFilterBar) {
      el.groupsFilterBar.classList.toggle('hidden', groupCount <= 1);
      if (groupCount > 1) {
        const pills = ['<button type="button" data-g-filter="all" class="group-pill-btn' + (activeGroupFilter === 'all' ? ' is-active' : '') + '">Todos (' + groupCount + ')</button>'];
        gs.groups.forEach(function (g, idx) {
          pills.push('<button type="button" data-g-filter="' + idx + '" class="group-pill-btn' + (activeGroupFilter === String(idx) ? ' is-active' : '') + '">' + escapeHtml(g.name) + '</button>');
        });
        el.groupsFilterBar.innerHTML = pills.join('');
      }
    }

    const showTwoCols = groupCount > 1 && activeGroupFilter === 'all';
    el.groupsContainer.className = showTwoCols
      ? 'grid grid-cols-1 xl:grid-cols-2 gap-4'
      : 'grid grid-cols-1 gap-4';

    const allowDraws = gs.config.allowDraws !== false;

    el.groupsContainer.innerHTML = summary.groupTables.map(function (gt, gIdx) {
      if (activeGroupFilter !== 'all' && activeGroupFilter !== String(gIdx)) return '';
      const group = gt.group;
      const rounds = Array.isArray(group.rounds) ? group.rounds : [];
      if (activeJornadaByGroup[gIdx] == null || activeJornadaByGroup[gIdx] >= rounds.length) {
        activeJornadaByGroup[gIdx] = 0;
      }
      const activeR = activeJornadaByGroup[gIdx];
      const currentRound = rounds[activeR];

      const jornadaTabsHtml = rounds.map(function (rnd, rIdx) {
        const isAct = rIdx === activeR;
        const doneCount = rnd.matches.filter(function (m) { return GROUPS.isMatchPlayed(m, allowDraws); }).length;
        const isDone = doneCount === rnd.matches.length && rnd.matches.length > 0;
        const labelShort = 'J' + (rIdx + 1) + (gs.config.doubleRound ? (rnd.leg === 2 ? 'V' : 'I') : '');
        return (
          '<button type="button" data-g-jornada="' + gIdx + '" data-g-ridx="' + rIdx + '" class="group-pill-btn text-[10px] py-1 px-2' + (isAct ? ' is-active' : '') + '"' +
          (isDone && !isAct ? ' style="border-color:rgba(16,185,129,0.45);color:#6ee7b7;"' : '') +
          ' title="' + escapeHtml(rnd.label) + ' (' + doneCount + '/' + rnd.matches.length + ')">' +
            labelShort +
          '</button>'
        );
      }).join('');

      const matchesHtml = currentRound
        ? currentRound.matches.map(function (m, mIdx) {
            const played = GROUPS.isMatchPlayed(m, allowDraws);
            const drawWarn = GROUPS.isMatchDrawBlocked(m, allowDraws);
            const sA = GROUPS.parseScore(m.scoreA);
            const sB = GROUPS.parseScore(m.scoreB);
            const aWin = played && sA > sB;
            const bWin = played && sB > sA;
            const hasAny = (m.scoreA !== '' && m.scoreA != null) || (m.scoreB !== '' && m.scoreB != null);
            return (
              '<div class="group-match-row' + (played ? ' is-played' : '') + (drawWarn ? ' is-draw-warn' : '') + '" data-g-row="' + gIdx + '_' + activeR + '_' + mIdx + '">' +
                '<button type="button" class="group-team-btn is-home' + (aWin ? ' is-winner' : '') + '" data-g-quickwin="' + gIdx + '" data-g-ridx="' + activeR + '" data-g-midx="' + mIdx + '" data-g-side="a" title="Clic para victoria rápida 1-0 de ' + escapeHtml(m.a.name) + '">' + escapeHtml(m.a.name) + '</button>' +
                '<input type="number" min="0" max="99" class="group-score-input" data-g-score="' + gIdx + '" data-g-ridx="' + activeR + '" data-g-midx="' + mIdx + '" data-g-side="a" value="' + escapeHtml(m.scoreA == null ? '' : m.scoreA) + '" placeholder="-" aria-label="Marcador de ' + escapeHtml(m.a.name) + '" />' +
                '<span class="text-[10px] font-black text-slate-500">vs</span>' +
                '<input type="number" min="0" max="99" class="group-score-input" data-g-score="' + gIdx + '" data-g-ridx="' + activeR + '" data-g-midx="' + mIdx + '" data-g-side="b" value="' + escapeHtml(m.scoreB == null ? '' : m.scoreB) + '" placeholder="-" aria-label="Marcador de ' + escapeHtml(m.b.name) + '" />' +
                '<button type="button" class="group-team-btn is-away' + (bWin ? ' is-winner' : '') + '" data-g-quickwin="' + gIdx + '" data-g-ridx="' + activeR + '" data-g-midx="' + mIdx + '" data-g-side="b" title="Clic para victoria rápida 0-1 de ' + escapeHtml(m.b.name) + '">' + escapeHtml(m.b.name) + '</button>' +
                '<button type="button" class="w-6 h-6 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 transition' + (hasAny ? '' : ' opacity-0 pointer-events-none') + '" data-g-clear-match="' + gIdx + '" data-g-ridx="' + activeR + '" data-g-midx="' + mIdx + '" title="Limpiar marcador" aria-label="Limpiar marcador">' +
                  '<svg class="w-3 h-3 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
                '</button>' +
              '</div>'
            );
          }).join('') +
          (currentRound.byeTeam
            ? '<p class="text-[10px] text-slate-400 italic px-1">Descansa esta jornada: <strong class="text-slate-300">' + escapeHtml(currentRound.byeTeam.name) + '</strong></p>'
            : '')
        : '';

      return (
        '<article class="group-card" data-group-card="' + gIdx + '">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2">' +
              '<span class="w-6 h-6 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black inline-flex items-center justify-center">' + escapeHtml(group.letter) + '</span>' +
              '<h3 class="text-sm font-black text-white">' + escapeHtml(group.name) + '</h3>' +
            '</div>' +
            '<span data-group-progress="' + gIdx + '" class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 tabular-nums">' + gt.played + '/' + gt.total + ' jugados</span>' +
          '</div>' +

          '<div class="group-table-wrap custom-scroll">' +
            '<table class="group-table">' +
              '<thead><tr>' +
                '<th>#</th>' +
                '<th class="col-team">Equipo</th>' +
                '<th title="Partidos jugados">PJ</th>' +
                '<th title="Ganados">G</th>' +
                '<th title="Empatados">E</th>' +
                '<th title="Perdidos">P</th>' +
                '<th title="Goles / Puntos a favor">GF</th>' +
                '<th title="Goles / Puntos en contra">GC</th>' +
                '<th title="Diferencia">DG</th>' +
                '<th title="Puntos">Pts</th>' +
                '<th title="Últimos 5 resultados">Racha</th>' +
              '</tr></thead>' +
              '<tbody data-standings-body="' + gIdx + '">' + buildStandingsRowsHtml(gt.standings) + '</tbody>' +
            '</table>' +
          '</div>' +

          '<div class="space-y-2 pt-1">' +
            '<div class="flex flex-wrap items-center justify-between gap-1.5">' +
              '<p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">' + escapeHtml(currentRound ? currentRound.label : 'Jornadas') + '</p>' +
              '<div class="flex flex-wrap gap-1">' + jornadaTabsHtml + '</div>' +
            '</div>' +
            '<div class="space-y-1.5">' + matchesHtml + '</div>' +
            (!allowDraws ? '<p class="text-[10px] text-amber-300/80">Empates desactivados: un marcador igualado queda marcado en ámbar y no suma puntos.</p>' : '') +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function advanceGroupsToBracket() {
    if (!GROUPS || !state.groupStage) return;
    const result = GROUPS.buildQualifiedEntrantsForPlayoffs(state.groupStage);
    if (!result || result.entrants.length < 2) {
      showToast('Se necesitan al menos 2 clasificados para armar las llaves.');
      return;
    }
    const opts = result.directPairs ? { directPairs: true } : { seededOrder: true };
    if (state.bracketFormat === 'double' && DOUBLE_ELIM && result.entrants.length >= 3) {
      state.doubleElim = DOUBLE_ELIM.buildDoubleElim(result.entrants, opts);
    } else {
      if (state.bracketFormat === 'double' && result.entrants.length < 3) {
        showToast('Doble Eliminación requiere mínimo 3 clasificados; usando Eliminación Directa.');
        state.bracketFormat = 'single';
      }
      state.bracket = buildBracket(result.entrants, opts);
    }
    setMode('bracket');
    renderBracket();
    AUDIO.playShuffle();
    showToast(
      result.entrants.length + ' clasificados enviados a Llaves' +
      (result.directPairs ? ' (cruce 1ro vs 2do).' : ' (por posición en tabla).')
    );
  }

  // =========================================================================
  // 5. MOTOR DE LLAVES (PRINCIPAL + PERDEDORES R1 + CONECTORES SVG)
  // =========================================================================

  function nextPowerOf2(n) {
    let p = 1;
    while (p < n) p *= 2;
    return p;
  }

  function getRoundLabel(roundIdx, totalRounds, isConsolation) {
    const remaining = totalRounds - roundIdx;
    if (isConsolation) {
      if (remaining === 1) return 'Final Consolación';
      if (remaining === 2) return 'Semi Consolación';
      if (remaining === 3) return 'Cuartos Cons.';
      return 'Ronda ' + (roundIdx + 1) + ' Cons.';
    }
    if (remaining === 1) return 'Gran Final';
    if (remaining === 2) return 'Semifinal';
    if (remaining === 3) return 'Cuartos';
    if (remaining === 4) return 'Octavos';
    if (remaining === 5) return 'Dieciseisavos';
    return 'Ronda ' + (roundIdx + 1);
  }

  function buildSeedOrder(size) {
    let seeds = [1, 2];
    while (seeds.length < size) {
      const nextSize = seeds.length * 2;
      const expanded = [];
      for (let i = 0; i < seeds.length; i++) {
        expanded.push(seeds[i]);
        expanded.push(nextSize + 1 - seeds[i]);
      }
      seeds = expanded;
    }
    return seeds;
  }

  function cloneEntrant(e) {
    if (!e) return null;
    return {
      id: e.id,
      name: e.name,
      bye: Boolean(e.bye),
      seed: e.seed || null,
      members: Array.isArray(e.members) ? e.members.slice() : [],
    };
  }

  function createEmptyTree(size, prefix, isConsolation) {
    const totalRounds = Math.max(1, Math.round(Math.log2(size)));
    const rounds = [];
    for (let r = 0; r < totalRounds; r++) {
      const matchCount = size / Math.pow(2, r + 1);
      const matches = [];
      for (let m = 0; m < matchCount; m++) {
        matches.push({
          id: prefix + '_r' + r + '_m' + m,
          a: null,
          b: null,
          scoreA: '',
          scoreB: '',
          winner: null,
        });
      }
      rounds.push({
        label: getRoundLabel(r, totalRounds, isConsolation),
        matches: matches,
      });
    }
    return { size: size, rounds: rounds };
  }

  function buildBracket(rawEntrants, options) {
    const opts = options || {};
    const trimmed = rawEntrants.slice(0, MAX_BRACKET_PARTICIPANTS);
    const keepOrder = Boolean(opts.seededOrder || opts.directPairs);
    const ordered = keepOrder ? trimmed.slice() : shuffleArray(trimmed);
    const size = nextPowerOf2(ordered.length);
    const totalRounds = Math.max(1, Math.round(Math.log2(size)));
    const seedOrder = buildSeedOrder(size);

    const slotBySeed = {};
    for (let s = 1; s <= size; s++) {
      if (s <= ordered.length) {
        const entry = ordered[s - 1];
        slotBySeed[s] = {
          id: entry.id,
          name: entry.name,
          bye: false,
          seed: s,
          members: Array.isArray(entry.members) ? entry.members.slice() : [],
          groupTag: entry.groupTag || null,
        };
      } else {
        slotBySeed[s] = { id: 'bye_' + s, name: 'BYE', bye: true, seed: s, members: [] };
      }
    }

    const mainTree = createEmptyTree(size, 'm', false);
    if (opts.directPairs && ordered.length === size) {
      for (let m = 0; m < mainTree.rounds[0].matches.length; m++) {
        mainTree.rounds[0].matches[m].a = cloneEntrant(slotBySeed[m * 2 + 1]);
        mainTree.rounds[0].matches[m].b = cloneEntrant(slotBySeed[m * 2 + 2]);
      }
    } else {
      for (let m = 0; m < mainTree.rounds[0].matches.length; m++) {
        mainTree.rounds[0].matches[m].a = cloneEntrant(slotBySeed[seedOrder[m * 2]]);
        mainTree.rounds[0].matches[m].b = cloneEntrant(slotBySeed[seedOrder[m * 2 + 1]]);
      }
    }

    const bracket = {
      size: size,
      rounds: mainTree.rounds,
      thirdPlace: totalRounds >= 2
        ? { id: 'third_place', a: null, b: null, scoreA: '', scoreB: '', winner: null }
        : null,
      consolation: totalRounds >= 2
        ? createEmptyTree(size / 2, 'c', true)
        : null,
    };

    // Avanzar BYEs de Ronda 1
    bracket.rounds[0].matches.forEach(function (match, mIdx) {
      if (match.a && match.a.bye && match.b && !match.b.bye) {
        match.winner = cloneEntrant(match.b);
        propagateWinnerInTree(bracket.rounds, 0, mIdx, match.winner);
      } else if (match.b && match.b.bye && match.a && !match.a.bye) {
        match.winner = cloneEntrant(match.a);
        propagateWinnerInTree(bracket.rounds, 0, mIdx, match.winner);
      }
    });

    syncConsolationFromMainRound0(bracket);
    return bracket;
  }

  function clearDownstreamInTree(rounds, fromRound, fromMatch) {
    let r = fromRound + 1;
    let m = Math.floor(fromMatch / 2);
    let slotKey = fromMatch % 2 === 0 ? 'a' : 'b';

    while (r < rounds.length) {
      const target = rounds[r].matches[m];
      if (!target) break;
      target[slotKey] = null;
      target.scoreA = '';
      target.scoreB = '';
      const hadWinner = Boolean(target.winner);
      target.winner = null;
      if (!hadWinner && r + 1 >= rounds.length) break;
      slotKey = m % 2 === 0 ? 'a' : 'b';
      m = Math.floor(m / 2);
      r++;
    }
  }

  function propagateWinnerInTree(rounds, roundIdx, matchIdx, winnerObj) {
    const nextRound = rounds[roundIdx + 1];
    if (!nextRound) return;
    const nextMatchIdx = Math.floor(matchIdx / 2);
    const slotKey = matchIdx % 2 === 0 ? 'a' : 'b';
    const nextMatch = nextRound.matches[nextMatchIdx];
    if (nextMatch) {
      nextMatch[slotKey] = winnerObj ? cloneEntrant(winnerObj) : null;
    }
  }

  function syncThirdPlaceParticipants(bracket) {
    if (!bracket || !bracket.thirdPlace) return;
    const totalRounds = bracket.rounds.length;
    if (totalRounds < 2) return;
    const semiRound = bracket.rounds[totalRounds - 2];
    const tp = bracket.thirdPlace;

    function loserOf(match) {
      if (!match || !match.winner || !match.a || !match.b) return null;
      const loser = match.winner.id === match.a.id ? match.b : match.a;
      return loser && !loser.bye ? cloneEntrant(loser) : null;
    }

    const nextA = loserOf(semiRound.matches[0]);
    const nextB = loserOf(semiRound.matches[1]);
    const changed = (tp.a ? tp.a.id : null) !== (nextA ? nextA.id : null) ||
                    (tp.b ? tp.b.id : null) !== (nextB ? nextB.id : null);

    if (changed) {
      tp.a = nextA;
      tp.b = nextB;
      tp.scoreA = '';
      tp.scoreB = '';
      tp.winner = null;
    }
  }

  function syncConsolationFromMainRound0(bracket) {
    if (!bracket || !bracket.consolation || !bracket.consolation.rounds.length) return;
    const mainR0 = bracket.rounds[0].matches;
    const consRounds = bracket.consolation.rounds;
    const consR0 = consRounds[0].matches;

    for (let m = 0; m < mainR0.length; m++) {
      const mainMatch = mainR0[m];
      const cIdx = Math.floor(m / 2);
      const cSide = m % 2 === 0 ? 'a' : 'b';
      const cMatch = consR0[cIdx];
      if (!cMatch) continue;

      let nextEntrant = null;
      if (mainMatch.a && mainMatch.a.bye || mainMatch.b && mainMatch.b.bye) {
        nextEntrant = { id: 'cbye_' + m, name: 'BYE', bye: true, seed: null };
      } else if (mainMatch.winner && mainMatch.a && mainMatch.b) {
        const loser = mainMatch.winner.id === mainMatch.a.id ? mainMatch.b : mainMatch.a;
        nextEntrant = cloneEntrant(loser);
      }

      const prevId = cMatch[cSide] ? cMatch[cSide].id : null;
      const nextId = nextEntrant ? nextEntrant.id : null;
      if (prevId !== nextId) {
        cMatch[cSide] = nextEntrant;
        cMatch.scoreA = '';
        cMatch.scoreB = '';
        if (cMatch.winner) {
          clearDownstreamInTree(consRounds, 0, cIdx);
          cMatch.winner = null;
        }
      }
    }

    // Auto-avanzar BYEs en Ronda 0 de Consolación cuando su rival real ya llegó
    for (let c = 0; c < consR0.length; c++) {
      const cm = consR0[c];
      if (cm.winner) continue;
      if (cm.a && cm.a.bye && cm.b && !cm.b.bye) {
        cm.winner = cloneEntrant(cm.b);
        propagateWinnerInTree(consRounds, 0, c, cm.winner);
      } else if (cm.b && cm.b.bye && cm.a && !cm.a.bye) {
        cm.winner = cloneEntrant(cm.a);
        propagateWinnerInTree(consRounds, 0, c, cm.winner);
      }
    }
  }

  function setBracketFormat(fmt) {
    state.bracketFormat = fmt === 'double' ? 'double' : 'single';
    saveState();
    renderBracket();
  }

  function updateBracketFormatUI() {
    const isDouble = state.bracketFormat === 'double';
    if (el.bracketFormatSingle) {
      el.bracketFormatSingle.className = !isDouble
        ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition bg-cyan-500/25 text-cyan-200 border border-cyan-400/45'
        : 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.bracketFormatDouble) {
      el.bracketFormatDouble.className = isDouble
        ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition bg-purple-500/25 text-purple-200 border border-purple-400/45'
        : 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.singleElimOptions) el.singleElimOptions.classList.toggle('hidden', isDouble);
    if (el.doubleElimBadge) el.doubleElimBadge.classList.toggle('hidden', !isDouble);
  }

  function getTournamentSummary() {
    if (state.bracketFormat === 'double' && state.doubleElim && DOUBLE_ELIM) {
      return DOUBLE_ELIM.getSummary(state.doubleElim);
    }
    const b = state.bracket;
    if (!b || !b.rounds.length) return null;
    const finalMatch = b.rounds[b.rounds.length - 1].matches[0];
    const consChamp = (b.consolation && state.consolationEnabled && b.consolation.rounds.length)
      ? b.consolation.rounds[b.consolation.rounds.length - 1].matches[0].winner
      : null;
    if (!finalMatch || !finalMatch.winner) {
      return consChamp ? { champion: null, runnerUp: null, third: null, consolationChamp: consChamp } : null;
    }
    const runnerUp = finalMatch.a && finalMatch.b
      ? (finalMatch.winner.id === finalMatch.a.id ? finalMatch.b : finalMatch.a)
      : null;
    const third = b.thirdPlace && state.thirdPlaceEnabled && b.thirdPlace.winner
      ? b.thirdPlace.winner
      : null;
    return {
      champion: finalMatch.winner,
      runnerUp: runnerUp && !runnerUp.bye ? runnerUp : null,
      third: third,
      consolationChamp: consChamp,
    };
  }

  function generateBracket() {
    AUDIO.unlock();
    if (state.bracketFormat === 'double' && DOUBLE_ELIM) {
      if (state.participants.length < DOUBLE_ELIM.MIN_PARTICIPANTS) {
        showToast('Doble Eliminación requiere al menos 3 competidores.');
        el.participantInput.focus();
        return;
      }
      if (state.participants.length > MAX_BRACKET_PARTICIPANTS) {
        showToast('Se tomarán los primeros ' + MAX_BRACKET_PARTICIPANTS + ' competidores.');
      }
      state.doubleElim = DOUBLE_ELIM.buildDoubleElim(state.participants, { shuffleFn: shuffleArray });
      saveState();
      renderBracket();
      AUDIO.playShuffle();
      showToast('Doble Eliminación sorteada (' + state.doubleElim.size + ' lugares).');
      return;
    }

    if (state.participants.length < 2) {
      showToast('Añade al menos 2 competidores para sortear las llaves.');
      el.participantInput.focus();
      return;
    }
    if (state.participants.length > MAX_BRACKET_PARTICIPANTS) {
      showToast('Se tomarán los primeros ' + MAX_BRACKET_PARTICIPANTS + ' competidores.');
    }
    state.bracket = buildBracket(state.participants);
    saveState();
    renderBracket();
    AUDIO.playShuffle();
    showToast('Llaves sorteadas (' + state.bracket.size + ' lugares).');
  }

  function selectMatchWinner(tree, roundIdx, matchIdx, side, silent) {
    if (tree === 'de_winners' || tree === 'de_losers' || tree === 'de_gf' || tree === 'de_gf_reset') {
      if (!DOUBLE_ELIM || !state.doubleElim) return;
      const res = DOUBLE_ELIM.selectMatchWinner(state.doubleElim, tree, roundIdx, matchIdx, side);
      if (!res.changed) return;
      saveState();
      renderBracket();
      if (!silent) {
        if (res.resetTriggered) {
          AUDIO.playAdvance();
          showToast('Reset de Gran Final activado: ambos competidores tienen 1 derrota.');
        } else if (res.isChampionDecided && (tree === 'de_gf' || tree === 'de_gf_reset')) {
          AUDIO.playChampion();
          launchConfetti();
          openChampionModal();
        } else {
          AUDIO.playAdvance();
        }
      }
      return;
    }

    const b = state.bracket;
    if (!b) return;

    const isThird = tree === 'third';
    const isCons = tree === 'cons';
    const rounds = isCons ? (b.consolation && b.consolation.rounds) : b.rounds;
    const match = isThird ? b.thirdPlace : (rounds && rounds[roundIdx] && rounds[roundIdx].matches[matchIdx]);
    if (!match || !match.a || !match.b) return;
    if (match.a.bye || match.b.bye) return;

    const chosen = side === 'a' ? match.a : match.b;
    const changed = !match.winner || match.winner.id !== chosen.id;
    if (!changed) return;

    if (isThird) {
      match.winner = cloneEntrant(chosen);
      saveState();
      renderBracket();
      if (!silent) AUDIO.playAdvance();
      return;
    }

    if (match.winner) {
      clearDownstreamInTree(rounds, roundIdx, matchIdx);
    }

    match.winner = cloneEntrant(chosen);
    propagateWinnerInTree(rounds, roundIdx, matchIdx, match.winner);

    if (!isCons) {
      syncThirdPlaceParticipants(b);
      if (roundIdx === 0) syncConsolationFromMainRound0(b);
    }

    const isFinal = roundIdx === rounds.length - 1;
    saveState();
    renderBracket();

    if (isFinal && !isCons) {
      if (!silent) {
        AUDIO.playChampion();
        launchConfetti();
        openChampionModal();
      }
    } else if (isFinal && isCons) {
      if (!silent) {
        AUDIO.playChampion();
        launchConfetti();
        showToast('Campeón de Consolación: ' + match.winner.name);
      }
    } else if (!silent) {
      AUDIO.playAdvance();
    }
  }

  function simulateCurrentRound() {
    if (state.bracketFormat === 'double' && DOUBLE_ELIM && state.doubleElim) {
      AUDIO.unlock();
      const res = DOUBLE_ELIM.simulateNextRound(state.doubleElim, secureRandom);
      if (res.resolved === 0) {
        showToast('No hay partidos pendientes para simular.');
        return;
      }
      saveState();
      renderBracket();
      if (res.resetTriggered) {
        AUDIO.playAdvance();
        showToast('Reset de Gran Final activado: se jugará partido de desempate.');
      } else if (res.isChampionDecided) {
        AUDIO.playChampion();
        launchConfetti();
        openChampionModal();
      } else {
        AUDIO.playAdvance();
        showToast(res.resolved + (res.resolved === 1 ? ' partido resuelto' : ' partidos resueltos') + ' al azar.');
      }
      return;
    }

    const b = state.bracket;
    if (!b) return;
    AUDIO.unlock();

    let resolved = 0;
    let decidedMainFinal = false;

    // 1. Buscar la primera ronda pendiente en la llave principal
    for (let r = 0; r < b.rounds.length; r++) {
      const pending = b.rounds[r].matches.filter(function (m) {
        return m.a && m.b && !m.a.bye && !m.b.bye && !m.winner;
      });
      if (pending.length > 0) {
        b.rounds[r].matches.forEach(function (m, mIdx) {
          if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
            selectMatchWinner('main', r, mIdx, secureRandom() < 0.5 ? 'a' : 'b', true);
            resolved++;
            if (r === b.rounds.length - 1) decidedMainFinal = true;
          }
        });
        break;
      }
    }

    // 2. Si no hubo partidos en principal, intentar 3er lugar
    if (resolved === 0 && state.thirdPlaceEnabled && b.thirdPlace && b.thirdPlace.a && b.thirdPlace.b && !b.thirdPlace.winner) {
      selectMatchWinner('third', 0, 0, secureRandom() < 0.5 ? 'a' : 'b', true);
      resolved = 1;
    }

    // 3. Si tampoco hubo, simular siguiente ronda pendiente en Llave de Perdedores
    if (resolved === 0 && state.consolationEnabled && b.consolation && Array.isArray(b.consolation.rounds)) {
      const cRounds = b.consolation.rounds;
      for (let r = 0; r < cRounds.length; r++) {
        const pending = cRounds[r].matches.filter(function (m) {
          return m.a && m.b && !m.a.bye && !m.b.bye && !m.winner;
        });
        if (pending.length > 0) {
          cRounds[r].matches.forEach(function (m, mIdx) {
            if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
              selectMatchWinner('cons', r, mIdx, secureRandom() < 0.5 ? 'a' : 'b', true);
              resolved++;
            }
          });
          break;
        }
      }
    }

    if (resolved === 0) {
      showToast('No hay partidos pendientes para simular.');
      return;
    }

    if (decidedMainFinal) {
      AUDIO.playChampion();
      launchConfetti();
      openChampionModal();
    } else {
      AUDIO.playAdvance();
      showToast(resolved + (resolved === 1 ? ' partido resuelto' : ' partidos resueltos') + ' al azar.');
    }
  }

  function resetBracketProgress() {
    if (state.bracketFormat === 'double' && DOUBLE_ELIM && state.doubleElim) {
      DOUBLE_ELIM.resetProgress(state.doubleElim);
      saveState();
      renderBracket();
      AUDIO.playRemove();
      showToast('Avances de Doble Eliminación reiniciados.');
      return;
    }

    const b = state.bracket;
    if (!b) return;
    for (let r = 0; r < b.rounds.length; r++) {
      b.rounds[r].matches.forEach(function (m) {
        if (r > 0) {
          m.a = null;
          m.b = null;
        }
        m.scoreA = '';
        m.scoreB = '';
        m.winner = null;
      });
    }
    if (b.thirdPlace) {
      b.thirdPlace.a = null;
      b.thirdPlace.b = null;
      b.thirdPlace.scoreA = '';
      b.thirdPlace.scoreB = '';
      b.thirdPlace.winner = null;
    }
    if (b.consolation && Array.isArray(b.consolation.rounds)) {
      b.consolation.rounds.forEach(function (rnd) {
        rnd.matches.forEach(function (m) {
          m.a = null;
          m.b = null;
          m.scoreA = '';
          m.scoreB = '';
          m.winner = null;
        });
      });
    }
    b.rounds[0].matches.forEach(function (m, mIdx) {
      if (m.a && m.a.bye && m.b && !m.b.bye) {
        m.winner = cloneEntrant(m.b);
        propagateWinnerInTree(b.rounds, 0, mIdx, m.winner);
      } else if (m.b && m.b.bye && m.a && !m.a.bye) {
        m.winner = cloneEntrant(m.a);
        propagateWinnerInTree(b.rounds, 0, mIdx, m.winner);
      }
    });
    syncConsolationFromMainRound0(b);
    saveState();
    renderBracket();
    AUDIO.playRemove();
    showToast('Avances del torneo reiniciados.');
  }

  function buildMatchCardHtml(match, tree, roundKey, matchIdx, isFinal, isConsolation) {
    const ready = Boolean(match.a && match.b && !match.a.bye && !match.b.bye);
    const aWon = Boolean(match.winner && match.a && match.winner.id === match.a.id);
    const bWon = Boolean(match.winner && match.b && match.winner.id === match.b.id);
    const aLost = Boolean(match.winner && match.a && !match.a.bye && !aWon);
    const bLost = Boolean(match.winner && match.b && !match.b.bye && !bWon);

    function slotHtml(entrant, side, won, lost, scoreVal) {
      const isBye = Boolean(entrant && entrant.bye);
      const isTbd = !entrant;
      const cls =
        'bracket-slot' +
        (won ? ' is-winner' : '') +
        (lost ? ' is-loser' : '') +
        (isBye ? ' is-bye' : '') +
        (isTbd ? ' is-tbd' : '');
      const label = isTbd ? 'Por definir' : (isBye ? 'BYE (pase directo)' : entrant.name);
      const seedText = entrant && !isBye
        ? (entrant.groupTag ? String(entrant.groupTag) : (entrant.seed ? String(entrant.seed) : '–'))
        : '–';
      const clickable = ready && !isBye && !isTbd;

      const membersText = (!isTbd && !isBye && Array.isArray(entrant.members) && entrant.members.length)
        ? entrant.members.join(' · ')
        : '';

      return (
        '<div class="' + cls + '">' +
          '<button type="button" class="bracket-slot-btn" data-pick-tree="' + tree + '" data-pick-round="' + roundKey + '" data-pick-match="' + matchIdx + '" data-pick-side="' + side + '"' + (clickable ? '' : ' disabled') + ' title="' + (clickable ? 'Clic para avanzar a ' + escapeHtml(label) : escapeHtml(label)) + (membersText ? ' (' + escapeHtml(membersText) + ')' : '') + '">' +
            '<span class="bracket-seed">' + seedText + '</span>' +
            '<span class="bracket-name-wrap">' +
              '<span class="bracket-name">' + escapeHtml(label) + '</span>' +
              (membersText ? '<span class="bracket-members">' + escapeHtml(membersText) + '</span>' : '') +
            '</span>' +
          '</button>' +
          '<input type="number" min="0" max="999" class="bracket-score-input" data-score-tree="' + tree + '" data-score-round="' + roundKey + '" data-score-match="' + matchIdx + '" data-score-side="' + side + '" value="' + escapeHtml(scoreVal == null ? '' : scoreVal) + '" placeholder="-" aria-label="Marcador"' + (clickable ? '' : ' disabled') + ' />' +
        '</div>'
      );
    }

    const boxAttr = (tree === 'main' || tree === 'cons' || tree === 'de_winners' || tree === 'de_losers')
      ? ' data-match-box="' + roundKey + '_' + matchIdx + '"'
      : '';
    const extraCls = tree === 'de_losers'
      ? ' is-losers'
      : (tree === 'de_gf' ? ' is-gf' : (tree === 'de_gf_reset' ? ' is-gf-reset' : (isConsolation ? ' is-consolation' : '')));

    return (
      '<div class="bracket-match' + extraCls + (isFinal ? ' is-final' : '') + (ready ? ' is-ready' : '') + '"' + boxAttr + '>' +
        slotHtml(match.a, 'a', aWon, aLost, match.scoreA) +
        slotHtml(match.b, 'b', bWon, bLost, match.scoreB) +
      '</div>'
    );
  }

  function drawBracketConnectors(wrapEl, svgEl, boardEl, rounds, isConsolation, isDoubleElimLosers) {
    if (!wrapEl || !svgEl || !boardEl || !Array.isArray(rounds) || rounds.length < 2) {
      if (svgEl) svgEl.innerHTML = '';
      return;
    }

    const wrapRect = wrapEl.getBoundingClientRect();
    if (!wrapRect.width || !wrapRect.height) return;

    svgEl.setAttribute('viewBox', '0 0 ' + Math.ceil(wrapRect.width) + ' ' + Math.ceil(wrapRect.height));
    svgEl.setAttribute('width', String(Math.ceil(wrapRect.width)));
    svgEl.setAttribute('height', String(Math.ceil(wrapRect.height)));

    const defaultStroke = (isConsolation || isDoubleElimLosers) ? 'rgba(192,132,252,0.34)' : 'rgba(56,189,248,0.34)';
    const wonStroke = (isConsolation || isDoubleElimLosers) ? '#c084fc' : '#34d399';
    const paths = [];

    for (let r = 0; r < rounds.length - 1; r++) {
      const roundMatches = rounds[r].matches;
      for (let m = 0; m < roundMatches.length; m++) {
        const nextM = (isDoubleElimLosers && r % 2 === 0) ? m : Math.floor(m / 2);
        const fromEl = boardEl.querySelector('[data-match-box="' + r + '_' + m + '"]');
        const toEl = boardEl.querySelector('[data-match-box="' + (r + 1) + '_' + nextM + '"]');
        if (!fromEl || !toEl) continue;

        const fRect = fromEl.getBoundingClientRect();
        const tRect = toEl.getBoundingClientRect();
        const x1 = fRect.right - wrapRect.left;
        const y1 = fRect.top - wrapRect.top + fRect.height / 2;
        const x2 = tRect.left - wrapRect.left;
        const y2 = tRect.top - wrapRect.top + tRect.height / 2;
        const midX = x1 + (x2 - x1) / 2;
        const hasWin = Boolean(roundMatches[m].winner);

        paths.push(
          '<path d="M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
          ' H ' + midX.toFixed(1) +
          ' V ' + y2.toFixed(1) +
          ' H ' + x2.toFixed(1) +
          '" fill="none" stroke="' + (hasWin ? wonStroke : defaultStroke) +
          '" stroke-width="' + (hasWin ? '2.2' : '1.5') +
          '" stroke-linecap="round" stroke-linejoin="round" />'
        );
      }
    }

    svgEl.innerHTML = paths.join('');
  }

  let connectorRaf = null;
  function scheduleConnectorRedraw() {
    if (connectorRaf) cancelAnimationFrame(connectorRaf);
    connectorRaf = requestAnimationFrame(function () {
      connectorRaf = null;
      if (state.mode !== 'bracket') return;
      if (state.bracketFormat === 'double' && state.doubleElim) {
        drawBracketConnectors(el.deWinnersCanvasWrap, el.deWinnersConnectors, el.deWinnersBoard, state.doubleElim.winners.rounds, false, false);
        drawBracketConnectors(el.deLosersCanvasWrap, el.deLosersConnectors, el.deLosersBoard, state.doubleElim.losers.rounds, true, true);
        return;
      }
      const b = state.bracket;
      if (!b) return;
      drawBracketConnectors(el.bracketCanvasWrap, el.bracketConnectors, el.bracketBoard, b.rounds, false, false);
      if (state.consolationEnabled && b.consolation && Array.isArray(b.consolation.rounds)) {
        drawBracketConnectors(el.consolationCanvasWrap, el.consolationConnectors, el.consolationBoard, b.consolation.rounds, true, false);
      }
    });
  }

  function renderTreeInto(boardEl, rounds, tree, isConsolation) {
    boardEl.innerHTML = rounds.map(function (round, rIdx) {
      const isFinalRound = rIdx === rounds.length - 1;
      const matchesHtml = round.matches.map(function (match, mIdx) {
        return buildMatchCardHtml(match, tree, String(rIdx), mIdx, isFinalRound, isConsolation);
      }).join('');
      return (
        '<div class="bracket-round">' +
          '<div class="bracket-round-header">' +
            '<p class="bracket-round-title"' + (isConsolation ? ' style="color:#d8b4fe;"' : '') + '>' + escapeHtml(round.label) + '</p>' +
            '<p class="bracket-round-sub">' + round.matches.length + (round.matches.length === 1 ? ' partido' : ' partidos') + '</p>' +
          '</div>' +
          '<div class="bracket-matches">' + matchesHtml + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderBracket() {
    updateBracketFormatUI();
    const isDouble = state.bracketFormat === 'double';
    el.thirdPlaceToggle.checked = Boolean(state.thirdPlaceEnabled);
    el.consolationToggle.checked = Boolean(state.consolationEnabled);

    if (isDouble) {
      const de = state.doubleElim;
      const hasDe = Boolean(de && de.winners && Array.isArray(de.winners.rounds) && de.losers && Array.isArray(de.losers.rounds));
      el.bracketEmpty.classList.toggle('hidden', hasDe);
      el.bracketBoardWrap.classList.add('hidden');
      el.thirdPlaceWrap.classList.add('hidden');
      el.consolationWrap.classList.add('hidden');
      if (el.doubleElimWrap) el.doubleElimWrap.classList.toggle('hidden', !hasDe);

      el.simulateRoundBtn.disabled = !hasDe;
      el.resetBracketBtn.disabled = !hasDe;
      el.copyBracketBtn.disabled = !hasDe;
      el.exportBracketExcelBtn.disabled = !hasDe;

      if (!hasDe) {
        if (el.deWinnersBoard) el.deWinnersBoard.innerHTML = '';
        if (el.deLosersBoard) el.deLosersBoard.innerHTML = '';
        if (el.deGfMatch) el.deGfMatch.innerHTML = '';
        if (el.deGfResetWrap) el.deGfResetWrap.classList.add('hidden');
        el.championBanner.classList.add('hidden');
        return;
      }

      renderTreeInto(el.deWinnersBoard, de.winners.rounds, 'de_winners', false);
      renderTreeInto(el.deLosersBoard, de.losers.rounds, 'de_losers', true);
      el.deGfMatch.innerHTML = buildMatchCardHtml(de.grandFinal, 'de_gf', '0', 0, true, false);

      const showReset = Boolean(de.grandFinalReset && de.grandFinalReset.active);
      if (el.deGfResetWrap) el.deGfResetWrap.classList.toggle('hidden', !showReset);
      if (showReset && el.deGfResetMatch) {
        el.deGfResetMatch.innerHTML = buildMatchCardHtml(de.grandFinalReset, 'de_gf_reset', '0', 0, true, false);
      }

      const summary = getTournamentSummary();
      if (summary && summary.champion) {
        el.championBanner.classList.remove('hidden');
        el.championNameDisplay.textContent = summary.champion.name;
        el.runnerupNameDisplay.textContent = summary.runnerUp ? summary.runnerUp.name : '—';
        if (summary.third) {
          el.thirdBadge.classList.remove('hidden');
          el.thirdNameDisplay.textContent = summary.third.name;
        } else {
          el.thirdBadge.classList.add('hidden');
        }
      } else {
        el.championBanner.classList.add('hidden');
      }

      scheduleConnectorRedraw();
      return;
    }

    if (el.doubleElimWrap) el.doubleElimWrap.classList.add('hidden');
    const b = state.bracket;
    const hasBracket = Boolean(b && Array.isArray(b.rounds) && b.rounds.length > 0);
    el.bracketEmpty.classList.toggle('hidden', hasBracket);
    el.bracketBoardWrap.classList.toggle('hidden', !hasBracket);
    el.simulateRoundBtn.disabled = !hasBracket;
    el.resetBracketBtn.disabled = !hasBracket;
    el.copyBracketBtn.disabled = !hasBracket;
    el.exportBracketExcelBtn.disabled = !hasBracket;

    if (!hasBracket) {
      el.bracketBoard.innerHTML = '';
      el.bracketConnectors.innerHTML = '';
      el.consolationBoard.innerHTML = '';
      el.consolationConnectors.innerHTML = '';
      el.thirdPlaceWrap.classList.add('hidden');
      el.consolationWrap.classList.add('hidden');
      el.championBanner.classList.add('hidden');
      return;
    }

    renderTreeInto(el.bracketBoard, b.rounds, 'main', false);

    const showThird = Boolean(state.thirdPlaceEnabled && b.thirdPlace);
    el.thirdPlaceWrap.classList.toggle('hidden', !showThird);
    if (showThird) {
      el.thirdPlaceMatch.innerHTML = buildMatchCardHtml(b.thirdPlace, 'third', '0', 0, false, false);
    }

    const showCons = Boolean(state.consolationEnabled && b.consolation && Array.isArray(b.consolation.rounds));
    el.consolationWrap.classList.toggle('hidden', !showCons);
    if (showCons) {
      renderTreeInto(el.consolationBoard, b.consolation.rounds, 'cons', true);
      const cFinal = b.consolation.rounds[b.consolation.rounds.length - 1].matches[0];
      if (cFinal && cFinal.winner) {
        el.consolationChampBadge.classList.remove('hidden');
        el.consolationChampName.textContent = cFinal.winner.name;
      } else {
        el.consolationChampBadge.classList.add('hidden');
      }
    } else {
      el.consolationConnectors.innerHTML = '';
    }

    const summary = getTournamentSummary();
    if (summary && summary.champion) {
      el.championBanner.classList.remove('hidden');
      el.championNameDisplay.textContent = summary.champion.name;
      el.runnerupNameDisplay.textContent = summary.runnerUp ? summary.runnerUp.name : '—';
      if (summary.third) {
        el.thirdBadge.classList.remove('hidden');
        el.thirdNameDisplay.textContent = summary.third.name;
      } else {
        el.thirdBadge.classList.add('hidden');
      }
    } else {
      el.championBanner.classList.add('hidden');
    }

    scheduleConnectorRedraw();
  }

  function openChampionModal() {
    const summary = getTournamentSummary();
    if (!summary || !summary.champion) return;
    el.modalChampionName.textContent = summary.champion.name;
    el.modalRunnerupName.textContent = summary.runnerUp ? summary.runnerUp.name : '—';
    if (summary.third) {
      el.modalThirdRow.classList.remove('hidden');
      el.modalThirdName.textContent = summary.third.name;
    } else {
      el.modalThirdRow.classList.add('hidden');
    }
    el.championModal.classList.remove('hidden');
    el.championModal.classList.add('flex');
  }

  function closeChampionModal() {
    el.championModal.classList.add('hidden');
    el.championModal.classList.remove('flex');
  }

  // =========================================================================
  // 6. PRESETS, JSON Y NUBE RDEV (App_brackets)
  // =========================================================================

  function updatePresetsBadge() {
    const count = state.presets.length;
    el.presetsCountBadge.textContent = String(count);
    el.presetsCountBadge.classList.toggle('hidden', count === 0);
  }

  function renderPresetsList() {
    updatePresetsBadge();
    el.presetsList.innerHTML = '';
    if (!state.presets.length) {
      el.presetsEmpty.classList.remove('hidden');
      return;
    }
    el.presetsEmpty.classList.add('hidden');
    const frag = document.createDocumentFragment();
    state.presets.forEach(function (p) {
      const card = document.createElement('div');
      card.className = 'flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90';
      const pCount = Array.isArray(p.participants) ? p.participants.length : 0;
      const modeLabel = p.bracket
        ? 'Con llaves'
        : (p.groupStage && Array.isArray(p.groupStage.groups)
          ? p.groupStage.groups.length + (p.groupStage.groups.length === 1 ? ' liga' : ' grupos')
          : (Array.isArray(p.teams) && p.teams.length ? p.teams.length + ' equipos' : 'Solo lista'));
      card.innerHTML =
        '<div class="min-w-0 flex-1">' +
          '<p class="text-sm font-bold text-white truncate">' + escapeHtml(p.presetName) + '</p>' +
          '<p class="text-[11px] text-slate-400 truncate">' + pCount + ' participantes · ' + modeLabel + '</p>' +
        '</div>' +
        '<div class="flex items-center gap-1.5 shrink-0">' +
          '<button type="button" data-load-preset="' + escapeHtml(p.id) + '" class="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/35 text-cyan-200 font-bold text-xs transition">Cargar</button>' +
          '<button type="button" data-del-preset="' + escapeHtml(p.id) + '" class="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition" aria-label="Eliminar">' +
            '<svg class="w-4 h-4 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
          '</button>' +
        '</div>';
      frag.appendChild(card);
    });
    el.presetsList.appendChild(frag);
  }

  function openPresetsModal() {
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

  function applySnapshot(src, toastMsg) {
    if (!src || typeof src !== 'object') return;
    if (typeof src.title === 'string' && src.title.trim()) state.title = src.title.trim().slice(0, 48);
    if (src.mode === 'bracket' || src.mode === 'groups' || src.mode === 'teams' || src.mode === 'league') state.mode = src.mode;
    if (Array.isArray(src.participants)) {
      state.participants = src.participants.map(STORAGE.normalizeParticipant).filter(Boolean).slice(0, MAX_PARTICIPANTS);
    }
    if (src.teamSettings && typeof src.teamSettings === 'object') {
      state.teamSettings = Object.assign({}, state.teamSettings, src.teamSettings);
    }
    state.teams = Array.isArray(src.teams) ? src.teams : [];
    if (src.groupSettings && typeof src.groupSettings === 'object') {
      state.groupSettings = GROUPS
        ? GROUPS.sanitizeConfig(src.groupSettings)
        : Object.assign({}, state.groupSettings, src.groupSettings);
    }
    state.groupStage = (src.groupStage && Array.isArray(src.groupStage.groups) && src.groupStage.groups.length > 0)
      ? src.groupStage
      : null;
    state.bracketFormat = src.bracketFormat === 'double' ? 'double' : 'single';
    state.doubleElim = (src.doubleElim && src.doubleElim.winners && Array.isArray(src.doubleElim.winners.rounds))
      ? src.doubleElim
      : null;
    state.league = (src.league && Array.isArray(src.league.matchdays)) ? src.league : null;
    if (Array.isArray(src.history)) state.history = src.history;
    state.thirdPlaceEnabled = src.thirdPlaceEnabled !== false;
    state.consolationEnabled = src.consolationEnabled !== false;
    state.bracket = src.bracket && Array.isArray(src.bracket.rounds) ? src.bracket : null;

    if (state.bracket && !state.bracket.consolation && state.bracket.rounds.length >= 2) {
      state.bracket.consolation = createEmptyTree(state.bracket.size / 2, 'c', true);
      syncConsolationFromMainRound0(state.bracket);
    }

    el.editableTitle.textContent = state.title;
    saveState();
    setMode(state.mode);
    renderParticipants();
    renderTeams();
    renderGroups();
    renderBracket();
    renderLeague();
    if (toastMsg) showToast(toastMsg);
  }

  function updateAdminUI() {
    if (el.bracketsCloudBox) {
      el.bracketsCloudBox.classList.toggle('hidden', !isAdminMode());
    }
  }

  function setCloudStatus(kind, text) {
    if (!el.bracketsCloudStatus) return;
    const cls = {
      online: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300',
      syncing: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200',
      warn: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200',
    };
    el.bracketsCloudStatus.className = cls[kind] || cls.online;
    el.bracketsCloudStatus.textContent = text;
  }

  function buildActiveStateSnapshot() {
    return {
      title: state.title,
      mode: state.mode,
      participants: state.participants,
      teamSettings: state.teamSettings,
      teams: state.teams,
      groupSettings: state.groupSettings,
      groupStage: state.groupStage,
      bracketFormat: state.bracketFormat,
      doubleElim: state.doubleElim,
      league: state.league,
      history: state.history,
      thirdPlaceEnabled: state.thirdPlaceEnabled,
      consolationEnabled: state.consolationEnabled,
      bracket: state.bracket,
    };
  }

  function buildCloudPayload() {
    return {
      presets: state.presets,
      activeState: buildActiveStateSnapshot(),
    };
  }

  function updateRoomStatusUI() {
    if (!ROOMS) return;
    const activeRoom = ROOMS.getActiveRoom();
    const label = (activeRoom && ROOMS.hasEditorSession())
      ? ('Vista en Vivo · ' + activeRoom)
      : 'Vista en Vivo';
    if (el.openLiveLabel) el.openLiveLabel.textContent = label;
    if (el.groupsOpenLiveLabel) el.groupsOpenLiveLabel.textContent = label;
    if (el.leagueOpenLiveLabel) el.leagueOpenLiveLabel.textContent = label;
  }

  function triggerRoomAutoSave() {
    if (!ROOMS || !ROOMS.hasEditorSession()) return;
    const code = ROOMS.getActiveRoom();
    if (!code) return;
    clearTimeout(roomAutoSaveTimer);
    roomAutoSaveTimer = setTimeout(function () {
      ROOMS.publishRoom(code, buildActiveStateSnapshot()).catch(function () {});
    }, 2200);
  }

  async function ensureAndPublishRoom() {
    if (!ROOMS) return null;
    if (!ROOMS.hasEditorSession()) return null;
    const code = ROOMS.getActiveRoom() || ROOMS.generateRoomCode();
    ROOMS.setActiveRoom(code);
    updateRoomStatusUI();
    const res = await ROOMS.publishRoom(code, buildActiveStateSnapshot());
    updateRoomStatusUI();
    if (res && res.ok) {
      return res.roomCode || code;
    }
    showToast((res && res.error) || 'No se pudo publicar la sala en Google Sheets.');
    return code;
  }

  function triggerCloudAutoSave() {
    if (!isAdminMode() || !window.RDEV_CLOUD || typeof window.RDEV_CLOUD.scheduleAutoSave !== 'function') return;
    window.RDEV_CLOUD.scheduleAutoSave(
      'brackets',
      buildCloudPayload,
      {
        onStart: function () { setCloudStatus('syncing', 'Auto-Sync...'); },
        onSuccess: function () { setCloudStatus('online', 'Auto-Sync OK'); },
        onError: function () { setCloudStatus('warn', 'Error de Sync'); },
      },
      2200
    );
  }

  async function syncFromCloud(manual) {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) return;
    setCloudStatus('syncing', 'Sincronizando...');
    try {
      const resp = await cloud.fetchApp('brackets');
      if (resp && resp.ok && !resp.empty && resp.data) {
        if (Array.isArray(resp.data.presets)) {
          state.presets = resp.data.presets.slice(0, STORAGE.MAX_PRESETS);
          STORAGE.savePresets(state.presets);
          renderPresetsList();
        }
        if (manual && resp.data.activeState) {
          applySnapshot(resp.data.activeState, 'Torneo cargado desde Google Sheets.');
        } else if (manual) {
          showToast('Sincronizado con App_brackets.');
        }
        setCloudStatus('online', 'En linea');
      } else {
        setCloudStatus('online', 'Hoja vacia');
        if (manual) showToast('La hoja App_brackets aun no tiene datos.');
      }
    } catch (_) {
      setCloudStatus('warn', 'Sin conexion');
      if (manual) showToast('Error de conexion con Google Sheets.');
    }
  }

  async function saveToCloudManual() {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) return;
    if (!isAdminMode()) {
      cloud.openAuthModal(function (admin) {
        updateAdminUI();
        if (admin) saveToCloudManual();
      });
      return;
    }
    setCloudStatus('syncing', 'Guardando...');
    try {
      const resp = await cloud.saveApp('brackets', buildCloudPayload());
      if (resp && resp.ok) {
        setCloudStatus('online', 'Guardado OK');
        AUDIO.playAdd();
        showToast('Guardado en Google Sheets (App_brackets).');
      } else {
        setCloudStatus('warn', 'Error al guardar');
        showToast((resp && resp.error) || 'No se pudo guardar.');
      }
    } catch (_) {
      setCloudStatus('warn', 'Error de red');
      showToast('Error de red al guardar en Sheets.');
    }
  }

  // =========================================================================
  // 7. EVENTOS
  // =========================================================================

  function bindEvents() {
    document.addEventListener('pointerdown', function () { AUDIO.unlock(); }, { once: true });

    let resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(scheduleConnectorRedraw, 80);
    });

    el.editableTitle.addEventListener('blur', function () {
      state.title = el.editableTitle.textContent.trim().slice(0, 48) || 'Torneo & Equipos';
      el.editableTitle.textContent = state.title;
      saveState();
    });
    el.editableTitle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.editableTitle.blur();
      }
    });

    el.modeTeamsBtn.addEventListener('click', function () { AUDIO.playClick(); setMode('teams'); });
    if (el.modeGroupsBtn) el.modeGroupsBtn.addEventListener('click', function () { AUDIO.playClick(); setMode('groups'); });
    el.modeBracketBtn.addEventListener('click', function () { AUDIO.playClick(); setMode('bracket'); });
    if (el.modeLeagueBtn) el.modeLeagueBtn.addEventListener('click', function () { AUDIO.playClick(); setMode('league'); });
    if (el.tvModeBtn) {
      el.tvModeBtn.addEventListener('click', function () {
        if (TV && typeof TV.open === 'function') TV.open();
      });
    }
    function openGuideModal() {
      if (!el.guideModal) return;
      el.guideModal.classList.remove('hidden');
      el.guideModal.classList.add('flex');
    }
    function closeGuideModal() {
      if (!el.guideModal) return;
      el.guideModal.classList.add('hidden');
      el.guideModal.classList.remove('flex');
    }
    if (el.openGuideBtn) el.openGuideBtn.addEventListener('click', openGuideModal);
    document.querySelectorAll('[data-open-guide]').forEach(function (btn) {
      btn.addEventListener('click', openGuideModal);
    });
    if (el.guideCloseX) el.guideCloseX.addEventListener('click', closeGuideModal);
    if (el.guideOkBtn) el.guideOkBtn.addEventListener('click', closeGuideModal);
    el.clearEverythingBtn.addEventListener('click', clearEverything);

    el.soundToggleBtn.addEventListener('click', function () {
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      saveState();
      if (state.soundEnabled) AUDIO.playAdd();
    });

    // Participantes
    el.addParticipantForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const item = STORAGE.normalizeParticipant(el.participantInput.value);
      if (!item) return;
      if (state.participants.length >= MAX_PARTICIPANTS) {
        showToast('Maximo ' + MAX_PARTICIPANTS + ' participantes.');
        return;
      }
      state.participants.push(item);
      el.participantInput.value = '';
      saveState();
      renderParticipants();
      AUDIO.playAdd();
    });

    el.bulkToggleBtn.addEventListener('click', function () {
      el.bulkBox.classList.toggle('hidden');
      if (!el.bulkBox.classList.contains('hidden')) el.bulkTextarea.focus();
    });

    el.bulkAppendBtn.addEventListener('click', function () {
      const incoming = parseBulk(el.bulkTextarea.value);
      if (!incoming.length) return;
      const space = MAX_PARTICIPANTS - state.participants.length;
      const slice = incoming.slice(0, Math.max(0, space));
      state.participants.push.apply(state.participants, slice);
      el.bulkTextarea.value = '';
      el.bulkBox.classList.add('hidden');
      saveState();
      renderParticipants();
      AUDIO.playAdd();
      showToast(slice.length + ' participantes añadidos.');
    });

    el.bulkReplaceBtn.addEventListener('click', function () {
      const incoming = parseBulk(el.bulkTextarea.value);
      if (!incoming.length) return;
      state.participants = incoming.slice(0, MAX_PARTICIPANTS);
      el.bulkTextarea.value = '';
      el.bulkBox.classList.add('hidden');
      saveState();
      renderParticipants();
      AUDIO.playShuffle();
      showToast('Lista reemplazada (' + state.participants.length + ').');
    });

    function runGenerator(replace) {
      const prefix = el.genPrefix.value.trim() || 'Jugador';
      const count = Math.max(2, Math.min(MAX_PARTICIPANTS, parseInt(el.genCount.value, 10) || 8));
      const start = replace ? 1 : state.participants.length + 1;
      const generated = [];
      for (let i = 0; i < count; i++) {
        generated.push({
          id: 'p_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 5),
          name: prefix + ' ' + (start + i),
          level: 3,
        });
      }
      if (replace) {
        state.participants = generated.slice(0, MAX_PARTICIPANTS);
      } else {
        const space = MAX_PARTICIPANTS - state.participants.length;
        state.participants.push.apply(state.participants, generated.slice(0, Math.max(0, space)));
      }
      saveState();
      renderParticipants();
      AUDIO.playShuffle();
      showToast(generated.length + ' participantes generados.');
    }

    el.genReplaceBtn.addEventListener('click', function () { runGenerator(true); });
    el.genAppendBtn.addEventListener('click', function () { runGenerator(false); });

    el.shuffleBtn.addEventListener('click', function () {
      if (state.participants.length < 2) return;
      state.participants = shuffleArray(state.participants);
      saveState();
      renderParticipants();
      AUDIO.playShuffle();
    });

    el.sortBtn.addEventListener('click', function () {
      if (state.participants.length < 2) return;
      state.participants.sort(function (a, b) {
        return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
      });
      saveState();
      renderParticipants();
      AUDIO.playClick();
    });

    el.clearAllBtn.addEventListener('click', function () {
      if (!state.participants.length) return;
      const backup = state.participants.slice();
      state.participants = [];
      saveState();
      renderParticipants();
      AUDIO.playRemove();
      showToast('Lista de participantes limpiada.', {
        actionLabel: 'Deshacer',
        onAction: function () {
          state.participants = backup;
          saveState();
          renderParticipants();
        },
      });
    });

    el.participantsList.addEventListener('click', function (e) {
      const rmBtn = e.target.closest('[data-remove-part]');
      if (rmBtn) {
        const id = rmBtn.getAttribute('data-remove-part');
        state.participants = state.participants.filter(function (p) { return p.id !== id; });
        saveState();
        renderParticipants();
        AUDIO.playRemove();
        return;
      }
      const lvlBtn = e.target.closest('[data-cycle-level]');
      if (lvlBtn) {
        const id = lvlBtn.getAttribute('data-cycle-level');
        const target = state.participants.find(function (p) { return p.id === id; });
        if (target) {
          target.level = (target.level || 3) >= 5 ? 1 : (target.level || 3) + 1;
          saveState();
          renderParticipants();
          AUDIO.playClick();
        }
      }
    });

    // Equipos
    el.teamSplitMode.addEventListener('change', function (e) {
      state.teamSettings.splitMode = e.target.value === 'size' ? 'size' : 'count';
      el.teamSplitLabel.textContent = state.teamSettings.splitMode === 'count' ? 'Equipos:' : 'Por equipo:';
      updateModeCopyAndPreview();
      saveState();
    });
    el.teamSplitValue.addEventListener('input', function (e) {
      state.teamSettings.splitValue = Math.max(2, Math.min(16, parseInt(e.target.value, 10) || 2));
      updateModeCopyAndPreview();
    });
    el.teamSplitValue.addEventListener('change', function (e) {
      state.teamSettings.splitValue = Math.max(2, Math.min(16, parseInt(e.target.value, 10) || 2));
      e.target.value = String(state.teamSettings.splitValue);
      updateModeCopyAndPreview();
      saveState();
    });
    el.teamBalanceToggle.addEventListener('change', function (e) {
      state.teamSettings.balance = e.target.checked;
      saveState();
      renderTeams();
    });
    el.teamCaptainToggle.addEventListener('change', function (e) {
      state.teamSettings.captain = e.target.checked;
      saveState();
    });

    el.generateTeamsBtn.addEventListener('click', generateTeams);
    if (el.sendTeamsToGroupsBtn) el.sendTeamsToGroupsBtn.addEventListener('click', sendTeamsToGroups);
    el.sendTeamsToBracketBtn.addEventListener('click', sendTeamsToBracket);
    if (el.sendTeamsToLeagueBtn) el.sendTeamsToLeagueBtn.addEventListener('click', sendTeamsToLeague);

    // Liga Multi-Jornada, MVP e Historial (v2.0)
    if (el.leagueTabTable) el.leagueTabTable.addEventListener('click', function () { AUDIO.playClick(); setLeagueTab('table'); });
    if (el.leagueTabPlayers) el.leagueTabPlayers.addEventListener('click', function () { AUDIO.playClick(); setLeagueTab('players'); });
    if (el.leagueTabHistory) el.leagueTabHistory.addEventListener('click', function () { AUDIO.playClick(); setLeagueTab('history'); });
    if (el.leagueSeasonInput) {
      el.leagueSeasonInput.addEventListener('change', function () {
        if (!LEAGUE) return;
        const lg = ensureLeague();
        lg.seasonName = el.leagueSeasonInput.value.trim().slice(0, 48) || 'Temporada 1';
        saveState();
      });
    }
    if (el.leagueDrawsToggle) {
      el.leagueDrawsToggle.addEventListener('change', function (e) {
        const lg = ensureLeague();
        if (!lg) return;
        lg.allowDraws = e.target.checked;
        saveState();
        renderLeague();
      });
    }
    [
      [el.leaguePtsWin, 'win', 10],
      [el.leaguePtsDraw, 'draw', 10],
      [el.leaguePtsLoss, 'loss', 10],
      [el.leaguePtsMvp, 'mvpBonus', 5],
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener('change', function (e) {
        const lg = ensureLeague();
        if (!lg) return;
        lg.scoring[pair[1]] = Math.max(0, Math.min(pair[2], parseInt(e.target.value, 10) || 0));
        saveState();
        renderLeague();
      });
    });
    if (el.leagueAddMatchdayBtn) {
      el.leagueAddMatchdayBtn.addEventListener('click', function () {
        if (!LEAGUE) return;
        const lg = ensureLeague();
        const roster = (lg.teams && lg.teams.length >= 2) ? lg.teams : state.participants;
        if (roster.length < 2) {
          showToast('Añade al menos 2 competidores para crear una jornada.');
          el.participantInput.focus();
          return;
        }
        const md = LEAGUE.addAutoMatchday(lg, state.participants, shuffleArray);
        if (!md) { showToast('Límite de jornadas alcanzado.'); return; }
        activeLeagueMdIdx = lg.matchdays.length - 1;
        activeLeagueTab = 'table';
        saveState();
        renderLeague();
        AUDIO.playShuffle();
        showToast(md.label + ' agregada (' + md.matches.length + ' partidos).');
      });
    }
    if (el.leagueToggleManualBtn && el.leagueManualBox) {
      el.leagueToggleManualBtn.addEventListener('click', function () {
        el.leagueManualBox.classList.toggle('hidden');
        renderLeagueManualChips();
      });
    }
    if (el.leagueManualCancelBtn && el.leagueManualBox) {
      el.leagueManualCancelBtn.addEventListener('click', function () { el.leagueManualBox.classList.add('hidden'); });
    }
    if (el.leagueManualHomeChips) {
      el.leagueManualHomeChips.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-lm-home]');
        if (!btn) return;
        manualHomeId = btn.getAttribute('data-lm-home');
        renderLeagueManualChips();
      });
    }
    if (el.leagueManualAwayChips) {
      el.leagueManualAwayChips.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-lm-away]');
        if (!btn) return;
        manualAwayId = btn.getAttribute('data-lm-away');
        renderLeagueManualChips();
      });
    }
    if (el.leagueManualAddBtn) {
      el.leagueManualAddBtn.addEventListener('click', function () {
        if (!LEAGUE) return;
        const pool = (state.league && state.league.teams && state.league.teams.length) ? state.league.teams : state.participants;
        const a = pool.find(function (t) { return String(t.id) === manualHomeId; });
        const b = pool.find(function (t) { return String(t.id) === manualAwayId; });
        if (!a || !b || String(a.id) === String(b.id)) {
          showToast('Selecciona dos competidores diferentes.');
          return;
        }
        const lg = ensureLeague();
        LEAGUE.addManualMatch(lg, a, b, activeLeagueMdIdx);
        activeLeagueMdIdx = Math.min(activeLeagueMdIdx, lg.matchdays.length - 1);
        if (el.leagueManualBox) el.leagueManualBox.classList.add('hidden');
        saveState();
        renderLeague();
        AUDIO.playAdd();
        showToast('Partido añadido: ' + a.name + ' vs ' + b.name);
      });
    }
    if (el.leagueSimBtn) {
      el.leagueSimBtn.addEventListener('click', function () {
        if (!LEAGUE || !state.league) return;
        AUDIO.unlock();
        const res = LEAGUE.simulateMatchday(state.league, activeLeagueMdIdx, secureRandom);
        if (!res.resolved) { showToast('Esta jornada ya está completa.'); return; }
        saveState();
        renderLeague();
        AUDIO.playAdvance();
        showToast(res.matchdayLabel + ' simulada (' + res.resolved + ' partidos con goles y MVP).');
      });
    }
    if (el.leagueArchiveBtn) el.leagueArchiveBtn.addEventListener('click', function () { archiveTournamentToHistory('league'); });
    if (el.archiveCurrentBtn) {
      el.archiveCurrentBtn.addEventListener('click', function () {
        const src = (state.mode === 'league' && state.league) ? 'league'
          : ((state.mode === 'groups' && state.groupStage) ? 'groups' : 'bracket');
        archiveTournamentToHistory(src);
      });
    }
    if (el.copyLeagueBtn) {
      el.copyLeagueBtn.addEventListener('click', function () {
        if (!state.league) return;
        STORAGE.copyTextReliable(STORAGE.formatLeagueWhatsApp(state)).then(function (ok) {
          if (ok) { AUDIO.playAdd(); showToast('Liga y MVP copiados para WhatsApp.'); }
        });
      });
    }
    if (el.exportLeagueExcelBtn) {
      el.exportLeagueExcelBtn.addEventListener('click', function () {
        const res = STORAGE.exportLeagueExcel(state);
        if (res.ok) { AUDIO.playAdd(); showToast('Archivo descargado: ' + res.filename); }
      });
    }
    if (el.resetLeagueBtn) {
      el.resetLeagueBtn.addEventListener('click', function () {
        if (!state.league) return;
        const backup = JSON.parse(JSON.stringify(state.league));
        state.league = null;
        activeLeagueMdIdx = 0;
        saveState();
        renderLeague();
        AUDIO.playRemove();
        showToast('Liga eliminada (el Historial se conserva).', {
          actionLabel: 'Deshacer',
          duration: 6000,
          onAction: function () { state.league = backup; saveState(); renderLeague(); },
        });
      });
    }
    if (el.leagueMatchdaysTabs) {
      el.leagueMatchdaysTabs.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-lg-md]');
        if (!btn) return;
        activeLeagueMdIdx = parseInt(btn.getAttribute('data-lg-md'), 10) || 0;
        renderLeague();
        AUDIO.playClick();
      });
    }
    if (el.leagueMatchesList) {
      el.leagueMatchesList.addEventListener('input', function (e) {
        const inp = e.target.closest('[data-l-score]');
        if (!inp || !LEAGUE || !state.league) return;
        const mdIdx = parseInt(inp.getAttribute('data-l-score'), 10);
        const mIdx = parseInt(inp.getAttribute('data-l-midx'), 10);
        const side = inp.getAttribute('data-l-side');
        const m = state.league.matchdays[mdIdx] && state.league.matchdays[mdIdx].matches[mIdx];
        if (!m) return;
        if (side === 'a') m.scoreA = inp.value;
        else m.scoreB = inp.value;
        const allowD = state.league.allowDraws !== false;
        const rowEl = el.leagueMatchesList.querySelector('[data-l-row="' + mdIdx + '_' + mIdx + '"]');
        if (rowEl) {
          rowEl.classList.toggle('is-played', LEAGUE.isMatchPlayed(m, allowD));
          rowEl.classList.toggle('is-draw-warn', LEAGUE.isMatchDrawBlocked(m, allowD));
        }
        saveState();
        renderLeagueStandingsInPlace();
      });
      el.leagueMatchesList.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-l-stats]');
        if (!btn) return;
        openMatchStatsModal(parseInt(btn.getAttribute('data-l-stats'), 10), parseInt(btn.getAttribute('data-l-midx'), 10));
      });
    }
    if (el.historyList) {
      el.historyList.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-del-history]');
        if (!btn) return;
        const id = btn.getAttribute('data-del-history');
        const backup = state.history.slice();
        state.history = state.history.filter(function (h) { return h.id !== id; });
        saveState();
        renderHistory();
        AUDIO.playRemove();
        showToast('Registro eliminado del historial.', {
          actionLabel: 'Deshacer',
          duration: 5000,
          onAction: function () { state.history = backup; saveState(); renderHistory(); },
        });
      });
    }
    if (el.matchStatsCloseX) el.matchStatsCloseX.addEventListener('click', closeMatchStatsModal);
    if (el.matchStatsCancelBtn) el.matchStatsCancelBtn.addEventListener('click', closeMatchStatsModal);
    if (el.matchStatsSaveBtn) el.matchStatsSaveBtn.addEventListener('click', saveMatchStatsModal);
    if (el.matchStatsMvpChips) {
      el.matchStatsMvpChips.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-ms-mvp]');
        if (!btn || !editingStatsRef) return;
        editingStatsRef.mvp = btn.getAttribute('data-ms-mvp') || '';
        if (el.matchStatsMvpInput) el.matchStatsMvpInput.value = editingStatsRef.mvp;
        drawMatchStatsModalBody();
      });
    }
    if (el.matchStatsPlayersList) {
      el.matchStatsPlayersList.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-ms-stat]');
        if (!btn || !editingStatsRef) return;
        const key = btn.getAttribute('data-ms-stat');
        const field = btn.getAttribute('data-ms-field');
        const delta = parseInt(btn.getAttribute('data-ms-delta'), 10) || 0;
        const parts = key.split('|');
        const team = parts[0];
        const player = parts.slice(1).join('|');
        if (!editingStatsRef.eventsMap[key]) {
          editingStatsRef.eventsMap[key] = { player: player, team: team, goals: 0, assists: 0 };
        }
        editingStatsRef.eventsMap[key][field] = Math.max(0, Math.min(99, (editingStatsRef.eventsMap[key][field] || 0) + delta));
        drawMatchStatsModalBody();
      });
    }

    // Fase de Grupos / Round-Robin (v1.4)
    if (el.groupCountDec) {
      el.groupCountDec.addEventListener('click', function () {
        const cur = parseInt(state.groupSettings.groupCount, 10) || 2;
        applyGroupConfigChange({ groupCount: Math.max(1, cur - 1) }, false);
        AUDIO.playClick();
      });
    }
    if (el.groupCountInc) {
      el.groupCountInc.addEventListener('click', function () {
        const maxG = state.participants.length >= 2 ? Math.min(8, Math.max(1, Math.floor(state.participants.length / 2))) : 8;
        const cur = parseInt(state.groupSettings.groupCount, 10) || 2;
        applyGroupConfigChange({ groupCount: Math.min(maxG, cur + 1) }, false);
        AUDIO.playClick();
      });
    }
    document.querySelectorAll('[data-group-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const val = parseInt(btn.getAttribute('data-group-preset'), 10);
        if (!isNaN(val)) {
          applyGroupConfigChange({ groupCount: val }, false);
          AUDIO.playClick();
        }
      });
    });
    if (el.groupQualifyDec) {
      el.groupQualifyDec.addEventListener('click', function () {
        const cur = parseInt(state.groupSettings.qualifyPerGroup, 10) || 2;
        applyGroupConfigChange({ qualifyPerGroup: Math.max(1, cur - 1) }, true);
        AUDIO.playClick();
      });
    }
    if (el.groupQualifyInc) {
      el.groupQualifyInc.addEventListener('click', function () {
        const cur = parseInt(state.groupSettings.qualifyPerGroup, 10) || 2;
        applyGroupConfigChange({ qualifyPerGroup: Math.min(4, cur + 1) }, true);
        AUDIO.playClick();
      });
    }
    if (el.groupLegSingle) {
      el.groupLegSingle.addEventListener('click', function () {
        applyGroupConfigChange({ doubleRound: false }, false);
        AUDIO.playClick();
      });
    }
    if (el.groupLegDouble) {
      el.groupLegDouble.addEventListener('click', function () {
        applyGroupConfigChange({ doubleRound: true }, false);
        AUDIO.playClick();
      });
    }
    if (el.groupDrawsToggle) {
      el.groupDrawsToggle.addEventListener('change', function (e) {
        applyGroupConfigChange({ allowDraws: e.target.checked }, true);
      });
    }
    if (el.groupPtsWin) {
      el.groupPtsWin.addEventListener('change', function (e) {
        applyGroupConfigChange({ pointsWin: Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0)) }, true);
      });
    }
    if (el.groupPtsDraw) {
      el.groupPtsDraw.addEventListener('change', function (e) {
        applyGroupConfigChange({ pointsDraw: Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0)) }, true);
      });
    }
    if (el.groupPtsLoss) {
      el.groupPtsLoss.addEventListener('change', function (e) {
        applyGroupConfigChange({ pointsLoss: Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0)) }, true);
      });
    }
    if (el.generateGroupsBtn) el.generateGroupsBtn.addEventListener('click', generateGroups);
    if (el.advanceGroupsToBracketBtn) el.advanceGroupsToBracketBtn.addEventListener('click', advanceGroupsToBracket);
    if (el.simulateGroupRoundBtn) {
      el.simulateGroupRoundBtn.addEventListener('click', function () {
        if (!GROUPS || !state.groupStage) return;
        AUDIO.unlock();
        const res = GROUPS.simulateNextGroupRound(state.groupStage, secureRandom);
        if (res.resolved === 0) {
          showToast('No hay partidos pendientes en la fase de grupos.');
          return;
        }
        saveState();
        renderGroups();
        if (res.isComplete && state.groupStage.groups.length === 1) {
          AUDIO.playChampion();
          launchConfetti();
          const sum = GROUPS.getGroupStageSummary(state.groupStage);
          showToast(sum.leader ? ('Liga completada · Campeón: ' + sum.leader.name) : 'Fase de grupos completada.');
        } else {
          AUDIO.playAdvance();
          showToast(
            'Jornada ' + res.jornadaNumber + ' simulada (' + res.resolved + ' partidos).' +
            (res.isComplete ? ' Fase completa.' : '')
          );
        }
      });
    }
    if (el.resetGroupsBtn) {
      el.resetGroupsBtn.addEventListener('click', function () {
        if (!GROUPS || !state.groupStage) return;
        GROUPS.resetGroupStageScores(state.groupStage);
        saveState();
        renderGroups();
        AUDIO.playRemove();
        showToast('Marcadores de grupos reiniciados.');
      });
    }
    if (el.deleteGroupsBtn) {
      el.deleteGroupsBtn.addEventListener('click', function () {
        if (!state.groupStage) return;
        const backup = JSON.parse(JSON.stringify(state.groupStage));
        state.groupStage = null;
        activeGroupFilter = 'all';
        Object.keys(activeJornadaByGroup).forEach(function (k) { delete activeJornadaByGroup[k]; });
        saveState();
        renderGroups();
        AUDIO.playRemove();
        showToast('Grupos sorteados eliminados.', {
          actionLabel: 'Deshacer',
          duration: 6000,
          onAction: function () {
            state.groupStage = backup;
            saveState();
            renderGroups();
          },
        });
      });
    }
    if (el.copyGroupsBtn) {
      el.copyGroupsBtn.addEventListener('click', function () {
        if (!GROUPS || !state.groupStage) return;
        const txt = STORAGE.formatGroupsWhatsApp(state, GROUPS.getGroupStageSummary(state.groupStage));
        STORAGE.copyTextReliable(txt).then(function (ok) {
          if (ok) {
            AUDIO.playAdd();
            showToast('Tablas y resultados copiados para WhatsApp.');
          }
        });
      });
    }
    if (el.exportGroupsExcelBtn) {
      el.exportGroupsExcelBtn.addEventListener('click', function () {
        if (!GROUPS || !state.groupStage) return;
        const res = STORAGE.exportGroupsExcel(state, GROUPS.getGroupStageSummary(state.groupStage));
        if (res.ok) {
          AUDIO.playAdd();
          showToast('Archivo descargado: ' + res.filename);
        }
      });
    }
    if (el.groupsFilterBar) {
      el.groupsFilterBar.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-g-filter]');
        if (!btn) return;
        activeGroupFilter = btn.getAttribute('data-g-filter') || 'all';
        renderGroups();
        AUDIO.playClick();
      });
    }
    if (el.groupsContainer) {
      el.groupsContainer.addEventListener('input', function (e) {
        const inp = e.target.closest('[data-g-score]');
        if (!inp || !GROUPS || !state.groupStage) return;
        const gIdx = parseInt(inp.getAttribute('data-g-score'), 10);
        const rIdx = parseInt(inp.getAttribute('data-g-ridx'), 10);
        const mIdx = parseInt(inp.getAttribute('data-g-midx'), 10);
        const side = inp.getAttribute('data-g-side');
        const match = state.groupStage.groups[gIdx] &&
          state.groupStage.groups[gIdx].rounds[rIdx] &&
          state.groupStage.groups[gIdx].rounds[rIdx].matches[mIdx];
        if (!match) return;
        if (side === 'a') match.scoreA = inp.value;
        else match.scoreB = inp.value;
        const allowDraws = state.groupStage.config.allowDraws !== false;
        const rowEl = el.groupsContainer.querySelector('[data-g-row="' + gIdx + '_' + rIdx + '_' + mIdx + '"]');
        if (rowEl) {
          const played = GROUPS.isMatchPlayed(match, allowDraws);
          const warn = GROUPS.isMatchDrawBlocked(match, allowDraws);
          rowEl.classList.toggle('is-played', played);
          rowEl.classList.toggle('is-draw-warn', warn);
          const sA = GROUPS.parseScore(match.scoreA);
          const sB = GROUPS.parseScore(match.scoreB);
          const homeBtn = rowEl.querySelector('[data-g-side="a"].group-team-btn');
          const awayBtn = rowEl.querySelector('[data-g-side="b"].group-team-btn');
          if (homeBtn) homeBtn.classList.toggle('is-winner', played && sA > sB);
          if (awayBtn) awayBtn.classList.toggle('is-winner', played && sB > sA);
          const clrBtn = rowEl.querySelector('[data-g-clear-match]');
          const hasAny = (match.scoreA !== '' && match.scoreA != null) || (match.scoreB !== '' && match.scoreB != null);
          if (clrBtn) clrBtn.classList.toggle('opacity-0', !hasAny);
          if (clrBtn) clrBtn.classList.toggle('pointer-events-none', !hasAny);
        }
        saveState();
        refreshGroupStandingsInPlace(gIdx);
      });

      el.groupsContainer.addEventListener('click', function (e) {
        if (!GROUPS || !state.groupStage) return;
        const jBtn = e.target.closest('[data-g-jornada]');
        if (jBtn) {
          const gIdx = parseInt(jBtn.getAttribute('data-g-jornada'), 10);
          const rIdx = parseInt(jBtn.getAttribute('data-g-ridx'), 10);
          activeJornadaByGroup[gIdx] = rIdx;
          renderGroups();
          AUDIO.playClick();
          return;
        }
        const qwBtn = e.target.closest('[data-g-quickwin]');
        if (qwBtn) {
          const gIdx = parseInt(qwBtn.getAttribute('data-g-quickwin'), 10);
          const rIdx = parseInt(qwBtn.getAttribute('data-g-ridx'), 10);
          const mIdx = parseInt(qwBtn.getAttribute('data-g-midx'), 10);
          const side = qwBtn.getAttribute('data-g-side');
          const match = state.groupStage.groups[gIdx] &&
            state.groupStage.groups[gIdx].rounds[rIdx] &&
            state.groupStage.groups[gIdx].rounds[rIdx].matches[mIdx];
          if (!match) return;
          match.scoreA = side === 'a' ? '1' : '0';
          match.scoreB = side === 'b' ? '1' : '0';
          saveState();
          renderGroups();
          AUDIO.playAdvance();
          return;
        }
        const clrBtn = e.target.closest('[data-g-clear-match]');
        if (clrBtn) {
          const gIdx = parseInt(clrBtn.getAttribute('data-g-clear-match'), 10);
          const rIdx = parseInt(clrBtn.getAttribute('data-g-ridx'), 10);
          const mIdx = parseInt(clrBtn.getAttribute('data-g-midx'), 10);
          const match = state.groupStage.groups[gIdx] &&
            state.groupStage.groups[gIdx].rounds[rIdx] &&
            state.groupStage.groups[gIdx].rounds[rIdx].matches[mIdx];
          if (!match) return;
          match.scoreA = '';
          match.scoreB = '';
          saveState();
          renderGroups();
          AUDIO.playRemove();
        }
      });
    }

    // Constructor manual de equipos (duplas, tríos o escuadras fijas)
    function parseManualTeamsBulk(raw) {
      return String(raw || '')
        .split('\n')
        .map(function (line) { return line.trim(); })
        .filter(Boolean)
        .map(function (line, idx) {
          const match = line.match(/^([^:–\-]+)\s*[:–\-]\s*(.+)$/);
          if (match) {
            const name = match[1].trim().slice(0, 28);
            const members = match[2].split(/[,;]+/).map(function (m) {
              return STORAGE.normalizeParticipant(m);
            }).filter(Boolean);
            return {
              id: 'mteam_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 5),
              name: name || ('Equipo ' + (idx + 1)),
              members: members,
              captainId: members[0] ? members[0].id : null,
            };
          }
          return {
            id: 'mteam_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 5),
            name: line.slice(0, 28),
            members: [],
            captainId: null,
          };
        });
    }

    // Constructor dinámico manual de equipos (chips + pool 1-clic + sin comas)
    function addDraftMemberFromValue(rawVal) {
      const m = STORAGE.normalizeParticipant(rawVal);
      if (!m) return;
      const dup = manualDraftMembers.some(function (x) {
        return x.name.trim().toLowerCase() === m.name.trim().toLowerCase();
      });
      if (dup) {
        showToast(m.name + ' ya está en este equipo.');
        return;
      }
      manualDraftMembers.push(m);
      if (el.manualMemberInput) el.manualMemberInput.value = '';
      renderManualBuilderChips();
      AUDIO.playAdd();
    }

    function commitManualTeam() {
      const tName = el.manualTeamName ? el.manualTeamName.value.trim().slice(0, 28) : '';
      if (!tName) {
        showToast('Escribe un nombre para el equipo.');
        if (el.manualTeamName) el.manualTeamName.focus();
        return;
      }
      // Si el usuario dejó un nombre escrito en el input de integrante sin pulsar +, lo incluimos automáticamente
      if (el.manualMemberInput && el.manualMemberInput.value.trim()) {
        const pending = STORAGE.normalizeParticipant(el.manualMemberInput.value);
        if (pending && !manualDraftMembers.some(function (x) { return x.name.trim().toLowerCase() === pending.name.trim().toLowerCase(); })) {
          manualDraftMembers.push(pending);
        }
        el.manualMemberInput.value = '';
      }
      const members = manualDraftMembers.slice();
      state.teams.push({
        id: 'mteam_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: tName,
        members: members,
        captainId: state.teamSettings.captain && members[0] ? members[0].id : null,
      });
      manualDraftMembers = [];
      if (el.manualTeamName) {
        el.manualTeamName.value = '';
        el.manualTeamName.focus();
      }
      saveState();
      renderTeams();
      AUDIO.playAdd();
      showToast('Equipo creado: ' + tName + (members.length ? ' (' + members.length + ')' : ''));
    }

    if (el.manualTeamForm) {
      el.manualTeamForm.addEventListener('submit', function (e) {
        e.preventDefault();
      });
    }
    if (el.manualTeamName) {
      el.manualTeamName.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (manualDraftMembers.length > 0) commitManualTeam();
          else if (el.manualMemberInput) el.manualMemberInput.focus();
        }
      });
    }
    if (el.manualMemberInput) {
      el.manualMemberInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          addDraftMemberFromValue(el.manualMemberInput.value);
        }
      });
    }
    if (el.manualMemberAddBtn) {
      el.manualMemberAddBtn.addEventListener('click', function () {
        if (!el.manualMemberInput) return;
        addDraftMemberFromValue(el.manualMemberInput.value);
        el.manualMemberInput.focus();
      });
    }
    if (el.manualTeamCreateBtn) {
      el.manualTeamCreateBtn.addEventListener('click', commitManualTeam);
    }
    if (el.manualDraftChips) {
      el.manualDraftChips.addEventListener('click', function (e) {
        const rm = e.target.closest('[data-remove-draft]');
        if (!rm) return;
        const id = rm.getAttribute('data-remove-draft');
        manualDraftMembers = manualDraftMembers.filter(function (m) { return m.id !== id; });
        renderManualBuilderChips();
        AUDIO.playRemove();
      });
    }
    if (el.manualPoolChips) {
      el.manualPoolChips.addEventListener('click', function (e) {
        const addBtn = e.target.closest('[data-pool-add]');
        if (!addBtn) return;
        const pId = addBtn.getAttribute('data-pool-add');
        const found = state.participants.find(function (p) { return p.id === pId; });
        if (!found) return;
        manualDraftMembers.push({
          id: found.id,
          name: found.name,
          level: found.level || 3,
        });
        renderManualBuilderChips();
        AUDIO.playAdd();
      });
    }

    if (el.bulkTeamsToggleBtn && el.bulkTeamsBox) {
      el.bulkTeamsToggleBtn.addEventListener('click', function () {
        el.bulkTeamsBox.classList.toggle('hidden');
        if (!el.bulkTeamsBox.classList.contains('hidden') && el.bulkTeamsTextarea) {
          el.bulkTeamsTextarea.focus();
        }
      });
    }
    if (el.bulkTeamsAppendBtn && el.bulkTeamsTextarea) {
      el.bulkTeamsAppendBtn.addEventListener('click', function () {
        const list = parseManualTeamsBulk(el.bulkTeamsTextarea.value);
        if (!list.length) return;
        state.teams.push.apply(state.teams, list);
        el.bulkTeamsTextarea.value = '';
        el.bulkTeamsBox.classList.add('hidden');
        saveState();
        renderTeams();
        AUDIO.playAdd();
        showToast(list.length + ' equipos añadidos.');
      });
    }
    if (el.bulkTeamsReplaceBtn && el.bulkTeamsTextarea) {
      el.bulkTeamsReplaceBtn.addEventListener('click', function () {
        const list = parseManualTeamsBulk(el.bulkTeamsTextarea.value);
        if (!list.length) return;
        state.teams = list;
        el.bulkTeamsTextarea.value = '';
        el.bulkTeamsBox.classList.add('hidden');
        saveState();
        renderTeams();
        AUDIO.playShuffle();
        showToast('Lista de equipos reemplazada (' + list.length + ').');
      });
    }

    el.teamsGrid.addEventListener('input', function (e) {
      const input = e.target.closest('[data-team-name]');
      if (!input) return;
      const idx = parseInt(input.getAttribute('data-team-name'), 10);
      if (state.teams[idx]) {
        state.teams[idx].name = input.value.slice(0, 28);
        saveState();
      }
    });

    el.teamsGrid.addEventListener('click', function (e) {
      const delTeamBtn = e.target.closest('[data-delete-team]');
      if (delTeamBtn) {
        const idx = parseInt(delTeamBtn.getAttribute('data-delete-team'), 10);
        if (state.teams[idx]) {
          state.teams.splice(idx, 1);
          saveState();
          renderTeams();
          AUDIO.playRemove();
        }
        return;
      }
      const rmMemberBtn = e.target.closest('[data-remove-team-member]');
      if (rmMemberBtn) {
        const tIdx = parseInt(rmMemberBtn.getAttribute('data-remove-team-member'), 10);
        const mId = rmMemberBtn.getAttribute('data-member-id');
        const team = state.teams[tIdx];
        if (team) {
          team.members = team.members.filter(function (m) { return m.id !== mId; });
          if (team.captainId === mId) team.captainId = team.members[0] ? team.members[0].id : null;
          saveState();
          renderTeams();
          AUDIO.playRemove();
        }
      }
    });

    el.teamsGrid.addEventListener('submit', function (e) {
      const form = e.target.closest('[data-add-member-team]');
      if (!form) return;
      e.preventDefault();
      const tIdx = parseInt(form.getAttribute('data-add-member-team'), 10);
      const inp = form.querySelector('input');
      const team = state.teams[tIdx];
      if (!team || !inp) return;
      const member = STORAGE.normalizeParticipant(inp.value);
      if (!member) return;
      team.members.push(member);
      if (!team.captainId && state.teamSettings.captain) team.captainId = member.id;
      saveState();
      renderTeams();
      AUDIO.playAdd();
    });

    // Drag & Drop de integrantes entre tarjetas de equipo
    el.teamsGrid.addEventListener('dragstart', function (e) {
      const item = e.target.closest('[data-drag-member]');
      if (!item) return;
      const fromTeam = parseInt(item.getAttribute('data-drag-team'), 10);
      const memberId = item.getAttribute('data-drag-member');
      draggedMemberInfo = { fromTeam: fromTeam, memberId: memberId };
      item.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', memberId); } catch (_) {}
      }
    });
    el.teamsGrid.addEventListener('dragend', function () {
      draggedMemberInfo = null;
      el.teamsGrid.querySelectorAll('.is-dragging').forEach(function (n) { n.classList.remove('is-dragging'); });
      el.teamsGrid.querySelectorAll('.is-drop-target').forEach(function (n) { n.classList.remove('is-drop-target'); });
    });
    el.teamsGrid.addEventListener('dragover', function (e) {
      if (!draggedMemberInfo) return;
      const card = e.target.closest('[data-team-card]');
      if (!card) return;
      const targetIdx = parseInt(card.getAttribute('data-team-card'), 10);
      if (targetIdx === draggedMemberInfo.fromTeam) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      el.teamsGrid.querySelectorAll('.is-drop-target').forEach(function (n) {
        if (n !== card) n.classList.remove('is-drop-target');
      });
      card.classList.add('is-drop-target');
    });
    el.teamsGrid.addEventListener('dragleave', function (e) {
      const card = e.target.closest('[data-team-card]');
      if (!card) return;
      if (!card.contains(e.relatedTarget)) card.classList.remove('is-drop-target');
    });
    el.teamsGrid.addEventListener('drop', function (e) {
      if (!draggedMemberInfo) return;
      const card = e.target.closest('[data-team-card]');
      if (!card) return;
      e.preventDefault();
      card.classList.remove('is-drop-target');
      const toTeam = parseInt(card.getAttribute('data-team-card'), 10);
      const fromTeam = draggedMemberInfo.fromTeam;
      const memberId = draggedMemberInfo.memberId;
      draggedMemberInfo = null;
      if (toTeam === fromTeam || !state.teams[fromTeam] || !state.teams[toTeam]) return;
      const src = state.teams[fromTeam];
      const dst = state.teams[toTeam];
      const idx = src.members.findIndex(function (m) { return m.id === memberId; });
      if (idx === -1) return;
      const moved = src.members.splice(idx, 1)[0];
      if (src.captainId === moved.id) src.captainId = src.members[0] ? src.members[0].id : null;
      dst.members.push(moved);
      if (!dst.captainId && state.teamSettings.captain) dst.captainId = moved.id;
      saveState();
      renderTeams();
      AUDIO.playClick();
      showToast(moved.name + ' movido a ' + dst.name);
    });

    el.copyTeamsBtn.addEventListener('click', function () {
      if (!state.teams.length) return;
      STORAGE.copyTextReliable(STORAGE.formatTeamsWhatsApp(state)).then(function (ok) {
        if (ok) {
          AUDIO.playAdd();
          showToast('Equipos copiados para WhatsApp.');
        }
      });
    });

    el.exportTeamsExcelBtn.addEventListener('click', function () {
      const res = STORAGE.exportTeamsExcel(state);
      if (res.ok) {
        AUDIO.playAdd();
        showToast('Archivo descargado: ' + res.filename);
      }
    });

    // Llaves
    if (el.bracketFormatSingle) {
      el.bracketFormatSingle.addEventListener('click', function () { AUDIO.playClick(); setBracketFormat('single'); });
    }
    if (el.bracketFormatDouble) {
      el.bracketFormatDouble.addEventListener('click', function () { AUDIO.playClick(); setBracketFormat('double'); });
    }
    el.generateBracketBtn.addEventListener('click', generateBracket);
    el.simulateRoundBtn.addEventListener('click', simulateCurrentRound);
    el.resetBracketBtn.addEventListener('click', resetBracketProgress);

    el.thirdPlaceToggle.addEventListener('change', function (e) {
      state.thirdPlaceEnabled = e.target.checked;
      saveState();
      renderBracket();
    });
    el.consolationToggle.addEventListener('change', function (e) {
      state.consolationEnabled = e.target.checked;
      saveState();
      renderBracket();
    });

    function handleBracketClick(e) {
      const btn = e.target.closest('[data-pick-tree]');
      if (!btn || btn.disabled) return;
      const tree = btn.getAttribute('data-pick-tree');
      const roundIdx = parseInt(btn.getAttribute('data-pick-round'), 10);
      const matchIdx = parseInt(btn.getAttribute('data-pick-match'), 10);
      const side = btn.getAttribute('data-pick-side');
      selectMatchWinner(tree, roundIdx, matchIdx, side, false);
    }

    function handleBracketScore(e) {
      const inp = e.target.closest('[data-score-tree]');
      if (!inp) return;
      const tree = inp.getAttribute('data-score-tree');
      const roundIdx = parseInt(inp.getAttribute('data-score-round'), 10);
      const matchIdx = parseInt(inp.getAttribute('data-score-match'), 10);
      const side = inp.getAttribute('data-score-side');
      let match = null;
      if (tree === 'de_winners' || tree === 'de_losers' || tree === 'de_gf' || tree === 'de_gf_reset') {
        match = DOUBLE_ELIM && state.doubleElim ? DOUBLE_ELIM.findMatch(state.doubleElim, tree, roundIdx, matchIdx) : null;
      } else if (state.bracket) {
        if (tree === 'third') match = state.bracket.thirdPlace;
        else if (tree === 'cons') match = state.bracket.consolation && state.bracket.consolation.rounds[roundIdx] && state.bracket.consolation.rounds[roundIdx].matches[matchIdx];
        else match = state.bracket.rounds[roundIdx] && state.bracket.rounds[roundIdx].matches[matchIdx];
      }
      if (!match) return;
      if (side === 'a') match.scoreA = inp.value;
      else match.scoreB = inp.value;
      saveState();
    }

    el.bracketBoard.addEventListener('click', handleBracketClick);
    el.bracketBoard.addEventListener('input', handleBracketScore);
    el.thirdPlaceMatch.addEventListener('click', handleBracketClick);
    el.thirdPlaceMatch.addEventListener('input', handleBracketScore);
    el.consolationBoard.addEventListener('click', handleBracketClick);
    el.consolationBoard.addEventListener('input', handleBracketScore);
    if (el.doubleElimWrap) {
      el.doubleElimWrap.addEventListener('click', handleBracketClick);
      el.doubleElimWrap.addEventListener('input', handleBracketScore);
    }

    function copyBracket() {
      if (!state.bracket && !state.doubleElim) return;
      STORAGE.copyTextReliable(STORAGE.formatBracketWhatsApp(state, getTournamentSummary())).then(function (ok) {
        if (ok) {
          AUDIO.playAdd();
          showToast('Llaves copiadas para WhatsApp.');
        }
      });
    }

    function exportBracket() {
      const res = STORAGE.exportBracketExcel(state, getTournamentSummary());
      if (res.ok) {
        AUDIO.playAdd();
        showToast('Archivo descargado: ' + res.filename);
      }
    }

    el.copyBracketBtn.addEventListener('click', copyBracket);
    el.exportBracketExcelBtn.addEventListener('click', exportBracket);

    async function openLiveRoomFlow() {
      if (!ROOMS || !ROOMS.hasEditorSession()) {
        if (ROOMS) {
          ROOMS.openOrgModal(async function (org) {
            updateRoomStatusUI();
            if (org) {
              const code = await ensureAndPublishRoom();
              if (code) {
                showToast('Sala publicada: ' + code);
                window.open('./live.html?room=' + encodeURIComponent(code), '_blank', 'noopener,noreferrer');
              }
            }
          }, { tab: 'register' });
        } else {
          window.open('./live.html', '_blank', 'noopener,noreferrer');
        }
        return;
      }
      const code = await ensureAndPublishRoom();
      if (isAdminMode() && window.RDEV_CLOUD && window.RDEV_CLOUD.isConfigured()) {
        window.RDEV_CLOUD.saveApp('brackets', buildCloudPayload()).catch(function () {});
      }
      const target = code ? ('./live.html?room=' + encodeURIComponent(code)) : './live.html';
      window.open(target, '_blank', 'noopener,noreferrer');
    }

    if (el.openLiveBtn) {
      el.openLiveBtn.addEventListener('click', openLiveRoomFlow);
    }
    if (el.groupsOpenLiveBtn) {
      el.groupsOpenLiveBtn.addEventListener('click', openLiveRoomFlow);
    }
    if (el.leagueOpenLiveBtn) {
      el.leagueOpenLiveBtn.addEventListener('click', openLiveRoomFlow);
    }

    if (el.copyLiveLinkBtn) {
      el.copyLiveLinkBtn.addEventListener('click', async function () {
        if (!ROOMS || !ROOMS.hasEditorSession()) {
          if (ROOMS) {
            showToast('Inicia sesión o crea tu cuenta gratis para generar un link de sala propio.');
            ROOMS.openOrgModal(function () { updateRoomStatusUI(); }, { tab: 'register' });
          }
          return;
        }
        const code = await ensureAndPublishRoom();
        const liveUrl = new URL('./live.html' + (code ? ('?room=' + encodeURIComponent(code)) : ''), window.location.href).href;
        STORAGE.copyTextReliable(liveUrl).then(function (ok) {
          if (ok) {
            AUDIO.playAdd();
            showToast('Link en vivo copiado' + (code ? ' (Sala ' + code + ')' : '') + '.');
          }
        });
      });
    }

    // Modal Campeón
    el.championCloseX.addEventListener('click', closeChampionModal);
    el.modalChampWhatsapp.addEventListener('click', copyBracket);
    el.modalChampExcel.addEventListener('click', exportBracket);
    if (el.modalChampArchive) {
      el.modalChampArchive.addEventListener('click', function () {
        archiveTournamentToHistory('bracket');
      });
    }
    el.modalChampReset.addEventListener('click', function () {
      closeChampionModal();
      generateBracket();
    });

    // Modal Guardados / JSON / Nube
    el.openPresetsBtn.addEventListener('click', openPresetsModal);
    el.presetsCloseX.addEventListener('click', closePresetsModal);

    el.savePresetForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const name = el.presetNameInput.value.trim();
      if (!name) return;
      const snap = {
        id: 'bp_' + Date.now(),
        presetName: name,
        title: state.title,
        mode: state.mode,
        participants: state.participants.slice(),
        teamSettings: Object.assign({}, state.teamSettings),
        teams: JSON.parse(JSON.stringify(state.teams)),
        groupSettings: Object.assign({}, state.groupSettings),
        groupStage: state.groupStage ? JSON.parse(JSON.stringify(state.groupStage)) : null,
        bracketFormat: state.bracketFormat,
        doubleElim: state.doubleElim ? JSON.parse(JSON.stringify(state.doubleElim)) : null,
        thirdPlaceEnabled: state.thirdPlaceEnabled,
        consolationEnabled: state.consolationEnabled,
        bracket: state.bracket ? JSON.parse(JSON.stringify(state.bracket)) : null,
      };
      state.presets.unshift(snap);
      if (state.presets.length > STORAGE.MAX_PRESETS) state.presets.length = STORAGE.MAX_PRESETS;
      STORAGE.savePresets(state.presets);
      triggerCloudAutoSave();
      el.presetNameInput.value = '';
      renderPresetsList();
      AUDIO.playAdd();
      showToast('Guardado: ' + name);
    });

    el.presetsList.addEventListener('click', function (e) {
      const loadBtn = e.target.closest('[data-load-preset]');
      if (loadBtn) {
        const found = state.presets.find(function (p) { return p.id === loadBtn.getAttribute('data-load-preset'); });
        if (found) {
          applySnapshot(found, 'Torneo cargado: ' + found.presetName);
          closePresetsModal();
        }
        return;
      }
      const delBtn = e.target.closest('[data-del-preset]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del-preset');
        state.presets = state.presets.filter(function (p) { return p.id !== id; });
        STORAGE.savePresets(state.presets);
        triggerCloudAutoSave();
        renderPresetsList();
        AUDIO.playRemove();
      }
    });

    el.bracketsCloudSaveBtn.addEventListener('click', saveToCloudManual);
    el.bracketsCloudLoadBtn.addEventListener('click', function () { syncFromCloud(true); });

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
          const src = STORAGE.parseImportedJSON(reader.result);
          if (!src) {
            showToast('Archivo JSON invalido.');
            return;
          }
          applySnapshot(src, 'Torneo importado desde JSON.');
          closePresetsModal();
        } catch (_) {
          showToast('No se pudo leer el JSON.');
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (el.guideModal && !el.guideModal.classList.contains('hidden')) closeGuideModal();
        else if (el.matchStatsModal && !el.matchStatsModal.classList.contains('hidden')) closeMatchStatsModal();
        else if (!el.presetsModal.classList.contains('hidden')) closePresetsModal();
        else if (!el.championModal.classList.contains('hidden')) closeChampionModal();
      }
    });
  }

  // =========================================================================
  // 8. INICIALIZACIÓN
  // =========================================================================

  function init() {
    state.presets = STORAGE.loadPresets();
    const saved = STORAGE.loadState();

    if (saved && Array.isArray(saved.participants)) {
      state.title = typeof saved.title === 'string' && saved.title.trim() ? saved.title.trim() : 'Torneo & Equipos';
      state.mode = (saved.mode === 'bracket' || saved.mode === 'groups' || saved.mode === 'league') ? saved.mode : 'teams';
      state.soundEnabled = saved.soundEnabled !== false;
      state.participants = saved.participants.map(STORAGE.normalizeParticipant).filter(Boolean);
      if (saved.teamSettings && typeof saved.teamSettings === 'object') {
        state.teamSettings = Object.assign({}, state.teamSettings, saved.teamSettings);
      }
      state.teams = Array.isArray(saved.teams) ? saved.teams : [];
      if (saved.groupSettings && typeof saved.groupSettings === 'object') {
        state.groupSettings = GROUPS
          ? GROUPS.sanitizeConfig(saved.groupSettings)
          : Object.assign({}, state.groupSettings, saved.groupSettings);
      }
      state.groupStage = (saved.groupStage && Array.isArray(saved.groupStage.groups) && saved.groupStage.groups.length > 0)
        ? saved.groupStage
        : null;
      state.bracketFormat = saved.bracketFormat === 'double' ? 'double' : 'single';
      state.doubleElim = (saved.doubleElim && saved.doubleElim.winners && Array.isArray(saved.doubleElim.winners.rounds))
        ? saved.doubleElim
        : null;
      state.league = (saved.league && Array.isArray(saved.league.matchdays)) ? saved.league : null;
      state.history = Array.isArray(saved.history) ? saved.history : [];
      state.thirdPlaceEnabled = saved.thirdPlaceEnabled !== false;
      state.consolationEnabled = saved.consolationEnabled !== false;
      state.bracket = saved.bracket && Array.isArray(saved.bracket.rounds) ? saved.bracket : null;
      if (state.bracket && !state.bracket.consolation && state.bracket.rounds.length >= 2) {
        state.bracket.consolation = createEmptyTree(state.bracket.size / 2, 'c', true);
        syncConsolationFromMainRound0(state.bracket);
      }
    } else {
      state.participants = DEFAULT_PARTICIPANTS.map(function (name, i) {
        return { id: 'seed_' + i, name: name, level: 3 };
      });
    }

    el.editableTitle.textContent = state.title;
    updateSoundUI();
    updatePresetsBadge();
    renderParticipants();
    renderTeams();
    renderGroups();
    renderBracket();
    renderLeague();
    setMode(state.mode);
    bindEvents();
    updateAdminUI();

    if (ROOMS && typeof ROOMS.bindUnifiedAuthButton === 'function') {
      ROOMS.bindUnifiedAuthButton(el.rdevAuthBtn, function (user) {
        updateAdminUI();
        updateRoomStatusUI();
        if (user && user.isMaster) syncFromCloud(false);
      }, {
        onNewRoom: async function (newCode) {
          const published = await ROOMS.publishRoom(newCode, buildActiveStateSnapshot());
          updateRoomStatusUI();
          if (published && published.ok) {
            AUDIO.playAdd();
            showToast('Nueva sala creada: ' + newCode);
          }
        },
        onSelectRoom: function (code) {
          updateRoomStatusUI();
          showToast('Sala activa: ' + code);
        },
        getCurrentState: function () {
          return buildActiveStateSnapshot();
        },
        onCloseRoom: function (code) {
          clearTimeout(roomAutoSaveTimer);
          updateRoomStatusUI();
          AUDIO.playRemove();
          showToast('Sala ' + code + ' cerrada (quedó en solo consulta).');
        },
      });
    } else if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function (isAdmin) {
        updateAdminUI();
        updateRoomStatusUI();
        if (isAdmin) syncFromCloud(false);
      }, { variant: 'header' });
    }
    window.addEventListener('rdev:admin-changed', function () {
      updateAdminUI();
      updateRoomStatusUI();
    });
    window.addEventListener('brackets:org-changed', updateRoomStatusUI);
    updateRoomStatusUI();
    if (TV && typeof TV.init === 'function') {
      TV.init({
        getState: function () { return state; },
        canEdit: function () { return true; },
        getRoomCode: function () { return ROOMS ? ROOMS.getActiveRoom() : ''; },
        onScoreChange: function (target, side, val) {
          if (target.kind === 'league' && state.league) {
            const lm = state.league.matchdays[target.matchdayIdx] && state.league.matchdays[target.matchdayIdx].matches[target.matchIdx];
            if (!lm) return;
            if (side === 'a') lm.scoreA = val;
            else lm.scoreB = val;
            saveState();
            renderLeague();
          } else if (target.kind === 'group' && state.groupStage) {
            const gm = state.groupStage.groups[target.groupIdx] &&
              state.groupStage.groups[target.groupIdx].rounds[target.roundIdx] &&
              state.groupStage.groups[target.groupIdx].rounds[target.roundIdx].matches[target.matchIdx];
            if (!gm) return;
            if (side === 'a') gm.scoreA = val;
            else gm.scoreB = val;
            saveState();
            renderGroups();
          } else if (target.match) {
            if (side === 'a') target.match.scoreA = val;
            else target.match.scoreB = val;
            saveState();
            renderBracket();
          }
        },
        onPickWinner: function (target, side) {
          selectMatchWinner(target.tree, target.roundIdx, target.matchIdx, side, false);
        },
      });
    }
    if (isAdminMode()) {
      syncFromCloud(false);
    }
  }

  init();
})();
