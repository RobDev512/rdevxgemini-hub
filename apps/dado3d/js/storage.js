/**
 * =========================================================================
 * DADO 3D & RETOS v1.1 · PERSISTENCIA, RETOS Y EXPORTACIÓN (window.DADO_STORAGE)
 * - localStorage key: rdev_dado3d_v1
 * - Packs de retos en español (Fiesta, Verdad o Reto, RPG) + retos propios
 * - Apariencia persistida: diceSkin, tableMat, diceAccent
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

  function getDefaultState() {
    return {
      title: 'Dado 3D · Mesa de Retos',
      tray: [6, 6],
      modifier: 0,
      d20Mode: 'normal',
      diceSkin: 'classic',
      tableMat: 'studio',
      diceAccent: 'by_type',
      autoChallenge: false,
      challengePack: 'all',
      soundEnabled: true,
      players: DEFAULT_PLAYERS.map(function (p) { return Object.assign({}, p); }),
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
      return {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 48) : base.title,
        tray: Array.isArray(parsed.tray) && parsed.tray.length
          ? parsed.tray.filter(function (s) { return [4, 6, 8, 10, 12, 20].indexOf(Number(s)) !== -1; }).map(Number).slice(0, 12)
          : base.tray,
        modifier: Number.isFinite(Number(parsed.modifier)) ? Math.max(-20, Math.min(20, Math.round(Number(parsed.modifier)))) : 0,
        d20Mode: ['normal', 'adv', 'dis'].indexOf(parsed.d20Mode) !== -1 ? parsed.d20Mode : 'normal',
        diceSkin: cleanSkin(parsed.diceSkin),
        tableMat: cleanMat(parsed.tableMat),
        diceAccent: cleanAccent(parsed.diceAccent),
        autoChallenge: Boolean(parsed.autoChallenge),
        challengePack: PACK_LABELS[parsed.challengePack] ? parsed.challengePack : 'all',
        soundEnabled: parsed.soundEnabled !== false,
        players: Array.isArray(parsed.players) && !isLegacyStarterPlayers(parsed.players) ? parsed.players : [],
        turnIdx: Number.isInteger(parsed.turnIdx) ? Math.max(0, parsed.turnIdx) : 0,
        challenges: Array.isArray(parsed.challenges) && !isLegacyStarterChallenges(parsed.challenges) ? parsed.challenges : [],
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [],
      };
    } catch (_) {
      return getDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        title: state.title,
        tray: state.tray,
        modifier: state.modifier,
        d20Mode: state.d20Mode,
        diceSkin: cleanSkin(state.diceSkin),
        tableMat: cleanMat(state.tableMat),
        diceAccent: cleanAccent(state.diceAccent),
        autoChallenge: state.autoChallenge,
        challengePack: state.challengePack,
        soundEnabled: state.soundEnabled,
        players: state.players,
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
      version: 'v1.1',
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
    const diceStr = (entry.dice || []).map(function (d) { return 'D' + d.sides + ': ' + d.value; }).join(' | ');
    const modStr = entry.modifier ? (entry.modifier > 0 ? ' (+' + entry.modifier + ')' : ' (' + entry.modifier + ')') : '';
    const lines = [
      '*' + (title || 'Dado 3D') + '*',
      entry.player ? ('Turno: ' + entry.player) : null,
      'Tirada: ' + diceStr + modStr,
      'Total: *' + entry.total + '*' + (entry.crit ? ' (CRITICO)' : (entry.fumble ? ' (PIFIA)' : '')),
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
