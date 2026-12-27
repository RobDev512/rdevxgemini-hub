/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD v1.0 · APP PRINCIPAL
 * - Canvas 2D HD con campo estelar parallax, estelas, anillos y fusiones
 * - Lanzamiento por arrastre con predicción orbital o Auto-órbita en 1 clic
 * - Pan (rueda normal / clic derecho), Zoom (Ctrl+Rueda / pellizco)
 * - Auto-Sync Admin en Google Sheets (App_gravity)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_gravity_v1';
  const MAX_HISTORY = 40;
  const MAX_TRAIL = 140;
  const PHYSICS = window.GRAVITY_PHYSICS;
  const AUDIO = window.GRAVITY_AUDIO;

  const state = {
    bodies: [],
    presetId: 'solar_mini',
    G: PHYSICS.DEFAULT_G,
    timeScale: 1,
    paused: false,
    showTrails: true,
    showVectors: false,
    showGrid: false,
    autoOrbit: true,
    activeType: 'rocky',
    massMult: 1,
    soundEnabled: true,
    simTime: 0,
    mergersCount: 0,
  };

  let selectedBodyId = null;
  let followBodyId = null;
  let undoStack = [];
  let redoStack = [];
  let shockwaves = [];
  let sparks = [];
  let stars = [];
  let rafId = null;
  let lastFrameTs = 0;
  let trailTick = 0;
  let hudTick = 0;

  const camera = {
    x: 0,
    y: 0,
    scale: 0.9,
    panning: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  };

  let slingshot = null; // { pointerId, startWorldX, startWorldY, curWorldX, curWorldY, startClientX, startClientY, moved, type, mass }

  const el = {
    toastContainer: document.getElementById('toast-container'),
    btnPlayPause: document.getElementById('btn-play-pause'),
    iconPause: document.getElementById('icon-pause'),
    iconPlay: document.getElementById('icon-play'),
    playPauseLabel: document.getElementById('play-pause-label'),
    btnUndo: document.getElementById('btn-undo'),
    btnRedo: document.getElementById('btn-redo'),
    btnReset: document.getElementById('btn-reset'),
    btnFit: document.getElementById('btn-fit'),
    btnExportPng: document.getElementById('btn-export-png'),
    btnClear: document.getElementById('btn-clear'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    presetDropdown: document.getElementById('preset-dropdown'),
    presetTrigger: document.getElementById('preset-trigger'),
    presetTriggerLabel: document.getElementById('preset-trigger-label'),
    presetMenu: document.getElementById('preset-menu'),
    btnLoadPreset: document.getElementById('btn-load-preset'),
    speedGroup: document.getElementById('speed-group'),
    gravitySlider: document.getElementById('gravity-slider'),
    gravityVal: document.getElementById('gravity-val'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    zoomLabel: document.getElementById('zoom-label'),

    bodyTypeBar: document.getElementById('body-type-bar'),
    massSlider: document.getElementById('mass-slider'),
    massVal: document.getElementById('mass-val'),
    btnAutoOrbit: document.getElementById('btn-auto-orbit'),
    btnTrails: document.getElementById('btn-trails'),
    btnVectors: document.getElementById('btn-vectors'),
    btnGrid: document.getElementById('btn-grid'),

    stage: document.getElementById('gravity-stage'),
    canvas: document.getElementById('gravity-canvas'),
    hudStats: document.getElementById('hud-stats'),

    inspector: document.getElementById('body-inspector'),
    inspDot: document.getElementById('insp-dot'),
    inspName: document.getElementById('insp-name'),
    inspSpeed: document.getElementById('insp-speed'),
    inspMass: document.getElementById('insp-mass'),
    inspMassVal: document.getElementById('insp-mass-val'),
    btnInspFollow: document.getElementById('btn-insp-follow'),
    btnInspPin: document.getElementById('btn-insp-pin'),
    btnInspDelete: document.getElementById('btn-insp-delete'),
  };

  const ctx = el.canvas.getContext('2d');

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cloneBodies(list) {
    return list.map((b) => ({
      id: b.id,
      name: b.name,
      type: b.type,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      mass: b.mass,
      radius: b.radius,
      color: b.color,
      pinned: Boolean(b.pinned),
      trail: Array.isArray(b.trail) ? b.trail.slice(-40) : [],
    }));
  }

  function serializeBodies(list) {
    return list.map((b) => ({
      id: b.id,
      name: b.name,
      type: b.type,
      x: Math.round(b.x * 100) / 100,
      y: Math.round(b.y * 100) / 100,
      vx: Math.round(b.vx * 100) / 100,
      vy: Math.round(b.vy * 100) / 100,
      mass: b.mass,
      radius: b.radius,
      color: b.color,
      pinned: Boolean(b.pinned),
    }));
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

  function initStarfield() {
    stars = [];
    for (let i = 0; i < 240; i += 1) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.45 + 0.35,
        a: Math.random() * 0.65 + 0.2,
        p: 0.04 + Math.random() * 0.14,
        hue: i % 11 === 0 ? '#bae6fd' : (i % 17 === 0 ? '#fed7aa' : '#f8fafc'),
      });
    }
  }

  function resizeCanvas() {
    const rect = el.stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(300, Math.floor(rect.height));
    if (el.canvas.width !== w * dpr || el.canvas.height !== h * dpr) {
      el.canvas.width = w * dpr;
      el.canvas.height = h * dpr;
    }
    el.canvas.style.width = `${w}px`;
    el.canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stageSize() {
    return {
      w: el.stage.clientWidth || 960,
      h: el.stage.clientHeight || 560,
    };
  }

  function worldToScreen(wx, wy) {
    const { w, h } = stageSize();
    return {
      x: (wx - camera.x) * camera.scale + w / 2,
      y: (wy - camera.y) * camera.scale + h / 2,
    };
  }

  function screenToWorld(sx, sy) {
    const { w, h } = stageSize();
    return {
      x: (sx - w / 2) / camera.scale + camera.x,
      y: (sy - h / 2) / camera.scale + camera.y,
    };
  }

  function clientToWorld(clientX, clientY) {
    const rect = el.stage.getBoundingClientRect();
    return screenToWorld(clientX - rect.left, clientY - rect.top);
  }

  function pushHistory() {
    undoStack.push({
      bodies: cloneBodies(state.bodies),
      simTime: state.simTime,
      mergersCount: state.mergersCount,
    });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    if (el.btnUndo) el.btnUndo.disabled = undoStack.length === 0;
    if (el.btnRedo) el.btnRedo.disabled = redoStack.length === 0;
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push({
      bodies: cloneBodies(state.bodies),
      simTime: state.simTime,
      mergersCount: state.mergersCount,
    });
    const prev = undoStack.pop();
    state.bodies = cloneBodies(prev.bodies);
    state.simTime = prev.simTime || 0;
    state.mergersCount = prev.mergersCount || 0;
    if (selectedBodyId && !state.bodies.some((b) => b.id === selectedBodyId)) selectedBodyId = null;
    if (followBodyId && !state.bodies.some((b) => b.id === followBodyId)) followBodyId = null;
    updateHistoryButtons();
    updateInspector();
    saveState(true);
    AUDIO.click();
    showToast('Deshecho');
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push({
      bodies: cloneBodies(state.bodies),
      simTime: state.simTime,
      mergersCount: state.mergersCount,
    });
    const next = redoStack.pop();
    state.bodies = cloneBodies(next.bodies);
    state.simTime = next.simTime || 0;
    state.mergersCount = next.mergersCount || 0;
    updateHistoryButtons();
    updateInspector();
    saveState(true);
    AUDIO.click();
    showToast('Rehecho');
  }

  function saveState(syncCloud) {
    const payload = {
      presetId: state.presetId,
      G: state.G,
      timeScale: state.timeScale,
      showTrails: state.showTrails,
      showVectors: state.showVectors,
      showGrid: state.showGrid,
      autoOrbit: state.autoOrbit,
      soundEnabled: state.soundEnabled,
      bodies: serializeBodies(state.bodies),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
    if (syncCloud && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin()) {
      if (typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
        window.RDEV_CLOUD.scheduleAutoSave(
          'gravity',
          () => ({
            presetId: state.presetId,
            G: state.G,
            showTrails: state.showTrails,
            showVectors: state.showVectors,
            showGrid: state.showGrid,
            autoOrbit: state.autoOrbit,
            soundEnabled: state.soundEnabled,
            bodies: serializeBodies(state.bodies),
          }),
          null,
          1600
        );
      }
    }
  }

  function fitView() {
    if (!state.bodies.length) {
      camera.x = 0;
      camera.y = 0;
      camera.scale = 1;
      updateZoomLabel();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.bodies.forEach((b) => {
      const pad = b.radius + 36;
      minX = Math.min(minX, b.x - pad);
      minY = Math.min(minY, b.y - pad);
      maxX = Math.max(maxX, b.x + pad);
      maxY = Math.max(maxY, b.y + pad);
    });
    const { w, h } = stageSize();
    const spanW = Math.max(260, maxX - minX + 120);
    const spanH = Math.max(220, maxY - minY + 120);
    camera.scale = Math.max(0.22, Math.min(1.6, Math.min(w / spanW, h / spanH)));
    camera.x = (minX + maxX) / 2;
    camera.y = (minY + maxY) / 2;
    followBodyId = null;
    updateZoomLabel();
  }

  function updateZoomLabel() {
    el.zoomLabel.textContent = `${Math.round(camera.scale * 100)}%`;
  }

  function zoomAt(factor, clientX, clientY) {
    const prev = camera.scale;
    const next = Math.max(0.15, Math.min(4.0, prev * factor));
    if (next === prev) return;
    if (clientX != null && clientY != null && !followBodyId) {
      const rect = el.stage.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const before = screenToWorld(sx, sy);
      camera.scale = next;
      const after = screenToWorld(sx, sy);
      camera.x += before.x - after.x;
      camera.y += before.y - after.y;
    } else {
      camera.scale = next;
    }
    updateZoomLabel();
  }

  function bodyTypeIcon(type) {
    switch (type) {
      case 'asteroid': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#94a3b8"><polygon points="8 4 16 3 21 10 17 19 8 20 3 13"/></svg>';
      case 'rocky': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#38bdf8"><circle cx="12" cy="12" r="8"/></svg>';
      case 'gas': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-22 12 12)" stroke="#fde047" stroke-width="1.8"/><circle cx="12" cy="12" r="5.5" fill="#fbbf24"/></svg>';
      case 'star': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#fb923c"><circle cx="12" cy="12" r="6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/></svg>';
      case 'neutron': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5" fill="#a78bfa"/><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(35 12 12)" stroke="#ddd6fe" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-35 12 12)" stroke="#a78bfa" stroke-width="1.6"/></svg>';
      case 'blackhole': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7" fill="#020617" stroke="#f97316" stroke-width="2.4"/><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-18 12 12)" stroke="#fdba74" stroke-width="1.3"/></svg>';
      default: return '';
    }
  }

  function renderBodyTypeBar() {
    const order = ['asteroid', 'rocky', 'gas', 'star', 'neutron', 'blackhole'];
    el.bodyTypeBar.innerHTML = '<span class="text-[11px] font-bold text-slate-400 mr-0.5">Crear:</span>' +
      order.map((key) => {
        const def = PHYSICS.BODY_TYPES[key];
        const active = state.activeType === key;
        return `<button type="button" data-body-type="${key}" class="body-type-btn ${active ? 'is-active' : ''}" title="${escapeHtml(def.name)} (masa base ${def.mass})">
          ${bodyTypeIcon(key)}
          <span>${escapeHtml(def.name)}</span>
        </button>`;
      }).join('');
  }

  function renderPresetMenu() {
    const current = PHYSICS.PRESETS[state.presetId] || PHYSICS.PRESETS.solar_mini;
    el.presetTriggerLabel.textContent = current.name;
    el.presetMenu.innerHTML = Object.values(PHYSICS.PRESETS).map((p) => {
      const active = p.id === state.presetId;
      return `<button type="button" data-pick-preset="${escapeHtml(p.id)}" class="custom-dropdown-item ${active ? 'is-active' : ''}" role="option" aria-selected="${active}">
        <span class="text-xs font-extrabold ${active ? 'text-cyan-200' : 'text-white'}">${escapeHtml(p.name)}</span>
        <span class="text-[10px] text-slate-400">${escapeHtml(p.desc)}</span>
      </button>`;
    }).join('');
  }

  function togglePresetMenu() {
    const open = el.presetDropdown.classList.toggle('is-open');
    el.presetMenu.classList.toggle('hidden', !open);
    el.presetTrigger.setAttribute('aria-expanded', String(open));
  }

  function closePresetMenu() {
    el.presetDropdown.classList.remove('is-open');
    el.presetMenu.classList.add('hidden');
    el.presetTrigger.setAttribute('aria-expanded', 'false');
  }

  function loadPreset(presetId, silent) {
    if (!PHYSICS.PRESETS[presetId]) return;
    if (!silent && state.bodies.length) pushHistory();
    state.presetId = presetId;
    state.bodies = PHYSICS.buildPreset(presetId);
    state.simTime = 0;
    state.mergersCount = 0;
    shockwaves = [];
    sparks = [];
    selectedBodyId = null;
    followBodyId = null;
    renderPresetMenu();
    updateInspector();
    fitView();
    if (!silent) {
      AUDIO.preset();
      saveState(true);
      showToast(`Sistema cargado: ${PHYSICS.PRESETS[presetId].name}`);
    }
  }

  function loadInitialState() {
    let restored = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.G === 'number' && parsed.G >= 0.2 && parsed.G <= 2.5) state.G = parsed.G;
          if (typeof parsed.timeScale === 'number') state.timeScale = parsed.timeScale;
          if (typeof parsed.showTrails === 'boolean') state.showTrails = parsed.showTrails;
          if (typeof parsed.showVectors === 'boolean') state.showVectors = parsed.showVectors;
          if (typeof parsed.showGrid === 'boolean') state.showGrid = parsed.showGrid;
          if (typeof parsed.autoOrbit === 'boolean') state.autoOrbit = parsed.autoOrbit;
          if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
          if (parsed.presetId && PHYSICS.PRESETS[parsed.presetId]) state.presetId = parsed.presetId;
          if (Array.isArray(parsed.bodies) && parsed.bodies.length) {
            state.bodies = parsed.bodies.map((b) => PHYSICS.makeBody(b));
            restored = true;
          }
        }
      }
    } catch (_) {}
    renderPresetMenu();
    if (!restored) {
      loadPreset('solar_mini', true);
    } else {
      fitView();
    }
    updateControlsUI();
    updateHistoryButtons();
  }

  async function syncFromCloud() {
    if (!window.RDEV_CLOUD || typeof window.RDEV_CLOUD.fetchApp !== 'function') return;
    try {
      const resp = await window.RDEV_CLOUD.fetchApp('gravity');
      if (resp && resp.ok && !resp.empty && resp.data && Array.isArray(resp.data.bodies) && resp.data.bodies.length) {
        state.bodies = resp.data.bodies.map((b) => PHYSICS.makeBody(b));
        if (typeof resp.data.G === 'number') state.G = resp.data.G;
        if (resp.data.presetId && PHYSICS.PRESETS[resp.data.presetId]) state.presetId = resp.data.presetId;
        if (typeof resp.data.showTrails === 'boolean') state.showTrails = resp.data.showTrails;
        if (typeof resp.data.showVectors === 'boolean') state.showVectors = resp.data.showVectors;
        if (typeof resp.data.showGrid === 'boolean') state.showGrid = resp.data.showGrid;
        if (typeof resp.data.autoOrbit === 'boolean') state.autoOrbit = resp.data.autoOrbit;
        selectedBodyId = null;
        followBodyId = null;
        renderPresetMenu();
        updateControlsUI();
        fitView();
        saveState(false);
      }
    } catch (_) {}
  }

  function updateControlsUI() {
    el.iconPause.classList.toggle('hidden', state.paused);
    el.iconPlay.classList.toggle('hidden', !state.paused);
    el.playPauseLabel.textContent = state.paused ? 'Reanudar' : 'Pausar';

    el.gravitySlider.value = String(state.G);
    el.gravityVal.textContent = `${state.G.toFixed(1)}×`;

    el.massSlider.value = String(state.massMult);
    el.massVal.textContent = `${state.massMult.toFixed(1)}×`;

    el.speedGroup.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.classList.toggle('is-active', parseFloat(btn.getAttribute('data-speed')) === state.timeScale);
    });

    el.btnAutoOrbit.classList.toggle('is-active', state.autoOrbit);
    el.btnAutoOrbit.setAttribute('aria-pressed', String(state.autoOrbit));
    el.btnTrails.classList.toggle('is-active', state.showTrails);
    el.btnTrails.setAttribute('aria-pressed', String(state.showTrails));
    el.btnVectors.classList.toggle('is-active', state.showVectors);
    el.btnVectors.setAttribute('aria-pressed', String(state.showVectors));
    el.btnGrid.classList.toggle('is-active', state.showGrid);
    el.btnGrid.setAttribute('aria-pressed', String(state.showGrid));

    AUDIO.setEnabled(state.soundEnabled);
    el.btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
    el.soundOnIcon.classList.toggle('hidden', !state.soundEnabled);
    el.soundOffIcon.classList.toggle('hidden', state.soundEnabled);
    el.btnSound.className = state.soundEnabled
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';

    updateInspector();
  }

  function formatMass(m) {
    if (m >= 1000) return `${(m / 1000).toFixed(1)}k`;
    if (m >= 10) return String(Math.round(m));
    return m.toFixed(1);
  }

  function updateInspector() {
    const body = selectedBodyId ? state.bodies.find((b) => b.id === selectedBodyId) : null;
    if (!body) {
      el.inspector.classList.add('hidden');
      return;
    }
    el.inspector.classList.remove('hidden');
    el.inspDot.style.background = body.color;
    el.inspName.textContent = body.name || PHYSICS.BODY_TYPES[body.type].name;
    el.inspSpeed.textContent = `v = ${Math.hypot(body.vx, body.vy).toFixed(1)}`;
    if (document.activeElement !== el.inspMass) {
      el.inspMass.value = String(Math.min(10000, Math.max(0.5, body.mass)));
    }
    el.inspMassVal.textContent = formatMass(body.mass);
    el.btnInspFollow.classList.toggle('is-active', followBodyId === body.id);
    el.btnInspFollow.textContent = followBodyId === body.id ? 'Siguiendo' : 'Seguir';
    el.btnInspPin.classList.toggle('is-active', Boolean(body.pinned));
    el.btnInspPin.textContent = body.pinned ? 'Fijado' : 'Fijar';
  }

  function spawnMergerFx(m) {
    shockwaves.push({
      x: m.x,
      y: m.y,
      r: 6,
      maxR: Math.max(36, m.radius * 3.5),
      alpha: 0.95,
      color: m.color || '#fbbf24',
    });
    const sparkCount = Math.min(20, 8 + Math.floor(Math.log10(m.mass + 1) * 4));
    for (let i = 0; i < sparkCount; i += 1) {
      const ang = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 140;
      sparks.push({
        x: m.x,
        y: m.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.5 + Math.random() * 0.45,
        maxLife: 0.95,
        color: i % 2 === 0 ? '#fde68a' : (m.color || '#38bdf8'),
      });
    }
  }

  function drawScene(targetCtx, width, height, forExport) {
    targetCtx.save();
    // Deep space background
    const bg = targetCtx.createRadialGradient(width * 0.5, height * 0.5, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    bg.addColorStop(0, '#0a1228');
    bg.addColorStop(1, '#04070f');
    targetCtx.fillStyle = bg;
    targetCtx.fillRect(0, 0, width, height);

    // Parallax starfield
    stars.forEach((st) => {
      const sx = ((st.x * width - camera.x * st.p) % width + width) % width;
      const sy = ((st.y * height - camera.y * st.p) % height + height) % height;
      targetCtx.globalAlpha = st.a;
      targetCtx.fillStyle = st.hue;
      targetCtx.beginPath();
      targetCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
      targetCtx.fill();
    });
    targetCtx.globalAlpha = 1;

    // Optional spatial grid
    if (state.showGrid) {
      const stepWorld = camera.scale < 0.4 ? 200 : (camera.scale < 0.8 ? 100 : 50);
      const stepPx = stepWorld * camera.scale;
      const origin = worldToScreen(0, 0);
      const offX = ((origin.x % stepPx) + stepPx) % stepPx;
      const offY = ((origin.y % stepPx) + stepPx) % stepPx;
      targetCtx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      for (let x = offX; x < width; x += stepPx) {
        targetCtx.moveTo(x, 0);
        targetCtx.lineTo(x, height);
      }
      for (let y = offY; y < height; y += stepPx) {
        targetCtx.moveTo(0, y);
        targetCtx.lineTo(width, y);
      }
      targetCtx.stroke();
    }

    // World transform
    targetCtx.translate(width / 2, height / 2);
    targetCtx.scale(camera.scale, camera.scale);
    targetCtx.translate(-camera.x, -camera.y);

    // Luminous fading trails
    if (state.showTrails) {
      state.bodies.forEach((b) => {
        if (!b.trail || b.trail.length < 2) return;
        const len = b.trail.length;
        const def = PHYSICS.BODY_TYPES[b.type] || PHYSICS.BODY_TYPES.rocky;
        targetCtx.lineCap = 'round';
        targetCtx.lineWidth = Math.max(1.2 / camera.scale, Math.min(3.5, b.radius * 0.24));
        for (let i = 1; i < len; i += 1) {
          const t = i / len;
          targetCtx.strokeStyle = b.color === '#020617' ? def.trailColor : b.color;
          targetCtx.globalAlpha = t * 0.52;
          targetCtx.beginPath();
          targetCtx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y);
          targetCtx.lineTo(b.trail[i].x, b.trail[i].y);
          targetCtx.stroke();
        }
        targetCtx.globalAlpha = 1;
      });
    }

    // Shockwaves & merger sparks
    shockwaves.forEach((sw) => {
      targetCtx.globalAlpha = Math.max(0, sw.alpha);
      targetCtx.strokeStyle = sw.color;
      targetCtx.lineWidth = 2.5 / camera.scale;
      targetCtx.beginPath();
      targetCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      targetCtx.stroke();
    });
    sparks.forEach((sp) => {
      targetCtx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      targetCtx.fillStyle = sp.color;
      targetCtx.beginPath();
      targetCtx.arc(sp.x, sp.y, 2.2 / camera.scale, 0, Math.PI * 2);
      targetCtx.fill();
    });
    targetCtx.globalAlpha = 1;

    // Velocity vectors
    if (state.showVectors) {
      state.bodies.forEach((b) => {
        if (b.pinned) return;
        const spd = Math.hypot(b.vx, b.vy);
        if (spd < 1) return;
        const scale = 0.28;
        const ex = b.x + b.vx * scale;
        const ey = b.y + b.vy * scale;
        targetCtx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        targetCtx.lineWidth = 1.6 / camera.scale;
        targetCtx.beginPath();
        targetCtx.moveTo(b.x, b.y);
        targetCtx.lineTo(ex, ey);
        targetCtx.stroke();
      });
    }

    // Celestial bodies
    state.bodies.forEach((b) => {
      const def = PHYSICS.BODY_TYPES[b.type] || PHYSICS.BODY_TYPES.rocky;
      const r = b.radius;

      // Selection ring
      if (!forExport && b.id === selectedBodyId) {
        targetCtx.strokeStyle = '#22d3ee';
        targetCtx.lineWidth = 2 / camera.scale;
        targetCtx.setLineDash([5 / camera.scale, 4 / camera.scale]);
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r + 9 / camera.scale, 0, Math.PI * 2);
        targetCtx.stroke();
        targetCtx.setLineDash([]);
      }

      if (b.type === 'blackhole') {
        const halo = targetCtx.createRadialGradient(b.x, b.y, r * 0.8, b.x, b.y, r * 2.8);
        halo.addColorStop(0, 'rgba(249, 115, 22, 0.92)');
        halo.addColorStop(0.45, 'rgba(251, 146, 60, 0.35)');
        halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
        targetCtx.fillStyle = halo;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r * 2.8, 0, Math.PI * 2);
        targetCtx.fill();

        // Accretion disk
        targetCtx.save();
        targetCtx.translate(b.x, b.y);
        targetCtx.rotate(-0.32);
        targetCtx.strokeStyle = 'rgba(253, 186, 116, 0.85)';
        targetCtx.lineWidth = Math.max(2, r * 0.22);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 2.05, r * 0.52, 0, 0, Math.PI * 2);
        targetCtx.stroke();
        targetCtx.restore();

        // Event horizon
        targetCtx.fillStyle = '#020617';
        targetCtx.strokeStyle = '#fb923c';
        targetCtx.lineWidth = 1.6;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
      } else {
        // Corona / glow
        const glowR = def.emissive ? r * 3.1 : r * 2.1;
        const glow = targetCtx.createRadialGradient(b.x, b.y, r * 0.2, b.x, b.y, glowR);
        glow.addColorStop(0, b.type === 'star' ? '#fef08a' : b.color);
        glow.addColorStop(0.45, def.glow);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        targetCtx.fillStyle = glow;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, glowR, 0, Math.PI * 2);
        targetCtx.fill();

        // Gas giant rings behind/around
        if (b.type === 'gas' || def.rings) {
          targetCtx.save();
          targetCtx.translate(b.x, b.y);
          targetCtx.rotate(-0.35);
          targetCtx.strokeStyle = 'rgba(253, 224, 71, 0.5)';
          targetCtx.lineWidth = Math.max(1.8, r * 0.22);
          targetCtx.beginPath();
          targetCtx.ellipse(0, 0, r * 1.9, r * 0.55, 0, 0, Math.PI * 2);
          targetCtx.stroke();
          targetCtx.restore();
        }

        // Core sphere
        const bodyGrad = targetCtx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, r * 0.1, b.x, b.y, r);
        bodyGrad.addColorStop(0, b.type === 'star' ? '#fef9c3' : '#f8fafc');
        bodyGrad.addColorStop(0.35, b.color);
        bodyGrad.addColorStop(1, b.type === 'star' ? '#ea580c' : '#0f172a');
        targetCtx.fillStyle = bodyGrad;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
        targetCtx.fill();
      }

      // Pin indicator
      if (b.pinned) {
        targetCtx.fillStyle = '#fbbf24';
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y - r - 5 / camera.scale, 2.5 / camera.scale, 0, Math.PI * 2);
        targetCtx.fill();
      }
    });

    // Live slingshot trajectory prediction
    if (!forExport && slingshot) {
      let vx = (slingshot.startWorldX - slingshot.curWorldX) * 2.1;
      let vy = (slingshot.startWorldY - slingshot.curWorldY) * 2.1;
      if (!slingshot.moved && state.autoOrbit) {
        const orb = PHYSICS.computeCircularVelocity(slingshot.startWorldX, slingshot.startWorldY, state.bodies, state.G);
        vx = orb.vx;
        vy = orb.vy;
      }
      const candDef = PHYSICS.BODY_TYPES[slingshot.type];
      const candR = PHYSICS.radiusFromMass(slingshot.mass, slingshot.type);
      const pts = PHYSICS.predictTrajectory({
        x: slingshot.startWorldX,
        y: slingshot.startWorldY,
        vx,
        vy,
        mass: slingshot.mass,
        type: slingshot.type,
        color: candDef.color,
        radius: candR,
      }, state.bodies, state.G, 90, 0.032);

      targetCtx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      targetCtx.lineWidth = 2 / camera.scale;
      targetCtx.setLineDash([6 / camera.scale, 5 / camera.scale]);
      targetCtx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) targetCtx.moveTo(p.x, p.y);
        else targetCtx.lineTo(p.x, p.y);
      });
      targetCtx.stroke();
      targetCtx.setLineDash([]);

      // Drag line
      if (slingshot.moved) {
        targetCtx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        targetCtx.lineWidth = 1.8 / camera.scale;
        targetCtx.beginPath();
        targetCtx.moveTo(slingshot.startWorldX, slingshot.startWorldY);
        targetCtx.lineTo(slingshot.curWorldX, slingshot.curWorldY);
        targetCtx.stroke();
      }

      // Ghost body
      targetCtx.globalAlpha = 0.78;
      targetCtx.fillStyle = candDef.color;
      targetCtx.strokeStyle = '#e0f2fe';
      targetCtx.lineWidth = 1.8 / camera.scale;
      targetCtx.beginPath();
      targetCtx.arc(slingshot.startWorldX, slingshot.startWorldY, candR, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.globalAlpha = 1;
    }

    targetCtx.restore();

    if (forExport) {
      targetCtx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      targetCtx.font = '800 16px Inter, system-ui, sans-serif';
      targetCtx.fillText(`Sandbox de Gravedad · ${PHYSICS.PRESETS[state.presetId]?.name || 'Sistema'} · RDev × Gemini`, 22, 32);
    }
  }

  function stepFrame(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (!state.paused && state.bodies.length) {
      const dt = rawDt * state.timeScale;
      const res = PHYSICS.stepSimulation(state.bodies, dt, state.G, { merge: true });
      state.bodies = res.bodies;
      state.simTime += dt;
      if (res.mergers.length) {
        state.mergersCount += res.mergers.length;
        res.mergers.forEach((m) => {
          spawnMergerFx(m);
          AUDIO.merge(m.mass);
        });
        if (selectedBodyId && !state.bodies.some((b) => b.id === selectedBodyId)) selectedBodyId = null;
        if (followBodyId && !state.bodies.some((b) => b.id === followBodyId)) followBodyId = null;
        updateInspector();
      }
      trailTick += 1;
      if (trailTick % 2 === 0) {
        state.bodies.forEach((b) => {
          b.trail.push({ x: b.x, y: b.y });
          if (b.trail.length > MAX_TRAIL) b.trail.shift();
        });
      }
    }

    // Update FX
    shockwaves = shockwaves.filter((sw) => {
      sw.r += (sw.maxR - sw.r) * 0.14 + 0.6;
      sw.alpha -= rawDt * 1.45;
      return sw.alpha > 0.02;
    });
    sparks = sparks.filter((sp) => {
      sp.x += sp.vx * rawDt;
      sp.y += sp.vy * rawDt;
      sp.vx *= 0.96;
      sp.vy *= 0.96;
      sp.life -= rawDt;
      return sp.life > 0;
    });

    // Follow body camera
    if (followBodyId) {
      const target = state.bodies.find((b) => b.id === followBodyId);
      if (target) {
        camera.x += (target.x - camera.x) * 0.16;
        camera.y += (target.y - camera.y) * 0.16;
      } else {
        followBodyId = null;
      }
    }

    const { w, h } = stageSize();
    drawScene(ctx, w, h, false);

    hudTick += 1;
    if (hudTick % 6 === 0) {
      el.hudStats.textContent = `${state.bodies.length} cuerpos · ${state.mergersCount} fusiones · t = ${state.simTime.toFixed(1)}s`;
      if (selectedBodyId) updateInspector();
    }

    rafId = requestAnimationFrame(stepFrame);
  }

  function exportPNG() {
    const { w, h } = stageSize();
    const scale = 2;
    const cv = document.createElement('canvas');
    cv.width = w * scale;
    cv.height = h * scale;
    const c2 = cv.getContext('2d');
    c2.scale(scale, scale);
    drawScene(c2, w, h, true);
    const a = document.createElement('a');
    a.download = `gravedad-${state.presetId}-rdev.png`;
    a.href = cv.toDataURL('image/png');
    a.click();
    AUDIO.click();
    showToast('Imagen PNG HD descargada.');
  }

  function findBodyAt(wx, wy) {
    for (let i = state.bodies.length - 1; i >= 0; i -= 1) {
      const b = state.bodies[i];
      const hitR = Math.max(b.radius + 6 / camera.scale, 14 / camera.scale);
      if (Math.hypot(wx - b.x, wy - b.y) <= hitR) return b;
    }
    return null;
  }

  function togglePause() {
    state.paused = !state.paused;
    updateControlsUI();
    AUDIO.click();
  }

  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);

    el.btnPlayPause.addEventListener('click', togglePause);
    el.btnUndo.addEventListener('click', undo);
    el.btnRedo.addEventListener('click', redo);
    el.btnReset.addEventListener('click', () => loadPreset(state.presetId, false));
    el.btnFit.addEventListener('click', () => { fitView(); AUDIO.click(); });
    el.btnExportPng.addEventListener('click', exportPNG);
    el.btnClear.addEventListener('click', () => {
      if (state.bodies.length) pushHistory();
      state.bodies = [];
      state.simTime = 0;
      state.mergersCount = 0;
      shockwaves = [];
      sparks = [];
      selectedBodyId = null;
      followBodyId = null;
      updateInspector();
      saveState(true);
      AUDIO.deleteBody();
      showToast('Espacio vacío. Arrastra para lanzar nuevos cuerpos.');
    });
    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      updateControlsUI();
      saveState(false);
      if (state.soundEnabled) AUDIO.click();
    });

    // Preset dropdown
    el.presetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePresetMenu();
    });
    el.presetMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-pick-preset]');
      if (!item) return;
      state.presetId = item.getAttribute('data-pick-preset');
      closePresetMenu();
      loadPreset(state.presetId, false);
    });
    document.addEventListener('click', (e) => {
      if (!el.presetDropdown.contains(e.target)) closePresetMenu();
    });
    el.btnLoadPreset.addEventListener('click', () => loadPreset(state.presetId, false));

    // Speed buttons
    el.speedGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speed]');
      if (!btn) return;
      state.timeScale = parseFloat(btn.getAttribute('data-speed')) || 1;
      updateControlsUI();
      saveState(false);
      AUDIO.click();
    });

    // Sliders
    el.gravitySlider.addEventListener('input', () => {
      state.G = parseFloat(el.gravitySlider.value) || 1;
      el.gravityVal.textContent = `${state.G.toFixed(1)}×`;
      saveState(true);
    });
    el.massSlider.addEventListener('input', () => {
      state.massMult = parseFloat(el.massSlider.value) || 1;
      el.massVal.textContent = `${state.massMult.toFixed(1)}×`;
    });

    // Zoom buttons
    el.btnZoomOut.addEventListener('click', () => { zoomAt(1 / 1.2); AUDIO.click(); });
    el.btnZoomIn.addEventListener('click', () => { zoomAt(1.2); AUDIO.click(); });

    // Body type bar
    el.bodyTypeBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-body-type]');
      if (!btn) return;
      state.activeType = btn.getAttribute('data-body-type');
      renderBodyTypeBar();
      AUDIO.click();
    });

    // Visual toggles
    el.btnAutoOrbit.addEventListener('click', () => { state.autoOrbit = !state.autoOrbit; updateControlsUI(); saveState(false); AUDIO.click(); });
    el.btnTrails.addEventListener('click', () => { state.showTrails = !state.showTrails; updateControlsUI(); saveState(false); AUDIO.click(); });
    el.btnVectors.addEventListener('click', () => { state.showVectors = !state.showVectors; updateControlsUI(); saveState(false); AUDIO.click(); });
    el.btnGrid.addEventListener('click', () => { state.showGrid = !state.showGrid; updateControlsUI(); saveState(false); AUDIO.click(); });

    // Inspector controls
    el.inspector.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.inspMass.addEventListener('input', () => {
      const body = state.bodies.find((b) => b.id === selectedBodyId);
      if (!body) return;
      body.mass = Math.max(0.5, parseFloat(el.inspMass.value) || 1);
      body.radius = PHYSICS.radiusFromMass(body.mass, body.type);
      el.inspMassVal.textContent = formatMass(body.mass);
    });
    el.inspMass.addEventListener('change', () => saveState(true));
    el.btnInspFollow.addEventListener('click', () => {
      if (!selectedBodyId) return;
      followBodyId = followBodyId === selectedBodyId ? null : selectedBodyId;
      updateInspector();
      AUDIO.click();
    });
    el.btnInspPin.addEventListener('click', () => {
      const body = state.bodies.find((b) => b.id === selectedBodyId);
      if (!body) return;
      body.pinned = !body.pinned;
      if (body.pinned) { body.vx = 0; body.vy = 0; }
      updateInspector();
      saveState(true);
      AUDIO.click();
    });
    el.btnInspDelete.addEventListener('click', () => {
      if (!selectedBodyId) return;
      pushHistory();
      state.bodies = state.bodies.filter((b) => b.id !== selectedBodyId);
      if (followBodyId === selectedBodyId) followBodyId = null;
      selectedBodyId = null;
      updateInspector();
      saveState(true);
      AUDIO.deleteBody();
    });

    // Canvas pointer interactions
    el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    el.canvas.addEventListener('pointerdown', (e) => {
      AUDIO.unlock();
      // Right or middle mouse button -> Pan camera
      if (e.button === 2 || e.button === 1) {
        followBodyId = null;
        camera.panning = true;
        camera.pointerId = e.pointerId;
        camera.startX = e.clientX;
        camera.startY = e.clientY;
        camera.origX = camera.x;
        camera.origY = camera.y;
        el.stage.classList.add('is-panning');
        try { el.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      const wPos = clientToWorld(e.clientX, e.clientY);
      const hit = findBodyAt(wPos.x, wPos.y);
      if (hit) {
        selectedBodyId = hit.id;
        updateInspector();
        AUDIO.click();
        return;
      }

      // Start slingshot launch
      const def = PHYSICS.BODY_TYPES[state.activeType] || PHYSICS.BODY_TYPES.rocky;
      slingshot = {
        pointerId: e.pointerId,
        startWorldX: wPos.x,
        startWorldY: wPos.y,
        curWorldX: wPos.x,
        curWorldY: wPos.y,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
        type: def.type,
        mass: def.mass * state.massMult,
      };
      try { el.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    el.canvas.addEventListener('pointermove', (e) => {
      if (camera.panning && e.pointerId === camera.pointerId) {
        camera.x = camera.origX - (e.clientX - camera.startX) / camera.scale;
        camera.y = camera.origY - (e.clientY - camera.startY) / camera.scale;
        return;
      }
      if (slingshot && e.pointerId === slingshot.pointerId) {
        const wPos = clientToWorld(e.clientX, e.clientY);
        slingshot.curWorldX = wPos.x;
        slingshot.curWorldY = wPos.y;
        if (Math.hypot(e.clientX - slingshot.startClientX, e.clientY - slingshot.startClientY) > 8) {
          slingshot.moved = true;
        }
      }
    });

    const endPointer = (e) => {
      if (camera.panning && e.pointerId === camera.pointerId) {
        camera.panning = false;
        camera.pointerId = null;
        el.stage.classList.remove('is-panning');
        return;
      }
      if (slingshot && e.pointerId === slingshot.pointerId) {
        const s = slingshot;
        slingshot = null;
        let vx = (s.startWorldX - s.curWorldX) * 2.1;
        let vy = (s.startWorldY - s.curWorldY) * 2.1;
        if (!s.moved && state.autoOrbit) {
          const orb = PHYSICS.computeCircularVelocity(s.startWorldX, s.startWorldY, state.bodies, state.G);
          vx = orb.vx;
          vy = orb.vy;
        }
        pushHistory();
        const body = PHYSICS.makeBody({
          type: s.type,
          mass: s.mass,
          x: s.startWorldX,
          y: s.startWorldY,
          vx,
          vy,
        });
        state.bodies.push(body);
        selectedBodyId = body.id;
        updateInspector();
        AUDIO.launch(body.mass);
        saveState(true);
      }
    };
    el.canvas.addEventListener('pointerup', endPointer);
    el.canvas.addEventListener('pointercancel', endPointer);

    // Trackpad-friendly wheel: Ctrl+wheel / pinch = Zoom; normal scroll = Pan
    el.stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0045);
        zoomAt(Math.max(0.75, Math.min(1.3, factor)), e.clientX, e.clientY);
      } else {
        followBodyId = null;
        camera.x += e.deltaX / camera.scale;
        camera.y += e.deltaY / camera.scale;
      }
    }, { passive: false });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (el.presetDropdown.classList.contains('is-open')) closePresetMenu();
        else if (slingshot) slingshot = null;
        else if (selectedBodyId) {
          selectedBodyId = null;
          updateInspector();
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePause();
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
      if (!mod && k === 'f') {
        fitView();
        AUDIO.click();
        return;
      }
      if (!mod && k === 'r') {
        loadPreset(state.presetId, false);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBodyId) {
        e.preventDefault();
        pushHistory();
        state.bodies = state.bodies.filter((b) => b.id !== selectedBodyId);
        if (followBodyId === selectedBodyId) followBodyId = null;
        selectedBodyId = null;
        updateInspector();
        saveState(true);
        AUDIO.deleteBody();
      }
    });
  }

  function init() {
    initStarfield();
    resizeCanvas();
    renderBodyTypeBar();
    loadInitialState();
    bindEvents();
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    syncFromCloud();
    rafId = requestAnimationFrame(stepFrame);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
