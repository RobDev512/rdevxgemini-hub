/**
 * =========================================================================
 * TIER LIST MAKER v1.1 · PLANTILLAS RÁPIDAS Y ESCALAS (window.TIER_TEMPLATES)
 * - 5 escalas reutilizables (sin tarjetas) y 5 plantillas listas para clasificar
 * - Cero emojis, cero dependencias externas
 * =========================================================================
 */
window.TIER_TEMPLATES = (function () {
  'use strict';

  const CATEGORIES = ['Todas', 'Escalas', 'Entretenimiento', 'Comida', 'Tecnología'];

  const ITEM_COLORS = [
    '#1e293b',
    '#312e81',
    '#164e63',
    '#064e3b',
    '#78350f',
    '#881337',
    '#4c1d95',
    '#1e3a8a',
  ];

  const TEMPLATES = [
    // Escalas (solo filas, sin tarjetas)
    {
      id: 'clasica_sabcd',
      name: 'Clásica S–D',
      category: 'Escalas',
      kind: 'scale',
      listCategory: 'General',
      description: 'La escala clásica de 5 niveles con colores vibrantes.',
      tiers: [
        { label: 'S', color: '#f43f5e' },
        { label: 'A', color: '#fb923c' },
        { label: 'B', color: '#fbbf24' },
        { label: 'C', color: '#34d399' },
        { label: 'D', color: '#22d3ee' },
      ],
      items: [],
    },
    {
      id: 'extendida_ss_f',
      name: 'Extendida SS–F',
      category: 'Escalas',
      kind: 'scale',
      listCategory: 'General',
      description: 'Escala de 7 niveles para rankings muy detallados.',
      tiers: [
        { label: 'SS', color: '#ec4899' },
        { label: 'S', color: '#f43f5e' },
        { label: 'A', color: '#fb923c' },
        { label: 'B', color: '#fbbf24' },
        { label: 'C', color: '#eab308' },
        { label: 'D', color: '#34d399' },
        { label: 'F', color: '#64748b' },
      ],
      items: [],
    },
    {
      id: 'opinion_4',
      name: 'Opinión Rápida',
      category: 'Escalas',
      kind: 'scale',
      listCategory: 'General',
      description: '4 filas claras para evaluar películas, series o lugares.',
      tiers: [
        { label: 'Obra maestra', color: '#f43f5e' },
        { label: 'Muy bueno', color: '#fbbf24' },
        { label: 'Pasable', color: '#22d3ee' },
        { label: 'Evitar', color: '#64748b' },
      ],
      items: [],
    },
    {
      id: 'prioridad_4',
      name: 'Prioridad / Impacto',
      category: 'Escalas',
      kind: 'scale',
      listCategory: 'General',
      description: 'Ideal para ordenar tareas, funciones o ideas de proyecto.',
      tiers: [
        { label: 'Crítica', color: '#f43f5e' },
        { label: 'Alta', color: '#fb923c' },
        { label: 'Media', color: '#fbbf24' },
        { label: 'Baja', color: '#34d399' },
      ],
      items: [],
    },
    {
      id: 'hype_5',
      name: 'Nivel de Hype',
      category: 'Escalas',
      kind: 'scale',
      listCategory: 'Entretenimiento',
      description: '5 niveles directos para estrenos, juegos y lanzamientos.',
      tiers: [
        { label: 'GOD', color: '#c084fc' },
        { label: 'Top', color: '#f43f5e' },
        { label: 'Sólido', color: '#34d399' },
        { label: 'Meh', color: '#fbbf24' },
        { label: 'Paso', color: '#64748b' },
      ],
      items: [],
    },

    // Plantillas listas (con 10-12 tarjetas en bandeja)
    {
      id: 'videojuegos_iconicos',
      name: 'Videojuegos Icónicos',
      category: 'Entretenimiento',
      kind: 'starter',
      listCategory: 'Juegos',
      description: '12 clásicos y modernos listos para ordenar en tu ranking.',
      tiers: [
        { label: 'Obra maestra', color: '#f43f5e' },
        { label: 'A', color: '#fb923c' },
        { label: 'B', color: '#fbbf24' },
        { label: 'C', color: '#34d399' },
        { label: 'No jugado', color: '#64748b' },
      ],
      items: [
        'Zelda: Breath of the Wild',
        'Minecraft',
        'Red Dead Redemption 2',
        'Elden Ring',
        'Hollow Knight',
        'Grand Theft Auto V',
        'The Witcher 3',
        'Super Mario Odyssey',
        'Portal 2',
        'God of War',
        'Halo: Reach',
        'Stardew Valley',
      ],
    },
    {
      id: 'peliculas_sagas',
      name: 'Sagas de Cine y Series',
      category: 'Entretenimiento',
      kind: 'starter',
      listCategory: 'Cine y TV',
      description: '11 franquicias inolvidables de cine y televisión.',
      tiers: [
        { label: 'S', color: '#f43f5e' },
        { label: 'A', color: '#fb923c' },
        { label: 'B', color: '#fbbf24' },
        { label: 'C', color: '#34d399' },
        { label: 'Pendiente', color: '#22d3ee' },
      ],
      items: [
        'El Señor de los Anillos',
        'Breaking Bad',
        'Star Wars',
        'Studio Ghibli',
        'Spider-Verse',
        'Harry Potter',
        'The Dark Knight',
        'Stranger Things',
        'Matrix',
        'Avatar',
        'Toy Story',
      ],
    },
    {
      id: 'comida_antojos',
      name: 'Comida y Antojos',
      category: 'Comida',
      kind: 'starter',
      listCategory: 'Comida',
      description: '12 platillos populares para debatir con amigos.',
      tiers: [
        { label: 'Imperdible', color: '#f43f5e' },
        { label: 'Riquísimo', color: '#fb923c' },
        { label: 'Bueno', color: '#fbbf24' },
        { label: 'Meh', color: '#34d399' },
        { label: 'No me gusta', color: '#64748b' },
      ],
      items: [
        'Tacos al pastor',
        'Pizza',
        'Ramen',
        'Hamburguesa',
        'Sushi',
        'Chilaquiles',
        'Alitas',
        'Pozole',
        'Pasta',
        'Helado',
        'Burritos',
        'Nachos',
      ],
    },
    {
      id: 'lenguajes_dev',
      name: 'Lenguajes de Programación',
      category: 'Tecnología',
      kind: 'starter',
      listCategory: 'Tecnología',
      description: '10 lenguajes populares para tu stack ideal.',
      tiers: [
        { label: 'S', color: '#f43f5e' },
        { label: 'A', color: '#fb923c' },
        { label: 'B', color: '#fbbf24' },
        { label: 'C', color: '#34d399' },
        { label: 'D', color: '#22d3ee' },
      ],
      items: [
        'JavaScript',
        'TypeScript',
        'Python',
        'Rust',
        'Go',
        'C++',
        'Java',
        'C#',
        'SQL',
        'Kotlin',
      ],
    },
    {
      id: 'plataformas_ia',
      name: 'Plataformas de IA',
      category: 'Tecnología',
      kind: 'starter',
      listCategory: 'Tecnología',
      description: '10 herramientas de IA actuales para clasificar por utilidad.',
      tiers: [
        { label: 'S', color: '#c084fc' },
        { label: 'A', color: '#f43f5e' },
        { label: 'B', color: '#fbbf24' },
        { label: 'C', color: '#34d399' },
        { label: 'No probada', color: '#64748b' },
      ],
      items: [
        'Gemini',
        'Claude',
        'ChatGPT',
        'Perplexity',
        'NotebookLM',
        'GitHub Copilot',
        'Cursor',
        'Midjourney',
        'DeepSeek',
        'ElevenLabs',
      ],
    },
  ];

  function uid(prefix, idx) {
    return prefix + '_' + Date.now().toString(36) + '_' + (idx || 0) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function getTemplateById(id) {
    return TEMPLATES.find(function (t) { return t.id === id; }) || null;
  }

  function buildTiersFromTemplate(tplId) {
    const tpl = getTemplateById(tplId) || TEMPLATES[0];
    return tpl.tiers.map(function (t, i) {
      return {
        id: uid('t', i),
        label: String(t.label || ('N' + (i + 1))).slice(0, 24),
        color: String(t.color || '#22d3ee'),
        items: [],
      };
    });
  }

  function buildListFromTemplate(tplId) {
    const tpl = getTemplateById(tplId) || TEMPLATES[0];
    const pool = (tpl.items || []).map(function (text, idx) {
      return {
        id: uid('it', idx),
        text: String(text || '').trim().slice(0, 48),
        image: '',
        color: ITEM_COLORS[idx % ITEM_COLORS.length],
      };
    }).filter(function (it) { return Boolean(it.text); });

    return {
      id: uid('tl', 0),
      title: tpl.kind === 'scale' ? ('Tier List · ' + tpl.name).slice(0, 60) : tpl.name.slice(0, 60),
      category: tpl.listCategory || 'General',
      cardStyle: 'square',
      tiers: buildTiersFromTemplate(tpl.id),
      pool: pool,
      updatedAt: Date.now(),
    };
  }

  return {
    CATEGORIES,
    TEMPLATES,
    getTemplateById,
    buildTiersFromTemplate,
    buildListFromTemplate,
  };
})();
