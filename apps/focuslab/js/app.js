(function () {
  'use strict';

  const STORAGE_KEY = 'rdev_focuslab_v1';
  const RING_RADIUS = 114;
  const RING_CIRC = 2 * Math.PI * RING_RADIUS;
  const AUDIO = window.FOCUSLAB_AUDIO;

  const CHANNEL_ICONS = {
    rain: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/><line x1="8" y1="19" x2="8" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="16" y1="19" x2="16" y2="21"/></svg>',
    thunder: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    brown: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3l3-7 4 14 4-9 3 2h3"/></svg>',
    pink: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/></svg>',
    wind: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/></svg>',
    fire: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    night: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    space: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.34 17.66l-1.41 1.41"/><path d="M19.07 4.93l-1.41 1.41"/></svg>',
  };

  function todayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function defaultState() {
    const channels = {};
    (AUDIO ? AUDIO.CHANNELS : []).forEach((ch) => { channels[ch.id] = 0; });
    return {
      settings: {
        focusMin: 25,
        shortMin: 5,
        longMin: 15,
        cycleTarget: 4,
        autoBreaks: false,
        autoFocus: false,
        sfxEnabled: true,
      },
      audio: {
        masterVolume: 0.75,
        ambientMuted: false,
        activePreset: 'silence',
        channels,
      },
      stats: {
        date: todayKey(),
        pomosToday: 0,
        minutesToday: 0,
        cycleIndex: 1,
      },
      tasks: [],
      pinnedTaskId: null,
    };
  }

  let state = defaultState();
  let phase = 'focus'; // 'focus' | 'short' | 'long'
  let running = false;
  let totalMs = state.settings.focusMin * 60 * 1000;
  let remainingMs = totalMs;
  let endTimestamp = 0;
  let timerInterval = null;
  let vizRaf = null;
  let vizPhase = 0;

  const el = {
    toastContainer: document.getElementById('toast-container'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    hdrIconPlay: document.getElementById('hdr-icon-play'),
    hdrIconPause: document.getElementById('hdr-icon-pause'),
    hdrToggleLabel: document.getElementById('hdr-toggle-label'),
    btnTimerReset: document.getElementById('btn-timer-reset'),
    btnTimerSkip: document.getElementById('btn-timer-skip'),
    btnSettings: document.getElementById('btn-settings'),
    btnAmbientMute: document.getElementById('btn-ambient-mute'),
    ambientOnIcon: document.getElementById('ambient-on-icon'),
    ambientOffIcon: document.getElementById('ambient-off-icon'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    btnAuth: document.getElementById('rdev-auth-btn'),

    phaseTabs: document.querySelectorAll('.phase-tab'),
    progressCircle: document.getElementById('timer-progress-circle'),
    gradStop1: document.getElementById('grad-stop-1'),
    gradStop2: document.getElementById('grad-stop-2'),
    timerPhaseLabel: document.getElementById('timer-phase-label'),
    timerDisplay: document.getElementById('timer-display'),
    timerCycleSub: document.getElementById('timer-cycle-sub'),

    activeTaskBanner: document.getElementById('active-task-banner'),
    activeTaskTitle: document.getElementById('active-task-title'),
    activeTaskPomo: document.getElementById('active-task-pomo'),

    btnStageToggle: document.getElementById('btn-stage-toggle'),
    stageIconPlay: document.getElementById('stage-icon-play'),
    stageIconPause: document.getElementById('stage-icon-pause'),
    stageToggleLabel: document.getElementById('stage-toggle-label'),
    btnStageReset: document.getElementById('btn-stage-reset'),
    btnStageSkip: document.getElementById('btn-stage-skip'),
    btnAdd5: document.getElementById('btn-add-5min'),

    vizCanvas: document.getElementById('audio-visualizer'),
    vizStatus: document.getElementById('viz-status'),

    statPomos: document.getElementById('stat-pomos'),
    statMinutes: document.getElementById('stat-minutes'),
    statCycle: document.getElementById('stat-cycle'),

    masterSlider: document.getElementById('master-vol-slider'),
    masterVal: document.getElementById('master-vol-val'),
    presetsWrap: document.getElementById('sound-presets'),
    mixerGrid: document.getElementById('mixer-grid'),

    taskForm: document.getElementById('task-form'),
    taskInput: document.getElementById('task-input'),
    taskEstInput: document.getElementById('task-est-input'),
    taskList: document.getElementById('task-list'),
    taskSummary: document.getElementById('task-summary'),
    btnClearDone: document.getElementById('btn-clear-done'),

    settingsModal: document.getElementById('settings-modal'),
    btnSettingsX: document.getElementById('btn-settings-x'),
    btnSettingsCancel: document.getElementById('btn-settings-cancel'),
    btnSettingsSave: document.getElementById('btn-settings-save'),
    setFocusMin: document.getElementById('set-focus-min'),
    setShortMin: document.getElementById('set-short-min'),
    setLongMin: document.getElementById('set-long-min'),
    setCycleTarget: document.getElementById('set-cycle-target'),
    toggleAutoBreaks: document.getElementById('toggle-auto-breaks'),
    toggleAutoFocus: document.getElementById('toggle-auto-focus'),
    toggleSfxChime: document.getElementById('toggle-sfx-chime'),
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(msg, tone) {
    if (!el.toastContainer) return;
    const node = document.createElement('div');
    const border = tone === 'success'
      ? 'border-emerald-400/50 text-emerald-100'
      : tone === 'warn'
        ? 'border-amber-400/50 text-amber-100'
        : 'border-cyan-400/45 text-cyan-100';
    node.className = `px-4 py-2.5 rounded-2xl bg-slate-950/95 border ${border} text-xs font-bold shadow-xl backdrop-blur-md transition-all duration-200`;
    node.textContent = msg;
    el.toastContainer.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(-6px)';
      setTimeout(() => node.remove(), 220);
    }, 2800);
  }

  function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;

    const s = raw.settings || {};
    base.settings.focusMin = clampInt(s.focusMin, 1, 90, 25);
    base.settings.shortMin = clampInt(s.shortMin, 1, 30, 5);
    base.settings.longMin = clampInt(s.longMin, 5, 60, 15);
    base.settings.cycleTarget = clampInt(s.cycleTarget, 2, 8, 4);
    base.settings.autoBreaks = Boolean(s.autoBreaks);
    base.settings.autoFocus = Boolean(s.autoFocus);
    base.settings.sfxEnabled = s.sfxEnabled !== false;

    const a = raw.audio || {};
    base.audio.masterVolume = clampNum(a.masterVolume, 0, 1, 0.75);
    base.audio.ambientMuted = Boolean(a.ambientMuted);
    base.audio.activePreset = typeof a.activePreset === 'string' ? a.activePreset : 'custom';
    if (a.channels && typeof a.channels === 'object') {
      Object.keys(base.audio.channels).forEach((k) => {
        base.audio.channels[k] = clampNum(a.channels[k], 0, 1, 0);
      });
    }

    const st = raw.stats || {};
    if (st.date === todayKey()) {
      base.stats.date = st.date;
      base.stats.pomosToday = clampInt(st.pomosToday, 0, 999, 0);
      base.stats.minutesToday = clampInt(st.minutesToday, 0, 9999, 0);
      base.stats.cycleIndex = clampInt(st.cycleIndex, 1, base.settings.cycleTarget, 1);
    }

    if (Array.isArray(raw.tasks)) {
      base.tasks = raw.tasks
        .filter((t) => t && typeof t.text === 'string' && t.text.trim())
        .slice(0, 100)
        .map((t) => ({
          id: String(t.id || ('t_' + Math.random().toString(36).slice(2, 9))),
          text: t.text.trim().slice(0, 120),
          est: clampInt(t.est, 1, 8, 1),
          donePomos: clampInt(t.donePomos, 0, 99, 0),
          done: Boolean(t.done),
        }));
    }

    base.pinnedTaskId = base.tasks.some((t) => t.id === raw.pinnedTaskId)
      ? raw.pinnedTaskId
      : null;

    return base;
  }

  function clampInt(v, min, max, fallback) {
    const n = parseInt(v, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function clampNum(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function buildPayload() {
    return {
      updatedAt: new Date().toISOString(),
      settings: state.settings,
      audio: state.audio,
      stats: state.stats,
      tasks: state.tasks,
      pinnedTaskId: state.pinnedTaskId,
    };
  }

  function saveState(syncCloud) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(buildPayload()));
    } catch (_) {}
    if (syncCloud !== false && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
      window.RDEV_CLOUD.scheduleAutoSave('focuslab', () => buildPayload(), null, 1500);
    }
  }

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        state = normalizeState(JSON.parse(raw));
      }
    } catch (_) {}
  }

  function checkDailyRollover() {
    const nowKey = todayKey();
    if (state.stats.date !== nowKey) {
      state.stats = {
        date: nowKey,
        pomosToday: 0,
        minutesToday: 0,
        cycleIndex: 1,
      };
      saveState(false);
    }
  }

  function getPhaseDurationMs(p) {
    if (p === 'short') return state.settings.shortMin * 60 * 1000;
    if (p === 'long') return state.settings.longMin * 60 * 1000;
    return state.settings.focusMin * 60 * 1000;
  }

  function getPhaseMeta(p) {
    if (p === 'short') {
      return { label: 'Descanso corto', grad1: '#34d399', grad2: '#2dd4bf', cls: 'phase-short' };
    }
    if (p === 'long') {
      return { label: 'Descanso largo', grad1: '#a78bfa', grad2: '#38bdf8', cls: 'phase-long' };
    }
    return { label: 'Sesión de enfoque', grad1: '#22d3ee', grad2: '#818cf8', cls: 'phase-focus' };
  }

  function formatMMSS(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  function updateDocumentTitle() {
    const t = formatMMSS(remainingMs);
    const label = phase === 'focus' ? 'Enfoque' : phase === 'short' ? 'Desc. corto' : 'Desc. largo';
    if (running || remainingMs !== totalMs) {
      document.title = `${t} · ${label} · FocusLab`;
    } else {
      document.title = 'FocusLab v1.0 · Pomodoro & Ambient · RDev × Gemini • Hub';
    }
  }

  function renderTimer() {
    const meta = getPhaseMeta(phase);
    document.body.classList.remove('phase-focus', 'phase-short', 'phase-long');
    document.body.classList.add(meta.cls);
    document.body.classList.toggle('is-running', running);

    if (el.gradStop1) el.gradStop1.setAttribute('stop-color', meta.grad1);
    if (el.gradStop2) el.gradStop2.setAttribute('stop-color', meta.grad2);
    if (el.timerPhaseLabel) el.timerPhaseLabel.textContent = meta.label;
    if (el.timerDisplay) el.timerDisplay.textContent = formatMMSS(remainingMs);
    if (el.timerCycleSub) el.timerCycleSub.textContent = `Ciclo ${state.stats.cycleIndex} de ${state.settings.cycleTarget}`;

    if (el.progressCircle) {
      el.progressCircle.setAttribute('stroke-dasharray', String(RING_CIRC));
      const fraction = totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
      el.progressCircle.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - fraction)));
    }

    el.phaseTabs.forEach((tab) => {
      const active = tab.dataset.phase === phase;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (el.hdrToggleLabel) el.hdrToggleLabel.textContent = running ? 'Pausar' : 'Iniciar';
    if (el.hdrIconPlay) el.hdrIconPlay.classList.toggle('hidden', running);
    if (el.hdrIconPause) el.hdrIconPause.classList.toggle('hidden', !running);
    if (el.stageToggleLabel) el.stageToggleLabel.textContent = running ? 'Pausar' : 'Iniciar';
    if (el.stageIconPlay) el.stageIconPlay.classList.toggle('hidden', running);
    if (el.stageIconPause) el.stageIconPause.classList.toggle('hidden', !running);

    if (el.statPomos) el.statPomos.textContent = String(state.stats.pomosToday);
    if (el.statMinutes) el.statMinutes.textContent = String(state.stats.minutesToday);
    if (el.statCycle) el.statCycle.textContent = `${state.stats.cycleIndex}/${state.settings.cycleTarget}`;

    updateDocumentTitle();
  }

  function startTimer() {
    if (running) return;
    if (AUDIO) AUDIO.unlock();
    if (remainingMs <= 0) {
      totalMs = getPhaseDurationMs(phase);
      remainingMs = totalMs;
    }
    running = true;
    endTimestamp = Date.now() + remainingMs;
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(tickTimer, 250);
    if (AUDIO) AUDIO.click();
    renderTimer();
  }

  function pauseTimer() {
    if (!running) return;
    running = false;
    remainingMs = Math.max(0, endTimestamp - Date.now());
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (AUDIO) AUDIO.click();
    renderTimer();
  }

  function toggleTimer() {
    if (running) pauseTimer();
    else startTimer();
  }

  function resetTimer() {
    running = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    totalMs = getPhaseDurationMs(phase);
    remainingMs = totalMs;
    if (AUDIO) AUDIO.click();
    renderTimer();
  }

  function switchPhase(nextPhase, autoStart) {
    phase = nextPhase;
    running = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    totalMs = getPhaseDurationMs(phase);
    remainingMs = totalMs;
    renderTimer();
    if (autoStart) startTimer();
  }

  function addFiveMinutes() {
    const delta = 5 * 60 * 1000;
    totalMs += delta;
    remainingMs += delta;
    if (running) endTimestamp += delta;
    if (AUDIO) AUDIO.click();
    renderTimer();
    showToast('+5 minutos añadidos a la fase actual', 'info');
  }

  function completeCurrentPhase(manualSkip) {
    checkDailyRollover();
    const finishedPhase = phase;
    running = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }

    let nextPhase = 'focus';
    if (finishedPhase === 'focus') {
      if (!manualSkip) {
        state.stats.pomosToday += 1;
        state.stats.minutesToday += state.settings.focusMin;
        if (state.pinnedTaskId) {
          const task = state.tasks.find((t) => t.id === state.pinnedTaskId);
          if (task) task.donePomos += 1;
        }
        renderTasks();
      }
      if (state.stats.cycleIndex >= state.settings.cycleTarget) {
        nextPhase = 'long';
      } else {
        nextPhase = 'short';
      }
      if (!manualSkip) {
        showToast(nextPhase === 'long' ? 'Ciclo completado. Descanso largo.' : 'Pomodoro completado. Toma un descanso.', 'success');
      }
    } else {
      if (finishedPhase === 'long') {
        state.stats.cycleIndex = 1;
      } else {
        state.stats.cycleIndex = Math.min(state.settings.cycleTarget, state.stats.cycleIndex + 1);
      }
      nextPhase = 'focus';
      if (!manualSkip) {
        showToast('Descanso terminado. Hora de volver al enfoque.', 'info');
      }
    }

    if (!manualSkip && AUDIO) {
      AUDIO.chime(finishedPhase);
    }

    saveState(true);
    const shouldAuto = nextPhase === 'focus' ? state.settings.autoFocus : state.settings.autoBreaks;
    switchPhase(nextPhase, !manualSkip && shouldAuto);
  }

  function tickTimer() {
    if (!running) return;
    const nowLeft = Math.max(0, endTimestamp - Date.now());
    remainingMs = nowLeft;
    renderTimer();
    if (nowLeft <= 0) {
      completeCurrentPhase(false);
    }
  }

  // =========================================================================
  // MEZCLADOR AMBIENTAL
  // =========================================================================
  function renderAudioControls() {
    const pct = Math.round(state.audio.masterVolume * 100);
    if (el.masterSlider) el.masterSlider.value = String(pct);
    if (el.masterVal) el.masterVal.textContent = `${pct}%`;

    const muted = state.audio.ambientMuted;
    if (el.btnAmbientMute) {
      el.btnAmbientMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
      el.btnAmbientMute.classList.toggle('bg-cyan-500/15', !muted);
      el.btnAmbientMute.classList.toggle('border-cyan-400/40', !muted);
      el.btnAmbientMute.classList.toggle('text-cyan-200', !muted);
      el.btnAmbientMute.classList.toggle('bg-slate-900/90', muted);
      el.btnAmbientMute.classList.toggle('border-slate-700/80', muted);
      el.btnAmbientMute.classList.toggle('text-slate-400', muted);
    }
    if (el.ambientOnIcon) el.ambientOnIcon.classList.toggle('hidden', muted);
    if (el.ambientOffIcon) el.ambientOffIcon.classList.toggle('hidden', !muted);

    const sfxOn = state.settings.sfxEnabled;
    if (el.btnSound) {
      el.btnSound.setAttribute('aria-pressed', sfxOn ? 'true' : 'false');
      el.btnSound.classList.toggle('text-emerald-300', sfxOn);
      el.btnSound.classList.toggle('text-slate-500', !sfxOn);
    }
    if (el.soundOnIcon) el.soundOnIcon.classList.toggle('hidden', !sfxOn);
    if (el.soundOffIcon) el.soundOffIcon.classList.toggle('hidden', sfxOn);

    if (AUDIO) {
      AUDIO.setMasterVolume(state.audio.masterVolume);
      AUDIO.setAmbientMuted(state.audio.ambientMuted);
      AUDIO.setSfxEnabled(state.settings.sfxEnabled);
    }
  }

  function renderPresets() {
    if (!el.presetsWrap || !AUDIO) return;
    el.presetsWrap.innerHTML = AUDIO.SOUND_PRESETS.map((p) => {
      const active = state.audio.activePreset === p.id;
      return `<button type="button" class="preset-chip ${active ? 'is-active' : ''}" data-preset="${escapeHtml(p.id)}">${escapeHtml(p.label)}</button>`;
    }).join('');
  }

  function renderMixerChannels() {
    if (!el.mixerGrid || !AUDIO) return;
    el.mixerGrid.innerHTML = AUDIO.CHANNELS.map((ch) => {
      const v = state.audio.channels[ch.id] || 0;
      const pct = Math.round(v * 100);
      const active = v > 0.005;
      const iconSvg = CHANNEL_ICONS[ch.id] || '';
      return `
        <div class="mixer-channel ${active ? 'is-active' : ''}" data-channel-card="${escapeHtml(ch.id)}">
          <div class="flex items-center gap-2.5 mb-2">
            <button type="button" class="mixer-icon-box" data-channel-toggle="${escapeHtml(ch.id)}" title="Activar o silenciar ${escapeHtml(ch.label)}" aria-label="${escapeHtml(ch.label)}">
              ${iconSvg}
            </button>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold text-slate-100 truncate">${escapeHtml(ch.label)}</span>
                <span class="text-[10.5px] font-bold text-cyan-200 tabular-nums" data-channel-pct="${escapeHtml(ch.id)}">${pct}%</span>
              </div>
              <p class="text-[10px] text-slate-400 truncate">${escapeHtml(ch.desc)}</p>
            </div>
          </div>
          <input type="range" min="0" max="100" step="1" value="${pct}" class="fl-slider" data-channel-slider="${escapeHtml(ch.id)}" aria-label="Volumen de ${escapeHtml(ch.label)}" />
        </div>
      `;
    }).join('');
  }

  function updateChannelUI(id, val) {
    if (!el.mixerGrid) return;
    const pct = Math.round(val * 100);
    const card = el.mixerGrid.querySelector(`[data-channel-card="${id}"]`);
    const pctEl = el.mixerGrid.querySelector(`[data-channel-pct="${id}"]`);
    const slider = el.mixerGrid.querySelector(`[data-channel-slider="${id}"]`);
    if (card) card.classList.toggle('is-active', val > 0.005);
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (slider && slider.value !== String(pct)) slider.value = String(pct);
  }

  function applySoundPreset(presetId) {
    if (!AUDIO) return;
    const preset = AUDIO.SOUND_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    state.audio.activePreset = presetId;
    if (presetId !== 'silence') {
      state.audio.ambientMuted = false;
      AUDIO.setAmbientMuted(false);
    }

    AUDIO.CHANNELS.forEach((ch) => {
      const nextVol = preset.levels[ch.id] || 0;
      state.audio.channels[ch.id] = nextVol;
      AUDIO.setChannelVolume(ch.id, nextVol);
      updateChannelUI(ch.id, nextVol);
    });

    if (presetId !== 'silence') AUDIO.unlock();
    AUDIO.click();
    renderAudioControls();
    renderPresets();
    saveState(true);
  }

  function applyAudioLevelsFromState() {
    if (!AUDIO) return;
    AUDIO.setMasterVolume(state.audio.masterVolume);
    AUDIO.setAmbientMuted(state.audio.ambientMuted);
    AUDIO.setSfxEnabled(state.settings.sfxEnabled);
    AUDIO.CHANNELS.forEach((ch) => {
      AUDIO.setChannelVolume(ch.id, state.audio.channels[ch.id] || 0);
    });
  }

  // =========================================================================
  // VISUALIZADOR EN VIVO
  // =========================================================================
  function startVisualizer() {
    const canvas = el.vizCanvas;
    if (!canvas) return;
    const c = canvas.getContext('2d');
    if (!c) return;
    const freqData = new Uint8Array(64);

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(100, Math.round(rect.width * dpr));
      const h = Math.max(40, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function frame() {
      resize();
      const w = canvas.width;
      const h = canvas.height;
      c.clearRect(0, 0, w, h);

      const hasAudio = AUDIO ? AUDIO.getVisualizerData(freqData) : false;
      if (el.vizStatus) {
        el.vizStatus.textContent = hasAudio ? 'Audio activo' : 'En reposo';
        el.vizStatus.className = hasAudio ? 'text-cyan-300 font-bold' : 'text-slate-500 font-semibold';
      }

      const barCount = 36;
      const gap = w * 0.008;
      const barW = (w - gap * (barCount + 1)) / barCount;
      vizPhase += hasAudio ? 0.09 : 0.032;

      const grad = c.createLinearGradient(0, 0, w, 0);
      if (phase === 'short') {
        grad.addColorStop(0, '#34d399');
        grad.addColorStop(1, '#2dd4bf');
      } else if (phase === 'long') {
        grad.addColorStop(0, '#a78bfa');
        grad.addColorStop(1, '#38bdf8');
      } else {
        grad.addColorStop(0, '#22d3ee');
        grad.addColorStop(0.55, '#818cf8');
        grad.addColorStop(1, '#34d399');
      }
      c.fillStyle = grad;

      for (let i = 0; i < barCount; i += 1) {
        let norm;
        if (hasAudio) {
          const bin = Math.min(freqData.length - 1, Math.floor((i / barCount) * 42));
          norm = Math.max(0.08, freqData[bin] / 255);
        } else {
          norm = 0.1 + 0.07 * Math.sin(vizPhase + i * 0.34) * Math.sin(vizPhase * 0.6 + i * 0.12);
        }
        const barH = Math.max(4, norm * (h * 0.78));
        const x = gap + i * (barW + gap);
        const y = (h - barH) / 2;
        const r = Math.min(barW / 2, barH / 2, 4);
        c.beginPath();
        if (c.roundRect) {
          c.roundRect(x, y, barW, barH, r);
        } else {
          c.rect(x, y, barW, barH);
        }
        c.globalAlpha = hasAudio ? 0.88 : 0.34;
        c.fill();
      }
      c.globalAlpha = 1;
      vizRaf = requestAnimationFrame(frame);
    }

    if (vizRaf) cancelAnimationFrame(vizRaf);
    vizRaf = requestAnimationFrame(frame);
  }

  // =========================================================================
  // LISTA DE TAREAS
  // =========================================================================
  function renderTasks() {
    if (!el.taskList) return;

    const pinned = state.tasks.find((t) => t.id === state.pinnedTaskId);
    if (el.activeTaskBanner && el.activeTaskTitle && el.activeTaskPomo) {
      if (pinned) {
        el.activeTaskBanner.classList.remove('is-empty');
        el.activeTaskTitle.textContent = pinned.text;
        el.activeTaskPomo.textContent = `${pinned.donePomos}/${pinned.est}`;
        el.activeTaskPomo.classList.remove('hidden');
      } else {
        el.activeTaskBanner.classList.add('is-empty');
        el.activeTaskTitle.textContent = 'Fija una tarea en la lista para seguir su progreso';
        el.activeTaskPomo.classList.add('hidden');
      }
    }

    if (state.tasks.length === 0) {
      el.taskList.innerHTML = '<div class="py-6 text-center text-xs text-slate-500 font-medium border border-dashed border-slate-800 rounded-2xl">Sin tareas aún. Añade lo que vas a trabajar en esta sesión.</div>';
    } else {
      el.taskList.innerHTML = state.tasks.map((t) => {
        const isPinned = t.id === state.pinnedTaskId;
        return `
          <div class="task-row ${isPinned ? 'is-pinned' : ''} ${t.done ? 'is-done' : ''}" data-task-id="${escapeHtml(t.id)}">
            <button type="button" class="task-check" data-task-action="check" aria-label="Marcar completada">
              <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <div class="flex-1 min-w-0">
              <div class="text-xs sm:text-sm font-bold text-slate-100 truncate ${t.done ? 'line-through text-slate-400' : ''}">${escapeHtml(t.text)}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700/80 text-[10.5px] font-extrabold text-cyan-200 tabular-nums shrink-0">${t.donePomos}/${t.est}</span>
            <button type="button" class="w-7 h-7 rounded-lg inline-flex items-center justify-center border ${isPinned ? 'bg-cyan-500/20 border-cyan-400/55 text-cyan-200' : 'bg-slate-900 border-slate-700/75 text-slate-400 hover:text-cyan-200'} transition shrink-0" data-task-action="pin" title="${isPinned ? 'Desfijar tarea' : 'Fijar como tarea activa'}" aria-label="Fijar tarea">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button type="button" class="w-7 h-7 rounded-lg inline-flex items-center justify-center bg-slate-900 border border-slate-700/75 text-slate-400 hover:text-rose-300 hover:border-rose-400/45 transition shrink-0" data-task-action="del" title="Eliminar tarea" aria-label="Eliminar tarea">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        `;
      }).join('');
    }

    const doneCount = state.tasks.filter((t) => t.done).length;
    if (el.taskSummary) {
      el.taskSummary.textContent = `${state.tasks.length} ${state.tasks.length === 1 ? 'tarea' : 'tareas'} · ${doneCount} ${doneCount === 1 ? 'completada' : 'completadas'}`;
    }
    if (el.btnClearDone) {
      el.btnClearDone.disabled = doneCount === 0;
    }
  }

  // =========================================================================
  // MODAL DE CONFIGURACIÓN (SEGURO)
  // =========================================================================
  function setSwitchState(btn, on) {
    if (!btn) return;
    btn.classList.toggle('is-on', Boolean(on));
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  function openSettingsModal() {
    if (!el.settingsModal) return;
    if (el.setFocusMin) el.setFocusMin.value = String(state.settings.focusMin);
    if (el.setShortMin) el.setShortMin.value = String(state.settings.shortMin);
    if (el.setLongMin) el.setLongMin.value = String(state.settings.longMin);
    if (el.setCycleTarget) el.setCycleTarget.value = String(state.settings.cycleTarget);
    setSwitchState(el.toggleAutoBreaks, state.settings.autoBreaks);
    setSwitchState(el.toggleAutoFocus, state.settings.autoFocus);
    setSwitchState(el.toggleSfxChime, state.settings.sfxEnabled);
    el.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    if (!el.settingsModal) return;
    el.settingsModal.classList.add('hidden');
  }

  function saveSettingsFromModal() {
    state.settings.focusMin = clampInt(el.setFocusMin.value, 1, 90, 25);
    state.settings.shortMin = clampInt(el.setShortMin.value, 1, 30, 5);
    state.settings.longMin = clampInt(el.setLongMin.value, 5, 60, 15);
    state.settings.cycleTarget = clampInt(el.setCycleTarget.value, 2, 8, 4);
    state.settings.autoBreaks = el.toggleAutoBreaks.classList.contains('is-on');
    state.settings.autoFocus = el.toggleAutoFocus.classList.contains('is-on');
    state.settings.sfxEnabled = el.toggleSfxChime.classList.contains('is-on');
    state.stats.cycleIndex = Math.min(state.stats.cycleIndex, state.settings.cycleTarget);

    if (!running) {
      totalMs = getPhaseDurationMs(phase);
      remainingMs = totalMs;
    }

    renderAudioControls();
    renderTimer();
    saveState(true);
    closeSettingsModal();
    if (AUDIO) AUDIO.click();
    showToast('Configuración guardada', 'success');
  }

  // =========================================================================
  // EVENTOS
  // =========================================================================
  function bindEvents() {
    [el.btnTimerToggle, el.btnStageToggle].forEach((b) => {
      if (b) b.addEventListener('click', toggleTimer);
    });
    [el.btnTimerReset, el.btnStageReset].forEach((b) => {
      if (b) b.addEventListener('click', resetTimer);
    });
    [el.btnTimerSkip, el.btnStageSkip].forEach((b) => {
      if (b) b.addEventListener('click', () => {
        if (AUDIO) AUDIO.click();
        completeCurrentPhase(true);
      });
    });
    if (el.btnAdd5) el.btnAdd5.addEventListener('click', addFiveMinutes);

    el.phaseTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const p = tab.dataset.phase;
        if (p && p !== phase) {
          if (AUDIO) AUDIO.click();
          switchPhase(p, false);
        }
      });
    });

    if (el.btnAmbientMute) {
      el.btnAmbientMute.addEventListener('click', () => {
        state.audio.ambientMuted = !state.audio.ambientMuted;
        renderAudioControls();
        if (!state.audio.ambientMuted && AUDIO) AUDIO.unlock();
        saveState(true);
      });
    }

    if (el.btnSound) {
      el.btnSound.addEventListener('click', () => {
        state.settings.sfxEnabled = !state.settings.sfxEnabled;
        renderAudioControls();
        if (state.settings.sfxEnabled && AUDIO) AUDIO.click();
        saveState(true);
      });
    }

    if (el.masterSlider) {
      el.masterSlider.addEventListener('input', () => {
        const v = clampNum(el.masterSlider.value, 0, 100, 75) / 100;
        state.audio.masterVolume = v;
        if (el.masterVal) el.masterVal.textContent = `${Math.round(v * 100)}%`;
        if (AUDIO) {
          AUDIO.unlock();
          AUDIO.setMasterVolume(v);
        }
        saveState(true);
      });
    }

    if (el.presetsWrap) {
      el.presetsWrap.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-preset]');
        if (!btn) return;
        applySoundPreset(btn.dataset.preset);
      });
    }

    if (el.mixerGrid) {
      el.mixerGrid.addEventListener('input', (ev) => {
        const slider = ev.target.closest('[data-channel-slider]');
        if (!slider) return;
        const id = slider.dataset.channelSlider;
        const v = clampNum(slider.value, 0, 100, 0) / 100;
        state.audio.channels[id] = v;
        state.audio.activePreset = 'custom';
        if (AUDIO) {
          AUDIO.setChannelVolume(id, v);
          if (v > 0 && state.audio.ambientMuted) {
            state.audio.ambientMuted = false;
            renderAudioControls();
          }
        }
        updateChannelUI(id, v);
        renderPresets();
        saveState(true);
      });

      el.mixerGrid.addEventListener('click', (ev) => {
        const toggle = ev.target.closest('[data-channel-toggle]');
        if (!toggle) return;
        const id = toggle.dataset.channelToggle;
        const cur = state.audio.channels[id] || 0;
        const next = cur > 0.01 ? 0 : 0.5;
        state.audio.channels[id] = next;
        state.audio.activePreset = 'custom';
        if (AUDIO) {
          AUDIO.setChannelVolume(id, next);
          AUDIO.click();
        }
        updateChannelUI(id, next);
        renderPresets();
        saveState(true);
      });
    }

    if (el.taskForm) {
      el.taskForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const text = (el.taskInput.value || '').trim();
        if (!text) return;
        const est = clampInt(el.taskEstInput.value, 1, 8, 2);
        const task = {
          id: 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          text: text.slice(0, 120),
          est,
          donePomos: 0,
          done: false,
        };
        state.tasks.unshift(task);
        if (!state.pinnedTaskId) state.pinnedTaskId = task.id;
        el.taskInput.value = '';
        renderTasks();
        saveState(true);
        if (AUDIO) AUDIO.click();
      });
    }

    if (el.taskList) {
      el.taskList.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-task-action]');
        if (!btn) return;
        const row = btn.closest('[data-task-id]');
        if (!row) return;
        const id = row.dataset.taskId;
        const task = state.tasks.find((t) => t.id === id);
        if (!task) return;
        const action = btn.dataset.taskAction;

        if (action === 'check') {
          task.done = !task.done;
          if (task.done && state.pinnedTaskId === id) {
            const nextUndone = state.tasks.find((t) => !t.done && t.id !== id);
            state.pinnedTaskId = nextUndone ? nextUndone.id : null;
          }
        } else if (action === 'pin') {
          state.pinnedTaskId = state.pinnedTaskId === id ? null : id;
        } else if (action === 'del') {
          state.tasks = state.tasks.filter((t) => t.id !== id);
          if (state.pinnedTaskId === id) state.pinnedTaskId = null;
        }
        if (AUDIO) AUDIO.click();
        renderTasks();
        saveState(true);
      });
    }

    if (el.btnClearDone) {
      el.btnClearDone.addEventListener('click', () => {
        state.tasks = state.tasks.filter((t) => !t.done);
        if (state.pinnedTaskId && !state.tasks.some((t) => t.id === state.pinnedTaskId)) {
          state.pinnedTaskId = null;
        }
        if (AUDIO) AUDIO.click();
        renderTasks();
        saveState(true);
      });
    }

    // Settings Modal (NO backdrop click close)
    if (el.btnSettings) el.btnSettings.addEventListener('click', openSettingsModal);
    if (el.btnSettingsX) el.btnSettingsX.addEventListener('click', closeSettingsModal);
    if (el.btnSettingsCancel) el.btnSettingsCancel.addEventListener('click', closeSettingsModal);
    if (el.btnSettingsSave) el.btnSettingsSave.addEventListener('click', saveSettingsFromModal);

    [el.toggleAutoBreaks, el.toggleAutoFocus, el.toggleSfxChime].forEach((sw) => {
      if (!sw) return;
      sw.addEventListener('click', () => {
        const next = !sw.classList.contains('is-on');
        setSwitchState(sw, next);
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (ev) => {
      const modalOpen = el.settingsModal && !el.settingsModal.classList.contains('hidden');
      if (ev.key === 'Escape' && modalOpen) {
        closeSettingsModal();
        return;
      }
      if (modalOpen) return;

      const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (ev.target && ev.target.isContentEditable)) {
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      if (ev.code === 'Space') {
        ev.preventDefault();
        toggleTimer();
      } else if (ev.key === 'r' || ev.key === 'R') {
        resetTimer();
      } else if (ev.key === 'm' || ev.key === 'M') {
        state.audio.ambientMuted = !state.audio.ambientMuted;
        renderAudioControls();
        if (!state.audio.ambientMuted && AUDIO) AUDIO.unlock();
        saveState(true);
      } else if (ev.key === '1') {
        switchPhase('focus', false);
      } else if (ev.key === '2') {
        switchPhase('short', false);
      } else if (ev.key === '3') {
        switchPhase('long', false);
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && running) tickTimer();
    });
  }

  function initCloud() {
    if (!window.RDEV_CLOUD) return;
    if (el.btnAuth && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, null, { variant: 'header' });
    }
    if (typeof window.RDEV_CLOUD.fetchApp === 'function') {
      window.RDEV_CLOUD.fetchApp('focuslab').then((res) => {
        const remote = res && res.data ? res.data : res;
        if (!remote || typeof remote !== 'object') return;
        const localRaw = localStorage.getItem(STORAGE_KEY);
        let localTs = 0;
        if (localRaw) {
          try { localTs = Date.parse(JSON.parse(localRaw).updatedAt || '') || 0; } catch (_) {}
        }
        const remoteTs = Date.parse(remote.updatedAt || '') || 0;
        if (remoteTs > localTs && (remote.settings || remote.tasks || remote.audio)) {
          state = normalizeState(remote);
          if (!running) {
            totalMs = getPhaseDurationMs(phase);
            remainingMs = totalMs;
          }
          renderAudioControls();
          renderPresets();
          renderMixerChannels();
          renderTasks();
          renderTimer();
          applyAudioLevelsFromState();
          saveState(false);
        }
      }).catch(() => {});
    }
  }

  function init() {
    loadLocalState();
    checkDailyRollover();
    totalMs = getPhaseDurationMs(phase);
    remainingMs = totalMs;
    renderAudioControls();
    renderPresets();
    renderMixerChannels();
    renderTasks();
    renderTimer();
    if (AUDIO && typeof AUDIO.setInitialLevels === 'function') {
      AUDIO.setInitialLevels(state.audio.channels);
    }
    bindEvents();
    startVisualizer();
    initCloud();
  }

  init();
})();
