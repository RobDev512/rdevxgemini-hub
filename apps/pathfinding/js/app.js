/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v1.0 · APP PRINCIPAL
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

  const SPEED_CONFIG = {
    slow: { stepsPerFrame: 1, intervalMs: 65 },
    normal: { stepsPerFrame: 2, intervalMs: 0 },
    fast: { stepsPerFrame: 7, intervalMs: 0 },
    turbo: { stepsPerFrame: 32, intervalMs: 0 },
  };

  const state = {
    mode: 'race',
    selectedAlgo: 'astar',
    raceAlgos: ['astar', 'dijkstra', 'bfs'],
    tool: 'wall',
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
    racers: [], // [{ algoId, trace, eventIdx, cellState, visitOrder, pathReveal, finished, found, finishRank, canvas, ctx, els }]
    finishCounter: 0,
    activePointer: null, // { mode: 'draw' | 'start' | 'goal', drawVal, lastKey }
  };

  const el = {
    toastContainer: document.getElementById('toast-container'),
    btnRunPause: document.getElementById('btn-run-pause'),
    runIcon: document.getElementById('run-icon'),
    runLabel: document.getElementById('run-label'),
    btnStep: document.getElementById('btn-step'),
    btnClearPath: document.getElementById('btn-clear-path'),
    btnClearAll: document.getElementById('btn-clear-all'),
    btnExportPng: document.getElementById('btn-export-png'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    modeRaceBtn: document.getElementById('mode-race-btn'),
    modeSingleBtn: document.getElementById('mode-single-btn'),
    algoHint: document.getElementById('algo-hint'),
    algoChips: document.getElementById('algo-chips'),
    mazeTypeSelect: document.getElementById('maze-type-select'),
    btnGenerateMaze: document.getElementById('btn-generate-maze'),
    speedSelect: document.getElementById('speed-select'),
    sizeSelect: document.getElementById('size-select'),
    chkDiagonals: document.getElementById('chk-diagonals'),

    arenaContainer: document.getElementById('arena-container'),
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
      selectedAlgo: state.selectedAlgo,
      raceAlgos: state.raceAlgos,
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
      rows: state.rows,
      cols: state.cols,
      start: state.start,
      goal: state.goal,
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
      state.rows = snap.rows;
      state.cols = snap.cols;
      state.start = snap.start;
      state.goal = snap.goal;
      state.grid = snap.grid;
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
    state.grid = data.grid.map((row) => row.map((v) => (v === 1 || v === 2 ? v : 0)));
    if (data.mode === 'single' || data.mode === 'race') state.mode = data.mode;
    if (data.selectedAlgo && ALGO.ALGO_META[data.selectedAlgo]) state.selectedAlgo = data.selectedAlgo;
    if (Array.isArray(data.raceAlgos)) {
      const valid = data.raceAlgos.filter((id) => Boolean(ALGO.ALGO_META[id])).slice(0, 4);
      if (valid.length >= 2) state.raceAlgos = valid;
    }
    if (data.mazeType) state.mazeType = data.mazeType;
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
    ALGO.ensureEndpointsClear(state.grid, state.start, state.goal);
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
      state.grid = ALGO.generateMaze(state.mazeType, state.rows, state.cols, state.start, state.goal);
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
    } else if (sim.running && sim.paused) {
      el.runIcon.innerHTML = ICON_PLAY;
      el.runLabel.textContent = 'Reanudar';
    } else {
      el.runIcon.innerHTML = ICON_PLAY;
      el.runLabel.textContent = 'Iniciar';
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
    el.algoHint.textContent = isRace ? 'Compiten (2–4):' : 'Algoritmo:';
    el.algoChips.innerHTML = ALGO.ALGO_ORDER.map((id) => {
      const m = ALGO.ALGO_META[id];
      const active = isRace ? state.raceAlgos.includes(id) : state.selectedAlgo === id;
      const borderStyle = active ? `border-color:${m.color};` : '';
      return `
        <button
          type="button"
          data-algo-chip="${id}"
          class="algo-chip ${active ? 'algo-chip-active' : ''} px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          style="${borderStyle}"
          title="${escapeHtml(m.desc)}"
        >
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${m.color}; ${active ? `box-shadow:0 0 8px ${m.color};` : ''}"></span>
          <span>${escapeHtml(m.short)}</span>
        </button>
      `;
    }).join('');
  }

  function syncControlsUI() {
    const isRace = state.mode === 'race';
    el.modeRaceBtn.className = isRace
      ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold transition inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow'
      : 'px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 text-slate-400 hover:text-white';
    el.modeSingleBtn.className = !isRace
      ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold transition inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow'
      : 'px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 text-slate-400 hover:text-white';

    renderAlgoChips();

    document.querySelectorAll('[data-tool]').forEach((btn) => {
      const t = btn.getAttribute('data-tool');
      btn.classList.remove('tool-pill-active', 'tool-pill-weight-active');
      if (t === state.tool) {
        btn.classList.add(t === 'weight' ? 'tool-pill-weight-active' : 'tool-pill-active');
      }
    });

    el.mazeTypeSelect.value = state.mazeType;
    el.speedSelect.value = state.speed;
    const sizeVal = `${state.cols}x${state.rows}`;
    if (Array.from(el.sizeSelect.options).some((o) => o.value === sizeVal)) {
      el.sizeSelect.value = sizeVal;
    }
    el.chkDiagonals.checked = state.allowDiagonals;
    updateSoundUI();
    updateRunButtonUI();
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

  function makeEmptyRacerState(algoId, cardEl) {
    const total = state.rows * state.cols;
    return {
      algoId,
      trace: null,
      eventIdx: 0,
      cellState: new Uint8Array(total), // 0 untouched, 1 frontier, 2 visited
      visitOrder: new Float32Array(total),
      visitedLive: 0,
      pathReveal: 0,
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
      return `
        <article data-racer-card="${id}" class="racer-card glass-card rounded-2xl p-3 sm:p-4 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-3 h-3 rounded-full shrink-0" style="background:${m.color}; box-shadow:0 0 10px ${m.color};"></span>
              <div class="min-w-0">
                <h2 class="text-sm font-black text-white leading-tight truncate">${escapeHtml(m.name)}</h2>
                <p class="text-[10px] text-slate-400 truncate">${escapeHtml(m.weighted ? 'Considera peso ×5' : 'Ignora peso ×5')} · ${escapeHtml(m.optimal ? 'Óptimo' : 'Heurístico')}</p>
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
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    sim.racers.forEach((racer) => {
      const parentW = Math.max(240, racer.cardEl.clientWidth - 32);
      const cellPx = Math.max(10, Math.min(34, Math.floor(parentW / state.cols)));
      const cssW = cellPx * state.cols;
      const cssH = cellPx * state.rows;
      racer.canvas.width = Math.round(cssW * dpr);
      racer.canvas.height = Math.round(cssH * dpr);
      racer.canvas.style.aspectRatio = `${state.cols} / ${state.rows}`;
      racer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      racer.cellPx = cellPx;
      racer.cssW = cssW;
      racer.cssH = cssH;
      drawRacer(racer);
    });
  }

  function drawRacer(racer) {
    const { ctx, cellPx, cssW, cssH, algoId, cellState, visitOrder, trace, pathReveal } = racer;
    const meta = ALGO.ALGO_META[algoId];
    const rows = state.rows;
    const cols = state.cols;
    const maxVisit = Math.max(1, racer.visitedLive);

    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, cssW, cssH);

    // Draw grid cells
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
        }

        const st = cellState[idx];
        if (st === 2) {
          const freshness = Math.min(1, visitOrder[idx] / maxVisit);
          ctx.globalAlpha = 0.48 + freshness * 0.52;
          ctx.fillStyle = meta.visitedColor;
          ctx.fillRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
          ctx.globalAlpha = 1;
        } else if (st === 1) {
          ctx.fillStyle = meta.frontierColor;
          ctx.fillRect(x + 1, y + 1, Math.max(0, cellPx - 2), Math.max(0, cellPx - 2));
        }
      }
    }

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 0.75;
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

    // Neon yellow shortest path
    if (trace && trace.found && pathReveal > 1) {
      const count = Math.min(trace.path.length, Math.floor(pathReveal));
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(2.6, cellPx * 0.34);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = Math.max(8, cellPx * 0.75);
      ctx.beginPath();
      for (let i = 0; i < count; i += 1) {
        const px = trace.path[i].c * cellPx + cellPx / 2;
        const py = trace.path[i].r * cellPx + cellPx / 2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      // Bright core line
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = Math.max(1.2, cellPx * 0.14);
      ctx.stroke();
      ctx.restore();
    }

    // Start marker (emerald)
    const sx = state.start.c * cellPx + cellPx / 2;
    const sy = state.start.r * cellPx + cellPx / 2;
    const rad = Math.max(4, cellPx * 0.38);
    ctx.save();
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#052e16';
    ctx.beginPath();
    ctx.moveTo(sx - rad * 0.28, sy - rad * 0.42);
    ctx.lineTo(sx + rad * 0.48, sy);
    ctx.lineTo(sx - rad * 0.28, sy + rad * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Goal marker (rose target)
    const gx = state.goal.c * cellPx + cellPx / 2;
    const gy = state.goal.r * cellPx + cellPx / 2;
    ctx.save();
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(gx, gy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.arc(gx, gy, rad * 0.42, 0, Math.PI * 2);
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
      racer.pathReveal = 0;
      racer.finished = false;
      racer.found = false;
      racer.finishRank = 0;
      racer.cardEl.classList.remove('racer-winner');
      racer.badgeEl.className = 'hidden';
      racer.badgeEl.textContent = '';
      racer.visitedEl.textContent = '0';
      racer.stepsEl.textContent = '—';
      racer.costEl.textContent = '—';
      racer.statusEl.textContent = 'Listo';
      racer.statusEl.className = 'text-[10px] font-extrabold text-slate-300 truncate';
      drawRacer(racer);
    });
  }

  function prepareTraces() {
    sim.finishCounter = 0;
    sim.racers.forEach((racer) => {
      racer.trace = ALGO.computeTrace(racer.algoId, state.grid, state.start, state.goal, state.allowDiagonals);
      racer.eventIdx = 0;
      racer.cellState.fill(0);
      racer.visitOrder.fill(0);
      racer.visitedLive = 0;
      racer.pathReveal = 0;
      racer.finished = false;
      racer.found = false;
      racer.finishRank = 0;
      racer.cardEl.classList.remove('racer-winner');
      racer.badgeEl.className = 'hidden';
      racer.statusEl.textContent = 'Buscando';
      racer.statusEl.className = 'text-[10px] font-extrabold text-cyan-300 truncate';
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
        const idx = ev.r * cols + ev.c;
        if (ev.type === 'frontier') {
          if (racer.cellState[idx] === 0) racer.cellState[idx] = 1;
        } else {
          racer.cellState[idx] = 2;
          racer.visitedLive += 1;
          racer.visitOrder[idx] = racer.visitedLive;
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

  function renderRaceSummary() {
    if (state.mode !== 'race' || sim.racers.length < 2) {
      el.raceSummary.classList.add('hidden');
      return;
    }
    const sorted = sim.racers.slice().sort((a, b) => {
      if (a.found && !b.found) return -1;
      if (!a.found && b.found) return 1;
      return (a.finishRank || 99) - (b.finishRank || 99);
    });
    const bestCost = sorted.reduce((acc, r) => (r.found && r.trace.pathCost < acc ? r.trace.pathCost : acc), Infinity);
    const fewestVisited = sorted.reduce((acc, r) => (r.trace && r.trace.visitedCount < acc ? r.trace.visitedCount : acc), Infinity);

    const rowsHtml = sorted.map((r) => {
      const m = ALGO.ALGO_META[r.algoId];
      const costTag = r.found && r.trace.pathCost === bestCost
        ? '<span class="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">Óptimo</span>'
        : '';
      const effTag = r.trace && r.trace.visitedCount === fewestVisited
        ? '<span class="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">Menos nodos</span>'
        : '';
      return `
        <tr class="border-t border-slate-800/80 text-xs">
          <td class="py-2 pr-2 font-black ${r.finishRank === 1 ? 'text-yellow-300' : 'text-slate-400'} tabular-nums">${r.found ? `#${r.finishRank}` : '—'}</td>
          <td class="py-2 pr-3 font-bold text-white whitespace-nowrap">
            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${m.color};"></span>${escapeHtml(m.name)}</span>
          </td>
          <td class="py-2 pr-3 text-cyan-200 font-bold tabular-nums whitespace-nowrap">${r.trace ? r.trace.visitedCount : 0}${effTag}</td>
          <td class="py-2 pr-3 text-yellow-200 font-bold tabular-nums">${r.found ? r.trace.pathLength : '—'}</td>
          <td class="py-2 pr-3 text-amber-200 font-bold tabular-nums whitespace-nowrap">${r.found ? r.trace.pathCost : '∞'}${costTag}</td>
          <td class="py-2 text-slate-400 text-[11px] hidden md:table-cell">${escapeHtml(m.desc)}</td>
        </tr>
      `;
    }).join('');

    el.raceSummary.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-black text-white flex items-center gap-2">
          <svg class="w-4 h-4 text-yellow-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
          <span>Resultados de la Carrera</span>
        </h3>
        <span class="text-[11px] font-semibold text-slate-400">Cuadrícula ${state.cols} × ${state.rows}${state.allowDiagonals ? ' · 8 direcciones' : ' · 4 direcciones'}</span>
      </div>
      <div class="overflow-x-auto custom-scroll">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              <th class="pb-2 pr-2">#</th>
              <th class="pb-2 pr-3">Algoritmo</th>
              <th class="pb-2 pr-3">Visitados</th>
              <th class="pb-2 pr-3">Pasos</th>
              <th class="pb-2 pr-3">Costo</th>
              <th class="pb-2 hidden md:table-cell">Comportamiento</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    el.raceSummary.classList.remove('hidden');
  }

  function tickLoop(now) {
    if (!sim.running || sim.paused) return;
    const cfg = SPEED_CONFIG[state.speed] || SPEED_CONFIG.normal;
    if (cfg.intervalMs > 0 && now - sim.lastFrameAt < cfg.intervalMs) {
      sim.rafId = requestAnimationFrame(tickLoop);
      return;
    }
    sim.lastFrameAt = now;

    let anyActive = false;
    let maxRatio = 0;
    sim.racers.forEach((racer) => {
      const stillGoing = advanceRacerSteps(racer, cfg.stepsPerFrame);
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

  function stepOnce() {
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
      if (advanceRacerSteps(racer, 1)) anyActive = true;
    });
    AUDIO.step(0.5);
    if (!anyActive) {
      sim.running = false;
      sim.paused = false;
      updateRunButtonUI();
      renderRaceSummary();
    }
  }

  function pointerToCell(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor(((clientX - rect.left) / rect.width) * state.cols);
    const r = Math.floor(((clientY - rect.top) / rect.height) * state.rows);
    if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return null;
    return { r, c };
  }

  function handleCellInteraction(cell) {
    if (!cell || !sim.activePointer) return;
    const ap = sim.activePointer;
    const cellKey = `${cell.r},${cell.c}`;
    if (ap.lastKey === cellKey) return;
    ap.lastKey = cellKey;

    if (ap.mode === 'start') {
      if (cell.r === state.goal.r && cell.c === state.goal.c) return;
      if (state.grid[cell.r][cell.c] === 1) return;
      state.start = { r: cell.r, c: cell.c };
      resetPathsOnly();
      saveState(true);
      return;
    }

    if (ap.mode === 'goal') {
      if (cell.r === state.start.r && cell.c === state.start.c) return;
      if (state.grid[cell.r][cell.c] === 1) return;
      state.goal = { r: cell.r, c: cell.c };
      resetPathsOnly();
      saveState(true);
      return;
    }

    if ((cell.r === state.start.r && cell.c === state.start.c) || (cell.r === state.goal.r && cell.c === state.goal.c)) {
      return;
    }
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
        const cell = pointerToCell(cv, e.clientX, e.clientY);
        if (!cell) return;
        pushGridHistory();
        if (cell.r === state.start.r && cell.c === state.start.c) {
          sim.activePointer = { mode: 'start', drawVal: 0, lastKey: null };
        } else if (cell.r === state.goal.r && cell.c === state.goal.c) {
          sim.activePointer = { mode: 'goal', drawVal: 0, lastKey: null };
        } else {
          const targetVal = state.tool === 'erase' ? 0 : (state.tool === 'weight' ? 2 : 1);
          const actualVal = state.grid[cell.r][cell.c] === targetVal && targetVal !== 0 ? 0 : targetVal;
          sim.activePointer = { mode: 'draw', drawVal: actualVal, lastKey: null };
        }
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        handleCellInteraction(cell);
      });

      cv.addEventListener('pointermove', (e) => {
        if (!sim.activePointer) return;
        handleCellInteraction(pointerToCell(cv, e.clientX, e.clientY));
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
    const tileW = 540;
    const tileH = Math.round(tileW * (state.rows / state.cols));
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

    // Header
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillText('Carrera de Algoritmos en Laberintos · RDev × Gemini', outerPad, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillText(`Cuadrícula ${state.cols} × ${state.rows}${state.allowDiagonals ? ' · Diagonales' : ' · 4 direcciones'} · Camino más corto en amarillo neón`, outerPad, 66);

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
      ctx.font = '700 13px Inter, system-ui, sans-serif';
      const statsText = `Visitados: ${racer.visitedLive}  ·  Pasos: ${racer.found ? racer.trace.pathLength : '—'}  ·  Costo: ${racer.found ? racer.trace.pathCost : '—'}`;
      const metricsW = ctx.measureText(statsText).width;
      ctx.fillText(statsText, x + cardPad + tileW - metricsW, y + 31);

      ctx.drawImage(racer.canvas, x + cardPad, y + cardTitleH, tileW, tileH);
    });

    const link = document.createElement('a');
    link.download = 'carrera-laberintos-rdev.png';
    link.href = out.toDataURL('image/png');
    link.click();
    AUDIO.click();
    showToast('Imagen PNG HD descargada.');
  }

  function bindEvents() {
    el.btnRunPause.addEventListener('click', toggleRunPause);
    el.btnStep.addEventListener('click', stepOnce);
    el.btnClearPath.addEventListener('click', () => {
      resetPathsOnly();
      AUDIO.click();
    });
    el.btnClearAll.addEventListener('click', () => {
      pushGridHistory();
      state.grid = ALGO.createEmptyGrid(state.rows, state.cols);
      resetPathsOnly();
      saveState(true);
      AUDIO.click();
      showToast('Tablero limpio. Dibuja muros o genera un laberinto.');
    });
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

    el.algoChips.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-algo-chip]');
      if (!chip) return;
      const id = chip.getAttribute('data-algo-chip');
      if (state.mode === 'single') {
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

    el.mazeTypeSelect.addEventListener('change', (e) => {
      state.mazeType = e.target.value;
      saveState(true);
    });

    el.btnGenerateMaze.addEventListener('click', () => {
      pushGridHistory();
      state.mazeType = el.mazeTypeSelect.value;
      state.grid = ALGO.generateMaze(state.mazeType, state.rows, state.cols, state.start, state.goal);
      resetPathsOnly();
      saveState(true);
      AUDIO.maze();
      showToast('Nuevo laberinto generado.');
    });

    el.speedSelect.addEventListener('change', (e) => {
      state.speed = e.target.value;
      saveState(false);
    });

    el.sizeSelect.addEventListener('change', (e) => {
      const [cStr, rStr] = e.target.value.split('x');
      const cols = parseInt(cStr, 10);
      const rows = parseInt(rStr, 10);
      if (!cols || !rows) return;
      state.cols = cols;
      state.rows = rows;
      const pts = defaultEndpoints(rows, cols);
      state.start = pts.start;
      state.goal = pts.goal;
      state.grid = ALGO.generateMaze(state.mazeType, rows, cols, state.start, state.goal);
      buildArena();
      saveState(true);
      AUDIO.maze();
    });

    el.chkDiagonals.addEventListener('change', (e) => {
      state.allowDiagonals = e.target.checked;
      resetPathsOnly();
      saveState(true);
      AUDIO.click();
    });

    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable);
      if (editing) return;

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
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resizeAndDrawAll, 120);
    });
  }

  function init() {
    loadInitialState();
    syncControlsUI();
    bindEvents();
    buildArena();
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    syncFromCloud();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
