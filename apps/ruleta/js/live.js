/**
 * =========================================================================
 * RULETA UNIVERSAL v4.0 · SALA EN VIVO PARA ESPECTADORES (live.js)
 * - Escucha BroadcastChannel + localStorage para latencia cero en el mismo navegador
 * - Consulta Google Sheets rdev-db-v2 (action=room_get) cada 3s para espectadores remotos
 * - Reproduce animaciones de giro sincronizadas, confeti y audio opcional
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.RULETA_AUDIO;
  const WHEEL = window.RULETA_WHEEL;
  const STORAGE = window.RULETA_STORAGE;

  if (!AUDIO || !WHEEL || !STORAGE) return;

  const MAX_WHEELS = STORAGE.MAX_WHEELS || 8;
  const GROUP_LABELS = ['A', 'B', 'C', 'D'];
  const POLL_FAST_MS = 450;
  const POLL_IDLE_MS = 1400;
  const POLL_LOCAL_FALLBACK_MS = 4000;

  const state = {
    roomCode: '',
    appTitle: 'Ruleta en Vivo',
    wheelCount: 1,
    combineAllWheels: false,
    spinSpeed: 'normal',
    visualTheme: 'studio',
    wheelMaterial: 'classic',
    customPalette: STORAGE.normalizeCustomPalette(null),
    gameFinished: false,
    wheels: Array.from({ length: MAX_WHEELS }, (_, i) => STORAGE.createDefaultWheel(i)),
    results: [],
    angles: Array.from({ length: MAX_WHEELS }, () => 0),
    highlights: Array.from({ length: MAX_WHEELS }, () => -1),
    pointers: Array.from({ length: MAX_WHEELS }, () => ({ angle: 0, vel: 0 })),
    anims: Array.from({ length: MAX_WHEELS }, () => ({ active: false, start: 0, target: 0, duration: 0, done: true, lastIdx: -1 })),
    isSpinning: false,
    isCelebrating: false,
    celebrationStart: 0,
    soundEnabled: false,
    volume: 0.75,
    soundTheme: 'feria',
    lastUpdatedAt: 0,
    lastSpinEventId: '',
    lastNoticeId: '',
    dismissedNoticeId: '',
    sourceLabel: '',
    spinStartTime: 0,
    lastFrameTime: 0,
    pendingPostSpinPayload: null,
    pendingPostSpinSource: '',
  };

  let pollTimer = null;
  let pollInFlight = false;
  let lastActivityAt = 0;
  let lastLocalMsgAt = 0;
  let lastLayoutKey = '';
  let lastSidePanelSig = '';
  let eventBannerTimer = null;
  let pendingSpinStartTimer = null;
  let pendingNoticeTimer = null;
  let celebrationRaf = null;
  let canvasInitialized = false;
  let channel = null;
  let multiCardDom = [];

  const el = {
    liveTitle: document.getElementById('live-title'),
    liveRoomBadge: document.getElementById('live-room-badge'),
    liveSyncLabel: document.getElementById('live-sync-label'),
    liveSoundBtn: document.getElementById('live-sound-btn'),
    liveSoundOffIco: document.getElementById('live-sound-off-ico'),
    liveSoundOnIco: document.getElementById('live-sound-on-ico'),
    liveRefreshBtn: document.getElementById('live-refresh-btn'),
    liveCopyBtn: document.getElementById('live-copy-btn'),
    liveEditLink: document.getElementById('live-edit-link'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),
    liveJoinCard: document.getElementById('live-join-card'),
    liveJoinForm: document.getElementById('live-join-form'),
    liveJoinInput: document.getElementById('live-join-input'),
    liveEventBanner: document.getElementById('live-event-banner'),
    liveEventTitle: document.getElementById('live-event-title'),
    liveEventSub: document.getElementById('live-event-sub'),
    liveStageGrid: document.getElementById('live-stage-grid'),
    liveNoticeModal: document.getElementById('live-notice-modal'),
    liveNoticeTopbar: document.getElementById('live-notice-topbar'),
    liveNoticeBadge: document.getElementById('live-notice-badge'),
    liveNoticeTitleIcon: document.getElementById('live-notice-title-icon'),
    liveNoticeTitle: document.getElementById('live-notice-title'),
    liveNoticeSubtitle: document.getElementById('live-notice-subtitle'),
    liveNoticePicks: document.getElementById('live-notice-picks'),
    liveNoticeLastPreview: document.getElementById('live-notice-last-preview'),
    liveNoticeLastTitle: document.getElementById('live-notice-last-title'),
    liveNoticeLastText: document.getElementById('live-notice-last-text'),
    liveNoticeCompleteBody: document.getElementById('live-notice-complete-body'),
    liveNoticeAutoBox: document.getElementById('live-notice-auto-box'),
    liveNoticeAutoText: document.getElementById('live-notice-auto-text'),
    liveNoticeSummaryList: document.getElementById('live-notice-summary-list'),
    liveNoticeFooter: document.getElementById('live-notice-footer'),
    liveNoticeCloseX: document.getElementById('live-notice-close-x'),
    liveConnDot: document.getElementById('live-conn-dot'),
    liveStageStatus: document.getElementById('live-stage-status'),
    liveRemainingPill: document.getElementById('live-remaining-pill'),
    concentricStageWrap: document.getElementById('concentric-stage-wrap'),
    wheelStage: document.getElementById('wheel-stage'),
    wheelGlow: document.getElementById('wheel-glow'),
    pointerWrap: document.getElementById('wheel-pointer-wrap'),
    canvasWrapper: document.getElementById('wheel-canvas-wrapper'),
    canvas: document.getElementById('wheel-canvas'),
    pointer: document.getElementById('wheel-pointer'),
    centerSpinLabel: document.getElementById('center-spin-label'),
    liveTickersGrid: document.getElementById('live-tickers-grid'),
    multiWheelsGrid: document.getElementById('multi-wheels-grid'),
    liveLatestCard: document.getElementById('live-latest-card'),
    liveResultsCount: document.getElementById('live-results-count'),
    liveResultsList: document.getElementById('live-results-list'),
    liveResultsEmpty: document.getElementById('live-results-empty'),
    liveOptionsSummary: document.getElementById('live-options-summary'),
    confettiCanvas: document.getElementById('confetti-canvas'),
    toastContainer: document.getElementById('toast-container'),
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    if (!el.toastContainer) return;
    const div = document.createElement('div');
    div.className = 'px-4 py-2 rounded-2xl bg-slate-900/95 border border-cyan-400/40 text-xs font-bold text-white shadow-2xl';
    div.textContent = msg;
    el.toastContainer.appendChild(div);
    setTimeout(() => div.remove(), 2600);
  }

  function getWheelName(idx) {
    const w = state.wheels[idx];
    return (w && w.name) ? w.name : `Ruleta ${idx + 1}`;
  }

  function isAutoAssignReady() { return false; }
  function canSpinWithRemaining() { return false; }

  function buildMultiCards() {
    if (!el.multiWheelsGrid) return [];
    el.multiWheelsGrid.innerHTML = '';
    const defs = [];
    multiCardDom = [];
    for (let g = 0; g < 4; g++) {
      const card = document.createElement('div');
      card.className = 'hidden flex-col items-center p-3 rounded-2xl bg-slate-950/55 border border-slate-800/90 gap-2';
      card.innerHTML = `
        <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300" data-mt></p>
        <div class="multi-wheel-stage relative w-full max-w-[300px] aspect-square flex items-center justify-center" data-ms>
          <div class="absolute inset-2 rounded-full bg-cyan-500/10 blur-xl pointer-events-none"></div>
          <div class="absolute -top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none" data-mpw>
            <svg class="multi-wheel-pointer w-7 h-9" viewBox="0 0 48 56" fill="none" data-mp>
              <path d="M24 53L6 16C4 11.5 7 6 12 6H36C41 6 44 11.5 42 16L24 53Z" fill="#f59e0b" stroke="#080d1a" stroke-width="3" stroke-linejoin="round"/>
              <circle cx="24" cy="17" r="4.8" fill="#080d1a" stroke="#f8fafc" stroke-width="2.2"/>
            </svg>
          </div>
          <div class="relative w-full h-full" data-mw><canvas class="w-full h-full block"></canvas></div>
        </div>
      `;
      el.multiWheelsGrid.appendChild(card);
      const wrap = card.querySelector('[data-mw]');
      defs.push({
        stage: card.querySelector('[data-ms]'),
        wrapper: wrap,
        canvas: wrap.querySelector('canvas'),
        pointerWrap: card.querySelector('[data-mpw]'),
        pointer: card.querySelector('[data-mp]'),
      });
      multiCardDom.push({ card, title: card.querySelector('[data-mt]') });
    }
    return defs;
  }

  function animateLiveSpin(now) {
    if (!state.isSpinning) return;
    const elapsed = now - state.spinStartTime;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
    state.lastFrameTime = now;
    let pending = false;

    for (let i = 0; i < state.wheelCount; i++) {
      const a = state.anims[i];
      if (!a.active || a.done) continue;
      const p = Math.min(elapsed / Math.max(120, a.duration), 1);
      const eased = WHEEL.easeOutQuart(p);
      const prev = state.angles[i];
      state.angles[i] = a.start + (a.target - a.start) * eased;
      const idx = WHEEL.getIndexAtTop(state.angles[i], state.wheels[i].items);
      if (idx !== a.lastIdx && idx !== -1) {
        a.lastIdx = idx;
        WHEEL.triggerPointerSnap(i, Math.min(1, Math.abs(state.angles[i] - prev) * 4.2));
      }
      if (p >= 1) {
        state.angles[i] = ((a.target % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        a.done = true;
      } else {
        pending = true;
      }
    }

    WHEEL.runPointerPhysics(dt);
    WHEEL.drawWheel();

    if (pending) {
      requestAnimationFrame(animateLiveSpin);
    } else {
      state.isSpinning = false;
      const hadPendingPost = Boolean(state.pendingPostSpinPayload);
      if (state.pendingPostSpinPayload) {
        const postPayload = state.pendingPostSpinPayload;
        const postSrc = state.pendingPostSpinSource;
        state.pendingPostSpinPayload = null;
        state.pendingPostSpinSource = '';
        applyLivePayload(postPayload, postSrc);
      } else {
        if (el.centerSpinLabel) el.centerSpinLabel.textContent = state.gameFinished ? 'FIN' : 'EN VIVO';
        renderSidePanel();
        WHEEL.drawWheel();
      }
      if (state.soundEnabled) AUDIO.playWin();
      WHEEL.launchConfetti(state.gameFinished);
      if (!hadPendingPost && Date.now() - lastLocalMsgAt >= 30000) {
        setTimeout(() => {
          if (state.roomCode && !state.isSpinning) pollCloudRoom(false);
        }, 350);
      }
    }
  }

  function updateRoleControls() {
    const isAdmin = Boolean(
      window.RDEV_CLOUD &&
      typeof window.RDEV_CLOUD.isAdmin === 'function' &&
      window.RDEV_CLOUD.isAdmin()
    );
    if (el.liveEditLink) {
      el.liveEditLink.classList.toggle('hidden', !isAdmin);
    }
  }

  function closeLiveNoticeModal(markDismissed = false) {
    if (pendingNoticeTimer) {
      clearTimeout(pendingNoticeTimer);
      pendingNoticeTimer = null;
    }
    if (celebrationRaf) {
      cancelAnimationFrame(celebrationRaf);
      celebrationRaf = null;
    }
    state.isCelebrating = false;
    if (markDismissed && state.lastNoticeId) {
      state.dismissedNoticeId = state.lastNoticeId;
    }
    if (!el.liveNoticeModal) return;
    el.liveNoticeModal.classList.add('hidden');
    el.liveNoticeModal.classList.remove('flex');
  }

  function runLiveCelebrationBlink() {
    if (!state.isCelebrating) {
      celebrationRaf = null;
      return;
    }
    WHEEL.drawWheel();
    celebrationRaf = requestAnimationFrame(runLiveCelebrationBlink);
  }

  function showLiveEventBanner(title, subtitle) {
    if (!el.liveEventBanner) return;
    if (el.liveEventTitle) el.liveEventTitle.textContent = String(title || 'Aviso');
    if (el.liveEventSub) {
      const sub = String(subtitle || '');
      el.liveEventSub.textContent = sub;
      el.liveEventSub.classList.toggle('hidden', !sub);
    }
    el.liveEventBanner.classList.remove('hidden');
    if (eventBannerTimer) clearTimeout(eventBannerTimer);
    eventBannerTimer = setTimeout(() => {
      eventBannerTimer = null;
      if (el.liveEventBanner) el.liveEventBanner.classList.add('hidden');
    }, 4500);
  }

  function renderLiveWinnerModal(notice) {
    if (el.liveNoticeTopbar) {
      el.liveNoticeTopbar.className = 'absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400';
    }
    if (el.liveNoticeBadge) el.liveNoticeBadge.classList.add('hidden');
    if (el.liveNoticeTitleIcon) el.liveNoticeTitleIcon.classList.remove('hidden');
    if (el.liveNoticeTitle) {
      const picksLen = Array.isArray(notice.picks) ? notice.picks.length : 0;
      el.liveNoticeTitle.className = 'text-xs font-extrabold uppercase tracking-widest text-cyan-300';
      el.liveNoticeTitle.textContent = notice.title || (picksLen > 1 ? `¡Resultados combinados (${picksLen})!` : '¡Opción seleccionada!');
    }
    if (el.liveNoticeSubtitle) {
      el.liveNoticeSubtitle.textContent = notice.subtitle || '';
      el.liveNoticeSubtitle.classList.toggle('hidden', !notice.subtitle);
    }
    if (el.liveNoticeCompleteBody) el.liveNoticeCompleteBody.classList.add('hidden');
    if (el.liveNoticePicks) {
      el.liveNoticePicks.classList.remove('hidden');
      const picks = Array.isArray(notice.picks) ? notice.picks : [];
      const pairedMode = !(notice.combineAllWheels || state.combineAllWheels) && state.wheelCount >= 3;
      const groupsMap = new Map();
      if (pairedMode) {
        picks.forEach((p) => {
          const gIdx = Math.floor((Number(p.wheelIdx) || 0) / 2);
          if (!groupsMap.has(gIdx)) groupsMap.set(gIdx, []);
          groupsMap.get(gIdx).push(p);
        });
      }
      if (pairedMode && groupsMap.size >= 2) {
        const sortedGroups = Array.from(groupsMap.entries()).sort((a, b) => a[0] - b[0]);
        const cards = sortedGroups.map(([gIdx, gPicks]) => {
          const lbl = `Rueda ${GROUP_LABELS[gIdx] || (gIdx + 1)}`;
          const accColor = (gPicks[0] && gPicks[0].color) || '#6366f1';
          const inner = gPicks.map((p, k) => {
            const divider = k === 1
              ? '<div class="text-slate-500 text-[9px] font-bold flex items-center gap-1.5 py-0.5"><span class="h-[1px] flex-1 bg-slate-800"></span><span>ASIGNADO CON</span><span class="h-[1px] flex-1 bg-slate-800"></span></div>'
              : '';
            return `${divider}<div class="pl-2 border-l-2" style="border-color:${escapeHtml(p.color)}">
              <p class="text-[9.5px] uppercase tracking-wider font-extrabold truncate" style="color:${escapeHtml(p.color)}">${escapeHtml(p.wheelName)}</p>
              <p class="text-sm sm:text-base font-black text-white break-words leading-snug">${escapeHtml(p.val)}</p>
            </div>`;
          }).join('');
          return `<div class="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2">
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full shrink-0" style="background:${escapeHtml(accColor)}"></span>
              <span class="text-[10.5px] font-black uppercase tracking-wider text-slate-300">${escapeHtml(lbl)}</span>
            </div>
            ${inner}
          </div>`;
        }).join('');
        el.liveNoticePicks.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">${cards}</div>`;
      } else if (picks.length <= 2) {
        el.liveNoticePicks.innerHTML = picks.map((p, k) => {
          const divider = k === 1
            ? '<div class="text-slate-400 text-xs font-bold flex items-center justify-center gap-2 py-0.5"><span class="h-[1px] w-8 bg-slate-700"></span><span>ASIGNADO CON</span><span class="h-[1px] w-8 bg-slate-700"></span></div>'
            : '';
          return `${divider}<div class="p-4 rounded-2xl bg-slate-900/90 border relative overflow-hidden text-center" style="border-color:${escapeHtml(p.color)}66">
            <div class="absolute left-0 top-0 bottom-0 w-1.5" style="background:${escapeHtml(p.color)}"></div>
            <p class="text-[11px] uppercase tracking-wider font-bold mb-1" style="color:${escapeHtml(p.color)}">${escapeHtml(p.wheelName)}</p>
            <p class="text-xl sm:text-2xl font-black text-white break-words leading-tight">${escapeHtml(p.val)}</p>
          </div>`;
        }).join('');
      } else {
        const cards = picks.map((p) =>
          `<div class="p-3.5 rounded-2xl bg-slate-900/90 border relative overflow-hidden" style="border-color:${escapeHtml(p.color)}66">
            <div class="absolute left-0 top-0 bottom-0 w-1.5" style="background:${escapeHtml(p.color)}"></div>
            <p class="text-[10px] uppercase tracking-wider font-extrabold mb-0.5 pl-1.5 truncate" style="color:${escapeHtml(p.color)}">${escapeHtml(p.wheelName)}</p>
            <p class="text-base sm:text-lg font-black text-white break-words leading-snug pl-1.5">${escapeHtml(p.val)}</p>
          </div>`
        ).join('');
        el.liveNoticePicks.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">${cards}</div>`;
      }
    }
    if (el.liveNoticeLastPreview) {
      const chain = String(notice.nextAutoChain || '');
      el.liveNoticeLastPreview.classList.toggle('hidden', !chain);
      if (chain) {
        if (el.liveNoticeLastTitle) {
          const ttl = String(notice.nextAutoTitle || '¡Solo queda 1 combinación libre!');
          el.liveNoticeLastTitle.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg><span>${escapeHtml(ttl)}</span>`;
        }
        if (el.liveNoticeLastText) el.liveNoticeLastText.textContent = chain;
      }
    }
    if (el.liveNoticeFooter) {
      el.liveNoticeFooter.textContent = 'Esperando decisión del organizador...';
    }
    if (el.liveNoticeModal) {
      el.liveNoticeModal.classList.remove('hidden');
      el.liveNoticeModal.classList.add('flex');
    }
  }

  function renderLiveCompleteModal(notice) {
    if (el.liveNoticeTopbar) {
      el.liveNoticeTopbar.className = 'absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400';
    }
    if (el.liveNoticeBadge) el.liveNoticeBadge.classList.remove('hidden');
    if (el.liveNoticeTitleIcon) el.liveNoticeTitleIcon.classList.add('hidden');
    if (el.liveNoticeTitle) {
      el.liveNoticeTitle.className = 'text-lg sm:text-xl font-black text-white leading-snug';
      el.liveNoticeTitle.textContent = '¡Todas las opciones fueron asignadas!';
    }
    if (el.liveNoticeSubtitle) el.liveNoticeSubtitle.classList.add('hidden');
    if (el.liveNoticePicks) el.liveNoticePicks.classList.add('hidden');
    if (el.liveNoticeLastPreview) el.liveNoticeLastPreview.classList.add('hidden');
    if (el.liveNoticeCompleteBody) el.liveNoticeCompleteBody.classList.remove('hidden');

    if (el.liveNoticeAutoBox) {
      const picks = Array.isArray(notice.picks) ? notice.picks : [];
      const showAuto = Boolean(notice.autoAssigned && picks.length > 0);
      el.liveNoticeAutoBox.classList.toggle('hidden', !showAuto);
      if (showAuto && el.liveNoticeAutoText) {
        if (!state.combineAllWheels && state.wheelCount >= 3) {
          const gMap = new Map();
          picks.forEach((p) => {
            const gIdx = Math.floor((Number(p.wheelIdx) || 0) / 2);
            if (!gMap.has(gIdx)) gMap.set(gIdx, []);
            gMap.get(gIdx).push(p.val);
          });
          el.liveNoticeAutoText.textContent = Array.from(gMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([gIdx, vals]) => `Rueda ${GROUP_LABELS[gIdx] || (gIdx + 1)}: ${vals.join(' → ')}`)
            .join('  |  ');
        } else {
          el.liveNoticeAutoText.textContent = picks.map((p) => p.val).join(' → ');
        }
      }
    }
    if (el.liveNoticeSummaryList) {
      if (!state.combineAllWheels && state.wheelCount >= 3 && typeof STORAGE.buildPairedResultsByWheel === 'function') {
        const byWheel = STORAGE.buildPairedResultsByWheel(state.results, state.wheelCount);
        el.liveNoticeSummaryList.innerHTML = byWheel.map((grp) => {
          const badges = grp.entries.map((e) =>
            `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 text-xs font-bold">${escapeHtml(e.picks.map((p) => p.val).join(' → '))}${e.autoAssigned ? ' <span class="text-[10px] text-amber-300 font-extrabold">Auto</span>' : ''}</span>`
          ).join('');
          return `<div class="p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90">
            <div class="flex items-center justify-between gap-2 mb-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtml(grp.color || '#6366f1')}"></span>
                <span class="text-sm font-extrabold text-white truncate">${escapeHtml(grp.groupLabel)}</span>
              </div>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">${grp.entries.length}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">${badges}</div>
          </div>`;
        }).join('');
      } else if (state.wheelCount >= 2 && typeof STORAGE.buildGroupedResults === 'function') {
        const grouped = STORAGE.buildGroupedResults(state.results, 0);
        el.liveNoticeSummaryList.innerHTML = grouped.map((g) => {
          const badges = g.values.map((v) =>
            `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 text-xs font-bold">${escapeHtml(v.val)}${v.auto ? ' <span class="text-[10px] text-amber-300 font-extrabold">Auto</span>' : ''}</span>`
          ).join('');
          return `<div class="p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90">
            <div class="flex items-center justify-between gap-2 mb-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtml(g.color || '#6366f1')}"></span>
                <span class="text-sm font-extrabold text-white truncate">${escapeHtml(g.key)}</span>
              </div>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">${g.values.length}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">${badges}</div>
          </div>`;
        }).join('');
      } else {
        const ordered = [...state.results].reverse();
        el.liveNoticeSummaryList.innerHTML = ordered.map((r, idx) => {
          const first = (r.picks && r.picks[0]) || { val: '—', color: '#6366f1' };
          return `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/90">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="text-xs font-black text-slate-400 w-5">${idx + 1}.</span>
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtml(first.color)}"></span>
              <span class="text-sm font-bold text-white truncate">${escapeHtml(first.val)}</span>
            </div>
            ${r.autoAssigned
              ? '<span class="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold shrink-0">Auto</span>'
              : `<span class="text-[10px] text-slate-500 font-semibold shrink-0">${escapeHtml(r.time || '')}</span>`}
          </div>`;
        }).join('');
      }
    }
    if (el.liveNoticeFooter) {
      el.liveNoticeFooter.textContent = 'Sorteo finalizado · Vista de espectador';
    }
    if (el.liveNoticeModal) {
      el.liveNoticeModal.classList.remove('hidden');
      el.liveNoticeModal.classList.add('flex');
    }
  }

  function applyLiveNotice(rawNotice) {
    if (pendingNoticeTimer) {
      clearTimeout(pendingNoticeTimer);
      pendingNoticeTimer = null;
    }
    const notice = STORAGE.sanitizeLiveNotice ? STORAGE.sanitizeLiveNotice(rawNotice) : rawNotice;
    if (!notice) {
      closeLiveNoticeModal(false);
      return;
    }
    if (notice.kind === 'winner') {
      if (notice.id && notice.id === state.dismissedNoticeId) {
        closeLiveNoticeModal(false);
        return;
      }
      if (notice.id) state.lastNoticeId = notice.id;
      const delayMs = notice.showAt ? (notice.showAt - Date.now()) : 0;
      if (delayMs > 80 && delayMs <= 2000) {
        state.isCelebrating = true;
        state.celebrationStart = performance.now();
        if (!celebrationRaf) celebrationRaf = requestAnimationFrame(runLiveCelebrationBlink);
        pendingNoticeTimer = setTimeout(() => {
          pendingNoticeTimer = null;
          if (celebrationRaf) {
            cancelAnimationFrame(celebrationRaf);
            celebrationRaf = null;
          }
          state.isCelebrating = false;
          WHEEL.drawWheel();
          renderLiveWinnerModal(notice);
        }, delayMs);
      } else {
        renderLiveWinnerModal(notice);
      }
      return;
    }

    if (notice.kind === 'complete') {
      if (notice.id && notice.id === state.dismissedNoticeId) {
        closeLiveNoticeModal(false);
        return;
      }
      const isNew = Boolean(notice.id && notice.id !== state.lastNoticeId);
      if (notice.id) state.lastNoticeId = notice.id;
      renderLiveCompleteModal(notice);
      if (isNew) {
        if (state.soundEnabled && typeof AUDIO.playCompleteFanfare === 'function') {
          AUDIO.playCompleteFanfare();
        }
        WHEEL.launchConfetti(true);
      }
      return;
    }

    // 'eliminated' | 'info'
    closeLiveNoticeModal(false);
    if (notice.id && notice.id !== state.lastNoticeId) {
      state.lastNoticeId = notice.id;
      showLiveEventBanner(notice.title, notice.subtitle);
      showToast(notice.title);
    }
  }

  function beginLiveSpinNow(ev, effectiveAge) {
    const starts = Array.isArray(ev.startAngles) ? ev.startAngles : [];
    const targets = Array.isArray(ev.targetAngles) ? ev.targetAngles : [];
    const durs = Array.isArray(ev.durations) ? ev.durations : [];

    let maxDur = 0;
    for (let i = 0; i < state.wheelCount; i++) {
      const d = Number(durs[i]) || 0;
      if (d > maxDur) maxDur = d;
    }

    const twoPi = 2 * Math.PI;
    if (maxDur > 0 && effectiveAge >= maxDur) {
      if (effectiveAge < maxDur + 1200) {
        let anySettle = false;
        for (let i = 0; i < state.wheelCount; i++) {
          const dur = Number(durs[i]) || 0;
          if (dur > 0 && targets[i] !== undefined) {
            const normTarget = ((Number(targets[i]) % twoPi) + twoPi) % twoPi;
            state.anims[i] = {
              active: true,
              start: state.angles[i] || 0,
              target: normTarget,
              duration: 220,
              done: false,
              lastIdx: WHEEL.getIndexAtTop(state.angles[i] || 0, state.wheels[i].items),
            };
            anySettle = true;
          } else {
            state.anims[i] = { active: false, start: state.angles[i], target: state.angles[i], duration: 0, done: true, lastIdx: -1 };
          }
        }
        if (anySettle) {
          state.isSpinning = true;
          state.spinStartTime = performance.now();
          state.lastFrameTime = state.spinStartTime;
          if (el.centerSpinLabel) el.centerSpinLabel.textContent = 'GIRANDO';
          if (el.liveStageStatus) el.liveStageStatus.textContent = 'Cerrando giro...';
          requestAnimationFrame(animateLiveSpin);
          return;
        }
      }
      for (let i = 0; i < state.wheelCount; i++) {
        const dur = Number(durs[i]) || 0;
        if (dur > 0 && targets[i] !== undefined) {
          state.angles[i] = ((Number(targets[i]) % twoPi) + twoPi) % twoPi;
        }
      }
      state.isSpinning = false;
      if (el.centerSpinLabel) el.centerSpinLabel.textContent = state.gameFinished ? 'FIN' : 'EN VIVO';
      renderSidePanel();
      WHEEL.drawWheel();
      return;
    }

    let any = false;
    for (let i = 0; i < state.wheelCount; i++) {
      const dur = Number(durs[i]) || 0;
      if (dur > 0 && targets[i] !== undefined) {
        const startA = Number(starts[i]) || state.angles[i] || 0;
        const targetA = Number(targets[i]);
        const p0 = Math.min(effectiveAge / Math.max(120, dur), 1);
        const initialAngle = startA + (targetA - startA) * WHEEL.easeOutQuart(p0);
        state.angles[i] = p0 >= 1 ? ((targetA % twoPi) + twoPi) % twoPi : initialAngle;
        state.anims[i] = {
          active: true,
          start: startA,
          target: targetA,
          duration: dur,
          done: p0 >= 1,
          lastIdx: WHEEL.getIndexAtTop(state.angles[i], state.wheels[i].items),
        };
        if (p0 < 1) any = true;
      } else {
        state.anims[i] = { active: false, start: state.angles[i], target: state.angles[i], duration: 0, done: true, lastIdx: -1 };
      }
    }
    if (any) {
      state.isSpinning = true;
      const nowPerf = performance.now();
      state.spinStartTime = nowPerf - effectiveAge;
      state.lastFrameTime = nowPerf;
      if (el.centerSpinLabel) el.centerSpinLabel.textContent = 'GIRANDO';
      if (el.liveStageStatus) el.liveStageStatus.textContent = 'Giro en curso...';
      WHEEL.drawWheel();
      requestAnimationFrame(animateLiveSpin);
    }
  }

  function startSynchronizedSpin(ev, payload, source) {
    if (!ev || !ev.id || ev.id === state.lastSpinEventId) return;
    if (pendingSpinStartTimer) {
      clearTimeout(pendingSpinStartTimer);
      pendingSpinStartTimer = null;
    }
    closeLiveNoticeModal(false);
    state.lastSpinEventId = ev.id;

    const nowMs = Date.now();
    const startedAt = Number(ev.startedAt) || nowMs;
    const updatedAt = Number(payload && payload.updatedAt) || nowMs;
    const isLocal = source === 'En vivo local' || source === 'Local instantáneo';
    const clocksSynced = isLocal || Math.abs(nowMs - updatedAt) <= 15000;
    const waitMs = clocksSynced ? (startedAt - nowMs) : 0;

    if (waitMs > 15) {
      const safeWait = Math.min(4000, waitMs);
      state.isSpinning = true;
      if (el.centerSpinLabel) el.centerSpinLabel.textContent = 'LISTO';
      if (el.liveStageStatus) el.liveStageStatus.textContent = 'Sincronizando giro...';
      pendingSpinStartTimer = setTimeout(() => {
        pendingSpinStartTimer = null;
        beginLiveSpinNow(ev, 0);
      }, safeWait);
      return;
    }

    const effectiveAge = clocksSynced
      ? Math.max(0, nowMs - startedAt)
      : Math.max(0, updatedAt - startedAt);
    beginLiveSpinNow(ev, effectiveAge);
  }

  function renderSidePanel() {
    const firstResId = (state.results[0] && state.results[0].id) || '';
    const wheelsSig = state.wheels.slice(0, state.wheelCount).map((w) => {
      const items = w.items || [];
      const f = items[0] ? items[0].text : '';
      const l = items.length > 1 ? items[items.length - 1].text : '';
      return `${w.name}:${items.length}:${f}:${l}`;
    }).join('|');
    const sig = `${state.results.length}|${firstResId}|${state.gameFinished ? 1 : 0}|${state.wheelCount}|${wheelsSig}`;
    if (sig === lastSidePanelSig) return;
    lastSidePanelSig = sig;

    if (el.liveResultsCount) el.liveResultsCount.textContent = String(state.results.length);
    if (el.liveLatestCard) {
      const last = state.results[0];
      if (!last || !Array.isArray(last.picks) || !last.picks.length) {
        el.liveLatestCard.innerHTML = '<p class="text-xs text-slate-400">Esperando el primer giro del anfitrión.</p>';
      } else {
        el.liveLatestCard.innerHTML = last.picks.map((p) =>
          `<div class="py-1"><p class="text-[10px] font-bold uppercase tracking-wider" style="color:${escapeHtml(p.color)}">${escapeHtml(p.wheelName)}</p><p class="text-xl sm:text-2xl font-black text-white break-words">${escapeHtml(p.val)}</p></div>`
        ).join('');
      }
    }
    if (el.liveResultsList && el.liveResultsEmpty) {
      el.liveResultsEmpty.classList.toggle('hidden', state.results.length > 0);
      el.liveResultsList.innerHTML = state.results.map((r, i) => {
        const chain = (r.picks || []).map((p) =>
          `<span class="inline-flex items-center gap-1.5 text-xs font-bold text-white"><span class="w-2 h-2 rounded-full shrink-0" style="background:${escapeHtml(p.color)}"></span><span>${escapeHtml(p.val)}</span></span>`
        ).join('<span class="text-slate-500 mx-1">→</span>');
        const grpTag = r.groupLabel
          ? `<span class="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-[10px] font-extrabold text-slate-300 mr-1 shrink-0">${escapeHtml(r.groupLabel)}</span>`
          : '';
        return `<div class="px-3 py-2 rounded-xl bg-slate-950/75 border border-slate-800/90 flex items-center justify-between gap-2">
          <div class="flex items-center flex-wrap gap-1 min-w-0"><span class="text-[10px] font-black text-slate-500 mr-1">${state.results.length - i}.</span>${grpTag}${chain}</div>
          <span class="text-[10px] text-slate-500 shrink-0">${r.autoAssigned ? 'Auto' : escapeHtml(r.time || '')}</span>
        </div>`;
      }).join('');
    }
    if (el.liveOptionsSummary) {
      el.liveOptionsSummary.innerHTML = state.wheels.slice(0, state.wheelCount).map((w, idx) => {
        const acc = WHEEL.getWheelAccent(idx);
        const chips = (w.items || []).slice(0, 18).map((it) =>
          `<span class="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700/70 text-[11px] font-semibold text-slate-200">${escapeHtml(it.text)}${it.weight > 1 ? ` ×${it.weight}` : ''}</span>`
        ).join('');
        const extra = (w.items || []).length > 18 ? `<span class="text-[10px] text-slate-500">+${w.items.length - 18}</span>` : '';
        return `<div class="space-y-1">
          <div class="flex items-center justify-between text-[11px] font-bold" style="color:${acc.text}"><span>${escapeHtml(w.name)}</span><span>${(w.items || []).length} libres</span></div>
          <div class="flex flex-wrap gap-1">${chips || '<span class="text-[11px] text-slate-500">Sin opciones</span>'}${extra}</div>
        </div>`;
      }).join('');
    }
    const minRem = state.wheels.slice(0, state.wheelCount).reduce((m, w) => Math.min(m, (w.items || []).length), Infinity);
    if (el.liveRemainingPill) {
      el.liveRemainingPill.textContent = state.gameFinished
        ? 'Sorteo terminado'
        : Number.isFinite(minRem) ? `${minRem} en juego` : '—';
    }
  }

  function applyLivePayload(payload, source) {
    if (!payload || typeof payload !== 'object') return false;
    if (payload.type === 'ruleta_live_hello') return false;

    const ev = payload.spinEvent;
    const hasNewSpinEvent = Boolean(ev && ev.id && ev.id !== state.lastSpinEventId);
    const ts = Number(payload.updatedAt) || 0;
    if (ts && (ts < state.lastUpdatedAt || (ts === state.lastUpdatedAt && !hasNewSpinEvent))) {
      return false;
    }

    lastActivityAt = Date.now();
    if (source === 'En vivo local' || source === 'Local instantáneo') {
      lastLocalMsgAt = Date.now();
    }

    if (state.isSpinning && !hasNewSpinEvent) {
      state.pendingPostSpinPayload = payload;
      state.pendingPostSpinSource = source || '';
      return true;
    }

    state.lastUpdatedAt = Math.max(state.lastUpdatedAt, ts);
    state.sourceLabel = source || state.sourceLabel;

    state.appTitle = String(payload.title || 'Ruleta en Vivo').slice(0, 48);
    state.wheelCount = Math.max(1, Math.min(MAX_WHEELS, Number(payload.wheelCount) || 1));
    state.combineAllWheels = Boolean(payload.combineAllWheels);
    state.visualTheme = payload.visualTheme || 'studio';
    state.wheelMaterial = payload.wheelMaterial || 'classic';
    state.customPalette = STORAGE.normalizeCustomPalette(payload.customPalette);
    state.gameFinished = Boolean(payload.gameFinished);
    state.results = Array.isArray(payload.results) ? payload.results : [];

    for (let i = 0; i < MAX_WHEELS; i++) {
      const srcW = Array.isArray(payload.wheels) ? payload.wheels[i] : null;
      state.wheels[i] = srcW
        ? {
            name: String(srcW.name || `Ruleta ${i + 1}`).slice(0, 24),
            autoRemove: Boolean(srcW.autoRemove),
            items: STORAGE.normalizeItemList(srcW.items, false),
            removed: STORAGE.normalizeItemList(srcW.removed, false),
          }
        : STORAGE.createDefaultWheel(i);
    }

    if (document.body) {
      if (document.body.dataset.theme !== state.visualTheme) {
        document.body.dataset.theme = state.visualTheme;
      }
      if (document.body.dataset.material !== state.wheelMaterial) {
        document.body.dataset.material = state.wheelMaterial;
      }
    }
    if (el.liveTitle) el.liveTitle.textContent = state.appTitle;
    if (el.liveConnDot) el.liveConnDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_8px_rgba(52,211,153,0.85)]';
    if (el.liveStageStatus) el.liveStageStatus.textContent = state.gameFinished ? 'Sorteo terminado' : 'Conectado · Esperando al anfitrión';
    if (el.liveSyncLabel) el.liveSyncLabel.textContent = `Sincronizado (${source || 'En vivo'}) · Sala ${state.roomCode}`;

    const groups = WHEEL.getWheelGroups(state.wheelCount);
    const single = groups.length === 1;
    if (el.concentricStageWrap) el.concentricStageWrap.classList.toggle('hidden', !single);
    if (el.multiWheelsGrid) el.multiWheelsGrid.classList.toggle('hidden', single);
    if (!single) {
      for (let g = 0; g < multiCardDom.length; g++) {
        const grp = groups[g];
        const dom = multiCardDom[g];
        if (!dom) continue;
        const visible = Boolean(grp);
        dom.card.classList.toggle('hidden', !visible);
        dom.card.classList.toggle('flex', visible);
        if (visible) {
          dom.title.textContent = `Rueda ${GROUP_LABELS[g] || (g + 1)} · ${grp.length} ${grp.length === 1 ? 'anillo' : 'anillos'}`;
        }
      }
    }

    const layoutKey = `${groups.length}|${state.wheelCount}`;
    const needsResize = !canvasInitialized || layoutKey !== lastLayoutKey;
    if (needsResize) {
      canvasInitialized = true;
      lastLayoutKey = layoutKey;
      WHEEL.resizeCanvas();
    }

    if (hasNewSpinEvent) {
      startSynchronizedSpin(ev, payload, source);
    } else if (!state.isSpinning) {
      if (Array.isArray(payload.angles)) {
        for (let i = 0; i < state.wheelCount; i++) {
          if (typeof payload.angles[i] === 'number') state.angles[i] = payload.angles[i];
        }
      }
      if (Array.isArray(payload.highlights)) {
        for (let i = 0; i < state.wheelCount; i++) {
          state.highlights[i] = typeof payload.highlights[i] === 'number' ? payload.highlights[i] : -1;
        }
      }
      if (el.centerSpinLabel) el.centerSpinLabel.textContent = state.gameFinished ? 'FIN' : 'EN VIVO';
      if (!needsResize) WHEEL.drawWheel();
    }
    renderSidePanel();
    if (!state.isSpinning) {
      applyLiveNotice(payload.notice || null);
    }
    return true;
  }

  function scheduleNextPoll() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    if (!state.roomCode) return;
    const now = Date.now();
    const delay = (now - lastLocalMsgAt < 30000)
      ? POLL_LOCAL_FALLBACK_MS
      : (state.isSpinning || now - lastActivityAt < 25000)
        ? POLL_FAST_MS
        : POLL_IDLE_MS;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (document.visibilityState === 'hidden') {
        scheduleNextPoll();
        return;
      }
      pollCloudRoom(false);
    }, delay);
  }

  async function pollCloudRoom(manual = false) {
    if (!state.roomCode) return false;
    if (pollInFlight && !manual) return false;
    pollInFlight = true;
    try {
      const localSnap = STORAGE.loadLocalLiveRoom(state.roomCode);
      if (localSnap && localSnap.updatedAt > state.lastUpdatedAt) {
        applyLivePayload(localSnap, 'Local instantáneo');
      }
      if (!window.RDEV_CLOUD || !window.RDEV_CLOUD.isConfigured() || typeof fetch !== 'function') {
        if (manual && !localSnap) showToast('Sin conexión remota disponible.');
        return Boolean(localSnap);
      }
      try {
        const url = `${window.RDEV_CLOUD.CLOUD_URL}?action=room_get&room=${encodeURIComponent(state.roomCode)}&t=${Date.now()}`;
        const res = await fetch(url, { method: 'GET', cache: 'no-store' });
        if (!res.ok) return false;
        const json = await res.json();
        if (json && json.ok && !json.empty && json.data) {
          applyLivePayload(json.data, 'Google Sheets');
          if (manual) showToast('Sala actualizada.');
          return true;
        }
        if (manual && !localSnap && el.liveStageStatus) {
          el.liveStageStatus.textContent = 'Sala aún sin transmisión activa';
        }
      } catch (_) {
        if (el.liveConnDot && !state.lastUpdatedAt) el.liveConnDot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
      }
      return false;
    } finally {
      pollInFlight = false;
      scheduleNextPoll();
    }
  }

  function joinRoom(rawCode) {
    const code = STORAGE.sanitizeRoomCode(rawCode);
    if (!code) {
      showToast('Código inválido (4 a 12 letras o números).');
      return false;
    }
    state.roomCode = code;
    if (el.liveJoinCard) el.liveJoinCard.classList.add('hidden');
    if (el.liveStageGrid) el.liveStageGrid.classList.remove('hidden');
    if (el.liveRoomBadge) {
      el.liveRoomBadge.textContent = `Sala: ${code}`;
      el.liveRoomBadge.classList.remove('hidden');
    }
    if (typeof BroadcastChannel === 'function') {
      try {
        if (channel) channel.close();
        channel = new BroadcastChannel('rdev_ruleta_live_' + code);
        channel.onmessage = (ev) => {
          if (ev && ev.data) applyLivePayload(ev.data, 'En vivo local');
        };
        channel.postMessage({ type: 'ruleta_live_hello', roomCode: code });
      } catch (_) {}
    }
    pollCloudRoom(false);
    return true;
  }

  function init() {
    const slots = buildMultiCards();
    WHEEL.init({
      state,
      stage: el.wheelStage,
      pointerWrap: el.pointerWrap,
      canvasWrapper: el.canvasWrapper,
      canvas: el.canvas,
      pointer: el.pointer,
      confettiCanvas: el.confettiCanvas,
      multiSlots: slots,
      getWheelName,
      isAutoAssignReady,
      canSpinWithRemaining,
    });
    AUDIO.configure({ enabled: false, volume: state.volume, theme: state.soundTheme });

    if (el.liveSoundBtn) {
      el.liveSoundBtn.addEventListener('click', () => {
        state.soundEnabled = !state.soundEnabled;
        AUDIO.configure({ enabled: state.soundEnabled, volume: state.volume, theme: state.soundTheme });
        if (state.soundEnabled) AUDIO.unlock();
        if (el.liveSoundOffIco) el.liveSoundOffIco.classList.toggle('hidden', state.soundEnabled);
        if (el.liveSoundOnIco) el.liveSoundOnIco.classList.toggle('hidden', !state.soundEnabled);
        el.liveSoundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
      });
    }
    if (el.liveRefreshBtn) el.liveRefreshBtn.addEventListener('click', () => pollCloudRoom(true));
    if (el.liveCopyBtn) {
      el.liveCopyBtn.addEventListener('click', async () => {
        const ok = await STORAGE.copyTextReliable(window.location.href);
        showToast(ok ? 'Enlace de sala copiado.' : 'No se pudo copiar el enlace.');
      });
    }
    if (el.liveJoinForm) {
      el.liveJoinForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const code = STORAGE.sanitizeRoomCode(el.liveJoinInput ? el.liveJoinInput.value : '');
        if (code && joinRoom(code) && window.history && typeof window.history.replaceState === 'function') {
          window.history.replaceState(null, '', window.location.pathname + '?room=' + encodeURIComponent(code));
        }
      });
    }

    window.addEventListener('storage', (e) => {
      if (state.roomCode && e.key === 'ruleta_live_room_' + state.roomCode && e.newValue) {
        try { applyLivePayload(JSON.parse(e.newValue), 'En vivo local'); } catch (_) {}
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden' && state.roomCode) {
        pollCloudRoom(false);
      }
    });

    if (el.liveNoticeCloseX) {
      el.liveNoticeCloseX.addEventListener('click', () => closeLiveNoticeModal(true));
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && el.liveNoticeModal && !el.liveNoticeModal.classList.contains('hidden')) {
        closeLiveNoticeModal(true);
      }
    });

    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, updateRoleControls, { variant: 'header' });
    }
    updateRoleControls();

    let initialCode = '';
    try {
      const sp = new URLSearchParams(window.location.search || '');
      initialCode = sp.get('room') || '';
    } catch (_) {}
    if (!initialCode && window.location.hash && window.location.hash.startsWith('#room=')) {
      initialCode = window.location.hash.slice(6);
    }
    if (STORAGE.sanitizeRoomCode(initialCode)) {
      joinRoom(initialCode);
    } else {
      if (el.liveStageGrid) el.liveStageGrid.classList.add('hidden');
      if (el.liveJoinCard) el.liveJoinCard.classList.remove('hidden');
    }
  }

  window.RULETA_LIVE_API = {
    getState: () => state,
    joinRoom,
    applyLivePayload,
    pollCloudRoom,
    updateRoleControls,
    closeLiveNoticeModal,
  };

  init();
})();
