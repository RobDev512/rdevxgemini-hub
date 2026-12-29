/**
 * =========================================================================
 * DADO 3D & RETOS v2.0 · PERSISTENCIA, MAZOS, MESA, CINE Y EXPORTACIÓN (window.DADO_STORAGE)
 * - localStorage key: rdev_dado3d_v1
 * - Salas multijugador en vivo sincronizadas (live.html) con cierre y reapertura
 * - Cámara lenta cinematográfica: cinematicEnabled, replaySpeed
 * - Modo mesa: table (HP, rondas, temporizador) y jugadores sanitizados
 * - Mazos temáticos compartibles por enlace (#deck=), sin repetición
 * - Apariencia persistida: diceSkin, tableMat, diceAccent
 * - Reglas y Macros RPG: critThreshold, critRule, targetDC, keepCount, macros
 * =========================================================================
 */
window.DADO_STORAGE = (function () {
  'use strict';

  const STORAGE_KEY = 'rdev_dado3d_v1';
  const MAX_HISTORY = 60;

  const CHALLENGE_BANK = [
    // Pack: Fiesta (15 retos)
    { pack: 'fiesta', text: 'Cuenta una anécdota vergonzosa en menos de 20 segundos.' },
    { pack: 'fiesta', text: 'Imita a un personaje de película hasta que alguien lo adivine.' },
    { pack: 'fiesta', text: 'Canta el coro de tu canción favorita con voz dramática.' },
    { pack: 'fiesta', text: 'Habla sin decir las letras "A" ni "E" durante tu próximo turno.' },
    { pack: 'fiesta', text: 'Elige a alguien para un duelo de piedra, papel o tijera al mejor de 3.' },
    { pack: 'fiesta', text: 'Inventa un eslogan ridículo para el objeto más cercano que veas.' },
    { pack: 'fiesta', text: 'Haz tu mejor imitación de comentarista deportivo narrando la siguiente tirada.' },
    { pack: 'fiesta', text: 'Nombra 5 películas de terror en menos de 10 segundos.' },
    { pack: 'fiesta', text: 'Cuenta un chiste malo; si nadie se ríe, haces una pose épica por 10 segundos.' },
    { pack: 'fiesta', text: 'Di el abecedario al revés empezando desde la M sin equivocarte.' },
    { pack: 'fiesta', text: 'Inventa una regla graciosa que todos deban seguir durante la siguiente ronda.' },
    { pack: 'fiesta', text: 'Describe tu comida favorita sin usar sustantivos ni su nombre.' },
    { pack: 'fiesta', text: 'Habla con acento de locutor de radio antiguo hasta que vuelva a ser tu turno.' },
    { pack: 'fiesta', text: 'Baila durante 10 segundos sin música como si estuvieras en una fiesta.' },
    { pack: 'fiesta', text: 'Haz una pregunta de trivia; el primero que falle cede su turno.' },
    // Pack: Verdad o Reto (15 retos)
    { pack: 'verdad_reto', text: 'Verdad: ¿cuál ha sido el mensaje más raro que has enviado por error?' },
    { pack: 'verdad_reto', text: 'Verdad: ¿qué app abrirías primero si te quedara 5% de batería?' },
    { pack: 'verdad_reto', text: 'Reto: manda un sticker al azar a un grupo y no expliques nada por 2 minutos.' },
    { pack: 'verdad_reto', text: 'Reto: haz 10 sentadillas o cede tu siguiente turno.' },
    { pack: 'verdad_reto', text: 'Verdad: ¿qué talento inútil dominas mejor que los demás?' },
    { pack: 'verdad_reto', text: 'Verdad: ¿cuál fue la última búsqueda extraña que hiciste en internet?' },
    { pack: 'verdad_reto', text: 'Reto: lee en voz alta el último meme o mensaje guardado en tu galería.' },
    { pack: 'verdad_reto', text: 'Verdad: ¿a qué videojuego le has dedicado más horas en toda tu vida?' },
    { pack: 'verdad_reto', text: 'Reto: mantén la cara completamente seria durante 30 segundos mientras te hacen reír.' },
    { pack: 'verdad_reto', text: 'Verdad: ¿qué comida popular te parece sobrevalorada?' },
    { pack: 'verdad_reto', text: 'Reto: envía un audio de 5 segundos diciendo "la misión comenzó" a un amigo.' },
    { pack: 'verdad_reto', text: 'Verdad: si pudieras teletransportarte ahora mismo, ¿a qué lugar irías?' },
    { pack: 'verdad_reto', text: 'Reto: habla usando solo preguntas durante los próximos 2 turnos.' },
    { pack: 'verdad_reto', text: 'Verdad: ¿cuál es el hábito más raro que tienes al trabajar o estudiar?' },
    { pack: 'verdad_reto', text: 'Reto: intercambia tu asiento con la persona que tengas enfrente.' },
    // Pack: RPG / Combate (15 retos)
    { pack: 'rpg', text: 'Ataque sorpresa: tu próxima tirada suma +2 de bonificación.' },
    { pack: 'rpg', text: 'Terreno difícil: si sacas menos de la mitad del dado, pierdes tu ventaja.' },
    { pack: 'rpg', text: 'Bendición arcana: puedes repetir un dado de tu elección en este turno.' },
    { pack: 'rpg', text: 'Emboscada: el jugador a tu derecha debe tirar 20 caras de salvación.' },
    { pack: 'rpg', text: 'Botín legendario: ganas +1 punto extra si tu total es número par.' },
    { pack: 'rpg', text: 'Golpe de escudo: reduces en -1 la siguiente tirada del líder actual.' },
    { pack: 'rpg', text: 'Poción de vigor: recupera +3 puntos si estás en el último lugar.' },
    { pack: 'rpg', text: 'Niebla espesa: todos los jugadores tiran con -1 durante esta ronda.' },
    { pack: 'rpg', text: 'Furia guerrera: si sacas el máximo del dado, doblas los puntos de este turno.' },
    { pack: 'rpg', text: 'Trampa oculta: resta 2 puntos a tu resultado o cede un turno.' },
    { pack: 'rpg', text: 'Pacto del mercader: intercambia tu puntaje de esta tirada con el siguiente jugador.' },
    { pack: 'rpg', text: 'Luz sagrada: anula cualquier penalización activa en tu próximo lanzamiento.' },
    { pack: 'rpg', text: 'Desafío del campeón: reta a duelo al jugador con más puntos; el mayor suma +4.' },
    { pack: 'rpg', text: 'Flecha envenenada: el jugador que elijas debe repetir su próxima tirada.' },
    { pack: 'rpg', text: 'Reliquia antigua: el próximo jugador que saque un número impar gana +2 puntos.' },
  ];

  const DEFAULT_CHALLENGES = [];

  function isLegacyStarterChallenges(list) {
    if (!Array.isArray(list) || !list.length) return false;
    return list.every(function (c) {
      return c && typeof c.id === 'string' && /^c_[fvr]\d+$/.test(c.id);
    });
  }

  const DEFAULT_PLAYERS = [];

  function isLegacyStarterPlayers(players) {
    if (!Array.isArray(players) || players.length !== 4) return false;
    const ids = ['pl_1', 'pl_2', 'pl_3', 'pl_4'];
    const names = ['Ana', 'Luis', 'Sofia', 'Mateo'];
    return players.every(function (p, i) {
      return p && p.id === ids[i] && p.name === names[i] && (p.score || 0) === 0 && (p.lastRoll === null || p.lastRoll === undefined);
    });
  }

  const PACK_LABELS = {
    all: 'Todos',
    fiesta: 'Fiesta',
    verdad_reto: 'Verdad o Reto',
    rpg: 'RPG / Combate',
    custom: 'Propios',
  };

  const VALID_SKINS = ['classic', 'wood', 'crystal', 'metal', 'neon', 'marble'];
  const VALID_MATS = ['studio', 'casino', 'tavern', 'neon', 'royal', 'slate'];
  const VALID_ACCENTS = ['by_type', 'ivory', 'gold', 'cyan', 'emerald', 'ruby'];
  const VALID_MODES = ['normal', 'adv', 'dis', 'kh', 'kl'];
  const VALID_CRIT_RULES = ['standard', 'double_dice', 'double_total', 'max_bonus'];

  function cleanSkin(id) {
    if (window.DADO_SKINS && typeof window.DADO_SKINS.sanitizeSkin === 'function') return window.DADO_SKINS.sanitizeSkin(id);
    return VALID_SKINS.indexOf(id) !== -1 ? id : 'classic';
  }
  function cleanMat(id) {
    if (window.DADO_SKINS && typeof window.DADO_SKINS.sanitizeMat === 'function') return window.DADO_SKINS.sanitizeMat(id);
    return VALID_MATS.indexOf(id) !== -1 ? id : 'studio';
  }
  function cleanAccent(id) {
    if (window.DADO_SKINS && typeof window.DADO_SKINS.sanitizeAccent === 'function') return window.DADO_SKINS.sanitizeAccent(id);
    return VALID_ACCENTS.indexOf(id) !== -1 ? id : 'by_type';
  }
  function cleanMode(id) {
    if (window.DADO_MACROS && typeof window.DADO_MACROS.sanitizeMode === 'function') return window.DADO_MACROS.sanitizeMode(id);
    return VALID_MODES.indexOf(id) !== -1 ? id : 'normal';
  }
  function cleanCritThreshold(val) {
    if (window.DADO_MACROS && typeof window.DADO_MACROS.sanitizeCritThreshold === 'function') return window.DADO_MACROS.sanitizeCritThreshold(val);
    const n = parseInt(val, 10);
    return (n === 18 || n === 19 || n === 20) ? n : 20;
  }
  function cleanCritRule(id) {
    if (window.DADO_MACROS && typeof window.DADO_MACROS.sanitizeCritRule === 'function') return window.DADO_MACROS.sanitizeCritRule(id);
    return VALID_CRIT_RULES.indexOf(id) !== -1 ? id : 'standard';
  }
  function cleanDC(val) {
    if (window.DADO_MACROS && typeof window.DADO_MACROS.sanitizeDC === 'function') return window.DADO_MACROS.sanitizeDC(val);
    if (val === null || val === undefined || val === '') return null;
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(99, n)) : null;
  }
  function cleanKeepCount(val) {
    if (window.DADO_MACROS && typeof window.DADO_MACROS.sanitizeKeepCount === 'function') return window.DADO_MACROS.sanitizeKeepCount(val);
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n >= 1 ? Math.max(1, Math.min(11, n)) : 1;
  }
  function cleanMacros(list) {
    if (!Array.isArray(list)) {
      return window.DADO_MACROS && typeof window.DADO_MACROS.getStarterMacros === 'function'
        ? window.DADO_MACROS.getStarterMacros()
        : [];
    }
    const out = [];
    for (let i = 0; i < list.length && out.length < 40; i++) {
      const m = window.DADO_MACROS && typeof window.DADO_MACROS.sanitizeMacro === 'function'
        ? window.DADO_MACROS.sanitizeMacro(list[i], i)
        : (list[i] && typeof list[i] === 'object' ? Object.assign({}, list[i]) : null);
      if (m) out.push(m);
    }
    return out;
  }

  function cleanDecks(list) {
    if (!Array.isArray(list)) {
      return window.DADO_DECKS && typeof window.DADO_DECKS.getStarterDecks === 'function'
        ? window.DADO_DECKS.getStarterDecks()
        : [];
    }
    const maxDecks = window.DADO_DECKS && window.DADO_DECKS.MAX_DECKS ? window.DADO_DECKS.MAX_DECKS : 24;
    const out = [];
    for (let i = 0; i < list.length && out.length < maxDecks; i++) {
      const d = window.DADO_DECKS && typeof window.DADO_DECKS.sanitizeDeck === 'function'
        ? window.DADO_DECKS.sanitizeDeck(list[i], i)
        : (list[i] && typeof list[i] === 'object' ? Object.assign({}, list[i]) : null);
      if (d) out.push(d);
    }
    return out;
  }

  function cleanDrawnCardIds(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (deckId) {
      const arr = raw[deckId];
      if (!Array.isArray(arr)) return;
      const seen = {};
      const clean = [];
      for (let i = 0; i < arr.length && clean.length < 100; i++) {
        const s = typeof arr[i] === 'string' ? arr[i].trim() : '';
        if (!s || seen[s]) continue;
        seen[s] = true;
        clean.push(s);
      }
      if (clean.length) out[deckId] = clean;
    });
    return out;
  }

  function resolveActiveDeckId(rawId, decks) {
    if (rawId === 'all') return 'all';
    if (typeof rawId === 'string' && decks.some(function (d) { return d.id === rawId; })) return rawId;
    return decks.length ? decks[0].id : 'all';
  }

  function migrateLegacyChallengesToDecks(legacyChallenges) {
    const starter = window.DADO_DECKS && typeof window.DADO_DECKS.getStarterDecks === 'function'
      ? window.DADO_DECKS.getStarterDecks()
      : [];
    if (!Array.isArray(legacyChallenges) || !legacyChallenges.length) return starter;
    const customCards = legacyChallenges
      .filter(function (c) { return c && c.pack === 'custom' && typeof c.text === 'string' && c.text.trim(); })
      .map(function (c, i) { return { id: c.id || ('leg_' + i), text: c.text.trim() }; });
    if (!customCards.length) return starter;
    const legacyDeck = window.DADO_DECKS && typeof window.DADO_DECKS.sanitizeDeck === 'function'
      ? window.DADO_DECKS.sanitizeDeck({
          id: 'deck_legacy_custom',
          name: 'Mis Retos Guardados',
          theme: 'custom',
          color: '#34d399',
          desc: 'Migrados automáticamente desde tu lista anterior.',
          cards: customCards,
          updatedAt: Date.now(),
        }, 0)
      : {
          id: 'deck_legacy_custom',
          name: 'Mis Retos Guardados',
          theme: 'custom',
          color: '#34d399',
          desc: 'Migrados automáticamente desde tu lista anterior.',
          cards: customCards,
          updatedAt: Date.now(),
        };
    return [legacyDeck].concat(starter);
  }

  function cleanTray(rawTray, fallback) {
    if (!Array.isArray(rawTray) || !rawTray.length) return fallback;
    if (rawTray.indexOf('jenga') !== -1) return ['jenga'];
    const valid = [4, 6, 8, 10, 12, 20];
    const out = rawTray
      .filter(function (s) { return valid.indexOf(Number(s)) !== -1; })
      .map(function (s) { return Number(s); })
      .slice(0, 12);
    return out.length ? out : fallback;
  }

  function cleanTable(raw) {
    if (window.DADO_TABLE && typeof window.DADO_TABLE.sanitizeTableConfig === 'function') {
      return window.DADO_TABLE.sanitizeTableConfig(raw);
    }
    const obj = raw && typeof raw === 'object' ? raw : {};
    const validPresets = ['classic', 'bank', 'trivia', 'jenga', 'combat'];
    const gamePreset = validPresets.indexOf(obj.gamePreset) !== -1 ? obj.gamePreset : 'classic';
    return {
      gamePreset: gamePreset,
      hpMode: Boolean(obj.hpMode),
      startingHp: Number.isFinite(Number(obj.startingHp)) ? Math.max(1, Math.min(999, Math.round(Number(obj.startingHp)))) : 20,
      startingScore: Number.isFinite(Number(obj.startingScore)) ? Math.max(-999999, Math.min(999999, Math.round(Number(obj.startingScore)))) : 0,
      round: Number.isFinite(Number(obj.round)) ? Math.max(1, Math.round(Number(obj.round))) : 1,
      timerSeconds: gamePreset === 'trivia' ? 66 : 0,
      autoStartTimer: obj.autoStartTimer !== false,
      autoAdvanceOnTimeout: Boolean(obj.autoAdvanceOnTimeout),
      autoNextTurn: Boolean(obj.autoNextTurn),
    };
  }

  function cleanPlayers(list, defaultHp) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 24).map(function (p, idx) {
      if (window.DADO_TABLE && typeof window.DADO_TABLE.sanitizePlayer === 'function') {
        return window.DADO_TABLE.sanitizePlayer(p, idx, defaultHp);
      }
      return p && typeof p === 'object' ? Object.assign({}, p) : { id: 'pl_' + idx, name: 'Jugador ' + (idx + 1), score: 0, lastRoll: null };
    });
  }

  function cleanReplaySpeed(val) {
    const n = Number(val);
    if (n === 0.25 || n === 0.5 || n === 1) return n;
    return 0.5;
  }

  function getDefaultState() {
    const starterDecks = window.DADO_DECKS && typeof window.DADO_DECKS.getStarterDecks === 'function'
      ? window.DADO_DECKS.getStarterDecks()
      : [];
    const tableCfg = cleanTable(null);
    return {
      title: 'Dado 3D · Mesa de Retos',
      tray: [6, 6],
      modifier: 0,
      d20Mode: 'normal',
      keepCount: 1,
      critThreshold: 20,
      critRule: 'standard',
      targetDC: null,
      macros: window.DADO_MACROS && typeof window.DADO_MACROS.getStarterMacros === 'function'
        ? window.DADO_MACROS.getStarterMacros()
        : [],
      decks: starterDecks,
      activeDeckId: starterDecks.length ? starterDecks[0].id : 'all',
      noRepeatDeck: true,
      drawnCardIds: {},
      table: tableCfg,
      diceSkin: 'classic',
      tableMat: 'studio',
      diceAccent: 'by_type',
      cinematicEnabled: true,
      replaySpeed: 0.5,
      autoChallenge: false,
      challengePack: 'all',
      soundEnabled: true,
      players: cleanPlayers(DEFAULT_PLAYERS, tableCfg.startingHp),
      turnIdx: 0,
      challenges: DEFAULT_CHALLENGES.map(function (c) { return Object.assign({}, c); }),
      history: [],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = JSON.parse(raw);
      const base = getDefaultState();
      if (!parsed || typeof parsed !== 'object') return base;
      const legacyChallenges = Array.isArray(parsed.challenges) && !isLegacyStarterChallenges(parsed.challenges) ? parsed.challenges : [];
      const decks = parsed.decks === undefined
        ? migrateLegacyChallengesToDecks(legacyChallenges)
        : cleanDecks(parsed.decks);
      const activeDeckId = resolveActiveDeckId(parsed.activeDeckId, decks);
      const tableCfg = cleanTable(parsed.table);
      const rawPlayers = Array.isArray(parsed.players) && !isLegacyStarterPlayers(parsed.players) ? parsed.players : [];
      return {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 48) : base.title,
        tray: cleanTray(parsed.tray, base.tray),
        modifier: Number.isFinite(Number(parsed.modifier)) ? Math.max(-99, Math.min(99, Math.round(Number(parsed.modifier)))) : 0,
        d20Mode: cleanMode(parsed.d20Mode),
        keepCount: cleanKeepCount(parsed.keepCount),
        critThreshold: cleanCritThreshold(parsed.critThreshold),
        critRule: cleanCritRule(parsed.critRule),
        targetDC: cleanDC(parsed.targetDC),
        macros: parsed.macros === undefined ? base.macros : cleanMacros(parsed.macros),
        decks: decks,
        activeDeckId: activeDeckId,
        noRepeatDeck: parsed.noRepeatDeck !== false,
        drawnCardIds: cleanDrawnCardIds(parsed.drawnCardIds),
        table: tableCfg,
        diceSkin: cleanSkin(parsed.diceSkin),
        tableMat: cleanMat(parsed.tableMat),
        diceAccent: cleanAccent(parsed.diceAccent),
        cinematicEnabled: parsed.cinematicEnabled !== false,
        replaySpeed: cleanReplaySpeed(parsed.replaySpeed),
        autoChallenge: Boolean(parsed.autoChallenge),
        challengePack: PACK_LABELS[parsed.challengePack] ? parsed.challengePack : 'all',
        soundEnabled: parsed.soundEnabled !== false,
        players: cleanPlayers(rawPlayers, tableCfg.startingHp),
        turnIdx: Number.isInteger(parsed.turnIdx) ? Math.max(0, parsed.turnIdx) : 0,
        challenges: legacyChallenges,
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [],
      };
    } catch (_) {
      return getDefaultState();
    }
  }

  function saveState(state) {
    try {
      const decks = cleanDecks(state.decks);
      const tableCfg = cleanTable(state.table);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        title: state.title,
        tray: cleanTray(state.tray, [6, 6]),
        modifier: Number.isFinite(Number(state.modifier)) ? Math.max(-99, Math.min(99, Math.round(Number(state.modifier)))) : 0,
        d20Mode: cleanMode(state.d20Mode),
        keepCount: cleanKeepCount(state.keepCount),
        critThreshold: cleanCritThreshold(state.critThreshold),
        critRule: cleanCritRule(state.critRule),
        targetDC: cleanDC(state.targetDC),
        macros: cleanMacros(state.macros),
        decks: decks,
        activeDeckId: resolveActiveDeckId(state.activeDeckId, decks),
        noRepeatDeck: state.noRepeatDeck !== false,
        drawnCardIds: cleanDrawnCardIds(state.drawnCardIds),
        table: tableCfg,
        diceSkin: cleanSkin(state.diceSkin),
        tableMat: cleanMat(state.tableMat),
        diceAccent: cleanAccent(state.diceAccent),
        cinematicEnabled: state.cinematicEnabled !== false,
        replaySpeed: cleanReplaySpeed(state.replaySpeed),
        autoChallenge: state.autoChallenge,
        challengePack: state.challengePack,
        soundEnabled: state.soundEnabled,
        players: cleanPlayers(state.players, tableCfg.startingHp),
        turnIdx: state.turnIdx,
        challenges: state.challenges,
        history: Array.isArray(state.history) ? state.history.slice(0, MAX_HISTORY) : [],
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function exportJSON(state) {
    const filename = 'dado3d_respaldo_' + new Date().toISOString().slice(0, 10) + '.json';
    const blob = new Blob([JSON.stringify({
      app: 'dado3d',
      version: 'v2.0',
      exportedAt: new Date().toISOString(),
      state: state,
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return filename;
  }

  function parseImportedJSON(rawText) {
    const parsed = JSON.parse(String(rawText || ''));
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.state && typeof parsed.state === 'object') return parsed.state;
    if (Array.isArray(parsed.tray) || Array.isArray(parsed.challenges) || Array.isArray(parsed.players)) return parsed;
    return null;
  }

  function formatRollWhatsApp(entry, title) {
    if (!entry) return '';
    const isJengaOnly = Array.isArray(entry.dice) && entry.dice.length > 0 && entry.dice.every(function (d) { return d.sides === 'jenga'; });
    const colorName = function (val) {
      if (window.DADO_SKINS && typeof window.DADO_SKINS.getJengaFace === 'function') {
        return window.DADO_SKINS.getJengaFace(val).name;
      }
      const names = ['Rojo', 'Azul', 'Verde', 'Amarillo', 'Naranja', 'Morado'];
      return names[(parseInt(val, 10) || 1) - 1] || 'Rojo';
    };
    const diceStr = (entry.dice || []).map(function (d) {
      if (d.sides === 'jenga') return 'Jenga: ' + colorName(d.value);
      return 'D' + d.sides + ': ' + (d.dropped ? ('~' + d.value + '~') : d.value);
    }).join(' | ');
    const modStr = !isJengaOnly && entry.modifier ? (entry.modifier > 0 ? ' (+' + entry.modifier + ')' : ' (' + entry.modifier + ')') : '';
    const bonusStr = !isJengaOnly && entry.critBonus > 0 ? (' [+' + entry.critBonus + ' Crítico]') : '';
    const totalLine = isJengaOnly
      ? ('Color: *' + (entry.dice || []).map(function (d) { return colorName(d.value); }).join(', ') + '*')
      : ('Total: *' + entry.total + '*' + (entry.crit ? ' (CRITICO)' : (entry.fumble ? ' (PIFIA)' : '')));
    const lines = [
      '*' + (title || 'Dado 3D') + '*',
      entry.macroName ? ('Macro: ' + entry.macroName) : null,
      entry.player ? ('Turno: ' + entry.player) : null,
      'Tirada: ' + diceStr + modStr + bonusStr,
      totalLine,
      !isJengaOnly && entry.dc ? ('CD ' + entry.dc + ': ' + (entry.dcLabel || (entry.dcPassed ? 'ÉXITO' : 'FALLO'))) : null,
      entry.challenge ? ('Reto: ' + entry.challenge) : null,
    ].filter(Boolean);
    return lines.join('\n');
  }

  function copyTextReliable(text) {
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
  }

  return {
    MAX_HISTORY,
    PACK_LABELS,
    CHALLENGE_BANK,
    DEFAULT_CHALLENGES,
    getDefaultState,
    loadState,
    saveState,
    exportJSON,
    parseImportedJSON,
    formatRollWhatsApp,
    copyTextReliable,
  };
})();
