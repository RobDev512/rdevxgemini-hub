/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v1.0 · APP PRINCIPAL
 * - Cableado por clic o arrastre (Salida -> Entrada), clic en cable para cortar
 * - Pan, zoom, reloj 1 Hz, Tabla de Verdad, PNG HD y Auto-Sync (App_logicgates)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_logicgates_v1';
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
  let pendingWire = null; // { from, fromPin, cursorX, cursorY }
  let draggingNode = null; // { id, pointerId, startClientX, startClientY, origX, origY, moved }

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
    btnFit: document.getElementById('btn-fit'),
    btnExportPng: document.getElementById('btn-export-png'),
    btnClearAll: document.getElementById('btn-clear-all'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    presetSelect: document.getElementById('preset-select'),
    btnLoadPreset: document.getElementById('btn-load-preset'),
    btnClockToggle: document.getElementById('btn-clock-toggle'),
    clockDot: document.getElementById('clock-dot'),
    clockLabel: document.getElementById('clock-label'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    zoomLabel: document.getElementById('zoom-label'),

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
    }, 2400);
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
        window.RDEV_CLOUD.scheduleAutoSave('logicgates', payload, 1200);
      }
    }
  }

  function loadPreset(presetId, silent) {
    const p = CIRCUITS.PRESETS[presetId];
    if (!p) return;
    state.nodes = cloneDeep(p.nodes);
    state.wires = cloneDeep(p.wires);
    state.presetId = presetId;
    pendingWire = null;
    lastEval = { nodeOutputs: {}, nodeInputs: {}, wireValues: {} };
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
          if (parsed.presetId) state.presetId = parsed.presetId;
          loaded = true;
        }
      }
    } catch (_) {}
    if (!loaded) {
      loadPreset('half_adder', true);
    } else {
      recomputeAndRender();
      fitView();
    }
  }

  async function syncFromCloud() {
    if (!window.RDEV_CLOUD || typeof window.RDEV_CLOUD.fetchApp !== 'function') return;
    try {
      const resp = await window.RDEV_CLOUD.fetchApp('logicgates');
      if (resp && resp.ok && !resp.empty && resp.data && Array.isArray(resp.data.nodes) && resp.data.nodes.length) {
        state.nodes = resp.data.nodes;
        state.wires = Array.isArray(resp.data.wires) ? resp.data.wires : [];
        if (resp.data.presetId) state.presetId = resp.data.presetId;
        pendingWire = null;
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
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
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
    const next = Math.max(0.4, Math.min(1.75, prev * factor));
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

  function gateSymbolSvg(type, isOn) {
    const stroke = isOn ? '#34d399' : '#94a3b8';
    const fill = isOn ? 'rgba(52, 211, 153, 0.14)' : 'rgba(30, 41, 59, 0.65)';
    switch (type) {
      case 'AND':
        return `<svg width="56" height="34" viewBox="0 0 60 36"><path d="M10 4h18a14 14 0 0 1 0 28H10Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/></svg>`;
      case 'NAND':
        return `<svg width="60" height="34" viewBox="0 0 66 36"><path d="M8 4h18a14 14 0 0 1 0 28H8Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/><circle cx="45" cy="18" r="4" fill="#060a14" stroke="${stroke}" stroke-width="2.2"/></svg>`;
      case 'OR':
        return `<svg width="56" height="34" viewBox="0 0 60 36"><path d="M10 4q10 14 0 28h12q16 0 24-14Q38 4 22 4Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
      case 'NOR':
        return `<svg width="60" height="34" viewBox="0 0 66 36"><path d="M8 4q10 14 0 28h12q16 0 24-14Q36 4 20 4Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="49" cy="18" r="4" fill="#060a14" stroke="${stroke}" stroke-width="2.2"/></svg>`;
      case 'XOR':
        return `<svg width="60" height="34" viewBox="0 0 64 36"><path d="M7 4q10 14 0 28" fill="none" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/><path d="M14 4q10 14 0 28h12q16 0 24-14Q42 4 26 4Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
      case 'XNOR':
        return `<svg width="62" height="34" viewBox="0 0 70 36"><path d="M6 4q10 14 0 28" fill="none" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round"/><path d="M13 4q10 14 0 28h11q15 0 23-14Q39 4 24 4Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="52" cy="18" r="4" fill="#060a14" stroke="${stroke}" stroke-width="2.2"/></svg>`;
      case 'NOT':
        return `<svg width="54" height="32" viewBox="0 0 60 36"><polygon points="12 4 40 18 12 32" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="45" cy="18" r="4.2" fill="#060a14" stroke="${stroke}" stroke-width="2.2"/></svg>`;
      default:
        return '';
    }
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

  function bezierPath(x1, y1, x2, y2) {
    const dx = Math.max(48, Math.abs(x2 - x1) * 0.55);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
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
      const d = bezierPath(p1.x, p1.y, p2.x, p2.y);
      return `
        <g class="wire-group" data-wire-id="${escapeHtml(w.id)}">
          <path d="${d}" class="wire-hit"><title>Clic para desconectar este cable</title></path>
          <path d="${d}" class="wire-path ${isOn ? 'wire-on' : 'wire-off'}"></path>
        </g>
      `;
    });

    if (pendingWire && byId[pendingWire.from]) {
      const p1 = CIRCUITS.getPinCoords(byId[pendingWire.from], 'out', pendingWire.fromPin || 0);
      const d = bezierPath(p1.x, p1.y, pendingWire.cursorX, pendingWire.cursorY);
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

      let innerHtml = '';
      if (n.type === 'INPUT') {
        const val = n.value ? 1 : 0;
        innerHtml = `
          <button type="button" data-toggle-input="${escapeHtml(n.id)}" class="px-3.5 py-1.5 rounded-xl font-black text-sm tabular-nums transition active:scale-95 ${val ? 'bg-emerald-400 text-slate-950 shadow-[0_0_14px_rgba(52,211,153,0.65)]' : 'bg-slate-800 text-slate-300 border border-slate-600'}">
            ${val}
          </button>
          <span class="text-[10px] font-bold text-slate-400 mt-1 truncate max-w-[74px]">${escapeHtml(n.label || 'IN')}</span>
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
          ${gateSymbolSvg(n.type, isOn)}
          <span class="text-[10px] font-black tracking-wide ${isOn ? 'text-emerald-300' : 'text-slate-300'} -mt-0.5">${escapeHtml(def.label)}</span>
        `;
      }

      const inPins = def.inputs.map((lbl, idx) => {
        const count = def.inputs.length;
        const topPct = ((idx + 1) / (count + 1)) * 100;
        const active = Boolean(ins[idx]);
        return `
          <button type="button" data-pin-in="${escapeHtml(n.id)}:${idx}" class="pin-dot ${active ? 'pin-on' : ''}" style="left:0; top:${topPct}%;" title="Entrada ${escapeHtml(lbl)}"></button>
          ${n.type === 'SEVEN_SEG' ? `<span class="pin-label" style="left:11px; top:${topPct}%;">${escapeHtml(lbl)}</span>` : ''}
        `;
      }).join('');

      const outPins = def.outputs.map((lbl, idx) => {
        const count = def.outputs.length;
        const topPct = ((idx + 1) / (count + 1)) * 100;
        const active = Boolean(outs[idx]);
        const pending = pendingWire && pendingWire.from === n.id && pendingWire.fromPin === idx;
        return `
          <button type="button" data-pin-out="${escapeHtml(n.id)}:${idx}" class="pin-dot ${active ? 'pin-on' : ''} ${pending ? 'pin-pending' : ''}" style="left:100%; top:${topPct}%;" title="Salida ${escapeHtml(lbl)} (toca para cablear)"></button>
        `;
      }).join('');

      return `
        <div
          data-node-id="${escapeHtml(n.id)}"
          class="gate-node ${isOn ? 'gate-node-on' : ''}"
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
    const rect = el.stage.getBoundingClientRect();
    const center = clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const jitterX = (Math.random() - 0.5) * 90;
    const jitterY = (Math.random() - 0.5) * 90;
    const snap = (v) => Math.max(24, Math.min(2200, Math.round(v / 12) * 12));
    const countOfType = state.nodes.filter((n) => n.type === type).length + 1;
    const node = {
      id: `${type.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 100)}`,
      type,
      label: type === 'INPUT' ? `IN ${countOfType}` : (type === 'LED' ? `LED ${countOfType}` : def.label),
      x: snap(center.x - def.width / 2 + jitterX),
      y: snap(center.y - def.height / 2 + jitterY),
      value: 0,
    };
    state.nodes.push(node);
    AUDIO.place();
    recomputeAndRender();
    saveState(true);
  }

  function deleteNode(nodeId) {
    state.nodes = state.nodes.filter((n) => n.id !== nodeId);
    state.wires = state.wires.filter((w) => w.from !== nodeId && w.to !== nodeId);
    if (pendingWire && pendingWire.from === nodeId) pendingWire = null;
    AUDIO.disconnect();
    recomputeAndRender();
    saveState(true);
  }

  function connectWire(fromId, fromPin, toId, toPin) {
    if (fromId === toId) {
      showToast('No puedes conectar una salida a su propia entrada.');
      return;
    }
    // Each input accepts 1 wire: replace any previous wire connected to toId:toPin
    state.wires = state.wires.filter((w) => !(w.to === toId && w.toPin === toPin));
    state.wires.push({
      id: `w_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      from: fromId,
      fromPin,
      to: toId,
      toPin,
    });
    AUDIO.connect();
    recomputeAndRender();
    saveState(true);
  }

  function openTruthTable() {
    const tbl = CIRCUITS.computeTruthTable(state.nodes, state.wires, state.clockState);
    if (!tbl.inputs.length || !tbl.outputs.length) {
      el.truthSubtitle.textContent = 'Agrega al menos un Interruptor (0/1) y una Salida LED para generar la tabla.';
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
    const pad = 64;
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

    // Wires
    state.wires.forEach((wire) => {
      const fn = byId[wire.from];
      const tn = byId[wire.to];
      if (!fn || !tn) return;
      const p1 = CIRCUITS.getPinCoords(fn, 'out', wire.fromPin || 0);
      const p2 = CIRCUITS.getPinCoords(tn, 'in', wire.toPin || 0);
      const dx = Math.max(48, Math.abs(p2.x - p1.x) * 0.55);
      const on = Boolean(lastEval.wireValues[wire.id]);
      ctx.strokeStyle = on ? '#34d399' : '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p1.x + ox, p1.y + oy);
      ctx.bezierCurveTo(p1.x + ox + dx, p1.y + oy, p2.x + ox - dx, p2.y + oy, p2.x + ox, p2.y + oy);
      ctx.stroke();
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
      if (n.type === 'INPUT') text = `${n.label || 'IN'}: ${n.value ? 1 : 0}`;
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

  function bindEvents() {
    el.btnTruthTable.addEventListener('click', openTruthTable);
    el.truthCloseX.addEventListener('click', closeTruthTable);
    el.truthCloseBtn.addEventListener('click', closeTruthTable);
    el.btnFit.addEventListener('click', () => { fitView(); AUDIO.click(); });
    el.btnExportPng.addEventListener('click', exportCircuitPNG);
    el.btnClearAll.addEventListener('click', () => {
      state.nodes = [];
      state.wires = [];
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
    el.btnLoadPreset.addEventListener('click', () => loadPreset(el.presetSelect.value, false));
    el.btnClockToggle.addEventListener('click', () => {
      state.clockRunning = !state.clockRunning;
      updateClockUI();
      AUDIO.click();
    });
    el.btnZoomOut.addEventListener('click', () => { zoomAt(1 / 1.15); AUDIO.click(); });
    el.btnZoomIn.addEventListener('click', () => { zoomAt(1.15); AUDIO.click(); });

    document.querySelectorAll('[data-add-node]').forEach((btn) => {
      btn.addEventListener('click', () => addNode(btn.getAttribute('data-add-node')));
    });

    el.wiresSvg.addEventListener('click', (e) => {
      const grp = e.target.closest('[data-wire-id]');
      if (!grp) return;
      const wid = grp.getAttribute('data-wire-id');
      state.wires = state.wires.filter((w) => w.id !== wid);
      AUDIO.disconnect();
      recomputeAndRender();
      saveState(true);
    });

    el.nodesLayer.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-del-node]');
      if (delBtn) {
        e.stopPropagation();
        deleteNode(delBtn.getAttribute('data-del-node'));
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
        return;
      }
      const outPin = e.target.closest('[data-pin-out]');
      if (outPin) {
        e.stopPropagation();
        const [nid, pStr] = outPin.getAttribute('data-pin-out').split(':');
        const pinIdx = parseInt(pStr, 10) || 0;
        if (pendingWire && pendingWire.from === nid && pendingWire.fromPin === pinIdx) {
          pendingWire = null;
        } else {
          const node = state.nodes.find((x) => x.id === nid);
          const pos = node ? CIRCUITS.getPinCoords(node, 'out', pinIdx) : { x: 0, y: 0 };
          pendingWire = { from: nid, fromPin: pinIdx, cursorX: pos.x, cursorY: pos.y };
        }
        renderNodes();
        renderWires();
        AUDIO.click();
        return;
      }
      const inPin = e.target.closest('[data-pin-in]');
      if (inPin) {
        e.stopPropagation();
        if (!pendingWire) return;
        const [nid, pStr] = inPin.getAttribute('data-pin-in').split(':');
        connectWire(pendingWire.from, pendingWire.fromPin, nid, parseInt(pStr, 10) || 0);
        pendingWire = null;
        renderNodes();
        renderWires();
      }
    });

    el.stage.addEventListener('pointerdown', (e) => {
      AUDIO.unlock();
      if (e.button === 2) {
        pendingWire = null;
        renderNodes();
        renderWires();
        return;
      }
      if (e.target.closest('.pin-dot, [data-del-node], [data-toggle-input], .wire-group')) return;

      const nodeEl = e.target.closest('[data-node-id]');
      if (nodeEl) {
        const node = state.nodes.find((x) => x.id === nodeEl.getAttribute('data-node-id'));
        if (!node) return;
        draggingNode = {
          id: node.id,
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origX: node.x,
          origY: node.y,
          moved: false,
        };
        try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      if (pendingWire) {
        pendingWire = null;
        renderNodes();
        renderWires();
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
        renderWires();
      }
      if (draggingNode && e.pointerId === draggingNode.pointerId) {
        const dx = (e.clientX - draggingNode.startClientX) / camera.scale;
        const dy = (e.clientY - draggingNode.startClientY) / camera.scale;
        const node = state.nodes.find((x) => x.id === draggingNode.id);
        if (node) {
          node.x = Math.max(12, Math.min(2260, Math.round((draggingNode.origX + dx) / 12) * 12));
          node.y = Math.max(12, Math.min(1480, Math.round((draggingNode.origY + dy) / 12) * 12));
          const nodeEl = el.nodesLayer.querySelector(`[data-node-id="${node.id}"]`);
          if (nodeEl) {
            nodeEl.style.left = `${node.x}px`;
            nodeEl.style.top = `${node.y}px`;
          }
          draggingNode.moved = true;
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
      if (draggingNode && (e.pointerId == null || e.pointerId === draggingNode.pointerId)) {
        if (draggingNode.moved) saveState(true);
        draggingNode = null;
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

    el.stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    }, { passive: false });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el.truthModal.classList.contains('hidden')) closeTruthTable();
        else if (pendingWire) {
          pendingWire = null;
          renderNodes();
          renderWires();
        }
      }
    });
  }

  function init() {
    loadInitialState();
    el.presetSelect.value = state.presetId || 'half_adder';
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
