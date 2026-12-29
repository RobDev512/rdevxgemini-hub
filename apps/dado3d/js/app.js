/**
 * =========================================================================
 * DADO 3D & RETOS v1.1 · LÓGICA PRINCIPAL (RDev × Gemini • Hub)
 * - Dados 3D interactivos (D4..D20, hasta 12, modificador, ventaja/desventaja)
 * - 6 materiales/skins PBR (madera, cristal, metal, neón, mármol, clásico) y 6 tapetes 3D
 * - Gestión de turnos, puntajes, iniciativa automática y packs de retos
 * - Historial con estadísticas, WhatsApp, JSON y Auto-Sync Admin (App_dado3d)
 * =========================================================================
 */
(function () {
  'use strict';

  const AUDIO = window.DADO_AUDIO;
  const SKINS = window.DADO_SKINS;
  const ENGINE = window.DADO_ENGINE;
  const STORAGE = window.DADO_STORAGE;
  const MAX_DICE = 12;

  let state = STORAGE.getDefaultState();
  let activeTab = 'turns';
  let activeChallenge = null;
  let lastRollEntry = null;
  let lastTurnRollContext = null;
  let isBusy = false;

  const el = {
    editableTitle: document.getElementById('editable-title'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),
    openStyleBtn: document.getElementById('open-style-btn'),
    openDataBtn: document.getElementById('open-data-btn'),
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    soundIconOn: document.getElementById('sound-icon-on'),
    soundIconOff: document.getElementById('sound-icon-off'),
    rdevAuthBtn: document.getElementById('rdev-auth-btn'),

    activeTurnPill: document.getElementById('active-turn-pill'),
    arenaStylePill: document.getElementById('arena-style-pill'),
    diceArenaWrap: document.getElementById('dice-arena-wrap'),
    diceCanvas: document.getElementById('dice-canvas'),
    webglFallback: document.getElementById('webgl-fallback'),
    resultHud: document.getElementById('result-hud'),
    resultHudCard: document.getElementById('result-hud-card'),
    hudTotal: document.getElementById('hud-total'),
    hudDiceBreakdown: document.getElementById('hud-dice-breakdown'),
    hudSpecialBadge: document.getElementById('hud-special-badge'),
    arenaChallengeBanner: document.getElementById('arena-challenge-banner'),
    arenaChallengeText: document.getElementById('arena-challenge-text'),
    dismissChallengeBtn: document.getElementById('dismiss-challenge-btn'),
    turnRepeatBanner: document.getElementById('turn-repeat-banner'),
    turnRepeatText: document.getElementById('turn-repeat-text'),
    repeatRollBtn: document.getElementById('repeat-roll-btn'),
    confirmNextTurnBtn: document.getElementById('confirm-next-turn-btn'),

    trayFormulaLabel: document.getElementById('tray-formula-label'),
    dicePickerGrid: document.getElementById('dice-picker-grid'),
    trayPillsWrap: document.getElementById('tray-pills-wrap'),
    modDecBtn: document.getElementById('mod-dec-btn'),
    modIncBtn: document.getElementById('mod-inc-btn'),
    modValue: document.getElementById('mod-value'),
    d20ModeWrap: document.getElementById('d20-mode-wrap'),
    clearTrayBtn: document.getElementById('clear-tray-btn'),
    copyRollBtn: document.getElementById('copy-roll-btn'),
    rollBtn: document.getElementById('roll-btn'),

    tabTurnsBtn: document.getElementById('tab-turns-btn'),
    tabChallengesBtn: document.getElementById('tab-challenges-btn'),
    tabHistoryBtn: document.getElementById('tab-history-btn'),
    panelTurns: document.getElementById('panel-turns'),
    panelChallenges: document.getElementById('panel-challenges'),
    panelHistory: document.getElementById('panel-history'),

    currentPlayerName: document.getElementById('current-player-name'),
    nextTurnBtn: document.getElementById('next-turn-btn'),
    rollInitiativeBtn: document.getElementById('roll-initiative-btn'),
    clearPlayersBtn: document.getElementById('clear-players-btn'),
    addPlayerForm: document.getElementById('add-player-form'),
    playerInput: document.getElementById('player-input'),
    playersList: document.getElementById('players-list'),
    playersEmpty: document.getElementById('players-empty'),

    challengePackSelect: document.getElementById('challenge-pack-select'),
    genChallengesCount: document.getElementById('gen-challenges-count'),
    genChallengesBtn: document.getElementById('gen-challenges-btn'),
    clearChallengesBtn: document.getElementById('clear-challenges-btn'),
    drawChallengeBtn: document.getElementById('draw-challenge-btn'),
    autoChallengeToggle: document.getElementById('auto-challenge-toggle'),
    addChallengeForm: document.getElementById('add-challenge-form'),
    challengeInput: document.getElementById('challenge-input'),
    challengesList: document.getElementById('challenges-list'),

    statRolls: document.getElementById('stat-rolls'),
    statAvg: document.getElementById('stat-avg'),
    statMax: document.getElementById('stat-max'),
    statCrits: document.getElementById('stat-crits'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),

    dataModal: document.getElementById('data-modal'),
    dataCloseX: document.getElementById('data-close-x'),
    dadoCloudBox: document.getElementById('dado-cloud-box'),
    dadoCloudStatus: document.getElementById('dado-cloud-status'),
    dadoCloudSaveBtn: document.getElementById('dado-cloud-save-btn'),
    dadoCloudLoadBtn: document.getElementById('dado-cloud-load-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonFile: document.getElementById('import-json-file'),

    styleModal: document.getElementById('style-modal'),
    styleCloseX: document.getElementById('style-close-x'),
    styleDoneBtn: document.getElementById('style-done-btn'),
    diceSkinsGrid: document.getElementById('dice-skins-grid'),
    diceAccentsRow: document.getElementById('dice-accents-row'),
    tableMatsGrid: document.getElementById('table-mats-grid'),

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

  function saveState() {
    STORAGE.saveState(state);
    if (isAdminMode() && window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function') {
      window.RDEV_CLOUD.scheduleAutoSave(
        'dado3d',
        function () { return state; },
        {
          onStart: function () { setCloudStatus('syncing', 'Auto-Sync...'); },
          onSuccess: function () { setCloudStatus('online', 'Auto-Sync OK'); },
          onError: function () { setCloudStatus('warn', 'Error Sync'); },
        },
        2400
      );
    }
  }

  function setCloudStatus(kind, text) {
    if (!el.dadoCloudStatus) return;
    const map = {
      online: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300',
      syncing: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200',
      warn: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200',
    };
    el.dadoCloudStatus.className = map[kind] || map.online;
    el.dadoCloudStatus.textContent = text;
  }

  function formatFormula() {
    const counts = {};
    state.tray.forEach(function (s) { counts[s] = (counts[s] || 0) + 1; });
    const parts = Object.keys(counts)
      .map(Number)
      .sort(function (a, b) { return a - b; })
      .map(function (s) { return counts[s] + '× ' + s + ' caras'; });
    let txt = parts.join(' + ') || '1× 6 caras';
    if (state.tray.length === 1 && state.tray[0] === 20 && state.d20Mode !== 'normal') {
      txt = state.d20Mode === 'adv' ? '2× 20 caras (Ventaja)' : '2× 20 caras (Desventaja)';
    }
    if (state.modifier > 0) txt += ' +' + state.modifier;
    else if (state.modifier < 0) txt += ' ' + state.modifier;
    return txt;
  }

  function getActivePlayer() {
    if (!state.players.length) return null;
    if (state.turnIdx >= state.players.length) state.turnIdx = 0;
    return state.players[state.turnIdx];
  }

  function updateSoundUI() {
    AUDIO.setEnabled(state.soundEnabled);
    el.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    el.soundIconOn.classList.toggle('hidden', !state.soundEnabled);
    el.soundIconOff.classList.toggle('hidden', state.soundEnabled);
    el.soundToggleBtn.className = state.soundEnabled
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';
  }

  function setTab(tab) {
    activeTab = tab;
    const map = [
      { id: 'turns', btn: el.tabTurnsBtn, panel: el.panelTurns },
      { id: 'challenges', btn: el.tabChallengesBtn, panel: el.panelChallenges },
      { id: 'history', btn: el.tabHistoryBtn, panel: el.panelHistory },
    ];
    map.forEach(function (t) {
      const on = t.id === tab;
      t.panel.classList.toggle('hidden', !on);
      t.btn.className = on
        ? 'py-2 rounded-xl text-xs font-extrabold transition bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow'
        : 'py-2 rounded-xl text-xs font-bold transition text-slate-400 hover:text-white';
    });
  }

  function renderTray() {
    el.trayFormulaLabel.textContent = formatFormula();
    el.modValue.textContent = state.modifier > 0 ? '+' + state.modifier : String(state.modifier);

    const isSingleD20 = state.tray.length === 1 && state.tray[0] === 20;
    el.d20ModeWrap.classList.toggle('hidden', !isSingleD20);
    el.d20ModeWrap.querySelectorAll('[data-d20-mode]').forEach(function (btn) {
      const active = btn.getAttribute('data-d20-mode') === state.d20Mode;
      btn.className = active
        ? 'px-2 py-1 rounded-lg text-[10px] font-extrabold transition bg-rose-500/25 border border-rose-400/45 text-rose-200'
        : 'px-2 py-1 rounded-lg text-[10px] font-bold transition text-slate-400 hover:text-white';
    });

    const counts = {};
    state.tray.forEach(function (s) { counts[s] = (counts[s] || 0) + 1; });
    el.dicePickerGrid.querySelectorAll('[data-die-count]').forEach(function (badge) {
      const s = Number(badge.getAttribute('data-die-count'));
      const n = counts[s] || 0;
      badge.classList.toggle('hidden', n === 0);
      if (n > 0) badge.textContent = '×' + n;
    });

    el.trayPillsWrap.innerHTML = state.tray.map(function (sides, idx) {
      const c = ENGINE.getDieColor(sides).edge;
      return (
        '<button type="button" class="die-pill" data-rm-die="' + idx + '" style="--die-accent:' + c + ';" title="Clic para quitar este dado">' +
          '<span class="w-2 h-2 rounded-full" style="background:' + c + ';"></span>' +
          '<span>' + sides + ' caras</span>' +
          '<span class="text-slate-400 text-[10px]">×</span>' +
        '</button>'
      );
    }).join('');
  }

  function renderPlayers() {
    const active = getActivePlayer();
    el.currentPlayerName.textContent = active ? active.name : 'Sin jugadores';
    el.activeTurnPill.textContent = active ? ('Turno de: ' + active.name) : 'Modo libre (sin turnos)';
    el.playersEmpty.classList.toggle('hidden', state.players.length > 0);
    el.nextTurnBtn.disabled = state.players.length < 2;
    el.rollInitiativeBtn.disabled = state.players.length < 2 || isBusy;
    if (el.clearPlayersBtn) el.clearPlayersBtn.disabled = state.players.length === 0;

    el.playersList.innerHTML = state.players.map(function (p, idx) {
      const isTurn = idx === state.turnIdx;
      return (
        '<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition ' + (isTurn ? 'bg-indigo-500/15 border-cyan-400/45' : 'bg-slate-900/85 border-slate-800') + '">' +
          '<button type="button" class="flex items-center gap-2 min-w-0 flex-1 text-left" data-select-player="' + idx + '">' +
            '<span class="w-2 h-2 rounded-full shrink-0 ' + (isTurn ? 'bg-cyan-400 animate-pulse' : 'bg-slate-600') + '"></span>' +
            '<span class="text-xs sm:text-sm font-bold ' + (isTurn ? 'text-white' : 'text-slate-300') + ' truncate">' + escapeHtml(p.name) + '</span>' +
            (p.lastRoll !== null && p.lastRoll !== undefined
              ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-800 text-cyan-200 tabular-nums shrink-0">' + p.lastRoll + '</span>'
              : '') +
          '</button>' +
          '<div class="flex items-center gap-1 shrink-0">' +
            '<button type="button" data-score-dec="' + escapeHtml(p.id) + '" class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black">-</button>' +
            '<span class="w-7 text-center text-xs font-black text-emerald-300 tabular-nums">' + (p.score || 0) + '</span>' +
            '<button type="button" data-score-inc="' + escapeHtml(p.id) + '" class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black">+</button>' +
            '<button type="button" data-rm-player="' + escapeHtml(p.id) + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition ml-0.5" aria-label="Quitar jugador">' +
              '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function getFilteredChallenges() {
    if (state.challengePack === 'all') return state.challenges;
    return state.challenges.filter(function (c) { return c.pack === state.challengePack; });
  }

  function renderChallenges() {
    el.challengePackSelect.value = state.challengePack;
    el.autoChallengeToggle.checked = Boolean(state.autoChallenge);
    if (el.clearChallengesBtn) el.clearChallengesBtn.disabled = state.challenges.length === 0;
    const list = getFilteredChallenges();

    if (!list.length) {
      el.challengesList.innerHTML = '<p class="py-6 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-800">Sin retos todavía. Usa <strong>Generar</strong> arriba o escribe uno personalizado.</p>';
      return;
    }

    el.challengesList.innerHTML = list.map(function (c) {
      const label = STORAGE.PACK_LABELS[c.pack] || 'Reto';
      return (
        '<div class="flex items-start justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-800">' +
          '<div class="min-w-0 flex-1">' +
            '<span class="inline-block text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-200 border border-indigo-400/25 mb-1">' + escapeHtml(label) + '</span>' +
            '<p class="text-xs text-slate-200 leading-snug break-words">' + escapeHtml(c.text) + '</p>' +
          '</div>' +
          '<button type="button" data-rm-challenge="' + escapeHtml(c.id) + '" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition shrink-0" aria-label="Eliminar reto">' +
            '<svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
          '</button>' +
        '</div>'
      );
    }).join('');
  }

  function renderHistory() {
    const h = state.history;
    el.statRolls.textContent = String(h.length);
    el.copyRollBtn.disabled = !lastRollEntry && !h.length;

    if (!h.length) {
      el.statAvg.textContent = '—';
      el.statMax.textContent = '—';
      el.statCrits.textContent = '0';
      el.historyList.innerHTML = '';
      el.historyEmpty.classList.remove('hidden');
      return;
    }

    el.historyEmpty.classList.add('hidden');
    const sum = h.reduce(function (acc, e) { return acc + (Number(e.total) || 0); }, 0);
    const maxVal = h.reduce(function (acc, e) { return Math.max(acc, Number(e.total) || 0); }, -Infinity);
    const crits = h.filter(function (e) { return e.crit; }).length;
    el.statAvg.textContent = (sum / h.length).toFixed(1);
    el.statMax.textContent = String(maxVal);
    el.statCrits.textContent = String(crits);

    el.historyList.innerHTML = h.map(function (e) {
      const diceStr = (e.dice || []).map(function (d) { return 'D' + d.sides + ':' + d.value; }).join(' · ');
      const modStr = e.modifier ? (e.modifier > 0 ? ' +' + e.modifier : ' ' + e.modifier) : '';
      return (
        '<div class="p-2.5 rounded-xl bg-slate-900/85 border border-slate-800 space-y-1">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<span class="text-sm font-black tabular-nums ' + (e.crit ? 'text-emerald-300' : (e.fumble ? 'text-rose-300' : 'text-white')) + '">' + e.total + '</span>' +
              '<span class="text-[11px] font-semibold text-slate-400 truncate">' + escapeHtml(diceStr + modStr) + '</span>' +
            '</div>' +
            '<span class="text-[10px] text-slate-500 shrink-0">' + escapeHtml(e.time || '') + '</span>' +
          '</div>' +
          (e.player || e.challenge
            ? '<div class="flex flex-wrap items-center gap-1.5">' +
                (e.player ? '<span class="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-200 text-[9px] font-bold">' + escapeHtml(e.player) + '</span>' : '') +
                (e.crit ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[9px] font-black uppercase">Crítico</span>' : '') +
                (e.fumble ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[9px] font-black uppercase">Pifia</span>' : '') +
                (e.challenge ? '<span class="text-[10px] text-slate-300 truncate max-w-full">' + escapeHtml(e.challenge) + '</span>' : '') +
              '</div>'
            : '') +
        '</div>'
      );
    }).join('');
  }

  function showChallengeBanner(text) {
    activeChallenge = text;
    el.arenaChallengeText.textContent = text;
    el.arenaChallengeBanner.classList.remove('hidden');
  }

  function drawRandomChallenge(silent) {
    const pool = getFilteredChallenges();
    if (!pool.length) {
      if (!silent) showToast('No hay retos en este pack.');
      return null;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    showChallengeBanner(pick.text);
    if (!silent) {
      AUDIO.playAdd();
      showToast('Nuevo reto listo.');
    }
    return pick.text;
  }

  function showRollHud(entry) {
    el.resultHud.classList.remove('hidden');
    el.resultHudCard.className = 'result-hud-card result-pop rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2' +
      (entry.crit ? ' is-crit' : (entry.fumble ? ' is-fumble' : ''));
    el.hudTotal.textContent = String(entry.total);

    const chips = (entry.dice || []).map(function (d) {
      const c = ENGINE.getDieColor(d.sides).edge;
      const faded = d.dropped ? 'opacity-40 line-through' : '';
      return '<span class="px-2 py-0.5 rounded-lg bg-slate-900 border text-[11px] font-extrabold tabular-nums ' + faded + '" style="border-color:' + c + '66;color:' + c + ';">D' + d.sides + ': ' + d.value + '</span>';
    });
    if (entry.modifier) {
      chips.push('<span class="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-extrabold text-slate-200 tabular-nums">' + (entry.modifier > 0 ? '+' : '') + entry.modifier + '</span>');
    }
    el.hudDiceBreakdown.innerHTML = chips.join('');

    if (entry.crit) {
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/50 text-emerald-200';
      el.hudSpecialBadge.textContent = '¡Crítico!';
    } else if (entry.fumble) {
      el.hudSpecialBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/20 border border-rose-400/50 text-rose-200';
      el.hudSpecialBadge.textContent = '¡Pifia!';
    } else {
      el.hudSpecialBadge.className = 'hidden';
    }
  }

  async function executeRoll() {
    if (isBusy || ENGINE.isRolling()) return;
    AUDIO.unlock();
    isBusy = true;
    el.rollBtn.disabled = true;
    AUDIO.playShake();

    const isD20AdvDis = state.tray.length === 1 && state.tray[0] === 20 && state.d20Mode !== 'normal';
    const launchSpecs = isD20AdvDis ? [20, 20] : state.tray.slice();

    const outcome = await ENGINE.roll(launchSpecs);
    isBusy = false;
    el.rollBtn.disabled = false;
    if (!outcome) return;

    let diceOut = outcome.results.slice();
    let baseSum = outcome.total;

    if (isD20AdvDis && diceOut.length === 2) {
      const pickHigh = state.d20Mode === 'adv';
      const a = diceOut[0].value;
      const b = diceOut[1].value;
      const keepIdx = pickHigh ? (a >= b ? 0 : 1) : (a <= b ? 0 : 1);
      diceOut[keepIdx === 0 ? 1 : 0].dropped = true;
      baseSum = diceOut[keepIdx].value;
    }

    const total = baseSum + state.modifier;
    const keptDice = diceOut.filter(function (d) { return !d.dropped; });
    const hasD20Nat20 = keptDice.some(function (d) { return d.sides === 20 && d.value === 20; });
    const hasD20Nat1 = keptDice.some(function (d) { return d.sides === 20 && d.value === 1; });
    const allMax = keptDice.length >= 2 && keptDice.every(function (d) { return d.value === d.sides; });
    const crit = hasD20Nat20 || allMax;
    const fumble = !crit && hasD20Nat1 && keptDice.length === 1;

    const playerIdx = state.turnIdx;
    const player = getActivePlayer();
    const challengeTxt = state.autoChallenge ? drawRandomChallenge(true) : null;
    const prevLastRoll = player ? player.lastRoll : null;

    if (player) {
      player.lastRoll = total;
      player.score = (player.score || 0) + total;
    }

    const entry = {
      id: 'r_' + Date.now(),
      time: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      dice: diceOut,
      modifier: state.modifier,
      total: total,
      player: player ? player.name : '',
      challenge: challengeTxt || '',
      crit: crit,
      fumble: fumble,
    };
    lastRollEntry = entry;
    state.history.unshift(entry);
    if (state.history.length > STORAGE.MAX_HISTORY) state.history.length = STORAGE.MAX_HISTORY;

    // Avance automático de turno con pregunta rápida para repetir la tirada
    if (player && state.players.length >= 2) {
      state.turnIdx = (playerIdx + 1) % state.players.length;
      const nextPlayer = state.players[state.turnIdx];
      lastTurnRollContext = {
        playerIdx: playerIdx,
        playerId: player.id,
        rollId: entry.id,
        addedScore: total,
        prevLastRoll: prevLastRoll,
      };
      if (el.turnRepeatText && el.turnRepeatBanner) {
        el.turnRepeatText.textContent = 'Tirada de ' + player.name + ' (' + total + '). Siguiente: ' + (nextPlayer ? nextPlayer.name : '') + '. ¿Deseas repetir?';
        el.turnRepeatBanner.classList.remove('hidden');
      }
    } else {
      lastTurnRollContext = null;
      if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');
    }

    if (crit) AUDIO.playCrit();
    else if (fumble) AUDIO.playFumble();
    else AUDIO.playResult();

    showRollHud(entry);
    saveState();
    renderPlayers();
    renderHistory();
  }

  function rollInitiativeForAll() {
    if (isBusy || state.players.length < 2) return;
    AUDIO.unlock();
    AUDIO.playShake();
    state.players.forEach(function (p) {
      const r = Math.floor(Math.random() * 20) + 1;
      p.lastRoll = r;
    });
    state.players.sort(function (a, b) { return (b.lastRoll || 0) - (a.lastRoll || 0); });
    state.turnIdx = 0;
    AUDIO.playResult();
    saveState();
    renderPlayers();
    showToast('Iniciativa sorteada: inicia ' + state.players[0].name + ' (' + state.players[0].lastRoll + ').');
  }

  function updateAdminUI() {
    if (el.dadoCloudBox) el.dadoCloudBox.classList.toggle('hidden', !isAdminMode());
  }

  async function syncFromCloud(manual) {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured()) return;
    setCloudStatus('syncing', 'Sincronizando...');
    try {
      const resp = await cloud.fetchApp('dado3d');
      if (resp && resp.ok && !resp.empty && resp.data) {
        if (manual) {
          state = Object.assign(STORAGE.getDefaultState(), resp.data);
          STORAGE.saveState(state);
          applyAllUI();
          showToast('Datos cargados desde App_dado3d.');
        }
        setCloudStatus('online', 'En línea');
      } else {
        setCloudStatus('online', 'Hoja vacía');
        if (manual) showToast('La hoja App_dado3d aún no tiene datos.');
      }
    } catch (_) {
      setCloudStatus('warn', 'Sin conexión');
      if (manual) showToast('Error de conexión con Google Sheets.');
    }
  }

  async function saveToCloudManual() {
    const cloud = window.RDEV_CLOUD;
    if (!cloud || !cloud.isConfigured() || !isAdminMode()) return;
    setCloudStatus('syncing', 'Guardando...');
    try {
      const resp = await cloud.saveApp('dado3d', state);
      if (resp && resp.ok) {
        setCloudStatus('online', 'Guardado OK');
        AUDIO.playAdd();
        showToast('Guardado en Google Sheets (App_dado3d).');
      } else {
        setCloudStatus('warn', 'Error al guardar');
        showToast((resp && resp.error) || 'No se pudo guardar.');
      }
    } catch (_) {
      setCloudStatus('warn', 'Error de red');
      showToast('Error de red al guardar en Sheets.');
    }
  }

  function openDataModal() {
    updateAdminUI();
    el.dataModal.classList.remove('hidden');
    el.dataModal.classList.add('flex');
  }

  function closeDataModal() {
    el.dataModal.classList.add('hidden');
    el.dataModal.classList.remove('flex');
  }

  function applyAppearanceUI() {
    if (!SKINS) return;
    const skin = SKINS.getSkin(state.diceSkin);
    const mat = SKINS.getMat(state.tableMat);
    const accent = SKINS.getAccent(state.diceAccent);
    state.diceSkin = skin.id;
    state.tableMat = mat.id;
    state.diceAccent = accent.id;

    if (ENGINE && typeof ENGINE.setAppearance === 'function') {
      ENGINE.setAppearance({ diceSkin: skin.id, tableMat: mat.id, diceAccent: accent.id });
    }
    if (AUDIO && typeof AUDIO.setMaterial === 'function') {
      AUDIO.setMaterial(skin.id);
    }
    if (el.diceArenaWrap) {
      el.diceArenaWrap.setAttribute('data-mat', mat.id);
    }
    if (el.arenaStylePill) {
      el.arenaStylePill.textContent = skin.name.split(' · ')[0] + ' · ' + mat.name;
    }
    renderStyleModal();
  }

  function renderStyleModal() {
    if (!SKINS) return;
    if (el.diceSkinsGrid) {
      el.diceSkinsGrid.innerHTML = SKINS.DICE_SKINS.map(function (s) {
        const active = s.id === state.diceSkin;
        return (
          '<button type="button" class="style-swatch-card' + (active ? ' is-active' : '') + '" data-pick-skin="' + escapeHtml(s.id) + '">' +
            '<div class="style-swatch-preview" style="background:' + s.swatch + ';"></div>' +
            '<div>' +
              '<p class="text-xs font-black text-white leading-tight">' + escapeHtml(s.name) + '</p>' +
              '<p class="text-[10px] text-slate-400 leading-snug mt-0.5">' + escapeHtml(s.desc) + '</p>' +
            '</div>' +
          '</button>'
        );
      }).join('');
    }
    if (el.diceAccentsRow) {
      el.diceAccentsRow.innerHTML = SKINS.DICE_ACCENTS.map(function (a) {
        const active = a.id === state.diceAccent;
        return (
          '<button type="button" class="style-accent-pill' + (active ? ' is-active' : '') + '" data-pick-accent="' + escapeHtml(a.id) + '">' +
            '<span class="w-3 h-3 rounded-full border border-white/25" style="background:' + a.hex + ';"></span>' +
            '<span>' + escapeHtml(a.name) + '</span>' +
          '</button>'
        );
      }).join('');
    }
    if (el.tableMatsGrid) {
      el.tableMatsGrid.innerHTML = SKINS.TABLE_MATS.map(function (m) {
        const active = m.id === state.tableMat;
        return (
          '<button type="button" class="style-swatch-card' + (active ? ' is-active' : '') + '" data-pick-mat="' + escapeHtml(m.id) + '">' +
            '<div class="style-swatch-preview" style="background:' + m.swatch + ';"></div>' +
            '<div>' +
              '<p class="text-xs font-black text-white leading-tight">' + escapeHtml(m.name) + '</p>' +
              '<p class="text-[10px] text-slate-400 leading-snug mt-0.5">' + escapeHtml(m.desc) + '</p>' +
            '</div>' +
          '</button>'
        );
      }).join('');
    }
  }

  function openStyleModal() {
    renderStyleModal();
    if (el.styleModal) {
      el.styleModal.classList.remove('hidden');
      el.styleModal.classList.add('flex');
    }
  }

  function closeStyleModal() {
    if (el.styleModal) {
      el.styleModal.classList.add('hidden');
      el.styleModal.classList.remove('flex');
    }
  }

  function applyAllUI() {
    el.editableTitle.textContent = state.title;
    updateSoundUI();
    applyAppearanceUI();
    renderTray();
    renderPlayers();
    renderChallenges();
    renderHistory();
    ENGINE.setPreviewDice(state.tray);
  }

  function bindEvents() {
    document.addEventListener('pointerdown', function () { AUDIO.unlock(); }, { once: true });

    el.editableTitle.addEventListener('blur', function () {
      state.title = el.editableTitle.textContent.trim().slice(0, 48) || 'Dado 3D · Mesa de Retos';
      el.editableTitle.textContent = state.title;
      saveState();
    });
    el.editableTitle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.editableTitle.blur(); }
    });

    el.soundToggleBtn.addEventListener('click', function () {
      state.soundEnabled = !state.soundEnabled;
      updateSoundUI();
      saveState();
      if (state.soundEnabled) AUDIO.playAdd();
    });

    el.clearHistoryBtn.addEventListener('click', function () {
      if (!state.history.length) return;
      state.history = [];
      lastRollEntry = null;
      el.resultHud.classList.add('hidden');
      saveState();
      renderHistory();
      AUDIO.playRemove();
      showToast('Historial limpiado.');
    });

    // Bandeja de dados
    el.dicePickerGrid.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-add-die]');
      if (!btn || isBusy) return;
      if (state.tray.length >= MAX_DICE) {
        showToast('Máximo ' + MAX_DICE + ' dados simultáneos.');
        return;
      }
      state.tray.push(parseInt(btn.getAttribute('data-add-die'), 10));
      saveState();
      renderTray();
      ENGINE.setPreviewDice(state.tray);
      AUDIO.playAdd();
    });

    el.trayPillsWrap.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-rm-die]');
      if (!btn || isBusy) return;
      if (state.tray.length <= 1) {
        showToast('Debe haber al menos 1 dado en la bandeja.');
        return;
      }
      state.tray.splice(parseInt(btn.getAttribute('data-rm-die'), 10), 1);
      saveState();
      renderTray();
      ENGINE.setPreviewDice(state.tray);
      AUDIO.playRemove();
    });

    el.modDecBtn.addEventListener('click', function () {
      state.modifier = Math.max(-20, state.modifier - 1);
      saveState();
      renderTray();
      AUDIO.playClick();
    });
    el.modIncBtn.addEventListener('click', function () {
      state.modifier = Math.min(20, state.modifier + 1);
      saveState();
      renderTray();
      AUDIO.playClick();
    });

    el.d20ModeWrap.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-d20-mode]');
      if (!btn) return;
      state.d20Mode = btn.getAttribute('data-d20-mode');
      saveState();
      renderTray();
      AUDIO.playClick();
    });

    el.clearTrayBtn.addEventListener('click', function () {
      if (isBusy) return;
      state.tray = [6];
      state.modifier = 0;
      state.d20Mode = 'normal';
      saveState();
      renderTray();
      ENGINE.setPreviewDice(state.tray);
      AUDIO.playRemove();
    });

    el.copyRollBtn.addEventListener('click', function () {
      const entry = lastRollEntry || state.history[0];
      if (!entry) return;
      STORAGE.copyTextReliable(STORAGE.formatRollWhatsApp(entry, state.title)).then(function (ok) {
        if (ok) { AUDIO.playAdd(); showToast('Tirada copiada para WhatsApp.'); }
      });
    });

    el.rollBtn.addEventListener('click', executeRoll);
    el.dismissChallengeBtn.addEventListener('click', function () {
      activeChallenge = null;
      el.arenaChallengeBanner.classList.add('hidden');
    });
    if (el.confirmNextTurnBtn) {
      el.confirmNextTurnBtn.addEventListener('click', function () {
        lastTurnRollContext = null;
        if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');
        AUDIO.playClick();
      });
    }
    if (el.repeatRollBtn) {
      el.repeatRollBtn.addEventListener('click', function () {
        if (!lastTurnRollContext || isBusy) return;
        const ctx = lastTurnRollContext;
        lastTurnRollContext = null;
        if (el.turnRepeatBanner) el.turnRepeatBanner.classList.add('hidden');

        // Revertir turno, puntaje e historial de la tirada anterior antes de repetir
        const pl = state.players.find(function (x) { return x.id === ctx.playerId; });
        if (pl) {
          pl.score = (pl.score || 0) - ctx.addedScore;
          pl.lastRoll = ctx.prevLastRoll;
        }
        state.history = state.history.filter(function (h) { return h.id !== ctx.rollId; });
        state.turnIdx = Math.max(0, Math.min(state.players.length - 1, ctx.playerIdx));
        saveState();
        renderPlayers();
        renderHistory();
        executeRoll();
      });
    }

    // Pestañas
    el.tabTurnsBtn.addEventListener('click', function () { setTab('turns'); AUDIO.playClick(); });
    el.tabChallengesBtn.addEventListener('click', function () { setTab('challenges'); AUDIO.playClick(); });
    el.tabHistoryBtn.addEventListener('click', function () { setTab('history'); AUDIO.playClick(); });

    // Turnos
    el.nextTurnBtn.addEventListener('click', function () {
      if (state.players.length < 2) return;
      state.turnIdx = (state.turnIdx + 1) % state.players.length;
      saveState();
      renderPlayers();
      AUDIO.playClick();
    });
    el.rollInitiativeBtn.addEventListener('click', rollInitiativeForAll);
    if (el.clearPlayersBtn) {
      el.clearPlayersBtn.addEventListener('click', function () {
        if (!state.players.length) return;
        state.players = [];
        state.turnIdx = 0;
        saveState();
        renderPlayers();
        AUDIO.playRemove();
        showToast('Lista de jugadores limpiada.');
      });
    }

    el.addPlayerForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const name = el.playerInput.value.trim().slice(0, 32);
      if (!name) return;
      state.players.push({ id: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), name: name, score: 0, lastRoll: null });
      el.playerInput.value = '';
      saveState();
      renderPlayers();
      AUDIO.playAdd();
    });

    el.playersList.addEventListener('click', function (e) {
      const sel = e.target.closest('[data-select-player]');
      if (sel) {
        state.turnIdx = parseInt(sel.getAttribute('data-select-player'), 10);
        saveState();
        renderPlayers();
        AUDIO.playClick();
        return;
      }
      const inc = e.target.closest('[data-score-inc]');
      if (inc) {
        const p = state.players.find(function (x) { return x.id === inc.getAttribute('data-score-inc'); });
        if (p) { p.score = (p.score || 0) + 1; saveState(); renderPlayers(); AUDIO.playClick(); }
        return;
      }
      const dec = e.target.closest('[data-score-dec]');
      if (dec) {
        const p = state.players.find(function (x) { return x.id === dec.getAttribute('data-score-dec'); });
        if (p) { p.score = Math.max(-999, (p.score || 0) - 1); saveState(); renderPlayers(); AUDIO.playClick(); }
        return;
      }
      const rm = e.target.closest('[data-rm-player]');
      if (rm) {
        const id = rm.getAttribute('data-rm-player');
        state.players = state.players.filter(function (x) { return x.id !== id; });
        if (state.turnIdx >= state.players.length) state.turnIdx = 0;
        saveState();
        renderPlayers();
        AUDIO.playRemove();
      }
    });

    // Retos
    el.challengePackSelect.addEventListener('change', function (e) {
      state.challengePack = e.target.value;
      saveState();
      renderChallenges();
    });
    if (el.genChallengesBtn) {
      el.genChallengesBtn.addEventListener('click', function () {
        const count = Math.max(1, Math.min(20, parseInt(el.genChallengesCount ? el.genChallengesCount.value : '5', 10) || 5));
        const bank = Array.isArray(STORAGE.CHALLENGE_BANK) ? STORAGE.CHALLENGE_BANK : [];
        const pack = state.challengePack;
        const existing = {};
        state.challenges.forEach(function (c) { existing[String(c.text || '').trim().toLowerCase()] = true; });
        const pool = bank.filter(function (item) {
          const packOk = pack === 'all' || pack === 'custom' || item.pack === pack;
          return packOk && !existing[item.text.trim().toLowerCase()];
        });
        if (!pool.length) {
          showToast('Ya agregaste todos los retos disponibles de este pack.');
          return;
        }
        // Barajar Fisher-Yates
        const shuffled = pool.slice();
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = shuffled[i];
          shuffled[i] = shuffled[j];
          shuffled[j] = tmp;
        }
        const picked = shuffled.slice(0, count).map(function (item, idx) {
          return {
            id: 'ch_gen_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 5),
            pack: item.pack,
            text: item.text,
          };
        });
        state.challenges = picked.concat(state.challenges);
        saveState();
        renderChallenges();
        AUDIO.playAdd();
        showToast(picked.length + (picked.length === 1 ? ' reto real generado.' : ' retos reales generados.'));
      });
    }
    if (el.clearChallengesBtn) {
      el.clearChallengesBtn.addEventListener('click', function () {
        if (!state.challenges.length) return;
        state.challenges = [];
        activeChallenge = null;
        if (el.arenaChallengeBanner) el.arenaChallengeBanner.classList.add('hidden');
        saveState();
        renderChallenges();
        AUDIO.playRemove();
        showToast('Lista de retos limpiada.');
      });
    }
    el.autoChallengeToggle.addEventListener('change', function (e) {
      state.autoChallenge = e.target.checked;
      saveState();
    });
    el.drawChallengeBtn.addEventListener('click', function () { drawRandomChallenge(false); });
    el.addChallengeForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const txt = el.challengeInput.value.trim().slice(0, 140);
      if (!txt) return;
      state.challenges.unshift({ id: 'ch_' + Date.now(), pack: 'custom', text: txt });
      el.challengeInput.value = '';
      saveState();
      renderChallenges();
      AUDIO.playAdd();
      showToast('Reto añadido a Propios.');
    });
    el.challengesList.addEventListener('click', function (e) {
      const rm = e.target.closest('[data-rm-challenge]');
      if (!rm) return;
      const id = rm.getAttribute('data-rm-challenge');
      state.challenges = state.challenges.filter(function (c) { return c.id !== id; });
      saveState();
      renderChallenges();
      AUDIO.playRemove();
    });

    // Modal materiales / skins / tapetes (SIN cierre al clic afuera)
    if (el.openStyleBtn) el.openStyleBtn.addEventListener('click', openStyleModal);
    if (el.arenaStylePill) el.arenaStylePill.addEventListener('click', openStyleModal);
    if (el.styleCloseX) el.styleCloseX.addEventListener('click', closeStyleModal);
    if (el.styleDoneBtn) el.styleDoneBtn.addEventListener('click', closeStyleModal);
    if (el.diceSkinsGrid) {
      el.diceSkinsGrid.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-skin]');
        if (!btn) return;
        state.diceSkin = btn.getAttribute('data-pick-skin');
        applyAppearanceUI();
        saveState();
        AUDIO.playBounce(0.65);
      });
    }
    if (el.diceAccentsRow) {
      el.diceAccentsRow.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-accent]');
        if (!btn) return;
        state.diceAccent = btn.getAttribute('data-pick-accent');
        applyAppearanceUI();
        saveState();
        AUDIO.playClick();
      });
    }
    if (el.tableMatsGrid) {
      el.tableMatsGrid.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pick-mat]');
        if (!btn) return;
        state.tableMat = btn.getAttribute('data-pick-mat');
        applyAppearanceUI();
        saveState();
        AUDIO.playClick();
      });
    }

    // Modal datos / nube (SIN cierre al clic afuera)
    el.openDataBtn.addEventListener('click', openDataModal);
    el.dataCloseX.addEventListener('click', closeDataModal);
    el.dadoCloudSaveBtn.addEventListener('click', saveToCloudManual);
    el.dadoCloudLoadBtn.addEventListener('click', function () { syncFromCloud(true); });
    el.exportJsonBtn.addEventListener('click', function () {
      const file = STORAGE.exportJSON(state);
      AUDIO.playAdd();
      showToast('Respaldo descargado: ' + file);
    });
    el.importJsonBtn.addEventListener('click', function () {
      el.importJsonFile.value = '';
      el.importJsonFile.click();
    });
    el.importJsonFile.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = STORAGE.parseImportedJSON(reader.result);
          if (!parsed) { showToast('Archivo JSON inválido.'); return; }
          state = Object.assign(STORAGE.getDefaultState(), parsed);
          STORAGE.saveState(state);
          applyAllUI();
          closeDataModal();
          showToast('Datos importados.');
        } catch (_) {
          showToast('No se pudo leer el JSON.');
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    // Atajos de teclado
    document.addEventListener('keydown', function (e) {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
      if (e.key === 'Escape') {
        if (el.styleModal && !el.styleModal.classList.contains('hidden')) {
          closeStyleModal();
          return;
        }
        if (!el.dataModal.classList.contains('hidden')) {
          closeDataModal();
          return;
        }
      }
      const noModal = el.dataModal.classList.contains('hidden') && (!el.styleModal || el.styleModal.classList.contains('hidden'));
      if (e.code === 'Space' && !editing && noModal) {
        e.preventDefault();
        executeRoll();
      }
    });
  }

  function init() {
    state = STORAGE.loadState();
    const ok3d = ENGINE.init(el.diceCanvas, {
      onBounce: function (intensity) { AUDIO.playBounce(intensity); },
      onFlick: executeRoll,
      onTap: executeRoll,
    });
    if (!ok3d) el.webglFallback.classList.remove('hidden');

    setTab('turns');
    applyAllUI();
    bindEvents();
    updateAdminUI();

    if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
      window.RDEV_CLOUD.bindAdminTrigger(el.rdevAuthBtn, function (isAdmin) {
        updateAdminUI();
        if (isAdmin) syncFromCloud(false);
      }, { variant: 'header' });
    }
    if (isAdminMode()) syncFromCloud(false);
  }

  init();
})();
