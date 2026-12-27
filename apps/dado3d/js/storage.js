/**
 * =========================================================================
 * DADO 3D & RETOS v1.0 · PERSISTENCIA, RETOS Y EXPORTACIÓN (window.DADO_STORAGE)
 * - localStorage key: rdev_dado3d_v1
 * - Packs de retos en español (Fiesta, Verdad o Reto, RPG) + retos propios
 * =========================================================================
 */
window.DADO_STORAGE = (function () {
  'use strict';

  const STORAGE_KEY = 'rdev_dado3d_v1';
  const MAX_HISTORY = 60;

  const DEFAULT_CHALLENGES = [
    { id: 'c_f1', pack: 'fiesta', text: 'Cuenta una anécdota vergonzosa en menos de 20 segundos.' },
    { id: 'c_f2', pack: 'fiesta', text: 'Imita a un personaje de película hasta que alguien lo adivine.' },
    { id: 'c_f3', pack: 'fiesta', text: 'Canta el coro de tu canción favorita con voz dramática.' },
    { id: 'c_f4', pack: 'fiesta', text: 'Habla sin decir las letras "A" ni "E" durante tu próximo turno.' },
    { id: 'c_f5', pack: 'fiesta', text: 'Elige a alguien para hacer un duelo de piedra, papel o tijera al mejor de 3.' },
    { id: 'c_v1', pack: 'verdad_reto', text: 'Verdad: ¿cuál ha sido el mensaje más raro que has enviado por error?' },
    { id: 'c_v2', pack: 'verdad_reto', text: 'Verdad: ¿qué app abrirías primero si te quedara 5% de batería?' },
    { id: 'c_v3', pack: 'verdad_reto', text: 'Reto: manda un sticker al azar a un grupo y no expliques nada por 2 minutos.' },
    { id: 'c_v4', pack: 'verdad_reto', text: 'Reto: haz 10 sentadillas o cede tu siguiente turno.' },
    { id: 'c_v5', pack: 'verdad_reto', text: 'Verdad: ¿qué talento inútil dominas mejor que los demás?' },
    { id: 'c_r1', pack: 'rpg', text: 'Ataque sorpresa: tu próxima tirada suma +2 de bonificación.' },
    { id: 'c_r2', pack: 'rpg', text: 'Terreno difícil: si sacas menos de la mitad del dado, retrocedes una casilla.' },
    { id: 'c_r3', pack: 'rpg', text: 'Bendición arcana: puedes repetir un dado de tu elección en este turno.' },
    { id: 'c_r4', pack: 'rpg', text: 'Emboscada: el jugador a tu derecha debe tirar un D20 de salvación.' },
    { id: 'c_r5', pack: 'rpg', text: 'Botín legendario: ganas +1 punto extra si tu total es número par.' },
  ];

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

  function getDefaultState() {
    return {
      title: 'Dado 3D · Mesa de Retos',
      tray: [6, 6],
      modifier: 0,
      d20Mode: 'normal',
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
        autoChallenge: Boolean(parsed.autoChallenge),
        challengePack: PACK_LABELS[parsed.challengePack] ? parsed.challengePack : 'all',
        soundEnabled: parsed.soundEnabled !== false,
        players: Array.isArray(parsed.players) && !isLegacyStarterPlayers(parsed.players) ? parsed.players : [],
        turnIdx: Number.isInteger(parsed.turnIdx) ? Math.max(0, parsed.turnIdx) : 0,
        challenges: Array.isArray(parsed.challenges) && parsed.challenges.length ? parsed.challenges : base.challenges,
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
      version: 'v1.0',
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
