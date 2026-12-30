/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v2.0 · APP PRINCIPAL
 * - Visor 3D (Three.js): cámara orbital y recorrido en primera persona (FPV)
 * - Modo paso a paso con explicación de cola/pila e inspección de f(n)=g(n)+h(n)
 * - Estadísticas avanzadas: tiempo real (ms), memoria de cola y factor de ramificación
 * - Galería de 8 retos, enlaces directos (#rdev) con RLE y exportar/importar JSON
 * - Checkpoints encadenados (1..6), costos configurables por terreno y guía informativa
 * - Geometrías: Cuadrada (4/8 vecinos) y Hexagonal (odd-r, 6 vecinos)
 * - Algoritmos: A*, Bi-A*, Dijkstra, BFS, Bi-BFS, Greedy y DFS
 * - Modos: Carrera (2-4 algoritmos lado a lado) e Individual
 * - Interacción mouse/táctil: pintar Muro, Lodo ×5, Borrar y arrastrar Inicio/Meta
 * - Auto-Sync Admin en Google Sheets (App_pathfinding) + localStorage para todos
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_pathfinding_v1';
  const ALGO = window.PATH_ALGO;
  const AUDIO = window.PATH_AUDIO;
  const SHARE = window.PATH_SHARE;
  const VIEWER3D = window.PATH_VIEWER3D;

  const SPEED_CONFIG = {
    slow: { stepsPerFrame: 1, intervalMs: 65 },
    normal: { stepsPerFrame: 2, intervalMs: 0 },
    fast: { stepsPerFrame: 7, intervalMs: 0 },
    turbo: { stepsPerFrame: 32, intervalMs: 0 },
  };

  const MAZE_LABELS = {
    backtracker: 'Laberinto Backtracker',
    prim: 'Laberinto Prim',
    division: 'División Recursiva',
    weighted: 'Terreno con Lodo ×5',
  };

  const SPEED_LABELS = {
    slow: 'Velocidad: Lento',
    normal: 'Velocidad: Normal',
    fast: 'Velocidad: Rápido',
    turbo: 'Velocidad: Turbo',
  };

  const SIZE_LABELS = {
    '21x13': '21 × 13',
    '31x19': '31 × 19',
    '41x25': '41 × 25',
    '55x33': '55 × 33',
    '71x43': '71 × 43',
    '91x55': '91 × 55',
    '111x67': '111 × 67',
  };

  const state = {
    mode: 'race',
    geometry: 'square',
    selectedAlgo: 'astar',
    raceAlgos: ['astar', 'bi_astar', 'bfs'],
    tool: 'wall',
    activeTerrain: 2,
    terrainCosts: { 2: 5, 3: 3, 4: 10 },
    checkpoints: [],
    mazeType: 'backtracker',
    speed: 'normal',
    cols: 31,
    rows: 19,
    allowDiagonals: false,
    soundEnabled: true,
    grid: [],
    start: { r: 1, c: 1 },
    goal: { r: 17, c: 29 },
  };

  const sim = {
    running: false,
    paused: false,
    rafId: null,
    lastFrameAt: 0,
    racers: [], // [{ algoId, trace, eventIdx, cellState (0,1=fwdF,2=fwdV,3=revF,4=revV), visitOrder, pathReveal, finished, found, finishRank, canvas, ctx, ... }]
    finishCounter: 0,
    activePointer: null,
  };

  let activeChallengeFilter = 'all';
  let currentMazeTitle = '';
  let inspectorOpen = false;
  let inspectorAlgoId = null;
  let inspectorShowF = true;
  let hoveredCellInfo = null;
  let viewer3dCtrl = null;
  let viewer3dOpen = false;
  let viewer3dAlgoId = null;
  let viewer3dMode = 'orbit'; // 'orbit' | 'tour' | 'game'
  let viewer3dPerspective = 'fpv'; // 'fpv' | 'tpv'
  let viewer3dShowVisited = true;
  let viewer3dSpeed = 1;
  let viewer3dPlaying = false;
  let viewer3dLastTotal = 0;
  let viewer3dOrbsCollected = 0;
  let viewer3dOrbsTotal = 0;
  let viewer3dLastTerrain = '';
  let viewer3dPickedLabel = '';
  let viewer3dLocked = false;
  let lastPointerUnlockAt = 0;
  let viewer3dTouchEnabled = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
  let viewer3dTouchSprint = false;
  let joyPointerId = null;
  let viewer3dCssFullscreen = false;

  const el = {
    toastContainer: document.getElementById('toast-container'),
    btnRunPause: document.getElementById('btn-run-pause'),
    runIcon: document.getElementById('run-icon'),
    runLabel: document.getElementById('run-label'),
    btnStep: document.getElementById('btn-step'),
    btnInspector: document.getElementById('btn-inspector'),
    btnViewer3d: document.getElementById('btn-viewer-3d'),
    viewer3dModal: document.getElementById('viewer3d-modal'),
    viewer3dCard: document.getElementById('viewer3d-card'),
    btn3dFullscreen: document.getElementById('btn-3d-fullscreen'),
    icon3dFsEnter: document.getElementById('icon-3d-fs-enter'),
    icon3dFsExit: document.getElementById('icon-3d-fs-exit'),
    viewer3dStage: document.getElementById('viewer3d-stage'),
    viewer3dCloseX: document.getElementById('viewer3d-close-x'),
    viewer3dCanvas: document.getElementById('viewer3d-canvas'),
    viewer3dTouchControls: document.getElementById('viewer3d-touch-controls'),
    viewer3dJoyBase: document.getElementById('viewer3d-joy-base'),
    viewer3dJoyKnob: document.getElementById('viewer3d-joy-knob'),
    btn3dTouchToggle: document.getElementById('btn-3d-touch-toggle'),
    btn3dTouchJump: document.getElementById('btn-3d-touch-jump'),
    btn3dTouchSprint: document.getElementById('btn-3d-touch-sprint'),
    btn3dTouchPersp: document.getElementById('btn-3d-touch-persp'),
    viewer3dFallback: document.getElementById('viewer3d-fallback'),
    viewer3dAlgoTabs: document.getElementById('viewer3d-algo-tabs'),
    viewer3dHud: document.getElementById('viewer3d-hud'),
    viewer3dHint: document.getElementById('viewer3d-hint'),
    viewer3dProgress: document.getElementById('viewer3d-progress'),
    viewer3dStepLabel: document.getElementById('viewer3d-step-label'),
    btn3dModeOrbit: document.getElementById('btn-3d-mode-orbit'),
    btn3dModeTour: document.getElementById('btn-3d-mode-tour'),
    btn3dModeGame: document.getElementById('btn-3d-mode-game'),
    btn3dPerspective: document.getElementById('btn-3d-perspective'),
    viewer3dTourControls: document.getElementById('viewer3d-tour-controls'),
    viewer3dGameControls: document.getElementById('viewer3d-game-controls'),
    btn3dGameRestart: document.getElementById('btn-3d-game-restart'),
    btn3dGameJump: document.getElementById('btn-3d-game-jump'),
    btn3dVisited: document.getElementById('btn-3d-visited'),
    btn3dResetCam: document.getElementById('btn-3d-reset-cam'),
    btn3dShot: document.getElementById('btn-3d-shot'),
    btn3dPlay: document.getElementById('btn-3d-play'),
    btn3dRestart: document.getElementById('btn-3d-restart'),
    btn3dLock: document.getElementById('btn-3d-lock'),
    viewer3dCrosshair: document.getElementById('viewer3d-crosshair'),
    viewer3dLockBanner: document.getElementById('viewer3d-lock-banner'),
    viewer3dMinimap: document.getElementById('viewer3d-minimap'),
    btn3dMinimapMode: document.getElementById('btn-3d-minimap-mode'),
    viewer3dGoalBanner: document.getElementById('viewer3d-goal-banner'),
    viewer3dGoalText: document.getElementById('viewer3d-goal-text'),
    btn3dReplayTour: document.getElementById('btn-3d-replay-tour'),
    btn3dReplayGame: document.getElementById('btn-3d-replay-game'),
    dd3dSpeedLabel: document.getElementById('dd-3d-speed-label'),
    viewer3dSpeedRange: document.getElementById('viewer3d-speed-range'),
    viewer3dSpeedVal: document.getElementById('viewer3d-speed-val'),
    btnClearPath: document.getElementById('btn-clear-path'),
    btnClearAll: document.getElementById('btn-clear-all'),
    btnExportPng: document.getElementById('btn-export-png'),
    btnChallenges: document.getElementById('btn-challenges'),
    challengesModal: document.getElementById('challenges-modal'),
    challengesCloseX: document.getElementById('challenges-close-x'),
    challengesGrid: document.getElementById('challenges-grid'),
    btnShare: document.getElementById('btn-share'),
    shareModal: document.getElementById('share-modal'),
    shareCloseX: document.getElementById('share-close-x'),
    shareMazeTitle: document.getElementById('share-maze-title'),
    shareLinkInput: document.getElementById('share-link-input'),
    shareMetaBadge: document.getElementById('share-meta-badge'),
    btnCopyShareLink: document.getElementById('btn-copy-share-link'),
    btnExportJson: document.getElementById('btn-export-json'),
    importMazeInput: document.getElementById('import-maze-input'),
    btnImportMazeText: document.getElementById('btn-import-maze-text'),
    btnImportJsonFile: document.getElementById('btn-import-json-file'),
    importJsonFileInput: document.getElementById('import-json-file-input'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnGuide: document.getElementById('btn-guide'),
    guideModal: document.getElementById('guide-modal'),
    guideCloseX: document.getElementById('guide-close-x'),
    guideOkBtn: document.getElementById('guide-ok-btn'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    modeRaceBtn: document.getElementById('mode-race-btn'),
    modeSingleBtn: document.getElementById('mode-single-btn'),
    geomSquareBtn: document.getElementById('geom-square-btn'),
    geomHexBtn: document.getElementById('geom-hex-btn'),
    algoHint: document.getElementById('algo-hint'),
    algoChips: document.getElementById('algo-chips'),
    ddAlgosDots: document.getElementById('dd-algos-dots'),
    ddAlgosLabel: document.getElementById('dd-algos-label'),
    toolTerrainLabel: document.getElementById('tool-terrain-label'),
    btnToolTerrain: document.getElementById('btn-tool-terrain'),
    btnResetCosts: document.getElementById('btn-reset-costs'),
    checkpointCountBadge: document.getElementById('checkpoint-count-badge'),
    btnClearCheckpoints: document.getElementById('btn-clear-checkpoints'),
    ddMazeLabel: document.getElementById('dd-maze-label'),
    ddSpeedLabel: document.getElementById('dd-speed-label'),
    ddSizeLabel: document.getElementById('dd-size-label'),
    btnGenerateMaze: document.getElementById('btn-generate-maze'),
    diagonalsWrap: document.getElementById('diagonals-wrap'),
    chkDiagonals: document.getElementById('chk-diagonals'),

    arenaContainer: document.getElementById('arena-container'),
    stepInspector: document.getElementById('step-inspector'),
    raceSummary: document.getElementById('race-summary'),
  };

  const ICON_PLAY = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
  const ICON_PAUSE = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'px-4 py-2 rounded-2xl bg-slate-900/95 border border-cyan-400/40 text-xs sm:text-sm font-bold text-cyan-100 shadow-2xl backdrop-blur-md transition-opacity duration-300';
    t.textContent = msg;
    el.toastContainer.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 300);
    }, 2400);
  }

  function buildSerializableState() {
    return {
      mode: state.mode,
      geometry: state.geometry,
      selectedAlgo: state.selectedAlgo,
      raceAlgos: state.raceAlgos,
      activeTerrain: state.activeTerrain,
      terrainCosts: state.terrainCosts,
      checkpoints: state.checkpoints,
      mazeType: state.mazeType,
      speed: state.speed,
      cols: state.cols,
      rows: state.rows,
      allowDiagonals: state.allowDiagonals,
      soundEnabled: state.soundEnabled,
      start: state.start,
      goal: state.goal,
      grid: state.grid,
    };
  }

  const pathUndoStack = [];
  const pathRedoStack = [];

  function snapshotGrid() {
    return JSON.stringify({
      geometry: state.geometry,
      rows: state.rows,
      cols: state.cols,
      start: state.start,
      goal: state.goal,
      checkpoints: state.checkpoints,
      terrainCosts: state.terrainCosts,
      grid: state.grid,
    });
  }

  function pushGridHistory() {
    pathUndoStack.push(snapshotGrid());
    if (pathUndoStack.length > 35) pathUndoStack.shift();
    pathRedoStack.length = 0;
  }

  function restoreGridSnapshot(raw) {
    try {
      const snap = JSON.parse(raw);
      if (!snap || !Array.isArray(snap.grid)) return;
      state.geometry = snap.geometry === 'hex' ? 'hex' : 'square';
      state.rows = snap.rows;
      state.cols = snap.cols;
      state.start = snap.start;
      state.goal = snap.goal;
      state.checkpoints = Array.isArray(snap.checkpoints) ? snap.checkpoints : [];
      if (snap.terrainCosts) state.terrainCosts = ALGO.sanitizeTerrainCosts(snap.terrainCosts);
      state.grid = snap.grid;
      syncControlsUI();
      buildArena();
      saveState(true);
    } catch (_) {}
  }

  function undoGrid() {
    if (!pathUndoStack.length) return;
    pathRedoStack.push(snapshotGrid());
    restoreGridSnapshot(pathUndoStack.pop());
    AUDIO.click();
    showToast('Trazo deshecho.');
  }

  function redoGrid() {
    if (!pathRedoStack.length) return;
    pathUndoStack.push(snapshotGrid());
    restoreGridSnapshot(pathRedoStack.pop());
    AUDIO.click();
    showToast('Trazo rehecho.');
  }

  function saveState(syncCloud) {
    const payload = buildSerializableState();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
    if (syncCloud && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin()) {
      if (typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
        window.RDEV_CLOUD.scheduleAutoSave('pathfinding', buildSerializableState, null, 1400);
      }
    }
  }

  function applyLoadedData(data) {
    if (!data || !Array.isArray(data.grid) || !data.grid.length) return false;
    const rows = data.grid.length;
    const cols = Array.isArray(data.grid[0]) ? data.grid[0].length : 0;
    if (rows < 5 || cols < 5) return false;

    state.rows = rows;
    state.cols = cols;
    state.geometry = data.geometry === 'hex' ? 'hex' : 'square';
    state.grid = data.grid.map((row) => row.map((v) => (v === 1 || v === 2 || v === 3 || v === 4 ? v : 0)));
    if (data.activeTerrain === 2 || data.activeTerrain === 3 || data.activeTerrain === 4) {
      state.activeTerrain = data.activeTerrain;
    }
    state.terrainCosts = ALGO.sanitizeTerrainCosts(data.terrainCosts);
    if (data.mode === 'single' || data.mode === 'race') state.mode = data.mode;
    if (data.selectedAlgo && ALGO.ALGO_META[data.selectedAlgo]) state.selectedAlgo = data.selectedAlgo;
    if (Array.isArray(data.raceAlgos)) {
      const valid = data.raceAlgos.filter((id) => Boolean(ALGO.ALGO_META[id])).slice(0, 4);
      if (valid.length >= 2) state.raceAlgos = valid;
    }
    if (data.mazeType && MAZE_LABELS[data.mazeType]) state.mazeType = data.mazeType;
    if (SPEED_CONFIG[data.speed]) state.speed = data.speed;
    state.allowDiagonals = Boolean(data.allowDiagonals);
    if (typeof data.soundEnabled === 'boolean') state.soundEnabled = data.soundEnabled;

    const clampPt = (pt, defR, defC) => ({
      r: pt && Number.isInteger(pt.r) ? Math.max(0, Math.min(rows - 1, pt.r)) : defR,
      c: pt && Number.isInteger(pt.c) ? Math.max(0, Math.min(cols - 1, pt.c)) : defC,
    });
    state.start = clampPt(data.start, 1, 1);
    state.goal = clampPt(data.goal, rows - 2, cols - 2);
    if (state.start.r === state.goal.r && state.start.c === state.goal.c) {
      state.goal = { r: rows - 2, c: cols - 2 };
    }
    state.checkpoints = Array.isArray(data.checkpoints)
      ? data.checkpoints
          .filter((cp) => cp && Number.isInteger(cp.r) && Number.isInteger(cp.c) && cp.r >= 0 && cp.r < rows && cp.c >= 0 && cp.c < cols)
          .filter((cp) => !(cp.r === state.start.r && cp.c === state.start.c) && !(cp.r === state.goal.r && cp.c === state.goal.c))
          .slice(0, ALGO.MAX_CHECKPOINTS || 6)
          .map((cp) => ({ r: cp.r, c: cp.c }))
      : [];
    ALGO.ensureEndpointsClear(state.grid, state.start, state.goal, state.geometry, state.checkpoints);
    return true;
  }

  function defaultEndpoints(rows, cols) {
    return {
      start: { r: 1, c: 1 },
      goal: { r: rows - 2, c: cols - 2 },
    };
  }

  function loadInitialState() {
    let loaded = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = applyLoadedData(JSON.parse(raw));
    } catch (_) {}
    if (!loaded) {
      const pts = defaultEndpoints(state.rows, state.cols);
      state.start = pts.start;
      state.goal = pts.goal;
      state.grid = ALGO.generateMaze(state.mazeType, state.rows, state.cols, state.start, state.goal, state.geometry);
    }
  }

  async function syncFromCloud() {
    if (!window.RDEV_CLOUD || typeof window.RDEV_CLOUD.fetchApp !== 'function') return;
    try {
      const resp = await window.RDEV_CLOUD.fetchApp('pathfinding');
      if (resp && resp.ok && !resp.empty && resp.data && applyLoadedData(resp.data)) {
        stopSimulation();
        syncControlsUI();
        buildArena();
        saveState(false);
      }
    } catch (_) {}
  }

  function getActiveAlgos() {
    return state.mode === 'single' ? [state.selectedAlgo] : state.raceAlgos;
  }

  function updateRunButtonUI() {
    if (sim.running && !sim.paused) {
      el.runIcon.innerHTML = ICON_PAUSE;
      el.runLabel.textContent = 'Pausar';
      el.btnRunPause.title = 'Pausar la búsqueda (Espacio)';
    } else if (sim.running && sim.paused) {
      el.runIcon.innerHTML = ICON_PLAY;
      el.runLabel.textContent = 'Reanudar';
      el.btnRunPause.title = 'Reanudar la búsqueda (Espacio)';
    } else {
      el.runIcon.innerHTML = ICON_PLAY;
      el.runLabel.textContent = 'Iniciar';
      el.btnRunPause.title = 'Iniciar la búsqueda (Espacio)';
    }
  }

  function updateSoundUI() {
    AUDIO.setEnabled(state.soundEnabled);
    el.btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
    el.soundOnIcon.classList.toggle('hidden', !state.soundEnabled);
    el.soundOffIcon.classList.toggle('hidden', state.soundEnabled);
    el.btnSound.className = state.soundEnabled
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';
  }

  function renderAlgoChips() {
    const isRace = state.mode === 'race';
    el.algoHint.textContent = isRace ? 'Compiten (2–4):' : 'Elige 1 algoritmo:';

    const activeIds = isRace ? state.raceAlgos : [state.selectedAlgo];
    if (el.ddAlgosDots) {
      el.ddAlgosDots.innerHTML = activeIds.map((id) => {
        const m = ALGO.ALGO_META[id];
        return `<span class="w-2.5 h-2.5 rounded-full ring-1 ring-slate-950" style="background:${m.color};"></span>`;
      }).join('');
    }
    if (el.ddAlgosLabel) {
      el.ddAlgosLabel.textContent = isRace
        ? `${state.raceAlgos.map((id) => ALGO.ALGO_META[id].short).join(', ')} (${state.raceAlgos.length}/4)`
        : ALGO.ALGO_META[state.selectedAlgo].name;
    }

    el.algoChips.innerHTML = ALGO.ALGO_ORDER.map((id) => {
      const m = ALGO.ALGO_META[id];
      const active = activeIds.includes(id);
      const borderStyle = active ? `border-color:${m.color};` : '';
      const badge = m.bidirectional ? 'Bidireccional' : (m.optimal ? 'Óptimo' : 'Heurístico');
      return `
        <button
          type="button"
          data-algo-chip="${id}"
          class="pf-algo-option${active ? ' is-active' : ''}"
          style="${borderStyle}"
          title="${escapeHtml(m.desc)}"
        >
          <span class="flex items-center gap-2 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${m.color}; ${active ? `box-shadow:0 0 8px ${m.color};` : ''}"></span>
            <span class="min-w-0">
              <span class="block text-xs font-extrabold leading-tight truncate">${escapeHtml(m.name)}</span>
              <span class="block text-[10px] text-slate-400 leading-tight">${escapeHtml(badge)}${m.weighted ? ' · Peso ×5' : ''}</span>
            </span>
          </span>
          <span class="text-[10px] font-black px-1.5 py-0.5 rounded-md shrink-0 ${active ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'text-slate-600'}">${active ? 'ON' : ''}</span>
        </button>
      `;
    }).join('');
  }

  function syncDropdownUI(name, value, labelMap) {
    const labelEl = document.getElementById(`dd-${name}-label`);
    if (labelEl) labelEl.textContent = labelMap[value] || value;
    document.querySelectorAll(`[data-dd-opt="${name}"]`).forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-val') === value);
    });
  }

  function closeAllDropdowns() {
    document.querySelectorAll('[data-dd-menu]').forEach((m) => m.classList.add('hidden'));
    document.querySelectorAll('[data-dd-trigger]').forEach((t) => t.setAttribute('aria-expanded', 'false'));
  }

  function syncControlsUI() {
    const isRace = state.mode === 'race';
    const isHex = state.geometry === 'hex';
    el.modeRaceBtn.className = isRace
      ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold transition inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow'
      : 'px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 text-slate-400 hover:text-white';
    el.modeSingleBtn.className = !isRace
      ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold transition inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow'
      : 'px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 text-slate-400 hover:text-white';

    if (el.geomSquareBtn) {
      el.geomSquareBtn.className = !isHex
        ? 'w-8 h-8 inline-flex items-center justify-center rounded-lg transition bg-cyan-500/20 border border-cyan-400/45 text-cyan-200'
        : 'w-8 h-8 inline-flex items-center justify-center rounded-lg transition text-slate-400 hover:text-white border border-transparent';
    }
    if (el.geomHexBtn) {
      el.geomHexBtn.className = isHex
        ? 'w-8 h-8 inline-flex items-center justify-center rounded-lg transition bg-cyan-500/20 border border-cyan-400/45 text-cyan-200'
        : 'w-8 h-8 inline-flex items-center justify-center rounded-lg transition text-slate-400 hover:text-white border border-transparent';
    }

    renderAlgoChips();

    document.querySelectorAll('[data-tool]').forEach((btn) => {
      const t = btn.getAttribute('data-tool');
      btn.classList.remove('tool-pill-active', 'tool-pill-weight-active', 'tool-pill-cp-active');
      if (t === state.tool) {
        if (t === 'weight') btn.classList.add('tool-pill-weight-active');
        else if (t === 'checkpoint') btn.classList.add('tool-pill-cp-active');
        else btn.classList.add('tool-pill-active');
      }
    });

    const activeTMeta = (ALGO.TERRAIN_META && ALGO.TERRAIN_META[state.activeTerrain]) || { name: 'Lodo' };
    if (el.toolTerrainLabel) {
      el.toolTerrainLabel.textContent = `×${state.terrainCosts[state.activeTerrain]}`;
    }
    if (el.btnToolTerrain) {
      el.btnToolTerrain.title = `Pincel: ${activeTMeta.name} (×${state.terrainCosts[state.activeTerrain]})`;
    }
    [2, 3, 4].forEach((tid) => {
      const costEl = document.getElementById(`cost-val-${tid}`);
      if (costEl) costEl.textContent = `×${state.terrainCosts[tid]}`;
      const legEl = document.getElementById(`legend-cost-${tid}`);
      if (legEl) legEl.textContent = `×${state.terrainCosts[tid]}`;
      const rowEl = document.querySelector(`[data-terrain-row="${tid}"]`);
      if (rowEl) rowEl.classList.toggle('is-active', state.activeTerrain === tid);
    });

    const cpCount = Array.isArray(state.checkpoints) ? state.checkpoints.length : 0;
    if (el.checkpointCountBadge) {
      el.checkpointCountBadge.textContent = String(cpCount);
      el.checkpointCountBadge.classList.toggle('hidden', cpCount === 0);
    }
    if (el.btnClearCheckpoints) {
      el.btnClearCheckpoints.classList.toggle('hidden', cpCount === 0);
    }

    syncDropdownUI('maze', state.mazeType, MAZE_LABELS);
    syncDropdownUI('speed', state.speed, SPEED_LABELS);
    const sizeVal = `${state.cols}x${state.rows}`;
    syncDropdownUI('size', sizeVal, SIZE_LABELS);

    el.chkDiagonals.checked = state.allowDiagonals;
    if (el.diagonalsWrap) {
      el.diagonalsWrap.classList.toggle('opacity-40', isHex);
      el.diagonalsWrap.classList.toggle('pointer-events-none', isHex);
    }
    el.chkDiagonals.disabled = isHex;

    updateSoundUI();
    updateRunButtonUI();
  }

  // =========================================================================
  // GEOMETRÍA HEXAGONAL (pointy-top odd-r offset)
  // =========================================================================
  function getEffectiveCanvasScale(cssW, cssH) {
    const baseDpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const vvScale = (window.visualViewport && Number(window.visualViewport.scale) > 1)
      ? Number(window.visualViewport.scale)
      : 1;
    const desired = Math.min(8, Math.max(2, baseDpr * vvScale));
    const maxDim = Math.max(180, Number(cssW) || 440, Number(cssH) || 300);
    const maxByPixels = 4096 / maxDim;
    return Math.max(1, Math.min(desired, maxByPixels));
  }

  function computeHexMetrics(parentW, maxH, rows, cols) {
    const pad = 8;
    const sqrt3 = Math.sqrt(3);
    const maxRW = (parentW - pad * 2) / (sqrt3 * (cols + 0.5));
    const maxRH = (maxH - pad * 2) / ((rows - 1) * 1.5 + 2);
    const R = Math.max(3.5, Math.min(maxRW, maxRH));
    const hexW = sqrt3 * R;
    const cssW = Math.ceil(cols * hexW + hexW * 0.5 + pad * 2);
    const cssH = Math.ceil((rows - 1) * (R * 1.5) + R * 2 + pad * 2);
    return { R, hexW, pad, cssW, cssH };
  }

  function hexCenter(r, c, m) {
    const x = m.pad + c * m.hexW + ((r & 1) === 1 ? m.hexW : m.hexW * 0.5);
    const y = m.pad + m.R + r * (m.R * 1.5);
    return { x, y };
  }

  function drawHexPath(ctx, cx, cy, rDraw) {
    ctx.beginPath();
    for (let k = 0; k < 6; k += 1) {
      const ang = (Math.PI / 180) * (60 * k - 30);
      const px = cx + rDraw * Math.cos(ang);
      const py = cy + rDraw * Math.sin(ang);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function cellCenter(r, c, racer) {
    if (state.geometry === 'hex' && racer.hex) {
      return hexCenter(r, c, racer.hex);
    }
    return {
      x: c * racer.cellPx + racer.cellPx / 2,
      y: r * racer.cellPx + racer.cellPx / 2,
    };
  }

  function stopSimulation() {
    if (sim.rafId != null) {
      cancelAnimationFrame(sim.rafId);
      sim.rafId = null;
    }
    sim.running = false;
    sim.paused = false;
    sim.finishCounter = 0;
    updateRunButtonUI();
  }

  function formatMs(ms) {
    if (!Number.isFinite(ms)) return '—';
    if (ms < 0.01) return '< 0.01 ms';
    if (ms < 10) return `${ms.toFixed(2)} ms`;
    return `${ms.toFixed(1)} ms`;
  }

  function formatBranching(b, bStar) {
    const bStr = Number.isFinite(b) ? b.toFixed(2) : '—';
    return bStar != null && Number.isFinite(bStar) ? `${bStr} / ${bStar.toFixed(2)}` : bStr;
  }

  function makeEmptyRacerState(algoId, cardEl) {
    const total = state.rows * state.cols;
    return {
      algoId,
      trace: null,
      eventIdx: 0,
      cellState: new Uint8Array(total), // 0 untouched, 1 fwdFrontier, 2 fwdVisited, 3 revFrontier, 4 revVisited
      visitOrder: new Float32Array(total),
      visitedLive: 0,
      peakFrontier: 0,
      pathReveal: 0,
      completedPaths: [],
      openMap: new Map(),
      openSeq: 0,
      cellMetrics: new Array(total).fill(null),
      lastVisited: null,
      nodeStepCount: 0,
      finished: false,
      found: false,
      finishRank: 0,
      cardEl,
      canvas: cardEl.querySelector('canvas'),
      ctx: cardEl.querySelector('canvas').getContext('2d'),
      badgeEl: cardEl.querySelector('[data-racer-badge]'),
      visitedEl: cardEl.querySelector('[data-metric-visited]'),
      stepsEl: cardEl.querySelector('[data-metric-steps]'),
      costEl: cardEl.querySelector('[data-metric-cost]'),
      statusEl: cardEl.querySelector('[data-metric-status]'),
      timeEl: cardEl.querySelector('[data-metric-time]'),
      queueEl: cardEl.querySelector('[data-metric-queue]'),
      branchEl: cardEl.querySelector('[data-metric-branch]'),
    };
  }

  function buildArena() {
    stopSimulation();
    el.raceSummary.classList.add('hidden');
    el.raceSummary.innerHTML = '';

    const algos = getActiveAlgos();
    if (algos.length === 1) {
      el.arenaContainer.className = 'grid grid-cols-1 gap-4';
    } else if (algos.length === 2) {
      el.arenaContainer.className = 'grid grid-cols-1 lg:grid-cols-2 gap-4';
    } else if (algos.length === 3) {
      el.arenaContainer.className = 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4';
    } else {
      el.arenaContainer.className = 'grid grid-cols-1 lg:grid-cols-2 gap-4';
    }

    el.arenaContainer.innerHTML = algos.map((id) => {
      const m = ALGO.ALGO_META[id];
      const tagText = m.bidirectional ? 'Bidireccional' : (m.weighted ? 'Peso ×5' : 'Sin pesos');
      return `
        <article data-racer-card="${id}" class="racer-card glass-card rounded-2xl p-3 sm:p-4 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-3 h-3 rounded-full shrink-0" style="background:${m.color}; box-shadow:0 0 10px ${m.color};"></span>
              <div class="min-w-0">
                <h2 class="text-sm font-black text-white leading-tight truncate">${escapeHtml(m.name)}</h2>
                <p class="text-[10px] text-slate-400 truncate">${escapeHtml(tagText)} · ${escapeHtml(m.optimal ? 'Óptimo' : 'Heurístico')}</p>
              </div>
            </div>
            <span data-racer-badge class="hidden text-[10px] font-black px-2 py-0.5 rounded-full"></span>
          </div>

          <div class="grid grid-cols-4 gap-1.5 text-center">
            <div class="rounded-xl bg-slate-950/80 border border-slate-800/80 py-1.5 px-1">
              <p class="text-[9px] font-bold uppercase text-slate-500">Visitados</p>
              <p data-metric-visited class="text-xs font-black text-cyan-200 tabular-nums">0</p>
            </div>
            <div class="rounded-xl bg-slate-950/80 border border-slate-800/80 py-1.5 px-1">
              <p class="text-[9px] font-bold uppercase text-slate-500">Pasos</p>
              <p data-metric-steps class="text-xs font-black text-yellow-300 tabular-nums">—</p>
            </div>
            <div class="rounded-xl bg-slate-950/80 border border-slate-800/80 py-1.5 px-1">
              <p class="text-[9px] font-bold uppercase text-slate-500">Costo</p>
              <p data-metric-cost class="text-xs font-black text-amber-200 tabular-nums">—</p>
            </div>
            <div class="rounded-xl bg-slate-950/80 border border-slate-800/80 py-1.5 px-1">
              <p class="text-[9px] font-bold uppercase text-slate-500">Estado</p>
              <p data-metric-status class="text-[10px] font-extrabold text-slate-300 truncate">Listo</p>
            </div>
          </div>

          <div class="pf-telemetry-bar">
            <span class="pf-telemetry-item" title="Tiempo real de cálculo en tu navegador">
              <span class="text-slate-500">Tiempo:</span>
              <span data-metric-time class="text-emerald-200 font-black tabular-nums">—</span>
            </span>
            <span class="pf-telemetry-item" title="Máximo de casillas pendientes guardadas en cola/pila al mismo tiempo">
              <span class="text-slate-500">Cola pico:</span>
              <span data-metric-queue class="text-sky-200 font-black tabular-nums">0</span>
            </span>
            <span class="pf-telemetry-item" title="Factor de ramificación efectivo b* (1.00 sería ir directo a la meta)">
              <span class="text-slate-500">Ramif.:</span>
              <span data-metric-branch class="text-indigo-200 font-black tabular-nums">—</span>
            </span>
          </div>

          <canvas class="maze-canvas" data-algo-canvas="${id}"></canvas>
        </article>
      `;
    }).join('');

    sim.racers = algos.map((id) => {
      const card = el.arenaContainer.querySelector(`[data-racer-card="${id}"]`);
      return makeEmptyRacerState(id, card);
    });

    bindCanvasPointerEvents();
    resizeAndDrawAll();
  }

  function resizeAndDrawAll() {
    const isHex = state.geometry === 'hex';
    const maxCanvasH = sim.racers.length === 1
      ? Math.max(260, window.innerHeight - 420)
      : Math.max(240, Math.round(window.innerHeight * 0.52));

    sim.racers.forEach((racer) => {
      const parentW = Math.max(240, racer.cardEl.clientWidth - 32);
      if (isHex) {
        const m = computeHexMetrics(parentW, maxCanvasH, state.rows, state.cols);
        racer.hex = m;
        racer.cellPx = m.hexW;
        racer.cssW = m.cssW;
        racer.cssH = m.cssH;
      } else {
        const cellPx = Math.max(4, Math.min(parentW / state.cols, maxCanvasH / state.rows));
        racer.hex = null;
        racer.cellPx = cellPx;
        racer.cssW = cellPx * state.cols;
        racer.cssH = cellPx * state.rows;
      }
      const scale = getEffectiveCanvasScale(racer.cssW, racer.cssH);
      racer.renderScale = scale;
      racer.canvas.style.width = `${racer.cssW}px`;
      racer.canvas.style.height = `${racer.cssH}px`;
      racer.canvas.style.aspectRatio = `${racer.cssW} / ${racer.cssH}`;
      racer.canvas.width = Math.max(1, Math.round(racer.cssW * scale));
      racer.canvas.height = Math.max(1, Math.round(racer.cssH * scale));
      racer.ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawRacer(racer);
    });

    if (el.raceSummary && !el.raceSummary.classList.contains('hidden')) {
      drawQueueMemoryChart();
    }
  }

  function drawRacer(racer) {
    const { ctx, cellPx, cssW, cssH, algoId, cellState, visitOrder, trace, pathReveal } = racer;
    const meta = ALGO.ALGO_META[algoId];
    const rows = state.rows;
    const cols = state.cols;
    const isHex = state.geometry === 'hex' && racer.hex;
    const maxVisit = Math.max(1, racer.visitedLive);

    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, cssW, cssH);

    if (isHex) {
      const m = racer.hex;
      const rDraw = Math.max(3, m.R - 0.85);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const { x, y } = hexCenter(r, c, m);
          const val = state.grid[r][c];
          const idx = r * cols + c;
          const st = cellState[idx];

          drawHexPath(ctx, x, y, rDraw);
          if (val === 1) {
            ctx.fillStyle = '#1e293b';
            ctx.fill();
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            continue;
          }

          if (val === 2) {
            ctx.fillStyle = 'rgba(180, 83, 9, 0.36)';
            ctx.fill();
          } else if (val === 3) {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
            ctx.fill();
          } else if (val === 4) {
            ctx.fillStyle = 'rgba(4, 120, 87, 0.48)';
            ctx.fill();
          } else {
            ctx.fillStyle = '#0a1020';
            ctx.fill();
          }

          if (st === 2 || st === 4) {
            const freshness = Math.min(1, visitOrder[idx] / maxVisit);
            ctx.save();
            ctx.globalAlpha = 0.5 + freshness * 0.5;
            ctx.fillStyle = st === 4 ? (meta.reverseVisitedColor || 'rgba(244, 63, 94, 0.28)') : meta.visitedColor;
            ctx.fill();
            ctx.restore();
          } else if (st === 1 || st === 3) {
            ctx.fillStyle = st === 3 ? (meta.reverseFrontierColor || 'rgba(251, 113, 133, 0.78)') : meta.frontierColor;
            ctx.fill();
          }

          ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
          ctx.lineWidth = m.R <= 5 ? 0.45 : 0.75;
          ctx.stroke();
        }
      }
    } else {
      for (let r = 0; r < rows; r += 1) {
        const y = r * cellPx;
        for (let c = 0; c < cols; c += 1) {
          const x = c * cellPx;
          const val = state.grid[r][c];
          const idx = r * cols + c;

          if (val === 1) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(x, y, cellPx, cellPx);
            ctx.fillStyle = '#334155';
            ctx.fillRect(x + 1, y + 1, Math.max(0, cellPx - 2), Math.max(0, cellPx - 3));
            continue;
          }

          if (val === 2) {
            ctx.fillStyle = 'rgba(180, 83, 9, 0.34)';
            ctx.fillRect(x, y, cellPx, cellPx);
            if (cellPx >= 10) {
              ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
              const dot = Math.max(1.5, cellPx * 0.12);
              ctx.beginPath();
              ctx.arc(x + cellPx * 0.3, y + cellPx * 0.35, dot, 0, Math.PI * 2);
              ctx.arc(x + cellPx * 0.7, y + cellPx * 0.65, dot, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (val === 3) {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
            ctx.fillRect(x, y, cellPx, cellPx);
            if (cellPx >= 10) {
              ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
              const dot = Math.max(1.2, cellPx * 0.09);
              ctx.beginPath();
              ctx.arc(x + cellPx * 0.28, y + cellPx * 0.62, dot, 0, Math.PI * 2);
              ctx.arc(x + cellPx * 0.72, y + cellPx * 0.38, dot, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (val === 4) {
            ctx.fillStyle = 'rgba(4, 120, 87, 0.44)';
            ctx.fillRect(x, y, cellPx, cellPx);
            if (cellPx >= 10) {
              ctx.fillStyle = 'rgba(52, 211, 153, 0.32)';
              const dot = Math.max(1.5, cellPx * 0.13);
              ctx.beginPath();
              ctx.arc(x + cellPx * 0.35, y + cellPx * 0.35, dot, 0, Math.PI * 2);
              ctx.arc(x + cellPx * 0.68, y + cellPx * 0.68, dot, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          const st = cellState[idx];
          if (st === 2 || st === 4) {
            const freshness = Math.min(1, visitOrder[idx] / maxVisit);
            ctx.globalAlpha = 0.48 + freshness * 0.52;
            ctx.fillStyle = st === 4 ? (meta.reverseVisitedColor || 'rgba(244, 63, 94, 0.28)') : meta.visitedColor;
            ctx.fillRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
            ctx.globalAlpha = 1;
          } else if (st === 1 || st === 3) {
            ctx.fillStyle = st === 3 ? (meta.reverseFrontierColor || 'rgba(251, 113, 133, 0.78)') : meta.frontierColor;
            ctx.fillRect(x + 1, y + 1, Math.max(0, cellPx - 2), Math.max(0, cellPx - 2));
          }
        }
      }

      ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.lineWidth = cellPx <= 7 ? 0.45 : 0.75;
      ctx.beginPath();
      for (let r = 0; r <= rows; r += 1) {
        const y = r * cellPx;
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
      }
      for (let c = 0; c <= cols; c += 1) {
        const x = c * cellPx;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
      }
      ctx.stroke();
    }

    const markerUnit = isHex ? racer.hex.R * 1.15 : cellPx;

    // Completed checkpoint leg paths during active search
    if (Array.isArray(racer.completedPaths) && racer.completedPaths.length > 0 && !(trace && trace.found && pathReveal > 1)) {
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(2.4, markerUnit * 0.28);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = Math.max(7, markerUnit * 0.6);
      racer.completedPaths.forEach((seg) => {
        if (!Array.isArray(seg) || seg.length < 2) return;
        ctx.beginPath();
        for (let i = 0; i < seg.length; i += 1) {
          const pt = cellCenter(seg[i].r, seg[i].c, racer);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      });
      ctx.restore();
    }

    // Neon yellow shortest path
    if (trace && trace.found && pathReveal > 1) {
      const count = Math.min(trace.path.length, Math.floor(pathReveal));
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(2.6, markerUnit * 0.3);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = Math.max(8, markerUnit * 0.7);
      ctx.beginPath();
      for (let i = 0; i < count; i += 1) {
        const pt = cellCenter(trace.path[i].r, trace.path[i].c, racer);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = Math.max(1.2, markerUnit * 0.13);
      ctx.stroke();
      ctx.restore();
    }

    // Meeting point diamond markers for bidirectional algorithms
    const meetList = (trace && Array.isArray(trace.meetingPoints) && trace.meetingPoints.length)
      ? trace.meetingPoints
      : (trace && trace.meetingPoint ? [trace.meetingPoint] : []);
    if (meetList.length > 0 && pathReveal > 1) {
      const d = Math.max(4.5, markerUnit * 0.32);
      meetList.forEach((mpRaw) => {
        const mp = cellCenter(mpRaw.r, mpRaw.c, racer);
        ctx.save();
        ctx.translate(mp.x, mp.y);
        ctx.rotate(Math.PI / 4);
        ctx.shadowColor = '#e0f2fe';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#bae6fd';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-d * 0.7, -d * 0.7, d * 1.4, d * 1.4);
        ctx.strokeRect(-d * 0.7, -d * 0.7, d * 1.4, d * 1.4);
        ctx.restore();
      });
    }

    // Numbered checkpoints (1..6)
    const rad = Math.max(4, markerUnit * 0.36);
    if (Array.isArray(state.checkpoints) && state.checkpoints.length > 0) {
      state.checkpoints.forEach((cp, idx) => {
        const cPos = cellCenter(cp.r, cp.c, racer);
        ctx.save();
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cPos.x, cPos.y, Math.max(5.5, rad * 1.05), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#082f49';
        ctx.font = `900 ${Math.max(8, Math.round(rad * 1.3))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), cPos.x, cPos.y + 0.5);
        ctx.restore();
      });
    }

    // Inspector overlays (values f, active node highlight, parent line, hover outline)
    if (inspectorOpen) {
      if (inspectorShowF) {
        const showLabels = isHex ? racer.hex.R >= 15 : cellPx >= 24;
        if (showLabels && Array.isArray(racer.cellMetrics)) {
          ctx.save();
          const fontSize = Math.max(8, Math.min(11, Math.floor((isHex ? racer.hex.R * 0.6 : cellPx * 0.34))));
          ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
              if ((r === state.start.r && c === state.start.c) || (r === state.goal.r && c === state.goal.c)) continue;
              if (findCheckpointAt(r, c) !== -1) continue;
              const cm = racer.cellMetrics[r * cols + c];
              if (!cm || cm.f == null) continue;
              const pt = cellCenter(r, c, racer);
              const lbl = Number.isInteger(cm.f) ? String(cm.f) : cm.f.toFixed(1);
              ctx.fillStyle = cm.state === 'frontier' ? '#f8fafc' : 'rgba(226, 232, 240, 0.88)';
              ctx.fillText(lbl, pt.x, pt.y + 0.5);
            }
          }
          ctx.restore();
        }
      }

      if (racer.lastVisited) {
        const lv = racer.lastVisited;
        const lvPt = cellCenter(lv.r, lv.c, racer);
        if (lv.p != null && lv.p >= 0) {
          const pr = Math.floor(lv.p / cols);
          const pc = lv.p % cols;
          const pPt = cellCenter(pr, pc, racer);
          ctx.save();
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([3, 2.5]);
          ctx.beginPath();
          ctx.moveTo(pPt.x, pPt.y);
          ctx.lineTo(lvPt.x, lvPt.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.shadowColor = '#a78bfa';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.2;
        if (isHex) {
          drawHexPath(ctx, lvPt.x, lvPt.y, Math.max(3, racer.hex.R - 1.2));
          ctx.stroke();
        } else {
          ctx.strokeRect(lv.c * cellPx + 1.2, lv.r * cellPx + 1.2, Math.max(0, cellPx - 2.4), Math.max(0, cellPx - 2.4));
        }
        ctx.restore();
      }

      if (hoveredCellInfo && hoveredCellInfo.algoId === racer.algoId) {
        const hr = hoveredCellInfo.r;
        const hc = hoveredCellInfo.c;
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        if (isHex) {
          const hp = cellCenter(hr, hc, racer);
          drawHexPath(ctx, hp.x, hp.y, Math.max(3, racer.hex.R - 1));
          ctx.stroke();
        } else {
          ctx.strokeRect(hc * cellPx + 1, hr * cellPx + 1, Math.max(0, cellPx - 2), Math.max(0, cellPx - 2));
        }
        ctx.restore();
      }
    }

    // Start marker (emerald)
    const sc = cellCenter(state.start.r, state.start.c, racer);
    ctx.save();
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(sc.x, sc.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#052e16';
    ctx.beginPath();
    ctx.moveTo(sc.x - rad * 0.28, sc.y - rad * 0.42);
    ctx.lineTo(sc.x + rad * 0.48, sc.y);
    ctx.lineTo(sc.x - rad * 0.28, sc.y + rad * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Goal marker (rose target)
    const gc = cellCenter(state.goal.r, state.goal.c, racer);
    ctx.save();
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(gc.x, gc.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.arc(gc.x, gc.y, rad * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function resetPathsOnly() {
    stopSimulation();
    el.raceSummary.classList.add('hidden');
    el.raceSummary.innerHTML = '';
    sim.racers.forEach((racer) => {
      racer.trace = null;
      racer.eventIdx = 0;
      racer.cellState.fill(0);
      racer.visitOrder.fill(0);
      racer.visitedLive = 0;
      racer.peakFrontier = 0;
      racer.pathReveal = 0;
      racer.finished = false;
      racer.found = false;
      racer.finishRank = 0;
      racer.openMap.clear();
      racer.openSeq = 0;
      racer.cellMetrics.fill(null);
      racer.lastVisited = null;
      racer.nodeStepCount = 0;
      racer.cardEl.classList.remove('racer-winner');
      racer.badgeEl.className = 'hidden';
      racer.badgeEl.textContent = '';
      racer.visitedEl.textContent = '0';
      racer.completedPaths = [];
      racer.stepsEl.textContent = '—';
      racer.costEl.textContent = '—';
      racer.statusEl.textContent = 'Listo';
      racer.statusEl.className = 'text-[10px] font-extrabold text-slate-300 truncate';
      if (racer.timeEl) racer.timeEl.textContent = '—';
      if (racer.queueEl) racer.queueEl.textContent = '0';
      if (racer.branchEl) racer.branchEl.textContent = '—';
      drawRacer(racer);
    });
    renderStepInspector();
  }

  function prepareTraces() {
    sim.finishCounter = 0;
    sim.racers.forEach((racer) => {
      racer.trace = ALGO.computeTrace(
        racer.algoId,
        state.grid,
        state.start,
        state.goal,
        state.allowDiagonals,
        state.geometry,
        { checkpoints: state.checkpoints, terrainCosts: state.terrainCosts }
      );
      racer.eventIdx = 0;
      racer.cellState.fill(0);
      racer.visitOrder.fill(0);
      racer.visitedLive = 0;
      racer.peakFrontier = 0;
      racer.pathReveal = 0;
      racer.completedPaths = [];
      racer.openMap.clear();
      racer.openSeq = 0;
      racer.cellMetrics.fill(null);
      racer.lastVisited = null;
      racer.nodeStepCount = 0;
      racer.finished = false;
      racer.found = false;
      racer.finishRank = 0;
      racer.cardEl.classList.remove('racer-winner');
      racer.badgeEl.className = 'hidden';
      racer.statusEl.textContent = 'Buscando';
      racer.statusEl.className = 'text-[10px] font-extrabold text-cyan-300 truncate';
      if (racer.timeEl) racer.timeEl.textContent = formatMs(racer.trace.computeMs);
      if (racer.queueEl) racer.queueEl.textContent = '0';
      if (racer.branchEl) racer.branchEl.textContent = '—';
    });
  }

  function advanceRacerSteps(racer, count) {
    if (!racer.trace || racer.finished) return false;
    const { trace } = racer;
    const cols = state.cols;
    let changed = false;

    for (let s = 0; s < count; s += 1) {
      if (racer.eventIdx < trace.events.length) {
        const ev = trace.events[racer.eventIdx++];
        if (ev.type === 'segment_start') {
          if (Array.isArray(ev.prevPath) && ev.prevPath.length > 0) {
            racer.completedPaths.push(ev.prevPath);
          }
          racer.cellState.fill(0);
          racer.visitOrder.fill(0);
          racer.openMap.clear();
          changed = true;
          continue;
        }
        const idx = ev.r * cols + ev.c;
        const isRev = ev.side === 'b';
        const openKey = `${ev.side || 'f'}:${idx}`;
        if (ev.type === 'frontier') {
          if (racer.cellState[idx] === 0) {
            racer.cellState[idx] = isRev ? 3 : 1;
          }
          racer.openMap.set(openKey, {
            k: idx,
            r: ev.r,
            c: ev.c,
            g: ev.g,
            h: ev.h,
            f: ev.f,
            p: ev.p,
            side: ev.side || 'f',
            seq: racer.openSeq++,
          });
          racer.cellMetrics[idx] = { g: ev.g, h: ev.h, f: ev.f, p: ev.p, side: ev.side || 'f', state: 'frontier' };
          if (racer.lastVisited) racer.lastVisited.addedCount += 1;
        } else {
          racer.cellState[idx] = isRev ? 4 : 2;
          racer.visitedLive += 1;
          racer.visitOrder[idx] = racer.visitedLive;
          racer.openMap.delete(openKey);
          racer.nodeStepCount += 1;
          racer.cellMetrics[idx] = { g: ev.g, h: ev.h, f: ev.f, p: ev.p, side: ev.side || 'f', state: 'visited', stepNum: racer.nodeStepCount };
          racer.lastVisited = {
            r: ev.r,
            c: ev.c,
            g: ev.g,
            h: ev.h,
            f: ev.f,
            p: ev.p,
            side: ev.side || 'f',
            addedCount: 0,
            stepNum: racer.nodeStepCount,
          };
          if (typeof ev.q === 'number' && ev.q > racer.peakFrontier) {
            racer.peakFrontier = ev.q;
            if (racer.queueEl) racer.queueEl.textContent = String(racer.peakFrontier);
          }
        }
        changed = true;
      } else if (trace.found && racer.pathReveal < trace.path.length) {
        racer.pathReveal = Math.min(trace.path.length, racer.pathReveal + Math.max(1, count * 0.4));
        changed = true;
        break;
      } else {
        racer.finished = true;
        racer.found = trace.found;
        racer.visitedEl.textContent = String(trace.visitedCount);
        if (racer.timeEl) racer.timeEl.textContent = formatMs(trace.computeMs);
        if (racer.queueEl) racer.queueEl.textContent = String(trace.maxFrontier || 0);
        if (racer.branchEl) {
          racer.branchEl.textContent = trace.effectiveBranching != null
            ? `b* ${trace.effectiveBranching.toFixed(2)}`
            : `b ${(trace.branchingFactor || 0).toFixed(2)}`;
        }
        if (trace.found) {
          sim.finishCounter += 1;
          racer.finishRank = sim.finishCounter;
          racer.stepsEl.textContent = String(trace.pathLength);
          racer.costEl.textContent = String(trace.pathCost);
          racer.statusEl.textContent = 'Encontrado';
          racer.statusEl.className = 'text-[10px] font-extrabold text-yellow-300 truncate';
          racer.badgeEl.textContent = state.mode === 'race' ? `#${racer.finishRank} en llegar` : 'Camino óptimo';
          racer.badgeEl.className = racer.finishRank === 1
            ? 'text-[10px] font-black px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-200 border border-yellow-400/55'
            : 'text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-600/70';
          if (racer.finishRank === 1) {
            racer.cardEl.classList.add('racer-winner');
            AUDIO.found();
          }
        } else {
          racer.stepsEl.textContent = '—';
          racer.costEl.textContent = '∞';
          racer.statusEl.textContent = 'Sin ruta';
          racer.statusEl.className = 'text-[10px] font-extrabold text-rose-300 truncate';
          racer.badgeEl.textContent = 'Bloqueado';
          racer.badgeEl.className = 'text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/45';
          if (sim.finishCounter === 0) AUDIO.noPath();
        }
        changed = true;
        break;
      }
    }

    racer.visitedEl.textContent = String(racer.visitedLive);
    if (changed) drawRacer(racer);
    return !racer.finished;
  }

  function drawQueueMemoryChart() {
    const canvas = document.getElementById('stats-queue-chart');
    if (!canvas || !sim.racers.length) return;
    const cssW = Math.max(240, Math.round(canvas.clientWidth || 460));
    const cssH = 170;
    const scale = getEffectiveCanvasScale(cssW, cssH);
    canvas.width = Math.round(cssW * scale);
    canvas.height = Math.round(cssH * scale);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 42;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const plotW = Math.max(40, cssW - padL - padR);
    const plotH = Math.max(40, cssH - padT - padB);

    const maxPeak = Math.max(
      1,
      sim.racers.reduce((acc, r) => Math.max(acc, (r.trace && r.trace.maxFrontier) || 0), 0)
    );

    // Grid lines
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 1;
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const ticks = 4;
    for (let t = 0; t <= ticks; t += 1) {
      const ratio = t / ticks;
      const y = padT + plotH * (1 - ratio);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(String(Math.round(maxPeak * ratio)), padL - 6, y);
    }

    // X-axis caption
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('0%', padL, padT + plotH + 7);
    ctx.textAlign = 'center';
    ctx.fillText('Progreso de búsqueda', padL + plotW / 2, padT + plotH + 7);
    ctx.textAlign = 'right';
    ctx.fillText('100%', padL + plotW, padT + plotH + 7);

    const isSingle = sim.racers.length === 1;
    sim.racers.forEach((r) => {
      if (!r.trace || !Array.isArray(r.trace.frontierSamples) || r.trace.frontierSamples.length < 2) return;
      const meta = ALGO.ALGO_META[r.algoId];
      const series = r.trace.frontierSamples;
      const len = series.length;

      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < len; i += 1) {
        const x = padL + (i / (len - 1)) * plotW;
        const y = padT + plotH * (1 - Math.min(1, series[i] / maxPeak));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isSingle) {
        ctx.lineTo(padL + plotW, padT + plotH);
        ctx.lineTo(padL, padT + plotH);
        ctx.closePath();
        ctx.fillStyle = meta.visitedColor;
        ctx.fill();
      }
      ctx.restore();
    });

    // Peak label badge
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`Pico máx.: ${maxPeak} nodos`, padL + plotW, 4);
  }

  function renderRaceSummary() {
    if (!sim.racers.length || sim.racers.some((r) => !r.trace)) {
      el.raceSummary.classList.add('hidden');
      return;
    }
    const isRace = state.mode === 'race' && sim.racers.length >= 2;
    const sorted = sim.racers.slice().sort((a, b) => {
      if (a.found && !b.found) return -1;
      if (!a.found && b.found) return 1;
      return (a.finishRank || 99) - (b.finishRank || 99);
    });
    const bestCost = sorted.reduce((acc, r) => (r.found && r.trace.pathCost < acc ? r.trace.pathCost : acc), Infinity);
    const fewestVisited = sorted.reduce((acc, r) => (r.trace && r.trace.visitedCount < acc ? r.trace.visitedCount : acc), Infinity);
    const fastestMs = sorted.reduce((acc, r) => (r.trace && Number.isFinite(r.trace.computeMs) && r.trace.computeMs < acc ? r.trace.computeMs : acc), Infinity);
    const lowestQueue = sorted.reduce((acc, r) => (r.trace && (r.trace.maxFrontier || 0) < acc ? (r.trace.maxFrontier || 0) : acc), Infinity);
    const maxQueueOverall = Math.max(1, sorted.reduce((acc, r) => Math.max(acc, (r.trace && r.trace.maxFrontier) || 0), 0));
    const maxBStarOverall = Math.max(1.05, sorted.reduce((acc, r) => Math.max(acc, (r.trace && r.trace.effectiveBranching) || (r.trace && r.trace.branchingFactor) || 1), 1));

    const cpLabel = state.checkpoints.length ? ` · ${state.checkpoints.length} ${state.checkpoints.length === 1 ? 'checkpoint' : 'checkpoints'}` : '';
    const geomLabel = (state.geometry === 'hex'
      ? 'Malla Hexagonal (6 vecinos)'
      : `Cuadrícula ${state.cols} × ${state.rows}${state.allowDiagonals ? ' · 8 direcciones' : ' · 4 direcciones'}`) + cpLabel;

    const rowsHtml = sorted.map((r) => {
      const m = ALGO.ALGO_META[r.algoId];
      const tr = r.trace;
      const kbEst = Math.max(0.1, Math.round(((tr.maxFrontier || 0) * 64) / 1024 * 10) / 10);
      const costTag = isRace && r.found && tr.pathCost === bestCost
        ? '<span class="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">Óptimo</span>'
        : '';
      const effTag = isRace && tr.visitedCount === fewestVisited
        ? '<span class="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">Menos nodos</span>'
        : '';
      const fastTag = isRace && tr.computeMs === fastestMs
        ? '<span class="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/40">Más rápido</span>'
        : '';
      const memTag = isRace && (tr.maxFrontier || 0) === lowestQueue
        ? '<span class="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/40">Menor memoria</span>'
        : '';
      return `
        <tr class="border-t border-slate-800/80 text-xs">
          ${isRace ? `<td class="py-2 pr-2 font-black ${r.finishRank === 1 ? 'text-yellow-300' : 'text-slate-400'} tabular-nums">${r.found ? `#${r.finishRank}` : '—'}</td>` : ''}
          <td class="py-2 pr-3 font-bold text-white whitespace-nowrap">
            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.name)}</span>
          </td>
          <td class="py-2 pr-3 text-cyan-200 font-bold tabular-nums whitespace-nowrap">${tr.visitedCount}${effTag}</td>
          <td class="py-2 pr-3 text-yellow-200 font-bold tabular-nums">${r.found ? tr.pathLength : '—'}</td>
          <td class="py-2 pr-3 text-amber-200 font-bold tabular-nums whitespace-nowrap">${r.found ? tr.pathCost : '∞'}${costTag}</td>
          <td class="py-2 pr-3 text-emerald-200 font-bold tabular-nums whitespace-nowrap">${escapeHtml(formatMs(tr.computeMs))}${fastTag}</td>
          <td class="py-2 pr-3 text-sky-200 font-bold tabular-nums whitespace-nowrap">${tr.maxFrontier || 0} <span class="text-[10px] text-slate-400 font-semibold">(~${kbEst} KB)</span>${memTag}</td>
          <td class="py-2 pr-3 text-indigo-200 font-bold tabular-nums whitespace-nowrap">${escapeHtml(formatBranching(tr.branchingFactor, tr.effectiveBranching))}</td>
          <td class="py-2 text-slate-200 font-bold tabular-nums whitespace-nowrap">${r.found ? `${(tr.efficiencyPct || 0).toFixed(1)}%` : '—'}</td>
        </tr>
      `;
    }).join('');

    const barsHtml = sorted.map((r) => {
      const m = ALGO.ALGO_META[r.algoId];
      const tr = r.trace;
      const qPct = Math.max(4, Math.round(((tr.maxFrontier || 0) / maxQueueOverall) * 100));
      const bVal = tr.effectiveBranching != null ? tr.effectiveBranching : (tr.branchingFactor || 0);
      const bPct = Math.max(6, Math.round((bVal / maxBStarOverall) * 100));
      return `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-bold text-slate-200 inline-flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.short)}
            </span>
            <span class="text-[10px] text-slate-400 tabular-nums">Cola: <strong class="text-sky-200">${tr.maxFrontier || 0}</strong> · ${tr.effectiveBranching != null ? `b* <strong class="text-indigo-200">${tr.effectiveBranching.toFixed(2)}</strong>` : `b <strong class="text-indigo-200">${(tr.branchingFactor || 0).toFixed(2)}</strong>`}</span>
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <div class="pf-stat-bar-track" title="Memoria pico en cola"><div class="pf-stat-bar-fill" style="width:${qPct}%; background:${m.color};"></div></div>
            <div class="pf-stat-bar-track" title="Factor de ramificación"><div class="pf-stat-bar-fill" style="width:${bPct}%; background:${m.color}; opacity:0.65;"></div></div>
          </div>
        </div>
      `;
    }).join('');

    const legendHtml = sorted.map((r) => {
      const m = ALGO.ALGO_META[r.algoId];
      return `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-slate-300"><span class="w-2.5 h-1 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.short)}</span>`;
    }).join('');

    let insightText = '';
    if (isRace) {
      const bestMem = sorted.find((r) => (r.trace.maxFrontier || 0) === lowestQueue);
      const bestFast = sorted.find((r) => r.trace.computeMs === fastestMs);
      const bestEff = sorted.find((r) => r.trace.visitedCount === fewestVisited);
      const parts = [];
      if (bestEff) parts.push(`<strong>${escapeHtml(ALGO.ALGO_META[bestEff.algoId].short)}</strong> exploró menos nodos (${bestEff.trace.visitedCount})`);
      if (bestMem) parts.push(`<strong>${escapeHtml(ALGO.ALGO_META[bestMem.algoId].short)}</strong> usó menos memoria pico (${bestMem.trace.maxFrontier || 0} en cola)`);
      if (bestFast) parts.push(`<strong>${escapeHtml(ALGO.ALGO_META[bestFast.algoId].short)}</strong> fue el más rápido (${escapeHtml(formatMs(bestFast.trace.computeMs))})`);
      insightText = parts.join(' · ') + '.';
    } else {
      const r = sorted[0];
      const tr = r.trace;
      insightText = r.found
        ? `<strong>${escapeHtml(ALGO.ALGO_META[r.algoId].name)}</strong> completó la ruta con una eficiencia de <strong>${(tr.efficiencyPct || 0).toFixed(1)}%</strong> (pasos/visitados), pico de cola de <strong>${tr.maxFrontier || 0}</strong> nodos y ramificación efectiva <strong>${tr.effectiveBranching != null ? tr.effectiveBranching.toFixed(2) : '—'}</strong>.`
        : `<strong>${escapeHtml(ALGO.ALGO_META[r.algoId].name)}</strong> no encontró ruta disponible tras explorar <strong>${tr.visitedCount}</strong> nodos y llegar a <strong>${tr.maxFrontier || 0}</strong> en cola.`;
    }

    el.raceSummary.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-black text-white flex items-center gap-2">
          <svg class="w-4 h-4 text-yellow-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
          <span>${isRace ? 'Resultados y Estadísticas Avanzadas' : 'Estadísticas Avanzadas del Recorrido'}</span>
        </h3>
        <span class="text-[11px] font-semibold text-slate-400">${escapeHtml(geomLabel)}</span>
      </div>
      <div class="overflow-x-auto custom-scroll">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              ${isRace ? '<th class="pb-2 pr-2">#</th>' : ''}
              <th class="pb-2 pr-3">Algoritmo</th>
              <th class="pb-2 pr-3">Visitados</th>
              <th class="pb-2 pr-3">Pasos</th>
              <th class="pb-2 pr-3">Costo</th>
              <th class="pb-2 pr-3">Tiempo real</th>
              <th class="pb-2 pr-3">Memoria cola</th>
              <th class="pb-2 pr-3">Ramif. (b / b*)</th>
              <th class="pb-2">Eficiencia</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-[11px] font-black uppercase tracking-wider text-sky-300">Curva de memoria de cola</p>
            <div class="flex flex-wrap items-center gap-2.5">${legendHtml}</div>
          </div>
          <canvas id="stats-queue-chart" class="pf-stats-chart-canvas"></canvas>
        </div>
        <div class="space-y-2.5 flex flex-col justify-between">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[11px] font-black uppercase tracking-wider text-indigo-300">Memoria pico vs Ramificación</p>
              <span class="text-[10px] text-slate-500 font-semibold">Izq: cola · Der: b*</span>
            </div>
            <div class="space-y-2">${barsHtml}</div>
          </div>
          <div class="pf-insight-box">${insightText}</div>
        </div>
      </div>
    `;
    el.raceSummary.classList.remove('hidden');
    drawQueueMemoryChart();
  }

  function tickLoop(now) {
    if (!sim.running || sim.paused) return;
    const cfg = SPEED_CONFIG[state.speed] || SPEED_CONFIG.normal;
    if (cfg.intervalMs > 0 && now - sim.lastFrameAt < cfg.intervalMs) {
      sim.rafId = requestAnimationFrame(tickLoop);
      return;
    }
    sim.lastFrameAt = now;

    const scaleFactor = state.speed === 'slow' ? 1 : Math.max(1, Math.round((state.rows * state.cols) / 800));
    const stepsPerFrame = cfg.stepsPerFrame * scaleFactor;
    let anyActive = false;
    let maxRatio = 0;
    sim.racers.forEach((racer) => {
      const stillGoing = advanceRacerSteps(racer, stepsPerFrame);
      if (stillGoing) anyActive = true;
      if (racer.trace && racer.trace.events.length) {
        const ratio = racer.eventIdx / racer.trace.events.length;
        if (ratio > maxRatio) maxRatio = ratio;
      }
    });

      if (anyActive) {
      AUDIO.step(maxRatio);
      sim.rafId = requestAnimationFrame(tickLoop);
    } else {
      sim.running = false;
      sim.paused = false;
      sim.rafId = null;
      updateRunButtonUI();
      renderRaceSummary();
      renderStepInspector();
    }
  }

  function toggleRunPause() {
    AUDIO.unlock();
    if (!sim.running) {
      resetPathsOnly();
      prepareTraces();
      sim.running = true;
      sim.paused = false;
      sim.lastFrameAt = 0;
      updateRunButtonUI();
      sim.rafId = requestAnimationFrame(tickLoop);
    } else if (!sim.paused) {
      sim.paused = true;
      if (sim.rafId != null) {
        cancelAnimationFrame(sim.rafId);
        sim.rafId = null;
      }
      updateRunButtonUI();
    } else {
      sim.paused = false;
      updateRunButtonUI();
      sim.rafId = requestAnimationFrame(tickLoop);
    }
  }

  function fmtVal(v) {
    if (v == null || !Number.isFinite(v)) return '—';
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
  }

  function formatCoord(r, c) {
    return `(${r}, ${c})`;
  }

  function cellTerrainInfo(r, c) {
    const v = state.grid[r] ? state.grid[r][c] : 0;
    if (v === 1) return 'Muro';
    if (v === 2) return `Lodo (×${state.terrainCosts[2] || 5})`;
    if (v === 3) return `Arena (×${state.terrainCosts[3] || 3})`;
    if (v === 4) return `Pantano (×${state.terrainCosts[4] || 10})`;
    return 'Libre (×1)';
  }

  function getOrderedOpenItems(racer) {
    const meta = ALGO.ALGO_META[racer.algoId];
    const items = Array.from(racer.openMap.values());
    if (meta.structKind === 'queue' || meta.structKind === 'bi_queue') {
      items.sort((a, b) => a.seq - b.seq);
    } else if (meta.structKind === 'stack') {
      items.sort((a, b) => b.seq - a.seq);
    } else {
      items.sort((a, b) => {
        const fa = a.f == null ? Infinity : a.f;
        const fb = b.f == null ? Infinity : b.f;
        if (fa !== fb) return fa - fb;
        const ha = a.h == null ? Infinity : a.h;
        const hb = b.h == null ? Infinity : b.h;
        if (ha !== hb) return ha - hb;
        return a.seq - b.seq;
      });
    }
    return items;
  }

  function buildHoverCardHtml(racer) {
    if (!hoveredCellInfo || hoveredCellInfo.algoId !== racer.algoId) {
      return '<p class="text-xs text-slate-400 leading-relaxed">Pasa el cursor sobre cualquier casilla del tablero de <strong class="text-slate-200">' + escapeHtml(ALGO.ALGO_META[racer.algoId].short) + '</strong> para inspeccionar su estado, costo de terreno, nodo padre y valores <strong>f / g / h</strong>.</p>';
    }
    const { r, c } = hoveredCellInfo;
    const cols = state.cols;
    const idx = r * cols + c;
    const cm = racer.cellMetrics[idx];
    const terrain = cellTerrainInfo(r, c);
    const onPath = Boolean(racer.trace && racer.trace.found && racer.trace.path.some((pt) => pt.r === r && pt.c === c));
    let stateLabel = state.grid[r][c] === 1 ? 'Muro' : 'Sin explorar';
    if (r === state.start.r && c === state.start.c) stateLabel = 'Inicio';
    else if (r === state.goal.r && c === state.goal.c) stateLabel = 'Meta';
    else if (findCheckpointAt(r, c) !== -1) stateLabel = `Checkpoint #${findCheckpointAt(r, c) + 1}`;
    else if (onPath) stateLabel = 'Camino óptimo';
    else if (cm && cm.state === 'visited') stateLabel = `Visitado (paso ${cm.stepNum || '—'})`;
    else if (cm && cm.state === 'frontier') stateLabel = 'En frontera (pendiente)';

    const parentTxt = cm && cm.p != null && cm.p >= 0
      ? formatCoord(Math.floor(cm.p / cols), cm.p % cols)
      : 'Ninguno';
    return `
      <div class="space-y-1.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="font-black text-amber-200 tabular-nums">Casilla ${formatCoord(r, c)}</span>
          <span class="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">${escapeHtml(stateLabel)}</span>
        </div>
        <p class="text-[11px] text-slate-400">Terreno: <strong class="text-slate-200">${escapeHtml(terrain)}</strong> · Padre: <strong class="text-slate-200 tabular-nums">${escapeHtml(parentTxt)}</strong></p>
        <div class="flex items-center gap-1.5 pt-0.5 text-[11px] font-bold tabular-nums">
          <span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-violet-200">f=${cm ? fmtVal(cm.f) : '—'}</span>
          <span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-200">g=${cm ? fmtVal(cm.g) : '—'}</span>
          <span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-amber-200">h=${cm ? fmtVal(cm.h) : '—'}</span>
        </div>
      </div>
    `;
  }

  function updateInspectorHoverCard() {
    if (!inspectorOpen || !el.stepInspector) return;
    const card = document.getElementById('insp-hover-card');
    if (!card || !sim.racers.length) return;
    const racer = sim.racers.find((r) => r.algoId === inspectorAlgoId) || sim.racers[0];
    card.innerHTML = buildHoverCardHtml(racer);
  }

  function buildStepExplanation(racer, lv) {
    const meta = ALGO.ALGO_META[racer.algoId];
    if (!lv) {
      return `Pulsa <strong>Expandir 1 nodo</strong> para ver cómo <strong>${escapeHtml(meta.name)}</strong> elige la primera casilla desde su ${escapeHtml(meta.structName)}.`;
    }
    const coord = formatCoord(lv.r, lv.c);
    const sideNote = meta.bidirectional ? (lv.side === 'b' ? ' (onda inversa desde Meta)' : ' (onda desde Inicio)') : '';
    const added = lv.addedCount || 0;
    const addedTxt = added === 0 ? 'sin añadir nuevos vecinos' : `añadiendo <strong>${added}</strong> ${added === 1 ? 'vecino' : 'vecinos'} a la frontera`;
    if (racer.algoId === 'astar' || racer.algoId === 'bi_astar') {
      return `Se eligió ${coord}${sideNote} porque tenía el menor <strong>f=${fmtVal(lv.f)}</strong> (costo real <strong>g=${fmtVal(lv.g)}</strong> + estimación <strong>h=${fmtVal(lv.h)}</strong>), ${addedTxt}.`;
    }
    if (racer.algoId === 'dijkstra') {
      return `Dijkstra eligió ${coord} por tener el menor costo acumulado <strong>g=${fmtVal(lv.g)}</strong> (ignora la heurística, h=0), ${addedTxt}.`;
    }
    if (racer.algoId === 'greedy') {
      return `Greedy eligió ${coord} únicamente por parecer más cerca de la Meta (<strong>h=${fmtVal(lv.h)}</strong>), sin considerar lo ya recorrido (g=${fmtVal(lv.g)}), ${addedTxt}.`;
    }
    if (racer.algoId === 'dfs') {
      return `DFS sacó ${coord} de la cima de la <strong>Pila LIFO</strong> (profundidad <strong>${fmtVal(lv.g)}</strong>), avanzando al fondo antes de retroceder, ${addedTxt}.`;
    }
    return `BFS sacó ${coord}${sideNote} del frente de la <strong>Cola FIFO</strong> (profundidad <strong>${fmtVal(lv.g)}</strong>), explorando por capas, ${addedTxt}.`;
  }

  function renderStepInspector() {
    if (!el.stepInspector) return;
    if (!inspectorOpen || !sim.racers.length) {
      el.stepInspector.classList.add('hidden');
      if (el.btnInspector) {
        el.btnInspector.classList.remove('pf-inspector-btn-active');
        el.btnInspector.setAttribute('aria-pressed', 'false');
      }
      return;
    }

    if (el.btnInspector) {
      el.btnInspector.classList.add('pf-inspector-btn-active');
      el.btnInspector.setAttribute('aria-pressed', 'true');
    }

    if (!inspectorAlgoId || !sim.racers.some((r) => r.algoId === inspectorAlgoId)) {
      inspectorAlgoId = sim.racers[0].algoId;
    }
    const racer = sim.racers.find((r) => r.algoId === inspectorAlgoId) || sim.racers[0];
    const meta = ALGO.ALGO_META[racer.algoId];
    const lv = racer.lastVisited;
    const cols = state.cols;
    const orderedOpen = getOrderedOpenItems(racer);
    const previewOpen = orderedOpen.slice(0, 8);

    const tabsHtml = sim.racers.length > 1
      ? `<div class="flex flex-wrap items-center gap-1.5">${sim.racers.map((r) => {
          const m = ALGO.ALGO_META[r.algoId];
          const active = r.algoId === racer.algoId;
          return `<button type="button" data-insp-algo="${r.algoId}" class="pf-insp-tab${active ? ' is-active' : ''}"><span class="w-2 h-2 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.short)}</button>`;
        }).join('')}</div>`
      : '';

    const parentTxt = lv && lv.p != null && lv.p >= 0
      ? formatCoord(Math.floor(lv.p / cols), lv.p % cols)
      : 'Ninguno';

    const queueRowsHtml = previewOpen.length
      ? previewOpen.map((it, i) => {
          const isNext = i === 0;
          const sideTag = meta.bidirectional ? `<span class="text-[9px] font-black px-1 rounded ${it.side === 'b' ? 'bg-rose-500/20 text-rose-200' : 'bg-cyan-500/20 text-cyan-200'}">${it.side === 'b' ? '←' : '→'}</span>` : '';
          return `
            <div class="pf-queue-row${isNext ? ' pf-queue-row-next' : ''}">
              <span class="inline-flex items-center gap-1.5 tabular-nums">
                <span class="text-[10px] font-black ${isNext ? 'text-violet-200' : 'text-slate-500'}">#${i + 1}</span>
                <span>${formatCoord(it.r, it.c)}</span>
                ${sideTag}
                ${isNext ? '<span class="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-violet-500/30 border border-violet-300/50 text-violet-100">PRÓXIMO</span>' : ''}
              </span>
              <span class="text-[10px] tabular-nums text-slate-300">f=${fmtVal(it.f)} · g=${fmtVal(it.g)} · h=${fmtVal(it.h)}</span>
            </div>
          `;
        }).join('')
      : `<p class="text-[11px] text-slate-500 italic py-2">${racer.finished ? 'Estructura vacía: la búsqueda terminó.' : 'Estructura vacía: pulsa "Expandir 1 nodo" para iniciar.'}</p>`;

    el.stepInspector.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
        <div class="flex flex-wrap items-center gap-2.5">
          <h3 class="text-sm font-black text-white flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full" style="background:${meta.color}; box-shadow:0 0 8px ${meta.color};"></span>
            <span>Inspector Paso a Paso</span>
          </h3>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/40 text-violet-200 tabular-nums">Paso ${racer.nodeStepCount}</span>
          ${tabsHtml}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button id="btn-insp-prev" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition disabled:opacity-40" ${racer.nodeStepCount <= 0 ? 'disabled' : ''}>Paso atrás</button>
          <button id="btn-insp-next" type="button" class="px-2.5 py-1.5 rounded-lg bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/55 text-xs font-extrabold text-violet-100 transition">Expandir 1 nodo</button>
          <button id="btn-insp-labels" type="button" class="px-2.5 py-1.5 rounded-lg border text-xs font-bold transition ${inspectorShowF ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100' : 'bg-slate-900 border-slate-700 text-slate-400'}">Valores f</button>
          <button id="btn-insp-close" type="button" class="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition" aria-label="Cerrar inspector">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div class="p-3 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[11px] font-black uppercase tracking-wider text-violet-300">Nodo actual</p>
            <span class="text-[10px] font-bold text-slate-400">${escapeHtml(meta.formula)}</span>
          </div>
          <div class="pf-eq-box">
            <span class="pf-eq-pill border-violet-400/40"><span class="text-[9px] text-slate-400 font-bold">f(n)</span><strong class="text-sm text-violet-200 tabular-nums">${lv ? fmtVal(lv.f) : '—'}</strong></span>
            <span class="text-slate-500 font-black text-xs">=</span>
            <span class="pf-eq-pill border-cyan-400/35"><span class="text-[9px] text-slate-400 font-bold">g(n)</span><strong class="text-sm text-cyan-200 tabular-nums">${lv ? fmtVal(lv.g) : '—'}</strong></span>
            <span class="text-slate-500 font-black text-xs">+</span>
            <span class="pf-eq-pill border-amber-400/35"><span class="text-[9px] text-slate-400 font-bold">h(n)</span><strong class="text-sm text-amber-200 tabular-nums">${lv ? fmtVal(lv.h) : '—'}</strong></span>
          </div>
          <p class="text-[11px] text-slate-400">Coord.: <strong class="text-white tabular-nums">${lv ? formatCoord(lv.r, lv.c) : '—'}</strong> · Padre: <strong class="text-slate-200 tabular-nums">${escapeHtml(parentTxt)}</strong></p>
          <p class="text-[11px] text-slate-300 leading-relaxed">${buildStepExplanation(racer, lv)}</p>
        </div>

        <div class="p-3 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[11px] font-black uppercase tracking-wider text-cyan-300">${escapeHtml(meta.structName)}</p>
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-800 text-cyan-200 tabular-nums">${orderedOpen.length} en espera</span>
          </div>
          <div class="pf-queue-list custom-scroll">${queueRowsHtml}</div>
          ${orderedOpen.length > previewOpen.length ? `<p class="text-[10px] text-slate-500 text-right">+${orderedOpen.length - previewOpen.length} nodos más en espera</p>` : ''}
        </div>

        <div class="p-3 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-2">
          <p class="text-[11px] font-black uppercase tracking-wider text-amber-300">Inspección de casilla</p>
          <div id="insp-hover-card">${buildHoverCardHtml(racer)}</div>
        </div>
      </div>
    `;
    el.stepInspector.classList.remove('hidden');
  }

  function advanceRacerToNextNode(racer) {
    if (!racer.trace || racer.finished) return false;
    const { trace } = racer;
    if (racer.eventIdx >= trace.events.length) {
      return advanceRacerSteps(racer, 1);
    }
    let sawVisit = false;
    while (racer.eventIdx < trace.events.length) {
      const nextEv = trace.events[racer.eventIdx];
      if (sawVisit && nextEv.type === 'visit') break;
      if (nextEv.type === 'visit') sawVisit = true;
      advanceRacerSteps(racer, 1);
      if (racer.finished) break;
    }
    return !racer.finished;
  }

  function stepNodeForward() {
    AUDIO.unlock();
    if (!sim.running) {
      resetPathsOnly();
      prepareTraces();
      sim.running = true;
      sim.paused = true;
      updateRunButtonUI();
    } else if (!sim.paused) {
      sim.paused = true;
      if (sim.rafId != null) {
        cancelAnimationFrame(sim.rafId);
        sim.rafId = null;
      }
      updateRunButtonUI();
    }
    let anyActive = false;
    sim.racers.forEach((racer) => {
      if (advanceRacerToNextNode(racer)) anyActive = true;
    });
    AUDIO.step(0.5);
    if (!anyActive) {
      sim.running = false;
      sim.paused = false;
      updateRunButtonUI();
      renderRaceSummary();
    }
    renderStepInspector();
  }

  function replayRacerToNodeStep(racer, targetSteps) {
    const savedTrace = racer.trace;
    racer.eventIdx = 0;
    racer.cellState.fill(0);
    racer.visitOrder.fill(0);
    racer.visitedLive = 0;
    racer.peakFrontier = 0;
    racer.pathReveal = 0;
    racer.completedPaths = [];
    racer.openMap.clear();
    racer.openSeq = 0;
    racer.cellMetrics.fill(null);
    racer.lastVisited = null;
    racer.nodeStepCount = 0;
    racer.finished = false;
    racer.found = false;
    racer.finishRank = 0;
    racer.cardEl.classList.remove('racer-winner');
    racer.badgeEl.className = 'hidden';
    racer.visitedEl.textContent = '0';
    racer.stepsEl.textContent = '—';
    racer.costEl.textContent = '—';
    racer.statusEl.textContent = targetSteps > 0 ? 'Buscando' : 'Listo';
    racer.statusEl.className = targetSteps > 0
      ? 'text-[10px] font-extrabold text-cyan-300 truncate'
      : 'text-[10px] font-extrabold text-slate-300 truncate';
    if (racer.timeEl) racer.timeEl.textContent = savedTrace ? formatMs(savedTrace.computeMs) : '—';
    if (racer.queueEl) racer.queueEl.textContent = '0';
    if (racer.branchEl) racer.branchEl.textContent = '—';
    racer.trace = savedTrace;

    for (let s = 0; s < targetSteps && !racer.finished; s += 1) {
      advanceRacerToNextNode(racer);
    }
    drawRacer(racer);
  }

  function stepNodeBackward() {
    if (!sim.racers.length || sim.racers.every((r) => !r.trace)) return;
    if (sim.rafId != null) {
      cancelAnimationFrame(sim.rafId);
      sim.rafId = null;
    }
    sim.running = true;
    sim.paused = true;
    el.raceSummary.classList.add('hidden');
    sim.racers.forEach((racer) => {
      if (!racer.trace) return;
      const target = Math.max(0, racer.nodeStepCount - 1);
      replayRacerToNodeStep(racer, target);
    });
    updateRunButtonUI();
    AUDIO.click();
    renderStepInspector();
  }

  function stepOnce() {
    stepNodeForward();
  }

  function toggleInspector() {
    inspectorOpen = !inspectorOpen;
    if (inspectorOpen && (!inspectorAlgoId || !sim.racers.some((r) => r.algoId === inspectorAlgoId))) {
      inspectorAlgoId = sim.racers.length ? sim.racers[0].algoId : null;
    }
    sim.racers.forEach((r) => drawRacer(r));
    renderStepInspector();
    AUDIO.click();
  }

  function pointerToCell(canvas, clientX, clientY, racer) {
    const rect = canvas.getBoundingClientRect();
    if (state.geometry === 'hex' && racer && racer.hex) {
      const m = racer.hex;
      const px = ((clientX - rect.left) / rect.width) * m.cssW;
      const py = ((clientY - rect.top) / rect.height) * m.cssH;
      const approxR = Math.round((py - m.pad - m.R) / (m.R * 1.5));
      const approxC = Math.round((px - m.pad - m.hexW * 0.5) / m.hexW);
      let best = null;
      let bestD2 = (m.R * 1.1) * (m.R * 1.1);
      for (let r = Math.max(0, approxR - 2); r <= Math.min(state.rows - 1, approxR + 2); r += 1) {
        for (let c = Math.max(0, approxC - 2); c <= Math.min(state.cols - 1, approxC + 2); c += 1) {
          const ctr = hexCenter(r, c, m);
          const dx = px - ctr.x;
          const dy = py - ctr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = { r, c };
          }
        }
      }
      return best;
    }

    const c = Math.floor(((clientX - rect.left) / rect.width) * state.cols);
    const r = Math.floor(((clientY - rect.top) / rect.height) * state.rows);
    if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return null;
    return { r, c };
  }

  function findCheckpointAt(r, c) {
    if (!Array.isArray(state.checkpoints)) return -1;
    return state.checkpoints.findIndex((cp) => cp.r === r && cp.c === c);
  }

  function handleCellInteraction(cell) {
    if (!cell || !sim.activePointer) return;
    const ap = sim.activePointer;
    const cellKey = `${cell.r},${cell.c}`;
    if (ap.lastKey === cellKey) return;
    ap.lastKey = cellKey;

    if (ap.mode === 'start') {
      if (cell.r === state.goal.r && cell.c === state.goal.c) return;
      if (state.grid[cell.r][cell.c] === 1 || findCheckpointAt(cell.r, cell.c) !== -1) return;
      state.start = { r: cell.r, c: cell.c };
      resetPathsOnly();
      saveState(true);
      return;
    }

    if (ap.mode === 'goal') {
      if (cell.r === state.start.r && cell.c === state.start.c) return;
      if (state.grid[cell.r][cell.c] === 1 || findCheckpointAt(cell.r, cell.c) !== -1) return;
      state.goal = { r: cell.r, c: cell.c };
      resetPathsOnly();
      saveState(true);
      return;
    }

    if (ap.mode === 'checkpoint') {
      if (cell.r === state.start.r && cell.c === state.start.c) return;
      if (cell.r === state.goal.r && cell.c === state.goal.c) return;
      if (state.grid[cell.r][cell.c] === 1) return;
      const hitOther = findCheckpointAt(cell.r, cell.c);
      if (hitOther !== -1 && hitOther !== ap.cpIndex) return;
      if (state.checkpoints[ap.cpIndex]) {
        state.checkpoints[ap.cpIndex] = { r: cell.r, c: cell.c };
        resetPathsOnly();
        saveState(true);
      }
      return;
    }

    if ((cell.r === state.start.r && cell.c === state.start.c) || (cell.r === state.goal.r && cell.c === state.goal.c)) {
      return;
    }
    const hitCp = findCheckpointAt(cell.r, cell.c);
    if (ap.drawVal === 0 && hitCp !== -1) {
      state.checkpoints.splice(hitCp, 1);
      syncControlsUI();
      resetPathsOnly();
      saveState(true);
      return;
    }
    if (ap.drawVal === 1 && hitCp !== -1) return;
    if (state.grid[cell.r][cell.c] === ap.drawVal) return;
    state.grid[cell.r][cell.c] = ap.drawVal;
    AUDIO.wall();
    resetPathsOnly();
    saveState(true);
  }

  function bindCanvasPointerEvents() {
    sim.racers.forEach((racer) => {
      const cv = racer.canvas;
      cv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        AUDIO.unlock();
        const cell = pointerToCell(cv, e.clientX, e.clientY, racer);
        if (!cell) return;
        pushGridHistory();
        const cpIdx = findCheckpointAt(cell.r, cell.c);
        if (cell.r === state.start.r && cell.c === state.start.c) {
          sim.activePointer = { mode: 'start', drawVal: 0, lastKey: null };
        } else if (cell.r === state.goal.r && cell.c === state.goal.c) {
          sim.activePointer = { mode: 'goal', drawVal: 0, lastKey: null };
        } else if (state.tool === 'checkpoint') {
          if (cpIdx !== -1) {
            state.checkpoints.splice(cpIdx, 1);
            syncControlsUI();
            resetPathsOnly();
            saveState(true);
            AUDIO.click();
            return;
          }
          if (state.grid[cell.r][cell.c] === 1) {
            showToast('No puedes colocar un checkpoint sobre un muro.');
            return;
          }
          if (state.checkpoints.length >= (ALGO.MAX_CHECKPOINTS || 6)) {
            showToast('Máximo 6 checkpoints por recorrido.');
            return;
          }
          state.checkpoints.push({ r: cell.r, c: cell.c });
          syncControlsUI();
          resetPathsOnly();
          saveState(true);
          AUDIO.click();
          return;
        } else if (cpIdx !== -1 && state.tool !== 'erase') {
          sim.activePointer = { mode: 'checkpoint', cpIndex: cpIdx, drawVal: 0, lastKey: null };
        } else {
          const targetVal = state.tool === 'erase' ? 0 : (state.tool === 'weight' ? state.activeTerrain : 1);
          const actualVal = state.grid[cell.r][cell.c] === targetVal && targetVal !== 0 ? 0 : targetVal;
          sim.activePointer = { mode: 'draw', drawVal: actualVal, lastKey: null };
        }
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        handleCellInteraction(cell);
      });

      cv.addEventListener('pointermove', (e) => {
        const cell = pointerToCell(cv, e.clientX, e.clientY, racer);
        if (sim.activePointer) {
          handleCellInteraction(cell);
          return;
        }
        if (inspectorOpen) {
          const changed = !hoveredCellInfo
            || hoveredCellInfo.algoId !== racer.algoId
            || !cell
            || hoveredCellInfo.r !== cell.r
            || hoveredCellInfo.c !== cell.c;
          if (changed) {
            const prevAlgo = hoveredCellInfo ? hoveredCellInfo.algoId : null;
            hoveredCellInfo = cell ? { algoId: racer.algoId, r: cell.r, c: cell.c } : null;
            if (prevAlgo && prevAlgo !== racer.algoId) {
              const prevRacer = sim.racers.find((r) => r.algoId === prevAlgo);
              if (prevRacer) drawRacer(prevRacer);
            }
            drawRacer(racer);
            updateInspectorHoverCard();
          }
        }
      });

      cv.addEventListener('pointerleave', () => {
        if (inspectorOpen && hoveredCellInfo && hoveredCellInfo.algoId === racer.algoId) {
          hoveredCellInfo = null;
          drawRacer(racer);
          updateInspectorHoverCard();
        }
      });

      const endDraw = () => {
        sim.activePointer = null;
      };
      cv.addEventListener('pointerup', endDraw);
      cv.addEventListener('pointercancel', endDraw);
    });
  }

  function exportArenaPNG() {
    if (!sim.racers.length) return;
    const colsGrid = sim.racers.length === 1 ? 1 : (sim.racers.length === 3 ? 3 : 2);
    const rowsGrid = Math.ceil(sim.racers.length / colsGrid);
    const aspect = sim.racers[0].cssH / Math.max(1, sim.racers[0].cssW);
    const tileW = 540;
    const tileH = Math.round(tileW * aspect);
    const headerH = 74;
    const cardPad = 18;
    const cardTitleH = 44;
    const gap = 22;
    const outerPad = 28;

    const totalW = outerPad * 2 + colsGrid * (tileW + cardPad * 2) + (colsGrid - 1) * gap;
    const totalH = headerH + outerPad + rowsGrid * (tileH + cardPad * 2 + cardTitleH) + (rowsGrid - 1) * gap;

    const out = document.createElement('canvas');
    out.width = totalW;
    out.height = totalH;
    const ctx = out.getContext('2d');

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, totalW, totalH);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillText('Carrera de Algoritmos en Laberintos v2.0 · RDev × Gemini', outerPad, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    const subGeom = state.geometry === 'hex'
      ? `Malla Hexagonal (6 vecinos) · ${state.cols} × ${state.rows}`
      : `Cuadrícula ${state.cols} × ${state.rows}${state.allowDiagonals ? ' · Diagonales' : ' · 4 direcciones'}`;
    const cpSuffix = state.checkpoints.length ? ` · ${state.checkpoints.length} checkpoints` : '';
    ctx.fillText(`${subGeom}${cpSuffix} · Camino más corto en amarillo neón`, outerPad, 66);

    sim.racers.forEach((racer, idx) => {
      const col = idx % colsGrid;
      const row = Math.floor(idx / colsGrid);
      const x = outerPad + col * (tileW + cardPad * 2 + gap);
      const y = headerH + row * (tileH + cardPad * 2 + cardTitleH + gap);
      const meta = ALGO.ALGO_META[racer.algoId];

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = racer.finishRank === 1 ? '#facc15' : '#334155';
      ctx.lineWidth = racer.finishRank === 1 ? 3 : 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, tileW + cardPad * 2, tileH + cardPad * 2 + cardTitleH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.arc(x + cardPad + 8, y + 26, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 16px Inter, system-ui, sans-serif';
      ctx.fillText(meta.name + (racer.finishRank ? ` (#${racer.finishRank})` : ''), x + cardPad + 22, y + 31);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      const timeTxt = racer.trace ? formatMs(racer.trace.computeMs) : '—';
      const queueTxt = racer.trace ? (racer.trace.maxFrontier || 0) : 0;
      const statsText = `Vis: ${racer.visitedLive} · Pasos: ${racer.found ? racer.trace.pathLength : '—'} · Costo: ${racer.found ? racer.trace.pathCost : '—'} · ${timeTxt} · Cola: ${queueTxt}`;
      const metricsW = ctx.measureText(statsText).width;
      ctx.fillText(statsText, x + cardPad + tileW - metricsW, y + 31);

      ctx.drawImage(racer.canvas, x + cardPad, y + cardTitleH, tileW, tileH);
    });

    const link = document.createElement('a');
    link.download = 'carrera-laberintos-v2.0-rdev.png';
    link.href = out.toDataURL('image/png');
    link.click();
    AUDIO.click();
    showToast('Imagen PNG HD descargada.');
  }

  function clearHashRdev() {
    if (window.location.hash && /rdev=/.test(window.location.hash) && window.history && typeof window.history.replaceState === 'function') {
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (_) {}
    }
  }

  function copyTextToClipboard(text, okMsg) {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(() => {
        showToast(okMsg);
      }).catch(() => {
        fallbackCopyText(text, okMsg);
      });
    } else {
      fallbackCopyText(text, okMsg);
    }
  }

  function fallbackCopyText(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(okMsg);
    } catch (_) {
      showToast('No se pudo copiar automáticamente.');
    }
    ta.remove();
  }

  function applySharedOrChallengeState(data, opts) {
    if (!data) return false;
    const options = opts || {};
    if (options.pushHistory) pushGridHistory();
    const ok = applyLoadedData(data);
    if (!ok) return false;
    currentMazeTitle = typeof data.title === 'string' ? data.title : '';
    stopSimulation();
    syncControlsUI();
    buildArena();
    saveState(options.syncCloud !== false);
    return true;
  }

  function tryLoadFromUrlHash(showFeedback) {
    if (!SHARE || !window.location.hash) return false;
    const code = SHARE.extractHashCode(window.location.hash);
    if (!code) return false;
    const decoded = SHARE.decodeMazePayload(code);
    if (!decoded) {
      if (showFeedback) showToast('El enlace #rdev está dañado o es inválido.');
      return false;
    }
    const ok = applySharedOrChallengeState(decoded, { pushHistory: false, syncCloud: false });
    if (ok && showFeedback) {
      showToast(decoded.title ? `Reto cargado: ${decoded.title}` : 'Laberinto compartido cargado.');
    }
    return ok;
  }

  function refreshShareLink() {
    if (!SHARE || !el.shareLinkInput) return;
    const titleVal = el.shareMazeTitle ? el.shareMazeTitle.value.trim() : currentMazeTitle;
    const url = SHARE.buildShareUrl(window.location.href, buildSerializableState(), titleVal);
    el.shareLinkInput.value = url;
    if (el.shareMetaBadge) {
      const geomLbl = state.geometry === 'hex' ? 'Hexagonal' : 'Cuadrada';
      const cpLbl = state.checkpoints.length ? ` · ${state.checkpoints.length} CP` : '';
      el.shareMetaBadge.textContent = `${geomLbl} ${state.cols}×${state.rows}${cpLbl} · ${url.length} caracteres`;
    }
  }

  function openShareModal() {
    if (!el.shareModal) return;
    closeAllDropdowns();
    if (el.shareMazeTitle) el.shareMazeTitle.value = currentMazeTitle;
    if (el.importMazeInput) el.importMazeInput.value = '';
    refreshShareLink();
    el.shareModal.classList.remove('hidden');
    el.shareModal.classList.add('flex');
  }

  function closeShareModal() {
    if (!el.shareModal) return;
    el.shareModal.classList.add('hidden');
    el.shareModal.classList.remove('flex');
  }

  function diffBadgeClass(diff) {
    if (diff === 'Clásico') return 'pf-diff-badge pf-diff-clasico';
    if (diff === 'Intermedio') return 'pf-diff-badge pf-diff-intermedio';
    if (diff === 'Avanzado') return 'pf-diff-badge pf-diff-avanzado';
    return 'pf-diff-badge pf-diff-experto';
  }

  function drawChallengeMiniPreview(canvas, built) {
    if (!canvas || !built || !Array.isArray(built.grid)) return;
    const w = 240;
    const h = 140;
    const dpr = 2;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, w, h);

    const rows = built.rows;
    const cols = built.cols;
    const pad = 6;
    const cellW = (w - pad * 2) / cols;
    const cellH = (h - pad * 2) / rows;
    const cell = Math.min(cellW, cellH);
    const ox = (w - cell * cols) / 2;
    const oy = (h - cell * rows) / 2;
    const isHex = built.geometry === 'hex';

    for (let r = 0; r < rows; r += 1) {
      const hexShift = isHex && (r & 1) === 1 ? cell * 0.35 : 0;
      for (let c = 0; c < cols; c += 1) {
        const v = built.grid[r][c];
        if (v === 0) continue;
        if (v === 1) ctx.fillStyle = '#334155';
        else if (v === 2) ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
        else if (v === 3) ctx.fillStyle = 'rgba(253, 224, 71, 0.58)';
        else if (v === 4) ctx.fillStyle = 'rgba(5, 150, 105, 0.8)';
        const px = ox + c * cell + hexShift;
        const py = oy + r * cell;
        if (isHex) {
          ctx.beginPath();
          ctx.arc(px + cell * 0.5, py + cell * 0.5, Math.max(1.2, cell * 0.44), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(px, py, Math.max(1, cell - 0.3), Math.max(1, cell - 0.3));
        }
      }
    }

    const drawDot = (pt, color, rad) => {
      if (!pt) return;
      const hexShift = isHex && (pt.r & 1) === 1 ? cell * 0.35 : 0;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox + pt.c * cell + hexShift + cell * 0.5, oy + pt.r * cell + cell * 0.5, Math.max(2.6, rad), 0, Math.PI * 2);
      ctx.fill();
    };

    if (Array.isArray(built.checkpoints)) {
      built.checkpoints.forEach((cp) => drawDot(cp, '#38bdf8', cell * 0.52));
    }
    drawDot(built.start, '#34d399', cell * 0.65);
    drawDot(built.goal, '#fb7185', cell * 0.65);
  }

  function renderChallengesGrid() {
    if (!SHARE || !el.challengesGrid) return;
    document.querySelectorAll('[data-challenge-filter]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-challenge-filter') === activeChallengeFilter);
    });
    const list = activeChallengeFilter === 'all'
      ? SHARE.CHALLENGES
      : SHARE.CHALLENGES.filter((ch) => ch.difficulty === activeChallengeFilter);

    el.challengesGrid.innerHTML = list.map((ch) => {
      const geomText = ch.geometry === 'hex' ? 'Hexagonal' : 'Cuadrada';
      const cpText = ch.checkpointsCount > 0 ? ` · ${ch.checkpointsCount} CP` : '';
      const algoTags = ch.recommendedAlgos
        .map((id) => {
          const m = ALGO.ALGO_META[id];
          return m ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-slate-300"><span class="w-1.5 h-1.5 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.short)}</span>` : '';
        })
        .join('');

      return `
        <article class="pf-challenge-card">
          <canvas class="pf-challenge-preview" data-challenge-preview="${escapeHtml(ch.id)}"></canvas>
          <div class="flex items-start justify-between gap-2">
            <h3 class="text-sm font-black text-white leading-snug">${escapeHtml(ch.title)}</h3>
            <span class="${diffBadgeClass(ch.difficulty)}">${escapeHtml(ch.difficulty)}</span>
          </div>
          <p class="text-[11px] text-slate-400 leading-relaxed flex-1">${escapeHtml(ch.summary)}</p>
          <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 border-t border-slate-800/80 pt-2">
            <span class="font-bold text-slate-300">${escapeHtml(geomText)} ${ch.cols}×${ch.rows}${escapeHtml(cpText)}</span>
            <span class="inline-flex items-center gap-2">${algoTags}</span>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button type="button" data-load-challenge="${escapeHtml(ch.id)}" class="flex-1 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-cyan-500 hover:brightness-110 text-slate-950 font-black text-xs transition active:scale-95">Cargar reto</button>
            <button type="button" data-copy-challenge="${escapeHtml(ch.id)}" class="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 transition active:scale-95 shrink-0" title="Copiar link #rdev de este reto" aria-label="Copiar link de ${escapeHtml(ch.title)}">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
            </button>
          </div>
        </article>
      `;
    }).join('');

    list.forEach((ch) => {
      const cv = el.challengesGrid.querySelector(`[data-challenge-preview="${ch.id}"]`);
      if (cv) drawChallengeMiniPreview(cv, ch.build());
    });
  }

  function openChallengesModal() {
    if (!el.challengesModal) return;
    closeAllDropdowns();
    renderChallengesGrid();
    el.challengesModal.classList.remove('hidden');
    el.challengesModal.classList.add('flex');
  }

  function closeChallengesModal() {
    if (!el.challengesModal) return;
    el.challengesModal.classList.add('hidden');
    el.challengesModal.classList.remove('flex');
  }

  function updateViewer3DHud() {
    if (!el.viewer3dHud) return;
    const meta = ALGO.ALGO_META[viewer3dAlgoId] || ALGO.ALGO_META.astar;
    const geomLbl = state.geometry === 'hex' ? 'Hexagonal' : 'Cuadrada';
    const racer = sim.racers.find((r) => r.algoId === viewer3dAlgoId);
    const trace = racer && racer.trace ? racer.trace : null;
    const costLbl = trace ? (trace.found ? `Costo: ${trace.pathCost}` : 'Sin ruta') : '';
    const visLbl = trace ? `Vis: ${trace.visitedCount}` : '';
    const parts = [
      `<span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full" style="background:${meta.color};"></span>${escapeHtml(meta.name)}</span>`,
      `<span>${escapeHtml(geomLbl)} ${state.cols}×${state.rows}</span>`,
    ];
    if (costLbl) parts.push(`<span class="text-yellow-300">${escapeHtml(costLbl)}</span>`);
    if (visLbl) parts.push(`<span class="text-cyan-200">${escapeHtml(visLbl)}</span>`);
    if (viewer3dOrbsTotal > 0) parts.push(`<span class="text-amber-200 tabular-nums">Nodos: ${viewer3dOrbsCollected}/${viewer3dOrbsTotal}</span>`);
    if (viewer3dMode === 'game') {
      parts.push(`<span class="text-sky-200">${viewer3dPerspective === 'tpv' ? '3ª Persona' : '1ª Persona'}</span>`);
      if (viewer3dLastTerrain) parts.push(`<span class="text-emerald-200">${escapeHtml(viewer3dLastTerrain)}</span>`);
    } else if (viewer3dMode === 'tour' && viewer3dLastTerrain) {
      parts.push(`<span class="text-emerald-200">${escapeHtml(viewer3dLastTerrain)}</span>`);
    } else if (viewer3dMode === 'orbit' && viewer3dPickedLabel) {
      parts.push(`<span class="text-sky-200">${escapeHtml(viewer3dPickedLabel)}</span>`);
    }
    el.viewer3dHud.innerHTML = parts.join('<span class="text-slate-500">·</span>');
  }

  function updateViewer3DSpeedUI(speedVal) {
    const s = Math.max(0.25, Math.min(5, Math.round(Number(speedVal) * 4) / 4));
    viewer3dSpeed = s;
    const txt = `${s.toFixed(2)}×`;
    if (el.dd3dSpeedLabel) el.dd3dSpeedLabel.textContent = `Vel: ${txt}`;
    if (el.viewer3dSpeedVal) el.viewer3dSpeedVal.textContent = txt;
    if (el.viewer3dSpeedRange) el.viewer3dSpeedRange.value = String(s);
    document.querySelectorAll('[data-3d-speed-preset]').forEach((btn) => {
      btn.classList.toggle('is-active', Math.abs(Number(btn.getAttribute('data-3d-speed-preset')) - s) < 0.01);
    });
    if (viewer3dCtrl) viewer3dCtrl.setSpeed(s);
  }

  function updateViewer3DLockUI() {
    const canLock = viewer3dMode === 'game' || viewer3dMode === 'tour';
    if (el.btn3dLock) {
      el.btn3dLock.classList.toggle('hidden', !canLock);
      el.btn3dLock.classList.toggle('pf-3d-lock-active', viewer3dLocked);
      el.btn3dLock.textContent = viewer3dLocked ? 'Cursor fijo (ESC)' : 'Fijar cursor';
    }
    if (el.viewer3dCrosshair) {
      el.viewer3dCrosshair.classList.toggle('hidden', !(viewer3dLocked && viewer3dMode === 'game' && viewer3dPerspective === 'fpv'));
    }
    if (el.viewer3dLockBanner) {
      el.viewer3dLockBanner.classList.toggle('hidden', !(viewer3dLocked && canLock));
    }
  }

  function resetViewer3DTouchUI() {
    joyPointerId = null;
    viewer3dTouchSprint = false;
    if (el.viewer3dJoyKnob) el.viewer3dJoyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    if (el.btn3dTouchSprint) {
      el.btn3dTouchSprint.classList.remove('is-active');
      el.btn3dTouchSprint.setAttribute('aria-pressed', 'false');
    }
    if (viewer3dCtrl && typeof viewer3dCtrl.clearTouchInput === 'function') {
      viewer3dCtrl.clearTouchInput();
    }
  }

  function updateViewer3DModeUI() {
    const isOrbit = viewer3dMode === 'orbit';
    const isTour = viewer3dMode === 'tour';
    const isGame = viewer3dMode === 'game';
    if (el.btn3dModeOrbit) el.btn3dModeOrbit.classList.toggle('is-active', isOrbit);
    if (el.btn3dModeTour) el.btn3dModeTour.classList.toggle('is-active', isTour);
    if (el.btn3dModeGame) el.btn3dModeGame.classList.toggle('is-active', isGame);
    if (el.btn3dPerspective) {
      el.btn3dPerspective.classList.toggle('hidden', !isGame);
      el.btn3dPerspective.classList.toggle('pf-3d-persp-tpv', viewer3dPerspective === 'tpv');
      el.btn3dPerspective.textContent = viewer3dPerspective === 'tpv' ? '3ª Persona (C)' : '1ª Persona (C)';
    }
    const showTouch = isGame && viewer3dTouchEnabled;
    if (el.btn3dTouchToggle) {
      el.btn3dTouchToggle.classList.toggle('hidden', !isGame);
      el.btn3dTouchToggle.classList.toggle('is-active', viewer3dTouchEnabled);
      el.btn3dTouchToggle.setAttribute('aria-pressed', String(viewer3dTouchEnabled));
    }
    if (el.viewer3dTouchControls) el.viewer3dTouchControls.classList.toggle('hidden', !showTouch);
    if (el.viewer3dStage) el.viewer3dStage.classList.toggle('has-touch-controls', showTouch);
    if (el.viewer3dModal) el.viewer3dModal.classList.toggle('is-3d-touch', showTouch);
    if (el.btn3dTouchPersp) el.btn3dTouchPersp.classList.toggle('is-active', viewer3dPerspective === 'tpv');
    if (!showTouch) resetViewer3DTouchUI();
    if (el.viewer3dTourControls) el.viewer3dTourControls.classList.toggle('hidden', isGame);
    if (el.viewer3dGameControls) el.viewer3dGameControls.classList.toggle('hidden', !isGame);
    if (el.viewer3dHint) {
      if (isGame) {
        el.viewer3dHint.textContent = 'WASD mover · Shift correr · Espacio saltar · C 1ª/3ª persona · R reiniciar · M radar · ESC liberar';
      } else if (isTour) {
        el.viewer3dHint.textContent = 'Recorrido guiado · Espacio Play/Pausa · Barra de progreso · R reiniciar · V modo · Rueda/+/- vel';
      } else {
        el.viewer3dHint.textContent = viewer3dTouchEnabled
          ? 'Arrastra para rotar · Pellizca para zoom · Toca una celda para inspeccionar'
          : 'Arrastra para rotar · Clic inspeccionar · Doble clic enfocar · Rueda zoom · V cambiar modo · M mapa';
      }
    }
    if (el.btn3dMinimapMode && viewer3dCtrl) {
      el.btn3dMinimapMode.textContent = viewer3dCtrl.getMinimapMode() === 'radar' ? 'Radar (M)' : 'Mapa (M)';
    }
    if (el.btn3dVisited) {
      el.btn3dVisited.className = viewer3dShowVisited
        ? 'px-2.5 py-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/20 text-cyan-100 text-[11px] font-bold transition'
        : 'px-2.5 py-1.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-400 text-[11px] font-bold transition';
    }
    updateViewer3DLockUI();
    updateViewer3DHud();
  }

  function hideViewer3DGoalBanner() {
    if (el.viewer3dGoalBanner) el.viewer3dGoalBanner.classList.add('hidden');
  }

  function updateViewer3DPlayUI() {
    if (el.btn3dPlay) {
      el.btn3dPlay.textContent = viewer3dPlaying ? 'Pausa' : 'Play';
    }
  }

  function renderViewer3DAlgoTabs() {
    if (!el.viewer3dAlgoTabs) return;
    const algos = getActiveAlgos();
    if (algos.length <= 1) {
      el.viewer3dAlgoTabs.innerHTML = '';
      return;
    }
    el.viewer3dAlgoTabs.innerHTML = algos.map((id) => {
      const m = ALGO.ALGO_META[id];
      const active = id === viewer3dAlgoId;
      return `<button type="button" data-3d-algo="${id}" class="pf-insp-tab${active ? ' is-active' : ''}"><span class="w-2 h-2 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.short)}</button>`;
    }).join('');
  }

  function loadActiveAlgoInto3D() {
    if (!viewer3dCtrl || !viewer3dOpen) return;
    const algos = getActiveAlgos();
    if (!viewer3dAlgoId || !algos.includes(viewer3dAlgoId)) {
      viewer3dAlgoId = algos[0] || 'astar';
    }
    renderViewer3DAlgoTabs();
    const racer = sim.racers.find((r) => r.algoId === viewer3dAlgoId);
    const trace = (racer && racer.trace)
      ? racer.trace
      : ALGO.computeTrace(
          viewer3dAlgoId,
          state.grid,
          state.start,
          state.goal,
          state.allowDiagonals,
          state.geometry,
          { checkpoints: state.checkpoints, terrainCosts: state.terrainCosts }
        );
    const meta = ALGO.ALGO_META[viewer3dAlgoId] || ALGO.ALGO_META.astar;
    viewer3dLastTotal = trace.found ? trace.path.length : 0;
    viewer3dOrbsCollected = 0;
    viewer3dOrbsTotal = 0;
    viewer3dLastTerrain = '';
    viewer3dPickedLabel = '';
    hideViewer3DGoalBanner();

    viewer3dCtrl.setShowVisited(viewer3dShowVisited);
    viewer3dCtrl.loadScene({
      grid: state.grid,
      rows: state.rows,
      cols: state.cols,
      geometry: state.geometry,
      start: state.start,
      goal: state.goal,
      checkpoints: state.checkpoints,
      trace,
      meta,
    });
    viewer3dCtrl.setGamePerspective(viewer3dPerspective);
    updateViewer3DSpeedUI(viewer3dSpeed);
    viewer3dCtrl.setCameraMode(viewer3dMode);
    updateViewer3DModeUI();
  }

  function openViewer3D() {
    if (!el.viewer3dModal) return;
    closeAllDropdowns();
    if (sim.running && !sim.paused) {
      sim.paused = true;
      if (sim.rafId != null) {
        cancelAnimationFrame(sim.rafId);
        sim.rafId = null;
      }
      updateRunButtonUI();
    }
    viewer3dOpen = true;
    viewer3dMode = 'orbit';
    el.viewer3dModal.classList.remove('hidden');
    el.viewer3dModal.classList.add('flex');

    if (!VIEWER3D || !VIEWER3D.isSupported()) {
      if (el.viewer3dFallback) el.viewer3dFallback.classList.remove('hidden');
      return;
    }
    if (el.viewer3dFallback) el.viewer3dFallback.classList.add('hidden');

    if (!viewer3dCtrl) {
      viewer3dCtrl = VIEWER3D.createController(el.viewer3dCanvas, {
        minimapCanvas: el.viewer3dMinimap,
        onProgress: (t, total) => {
          viewer3dLastTotal = total || viewer3dLastTotal;
          const pct = Math.round(Math.max(0, Math.min(1, t)) * 100);
          if (el.viewer3dProgress) el.viewer3dProgress.value = String(Math.round(Math.max(0, Math.min(1, t)) * 1000));
          const stepIdx = viewer3dLastTotal > 0 ? Math.round(t * viewer3dLastTotal) : 0;
          if (el.viewer3dStepLabel) el.viewer3dStepLabel.textContent = `${pct}% · Paso ${stepIdx}/${viewer3dLastTotal}`;
        },
        onPlayState: (isPlaying) => {
          viewer3dPlaying = Boolean(isPlaying);
          updateViewer3DPlayUI();
        },
        onCellStep: (terrainVal, progressRatio) => {
          viewer3dLastTerrain = terrainVal === 4 ? `Pantano (×${state.terrainCosts[4] || 10})`
            : (terrainVal === 2 ? `Lodo (×${state.terrainCosts[2] || 5})`
              : (terrainVal === 3 ? `Arena (×${state.terrainCosts[3] || 3})` : 'Libre (×1)'));
          if (AUDIO && typeof AUDIO.step3d === 'function') AUDIO.step3d(terrainVal, progressRatio);
          updateViewer3DHud();
        },
        onOrbCollect: (collected, total) => {
          viewer3dOrbsCollected = collected;
          viewer3dOrbsTotal = total;
          if (collected > 0 && AUDIO && typeof AUDIO.orb3d === 'function') AUDIO.orb3d(collected, total);
          updateViewer3DHud();
        },
        onGoalReached: ({ collectedOrbs, totalOrbs, mode }) => {
          resetViewer3DTouchUI();
          if (AUDIO && typeof AUDIO.goal3d === 'function') AUDIO.goal3d();
          if (el.viewer3dGoalText) {
            const label = mode === 'game' ? '¡Llegaste a la meta jugando!' : 'Recorrido completado hasta la meta.';
            el.viewer3dGoalText.textContent = totalOrbs > 0
              ? `${label} Nodos de energía: ${collectedOrbs} / ${totalOrbs}`
              : label;
          }
          if (el.viewer3dGoalBanner) el.viewer3dGoalBanner.classList.remove('hidden');
        },
        onWallBump: () => {
          if (AUDIO && typeof AUDIO.bump3d === 'function') AUDIO.bump3d();
        },
        onJump: () => {
          if (AUDIO && typeof AUDIO.jump3d === 'function') AUDIO.jump3d();
        },
        onLand: () => {
          if (AUDIO && typeof AUDIO.land3d === 'function') AUDIO.land3d();
        },
        onCellPick: ({ r, c, cellVal, visited }) => {
          const tName = cellVal === 1 ? 'Muro' : (cellVal === 2 ? 'Lodo' : (cellVal === 3 ? 'Arena' : (cellVal === 4 ? 'Pantano' : 'Libre')));
          viewer3dPickedLabel = `(${r}, ${c}) ${tName}${visited ? ' · Visitada' : ''}`;
          AUDIO.click();
          updateViewer3DHud();
        },
        onPointerLockChange: (locked) => {
          viewer3dLocked = Boolean(locked);
          if (!viewer3dLocked) lastPointerUnlockAt = performance.now();
          if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
          updateViewer3DLockUI();
        },
        onSpeedWheel: (delta) => {
          updateViewer3DSpeedUI(viewer3dSpeed + delta);
        },
      });
    }

    requestAnimationFrame(() => {
      if (!viewer3dOpen || !viewer3dCtrl) return;
      viewer3dCtrl.resize();
      loadActiveAlgoInto3D();
      viewer3dCtrl.startLoop();
    });
  }

  function isViewer3DFullscreen() {
    return Boolean(
      viewer3dCssFullscreen
      || (el.viewer3dCard && (document.fullscreenElement === el.viewer3dCard || document.webkitFullscreenElement === el.viewer3dCard))
    );
  }

  function syncViewer3DFullscreenUI() {
    const active = isViewer3DFullscreen();
    if (el.viewer3dModal) el.viewer3dModal.classList.toggle('is-3d-fullscreen', active);
    if (el.btn3dFullscreen) {
      el.btn3dFullscreen.classList.toggle('is-active', active);
      el.btn3dFullscreen.setAttribute('aria-pressed', String(active));
      el.btn3dFullscreen.title = active ? 'Salir de pantalla completa (tecla F)' : 'Pantalla completa (tecla F)';
    }
    if (el.icon3dFsEnter) el.icon3dFsEnter.classList.toggle('hidden', active);
    if (el.icon3dFsExit) el.icon3dFsExit.classList.toggle('hidden', !active);
    if (viewer3dCtrl && viewer3dOpen) {
      viewer3dCtrl.resize();
      requestAnimationFrame(() => { if (viewer3dCtrl && viewer3dOpen) viewer3dCtrl.resize(); });
    }
  }

  function exitViewer3DFullscreen() {
    viewer3dCssFullscreen = false;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl && fsEl === el.viewer3dCard) {
      const fn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof fn === 'function') {
        try {
          const p = fn.call(document);
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
    }
    syncViewer3DFullscreenUI();
  }

  function toggleViewer3DFullscreen() {
    if (!el.viewer3dCard) return;
    if (isViewer3DFullscreen()) {
      exitViewer3DFullscreen();
      return;
    }
    const req = el.viewer3dCard.requestFullscreen || el.viewer3dCard.webkitRequestFullscreen;
    if (typeof req === 'function') {
      try {
        const res = req.call(el.viewer3dCard);
        if (res && typeof res.catch === 'function') {
          res.then(() => syncViewer3DFullscreenUI()).catch(() => {
            viewer3dCssFullscreen = true;
            syncViewer3DFullscreenUI();
          });
          return;
        }
        syncViewer3DFullscreenUI();
        return;
      } catch (_) {}
    }
    viewer3dCssFullscreen = true;
    syncViewer3DFullscreenUI();
  }

  function closeViewer3D() {
    if (!el.viewer3dModal) return;
    exitViewer3DFullscreen();
    viewer3dOpen = false;
    viewer3dPlaying = false;
    viewer3dLocked = false;
    resetViewer3DTouchUI();
    hideViewer3DGoalBanner();
    closeAllDropdowns();
    if (viewer3dCtrl) {
      viewer3dCtrl.exitPointerLock();
      viewer3dCtrl.setPlaying(false);
      viewer3dCtrl.stopLoop();
    }
    el.viewer3dModal.classList.add('hidden');
    el.viewer3dModal.classList.remove('flex');
    updateViewer3DLockUI();
    updateViewer3DPlayUI();
  }

  function switchGeometry(nextGeom) {
    const geom = nextGeom === 'hex' ? 'hex' : 'square';
    if (state.geometry === geom) return;
    pushGridHistory();
    state.geometry = geom;
    state.grid = ALGO.generateMaze(state.mazeType, state.rows, state.cols, state.start, state.goal, state.geometry);
    ALGO.ensureEndpointsClear(state.grid, state.start, state.goal, state.geometry, state.checkpoints);
    syncControlsUI();
    buildArena();
    saveState(true);
    AUDIO.maze();
    showToast(geom === 'hex' ? 'Malla hexagonal activada (6 vecinos).' : 'Cuadrícula cuadrada activada.');
  }

  function bindEvents() {
    el.btnRunPause.addEventListener('click', toggleRunPause);
    el.btnStep.addEventListener('click', stepOnce);
    if (el.btnInspector) el.btnInspector.addEventListener('click', toggleInspector);
    if (el.btnViewer3d) el.btnViewer3d.addEventListener('click', openViewer3D);
    if (el.viewer3dCloseX) el.viewer3dCloseX.addEventListener('click', closeViewer3D);
    if (el.viewer3dAlgoTabs) {
      el.viewer3dAlgoTabs.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-3d-algo]');
        if (!tab) return;
        viewer3dAlgoId = tab.getAttribute('data-3d-algo');
        loadActiveAlgoInto3D();
        AUDIO.click();
      });
    }
    if (el.btn3dModeOrbit) {
      el.btn3dModeOrbit.addEventListener('click', () => {
        viewer3dMode = 'orbit';
        if (viewer3dCtrl) viewer3dCtrl.setCameraMode('orbit');
        updateViewer3DModeUI();
        if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
      });
    }
    if (el.btn3dModeTour) {
      el.btn3dModeTour.addEventListener('click', () => {
        viewer3dMode = 'tour';
        hideViewer3DGoalBanner();
        if (viewer3dCtrl) {
          viewer3dCtrl.setCameraMode('tour');
          if (viewer3dLastTotal > 1) viewer3dCtrl.setPlaying(true);
        }
        updateViewer3DModeUI();
        if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
      });
    }
    if (el.btn3dModeGame) {
      el.btn3dModeGame.addEventListener('click', () => {
        viewer3dMode = 'game';
        hideViewer3DGoalBanner();
        if (viewer3dCtrl) {
          viewer3dCtrl.setPlaying(false);
          viewer3dCtrl.setCameraMode('game');
          viewer3dCtrl.setMinimapMode('radar');
        }
        updateViewer3DModeUI();
        if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
      });
    }
    if (el.btn3dPerspective) {
      el.btn3dPerspective.addEventListener('click', () => {
        if (!viewer3dCtrl || viewer3dMode !== 'game') return;
        viewer3dPerspective = viewer3dCtrl.toggleGamePerspective();
        updateViewer3DModeUI();
        AUDIO.click();
      });
    }
    if (el.btn3dGameRestart) {
      el.btn3dGameRestart.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        hideViewer3DGoalBanner();
        viewer3dMode = 'game';
        viewer3dCtrl.startGameFromBeginning();
        updateViewer3DModeUI();
        AUDIO.click();
      });
    }
    if (el.btn3dGameJump) {
      el.btn3dGameJump.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        if (el.viewer3dGoalBanner && !el.viewer3dGoalBanner.classList.contains('hidden')) return;
        viewer3dCtrl.triggerJump();
      });
    }
    if (el.btn3dTouchToggle) {
      el.btn3dTouchToggle.addEventListener('click', () => {
        viewer3dTouchEnabled = !viewer3dTouchEnabled;
        updateViewer3DModeUI();
        AUDIO.click();
      });
    }
    if (el.btn3dFullscreen) {
      el.btn3dFullscreen.addEventListener('click', () => {
        toggleViewer3DFullscreen();
        AUDIO.click();
      });
    }
    document.addEventListener('fullscreenchange', syncViewer3DFullscreenUI);
    document.addEventListener('webkitfullscreenchange', syncViewer3DFullscreenUI);
    // El escenario cambia de tamaño al cambiar de modo en celular: reajusta el render para no deformarlo
    if (el.viewer3dStage && typeof ResizeObserver === 'function') {
      let stageRaf = 0;
      new ResizeObserver(() => {
        if (stageRaf) return;
        stageRaf = requestAnimationFrame(() => {
          stageRaf = 0;
          if (viewer3dOpen && viewer3dCtrl) viewer3dCtrl.resize();
        });
      }).observe(el.viewer3dStage);
    }
    if (el.viewer3dJoyBase) {
      const updateJoyFromEvent = (e) => {
        if (!viewer3dCtrl || !el.viewer3dJoyBase || !el.viewer3dJoyKnob) return;
        if (el.viewer3dGoalBanner && !el.viewer3dGoalBanner.classList.contains('hidden')) return;
        const rect = el.viewer3dJoyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = Math.max(24, rect.width * 0.34);
        const res = VIEWER3D && typeof VIEWER3D.clampTouchStick === 'function'
          ? VIEWER3D.clampTouchStick(e.clientX - cx, e.clientY - cy, maxR)
          : { x: 0, y: 0, nx: 0, ny: 0 };
        el.viewer3dJoyKnob.style.transform = `translate3d(${res.x.toFixed(1)}px, ${res.y.toFixed(1)}px, 0px)`;
        viewer3dCtrl.setTouchMove(res.nx, -res.ny);
      };
      const releaseJoy = () => {
        joyPointerId = null;
        if (el.viewer3dJoyKnob) el.viewer3dJoyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
        if (viewer3dCtrl && typeof viewer3dCtrl.setTouchMove === 'function') viewer3dCtrl.setTouchMove(0, 0);
      };
      el.viewer3dJoyBase.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        joyPointerId = e.pointerId;
        try { el.viewer3dJoyBase.setPointerCapture(e.pointerId); } catch (_) {}
        updateJoyFromEvent(e);
      });
      el.viewer3dJoyBase.addEventListener('pointermove', (e) => {
        if (joyPointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateJoyFromEvent(e);
      });
      el.viewer3dJoyBase.addEventListener('pointerup', (e) => {
        if (joyPointerId !== e.pointerId) return;
        e.stopPropagation();
        releaseJoy();
      });
      el.viewer3dJoyBase.addEventListener('pointercancel', (e) => {
        if (joyPointerId !== e.pointerId) return;
        releaseJoy();
      });
    }
    if (el.btn3dTouchJump) {
      el.btn3dTouchJump.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!viewer3dCtrl) return;
        if (el.viewer3dGoalBanner && !el.viewer3dGoalBanner.classList.contains('hidden')) return;
        viewer3dCtrl.triggerJump();
      });
    }
    if (el.btn3dTouchSprint) {
      el.btn3dTouchSprint.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!viewer3dCtrl) return;
        viewer3dTouchSprint = !viewer3dTouchSprint;
        el.btn3dTouchSprint.classList.toggle('is-active', viewer3dTouchSprint);
        el.btn3dTouchSprint.setAttribute('aria-pressed', String(viewer3dTouchSprint));
        viewer3dCtrl.setTouchSprint(viewer3dTouchSprint);
        AUDIO.click();
      });
    }
    if (el.btn3dTouchPersp) {
      el.btn3dTouchPersp.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!viewer3dCtrl || viewer3dMode !== 'game') return;
        viewer3dPerspective = viewer3dCtrl.toggleGamePerspective();
        updateViewer3DModeUI();
        AUDIO.click();
      });
    }
    if (el.btn3dMinimapMode) {
      el.btn3dMinimapMode.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        viewer3dCtrl.toggleMinimapMode();
        updateViewer3DModeUI();
        AUDIO.click();
      });
    }
    if (el.btn3dLock) {
      el.btn3dLock.addEventListener('click', () => {
        if (!viewer3dCtrl || (viewer3dMode !== 'game' && viewer3dMode !== 'tour')) return;
        if (viewer3dCtrl.isPointerLocked()) viewer3dCtrl.exitPointerLock();
        else viewer3dCtrl.requestPointerLock();
      });
    }
    if (el.btn3dVisited) {
      el.btn3dVisited.addEventListener('click', () => {
        viewer3dShowVisited = !viewer3dShowVisited;
        if (viewer3dCtrl) viewer3dCtrl.setShowVisited(viewer3dShowVisited);
        updateViewer3DModeUI();
        AUDIO.click();
      });
    }
    if (el.btn3dResetCam) {
      el.btn3dResetCam.addEventListener('click', () => {
        if (viewer3dCtrl) viewer3dCtrl.resetCamera();
        AUDIO.click();
      });
    }
    if (el.btn3dShot) {
      el.btn3dShot.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        const a = document.createElement('a');
        a.download = 'laberinto-3d-v2.0-rdev.png';
        a.href = viewer3dCtrl.capturePngDataUrl();
        a.click();
        AUDIO.click();
        showToast('Captura PNG 3D descargada.');
      });
    }
    if (el.btn3dPlay) {
      el.btn3dPlay.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        hideViewer3DGoalBanner();
        viewer3dCtrl.setPlaying(!viewer3dPlaying);
        AUDIO.click();
      });
    }
    if (el.btn3dRestart) {
      el.btn3dRestart.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        hideViewer3DGoalBanner();
        viewer3dCtrl.resetOrbsAndReplay();
        viewer3dCtrl.setPlaying(false);
        AUDIO.click();
      });
    }
    if (el.btn3dReplayTour) {
      el.btn3dReplayTour.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        hideViewer3DGoalBanner();
        viewer3dMode = 'tour';
        viewer3dCtrl.startTourFromBeginning();
        updateViewer3DModeUI();
        if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
      });
    }
    if (el.btn3dReplayGame) {
      el.btn3dReplayGame.addEventListener('click', () => {
        if (!viewer3dCtrl) return;
        hideViewer3DGoalBanner();
        viewer3dMode = 'game';
        viewer3dCtrl.startGameFromBeginning();
        updateViewer3DModeUI();
        if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
      });
    }
    if (el.viewer3dProgress) {
      el.viewer3dProgress.addEventListener('input', (e) => {
        if (!viewer3dCtrl) return;
        hideViewer3DGoalBanner();
        viewer3dCtrl.setPlaying(false);
        viewer3dCtrl.setProgress(Number(e.target.value) / 1000);
      });
    }
    if (el.viewer3dSpeedRange) {
      el.viewer3dSpeedRange.addEventListener('input', (e) => {
        updateViewer3DSpeedUI(Number(e.target.value));
      });
    }
    document.querySelectorAll('[data-3d-speed-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number(btn.getAttribute('data-3d-speed-preset'));
        if (!Number.isFinite(s)) return;
        updateViewer3DSpeedUI(s);
        closeAllDropdowns();
        AUDIO.click();
      });
    });
    if (el.stepInspector) {
      el.stepInspector.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-insp-algo]');
        if (tab) {
          inspectorAlgoId = tab.getAttribute('data-insp-algo');
          renderStepInspector();
          AUDIO.click();
          return;
        }
        if (e.target.closest('#btn-insp-next')) {
          stepNodeForward();
        } else if (e.target.closest('#btn-insp-prev')) {
          stepNodeBackward();
        } else if (e.target.closest('#btn-insp-labels')) {
          inspectorShowF = !inspectorShowF;
          sim.racers.forEach((r) => drawRacer(r));
          renderStepInspector();
          AUDIO.click();
        } else if (e.target.closest('#btn-insp-close')) {
          inspectorOpen = false;
          sim.racers.forEach((r) => drawRacer(r));
          renderStepInspector();
          AUDIO.click();
        }
      });
    }
    el.btnClearPath.addEventListener('click', () => {
      resetPathsOnly();
      AUDIO.click();
    });
    el.btnClearAll.addEventListener('click', () => {
      pushGridHistory();
      const pts = defaultEndpoints(state.rows, state.cols);
      state.grid = ALGO.createEmptyGrid(state.rows, state.cols);
      state.start = pts.start;
      state.goal = pts.goal;
      state.checkpoints = [];
      state.terrainCosts = ALGO.sanitizeTerrainCosts(ALGO.DEFAULT_TERRAIN_COSTS);
      currentMazeTitle = '';
      syncControlsUI();
      resetPathsOnly();
      saveState(true);
      AUDIO.click();
      showToast('Tablero limpio y posiciones/costos originales restaurados.');
    });
    if (el.btnClearCheckpoints) {
      el.btnClearCheckpoints.addEventListener('click', () => {
        if (!state.checkpoints.length) return;
        pushGridHistory();
        state.checkpoints = [];
        syncControlsUI();
        resetPathsOnly();
        saveState(true);
        AUDIO.click();
        showToast('Checkpoints eliminados.');
      });
    }
    const openGuideModal = () => {
      if (!el.guideModal) return;
      closeAllDropdowns();
      el.guideModal.classList.remove('hidden');
      el.guideModal.classList.add('flex');
    };
    const closeGuideModal = () => {
      if (!el.guideModal) return;
      el.guideModal.classList.add('hidden');
      el.guideModal.classList.remove('flex');
    };
    if (el.btnGuide) el.btnGuide.addEventListener('click', openGuideModal);
    if (el.guideCloseX) el.guideCloseX.addEventListener('click', closeGuideModal);
    if (el.guideOkBtn) el.guideOkBtn.addEventListener('click', closeGuideModal);

    // Challenges gallery modal (v1.3)
    if (el.btnChallenges) el.btnChallenges.addEventListener('click', openChallengesModal);
    if (el.challengesCloseX) el.challengesCloseX.addEventListener('click', closeChallengesModal);
    document.querySelectorAll('[data-challenge-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeChallengeFilter = btn.getAttribute('data-challenge-filter') || 'all';
        renderChallengesGrid();
        AUDIO.click();
      });
    });
    if (el.challengesGrid) {
      el.challengesGrid.addEventListener('click', (e) => {
        const loadBtn = e.target.closest('[data-load-challenge]');
        if (loadBtn && SHARE) {
          const ch = SHARE.getChallengeById(loadBtn.getAttribute('data-load-challenge'));
          if (ch) {
            applySharedOrChallengeState(ch.build(), { pushHistory: true, syncCloud: true });
            clearHashRdev();
            closeChallengesModal();
            AUDIO.maze();
            showToast(`Reto cargado: ${ch.title}`);
          }
          return;
        }
        const copyBtn = e.target.closest('[data-copy-challenge]');
        if (copyBtn && SHARE) {
          const ch = SHARE.getChallengeById(copyBtn.getAttribute('data-copy-challenge'));
          if (ch) {
            const url = SHARE.buildShareUrl(window.location.href, ch.build(), ch.title);
            copyTextToClipboard(url, `Link #rdev copiado: ${ch.title}`);
            AUDIO.click();
          }
        }
      });
    }

    // Share / Import #rdev & JSON modal (v1.3)
    if (el.btnShare) el.btnShare.addEventListener('click', openShareModal);
    if (el.shareCloseX) el.shareCloseX.addEventListener('click', closeShareModal);
    if (el.shareMazeTitle) {
      el.shareMazeTitle.addEventListener('input', () => {
        currentMazeTitle = el.shareMazeTitle.value.trim();
        refreshShareLink();
      });
    }
    if (el.btnCopyShareLink) {
      el.btnCopyShareLink.addEventListener('click', () => {
        refreshShareLink();
        copyTextToClipboard(el.shareLinkInput ? el.shareLinkInput.value : '', 'Link #rdev copiado al portapapeles.');
        AUDIO.click();
      });
    }
    if (el.btnExportJson) {
      el.btnExportJson.addEventListener('click', () => {
        if (!SHARE) return;
        const titleVal = el.shareMazeTitle ? el.shareMazeTitle.value.trim() : currentMazeTitle;
        const json = SHARE.exportMazeJson(buildSerializableState(), titleVal);
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'laberinto-rdev-v1.3.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        AUDIO.click();
        showToast('Archivo JSON descargado.');
      });
    }
    if (el.btnImportMazeText) {
      el.btnImportMazeText.addEventListener('click', () => {
        if (!SHARE || !el.importMazeInput) return;
        const raw = el.importMazeInput.value.trim();
        if (!raw) {
          showToast('Pega un enlace #rdev, código o JSON primero.');
          return;
        }
        const decoded = SHARE.decodeMazePayload(raw);
        if (!decoded) {
          showToast('Formato inválido. Verifica el enlace #rdev o JSON.');
          return;
        }
        applySharedOrChallengeState(decoded, { pushHistory: true, syncCloud: true });
        clearHashRdev();
        closeShareModal();
        AUDIO.maze();
        showToast(decoded.title ? `Importado: ${decoded.title}` : 'Laberinto importado correctamente.');
      });
    }
    if (el.btnImportJsonFile && el.importJsonFileInput) {
      el.btnImportJsonFile.addEventListener('click', () => {
        el.importJsonFileInput.value = '';
        el.importJsonFileInput.click();
      });
      el.importJsonFileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file || !SHARE) return;
        const reader = new FileReader();
        reader.onload = () => {
          const decoded = SHARE.decodeMazePayload(String(reader.result || ''));
          if (!decoded) {
            showToast('El archivo JSON no contiene un laberinto válido.');
            return;
          }
          applySharedOrChallengeState(decoded, { pushHistory: true, syncCloud: true });
          clearHashRdev();
          closeShareModal();
          AUDIO.maze();
          showToast(decoded.title ? `Importado: ${decoded.title}` : 'Archivo JSON importado.');
        };
        reader.onerror = () => showToast('Error al leer el archivo JSON.');
        reader.readAsText(file);
      });
    }

    window.addEventListener('hashchange', () => {
      tryLoadFromUrlHash(true);
    });

    // Terrain picker & cost steppers
    document.querySelectorAll('[data-pick-terrain]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = parseInt(btn.getAttribute('data-pick-terrain'), 10);
        if (tid === 2 || tid === 3 || tid === 4) {
          state.activeTerrain = tid;
          state.tool = 'weight';
          syncControlsUI();
          saveState(true);
          AUDIO.click();
        }
      });
    });
    document.querySelectorAll('[data-cost-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = parseInt(btn.getAttribute('data-cost-dec'), 10);
        if (tid === 2 || tid === 3 || tid === 4) {
          state.terrainCosts[tid] = Math.max(2, (state.terrainCosts[tid] || 2) - 1);
          syncControlsUI();
          resetPathsOnly();
          saveState(true);
        }
      });
    });
    document.querySelectorAll('[data-cost-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = parseInt(btn.getAttribute('data-cost-inc'), 10);
        if (tid === 2 || tid === 3 || tid === 4) {
          state.terrainCosts[tid] = Math.min(25, (state.terrainCosts[tid] || 2) + 1);
          syncControlsUI();
          resetPathsOnly();
          saveState(true);
        }
      });
    });
    if (el.btnResetCosts) {
      el.btnResetCosts.addEventListener('click', () => {
        state.terrainCosts = ALGO.sanitizeTerrainCosts(ALGO.DEFAULT_TERRAIN_COSTS);
        syncControlsUI();
        resetPathsOnly();
        saveState(true);
        AUDIO.click();
        showToast('Costos restaurados (Arena ×3, Lodo ×5, Pantano ×10).');
      });
    }
    el.btnExportPng.addEventListener('click', exportArenaPNG);
    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      saveState(false);
      if (state.soundEnabled) AUDIO.click();
    });

    el.modeRaceBtn.addEventListener('click', () => {
      if (state.mode === 'race') return;
      state.mode = 'race';
      syncControlsUI();
      buildArena();
      saveState(true);
      AUDIO.click();
    });
    el.modeSingleBtn.addEventListener('click', () => {
      if (state.mode === 'single') return;
      state.mode = 'single';
      syncControlsUI();
      buildArena();
      saveState(true);
      AUDIO.click();
    });

    if (el.geomSquareBtn) el.geomSquareBtn.addEventListener('click', () => switchGeometry('square'));
    if (el.geomHexBtn) el.geomHexBtn.addEventListener('click', () => switchGeometry('hex'));

    el.algoChips.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-algo-chip]');
      if (!chip) return;
      const id = chip.getAttribute('data-algo-chip');
      if (state.mode === 'single') {
        closeAllDropdowns();
        if (state.selectedAlgo === id) return;
        state.selectedAlgo = id;
      } else {
        if (state.raceAlgos.includes(id)) {
          if (state.raceAlgos.length <= 2) {
            showToast('En Carrera deben competir al menos 2 algoritmos.');
            return;
          }
          state.raceAlgos = state.raceAlgos.filter((x) => x !== id);
        } else {
          if (state.raceAlgos.length >= 4) {
            showToast('Máximo 4 algoritmos simultáneos en Carrera.');
            return;
          }
          state.raceAlgos = [...state.raceAlgos, id];
        }
      }
      renderAlgoChips();
      buildArena();
      saveState(true);
      AUDIO.click();
    });

    document.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tool = btn.getAttribute('data-tool');
        syncControlsUI();
        AUDIO.click();
      });
    });

    // Custom dropdown popovers
    document.querySelectorAll('[data-dd-trigger]').forEach((trigger) => {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = trigger.getAttribute('data-dd-trigger');
        const menu = document.querySelector(`[data-dd-menu="${name}"]`);
        if (!menu) return;
        const willOpen = menu.classList.contains('hidden');
        closeAllDropdowns();
        if (willOpen) {
          menu.classList.remove('hidden');
          trigger.setAttribute('aria-expanded', 'true');
        }
      });
    });

    document.querySelectorAll('[data-dd-opt]').forEach((opt) => {
      opt.addEventListener('click', () => {
        const name = opt.getAttribute('data-dd-opt');
        const val = opt.getAttribute('data-val');
        closeAllDropdowns();
        if (name === 'maze') {
          state.mazeType = val;
          syncDropdownUI('maze', val, MAZE_LABELS);
          saveState(true);
        } else if (name === 'speed') {
          state.speed = val;
          syncDropdownUI('speed', val, SPEED_LABELS);
          saveState(false);
        } else if (name === 'size') {
          const [cStr, rStr] = val.split('x');
          const cols = parseInt(cStr, 10);
          const rows = parseInt(rStr, 10);
          if (!cols || !rows) return;
          state.cols = cols;
          state.rows = rows;
          const pts = defaultEndpoints(rows, cols);
          state.start = pts.start;
          state.goal = pts.goal;
          state.checkpoints = [];
          state.grid = ALGO.generateMaze(state.mazeType, rows, cols, state.start, state.goal, state.geometry);
          syncDropdownUI('size', val, SIZE_LABELS);
          syncControlsUI();
          buildArena();
          saveState(true);
          AUDIO.maze();
        }
      });
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.pf-dropdown')) closeAllDropdowns();
    });

    el.btnGenerateMaze.addEventListener('click', () => {
      pushGridHistory();
      state.grid = ALGO.generateMaze(state.mazeType, state.rows, state.cols, state.start, state.goal, state.geometry);
      ALGO.ensureEndpointsClear(state.grid, state.start, state.goal, state.geometry, state.checkpoints);
      resetPathsOnly();
      saveState(true);
      AUDIO.maze();
      showToast('Nuevo laberinto generado.');
    });

    el.chkDiagonals.addEventListener('change', (e) => {
      state.allowDiagonals = e.target.checked;
      resetPathsOnly();
      saveState(true);
      AUDIO.click();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.pointerLockElement) {
          if (typeof document.exitPointerLock === 'function') document.exitPointerLock();
          return;
        }
        if (performance.now() - lastPointerUnlockAt < 350) {
          return;
        }
        if (viewer3dOpen) {
          closeViewer3D();
        } else if (el.shareModal && !el.shareModal.classList.contains('hidden')) {
          closeShareModal();
        } else if (el.challengesModal && !el.challengesModal.classList.contains('hidden')) {
          closeChallengesModal();
        } else if (el.guideModal && !el.guideModal.classList.contains('hidden')) {
          closeGuideModal();
        } else {
          closeAllDropdowns();
        }
        return;
      }
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable);
      if (editing) return;

      if (viewer3dOpen) {
        const keyLower = e.key.toLowerCase();
        if (e.code === 'Space' && tag !== 'BUTTON') {
          e.preventDefault();
          if (viewer3dCtrl) {
            if (viewer3dMode === 'game') {
              if (!el.viewer3dGoalBanner || el.viewer3dGoalBanner.classList.contains('hidden')) {
                viewer3dCtrl.triggerJump();
              }
            } else {
              hideViewer3DGoalBanner();
              viewer3dCtrl.setPlaying(!viewer3dPlaying);
            }
          }
        } else if (keyLower === 'c' && viewer3dCtrl && viewer3dMode === 'game') {
          e.preventDefault();
          viewer3dPerspective = viewer3dCtrl.toggleGamePerspective();
          updateViewer3DModeUI();
          AUDIO.click();
        } else if (keyLower === 'r' && viewer3dCtrl) {
          e.preventDefault();
          hideViewer3DGoalBanner();
          if (viewer3dMode === 'game') {
            viewer3dCtrl.startGameFromBeginning();
          } else {
            viewer3dCtrl.resetOrbsAndReplay();
            viewer3dCtrl.setPlaying(false);
          }
          AUDIO.click();
        } else if (keyLower === 'f') {
          e.preventDefault();
          toggleViewer3DFullscreen();
          AUDIO.click();
        } else if (keyLower === 'm' && viewer3dCtrl) {
          e.preventDefault();
          viewer3dCtrl.toggleMinimapMode();
          updateViewer3DModeUI();
          AUDIO.click();
        } else if (keyLower === 'v' && viewer3dCtrl) {
          e.preventDefault();
          viewer3dMode = viewer3dMode === 'orbit' ? 'tour' : (viewer3dMode === 'tour' ? 'game' : 'orbit');
          hideViewer3DGoalBanner();
          if (viewer3dMode === 'tour') {
            viewer3dCtrl.setCameraMode('tour');
            if (viewer3dLastTotal > 1) viewer3dCtrl.setPlaying(true);
          } else if (viewer3dMode === 'game') {
            viewer3dCtrl.setPlaying(false);
            viewer3dCtrl.setCameraMode('game');
            viewer3dCtrl.setMinimapMode('radar');
          } else {
            viewer3dCtrl.setPlaying(false);
            viewer3dCtrl.setCameraMode('orbit');
          }
          updateViewer3DModeUI();
          if (AUDIO && typeof AUDIO.whoosh3d === 'function') AUDIO.whoosh3d();
        } else if (keyLower === 'o' && viewer3dCtrl) {
          e.preventDefault();
          viewer3dShowVisited = !viewer3dShowVisited;
          viewer3dCtrl.setShowVisited(viewer3dShowVisited);
          updateViewer3DModeUI();
          AUDIO.click();
        } else if (e.key === '+' || e.key === '=' || e.key === ']') {
          e.preventDefault();
          updateViewer3DSpeedUI(viewer3dSpeed + 0.25);
        } else if (e.key === '-' || e.key === '_' || e.key === '[') {
          e.preventDefault();
          updateViewer3DSpeedUI(viewer3dSpeed - 0.25);
        } else if (e.key >= '1' && e.key <= '6') {
          const presets = [0.25, 0.5, 1, 2, 3.5, 5];
          updateViewer3DSpeedUI(presets[Number(e.key) - 1]);
          AUDIO.click();
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' && tag !== 'BUTTON') {
        e.preventDefault();
        toggleRunPause();
      } else if (mod && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoGrid();
      } else if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) {
        e.preventDefault();
        redoGrid();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        resetPathsOnly();
        AUDIO.click();
      }
    });

    let resizeTimer = null;
    const scheduleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = null;
        resizeAndDrawAll();
        if (viewer3dOpen && viewer3dCtrl) viewer3dCtrl.resize();
      }, 90);
    };
    window.addEventListener('resize', scheduleResize);
    window.addEventListener('orientationchange', scheduleResize);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', scheduleResize);
    }
  }

  function init() {
    loadInitialState();
    const loadedFromHash = tryLoadFromUrlHash(true);
    syncControlsUI();
    bindEvents();
    buildArena();
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    if (!loadedFromHash) {
      syncFromCloud();
    }
  }

  window.addEventListener('DOMContentLoaded', init);
})();
