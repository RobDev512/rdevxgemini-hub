/**
 * =========================================================================
 * TORNEO EN VIVO v2.0 · PÁGINA HERMANA (ESPECTADORES + MULTI-SALA + ÁRBITRO)
 * - Con ?room=CODIGO: consulta la sala Room_<CODIGO> cada 12s y permite arbitrar
 *   al Organizador dueño de la sala (o al Admin Maestro del Hub).
 * - Sin ?room=: conserva la compatibilidad con el torneo por defecto (App_brackets).
 * - Soporta Grupos, Eliminación Directa, Doble Eliminación, Liga/MVP y Marcador TV.
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.BRACKETS_AUDIO;
  const STORAGE = window.BRACKETS_STORAGE;
  const GROUPS = window.BRACKETS_GROUPS;
  const DOUBLE_ELIM = window.BRACKETS_DOUBLE_ELIM;
  const LEAGUE = window.BRACKETS_LEAGUE;
  const TV = window.BRACKETS_TV;
  const ROOMS = window.BRACKETS_ROOMS;
  const REFRESH_INTERVAL_MS = 12000;
  const roomCodeParam = ROOMS
    ? ROOMS.sanitizeRoomCode(new URLSearchParams(window.location.search).get('room') || '')
    : '';

  let fullCloudData = null; // { presets, activeState }
  let active = null;        // activeState object
  let roomOwner = '';
  let lastUpdatedAt = '';
  let isSaving = false;
  let scoreSaveTimer = null;
  let refreshTimer = null;
  let connectorRaf = null;
  let liveGroupFilter = 'all';
  const liveJornadaByGroup = {};
  let liveLeagueMdIdx = 0;

  const TEAM_COLORS = ['#818cf8', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#c084fc', '#fb923c', '#2dd4bf'];

  const el = {
    liveTitle: document.getElementById('live-title'),
    liveStatusPill: document.getElementById('live-status-pill'),
    liveRoomBadge: document.getElementById('live-room-badge'),
    liveRefreshBtn: document.getElementById('live-refresh-btn'),
    tvModeBtn: document.getElementById('tv-mode-btn'),
    liveCopyLinkBtn: document.getElementById('live-copy-link-btn'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    liveRoleBanner: document.getElementById('live-role-banner'),
    liveRoleDot: document.getElementById('live-role-dot'),
    liveRoleText: document.getElementById('live-role-text'),
    liveUpdatedAt: document.getElementById('live-updated-at'),
    liveRoomToggleBtn: document.getElementById('live-room-toggle-btn'),

    liveEmpty: document.getElementById('live-empty'),
    liveEmptyTitle: document.getElementById('live-empty-title'),
    liveEmptyDesc: document.getElementById('live-empty-desc'),
    liveChampionBanner: document.getElementById('live-champion-banner'),
    liveChampionName: document.getElementById('live-champion-name'),
    liveChampionMembers: document.getElementById('live-champion-members'),
    liveRunnerupName: document.getElementById('live-runnerup-name'),
    liveThirdBadge: document.getElementById('live-third-badge'),
    liveThirdName: document.getElementById('live-third-name'),
    liveConsBadge: document.getElementById('live-cons-badge'),
    liveConsChampName: document.getElementById('live-cons-champ-name'),

    liveUpNextSection: document.getElementById('live-up-next-section'),
    liveUpNextCount: document.getElementById('live-up-next-count'),
    liveUpNextGrid: document.getElementById('live-up-next-grid'),

    liveGroupsSection: document.getElementById('live-groups-section'),
    liveGroupsProgress: document.getElementById('live-groups-progress'),
    liveGroupsFilterBar: document.getElementById('live-groups-filter-bar'),
    liveGroupsGrid: document.getElementById('live-groups-grid'),

    liveBracketSection: document.getElementById('live-bracket-section'),
    liveModeHint: document.getElementById('live-mode-hint'),
    liveBracketCanvasWrap: document.getElementById('live-bracket-canvas-wrap'),
    liveBracketConnectors: document.getElementById('live-bracket-connectors'),
    liveBracketBoard: document.getElementById('live-bracket-board'),
    liveThirdWrap: document.getElementById('live-third-wrap'),
    liveThirdMatch: document.getElementById('live-third-match'),
    liveConsWrap: document.getElementById('live-cons-wrap'),
    liveConsCanvasWrap: document.getElementById('live-cons-canvas-wrap'),
    liveConsConnectors: document.getElementById('live-cons-connectors'),
    liveConsBoard: document.getElementById('live-cons-board'),
    liveDeWrap: document.getElementById('live-de-wrap'),
    liveDeWinnersCanvasWrap: document.getElementById('live-de-winners-canvas-wrap'),
    liveDeWinnersConnectors: document.getElementById('live-de-winners-connectors'),
    liveDeWinnersBoard: document.getElementById('live-de-winners-board'),
    liveDeLosersCanvasWrap: document.getElementById('live-de-losers-canvas-wrap'),
    liveDeLosersConnectors: document.getElementById('live-de-losers-connectors'),
    liveDeLosersBoard: document.getElementById('live-de-losers-board'),
    liveDeGfMatch: document.getElementById('live-de-gf-match'),
    liveDeGfResetWrap: document.getElementById('live-de-gf-reset-wrap'),
    liveDeGfResetMatch: document.getElementById('live-de-gf-reset-match'),

    liveTeamsSection: document.getElementById('live-teams-section'),
    liveTeamsGrid: document.getElementById('live-teams-grid'),

    liveLeagueSection: document.getElementById('live-league-section'),
    liveLeagueSeasonBadge: document.getElementById('live-league-season-badge'),
    liveLeagueMvpPill: document.getElementById('live-league-mvp-pill'),
    liveLeagueStandingsWrap: document.getElementById('live-league-standings-wrap'),
    liveLeagueMatchdaysTabs: document.getElementById('live-league-matchdays-tabs'),
    liveLeagueMatchesList: document.getElementById('live-league-matches-list'),

    confettiCanvas: document.getElementById('confetti-canvas'),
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

  function isAdminMode() {
    return Boolean(window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin());
  }

  function canReferee() {
    if (roomCodeParam) {
      return Boolean(ROOMS && ROOMS.canEditRoom(roomOwner));
    }
    return isAdminMode();
  }

  function isRoomClosed() {
    return Boolean(active && active.roomClosed === true);
  }

  function canEditLive() {
    return canReferee() && !isRoomClosed();
  }

  function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2';
    toast.textContent = msg;
    el.toastContainer.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.remove('opacity-0', 'translate-y-2'); });
    setTimeout(function () {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(function () { toast.remove(); }, 300);
    }, 2800);
  }

  function formatTimeLabel(isoStr) {
    if (!isoStr) return 'Vista local';
    try {
      const d = new Date(isoStr);
      return 'Actualizado: ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (_) {
      return 'Actualizado';
    }
  }

  function cloneEntrant(e) {
    if (!e) return null;
    return {
      id: e.id,
      name: e.name,
      bye: Boolean(e.bye),
      seed: e.seed || null,
      members: Array.isArray(e.members) ? e.members.slice() : [],
    };
  }

  let confettiAnimId = null;
  function launchConfetti() {
    const canvas = el.confettiCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const palette = ['#22d3ee', '#818cf8', '#34d399', '#fbbf24', '#fb7185', '#c084fc'];
    const particles = [];
    for (let i = 0; i < 120; i++) {
      particles.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * 0.15 + Math.random() * h * 0.12,
        vx: (Math.random() - 0.5) * 10,
        vy: -Math.random() * 9 - 3,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1,
      });
    }
    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
    function frame() {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.life <= 0 || p.y > h + 30) continue;
        alive++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.25;
        p.rot += p.vrot;
        p.life -= 0.009;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (alive > 0) confettiAnimId = requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, w, h); confettiAnimId = null; }
    }
    confettiAnimId = requestAnimationFrame(frame);
  }

  // =========================================================================
  // LÓGICA DE AVANCE (SOLO MODO ÁRBITRO ADMIN)
  // =========================================================================

  function clearDownstreamInTree(rounds, fromRound, fromMatch) {
    let r = fromRound + 1;
    let m = Math.floor(fromMatch / 2);
    let slotKey = fromMatch % 2 === 0 ? 'a' : 'b';
    while (r < rounds.length) {
      const target = rounds[r].matches[m];
      if (!target) break;
      target[slotKey] = null;
      target.scoreA = '';
      target.scoreB = '';
      const hadWinner = Boolean(target.winner);
      target.winner = null;
      if (!hadWinner && r + 1 >= rounds.length) break;
      slotKey = m % 2 === 0 ? 'a' : 'b';
      m = Math.floor(m / 2);
      r++;
    }
  }

  function propagateWinnerInTree(rounds, roundIdx, matchIdx, winnerObj) {
    const nextRound = rounds[roundIdx + 1];
    if (!nextRound) return;
    const nextMatch = nextRound.matches[Math.floor(matchIdx / 2)];
    if (nextMatch) {
      nextMatch[matchIdx % 2 === 0 ? 'a' : 'b'] = winnerObj ? cloneEntrant(winnerObj) : null;
    }
  }

  function syncThirdPlace(bracket) {
    if (!bracket || !bracket.thirdPlace || bracket.rounds.length < 2) return;
    const semi = bracket.rounds[bracket.rounds.length - 2];
    const tp = bracket.thirdPlace;
    function loserOf(m) {
      if (!m || !m.winner || !m.a || !m.b) return null;
      const l = m.winner.id === m.a.id ? m.b : m.a;
      return l && !l.bye ? cloneEntrant(l) : null;
    }
    const nextA = loserOf(semi.matches[0]);
    const nextB = loserOf(semi.matches[1]);
    if ((tp.a ? tp.a.id : null) !== (nextA ? nextA.id : null) || (tp.b ? tp.b.id : null) !== (nextB ? nextB.id : null)) {
      tp.a = nextA;
      tp.b = nextB;
      tp.scoreA = '';
      tp.scoreB = '';
      tp.winner = null;
    }
  }

  function syncConsolation(bracket) {
    if (!bracket || !bracket.consolation || !bracket.consolation.rounds.length) return;
    const mainR0 = bracket.rounds[0].matches;
    const cRounds = bracket.consolation.rounds;
    const cR0 = cRounds[0].matches;
    for (let m = 0; m < mainR0.length; m++) {
      const mm = mainR0[m];
      const cIdx = Math.floor(m / 2);
      const cSide = m % 2 === 0 ? 'a' : 'b';
      const cm = cR0[cIdx];
      if (!cm) continue;
      let nextEnt = null;
      if ((mm.a && mm.a.bye) || (mm.b && mm.b.bye)) {
        nextEnt = { id: 'cbye_' + m, name: 'BYE', bye: true, seed: null, members: [] };
      } else if (mm.winner && mm.a && mm.b) {
        const l = mm.winner.id === mm.a.id ? mm.b : mm.a;
        nextEnt = cloneEntrant(l);
      }
      if ((cm[cSide] ? cm[cSide].id : null) !== (nextEnt ? nextEnt.id : null)) {
        cm[cSide] = nextEnt;
        cm.scoreA = '';
        cm.scoreB = '';
        if (cm.winner) {
          clearDownstreamInTree(cRounds, 0, cIdx);
          cm.winner = null;
        }
      }
    }
    for (let c = 0; c < cR0.length; c++) {
      const cm = cR0[c];
      if (cm.winner) continue;
      if (cm.a && cm.a.bye && cm.b && !cm.b.bye) {
        cm.winner = cloneEntrant(cm.b);
        propagateWinnerInTree(cRounds, 0, c, cm.winner);
      } else if (cm.b && cm.b.bye && cm.a && !cm.a.bye) {
        cm.winner = cloneEntrant(cm.a);
        propagateWinnerInTree(cRounds, 0, c, cm.winner);
      }
    }
  }

  async function pushLiveUpdate() {
    if (!canEditLive() || !active) return;
    isSaving = true;
    el.liveUpdatedAt.textContent = 'Guardando en vivo...';
    try {
      let resp = null;
      if (roomCodeParam && ROOMS) {
        resp = await ROOMS.publishRoom(roomCodeParam, active);
      } else if (window.RDEV_CLOUD && window.RDEV_CLOUD.isConfigured()) {
        const payload = {
          presets: (fullCloudData && Array.isArray(fullCloudData.presets)) ? fullCloudData.presets : STORAGE.loadPresets(),
          activeState: active,
        };
        resp = await window.RDEV_CLOUD.saveApp('brackets', payload);
      }
      if (resp && resp.ok) {
        lastUpdatedAt = resp.updatedAt || new Date().toISOString();
        el.liveUpdatedAt.textContent = formatTimeLabel(lastUpdatedAt) + ' · Guardado';
        if (!roomCodeParam) STORAGE.saveState(active);
      } else {
        el.liveUpdatedAt.textContent = 'Error al guardar';
        showToast((resp && resp.error) || 'No se pudo guardar en Sheets.');
      }
    } catch (_) {
      el.liveUpdatedAt.textContent = 'Sin conexión al guardar';
      showToast('Error de red al guardar.');
    } finally {
      isSaving = false;
    }
  }

  function handlePickWinner(tree, roundIdx, matchIdx, side) {
    if (!canEditLive() || !active) return;

    if (tree === 'de_winners' || tree === 'de_losers' || tree === 'de_gf' || tree === 'de_gf_reset') {
      if (!DOUBLE_ELIM || !active.doubleElim) return;
      const res = DOUBLE_ELIM.selectMatchWinner(active.doubleElim, tree, roundIdx, matchIdx, side);
      if (!res.changed) return;
      if (res.resetTriggered) {
        AUDIO.playAdvance();
        showToast('Reset de Gran Final activado.');
      } else if (res.isChampionDecided && (tree === 'de_gf' || tree === 'de_gf_reset')) {
        AUDIO.playChampion();
        launchConfetti();
        showToast('Campeón: ' + res.summary.champion.name);
      } else {
        AUDIO.playAdvance();
      }
      renderAll();
      pushLiveUpdate();
      return;
    }

    if (!active.bracket) return;
    const b = active.bracket;
    const isThird = tree === 'third';
    const isCons = tree === 'cons';
    const rounds = isCons ? (b.consolation && b.consolation.rounds) : b.rounds;
    const match = isThird ? b.thirdPlace : (rounds && rounds[roundIdx] && rounds[roundIdx].matches[matchIdx]);
    if (!match || !match.a || !match.b || match.a.bye || match.b.bye) return;

    const chosen = side === 'a' ? match.a : match.b;
    if (match.winner && match.winner.id === chosen.id) return;

    if (isThird) {
      match.winner = cloneEntrant(chosen);
      AUDIO.playAdvance();
    } else {
      if (match.winner) clearDownstreamInTree(rounds, roundIdx, matchIdx);
      match.winner = cloneEntrant(chosen);
      propagateWinnerInTree(rounds, roundIdx, matchIdx, match.winner);
      if (!isCons) {
        syncThirdPlace(b);
        if (roundIdx === 0) syncConsolation(b);
      }
      const isFinal = roundIdx === rounds.length - 1;
      if (isFinal) {
        AUDIO.playChampion();
        launchConfetti();
        showToast((isCons ? 'Campeón Consolación: ' : 'Campeón: ') + match.winner.name);
      } else {
        AUDIO.playAdvance();
      }
    }

    renderAll();
    pushLiveUpdate();
  }

  // =========================================================================
  // RENDERIZADO
  // =========================================================================

  function updateRoleUI() {
    const owner = canReferee();
    const closed = isRoomClosed();
    const admin = owner && !closed;
    if (el.liveRoomBadge) {
      el.liveRoomBadge.classList.toggle('hidden', !roomCodeParam);
      if (roomCodeParam) el.liveRoomBadge.textContent = 'Sala: ' + roomCodeParam;
    }

    if (el.liveStatusPill) {
      if (closed) {
        el.liveStatusPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold tracking-wide shrink-0';
        el.liveStatusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span><span>SALA CERRADA</span>';
      } else {
        el.liveStatusPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[10px] font-extrabold tracking-wide shrink-0';
        el.liveStatusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span><span>EN VIVO</span>';
      }
    }

    if (el.liveRoomToggleBtn) {
      const canToggle = Boolean(roomCodeParam && owner && active && ROOMS && typeof ROOMS.closeRoom === 'function');
      el.liveRoomToggleBtn.classList.toggle('hidden', !canToggle);
      if (canToggle) {
        el.liveRoomToggleBtn.disabled = false;
        if (closed) {
          el.liveRoomToggleBtn.textContent = 'Reabrir sala';
          el.liveRoomToggleBtn.className = 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition shrink-0 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200';
        } else {
          el.liveRoomToggleBtn.textContent = 'Cerrar sala';
          el.liveRoomToggleBtn.className = 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition shrink-0 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200';
        }
      }
    }

    const roomTag = roomCodeParam ? (' · Sala ' + roomCodeParam) : '';
    if (closed) {
      el.liveRoleBanner.className = 'px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-xs';
      el.liveRoleDot.className = 'w-2 h-2 rounded-full bg-amber-400';
      el.liveRoleText.innerHTML = '<strong>Sala cerrada por el organizador' + escapeHtml(roomTag) + '</strong> · Resultados finales en modo solo consulta.';
      el.liveModeHint.textContent = 'Sala cerrada · Solo lectura';
    } else if (admin) {
      el.liveRoleBanner.className = 'px-4 py-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-2 text-xs';
      el.liveRoleDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
      el.liveRoleText.innerHTML = '<strong>Modo Árbitro / Organizador activo' + escapeHtml(roomTag) + '</strong> · Toca al ganador o edita marcadores para actualizar a todos en vivo.';
      el.liveModeHint.textContent = 'Toca el nombre ganador en cada partido · Se guarda solo en Google Sheets';
    } else {
      el.liveRoleBanner.className = 'px-4 py-2.5 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 flex flex-wrap items-center justify-between gap-2 text-xs';
      el.liveRoleDot.className = 'w-2 h-2 rounded-full bg-cyan-400';
      el.liveRoleText.innerHTML = '<strong>Modo Espectador' + escapeHtml(roomTag) + '</strong> (solo lectura · se actualiza automáticamente cada 12s).';
      el.liveModeHint.textContent = 'Desliza horizontalmente para ver todas las rondas';
    }
  }

  function buildMatchCardHtml(match, tree, roundKey, matchIdx, isFinal, isConsolation) {
    const admin = canEditLive();
    const ready = Boolean(match.a && match.b && !match.a.bye && !match.b.bye);
    const aWon = Boolean(match.winner && match.a && match.winner.id === match.a.id);
    const bWon = Boolean(match.winner && match.b && match.winner.id === match.b.id);
    const aLost = Boolean(match.winner && match.a && !match.a.bye && !aWon);
    const bLost = Boolean(match.winner && match.b && !match.b.bye && !bWon);

    function slotHtml(entrant, side, won, lost, scoreVal) {
      const isBye = Boolean(entrant && entrant.bye);
      const isTbd = !entrant;
      const cls = 'bracket-slot' + (won ? ' is-winner' : '') + (lost ? ' is-loser' : '') + (isBye ? ' is-bye' : '') + (isTbd ? ' is-tbd' : '');
      const label = isTbd ? 'Por definir' : (isBye ? 'BYE' : entrant.name);
      const seedText = entrant && !isBye
        ? (entrant.groupTag ? String(entrant.groupTag) : (entrant.seed ? String(entrant.seed) : '–'))
        : '–';
      const canAct = admin && ready && !isBye && !isTbd;
      const membersText = (!isTbd && !isBye && Array.isArray(entrant.members) && entrant.members.length)
        ? entrant.members.join(' · ')
        : '';

      return (
        '<div class="' + cls + '">' +
          '<button type="button" class="bracket-slot-btn" data-pick-tree="' + tree + '" data-pick-round="' + roundKey + '" data-pick-match="' + matchIdx + '" data-pick-side="' + side + '"' + (canAct ? '' : ' disabled') + '>' +
            '<span class="bracket-seed">' + seedText + '</span>' +
            '<span class="bracket-name-wrap">' +
              '<span class="bracket-name">' + escapeHtml(label) + '</span>' +
              (membersText ? '<span class="bracket-members">' + escapeHtml(membersText) + '</span>' : '') +
            '</span>' +
          '</button>' +
          '<input type="number" min="0" max="999" class="bracket-score-input" data-score-tree="' + tree + '" data-score-round="' + roundKey + '" data-score-match="' + matchIdx + '" data-score-side="' + side + '" value="' + escapeHtml(scoreVal == null ? '' : scoreVal) + '" placeholder="-"' + (canAct ? '' : ' disabled') + ' />' +
        '</div>'
      );
    }

    const boxAttr = (tree === 'main' || tree === 'cons' || tree === 'de_winners' || tree === 'de_losers') ? ' data-match-box="' + roundKey + '_' + matchIdx + '"' : '';
    const extraCls = tree === 'de_losers'
      ? ' is-losers'
      : (tree === 'de_gf' ? ' is-gf' : (tree === 'de_gf_reset' ? ' is-gf-reset' : (isConsolation ? ' is-consolation' : '')));
    return (
      '<div class="bracket-match' + extraCls + (isFinal ? ' is-final' : '') + (ready ? ' is-ready' : '') + '"' + boxAttr + '>' +
        slotHtml(match.a, 'a', aWon, aLost, match.scoreA) +
        slotHtml(match.b, 'b', bWon, bLost, match.scoreB) +
      '</div>'
    );
  }

  function renderTreeInto(boardEl, rounds, tree, isConsolation) {
    boardEl.innerHTML = rounds.map(function (round, rIdx) {
      const isFinalRound = rIdx === rounds.length - 1;
      return (
        '<div class="bracket-round">' +
          '<div class="bracket-round-header">' +
            '<p class="bracket-round-title"' + (isConsolation ? ' style="color:#d8b4fe;"' : '') + '>' + escapeHtml(round.label) + '</p>' +
            '<p class="bracket-round-sub">' + round.matches.length + (round.matches.length === 1 ? ' partido' : ' partidos') + '</p>' +
          '</div>' +
          '<div class="bracket-matches">' +
            round.matches.map(function (m, mIdx) {
              return buildMatchCardHtml(m, tree, String(rIdx), mIdx, isFinalRound, isConsolation);
            }).join('') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function drawConnectors(wrapEl, svgEl, boardEl, rounds, isConsolation, isDoubleElimLosers) {
    if (!wrapEl || !svgEl || !boardEl || !Array.isArray(rounds) || rounds.length < 2) {
      if (svgEl) svgEl.innerHTML = '';
      return;
    }
    const wrapRect = wrapEl.getBoundingClientRect();
    if (!wrapRect.width || !wrapRect.height) return;
    svgEl.setAttribute('viewBox', '0 0 ' + Math.ceil(wrapRect.width) + ' ' + Math.ceil(wrapRect.height));
    svgEl.setAttribute('width', String(Math.ceil(wrapRect.width)));
    svgEl.setAttribute('height', String(Math.ceil(wrapRect.height)));
    const defaultStroke = (isConsolation || isDoubleElimLosers) ? 'rgba(192,132,252,0.34)' : 'rgba(56,189,248,0.34)';
    const wonStroke = (isConsolation || isDoubleElimLosers) ? '#c084fc' : '#34d399';
    const paths = [];
    for (let r = 0; r < rounds.length - 1; r++) {
      const ms = rounds[r].matches;
      for (let m = 0; m < ms.length; m++) {
        const nextM = (isDoubleElimLosers && r % 2 === 0) ? m : Math.floor(m / 2);
        const f = boardEl.querySelector('[data-match-box="' + r + '_' + m + '"]');
        const t = boardEl.querySelector('[data-match-box="' + (r + 1) + '_' + nextM + '"]');
        if (!f || !t) continue;
        const fr = f.getBoundingClientRect();
        const tr = t.getBoundingClientRect();
        const x1 = fr.right - wrapRect.left;
        const y1 = fr.top - wrapRect.top + fr.height / 2;
        const x2 = tr.left - wrapRect.left;
        const y2 = tr.top - wrapRect.top + tr.height / 2;
        const midX = x1 + (x2 - x1) / 2;
        const won = Boolean(ms[m].winner);
        paths.push('<path d="M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' H ' + midX.toFixed(1) + ' V ' + y2.toFixed(1) + ' H ' + x2.toFixed(1) + '" fill="none" stroke="' + (won ? wonStroke : defaultStroke) + '" stroke-width="' + (won ? '2.2' : '1.5') + '" stroke-linecap="round" stroke-linejoin="round" />');
      }
    }
    svgEl.innerHTML = paths.join('');
  }

  function scheduleConnectors() {
    if (connectorRaf) cancelAnimationFrame(connectorRaf);
    connectorRaf = requestAnimationFrame(function () {
      connectorRaf = null;
      if (!active) return;
      if (active.bracketFormat === 'double' && active.doubleElim) {
        drawConnectors(el.liveDeWinnersCanvasWrap, el.liveDeWinnersConnectors, el.liveDeWinnersBoard, active.doubleElim.winners.rounds, false, false);
        drawConnectors(el.liveDeLosersCanvasWrap, el.liveDeLosersConnectors, el.liveDeLosersBoard, active.doubleElim.losers.rounds, true, true);
        return;
      }
      if (!active.bracket) return;
      drawConnectors(el.liveBracketCanvasWrap, el.liveBracketConnectors, el.liveBracketBoard, active.bracket.rounds, false, false);
      if (active.consolationEnabled !== false && active.bracket.consolation) {
        drawConnectors(el.liveConsCanvasWrap, el.liveConsConnectors, el.liveConsBoard, active.bracket.consolation.rounds, true, false);
      }
    });
  }

  function renderUpNext() {
    const hasDouble = Boolean(DOUBLE_ELIM && active && active.bracketFormat === 'double' && active.doubleElim);
    const hasBracket = Boolean(active && active.bracket && Array.isArray(active.bracket.rounds));
    const hasGroups = Boolean(GROUPS && active && active.groupStage && Array.isArray(active.groupStage.groups) && active.groupStage.groups.length > 0);
    const hasLeague = Boolean(LEAGUE && active && active.league && Array.isArray(active.league.matchdays) && active.league.matchdays.length > 0);
    if (!hasBracket && !hasGroups && !hasDouble && !hasLeague) {
      el.liveUpNextSection.classList.add('hidden');
      return;
    }
    const items = [];
    if (hasLeague) {
      const allowD = active.league.allowDraws !== false;
      const mds = active.league.matchdays;
      for (let i = mds.length - 1; i >= 0; i--) {
        const pending = (mds[i].matches || []).filter(function (m) { return !LEAGUE.isMatchPlayed(m, allowD); });
        if (pending.length) {
          pending.forEach(function (m) {
            items.push({ label: (active.league.seasonName || 'Liga') + ' · ' + mds[i].label, match: { a: { name: m.aName, members: m.aMembers }, b: { name: m.bName, members: m.bMembers } }, color: 'purple' });
          });
          break;
        }
      }
    }
    if (hasDouble) {
      DOUBLE_ELIM.getPendingMatches(active.doubleElim).forEach(function (it) {
        items.push({ label: it.label, tree: it.tree, r: it.roundIdx, m: it.matchIdx, match: it.match, color: it.color });
      });
    }
    if (hasGroups) {
      const gs = active.groupStage;
      const allowDraws = gs.config && gs.config.allowDraws !== false;
      gs.groups.forEach(function (g) {
        const rounds = Array.isArray(g.rounds) ? g.rounds : [];
        for (let r = 0; r < rounds.length; r++) {
          const pending = (rounds[r].matches || []).filter(function (m) {
            return m.a && m.b && !GROUPS.isMatchPlayed(m, allowDraws);
          });
          if (pending.length) {
            pending.forEach(function (m) {
              items.push({ label: g.name + ' · ' + rounds[r].label, match: m, color: 'cyan' });
            });
            break;
          }
        }
      });
    }
    if (!hasDouble && hasBracket) {
      const b = active.bracket;
      b.rounds.forEach(function (rnd, rIdx) {
        rnd.matches.forEach(function (m, mIdx) {
          if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
            items.push({ label: rnd.label, tree: 'main', r: rIdx, m: mIdx, match: m, color: 'cyan' });
          }
        });
      });
      if (active.thirdPlaceEnabled !== false && b.thirdPlace && b.thirdPlace.a && b.thirdPlace.b && !b.thirdPlace.winner) {
        items.push({ label: '3er Lugar', tree: 'third', r: 0, m: 0, match: b.thirdPlace, color: 'amber' });
      }
      if (active.consolationEnabled !== false && b.consolation && Array.isArray(b.consolation.rounds)) {
        b.consolation.rounds.forEach(function (rnd, rIdx) {
          rnd.matches.forEach(function (m, mIdx) {
            if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
              items.push({ label: rnd.label, tree: 'cons', r: rIdx, m: mIdx, match: m, color: 'purple' });
            }
          });
        });
      }
    }

    el.liveUpNextSection.classList.toggle('hidden', items.length === 0);
    el.liveUpNextCount.textContent = String(items.length);
    el.liveUpNextGrid.innerHTML = items.slice(0, 6).map(function (it) {
      const m = it.match;
      const badgeCls = it.color === 'purple'
        ? 'bg-purple-500/20 text-purple-200 border-purple-400/35'
        : (it.color === 'amber' ? 'bg-amber-500/20 text-amber-200 border-amber-400/35' : 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35');
      const aMem = Array.isArray(m.a.members) && m.a.members.length ? ' (' + m.a.members.join(', ') + ')' : '';
      const bMem = Array.isArray(m.b.members) && m.b.members.length ? ' (' + m.b.members.join(', ') + ')' : '';
      return (
        '<div class="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2">' +
          '<span class="inline-block px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ' + badgeCls + '">' + escapeHtml(it.label) + '</span>' +
          '<div class="space-y-1 text-xs">' +
            '<p class="font-extrabold text-white truncate">' + escapeHtml(m.a.name) + '<span class="text-slate-400 font-medium">' + escapeHtml(aMem) + '</span></p>' +
            '<p class="text-[10px] font-black text-slate-500 uppercase">vs</p>' +
            '<p class="font-extrabold text-white truncate">' + escapeHtml(m.b.name) + '<span class="text-slate-400 font-medium">' + escapeHtml(bMem) + '</span></p>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function buildLiveStandingsRowsHtml(standings) {
    return standings.map(function (row) {
      const dgStr = row.dg > 0 ? ('+' + row.dg) : String(row.dg);
      const dgCls = row.dg > 0 ? 'text-emerald-300' : (row.dg < 0 ? 'text-rose-300' : 'text-slate-400');
      const formHtml = row.form.length
        ? '<span class="form-strip">' + row.form.map(function (f) {
            const cls = f === 'W' ? 'is-w' : (f === 'D' ? 'is-d' : 'is-l');
            const lbl = f === 'W' ? 'G' : (f === 'D' ? 'E' : 'P');
            return '<span class="form-dot ' + cls + '">' + lbl + '</span>';
          }).join('') + '</span>'
        : '<span class="text-slate-600">-</span>';
      return (
        '<tr class="' + (row.qualified ? 'is-qualified' : '') + '">' +
          '<td><span class="pos-badge' + (row.qualified ? ' is-q' : '') + '">' + row.pos + '</span></td>' +
          '<td class="col-team" title="' + escapeHtml(row.name) + '">' + escapeHtml(row.name) + '</td>' +
          '<td>' + row.pj + '</td>' +
          '<td class="text-emerald-300/90 font-semibold">' + row.g + '</td>' +
          '<td class="text-amber-200/80">' + row.e + '</td>' +
          '<td class="text-rose-300/80">' + row.p + '</td>' +
          '<td>' + row.gf + '</td>' +
          '<td>' + row.gc + '</td>' +
          '<td class="font-bold ' + dgCls + '">' + dgStr + '</td>' +
          '<td class="font-black text-white text-xs">' + row.pts + '</td>' +
          '<td>' + formHtml + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function refreshLiveGroupStandingsInPlace(gIdx) {
    if (!GROUPS || !active || !active.groupStage || !el.liveGroupsGrid) return;
    const summary = GROUPS.getGroupStageSummary(active.groupStage);
    const gt = summary.groupTables[gIdx];
    if (!gt) return;
    const tbody = el.liveGroupsGrid.querySelector('[data-live-standings-body="' + gIdx + '"]');
    if (tbody) tbody.innerHTML = buildLiveStandingsRowsHtml(gt.standings);
    const prog = el.liveGroupsGrid.querySelector('[data-live-group-progress="' + gIdx + '"]');
    if (prog) prog.textContent = gt.played + '/' + gt.total + ' jugados';
    if (el.liveGroupsProgress) el.liveGroupsProgress.textContent = summary.playedMatches + '/' + summary.totalMatches + ' jugados';
  }

  function renderGroups() {
    if (!el.liveGroupsSection || !el.liveGroupsGrid) return;
    const gs = active && active.groupStage;
    const hasGroups = Boolean(GROUPS && gs && Array.isArray(gs.groups) && gs.groups.length > 0);
    el.liveGroupsSection.classList.toggle('hidden', !hasGroups);
    if (!hasGroups) {
      el.liveGroupsGrid.innerHTML = '';
      if (el.liveGroupsFilterBar) el.liveGroupsFilterBar.classList.add('hidden');
      return;
    }

    const admin = canEditLive();
    const allowDraws = gs.config && gs.config.allowDraws !== false;
    const summary = GROUPS.getGroupStageSummary(gs);
    if (el.liveGroupsProgress) el.liveGroupsProgress.textContent = summary.playedMatches + '/' + summary.totalMatches + ' jugados';

    const gCount = gs.groups.length;
    if (liveGroupFilter !== 'all' && !gs.groups.some(function (_, idx) { return String(idx) === liveGroupFilter; })) {
      liveGroupFilter = 'all';
    }
    if (el.liveGroupsFilterBar) {
      el.liveGroupsFilterBar.classList.toggle('hidden', gCount <= 1);
      if (gCount > 1) {
        const pills = ['<button type="button" data-lg-filter="all" class="group-pill-btn' + (liveGroupFilter === 'all' ? ' is-active' : '') + '">Todos (' + gCount + ')</button>'];
        gs.groups.forEach(function (g, idx) {
          pills.push('<button type="button" data-lg-filter="' + idx + '" class="group-pill-btn' + (liveGroupFilter === String(idx) ? ' is-active' : '') + '">' + escapeHtml(g.name) + '</button>');
        });
        el.liveGroupsFilterBar.innerHTML = pills.join('');
      }
    }

    el.liveGroupsGrid.className = (gCount > 1 && liveGroupFilter === 'all')
      ? 'grid grid-cols-1 xl:grid-cols-2 gap-4'
      : 'grid grid-cols-1 gap-4';

    el.liveGroupsGrid.innerHTML = summary.groupTables.map(function (gt, gIdx) {
      if (liveGroupFilter !== 'all' && liveGroupFilter !== String(gIdx)) return '';
      const group = gt.group;
      const rounds = Array.isArray(group.rounds) ? group.rounds : [];
      if (liveJornadaByGroup[gIdx] == null || liveJornadaByGroup[gIdx] >= rounds.length) {
        liveJornadaByGroup[gIdx] = 0;
      }
      const activeR = liveJornadaByGroup[gIdx];
      const currentRound = rounds[activeR];

      const jornadaTabsHtml = rounds.map(function (rnd, rIdx) {
        const isAct = rIdx === activeR;
        const doneCount = rnd.matches.filter(function (m) { return GROUPS.isMatchPlayed(m, allowDraws); }).length;
        const isDone = doneCount === rnd.matches.length && rnd.matches.length > 0;
        const labelShort = 'J' + (rIdx + 1) + (gs.config && gs.config.doubleRound ? (rnd.leg === 2 ? 'V' : 'I') : '');
        return (
          '<button type="button" data-lg-jornada="' + gIdx + '" data-lg-ridx="' + rIdx + '" class="group-pill-btn text-[10px] py-1 px-2' + (isAct ? ' is-active' : '') + '"' +
          (isDone && !isAct ? ' style="border-color:rgba(16,185,129,0.45);color:#6ee7b7;"' : '') + '>' +
            labelShort +
          '</button>'
        );
      }).join('');

      const matchesHtml = currentRound
        ? currentRound.matches.map(function (m, mIdx) {
            const played = GROUPS.isMatchPlayed(m, allowDraws);
            const warn = GROUPS.isMatchDrawBlocked(m, allowDraws);
            const sA = GROUPS.parseScore(m.scoreA);
            const sB = GROUPS.parseScore(m.scoreB);
            const aWin = played && sA > sB;
            const bWin = played && sB > sA;
            return (
              '<div class="group-match-row' + (played ? ' is-played' : '') + (warn ? ' is-draw-warn' : '') + '" data-lg-row="' + gIdx + '_' + activeR + '_' + mIdx + '">' +
                '<button type="button" class="group-team-btn is-home' + (aWin ? ' is-winner' : '') + '" disabled>' + escapeHtml(m.a.name) + '</button>' +
                '<input type="number" min="0" max="99" class="group-score-input" data-lg-score="' + gIdx + '" data-lg-ridx="' + activeR + '" data-lg-midx="' + mIdx + '" data-lg-side="a" value="' + escapeHtml(m.scoreA == null ? '' : m.scoreA) + '" placeholder="-"' + (admin ? '' : ' disabled') + ' />' +
                '<span class="text-[10px] font-black text-slate-500">vs</span>' +
                '<input type="number" min="0" max="99" class="group-score-input" data-lg-score="' + gIdx + '" data-lg-ridx="' + activeR + '" data-lg-midx="' + mIdx + '" data-lg-side="b" value="' + escapeHtml(m.scoreB == null ? '' : m.scoreB) + '" placeholder="-"' + (admin ? '' : ' disabled') + ' />' +
                '<button type="button" class="group-team-btn is-away' + (bWin ? ' is-winner' : '') + '" disabled>' + escapeHtml(m.b.name) + '</button>' +
                '<span class="w-4"></span>' +
              '</div>'
            );
          }).join('')
        : '';

      return (
        '<article class="group-card">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2">' +
              '<span class="w-6 h-6 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black inline-flex items-center justify-center">' + escapeHtml(group.letter) + '</span>' +
              '<h3 class="text-sm font-black text-white">' + escapeHtml(group.name) + '</h3>' +
            '</div>' +
            '<span data-live-group-progress="' + gIdx + '" class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 tabular-nums">' + gt.played + '/' + gt.total + ' jugados</span>' +
          '</div>' +
          '<div class="group-table-wrap custom-scroll">' +
            '<table class="group-table">' +
              '<thead><tr>' +
                '<th>#</th><th class="col-team">Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th><th>Racha</th>' +
              '</tr></thead>' +
              '<tbody data-live-standings-body="' + gIdx + '">' + buildLiveStandingsRowsHtml(gt.standings) + '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="space-y-2 pt-1">' +
            '<div class="flex flex-wrap items-center justify-between gap-1.5">' +
              '<p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">' + escapeHtml(currentRound ? currentRound.label : 'Jornadas') + '</p>' +
              '<div class="flex flex-wrap gap-1">' + jornadaTabsHtml + '</div>' +
            '</div>' +
            '<div class="space-y-1.5">' + matchesHtml + '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function renderTeams() {
    const teams = active && Array.isArray(active.teams) ? active.teams : [];
    el.liveTeamsSection.classList.toggle('hidden', teams.length === 0);
    if (!teams.length) {
      el.liveTeamsGrid.innerHTML = '';
      return;
    }
    el.liveTeamsGrid.innerHTML = teams.map(function (t, idx) {
      const color = TEAM_COLORS[idx % TEAM_COLORS.length];
      const members = Array.isArray(t.members) ? t.members : [];
      return (
        '<div class="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-2">' +
          '<div class="flex items-center gap-2">' +
            '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + color + ';"></span>' +
            '<h3 class="text-sm font-black text-white truncate">' + escapeHtml(t.name) + '</h3>' +
          '</div>' +
          (members.length
            ? '<p class="text-xs text-slate-300 leading-relaxed">' + members.map(function (m) {
                const name = typeof m === 'string' ? m : m.name;
                return escapeHtml(name);
              }).join(' · ') + '</p>'
            : '<p class="text-xs text-slate-500 italic">Sin integrantes registrados</p>') +
        '</div>'
      );
    }).join('');
  }

  function buildLiveLeagueStandingsHtml(standings) {
    return (
      '<table class="group-table">' +
        '<thead><tr><th>#</th><th class="col-team">Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>MVPs</th><th>Pts</th></tr></thead>' +
        '<tbody>' +
          standings.map(function (r) {
            const dg = r.dg > 0 ? ('+' + r.dg) : String(r.dg);
            return '<tr class="' + (r.pos === 1 && r.pj > 0 ? 'is-qualified' : '') + '">' +
              '<td><span class="pos-badge' + (r.pos === 1 && r.pj > 0 ? ' is-q' : '') + '">' + r.pos + '</span></td>' +
              '<td class="col-team">' + escapeHtml(r.name) + '</td>' +
              '<td>' + r.pj + '</td><td class="text-emerald-300 font-semibold">' + r.g + '</td>' +
              '<td class="text-amber-200">' + r.e + '</td><td class="text-rose-300">' + r.p + '</td>' +
              '<td>' + dg + '</td><td class="text-amber-300 font-bold">' + r.mvps + '</td>' +
              '<td class="font-black text-white">' + r.pts + '</td></tr>';
          }).join('') +
        '</tbody></table>'
    );
  }

  function refreshLiveLeagueInPlace() {
    if (!LEAGUE || !active || !active.league || !el.liveLeagueStandingsWrap) return;
    const sum = LEAGUE.getLeagueSummary(active.league);
    el.liveLeagueStandingsWrap.innerHTML = buildLiveLeagueStandingsHtml(sum.standings);
    if (el.liveLeagueMvpPill) {
      const mvp = sum.leaderboard.seasonMvp;
      el.liveLeagueMvpPill.classList.toggle('hidden', !mvp);
      if (mvp) el.liveLeagueMvpPill.textContent = 'MVP: ' + mvp.name;
    }
  }

  function renderLeague() {
    if (!el.liveLeagueSection) return;
    const lg = active && active.league;
    const hasLg = Boolean(LEAGUE && lg && Array.isArray(lg.matchdays) && lg.matchdays.length > 0);
    el.liveLeagueSection.classList.toggle('hidden', !hasLg);
    if (!hasLg) return;
    const admin = canEditLive();
    const allowD = lg.allowDraws !== false;
    if (el.liveLeagueSeasonBadge) el.liveLeagueSeasonBadge.textContent = lg.seasonName || 'Temporada 1';
    refreshLiveLeagueInPlace();
    if (liveLeagueMdIdx >= lg.matchdays.length) liveLeagueMdIdx = lg.matchdays.length - 1;
    if (liveLeagueMdIdx < 0) liveLeagueMdIdx = 0;

    if (el.liveLeagueMatchdaysTabs) {
      el.liveLeagueMatchdaysTabs.innerHTML = lg.matchdays.map(function (md, idx) {
        return '<button type="button" data-ll-md="' + idx + '" class="group-pill-btn text-[11px]' + (idx === liveLeagueMdIdx ? ' is-active' : '') + '">' + escapeHtml(md.label) + '</button>';
      }).join('');
    }
    if (el.liveLeagueMatchesList) {
      const curMd = lg.matchdays[liveLeagueMdIdx];
      el.liveLeagueMatchesList.innerHTML = (curMd.matches || []).map(function (m, mIdx) {
        const played = LEAGUE.isMatchPlayed(m, allowD);
        return (
          '<div class="league-match-row' + (played ? ' is-played' : '') + '" data-ll-row="' + liveLeagueMdIdx + '_' + mIdx + '">' +
            '<span class="text-xs font-bold text-right truncate text-slate-100">' + escapeHtml(m.aName) + '</span>' +
            '<input type="number" min="0" max="99" class="league-score-input" data-ll-score="' + liveLeagueMdIdx + '" data-ll-midx="' + mIdx + '" data-ll-side="a" value="' + escapeHtml(m.scoreA == null ? '' : m.scoreA) + '" placeholder="-"' + (admin ? '' : ' disabled') + ' />' +
            '<span class="text-[10px] font-black text-slate-500">vs</span>' +
            '<input type="number" min="0" max="99" class="league-score-input" data-ll-score="' + liveLeagueMdIdx + '" data-ll-midx="' + mIdx + '" data-ll-side="b" value="' + escapeHtml(m.scoreB == null ? '' : m.scoreB) + '" placeholder="-"' + (admin ? '' : ' disabled') + ' />' +
            '<span class="text-xs font-bold text-left truncate text-slate-100">' + escapeHtml(m.bName) + '</span>' +
            '<span class="text-[10px] font-bold text-amber-300 truncate max-w-[90px]">' + (m.mvp ? ('MVP: ' + escapeHtml(m.mvp)) : '') + '</span>' +
          '</div>'
        );
      }).join('');
    }
  }

  function renderAll() {
    updateRoleUI();
    const isDouble = Boolean(DOUBLE_ELIM && active && active.bracketFormat === 'double' && active.doubleElim && active.doubleElim.winners);
    const hasBracket = Boolean(active && active.bracket && Array.isArray(active.bracket.rounds));
    const hasGroups = Boolean(GROUPS && active && active.groupStage && Array.isArray(active.groupStage.groups) && active.groupStage.groups.length > 0);
    const hasLeague = Boolean(LEAGUE && active && active.league && Array.isArray(active.league.matchdays) && active.league.matchdays.length > 0);
    if (!isDouble && !hasBracket && !hasGroups && !hasLeague) {
      el.liveEmpty.classList.remove('hidden');
      el.liveChampionBanner.classList.add('hidden');
      el.liveUpNextSection.classList.add('hidden');
      if (el.liveGroupsSection) el.liveGroupsSection.classList.add('hidden');
      if (el.liveLeagueSection) el.liveLeagueSection.classList.add('hidden');
      el.liveBracketSection.classList.add('hidden');
      renderTeams();
      if (TV && typeof TV.refresh === 'function') TV.refresh();
      return;
    }

    el.liveEmpty.classList.add('hidden');
    el.liveTitle.textContent = active.title || 'Torneo en Vivo';
    document.title = (active.title || 'Torneo en Vivo') + ' · EN VIVO';

    renderUpNext();
    renderGroups();
    renderLeague();

    el.liveBracketSection.classList.toggle('hidden', !isDouble && !hasBracket);
    if (!isDouble && !hasBracket) {
      el.liveChampionBanner.classList.add('hidden');
      renderTeams();
      if (TV && typeof TV.refresh === 'function') TV.refresh();
      return;
    }

    const singleScrollWrap = el.liveBracketCanvasWrap ? el.liveBracketCanvasWrap.parentElement : null;
    if (isDouble) {
      if (singleScrollWrap) singleScrollWrap.classList.add('hidden');
      el.liveThirdWrap.classList.add('hidden');
      el.liveConsWrap.classList.add('hidden');
      if (el.liveDeWrap) el.liveDeWrap.classList.remove('hidden');

      const de = active.doubleElim;
      renderTreeInto(el.liveDeWinnersBoard, de.winners.rounds, 'de_winners', false);
      renderTreeInto(el.liveDeLosersBoard, de.losers.rounds, 'de_losers', true);
      el.liveDeGfMatch.innerHTML = buildMatchCardHtml(de.grandFinal, 'de_gf', '0', 0, true, false);
      const showReset = Boolean(de.grandFinalReset && de.grandFinalReset.active);
      if (el.liveDeGfResetWrap) el.liveDeGfResetWrap.classList.toggle('hidden', !showReset);
      if (showReset && el.liveDeGfResetMatch) {
        el.liveDeGfResetMatch.innerHTML = buildMatchCardHtml(de.grandFinalReset, 'de_gf_reset', '0', 0, true, false);
      }

      const sum = DOUBLE_ELIM.getSummary(de);
      if (sum && sum.champion) {
        el.liveChampionBanner.classList.remove('hidden');
        el.liveChampionName.textContent = sum.champion.name;
        el.liveChampionMembers.textContent = Array.isArray(sum.champion.members) && sum.champion.members.length
          ? sum.champion.members.join(' · ')
          : '';
        el.liveRunnerupName.textContent = sum.runnerUp ? sum.runnerUp.name : '—';
        if (sum.third) {
          el.liveThirdBadge.classList.remove('hidden');
          el.liveThirdName.textContent = sum.third.name;
        } else {
          el.liveThirdBadge.classList.add('hidden');
        }
        el.liveConsBadge.classList.add('hidden');
      } else {
        el.liveChampionBanner.classList.add('hidden');
      }

      renderTeams();
      scheduleConnectors();
      if (TV && typeof TV.refresh === 'function') TV.refresh();
      return;
    }

    if (singleScrollWrap) singleScrollWrap.classList.remove('hidden');
    if (el.liveDeWrap) el.liveDeWrap.classList.add('hidden');
    const b = active.bracket;
    renderTreeInto(el.liveBracketBoard, b.rounds, 'main', false);

    const showThird = active.thirdPlaceEnabled !== false && b.thirdPlace;
    el.liveThirdWrap.classList.toggle('hidden', !showThird);
    if (showThird) el.liveThirdMatch.innerHTML = buildMatchCardHtml(b.thirdPlace, 'third', '0', 0, false, false);

    const showCons = active.consolationEnabled !== false && b.consolation && Array.isArray(b.consolation.rounds);
    el.liveConsWrap.classList.toggle('hidden', !showCons);
    if (showCons) renderTreeInto(el.liveConsBoard, b.consolation.rounds, 'cons', true);

    const finalMatch = b.rounds[b.rounds.length - 1].matches[0];
    const consFinal = showCons ? b.consolation.rounds[b.consolation.rounds.length - 1].matches[0] : null;
    if (finalMatch && finalMatch.winner) {
      el.liveChampionBanner.classList.remove('hidden');
      el.liveChampionName.textContent = finalMatch.winner.name;
      el.liveChampionMembers.textContent = Array.isArray(finalMatch.winner.members) && finalMatch.winner.members.length
        ? finalMatch.winner.members.join(' · ')
        : '';
      const runnerUp = finalMatch.a && finalMatch.b ? (finalMatch.winner.id === finalMatch.a.id ? finalMatch.b : finalMatch.a) : null;
      el.liveRunnerupName.textContent = runnerUp && !runnerUp.bye ? runnerUp.name : '—';
      if (showThird && b.thirdPlace.winner) {
        el.liveThirdBadge.classList.remove('hidden');
        el.liveThirdName.textContent = b.thirdPlace.winner.name;
      } else {
        el.liveThirdBadge.classList.add('hidden');
      }
      if (consFinal && consFinal.winner) {
        el.liveConsBadge.classList.remove('hidden');
        el.liveConsChampName.textContent = consFinal.winner.name;
      } else {
        el.liveConsBadge.classList.add('hidden');
      }
    } else {
      el.liveChampionBanner.classList.add('hidden');
    }

    renderTeams();
    scheduleConnectors();
    if (TV && typeof TV.refresh === 'function') TV.refresh();
  }

  // =========================================================================
  // CARGA EN VIVO DESDE GOOGLE SHEETS (App_brackets)
  // =========================================================================

  async function fetchLiveData(manual) {
    if (isSaving) return;
    if (document.activeElement && document.activeElement.classList &&
        (document.activeElement.classList.contains('bracket-score-input') ||
         document.activeElement.classList.contains('group-score-input') ||
         document.activeElement.classList.contains('league-score-input'))) {
      return;
    }

    if (roomCodeParam && ROOMS) {
      try {
        const resp = await ROOMS.fetchRoom(roomCodeParam);
        if (resp && resp.ok && !resp.empty && resp.data) {
          roomOwner = resp.owner || '';
          active = resp.data;
          lastUpdatedAt = resp.updatedAt || '';
          el.liveUpdatedAt.textContent = formatTimeLabel(lastUpdatedAt);
          renderAll();
          if (manual) showToast('Marcador actualizado.');
          return;
        }
        roomOwner = (resp && resp.owner) || '';
        active = null;
        if (el.liveEmptyTitle) el.liveEmptyTitle.textContent = 'Sala ' + roomCodeParam + ' sin torneo publicado';
        if (el.liveEmptyDesc) el.liveEmptyDesc.innerHTML = 'Esta sala aún no tiene llaves sorteadas. El organizador debe entrar en <strong>Torneo &amp; Equipos</strong>, sortear las llaves y pulsar <strong>Vista en Vivo</strong>.';
        el.liveUpdatedAt.textContent = 'Sala vacía';
        renderAll();
        if (manual) showToast('Esta sala aún no tiene llaves publicadas.');
        return;
      } catch (_) {
        el.liveUpdatedAt.textContent = 'Sin conexión';
        if (manual) showToast('No se pudo conectar a Google Sheets.');
        return;
      }
    }

    const cloud = window.RDEV_CLOUD;
    if (cloud && cloud.isConfigured()) {
      try {
        const resp = await cloud.fetchApp('brackets');
        if (resp && resp.ok && !resp.empty && resp.data && resp.data.activeState) {
          fullCloudData = resp.data;
          active = resp.data.activeState;
          lastUpdatedAt = resp.updatedAt || '';
          el.liveUpdatedAt.textContent = formatTimeLabel(lastUpdatedAt);
          renderAll();
          if (manual) showToast('Marcador actualizado.');
          return;
        }
      } catch (_) {
        if (manual) showToast('No se pudo conectar a Google Sheets.');
      }
    }

    // Respaldo local si aún no se sube a Sheets
    const local = STORAGE.loadState();
    if (local && (local.bracket || local.doubleElim || local.groupStage || local.league)) {
      active = local;
      el.liveUpdatedAt.textContent = 'Copia local (aún no en Sheets)';
      renderAll();
    } else {
      el.liveUpdatedAt.textContent = 'Sin torneo en vivo';
      renderAll();
    }
  }

  function bindEvents() {
    document.addEventListener('pointerdown', function () { AUDIO.unlock(); }, { once: true });

    let resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(scheduleConnectors, 80);
    });

    el.liveRefreshBtn.addEventListener('click', function () { fetchLiveData(true); });
    if (el.liveRoomToggleBtn) {
      el.liveRoomToggleBtn.addEventListener('click', async function () {
        if (!roomCodeParam || !canReferee() || !active || !ROOMS) return;
        const closing = !isRoomClosed();
        el.liveRoomToggleBtn.disabled = true;
        el.liveRoomToggleBtn.textContent = closing ? 'Cerrando...' : 'Reabriendo...';
        try {
          const res = closing
            ? await ROOMS.closeRoom(roomCodeParam, active)
            : await ROOMS.reopenRoom(roomCodeParam, active);
          if (res && res.ok) {
            if (closing) {
              active = res.data || Object.assign({}, active, { roomClosed: true });
              showToast('Sala ' + roomCodeParam + ' cerrada.');
            } else {
              active = Object.assign({}, active, { roomClosed: false });
              delete active.roomClosedAt;
              delete active.roomClosedBy;
              showToast('Sala ' + roomCodeParam + ' reabierta en vivo.');
            }
            renderAll();
          } else {
            showToast((res && res.error) || 'No se pudo actualizar el estado de la sala.');
            updateRoleUI();
          }
        } catch (_) {
          showToast('Error de red al actualizar la sala.');
          updateRoleUI();
        }
      });
    }
    if (el.tvModeBtn) {
      el.tvModeBtn.addEventListener('click', function () {
        if (TV && typeof TV.open === 'function') TV.open();
      });
    }
    el.liveCopyLinkBtn.addEventListener('click', function () {
      STORAGE.copyTextReliable(window.location.href).then(function (ok) {
        if (ok) showToast('Enlace en vivo copiado para compartir.');
      });
    });

    function onPick(e) {
      if (!canEditLive()) return;
      const btn = e.target.closest('[data-pick-tree]');
      if (!btn || btn.disabled) return;
      handlePickWinner(
        btn.getAttribute('data-pick-tree'),
        parseInt(btn.getAttribute('data-pick-round'), 10),
        parseInt(btn.getAttribute('data-pick-match'), 10),
        btn.getAttribute('data-pick-side')
      );
    }

    function onScore(e) {
      if (!canEditLive() || !active) return;
      const inp = e.target.closest('[data-score-tree]');
      if (!inp) return;
      const tree = inp.getAttribute('data-score-tree');
      const rIdx = parseInt(inp.getAttribute('data-score-round'), 10);
      const mIdx = parseInt(inp.getAttribute('data-score-match'), 10);
      const side = inp.getAttribute('data-score-side');
      let match = null;
      if (tree === 'de_winners' || tree === 'de_losers' || tree === 'de_gf' || tree === 'de_gf_reset') {
        match = DOUBLE_ELIM && active.doubleElim ? DOUBLE_ELIM.findMatch(active.doubleElim, tree, rIdx, mIdx) : null;
      } else if (active.bracket) {
        if (tree === 'third') match = active.bracket.thirdPlace;
        else if (tree === 'cons') match = active.bracket.consolation && active.bracket.consolation.rounds[rIdx] && active.bracket.consolation.rounds[rIdx].matches[mIdx];
        else match = active.bracket.rounds[rIdx] && active.bracket.rounds[rIdx].matches[mIdx];
      }
      if (!match) return;
      if (side === 'a') match.scoreA = inp.value;
      else match.scoreB = inp.value;
      clearTimeout(scoreSaveTimer);
      scoreSaveTimer = setTimeout(pushLiveUpdate, 900);
    }

    [el.liveBracketBoard, el.liveThirdMatch, el.liveConsBoard].forEach(function (container) {
      container.addEventListener('click', onPick);
      container.addEventListener('input', onScore);
    });
    if (el.liveDeWrap) {
      el.liveDeWrap.addEventListener('click', onPick);
      el.liveDeWrap.addEventListener('input', onScore);
    }

    if (el.liveGroupsFilterBar) {
      el.liveGroupsFilterBar.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-lg-filter]');
        if (!btn) return;
        liveGroupFilter = btn.getAttribute('data-lg-filter') || 'all';
        renderGroups();
      });
    }

    if (el.liveLeagueMatchdaysTabs) {
      el.liveLeagueMatchdaysTabs.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-ll-md]');
        if (!btn) return;
        liveLeagueMdIdx = parseInt(btn.getAttribute('data-ll-md'), 10) || 0;
        renderLeague();
      });
    }
    if (el.liveLeagueMatchesList) {
      el.liveLeagueMatchesList.addEventListener('input', function (e) {
        if (!canEditLive() || !LEAGUE || !active || !active.league) return;
        const inp = e.target.closest('[data-ll-score]');
        if (!inp) return;
        const mdIdx = parseInt(inp.getAttribute('data-ll-score'), 10);
        const mIdx = parseInt(inp.getAttribute('data-ll-midx'), 10);
        const side = inp.getAttribute('data-ll-side');
        const m = active.league.matchdays[mdIdx] && active.league.matchdays[mdIdx].matches[mIdx];
        if (!m) return;
        if (side === 'a') m.scoreA = inp.value;
        else m.scoreB = inp.value;
        const rowEl = el.liveLeagueMatchesList.querySelector('[data-ll-row="' + mdIdx + '_' + mIdx + '"]');
        if (rowEl) rowEl.classList.toggle('is-played', LEAGUE.isMatchPlayed(m, active.league.allowDraws !== false));
        refreshLiveLeagueInPlace();
        clearTimeout(scoreSaveTimer);
        scoreSaveTimer = setTimeout(pushLiveUpdate, 900);
      });
    }

    if (el.liveGroupsGrid) {
      el.liveGroupsGrid.addEventListener('click', function (e) {
        const jBtn = e.target.closest('[data-lg-jornada]');
        if (!jBtn) return;
        const gIdx = parseInt(jBtn.getAttribute('data-lg-jornada'), 10);
        const rIdx = parseInt(jBtn.getAttribute('data-lg-ridx'), 10);
        liveJornadaByGroup[gIdx] = rIdx;
        renderGroups();
      });

      el.liveGroupsGrid.addEventListener('input', function (e) {
        if (!canEditLive() || !GROUPS || !active || !active.groupStage) return;
        const inp = e.target.closest('[data-lg-score]');
        if (!inp) return;
        const gIdx = parseInt(inp.getAttribute('data-lg-score'), 10);
        const rIdx = parseInt(inp.getAttribute('data-lg-ridx'), 10);
        const mIdx = parseInt(inp.getAttribute('data-lg-midx'), 10);
        const side = inp.getAttribute('data-lg-side');
        const match = active.groupStage.groups[gIdx] &&
          active.groupStage.groups[gIdx].rounds[rIdx] &&
          active.groupStage.groups[gIdx].rounds[rIdx].matches[mIdx];
        if (!match) return;
        if (side === 'a') match.scoreA = inp.value;
        else match.scoreB = inp.value;

        const allowDraws = active.groupStage.config && active.groupStage.config.allowDraws !== false;
        const rowEl = el.liveGroupsGrid.querySelector('[data-lg-row="' + gIdx + '_' + rIdx + '_' + mIdx + '"]');
        if (rowEl) {
          const played = GROUPS.isMatchPlayed(match, allowDraws);
          const warn = GROUPS.isMatchDrawBlocked(match, allowDraws);
          rowEl.classList.toggle('is-played', played);
          rowEl.classList.toggle('is-draw-warn', warn);
          const sA = GROUPS.parseScore(match.scoreA);
          const sB = GROUPS.parseScore(match.scoreB);
          const homeBtn = rowEl.querySelector('.group-team-btn.is-home');
          const awayBtn = rowEl.querySelector('.group-team-btn.is-away');
          if (homeBtn) homeBtn.classList.toggle('is-winner', played && sA > sB);
          if (awayBtn) awayBtn.classList.toggle('is-winner', played && sB > sA);
        }
        refreshLiveGroupStandingsInPlace(gIdx);
        clearTimeout(scoreSaveTimer);
        scoreSaveTimer = setTimeout(pushLiveUpdate, 900);
      });
    }
  }

  function init() {
    bindEvents();
    if (ROOMS && typeof ROOMS.bindUnifiedAuthButton === 'function') {
      ROOMS.bindUnifiedAuthButton(el.rdevAuthBtn, function () {
        renderAll();
      });
    } else if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function () {
        renderAll();
      }, { variant: 'header' });
    }
    window.addEventListener('rdev:admin-changed', renderAll);
    window.addEventListener('brackets:org-changed', renderAll);
    if (TV && typeof TV.init === 'function') {
      TV.init({
        getState: function () { return active || {}; },
        canEdit: function () { return canEditLive(); },
        getRoomCode: function () { return roomCodeParam || ''; },
        onScoreChange: function (target, side, val) {
          if (!canEditLive() || !active) return;
          if (target.kind === 'league' && active.league) {
            const lm = active.league.matchdays[target.matchdayIdx] && active.league.matchdays[target.matchdayIdx].matches[target.matchIdx];
            if (!lm) return;
            if (side === 'a') lm.scoreA = val;
            else lm.scoreB = val;
          } else if (target.kind === 'group' && active.groupStage) {
            const gm = active.groupStage.groups[target.groupIdx] &&
              active.groupStage.groups[target.groupIdx].rounds[target.roundIdx] &&
              active.groupStage.groups[target.groupIdx].rounds[target.roundIdx].matches[target.matchIdx];
            if (!gm) return;
            if (side === 'a') gm.scoreA = val;
            else gm.scoreB = val;
          } else if (target.match) {
            if (side === 'a') target.match.scoreA = val;
            else target.match.scoreB = val;
          }
          renderAll();
          clearTimeout(scoreSaveTimer);
          scoreSaveTimer = setTimeout(pushLiveUpdate, 900);
        },
        onPickWinner: function (target, side) {
          handlePickWinner(target.tree, target.roundIdx, target.matchIdx, side);
        },
      });
    }
    fetchLiveData(false);
    refreshTimer = setInterval(function () { fetchLiveData(false); }, REFRESH_INTERVAL_MS);
  }

  init();
})();
