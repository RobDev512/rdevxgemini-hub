/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v1.1 · APP PRINCIPAL
 * - 20 componentes: compuertas, MUX 2:1, Flip-Flops (D, JK, T), CNT4, 7-SEG
 * - Cableado por arrastre o clic, tramos movibles, colores y etiquetas editables
 * - Puntos de unión eléctricos, arquitos de cruce y ruteo anti-solapamiento
 * - Modo Cuadrícula / Movimiento Libre y lienzo ampliado (6000 × 4000)
 * - Auto-Sync Admin en Google Sheets (App_logicgates)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_logicgates_v1';
  const MAX_HISTORY = 50;
  const WORLD_W = 6000;
  const WORLD_H = 4000;
  const GRID_STEP = 12;
  const VISUAL_GRID = 24;
  const CORNER_R = 8;
  const BRIDGE_R = 7;
  const CIRCUITS = window.LOGIC_CIRCUITS;
  const AUDIO = window.LOGIC_AUDIO;
  const SCOPE = window.LOGIC_SCOPE;
  const CHALLENGES = window.LOGIC_CHALLENGES;
  const EXPORT = window.LOGIC_EXPORT;
  const CLOCK_FREQS = [0.5, 1, 2, 4];

  const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

  const WIRE_COLORS = {
    auto: { on: '#34d399', off: '#475569', glow: 'rgba(52, 211, 153, 0.75)', label: 'Automático' },
    cyan: { on: '#22d3ee', off: '#1e5266', glow: 'rgba(34, 211, 238, 0.78)', label: 'Cian' },
    amber: { on: '#fbbf24', off: '#785016', glow: 'rgba(251, 191, 36, 0.78)', label: 'Ámbar' },
    rose: { on: '#fb7185', off: '#7f2438', glow: 'rgba(251, 113, 133, 0.78)', label: 'Rosa' },
    violet: { on: '#a78bfa', off: '#4c2c85', glow: 'rgba(167, 139, 250, 0.78)', label: 'Violeta' },
    slate: { on: '#f8fafc', off: '#64748b', glow: 'rgba(248, 250, 252, 0.7)', label: 'Blanco' },
  };

  function hexToRgb(hex) {
    const h = String(hex || '').trim().replace('#', '');
    if (h.length !== 6) return { r: 34, g: 211, b: 238 };
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return { r: 34, g: 211, b: 238 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function darkenHex(hex, factor) {
    const { r, g, b } = hexToRgb(hex);
    const f = Math.max(0.15, Math.min(1, factor == null ? 0.38 : factor));
    const to2 = (v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }

  function getWireStyle(wire, isOn) {
    const raw = wire && typeof wire.color === 'string' ? wire.color.trim() : '';
    if (HEX_COLOR_RE.test(raw)) {
      const { r, g, b } = hexToRgb(raw);
      return {
        key: raw.toLowerCase(),
        isCustom: true,
        stroke: isOn ? raw : darkenHex(raw, 0.38),
        glow: isOn ? `rgba(${r}, ${g}, ${b}, 0.78)` : null,
      };
    }
    const key = raw && WIRE_COLORS[raw] ? raw : 'auto';
    const pal = WIRE_COLORS[key];
    return {
      key,
      isCustom: false,
      stroke: isOn ? pal.on : pal.off,
      glow: isOn ? pal.glow : null,
    };
  }

  function getIcAccent(color) {
    const c = String(color || '').trim();
    if (HEX_COLOR_RE.test(c)) return c;
    return IC_DOT_COLORS[c] || '#22d3ee';
  }

  const GRID_STEPS = [24, 12, 6, 2];
  const GRID_UNITS = {
    px: { label: 'px', factor: 1, values: [1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 48] },
    mm: { label: 'mm', factor: 3.78, values: [1, 2, 2.54, 4, 5, 10] },
    cm: { label: 'cm', factor: 37.8, values: [0.25, 0.5, 1, 2] },
    mil: { label: 'mil', factor: 0.096, values: [25, 50, 100, 200, 250] },
  };
  const state = {
    nodes: [],
    wires: [],
    customChips: cloneDeep(CIRCUITS.DEFAULT_CHIPS),
    soundEnabled: true,
    clockRunning: true,
    clockFreqHz: 1,
    clockState: 0,
    presetId: 'half_adder',
    snapToGrid: true,
    gridStep: 12,
    gridUnit: 'px',
    gridSizeValue: 12,
    powerMode: false,
    completedChallenges: [],
  };

  function getEffectiveGridStepPx() {
    const unitCfg = GRID_UNITS[state.gridUnit] || GRID_UNITS.px;
    const val = Number(state.gridSizeValue) || 12;
    return Math.max(1, val * unitCfg.factor);
  }

  function getNodeDef(node) {
    return CIRCUITS.getNodeDef(node, state.customChips);
  }

  function mergeWithDefaultChips(list) {
    const out = cloneDeep(CIRCUITS.DEFAULT_CHIPS);
    const seen = new Set(out.map((c) => c.id));
    if (Array.isArray(list)) {
      list.forEach((c) => {
        if (c && c.id && !seen.has(c.id)) {
          seen.add(c.id);
          out.push(cloneDeep(c));
        }
      });
    }
    return out;
  }

  let lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
  let clockTimer = null;

  // Selection & Undo/Redo
  const selectedIds = new Set();
  let selectedWireId = null;
  let editingNodeId = null;
  const undoStack = [];
  const redoStack = [];

  // Interactive wiring (works for click-click AND drag-drop, either out->in or in->out)
  let pendingWire = null; // { anchorSide: 'out'|'in', nodeId, pinIdx, cursorX, cursorY }
  let activeWireDrag = null; // { anchorSide, nodeId, pinIdx, pointerId, startClientX, startClientY, moved }

  // Multi-node drag, wire segment drag & marquee selection
  let draggingGroup = null; // { pointerId, startClientX, startClientY, origins: Map<id,{x,y}>, moved }
  let draggingWire = null; // { wireId, segIdx, isHoriz, initialPts, startClientX, startClientY, pointerId, moved, historyPushed }
  let marquee = null; // { pointerId, startClientX, startClientY, rect }
  let chipScope = 'all'; // 'all' | 'sel'
  let chipColor = 'cyan';
  let lastWireInfos = [];
  let lastNodeClick = { id: null, at: 0 };
  let clipboard = null; // { nodes: [], wires: [] }
  const inspectStack = []; // [{ name, nodes, wires, presetId }]
  let activeAnalysisTab = 'truth'; // 'truth' | 'kmap'
  let kmapOutputIdx = 0;
  let kmapHighlightGroup = -1;
  let lastTruthTable = null;
  let lastKmapResult = null;
  let scopeOpen = false;
  let scopePaused = false;
  let scopeState = SCOPE ? SCOPE.createScopeState() : { tick: 0, channels: [], samples: [] };
  const scopeSelectedKeys = new Set();
  let scopeHoverIdx = -1;
  let activeChallengeId = null;
  let challengeFilter = 'all';
  let activeChallengeBackup = null;
  let activeChallengeHintOpen = false;
  let activeChallengeResult = null;
  const activeKeyHoldIds = new Set();
  const prevBuzzerState = Object.create(null);
  let capturingHotkeyForNodeId = null;
  let activeExportTab = 'json';
  let colorPickerOpen = false;
  let labelEditCancel = false;

  function isColorPickerActive() {
    const ae = document.activeElement;
    return Boolean(colorPickerOpen || (ae && ae.tagName === 'INPUT' && ae.type === 'color'));
  }

  const camera = {
    x: 24,
    y: 24,
    scale: 1,
    panning: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  };

  const el = {
    toastContainer: document.getElementById('toast-container'),
    btnTruthTable: document.getElementById('btn-truth-table'),
    btnUndo: document.getElementById('btn-undo'),
    btnRedo: document.getElementById('btn-redo'),
    btnFit: document.getElementById('btn-fit'),
    btnExportPng: document.getElementById('btn-export-png'),
    btnClearAll: document.getElementById('btn-clear-all'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    presetDropdown: document.getElementById('preset-dropdown'),
    presetTrigger: document.getElementById('preset-trigger'),
    presetTriggerLabel: document.getElementById('preset-trigger-label'),
    presetMenu: document.getElementById('preset-menu'),
    btnLoadPreset: document.getElementById('btn-load-preset'),
    btnOpenChips: document.getElementById('btn-open-chips'),
    btnOscilloscope: document.getElementById('btn-oscilloscope'),
    btnChallenges: document.getElementById('btn-challenges'),
    challengesProgressBadge: document.getElementById('challenges-progress-badge'),
    btnExportCode: document.getElementById('btn-export-code'),
    btnMobileControls: document.getElementById('btn-mobile-controls'),
    toolbarExtraControls: document.getElementById('toolbar-extra-controls'),
    btnModeGrid: document.getElementById('btn-mode-grid'),
    btnModeFree: document.getElementById('btn-mode-free'),
    btnPowerMode: document.getElementById('btn-power-mode'),
    gridSizeDropdown: document.getElementById('grid-size-dropdown'),
    gridSizeTrigger: document.getElementById('grid-size-trigger'),
    gridSizeLabel: document.getElementById('grid-size-label'),
    gridSizeMenu: document.getElementById('grid-size-menu'),
    gridUnitDropdown: document.getElementById('grid-unit-dropdown'),
    gridUnitTrigger: document.getElementById('grid-unit-trigger'),
    gridUnitLabel: document.getElementById('grid-unit-label'),
    gridUnitMenu: document.getElementById('grid-unit-menu'),
    gridStepGroup: document.getElementById('grid-step-group'),
    btnClockToggle: document.getElementById('btn-clock-toggle'),
    btnClockFreq: document.getElementById('btn-clock-freq'),
    clockDot: document.getElementById('clock-dot'),
    clockLabel: document.getElementById('clock-label'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    zoomLabel: document.getElementById('zoom-label'),
    paletteTabs: document.getElementById('palette-tabs'),
    paletteBar: document.getElementById('palette-bar'),

    stage: document.getElementById('logic-stage'),
    world: document.getElementById('logic-world'),
    wiresSvg: document.getElementById('logic-wires-svg'),
    nodesLayer: document.getElementById('logic-nodes-layer'),
    wiringBanner: document.getElementById('wiring-banner'),
    selectionMarquee: document.getElementById('selection-marquee'),
    inspectBanner: document.getElementById('inspect-banner'),
    inspectBannerText: document.getElementById('inspect-banner-text'),
    btnExitInspect: document.getElementById('btn-exit-inspect'),
    challengeBanner: document.getElementById('challenge-banner'),
    challengeBannerDiff: document.getElementById('challenge-banner-diff'),
    challengeBannerTitle: document.getElementById('challenge-banner-title'),
    challengeBannerAllowed: document.getElementById('challenge-banner-allowed'),
    challengeBannerObj: document.getElementById('challenge-banner-obj'),
    btnChallengeHint: document.getElementById('btn-challenge-hint'),
    btnChallengeReset: document.getElementById('btn-challenge-reset'),
    btnChallengeVerify: document.getElementById('btn-challenge-verify'),
    btnChallengeExit: document.getElementById('btn-challenge-exit'),
    challengeHintText: document.getElementById('challenge-hint-text'),
    challengeResultBar: document.getElementById('challenge-result-bar'),
    challengesModal: document.getElementById('challenges-modal'),
    challengesModalProgress: document.getElementById('challenges-modal-progress'),
    challengesCloseX: document.getElementById('challenges-close-x'),
    challengesCloseBtn: document.getElementById('challenges-close-btn'),
    challengesGrid: document.getElementById('challenges-grid'),
    oscilloscopePanel: document.getElementById('oscilloscope-panel'),
    scopeCanvas: document.getElementById('scope-canvas'),
    scopeChannels: document.getElementById('scope-channels'),
    scopeReadout: document.getElementById('scope-readout'),
    btnScopePause: document.getElementById('btn-scope-pause'),
    btnScopeStep: document.getElementById('btn-scope-step'),
    btnScopeClear: document.getElementById('btn-scope-clear'),
    btnScopeClose: document.getElementById('btn-scope-close'),
    wireToolbar: document.getElementById('wire-toolbar'),
    wireColorRgb: document.getElementById('wire-color-rgb'),
    btnWireReset: document.getElementById('btn-wire-reset'),
    btnWireDelete: document.getElementById('btn-wire-delete'),
    nodeToolbar: document.getElementById('node-toolbar'),

    chipModal: document.getElementById('chip-modal'),
    chipCloseX: document.getElementById('chip-close-x'),
    chipCloseBtn: document.getElementById('chip-close-btn'),
    chipNameInput: document.getElementById('chip-name-input'),
    chipTitleInput: document.getElementById('chip-title-input'),
    chipScopeAll: document.getElementById('chip-scope-all'),
    chipScopeSel: document.getElementById('chip-scope-sel'),
    chipColorRgb: document.getElementById('chip-color-rgb'),
    chipPreviewBox: document.getElementById('chip-preview-box'),
    chipFormError: document.getElementById('chip-form-error'),
    btnSaveChip: document.getElementById('btn-save-chip'),
    chipLibraryList: document.getElementById('chip-library-list'),

    exportModal: document.getElementById('export-modal'),
    exportCloseX: document.getElementById('export-close-x'),
    exportCloseBtn: document.getElementById('export-close-btn'),
    btnExpTabJson: document.getElementById('btn-exp-tab-json'),
    btnExpTabVerilog: document.getElementById('btn-exp-tab-verilog'),
    expPanelJson: document.getElementById('exp-panel-json'),
    expPanelVerilog: document.getElementById('exp-panel-verilog'),
    exportJsonText: document.getElementById('export-json-text'),
    exportJsonError: document.getElementById('export-json-error'),
    btnCopyJson: document.getElementById('btn-copy-json'),
    btnDownloadJson: document.getElementById('btn-download-json'),
    importJsonFile: document.getElementById('import-json-file'),
    btnImportJsonText: document.getElementById('btn-import-json-text'),
    exportVerilogName: document.getElementById('export-verilog-name'),
    exportVerilogStats: document.getElementById('export-verilog-stats'),
    exportVerilogCode: document.getElementById('export-verilog-code'),
    btnCopyVerilog: document.getElementById('btn-copy-verilog'),
    btnDownloadVerilog: document.getElementById('btn-download-verilog'),

    truthModal: document.getElementById('truth-modal'),
    truthCloseX: document.getElementById('truth-close-x'),
    truthCloseBtn: document.getElementById('truth-close-btn'),
    truthSubtitle: document.getElementById('truth-subtitle'),
    truthBody: document.getElementById('truth-body'),
    btnTabTruth: document.getElementById('btn-tab-truth'),
    btnTabKmap: document.getElementById('btn-tab-kmap'),
    kmapBody: document.getElementById('kmap-body'),
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function snapVal(v) {
    if (!state.snapToGrid) return Math.round(v);
    const step = getEffectiveGridStepPx();
    return Math.round(v / step) * step;
  }

  function clampNodeX(x) {
    return Math.max(-25000, Math.min(25000, x));
  }

  function clampNodeY(y) {
    return Math.max(-25000, Math.min(25000, y));
  }

  function clampWireX(x) {
    return Math.max(-25000, Math.min(25000, x));
  }

  function clampWireY(y) {
    return Math.max(-25000, Math.min(25000, y));
  }

  function renderGridDropdowns() {
    const unitCfg = GRID_UNITS[state.gridUnit] || GRID_UNITS.px;
    if (el.gridUnitLabel) el.gridUnitLabel.textContent = unitCfg.label;
    if (el.gridSizeLabel) el.gridSizeLabel.textContent = String(state.gridSizeValue);
    if (el.gridSizeMenu) {
      el.gridSizeMenu.innerHTML = unitCfg.values.map((val) => {
        const active = Math.abs(val - Number(state.gridSizeValue)) < 0.001;
        return `<button type="button" data-pick-grid-size="${val}" class="custom-dropdown-item ${active ? 'is-active' : ''}" role="option" aria-selected="${active}">${val}</button>`;
      }).join('');
    }
    if (el.gridUnitMenu) {
      el.gridUnitMenu.innerHTML = Object.keys(GRID_UNITS).map((u) => {
        const active = u === state.gridUnit;
        return `<button type="button" data-pick-grid-unit="${u}" class="custom-dropdown-item ${active ? 'is-active' : ''}" role="option" aria-selected="${active}">${GRID_UNITS[u].label}</button>`;
      }).join('');
    }
  }

  function closeGridDropdowns() {
    [
      [el.gridSizeDropdown, el.gridSizeMenu, el.gridSizeTrigger],
      [el.gridUnitDropdown, el.gridUnitMenu, el.gridUnitTrigger],
    ].forEach(([dd, menu, trig]) => {
      if (dd) dd.classList.remove('is-open');
      if (menu) menu.classList.add('hidden');
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
  }

  function updatePowerModeUI() {
    if (!el.btnPowerMode) return;
    el.btnPowerMode.classList.toggle('is-active', Boolean(state.powerMode));
    el.btnPowerMode.setAttribute('aria-pressed', String(Boolean(state.powerMode)));
    el.btnPowerMode.title = state.powerMode
      ? 'Modo Energía Realista: ACTIVO (LEDs y chips requieren VCC/GND)'
      : 'Modo Energía Realista: desactivado (clic para exigir VCC y GND en LEDs/chips)';
  }

  function updateMoveModeUI() {
    if (el.btnModeGrid) {
      el.btnModeGrid.classList.toggle('is-active', state.snapToGrid);
      el.btnModeGrid.setAttribute('aria-pressed', String(state.snapToGrid));
    }
    if (el.btnModeFree) {
      el.btnModeFree.classList.toggle('is-active', !state.snapToGrid);
      el.btnModeFree.setAttribute('aria-pressed', String(!state.snapToGrid));
    }
    if (el.gridSizeDropdown) el.gridSizeDropdown.classList.toggle('hidden', !state.snapToGrid);
    if (el.gridUnitDropdown) el.gridUnitDropdown.classList.toggle('hidden', !state.snapToGrid);
    if (!state.snapToGrid) closeGridDropdowns();
    if (el.stage) {
      el.stage.classList.toggle('is-free-mode', !state.snapToGrid);
    }
    renderGridDropdowns();
    updatePowerModeUI();
    applyCamera();
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'px-4 py-2 rounded-2xl bg-slate-900/95 border border-cyan-400/40 text-xs sm:text-sm font-bold text-cyan-100 shadow-2xl backdrop-blur-md transition-opacity duration-300';
    t.textContent = msg;
    el.toastContainer.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 300);
    }, 2200);
  }

  function snapshot() {
    return {
      nodes: cloneDeep(state.nodes),
      wires: cloneDeep(state.wires),
      customChips: cloneDeep(state.customChips),
    };
  }

  function pushHistory() {
    undoStack.push(snapshot());
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    if (el.btnUndo) el.btnUndo.disabled = undoStack.length === 0;
    if (el.btnRedo) el.btnRedo.disabled = redoStack.length === 0;
  }

  function applySnapshot(snap) {
    state.nodes = cloneDeep(snap.nodes);
    state.wires = cloneDeep(snap.wires);
    if (Array.isArray(snap.customChips)) {
      state.customChips = mergeWithDefaultChips(snap.customChips);
      renderPalette();
    }
    selectedIds.forEach((id) => {
      if (!state.nodes.some((n) => n.id === id)) selectedIds.delete(id);
    });
    if (selectedWireId && !state.wires.some((w) => w.id === selectedWireId)) {
      selectedWireId = null;
    }
    pendingWire = null;
    activeWireDrag = null;
    draggingWire = null;
    recomputeAndRender();
    saveState(true);
    updateHistoryButtons();
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    const prev = undoStack.pop();
    applySnapshot(prev);
    AUDIO.click();
    showToast('Deshecho');
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    const next = redoStack.pop();
    applySnapshot(next);
    AUDIO.click();
    showToast('Rehecho');
  }

  function saveState(syncCloud) {
    const payload = {
      nodes: state.nodes,
      wires: state.wires,
      customChips: state.customChips,
      soundEnabled: state.soundEnabled,
      presetId: state.presetId,
      snapToGrid: state.snapToGrid,
      gridStep: state.gridStep,
      gridUnit: state.gridUnit,
      gridSizeValue: state.gridSizeValue,
      powerMode: state.powerMode,
      completedChallenges: state.completedChallenges,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
    if (syncCloud && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin()) {
      if (typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
        window.RDEV_CLOUD.scheduleAutoSave(
          'logicgates',
          () => ({
            nodes: state.nodes,
            wires: state.wires,
            customChips: state.customChips,
            soundEnabled: state.soundEnabled,
            presetId: state.presetId,
            snapToGrid: state.snapToGrid,
            gridStep: state.gridStep,
            gridUnit: state.gridUnit,
            gridSizeValue: state.gridSizeValue,
            powerMode: state.powerMode,
            completedChallenges: state.completedChallenges,
          }),
          null,
          1600
        );
      }
    }
  }

  function renderPresetMenu() {
    const keys = Object.keys(CIRCUITS.PRESETS);
    const current = CIRCUITS.PRESETS[state.presetId] || CIRCUITS.PRESETS.half_adder;
    if (current) el.presetTriggerLabel.textContent = current.name;

    const standardKeys = keys.filter((k) => !CIRCUITS.PRESETS[k].special && !CIRCUITS.PRESETS[k].cpuGallery);
    const cpuKeys = keys.filter((k) => Boolean(CIRCUITS.PRESETS[k].cpuGallery));
    const specialKeys = keys.filter((k) => Boolean(CIRCUITS.PRESETS[k].special));

    const renderItem = (key) => {
      const p = CIRCUITS.PRESETS[key];
      const active = key === state.presetId;
      return `
        <button type="button" data-pick-preset="${escapeHtml(key)}" class="custom-dropdown-item ${active ? 'is-active' : ''}" role="option" aria-selected="${active}">
          <span class="text-xs font-extrabold ${active ? 'text-cyan-200' : 'text-white'}">${escapeHtml(p.name)}</span>
          <span class="text-[10px] text-slate-400">${escapeHtml(p.desc || '')}</span>
        </button>
      `;
    };

    let html = '';
    if (standardKeys.length) {
      html += `<div class="custom-dropdown-section">Circuitos estándar</div>`;
      html += standardKeys.map(renderItem).join('');
    }
    if (cpuKeys.length) {
      html += `<div class="custom-dropdown-section custom-dropdown-section-cpu">Sistemas y CPUs de 4 bits (v2.0)</div>`;
      html += cpuKeys.map(renderItem).join('');
    }
    if (specialKeys.length) {
      html += `<div class="custom-dropdown-section custom-dropdown-section-special">Compuertas especiales (BUF · IMPLY · NIMPLY)</div>`;
      html += specialKeys.map(renderItem).join('');
    }
    el.presetMenu.innerHTML = html;
  }

  function closePresetMenu() {
    el.presetDropdown.classList.remove('is-open');
    el.presetMenu.classList.add('hidden');
    el.presetTrigger.setAttribute('aria-expanded', 'false');
  }

  function togglePresetMenu() {
    const isOpen = el.presetDropdown.classList.toggle('is-open');
    el.presetMenu.classList.toggle('hidden', !isOpen);
    el.presetTrigger.setAttribute('aria-expanded', String(isOpen));
  }

  function loadPreset(presetId, silent) {
    const p = CIRCUITS.PRESETS[presetId];
    if (!p) return;
    if (!silent && state.nodes.length) pushHistory();
    const adapted = CIRCUITS.getAdaptedPreset(presetId, state.powerMode, state.customChips);
    state.nodes = adapted ? adapted.nodes : cloneDeep(p.nodes);
    state.wires = adapted ? adapted.wires : cloneDeep(p.wires);
    state.presetId = presetId;
    selectedIds.clear();
    selectedWireId = null;
    pendingWire = null;
    activeWireDrag = null;
    draggingWire = null;
    editingNodeId = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
    renderPresetMenu();
    recomputeAndRender();
    fitView();
    if (!silent) {
      AUDIO.preset();
      showToast(state.powerMode ? `Circuito cargado (Modo Realista): ${p.name}` : `Circuito cargado: ${p.name}`);
      saveState(true);
    }
  }

  function loadInitialState() {
    let loaded = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length) {
          state.nodes = parsed.nodes;
          state.wires = Array.isArray(parsed.wires) ? parsed.wires : [];
          state.customChips = mergeWithDefaultChips(parsed.customChips);
          if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
          if (typeof parsed.snapToGrid === 'boolean') state.snapToGrid = parsed.snapToGrid;
          if (GRID_STEPS.includes(parsed.gridStep)) state.gridStep = parsed.gridStep;
          if (parsed.gridUnit && GRID_UNITS[parsed.gridUnit]) state.gridUnit = parsed.gridUnit;
          if (typeof parsed.gridSizeValue === 'number' && parsed.gridSizeValue > 0) state.gridSizeValue = parsed.gridSizeValue;
          if (typeof parsed.powerMode === 'boolean') state.powerMode = parsed.powerMode;
          if (parsed.presetId && CIRCUITS.PRESETS[parsed.presetId]) state.presetId = parsed.presetId;
          if (Array.isArray(parsed.completedChallenges)) state.completedChallenges = parsed.completedChallenges.filter((x) => typeof x === 'string');
          loaded = true;
        }
      }
    } catch (_) {}
    renderPresetMenu();
    if (!loaded) {
      loadPreset('half_adder', true);
    } else {
      recomputeAndRender();
      fitView();
    }
    updateHistoryButtons();
  }

  async function syncFromCloud() {
    if (!window.RDEV_CLOUD || typeof window.RDEV_CLOUD.fetchApp !== 'function') return;
    try {
      const resp = await window.RDEV_CLOUD.fetchApp('logicgates');
      if (resp && resp.ok && !resp.empty && resp.data && Array.isArray(resp.data.nodes) && resp.data.nodes.length) {
        state.nodes = resp.data.nodes;
        state.wires = Array.isArray(resp.data.wires) ? resp.data.wires : [];
        state.customChips = mergeWithDefaultChips(resp.data.customChips);
        if (typeof resp.data.snapToGrid === 'boolean') state.snapToGrid = resp.data.snapToGrid;
        if (GRID_STEPS.includes(resp.data.gridStep)) state.gridStep = resp.data.gridStep;
        if (resp.data.gridUnit && GRID_UNITS[resp.data.gridUnit]) state.gridUnit = resp.data.gridUnit;
        if (typeof resp.data.gridSizeValue === 'number' && resp.data.gridSizeValue > 0) state.gridSizeValue = resp.data.gridSizeValue;
        if (typeof resp.data.powerMode === 'boolean') state.powerMode = resp.data.powerMode;
        if (resp.data.presetId && CIRCUITS.PRESETS[resp.data.presetId]) state.presetId = resp.data.presetId;
        if (Array.isArray(resp.data.completedChallenges)) {
          const merged = new Set([...state.completedChallenges, ...resp.data.completedChallenges.filter((x) => typeof x === 'string')]);
          state.completedChallenges = Array.from(merged);
          updateChallengesBadge();
        }
        selectedIds.clear();
        selectedWireId = null;
        pendingWire = null;
        updateMoveModeUI();
        renderPalette();
        renderPresetMenu();
        recomputeAndRender();
        fitView();
        saveState(false);
      }
    } catch (_) {}
  }

  function applyCamera() {
    el.world.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`;
    const step = getEffectiveGridStepPx();
    const majorPx = step >= 16 ? step : (step >= 8 ? step * 2 : VISUAL_GRID);
    const major = majorPx * camera.scale;
    const showMinor = state.snapToGrid && (step * camera.scale >= 5) && Math.abs(majorPx - step) > 0.5;
    if (showMinor) {
      const minor = step * camera.scale;
      el.stage.style.backgroundImage =
        'linear-gradient(to right, rgba(30, 41, 59, 0.36) 1px, transparent 1px),' +
        'linear-gradient(to bottom, rgba(30, 41, 59, 0.36) 1px, transparent 1px),' +
        'linear-gradient(to right, rgba(30, 41, 59, 0.16) 1px, transparent 1px),' +
        'linear-gradient(to bottom, rgba(30, 41, 59, 0.16) 1px, transparent 1px)';
      el.stage.style.backgroundSize = `${major}px ${major}px, ${major}px ${major}px, ${minor}px ${minor}px, ${minor}px ${minor}px`;
      el.stage.style.backgroundPosition = `${camera.x}px ${camera.y}px, ${camera.x}px ${camera.y}px, ${camera.x}px ${camera.y}px, ${camera.x}px ${camera.y}px`;
    } else {
      el.stage.style.backgroundImage = '';
      el.stage.style.backgroundSize = `${major}px ${major}px`;
      el.stage.style.backgroundPosition = `${camera.x}px ${camera.y}px`;
    }
    el.zoomLabel.textContent = `${Math.round(camera.scale * 100)}%`;
  }

  function fitView() {
    const stageW = el.stage.clientWidth || 960;
    const stageH = el.stage.clientHeight || 540;
    if (!state.nodes.length) {
      camera.scale = 1;
      camera.x = 0;
      camera.y = 0;
      applyCamera();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.nodes.forEach((n) => {
      const b = CIRCUITS.getNodeBounds ? CIRCUITS.getNodeBounds(n, state.customChips) : null;
      if (b) {
        minX = Math.min(minX, b.left);
        minY = Math.min(minY, b.top);
        maxX = Math.max(maxX, b.right);
        maxY = Math.max(maxY, b.bottom);
        return;
      }
      const def = getNodeDef(n);
      if (!def) return;
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + def.width);
      maxY = Math.max(maxY, n.y + def.height);
    });
    const contentW = Math.max(220, maxX - minX + 120);
    const contentH = Math.max(180, maxY - minY + 120);
    const scale = Math.max(0.45, Math.min(1.15, Math.min(stageW / contentW, stageH / contentH)));
    camera.scale = scale;
    camera.x = Math.round((stageW - (maxX + minX) * scale) / 2);
    camera.y = Math.round((stageH - (maxY + minY) * scale) / 2);
    applyCamera();
  }

  function zoomAt(factor, clientX, clientY) {
    const rect = el.stage.getBoundingClientRect();
    const px = clientX != null ? clientX - rect.left : rect.width / 2;
    const py = clientY != null ? clientY - rect.top : rect.height / 2;
    const prev = camera.scale;
    const next = Math.max(0.25, Math.min(2.2, prev * factor));
    if (next === prev) return;
    const wx = (px - camera.x) / prev;
    const wy = (py - camera.y) / prev;
    camera.scale = next;
    camera.x = Math.round(px - wx * next);
    camera.y = Math.round(py - wy * next);
    applyCamera();
  }

  function clientToWorld(clientX, clientY) {
    const rect = el.stage.getBoundingClientRect();
    return {
      x: (clientX - rect.left - camera.x) / camera.scale,
      y: (clientY - rect.top - camera.y) / camera.scale,
    };
  }

  function gateSymbolSvg(type, isOn, compact) {
    const w = compact ? 22 : 58;
    const h = compact ? 14 : 34;
    const stroke = isOn ? '#34d399' : '#94a3b8';
    const fill = isOn ? 'rgba(52, 211, 153, 0.16)' : 'rgba(30, 41, 59, 0.65)';
    const sw = compact ? '3.4' : '2.4';
    switch (type) {
      case 'INPUT':
        return `<svg width="${w}" height="${h}" viewBox="0 0 36 22"><rect x="2" y="4" width="24" height="14" rx="7" fill="${fill}" stroke="#34d399" stroke-width="2.6"/><circle cx="19" cy="11" r="4.2" fill="#34d399"/><circle cx="32" cy="11" r="3" fill="#34d399"/></svg>`;
      case 'BUTTON':
        return `<svg width="${w}" height="${h}" viewBox="0 0 32 22"><circle cx="16" cy="11" r="8" fill="${fill}" stroke="#fbbf24" stroke-width="2.5"/><circle cx="16" cy="11" r="3.5" fill="#fbbf24"/></svg>`;
      case 'TOGGLE_SW':
        return `<svg width="20" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="16" r="5" fill="#0f172a"/><line x1="12" y1="14" x2="17" y2="4" stroke="#34d399" stroke-width="2.6"/></svg>`;
      case 'ROCKER_SW':
        return `<svg width="20" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="3" fill="#090d16" stroke="#475569" stroke-width="1.8"/><rect x="6" y="7" width="12" height="10" rx="2" fill="#dc2626" stroke="#fca5a5" stroke-width="1.4"/></svg>`;
      case 'DIP_2':
      case 'DIP_4':
      case 'DIP_8':
        return `<svg width="20" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="2.5" fill="#991b1b" stroke="#f87171" stroke-width="1.6"/><rect x="7" y="6.5" width="10" height="3" rx="1" fill="#0f172a"/><rect x="12" y="6.5" width="5" height="3" rx="1" fill="#34d399"/><rect x="7" y="11" width="10" height="3" rx="1" fill="#0f172a"/><rect x="7" y="11" width="5" height="3" rx="1" fill="#cbd5e1"/><rect x="7" y="15.5" width="10" height="3" rx="1" fill="#0f172a"/><rect x="12" y="15.5" width="5" height="3" rx="1" fill="#34d399"/></svg>`;
      case 'HEX_PAD':
        return `<svg width="20" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="3" fill="#0f172a" stroke="#22d3ee" stroke-width="1.8"/><text x="12" y="16" text-anchor="middle" fill="#67e8f9" font-size="11" font-weight="900" font-family="monospace">F</text></svg>`;
      case 'CLOCK':
        return `<svg width="${w}" height="${h}" viewBox="0 0 36 22"><path d="M2 16h6V6h8v10h8V6h10" fill="none" stroke="#f59e0b" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
      case 'VCC':
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      case 'GND':
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="4" x2="12" y2="13"/><line x1="5" y1="13" x2="19" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="10.5" y1="20.5" x2="13.5" y2="20.5"/></svg>`;
      case 'BATTERY':
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="16" height="10" rx="2"/><line x1="21" y1="10" x2="21" y2="14"/><line x1="8" y1="12" x2="12" y2="12"/><line x1="10" y1="10" x2="10" y2="14"/></svg>`;
      case 'CAPACITOR':
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.3" stroke-linecap="round"><line x1="2" y1="12" x2="9" y2="12"/><line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/><line x1="15" y1="12" x2="22" y2="12"/></svg>`;
      case 'BUFFER':
        return `<svg width="${w}" height="${h}" viewBox="0 0 60 36"><polygon points="14 4 46 18 14 32" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/></svg>`;
      case 'NOT':
        return `<svg width="${w}" height="${h}" viewBox="0 0 60 36"><polygon points="12 4 40 18 12 32" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/><circle cx="45" cy="18" r="4.2" fill="#060a14" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'AND':
        return `<svg width="${w}" height="${h}" viewBox="0 0 60 36"><path d="M10 4h18a14 14 0 0 1 0 28H10Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'NAND':
        return `<svg width="${w}" height="${h}" viewBox="0 0 66 36"><path d="M8 4h18a14 14 0 0 1 0 28H8Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/><circle cx="45" cy="18" r="4" fill="#060a14" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'OR':
        return `<svg width="${w}" height="${h}" viewBox="0 0 60 36"><path d="M10 4q10 14 0 28h12q16 0 24-14Q38 4 22 4Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/></svg>`;
      case 'NOR':
        return `<svg width="${w}" height="${h}" viewBox="0 0 66 36"><path d="M8 4q10 14 0 28h12q16 0 24-14Q36 4 20 4Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/><circle cx="49" cy="18" r="4" fill="#060a14" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'XOR':
        return `<svg width="${w}" height="${h}" viewBox="0 0 64 36"><path d="M7 4q10 14 0 28" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/><path d="M14 4q10 14 0 28h12q16 0 24-14Q42 4 26 4Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/></svg>`;
      case 'XNOR':
        return `<svg width="${w}" height="${h}" viewBox="0 0 70 36"><path d="M6 4q10 14 0 28" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/><path d="M13 4q10 14 0 28h11q15 0 23-14Q39 4 24 4Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/><circle cx="52" cy="18" r="4" fill="#060a14" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'IMPLY':
        return `<svg width="${w}" height="${h}" viewBox="0 0 66 36"><path d="M14 4q10 14 0 28h10q16 0 24-14Q40 4 24 4Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/><circle cx="8" cy="11" r="4" fill="#060a14" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'NIMPLY':
        return `<svg width="${w}" height="${h}" viewBox="0 0 66 36"><path d="M14 4h16a14 14 0 0 1 0 28H14Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/><circle cx="8" cy="25" r="4" fill="#060a14" stroke="${stroke}" stroke-width="${sw}"/></svg>`;
      case 'LED':
        return `<svg width="${w}" height="${h}" viewBox="0 0 28 22"><circle cx="14" cy="11" r="7.5" fill="rgba(34,211,238,0.22)" stroke="#22d3ee" stroke-width="2.4"/><circle cx="14" cy="11" r="3.2" fill="#22d3ee"/></svg>`;
      case 'LED_RGB':
        return `<svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.5" fill="rgba(239,68,68,0.55)"/><circle cx="8.5" cy="14.5" r="4.5" fill="rgba(34,197,94,0.55)"/><circle cx="15.5" cy="14.5" r="4.5" fill="rgba(59,130,246,0.55)"/></svg>`;
      case 'LED_BAR':
        return `<svg width="16" height="16" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="3.5" rx="1" fill="#34d399"/><rect x="3" y="8" width="18" height="3.5" rx="1" fill="#22d3ee"/><rect x="3" y="13" width="18" height="3.5" rx="1" fill="#fbbf24"/><rect x="3" y="18" width="18" height="3.5" rx="1" fill="#ef4444"/></svg>`;
      case 'SEVEN_SEG':
        return `<svg width="16" height="16" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2.5" fill="none" stroke="#818cf8" stroke-width="2.2"/><path d="M9 7h6M15 8v3M9 12h6M9 13v3M9 17h6" stroke="#818cf8" stroke-width="2" stroke-linecap="round"/></svg>`;
      case 'SEVEN_SEG_RGB':
        return `<svg width="16" height="16" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2.5" fill="none" stroke="#e879f9" stroke-width="2.2"/><path d="M9 7h6M15 8v3M9 12h6M9 13v3M9 17h6" stroke="#22d3ee" stroke-width="2" stroke-linecap="round"/></svg>`;
      case 'LED_MATRIX':
        return `<svg width="16" height="16" viewBox="0 0 24 24"><circle cx="6" cy="6" r="2" fill="#34d399"/><circle cx="12" cy="6" r="2" fill="#22d3ee"/><circle cx="18" cy="6" r="2" fill="#475569"/><circle cx="6" cy="12" r="2" fill="#475569"/><circle cx="12" cy="12" r="2" fill="#34d399"/><circle cx="18" cy="12" r="2" fill="#fbbf24"/><circle cx="6" cy="18" r="2" fill="#ef4444"/><circle cx="12" cy="18" r="2" fill="#475569"/><circle cx="18" cy="18" r="2" fill="#34d399"/></svg>`;
      case 'BUZZER':
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.2a9.5 9.5 0 0 1 0 13.6"/></svg>`;
      case 'PROBE':
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="3"/><path d="M8 9v6M12 12h4"/></svg>`;
      case 'MUX2':
        return compact
          ? `<svg width="18" height="16" viewBox="0 0 24 22"><polygon points="4 2 20 6 20 16 4 20" fill="${fill}" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round"/></svg>`
          : `<svg width="52" height="44" viewBox="0 0 52 44"><polygon points="8 3 44 10 44 34 8 41" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/></svg>`;
      case 'D_FF':
      case 'JK_FF':
      case 'T_FF':
        return compact
          ? `<svg width="16" height="16" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" fill="${fill}" stroke="#a78bfa" stroke-width="2.2"/><polyline points="3 15 8 17 3 19" fill="none" stroke="#a78bfa" stroke-width="1.8"/></svg>`
          : `<svg width="26" height="16" viewBox="0 0 26 16"><polyline points="2 12 8 12 8 4 16 4 16 12 24 12" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/></svg>`;
      case 'COUNTER4':
        return compact
          ? `<svg width="16" height="16" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" fill="${fill}" stroke="#f59e0b" stroke-width="2.2"/><path d="M8 15h8M12 7v8M9 10l3-3 3 3" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
          : '';
      default:
        return '';
    }
  }

  const PALETTE_GROUPS = [
    {
      id: 'frequent',
      label: 'Frecuentes',
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
      items: ['INPUT', 'NOT', 'AND', 'OR', 'NAND', 'XOR', 'LED'],
    },
    {
      id: 'power',
      label: 'Energía',
      pwrTab: true,
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
      items: ['VCC', 'GND', 'BATTERY', 'CAPACITOR'],
    },
    {
      id: 'inputs',
      label: 'Entradas',
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16" cy="12" r="2.5"/></svg>',
      items: ['INPUT', 'BUTTON', 'TOGGLE_SW', 'ROCKER_SW', 'DIP_2', 'DIP_4', 'DIP_8', 'HEX_PAD', 'CLOCK'],
    },
    {
      id: 'gates',
      label: 'Compuertas',
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h8a7 7 0 0 1 0 14H4Z"/></svg>',
      items: ['NOT', 'AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'],
    },
    {
      id: 'seq',
      label: 'Secuenciales',
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 16 7 16 7 8 13 8 13 16 18 16 18 8 22 8"/></svg>',
      items: ['MUX2', 'D_FF', 'JK_FF', 'T_FF', 'COUNTER4'],
    },
    {
      id: 'outputs',
      label: 'Salidas',
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/></svg>',
      items: ['LED', 'LED_RGB', 'LED_BAR', 'SEVEN_SEG', 'SEVEN_SEG_RGB', 'LED_MATRIX', 'BUZZER', 'PROBE'],
    },
    {
      id: 'ttl',
      label: '74xx / 555',
      ttlTab: true,
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="1.5"/><path d="M3 7h4M3 12h4M3 17h4M17 7h4M17 12h4M17 17h4"/></svg>',
      items: ['IC_7408', 'IC_7432', 'IC_7404', 'IC_7400', 'IC_7402', 'IC_7486', 'IC_74266', 'IC_555'],
    },
    {
      id: 'chips',
      label: 'Chips IC',
      chipsTab: true,
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
      items: [],
    },
    {
      id: 'special',
      label: 'Especiales',
      special: true,
      icon: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
      items: ['BUFFER', 'IMPLY', 'NIMPLY'],
    },
  ];

  let activePaletteGroup = 'frequent';

  const IC_DOT_COLORS = {
    cyan: '#22d3ee',
    emerald: '#34d399',
    amber: '#fbbf24',
    violet: '#a78bfa',
    rose: '#fb7185',
  };

  function renderPalette() {
    if (el.paletteTabs) {
      el.paletteTabs.innerHTML = PALETTE_GROUPS.map((g) => {
        const isActive = g.id === activePaletteGroup;
        const count = g.chipsTab ? state.customChips.length : g.items.length;
        const extraCls = g.special ? 'palette-tab-special' : (g.chipsTab ? 'palette-tab-chips' : (g.ttlTab ? 'palette-tab-ttl' : (g.pwrTab ? 'palette-tab-pwr' : '')));
        const divider = g.special ? '<span class="w-px h-5 bg-slate-700/80 mx-0.5 hidden sm:inline-block"></span>' : '';
        const title = g.special ? 'Especiales (BUF, IMPLY, NIMPLY)' : (g.chipsTab ? 'Chips IC (reutilizables)' : g.label);
        return `${divider}<button type="button" role="tab" aria-selected="${isActive}" aria-label="${escapeHtml(title)}" data-palette-group="${g.id}" class="palette-tab ${extraCls} ${isActive ? 'is-active' : ''}" title="${escapeHtml(title)}">
          ${g.icon}
          <span class="palette-tab-count">${count}</span>
        </button>`;
      }).join('');
    }

    const group = PALETTE_GROUPS.find((g) => g.id === activePaletteGroup) || PALETTE_GROUPS[0];
    if (group.chipsTab) {
      const createBtn = `<button id="btn-palette-create-chip" type="button" class="px-2.5 py-1 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/50 text-violet-100 text-[11px] font-extrabold inline-flex items-center gap-1 transition active:scale-95">+ Crear Chip IC</button>`;
      const chipBtns = state.customChips.map((ch) => {
        const col = IC_DOT_COLORS[ch.color] || '#22d3ee';
        const pinSum = `${(ch.inputs || []).length}→${(ch.outputs || []).length}`;
        return `<button type="button" data-add-ic="${escapeHtml(ch.id)}" class="palette-btn px-2.5 py-1 rounded-xl text-[11px] font-bold" title="${escapeHtml(ch.title || ch.name)} (${pinSum} pines)">
          <span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${col};"></span>
          <span>${escapeHtml(ch.name)}</span>
          <span class="text-[10px] text-slate-400 tabular-nums">${pinSum}</span>
        </button>`;
      }).join('');
      el.paletteBar.innerHTML = createBtn + chipBtns;
      return;
    }

    if (group.id === 'outputs') {
      const scopeBtn = `<button id="btn-palette-scope" type="button" aria-pressed="${scopeOpen}" class="px-2.5 py-1 rounded-xl ${scopeOpen ? 'bg-cyan-500/35 border-cyan-300/75 text-white' : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/45 text-cyan-100'} border text-[11px] font-extrabold inline-flex items-center gap-1 transition active:scale-95"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 12 6 12 6 5 11 5 11 19 16 19 16 10 22 10"/></svg><span>Osciloscopio</span></button>`;
      el.paletteBar.innerHTML = scopeBtn + group.items.map((item) => {
        const def = CIRCUITS.NODE_TYPES[item];
        return `
          <button type="button" data-add-node="${item}" class="palette-btn px-2.5 py-1 rounded-xl text-[11px] font-bold" title="${escapeHtml(def.name)}">
            ${gateSymbolSvg(item, false, true)}
            <span>${escapeHtml(def.label)}</span>
          </button>
        `;
      }).join('');
      return;
    }

    const prefix = group.special
      ? '<span class="text-[11px] font-bold text-amber-300/85 mr-1">Poco comunes:</span>'
      : '<span class="text-[11px] font-bold text-slate-400 mr-1">Añadir:</span>';

    el.paletteBar.innerHTML = prefix + group.items.map((item) => {
      const def = CIRCUITS.NODE_TYPES[item];
      return `
        <button type="button" data-add-node="${item}" class="palette-btn px-2.5 py-1 rounded-xl text-[11px] font-bold" title="${escapeHtml(def.name)}">
          ${gateSymbolSvg(item, false, true)}
          <span>${escapeHtml(def.label)}</span>
        </button>
      `;
    }).join('');
  }

  function sevenSegSvg(segments, hex, customLabel, accentHex) {
    const on = accentHex && HEX_COLOR_RE.test(accentHex) ? accentHex : '#22d3ee';
    const { r, g, b } = hexToRgb(on);
    const off = 'rgba(51, 65, 85, 0.35)';
    const c = (i) => (segments[i] ? on : off);
    const glow = (i) => (segments[i] ? `filter:drop-shadow(0 0 5px rgba(${r},${g},${b},0.85));` : '');
    const caption = customLabel ? `HEX: ${hex} · ${escapeHtml(customLabel)}` : `HEX: ${hex}`;
    return `
      <div class="flex flex-col items-center gap-1">
        <svg width="58" height="92" viewBox="0 0 58 92" aria-label="Dígito ${hex}">
          <rect x="13" y="6" width="32" height="6" rx="3" fill="${c(0)}" style="${glow(0)}"/>
          <rect x="44" y="13" width="6" height="30" rx="3" fill="${c(1)}" style="${glow(1)}"/>
          <rect x="44" y="49" width="6" height="30" rx="3" fill="${c(2)}" style="${glow(2)}"/>
          <rect x="13" y="80" width="32" height="6" rx="3" fill="${c(3)}" style="${glow(3)}"/>
          <rect x="8" y="49" width="6" height="30" rx="3" fill="${c(4)}" style="${glow(4)}"/>
          <rect x="8" y="13" width="6" height="30" rx="3" fill="${c(5)}" style="${glow(5)}"/>
          <rect x="13" y="43" width="32" height="6" rx="3" fill="${c(6)}" style="${glow(6)}"/>
        </svg>
        <span class="text-[10px] font-black tabular-nums truncate max-w-[96px]" style="color:${on};">${caption}</span>
      </div>
    `;
  }

  function simplifyOrthogonalPoints(pts) {
    if (!pts || pts.length <= 2) return pts ? pts.slice() : [];
    const dedup = [pts[0]];
    for (let i = 1; i < pts.length; i += 1) {
      const prev = dedup[dedup.length - 1];
      const curr = pts[i];
      if (Math.hypot(curr.x - prev.x, curr.y - prev.y) >= 0.8) {
        dedup.push({ x: curr.x, y: curr.y });
      }
    }
    if (dedup.length >= 2) {
      const lastSrc = pts[pts.length - 1];
      dedup[dedup.length - 1] = { x: lastSrc.x, y: lastSrc.y };
    }
    let changed = true;
    while (changed && dedup.length > 2) {
      changed = false;
      for (let i = 1; i < dedup.length - 1; i += 1) {
        const a = dedup[i - 1];
        const b = dedup[i];
        const c = dedup[i + 1];
        const colH = Math.abs(a.y - b.y) < 0.8 && Math.abs(b.y - c.y) < 0.8;
        const colV = Math.abs(a.x - b.x) < 0.8 && Math.abs(b.x - c.x) < 0.8;
        if (colH || colV) {
          dedup.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return dedup;
  }

  function buildOrthogonalPoints(x1, y1, x2, y2) {
    if (x2 >= x1 + 26) {
      const midX = Math.round((x1 + x2) / 2);
      return simplifyOrthogonalPoints([{ x: x1, y: y1 }, { x: midX, y: y1 }, { x: midX, y: y2 }, { x: x2, y: y2 }]);
    }
    const stub = 26;
    const midY = Math.abs(y2 - y1) < 60 ? y1 - 54 : Math.round((y1 + y2) / 2);
    return simplifyOrthogonalPoints([
      { x: x1, y: y1 },
      { x: x1 + stub, y: y1 },
      { x: x1 + stub, y: midY },
      { x: x2 - stub, y: midY },
      { x: x2 - stub, y: y2 },
      { x: x2, y: y2 },
    ]);
  }

  function buildNodeObstacles(byId, ox, oy, pad) {
    const p = pad == null ? 14 : pad;
    const obs = [];
    Object.keys(byId).forEach((id) => {
      const n = byId[id];
      const def = getNodeDef(n);
      if (!def) return;
      const b = CIRCUITS.getNodeBounds
        ? CIRCUITS.getNodeBounds(n, state.customChips)
        : { left: n.x, right: n.x + def.width, top: n.y, bottom: n.y + def.height };
      obs.push({
        id: n.id,
        left: b.left + ox - p,
        right: b.right + ox + p,
        top: b.top + oy - p,
        bottom: b.bottom + oy + p,
      });
    });
    return obs;
  }

  function computeAllWirePolylines(byId, ox, oy) {
    const offX = ox || 0;
    const offY = oy || 0;
    const entries = [];
    const fwdCorridors = new Map();
    const netLaneMap = new Map();
    const obstacles = buildNodeObstacles(byId, offX, offY, 14);
    const useRouter = typeof CIRCUITS.routeOrthogonalWire === 'function';

    state.wires.forEach((w) => {
      const fromNode = byId[w.from];
      const toNode = byId[w.to];
      if (!fromNode || !toNode) return;
      const p1Raw = CIRCUITS.getPinCoords(fromNode, 'out', w.fromPin || 0, state.customChips);
      const p2Raw = CIRCUITS.getPinCoords(toNode, 'in', w.toPin || 0, state.customChips);
      const p1 = { x: p1Raw.x + offX, y: p1Raw.y + offY };
      const p2 = { x: p2Raw.x + offX, y: p2Raw.y + offY };
      const netKey = `${w.from}:${w.fromPin || 0}`;
      if (!netLaneMap.has(netKey)) netLaneMap.set(netKey, netLaneMap.size);
      const sharedLane = netLaneMap.get(netKey);
      const isOn = Boolean(lastEval.wireValues[w.id]);
      const hasCustom = Array.isArray(w.bends) && w.bends.length > 0;
      const s1 = typeof CIRCUITS.getPinSide === 'function' ? CIRCUITS.getPinSide(fromNode, 'out', w.fromPin || 0, state.customChips) : 'right';
      const s2 = typeof CIRCUITS.getPinSide === 'function' ? CIRCUITS.getPinSide(toNode, 'in', w.toPin || 0, state.customChips) : 'left';
      const entry = { wire: w, netKey, isOn, p1, p2, s1, s2, laneIdx: sharedLane, hasCustom, pts: null };
      entries.push(entry);

      if (!hasCustom) {
        if (s1 === 'right' && s2 === 'left' && p2.x >= p1.x + 26) {
          const cid = Math.round(((p1.x + p2.x) / 2) / 36);
          if (!fwdCorridors.has(cid)) fwdCorridors.set(cid, []);
          fwdCorridors.get(cid).push(entry);
        } else if (useRouter) {
          entry.pts = CIRCUITS.routeOrthogonalWire(p1, p2, s1, s2, obstacles, {
            fromId: w.from,
            toId: w.to,
            laneIdx: sharedLane,
          });
        } else {
          const d1 = s1 === 'left' ? -1 : 1;
          const d2 = s2 === 'left' ? -1 : 1;
          const stub = 24;
          const x1s = p1.x + d1 * stub;
          const x2s = p2.x + d2 * stub;
          const midY = Math.abs(p2.y - p1.y) < 36 ? Math.min(p1.y, p2.y) - 42 : Math.round((p1.y + p2.y) / 2);
          entry.pts = simplifyOrthogonalPoints([
            p1,
            { x: x1s, y: p1.y },
            { x: x1s, y: midY },
            { x: x2s, y: midY },
            { x: x2s, y: p2.y },
            p2,
          ]);
        }
      }
    });

    // Forward auto-routing: separate different nets into parallel vertical lanes and avoid every component body
    fwdCorridors.forEach((group) => {
      const netMap = new Map();
      group.forEach((e) => {
        if (!netMap.has(e.netKey)) {
          netMap.set(e.netKey, { netKey: e.netKey, ySum: 0, midSum: 0, count: 0 });
        }
        const info = netMap.get(e.netKey);
        info.ySum += e.p1.y;
        info.midSum += (e.p1.x + e.p2.x) / 2;
        info.count += 1;
      });
      const sortedNets = Array.from(netMap.values()).sort((a, b) => {
        const ya = a.ySum / a.count;
        const yb = b.ySum / b.count;
        if (Math.abs(ya - yb) > 0.5) return ya - yb;
        return a.netKey.localeCompare(b.netKey);
      });
      const laneXByNet = Object.create(null);
      const laneIdxByNet = Object.create(null);
      const netCount = sortedNets.length;
      sortedNets.forEach((info, idx) => {
        const avgMid = info.midSum / info.count;
        const offset = (idx - (netCount - 1) / 2) * 24;
        laneXByNet[info.netKey] = Math.round(avgMid + offset);
        laneIdxByNet[info.netKey] = idx;
      });
      group.forEach((e) => {
        const rawMidX = laneXByNet[e.netKey];
        const minMid = e.p1.x + 18;
        const maxMid = e.p2.x - 18;
        const midX = minMid <= maxMid ? Math.max(minMid, Math.min(maxMid, rawMidX)) : Math.round((e.p1.x + e.p2.x) / 2);
        if (useRouter) {
          e.pts = CIRCUITS.routeOrthogonalWire(e.p1, e.p2, e.s1, e.s2, obstacles, {
            fromId: e.wire.from,
            toId: e.wire.to,
            preferredMidX: midX,
            laneIdx: laneIdxByNet[e.netKey] || 0,
          });
        } else {
          e.pts = simplifyOrthogonalPoints([
            e.p1,
            { x: midX, y: e.p1.y },
            { x: midX, y: e.p2.y },
            e.p2,
          ]);
        }
      });
    });

    // Custom-routed wires (preserve horizontal exit/entry when nodes move)
    entries.forEach((e) => {
      if (!e.hasCustom) return;
      const rawBends = e.wire.bends.map((b) => ({ x: b.x + offX, y: b.y + offY }));
      let resolved;
      if (rawBends.length === 1) {
        resolved = [e.p1, { x: rawBends[0].x, y: e.p1.y }, { x: rawBends[0].x, y: e.p2.y }, e.p2];
      } else {
        const bendsCopy = rawBends.map((b) => ({ x: b.x, y: b.y }));
        bendsCopy[0].y = e.p1.y;
        bendsCopy[bendsCopy.length - 1].y = e.p2.y;
        resolved = [e.p1, ...bendsCopy, e.p2];
      }
      e.pts = simplifyOrthogonalPoints(resolved);
    });

    return entries;
  }

  function pointOnOrthogonalSegment(px, py, a, b, tol) {
    const t = tol == null ? 1.5 : tol;
    if (Math.abs(a.y - b.y) < 1) {
      return Math.abs(py - a.y) <= t && px >= Math.min(a.x, b.x) - t && px <= Math.max(a.x, b.x) + t;
    }
    if (Math.abs(a.x - b.x) < 1) {
      return Math.abs(px - a.x) <= t && py >= Math.min(a.y, b.y) - t && py <= Math.max(a.y, b.y) + t;
    }
    return false;
  }

  function computeJunctionDots(wireInfos) {
    const netGroups = new Map();
    const allPins = [];

    wireInfos.forEach((info) => {
      if (!info.pts || info.pts.length < 2) return;
      allPins.push(info.pts[0], info.pts[info.pts.length - 1]);
      if (!netGroups.has(info.netKey)) netGroups.set(info.netKey, []);
      netGroups.get(info.netKey).push(info);
    });

    const isNearPin = (x, y) => {
      for (let i = 0; i < allPins.length; i += 1) {
        if (Math.hypot(x - allPins[i].x, y - allPins[i].y) < 10) return true;
      }
      return false;
    };

    const countDirections = (x, y, group) => {
      const dirs = new Set();
      group.forEach((info) => {
        const pts = info.pts;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const a = pts[i];
          const b = pts[i + 1];
          if (!pointOnOrthogonalSegment(x, y, a, b, 1.8)) continue;
          if (Math.abs(a.y - b.y) < 1) {
            if (Math.min(a.x, b.x) < x - 2) dirs.add('L');
            if (Math.max(a.x, b.x) > x + 2) dirs.add('R');
          } else if (Math.abs(a.x - b.x) < 1) {
            if (Math.min(a.y, b.y) < y - 2) dirs.add('U');
            if (Math.max(a.y, b.y) > y + 2) dirs.add('D');
          }
        }
      });
      return dirs.size;
    };

    const dots = [];
    const addDot = (x, y, netKey, isOn, group) => {
      if (isNearPin(x, y)) return;
      if (countDirections(x, y, group) < 3) return;
      for (let i = 0; i < dots.length; i += 1) {
        if (dots[i].netKey === netKey && Math.hypot(dots[i].x - x, dots[i].y - y) < 4) return;
      }
      dots.push({ x, y, netKey, isOn });
    };

    netGroups.forEach((group, netKey) => {
      if (group.length < 2) return;
      const isOn = group.some((g) => g.isOn);
      for (let i = 0; i < group.length; i += 1) {
        const pA = group[i].pts;
        for (let j = i + 1; j < group.length; j += 1) {
          const pB = group[j].pts;
          // Interior vertices of A lying on segments of B
          for (let va = 1; va < pA.length - 1; va += 1) {
            const v = pA[va];
            for (let sb = 0; sb < pB.length - 1; sb += 1) {
              if (pointOnOrthogonalSegment(v.x, v.y, pB[sb], pB[sb + 1], 1.5)) {
                addDot(v.x, v.y, netKey, isOn, group);
              }
            }
          }
          // Interior vertices of B lying on segments of A
          for (let vb = 1; vb < pB.length - 1; vb += 1) {
            const v = pB[vb];
            for (let sa = 0; sa < pA.length - 1; sa += 1) {
              if (pointOnOrthogonalSegment(v.x, v.y, pA[sa], pA[sa + 1], 1.5)) {
                addDot(v.x, v.y, netKey, isOn, group);
              }
            }
          }
          // Perpendicular crossings of same net
          for (let sa = 0; sa < pA.length - 1; sa += 1) {
            const a1 = pA[sa];
            const a2 = pA[sa + 1];
            const aH = Math.abs(a1.y - a2.y) < 1;
            const aV = Math.abs(a1.x - a2.x) < 1;
            for (let sb = 0; sb < pB.length - 1; sb += 1) {
              const b1 = pB[sb];
              const b2 = pB[sb + 1];
              if (aH && Math.abs(b1.x - b2.x) < 1) {
                const ix = b1.x;
                const iy = a1.y;
                if (ix > Math.min(a1.x, a2.x) + 1 && ix < Math.max(a1.x, a2.x) - 1 &&
                    iy > Math.min(b1.y, b2.y) + 1 && iy < Math.max(b1.y, b2.y) - 1) {
                  addDot(ix, iy, netKey, isOn, group);
                }
              } else if (aV && Math.abs(b1.y - b2.y) < 1) {
                const ix = a1.x;
                const iy = b1.y;
                if (ix > Math.min(b1.x, b2.x) + 1 && ix < Math.max(b1.x, b2.x) - 1 &&
                    iy > Math.min(a1.y, a2.y) + 1 && iy < Math.max(a1.y, a2.y) - 1) {
                  addDot(ix, iy, netKey, isOn, group);
                }
              }
            }
          }
        }
      }
    });

    const hasJunction = (x, y, netKey) => {
      for (let i = 0; i < dots.length; i += 1) {
        if (dots[i].netKey === netKey && Math.hypot(dots[i].x - x, dots[i].y - y) < 3) return true;
      }
      return false;
    };

    return { dots, hasJunction };
  }

  function buildWirePathWithBridges(pts, allWireInfos, netKey, hasJunction) {
    if (CIRCUITS && typeof CIRCUITS.computeWireBridgePath === 'function') {
      return CIRCUITS.computeWireBridgePath(pts, allWireInfos, netKey, hasJunction, CORNER_R, BRIDGE_R);
    }
    return roundedPolylinePath(pts, CORNER_R);
  }

  function roundedPolylinePath(pts, radius) {
    if (!pts || pts.length < 2) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const next = pts[i + 1];
      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);
      if (len1 < 0.5 || len2 < 0.5) continue;
      const r = Math.min(radius, len1 / 2, len2 / 2);
      const p1x = curr.x - (v1x / len1) * r;
      const p1y = curr.y - (v1y / len1) * r;
      const p2x = curr.x + (v2x / len2) * r;
      const p2y = curr.y + (v2y / len2) * r;
      d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x} ${curr.y} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  function orthogonalRoundedPath(x1, y1, x2, y2) {
    return roundedPolylinePath(buildOrthogonalPoints(x1, y1, x2, y2), CORNER_R);
  }

  function updateWireToolbar() {
    if (!el.wireToolbar) return;
    const wire = selectedWireId ? state.wires.find((w) => w.id === selectedWireId) : null;
    if (!wire) {
      el.wireToolbar.classList.add('hidden');
      return;
    }
    el.wireToolbar.classList.remove('hidden');
    const activeColor = wire.color ? wire.color : 'auto';
    el.wireToolbar.querySelectorAll('[data-wire-color]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-wire-color') === activeColor);
    });
    if (el.wireColorRgb && !isColorPickerActive()) {
      el.wireColorRgb.value = HEX_COLOR_RE.test(activeColor) ? activeColor : (WIRE_COLORS[activeColor] ? WIRE_COLORS[activeColor].on : '#22d3ee');
    }
    if (el.btnWireReset) {
      el.btnWireReset.disabled = !(Array.isArray(wire.bends) && wire.bends.length > 0);
    }
  }

  function updateNodeToolbar() {
    if (!el.nodeToolbar) return;
    if (isColorPickerActive() && el.nodeToolbar.contains(document.activeElement) && document.activeElement.type === 'color') {
      return;
    }
    if (selectedWireId || selectedIds.size !== 1) {
      el.nodeToolbar.classList.add('hidden');
      capturingHotkeyForNodeId = null;
      return;
    }
    const nid = Array.from(selectedIds)[0];
    const n = state.nodes.find((x) => x.id === nid);
    if (!n) {
      el.nodeToolbar.classList.add('hidden');
      return;
    }
    el.nodeToolbar.classList.remove('hidden');
    const parts = [];
    if (n.type === 'INPUT' || n.type === 'BUTTON' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW') {
      const lbl = n.type === 'BUTTON' ? 'Pulsar' : (n.value ? 'Apagar (0)' : 'Encender (1)');
      parts.push(`<button type="button" data-nt-action="toggle" class="nt-btn" title="Cambiar estado (Espacio)">${lbl}</button>`);
      const hk = n.hotkey ? String(n.hotkey).toUpperCase() : '';
      const isCap = capturingHotkeyForNodeId === n.id;
      parts.push(`<button type="button" id="btn-node-hotkey" data-nt-action="hotkey" class="nt-btn ${isCap ? 'nt-btn-active' : ''}" title="Asignar tecla rápida (0-9, A-Z)">${isCap ? 'Pulsa una tecla…' : (hk ? `Tecla: ${escapeHtml(hk)}` : 'Asignar tecla')}</button>`);
      if (hk && !isCap) {
        parts.push(`<button type="button" id="btn-node-hotkey-clear" data-nt-action="clear-hotkey" class="nt-btn nt-btn-danger" title="Quitar tecla asignada" aria-label="Quitar tecla">×</button>`);
      }
      parts.push('<span class="w-px h-4 bg-slate-700/80 mx-0.5"></span>');
    } else if (n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8') {
      parts.push(`<button type="button" data-nt-action="dip-all-on" class="nt-btn">Todo ON</button>`);
      parts.push(`<button type="button" data-nt-action="dip-all-off" class="nt-btn">Todo OFF</button>`);
      parts.push('<span class="w-px h-4 bg-slate-700/80 mx-0.5"></span>');
    } else if (n.type === 'HEX_PAD') {
      parts.push(`<button type="button" data-nt-action="hex-dec" class="nt-btn">-1</button>`);
      parts.push(`<button type="button" data-nt-action="hex-inc" class="nt-btn">+1</button>`);
      parts.push(`<button type="button" data-nt-action="hex-zero" class="nt-btn">Reset 0</button>`);
      parts.push('<span class="w-px h-4 bg-slate-700/80 mx-0.5"></span>');
    } else if (n.type === 'LED' || n.type === 'SEVEN_SEG' || n.type === 'LED_BAR' || n.type === 'LED_MATRIX') {
      const defCol = n.type === 'SEVEN_SEG' ? '#22d3ee' : (n.type === 'LED_BAR' ? 'vu' : '#34d399');
      const curCol = n.color || defCol;
      if (n.type === 'LED_BAR') {
        parts.push(`<button type="button" data-node-color="vu" class="nt-btn ${curCol === 'vu' ? 'nt-btn-active' : ''}" title="Color VU automático">VU</button>`);
      }
      ['#34d399', '#ef4444', '#3b82f6', '#fbbf24', '#f8fafc'].forEach((hx) => {
        parts.push(`<button type="button" data-node-color="${hx}" class="nt-swatch ${curCol.toLowerCase() === hx ? 'is-active' : ''}" style="background:${hx};" aria-label="${hx}"></button>`);
      });
      const pickerVal = HEX_COLOR_RE.test(curCol) ? curCol : '#34d399';
      parts.push(`<label class="rgb-picker-swatch" title="Color RGB personalizado"><input type="color" data-node-color-rgb value="${pickerVal}" aria-label="Color RGB de salida" /></label>`);
      parts.push('<span class="w-px h-4 bg-slate-700/80 mx-0.5"></span>');
    }
    parts.push(`<button type="button" data-nt-action="rotate" class="nt-btn" title="Rotar 90° (R)">Rotar</button>`);
    parts.push(`<button type="button" data-nt-action="rename" class="nt-btn" title="Renombrar (F2)">Nombre</button>`);
    parts.push(`<button type="button" data-nt-action="dup" class="nt-btn" title="Duplicar (Ctrl+D)">Duplicar</button>`);
    parts.push(`<button type="button" data-nt-action="del" class="nt-btn nt-btn-danger" title="Eliminar (Supr)">Borrar</button>`);
    el.nodeToolbar.innerHTML = parts.join('');
  }

  function renderWires() {
    const byId = Object.create(null);
    state.nodes.forEach((n) => { byId[n.id] = n; });

    const wireInfos = computeAllWirePolylines(byId, 0, 0);
    lastWireInfos = wireInfos;
    const { dots, hasJunction } = computeJunctionDots(wireInfos);

    // Build net color lookup from colored wires in the same net
    const netColorMap = Object.create(null);
    wireInfos.forEach((info) => {
      const wc = info.wire && info.wire.color;
      if (wc && (WIRE_COLORS[wc] || HEX_COLOR_RE.test(wc)) && !netColorMap[info.netKey]) {
        netColorMap[info.netKey] = wc;
      }
    });

    let selectedBadgeInfo = null;
    const bridgeOverlays = [];

    const parts = wireInfos.map((info) => {
      const { wire, netKey, isOn, pts } = info;
      const isSelected = selectedWireId === wire.id;
      const bridgeData = CIRCUITS && typeof CIRCUITS.computeWireBridgeData === 'function'
        ? CIRCUITS.computeWireBridgeData(pts, wireInfos, netKey, hasJunction, CORNER_R, BRIDGE_R)
        : { d: buildWirePathWithBridges(pts, wireInfos, netKey, hasJunction), bridges: [] };
      const d = bridgeData.d;
      const wStyle = getWireStyle(wire, isOn);
      const inlineStyle = !isSelected && wStyle.key !== 'auto'
        ? ` style="stroke:${wStyle.stroke};${wStyle.glow ? `filter:drop-shadow(0 0 6px ${wStyle.glow});` : ''}"`
        : '';

      if (bridgeData.bridges && bridgeData.bridges.length) {
        bridgeData.bridges.forEach((bp) => {
          bridgeOverlays.push({ bp, isOn, isSelected, inlineStyle });
        });
      }

      const hitLines = [];
      let bestLen = -1;
      let bestMid = null;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 3) continue;
        const isHoriz = Math.abs(b.y - a.y) < 1;
        hitLines.push(
          `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" class="wire-seg-hit ${isHoriz ? 'wire-seg-h' : 'wire-seg-v'}" data-wire-id="${escapeHtml(wire.id)}" data-seg-idx="${i}"><title>Arrastra para mover tramo · Clic: Color/Borrar · Doble clic: Ruta auto</title></line>`
        );
        if (len > bestLen) {
          bestLen = len;
          bestMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        }
      }

      if (isSelected && bestMid) {
        selectedBadgeInfo = { wireId: wire.id, x: bestMid.x, y: bestMid.y };
      }

      return `
        <g class="wire-group ${isSelected ? 'is-selected' : ''}" data-wire-id="${escapeHtml(wire.id)}">
          <path d="${d}" class="wire-path ${isOn ? 'wire-on' : 'wire-off'}"${inlineStyle}></path>
          ${hitLines.join('')}
        </g>
      `;
    });

    if (bridgeOverlays.length) {
      const bHtml = bridgeOverlays.map((ov) => `
        <path d="${ov.bp}" class="wire-bridge-halo"></path>
        <path d="${ov.bp}" class="wire-path ${ov.isOn ? 'wire-on' : 'wire-off'} ${ov.isSelected ? 'is-selected' : ''}"${ov.inlineStyle}></path>
      `).join('');
      parts.push(`<g class="wire-bridges-overlay">${bHtml}</g>`);
    }

    if (dots.length) {
      const circles = dots.map((dot) => {
        const nc = netColorMap[dot.netKey];
        const dotStyle = nc ? getWireStyle({ color: nc }, dot.isOn) : null;
        const inline = dotStyle
          ? ` style="fill:${dotStyle.stroke};${dotStyle.glow ? `filter:drop-shadow(0 0 6px ${dotStyle.glow});` : ''}"`
          : '';
        return `<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="4.5" class="wire-junction ${dot.isOn ? 'wire-junction-on' : 'wire-junction-off'}"${inline}></circle>`;
      }).join('');
      parts.push(`<g class="wire-junctions-layer">${circles}</g>`);
    }

    if (selectedBadgeInfo) {
      const { wireId, x, y } = selectedBadgeInfo;
      parts.push(`
        <g class="wire-del-badge" data-del-wire="${escapeHtml(wireId)}" transform="translate(${x.toFixed(1)}, ${(y - 16).toFixed(1)})">
          <title>Eliminar cable seleccionado</title>
          <circle cx="0" cy="0" r="10"></circle>
          <line x1="-3.5" y1="-3.5" x2="3.5" y2="3.5"></line>
          <line x1="3.5" y1="-3.5" x2="-3.5" y2="3.5"></line>
        </g>
      `);
    }

    if (pendingWire && byId[pendingWire.nodeId]) {
      const pAnchor = CIRCUITS.getPinCoords(byId[pendingWire.nodeId], pendingWire.anchorSide, pendingWire.pinIdx || 0, state.customChips);
      const d = pendingWire.anchorSide === 'out'
        ? orthogonalRoundedPath(pAnchor.x, pAnchor.y, pendingWire.cursorX, pendingWire.cursorY)
        : orthogonalRoundedPath(pendingWire.cursorX, pendingWire.cursorY, pAnchor.x, pAnchor.y);
      parts.push(`<path d="${d}" class="wire-preview"></path>`);
    }

    el.wiresSvg.innerHTML = parts.join('');
    el.wiringBanner.classList.toggle('hidden', !pendingWire);
    el.stage.classList.toggle('is-wiring', Boolean(pendingWire));
    updateWireToolbar();
    updateNodeToolbar();
  }

  function miniDipGatePath(kind, x, y, rightSide) {
    const dir = rightSide ? -1 : 1;
    const t = `translate(${x},${y}) scale(${dir},1)`;
    const st = '#94a3b8';
    const f = 'rgba(30,41,59,0.8)';
    if (kind === 'NOT') {
      return `<g transform="${t}"><polygon points="-6,-5 5,0 -6,5" fill="${f}" stroke="${st}" stroke-width="1.3"/><circle cx="7.5" cy="0" r="2.2" fill="#090d18" stroke="${st}" stroke-width="1.2"/></g>`;
    }
    if (kind === 'AND') {
      return `<g transform="${t}"><path d="M-7,-6h6a6,6 0 0 1 0,12h-6Z" fill="${f}" stroke="${st}" stroke-width="1.3"/></g>`;
    }
    if (kind === 'NAND') {
      return `<g transform="${t}"><path d="M-8,-6h5a6,6 0 0 1 0,12h-5Z" fill="${f}" stroke="${st}" stroke-width="1.3"/><circle cx="5.5" cy="0" r="2.1" fill="#090d18" stroke="${st}" stroke-width="1.2"/></g>`;
    }
    if (kind === 'OR') {
      return `<g transform="${t}"><path d="M-7,-6q3,6 0,12h4q6,0 9,-6q-3,-6 -9,-6Z" fill="${f}" stroke="${st}" stroke-width="1.3"/></g>`;
    }
    if (kind === 'NOR') {
      return `<g transform="${t}"><path d="M-8,-6q3,6 0,12h3q5,0 8,-6q-3,-6 -8,-6Z" fill="${f}" stroke="${st}" stroke-width="1.3"/><circle cx="5.8" cy="0" r="2.1" fill="#090d18" stroke="${st}" stroke-width="1.2"/></g>`;
    }
    if (kind === 'XOR') {
      return `<g transform="${t}"><path d="M-9,-6q3,6 0,12" fill="none" stroke="${st}" stroke-width="1.2"/><path d="M-6,-6q3,6 0,12h4q6,0 9,-6q-3,-6 -9,-6Z" fill="${f}" stroke="${st}" stroke-width="1.3"/></g>`;
    }
    if (kind === 'XNOR') {
      return `<g transform="${t}"><path d="M-10,-6q3,6 0,12" fill="none" stroke="${st}" stroke-width="1.2"/><path d="M-7,-6q3,6 0,12h3q5,0 8,-6q-3,-6 -8,-6Z" fill="${f}" stroke="${st}" stroke-width="1.3"/><circle cx="6.2" cy="0" r="2" fill="#090d18" stroke="${st}" stroke-width="1.2"/></g>`;
    }
    return '';
  }

  function dipInternalSchematicSvg(def, n, outs, ins) {
    if (n.type === 'IC_555') {
      const outOn = Boolean(outs[0]);
      const modeLbl = n.mode === 'mono' ? 'Mono' : 'Astable';
      return `
        <div class="w-full h-full flex flex-col items-center justify-center gap-1.5 pt-2">
          <span class="text-[11px] font-black tracking-wider text-amber-300" data-node-label="${escapeHtml(n.id)}">${escapeHtml(n.label || 'NE555')}</span>
          <span class="w-3 h-3 rounded-full ${outOn ? 'bg-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.9)]' : 'bg-slate-700'}"></span>
          <button type="button" data-toggle-555="${escapeHtml(n.id)}" class="dip-555-mode-btn" title="Cambiar modo NE555 (Astable / Monoestable)">${modeLbl}</button>
        </div>
      `;
    }
    const w = def.width;
    const h = def.height;
    const topPad = def.topPad || 26;
    const rowStep = def.rowStep || 28;
    const ry = (r) => topPad + r * rowStep;
    const leadIn = '#38bdf8';
    const leadOut = '#fb7185';
    const lines = [];
    const gates = [];

    if (def.dipMode === 'hexnot') {
      // Left: 0->1, 2->3, 4->5 ; Right: 1->2, 3->4, 5->6
      [[0, 1], [2, 3], [4, 5]].forEach(([ri, ro]) => {
        const gy = (ry(ri) + ry(ro)) / 2;
        lines.push(`<polyline points="20,${ry(ri)} 44,${ry(ri)} 44,${gy} 52,${gy}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="69,${gy} 76,${gy} 76,${ry(ro)} 20,${ry(ro)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath('NOT', 60, gy, false));
      });
      [[1, 2], [3, 4], [5, 6]].forEach(([ri, ro]) => {
        const gy = (ry(ri) + ry(ro)) / 2;
        const rx = w - 20;
        lines.push(`<polyline points="${rx},${ry(ri)} ${rx - 24},${ry(ri)} ${rx - 24},${gy} ${rx - 32},${gy}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx - 49},${gy} ${rx - 56},${gy} ${rx - 56},${ry(ro)} ${rx},${ry(ro)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath('NOT', rx - 40, gy, true));
      });
    } else if (def.dipMode === 'nor7402') {
      [[1, 2, 0], [4, 5, 3]].forEach(([rA, rB, rY]) => {
        const gy = (ry(rA) + ry(rB)) / 2;
        lines.push(`<polyline points="20,${ry(rA)} 46,${ry(rA)} 46,${gy - 3} 52,${gy - 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="20,${ry(rB)} 46,${ry(rB)} 46,${gy + 3} 52,${gy + 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="68,${gy} 74,${gy} 74,${ry(rY)} 20,${ry(rY)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath(def.gateKind, 60, gy, false));
      });
      [[2, 3, 1], [5, 6, 4]].forEach(([rA, rB, rY]) => {
        const gy = (ry(rA) + ry(rB)) / 2;
        const rx = w - 20;
        lines.push(`<polyline points="${rx},${ry(rA)} ${rx - 26},${ry(rA)} ${rx - 26},${gy - 3} ${rx - 32},${gy - 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx},${ry(rB)} ${rx - 26},${ry(rB)} ${rx - 26},${gy + 3} ${rx - 32},${gy + 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx - 48},${gy} ${rx - 54},${gy} ${rx - 54},${ry(rY)} ${rx},${ry(rY)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath(def.gateKind, rx - 40, gy, true));
      });
    } else if (def.dipMode === 'xnor74266') {
      [[0, 1, 2], [4, 5, 3]].forEach(([rA, rB, rY]) => {
        const gy = (ry(rA) + ry(rB)) / 2;
        lines.push(`<polyline points="20,${ry(rA)} 46,${ry(rA)} 46,${gy - 3} 52,${gy - 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="20,${ry(rB)} 46,${ry(rB)} 46,${gy + 3} 52,${gy + 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="68,${gy} 74,${gy} 74,${ry(rY)} 20,${ry(rY)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath(def.gateKind, 60, gy, false));
      });
      [[1, 2, 3], [5, 6, 4]].forEach(([rA, rB, rY]) => {
        const gy = (ry(rA) + ry(rB)) / 2;
        const rx = w - 20;
        lines.push(`<polyline points="${rx},${ry(rA)} ${rx - 26},${ry(rA)} ${rx - 26},${gy - 3} ${rx - 32},${gy - 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx},${ry(rB)} ${rx - 26},${ry(rB)} ${rx - 26},${gy + 3} ${rx - 32},${gy + 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx - 48},${gy} ${rx - 54},${gy} ${rx - 54},${ry(rY)} ${rx},${ry(rY)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath(def.gateKind, rx - 40, gy, true));
      });
    } else {
      // Standard Quad (7400, 7408, 7432, 7486)
      [[0, 1, 2], [3, 4, 5]].forEach(([rA, rB, rY]) => {
        const gy = (ry(rA) + ry(rB)) / 2;
        lines.push(`<polyline points="20,${ry(rA)} 46,${ry(rA)} 46,${gy - 3} 52,${gy - 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="20,${ry(rB)} 46,${ry(rB)} 46,${gy + 3} 52,${gy + 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="68,${gy} 74,${gy} 74,${ry(rY)} 20,${ry(rY)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath(def.gateKind, 60, gy, false));
      });
      [[1, 2, 3], [4, 5, 6]].forEach(([rA, rB, rY]) => {
        const gy = (ry(rA) + ry(rB)) / 2;
        const rx = w - 20;
        lines.push(`<polyline points="${rx},${ry(rA)} ${rx - 26},${ry(rA)} ${rx - 26},${gy - 3} ${rx - 32},${gy - 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx},${ry(rB)} ${rx - 26},${ry(rB)} ${rx - 26},${gy + 3} ${rx - 32},${gy + 3}" fill="none" stroke="${leadIn}" stroke-width="1.2"/>`);
        lines.push(`<polyline points="${rx - 48},${gy} ${rx - 54},${gy} ${rx - 54},${ry(rY)} ${rx},${ry(rY)}" fill="none" stroke="${leadOut}" stroke-width="1.2"/>`);
        gates.push(miniDipGatePath(def.gateKind, rx - 40, gy, true));
      });
    }

    return `
      <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="pointer-events-none absolute inset-0" aria-hidden="true">
        ${lines.join('')}
        ${gates.join('')}
      </svg>
      <div class="w-full flex flex-col items-center pt-2.5 pointer-events-auto relative z-10">
        <span class="px-1.5 py-0.5 rounded bg-slate-950/85 border border-slate-700/70 text-[9.5px] font-black tracking-wider text-emerald-300" data-node-label="${escapeHtml(n.id)}">${escapeHtml(n.label || def.chipCode)}</span>
        <span class="text-[8px] font-bold text-slate-400 mt-0.5">${escapeHtml(def.gateKind)}</span>
      </div>
    `;
  }

  function renderNodes() {
    el.nodesLayer.innerHTML = state.nodes.map((n) => {
      const def = getNodeDef(n);
      if (!def) return '';
      const outs = lastEval.nodeOutputs[n.id] || [];
      const ins = lastEval.nodeInputs[n.id] || [];
      const powered = !state.powerMode || !lastEval.nodePowered || lastEval.nodePowered[n.id] !== false;
      const isOn = powered && (def.category === 'out'
        ? (n.type === 'LED' || n.type === 'BUZZER' || n.type === 'PROBE' ? Boolean(ins[0]) : ins.some(Boolean))
        : ((def.category === 'ic' || def.category === 'dip' || def.category === 'in') ? outs.some(Boolean) : Boolean(outs[0])));
      const isSelected = selectedIds.has(n.id);

      let innerHtml = '';
      if (n.type === 'VCC') {
        innerHtml = `
          <div class="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-400/65 text-xs font-black text-red-200">+5V</div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[9.5px] font-bold text-red-300 mt-1 truncate max-w-[74px]">${escapeHtml(n.label || 'VCC')}</span>
        `;
      } else if (n.type === 'GND') {
        innerHtml = `
          <div class="px-2.5 py-1 rounded-lg bg-emerald-500/18 border border-emerald-400/60 text-xs font-black text-emerald-200">GND</div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[9.5px] font-bold text-emerald-300/90 mt-1 truncate max-w-[74px]">${escapeHtml(n.label || '0V')}</span>
        `;
      } else if (n.type === 'BATTERY') {
        const val = n.value !== 0 ? 1 : 0;
        innerHtml = `
          <button type="button" data-toggle-input="${escapeHtml(n.id)}" class="switch-row" title="Encender o apagar fuente DC">
            <span class="switch-led ${val ? 'is-on' : ''}"></span>
            <span class="switch-track ${val ? 'is-on' : ''}"><span class="switch-thumb"></span></span>
          </button>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-black ${val ? 'text-amber-300' : 'text-slate-400'} mt-1 truncate max-w-[88px]">${escapeHtml(n.label || 'BAT 5V')}</span>
        `;
      } else if (n.type === 'CAPACITOR') {
        const charge = (lastEval.seqState && lastEval.seqState[n.id] && lastEval.seqState[n.id].charge) || 0;
        const pct = Math.round((charge / 3) * 100);
        innerHtml = `
          <div class="cap-bar-track"><div class="cap-bar-fill" style="width:${pct}%;"></div></div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-black ${charge > 0 ? 'text-amber-300' : 'text-slate-400'} mt-1.5 tabular-nums">${escapeHtml(n.label || 'CAP')} · ${pct}%</span>
        `;
      } else if (n.type === 'INPUT') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-toggle-input="${escapeHtml(n.id)}" class="switch-row" title="Alternar switch ${val ? '1 → 0' : '0 → 1'}">
            <span class="switch-led ${val ? 'is-on' : ''}"></span>
            <span class="switch-track ${val ? 'is-on' : ''}"><span class="switch-thumb"></span></span>
          </button>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold ${val ? 'text-emerald-300' : 'text-slate-400'} mt-1.5 truncate max-w-[88px]">${escapeHtml(n.label || 'SW')} · ${val}</span>
        `;
      } else if (n.type === 'BUTTON') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-hold-btn="${escapeHtml(n.id)}" class="push-btn-circle ${val ? 'is-on' : ''}" title="Mantén presionado para enviar 1">${val}</button>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold ${val ? 'text-emerald-300' : 'text-slate-400'} mt-1 truncate max-w-[80px]">${escapeHtml(n.label || 'BTN')}</span>
        `;
      } else if (n.type === 'TOGGLE_SW') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-toggle-input="${escapeHtml(n.id)}" class="toggle-lever-btn ${val ? 'is-on' : ''}" title="Alternar palanca ${val ? '1 → 0' : '0 → 1'}">
            <span class="toggle-lever-arm"></span>
          </button>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold ${val ? 'text-emerald-300' : 'text-slate-400'} mt-1 truncate max-w-[84px]">${escapeHtml(n.label || 'PAL')} · ${val}</span>
        `;
      } else if (n.type === 'ROCKER_SW') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-toggle-input="${escapeHtml(n.id)}" class="rocker-btn ${val ? 'is-on' : ''}" title="Alternar interruptor I/O ${val ? '1 → 0' : '0 → 1'}">
            <span class="rocker-face"><span>O</span><span>I</span></span>
          </button>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold ${val ? 'text-rose-300' : 'text-slate-400'} mt-1 truncate max-w-[84px]">${escapeHtml(n.label || 'I/O')} · ${val}</span>
        `;
      } else if (n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8') {
        const bits = Array.isArray(n.bits) ? n.bits : [];
        const cnt = def.outputs.length;
        let decVal = 0;
        const rows = [];
        for (let bi = 0; bi < cnt; bi += 1) {
          const bOn = bits[bi] ? 1 : 0;
          if (bOn) decVal |= (1 << bi);
          rows.push(`<div class="dip-sw-row"><span class="dip-sw-num">${bi + 1}</span><button type="button" data-toggle-dip="${escapeHtml(n.id)}:${bi}" class="dip-sw-track ${bOn ? 'is-on' : ''}" title="DIP ${bi + 1}: ${bOn ? 'ON (1)' : 'OFF (0)'}"><span class="dip-sw-knob"></span></button></div>`);
        }
        const hexStr = cnt >= 4 ? ` · 0x${decVal.toString(16).toUpperCase().padStart(cnt === 8 ? 2 : 1, '0')}` : '';
        innerHtml = `
          <div class="dip-sw-pack">${rows.join('')}</div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[9px] font-black text-rose-200 tabular-nums mt-1 truncate max-w-[96px]">${escapeHtml(n.label || def.label)}${hexStr}</span>
        `;
      } else if (n.type === 'HEX_PAD') {
        const hv = (Number(n.value) || 0) & 15;
        const hx = hv.toString(16).toUpperCase();
        const bin = hv.toString(2).padStart(4, '0');
        innerHtml = `
          <div class="hex-pad-box">
            <div class="hex-pad-row">
              <button type="button" data-hex-step="${escapeHtml(n.id)}:-1" class="hex-pad-step-btn" title="Decrementar valor hex">-</button>
              <span class="hex-pad-digit">${hx}</span>
              <button type="button" data-hex-step="${escapeHtml(n.id)}:1" class="hex-pad-step-btn" title="Incrementar valor hex">+</button>
            </div>
            <span class="text-[9px] font-black text-cyan-300/90 font-mono tracking-wider">${bin}</span>
            <span data-node-label="${escapeHtml(n.id)}" class="text-[9.5px] font-bold text-slate-300 truncate max-w-[90px]">${escapeHtml(n.label || 'HEX')} · ${hv}</span>
          </div>
        `;
      } else if (n.type === 'CLOCK') {
        const val = state.clockState ? 1 : 0;
        innerHtml = `
          <div data-node-label="${escapeHtml(n.id)}" class="px-2.5 py-1 rounded-lg font-black text-xs tabular-nums ${val ? 'bg-amber-400/25 text-amber-200 border border-amber-400/60' : 'bg-slate-800 text-slate-400 border border-slate-700'}">
            ${escapeHtml(n.label || 'CLK')} ${val}
          </div>
          <span class="text-[9px] font-bold text-slate-500 mt-1">${state.clockFreqHz} Hz</span>
        `;
      } else if (n.type === 'LED') {
        const lCol = n.color && HEX_COLOR_RE.test(n.color) ? n.color : '#34d399';
        const lRgb = hexToRgb(lCol);
        const lit = powered && Boolean(ins[0]);
        const bulbStyle = lit
          ? `style="background:radial-gradient(circle at 35% 30%, #ffffff, ${lCol} 48%, ${darkenHex(lCol, 0.52)} 100%);border-color:${lCol};box-shadow:0 0 22px rgba(${lRgb.r},${lRgb.g},${lRgb.b},0.9),0 0 42px rgba(${lRgb.r},${lRgb.g},${lRgb.b},0.45);"`
          : '';
        innerHtml = `
          <div class="led-bulb ${lit ? 'led-bulb-on' : ''}" ${bulbStyle}></div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold ${lit ? 'text-white' : 'text-slate-400'} mt-1 truncate max-w-[76px]"${lit ? ` style="color:${lCol};"` : ''}>${escapeHtml(n.label || 'LED')}</span>
        `;
      } else if (n.type === 'LED_RGB') {
        const rgb = powered ? CIRCUITS.decodeRgbChannels(ins[0], ins[1], ins[2]) : { hex: '#1e293b', glow: null, label: 'OFF', on: false };
        const bulbSt = rgb.on
          ? `style="background:radial-gradient(circle at 35% 30%, #ffffff, ${rgb.hex} 58%, ${darkenHex(rgb.hex, 0.5)} 100%);border-color:${rgb.hex};box-shadow:0 0 24px ${rgb.glow};"`
          : 'style="background:#0f172a;"';
        innerHtml = `
          <div class="led-rgb-bulb" ${bulbSt}></div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold mt-1.5 truncate max-w-[82px]" style="color:${rgb.on ? rgb.hex : '#94a3b8'};">${escapeHtml(n.label || 'RGB')} · ${rgb.label}</span>
        `;
      } else if (n.type === 'LED_BAR') {
        const vuColors = ['#ef4444', '#f97316', '#fbbf24', '#facc15', '#a3e635', '#34d399', '#22d3ee', '#38bdf8'];
        const customBarHex = n.color && HEX_COLOR_RE.test(n.color) ? n.color : null;
        const segs = [];
        let byteVal = 0;
        for (let bi = 0; bi < 8; bi += 1) {
          const on = Boolean(ins[bi]);
          if (on) byteVal |= (1 << (7 - bi));
          const col = customBarHex || vuColors[bi];
          const rgb = hexToRgb(col);
          segs.push(`<span class="led-bar-seg" style="${on ? `background:${col};border-color:${col};box-shadow:0 0 10px rgba(${rgb.r},${rgb.g},${rgb.b},0.8);` : ''}"></span>`);
        }
        innerHtml = `
          <div class="led-bar-stack">${segs.join('')}</div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[9px] font-black text-cyan-300 tabular-nums mt-0.5">${escapeHtml(n.label || 'BAR8')} · 0x${byteVal.toString(16).toUpperCase().padStart(2, '0')}</span>
        `;
      } else if (n.type === 'SEVEN_SEG') {
        const decoded = CIRCUITS.decodeSevenSeg(ins.slice(0, 4));
        const segTitle = n.label && n.label !== '7-SEG' ? n.label : '';
        innerHtml = `<div data-node-label="${escapeHtml(n.id)}">${sevenSegSvg(powered ? decoded.segments : [0,0,0,0,0,0,0], powered ? decoded.hex : '-', segTitle, powered ? n.color : '#334155')}</div>`;
      } else if (n.type === 'SEVEN_SEG_RGB') {
        const decoded = CIRCUITS.decodeSevenSeg(ins.slice(0, 4));
        const rgb = powered ? CIRCUITS.decodeRgbChannels(ins[4], ins[5], ins[6]) : { hex: '#334155', label: 'OFF', on: false };
        const segCol = rgb.on ? rgb.hex : '#334155';
        const segTitle = n.label && n.label !== '7-RGB' ? n.label : rgb.label;
        innerHtml = `<div data-node-label="${escapeHtml(n.id)}">${sevenSegSvg(powered ? decoded.segments : [0,0,0,0,0,0,0], powered ? decoded.hex : '-', segTitle, segCol)}</div>`;
      } else if (n.type === 'LED_MATRIX') {
        const mCol = n.color && HEX_COLOR_RE.test(n.color) ? n.color : '#34d399';
        const mRgb = hexToRgb(mCol);
        const dots = [];
        for (let rr = 0; rr < 4; rr += 1) {
          for (let cc = 0; cc < 4; cc += 1) {
            const on = Boolean(ins[rr]) && Boolean(ins[4 + cc]);
            dots.push(`<span class="led-matrix-dot" style="${on ? `background:${mCol};border-color:${mCol};box-shadow:0 0 8px rgba(${mRgb.r},${mRgb.g},${mRgb.b},0.85);` : ''}"></span>`);
          }
        }
        innerHtml = `
          <div class="led-matrix-grid">${dots.join('')}</div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[9.5px] font-black mt-1.5" style="color:${isOn ? mCol : '#94a3b8'};">${escapeHtml(n.label || 'MTX 4x4')}</span>
        `;
      } else if (n.type === 'BUZZER') {
        const on = powered && Boolean(ins[0]);
        innerHtml = `
          <div class="buzzer-cone ${on ? 'is-on' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>
          </div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-bold ${on ? 'text-amber-300' : 'text-slate-400'} mt-1 truncate max-w-[82px]">${escapeHtml(n.label || 'BUZ')}</span>
        `;
      } else if (n.type === 'PROBE') {
        const on = Boolean(ins[0]);
        innerHtml = `
          <div class="probe-badge ${on ? 'is-high' : ''}">${on ? 'HIGH' : 'LOW'}</div>
          <span data-node-label="${escapeHtml(n.id)}" class="text-[9.5px] font-bold ${on ? 'text-emerald-300' : 'text-slate-500'} mt-1 truncate max-w-[80px]">${escapeHtml(n.label || 'H/L')}</span>
        `;
      } else if (n.type === 'MUX2') {
        innerHtml = `
          ${gateSymbolSvg('MUX2', isOn, false)}
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-black tracking-wide ${isOn ? 'text-emerald-300' : 'text-cyan-200'} -mt-1 truncate max-w-[78px]">${escapeHtml(n.label || def.label)}</span>
        `;
      } else if (def.category === 'seq' && n.type === 'COUNTER4') {
        const seqSt = (lastEval.seqState && lastEval.seqState[n.id]) || { count: 0 };
        const cnt = seqSt.count & 15;
        const hex = cnt.toString(16).toUpperCase();
        innerHtml = `
          <div class="flex flex-col items-center gap-1">
            <span data-node-label="${escapeHtml(n.id)}" class="text-[9px] font-black uppercase tracking-wider text-amber-300/90">${escapeHtml(n.label || 'CNT4')}</span>
            <div class="px-2.5 py-1 rounded-xl bg-slate-950/90 border border-amber-400/40 font-black text-xl text-amber-300 tabular-nums leading-none">${hex}</div>
            <span class="text-[9px] font-bold text-slate-400 tabular-nums">${cnt.toString(2).padStart(4, '0')} · ${cnt}</span>
          </div>
        `;
      } else if (def.category === 'seq') {
        const qVal = outs[0] ? 1 : 0;
        innerHtml = `
          <div class="flex flex-col items-center gap-0.5">
            <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-black tracking-wide text-violet-300 truncate max-w-[72px]">${escapeHtml(n.label || def.label)}</span>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-black tabular-nums ${qVal ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45' : 'bg-slate-900 text-slate-400 border border-slate-700'}">Q = ${qVal}</span>
          </div>
        `;
      } else if (def.category === 'ic') {
        const col = getIcAccent(def.color);
        innerHtml = `
          <div class="flex flex-col items-center justify-center gap-0.5 px-6 text-center">
            <span class="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider" style="color:${col};">
              <span class="w-1.5 h-1.5 rounded-full" style="background:${col};"></span>IC
            </span>
            <span data-node-label="${escapeHtml(n.id)}" class="text-[11px] font-black tracking-wide text-white truncate max-w-[100px]">${escapeHtml(n.label || def.label)}</span>
          </div>
        `;
      } else if (def.category === 'dip') {
        innerHtml = dipInternalSchematicSvg(def, n, outs, ins);
      } else {
        innerHtml = `
          ${gateSymbolSvg(n.type, isOn, false)}
          <span data-node-label="${escapeHtml(n.id)}" class="text-[10px] font-black tracking-wide ${isOn ? 'text-emerald-300' : 'text-slate-300'} -mt-0.5 truncate max-w-[88px]">${escapeHtml(n.label || def.label)}</span>
        `;
      }

      let pinsHtml = '';
      if (def.category === 'dip' && Array.isArray(def.pins)) {
        const topPad = def.topPad || 26;
        const rowStep = def.rowStep || 28;
        pinsHtml = def.pins.map((p) => {
          const py = topPad + p.row * rowStep;
          const isLeft = p.side === 'left';
          const xStyle = isLeft ? 'left:0;' : 'left:100%;';
          const numStyle = isLeft ? `left:10px; top:${py}px;` : `right:10px; top:${py}px; text-align:right;`;
          if (p.dir === 'pwr') {
            return `<span class="dip-pwr-pin" style="${xStyle} top:${py}px;" title="Pin ${p.num}: ${escapeHtml(p.label)}"></span><span class="dip-pin-num" style="${numStyle}">${p.num}</span>`;
          }
          const active = p.dir === 'out' ? Boolean(outs[p.idx]) : Boolean(ins[p.idx]);
          const pending = pendingWire && pendingWire.anchorSide === p.dir && pendingWire.nodeId === n.id && pendingWire.pinIdx === p.idx;
          const attr = p.dir === 'out' ? `data-pin-out="${escapeHtml(n.id)}:${p.idx}"` : `data-pin-in="${escapeHtml(n.id)}:${p.idx}"`;
          const pwrRoleCls = p.role === 'vcc' ? 'dip-pwr-vcc' : (p.role === 'gnd' ? 'dip-pwr-gnd' : '');
          const title = `Pin ${p.num} (${p.label}) · ${p.dir === 'out' ? 'Salida' : 'Entrada'}`;
          return `<button type="button" ${attr} class="pin-dot ${pwrRoleCls} ${active && !pwrRoleCls ? 'pin-on' : ''} ${pending ? 'pin-pending' : ''}" style="${xStyle} top:${py}px;" title="${escapeHtml(title)}"></button><span class="dip-pin-num" style="${numStyle}">${p.role === 'vcc' || p.role === 'gnd' ? escapeHtml(p.label) : p.num}</span>`;
        }).join('');
      } else {
        const showInLabels = def.category === 'in' || n.type === 'LED' || n.type === 'BUZZER' || n.type === 'CAPACITOR' || n.type === 'SEVEN_SEG' || n.type === 'SEVEN_SEG_RGB' || n.type === 'LED_RGB' || n.type === 'LED_BAR' || n.type === 'LED_MATRIX' || n.type === 'MUX2' || def.category === 'seq' || def.category === 'ic';
        const showOutLabels = n.type === 'BATTERY' || n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8' || n.type === 'HEX_PAD' || def.category === 'seq' || def.category === 'ic';
        const inPins = def.inputs.map((lbl, idx) => {
          const count = def.inputs.length;
          const topPct = ((idx + 1) / (count + 1)) * 100;
          const active = Boolean(ins[idx]);
          const pending = pendingWire && pendingWire.anchorSide === 'in' && pendingWire.nodeId === n.id && pendingWire.pinIdx === idx;
          const pwrLblCls = def.vccPin === idx ? 'pin-label-vcc' : (def.gndPin === idx ? 'pin-label-gnd' : '');
          return `
            <button type="button" data-pin-in="${escapeHtml(n.id)}:${idx}" class="pin-dot ${active ? 'pin-on' : ''} ${pending ? 'pin-pending' : ''}" style="left:0; top:${topPct}%;" title="Entrada ${escapeHtml(lbl)}"></button>
            ${showInLabels ? `<span class="pin-label ${pwrLblCls}" style="left:11px; top:${topPct}%;">${escapeHtml(lbl)}</span>` : ''}
          `;
        }).join('');
        const outPins = def.outputs.map((lbl, idx) => {
          const count = def.outputs.length;
          const topPct = ((idx + 1) / (count + 1)) * 100;
          const active = Boolean(outs[idx]);
          const pending = pendingWire && pendingWire.anchorSide === 'out' && pendingWire.nodeId === n.id && pendingWire.pinIdx === idx;
          return `
            <button type="button" data-pin-out="${escapeHtml(n.id)}:${idx}" class="pin-dot ${active ? 'pin-on' : ''} ${pending ? 'pin-pending' : ''}" style="left:100%; top:${topPct}%;" title="Salida ${escapeHtml(lbl)} (arrastra o toca)"></button>
            ${showOutLabels ? `<span class="pin-label-right" style="right:11px; top:${topPct}%;">${escapeHtml(lbl)}</span>` : ''}
          `;
        }).join('');
        pinsHtml = inPins + outPins;
      }

      const rot = typeof CIRCUITS.normalizeRot === 'function' ? CIRCUITS.normalizeRot(n.rot) : 0;
      const rotStyle = rot ? ` transform:rotate(${rot}deg);` : '';
      const inputRotStyle = rot ? ` style="top:50%; bottom:auto; transform:translate(-50%,-50%) rotate(${-rot}deg);"` : '';
      const icCustomBorder = def.category === 'ic' && HEX_COLOR_RE.test(def.color || '') ? ` border-color:${def.color};` : '';
      const icClass = def.category === 'ic' ? `gate-node-ic ${HEX_COLOR_RE.test(def.color || '') ? '' : `ic-color-${def.color || 'cyan'}`}` : (def.category === 'dip' ? 'gate-node-dip' : '');
      const classes = ['gate-node', icClass, isOn ? 'gate-node-on' : '', !powered ? 'gate-node-unpowered' : '', isSelected ? 'gate-node-selected' : ''].filter(Boolean).join(' ');
      const unpoweredBadge = !powered ? `<span class="node-unpowered-badge">Sin VCC/GND</span>` : '';
      const hotkeyBadge = (n.type === 'INPUT' || n.type === 'BUTTON' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW') && n.hotkey
        ? `<span class="node-hotkey-badge" title="Tecla asignada: ${escapeHtml(n.hotkey)}">${escapeHtml(n.hotkey)}</span>`
        : '';
      const inspectBtn = (def.category === 'ic' && !def.missing)
        ? `<button type="button" data-inspect-ic="${escapeHtml(n.chipId)}" class="node-inspect-btn" title="Abrir circuito interno de este Chip IC" aria-label="Abrir circuito interno"><svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg></button>`
        : '';
      const rotBtn = `<button type="button" data-rot-node="${escapeHtml(n.id)}" class="node-rot-btn" title="Rotar 90° (R)" aria-label="Rotar 90 grados"><svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><polyline points="21 3 21 8 16 8"/></svg></button>`;
      const editInput = editingNodeId === n.id
        ? `<input type="text" data-label-input="${escapeHtml(n.id)}" class="node-label-input" maxlength="24"${inputRotStyle} value="${escapeHtml(n.label || def.label)}" />`
        : '';

      return `
        <div
          data-node-id="${escapeHtml(n.id)}"
          class="${classes}"
          style="left:${n.x}px; top:${n.y}px; width:${def.width}px; height:${def.height}px;${icCustomBorder}${rotStyle}"
          title="${def.category === 'ic' ? escapeHtml((def.name || def.label) + ' · Clic en el ojo para abrir interno · R: Rotar') : 'Doble clic o botón lápiz (F2) para renombrar · R: Rotar'}"
        >
          ${hotkeyBadge}
          <button type="button" data-edit-node="${escapeHtml(n.id)}" class="node-edit-btn" title="Cambiar etiqueta (F2 o doble clic)" aria-label="Editar etiqueta">
            <svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button type="button" data-del-node="${escapeHtml(n.id)}" class="node-del-btn" title="Eliminar componente" aria-label="Eliminar">
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          ${rotBtn}
          ${inspectBtn}
          ${pinsHtml}
          ${innerHtml}
          ${editInput}
          ${unpoweredBadge}
        </div>
      `;
    }).join('');

    if (editingNodeId) {
      const inp = el.nodesLayer.querySelector(`[data-label-input="${editingNodeId}"]`);
      if (inp) {
        labelEditCancel = false;
        inp.focus();
        inp.select();
        inp.addEventListener('blur', () => {
          commitLabelEdit(labelEditCancel);
        });
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            ev.stopPropagation();
            commitLabelEdit(false);
            try { inp.blur(); } catch (_) {}
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            labelEditCancel = true;
            commitLabelEdit(true);
            try { inp.blur(); } catch (_) {}
          }
        });
      }
    }

    updateNodeToolbar();
  }

  function commitLabelEdit(cancel) {
    if (!editingNodeId) return;
    const targetId = editingNodeId;
    const inp = el.nodesLayer ? el.nodesLayer.querySelector(`[data-label-input="${targetId}"]`) : null;
    const nextVal = inp ? inp.value.trim() : '';
    editingNodeId = null;
    labelEditCancel = false;
    if (!cancel && nextVal) {
      const node = state.nodes.find((x) => x.id === targetId);
      if (node && nextVal !== node.label) {
        pushHistory();
        node.label = nextVal;
        saveState(true);
        AUDIO.click();
      }
    }
    renderNodes();
  }

  function recomputeAndRender() {
    lastEval = CIRCUITS.evaluateCircuit(state.nodes, state.wires, state.clockState, lastEval.nodeOutputs, lastEval.seqState, state.customChips, 0, state.powerMode);
    state.nodes.forEach((n) => {
      if (n.type !== 'BUZZER') return;
      const powered = !state.powerMode || !lastEval.nodePowered || lastEval.nodePowered[n.id] !== false;
      const on = powered && Boolean(lastEval.nodeInputs[n.id] && lastEval.nodeInputs[n.id][0]);
      if (on && !prevBuzzerState[n.id] && AUDIO && typeof AUDIO.buzzer === 'function') {
        AUDIO.buzzer();
      }
      prevBuzzerState[n.id] = on;
    });
    renderNodes();
    renderWires();
  }

  function addIcNode(chipId) {
    const map = CIRCUITS.getChipMap(state.customChips);
    const chip = map[chipId];
    if (!chip) return;
    const fakeNode = { type: 'IC', chipId };
    const def = getNodeDef(fakeNode);
    pushHistory();
    const rect = el.stage.getBoundingClientRect();
    const center = clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const node = {
      id: `ic_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      type: 'IC',
      chipId,
      label: chip.name,
      x: clampNodeX(snapVal(center.x - def.width / 2 + (Math.random() - 0.5) * 60), def.width),
      y: clampNodeY(snapVal(center.y - def.height / 2 + (Math.random() - 0.5) * 60), def.height),
    };
    state.nodes.push(node);
    selectedIds.clear();
    selectedWireId = null;
    selectedIds.add(node.id);
    AUDIO.place();
    recomputeAndRender();
    saveState(true);
    showToast(`Chip ${chip.name} colocado`);
  }

  function updateInspectBanner() {
    if (!el.inspectBanner) return;
    if (!inspectStack.length) {
      el.inspectBanner.classList.add('hidden');
      return;
    }
    const cur = inspectStack[inspectStack.length - 1];
    if (el.inspectBannerText) {
      el.inspectBannerText.textContent = `Viendo interno: ${cur.chipName}`;
    }
    el.inspectBanner.classList.remove('hidden');
  }

  function exitChipInternal() {
    if (!inspectStack.length) return;
    const prev = inspectStack.pop();
    state.nodes = cloneDeep(prev.nodes);
    state.wires = cloneDeep(prev.wires);
    state.presetId = prev.presetId;
    selectedIds.clear();
    selectedWireId = null;
    pendingWire = null;
    activeWireDrag = null;
    draggingWire = null;
    editingNodeId = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
    updateInspectBanner();
    recomputeAndRender();
    fitView();
    AUDIO.click();
    showToast('De vuelta al circuito principal');
  }

  function openChipInternal(chipId) {
    const map = CIRCUITS.getChipMap(state.customChips);
    const chip = map[chipId];
    if (!chip || !Array.isArray(chip.nodes)) {
      showToast('No se encontró el circuito interno de este chip.');
      return;
    }
    inspectStack.push({
      chipName: chip.name,
      nodes: cloneDeep(state.nodes),
      wires: cloneDeep(state.wires),
      presetId: state.presetId,
    });
    state.nodes = cloneDeep(chip.nodes);
    state.wires = cloneDeep(chip.wires || []);
    selectedIds.clear();
    selectedWireId = null;
    pendingWire = null;
    activeWireDrag = null;
    draggingWire = null;
    editingNodeId = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
    closeChipModal();
    updateInspectBanner();
    recomputeAndRender();
    fitView();
    AUDIO.preset();
    showToast(`Abierto interno de ${chip.name}`);
  }

  function updateChipPreview() {
    if (!el.chipPreviewBox) return;
    if (el.chipFormError) el.chipFormError.classList.add('hidden');
    const name = el.chipNameInput ? el.chipNameInput.value : '';
    const title = el.chipTitleInput ? el.chipTitleInput.value : '';
    const res = CIRCUITS.packageCircuitAsChip(state.nodes, state.wires, {
      name: name.trim() || 'MI_CHIP',
      title,
      color: chipColor,
      selectedIds: chipScope === 'sel' ? selectedIds : null,
    }, state.customChips);
    if (!res.ok) {
      el.chipPreviewBox.innerHTML = `<span class="text-amber-300 font-semibold">${escapeHtml(res.error)}</span>`;
      return;
    }
    const ch = res.chip;
    el.chipPreviewBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-black text-white">Vista previa: <span style="color:${IC_DOT_COLORS[ch.color] || '#22d3ee'};">${escapeHtml(ch.name)}</span></span>
        <span class="text-[10px] text-slate-400 tabular-nums">${ch.nodes.length} nodos · ${ch.wires.length} cables</span>
      </div>
      <div class="mt-1.5 flex flex-wrap items-center gap-3 text-[11px]">
        <span><strong class="text-emerald-300">Entradas (${ch.inputs.length}):</strong> ${escapeHtml(ch.inputs.join(', '))}</span>
        <span><strong class="text-cyan-300">Salidas (${ch.outputs.length}):</strong> ${escapeHtml(ch.outputs.join(', '))}</span>
      </div>
    `;
  }

  function renderChipLibrary() {
    if (!el.chipLibraryList) return;
    el.chipLibraryList.innerHTML = state.customChips.map((ch) => {
      const col = IC_DOT_COLORS[ch.color] || '#22d3ee';
      const inCnt = (ch.inputs || []).length;
      const outCnt = (ch.outputs || []).length;
      const delBtn = ch.builtin
        ? `<span class="text-[10px] font-bold text-slate-500 px-1.5">Base</span>`
        : `<button type="button" data-lib-del-chip="${escapeHtml(ch.id)}" class="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-[10px] font-bold transition">Eliminar</button>`;
      return `
        <div class="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${col};"></span>
                <p class="text-xs font-black text-white truncate">${escapeHtml(ch.name)}</p>
              </div>
              <p class="text-[10px] text-slate-400 truncate mt-0.5">${escapeHtml(ch.title || ch.name)} · ${inCnt} ent. → ${outCnt} sal.</p>
            </div>
            ${delBtn}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-lib-place-chip="${escapeHtml(ch.id)}" class="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-100 text-[10px] font-extrabold transition">Colocar</button>
            <button type="button" data-lib-open-chip="${escapeHtml(ch.id)}" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-bold transition">Abrir interno</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function updateChipScopeUI() {
    if (el.chipScopeAll) el.chipScopeAll.classList.toggle('is-active', chipScope === 'all');
    if (el.chipScopeSel) {
      el.chipScopeSel.classList.toggle('is-active', chipScope === 'sel');
      el.chipScopeSel.textContent = selectedIds.size >= 2 ? `Solo selección (${selectedIds.size})` : 'Solo selección';
    }
    updateChipPreview();
  }

  function openChipModal() {
    if (!el.chipModal) return;
    closePresetMenu();
    chipScope = selectedIds.size >= 2 ? 'sel' : 'all';
    if (el.chipFormError) el.chipFormError.classList.add('hidden');
    updateChipScopeUI();
    renderChipLibrary();
    el.chipModal.classList.remove('hidden');
    el.chipModal.classList.add('flex');
    AUDIO.click();
  }

  function closeChipModal() {
    if (!el.chipModal) return;
    el.chipModal.classList.add('hidden');
    el.chipModal.classList.remove('flex');
  }

  function handleSaveChip() {
    const res = CIRCUITS.packageCircuitAsChip(state.nodes, state.wires, {
      name: el.chipNameInput ? el.chipNameInput.value : '',
      title: el.chipTitleInput ? el.chipTitleInput.value : '',
      color: chipColor,
      selectedIds: chipScope === 'sel' ? selectedIds : null,
    }, state.customChips);
    if (!res.ok) {
      if (el.chipFormError) {
        el.chipFormError.textContent = res.error;
        el.chipFormError.classList.remove('hidden');
      }
      return;
    }
    pushHistory();
    state.customChips.push(res.chip);
    if (el.chipNameInput) el.chipNameInput.value = '';
    if (el.chipTitleInput) el.chipTitleInput.value = '';
    activePaletteGroup = 'chips';
    renderPalette();
    renderChipLibrary();
    updateChipPreview();
    saveState(true);
    AUDIO.chip();
    showToast(`Chip IC guardado: ${res.chip.name}`);
  }

  function deleteChipById(chipId) {
    const target = state.customChips.find((c) => c.id === chipId);
    if (!target || target.builtin) return;
    const inUse = state.nodes.some((n) => n.type === 'IC' && n.chipId === chipId);
    if (inUse) {
      showToast('Elimina primero las instancias de este chip del lienzo.');
      return;
    }
    pushHistory();
    state.customChips = state.customChips.filter((c) => c.id !== chipId);
    renderPalette();
    renderChipLibrary();
    saveState(true);
    AUDIO.disconnect();
    showToast(`Chip eliminado: ${target.name}`);
  }

  function addNode(type) {
    const def = CIRCUITS.NODE_TYPES[type];
    if (!def) return;
    pushHistory();
    const rect = el.stage.getBoundingClientRect();
    const center = clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const countOfType = state.nodes.filter((n) => n.type === type).length + 1;
    const defaultLbl = type === 'INPUT' ? `SW ${countOfType}`
      : (type === 'BUTTON' ? `BTN ${countOfType}`
      : (type === 'TOGGLE_SW' ? `PAL ${countOfType}`
      : (type === 'ROCKER_SW' ? `I/O ${countOfType}`
      : (type === 'DIP_2' || type === 'DIP_4' || type === 'DIP_8' || type === 'HEX_PAD' ? `${def.label} ${countOfType}`
      : (type === 'LED' ? `LED ${countOfType}` : def.label)))));
    const node = {
      id: `${type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 100)}`,
      type,
      label: defaultLbl,
      x: clampNodeX(snapVal(center.x - def.width / 2 + (Math.random() - 0.5) * 80), def.width),
      y: clampNodeY(snapVal(center.y - def.height / 2 + (Math.random() - 0.5) * 80), def.height),
      value: type === 'BATTERY' ? 1 : 0,
    };
    if (type === 'DIP_2' || type === 'DIP_4' || type === 'DIP_8') {
      node.bits = new Array(def.outputs.length).fill(0);
    }
    state.nodes.push(node);
    selectedIds.clear();
    selectedWireId = null;
    selectedIds.add(node.id);
    AUDIO.place();
    recomputeAndRender();
    saveState(true);
  }

  function rotateNodes(ids, deltaDeg) {
    const targetSet = new Set(ids);
    if (!targetSet.size) return;
    const step = Number(deltaDeg) || 90;
    let rotated = 0;
    let lastRot = 0;
    pushHistory();
    state.nodes.forEach((n) => {
      if (!targetSet.has(n.id)) return;
      n.rot = CIRCUITS.normalizeRot((n.rot || 0) + step);
      lastRot = n.rot;
      rotated += 1;
    });
    if (!rotated) return;
    state.wires.forEach((w) => {
      if ((targetSet.has(w.from) || targetSet.has(w.to)) && Array.isArray(w.bends)) {
        delete w.bends;
      }
    });
    AUDIO.click();
    recomputeAndRender();
    saveState(true);
    showToast(rotated === 1 ? `Rotado a ${lastRot}°` : `${rotated} componente(s) rotados`);
  }

  function deleteNodes(ids) {
    const targetSet = new Set(ids);
    if (!targetSet.size) return;
    pushHistory();
    state.nodes = state.nodes.filter((n) => !targetSet.has(n.id));
    state.wires = state.wires.filter((w) => !targetSet.has(w.from) && !targetSet.has(w.to));
    targetSet.forEach((id) => selectedIds.delete(id));
    if (selectedWireId && !state.wires.some((w) => w.id === selectedWireId)) selectedWireId = null;
    if (pendingWire && targetSet.has(pendingWire.nodeId)) pendingWire = null;
    AUDIO.disconnect();
    recomputeAndRender();
    saveState(true);
  }

  function duplicateSelection(baseIds, keepOriginalSelected) {
    const sourceNodes = state.nodes.filter((n) => baseIds.has(n.id));
    if (!sourceNodes.length) return;
    pushHistory();
    const idMap = Object.create(null);
    const createdIds = [];
    sourceNodes.forEach((n) => {
      const def = getNodeDef(n) || { width: 112, height: 68 };
      const newId = `${n.type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      idMap[n.id] = newId;
      createdIds.push(newId);
      state.nodes.push({
        ...cloneDeep(n),
        id: newId,
        x: clampNodeX(n.x + 36, def.width),
        y: clampNodeY(n.y + 36, def.height),
      });
    });
    state.wires.slice().forEach((w) => {
      if (idMap[w.from] && idMap[w.to]) {
        const dup = {
          id: `w_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          from: idMap[w.from],
          fromPin: w.fromPin || 0,
          to: idMap[w.to],
          toPin: w.toPin || 0,
        };
        if (Array.isArray(w.bends) && w.bends.length) {
          dup.bends = w.bends.map((b) => ({ x: clampWireX(b.x + 36), y: clampWireY(b.y + 36) }));
        }
        if (w.color && WIRE_COLORS[w.color]) {
          dup.color = w.color;
        }
        state.wires.push(dup);
      }
    });
    if (!keepOriginalSelected) selectedIds.clear();
    selectedWireId = null;
    createdIds.forEach((id) => selectedIds.add(id));
    AUDIO.place();
    recomputeAndRender();
    saveState(true);
    showToast(`${createdIds.length} componente(s) duplicado(s)`);
  }

  function connectWire(fromId, fromPin, toId, toPin) {
    if (fromId === toId) {
      showToast('No puedes conectar un componente consigo mismo.');
      return;
    }
    pushHistory();
    state.wires = state.wires.filter((w) => !(w.to === toId && w.toPin === toPin));
    state.wires.push({
      id: `w_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      from: fromId,
      fromPin,
      to: toId,
      toPin,
    });
    AUDIO.connect();
    recomputeAndRender();
    saveState(true);
  }

  function tryConnectPins(aSide, aNodeId, aPinIdx, bSide, bNodeId, bPinIdx) {
    if (aSide === bSide) return false;
    if (aSide === 'out') {
      connectWire(aNodeId, aPinIdx, bNodeId, bPinIdx);
    } else {
      connectWire(bNodeId, bPinIdx, aNodeId, aPinIdx);
    }
    return true;
  }

  function autoIncrementLabel(label, existingLabels) {
    const base = String(label || 'NODE').trim();
    if (!existingLabels.has(base)) return base;
    const m = base.match(/^(.*?)(\d+)$/);
    const prefix = m ? m[1] : `${base} `;
    let num = m ? parseInt(m[2], 10) + 1 : 2;
    let candidate = `${prefix}${num}`;
    while (existingLabels.has(candidate)) {
      num += 1;
      candidate = `${prefix}${num}`;
    }
    return candidate;
  }

  function copySelection() {
    if (!selectedIds.size) return;
    const nodes = state.nodes.filter((n) => selectedIds.has(n.id));
    if (!nodes.length) return;
    const wires = state.wires.filter((w) => selectedIds.has(w.from) && selectedIds.has(w.to));
    clipboard = { nodes: cloneDeep(nodes), wires: cloneDeep(wires) };
    AUDIO.click();
    showToast(`${nodes.length} componente(s) copiados (Ctrl+V para pegar)`);
  }

  function pasteClipboard() {
    if (!clipboard || !clipboard.nodes.length) return;
    pushHistory();
    const existingLabels = new Set(state.nodes.map((n) => String(n.label || '').trim()));
    const idMap = Object.create(null);
    const createdIds = [];
    clipboard.nodes.forEach((n) => {
      const def = getNodeDef(n) || { width: 112, height: 68 };
      const newId = `${n.type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      idMap[n.id] = newId;
      createdIds.push(newId);
      const nextLabel = autoIncrementLabel(n.label || def.label, existingLabels);
      existingLabels.add(nextLabel);
      state.nodes.push({
        ...cloneDeep(n),
        id: newId,
        label: nextLabel,
        x: clampNodeX(snapVal(n.x + 36), def.width),
        y: clampNodeY(snapVal(n.y + 36), def.height),
      });
    });
    clipboard.wires.forEach((w) => {
      if (idMap[w.from] && idMap[w.to]) {
        const dup = {
          id: `w_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          from: idMap[w.from],
          fromPin: w.fromPin || 0,
          to: idMap[w.to],
          toPin: w.toPin || 0,
        };
        if (Array.isArray(w.bends) && w.bends.length) {
          dup.bends = w.bends.map((b) => ({ x: clampWireX(b.x + 36), y: clampWireY(b.y + 36) }));
        }
        if (w.color && WIRE_COLORS[w.color]) dup.color = w.color;
        state.wires.push(dup);
      }
    });
    // Advance clipboard offset slightly so consecutive pastes cascade nicely
    clipboard.nodes.forEach((n) => { n.x += 24; n.y += 24; });
    selectedIds.clear();
    selectedWireId = null;
    createdIds.forEach((id) => selectedIds.add(id));
    AUDIO.place();
    recomputeAndRender();
    saveState(true);
    showToast(`${createdIds.length} componente(s) pegados`);
  }

  function recordScopeTick() {
    if (!SCOPE || scopePaused) return;
    const channels = SCOPE.extractSignalChannels(state.nodes, lastEval, state.customChips);
    SCOPE.pushScopeSample(scopeState, channels);
    if (scopeOpen) renderOscilloscope();
  }

  function renderOscilloscope() {
    if (!SCOPE || !el.oscilloscopePanel || !el.scopeCanvas) return;
    if (el.scopeChannels) {
      const chs = scopeState.channels || [];
      el.scopeChannels.innerHTML = chs.map((ch) => {
        const on = scopeSelectedKeys.size === 0 || scopeSelectedKeys.has(ch.key);
        return `<button type="button" data-scope-ch="${escapeHtml(ch.key)}" class="scope-ch-chip ${on ? 'is-active' : ''}">
          <span class="w-2 h-2 rounded-full" style="background:${ch.color};"></span>
          <span>${escapeHtml(ch.label)}</span>
        </button>`;
      }).join('');
    }
    SCOPE.renderScopeCanvas(el.scopeCanvas, scopeState, scopeSelectedKeys, scopeHoverIdx);
  }

  function toggleOscilloscope(forceOpen) {
    scopeOpen = typeof forceOpen === 'boolean' ? forceOpen : !scopeOpen;
    if (el.oscilloscopePanel) el.oscilloscopePanel.classList.toggle('hidden', !scopeOpen);
    if (el.btnOscilloscope) {
      el.btnOscilloscope.setAttribute('aria-pressed', String(scopeOpen));
      el.btnOscilloscope.classList.toggle('bg-cyan-500/30', scopeOpen);
    }
    if (scopeOpen) {
      if (SCOPE && (!scopeState.samples || !scopeState.samples.length)) {
        const channels = SCOPE.extractSignalChannels(state.nodes, lastEval, state.customChips);
        SCOPE.pushScopeSample(scopeState, channels);
      }
      requestAnimationFrame(() => renderOscilloscope());
      AUDIO.click();
    }
    if (activePaletteGroup === 'outputs') renderPalette();
  }

  const KMAP_COLORS = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#38bdf8'];

  function renderKarnaughTab() {
    if (!el.kmapBody || !lastTruthTable) return;
    const km = CIRCUITS.computeKarnaughMap(lastTruthTable, kmapOutputIdx);
    lastKmapResult = km;
    if (!km.supported) {
      el.kmapBody.innerHTML = `<p class="p-4 text-center text-xs text-slate-400">${escapeHtml(km.reason || 'Mapa de Karnaugh no disponible para este circuito.')}</p>`;
      return;
    }

    const outTabs = lastTruthTable.outputs.length > 1
      ? `<div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[11px] font-bold text-slate-400">Salida:</span>
          ${lastTruthTable.outputs.map((o, idx) => `<button type="button" data-kmap-out="${idx}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${idx === kmapOutputIdx ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100' : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'}">${escapeHtml(o.label || `OUT${idx}`)}</button>`).join('')}
        </div>`
      : '';

    const cellGroups = Object.create(null);
    km.groups.forEach((g, gi) => {
      g.cells.forEach((cl) => {
        const k = `${cl.r},${cl.c}`;
        if (!cellGroups[k]) cellGroups[k] = [];
        cellGroups[k].push(gi);
      });
    });

    const cornerLbl = `${km.rowVarNames.join('')}\\${km.colVarNames.join('')}`;
    const thCols = km.colLabels.map((lbl) => `<th class="px-2 py-1 text-[11px] font-black text-cyan-300 tabular-nums">${escapeHtml(lbl)}</th>`).join('');
    const rowsHtml = km.grid.map((row, r) => {
      const tds = row.map((cell, c) => {
        const gs = cellGroups[`${r},${c}`] || [];
        const activeG = kmapHighlightGroup >= 0 ? (gs.includes(kmapHighlightGroup) ? kmapHighlightGroup : -1) : (gs.length ? gs[0] : -1);
        const col = activeG >= 0 ? KMAP_COLORS[km.groups[activeG].colorIdx % KMAP_COLORS.length] : null;
        const dim = kmapHighlightGroup >= 0 && !gs.includes(kmapHighlightGroup);
        const style = col
          ? `style="border-color:${col}; box-shadow: inset 0 0 0 1px ${col}55, 0 0 10px ${col}33;${dim ? ' opacity:0.38;' : ''}"`
          : (dim ? 'style="opacity:0.38;"' : '');
        return `<td class="kmap-cell ${cell.val ? 'kmap-cell-one' : 'text-slate-500'}" ${style}>
          <span class="kmap-cell-minterm">m${cell.minterm}</span>
          <span class="text-sm tabular-nums">${cell.val}</span>
        </td>`;
      }).join('');
      return `<tr><th class="px-2 py-1 text-[11px] font-black text-emerald-300 tabular-nums">${escapeHtml(km.rowLabels[r])}</th>${tds}</tr>`;
    }).join('');

    const groupsHtml = km.groups.length
      ? km.groups.map((g, gi) => {
          const col = KMAP_COLORS[g.colorIdx % KMAP_COLORS.length];
          const isAct = kmapHighlightGroup === gi;
          return `<button type="button" data-kmap-group="${gi}" class="kmap-group-pill" style="background:${col}${isAct ? '40' : '20'}; border-color:${col}; color:#f8fafc;">
            <span class="w-2 h-2 rounded-full" style="background:${col};"></span>
            <span>${escapeHtml(g.term)}</span>
          </button>`;
        }).join('')
      : '<span class="text-[11px] text-slate-400">Sin grupos (salida constante 0)</span>';

    el.kmapBody.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">${outTabs}</div>
      <div class="overflow-x-auto py-1">
        <table class="kmap-table">
          <thead><tr><th class="px-2 py-1 text-[10px] font-bold text-slate-400">${escapeHtml(cornerLbl)}</th>${thCols}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="p-3 rounded-xl bg-slate-900/90 border border-cyan-400/35 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-[10px] font-black uppercase tracking-wider text-cyan-300">Expresión booleana simplificada (SOP)</p>
          <button type="button" id="btn-kmap-insert" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition active:scale-95" title="Reemplazar el lienzo con el circuito mínimo equivalente de todas las salidas (respetando Modo Energía)">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/></svg>
            <span>${lastTruthTable.outputs.length > 1 ? `Insertar diagrama (${lastTruthTable.outputs.length} salidas)` : 'Insertar diagrama simplificado'}</span>
          </button>
        </div>
        <p class="text-sm sm:text-base font-black text-white font-mono break-all">${escapeHtml(km.expression)}</p>
        <div class="flex flex-wrap items-center gap-1.5 pt-1">${groupsHtml}</div>
        <p class="text-[10px] text-slate-400 tabular-nums">Mintérminos (Σm): ${km.minterms.length ? km.minterms.join(', ') : 'ninguno'}</p>
      </div>
    `;
  }

  function switchAnalysisTab(tab) {
    activeAnalysisTab = tab === 'kmap' ? 'kmap' : 'truth';
    if (el.btnTabTruth) {
      el.btnTabTruth.classList.toggle('is-active', activeAnalysisTab === 'truth');
      el.btnTabTruth.setAttribute('aria-selected', String(activeAnalysisTab === 'truth'));
    }
    if (el.btnTabKmap) {
      el.btnTabKmap.classList.toggle('is-active', activeAnalysisTab === 'kmap');
      el.btnTabKmap.setAttribute('aria-selected', String(activeAnalysisTab === 'kmap'));
    }
    if (el.truthBody) el.truthBody.classList.toggle('hidden', activeAnalysisTab !== 'truth');
    if (el.kmapBody) el.kmapBody.classList.toggle('hidden', activeAnalysisTab !== 'kmap');
    if (activeAnalysisTab === 'kmap') renderKarnaughTab();
  }

  function openTruthTable() {
    const tbl = CIRCUITS.computeTruthTable(state.nodes, state.wires, state.clockState, state.customChips, state.powerMode);
    lastTruthTable = tbl;
    kmapOutputIdx = 0;
    kmapHighlightGroup = -1;
    if (!tbl.inputs.length || !tbl.outputs.length) {
      el.truthSubtitle.textContent = 'Agrega al menos un Switch (0/1) y una Salida LED para generar la tabla.';
      el.truthBody.innerHTML = '<p class="p-6 text-center text-xs text-slate-500">Sin entradas o salidas LED suficientes en el circuito actual.</p>';
    } else {
      el.truthSubtitle.textContent = `${tbl.inputs.length} entrada(s) · ${tbl.outputs.length} salida(s) LED · ${tbl.rows.length} combinaciones${tbl.truncated ? ' (mostrando las primeras 4 entradas)' : ''}.`;
      const thIn = tbl.inputs.map((inp) => `<th class="px-3 py-2 text-center text-[11px] font-black text-emerald-300 border-b border-slate-800">${escapeHtml(inp.label || 'IN')}</th>`).join('');
      const thOut = tbl.outputs.map((out) => `<th class="px-3 py-2 text-center text-[11px] font-black text-cyan-300 border-b border-slate-800 border-l border-slate-800/80">${escapeHtml(out.label || 'LED')}</th>`).join('');
      const bodyRows = tbl.rows.map((row) => {
        const inCells = row.inVals.map((v) => `<td class="px-3 py-2 text-center text-xs font-bold tabular-nums ${v ? 'text-emerald-200 bg-emerald-500/10' : 'text-slate-500'}">${v}</td>`).join('');
        const outCells = row.outVals.map((v) => `<td class="px-3 py-2 text-center text-xs font-black tabular-nums border-l border-slate-800/80 ${v ? 'text-cyan-200 bg-cyan-500/15' : 'text-slate-500'}">${v}</td>`).join('');
        return `<tr class="border-t border-slate-800/60">${inCells}${outCells}</tr>`;
      }).join('');
      el.truthBody.innerHTML = `<table class="w-full border-collapse"><thead><tr class="bg-slate-900/90">${thIn}${thOut}</tr></thead><tbody>${bodyRows}</tbody></table>`;
    }
    switchAnalysisTab(activeAnalysisTab);
    el.truthModal.classList.remove('hidden');
    el.truthModal.classList.add('flex');
    AUDIO.click();
  }

  function closeTruthTable() {
    el.truthModal.classList.add('hidden');
    el.truthModal.classList.remove('flex');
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

  function updateClockUI() {
    if (el.clockDot) {
      el.clockDot.className = state.clockRunning ? 'clock-dot-corner bg-emerald-400 animate-pulse' : 'clock-dot-corner bg-slate-500';
    }
    if (el.btnClockToggle) {
      el.btnClockToggle.title = state.clockRunning ? 'Reloj activo (clic para pausar)' : 'Reloj pausado (clic para iniciar)';
    }
    if (el.btnClockFreq) el.btnClockFreq.textContent = `${state.clockFreqHz} Hz`;
  }

  function stepClockOnce() {
    state.clockState = state.clockState ? 0 : 1;
    recomputeAndRender();
    recordScopeTick();
  }

  function startClockLoop() {
    if (clockTimer) clearInterval(clockTimer);
    const intervalMs = Math.max(125, Math.round(1000 / (state.clockFreqHz || 1)));
    clockTimer = setInterval(() => {
      if (!state.clockRunning) return;
      if (editingNodeId || isColorPickerActive()) return;
      const hasClk = state.nodes.some((n) => n.type === 'CLOCK' || n.type === 'IC_555' || n.type === 'CAPACITOR');
      if (!hasClk && !scopeOpen) return;
      stepClockOnce();
    }, intervalMs);
  }

  function exportCircuitPNG() {
    if (!state.nodes.length) {
      showToast('Agrega componentes antes de exportar.');
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const byId = Object.create(null);
    state.nodes.forEach((n) => {
      byId[n.id] = n;
      const b = CIRCUITS.getNodeBounds ? CIRCUITS.getNodeBounds(n, state.customChips) : null;
      if (b) {
        minX = Math.min(minX, b.left);
        minY = Math.min(minY, b.top);
        maxX = Math.max(maxX, b.right);
        maxY = Math.max(maxY, b.bottom);
        return;
      }
      const d = getNodeDef(n);
      if (!d) return;
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + d.width);
      maxY = Math.max(maxY, n.y + d.height);
    });
    const pad = 68;
    const w = Math.max(520, maxX - minX + pad * 2);
    const h = Math.max(320, maxY - minY + pad * 2 + 44);
    const scale = 2;
    const cv = document.createElement('canvas');
    cv.width = w * scale;
    cv.height = h * scale;
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 18px Inter, system-ui, sans-serif';
    ctx.fillText('Laboratorio de Compuertas Lógicas · RDev × Gemini', 24, 34);

    const ox = -minX + pad;
    const oy = -minY + pad + 26;

    // Orthogonal rounded wires with smart routing, colors, bridge arcs and junction dots
    const exportWireInfos = computeAllWirePolylines(byId, ox, oy);
    const exportJunctions = computeJunctionDots(exportWireInfos);
    const exportNetColors = Object.create(null);
    exportWireInfos.forEach((info) => {
      if (info.wire.color && WIRE_COLORS[info.wire.color] && !exportNetColors[info.netKey]) {
        exportNetColors[info.netKey] = info.wire.color;
      }
    });
    const exportBridges = [];
    exportWireInfos.forEach((info) => {
      const bd = CIRCUITS && typeof CIRCUITS.computeWireBridgeData === 'function'
        ? CIRCUITS.computeWireBridgeData(info.pts, exportWireInfos, info.netKey, exportJunctions.hasJunction, CORNER_R, BRIDGE_R)
        : { d: buildWirePathWithBridges(info.pts, exportWireInfos, info.netKey, exportJunctions.hasJunction), bridges: [] };
      const path2d = new Path2D(bd.d);
      const ws = getWireStyle(info.wire, info.isOn);
      ctx.strokeStyle = ws.stroke;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(path2d);
      if (bd.bridges && bd.bridges.length) {
        bd.bridges.forEach((bp) => exportBridges.push({ bp, stroke: ws.stroke }));
      }
    });
    exportBridges.forEach((ov) => {
      const p2 = new Path2D(ov.bp);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 7.5;
      ctx.stroke(p2);
      ctx.strokeStyle = ov.stroke;
      ctx.lineWidth = 3;
      ctx.stroke(p2);
    });
    exportJunctions.dots.forEach((dot) => {
      const nc = exportNetColors[dot.netKey];
      const ws = getWireStyle(nc ? { color: nc } : null, dot.isOn);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = ws.stroke;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#060a14';
      ctx.stroke();
    });

    // Nodes
    state.nodes.forEach((n) => {
      const def = getNodeDef(n);
      if (!def) return;
      const outs = lastEval.nodeOutputs[n.id] || [];
      const ins = lastEval.nodeInputs[n.id] || [];
      const on = def.category === 'out' ? ins.some(Boolean) : (def.category === 'ic' ? outs.some(Boolean) : Boolean(outs[0]));
      const icAccent = def.category === 'ic' ? (IC_DOT_COLORS[def.color] || '#22d3ee') : null;
      const rot = typeof CIRCUITS.normalizeRot === 'function' ? CIRCUITS.normalizeRot(n.rot) : 0;

      ctx.save();
      ctx.translate(n.x + ox + def.width / 2, n.y + oy + def.height / 2);
      if (rot) ctx.rotate((rot * Math.PI) / 180);
      ctx.translate(-def.width / 2, -def.height / 2);

      ctx.fillStyle = def.category === 'ic' ? '#090f1e' : '#0f172a';
      ctx.strokeStyle = icAccent || (on ? '#34d399' : '#475569');
      ctx.lineWidth = def.category === 'ic' ? 2.4 : 2;
      ctx.beginPath();
      ctx.roundRect(0, 0, def.width, def.height, def.category === 'ic' ? 9 : 12);
      ctx.fill();
      ctx.stroke();

      if (def.category === 'ic') {
        ctx.fillStyle = '#060a14';
        ctx.beginPath();
        ctx.arc(def.width / 2, 0, 7, 0, Math.PI, false);
        ctx.fill();
        ctx.strokeStyle = icAccent;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 9px Inter, system-ui, sans-serif';
        def.inputs.forEach((lbl, idx) => {
          const py = (def.height / (Math.max(1, def.inputs.length) + 1)) * (idx + 1) + 3;
          ctx.textAlign = 'left';
          ctx.fillText(lbl, 8, py);
        });
        def.outputs.forEach((lbl, idx) => {
          const py = (def.height / (Math.max(1, def.outputs.length) + 1)) * (idx + 1) + 3;
          ctx.textAlign = 'right';
          ctx.fillText(lbl, def.width - 8, py);
        });
      }

      ctx.fillStyle = icAccent ? '#f8fafc' : (on ? '#a7f3d0' : '#e2e8f0');
      ctx.font = '800 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      let text = n.label || def.label;
      if (n.type === 'INPUT' || n.type === 'BUTTON' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW') text = `${n.label || 'IN'}: ${n.value ? 1 : 0}`;
      else if (n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8') {
        const bStr = (Array.isArray(n.bits) ? n.bits : []).map((b) => (b ? '1' : '0')).join('');
        text = `${n.label || def.label}: ${bStr}`;
      } else if (n.type === 'HEX_PAD') text = `${n.label || 'HEX'}: ${((Number(n.value) || 0) & 15).toString(16).toUpperCase()}`;
      else if (n.type === 'CLOCK') text = `CLK: ${state.clockState ? 1 : 0}`;
      else if (n.type === 'LED') text = `${n.label || 'LED'}: ${ins[0] ? 'ON' : 'OFF'}`;
      else if (n.type === 'SEVEN_SEG') text = `HEX: ${CIRCUITS.decodeSevenSeg(ins).hex}`;
      else if (n.type === 'COUNTER4') {
        const cnt = (lastEval.seqState && lastEval.seqState[n.id] && lastEval.seqState[n.id].count) || 0;
        text = `CNT4: ${cnt.toString(16).toUpperCase()}`;
      } else if (def.category === 'seq') {
        text = `${n.label || def.label} Q:${outs[0] ? 1 : 0}`;
      } else if (def.category === 'ic') {
        text = n.label || def.label;
      }
      ctx.fillText(text, def.width / 2, def.height / 2 + 5);
      ctx.restore();
    });

    const a = document.createElement('a');
    a.download = 'circuito-logico-v2.0-rdev.png';
    a.href = cv.toDataURL('image/png');
    a.click();
    AUDIO.click();
    showToast('Imagen PNG HD descargada.');
  }

  function parsePinAttr(target) {
    const outPin = target && target.closest('[data-pin-out]');
    if (outPin) {
      const [nodeId, pStr] = outPin.getAttribute('data-pin-out').split(':');
      return { side: 'out', nodeId, pinIdx: parseInt(pStr, 10) || 0 };
    }
    const inPin = target && target.closest('[data-pin-in]');
    if (inPin) {
      const [nodeId, pStr] = inPin.getAttribute('data-pin-in').split(':');
      return { side: 'in', nodeId, pinIdx: parseInt(pStr, 10) || 0 };
    }
    return null;
  }

  function deleteWireById(wid) {
    if (!wid || !state.wires.some((w) => w.id === wid)) return;
    pushHistory();
    state.wires = state.wires.filter((w) => w.id !== wid);
    if (selectedWireId === wid) selectedWireId = null;
    AUDIO.disconnect();
    recomputeAndRender();
    saveState(true);
  }

  function setSnapMode(enabled, notify) {
    if (state.snapToGrid === enabled) return;
    state.snapToGrid = enabled;
    updateMoveModeUI();
    AUDIO.click();
    saveState(false);
    if (notify) showToast(enabled ? 'Modo: Cuadrícula' : 'Modo: Libre');
  }

  function updateChallengesBadge() {
    const total = CHALLENGES && Array.isArray(CHALLENGES.CHALLENGES) ? CHALLENGES.CHALLENGES.length : 8;
    const done = Array.isArray(state.completedChallenges) ? state.completedChallenges.length : 0;
    const txt = `${done}/${total}`;
    if (el.challengesProgressBadge) el.challengesProgressBadge.textContent = txt;
    if (el.challengesModalProgress) el.challengesModalProgress.textContent = txt;
  }

  function renderChallengesGrid() {
    if (!el.challengesGrid || !CHALLENGES) return;
    const doneSet = new Set(state.completedChallenges || []);
    const list = CHALLENGES.CHALLENGES.filter((c) => challengeFilter === 'all' || c.diffKey === challengeFilter);
    el.challengesGrid.innerHTML = list.map((c) => {
      const done = doneSet.has(c.id);
      const isActive = activeChallengeId === c.id;
      const diffCls = c.diffKey === 'adv' ? 'ch-diff-adv' : (c.diffKey === 'mid' ? 'ch-diff-mid' : 'ch-diff-basic');
      const restrict = c.allowedLabel
        ? `<span class="text-[9.5px] font-bold text-rose-200 px-1.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35">${escapeHtml(c.allowedLabel)}</span>`
        : '';
      return `
        <div class="ch-card ${done ? 'is-done' : ''}">
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="ch-diff-badge ${diffCls}">${escapeHtml(c.difficulty)}</span>
                ${restrict}
              </div>
              ${done ? '<span class="text-[10px] font-black text-emerald-300">Completado</span>' : (isActive ? '<span class="text-[10px] font-black text-amber-300">En curso</span>' : '<span class="text-[10px] font-bold text-slate-500">Pendiente</span>')}
            </div>
            <h3 class="text-xs sm:text-sm font-black text-white">${escapeHtml(c.title)}</h3>
            <p class="text-[11px] text-slate-400 leading-snug">${escapeHtml(c.objective)}</p>
            <p class="text-[10px] text-cyan-300/85 font-semibold">${escapeHtml(c.inputs.length)} ent. (${escapeHtml(c.inputs.join(', '))}) → ${escapeHtml(c.outputs.length)} sal. (${escapeHtml(c.outputs.join(', '))})</p>
          </div>
          <div class="flex justify-end">
            <button type="button" data-start-challenge="${escapeHtml(c.id)}" class="px-3 py-1.5 rounded-xl ${isActive ? 'bg-amber-500/25 border border-amber-400/60 text-amber-100' : 'bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100'} text-[11px] font-extrabold transition active:scale-95">
              ${isActive ? 'Continuar reto' : (done ? 'Reintentar' : 'Iniciar reto')}
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  function openChallengesModal() {
    if (!el.challengesModal || !CHALLENGES) return;
    closePresetMenu();
    updateChallengesBadge();
    renderChallengesGrid();
    el.challengesModal.classList.remove('hidden');
    el.challengesModal.classList.add('flex');
    AUDIO.click();
  }

  function closeChallengesModal() {
    if (!el.challengesModal) return;
    el.challengesModal.classList.add('hidden');
    el.challengesModal.classList.remove('flex');
  }

  function updateChallengeBanner() {
    if (!el.challengeBanner || !CHALLENGES) return;
    const ch = activeChallengeId ? CHALLENGES.getChallengeById(activeChallengeId) : null;
    if (!ch) {
      el.challengeBanner.classList.add('hidden');
      return;
    }
    el.challengeBanner.classList.remove('hidden');
    if (el.challengeBannerDiff) {
      const diffCls = ch.diffKey === 'adv' ? 'ch-diff-adv' : (ch.diffKey === 'mid' ? 'ch-diff-mid' : 'ch-diff-basic');
      el.challengeBannerDiff.className = `ch-diff-badge ${diffCls}`;
      el.challengeBannerDiff.textContent = ch.difficulty;
    }
    if (el.challengeBannerTitle) el.challengeBannerTitle.textContent = ch.title;
    if (el.challengeBannerObj) el.challengeBannerObj.textContent = ch.objective;
    if (el.challengeBannerAllowed) {
      if (ch.allowedLabel) {
        el.challengeBannerAllowed.textContent = ch.allowedLabel;
        el.challengeBannerAllowed.classList.remove('hidden');
      } else {
        el.challengeBannerAllowed.classList.add('hidden');
      }
    }
    if (el.challengeHintText) {
      el.challengeHintText.textContent = `Pista: ${ch.hint}`;
      el.challengeHintText.classList.toggle('hidden', !activeChallengeHintOpen);
    }
    if (el.challengeResultBar) {
      if (!activeChallengeResult) {
        el.challengeResultBar.classList.add('hidden');
        el.challengeResultBar.innerHTML = '';
      } else {
        el.challengeResultBar.classList.remove('hidden');
        const r = activeChallengeResult;
        const idx = CHALLENGES.CHALLENGES.findIndex((c) => c.id === ch.id);
        const nextCh = idx >= 0 && idx < CHALLENGES.CHALLENGES.length - 1 ? CHALLENGES.CHALLENGES[idx + 1] : null;
        if (r.passed) {
          el.challengeResultBar.innerHTML = `
            <div class="ch-verify-pass flex flex-wrap items-center justify-between gap-2">
              <span>Reto superado · ${r.passedRows}/${r.totalRows} filas correctas (100%)</span>
              ${nextCh ? `<button type="button" data-next-challenge="${escapeHtml(nextCh.id)}" class="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-[10.5px] transition">Siguiente reto →</button>` : '<span class="text-emerald-200 font-black">Todos los retos completados</span>'}
            </div>
          `;
        } else {
          const errMsg = r.errors.length ? escapeHtml(r.errors[0]) : '';
          const firstFail = r.rowResults.find((rr) => !rr.ok);
          const failDetail = firstFail
            ? `Primera falla: [${firstFail.inVals.join(',')}] → esperado [${firstFail.expected.join(',')}], obtuviste [${firstFail.actual.join(',')}].`
            : '';
          el.challengeResultBar.innerHTML = `
            <div class="ch-verify-fail space-y-0.5">
              <div>Aciertos: ${r.passedRows}/${r.totalRows} (${r.scorePct}%)${errMsg ? ` · ${errMsg}` : ''}</div>
              ${failDetail ? `<div class="text-[10px] font-semibold text-rose-100/90 tabular-nums">${escapeHtml(failDetail)}</div>` : ''}
            </div>
          `;
        }
      }
    }
  }

  function startChallenge(id, keepBackup) {
    if (!CHALLENGES) return;
    const ch = CHALLENGES.getChallengeById(id);
    if (!ch) return;
    if (!keepBackup && !activeChallengeBackup) {
      activeChallengeBackup = {
        nodes: cloneDeep(state.nodes),
        wires: cloneDeep(state.wires),
        presetId: state.presetId,
      };
    }
    activeChallengeId = ch.id;
    activeChallengeHintOpen = false;
    activeChallengeResult = null;
    inspectStack.length = 0;
    updateInspectBanner();
    const starter = CHALLENGES.buildStarterCircuit(ch, state.powerMode);
    state.nodes = starter.nodes;
    state.wires = starter.wires;
    selectedIds.clear();
    selectedWireId = null;
    pendingWire = null;
    activeWireDrag = null;
    draggingWire = null;
    editingNodeId = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
    closeChallengesModal();
    updateChallengeBanner();
    recomputeAndRender();
    fitView();
    AUDIO.preset();
    showToast(`Reto iniciado: ${ch.title}`);
  }

  function verifyActiveChallenge() {
    if (!activeChallengeId || !CHALLENGES) return;
    const ch = CHALLENGES.getChallengeById(activeChallengeId);
    if (!ch) return;
    const res = CHALLENGES.validateChallenge(ch, state.nodes, state.wires, state.customChips, state.powerMode);
    activeChallengeResult = res;
    if (res.passed) {
      if (!state.completedChallenges.includes(ch.id)) {
        state.completedChallenges.push(ch.id);
        updateChallengesBadge();
        saveState(true);
      }
      AUDIO.chip();
      showToast(`Reto completado: ${ch.title} (${res.passedRows}/${res.totalRows})`);
    } else {
      AUDIO.disconnect();
      showToast(`Resultado: ${res.passedRows}/${res.totalRows} filas correctas`);
    }
    updateChallengeBanner();
  }

  function exitActiveChallenge() {
    if (!activeChallengeId) return;
    activeChallengeId = null;
    activeChallengeHintOpen = false;
    activeChallengeResult = null;
    if (activeChallengeBackup) {
      state.nodes = cloneDeep(activeChallengeBackup.nodes);
      state.wires = cloneDeep(activeChallengeBackup.wires);
      state.presetId = activeChallengeBackup.presetId;
      activeChallengeBackup = null;
      lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
      recomputeAndRender();
      fitView();
    }
    updateChallengeBanner();
    AUDIO.click();
    showToast('Saliste del modo reto');
  }

  function refreshExportModalContent() {
    if (!EXPORT) return;
    if (el.exportJsonError) el.exportJsonError.classList.add('hidden');
    if (el.exportJsonText) {
      el.exportJsonText.value = EXPORT.exportCircuitJSON({
        presetId: state.presetId,
        nodes: state.nodes,
        wires: state.wires,
        customChips: state.customChips,
      });
    }
    const modName = el.exportVerilogName ? el.exportVerilogName.value : 'circuito_rdev';
    const res = EXPORT.exportCircuitVerilog(state.nodes, state.wires, state.customChips, modName);
    if (el.exportVerilogCode) {
      el.exportVerilogCode.textContent = res.ok ? res.verilog : `// ${res.error}`;
    }
    if (el.exportVerilogStats) {
      el.exportVerilogStats.textContent = res.ok
        ? `${res.inputCount} ent. · ${res.outputCount} sal. · ${res.lineCount} líneas`
        : '';
    }
  }

  function switchExportTab(tab) {
    activeExportTab = tab === 'verilog' ? 'verilog' : 'json';
    if (el.btnExpTabJson) {
      el.btnExpTabJson.classList.toggle('is-active', activeExportTab === 'json');
      el.btnExpTabJson.setAttribute('aria-selected', String(activeExportTab === 'json'));
    }
    if (el.btnExpTabVerilog) {
      el.btnExpTabVerilog.classList.toggle('is-active', activeExportTab === 'verilog');
      el.btnExpTabVerilog.setAttribute('aria-selected', String(activeExportTab === 'verilog'));
    }
    if (el.expPanelJson) el.expPanelJson.classList.toggle('hidden', activeExportTab !== 'json');
    if (el.expPanelVerilog) el.expPanelVerilog.classList.toggle('hidden', activeExportTab !== 'verilog');
    refreshExportModalContent();
  }

  function openExportModal() {
    if (!el.exportModal) return;
    closePresetMenu();
    switchExportTab(activeExportTab);
    el.exportModal.classList.remove('hidden');
    el.exportModal.classList.add('flex');
    AUDIO.click();
  }

  function closeExportModal() {
    if (!el.exportModal) return;
    el.exportModal.classList.add('hidden');
    el.exportModal.classList.remove('flex');
  }

  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function applyImportedJsonText(rawText) {
    if (!EXPORT) return;
    const res = EXPORT.importCircuitJSON(rawText);
    if (!res.ok) {
      if (el.exportJsonError) {
        el.exportJsonError.textContent = res.error;
        el.exportJsonError.classList.remove('hidden');
      }
      return;
    }
    pushHistory();
    state.nodes = cloneDeep(res.nodes);
    state.wires = cloneDeep(res.wires);
    state.customChips = mergeWithDefaultChips(res.customChips);
    if (res.presetId && CIRCUITS.PRESETS[res.presetId]) state.presetId = res.presetId;
    selectedIds.clear();
    selectedWireId = null;
    pendingWire = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
    renderPalette();
    renderPresetMenu();
    recomputeAndRender();
    fitView();
    saveState(true);
    closeExportModal();
    AUDIO.preset();
    showToast(`Circuito importado (${res.nodes.length} nodos, ${res.wires.length} cables)`);
  }

  function bindEvents() {
    el.btnTruthTable.addEventListener('click', openTruthTable);
    el.truthCloseX.addEventListener('click', closeTruthTable);
    el.truthCloseBtn.addEventListener('click', closeTruthTable);
    el.btnUndo.addEventListener('click', undo);
    el.btnRedo.addEventListener('click', redo);
    el.btnFit.addEventListener('click', () => { fitView(); AUDIO.click(); });
    el.btnExportPng.addEventListener('click', exportCircuitPNG);
    el.btnClearAll.addEventListener('click', () => {
      if (state.nodes.length || state.wires.length) pushHistory();
      state.nodes = [];
      state.wires = [];
      inspectStack.length = 0;
      updateInspectBanner();
      selectedIds.clear();
      selectedWireId = null;
      editingNodeId = null;
      pendingWire = null;
      lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
      recomputeAndRender();
      saveState(true);
      AUDIO.disconnect();
      showToast('Circuito limpio. Añade componentes arriba o carga un ejemplo.');
    });
    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      saveState(false);
      if (state.soundEnabled) AUDIO.click();
    });

    // Movement mode toggle (Grid vs Free), Power Mode & custom Grid Size/Unit dropdowns
    if (el.btnModeGrid) el.btnModeGrid.addEventListener('click', () => setSnapMode(true, true));
    if (el.btnModeFree) el.btnModeFree.addEventListener('click', () => setSnapMode(false, true));
    if (el.btnPowerMode) {
      el.btnPowerMode.addEventListener('click', () => {
        state.powerMode = !state.powerMode;
        const canAdaptPreset = !activeChallengeId
          && inspectStack.length === 0
          && state.presetId
          && typeof CIRCUITS.matchesPresetStructure === 'function'
          && CIRCUITS.matchesPresetStructure(state.nodes, state.wires, state.presetId);
        if (canAdaptPreset) {
          const nodeTweaks = Object.create(null);
          state.nodes.forEach((n) => {
            if (!n || n.autoPower) return;
            nodeTweaks[n.id] = {
              value: n.value,
              color: n.color,
              hotkey: n.hotkey,
              mode: n.mode,
              div: n.div,
              label: n.label,
            };
          });
          const wireColors = Object.create(null);
          state.wires.forEach((w) => {
            if (!w || w.autoPower || !w.color) return;
            wireColors[w.id] = w.color;
          });
          const adapted = CIRCUITS.getAdaptedPreset(state.presetId, state.powerMode, state.customChips);
          if (adapted) {
            adapted.nodes.forEach((n) => {
              const tw = nodeTweaks[n.id];
              if (!tw) return;
              if (tw.value !== undefined) n.value = tw.value;
              if (tw.color !== undefined) n.color = tw.color;
              if (tw.hotkey !== undefined) n.hotkey = tw.hotkey;
              if (tw.mode !== undefined) n.mode = tw.mode;
              if (tw.div !== undefined) n.div = tw.div;
              if (tw.label !== undefined) n.label = tw.label;
            });
            adapted.wires.forEach((w) => {
              if (wireColors[w.id]) w.color = wireColors[w.id];
            });
            state.nodes = adapted.nodes;
            state.wires = adapted.wires;
            selectedIds.clear();
            selectedWireId = null;
            pendingWire = null;
            lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
          }
          updatePowerModeUI();
          recomputeAndRender();
          fitView();
          saveState(true);
          AUDIO.click();
          showToast(state.powerMode
            ? 'Modo Energía Realista: ACTIVO · Ejemplo adaptado con VCC/GND'
            : 'Modo Lógico Clásico · Ejemplo adaptado sin fuentes');
          return;
        }
        updatePowerModeUI();
        recomputeAndRender();
        saveState(true);
        AUDIO.click();
        showToast(state.powerMode ? 'Modo Energía Realista: ACTIVO (exige VCC/GND)' : 'Modo Energía Realista: desactivado');
      });
    }
    if (el.gridSizeTrigger) {
      el.gridSizeTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        closePresetMenu();
        if (el.gridUnitDropdown) el.gridUnitDropdown.classList.remove('is-open');
        if (el.gridUnitMenu) el.gridUnitMenu.classList.add('hidden');
        const open = el.gridSizeDropdown.classList.toggle('is-open');
        el.gridSizeMenu.classList.toggle('hidden', !open);
        el.gridSizeTrigger.setAttribute('aria-expanded', String(open));
      });
    }
    if (el.gridSizeMenu) {
      el.gridSizeMenu.addEventListener('click', (e) => {
        const item = e.target.closest('[data-pick-grid-size]');
        if (!item) return;
        state.gridSizeValue = parseFloat(item.getAttribute('data-pick-grid-size')) || 12;
        state.snapToGrid = true;
        closeGridDropdowns();
        updateMoveModeUI();
        saveState(false);
        AUDIO.click();
        showToast(`Cuadrícula: ${state.gridSizeValue} ${state.gridUnit}`);
      });
    }
    if (el.gridUnitTrigger) {
      el.gridUnitTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        closePresetMenu();
        if (el.gridSizeDropdown) el.gridSizeDropdown.classList.remove('is-open');
        if (el.gridSizeMenu) el.gridSizeMenu.classList.add('hidden');
        const open = el.gridUnitDropdown.classList.toggle('is-open');
        el.gridUnitMenu.classList.toggle('hidden', !open);
        el.gridUnitTrigger.setAttribute('aria-expanded', String(open));
      });
    }
    if (el.gridUnitMenu) {
      el.gridUnitMenu.addEventListener('click', (e) => {
        const item = e.target.closest('[data-pick-grid-unit]');
        if (!item) return;
        const nextUnit = item.getAttribute('data-pick-grid-unit');
        if (!GRID_UNITS[nextUnit]) return;
        state.gridUnit = nextUnit;
        const vals = GRID_UNITS[nextUnit].values;
        if (!vals.some((v) => Math.abs(v - Number(state.gridSizeValue)) < 0.001)) {
          state.gridSizeValue = vals[Math.min(2, vals.length - 1)];
        }
        state.snapToGrid = true;
        closeGridDropdowns();
        updateMoveModeUI();
        saveState(false);
        AUDIO.click();
        showToast(`Unidad: ${state.gridSizeValue} ${state.gridUnit}`);
      });
    }

    // Custom preset dropdown
    el.presetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePresetMenu();
    });
    el.presetMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-pick-preset]');
      if (!item) return;
      state.presetId = item.getAttribute('data-pick-preset');
      renderPresetMenu();
      closePresetMenu();
      loadPreset(state.presetId, false);
    });
    document.addEventListener('click', (e) => {
      if (!el.presetDropdown.contains(e.target)) closePresetMenu();
      if (el.gridSizeDropdown && !el.gridSizeDropdown.contains(e.target) && el.gridUnitDropdown && !el.gridUnitDropdown.contains(e.target)) {
        closeGridDropdowns();
      }
    });
    el.btnLoadPreset.addEventListener('click', () => loadPreset(state.presetId, false));
    el.btnOpenChips && el.btnOpenChips.addEventListener('click', openChipModal);
    if (el.btnOscilloscope) el.btnOscilloscope.addEventListener('click', () => toggleOscilloscope());
    if (el.btnExportCode) el.btnExportCode.addEventListener('click', openExportModal);
    if (el.exportCloseX) el.exportCloseX.addEventListener('click', closeExportModal);
    if (el.exportCloseBtn) el.exportCloseBtn.addEventListener('click', closeExportModal);
    if (el.btnExpTabJson) el.btnExpTabJson.addEventListener('click', () => switchExportTab('json'));
    if (el.btnExpTabVerilog) el.btnExpTabVerilog.addEventListener('click', () => switchExportTab('verilog'));
    if (el.exportVerilogName) el.exportVerilogName.addEventListener('input', refreshExportModalContent);
    if (el.btnCopyJson) {
      el.btnCopyJson.addEventListener('click', () => {
        if (!el.exportJsonText) return;
        navigator.clipboard && navigator.clipboard.writeText(el.exportJsonText.value).catch(() => {});
        AUDIO.click();
        showToast('JSON copiado al portapapeles');
      });
    }
    if (el.btnDownloadJson) {
      el.btnDownloadJson.addEventListener('click', () => {
        refreshExportModalContent();
        downloadTextFile('circuito-logico-rdev.json', el.exportJsonText ? el.exportJsonText.value : '{}', 'application/json');
        AUDIO.click();
        showToast('Archivo .json descargado');
      });
    }
    if (el.btnImportJsonText) {
      el.btnImportJsonText.addEventListener('click', () => {
        applyImportedJsonText(el.exportJsonText ? el.exportJsonText.value : '');
      });
    }
    if (el.importJsonFile) {
      el.importJsonFile.addEventListener('change', (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          applyImportedJsonText(String(reader.result || ''));
          ev.target.value = '';
        };
        reader.readAsText(file);
      });
    }
    if (el.btnCopyVerilog) {
      el.btnCopyVerilog.addEventListener('click', () => {
        if (!el.exportVerilogCode) return;
        navigator.clipboard && navigator.clipboard.writeText(el.exportVerilogCode.textContent || '').catch(() => {});
        AUDIO.click();
        showToast('Código Verilog copiado al portapapeles');
      });
    }
    if (el.btnDownloadVerilog) {
      el.btnDownloadVerilog.addEventListener('click', () => {
        refreshExportModalContent();
        const mod = el.exportVerilogName ? (EXPORT ? EXPORT.sanitizeVerilogId(el.exportVerilogName.value, 'circuito_rdev') : 'circuito_rdev') : 'circuito_rdev';
        downloadTextFile(`${mod}.v`, el.exportVerilogCode ? el.exportVerilogCode.textContent : '', 'text/plain;charset=utf-8');
        AUDIO.click();
        showToast(`Archivo ${mod}.v descargado`);
      });
    }
    if (el.btnMobileControls && el.toolbarExtraControls) {
      el.btnMobileControls.addEventListener('click', () => {
        const open = el.toolbarExtraControls.classList.toggle('is-open');
        el.btnMobileControls.setAttribute('aria-expanded', String(open));
        AUDIO.click();
      });
    }
    if (el.btnChallenges) el.btnChallenges.addEventListener('click', openChallengesModal);
    if (el.challengesCloseX) el.challengesCloseX.addEventListener('click', closeChallengesModal);
    if (el.challengesCloseBtn) el.challengesCloseBtn.addEventListener('click', closeChallengesModal);
    document.querySelectorAll('[data-challenge-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        challengeFilter = btn.getAttribute('data-challenge-filter') || 'all';
        document.querySelectorAll('[data-challenge-filter]').forEach((b) => {
          b.classList.toggle('is-active', b.getAttribute('data-challenge-filter') === challengeFilter);
        });
        renderChallengesGrid();
        AUDIO.click();
      });
    });
    if (el.challengesGrid) {
      el.challengesGrid.addEventListener('click', (e) => {
        const startBtn = e.target.closest('[data-start-challenge]');
        if (startBtn) startChallenge(startBtn.getAttribute('data-start-challenge'));
      });
    }
    if (el.btnChallengeHint) {
      el.btnChallengeHint.addEventListener('click', () => {
        activeChallengeHintOpen = !activeChallengeHintOpen;
        updateChallengeBanner();
        AUDIO.click();
      });
    }
    if (el.btnChallengeReset) {
      el.btnChallengeReset.addEventListener('click', () => {
        if (activeChallengeId) startChallenge(activeChallengeId, true);
      });
    }
    if (el.btnChallengeVerify) el.btnChallengeVerify.addEventListener('click', verifyActiveChallenge);
    if (el.btnChallengeExit) el.btnChallengeExit.addEventListener('click', exitActiveChallenge);
    if (el.challengeResultBar) {
      el.challengeResultBar.addEventListener('click', (e) => {
        const nextBtn = e.target.closest('[data-next-challenge]');
        if (nextBtn) startChallenge(nextBtn.getAttribute('data-next-challenge'), true);
      });
    }
    if (el.btnExitInspect) el.btnExitInspect.addEventListener('click', exitChipInternal);
    if (el.btnTabTruth) el.btnTabTruth.addEventListener('click', () => switchAnalysisTab('truth'));
    if (el.btnTabKmap) el.btnTabKmap.addEventListener('click', () => switchAnalysisTab('kmap'));
    if (el.kmapBody) {
      el.kmapBody.addEventListener('click', (e) => {
        const outBtn = e.target.closest('[data-kmap-out]');
        if (outBtn) {
          kmapOutputIdx = parseInt(outBtn.getAttribute('data-kmap-out'), 10) || 0;
          kmapHighlightGroup = -1;
          renderKarnaughTab();
          AUDIO.click();
          return;
        }
        const grpBtn = e.target.closest('[data-kmap-group]');
        if (grpBtn) {
          const gi = parseInt(grpBtn.getAttribute('data-kmap-group'), 10);
          kmapHighlightGroup = kmapHighlightGroup === gi ? -1 : gi;
          renderKarnaughTab();
          AUDIO.click();
          return;
        }
        const insBtn = e.target.closest('#btn-kmap-insert');
        if (insBtn) {
          const kmaps = lastTruthTable && Array.isArray(lastTruthTable.outputs) && lastTruthTable.outputs.length
            ? lastTruthTable.outputs.map((_, idx) => CIRCUITS.computeKarnaughMap(lastTruthTable, idx)).filter((m) => m && m.supported)
            : (lastKmapResult && lastKmapResult.supported ? [lastKmapResult] : []);
          const built = kmaps.length && typeof CIRCUITS.buildCircuitFromKarnaughMaps === 'function'
            ? CIRCUITS.buildCircuitFromKarnaughMaps(kmaps, state.powerMode)
            : null;
          if (built && built.nodes && built.nodes.length) {
            pushHistory();
            state.nodes = built.nodes;
            state.wires = built.wires;
            selectedIds.clear();
            selectedWireId = null;
            pendingWire = null;
            activeWireDrag = null;
            draggingWire = null;
            editingNodeId = null;
            lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {}, seqState: {} };
            closeTruthTable();
            recomputeAndRender();
            fitView();
            saveState(true);
            AUDIO.preset();
            showToast(kmaps.length > 1
              ? `Diagrama simplificado insertado (${kmaps.length} salidas)`
              : `Diagrama simplificado insertado: ${kmaps[0].expression}`);
          }
        }
      });
    }
    if (el.btnClockFreq) {
      el.btnClockFreq.addEventListener('click', () => {
        const idx = CLOCK_FREQS.indexOf(state.clockFreqHz);
        state.clockFreqHz = CLOCK_FREQS[(idx + 1) % CLOCK_FREQS.length];
        updateClockUI();
        startClockLoop();
        AUDIO.click();
        showToast(`Frecuencia de reloj: ${state.clockFreqHz} Hz`);
      });
    }
    if (el.btnScopePause) {
      el.btnScopePause.addEventListener('click', () => {
        scopePaused = !scopePaused;
        el.btnScopePause.textContent = scopePaused ? 'Grabar' : 'Pausar';
        AUDIO.click();
      });
    }
    if (el.btnScopeStep) {
      el.btnScopeStep.addEventListener('click', () => {
        stepClockOnce();
        AUDIO.click();
      });
    }
    if (el.btnScopeClear) {
      el.btnScopeClear.addEventListener('click', () => {
        if (SCOPE) SCOPE.clearScope(scopeState);
        scopeHoverIdx = -1;
        renderOscilloscope();
        AUDIO.click();
      });
    }
    if (el.btnScopeClose) el.btnScopeClose.addEventListener('click', () => toggleOscilloscope(false));
    if (el.scopeChannels) {
      el.scopeChannels.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-scope-ch]');
        if (!chip) return;
        const key = chip.getAttribute('data-scope-ch');
        if (scopeSelectedKeys.has(key)) scopeSelectedKeys.delete(key);
        else scopeSelectedKeys.add(key);
        renderOscilloscope();
        AUDIO.click();
      });
    }
    if (el.scopeCanvas) {
      el.scopeCanvas.addEventListener('pointermove', (e) => {
        const samples = scopeState.samples || [];
        if (!samples.length || !SCOPE) return;
        const rect = el.scopeCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const leftPad = 112;
        const plotW = Math.max(60, rect.width - leftPad - 14);
        const rawIdx = Math.round(((x - leftPad) / plotW) * (SCOPE.MAX_SAMPLES - 1)) - (SCOPE.MAX_SAMPLES - samples.length);
        if (rawIdx >= 0 && rawIdx < samples.length) {
          scopeHoverIdx = rawIdx;
          if (el.scopeReadout) el.scopeReadout.textContent = `Tick #${samples[rawIdx].tick}`;
        } else {
          scopeHoverIdx = -1;
          if (el.scopeReadout) el.scopeReadout.textContent = '';
        }
        SCOPE.renderScopeCanvas(el.scopeCanvas, scopeState, scopeSelectedKeys, scopeHoverIdx);
      });
      el.scopeCanvas.addEventListener('pointerleave', () => {
        scopeHoverIdx = -1;
        if (el.scopeReadout) el.scopeReadout.textContent = '';
        if (SCOPE) SCOPE.renderScopeCanvas(el.scopeCanvas, scopeState, scopeSelectedKeys, -1);
      });
    }
    if (el.chipCloseX) el.chipCloseX.addEventListener('click', closeChipModal);
    if (el.chipCloseBtn) el.chipCloseBtn.addEventListener('click', closeChipModal);
    if (el.chipScopeAll) el.chipScopeAll.addEventListener('click', () => { chipScope = 'all'; updateChipScopeUI(); AUDIO.click(); });
    if (el.chipScopeSel) el.chipScopeSel.addEventListener('click', () => { chipScope = 'sel'; updateChipScopeUI(); AUDIO.click(); });
    if (el.chipNameInput) el.chipNameInput.addEventListener('input', updateChipPreview);
    if (el.chipTitleInput) el.chipTitleInput.addEventListener('input', updateChipPreview);
    if (el.btnSaveChip) el.btnSaveChip.addEventListener('click', handleSaveChip);
    document.querySelectorAll('[data-chip-color]').forEach((sw) => {
      sw.addEventListener('click', () => {
        chipColor = sw.getAttribute('data-chip-color') || 'cyan';
        document.querySelectorAll('[data-chip-color]').forEach((b) => {
          b.classList.toggle('is-active', b.getAttribute('data-chip-color') === chipColor);
        });
        if (el.chipColorRgb) el.chipColorRgb.value = getIcAccent(chipColor);
        updateChipPreview();
        AUDIO.click();
      });
    });
    if (el.chipColorRgb) {
      el.chipColorRgb.addEventListener('input', () => {
        chipColor = el.chipColorRgb.value;
        document.querySelectorAll('[data-chip-color]').forEach((b) => b.classList.remove('is-active'));
        updateChipPreview();
      });
    }
    if (el.chipLibraryList) {
      el.chipLibraryList.addEventListener('click', (e) => {
        const placeBtn = e.target.closest('[data-lib-place-chip]');
        if (placeBtn) {
          addIcNode(placeBtn.getAttribute('data-lib-place-chip'));
          closeChipModal();
          return;
        }
        const openBtn = e.target.closest('[data-lib-open-chip]');
        if (openBtn) {
          openChipInternal(openBtn.getAttribute('data-lib-open-chip'));
          return;
        }
        const delBtn = e.target.closest('[data-lib-del-chip]');
        if (delBtn) {
          deleteChipById(delBtn.getAttribute('data-lib-del-chip'));
        }
      });
    }

    el.btnClockToggle.addEventListener('click', () => {
      state.clockRunning = !state.clockRunning;
      updateClockUI();
      AUDIO.click();
    });
    el.btnZoomOut.addEventListener('click', () => { zoomAt(1 / 1.15); AUDIO.click(); });
    el.btnZoomIn.addEventListener('click', () => { zoomAt(1.15); AUDIO.click(); });

    if (el.paletteTabs) {
      el.paletteTabs.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-palette-group]');
        if (!tab) return;
        const nextId = tab.getAttribute('data-palette-group');
        if (nextId === activePaletteGroup) return;
        activePaletteGroup = nextId;
        renderPalette();
        AUDIO.click();
      });
    }

    el.paletteBar.addEventListener('click', (e) => {
      if (e.target.closest('#btn-palette-scope')) {
        toggleOscilloscope();
        return;
      }
      if (e.target.closest('#btn-palette-create-chip')) {
        openChipModal();
        return;
      }
      const icBtn = e.target.closest('[data-add-ic]');
      if (icBtn) {
        addIcNode(icBtn.getAttribute('data-add-ic'));
        return;
      }
      const btn = e.target.closest('[data-add-node]');
      if (!btn) return;
      addNode(btn.getAttribute('data-add-node'));
    });

    // Wire floating toolbar: color swatches, reset auto-routing, delete
    if (el.wireToolbar) {
      el.wireToolbar.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.wireToolbar.addEventListener('click', (e) => {
        e.stopPropagation();
        const swatch = e.target.closest('[data-wire-color]');
        if (swatch && selectedWireId) {
          const w = state.wires.find((x) => x.id === selectedWireId);
          if (!w) return;
          const color = swatch.getAttribute('data-wire-color');
          pushHistory();
          if (color === 'auto') delete w.color;
          else w.color = color;
          renderWires();
          saveState(true);
          AUDIO.click();
        }
      });
    }
    if (el.wireColorRgb) {
      el.wireColorRgb.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.wireColorRgb.addEventListener('input', () => {
        if (!selectedWireId) return;
        const w = state.wires.find((x) => x.id === selectedWireId);
        if (!w) return;
        w.color = el.wireColorRgb.value;
        renderWires();
      });
      el.wireColorRgb.addEventListener('change', () => {
        if (!selectedWireId) return;
        pushHistory();
        saveState(true);
        AUDIO.click();
      });
    }
    if (el.nodeToolbar) {
      el.nodeToolbar.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.nodeToolbar.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectedIds.size !== 1) return;
        const nid = Array.from(selectedIds)[0];
        const n = state.nodes.find((x) => x.id === nid);
        if (!n) return;
        const colSw = e.target.closest('[data-node-color]');
        if (colSw) {
          pushHistory();
          const c = colSw.getAttribute('data-node-color');
          if (c === 'vu') delete n.color;
          else n.color = c;
          recomputeAndRender();
          saveState(true);
          AUDIO.click();
          return;
        }
        const actBtn = e.target.closest('[data-nt-action]');
        if (!actBtn) return;
        const act = actBtn.getAttribute('data-nt-action');
        if (act === 'toggle') {
          if (n.type === 'INPUT' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW') {
            n.value = n.value ? 0 : 1;
            AUDIO.toggle(Boolean(n.value));
            recomputeAndRender();
            recordScopeTick();
            saveState(true);
          } else if (n.type === 'BUTTON') {
            n.value = 1;
            AUDIO.toggle(true);
            recomputeAndRender();
            recordScopeTick();
            setTimeout(() => { n.value = 0; recomputeAndRender(); recordScopeTick(); }, 220);
          }
        } else if (act === 'dip-all-on' || act === 'dip-all-off') {
          const def = getNodeDef(n);
          const cnt = def ? def.outputs.length : 0;
          n.bits = new Array(cnt).fill(act === 'dip-all-on' ? 1 : 0);
          AUDIO.toggle(act === 'dip-all-on');
          recomputeAndRender();
          recordScopeTick();
          saveState(true);
        } else if (act === 'hex-dec' || act === 'hex-inc' || act === 'hex-zero') {
          n.value = act === 'hex-zero' ? 0 : (((Number(n.value) || 0) + (act === 'hex-inc' ? 1 : -1) + 16) & 15);
          AUDIO.click();
          recomputeAndRender();
          recordScopeTick();
          saveState(true);
        } else if (act === 'hotkey') {
          capturingHotkeyForNodeId = capturingHotkeyForNodeId === n.id ? null : n.id;
          updateNodeToolbar();
          if (capturingHotkeyForNodeId) showToast('Pulsa una tecla (0-9, A-Z) o Esc para cancelar');
        } else if (act === 'clear-hotkey') {
          pushHistory();
          delete n.hotkey;
          capturingHotkeyForNodeId = null;
          renderNodes();
          updateNodeToolbar();
          saveState(true);
          AUDIO.click();
          showToast('Tecla rápida retirada');
        } else if (act === 'rotate') {
          rotateNodes([nid], 90);
        } else if (act === 'rename') {
          editingNodeId = nid;
          renderNodes();
        } else if (act === 'dup') {
          duplicateSelection(new Set([nid]), false);
        } else if (act === 'del') {
          deleteNodes([nid]);
        }
      });
      el.nodeToolbar.addEventListener('input', (e) => {
        const picker = e.target.closest('[data-node-color-rgb]');
        if (!picker || selectedIds.size !== 1) return;
        const nid = Array.from(selectedIds)[0];
        const n = state.nodes.find((x) => x.id === nid);
        if (!n) return;
        n.color = picker.value;
        renderNodes();
      });
      el.nodeToolbar.addEventListener('change', (e) => {
        if (!e.target.closest('[data-node-color-rgb]')) return;
        pushHistory();
        saveState(true);
        AUDIO.click();
      });
    }
    if (el.btnWireReset) {
      el.btnWireReset.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!selectedWireId) return;
        const w = state.wires.find((x) => x.id === selectedWireId);
        if (w && Array.isArray(w.bends) && w.bends.length) {
          pushHistory();
          delete w.bends;
          renderWires();
          saveState(true);
          AUDIO.click();
          showToast('Ruta automática del cable restablecida');
        }
      });
    }
    if (el.btnWireDelete) {
      el.btnWireDelete.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectedWireId) deleteWireById(selectedWireId);
      });
    }

    // Reliable double-click rename (works both on label and anywhere on node body even after re-render)
    el.nodesLayer.addEventListener('dblclick', (e) => {
      if (e.target.closest('[data-pin-in], [data-pin-out], [data-del-node], [data-rot-node], [data-inspect-ic], [data-toggle-input], [data-hold-btn], [data-toggle-555], [data-label-input]')) return;
      const nodeEl = e.target.closest('[data-node-id]');
      if (!nodeEl) return;
      e.stopPropagation();
      editingNodeId = nodeEl.getAttribute('data-node-id');
      renderNodes();
    });

    // Double-click a wire to reset manual bends back to auto-routing
    el.wiresSvg.addEventListener('dblclick', (e) => {
      const seg = e.target.closest('[data-wire-id]');
      if (!seg) return;
      const wid = seg.getAttribute('data-wire-id');
      const w = state.wires.find((x) => x.id === wid);
      if (w && Array.isArray(w.bends) && w.bends.length) {
        e.stopPropagation();
        pushHistory();
        delete w.bends;
        renderWires();
        saveState(true);
        AUDIO.click();
        showToast('Ruta automática del cable restablecida');
      }
    });

    // Momentary push buttons & delete & edit label & inspect IC & 555 mode & switch toggle & reliable dblclick
    el.nodesLayer.addEventListener('click', (e) => {
      const mode555Btn = e.target.closest('[data-toggle-555]');
      if (mode555Btn) {
        e.stopPropagation();
        const n = state.nodes.find((x) => x.id === mode555Btn.getAttribute('data-toggle-555'));
        if (!n) return;
        pushHistory();
        n.mode = n.mode === 'mono' ? 'astable' : 'mono';
        selectedWireId = null;
        selectedIds.clear();
        selectedIds.add(n.id);
        recomputeAndRender();
        saveState(true);
        AUDIO.click();
        showToast(`NE555 modo: ${n.mode === 'mono' ? 'Monoestable' : 'Astable'}`);
        return;
      }
      const inspectBtn = e.target.closest('[data-inspect-ic]');
      if (inspectBtn) {
        e.stopPropagation();
        openChipInternal(inspectBtn.getAttribute('data-inspect-ic'));
        return;
      }
      const editBtn = e.target.closest('[data-edit-node]');
      if (editBtn) {
        e.stopPropagation();
        editingNodeId = editBtn.getAttribute('data-edit-node');
        renderNodes();
        return;
      }
      const delBtn = e.target.closest('[data-del-node]');
      if (delBtn) {
        e.stopPropagation();
        deleteNodes([delBtn.getAttribute('data-del-node')]);
        return;
      }
      const rotBtn = e.target.closest('[data-rot-node]');
      if (rotBtn) {
        e.stopPropagation();
        rotateNodes([rotBtn.getAttribute('data-rot-node')], 90);
        return;
      }
      const toggleBtn = e.target.closest('[data-toggle-input]');
      if (toggleBtn) {
        e.stopPropagation();
        const n = state.nodes.find((x) => x.id === toggleBtn.getAttribute('data-toggle-input'));
        if (!n) return;
        n.value = n.value ? 0 : 1;
        selectedWireId = null;
        selectedIds.clear();
        selectedIds.add(n.id);
        AUDIO.toggle(Boolean(n.value));
        recomputeAndRender();
        recordScopeTick();
        saveState(true);
        return;
      }
      const dipBtn = e.target.closest('[data-toggle-dip]');
      if (dipBtn) {
        e.stopPropagation();
        const [nid, biStr] = dipBtn.getAttribute('data-toggle-dip').split(':');
        const bi = parseInt(biStr, 10) || 0;
        const n = state.nodes.find((x) => x.id === nid);
        if (!n) return;
        const def = getNodeDef(n);
        const cnt = def ? def.outputs.length : 0;
        if (!Array.isArray(n.bits)) n.bits = new Array(cnt).fill(0);
        n.bits[bi] = n.bits[bi] ? 0 : 1;
        selectedWireId = null;
        selectedIds.clear();
        selectedIds.add(n.id);
        AUDIO.toggle(Boolean(n.bits[bi]));
        recomputeAndRender();
        recordScopeTick();
        saveState(true);
        return;
      }
      const hexBtn = e.target.closest('[data-hex-step]');
      if (hexBtn) {
        e.stopPropagation();
        const [nid, deltaStr] = hexBtn.getAttribute('data-hex-step').split(':');
        const delta = parseInt(deltaStr, 10) || 0;
        const n = state.nodes.find((x) => x.id === nid);
        if (!n) return;
        n.value = ((Number(n.value) || 0) + delta + 16) & 15;
        selectedWireId = null;
        selectedIds.clear();
        selectedIds.add(n.id);
        AUDIO.click();
        recomputeAndRender();
        recordScopeTick();
        saveState(true);
        return;
      }
    });

    let activeHoldId = null;
    el.nodesLayer.addEventListener('pointerdown', (e) => {
      const holdBtn = e.target.closest('[data-hold-btn]');
      if (!holdBtn) return;
      e.stopPropagation();
      AUDIO.unlock();
      const id = holdBtn.getAttribute('data-hold-btn');
      const n = state.nodes.find((x) => x.id === id);
      if (!n) return;
      activeHoldId = id;
      n.value = 1;
      selectedWireId = null;
      selectedIds.clear();
      selectedIds.add(n.id);
      AUDIO.toggle(true);
      recomputeAndRender();
    });
    const releaseHoldBtn = () => {
      if (!activeHoldId) return;
      const n = state.nodes.find((x) => x.id === activeHoldId);
      activeHoldId = null;
      if (n) {
        n.value = 0;
        AUDIO.toggle(false);
        recomputeAndRender();
      }
    };
    window.addEventListener('pointerup', releaseHoldBtn);
    window.addEventListener('pointercancel', releaseHoldBtn);

    // Unified Stage Pointer Logic: wiring (drag OR click, out<->in), wire segment drag/delete, node drag, multi-select, Alt+click duplicate, pan
    el.stage.addEventListener('pointerdown', (e) => {
      AUDIO.unlock();

      // Delete badge on selected wire
      const delWireBadge = e.target.closest('[data-del-wire]');
      if (delWireBadge) {
        e.stopPropagation();
        deleteWireById(delWireBadge.getAttribute('data-del-wire'));
        return;
      }

      if (e.button === 2) {
        if (pendingWire) {
          pendingWire = null;
          activeWireDrag = null;
          renderNodes();
          renderWires();
          return;
        }
        const rightWire = e.target.closest('[data-wire-id]');
        if (rightWire) {
          e.stopPropagation();
          deleteWireById(rightWire.getAttribute('data-wire-id'));
        }
        return;
      }
      if (e.target.closest('[data-del-node], [data-rot-node], [data-edit-node], [data-inspect-ic], [data-toggle-input], [data-toggle-dip], [data-hex-step], [data-toggle-555], [data-hold-btn], [data-label-input], #wire-toolbar, #node-toolbar, #inspect-banner, #challenge-banner')) return;

      const pin = parsePinAttr(e.target);
      if (pin) {
        e.stopPropagation();
        e.preventDefault();
        selectedWireId = null;
        // If already in click-to-wire mode, try completing immediately
        if (pendingWire && (pendingWire.nodeId !== pin.nodeId || pendingWire.pinIdx !== pin.pinIdx) && pendingWire.anchorSide !== pin.side) {
          tryConnectPins(pendingWire.anchorSide, pendingWire.nodeId, pendingWire.pinIdx, pin.side, pin.nodeId, pin.pinIdx);
          pendingWire = null;
          activeWireDrag = null;
          renderNodes();
          renderWires();
          return;
        }
        const worldPos = clientToWorld(e.clientX, e.clientY);
        pendingWire = {
          anchorSide: pin.side,
          nodeId: pin.nodeId,
          pinIdx: pin.pinIdx,
          cursorX: worldPos.x,
          cursorY: worldPos.y,
        };
        activeWireDrag = {
          anchorSide: pin.side,
          nodeId: pin.nodeId,
          pinIdx: pin.pinIdx,
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          moved: false,
        };
        try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
        renderNodes();
        renderWires();
        AUDIO.click();
        return;
      }

      // Wire segment drag / select
      const segHit = e.target.closest('.wire-seg-hit[data-wire-id][data-seg-idx]');
      if (segHit && !pendingWire) {
        e.stopPropagation();
        e.preventDefault();
        const wid = segHit.getAttribute('data-wire-id');
        const segIdx = parseInt(segHit.getAttribute('data-seg-idx'), 10);
        const info = lastWireInfos.find((x) => x.wire.id === wid);
        if (info && info.pts && segIdx >= 0 && segIdx < info.pts.length - 1) {
          const a = info.pts[segIdx];
          const b = info.pts[segIdx + 1];
          const isHoriz = Math.abs(b.y - a.y) < 1;
          draggingWire = {
            wireId: wid,
            segIdx,
            isHoriz,
            initialPts: info.pts.map((p) => ({ x: p.x, y: p.y })),
            startClientX: e.clientX,
            startClientY: e.clientY,
            pointerId: e.pointerId,
            moved: false,
            historyPushed: false,
          };
          try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
        }
        return;
      }

      const nodeEl = e.target.closest('[data-node-id]');
      if (nodeEl) {
        const nid = nodeEl.getAttribute('data-node-id');
        const modCtrl = e.ctrlKey || e.metaKey;
        const modAlt = e.altKey;
        if (selectedWireId) {
          selectedWireId = null;
          renderWires();
        }

        if (modAlt) {
          const base = selectedIds.has(nid) ? new Set(selectedIds) : new Set([nid]);
          duplicateSelection(base, modCtrl);
          return;
        }

        if (modCtrl) {
          if (selectedIds.has(nid)) selectedIds.delete(nid);
          else selectedIds.add(nid);
          renderNodes();
        } else if (!selectedIds.has(nid)) {
          selectedIds.clear();
          selectedIds.add(nid);
          renderNodes();
        }

        const origins = new Map();
        state.nodes.forEach((n) => {
          if (selectedIds.has(n.id)) origins.set(n.id, { x: n.x, y: n.y });
        });
        draggingGroup = {
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origins,
          moved: false,
          historyPushed: false,
          clickedNodeId: modCtrl ? null : nid,
        };
        try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      // Background click
      if (pendingWire) {
        pendingWire = null;
        renderNodes();
        renderWires();
        return;
      }

      if (selectedWireId) {
        selectedWireId = null;
        renderWires();
      }
      if (!e.ctrlKey && !e.metaKey && selectedIds.size) {
        selectedIds.clear();
        renderNodes();
      }

      if (e.shiftKey && el.selectionMarquee) {
        const sRect = el.stage.getBoundingClientRect();
        marquee = {
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          stageLeft: sRect.left,
          stageTop: sRect.top,
          currClientX: e.clientX,
          currClientY: e.clientY,
        };
        el.selectionMarquee.style.left = `${e.clientX - sRect.left}px`;
        el.selectionMarquee.style.top = `${e.clientY - sRect.top}px`;
        el.selectionMarquee.style.width = '0px';
        el.selectionMarquee.style.height = '0px';
        el.selectionMarquee.classList.remove('hidden');
        try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      camera.panning = true;
      camera.pointerId = e.pointerId;
      camera.startX = e.clientX;
      camera.startY = e.clientY;
      camera.origX = camera.x;
      camera.origY = camera.y;
      el.stage.classList.add('is-panning');
      try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
    });

    el.stage.addEventListener('pointermove', (e) => {
      if (pendingWire) {
        const w = clientToWorld(e.clientX, e.clientY);
        pendingWire.cursorX = w.x;
        pendingWire.cursorY = w.y;
        if (activeWireDrag && e.pointerId === activeWireDrag.pointerId) {
          if (Math.hypot(e.clientX - activeWireDrag.startClientX, e.clientY - activeWireDrag.startClientY) > 6) {
            activeWireDrag.moved = true;
          }
        }
        renderWires();
      }
      if (draggingWire && e.pointerId === draggingWire.pointerId) {
        const rawDx = e.clientX - draggingWire.startClientX;
        const rawDy = e.clientY - draggingWire.startClientY;
        if (!draggingWire.historyPushed && Math.hypot(rawDx, rawDy) > 4) {
          pushHistory();
          draggingWire.historyPushed = true;
          draggingWire.moved = true;
          selectedWireId = draggingWire.wireId;
          selectedIds.clear();
          renderNodes();
        }
        if (draggingWire.historyPushed) {
          const wire = state.wires.find((x) => x.id === draggingWire.wireId);
          if (wire) {
            const dx = rawDx / camera.scale;
            const dy = rawDy / camera.scale;
            const pts = draggingWire.initialPts.map((p) => ({ x: p.x, y: p.y }));
            const segIdx = draggingWire.segIdx;
            const last = pts.length - 1;
            let workingPts = pts;

            if (pts.length === 2 && draggingWire.isHoriz) {
              const targetY = clampWireY(snapVal(pts[0].y + dy));
              const stub = Math.min(20, Math.abs(pts[1].x - pts[0].x) / 3);
              const s = pts[1].x >= pts[0].x ? stub : -stub;
              workingPts = [
                pts[0],
                { x: pts[0].x + s, y: pts[0].y },
                { x: pts[0].x + s, y: targetY },
                { x: pts[1].x - s, y: targetY },
                { x: pts[1].x - s, y: pts[1].y },
                pts[1],
              ];
            } else if (!draggingWire.isHoriz) {
              const targetX = clampWireX(snapVal(pts[segIdx].x + dx));
              pts[segIdx].x = targetX;
              pts[segIdx + 1].x = targetX;
            } else if (segIdx === 0) {
              const targetY = clampWireY(snapVal(pts[0].y + dy));
              const dx0 = pts[1].x - pts[0].x;
              const stub = Math.max(12, Math.min(24, Math.abs(dx0) / 2));
              const sx = pts[0].x + (dx0 >= 0 ? stub : -stub);
              workingPts = [
                pts[0],
                { x: sx, y: pts[0].y },
                { x: sx, y: targetY },
                { x: pts[1].x, y: targetY },
                ...pts.slice(2),
              ];
            } else if (segIdx === last - 1) {
              const targetY = clampWireY(snapVal(pts[last].y + dy));
              const dxL = pts[last].x - pts[last - 1].x;
              const stub = Math.max(12, Math.min(24, Math.abs(dxL) / 2));
              const ex = pts[last].x - (dxL >= 0 ? stub : -stub);
              workingPts = [
                ...pts.slice(0, last - 1),
                { x: pts[last - 1].x, y: targetY },
                { x: ex, y: targetY },
                { x: ex, y: pts[last].y },
                pts[last],
              ];
            } else {
              const targetY = clampWireY(snapVal(pts[segIdx].y + dy));
              pts[segIdx].y = targetY;
              pts[segIdx + 1].y = targetY;
            }

            wire.bends = workingPts.slice(1, -1).map((p) => ({ x: p.x, y: p.y }));
            renderWires();
          }
        }
        return;
      }
      if (draggingGroup && e.pointerId === draggingGroup.pointerId) {
        const dx = (e.clientX - draggingGroup.startClientX) / camera.scale;
        const dy = (e.clientY - draggingGroup.startClientY) / camera.scale;
        if (!draggingGroup.historyPushed && Math.hypot(dx, dy) > 2) {
          pushHistory();
          draggingGroup.historyPushed = true;
        }
        if (draggingGroup.historyPushed) {
          draggingGroup.origins.forEach((orig, id) => {
            const node = state.nodes.find((x) => x.id === id);
            if (!node) return;
            const def = getNodeDef(node) || { width: 112, height: 68 };
            node.x = clampNodeX(snapVal(orig.x + dx), def.width);
            node.y = clampNodeY(snapVal(orig.y + dy), def.height);
            const nEl = el.nodesLayer.querySelector(`[data-node-id="${id}"]`);
            if (nEl) {
              nEl.style.left = `${node.x}px`;
              nEl.style.top = `${node.y}px`;
            }
          });
          draggingGroup.moved = true;
          renderWires();
        }
        return;
      }
      if (marquee && e.pointerId === marquee.pointerId && el.selectionMarquee) {
        marquee.currClientX = e.clientX;
        marquee.currClientY = e.clientY;
        const x0 = Math.min(marquee.startClientX, e.clientX) - marquee.stageLeft;
        const y0 = Math.min(marquee.startClientY, e.clientY) - marquee.stageTop;
        const w = Math.abs(e.clientX - marquee.startClientX);
        const h = Math.abs(e.clientY - marquee.startClientY);
        el.selectionMarquee.style.left = `${x0}px`;
        el.selectionMarquee.style.top = `${y0}px`;
        el.selectionMarquee.style.width = `${w}px`;
        el.selectionMarquee.style.height = `${h}px`;
        return;
      }
      if (camera.panning && e.pointerId === camera.pointerId) {
        camera.x = Math.round(camera.origX + (e.clientX - camera.startX));
        camera.y = Math.round(camera.origY + (e.clientY - camera.startY));
        applyCamera();
      }
    });

    const endPointer = (e) => {
      if (activeWireDrag && (e.pointerId == null || e.pointerId === activeWireDrag.pointerId)) {
        const drag = activeWireDrag;
        activeWireDrag = null;
        if (drag.moved && e.clientX != null) {
          // Detect drop target pin underneath cursor (release capture first so elementFromPoint sees pins)
          try { el.stage.releasePointerCapture(e.pointerId); } catch (_) {}
          const hit = document.elementFromPoint(e.clientX, e.clientY);
          const targetPin = parsePinAttr(hit);
          if (targetPin && tryConnectPins(drag.anchorSide, drag.nodeId, drag.pinIdx, targetPin.side, targetPin.nodeId, targetPin.pinIdx)) {
            pendingWire = null;
          } else {
            pendingWire = null;
          }
          renderNodes();
          renderWires();
        }
      }
      if (draggingWire && (e.pointerId == null || e.pointerId === draggingWire.pointerId)) {
        const dw = draggingWire;
        draggingWire = null;
        if (dw.moved) {
          const info = lastWireInfos.find((x) => x.wire.id === dw.wireId);
          const wire = state.wires.find((x) => x.id === dw.wireId);
          if (wire && info && info.pts) {
            const simp = simplifyOrthogonalPoints(info.pts);
            wire.bends = simp.slice(1, -1).map((p) => ({ x: p.x, y: p.y }));
          }
          renderWires();
          saveState(true);
        } else {
          selectedWireId = selectedWireId === dw.wireId ? null : dw.wireId;
          selectedIds.clear();
          renderNodes();
          renderWires();
          AUDIO.click();
        }
      }
      if (draggingGroup && (e.pointerId == null || e.pointerId === draggingGroup.pointerId)) {
        const dg = draggingGroup;
        draggingGroup = null;
        if (dg.moved) {
          saveState(true);
        } else if (dg.clickedNodeId && e.type === 'pointerup') {
          const now = performance.now();
          if (lastNodeClick.id === dg.clickedNodeId && now - lastNodeClick.at < 450) {
            lastNodeClick = { id: null, at: 0 };
            editingNodeId = dg.clickedNodeId;
            renderNodes();
          } else {
            lastNodeClick = { id: dg.clickedNodeId, at: now };
          }
        }
      }
      if (marquee && (e.pointerId == null || e.pointerId === marquee.pointerId)) {
        const mq = marquee;
        marquee = null;
        if (el.selectionMarquee) el.selectionMarquee.classList.add('hidden');
        const pA = clientToWorld(mq.startClientX, mq.startClientY);
        const pB = clientToWorld(mq.currClientX, mq.currClientY);
        const minX = Math.min(pA.x, pB.x);
        const maxX = Math.max(pA.x, pB.x);
        const minY = Math.min(pA.y, pB.y);
        const maxY = Math.max(pA.y, pB.y);
        if (maxX - minX > 6 || maxY - minY > 6) {
          selectedIds.clear();
          state.nodes.forEach((n) => {
            const b = CIRCUITS.getNodeBounds ? CIRCUITS.getNodeBounds(n, state.customChips) : null;
            const left = b ? b.left : n.x;
            const right = b ? b.right : n.x + ((getNodeDef(n) || { width: 112 }).width);
            const top = b ? b.top : n.y;
            const bottom = b ? b.bottom : n.y + ((getNodeDef(n) || { height: 68 }).height);
            const hit = !(right < minX || left > maxX || bottom < minY || top > maxY);
            if (hit) selectedIds.add(n.id);
          });
          renderNodes();
          if (selectedIds.size) showToast(`${selectedIds.size} componente(s) seleccionados`);
        }
      }
      if (camera.panning && (e.pointerId == null || e.pointerId === camera.pointerId)) {
        camera.panning = false;
        camera.pointerId = null;
        el.stage.classList.remove('is-panning');
      }
    };
    el.stage.addEventListener('pointerup', endPointer);
    el.stage.addEventListener('pointercancel', endPointer);

    el.stage.addEventListener('contextmenu', (e) => {
      if (pendingWire || e.target.closest('[data-wire-id]')) e.preventDefault();
    });

    // Trackpad-friendly wheel: Ctrl+wheel / pinch = Zoom; normal scroll = Pan
    el.stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0045);
        zoomAt(Math.max(0.8, Math.min(1.25, factor)), e.clientX, e.clientY);
      } else {
        camera.x = Math.round(camera.x - e.deltaX);
        camera.y = Math.round(camera.y - e.deltaY);
        applyCamera();
      }
    }, { passive: false });

    // Capture-phase outside click commits inline labels & tracks open native RGB color pickers
    document.addEventListener('pointerdown', (e) => {
      const isColorInput = e.target && e.target.tagName === 'INPUT' && e.target.type === 'color';
      if (isColorInput) colorPickerOpen = true;
      else if (colorPickerOpen) colorPickerOpen = false;
      if (editingNodeId && !e.target.closest('[data-label-input]')) {
        commitLabelEdit(false);
      }
    }, true);
    document.addEventListener('focusin', (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'color') colorPickerOpen = true;
    }, true);
    document.addEventListener('change', (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'color') colorPickerOpen = false;
    }, true);
    document.addEventListener('blur', (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'color') colorPickerOpen = false;
    }, true);

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);

      if (e.key === 'Escape') {
        if (capturingHotkeyForNodeId) {
          capturingHotkeyForNodeId = null;
          updateNodeToolbar();
          return;
        }
        if (el.exportModal && !el.exportModal.classList.contains('hidden')) closeExportModal();
        else if (el.challengesModal && !el.challengesModal.classList.contains('hidden')) closeChallengesModal();
        else if (el.chipModal && !el.chipModal.classList.contains('hidden')) closeChipModal();
        else if (!el.truthModal.classList.contains('hidden')) closeTruthTable();
        else if (el.presetDropdown.classList.contains('is-open')) closePresetMenu();
        else if ((el.gridSizeDropdown && el.gridSizeDropdown.classList.contains('is-open')) || (el.gridUnitDropdown && el.gridUnitDropdown.classList.contains('is-open'))) closeGridDropdowns();
        else if (pendingWire) {
          pendingWire = null;
          activeWireDrag = null;
          renderNodes();
          renderWires();
        } else if (selectedWireId) {
          selectedWireId = null;
          renderWires();
        } else if (selectedIds.size) {
          selectedIds.clear();
          renderNodes();
        }
        return;
      }

      if (editing) return;

      // Active hotkey capture mode for selected switch / button
      if (capturingHotkeyForNodeId) {
        const targetNode = state.nodes.find((x) => x.id === capturingHotkeyForNodeId);
        if (!targetNode) {
          capturingHotkeyForNodeId = null;
          updateNodeToolbar();
          return;
        }
        if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          pushHistory();
          delete targetNode.hotkey;
          capturingHotkeyForNodeId = null;
          renderNodes();
          updateNodeToolbar();
          saveState(true);
          AUDIO.click();
          showToast('Tecla rápida retirada');
          return;
        }
        if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[a-zA-Z0-9]$/.test(e.key)) {
          e.preventDefault();
          const keyChar = e.key.toUpperCase();
          pushHistory();
          state.nodes.forEach((x) => {
            if (x.id !== targetNode.id && x.hotkey === keyChar) delete x.hotkey;
          });
          targetNode.hotkey = keyChar;
          capturingHotkeyForNodeId = null;
          renderNodes();
          updateNodeToolbar();
          saveState(true);
          AUDIO.click();
          showToast(`Tecla "${keyChar}" asignada a ${targetNode.label || targetNode.type}`);
          return;
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      // Spacebar toggles/presses selected switch(es) or button(s)
      if (!mod && !e.altKey && (e.code === 'Space' || e.key === ' ') && selectedIds.size) {
        const controls = state.nodes.filter((x) => selectedIds.has(x.id) && (x.type === 'INPUT' || x.type === 'BUTTON' || x.type === 'TOGGLE_SW' || x.type === 'ROCKER_SW'));
        if (controls.length) {
          e.preventDefault();
          if (!e.repeat) {
            let changed = false;
            controls.forEach((c) => {
              if (c.type === 'INPUT' || c.type === 'TOGGLE_SW' || c.type === 'ROCKER_SW') {
                c.value = c.value ? 0 : 1;
                changed = true;
              } else {
                c.value = 1;
                activeKeyHoldIds.add(c.id);
                changed = true;
              }
            });
            if (changed) {
              AUDIO.toggle(Boolean(controls[0].value));
              recomputeAndRender();
              recordScopeTick();
              saveState(true);
            }
          }
          return;
        }
      }

      // Assigned alphanumeric hotkeys (0-9, A-Z) for INPUT / BUTTON / TOGGLE_SW / ROCKER_SW nodes
      if (!mod && !e.altKey && /^[a-zA-Z0-9]$/.test(e.key)) {
        const keyChar = e.key.toUpperCase();
        const bound = state.nodes.filter((x) => (x.type === 'INPUT' || x.type === 'BUTTON' || x.type === 'TOGGLE_SW' || x.type === 'ROCKER_SW') && x.hotkey === keyChar);
        if (bound.length) {
          e.preventDefault();
          if (!e.repeat) {
            bound.forEach((c) => {
              if (c.type === 'INPUT' || c.type === 'TOGGLE_SW' || c.type === 'ROCKER_SW') c.value = c.value ? 0 : 1;
              else {
                c.value = 1;
                activeKeyHoldIds.add(c.id);
              }
            });
            AUDIO.toggle(Boolean(bound[0].value));
            recomputeAndRender();
            recordScopeTick();
            saveState(true);
          }
          return;
        }
      }

      if (!mod && !e.altKey && e.key === 'F2' && selectedIds.size === 1) {
        e.preventDefault();
        editingNodeId = Array.from(selectedIds)[0];
        renderNodes();
        return;
      }

      if (!mod && !e.altKey && k === 'g') {
        e.preventDefault();
        setSnapMode(!state.snapToGrid, true);
        return;
      }

      if (!mod && !e.altKey && k === 'r' && selectedIds.size) {
        e.preventDefault();
        rotateNodes(Array.from(selectedIds), e.shiftKey ? -90 : 90);
        return;
      }

      if (mod && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && k === 'a') {
        e.preventDefault();
        selectedIds.clear();
        state.nodes.forEach((n) => selectedIds.add(n.id));
        renderNodes();
        showToast(`${selectedIds.size} componente(s) seleccionados`);
        return;
      }
      if (mod && k === 'c') {
        if (selectedIds.size) {
          e.preventDefault();
          copySelection();
        }
        return;
      }
      if (mod && k === 'v') {
        if (clipboard && clipboard.nodes.length) {
          e.preventDefault();
          pasteClipboard();
        }
        return;
      }
      if (mod && k === 'd') {
        if (selectedIds.size) {
          e.preventDefault();
          duplicateSelection(new Set(selectedIds), false);
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedWireId) {
          e.preventDefault();
          deleteWireById(selectedWireId);
        } else if (selectedIds.size) {
          e.preventDefault();
          deleteNodes(Array.from(selectedIds));
        }
      }
    });

    document.addEventListener('keyup', (e) => {
      if (!activeKeyHoldIds.size) return;
      let released = false;
      activeKeyHoldIds.forEach((id) => {
        const n = state.nodes.find((x) => x.id === id);
        const matchSpace = (e.code === 'Space' || e.key === ' ') && selectedIds.has(id);
        const matchHotkey = n && n.hotkey && e.key.toUpperCase() === n.hotkey;
        if (n && (matchSpace || matchHotkey)) {
          n.value = 0;
          activeKeyHoldIds.delete(id);
          released = true;
        }
      });
      if (released) {
        AUDIO.toggle(false);
        recomputeAndRender();
        recordScopeTick();
      }
    });
  }

  function init() {
    renderPalette();
    loadInitialState();
    updateChallengesBadge();
    updateMoveModeUI();
    updateSoundUI();
    updateClockUI();
    bindEvents();
    startClockLoop();
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    syncFromCloud();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
