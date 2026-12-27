/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v1.0 · APP PRINCIPAL
 * - Cableado por arrastre o clic (Salida <-> Entrada), cables ortogonales curvados
 * - Zoom solo con Ctrl+Rueda / Pellizco; desplazamiento del pad hace Pan
 * - Selección múltiple, Undo/Redo, Ctrl+A/Z/Shift+Z/D/Clic, Alt+Clic, Supr
 * - Auto-Sync Admin en Google Sheets (App_logicgates)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_logicgates_v1';
  const MAX_HISTORY = 50;
  const CIRCUITS = window.LOGIC_CIRCUITS;
  const AUDIO = window.LOGIC_AUDIO;

  const state = {
    nodes: [],
    wires: [],
    soundEnabled: true,
    clockRunning: true,
    clockState: 0,
    presetId: 'half_adder',
  };

  let lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {} };
  let clockTimer = null;

  // Selection & Undo/Redo
  const selectedIds = new Set();
  const undoStack = [];
  const redoStack = [];

  // Interactive wiring (works for click-click AND drag-drop, either out->in or in->out)
  let pendingWire = null; // { anchorSide: 'out'|'in', nodeId, pinIdx, cursorX, cursorY }
  let activeWireDrag = null; // { anchorSide, nodeId, pinIdx, pointerId, startClientX, startClientY, moved }

  // Multi-node drag
  let draggingGroup = null; // { pointerId, startClientX, startClientY, origins: Map<id,{x,y}>, moved }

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
    btnClockToggle: document.getElementById('btn-clock-toggle'),
    clockDot: document.getElementById('clock-dot'),
    clockLabel: document.getElementById('clock-label'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    zoomLabel: document.getElementById('zoom-label'),
    paletteBar: document.getElementById('palette-bar'),

    stage: document.getElementById('logic-stage'),
    world: document.getElementById('logic-world'),
    wiresSvg: document.getElementById('logic-wires-svg'),
    nodesLayer: document.getElementById('logic-nodes-layer'),
    wiringBanner: document.getElementById('wiring-banner'),

    truthModal: document.getElementById('truth-modal'),
    truthCloseX: document.getElementById('truth-close-x'),
    truthCloseBtn: document.getElementById('truth-close-btn'),
    truthSubtitle: document.getElementById('truth-subtitle'),
    truthBody: document.getElementById('truth-body'),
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
    selectedIds.forEach((id) => {
      if (!state.nodes.some((n) => n.id === id)) selectedIds.delete(id);
    });
    pendingWire = null;
    activeWireDrag = null;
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
      soundEnabled: state.soundEnabled,
      presetId: state.presetId,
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
            soundEnabled: state.soundEnabled,
            presetId: state.presetId,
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

    el.presetMenu.innerHTML = keys.map((key) => {
      const p = CIRCUITS.PRESETS[key];
      const active = key === state.presetId;
      return `
        <button type="button" data-pick-preset="${escapeHtml(key)}" class="custom-dropdown-item ${active ? 'is-active' : ''}" role="option" aria-selected="${active}">
          <span class="text-xs font-extrabold ${active ? 'text-cyan-200' : 'text-white'}">${escapeHtml(p.name)}</span>
          <span class="text-[10px] text-slate-400">${escapeHtml(p.desc || '')}</span>
        </button>
      `;
    }).join('');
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
    state.nodes = cloneDeep(p.nodes);
    state.wires = cloneDeep(p.wires);
    state.presetId = presetId;
    selectedIds.clear();
    pendingWire = null;
    activeWireDrag = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {} };
    renderPresetMenu();
    recomputeAndRender();
    fitView();
    if (!silent) {
      AUDIO.preset();
      showToast(`Circuito cargado: ${p.name}`);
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
          if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
          if (parsed.presetId && CIRCUITS.PRESETS[parsed.presetId]) state.presetId = parsed.presetId;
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
        if (resp.data.presetId && CIRCUITS.PRESETS[resp.data.presetId]) state.presetId = resp.data.presetId;
        selectedIds.clear();
        pendingWire = null;
        renderPresetMenu();
        recomputeAndRender();
        fitView();
        saveState(false);
      }
    } catch (_) {}
  }

  function applyCamera() {
    el.world.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`;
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
      const def = CIRCUITS.NODE_TYPES[n.type];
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
    const next = Math.max(0.4, Math.min(1.85, prev * factor));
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
      case 'CLOCK':
        return `<svg width="${w}" height="${h}" viewBox="0 0 36 22"><path d="M2 16h6V6h8v10h8V6h10" fill="none" stroke="#f59e0b" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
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
      case 'SEVEN_SEG':
        return `<svg width="16" height="16" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2.5" fill="none" stroke="#818cf8" stroke-width="2.2"/><path d="M9 7h6M15 8v3M9 12h6M9 13v3M9 17h6" stroke="#818cf8" stroke-width="2" stroke-linecap="round"/></svg>`;
      default:
        return '';
    }
  }

  function renderPalette() {
    const order = ['INPUT', 'BUTTON', 'CLOCK', '|', 'BUFFER', 'NOT', 'AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR', 'IMPLY', 'NIMPLY', '|', 'LED', 'SEVEN_SEG'];
    el.paletteBar.innerHTML = '<span class="text-[11px] font-bold text-slate-400 mr-1">Añadir:</span>' +
      order.map((item) => {
        if (item === '|') {
          return '<span class="w-px h-6 bg-slate-700/80 mx-0.5 hidden sm:inline-block"></span>';
        }
        const def = CIRCUITS.NODE_TYPES[item];
        return `
          <button type="button" data-add-node="${item}" class="palette-btn px-2 py-1 rounded-xl text-[11px] font-bold" title="${escapeHtml(def.name)}">
            ${gateSymbolSvg(item, false, true)}
            <span>${escapeHtml(def.label)}</span>
          </button>
        `;
      }).join('');
  }

  function sevenSegSvg(segments, hex) {
    const on = '#22d3ee';
    const off = 'rgba(51, 65, 85, 0.35)';
    const c = (i) => (segments[i] ? on : off);
    const glow = (i) => (segments[i] ? 'filter:drop-shadow(0 0 5px rgba(34,211,238,0.85));' : '');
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
        <span class="text-[10px] font-black text-cyan-300 tabular-nums">HEX: ${hex}</span>
      </div>
    `;
  }

  // Orthogonal wire path with smoothly rounded 90-degree bends
  function buildOrthogonalPoints(x1, y1, x2, y2) {
    if (x2 >= x1 + 26) {
      const midX = Math.round((x1 + x2) / 2);
      return [{ x: x1, y: y1 }, { x: midX, y: y1 }, { x: midX, y: y2 }, { x: x2, y: y2 }];
    }
    const stub = 26;
    const midY = Math.abs(y2 - y1) < 60 ? y1 - 54 : Math.round((y1 + y2) / 2);
    return [
      { x: x1, y: y1 },
      { x: x1 + stub, y: y1 },
      { x: x1 + stub, y: midY },
      { x: x2 - stub, y: midY },
      { x: x2 - stub, y: y2 },
      { x: x2, y: y2 },
    ];
  }

  function roundedPolylinePath(pts, radius) {
    if (pts.length < 2) return '';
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
    return roundedPolylinePath(buildOrthogonalPoints(x1, y1, x2, y2), 12);
  }

  function renderWires() {
    const byId = Object.create(null);
    state.nodes.forEach((n) => { byId[n.id] = n; });

    const parts = state.wires.map((w) => {
      const fromNode = byId[w.from];
      const toNode = byId[w.to];
      if (!fromNode || !toNode) return '';
      const p1 = CIRCUITS.getPinCoords(fromNode, 'out', w.fromPin || 0);
      const p2 = CIRCUITS.getPinCoords(toNode, 'in', w.toPin || 0);
      const isOn = Boolean(lastEval.wireValues[w.id]);
      const d = orthogonalRoundedPath(p1.x, p1.y, p2.x, p2.y);
      return `
        <g class="wire-group" data-wire-id="${escapeHtml(w.id)}">
          <path d="${d}" class="wire-hit"><title>Clic para desconectar este cable</title></path>
          <path d="${d}" class="wire-path ${isOn ? 'wire-on' : 'wire-off'}"></path>
        </g>
      `;
    });

    if (pendingWire && byId[pendingWire.nodeId]) {
      const pAnchor = CIRCUITS.getPinCoords(byId[pendingWire.nodeId], pendingWire.anchorSide, pendingWire.pinIdx || 0);
      const d = pendingWire.anchorSide === 'out'
        ? orthogonalRoundedPath(pAnchor.x, pAnchor.y, pendingWire.cursorX, pendingWire.cursorY)
        : orthogonalRoundedPath(pendingWire.cursorX, pendingWire.cursorY, pAnchor.x, pAnchor.y);
      parts.push(`<path d="${d}" class="wire-preview"></path>`);
    }

    el.wiresSvg.innerHTML = parts.join('');
    el.wiringBanner.classList.toggle('hidden', !pendingWire);
    el.stage.classList.toggle('is-wiring', Boolean(pendingWire));
  }

  function renderNodes() {
    el.nodesLayer.innerHTML = state.nodes.map((n) => {
      const def = CIRCUITS.NODE_TYPES[n.type];
      if (!def) return '';
      const outs = lastEval.nodeOutputs[n.id] || [];
      const ins = lastEval.nodeInputs[n.id] || [];
      const isOn = def.category === 'out'
        ? (n.type === 'LED' ? Boolean(ins[0]) : ins.some(Boolean))
        : Boolean(outs[0]);
      const isSelected = selectedIds.has(n.id);

      let innerHtml = '';
      if (n.type === 'INPUT') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-toggle-input="${escapeHtml(n.id)}" class="switch-row" title="Alternar switch ${val ? '1 → 0' : '0 → 1'}">
            <span class="switch-led ${val ? 'is-on' : ''}"></span>
            <span class="switch-track ${val ? 'is-on' : ''}"><span class="switch-thumb"></span></span>
          </button>
          <span class="text-[10px] font-bold ${val ? 'text-emerald-300' : 'text-slate-400'} mt-1.5 truncate max-w-[88px]">${escapeHtml(n.label || 'SW')} · ${val}</span>
        `;
      } else if (n.type === 'BUTTON') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-hold-btn="${escapeHtml(n.id)}" class="push-btn-circle ${val ? 'is-on' : ''}" title="Mantén presionado para enviar 1">${val}</button>
          <span class="text-[10px] font-bold ${val ? 'text-emerald-300' : 'text-slate-400'} mt-1 truncate max-w-[80px]">${escapeHtml(n.label || 'BTN')}</span>
        `;
      } else if (n.type === 'CLOCK') {
        const val = state.clockState ? 1 : 0;
        innerHtml = `
          <div class="px-2.5 py-1 rounded-lg font-black text-xs tabular-nums ${val ? 'bg-amber-400/25 text-amber-200 border border-amber-400/60' : 'bg-slate-800 text-slate-400 border border-slate-700'}">
            CLK ${val}
          </div>
          <span class="text-[9px] font-bold text-slate-500 mt-1">1 Hz</span>
        `;
      } else if (n.type === 'LED') {
        innerHtml = `
          <div class="led-bulb ${ins[0] ? 'led-bulb-on' : ''}"></div>
          <span class="text-[10px] font-bold ${ins[0] ? 'text-emerald-300' : 'text-slate-400'} mt-1 truncate max-w-[76px]">${escapeHtml(n.label || 'LED')}</span>
        `;
      } else if (n.type === 'SEVEN_SEG') {
        const decoded = CIRCUITS.decodeSevenSeg(ins);
        innerHtml = sevenSegSvg(decoded.segments, decoded.hex);
      } else {
        innerHtml = `
          ${gateSymbolSvg(n.type, isOn, false)}
          <span class="text-[10px] font-black tracking-wide ${isOn ? 'text-emerald-300' : 'text-slate-300'} -mt-0.5">${escapeHtml(def.label)}</span>
        `;
      }

      const inPins = def.inputs.map((lbl, idx) => {
        const count = def.inputs.length;
        const topPct = ((idx + 1) / (count + 1)) * 100;
        const active = Boolean(ins[idx]);
        const pending = pendingWire && pendingWire.anchorSide === 'in' && pendingWire.nodeId === n.id && pendingWire.pinIdx === idx;
        return `
          <button type="button" data-pin-in="${escapeHtml(n.id)}:${idx}" class="pin-dot ${active ? 'pin-on' : ''} ${pending ? 'pin-pending' : ''}" style="left:0; top:${topPct}%;" title="Entrada ${escapeHtml(lbl)}"></button>
          ${n.type === 'SEVEN_SEG' ? `<span class="pin-label" style="left:11px; top:${topPct}%;">${escapeHtml(lbl)}</span>` : ''}
        `;
      }).join('');

      const outPins = def.outputs.map((lbl, idx) => {
        const count = def.outputs.length;
        const topPct = ((idx + 1) / (count + 1)) * 100;
        const active = Boolean(outs[idx]);
        const pending = pendingWire && pendingWire.anchorSide === 'out' && pendingWire.nodeId === n.id && pendingWire.pinIdx === idx;
        return `
          <button type="button" data-pin-out="${escapeHtml(n.id)}:${idx}" class="pin-dot ${active ? 'pin-on' : ''} ${pending ? 'pin-pending' : ''}" style="left:100%; top:${topPct}%;" title="Salida ${escapeHtml(lbl)} (arrastra o toca)"></button>
        `;
      }).join('');

      const classes = ['gate-node', isOn ? 'gate-node-on' : '', isSelected ? 'gate-node-selected' : ''].filter(Boolean).join(' ');

      return `
        <div
          data-node-id="${escapeHtml(n.id)}"
          class="${classes}"
          style="left:${n.x}px; top:${n.y}px; width:${def.width}px; height:${def.height}px;"
        >
          <button type="button" data-del-node="${escapeHtml(n.id)}" class="node-del-btn" title="Eliminar componente" aria-label="Eliminar">
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          ${inPins}
          ${innerHtml}
          ${outPins}
        </div>
      `;
    }).join('');
  }

  function recomputeAndRender() {
    lastEval = CIRCUITS.evaluateCircuit(state.nodes, state.wires, state.clockState, lastEval.nodeOutputs);
    renderNodes();
    renderWires();
  }

  function addNode(type) {
    const def = CIRCUITS.NODE_TYPES[type];
    if (!def) return;
    pushHistory();
    const rect = el.stage.getBoundingClientRect();
    const center = clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const snap = (v) => Math.max(24, Math.min(2200, Math.round(v / 12) * 12));
    const countOfType = state.nodes.filter((n) => n.type === type).length + 1;
    const node = {
      id: `${type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 100)}`,
      type,
      label: type === 'INPUT' ? `SW ${countOfType}` : (type === 'BUTTON' ? `BTN ${countOfType}` : (type === 'LED' ? `LED ${countOfType}` : def.label)),
      x: snap(center.x - def.width / 2 + (Math.random() - 0.5) * 80),
      y: snap(center.y - def.height / 2 + (Math.random() - 0.5) * 80),
      value: 0,
    };
    state.nodes.push(node);
    selectedIds.clear();
    selectedIds.add(node.id);
    AUDIO.place();
    recomputeAndRender();
    saveState(true);
  }

  function deleteNodes(ids) {
    const targetSet = new Set(ids);
    if (!targetSet.size) return;
    pushHistory();
    state.nodes = state.nodes.filter((n) => !targetSet.has(n.id));
    state.wires = state.wires.filter((w) => !targetSet.has(w.from) && !targetSet.has(w.to));
    targetSet.forEach((id) => selectedIds.delete(id));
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
      const newId = `${n.type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      idMap[n.id] = newId;
      createdIds.push(newId);
      state.nodes.push({
        ...cloneDeep(n),
        id: newId,
        x: Math.min(2260, n.x + 36),
        y: Math.min(1480, n.y + 36),
      });
    });
    state.wires.slice().forEach((w) => {
      if (idMap[w.from] && idMap[w.to]) {
        state.wires.push({
          id: `w_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          from: idMap[w.from],
          fromPin: w.fromPin || 0,
          to: idMap[w.to],
          toPin: w.toPin || 0,
        });
      }
    });
    if (!keepOriginalSelected) selectedIds.clear();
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

  function openTruthTable() {
    const tbl = CIRCUITS.computeTruthTable(state.nodes, state.wires, state.clockState);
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
    el.clockDot.className = state.clockRunning ? 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse' : 'w-2 h-2 rounded-full bg-slate-500';
    el.clockLabel.textContent = state.clockRunning ? 'Reloj 1 Hz' : 'Reloj pausado';
  }

  function startClockLoop() {
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(() => {
      if (!state.clockRunning) return;
      if (!state.nodes.some((n) => n.type === 'CLOCK')) return;
      state.clockState = state.clockState ? 0 : 1;
      recomputeAndRender();
    }, 1000);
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
      const d = CIRCUITS.NODE_TYPES[n.type];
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

    // Orthogonal rounded wires
    state.wires.forEach((wire) => {
      const fn = byId[wire.from];
      const tn = byId[wire.to];
      if (!fn || !tn) return;
      const p1 = CIRCUITS.getPinCoords(fn, 'out', wire.fromPin || 0);
      const p2 = CIRCUITS.getPinCoords(tn, 'in', wire.toPin || 0);
      const pts = buildOrthogonalPoints(p1.x + ox, p1.y + oy, p2.x + ox, p2.y + oy);
      const path2d = new Path2D(roundedPolylinePath(pts, 12));
      ctx.strokeStyle = lastEval.wireValues[wire.id] ? '#34d399' : '#475569';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(path2d);
    });

    // Nodes
    state.nodes.forEach((n) => {
      const def = CIRCUITS.NODE_TYPES[n.type];
      if (!def) return;
      const outs = lastEval.nodeOutputs[n.id] || [];
      const ins = lastEval.nodeInputs[n.id] || [];
      const on = def.category === 'out' ? ins.some(Boolean) : Boolean(outs[0]);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = on ? '#34d399' : '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(n.x + ox, n.y + oy, def.width, def.height, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = on ? '#a7f3d0' : '#e2e8f0';
      ctx.font = '800 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      let text = def.label;
      if (n.type === 'INPUT' || n.type === 'BUTTON') text = `${n.label || 'IN'}: ${n.value ? 1 : 0}`;
      else if (n.type === 'CLOCK') text = `CLK: ${state.clockState ? 1 : 0}`;
      else if (n.type === 'LED') text = `${n.label || 'LED'}: ${ins[0] ? 'ON' : 'OFF'}`;
      else if (n.type === 'SEVEN_SEG') text = `HEX: ${CIRCUITS.decodeSevenSeg(ins).hex}`;
      ctx.fillText(text, n.x + ox + def.width / 2, n.y + oy + def.height / 2 + 5);
    });

    const a = document.createElement('a');
    a.download = 'circuito-logico-rdev.png';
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
      selectedIds.clear();
      pendingWire = null;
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
    });
    el.btnLoadPreset.addEventListener('click', () => loadPreset(state.presetId, false));

    el.btnClockToggle.addEventListener('click', () => {
      state.clockRunning = !state.clockRunning;
      updateClockUI();
      AUDIO.click();
    });
    el.btnZoomOut.addEventListener('click', () => { zoomAt(1 / 1.15); AUDIO.click(); });
    el.btnZoomIn.addEventListener('click', () => { zoomAt(1.15); AUDIO.click(); });

    el.paletteBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-node]');
      if (!btn) return;
      addNode(btn.getAttribute('data-add-node'));
    });

    el.wiresSvg.addEventListener('click', (e) => {
      const grp = e.target.closest('[data-wire-id]');
      if (!grp) return;
      const wid = grp.getAttribute('data-wire-id');
      pushHistory();
      state.wires = state.wires.filter((w) => w.id !== wid);
      AUDIO.disconnect();
      recomputeAndRender();
      saveState(true);
    });

    // Momentary push buttons & delete & switch toggle
    el.nodesLayer.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-del-node]');
      if (delBtn) {
        e.stopPropagation();
        deleteNodes([delBtn.getAttribute('data-del-node')]);
        return;
      }
      const toggleBtn = e.target.closest('[data-toggle-input]');
      if (toggleBtn) {
        e.stopPropagation();
        const n = state.nodes.find((x) => x.id === toggleBtn.getAttribute('data-toggle-input'));
        if (!n) return;
        n.value = n.value ? 0 : 1;
        AUDIO.toggle(Boolean(n.value));
        recomputeAndRender();
        saveState(true);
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

    // Unified Stage Pointer Logic: wiring (drag OR click, out<->in), node drag, multi-select, Alt+click duplicate, pan
    el.stage.addEventListener('pointerdown', (e) => {
      AUDIO.unlock();
      if (e.button === 2) {
        pendingWire = null;
        activeWireDrag = null;
        renderNodes();
        renderWires();
        return;
      }
      if (e.target.closest('[data-del-node], [data-toggle-input], [data-hold-btn], .wire-group')) return;

      const pin = parsePinAttr(e.target);
      if (pin) {
        e.stopPropagation();
        e.preventDefault();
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

      const nodeEl = e.target.closest('[data-node-id]');
      if (nodeEl) {
        const nid = nodeEl.getAttribute('data-node-id');
        const modCtrl = e.ctrlKey || e.metaKey;
        const modAlt = e.altKey;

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

      if (!e.ctrlKey && !e.metaKey && selectedIds.size) {
        selectedIds.clear();
        renderNodes();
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
            node.x = Math.max(12, Math.min(2260, Math.round((orig.x + dx) / 12) * 12));
            node.y = Math.max(12, Math.min(1480, Math.round((orig.y + dy) / 12) * 12));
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
      if (draggingGroup && (e.pointerId == null || e.pointerId === draggingGroup.pointerId)) {
        if (draggingGroup.moved) saveState(true);
        draggingGroup = null;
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
      if (pendingWire) e.preventDefault();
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

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);

      if (e.key === 'Escape') {
        if (!el.truthModal.classList.contains('hidden')) closeTruthTable();
        else if (el.presetDropdown.classList.contains('is-open')) closePresetMenu();
        else if (pendingWire) {
          pendingWire = null;
          activeWireDrag = null;
          renderNodes();
          renderWires();
        } else if (selectedIds.size) {
          selectedIds.clear();
          renderNodes();
        }
        return;
      }

      if (editing) return;

      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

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
      if (mod && k === 'd') {
        if (selectedIds.size) {
          e.preventDefault();
          duplicateSelection(new Set(selectedIds), false);
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.size) {
          e.preventDefault();
          deleteNodes(Array.from(selectedIds));
        }
      }
    });
  }

  function init() {
    renderPalette();
    loadInitialState();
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
