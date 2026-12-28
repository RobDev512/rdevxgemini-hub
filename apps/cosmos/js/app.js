/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · CONTROLADOR PRINCIPAL (app.js)
 * - Zoom continuo logarítmico (0..6) con scroll normal = Pan/Orbit y
 *   Ctrl+Rueda / Pellizco = Zoom de escala
 * - Tour Cósmico, parámetros H₀ / Rotación / Energía Oscura Λ, comparador
 *   seguro, PNG HD 2×, localStorage y Auto-Sync Admin en Google Sheets
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_cosmos_v1';
  const APP_CLOUD_ID = 'cosmos';

  const S = window.COSMOS_SCALES;
  const A = window.COSMOS_AUDIO;
  const Scene = window.COSMOS_SCENE3D;
  const MAX_SCALE = S && Array.isArray(S.SCALES) ? S.SCALES.length - 1 : 8;

  const state = {
    logScale: 1.0,
    targetLogScale: 1.0,
    playing: true,
    speed: 1,
    expansion: 1.0,
    rotation: 1.0,
    darkEnergy: 1.0,
    showLabels: true,
    showGuides: true,
    cameraMode: 'guided',
    soundOn: true,
    musicOn: true,
    musicVolume: 0.65,
    tourActive: false,
    cmpA: 'earth',
    cmpB: 'sun',
    selectedLmId: null,
  };

  let lastScaleIdx = 1;
  let lastFrameTime = performance.now();
  let lastHudUpdate = 0;
  let audioUnlocked = false;
  let cloudReady = false;
  let tourPhase = 'hold';
  let tourStopIdx = 0;
  let tourElapsed = 0;
  let activeTourStops = null;
  let recordingActive = false;
  let recIncludeOverlay = true;
  let dragging = false;
  let dragButton = 0;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let pinchDist = 0;
  const pressedKeys = new Set();

  const labelEls = new Map();

  const el = {
    toast: document.getElementById('toast-container'),
    btnTour: document.getElementById('btn-tour'),
    tourPlayIcon: document.getElementById('tour-play-icon'),
    tourStopIcon: document.getElementById('tour-stop-icon'),
    tourLabel: document.getElementById('tour-label'),
    btnCompare: document.getElementById('btn-compare'),
    btnDockCompare: document.getElementById('btn-dock-compare'),
    btnFit: document.getElementById('btn-fit'),
    btnRecordTour: document.getElementById('btn-record-tour'),
    btnExportPng: document.getElementById('btn-export-png'),
    btnMusic: document.getElementById('btn-music'),
    musicWrap: document.getElementById('music-popover-wrap'),
    musicPopover: document.getElementById('music-popover'),
    btnMusicToggle: document.getElementById('btn-music-toggle'),
    musicVolSlider: document.getElementById('music-vol-slider'),
    musicVolVal: document.getElementById('music-vol-val'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    scaleDropdown: document.getElementById('scale-dropdown'),
    scaleSelectBtn: document.getElementById('scale-select-btn'),
    scaleSelectDot: document.getElementById('scale-select-dot'),
    scaleSelectNum: document.getElementById('scale-select-num'),
    scaleSelectName: document.getElementById('scale-select-name'),
    scaleSelectMenu: document.getElementById('scale-select-menu'),
    scaleSlider: document.getElementById('scale-slider'),
    scaleSliderVal: document.getElementById('scale-slider-val'),

    recBanner: document.getElementById('rec-banner'),
    recBannerText: document.getElementById('rec-banner-text'),
    btnRecStop: document.getElementById('btn-rec-stop'),

    recordModal: document.getElementById('record-modal'),
    btnRecordX: document.getElementById('btn-record-x'),
    btnRecordCancel: document.getElementById('btn-record-cancel'),
    btnRecordStart: document.getElementById('btn-record-start'),
    recPace: document.getElementById('rec-pace'),
    recRes: document.getElementById('rec-res'),
    recAudio: document.getElementById('rec-audio'),
    recHud: document.getElementById('rec-hud'),
    recFromStart: document.getElementById('rec-from-start'),
    recFormatNote: document.getElementById('rec-format-note'),

    stage: document.getElementById('cosmos-stage'),
    canvas3d: document.getElementById('cosmos-canvas-3d'),
    overlay: document.getElementById('cosmos-overlay'),

    hudDot: document.getElementById('hud-dot'),
    hudScaleName: document.getElementById('hud-scale-name'),
    hudScaleSub: document.getElementById('hud-scale-sub'),
    hudDiameter: document.getElementById('hud-diameter'),
    hudLighttime: document.getElementById('hud-lighttime'),
    hudFact: document.getElementById('hud-fact'),
    hudCullBadge: document.getElementById('hud-cull-badge'),
    cameraHint: document.getElementById('camera-hint'),

    btnCamGuided: document.getElementById('btn-cam-guided'),
    btnCamFree: document.getElementById('btn-cam-free'),
    btnLabels: document.getElementById('btn-labels'),
    btnGuides: document.getElementById('btn-guides'),

    lmCard: document.getElementById('landmark-card'),
    lmDot: document.getElementById('lm-dot'),
    lmTitle: document.getElementById('lm-title'),
    lmSub: document.getElementById('lm-sub'),
    lmFact: document.getElementById('lm-fact'),
    btnCloseLm: document.getElementById('btn-close-lm'),
    btnFocusLm: document.getElementById('btn-focus-lm'),

    btnPlayPause: document.getElementById('btn-play-pause'),
    ppPause: document.getElementById('play-pause-pause'),
    ppPlay: document.getElementById('play-pause-play'),
    ppText: document.getElementById('play-pause-text'),
    speedGroup: document.getElementById('speed-group'),

    btnParams: document.getElementById('btn-params'),
    paramsPopover: document.getElementById('params-popover'),
    btnParamsReset: document.getElementById('btn-params-reset'),
    paramExpansion: document.getElementById('param-expansion'),
    paramExpansionVal: document.getElementById('param-expansion-val'),
    paramRotation: document.getElementById('param-rotation'),
    paramRotationVal: document.getElementById('param-rotation-val'),
    paramDark: document.getElementById('param-dark'),
    paramDarkVal: document.getElementById('param-dark-val'),

    compareModal: document.getElementById('compare-modal'),
    btnCompareX: document.getElementById('btn-compare-x'),
    btnCompareClose: document.getElementById('btn-compare-close'),
    cmpSelectA: document.getElementById('cmp-select-a'),
    cmpSelectB: document.getElementById('cmp-select-b'),
    cmpCircleA: document.getElementById('cmp-circle-a'),
    cmpCircleB: document.getElementById('cmp-circle-b'),
    cmpNameA: document.getElementById('cmp-name-a'),
    cmpNameB: document.getElementById('cmp-name-b'),
    cmpLabelA: document.getElementById('cmp-label-a'),
    cmpLabelB: document.getElementById('cmp-label-b'),
    cmpRatio: document.getElementById('cmp-ratio'),
    cmpVol: document.getElementById('cmp-vol'),
    cmpOrders: document.getElementById('cmp-orders'),
    cmpSummary: document.getElementById('cmp-summary'),
    cmpDescTitleA: document.getElementById('cmp-desc-title-a'),
    cmpDescTitleB: document.getElementById('cmp-desc-title-b'),
    cmpDescA: document.getElementById('cmp-desc-a'),
    cmpDescB: document.getElementById('cmp-desc-b'),
    cmpLightA: document.getElementById('cmp-light-a'),
    cmpLightB: document.getElementById('cmp-light-b'),
  };

  function showToast(msg, tone) {
    if (!el.toast) return;
    const div = document.createElement('div');
    const cls = tone === 'warn'
      ? 'border-amber-400/50 text-amber-100'
      : 'border-cyan-400/45 text-cyan-50';
    div.className = `px-3.5 py-2 rounded-xl bg-slate-950/92 border ${cls} text-xs font-bold shadow-xl backdrop-blur-md transition-opacity duration-300`;
    div.textContent = msg;
    el.toast.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      setTimeout(() => div.remove(), 320);
    }, 2400);
  }

  function unlockAudioOnce() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    if (A) A.unlock();
  }

  function buildPayload() {
    return {
      version: 'v1.0',
      logScale: Number(state.targetLogScale.toFixed(2)),
      speed: state.speed,
      expansion: state.expansion,
      rotation: state.rotation,
      darkEnergy: state.darkEnergy,
      showLabels: state.showLabels,
      showGuides: state.showGuides,
      cameraMode: state.cameraMode,
      musicOn: state.musicOn,
      musicVolume: state.musicVolume,
      cmpA: state.cmpA,
      cmpB: state.cmpB,
    };
  }

  function persistLocalAndCloud() {
    const payload = buildPayload();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
    if (cloudReady && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
      window.RDEV_CLOUD.scheduleAutoSave(APP_CLOUD_ID, () => buildPayload(), null, 1600);
    }
  }

  function applySavedData(data) {
    if (!data || typeof data !== 'object') return;
    if (Number.isFinite(Number(data.logScale))) {
      state.targetLogScale = Math.max(0, Math.min(MAX_SCALE, Number(data.logScale)));
      state.logScale = state.targetLogScale;
    }
    if (Number.isFinite(Number(data.speed))) state.speed = Number(data.speed);
    if (Number.isFinite(Number(data.expansion))) state.expansion = Math.max(0.5, Math.min(2.5, Number(data.expansion)));
    if (Number.isFinite(Number(data.rotation))) state.rotation = Math.max(0, Math.min(3, Number(data.rotation)));
    if (Number.isFinite(Number(data.darkEnergy))) state.darkEnergy = Math.max(0.2, Math.min(2.5, Number(data.darkEnergy)));
    if (typeof data.showLabels === 'boolean') state.showLabels = data.showLabels;
    if (typeof data.showGuides === 'boolean') state.showGuides = data.showGuides;
    if (data.cameraMode === 'guided' || data.cameraMode === 'free') state.cameraMode = data.cameraMode;
    if (typeof data.musicOn === 'boolean') state.musicOn = data.musicOn;
    if (Number.isFinite(Number(data.musicVolume))) state.musicVolume = Math.max(0, Math.min(1, Number(data.musicVolume)));
    if (typeof data.cmpA === 'string') state.cmpA = data.cmpA;
    if (typeof data.cmpB === 'string') state.cmpB = data.cmpB;
  }

  function renderScaleDropdown() {
    if (!el.scaleSelectMenu || !S) return;
    el.scaleSelectMenu.innerHTML = '';
    S.SCALES.forEach((sc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scale-select-option';
      btn.dataset.scaleIndex = String(sc.index);
      btn.setAttribute('role', 'option');

      const dot = document.createElement('span');
      dot.className = 'w-2 h-2 rounded-full shrink-0';
      dot.style.backgroundColor = sc.color;

      const num = document.createElement('span');
      num.className = 'text-[10px] font-extrabold text-slate-400 tabular-nums w-3 shrink-0';
      num.textContent = String(sc.index + 1);

      const label = document.createElement('span');
      label.className = 'truncate flex-1';
      label.textContent = sc.name;

      const diam = document.createElement('span');
      diam.className = 'text-[10px] font-semibold text-cyan-300/80 tabular-nums shrink-0';
      diam.textContent = sc.diameterLabel;

      btn.appendChild(dot);
      btn.appendChild(num);
      btn.appendChild(label);
      btn.appendChild(diam);

      btn.addEventListener('click', () => {
        unlockAudioOnce();
        stopTour();
        jumpToScale(sc.index, true);
        closeScaleMenu();
      });
      el.scaleSelectMenu.appendChild(btn);
    });
  }

  function closeScaleMenu() {
    if (!el.scaleSelectMenu || !el.scaleSelectBtn) return;
    el.scaleSelectMenu.classList.add('hidden');
    el.scaleSelectBtn.classList.remove('is-open');
    el.scaleSelectBtn.setAttribute('aria-expanded', 'false');
  }

  function jumpToScale(target, playSfx) {
    const prev = state.targetLogScale;
    state.targetLogScale = Math.max(0, Math.min(MAX_SCALE, Number(target) || 0));
    if (playSfx && A && Math.abs(state.targetLogScale - prev) > 0.2) {
      A.whoosh(state.targetLogScale >= prev ? 1 : -1);
    }
    if (state.cameraMode === 'guided' && typeof Scene.applyIdealFraming === 'function') {
      Scene.applyIdealFraming(Math.round(state.targetLogScale));
    }
    state.selectedLmId = null;
    if (typeof Scene.setSelectedObject === 'function') Scene.setSelectedObject(null);
    el.lmCard.classList.add('hidden');
    persistLocalAndCloud();
  }

  function syncControlsUI() {
    if (el.btnLabels) {
      el.btnLabels.classList.toggle('is-active', state.showLabels);
      el.btnLabels.setAttribute('aria-pressed', String(state.showLabels));
    }
    if (el.btnGuides) {
      el.btnGuides.classList.toggle('is-active', state.showGuides);
      el.btnGuides.setAttribute('aria-pressed', String(state.showGuides));
      Scene.setShowGuides(state.showGuides);
    }
    const isFree = state.cameraMode === 'free';
    if (el.btnCamGuided && el.btnCamFree) {
      el.btnCamGuided.classList.toggle('is-active', !isFree);
      el.btnCamGuided.setAttribute('aria-pressed', String(!isFree));
      el.btnCamFree.classList.toggle('is-active', isFree);
      el.btnCamFree.setAttribute('aria-pressed', String(isFree));
    }
    if (el.cameraHint) {
      el.cameraHint.textContent = isFree
        ? 'Libre: WASD/Flechas volar · Q/E subir/bajar · Rueda/Ctrl+Rueda avanzar · Clic en cualquier astro para info · Shift acelerar'
        : 'Arrastra: Orbitar · Clic en cualquier astro: Info · Ctrl+Rueda: Viajar por escalas · V: Cámara Libre · Teclas 1–9';
    }
    if (typeof Scene.setCameraMode === 'function') {
      Scene.setCameraMode(state.cameraMode);
    }

    el.ppPause.classList.toggle('hidden', !state.playing);
    el.ppPlay.classList.toggle('hidden', state.playing);
    el.ppText.textContent = state.playing ? 'Pausa' : 'Reanudar';

    el.speedGroup.querySelectorAll('.speed-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.speed) === state.speed);
    });

    el.paramExpansion.value = String(state.expansion);
    el.paramExpansionVal.textContent = state.expansion.toFixed(1) + '×';
    el.paramRotation.value = String(state.rotation);
    el.paramRotationVal.textContent = state.rotation.toFixed(1) + '×';
    el.paramDark.value = String(state.darkEnergy);
    el.paramDarkVal.textContent = state.darkEnergy.toFixed(1) + '×';

    const pct = Math.round(state.musicVolume * 100);
    el.musicVolSlider.value = String(pct);
    el.musicVolVal.textContent = pct + '%';
    el.btnMusicToggle.textContent = state.musicOn ? 'Activa' : 'Pausada';
    el.btnMusic.classList.toggle('bg-cyan-500/20', state.musicOn);
    el.btnMusic.classList.toggle('border-cyan-400/45', state.musicOn);
    el.btnMusic.classList.toggle('text-cyan-200', state.musicOn);
    el.btnMusic.classList.toggle('bg-slate-900/90', !state.musicOn);
    el.btnMusic.classList.toggle('border-slate-700/80', !state.musicOn);
    el.btnMusic.classList.toggle('text-slate-400', !state.musicOn);
    el.btnMusic.setAttribute('aria-pressed', String(state.musicOn));

    el.soundOnIcon.classList.toggle('hidden', !state.soundOn);
    el.soundOffIcon.classList.toggle('hidden', state.soundOn);
    el.btnSound.setAttribute('aria-pressed', String(state.soundOn));

    el.tourPlayIcon.classList.toggle('hidden', state.tourActive);
    el.tourStopIcon.classList.toggle('hidden', !state.tourActive);
    el.tourLabel.textContent = state.tourActive ? 'Detener Tour' : 'Tour Cósmico';

    if (A) {
      A.setAmbientVolume(state.musicVolume);
      A.setAmbient(state.musicOn);
      A.setEnabled(state.soundOn);
    }
  }

  function updateHudTelemetry(force) {
    const now = performance.now();
    if (!force && now - lastHudUpdate < 70) return;
    lastHudUpdate = now;

    const tel = S.formatScaleTelemetry(state.logScale);
    el.scaleSlider.value = state.logScale.toFixed(2);
    el.scaleSliderVal.textContent = tel.metersLabel;

    el.hudDot.style.backgroundColor = tel.nearest.color;
    el.hudScaleName.textContent = tel.nearest.name;
    el.hudScaleSub.textContent = tel.nearest.subtitle;
    el.hudDiameter.textContent = tel.humanLabel;
    el.hudLighttime.textContent = tel.lightTimeLabel;
    el.hudFact.textContent = tel.nearest.fact;
    if (el.hudCullBadge && typeof Scene.getRenderStats === 'function') {
      const rs = Scene.getRenderStats();
      el.hudCullBadge.textContent = `Render en vista: ${rs.activeChunks}/${rs.totalChunks} bloques · ${rs.culledCount} ocultos`;
    }

    if (tel.nearestIdx !== lastScaleIdx) {
      lastScaleIdx = tel.nearestIdx;
    }

    if (el.scaleSelectDot) el.scaleSelectDot.style.backgroundColor = tel.nearest.color;
    if (el.scaleSelectNum) el.scaleSelectNum.textContent = `${tel.nearestIdx + 1}/${S.SCALES.length}`;
    if (el.scaleSelectName) el.scaleSelectName.textContent = tel.nearest.name;

    if (el.scaleSelectMenu) {
      el.scaleSelectMenu.querySelectorAll('.scale-select-option').forEach((b) => {
        const idx = Number(b.dataset.scaleIndex);
        const active = idx === tel.nearestIdx;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
    }
  }

  function renderFloatingLabels() {
    if (!state.showLabels) {
      labelEls.forEach((node) => { node.style.display = 'none'; });
      return;
    }
    const items = Scene.projectLandmarks(state.logScale);
    const seen = new Set();

    items.forEach((it) => {
      seen.add(it.id);
      let node = labelEls.get(it.id);
      if (!node) {
        node = document.createElement('button');
        node.type = 'button';
        node.className = 'landmark-label';
        const dot = document.createElement('span');
        dot.className = 'landmark-dot';
        const txt = document.createElement('span');
        node.appendChild(dot);
        node.appendChild(txt);
        node.addEventListener('click', (ev) => {
          ev.stopPropagation();
          unlockAudioOnce();
          if (A) A.select();
          openLandmarkCard(it);
        });
        el.overlay.appendChild(node);
        labelEls.set(it.id, node);
      }
      node.style.display = 'inline-flex';
      node.style.left = it.x.toFixed(1) + 'px';
      node.style.top = it.y.toFixed(1) + 'px';
      node.style.opacity = it.alpha.toFixed(2);
      node.firstChild.style.backgroundColor = it.color;
      node.lastChild.textContent = it.name;
    });

    labelEls.forEach((node, id) => {
      if (!seen.has(id)) {
        node.style.display = 'none';
      }
    });
  }

  function openLandmarkCard(it) {
    state.selectedLmId = it.id;
    if (typeof Scene.setSelectedObject === 'function') Scene.setSelectedObject(it.id);
    el.lmDot.style.backgroundColor = it.color;
    el.lmTitle.textContent = it.name;
    el.lmSub.textContent = it.subtitle;
    el.lmFact.textContent = it.fact;
    el.lmCard.classList.remove('hidden');
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function buildTourStopsForPace(pace) {
    const base = (S && S.TOUR_STOPS) || [];
    const cfg = pace === 'fast'
      ? { holdSec: 2.2, travelSec: 1.8, yawDrift: 0.2 }
      : pace === 'normal'
        ? { holdSec: 5.0, travelSec: 3.8, yawDrift: 0.14 }
        : pace === 'cinema'
          ? { holdSec: 7.5, travelSec: 5.0, yawDrift: 0.11 }
          : null;
    if (!cfg) return base;
    return base.map((st) => ({ ...st, holdSec: cfg.holdSec, travelSec: cfg.travelSec, yawDrift: cfg.yawDrift }));
  }

  function startTour(opts) {
    const cfg = opts || {};
    if (state.cameraMode === 'free') {
      state.cameraMode = 'guided';
      Scene.setCameraMode('guided');
    }
    const stops = buildTourStopsForPace(cfg.pace || null);
    activeTourStops = stops;
    if (cfg.fromStart) {
      tourStopIdx = 0;
      state.logScale = 0;
      state.targetLogScale = 0;
    } else {
      tourStopIdx = state.targetLogScale >= MAX_SCALE - 0.5 ? 0 : Math.max(0, Math.min(stops.length - 1, Math.round(state.targetLogScale)));
    }
    tourPhase = 'hold';
    tourElapsed = 0;
    state.targetLogScale = tourStopIdx;
    state.tourActive = true;
    const stop = stops[tourStopIdx];
    if (stop && typeof Scene.setTourCamera === 'function') {
      Scene.setTourCamera(stop.distance, stop.pitch, 0);
    }
    syncControlsUI();
    showToast(`Tour ${tourStopIdx + 1}/${stops.length} · ${stop ? stop.name : 'Inicio'}`);
  }

  function stopTour() {
    const wasActive = state.tourActive;
    state.tourActive = false;
    activeTourStops = null;
    if (recordingActive) {
      stopTourRecording();
    }
    if (wasActive) syncControlsUI();
  }

  function formatRecTime(sec) {
    const total = Math.max(0, Math.floor(sec));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateRecordFormatNote() {
    if (!el.recFormatNote) return;
    const R = window.COSMOS_RECORDER;
    if (!R || !R.isSupported()) {
      el.recFormatNote.textContent = 'Este navegador no soporta MediaRecorder / captureStream. Prueba Chrome, Edge o Safari moderno.';
      if (el.btnRecordStart) el.btnRecordStart.disabled = true;
      return;
    }
    if (el.btnRecordStart) el.btnRecordStart.disabled = false;
    const wantAudio = Boolean(el.recAudio && el.recAudio.checked);
    const fmt = R.detectBestFormat(wantAudio);
    el.recFormatNote.textContent = `Formato detectado: ${fmt.label}. El video se descargará automáticamente al finalizar el Tour o al pulsar Detener y guardar.`;
  }

  function openRecordModal() {
    if (!el.recordModal) return;
    closeScaleMenu();
    el.paramsPopover.classList.add('hidden');
    el.btnParams.setAttribute('aria-expanded', 'false');
    el.musicPopover.classList.add('hidden');
    el.btnMusic.setAttribute('aria-expanded', 'false');
    updateRecordFormatNote();
    el.recordModal.classList.remove('hidden');
  }

  function closeRecordModal() {
    if (!el.recordModal) return;
    el.recordModal.classList.add('hidden');
  }

  function startTourRecording() {
    const R = window.COSMOS_RECORDER;
    if (!R || !R.isSupported()) {
      showToast('Grabación de video no soportada en este navegador', 'warn');
      return;
    }
    unlockAudioOnce();
    const pace = (el.recPace && el.recPace.value) || 'normal';
    const is1080 = Boolean(el.recRes && el.recRes.value === '1080p');
    const wantAudio = Boolean(el.recAudio && el.recAudio.checked);
    recIncludeOverlay = Boolean(!el.recHud || el.recHud.checked);
    const fromStart = Boolean(!el.recFromStart || el.recFromStart.checked);

    if (wantAudio && state.soundOn && !state.musicOn) {
      state.musicOn = true;
      syncControlsUI();
    }

    const res = R.start({
      width: is1080 ? 1920 : 1280,
      height: is1080 ? 1080 : 720,
      fps: 30,
      bitrate: is1080 ? 8500000 : 5500000,
      includeAudio: wantAudio && state.soundOn,
      getAudioStream: () => (A && typeof A.getAudioStream === 'function' ? A.getAudioStream() : null),
      onComplete: (info) => {
        recordingActive = false;
        if (el.recBanner) el.recBanner.classList.add('hidden');
        if (el.btnRecordTour) el.btnRecordTour.classList.remove('btn-rec-active');
        const mb = (info.sizeBytes / (1024 * 1024)).toFixed(1);
        const tag = info.isMp4 ? 'MP4' : 'WebM';
        showToast(`Video ${tag} guardado (${mb} MB · ${formatRecTime(info.durationSec)})`);
      },
    });

    if (!res.ok) {
      showToast(res.error || 'No se pudo iniciar la grabación', 'warn');
      return;
    }

    recordingActive = true;
    closeRecordModal();
    if (el.recBanner) el.recBanner.classList.remove('hidden');
    if (el.btnRecordTour) el.btnRecordTour.classList.add('btn-rec-active');
    startTour({ fromStart, pace, isRecording: true });
    showToast(`Grabando Tour en ${res.isMp4 ? 'MP4' : 'WebM'}...`);
  }

  function stopTourRecording() {
    if (!recordingActive) return;
    recordingActive = false;
    if (el.recBanner) el.recBanner.classList.add('hidden');
    if (el.btnRecordTour) el.btnRecordTour.classList.remove('btn-rec-active');
    if (window.COSMOS_RECORDER && window.COSMOS_RECORDER.isRecording()) {
      window.COSMOS_RECORDER.stop();
    }
  }

  // Comparador de escalas
  function populateComparator() {
    const html = S.COMPARE_OBJECTS.map((o) => `<option value="${o.id}">${o.name} (${o.category})</option>`).join('');
    el.cmpSelectA.innerHTML = html;
    el.cmpSelectB.innerHTML = html;
    el.cmpSelectA.value = state.cmpA;
    el.cmpSelectB.value = state.cmpB;
    updateComparator();
  }

  function updateComparator() {
    const res = S.compareObjects(state.cmpA, state.cmpB);
    el.cmpNameA.textContent = res.a.name;
    el.cmpNameB.textContent = res.b.name;
    el.cmpLabelA.textContent = res.a.label;
    el.cmpLabelB.textContent = res.b.label;
    el.cmpRatio.textContent = res.bigOverSmallLabel;
    el.cmpVol.textContent = res.volumeRatioLabel;
    el.cmpOrders.textContent = res.ordersOfMagnitude.toFixed(1);

    // Tamaño visual en escala logarítmica para que ambos sigan siendo visibles incluso con 20 órdenes de diferencia
    const maxPx = 104;
    const minPx = 16;
    const logA = Math.log10(res.a.diameterM);
    const logB = Math.log10(res.b.diameterM);
    const diff = Math.abs(logB - logA);
    const ratioVisual = diff === 0 ? 1 : Math.max(0.16, 1 / (1 + diff * 0.24));
    const pxA = logA >= logB ? maxPx : Math.max(minPx, Math.round(maxPx * ratioVisual));
    const pxB = logB >= logA ? maxPx : Math.max(minPx, Math.round(maxPx * ratioVisual));

    el.cmpCircleA.style.width = pxA + 'px';
    el.cmpCircleA.style.height = pxA + 'px';
    el.cmpCircleA.style.background = `radial-gradient(circle at 32% 32%, #ffffff, ${res.a.color} 42%, #0f172a 100%)`;
    el.cmpCircleA.style.boxShadow = `0 0 24px ${res.a.color}55`;

    el.cmpCircleB.style.width = pxB + 'px';
    el.cmpCircleB.style.height = pxB + 'px';
    el.cmpCircleB.style.background = `radial-gradient(circle at 32% 32%, #ffffff, ${res.b.color} 42%, #0f172a 100%)`;
    el.cmpCircleB.style.boxShadow = `0 0 24px ${res.b.color}55`;

    el.cmpSummary.textContent = res.a.id === res.b.id
      ? `Ambos selectores muestran ${res.a.name} (${res.a.label}).`
      : `${res.larger.name} es aproximadamente ${res.bigOverSmallLabel} más grande en diámetro que ${res.smaller.name} (${res.volumeRatioLabel} en volumen esférico).`;

    el.cmpDescTitleA.textContent = res.a.name;
    el.cmpDescA.textContent = res.a.desc;
    el.cmpLightA.textContent = `La luz tarda ${res.lightTravelA} en cruzar su diámetro.`;

    el.cmpDescTitleB.textContent = res.b.name;
    el.cmpDescB.textContent = res.b.desc;
    el.cmpLightB.textContent = `La luz tarda ${res.lightTravelB} en cruzar su diámetro.`;
  }

  function openCompareModal() {
    el.compareModal.classList.remove('hidden');
    el.paramsPopover.classList.add('hidden');
    el.btnParams.setAttribute('aria-expanded', 'false');
    el.musicPopover.classList.add('hidden');
    el.btnMusic.setAttribute('aria-expanded', 'false');
    updateComparator();
  }

  function closeCompareModal() {
    el.compareModal.classList.add('hidden');
  }

  function exportPngHD() {
    const dataUrl = Scene.exportPngDataUrl();
    if (!dataUrl) {
      showToast('No se pudo capturar el lienzo 3D', 'warn');
      return;
    }
    const img = new Image();
    img.onload = () => {
      const out = document.createElement('canvas');
      out.width = img.width * 2;
      out.height = img.height * 2;
      const g = out.getContext('2d');
      g.fillStyle = '#03060f';
      g.fillRect(0, 0, out.width, out.height);
      g.drawImage(img, 0, 0, out.width, out.height);

      const tel = S.formatScaleTelemetry(state.logScale);
      g.font = 'bold 28px Inter, system-ui, sans-serif';
      g.fillStyle = 'rgba(248,250,252,0.92)';
      g.fillText(`Sandbox Cósmico · ${tel.nearest.name}`, 36, 54);
      g.font = '600 20px Inter, system-ui, sans-serif';
      g.fillStyle = 'rgba(125,211,252,0.88)';
      g.fillText(`${tel.humanLabel} · ${tel.metersLabel} · RDev × Gemini Hub`, 36, 86);

      const link = document.createElement('a');
      link.download = `cosmos-${tel.nearest.id}.png`;
      link.href = out.toDataURL('image/png');
      link.click();
      showToast('Captura PNG HD descargada');
    };
    img.src = dataUrl;
  }

  function bindEvents() {
    window.addEventListener('resize', () => Scene.resize());

    // Desbloqueo suave de audio con la primera interacción
    window.addEventListener('pointerdown', unlockAudioOnce, { once: true });

    el.scaleSlider.addEventListener('input', () => {
      unlockAudioOnce();
      stopTour();
      state.targetLogScale = Number(el.scaleSlider.value);
      updateHudTelemetry(true);
    });
    el.scaleSlider.addEventListener('change', () => persistLocalAndCloud());

    // Arrastrar = Orbitar (botón izq) o Pan (botón der)
    el.stage.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button') || ev.target.closest('.params-popover') || ev.target.closest('.landmark-card') || ev.target.closest('.sandbox-dock')) return;
      unlockAudioOnce();
      dragging = true;
      dragButton = ev.button;
      lastX = ev.clientX;
      lastY = ev.clientY;
      downX = ev.clientX;
      downY = ev.clientY;
      el.stage.classList.add('is-dragging');
      el.stage.setPointerCapture(ev.pointerId);
    });

    el.stage.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const dx = ev.clientX - lastX;
      const dy = ev.clientY - lastY;
      lastX = ev.clientX;
      lastY = ev.clientY;
      if (dragButton === 2 || ev.shiftKey) {
        Scene.panBy(dx, dy);
      } else {
        Scene.orbitBy(dx, dy);
      }
    });

    const endDrag = (ev) => {
      const wasClick = dragging && ev && Math.hypot(ev.clientX - downX, ev.clientY - downY) < 6 && ev.button === 0;
      dragging = false;
      el.stage.classList.remove('is-dragging');
      if (wasClick && typeof Scene.pickAtScreen === 'function') {
        const hit = Scene.pickAtScreen(ev.clientX, ev.clientY);
        if (hit) {
          if (A) A.select();
          openLandmarkCard(hit);
        }
      }
    };
    el.stage.addEventListener('pointerup', endDrag);
    el.stage.addEventListener('pointercancel', endDrag);
    el.stage.addEventListener('contextmenu', (ev) => ev.preventDefault());

    // Regla: en Cámara Libre SIEMPRE es vuelo libre (nunca cambia de escala por rueda/pellizco)
    el.stage.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      unlockAudioOnce();
      if (state.cameraMode === 'free') {
        Scene.dollyFree(ev.deltaY);
      } else if (ev.ctrlKey || ev.metaKey) {
        stopTour();
        const delta = Math.sign(ev.deltaY) * Math.min(0.32, Math.abs(ev.deltaY) * 0.0045);
        state.targetLogScale = Math.max(0, Math.min(MAX_SCALE, state.targetLogScale + delta));
        persistLocalAndCloud();
      } else {
        Scene.orbitBy(-ev.deltaX * 0.45, -ev.deltaY * 0.35);
      }
    }, { passive: false });

    // Pellizco táctil: vuelo libre en modo Libre, viaje por escalas en modo Guiada
    el.stage.addEventListener('touchstart', (ev) => {
      if (ev.touches.length === 2) {
        const dx = ev.touches[0].clientX - ev.touches[1].clientX;
        const dy = ev.touches[0].clientY - ev.touches[1].clientY;
        pinchDist = Math.hypot(dx, dy);
      }
    }, { passive: true });
    el.stage.addEventListener('touchmove', (ev) => {
      if (ev.touches.length === 2 && pinchDist > 0) {
        ev.preventDefault();
        const dx = ev.touches[0].clientX - ev.touches[1].clientX;
        const dy = ev.touches[0].clientY - ev.touches[1].clientY;
        const nd = Math.hypot(dx, dy);
        if (state.cameraMode === 'free') {
          Scene.dollyFree((pinchDist - nd) * 2.5);
        } else {
          stopTour();
          const diff = (pinchDist - nd) * 0.008;
          state.targetLogScale = Math.max(0, Math.min(MAX_SCALE, state.targetLogScale + diff));
        }
        pinchDist = nd;
      }
    }, { passive: false });

    // Botones header y controles
    el.btnTour.addEventListener('click', () => {
      unlockAudioOnce();
      if (A) A.click();
      if (state.tourActive) stopTour(); else startTour();
    });
    el.btnCompare.addEventListener('click', () => { unlockAudioOnce(); if (A) A.click(); openCompareModal(); });
    el.btnDockCompare.addEventListener('click', () => { unlockAudioOnce(); if (A) A.click(); openCompareModal(); });
    el.btnFit.addEventListener('click', () => {
      unlockAudioOnce();
      if (A) A.click();
      Scene.resetCamera();
      showToast('Cámara centrada');
    });
    if (el.btnRecordTour) {
      el.btnRecordTour.addEventListener('click', () => {
        unlockAudioOnce();
        if (A) A.click();
        if (recordingActive) stopTour();
        else openRecordModal();
      });
    }
    if (el.btnRecStop) {
      el.btnRecStop.addEventListener('click', () => {
        unlockAudioOnce();
        if (A) A.click();
        stopTour();
      });
    }
    if (el.btnRecordX) el.btnRecordX.addEventListener('click', closeRecordModal);
    if (el.btnRecordCancel) el.btnRecordCancel.addEventListener('click', closeRecordModal);
    if (el.btnRecordStart) el.btnRecordStart.addEventListener('click', startTourRecording);
    if (el.recAudio) el.recAudio.addEventListener('change', updateRecordFormatNote);
    if (el.scaleSelectBtn) {
      el.scaleSelectBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        unlockAudioOnce();
        const willOpen = el.scaleSelectMenu.classList.contains('hidden');
        el.scaleSelectMenu.classList.toggle('hidden', !willOpen);
        el.scaleSelectBtn.classList.toggle('is-open', willOpen);
        el.scaleSelectBtn.setAttribute('aria-expanded', String(willOpen));
        el.paramsPopover.classList.add('hidden');
        el.btnParams.setAttribute('aria-expanded', 'false');
        el.musicPopover.classList.add('hidden');
        el.btnMusic.setAttribute('aria-expanded', 'false');
      });
    }
    el.btnExportPng.addEventListener('click', () => { unlockAudioOnce(); if (A) A.click(); exportPngHD(); });

    if (el.btnCamGuided) {
      el.btnCamGuided.addEventListener('click', () => {
        unlockAudioOnce();
        state.cameraMode = 'guided';
        if (A) A.click();
        syncControlsUI();
        persistLocalAndCloud();
      });
    }
    if (el.btnCamFree) {
      el.btnCamFree.addEventListener('click', () => {
        unlockAudioOnce();
        state.cameraMode = 'free';
        if (A) A.click();
        syncControlsUI();
        persistLocalAndCloud();
        showToast('Cámara Libre: WASD/Flechas volar · Q/E subir/bajar');
      });
    }
    if (el.btnFocusLm) {
      el.btnFocusLm.addEventListener('click', () => {
        if (!state.selectedLmId) return;
        unlockAudioOnce();
        if (A) A.select();
        Scene.focusLandmark(state.selectedLmId);
      });
    }
    el.btnLabels.addEventListener('click', () => {
      unlockAudioOnce();
      state.showLabels = !state.showLabels;
      if (A) A.click();
      syncControlsUI();
      persistLocalAndCloud();
    });
    el.btnGuides.addEventListener('click', () => {
      unlockAudioOnce();
      state.showGuides = !state.showGuides;
      if (A) A.click();
      syncControlsUI();
      persistLocalAndCloud();
    });
    el.btnCloseLm.addEventListener('click', () => {
      state.selectedLmId = null;
      if (typeof Scene.setSelectedObject === 'function') Scene.setSelectedObject(null);
      el.lmCard.classList.add('hidden');
    });

    el.btnPlayPause.addEventListener('click', () => {
      unlockAudioOnce();
      state.playing = !state.playing;
      if (A) A.click();
      syncControlsUI();
    });
    el.speedGroup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.speed-btn');
      if (!btn) return;
      unlockAudioOnce();
      state.speed = Number(btn.dataset.speed) || 1;
      if (A) A.click();
      syncControlsUI();
      persistLocalAndCloud();
    });

    // Popover de parámetros
    el.btnParams.addEventListener('click', (ev) => {
      ev.stopPropagation();
      unlockAudioOnce();
      const willOpen = el.paramsPopover.classList.contains('hidden');
      el.paramsPopover.classList.toggle('hidden', !willOpen);
      el.btnParams.setAttribute('aria-expanded', String(willOpen));
      el.musicPopover.classList.add('hidden');
      el.btnMusic.setAttribute('aria-expanded', 'false');
    });
    el.btnParamsReset.addEventListener('click', () => {
      state.expansion = 1;
      state.rotation = 1;
      state.darkEnergy = 1;
      syncControlsUI();
      persistLocalAndCloud();
      showToast('Parámetros cósmicos restablecidos');
    });
    el.paramExpansion.addEventListener('input', () => {
      state.expansion = Number(el.paramExpansion.value);
      el.paramExpansionVal.textContent = state.expansion.toFixed(1) + '×';
    });
    el.paramExpansion.addEventListener('change', () => persistLocalAndCloud());
    el.paramRotation.addEventListener('input', () => {
      state.rotation = Number(el.paramRotation.value);
      el.paramRotationVal.textContent = state.rotation.toFixed(1) + '×';
    });
    el.paramRotation.addEventListener('change', () => persistLocalAndCloud());
    el.paramDark.addEventListener('input', () => {
      state.darkEnergy = Number(el.paramDark.value);
      el.paramDarkVal.textContent = state.darkEnergy.toFixed(1) + '×';
    });
    el.paramDark.addEventListener('change', () => persistLocalAndCloud());

    // Popover de música espacial
    el.btnMusic.addEventListener('click', (ev) => {
      ev.stopPropagation();
      unlockAudioOnce();
      const willOpen = el.musicPopover.classList.contains('hidden');
      el.musicPopover.classList.toggle('hidden', !willOpen);
      el.btnMusic.setAttribute('aria-expanded', String(willOpen));
      el.paramsPopover.classList.add('hidden');
      el.btnParams.setAttribute('aria-expanded', 'false');
    });
    el.btnMusicToggle.addEventListener('click', () => {
      unlockAudioOnce();
      state.musicOn = !state.musicOn;
      syncControlsUI();
      persistLocalAndCloud();
    });
    el.musicVolSlider.addEventListener('input', () => {
      unlockAudioOnce();
      state.musicVolume = Number(el.musicVolSlider.value) / 100;
      el.musicVolVal.textContent = Math.round(state.musicVolume * 100) + '%';
      if (A) A.setAmbientVolume(state.musicVolume);
    });
    el.musicVolSlider.addEventListener('change', () => persistLocalAndCloud());

    el.btnSound.addEventListener('click', () => {
      unlockAudioOnce();
      state.soundOn = !state.soundOn;
      syncControlsUI();
    });

    // Cerrar popovers al clic fuera (los modales NO se cierran al clic en el fondo)
    document.addEventListener('click', (ev) => {
      if (el.scaleDropdown && !el.scaleDropdown.contains(ev.target)) {
        closeScaleMenu();
      }
      if (!el.musicWrap.contains(ev.target)) {
        el.musicPopover.classList.add('hidden');
        el.btnMusic.setAttribute('aria-expanded', 'false');
      }
      if (!ev.target.closest('#params-popover') && !ev.target.closest('#btn-params')) {
        el.paramsPopover.classList.add('hidden');
        el.btnParams.setAttribute('aria-expanded', 'false');
      }
    });

    // Modal comparador seguro (solo X, Cerrar o Escape)
    el.btnCompareX.addEventListener('click', closeCompareModal);
    el.btnCompareClose.addEventListener('click', closeCompareModal);
    el.cmpSelectA.addEventListener('change', () => { state.cmpA = el.cmpSelectA.value; updateComparator(); persistLocalAndCloud(); });
    el.cmpSelectB.addEventListener('change', () => { state.cmpB = el.cmpSelectB.value; updateComparator(); persistLocalAndCloud(); });

    // Atajos de teclado y vuelo en Cámara Libre
    window.addEventListener('keydown', (ev) => {
      const tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const low = ev.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(low)) {
        pressedKeys.add(low);
      }

      if (ev.key === 'Escape') {
        if (el.recordModal && !el.recordModal.classList.contains('hidden')) closeRecordModal();
        else if (!el.compareModal.classList.contains('hidden')) closeCompareModal();
        else if (el.scaleSelectMenu && !el.scaleSelectMenu.classList.contains('hidden')) closeScaleMenu();
        else if (!el.paramsPopover.classList.contains('hidden')) { el.paramsPopover.classList.add('hidden'); el.btnParams.setAttribute('aria-expanded', 'false'); }
        else if (!el.musicPopover.classList.contains('hidden')) { el.musicPopover.classList.add('hidden'); el.btnMusic.setAttribute('aria-expanded', 'false'); }
        else if (!el.lmCard.classList.contains('hidden')) el.lmCard.classList.add('hidden');
        return;
      }
      if (ev.code === 'Space') {
        ev.preventDefault();
        state.playing = !state.playing;
        syncControlsUI();
      } else if (low === 'v') {
        state.cameraMode = state.cameraMode === 'free' ? 'guided' : 'free';
        if (A) A.click();
        syncControlsUI();
        persistLocalAndCloud();
        showToast(state.cameraMode === 'free' ? 'Cámara Libre activada' : 'Cámara Guiada activada');
      } else if (low === 't') {
        if (state.tourActive) stopTour(); else startTour();
      } else if (low === 'r') {
        if (recordingActive) stopTour();
        else if (el.recordModal && !el.recordModal.classList.contains('hidden')) closeRecordModal();
        else openRecordModal();
      } else if (low === 'f') {
        Scene.resetCamera();
      } else if (low === 'c') {
        if (el.compareModal.classList.contains('hidden')) openCompareModal(); else closeCompareModal();
      } else if (ev.key >= '1' && ev.key <= '9') {
        stopTour();
        jumpToScale(Number(ev.key) - 1, true);
      }
    });
    window.addEventListener('keyup', (ev) => {
      pressedKeys.delete(ev.key.toLowerCase());
    });
    window.addEventListener('blur', () => pressedKeys.clear());
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (state.tourActive) {
      const stops = activeTourStops || (S && S.TOUR_STOPS) || [];
      const cur = stops[tourStopIdx];
      if (!cur) {
        stopTour();
      } else {
        tourElapsed += dt;
        if (tourPhase === 'hold') {
          if (typeof Scene.setTourCamera === 'function') {
            Scene.setTourCamera(cur.distance, cur.pitch, cur.yawDrift * dt);
          }
          if (tourElapsed >= cur.holdSec) {
            if (tourStopIdx >= stops.length - 1) {
              stopTour();
              showToast('Tour Cósmico completado: Multiverso alcanzado');
            } else {
              tourPhase = 'travel';
              tourElapsed = 0;
              if (A) A.whoosh(1);
            }
          }
        } else {
          const next = stops[tourStopIdx + 1];
          const t = Math.min(1, tourElapsed / cur.travelSec);
          const e = easeInOutCubic(t);
          state.targetLogScale = cur.scaleIndex + (next.scaleIndex - cur.scaleIndex) * e;
          if (typeof Scene.setTourCamera === 'function') {
            const dLerp = cur.distance + (next.distance - cur.distance) * e;
            const pLerp = cur.pitch + (next.pitch - cur.pitch) * e;
            Scene.setTourCamera(dLerp, pLerp, cur.yawDrift * 0.65 * dt);
          }
          if (t >= 1) {
            tourStopIdx += 1;
            tourPhase = 'hold';
            tourElapsed = 0;
            showToast(`Tour ${tourStopIdx + 1}/${stops.length} · ${next.name}`);
          }
        }
      }
    }

    if (state.cameraMode === 'free' && pressedKeys.size > 0) {
      const fwd = (pressedKeys.has('w') || pressedKeys.has('arrowup') ? 1 : 0) - (pressedKeys.has('s') || pressedKeys.has('arrowdown') ? 1 : 0);
      const rgt = (pressedKeys.has('d') || pressedKeys.has('arrowright') ? 1 : 0) - (pressedKeys.has('a') || pressedKeys.has('arrowleft') ? 1 : 0);
      const up = (pressedKeys.has('e') ? 1 : 0) - (pressedKeys.has('q') ? 1 : 0);
      if (fwd !== 0 || rgt !== 0 || up !== 0) {
        Scene.moveFree(fwd, rgt, up, dt, pressedKeys.has('shift'));
      }
    }

    state.logScale += (state.targetLogScale - state.logScale) * 0.1;

    Scene.render(dt, state);
    if (recordingActive && window.COSMOS_RECORDER && window.COSMOS_RECORDER.isRecording()) {
      const tel = S.formatScaleTelemetry(state.logScale);
      const glCanvas = (typeof Scene.getCanvas === 'function' ? Scene.getCanvas() : null) || el.canvas3d;
      const overlay = recIncludeOverlay ? {
        color: tel.nearest.color,
        indexLabel: `${tel.nearestIdx + 1}/${S.SCALES.length}`,
        name: tel.nearest.name,
        subtitle: tel.nearest.subtitle,
        diameter: tel.humanLabel,
        lightTime: tel.lightTimeLabel,
        progress: Math.max(0, Math.min(1, state.logScale / MAX_SCALE)),
      } : null;
      window.COSMOS_RECORDER.captureFrame(glCanvas, overlay);
      if (el.recBannerText) {
        const elSec = window.COSMOS_RECORDER.getElapsedSec();
        el.recBannerText.textContent = `REC ${formatRecTime(elSec)} · Escala ${tel.nearestIdx + 1}/${S.SCALES.length} · ${tel.nearest.shortName}`;
      }
    }
    updateHudTelemetry(false);
    renderFloatingLabels();

    requestAnimationFrame(loop);
  }

  function initCloud() {
    if (!window.RDEV_CLOUD) return;
    if (el.btnAuth && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    if (typeof window.RDEV_CLOUD.fetchApp === 'function') {
      window.RDEV_CLOUD.fetchApp(APP_CLOUD_ID)
        .then((remote) => {
          if (remote && typeof remote === 'object' && Number.isFinite(Number(remote.logScale))) {
            applySavedData(remote);
            syncControlsUI();
            updateComparator();
            updateHudTelemetry(true);
          }
        })
        .catch(() => {})
        .finally(() => { cloudReady = true; });
    } else {
      cloudReady = true;
    }
  }

  function boot() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) applySavedData(JSON.parse(raw));
    } catch (_) {}

    const ok = Scene.init(el.canvas3d);
    if (!ok) {
      showToast('No se pudo inicializar WebGL / Three.js', 'warn');
      return;
    }

    renderScaleDropdown();
    populateComparator();
    syncControlsUI();
    bindEvents();
    updateHudTelemetry(true);
    initCloud();

    lastFrameTime = performance.now();
    requestAnimationFrame(loop);
  }

  boot();
})();
