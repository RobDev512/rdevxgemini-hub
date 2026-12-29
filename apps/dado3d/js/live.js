/**
 * =========================================================================
 * DADO 3D & RETOS v2.0 · ESPECTADOR / SALA EN VIVO (live.js)
 * - Sincronizacion instantanea local via BroadcastChannel (dado3d_live_hello) + localStorage
 * - Polling adaptativo a Google Sheets rdev-db-v2 (action=room_get) para invitados remotos
 * - Reproduce la trayectoria 3D real exacta de cada tirada con materiales PBR y tapete sincronizados
 * - Oculta botones de edicion/reapertura para invitados (solo visibles para anfitrion o Admin Maestro)
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.DADO_AUDIO;
  const SKINS = window.DADO_SKINS;
  const TABLE = window.DADO_TABLE;
  const ENGINE = window.DADO_ENGINE;
  const ROOMS = window.DADO_ROOMS;
  const STORAGE_FALLBACK_COPY = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return false; });
    }
    return new Promise(function (resolve) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        resolve(Boolean(ok));
      } catch (_) {
        resolve(false);
      }
    });
  };

  if (!ENGINE || !ROOMS) return;

  const POLL_FAST_MS = 450;
  const POLL_IDLE_MS = 1350;
  const POLL_LOCAL_FALLBACK_MS = 4000;

  let roomCode = '';
  let lastPayload = null;
  let lastUpdatedAt = 0;
  let lastRollEventId = '';
  let lastRollingEventId = '';
  let lastRecording = null;
  let hasLoadedOnce = false;
  let soundEnabled = true;
  let liveStreamedRollId = '';
  let lastTraySig = '';
  let pendingRollStartTimer = null;
  let pendingPostRollPayload = null;
  let pendingPostRollSource = '';
  let channel = null;
  let pollTimer = null;
  let pollInFlight = false;
  let timerIntervalId = null;
  let lastLocalMsgAt = 0;
  let lastActivityAt = 0;
  let ok3d = false;
  let isAnimatingRemote = false;

  const el = {
    liveTitle: document.getElementById('live-title'),
    liveRoomBadge: document.getElementById('live-room-badge'),
    liveConnDot: document.getElementById('live-conn-dot'),
    liveSyncLabel: document.getElementById('live-sync-label'),
    liveSoundBtn: document.getElementById('live-sound-btn'),
    liveSoundOn: document.getElementById('live-sound-on'),
    liveSoundOff: document.getElementById('live-sound-off'),
    liveRefreshBtn: document.getElementById('live-refresh-btn'),
    liveCopyBtn: document.getElementById('live-copy-btn'),
    liveEditLink: document.getElementById('live-edit-link'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    liveJoinCard: document.getElementById('live-join-card'),
    liveJoinForm: document.getElementById('live-join-form'),
    liveJoinInput: document.getElementById('live-join-input'),
    liveAudioUnlockBanner: document.getElementById('live-audio-unlock-banner'),
    liveClosedBanner: document.getElementById('live-closed-banner'),
    liveClosedDetail: document.getElementById('live-closed-detail'),
    liveReopenBtn: document.getElementById('live-reopen-btn'),
    liveStageGrid: document.getElementById('live-stage-grid'),

    liveTurnPill: document.getElementById('live-turn-pill'),
    liveStylePill: document.getElementById('live-style-pill'),
    liveRoundPill: document.getElementById('live-round-pill'),
    liveActivityPill: document.getElementById('live-activity-pill'),
    diceArenaWrap: document.getElementById('dice-arena-wrap'),
    diceCanvas: document.getElementById('dice-canvas'),
    webglFallback: document.getElementById('webgl-fallback'),
    cinemaOverlay: document.getElementById('cinema-overlay'),
    cinemaBadge: document.getElementById('cinema-badge'),
    skipReplayBtn: document.getElementById('skip-replay-btn'),
    resultHud: document.getElementById('result-hud'),
    resultHudCard: document.getElementById('result-hud-card'),
    hudTotal: document.getElementById('hud-total'),
    hudDiceBreakdown: document.getElementById('hud-dice-breakdown'),
    hudSpecialBadge: document.getElementById('hud-special-badge'),
    liveReplayBtn: document.getElementById('live-replay-btn'),
    liveChallengeBanner: document.getElementById('live-challenge-banner'),
    liveChallengeText: document.getElementById('live-challenge-text'),

    liveCurrentPlayer: document.getElementById('live-current-player'),
    liveGamePresetBadge: document.getElementById('live-game-preset-badge'),
    liveTimerBox: document.getElementById('live-timer-box'),
    liveTimerDisplay: document.getElementById('live-timer-display'),
    liveTimerProgress: document.getElementById('live-timer-progress'),
    livePlayersList: document.getElementById('live-players-list'),
    livePlayersEmpty: document.getElementById('live-players-empty'),

    liveStatRolls: document.getElementById('live-stat-rolls'),
    liveStatAvg: document.getElementById('live-stat-avg'),
    liveStatCrits: document.getElementById('live-stat-crits'),
    liveHistoryList: document.getElementById('live-history-list'),
    liveHistoryEmpty: document.getElementById('live-history-empty'),
    toastContainer: document.getElementById('toast-container'),
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    if (!el.toastContainer) return;
    const div = document.createElement('div');
    div.className = 'pointer-events-auto px-4 py-2 rounded-2xl bg-slate-900/95 border border-cyan-400/40 text-xs font-bold text-white shadow-2xl';
    div.textContent = msg;
    el.toastContainer.appendChild(div);
    setTimeout(function () { div.remove(); }, 2600);
  }

  function getJengaFaceInfo(val) {
    if (SKINS && typeof SKINS.getJengaFace === 'function') return SKINS.getJengaFace(val);
    const list = [
      { id: 1, name: 'Rojo', hex: '#ef4444' },
      { id: 2, name: 'Azul', hex: '#3b82f6' },
      { id: 3, name: 'Verde', hex: '#22c55e' },
      { id: 4, name: 'Amarillo', hex: '#eab308' },
      { id: 5, name: 'Naranja', hex: '#f97316' },
      { id: 6, name: 'Morado', hex: '#a855f7' },
    ];
    return list[(parseInt(val, 10) || 1) - 1] || list[0];
  }

  function setConnStatus(mode, text) {
    if (el.liveConnDot) {
      const map = {
        local: 'w-2 h-2 rounded-full bg-emerald-400 live-dot-pulse shrink-0',
        cloud: 'w-2 h-2 rounded-full bg-cyan-400 shrink-0',
        closed: 'w-2 h-2 rounded-full bg-rose-400 shrink-0',
        warn: 'w-2 h-2 rounded-full bg-amber-400 shrink-0',
      };
      el.liveConnDot.className = map[mode] || 'w-2 h-2 rounded-full bg-slate-500 shrink-0';
    }
    if (el.liveSyncLabel) el.liveSyncLabel.textContent = text;
  }

  function setActivityPill(kind, label) {
    if (!el.liveActivityPill) return;
    if (kind === 'rolling') {
      el.liveActivityPill.className = 'px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black uppercase tracking-wider';
    } else if (kind === 'closed') {
      el.liveActivityPill.className = 'px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[10px] font-black uppercase tracking-wider';
    } else if (kind === 'live') {
      el.liveActivityPill.className = 'px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[10px] font-black uppercase tracking-wider';
    } else {
      el.liveActivityPill.className = 'px-2.5 py-0.5 rounded-full bg-slate-900/90 border border-slate-700 text-slate-300 text-[10px] font-extrabold uppercase tracking-wider';
    }
    el.liveActivityPill.textContent = label;
  }

  function updateAudioUnlockBanner() {
    if (!el.liveAudioUnlockBanner) return;
    const locked = Boolean(soundEnabled && AUDIO && typeof AUDIO.isUnlocked === 'function' && !AUDIO.isUnlocked());
    el.liveAudioUnlockBanner.classList.toggle('hidden', !locked);
  }

  function tryUnlockAudio(playConfirm) {
    if (!soundEnabled || !AUDIO || typeof AUDIO.unlock !== 'function') return;
    const res = AUDIO.unlock();
    const after = function () {
      updateAudioUnlockBanner();
      if (playConfirm && AUDIO.isUnlocked && AUDIO.isUnlocked() && typeof AUDIO.playClick === 'function') {
        AUDIO.playClick();
      }
    };
    if (res && typeof res.then === 'function') res.then(after).catch(after);
    else setTimeout(after, 40);
  }

  function updateSoundUI() {
    if (AUDIO && typeof AUDIO.setEnabled === 'function') AUDIO.setEnabled(soundEnabled);
    if (el.liveSoundBtn) {
      el.liveSoundBtn.setAttribute('aria-pressed', String(soundEnabled));
      el.liveSoundBtn.classList.toggle('text-emerald-300', soundEnabled);
      el.liveSoundBtn.classList.toggle('text-slate-400', !soundEnabled);
    }
    if (el.liveSoundOn) el.liveSoundOn.classList.toggle('hidden', !soundEnabled);
    if (el.liveSoundOff) el.liveSoundOff.classList.toggle('hidden', soundEnabled);
    updateAudioUnlockBanner();
  }

  function updateHostControls() {
    const owner = lastPayload ? lastPayload.roomOwner : '';
    const canEdit = Boolean(ROOMS.canEditRoom(owner));
    if (el.liveEditLink) el.liveEditLink.classList.toggle('hidden', !canEdit);
    if (el.liveReopenBtn) {
      const isClosed = Boolean(lastPayload && lastPayload.roomClosed);
      el.liveReopenBtn.classList.toggle('hidden', !(canEdit && isClosed));
    }
  }

  function formatClosedDate(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) + ' ' +
        d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function formatTimerMMSS(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function updateLiveTimerUI() {
    if (!el.liveTimerBox) return;
    const tCfg = lastPayload && lastPayload.table ? lastPayload.table : null;
    if (!tCfg || tCfg.gamePreset !== 'trivia' || !(tCfg.timerSeconds > 0)) {
      el.liveTimerBox.classList.add('hidden');
      return;
    }
    el.liveTimerBox.classList.remove('hidden');
    let rem = Number.isFinite(Number(tCfg.timerRemaining)) ? Number(tCfg.timerRemaining) : tCfg.timerSeconds;
    if (tCfg.timerRunning && !lastPayload.roomClosed) {
      const elapsed = Math.max(0, (Date.now() - (Number(tCfg.timerSyncedAt) || Date.now())) / 1000);
      rem = Math.max(0, rem - elapsed);
    }
    if (el.liveTimerDisplay) {
      el.liveTimerDisplay.textContent = formatTimerMMSS(rem);
      el.liveTimerDisplay.className = rem <= 10
        ? 'text-lg font-black text-rose-300 tabular-nums'
        : 'text-lg font-black text-cyan-200 tabular-nums';
    }
    if (el.liveTimerProgress) {
      const pct = Math.max(0, Math.min(100, (rem / Math.max(1, tCfg.timerSeconds)) * 100));
      el.liveTimerProgress.style.width = pct.toFixed(1) + '%';
    }
  }

  function showCinemaOverlay(kind, label) {
    if (!el.cinemaOverlay || !el.cinemaBadge) return;
    el.cinemaBadge.className = 'cinema-badge ' + (kind === 'crit' ? 'is-crit' : (kind === 'fumble' ? 'is-fumble' : 'is-replay'));
    el.cinemaBadge.textContent = label;
    el.cinemaOverlay.classList.remove('hidden');
  }

  function hideCinemaOverlay() {
    if (el.cinemaOverlay) el.cinemaOverlay.classList.add('hidden');
  }

  function showRollHud(entry) {
    if (!entry || !el.resultHud || !el.resultHudCard) {
      if (el.resultHud) el.resultHud.classList.add('hidden');
      return;
    }
    const isJengaOnly = Array.isArray(entry.dice) && entry.dice.length > 0 && entry.dice.every(function (d) { return d.sides === 'jenga'; });
    el.resultHud.classList.remove('hidden');
    el.resultHudCard.className = 'result-hud-card result-pop rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2' +
      (!isJengaOnly && entry.crit ? ' is-crit' : (!isJengaOnly && entry.fumble ? ' is-fumble' : ''));

    if (isJengaOnly) {
      const firstFace = getJengaFaceInfo(entry.dice[0].value);
      el.hudTotal.textContent = entry.dice.length === 1 ? firstFace.name.toUpperCase() : (entry.dice.length + 'x JENGA');
      el.hudDiceBreakdown.innerHTML = entry.dice.map(function (d) {
        const f = getJengaFaceInfo(d.value);
        return '<span class="px-2.5 py-0.5 rounded-lg border text-[11px] font-black uppercase" style="background:' + f.hex + '22;border-color:' + f.hex + ';color:' + f.hex + ';">' + escapeHtml(f.name) + '</span>';
      }).join('');
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border';
      el.hudSpecialBadge.style.background = firstFace.hex + '26';
      el.hudSpecialBadge.style.borderColor = firstFace.hex;
      el.hudSpecialBadge.style.color = firstFace.hex;
      el.hudSpecialBadge.textContent = 'Saca bloque ' + firstFace.name;
    } else {
      el.hudSpecialBadge.style.background = '';
      el.hudSpecialBadge.style.borderColor = '';
      el.hudSpecialBadge.style.color = '';
      el.hudTotal.textContent = String(entry.total);
      const chips = (entry.dice || []).map(function (d) {
        if (d.sides === 'jenga') {
          const f = getJengaFaceInfo(d.value);
          return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border text-[11px] font-extrabold" style="border-color:' + f.hex + ';color:' + f.hex + ';">Jenga: ' + escapeHtml(f.name) + '</span>';
        }
        const c = ENGINE.getDieColor(d.sides).edge;
        const faded = d.dropped ? 'opacity-40 line-through' : '';
        return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border text-[11px] font-extrabold tabular-nums ' + faded + '" style="border-color:' + c + '66;color:' + c + ';">D' + d.sides + ': ' + d.value + '</span>';
      });
      if (entry.modifier) {
        chips.push('<span class="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-slate-200 tabular-nums">' + (entry.modifier > 0 ? '+' : '') + entry.modifier + '</span>');
      }
      if (entry.critBonus > 0) {
        chips.push('<span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/45 text-[11px] font-black text-emerald-200 tabular-nums">+' + entry.critBonus + ' Crítico</span>');
      }
      el.hudDiceBreakdown.innerHTML = chips.join('');

      if (entry.dc) {
        const dcCls = entry.dcPassed ? 'dc-badge-pass' : 'dc-badge-fail';
        el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ' + dcCls;
        el.hudSpecialBadge.textContent = 'CD ' + entry.dc + ' · ' + (entry.dcLabel || (entry.dcPassed ? 'ÉXITO' : 'FALLO'));
      } else if (entry.crit) {
        el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/50 text-emerald-200';
        el.hudSpecialBadge.textContent = entry.critBonus > 0 ? ('¡Crítico! +' + entry.critBonus) : '¡Crítico!';
      } else if (entry.fumble) {
        el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/20 border border-rose-400/50 text-rose-200';
        el.hudSpecialBadge.textContent = '¡Pifia!';
      } else if (entry.macroName) {
        el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-500/20 border border-indigo-400/40 text-indigo-200';
        el.hudSpecialBadge.textContent = entry.macroName;
      } else {
        el.hudSpecialBadge.className = 'hidden';
      }
    }

    if (el.liveReplayBtn) {
      el.liveReplayBtn.classList.toggle('hidden', !(ok3d && lastRecording));
    }
  }

  function renderPlayersAndTable(payload) {
    const tCfg = payload.table || { gamePreset: 'classic', hpMode: false, round: 1, startingHp: 20 };
    const preset = TABLE && typeof TABLE.getGamePreset === 'function'
      ? TABLE.getGamePreset(tCfg.gamePreset)
      : { id: 'classic', label: 'Clásico', scoreLabel: 'Puntos' };
    const players = Array.isArray(payload.players) ? payload.players : [];
    const activePlayer = players[payload.turnIdx] || null;

    if (el.liveRoundPill) el.liveRoundPill.textContent = 'Ronda ' + (tCfg.round || 1);
    if (el.liveGamePresetBadge) el.liveGamePresetBadge.textContent = preset.label;
    if (el.liveCurrentPlayer) el.liveCurrentPlayer.textContent = activePlayer ? activePlayer.name : 'Sin jugadores';
    if (el.liveTurnPill) el.liveTurnPill.textContent = activePlayer ? ('Turno de ' + activePlayer.name) : 'Modo libre';

    if (!el.livePlayersList || !el.livePlayersEmpty) return;
    if (!players.length) {
      el.livePlayersList.innerHTML = '';
      el.livePlayersEmpty.classList.remove('hidden');
      return;
    }
    el.livePlayersEmpty.classList.add('hidden');
    el.livePlayersList.innerHTML = players.map(function (p, idx) {
      const isTurn = idx === payload.turnIdx;
      const maxHp = Math.max(1, Number(p.maxHp) || tCfg.startingHp || 20);
      const hp = Math.max(0, Math.min(maxHp, Number.isFinite(Number(p.hp)) ? Number(p.hp) : maxHp));
      const hpPct = Math.round((hp / maxHp) * 100);
      const isKo = tCfg.hpMode && hp <= 0;
      const scoreText = TABLE && typeof TABLE.formatScore === 'function'
        ? TABLE.formatScore(p.score || 0, tCfg)
        : String(p.score || 0);
      const hpBar = tCfg.hpMode
        ? '<div class="mt-1.5 space-y-0.5">' +
            '<div class="flex items-center justify-between text-[10px] font-bold">' +
              '<span class="' + (isKo ? 'text-rose-300' : 'text-emerald-200') + '">' + (isKo ? 'KO · 0' : 'HP ' + hp) + ' / ' + maxHp + '</span>' +
              '<span class="text-slate-400">' + hpPct + '%</span>' +
            '</div>' +
            '<div class="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div class="h-full transition-all" style="width:' + hpPct + '%;background:' + (hpPct <= 25 ? '#fb7185' : (hpPct <= 55 ? '#fbbf24' : '#34d399')) + ';"></div></div>' +
          '</div>'
        : '';
      return '<div class="px-3 py-2.5 rounded-2xl border ' + (isTurn ? 'bg-cyan-500/12 border-cyan-400/50' : 'bg-slate-950/75 border-slate-800') + '">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<div class="flex items-center gap-2 min-w-0">' +
            '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + escapeHtml(p.color || '#22d3ee') + ';"></span>' +
            '<span class="text-xs sm:text-sm font-black text-white truncate">' + escapeHtml(p.name) + '</span>' +
            (isTurn ? '<span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[9px] font-black uppercase">Turno</span>' : '') +
            (isKo ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[9px] font-black uppercase">KO</span>' : '') +
          '</div>' +
          '<div class="text-right shrink-0">' +
            '<p class="text-sm font-black text-white tabular-nums leading-none">' + escapeHtml(scoreText) + '</p>' +
            '<p class="text-[9px] font-bold text-slate-400 mt-0.5">' + escapeHtml(preset.scoreLabel || 'Puntos') + '</p>' +
          '</div>' +
        '</div>' +
        hpBar +
      '</div>';
    }).join('');
  }

  function renderHistory(payload) {
    const history = Array.isArray(payload.history) ? payload.history : [];
    const totalRolls = history.length;
    const numericTotals = history.filter(function (h) {
      return !(Array.isArray(h.dice) && h.dice.length > 0 && h.dice.every(function (d) { return d.sides === 'jenga'; }));
    }).map(function (h) { return Number(h.total) || 0; });
    const avg = numericTotals.length
      ? (numericTotals.reduce(function (a, b) { return a + b; }, 0) / numericTotals.length).toFixed(1)
      : '0';
    const crits = history.filter(function (h) { return Boolean(h.crit); }).length;

    if (el.liveStatRolls) el.liveStatRolls.textContent = String(totalRolls);
    if (el.liveStatAvg) el.liveStatAvg.textContent = String(avg);
    if (el.liveStatCrits) el.liveStatCrits.textContent = String(crits);

    if (!el.liveHistoryList || !el.liveHistoryEmpty) return;
    if (!history.length) {
      el.liveHistoryList.innerHTML = '';
      el.liveHistoryEmpty.classList.remove('hidden');
      return;
    }
    el.liveHistoryEmpty.classList.add('hidden');
    el.liveHistoryList.innerHTML = history.map(function (h) {
      const isJengaOnly = Array.isArray(h.dice) && h.dice.length > 0 && h.dice.every(function (d) { return d.sides === 'jenga'; });
      const diceSummary = (h.dice || []).map(function (d) {
        if (d.sides === 'jenga') return 'Jenga: ' + getJengaFaceInfo(d.value).name;
        return 'D' + d.sides + ':' + d.value;
      }).join(' · ');
      const totalBadge = isJengaOnly
        ? escapeHtml(getJengaFaceInfo(h.dice[0].value).name.toUpperCase())
        : String(h.total);
      const pillCls = h.crit
        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
        : (h.fumble ? 'bg-rose-500/20 border-rose-400/50 text-rose-200' : 'bg-slate-900 border-slate-700 text-white');
      return '<div class="px-3 py-2 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-1">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<div class="min-w-0 flex items-center gap-2">' +
            '<span class="px-2 py-0.5 rounded-lg border text-xs font-black tabular-nums ' + pillCls + '">' + totalBadge + '</span>' +
            '<span class="text-xs font-bold text-slate-200 truncate">' + escapeHtml(h.player || h.macroName || 'Tirada') + '</span>' +
          '</div>' +
          '<span class="text-[10px] font-semibold text-slate-500 tabular-nums shrink-0">' + escapeHtml(h.time || '') + '</span>' +
        '</div>' +
        '<p class="text-[10px] text-slate-400 truncate">' + escapeHtml(diceSummary) + (h.modifier ? (' · Mod ' + (h.modifier > 0 ? '+' : '') + h.modifier) : '') + '</p>' +
        (h.challenge ? '<p class="text-[10px] text-cyan-200/85 truncate">Reto: ' + escapeHtml(h.challenge) + '</p>' : '') +
      '</div>';
    }).join('');
  }

  function applyAppearance(payload) {
    const skin = payload.diceSkin || 'classic';
    const mat = payload.tableMat || 'studio';
    const accent = payload.diceAccent || 'by_type';
    if (el.diceArenaWrap) el.diceArenaWrap.setAttribute('data-mat', mat);
    if (AUDIO && typeof AUDIO.setMaterial === 'function') AUDIO.setMaterial(skin);
    if (ENGINE && typeof ENGINE.setAppearance === 'function') {
      ENGINE.setAppearance({ diceSkin: skin, tableMat: mat, diceAccent: accent });
    }
    if (el.liveStylePill && SKINS) {
      const sObj = typeof SKINS.getSkin === 'function' ? SKINS.getSkin(skin) : { label: skin };
      const mObj = typeof SKINS.getMat === 'function' ? SKINS.getMat(mat) : { label: mat };
      el.liveStylePill.textContent = (sObj.label || skin) + ' · ' + (mObj.label || mat);
    }
  }

  function playRollSound(entry) {
    if (!soundEnabled || !AUDIO || !entry) return;
    if (entry.crit) AUDIO.playCrit();
    else if (entry.fumble) AUDIO.playFumble();
    else AUDIO.playResult();
  }

  function runCinemaFollowUp(entry) {
    if (!ok3d || !lastRecording || !entry) return;
    if (!(entry.crit || entry.fumble)) return;
    const isJengaOnly = Array.isArray(entry.dice) && entry.dice.length > 0 && entry.dice.every(function (d) { return d.sides === 'jenga'; });
    if (isJengaOnly || !lastPayload || lastPayload.cinematicEnabled === false) return;
    let focusIdx = 0;
    const th = entry.critThreshold || 20;
    const hitIdx = (entry.dice || []).findIndex(function (d) {
      if (d.dropped) return false;
      if (entry.crit) return (d.sides === 20 && d.value >= th) || d.value === d.sides;
      return d.sides === 20 && d.value === 1;
    });
    if (hitIdx !== -1) focusIdx = hitIdx;
    if (AUDIO && soundEnabled && typeof AUDIO.playSlowMoWhoosh === 'function') AUDIO.playSlowMoWhoosh();
    showCinemaOverlay(entry.crit ? 'crit' : 'fumble', entry.crit ? 'CRÍTICO · CÁMARA LENTA' : 'PIFIA · CÁMARA LENTA');
    ENGINE.playExternalRecording(lastRecording, {
      speed: 0.35,
      tailSeconds: 1.4,
      focusIndex: focusIdx,
      kind: entry.crit ? 'crit' : 'fumble',
      staticCamera: false,
      onDone: function () {
        hideCinemaOverlay();
      },
    });
  }

  function applyPayloadMeta(payload, source) {
    lastPayload = payload;
    if (el.liveTitle) el.liveTitle.textContent = payload.title || 'Dado 3D · Sala en Vivo';
    applyAppearance(payload);

    const isClosed = Boolean(payload.roomClosed);
    if (el.liveClosedBanner) el.liveClosedBanner.classList.toggle('hidden', !isClosed);
    if (isClosed) {
      const who = payload.roomClosedBy ? ('Cerrada por ' + payload.roomClosedBy) : 'Cerrada por el anfitrión';
      const when = formatClosedDate(payload.roomClosedAt);
      if (el.liveClosedDetail) el.liveClosedDetail.textContent = who + (when ? (' · ' + when) : '') + '. Puedes ver el resultado final y el historial.';
      setConnStatus('closed', 'Sala cerrada');
      setActivityPill('closed', 'Sala cerrada');
    } else if (source === 'local') {
      setConnStatus('local', 'En vivo · Instantáneo');
      if (!isAnimatingRemote && !pendingRollStartTimer && !liveStreamedRollId) setActivityPill('live', 'En vivo');
    } else {
      setConnStatus('cloud', 'En vivo · Nube');
      if (!isAnimatingRemote && !pendingRollStartTimer && !liveStreamedRollId) setActivityPill('live', 'En vivo');
    }

    if (el.liveChallengeBanner && el.liveChallengeText) {
      if (payload.activeChallenge) {
        el.liveChallengeText.textContent = payload.activeChallenge;
        el.liveChallengeBanner.classList.remove('hidden');
      } else {
        el.liveChallengeBanner.classList.add('hidden');
      }
    }

    renderPlayersAndTable(payload);
    renderHistory(payload);
    updateLiveTimerUI();
    updateHostControls();
  }

  function startSynchronizedRoll(ev, payload, source) {
    if (pendingRollStartTimer) {
      clearTimeout(pendingRollStartTimer);
      pendingRollStartTimer = null;
    }
    if (ev.recording) lastRecording = ev.recording;
    applyAppearance(payload);
    pendingPostRollPayload = payload;
    pendingPostRollSource = source || '';

    const entry = ev.entry || payload.lastRoll;
    const nowMs = Date.now();
    const updatedAt = Number(payload.updatedAt) || nowMs;
    const startedAt = Number(ev.scheduledStartAt || ev.startedAt) || nowMs;
    const clocksSynced = Math.abs(nowMs - updatedAt) < 15000;
    const rawWaitMs = clocksSynced ? (startedAt - nowMs) : (startedAt - updatedAt);

    function finishSyncRoll() {
      isAnimatingRemote = false;
      const finalPayload = pendingPostRollPayload || payload;
      const finalSource = pendingPostRollSource || source;
      pendingPostRollPayload = null;
      pendingPostRollSource = '';
      applyPayloadMeta(finalPayload, finalSource);
      setActivityPill(finalPayload.roomClosed ? 'closed' : 'live', finalPayload.roomClosed ? 'Sala cerrada' : 'En vivo');
      showRollHud(entry);
      playRollSound(entry);
      runCinemaFollowUp(entry);
    }

    function beginLiveRollPlayback(offsetSec) {
      isAnimatingRemote = true;
      setActivityPill('rolling', 'Lanzando dados...');
      if (soundEnabled && AUDIO && offsetSec < 0.25) AUDIO.playShake();
      if (ok3d && ev.recording && typeof ENGINE.playExternalRecording === 'function') {
        ENGINE.playExternalRecording(ev.recording, {
          speed: 1,
          staticCamera: true,
          startAtSec: offsetSec,
          onDone: finishSyncRoll,
        });
      } else {
        if (ok3d && typeof ENGINE.setPreviewDice === 'function') {
          ENGINE.setPreviewDice(payload.tray || [6, 6]);
        }
        finishSyncRoll();
      }
    }

    if (rawWaitMs > 25 && rawWaitMs < 8000) {
      setActivityPill('rolling', 'Sincronizando tirada...');
      pendingRollStartTimer = setTimeout(function () {
        pendingRollStartTimer = null;
        beginLiveRollPlayback(0);
      }, rawWaitMs);
      return;
    }

    const effectiveAgeSec = clocksSynced
      ? Math.max(0, (nowMs - startedAt) / 1000)
      : Math.max(0, (updatedAt - startedAt) / 1000);
    const dur = (ev.recording && Number(ev.recording.duration)) ? Number(ev.recording.duration) : (Number(ev.duration) || 1.5);

    if (ev.recording && effectiveAgeSec < Math.max(0.2, dur - 0.15)) {
      beginLiveRollPlayback(effectiveAgeSec);
    } else {
      if (ok3d && ev.recording && typeof ENGINE.showSettledRecording === 'function') {
        ENGINE.showSettledRecording(ev.recording);
      }
      finishSyncRoll();
    }
  }

  function handleIncomingPayload(payload, source) {
    if (!payload || typeof payload !== 'object') return;
    if (payload.roomCode && roomCode && ROOMS.sanitizeRoomCode(payload.roomCode) !== roomCode) return;

    const incomingTs = Number(payload.updatedAt) || 0;
    const ev = payload.rollEvent && typeof payload.rollEvent === 'object' ? payload.rollEvent : null;
    const isNewScheduledOrSettled = Boolean(ev && (ev.phase === 'scheduled' || ev.phase === 'settled') && ev.id && ev.id !== lastRollEventId);

    if (source === 'local') lastLocalMsgAt = Date.now();
    lastActivityAt = Date.now();

    // Si es un aviso inmediato de lanzamiento en curso (modo legado)
    if (ev && ev.phase === 'rolling' && ev.id && ev.id !== lastRollingEventId) {
      lastRollingEventId = ev.id;
      setActivityPill('rolling', 'Lanzando dados...');
      if (soundEnabled && AUDIO) AUDIO.playShake();
      scheduleNextPoll(POLL_FAST_MS);
    }

    const isFresh = !hasLoadedOnce || incomingTs >= lastUpdatedAt || isNewScheduledOrSettled;
    if (!isFresh) return;

    // Evitar spoilers de marcador/historial mientras esperamos o animamos la tirada sincronizada
    if ((isAnimatingRemote || pendingRollStartTimer) && !isNewScheduledOrSettled) {
      pendingPostRollPayload = payload;
      pendingPostRollSource = source || '';
      return;
    }

    lastUpdatedAt = Math.max(lastUpdatedAt, incomingTs);
    const nextTraySig = JSON.stringify(payload.tray || [6, 6]);

    if (isNewScheduledOrSettled) {
      const wasStreamedLive = liveStreamedRollId === ev.id;
      lastRollEventId = ev.id;
      if (ev.recording) lastRecording = ev.recording;

      if (!hasLoadedOnce) {
        // Carga inicial: mostrar el estado final quieto sin re-animar tiradas viejas
        applyPayloadMeta(payload, source);
        if (ok3d && ev.recording && typeof ENGINE.showSettledRecording === 'function') {
          ENGINE.showSettledRecording(ev.recording);
        } else if (ok3d && typeof ENGINE.setPreviewDice === 'function') {
          ENGINE.setPreviewDice(payload.tray || [6, 6]);
        }
        showRollHud(ev.entry || payload.lastRoll);
      } else if (wasStreamedLive) {
        liveStreamedRollId = '';
        applyPayloadMeta(payload, source);
        if (ok3d && ev.recording && Array.isArray(ev.recording.frames) && ev.recording.frames.length) {
          const finalPoses = ev.recording.frames[ev.recording.frames.length - 1].poses;
          if (typeof ENGINE.endLiveFrameStream === 'function') ENGINE.endLiveFrameStream(finalPoses);
          if (typeof ENGINE.showSettledRecording === 'function') ENGINE.showSettledRecording(ev.recording);
        } else if (ok3d && typeof ENGINE.endLiveFrameStream === 'function') {
          ENGINE.endLiveFrameStream();
        }
        const settledEntry = ev.entry || payload.lastRoll;
        setActivityPill(payload.roomClosed ? 'closed' : 'live', payload.roomClosed ? 'Sala cerrada' : 'En vivo');
        showRollHud(settledEntry);
        playRollSound(settledEntry);
        runCinemaFollowUp(settledEntry);
      } else {
        // Sincronizacion programada estilo Ruleta v4.0 (sin retraso ni spoilers)
        startSynchronizedRoll(ev, payload, source);
      }
    } else {
      applyPayloadMeta(payload, source);
      const settledEntry = payload.lastRoll;
      if (!hasLoadedOnce) {
        if (ok3d && typeof ENGINE.setPreviewDice === 'function') {
          ENGINE.setPreviewDice(payload.tray || [6, 6]);
        }
        if (settledEntry) showRollHud(settledEntry);
      } else {
        if (payload.lastRoll === null && !settledEntry && el.resultHud) {
          el.resultHud.classList.add('hidden');
        }
        if (ok3d && nextTraySig !== lastTraySig && !isAnimatingRemote && !liveStreamedRollId && typeof ENGINE.setPreviewDice === 'function') {
          ENGINE.setPreviewDice(payload.tray || [6, 6]);
        }
      }
    }
    lastTraySig = nextTraySig;
    hasLoadedOnce = true;
  }

  function scheduleNextPoll(delayMs) {
    if (pollTimer) clearTimeout(pollTimer);
    if (!roomCode) return;
    const localRecent = (Date.now() - lastLocalMsgAt) < 12000;
    const activeRecent = (Date.now() - lastActivityAt) < 20000;
    const wait = typeof delayMs === 'number'
      ? delayMs
      : (localRecent ? POLL_LOCAL_FALLBACK_MS : (activeRecent ? POLL_FAST_MS : POLL_IDLE_MS));
    pollTimer = setTimeout(pollRoomCloud, wait);
  }

  async function pollRoomCloud(force) {
    if (!roomCode || pollInFlight) return;
    pollInFlight = true;
    try {
      const res = await ROOMS.fetchRoom(roomCode);
      if (res && res.ok && res.data && typeof res.data === 'object') {
        handleIncomingPayload(res.data, 'cloud');
      } else if (!hasLoadedOnce) {
        const local = ROOMS.readLocal(roomCode);
        if (local) {
          handleIncomingPayload(local, 'local');
        } else {
          setConnStatus('warn', 'Sala sin datos aún (esperando anfitrión...)');
        }
      }
    } catch (_) {
      if (!hasLoadedOnce) setConnStatus('warn', 'Sin conexión a la nube (modo local)');
    } finally {
      pollInFlight = false;
      if (force) showToast('Sala actualizada.');
      scheduleNextPoll();
    }
  }

  function connectRoom(code) {
    const clean = ROOMS.sanitizeRoomCode(code);
    if (!clean) {
      if (el.liveJoinCard) el.liveJoinCard.classList.remove('hidden');
      if (el.liveStageGrid) el.liveStageGrid.classList.add('hidden');
      return;
    }
    roomCode = clean;
    if (el.liveRoomBadge) el.liveRoomBadge.textContent = 'Sala: ' + clean;
    if (el.liveJoinCard) el.liveJoinCard.classList.add('hidden');
    if (el.liveStageGrid) el.liveStageGrid.classList.remove('hidden');
    setConnStatus('cloud', 'Conectando con la sala ' + clean + '...');

    // Inicializar motor 3D una vez visible el contenedor
    if (!ok3d) {
      ok3d = ENGINE.init(el.diceCanvas, {
        onBounce: function (intensity) {
          if (soundEnabled && AUDIO) AUDIO.playBounce(intensity);
        },
      });
      if (!ok3d && el.webglFallback) el.webglFallback.classList.remove('hidden');
    } else if (typeof ENGINE.resize === 'function') {
      ENGINE.resize();
    }

    // Canal instantaneo del mismo navegador
    if (channel && typeof channel.close === 'function') channel.close();
    channel = ROOMS.createChannel(clean);
    if (channel) {
      channel.onmessage = function (ev) {
        const msg = ev && ev.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'dado3d_live_start' && msg.rollId) {
          lastLocalMsgAt = Date.now();
          lastActivityAt = Date.now();
          liveStreamedRollId = msg.rollId;
          lastRollingEventId = msg.rollId;
          setActivityPill('rolling', 'Lanzando dados...');
          if (soundEnabled && AUDIO) AUDIO.playShake();
        } else if (msg.type === 'dado3d_live_frame' && msg.rollId && Array.isArray(msg.specs) && Array.isArray(msg.poses)) {
          lastLocalMsgAt = Date.now();
          lastActivityAt = Date.now();
          liveStreamedRollId = msg.rollId;
          if (ok3d && typeof ENGINE.applyLiveFrame === 'function') {
            ENGINE.applyLiveFrame(msg.specs, msg.poses);
          }
        } else if (msg.type === 'dado3d_live_bounce') {
          lastLocalMsgAt = Date.now();
          if (soundEnabled && AUDIO && typeof AUDIO.playBounce === 'function') {
            AUDIO.playBounce(msg.intensity);
          }
        } else if (msg.type === 'dado3d_room_update' && msg.payload) {
          handleIncomingPayload(msg.payload, 'local');
        }
      };
      try {
        channel.postMessage({ type: 'dado3d_live_hello', roomCode: clean });
      } catch (_) {}
    }

    window.addEventListener('storage', function (e) {
      if (e.key === ROOMS.LOCAL_ROOM_PREFIX + clean && e.newValue) {
        try {
          handleIncomingPayload(JSON.parse(e.newValue), 'local');
        } catch (_) {}
      }
    });

    const cached = ROOMS.readLocal(clean);
    if (cached) handleIncomingPayload(cached, 'local');

    if (timerIntervalId) clearInterval(timerIntervalId);
    timerIntervalId = setInterval(updateLiveTimerUI, 250);

    tryUnlockAudio(false);
    pollRoomCloud(false);
  }

  function bindEvents() {
    if (el.liveAudioUnlockBanner) {
      el.liveAudioUnlockBanner.addEventListener('click', function () {
        tryUnlockAudio(true);
      });
    }
    const autoUnlockOnce = function () {
      if (soundEnabled && AUDIO && typeof AUDIO.isUnlocked === 'function' && !AUDIO.isUnlocked()) {
        tryUnlockAudio(false);
      }
    };
    document.addEventListener('pointerdown', autoUnlockOnce, { passive: true });
    document.addEventListener('keydown', autoUnlockOnce, { passive: true });

    if (el.liveJoinForm) {
      el.liveJoinForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const code = ROOMS.sanitizeRoomCode(el.liveJoinInput ? el.liveJoinInput.value : '');
        if (!code) {
          showToast('Escribe un código válido (4 a 12 letras o números).');
          return;
        }
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('room', code);
          window.history.replaceState({}, '', url.toString());
        } catch (_) {}
        connectRoom(code);
      });
    }

    if (el.liveSoundBtn) {
      el.liveSoundBtn.addEventListener('click', function () {
        soundEnabled = !soundEnabled;
        if (AUDIO && soundEnabled) {
          AUDIO.unlock();
          AUDIO.playClick();
        }
        updateSoundUI();
      });
    }

    if (el.liveRefreshBtn) {
      el.liveRefreshBtn.addEventListener('click', function () {
        if (!roomCode) return;
        if (channel) {
          try { channel.postMessage({ type: 'dado3d_live_hello', roomCode: roomCode }); } catch (_) {}
        }
        pollRoomCloud(true);
      });
    }

    if (el.liveCopyBtn) {
      el.liveCopyBtn.addEventListener('click', function () {
        const href = roomCode ? ROOMS.buildLiveUrl(roomCode, window.location.href) : window.location.href;
        STORAGE_FALLBACK_COPY(href).then(function (ok) {
          showToast(ok ? 'Enlace de sala copiado.' : 'No se pudo copiar el enlace.');
        });
      });
    }

    if (el.liveReplayBtn) {
      el.liveReplayBtn.addEventListener('click', function () {
        if (!ok3d || !lastRecording || ENGINE.isReplaying()) return;
        showCinemaOverlay('replay', 'REPETICIÓN · 0.5x');
        if (AUDIO && soundEnabled && typeof AUDIO.playSlowMoWhoosh === 'function') AUDIO.playSlowMoWhoosh();
        ENGINE.playExternalRecording(lastRecording, {
          speed: 0.5,
          staticCamera: false,
          onDone: function () {
            hideCinemaOverlay();
          },
        });
      });
    }

    if (el.skipReplayBtn) {
      el.skipReplayBtn.addEventListener('click', function () {
        ENGINE.stopReplay();
        hideCinemaOverlay();
      });
    }

    if (el.liveReopenBtn) {
      el.liveReopenBtn.addEventListener('click', async function () {
        if (!roomCode || !ROOMS.canEditRoom(lastPayload ? lastPayload.roomOwner : '')) return;
        el.liveReopenBtn.disabled = true;
        const res = await ROOMS.reopenRoom(roomCode, lastPayload, channel);
        el.liveReopenBtn.disabled = false;
        if (res && res.data) {
          handleIncomingPayload(res.data, res.cloudSynced ? 'cloud' : 'local');
          showToast(res.cloudSynced ? 'Sala reabierta y sincronizada.' : 'Sala reabierta en modo local.');
        }
      });
    }

    window.addEventListener('dado3d:org-changed', updateHostControls);
    window.addEventListener('rdev:auth-changed', updateHostControls);
  }

  function init() {
    updateSoundUI();
    bindEvents();

    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function () {
        updateHostControls();
      }, { variant: 'header' });
    }

    const params = new URLSearchParams(window.location.search || '');
    const incomingCode = ROOMS.sanitizeRoomCode(params.get('room') || '');
    if (incomingCode) {
      connectRoom(incomingCode);
    }
  }

  init();
})();
