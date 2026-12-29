/**
 * =========================================================================
 * DADO 3D & RETOS v1.4 · MODO MESA, HP, RONDAS Y TEMPORIZADOR (window.DADO_TABLE)
 * - Contadores de vida (HP) y puntajes por jugador con colores propios
 * - Presets de HP (10, 20, 40, 100) y temporizador (Off, 15s..120s)
 * - Ranking de mesa en tiempo real y reinicio limpio de partida
 * =========================================================================
 */
window.DADO_TABLE = (function () {
  'use strict';

  const PLAYER_COLORS = [
    '#22d3ee',
    '#818cf8',
    '#34d399',
    '#fbbf24',
    '#fb7185',
    '#c084fc',
    '#38bdf8',
    '#fb923c',
  ];

  const HP_PRESETS = [10, 20, 40, 100];
  const MARATHON_TIMER_SECONDS = 66; // 1 minuto + 6 segundos extra por tirada de dados
  const TIMER_PRESETS = [MARATHON_TIMER_SECONDS];

  const GAME_PRESETS = [
    {
      id: 'classic',
      label: 'Clásico',
      scoreLabel: 'Puntos',
      hpMode: false,
      showTimer: false,
      startingHp: 20,
      startingScore: 0,
      timerSeconds: 0,
      scoreSteps: [-5, -1, 1, 5],
      quickStep: 1,
      bonusAction: null,
      addRollToScore: true,
    },
    {
      id: 'bank',
      label: 'Banco ($)',
      scoreLabel: 'Dinero',
      hpMode: false,
      showTimer: false,
      startingHp: 20,
      startingScore: 1500,
      timerSeconds: 0,
      scoreSteps: [-100, -10, 10, 100],
      quickStep: 10,
      bonusAction: { label: '+$200 Salida', delta: 200 },
      addRollToScore: false,
    },
    {
      id: 'trivia',
      label: 'Maratón',
      scoreLabel: 'Puntos',
      hpMode: false,
      showTimer: true,
      startingHp: 20,
      startingScore: 0,
      timerSeconds: MARATHON_TIMER_SECONDS,
      scoreSteps: [-5, -1, 1, 5],
      quickStep: 1,
      bonusAction: null,
      addRollToScore: true,
    },
    {
      id: 'jenga',
      label: 'Jenga',
      scoreLabel: 'Bloques',
      hpMode: false,
      showTimer: false,
      startingHp: 20,
      startingScore: 0,
      timerSeconds: 0,
      scoreSteps: [-5, -1, 1, 5],
      quickStep: 1,
      bonusAction: { label: '+1 Bloque', delta: 1 },
      addRollToScore: false,
      trayPreset: ['jenga'],
    },
    {
      id: 'combat',
      label: 'Combate',
      scoreLabel: 'Puntos',
      hpMode: true,
      showTimer: false,
      startingHp: 20,
      startingScore: 0,
      timerSeconds: 0,
      scoreSteps: [-5, -1, 1, 5],
      quickStep: 1,
      bonusAction: null,
      addRollToScore: true,
    },
  ];

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function sanitizeGamePreset(id) {
    return GAME_PRESETS.some(function (p) { return p.id === id; }) ? id : 'classic';
  }

  function getGamePreset(id) {
    const clean = sanitizeGamePreset(id);
    return GAME_PRESETS.find(function (p) { return p.id === clean; }) || GAME_PRESETS[0];
  }

  function formatScore(val, cfg) {
    const n = Number.isFinite(Number(val)) ? Math.round(Number(val)) : 0;
    const presetId = cfg && cfg.gamePreset ? sanitizeGamePreset(cfg.gamePreset) : 'classic';
    if (presetId === 'bank') {
      const sign = n < 0 ? '-' : '';
      return sign + '$' + Math.abs(n).toLocaleString('en-US');
    }
    return String(n);
  }

  function getDefaultTableConfig() {
    return {
      gamePreset: 'classic',
      hpMode: false,
      startingHp: 20,
      startingScore: 0,
      round: 1,
      timerSeconds: 0,
      autoStartTimer: true,
      autoAdvanceOnTimeout: false,
      autoNextTurn: false,
    };
  }

  function sanitizeTableConfig(raw) {
    const base = getDefaultTableConfig();
    if (!raw || typeof raw !== 'object') return base;
    const gamePreset = sanitizeGamePreset(raw.gamePreset);
    const startingHp = parseInt(raw.startingHp, 10);
    const startingScore = parseInt(raw.startingScore, 10);
    const round = parseInt(raw.round, 10);
    const fixedTimer = gamePreset === 'trivia' ? MARATHON_TIMER_SECONDS : 0;
    return {
      gamePreset: gamePreset,
      hpMode: Boolean(raw.hpMode),
      startingHp: Number.isFinite(startingHp) ? clamp(startingHp, 1, 999) : base.startingHp,
      startingScore: Number.isFinite(startingScore) ? clamp(startingScore, -999999, 999999) : base.startingScore,
      round: Number.isFinite(round) ? Math.max(1, round) : base.round,
      timerSeconds: fixedTimer,
      autoStartTimer: raw.autoStartTimer !== false,
      autoAdvanceOnTimeout: Boolean(raw.autoAdvanceOnTimeout),
      autoNextTurn: Boolean(raw.autoNextTurn),
    };
  }

  function sanitizePlayer(raw, idx, defaultHp) {
    const fallbackHp = Number.isFinite(Number(defaultHp)) ? clamp(Math.round(Number(defaultHp)), 1, 999) : 20;
    const obj = raw && typeof raw === 'object' ? raw : {};
    const id = typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 48)
      : ('pl_' + Date.now().toString(36) + '_' + (idx || 0) + '_' + Math.random().toString(36).slice(2, 5));
    const name = String(obj.name || '').trim().slice(0, 32) || ('Jugador ' + ((idx || 0) + 1));
    const score = Number.isFinite(Number(obj.score)) ? clamp(Math.round(Number(obj.score)), -999999, 999999) : 0;
    const lastRoll = (obj.lastRoll === null || obj.lastRoll === undefined || obj.lastRoll === '')
      ? null
      : (Number.isFinite(Number(obj.lastRoll)) ? Math.round(Number(obj.lastRoll)) : null);
    const maxHp = Number.isFinite(Number(obj.maxHp)) && Number(obj.maxHp) > 0
      ? clamp(Math.round(Number(obj.maxHp)), 1, 9999)
      : fallbackHp;
    const hp = Number.isFinite(Number(obj.hp))
      ? clamp(Math.round(Number(obj.hp)), -999, 9999)
      : maxHp;
    const color = (typeof obj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.color.trim()))
      ? obj.color.trim().toLowerCase()
      : PLAYER_COLORS[(idx || 0) % PLAYER_COLORS.length];

    return {
      id: id,
      name: name,
      score: score,
      lastRoll: lastRoll,
      hp: hp,
      maxHp: maxHp,
      color: color,
    };
  }

  function applyHpDelta(player, delta) {
    if (!player || typeof player !== 'object') return player;
    const d = Number.isFinite(Number(delta)) ? Math.round(Number(delta)) : 0;
    const cur = Number.isFinite(Number(player.hp)) ? Number(player.hp) : (Number(player.maxHp) || 20);
    player.hp = clamp(cur + d, -999, 9999);
    if (!Number.isFinite(Number(player.maxHp)) || Number(player.maxHp) <= 0) {
      player.maxHp = Math.max(1, player.hp);
    }
    return player;
  }

  function applyScoreDelta(player, delta) {
    if (!player || typeof player !== 'object') return player;
    const d = Number.isFinite(Number(delta)) ? Math.round(Number(delta)) : 0;
    const cur = Number.isFinite(Number(player.score)) ? Number(player.score) : 0;
    player.score = clamp(cur + d, -999999, 999999);
    return player;
  }

  function getHpPercent(player) {
    if (!player || typeof player !== 'object') return 0;
    const maxHp = Math.max(1, Number(player.maxHp) || 20);
    const hp = Number.isFinite(Number(player.hp)) ? Number(player.hp) : maxHp;
    return clamp(Math.round((hp / maxHp) * 100), 0, 100);
  }

  function getLeaderboard(players, hpMode) {
    const useHp = Boolean(hpMode);
    const list = (Array.isArray(players) ? players : []).map(function (p, idx) {
      const clean = sanitizePlayer(p, idx, 20);
      return {
        id: clean.id,
        name: clean.name,
        score: clean.score,
        hp: clean.hp,
        maxHp: clean.maxHp,
        color: clean.color,
        eliminated: useHp && clean.hp <= 0,
      };
    });

    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (useHp && b.hp !== a.hp) return b.hp - a.hp;
      return a.name.localeCompare(b.name, 'es');
    });

    return list.map(function (entry, idx) {
      entry.rank = idx + 1;
      return entry;
    });
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function resetTableMatch(players, tableConfig) {
    const cfg = sanitizeTableConfig(tableConfig);
    const nextPlayers = (Array.isArray(players) ? players : []).map(function (p, idx) {
      const clean = sanitizePlayer(p, idx, cfg.startingHp);
      clean.score = cfg.startingScore;
      clean.lastRoll = null;
      clean.hp = cfg.startingHp;
      clean.maxHp = cfg.startingHp;
      return clean;
    });
    cfg.round = 1;
    return {
      players: nextPlayers,
      table: cfg,
      turnIdx: 0,
    };
  }

  function applyGamePreset(players, tableConfig, presetId) {
    const prevCfg = sanitizeTableConfig(tableConfig);
    const preset = getGamePreset(presetId);
    const crossingBank = (prevCfg.gamePreset === 'bank') !== (preset.id === 'bank');
    const nextCfg = sanitizeTableConfig(Object.assign({}, prevCfg, {
      gamePreset: preset.id,
      hpMode: preset.hpMode,
      startingHp: preset.startingHp,
      startingScore: preset.startingScore,
      timerSeconds: preset.timerSeconds,
    }));
    const nextPlayers = (Array.isArray(players) ? players : []).map(function (p, idx) {
      const clean = sanitizePlayer(p, idx, nextCfg.startingHp);
      if (crossingBank) {
        clean.score = nextCfg.startingScore;
        clean.lastRoll = null;
      }
      if (preset.hpMode && !prevCfg.hpMode) {
        clean.hp = nextCfg.startingHp;
        clean.maxHp = nextCfg.startingHp;
      }
      return clean;
    });
    return {
      players: nextPlayers,
      table: nextCfg,
      preset: preset,
      scoresReset: crossingBank,
    };
  }

  return {
    PLAYER_COLORS: PLAYER_COLORS,
    HP_PRESETS: HP_PRESETS,
    MARATHON_TIMER_SECONDS: MARATHON_TIMER_SECONDS,
    TIMER_PRESETS: TIMER_PRESETS,
    GAME_PRESETS: GAME_PRESETS,
    sanitizeGamePreset: sanitizeGamePreset,
    getGamePreset: getGamePreset,
    formatScore: formatScore,
    getDefaultTableConfig: getDefaultTableConfig,
    sanitizeTableConfig: sanitizeTableConfig,
    sanitizePlayer: sanitizePlayer,
    applyHpDelta: applyHpDelta,
    applyScoreDelta: applyScoreDelta,
    getHpPercent: getHpPercent,
    getLeaderboard: getLeaderboard,
    formatTime: formatTime,
    resetTableMatch: resetTableMatch,
    applyGamePreset: applyGamePreset,
  };
})();
