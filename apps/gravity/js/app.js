/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD v1.0 · APP PRINCIPAL (2D / 3D THREE.JS)
 * - Un solo motor físico N-cuerpos 3D renderizado en 2D Canvas o 3D Three.js
 * - 10 tipos celestes en 3 categorías, cometas con cola, +Cinturón, +Cometas
 * - Herramientas claras: Órbita (1 clic), Lanzar (arrastre), Cámara
 * - Nombres flotantes, inspector editable y Auto-Sync Admin (App_gravity)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_gravity_v1';
  const MAX_HISTORY = 40;
  const MAX_TRAIL = 140;
  const PHYSICS = window.GRAVITY_PHYSICS;
  const AUDIO = window.GRAVITY_AUDIO;

  const BODY_CATEGORIES = [
    { id: 'minor', label: 'Menores', items: ['asteroid', 'comet', 'moon'] },
    { id: 'planets', label: 'Planetas', items: ['rocky', 'habitable', 'gas'] },
    { id: 'stars', label: 'Estrellas', items: ['star', 'red_giant', 'neutron', 'blackhole'] },
  ];

  const state = {
    bodies: [],
    presetId: 'solar_mini',
    viewMode: '3d', // '3d' | '2d'
    tool: 'orbit', // 'orbit' | 'slingshot' | 'camera'
    activeBodyCat: 'planets',
    activeType: 'habitable',
    G: PHYSICS.DEFAULT_G,
    timeScale: 1,
    paused: false,
    showOrbits: true,
    showTrails: true,
    showNames: true,
    showVectors: false,
    showGrid: false,
    massMult: 1,
    soundEnabled: true,
    musicEnabled: true,
    musicVolume: 0.7,
    simTime: 0,
    mergersCount: 0,
  };

  let r3d = { available: false };
  let selectedBodyId = null;
  let followBodyId = null;
  let undoStack = [];
  let redoStack = [];
  let shockwaves = [];
  let sparks = [];
  let stars2d = [];
  let lastFrameTs = 0;
  let trailTick = 0;
  let hudTick = 0;

  const camera2d = {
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

  let cam3dDrag = null; // { pointerId, lastX, lastY, panMode }
  let slingshot = null; // { pointerId, startX, startY, startZ, curX, curY, curZ, startClientX, startClientY, moved, type, mass }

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
    musicWrap: document.getElementById('music-popover-wrap'),
    btnMusic: document.getElementById('btn-music'),
    musicPopover: document.getElementById('music-popover'),
    btnMusicToggle: document.getElementById('btn-music-toggle'),
    musicVolSlider: document.getElementById('music-vol-slider'),
    musicVolVal: document.getElementById('music-vol-val'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    btnView2d: document.getElementById('btn-view-2d'),
    btnView3d: document.getElementById('btn-view-3d'),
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

    toolGroup: document.getElementById('tool-group'),
    btnAddBelt: document.getElementById('btn-add-belt'),
    btnAddComets: document.getElementById('btn-add-comets'),
    btnOrbits: document.getElementById('btn-orbits'),
    btnTrails: document.getElementById('btn-trails'),
    btnNames: document.getElementById('btn-names'),
    btnVectors: document.getElementById('btn-vectors'),
    btnGrid: document.getElementById('btn-grid'),
    visualToggles: document.getElementById('visual-toggles'),
    creationDock: document.getElementById('creation-dock'),

    bodyCatTabs: document.getElementById('body-cat-tabs'),
    bodyTypeBar: document.getElementById('body-type-bar'),
    btnBodyPicker: document.getElementById('btn-body-picker'),
    bodyPickerPopover: document.getElementById('body-picker-popover'),
    pickerIcon: document.getElementById('picker-icon'),
    pickerLabel: document.getElementById('picker-label'),
    massSlider: document.getElementById('mass-slider'),
    massVal: document.getElementById('mass-val'),

    stage: document.getElementById('gravity-stage'),
    canvas2d: document.getElementById('gravity-canvas'),
    canvas3d: document.getElementById('gravity-canvas-3d'),
    overlay: document.getElementById('gravity-overlay'),
    hudStats: document.getElementById('hud-stats'),
    modeHint: document.getElementById('mode-hint'),

    inspector: document.getElementById('body-inspector'),
    inspDot: document.getElementById('insp-dot'),
    inspNameInput: document.getElementById('insp-name-input'),
    inspSpeed: document.getElementById('insp-speed'),
    inspMass: document.getElementById('insp-mass'),
    inspMassVal: document.getElementById('insp-mass-val'),
    btnInspFollow: document.getElementById('btn-insp-follow'),
    btnInspPin: document.getElementById('btn-insp-pin'),
    btnInspDelete: document.getElementById('btn-insp-delete'),
  };

  const ctx2d = el.canvas2d.getContext('2d');
  const ctxOv = el.overlay.getContext('2d');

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
      id: b.id, name: b.name, type: b.type,
      x: b.x, y: b.y, z: b.z || 0,
      vx: b.vx, vy: b.vy, vz: b.vz || 0,
      mass: b.mass, radius: b.radius, color: b.color,
      pinned: Boolean(b.pinned),
      trail: Array.isArray(b.trail) ? b.trail.slice(-40) : [],
    }));
  }

  function serializeBodies(list) {
    return list.map((b) => ({
      id: b.id, name: b.name, type: b.type,
      x: Math.round(b.x * 100) / 100,
      y: Math.round(b.y * 100) / 100,
      z: Math.round((b.z || 0) * 100) / 100,
      vx: Math.round(b.vx * 100) / 100,
      vy: Math.round(b.vy * 100) / 100,
      vz: Math.round((b.vz || 0) * 100) / 100,
      mass: b.mass, radius: b.radius, color: b.color,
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

  function stageSize() {
    return {
      w: el.stage.clientWidth || 960,
      h: el.stage.clientHeight || 540,
    };
  }

  function initStarfield() {
    stars2d = [];
    for (let i = 0; i < 240; i += 1) {
      stars2d.push({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.4 + 0.35,
        a: Math.random() * 0.65 + 0.2,
        p: 0.04 + Math.random() * 0.14,
        hue: i % 11 === 0 ? '#bae6fd' : (i % 17 === 0 ? '#fed7aa' : '#f8fafc'),
      });
    }
  }

  function resizeAll() {
    const { w, h } = stageSize();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.canvas2d.width = w * dpr;
    el.canvas2d.height = h * dpr;
    el.canvas2d.style.width = `${w}px`;
    el.canvas2d.style.height = `${h}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    el.overlay.width = w * dpr;
    el.overlay.height = h * dpr;
    el.overlay.style.width = `${w}px`;
    el.overlay.style.height = `${h}px`;
    ctxOv.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (r3d.available) r3d.resize(w, h);
  }

  function worldToScreen2d(wx, wy) {
    const { w, h } = stageSize();
    return {
      x: (wx - camera2d.x) * camera2d.scale + w / 2,
      y: (wy - camera2d.y) * camera2d.scale + h / 2,
    };
  }

  function clientToWorld(clientX, clientY) {
    if (state.viewMode === '3d' && r3d.available) {
      return r3d.screenToPlane(clientX, clientY);
    }
    const rect = el.stage.getBoundingClientRect();
    const { w, h } = stageSize();
    return {
      x: (clientX - rect.left - w / 2) / camera2d.scale + camera2d.x,
      y: (clientY - rect.top - h / 2) / camera2d.scale + camera2d.y,
      z: 0,
    };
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
    el.btnUndo.disabled = undoStack.length === 0;
    el.btnRedo.disabled = redoStack.length === 0;
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push({ bodies: cloneBodies(state.bodies), simTime: state.simTime, mergersCount: state.mergersCount });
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
    undoStack.push({ bodies: cloneBodies(state.bodies), simTime: state.simTime, mergersCount: state.mergersCount });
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
      viewMode: state.viewMode,
      G: state.G,
      timeScale: state.timeScale,
      showOrbits: state.showOrbits,
      showTrails: state.showTrails,
      showNames: state.showNames,
      showVectors: state.showVectors,
      showGrid: state.showGrid,
      soundEnabled: state.soundEnabled,
      musicEnabled: state.musicEnabled,
      musicVolume: state.musicVolume,
      bodies: serializeBodies(state.bodies),
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)); } catch (_) {}
    if (syncCloud && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin()) {
      if (typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
        window.RDEV_CLOUD.scheduleAutoSave('gravity', () => ({
          presetId: state.presetId,
          viewMode: state.viewMode,
          G: state.G,
          showOrbits: state.showOrbits,
          showTrails: state.showTrails,
          showNames: state.showNames,
          showVectors: state.showVectors,
          showGrid: state.showGrid,
          soundEnabled: state.soundEnabled,
          musicEnabled: state.musicEnabled,
          musicVolume: state.musicVolume,
          bodies: serializeBodies(state.bodies),
        }), null, 1600);
      }
    }
  }

  function fitView() {
    followBodyId = null;
    if (state.viewMode === '3d' && r3d.available) {
      r3d.fitBodies(state.bodies);
      updateZoomLabel();
      return;
    }
    if (!state.bodies.length) {
      camera2d.x = 0; camera2d.y = 0; camera2d.scale = 1;
      updateZoomLabel();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.bodies.forEach((b) => {
      const pad = b.radius + 36;
      minX = Math.min(minX, b.x - pad); minY = Math.min(minY, b.y - pad);
      maxX = Math.max(maxX, b.x + pad); maxY = Math.max(maxY, b.y + pad);
    });
    const { w, h } = stageSize();
    const spanW = Math.max(260, maxX - minX + 120);
    const spanH = Math.max(220, maxY - minY + 120);
    camera2d.scale = Math.max(0.22, Math.min(1.6, Math.min(w / spanW, h / spanH)));
    camera2d.x = (minX + maxX) / 2;
    camera2d.y = (minY + maxY) / 2;
    updateZoomLabel();
  }

  function updateZoomLabel() {
    if (state.viewMode === '3d' && r3d.available) {
      el.zoomLabel.textContent = `${r3d.getZoomPercent()}%`;
    } else {
      el.zoomLabel.textContent = `${Math.round(camera2d.scale * 100)}%`;
    }
  }

  function zoomAt(factor, clientX, clientY) {
    if (state.viewMode === '3d' && r3d.available) {
      r3d.zoomBy(1 / factor);
      updateZoomLabel();
      return;
    }
    const prev = camera2d.scale;
    const next = Math.max(0.15, Math.min(4.0, prev * factor));
    if (next === prev) return;
    if (clientX != null && clientY != null && !followBodyId) {
      const before = clientToWorld(clientX, clientY);
      camera2d.scale = next;
      const after = clientToWorld(clientX, clientY);
      camera2d.x += before.x - after.x;
      camera2d.y += before.y - after.y;
    } else {
      camera2d.scale = next;
    }
    updateZoomLabel();
  }

  function setViewMode(mode) {
    if (mode === '3d' && !r3d.available) {
      showToast('WebGL / Three.js no disponible en este navegador. Usando vista 2D.');
      state.viewMode = '2d';
    } else {
      state.viewMode = mode === '3d' ? '3d' : '2d';
    }
    const is3d = state.viewMode === '3d';
    el.canvas2d.classList.toggle('hidden', is3d);
    el.canvas3d.classList.toggle('hidden', !is3d);
    el.btnView2d.classList.toggle('is-active', !is3d);
    el.btnView3d.classList.toggle('is-active', is3d);
    fitView();
    updateModeHint();
    saveState(false);
    AUDIO.click();
  }

  function updateModeHint() {
    const is3d = state.viewMode === '3d';
    let text = '';
    if (state.tool === 'camera') {
      text = is3d
        ? 'Arrastra para rotar en 3D · Rueda o clic derecho: Desplazar · Ctrl+Rueda: Zoom'
        : 'Arrastra para mover la cámara · Ctrl+Rueda: Zoom · Espacio: Pausa';
    } else if (state.tool === 'slingshot') {
      text = 'Arrastra y suelta para lanzar con velocidad y trayectoria · Clic en cuerpo: Inspector';
    } else {
      text = is3d
        ? '1 clic coloca en órbita circular · Clic derecho: Rotar 3D · Ctrl+Rueda: Zoom'
        : '1 clic coloca en órbita circular · Clic derecho: Mover cámara · Ctrl+Rueda: Zoom';
    }
    el.modeHint.textContent = text;
    el.stage.classList.toggle('is-camera-tool', state.tool === 'camera');
  }

  function bodyTypeIcon(type) {
    switch (type) {
      case 'asteroid': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#94a3b8"><polygon points="8 4 16 3 21 10 17 19 8 20 3 13"/></svg>';
      case 'comet': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><path d="M4 20 15 9" stroke="#7dd3fc" stroke-width="2.4" stroke-linecap="round"/><circle cx="17" cy="7" r="4" fill="#bae6fd"/></svg>';
      case 'moon': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#cbd5e1"><path d="M18 14.5A7.5 7.5 0 0 1 9.5 6a7.5 7.5 0 1 0 8.5 8.5Z"/></svg>';
      case 'rocky': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#38bdf8"><circle cx="12" cy="12" r="8"/></svg>';
      case 'habitable': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" fill="#0ea5e9" stroke="#34d399" stroke-width="2"/><path d="M8 10c2-1 4 0 4 2s2 3 4 1" stroke="#34d399" stroke-width="2.2" stroke-linecap="round"/></svg>';
      case 'gas': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-22 12 12)" stroke="#fde047" stroke-width="1.8"/><circle cx="12" cy="12" r="5.5" fill="#fbbf24"/></svg>';
      case 'star': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#fb923c"><circle cx="12" cy="12" r="6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="#fde047" stroke-width="1.9" stroke-linecap="round"/></svg>';
      case 'red_giant': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="#f43f5e"><circle cx="12" cy="12" r="9"/><circle cx="10" cy="10" r="3" fill="#fda4af" fill-opacity="0.5"/></svg>';
      case 'neutron': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4.8" fill="#a78bfa"/><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(35 12 12)" stroke="#ddd6fe" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-35 12 12)" stroke="#a78bfa" stroke-width="1.6"/></svg>';
      case 'blackhole': return '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7" fill="#020617" stroke="#f97316" stroke-width="2.4"/><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-18 12 12)" stroke="#fdba74" stroke-width="1.3"/></svg>';
      default: return '';
    }
  }

  function renderBodyPalette() {
    el.bodyCatTabs.innerHTML = BODY_CATEGORIES.map((c) => {
      const active = c.id === state.activeBodyCat;
      return `<button type="button" role="tab" aria-selected="${active}" data-body-cat="${c.id}" class="body-cat-tab ${active ? 'is-active' : ''}">${escapeHtml(c.label)} <span class="opacity-60 text-[10px]">${c.items.length}</span></button>`;
    }).join('');

    const cat = BODY_CATEGORIES.find((c) => c.id === state.activeBodyCat) || BODY_CATEGORIES[1];
    el.bodyTypeBar.innerHTML = cat.items.map((key) => {
      const def = PHYSICS.BODY_TYPES[key];
      const active = state.activeType === key;
      return `<button type="button" data-body-type="${key}" class="body-type-btn ${active ? 'is-active' : ''}" title="${escapeHtml(def.name)} (masa base ${def.mass})">
        ${bodyTypeIcon(key)}
        <span>${escapeHtml(def.name)}</span>
      </button>`;
    }).join('');

    if (el.pickerIcon && el.pickerLabel) {
      const activeDef = PHYSICS.BODY_TYPES[state.activeType] || PHYSICS.BODY_TYPES.habitable;
      el.pickerIcon.innerHTML = bodyTypeIcon(activeDef.type);
      el.pickerLabel.textContent = activeDef.name;
    }
  }

  function closeBodyPicker() {
    if (el.bodyPickerPopover) el.bodyPickerPopover.classList.add('hidden');
    if (el.btnBodyPicker) el.btnBodyPicker.setAttribute('aria-expanded', 'false');
  }

  function toggleBodyPicker() {
    if (!el.bodyPickerPopover) return;
    const isHidden = el.bodyPickerPopover.classList.toggle('hidden');
    if (el.btnBodyPicker) el.btnBodyPicker.setAttribute('aria-expanded', String(!isHidden));
    if (!isHidden) {
      // Hide inspector temporarily so popover never overlaps it
      el.inspector.classList.add('hidden');
    } else {
      updateInspector();
    }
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
          if (parsed.viewMode === '2d' || parsed.viewMode === '3d') state.viewMode = parsed.viewMode;
          if (typeof parsed.G === 'number' && parsed.G >= 0.2 && parsed.G <= 2.5) state.G = parsed.G;
          if (typeof parsed.timeScale === 'number') state.timeScale = parsed.timeScale;
          if (typeof parsed.showOrbits === 'boolean') state.showOrbits = parsed.showOrbits;
          if (typeof parsed.showTrails === 'boolean') state.showTrails = parsed.showTrails;
          if (typeof parsed.showNames === 'boolean') state.showNames = parsed.showNames;
          if (typeof parsed.showVectors === 'boolean') state.showVectors = parsed.showVectors;
          if (typeof parsed.showGrid === 'boolean') state.showGrid = parsed.showGrid;
          if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
          if (typeof parsed.musicEnabled === 'boolean') state.musicEnabled = parsed.musicEnabled;
          if (typeof parsed.musicVolume === 'number' && parsed.musicVolume >= 0 && parsed.musicVolume <= 1) state.musicVolume = parsed.musicVolume;
          if (parsed.presetId && PHYSICS.PRESETS[parsed.presetId]) state.presetId = parsed.presetId;
          if (Array.isArray(parsed.bodies) && parsed.bodies.length) {
            state.bodies = parsed.bodies.map((b) => PHYSICS.makeBody(b));
            restored = true;
          }
        }
      }
    } catch (_) {}
    if (!r3d.available) state.viewMode = '2d';
    renderPresetMenu();
    if (!restored) loadPreset('solar_mini', true);
    updateControlsUI();
    setViewMode(state.viewMode);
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
        if (resp.data.viewMode === '2d' || (resp.data.viewMode === '3d' && r3d.available)) state.viewMode = resp.data.viewMode;
        if (typeof resp.data.showTrails === 'boolean') state.showTrails = resp.data.showTrails;
        if (typeof resp.data.showNames === 'boolean') state.showNames = resp.data.showNames;
        if (typeof resp.data.showVectors === 'boolean') state.showVectors = resp.data.showVectors;
        if (typeof resp.data.showGrid === 'boolean') state.showGrid = resp.data.showGrid;
        selectedBodyId = null;
        followBodyId = null;
        renderPresetMenu();
        updateControlsUI();
        setViewMode(state.viewMode);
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
    el.toolGroup.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-tool') === state.tool);
    });

    if (el.btnOrbits) {
      el.btnOrbits.classList.toggle('is-active', state.showOrbits);
      el.btnOrbits.setAttribute('aria-pressed', String(state.showOrbits));
    }
    el.btnTrails.classList.toggle('is-active', state.showTrails);
    el.btnTrails.setAttribute('aria-pressed', String(state.showTrails));
    el.btnNames.classList.toggle('is-active', state.showNames);
    el.btnNames.setAttribute('aria-pressed', String(state.showNames));
    el.btnVectors.classList.toggle('is-active', state.showVectors);
    el.btnVectors.setAttribute('aria-pressed', String(state.showVectors));
    el.btnGrid.classList.toggle('is-active', state.showGrid);
    el.btnGrid.setAttribute('aria-pressed', String(state.showGrid));

    AUDIO.setEnabled(state.soundEnabled);
    if (typeof AUDIO.setAmbient === 'function') AUDIO.setAmbient(state.musicEnabled);
    if (typeof AUDIO.setAmbientVolume === 'function') AUDIO.setAmbientVolume(state.musicVolume);
    if (el.btnMusic) {
      el.btnMusic.setAttribute('aria-pressed', String(state.musicEnabled));
      el.btnMusic.className = (state.musicEnabled && state.soundEnabled)
        ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 transition active:scale-95 shrink-0'
        : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';
    }
    if (el.btnMusicToggle) {
      el.btnMusicToggle.textContent = state.musicEnabled ? 'Activa' : 'Pausada';
      el.btnMusicToggle.className = state.musicEnabled
        ? 'px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-[10px] font-bold text-cyan-200 transition'
        : 'px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-400 transition';
    }
    if (el.musicVolSlider && document.activeElement !== el.musicVolSlider) {
      el.musicVolSlider.value = String(Math.round(state.musicVolume * 100));
    }
    if (el.musicVolVal) {
      el.musicVolVal.textContent = `${Math.round(state.musicVolume * 100)}%`;
    }
    el.btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
    el.soundOnIcon.classList.toggle('hidden', !state.soundEnabled);
    el.soundOffIcon.classList.toggle('hidden', state.soundEnabled);
    el.btnSound.className = state.soundEnabled
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';

    updateModeHint();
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
    if (document.activeElement !== el.inspNameInput) {
      el.inspNameInput.value = body.name || PHYSICS.BODY_TYPES[body.type].name;
    }
    el.inspSpeed.textContent = `v = ${Math.hypot(body.vx, body.vy, body.vz || 0).toFixed(1)}`;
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
    shockwaves.push({ x: m.x, y: m.y, z: m.z || 0, r: 6, maxR: Math.max(36, m.radius * 3.5), alpha: 0.95, color: m.color || '#fbbf24' });
    const count = Math.min(18, 8 + Math.floor(Math.log10(m.mass + 1) * 4));
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 140;
      sparks.push({ x: m.x, y: m.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color: i % 2 === 0 ? '#fde68a' : (m.color || '#38bdf8') });
    }
  }

  function computeLaunchVelocity(s) {
    let vx = (s.startX - s.curX) * 2.1;
    let vy = (s.startY - s.curY) * 2.1;
    let vz = (s.startZ - s.curZ) * 2.1;
    if (!s.moved && state.tool === 'orbit') {
      const orb = PHYSICS.computeCircularVelocity(s.startX, s.startY, s.startZ, state.bodies, state.G);
      vx = orb.vx; vy = orb.vy; vz = orb.vz;
    }
    return { vx, vy, vz };
  }

  function drawOverlayLabels(targetCtx, width, height, items) {
    if (!state.showNames) return;
    targetCtx.font = '700 10.5px Inter, system-ui, sans-serif';
    targetCtx.textAlign = 'center';
    items.forEach((it) => {
      if (!it.name) return;
      if (it.x < -30 || it.x > width + 30 || it.y < -20 || it.y > height + 20) return;
      const ly = it.y - it.radius - 7;
      targetCtx.fillStyle = 'rgba(4, 7, 15, 0.72)';
      const tw = targetCtx.measureText(it.name).width;
      targetCtx.beginPath();
      targetCtx.roundRect(it.x - tw / 2 - 4, ly - 10, tw + 8, 13, 4);
      targetCtx.fill();
      targetCtx.fillStyle = it.id === selectedBodyId ? '#67e8f9' : '#e2e8f0';
      targetCtx.fillText(it.name, it.x, ly);
    });
  }

  function drawScene2d(targetCtx, width, height, forExport) {
    targetCtx.save();
    const bg = targetCtx.createRadialGradient(width * 0.5, height * 0.5, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    bg.addColorStop(0, '#0a1228');
    bg.addColorStop(1, '#04070f');
    targetCtx.fillStyle = bg;
    targetCtx.fillRect(0, 0, width, height);

    stars2d.forEach((st) => {
      const sx = ((st.x * width - camera2d.x * st.p) % width + width) % width;
      const sy = ((st.y * height - camera2d.y * st.p) % height + height) % height;
      targetCtx.globalAlpha = st.a;
      targetCtx.fillStyle = st.hue;
      targetCtx.beginPath();
      targetCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
      targetCtx.fill();
    });
    targetCtx.globalAlpha = 1;

    if (state.showGrid) {
      const stepWorld = camera2d.scale < 0.35 ? 180 : (camera2d.scale < 0.75 ? 110 : 70);
      const subStep = stepWorld / 3;
      const halfW = (width / 2) / camera2d.scale;
      const halfH = (height / 2) / camera2d.scale;
      const minX = Math.floor((camera2d.x - halfW) / stepWorld - 1) * stepWorld;
      const maxX = Math.ceil((camera2d.x + halfW) / stepWorld + 1) * stepWorld;
      const minY = Math.floor((camera2d.y - halfH) / stepWorld - 1) * stepWorld;
      const maxY = Math.ceil((camera2d.y + halfH) / stepWorld + 1) * stepWorld;

      const warp2d = (wx, wy) => {
        let ox = 0, oy = 0;
        for (let i = 0; i < state.bodies.length; i += 1) {
          const b = state.bodies[i];
          if (b.mass < 5) continue;
          const dx = b.x - wx;
          const dy = b.y - wy;
          const d = Math.hypot(dx, dy) + 48;
          const pull = Math.min(28, (b.mass * 0.42 * state.G) / (d * d) * 65);
          ox += (dx / d) * pull;
          oy += (dy / d) * pull;
        }
        return worldToScreen2d(wx + ox, wy + oy);
      };

      targetCtx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      for (let x = minX; x <= maxX; x += stepWorld) {
        let first = true;
        for (let y = minY; y <= maxY; y += subStep) {
          const p = warp2d(x, y);
          if (first) { targetCtx.moveTo(p.x, p.y); first = false; }
          else targetCtx.lineTo(p.x, p.y);
        }
      }
      for (let y = minY; y <= maxY; y += stepWorld) {
        let first = true;
        for (let x = minX; x <= maxX; x += subStep) {
          const p = warp2d(x, y);
          if (first) { targetCtx.moveTo(p.x, p.y); first = false; }
          else targetCtx.lineTo(p.x, p.y);
        }
      }
      targetCtx.stroke();
    }

    targetCtx.translate(width / 2, height / 2);
    targetCtx.scale(camera2d.scale, camera2d.scale);
    targetCtx.translate(-camera2d.x, -camera2d.y);

    // Keplerian orbit lines in 2D
    if (state.showOrbits && typeof PHYSICS.computeKeplerOrbitPoints === 'function') {
      state.bodies.forEach((b) => {
        const pts = PHYSICS.computeKeplerOrbitPoints(b, state.bodies, state.G, 72);
        if (!pts || pts.length < 3) return;
        const def = PHYSICS.BODY_TYPES[b.type] || PHYSICS.BODY_TYPES.rocky;
        targetCtx.strokeStyle = b.color === '#020617' ? def.trailColor : b.color;
        targetCtx.globalAlpha = 0.28;
        targetCtx.lineWidth = Math.max(1 / camera2d.scale, 1.1 / camera2d.scale);
        targetCtx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? targetCtx.moveTo(p.x, p.y) : targetCtx.lineTo(p.x, p.y)));
        targetCtx.stroke();
      });
      targetCtx.globalAlpha = 1;
    }

    // Trails
    if (state.showTrails) {
      state.bodies.forEach((b) => {
        if (!b.trail || b.trail.length < 2) return;
        const len = b.trail.length;
        const def = PHYSICS.BODY_TYPES[b.type] || PHYSICS.BODY_TYPES.rocky;
        targetCtx.lineCap = 'round';
        targetCtx.lineWidth = Math.max(1.2 / camera2d.scale, Math.min(3.5, b.radius * 0.24));
        for (let i = 1; i < len; i += 1) {
          targetCtx.strokeStyle = b.color === '#020617' ? def.trailColor : b.color;
          targetCtx.globalAlpha = (i / len) * 0.5;
          targetCtx.beginPath();
          targetCtx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y);
          targetCtx.lineTo(b.trail[i].x, b.trail[i].y);
          targetCtx.stroke();
        }
        targetCtx.globalAlpha = 1;
      });
    }

    // FX
    shockwaves.forEach((sw) => {
      targetCtx.globalAlpha = Math.max(0, sw.alpha);
      targetCtx.strokeStyle = sw.color;
      targetCtx.lineWidth = 2.5 / camera2d.scale;
      targetCtx.beginPath();
      targetCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      targetCtx.stroke();
    });
    sparks.forEach((sp) => {
      targetCtx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      targetCtx.fillStyle = sp.color;
      targetCtx.beginPath();
      targetCtx.arc(sp.x, sp.y, 2.2 / camera2d.scale, 0, Math.PI * 2);
      targetCtx.fill();
    });
    targetCtx.globalAlpha = 1;

    // Velocity vectors
    if (state.showVectors) {
      state.bodies.forEach((b) => {
        if (b.pinned) return;
        targetCtx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        targetCtx.lineWidth = 1.6 / camera2d.scale;
        targetCtx.beginPath();
        targetCtx.moveTo(b.x, b.y);
        targetCtx.lineTo(b.x + b.vx * 0.28, b.y + b.vy * 0.28);
        targetCtx.stroke();
      });
    }

    // Bodies
    state.bodies.forEach((b) => {
      const def = PHYSICS.BODY_TYPES[b.type] || PHYSICS.BODY_TYPES.rocky;
      const r = b.radius;

      // Comet dual tails (ion + dust) pointing away from nearest star
      if (b.type === 'comet') {
        const star = PHYSICS.findNearestStar(b, state.bodies);
        if (star) {
          const dx = b.x - star.x;
          const dy = b.y - star.y;
          const d = Math.hypot(dx, dy) || 1;
          const ux = dx / d;
          const uy = dy / d;
          const len = Math.max(26, Math.min(95, 2900 / (d + 50)));
          const dustGrad = targetCtx.createLinearGradient(b.x, b.y, b.x + ux * len * 0.72 - uy * 6, b.y + uy * len * 0.72 + ux * 6);
          dustGrad.addColorStop(0, 'rgba(253, 230, 138, 0.42)');
          dustGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
          targetCtx.strokeStyle = dustGrad;
          targetCtx.lineWidth = Math.max(3.6, r * 1.9);
          targetCtx.lineCap = 'round';
          targetCtx.beginPath();
          targetCtx.moveTo(b.x, b.y);
          targetCtx.lineTo(b.x + ux * len * 0.72 - uy * 6, b.y + uy * len * 0.72 + ux * 6);
          targetCtx.stroke();

          const ionGrad = targetCtx.createLinearGradient(b.x, b.y, b.x + ux * len, b.y + uy * len);
          ionGrad.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
          ionGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          targetCtx.strokeStyle = ionGrad;
          targetCtx.lineWidth = Math.max(2.0, r * 0.95);
          targetCtx.beginPath();
          targetCtx.moveTo(b.x, b.y);
          targetCtx.lineTo(b.x + ux * len, b.y + uy * len);
          targetCtx.stroke();
        }
      }

      if (!forExport && b.id === selectedBodyId) {
        targetCtx.strokeStyle = '#22d3ee';
        targetCtx.lineWidth = 2 / camera2d.scale;
        targetCtx.setLineDash([5 / camera2d.scale, 4 / camera2d.scale]);
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r + 9 / camera2d.scale, 0, Math.PI * 2);
        targetCtx.stroke();
        targetCtx.setLineDash([]);
      }

      const spinSec = performance.now() * 0.001;
      if (b.type === 'blackhole') {
        // Warped gravitational-lensing halo (Gargantua)
        const halo = targetCtx.createRadialGradient(b.x, b.y, r * 0.85, b.x, b.y, r * 3.1);
        halo.addColorStop(0, 'rgba(255, 240, 210, 0.96)');
        halo.addColorStop(0.28, 'rgba(251, 146, 60, 0.65)');
        halo.addColorStop(0.6, 'rgba(194, 65, 12, 0.22)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        targetCtx.fillStyle = halo;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r * 3.1, 0, Math.PI * 2);
        targetCtx.fill();

        // Back half of tilted accretion disk
        targetCtx.save();
        targetCtx.translate(b.x, b.y);
        targetCtx.rotate(-0.28);
        targetCtx.strokeStyle = 'rgba(234, 88, 12, 0.72)';
        targetCtx.lineWidth = Math.max(3, r * 0.45);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 2.55, r * 0.62, 0, Math.PI, Math.PI * 2);
        targetCtx.stroke();
        targetCtx.restore();

        // Pure black event horizon + photon ring
        targetCtx.fillStyle = '#000000';
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.strokeStyle = '#ffedd5';
        targetCtx.lineWidth = Math.max(1.8, r * 0.12);
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r * 1.04, 0, Math.PI * 2);
        targetCtx.stroke();

        // Front half of accretion disk crossing across the black shadow
        targetCtx.save();
        targetCtx.translate(b.x, b.y);
        targetCtx.rotate(-0.28);
        targetCtx.strokeStyle = 'rgba(253, 186, 116, 0.92)';
        targetCtx.lineWidth = Math.max(2.4, r * 0.34);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 2.55, r * 0.62, 0, 0, Math.PI);
        targetCtx.stroke();
        targetCtx.strokeStyle = 'rgba(255, 250, 225, 0.9)';
        targetCtx.lineWidth = Math.max(1.2, r * 0.12);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 1.9, r * 0.44, 0, 0, Math.PI);
        targetCtx.stroke();
        targetCtx.restore();
      } else if (b.type === 'neutron') {
        const glow = targetCtx.createRadialGradient(b.x, b.y, r * 0.1, b.x, b.y, r * 3.4);
        glow.addColorStop(0, '#f5f3ff');
        glow.addColorStop(0.35, 'rgba(167, 139, 250, 0.85)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        targetCtx.fillStyle = glow;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r * 3.4, 0, Math.PI * 2);
        targetCtx.fill();

        // Rotating pulsar relativistic beams
        targetCtx.save();
        targetCtx.translate(b.x, b.y);
        targetCtx.rotate(spinSec * 3.6);
        const beamGrad = targetCtx.createLinearGradient(-r * 4.2, 0, r * 4.2, 0);
        beamGrad.addColorStop(0, 'rgba(125, 211, 252, 0)');
        beamGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.72)');
        beamGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
        targetCtx.strokeStyle = beamGrad;
        targetCtx.lineWidth = Math.max(2, r * 0.36);
        targetCtx.beginPath();
        targetCtx.moveTo(-r * 4.2, 0);
        targetCtx.lineTo(r * 4.2, 0);
        targetCtx.stroke();
        targetCtx.restore();

        targetCtx.fillStyle = '#f5f3ff';
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
        targetCtx.fill();
      } else if (b.type === 'gas' || def.rings) {
        // Back ring arc
        targetCtx.save();
        targetCtx.translate(b.x, b.y);
        targetCtx.rotate(-0.35);
        targetCtx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
        targetCtx.lineWidth = Math.max(2.2, r * 0.28);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 2.05, r * 0.56, 0, Math.PI, Math.PI * 2);
        targetCtx.stroke();
        targetCtx.restore();

        // Banded gas giant sphere
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
        targetCtx.clip();
        const bandG = targetCtx.createLinearGradient(b.x, b.y - r, b.x, b.y + r);
        bandG.addColorStop(0, '#92400e');
        bandG.addColorStop(0.22, '#fcd34d');
        bandG.addColorStop(0.4, '#d97706');
        bandG.addColorStop(0.62, '#fde68a');
        bandG.addColorStop(0.8, '#b45309');
        bandG.addColorStop(1, '#451a03');
        targetCtx.fillStyle = bandG;
        targetCtx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
        targetCtx.restore();

        // Front ring arc with Cassini gap feel
        targetCtx.save();
        targetCtx.translate(b.x, b.y);
        targetCtx.rotate(-0.35);
        targetCtx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
        targetCtx.lineWidth = Math.max(1.8, r * 0.2);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 2.05, r * 0.56, 0, 0, Math.PI);
        targetCtx.stroke();
        targetCtx.strokeStyle = 'rgba(217, 179, 120, 0.5)';
        targetCtx.lineWidth = Math.max(1, r * 0.09);
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 1.56, r * 0.42, 0, 0, Math.PI);
        targetCtx.stroke();
        targetCtx.restore();
      } else if (b.type === 'habitable') {
        // Atmospheric blue rim
        const atmo = targetCtx.createRadialGradient(b.x, b.y, r * 0.82, b.x, b.y, r * 1.55);
        atmo.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
        atmo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        targetCtx.fillStyle = atmo;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r * 1.55, 0, Math.PI * 2);
        targetCtx.fill();

        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
        targetCtx.clip();
        targetCtx.fillStyle = '#0369a1';
        targetCtx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
        targetCtx.fillStyle = '#22c55e';
        targetCtx.beginPath();
        targetCtx.ellipse(b.x - r * 0.25, b.y - r * 0.12, r * 0.45, r * 0.3, -0.3, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.ellipse(b.x + r * 0.32, b.y + r * 0.2, r * 0.35, r * 0.22, 0.4, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.fillStyle = 'rgba(255,255,255,0.45)';
        targetCtx.fillRect(b.x - r, b.y - r, r * 2, r * 0.22);
        targetCtx.restore();
      } else {
        const glowR = def.emissive ? r * 3.3 : r * 1.9;
        const glow = targetCtx.createRadialGradient(b.x, b.y, r * 0.18, b.x, b.y, glowR);
        glow.addColorStop(0, b.type === 'star' ? '#fef9c3' : b.color);
        glow.addColorStop(0.45, def.glow);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        targetCtx.fillStyle = glow;
        targetCtx.beginPath();
        targetCtx.arc(b.x, b.y, glowR, 0, Math.PI * 2);
        targetCtx.fill();

        const grad = targetCtx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, r * 0.08, b.x, b.y, r);
        grad.addColorStop(0, b.type === 'star' ? '#fef9c3' : (b.type === 'red_giant' ? '#fecdd3' : '#f8fafc'));
        grad.addColorStop(0.38, b.color);
        grad.addColorStop(1, b.type === 'star' ? '#c2410c' : (b.type === 'red_giant' ? '#881337' : '#0f172a'));
        targetCtx.fillStyle = grad;
        if (b.type === 'asteroid') {
          targetCtx.beginPath();
          for (let k = 0; k < 6; k += 1) {
            const ang = (k / 6) * Math.PI * 2 + 0.3;
            const rad = r * (k % 2 === 0 ? 1.05 : 0.78);
            const px = b.x + Math.cos(ang) * rad;
            const py = b.y + Math.sin(ang) * rad;
            if (k === 0) targetCtx.moveTo(px, py);
            else targetCtx.lineTo(px, py);
          }
          targetCtx.closePath();
          targetCtx.fill();
        } else {
          targetCtx.beginPath();
          targetCtx.arc(b.x, b.y, r, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }
    });

    // Live slingshot preview in 2D
    if (!forExport && slingshot) {
      const { vx, vy, vz } = computeLaunchVelocity(slingshot);
      const def = PHYSICS.BODY_TYPES[slingshot.type];
      const cr = PHYSICS.radiusFromMass(slingshot.mass, slingshot.type);
      const pts = PHYSICS.predictTrajectory({
        x: slingshot.startX, y: slingshot.startY, z: slingshot.startZ,
        vx, vy, vz, mass: slingshot.mass, type: slingshot.type, color: def.color, radius: cr,
      }, state.bodies, state.G, 90, 0.032);
      targetCtx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      targetCtx.lineWidth = 2 / camera2d.scale;
      targetCtx.setLineDash([6 / camera2d.scale, 5 / camera2d.scale]);
      targetCtx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? targetCtx.moveTo(p.x, p.y) : targetCtx.lineTo(p.x, p.y)));
      targetCtx.stroke();
      targetCtx.setLineDash([]);

      if (slingshot.moved) {
        targetCtx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        targetCtx.lineWidth = 1.8 / camera2d.scale;
        targetCtx.beginPath();
        targetCtx.moveTo(slingshot.startX, slingshot.startY);
        targetCtx.lineTo(slingshot.curX, slingshot.curY);
        targetCtx.stroke();
      }
      targetCtx.globalAlpha = 0.78;
      targetCtx.fillStyle = def.color;
      targetCtx.beginPath();
      targetCtx.arc(slingshot.startX, slingshot.startY, cr, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.globalAlpha = 1;
    }

    targetCtx.restore();

    if (forExport && state.showNames) {
      const items = state.bodies.map((b) => {
        const sp = worldToScreen2d(b.x, b.y);
        return { id: b.id, name: b.name, x: sp.x, y: sp.y, radius: b.radius * camera2d.scale };
      });
      drawOverlayLabels(targetCtx, width, height, items);
    }
    if (forExport) {
      targetCtx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      targetCtx.font = '800 16px Inter, system-ui, sans-serif';
      targetCtx.textAlign = 'left';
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
        res.mergers.forEach((m) => { spawnMergerFx(m); AUDIO.merge(m.mass); });
        if (selectedBodyId && !state.bodies.some((b) => b.id === selectedBodyId)) selectedBodyId = null;
        if (followBodyId && !state.bodies.some((b) => b.id === followBodyId)) followBodyId = null;
        updateInspector();
      }
      trailTick += 1;
      if (trailTick % 2 === 0) {
        state.bodies.forEach((b) => {
          b.trail.push({ x: b.x, y: b.y, z: b.z || 0 });
          if (b.trail.length > MAX_TRAIL) b.trail.shift();
        });
      }
    }

    shockwaves = shockwaves.filter((sw) => {
      sw.r += (sw.maxR - sw.r) * 0.14 + 0.6;
      sw.alpha -= rawDt * 1.45;
      return sw.alpha > 0.02;
    });
    sparks = sparks.filter((sp) => {
      sp.x += sp.vx * rawDt; sp.y += sp.vy * rawDt;
      sp.vx *= 0.96; sp.vy *= 0.96; sp.life -= rawDt;
      return sp.life > 0;
    });

    if (followBodyId) {
      const target = state.bodies.find((b) => b.id === followBodyId);
      if (target) {
        if (state.viewMode === '3d' && r3d.available) {
          r3d.followPoint(target.x, target.y, target.z || 0);
        } else {
          camera2d.x += (target.x - camera2d.x) * 0.16;
          camera2d.y += (target.y - camera2d.y) * 0.16;
        }
      } else {
        followBodyId = null;
      }
    }

    const { w, h } = stageSize();
    ctxOv.clearRect(0, 0, w, h);

    if (state.viewMode === '3d' && r3d.available) {
      r3d.syncBodies(state.bodies, selectedBodyId, state.showTrails, state.showGrid, PHYSICS, shockwaves, state.showOrbits, state.G);
      if (slingshot) {
        const { vx, vy, vz } = computeLaunchVelocity(slingshot);
        const def = PHYSICS.BODY_TYPES[slingshot.type];
        const cr = PHYSICS.radiusFromMass(slingshot.mass, slingshot.type);
        const pts = PHYSICS.predictTrajectory({
          x: slingshot.startX, y: slingshot.startY, z: slingshot.startZ,
          vx, vy, vz, mass: slingshot.mass, type: slingshot.type, color: def.color, radius: cr,
        }, state.bodies, state.G, 90, 0.032);
        r3d.setPreview(pts, { x: slingshot.startX, y: slingshot.startY, z: slingshot.startZ, radius: cr, color: def.color });
      } else {
        r3d.setPreview(null, null);
      }
      r3d.render();
      if (state.showNames) {
        drawOverlayLabels(ctxOv, w, h, r3d.projectBodies(state.bodies));
      }
    } else {
      drawScene2d(ctx2d, w, h, false);
      if (state.showNames) {
        const items = state.bodies.map((b) => {
          const sp = worldToScreen2d(b.x, b.y);
          return { id: b.id, name: b.name, x: sp.x, y: sp.y, radius: b.radius * camera2d.scale };
        });
        drawOverlayLabels(ctxOv, w, h, items);
      }
    }

    hudTick += 1;
    if (hudTick % 6 === 0) {
      el.hudStats.textContent = `${state.bodies.length} cuerpos · ${state.mergersCount} fusiones · t = ${state.simTime.toFixed(1)}s`;
      if (selectedBodyId) updateInspector();
    }

    requestAnimationFrame(stepFrame);
  }

  function exportPNG() {
    const { w, h } = stageSize();
    const scale = 2;
    const cv = document.createElement('canvas');
    cv.width = w * scale;
    cv.height = h * scale;
    const c2 = cv.getContext('2d');
    if (state.viewMode === '3d' && r3d.available) {
      c2.drawImage(el.canvas3d, 0, 0, cv.width, cv.height);
      c2.drawImage(el.overlay, 0, 0, cv.width, cv.height);
      c2.scale(scale, scale);
      c2.fillStyle = 'rgba(248, 250, 252, 0.92)';
      c2.font = '800 16px Inter, system-ui, sans-serif';
      c2.fillText(`Sandbox de Gravedad 3D · ${PHYSICS.PRESETS[state.presetId]?.name || 'Sistema'} · RDev × Gemini`, 22, 32);
    } else {
      c2.scale(scale, scale);
      drawScene2d(c2, w, h, true);
    }
    const a = document.createElement('a');
    a.download = `gravedad-${state.viewMode}-${state.presetId}-rdev.png`;
    a.href = cv.toDataURL('image/png');
    a.click();
    AUDIO.click();
    showToast('Imagen PNG HD descargada.');
  }

  function findBodyAt(clientX, clientY) {
    if (state.viewMode === '3d' && r3d.available) {
      return r3d.pickBody(clientX, clientY, state.bodies);
    }
    const wPos = clientToWorld(clientX, clientY);
    for (let i = state.bodies.length - 1; i >= 0; i -= 1) {
      const b = state.bodies[i];
      const hitR = Math.max(b.radius + 6 / camera2d.scale, 14 / camera2d.scale);
      if (Math.hypot(wPos.x - b.x, wPos.y - b.y) <= hitR) return b;
    }
    return null;
  }

  function togglePause() {
    state.paused = !state.paused;
    updateControlsUI();
    AUDIO.click();
  }

  function bindEvents() {
    window.addEventListener('resize', resizeAll);

    el.btnPlayPause.addEventListener('click', togglePause);
    el.btnUndo.addEventListener('click', undo);
    el.btnRedo.addEventListener('click', redo);
    el.btnReset.addEventListener('click', () => loadPreset(state.presetId, false));
    el.btnFit.addEventListener('click', () => { fitView(); AUDIO.click(); });
    el.btnExportPng.addEventListener('click', exportPNG);
    el.btnClear.addEventListener('click', () => {
      if (state.bodies.length) pushHistory();
      state.bodies = []; state.simTime = 0; state.mergersCount = 0;
      shockwaves = []; sparks = []; selectedBodyId = null; followBodyId = null;
      updateInspector(); saveState(true); AUDIO.deleteBody();
      showToast('Espacio vacío. Elige un cuerpo y haz clic para crear.');
    });
    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      updateControlsUI(); saveState(false);
      if (state.soundEnabled) AUDIO.click();
    });
    if (el.btnMusic && el.musicPopover) {
      el.btnMusic.addEventListener('click', (e) => {
        e.stopPropagation();
        AUDIO.unlock();
        const isHidden = el.musicPopover.classList.toggle('hidden');
        el.btnMusic.setAttribute('aria-expanded', String(!isHidden));
        AUDIO.click();
      });
      el.musicPopover.addEventListener('click', (e) => e.stopPropagation());
    }
    if (el.btnMusicToggle) {
      el.btnMusicToggle.addEventListener('click', () => {
        AUDIO.unlock();
        state.musicEnabled = !state.musicEnabled;
        updateControlsUI(); saveState(false);
        AUDIO.click();
      });
    }
    if (el.musicVolSlider) {
      el.musicVolSlider.addEventListener('input', () => {
        AUDIO.unlock();
        state.musicVolume = Math.max(0, Math.min(1, parseInt(el.musicVolSlider.value, 10) / 100));
        if (typeof AUDIO.setAmbientVolume === 'function') AUDIO.setAmbientVolume(state.musicVolume);
        if (el.musicVolVal) el.musicVolVal.textContent = `${Math.round(state.musicVolume * 100)}%`;
      });
      el.musicVolSlider.addEventListener('change', () => saveState(false));
    }
    if (el.btnOrbits) {
      el.btnOrbits.addEventListener('click', () => {
        state.showOrbits = !state.showOrbits;
        updateControlsUI(); saveState(false); AUDIO.click();
      });
    }
    if (el.visualToggles) el.visualToggles.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (el.creationDock) el.creationDock.addEventListener('pointerdown', (e) => e.stopPropagation());

    el.btnView2d.addEventListener('click', () => setViewMode('2d'));
    el.btnView3d.addEventListener('click', () => setViewMode('3d'));

    el.presetTrigger.addEventListener('click', (e) => { e.stopPropagation(); togglePresetMenu(); });
    el.presetMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-pick-preset]');
      if (!item) return;
      state.presetId = item.getAttribute('data-pick-preset');
      closePresetMenu();
      loadPreset(state.presetId, false);
    });
    document.addEventListener('click', (e) => {
      if (!el.presetDropdown.contains(e.target)) closePresetMenu();
      if (el.musicPopover && el.musicWrap && !el.musicWrap.contains(e.target)) {
        el.musicPopover.classList.add('hidden');
        if (el.btnMusic) el.btnMusic.setAttribute('aria-expanded', 'false');
      }
      if (el.bodyPickerPopover && !el.bodyPickerPopover.classList.contains('hidden')) {
        if (!el.bodyPickerPopover.contains(e.target) && el.btnBodyPicker && !el.btnBodyPicker.contains(e.target)) {
          closeBodyPicker();
        }
      }
    });
    if (el.bodyPickerPopover) el.bodyPickerPopover.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (el.btnBodyPicker) {
      el.btnBodyPicker.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleBodyPicker();
        AUDIO.click();
      });
    }
    el.btnLoadPreset.addEventListener('click', () => loadPreset(state.presetId, false));

    el.speedGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speed]');
      if (!btn) return;
      state.timeScale = parseFloat(btn.getAttribute('data-speed')) || 1;
      updateControlsUI(); saveState(false); AUDIO.click();
    });

    el.toolGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tool]');
      if (!btn) return;
      state.tool = btn.getAttribute('data-tool');
      updateControlsUI(); AUDIO.click();
    });

    el.btnAddBelt.addEventListener('click', () => {
      pushHistory();
      const added = PHYSICS.spawnAsteroidBelt(state.bodies, state.G, state.viewMode === '3d');
      state.bodies.push(...added);
      AUDIO.preset(); saveState(true);
      showToast(`Cinturón añadido (+${added.length} cuerpos)`);
    });
    el.btnAddComets.addEventListener('click', () => {
      pushHistory();
      const added = PHYSICS.spawnCometShower(state.bodies, state.G, state.viewMode === '3d');
      state.bodies.push(...added);
      AUDIO.launch(12); saveState(true);
      showToast(`Lluvia de cometas (+${added.length})`);
    });

    el.gravitySlider.addEventListener('input', () => {
      state.G = parseFloat(el.gravitySlider.value) || 1;
      el.gravityVal.textContent = `${state.G.toFixed(1)}×`;
      saveState(true);
    });
    el.massSlider.addEventListener('input', () => {
      state.massMult = parseFloat(el.massSlider.value) || 1;
      el.massVal.textContent = `${state.massMult.toFixed(1)}×`;
    });

    el.btnZoomOut.addEventListener('click', () => { zoomAt(1 / 1.2); AUDIO.click(); });
    el.btnZoomIn.addEventListener('click', () => { zoomAt(1.2); AUDIO.click(); });

    el.bodyCatTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-body-cat]');
      if (!tab) return;
      state.activeBodyCat = tab.getAttribute('data-body-cat');
      const cat = BODY_CATEGORIES.find((c) => c.id === state.activeBodyCat);
      if (cat && !cat.items.includes(state.activeType)) state.activeType = cat.items[0];
      renderBodyPalette(); AUDIO.click();
    });
    el.bodyTypeBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-body-type]');
      if (!btn) return;
      state.activeType = btn.getAttribute('data-body-type');
      renderBodyPalette();
      closeBodyPicker();
      AUDIO.click();
    });

    el.btnTrails.addEventListener('click', () => { state.showTrails = !state.showTrails; updateControlsUI(); saveState(false); AUDIO.click(); });
    el.btnNames.addEventListener('click', () => { state.showNames = !state.showNames; updateControlsUI(); saveState(false); AUDIO.click(); });
    el.btnVectors.addEventListener('click', () => { state.showVectors = !state.showVectors; updateControlsUI(); saveState(false); AUDIO.click(); });
    el.btnGrid.addEventListener('click', () => { state.showGrid = !state.showGrid; updateControlsUI(); saveState(false); AUDIO.click(); });

    // Inspector
    el.inspector.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.inspNameInput.addEventListener('change', () => {
      const body = state.bodies.find((b) => b.id === selectedBodyId);
      const val = el.inspNameInput.value.trim();
      if (body && val) { body.name = val; saveState(true); AUDIO.click(); }
    });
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
      updateInspector(); AUDIO.click();
    });
    el.btnInspPin.addEventListener('click', () => {
      const body = state.bodies.find((b) => b.id === selectedBodyId);
      if (!body) return;
      body.pinned = !body.pinned;
      if (body.pinned) { body.vx = 0; body.vy = 0; body.vz = 0; }
      updateInspector(); saveState(true); AUDIO.click();
    });
    el.btnInspDelete.addEventListener('click', () => {
      if (!selectedBodyId) return;
      pushHistory();
      state.bodies = state.bodies.filter((b) => b.id !== selectedBodyId);
      if (followBodyId === selectedBodyId) followBodyId = null;
      selectedBodyId = null;
      updateInspector(); saveState(true); AUDIO.deleteBody();
    });

    // Unified pointer handlers on stage
    el.stage.addEventListener('contextmenu', (e) => e.preventDefault());
    el.stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#body-inspector, #creation-dock, #body-picker-popover, #visual-toggles')) return;
      AUDIO.unlock();

      const isCameraGesture = state.tool === 'camera' || e.button === 2 || e.button === 1;
      if (isCameraGesture) {
        followBodyId = null;
        if (state.viewMode === '3d' && r3d.available) {
          cam3dDrag = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, panMode: e.button === 1 || e.shiftKey };
        } else {
          camera2d.panning = true;
          camera2d.pointerId = e.pointerId;
          camera2d.startX = e.clientX; camera2d.startY = e.clientY;
          camera2d.origX = camera2d.x; camera2d.origY = camera2d.y;
        }
        el.stage.classList.add('is-panning');
        try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      const hit = findBodyAt(e.clientX, e.clientY);
      if (hit) {
        selectedBodyId = hit.id;
        updateInspector();
        AUDIO.click();
        return;
      }

      const wPos = clientToWorld(e.clientX, e.clientY);
      const def = PHYSICS.BODY_TYPES[state.activeType] || PHYSICS.BODY_TYPES.rocky;
      slingshot = {
        pointerId: e.pointerId,
        startX: wPos.x, startY: wPos.y, startZ: wPos.z || 0,
        curX: wPos.x, curY: wPos.y, curZ: wPos.z || 0,
        startClientX: e.clientX, startClientY: e.clientY,
        moved: false, type: def.type, mass: def.mass * state.massMult,
      };
      try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
    });

    el.stage.addEventListener('pointermove', (e) => {
      if (cam3dDrag && e.pointerId === cam3dDrag.pointerId) {
        const dx = e.clientX - cam3dDrag.lastX;
        const dy = e.clientY - cam3dDrag.lastY;
        cam3dDrag.lastX = e.clientX;
        cam3dDrag.lastY = e.clientY;
        if (cam3dDrag.panMode) r3d.panBy(dx, dy);
        else r3d.orbitBy(dx, dy);
        return;
      }
      if (camera2d.panning && e.pointerId === camera2d.pointerId) {
        camera2d.x = camera2d.origX - (e.clientX - camera2d.startX) / camera2d.scale;
        camera2d.y = camera2d.origY - (e.clientY - camera2d.startY) / camera2d.scale;
        return;
      }
      if (slingshot && e.pointerId === slingshot.pointerId) {
        const wPos = clientToWorld(e.clientX, e.clientY);
        slingshot.curX = wPos.x; slingshot.curY = wPos.y; slingshot.curZ = wPos.z || 0;
        if (Math.hypot(e.clientX - slingshot.startClientX, e.clientY - slingshot.startClientY) > 8) {
          slingshot.moved = true;
        }
      }
    });

    const endPointer = (e) => {
      if (cam3dDrag && e.pointerId === cam3dDrag.pointerId) {
        cam3dDrag = null;
        el.stage.classList.remove('is-panning');
        return;
      }
      if (camera2d.panning && e.pointerId === camera2d.pointerId) {
        camera2d.panning = false;
        camera2d.pointerId = null;
        el.stage.classList.remove('is-panning');
        return;
      }
      if (slingshot && e.pointerId === slingshot.pointerId) {
        const s = slingshot;
        slingshot = null;
        const { vx, vy, vz } = computeLaunchVelocity(s);
        pushHistory();
        const body = PHYSICS.makeBody({
          type: s.type, mass: s.mass,
          x: s.startX, y: s.startY, z: s.startZ,
          vx, vy, vz,
        });
        state.bodies.push(body);
        selectedBodyId = body.id;
        updateInspector();
        AUDIO.launch(body.mass);
        saveState(true);
      }
    };
    el.stage.addEventListener('pointerup', endPointer);
    el.stage.addEventListener('pointercancel', endPointer);

    // Trackpad wheel: Ctrl+wheel / pinch = Zoom; normal scroll = Pan
    el.stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0045);
        zoomAt(Math.max(0.75, Math.min(1.3, factor)), e.clientX, e.clientY);
      } else if (state.viewMode === '3d' && r3d.available) {
        followBodyId = null;
        r3d.panBy(-e.deltaX * 0.85, -e.deltaY * 0.85);
      } else {
        followBodyId = null;
        camera2d.x += e.deltaX / camera2d.scale;
        camera2d.y += e.deltaY / camera2d.scale;
      }
    }, { passive: false });

    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (el.presetDropdown.classList.contains('is-open')) closePresetMenu();
        else if (el.musicPopover && !el.musicPopover.classList.contains('hidden')) {
          el.musicPopover.classList.add('hidden');
          if (el.btnMusic) el.btnMusic.setAttribute('aria-expanded', 'false');
        }
        else if (el.bodyPickerPopover && !el.bodyPickerPopover.classList.contains('hidden')) closeBodyPicker();
        else if (slingshot) slingshot = null;
        else if (selectedBodyId) { selectedBodyId = null; updateInspector(); }
        return;
      }
      if (e.code === 'Space') { e.preventDefault(); togglePause(); return; }
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) { e.preventDefault(); redo(); return; }
      if (!mod && k === 'f') { fitView(); AUDIO.click(); return; }
      if (!mod && k === 'r') { loadPreset(state.presetId, false); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBodyId) {
        e.preventDefault();
        pushHistory();
        state.bodies = state.bodies.filter((b) => b.id !== selectedBodyId);
        if (followBodyId === selectedBodyId) followBodyId = null;
        selectedBodyId = null;
        updateInspector(); saveState(true); AUDIO.deleteBody();
      }
    });
  }

  function init() {
    initStarfield();
    if (window.GRAVITY_RENDERER_3D) {
      r3d = window.GRAVITY_RENDERER_3D.create(el.canvas3d);
    }
    resizeAll();
    renderBodyPalette();
    loadInitialState();
    bindEvents();
    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    syncFromCloud();
    requestAnimationFrame(stepFrame);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
