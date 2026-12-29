/**
 * =========================================================================
 * DADO 3D & RETOS v1.3 · MAZOS DE RETOS TEMÁTICOS (window.DADO_DECKS)
 * - 6 temas visuales (Fiesta, Verdad o Reto, RPG, Amigos, Trivia, Custom)
 * - 4 mazos iniciales (55 cartas en español, cero emojis)
 * - Edición masiva por líneas, relleno desde banco y codec compartible #deck=
 * =========================================================================
 */
window.DADO_DECKS = (function () {
  'use strict';

  const MAX_DECKS = 24;
  const MAX_CARDS_PER_DECK = 60;
  const MAX_CARD_LEN = 140;
  const MAX_DECK_NAME_LEN = 36;
  const MAX_DECK_DESC_LEN = 96;

  const DECK_THEMES = [
    { id: 'fiesta', label: 'Fiesta', color: '#22d3ee' },
    { id: 'verdad_reto', label: 'Verdad o Reto', color: '#f472b6' },
    { id: 'rpg', label: 'RPG / Combate', color: '#fbbf24' },
    { id: 'amigos', label: 'Amigos / Icebreaker', color: '#fb7185' },
    { id: 'trivia', label: 'Trivia y Creatividad', color: '#a78bfa' },
    { id: 'custom', label: 'Personalizado', color: '#34d399' },
  ];

  const EXTRA_THEME_BANK = {
    amigos: [
      'Cuenta en 15 segundos cuál fue el mejor concierto, viaje o evento al que fuiste.',
      'Di dos cosas verdaderas y una mentira sobre ti; el grupo debe adivinar la falsa.',
      '¿Qué película o serie recomendarías ver al menos una vez en la vida?',
      'Describe tu día ideal de fin de semana usando solo 3 palabras.',
      'Si pudieras cenar con cualquier personaje ficticio, ¿a quién elegirías y por qué?',
      '¿Cuál es la habilidad que más te gustaría aprender este año?',
      'Menciona algo pequeño que siempre te pone de buen humor.',
      '¿Qué videojuego de tu infancia sigues recordando con cariño?',
    ],
    trivia: [
      'Nombra 4 países que empiecen con la letra M en menos de 10 segundos.',
      'Inventa el título y la sinopsis de una película absurda en 20 segundos.',
      'Menciona 3 capitales de Europa que no sean Madrid, París ni Roma.',
      'Explica cómo funciona un microondas usando únicamente comparaciones de comida.',
      'Nombra 5 animales que vivan en el océano sin repetir los obvios.',
      'Inventa un superpoder inútil y explica cómo salvaría el día una sola vez.',
      'Di el nombre de 3 planetas del sistema solar y un dato curioso de uno.',
      'Crea una palabra nueva y úsala en una frase convincente.',
      'Menciona 4 instrumentos musicales de cuerda en menos de 8 segundos.',
      'Cuenta una mini historia de 3 frases usando las palabras: luna, taco y cable.',
    ],
    custom: [
      'Inventa un reto relámpago de 10 segundos para el jugador de tu derecha.',
      'Cambia una regla sencilla de la partida durante la siguiente ronda.',
      'Propón un mini duelo al mejor de 1 con dados de 20 caras.',
      'Elige el tema musical o ambiente imaginario para este turno.',
      'Otorga un punto honorífico a quien cuente el mejor chiste corto.',
    ],
  };

  function makeStarterCards(prefix, list) {
    return list.map(function (txt, idx) {
      return { id: prefix + '_' + (idx + 1), text: txt };
    });
  }

  const FIESTA_CARDS = [
    'Cuenta una anécdota vergonzosa en menos de 20 segundos.',
    'Imita a un personaje de película hasta que alguien lo adivine.',
    'Canta el coro de tu canción favorita con voz dramática.',
    'Habla sin decir las letras "A" ni "E" durante tu próximo turno.',
    'Elige a alguien para un duelo de piedra, papel o tijera al mejor de 3.',
    'Inventa un eslogan ridículo para el objeto más cercano que veas.',
    'Haz tu mejor imitación de comentarista deportivo narrando la siguiente tirada.',
    'Nombra 5 películas de terror en menos de 10 segundos.',
    'Cuenta un chiste malo; si nadie se ríe, haces una pose épica por 10 segundos.',
    'Di el abecedario al revés empezando desde la M sin equivocarte.',
    'Inventa una regla graciosa que todos deban seguir durante la siguiente ronda.',
    'Describe tu comida favorita sin usar sustantivos ni su nombre.',
    'Habla con acento de locutor de radio antiguo hasta que vuelva a ser tu turno.',
    'Baila durante 10 segundos sin música como si estuvieras en una fiesta.',
    'Haz una pregunta de trivia; el primero que falle cede su turno.',
  ];

  const VR_CARDS = [
    'Verdad: ¿cuál ha sido el mensaje más raro que has enviado por error?',
    'Verdad: ¿qué app abrirías primero si te quedara 5% de batería?',
    'Reto: manda un sticker al azar a un grupo y no expliques nada por 2 minutos.',
    'Reto: haz 10 sentadillas o cede tu siguiente turno.',
    'Verdad: ¿qué talento inútil dominas mejor que los demás?',
    'Verdad: ¿cuál fue la última búsqueda extraña que hiciste en internet?',
    'Reto: lee en voz alta el último meme o mensaje guardado en tu galería.',
    'Verdad: ¿a qué videojuego le has dedicado más horas en toda tu vida?',
    'Reto: mantén la cara completamente seria durante 30 segundos mientras te hacen reír.',
    'Verdad: ¿qué comida popular te parece sobrevalorada?',
    'Reto: envía un audio de 5 segundos diciendo "la misión comenzó" a un amigo.',
    'Verdad: si pudieras teletransportarte ahora mismo, ¿a qué lugar irías?',
    'Reto: habla usando solo preguntas durante los próximos 2 turnos.',
    'Verdad: ¿cuál es el hábito más raro que tienes al trabajar o estudiar?',
    'Reto: intercambia tu asiento con la persona que tengas enfrente.',
  ];

  const RPG_CARDS = [
    'Ataque sorpresa: tu próxima tirada suma +2 de bonificación.',
    'Terreno difícil: si sacas menos de la mitad del dado, pierdes tu ventaja.',
    'Bendición arcana: puedes repetir un dado de tu elección en este turno.',
    'Emboscada: el jugador a tu derecha debe tirar 20 caras de salvación.',
    'Botín legendario: ganas +1 punto extra si tu total es número par.',
    'Golpe de escudo: reduces en -1 la siguiente tirada del líder actual.',
    'Poción de vigor: recupera +3 puntos si estás en el último lugar.',
    'Niebla espesa: todos los jugadores tiran con -1 durante esta ronda.',
    'Furia guerrera: si sacas el máximo del dado, doblas los puntos de este turno.',
    'Trampa oculta: resta 2 puntos a tu resultado o cede un turno.',
    'Pacto del mercader: intercambia tu puntaje de esta tirada con el siguiente jugador.',
    'Luz sagrada: anula cualquier penalización activa en tu próximo lanzamiento.',
    'Desafío del campeón: reta a duelo al jugador con más puntos; el mayor suma +4.',
    'Flecha envenenada: el jugador que elijas debe repetir su próxima tirada.',
    'Reliquia antigua: el próximo jugador que saque un número impar gana +2 puntos.',
  ];

  const TRIVIA_CARDS = EXTRA_THEME_BANK.trivia.slice();

  const STARTER_DECKS = [
    {
      id: 'deck_fiesta',
      name: 'Mazo Fiesta',
      theme: 'fiesta',
      color: '#22d3ee',
      desc: 'Retos rápidos y dinámicos para animar cualquier reunión.',
      cards: makeStarterCards('df', FIESTA_CARDS),
      updatedAt: 0,
    },
    {
      id: 'deck_vr',
      name: 'Verdad o Reto',
      theme: 'verdad_reto',
      color: '#f472b6',
      desc: 'Preguntas curiosas y retos sencillos para jugar en grupo.',
      cards: makeStarterCards('dv', VR_CARDS),
      updatedAt: 0,
    },
    {
      id: 'deck_rpg',
      name: 'Eventos RPG / Combate',
      theme: 'rpg',
      color: '#fbbf24',
      desc: 'Bonos, trampas y eventos aleatorios para partidas de rol.',
      cards: makeStarterCards('dr', RPG_CARDS),
      updatedAt: 0,
    },
    {
      id: 'deck_trivia',
      name: 'Trivia y Creatividad',
      theme: 'trivia',
      color: '#a78bfa',
      desc: 'Preguntas ágiles, improvisación e historias en segundos.',
      cards: makeStarterCards('dt', TRIVIA_CARDS),
      updatedAt: 0,
    },
  ];

  function sanitizeTheme(id) {
    return DECK_THEMES.some(function (t) { return t.id === id; }) ? id : 'custom';
  }

  function getTheme(id) {
    const clean = sanitizeTheme(id);
    return DECK_THEMES.find(function (t) { return t.id === clean; }) || DECK_THEMES[DECK_THEMES.length - 1];
  }

  function sanitizeColor(hex, themeId) {
    if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
      return hex.trim().toLowerCase();
    }
    return getTheme(themeId).color;
  }

  function sanitizeCard(raw, idx) {
    const text = typeof raw === 'string'
      ? raw.trim().slice(0, MAX_CARD_LEN)
      : (raw && typeof raw.text === 'string' ? raw.text.trim().slice(0, MAX_CARD_LEN) : '');
    if (!text) return null;
    const id = (raw && typeof raw.id === 'string' && raw.id.trim())
      ? raw.id.trim().slice(0, 48)
      : ('card_' + Date.now().toString(36) + '_' + (idx || 0) + '_' + Math.random().toString(36).slice(2, 5));
    return { id: id, text: text };
  }

  function sanitizeDeck(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const theme = sanitizeTheme(raw.theme);
    const name = String(raw.name || '').trim().slice(0, MAX_DECK_NAME_LEN) || ('Mazo ' + ((idx || 0) + 1));
    const desc = String(raw.desc || '').trim().slice(0, MAX_DECK_DESC_LEN);
    const color = sanitizeColor(raw.color, theme);
    const id = (typeof raw.id === 'string' && raw.id.trim())
      ? raw.id.trim().slice(0, 48)
      : ('deck_' + Date.now().toString(36) + '_' + (idx || 0));

    const cards = [];
    const seen = {};
    const source = Array.isArray(raw.cards) ? raw.cards : [];
    for (let i = 0; i < source.length && cards.length < MAX_CARDS_PER_DECK; i++) {
      const c = sanitizeCard(source[i], i);
      if (!c) continue;
      const key = c.text.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      cards.push(c);
    }

    return {
      id: id,
      name: name,
      theme: theme,
      color: color,
      desc: desc,
      cards: cards,
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    };
  }

  function getStarterDecks() {
    return STARTER_DECKS.map(function (d) {
      return {
        id: d.id,
        name: d.name,
        theme: d.theme,
        color: d.color,
        desc: d.desc,
        cards: d.cards.map(function (c) { return { id: c.id, text: c.text }; }),
        updatedAt: d.updatedAt,
      };
    });
  }

  function parseBulkCards(multilineText) {
    const lines = String(multilineText || '').split(/\r?\n/);
    const out = [];
    const seen = {};
    for (let i = 0; i < lines.length && out.length < MAX_CARDS_PER_DECK; i++) {
      const clean = lines[i].trim().slice(0, MAX_CARD_LEN);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      out.push({
        id: 'card_' + Date.now().toString(36) + '_' + i + '_' + Math.random().toString(36).slice(2, 5),
        text: clean,
      });
    }
    return out;
  }

  function getThemeBank(themeId) {
    const t = sanitizeTheme(themeId);
    if (t === 'fiesta') return FIESTA_CARDS.slice();
    if (t === 'verdad_reto') return VR_CARDS.slice();
    if (t === 'rpg') return RPG_CARDS.slice();
    if (t === 'amigos') return EXTRA_THEME_BANK.amigos.slice();
    if (t === 'trivia') return EXTRA_THEME_BANK.trivia.slice();
    return EXTRA_THEME_BANK.custom.slice();
  }

  function pickRandomCardsFromTheme(themeId, count, existingTexts) {
    const bank = getThemeBank(themeId);
    const seen = {};
    (Array.isArray(existingTexts) ? existingTexts : []).forEach(function (t) {
      seen[String(t || '').trim().toLowerCase()] = true;
    });
    const pool = bank.filter(function (txt) {
      return !seen[txt.trim().toLowerCase()];
    });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const maxN = Math.max(1, Math.min(20, parseInt(count, 10) || 5));
    return pool.slice(0, maxN);
  }

  function utf8ToBase64Url(str) {
    const s = String(str || '');
    let b64 = '';
    if (typeof btoa === 'function') {
      const utf8Bytes = encodeURIComponent(s).replace(/%([0-9A-F]{2})/g, function (_, p1) {
        return String.fromCharCode(parseInt(p1, 16));
      });
      b64 = btoa(utf8Bytes);
    } else if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(s, 'utf8').toString('base64');
    } else {
      return '';
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToUtf8(b64url) {
    const clean = String(b64url || '').replace(/\s+/g, '');
    if (!clean || !/^[A-Za-z0-9\-_]+$/.test(clean)) return '';
    let b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    if (typeof atob === 'function') {
      const binary = atob(b64);
      let percent = '';
      for (let i = 0; i < binary.length; i++) {
        percent += '%' + ('00' + binary.charCodeAt(i).toString(16)).slice(-2);
      }
      return decodeURIComponent(percent);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    return '';
  }

  function encodeDeckShare(deck) {
    const clean = sanitizeDeck(deck, 0);
    if (!clean || !clean.cards.length) return '';
    const payload = {
      v: 1,
      n: clean.name,
      t: clean.theme,
      c: clean.color,
      d: clean.desc,
      k: clean.cards.map(function (card) { return card.text; }),
    };
    return utf8ToBase64Url(JSON.stringify(payload));
  }

  function decodeDeckShare(encoded) {
    try {
      const jsonStr = base64UrlToUtf8(encoded);
      if (!jsonStr) return null;
      const obj = JSON.parse(jsonStr);
      if (!obj || typeof obj !== 'object') return null;
      const cards = Array.isArray(obj.k)
        ? obj.k.map(function (txt, idx) { return { id: 'sc_' + idx + '_' + Math.random().toString(36).slice(2, 5), text: String(txt || '') }; })
        : [];
      const deck = sanitizeDeck({
        id: 'deck_shared_' + Date.now().toString(36),
        name: obj.n || 'Mazo Compartido',
        theme: obj.t || 'custom',
        color: obj.c || '',
        desc: obj.d || '',
        cards: cards,
        updatedAt: Date.now(),
      }, 0);
      if (!deck || !deck.cards.length) return null;
      return deck;
    } catch (_) {
      return null;
    }
  }

  function buildShareUrl(deck, href) {
    const encoded = encodeDeckShare(deck);
    if (!encoded) return { ok: false, error: 'El mazo necesita al menos 1 reto para compartirse.' };
    const rawHref = String(href || (typeof window !== 'undefined' && window.location ? window.location.href : ''));
    const base = rawHref.split('#')[0];
    const url = base + '#deck=' + encoded;
    return {
      ok: true,
      url: url,
      length: url.length,
      cardCount: Array.isArray(deck.cards) ? Math.min(MAX_CARDS_PER_DECK, deck.cards.length) : 0,
    };
  }

  function extractDeckFromHash(hashStr) {
    const h = String(hashStr || '');
    const idx = h.indexOf('deck=');
    if (idx === -1) return null;
    const rawVal = h.slice(idx + 5).split('&')[0];
    if (!rawVal) return null;
    return decodeDeckShare(rawVal);
  }

  return {
    MAX_DECKS: MAX_DECKS,
    MAX_CARDS_PER_DECK: MAX_CARDS_PER_DECK,
    MAX_CARD_LEN: MAX_CARD_LEN,
    MAX_DECK_NAME_LEN: MAX_DECK_NAME_LEN,
    MAX_DECK_DESC_LEN: MAX_DECK_DESC_LEN,
    DECK_THEMES: DECK_THEMES,
    STARTER_DECKS: STARTER_DECKS,
    sanitizeTheme: sanitizeTheme,
    getTheme: getTheme,
    sanitizeColor: sanitizeColor,
    sanitizeCard: sanitizeCard,
    sanitizeDeck: sanitizeDeck,
    getStarterDecks: getStarterDecks,
    parseBulkCards: parseBulkCards,
    getThemeBank: getThemeBank,
    pickRandomCardsFromTheme: pickRandomCardsFromTheme,
    utf8ToBase64Url: utf8ToBase64Url,
    base64UrlToUtf8: base64UrlToUtf8,
    encodeDeckShare: encodeDeckShare,
    decodeDeckShare: decodeDeckShare,
    buildShareUrl: buildShareUrl,
    extractDeckFromHash: extractDeckFromHash,
  };
})();
