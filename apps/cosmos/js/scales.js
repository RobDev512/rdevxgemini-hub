/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · DATOS Y ESCALAS (window.COSMOS_SCALES)
 * - 7 escalas logarítmicas continuas: Tierra-Luna → Multiverso
 * - Estrellas vecinas, galaxias locales y comparador real (18 objetos)
 * =========================================================================
 */
window.COSMOS_SCALES = (function () {
  'use strict';

  const METERS_PER_LY = 9.4607304725808e15;
  const METERS_PER_AU = 1.495978707e11;

  const SCALES = [
    {
      id: 'earth_moon',
      index: 0,
      shortName: 'Tierra-Luna',
      name: 'Sistema Tierra y Luna',
      subtitle: 'Órbita cislunar y magnetosfera cercana',
      logMetersMin: 8.6,
      logMetersMax: 9.2,
      diameterLabel: '~8×10⁸ m',
      diameterMeters: 8.0e8,
      unitHint: 'Distancia media: 384,400 km (1.28 segundos luz)',
      color: '#38bdf8',
      accent: 'from-sky-400 to-emerald-400',
      fact: 'Entre la Tierra y la Luna caben los otros 7 planetas del Sistema Solar alineados con margen de sobra.',
    },
    {
      id: 'solar_system',
      index: 1,
      shortName: 'Sistema Solar',
      name: 'Sistema Solar',
      subtitle: '8 planetas, cinturón de asteroides y corona solar',
      logMetersMin: 12.6,
      logMetersMax: 13.4,
      diameterLabel: '~9×10¹² m',
      diameterMeters: 9.0e12,
      unitHint: 'Órbita de Neptuno: 30.1 UA (4.2 horas luz)',
      color: '#fbbf24',
      accent: 'from-amber-400 to-orange-500',
      fact: 'El Sol concentra el 99.86% de toda la masa del Sistema Solar; la luz tarda 8 min 20 s en llegar a la Tierra.',
    },
    {
      id: 'interstellar',
      index: 2,
      shortName: 'Estrellas',
      name: 'Vecindario Estelar',
      subtitle: 'Sistemas vecinos hasta ~50 años luz del Sol',
      logMetersMin: 17.5,
      logMetersMax: 18.2,
      diameterLabel: '~100 AL',
      diameterMeters: 100 * METERS_PER_LY,
      unitHint: 'Próxima Centauri está a 4.24 años luz',
      color: '#67e8f9',
      accent: 'from-cyan-300 to-indigo-400',
      fact: 'La sonda Voyager 1, la más lejana creada por la humanidad, tardaría más de 73,000 años en alcanzar Próxima Centauri.',
    },
    {
      id: 'milky_way',
      index: 3,
      shortName: 'Vía Láctea',
      name: 'Galaxia Vía Láctea',
      subtitle: 'Espiral barrada con 4 brazos y halo galáctico',
      logMetersMin: 20.8,
      logMetersMax: 21.3,
      diameterLabel: '~105,700 AL',
      diameterMeters: 105700 * METERS_PER_LY,
      unitHint: 'Sol ubicado en el Brazo de Orión a ~26,700 AL del centro',
      color: '#a78bfa',
      accent: 'from-indigo-400 to-violet-400',
      fact: 'Alberga entre 100 y 400 mil millones de estrellas y un agujero negro supermasivo central: Sagitario A*.',
    },
    {
      id: 'local_group',
      index: 4,
      shortName: 'Laniakea',
      name: 'Grupo Local y Laniakea',
      subtitle: 'Galaxias ligadas gravitacionalmente y corrientes cósmicas',
      logMetersMin: 22.8,
      logMetersMax: 23.7,
      diameterLabel: '~520M AL',
      diameterMeters: 5.2e8 * METERS_PER_LY,
      unitHint: 'Andrómeda (M31) se acerca a 110 km/s',
      color: '#f472b6',
      accent: 'from-violet-400 to-fuchsia-400',
      fact: 'Laniakea reúne más de 100,000 galaxias que fluyen hacia el Gran Atractor, en el supercúmulo de Norma-Centauro.',
    },
    {
      id: 'observable_universe',
      index: 5,
      shortName: 'Universo',
      name: 'Universo Observable',
      subtitle: 'Red Cósmica de filamentos, vacíos y horizonte CMB',
      logMetersMin: 26.8,
      logMetersMax: 27.1,
      diameterLabel: '~93,000M AL',
      diameterMeters: 9.3e10 * METERS_PER_LY,
      unitHint: 'Edad cósmica: 13,800 millones de años (expansión acelerada)',
      color: '#34d399',
      accent: 'from-emerald-400 to-cyan-400',
      fact: 'Debido a la expansión métrica del espacio, el horizonte observable mide 46,500 millones de AL de radio.',
    },
    {
      id: 'multiverse',
      index: 6,
      shortName: 'Multiverso',
      name: 'Multiverso (Inflación Eterna)',
      subtitle: 'Modelo hipotético de universos burbuja en expansión',
      logMetersMin: 28.6,
      logMetersMax: 30.0,
      diameterLabel: '>10²⁹ m (hipotético)',
      diameterMeters: 1.0e29,
      unitHint: 'Hipótesis teórica · Cada burbuja tendría constantes propias',
      color: '#fb7185',
      accent: 'from-fuchsia-400 via-amber-300 to-cyan-300',
      fact: 'En modelos de inflación eterna, el vacío cuántico sigue inflándose indefinidamente, generando nuevos universos burbuja.',
    },
  ];

  // Estrellas reales cercanas (posiciones aproximadas en años luz escaladas a la escena)
  const NEARBY_STARS = [
    { id: 'sol', name: 'Sol (Sistema Solar)', type: 'Enana amarilla (G2V)', distLy: 0, pos: [0, 0, 0], color: '#fef08a', size: 1.25, tempK: 5778, fact: 'Nuestra estrella anfitriona, a 1 UA de la Tierra.' },
    { id: 'proxima', name: 'Alfa / Próxima Centauri', type: 'Sistema triple (G2V/K1V/M5.5V)', distLy: 4.24, pos: [-3.8, -1.2, 2.4], color: '#fb923c', size: 0.9, tempK: 3042, fact: 'La estrella más cercana al Sol; Próxima b orbita en su zona habitable.' },
    { id: 'barnard', name: 'Estrella de Barnard', type: 'Enana roja (M4V)', distLy: 5.96, pos: [4.6, 1.4, -2.1], color: '#f87171', size: 0.72, tempK: 3134, fact: 'Posee el mayor movimiento propio conocido en el cielo terrestre.' },
    { id: 'sirius', name: 'Sirio (Alfa Canis Majoris)', type: 'Binaria blanca (A1V)', distLy: 8.6, pos: [-5.8, -2.0, -5.0], color: '#e0f2fe', size: 1.18, tempK: 9940, fact: 'La estrella más brillante del cielo nocturno terrestre.' },
    { id: 'epsilon_eri', name: 'Épsilon Eridani', type: 'Enana naranja (K2V)', distLy: 10.5, pos: [6.8, -2.8, 5.2], color: '#fdba74', size: 0.85, tempK: 5084, fact: 'Estrella joven con discos de polvo similares al Sistema Solar primitivo.' },
    { id: 'tau_ceti', name: 'Tau Ceti', type: 'Enana amarilla (G8.5V)', distLy: 11.9, pos: [9.4, -0.6, -4.5], color: '#fde68a', size: 0.92, tempK: 5344, fact: 'Una de las estrellas de tipo solar más cercanas al vecindario.' },
    { id: 'procyon', name: 'Proción', type: 'Subgigante blanco-amarilla (F5IV)', distLy: 11.5, pos: [-8.2, 1.9, -7.8], color: '#fef9c3', size: 1.05, tempK: 6530, fact: 'Acompañada por una enana blanca densa llamada Proción B.' },
    { id: 'altair', name: 'Altair', type: 'Secuencia principal rápida (A7V)', distLy: 16.7, pos: [12.5, 3.8, -7.4], color: '#bae6fd', size: 1.1, tempK: 7550, fact: 'Gira tan rápido (en ~9 h) que está visiblemente achatada en los polos.' },
    { id: 'vega', name: 'Vega', type: 'Estrella azul-blanca (A0V)', distLy: 25.0, pos: [16.2, 8.6, 5.4], color: '#93c5fd', size: 1.22, tempK: 9602, fact: 'Fue el estándar histórico de magnitud aparente 0.0 en astronomía.' },
    { id: 'arcturus', name: 'Arturo', type: 'Gigante naranja (K1.5III)', distLy: 36.7, pos: [-19.8, 12.2, 9.5], color: '#fb923c', size: 1.48, tempK: 4286, fact: 'Gigante roja vieja ~25 veces más ancha que el Sol.' },
    { id: 'trappist1', name: 'TRAPPIST-1', type: 'Enana ultrafría (M8V)', distLy: 40.6, pos: [-14.0, -9.2, 17.6], color: '#ef4444', size: 0.68, tempK: 2566, fact: 'Alberga 7 exoplanetas rocosos de tamaño similar a la Tierra.' },
  ];

  // Galaxias del Grupo Local y supercúmulos cercanos
  const LOCAL_GALAXIES = [
    { id: 'mw', name: 'Vía Láctea', type: 'Espiral barrada (SBbc)', distMly: 0, pos: [0, 0, 0], color: '#a5b4fc', size: 2.3, fact: 'Nuestra galaxia; contiene más de 100,000 millones de estrellas.' },
    { id: 'lmc', name: 'Gran Nube de Magallanes', type: 'Satélite irregular', distMly: 0.16, pos: [-3.4, -2.5, 2.2], color: '#67e8f9', size: 0.85, fact: 'La galaxia satélite más brillante y masiva de la Vía Láctea.' },
    { id: 'andromeda', name: 'Andrómeda (M31)', type: 'Espiral gigante (SA(s)b)', distMly: 2.54, pos: [11.5, 4.2, -7.8], color: '#fde68a', size: 3.1, fact: 'La mayor del Grupo Local; se fusionará con la Vía Láctea en ~4,500M años.' },
    { id: 'triangulum', name: 'Triángulo (M33)', type: 'Espiral (SA(s)cd)', distMly: 2.73, pos: [14.8, 1.5, -11.4], color: '#7dd3fc', size: 1.5, fact: 'Tercera galaxia más grande del Grupo Local; rica en formación estelar.' },
    { id: 'virgo', name: 'Cúmulo de Virgo', type: 'Cúmulo (>1,300 galaxias)', distMly: 54, pos: [-19.0, 9.5, -15.0], color: '#f472b6', size: 4.2, fact: 'Centro gravitacional del Supercúmulo de Virgo, dominado por la elíptica M87.' },
    { id: 'great_attractor', name: 'Gran Atractor (Laniakea)', type: 'Anomalía gravitacional', distMly: 250, pos: [24.0, -7.0, 14.0], color: '#fb923c', size: 4.8, fact: 'Región central hacia la que fluyen la Vía Láctea y decenas de miles de galaxias.' },
  ];

  // 18 objetos reales e hipotéticos para el comparador de escalas
  const COMPARE_OBJECTS = [
    { id: 'moon', name: 'Luna', category: 'Satélite', diameterM: 3.4748e6, label: '3,475 km', color: '#cbd5e1', desc: 'Satélite natural de la Tierra; su diámetro es ~27% del terrestre.' },
    { id: 'mercury', name: 'Mercurio', category: 'Planeta', diameterM: 4.8794e6, label: '4,879 km', color: '#94a3b8', desc: 'El planeta más pequeño y cercano al Sol.' },
    { id: 'mars', name: 'Marte', category: 'Planeta', diameterM: 6.779e6, label: '6,779 km', color: '#ea580c', desc: 'Alberga el Monte Olimpo, el volcán más alto del Sistema Solar (21.9 km).' },
    { id: 'earth', name: 'Tierra', category: 'Planeta', diameterM: 1.2742e7, label: '12,742 km', color: '#38bdf8', desc: 'Nuestro planeta natal; único mundo conocido con vida y agua líquida superficial.' },
    { id: 'neptune', name: 'Neptuno', category: 'Planeta', diameterM: 4.9244e7, label: '49,244 km', color: '#3b82f6', desc: 'Gigante helado con los vientos más veloces del Sistema Solar (2,100 km/h).' },
    { id: 'saturn', name: 'Saturno (globo)', category: 'Planeta', diameterM: 1.1646e8, label: '116,460 km', color: '#f5d08a', desc: 'Su densidad media es menor que la del agua; sus anillos se extienden 282,000 km.' },
    { id: 'jupiter', name: 'Júpiter', category: 'Planeta', diameterM: 1.3982e8, label: '139,820 km', color: '#f59e0b', desc: 'El mayor planeta del Sistema Solar; más de 1,300 Tierras cabrían en su volumen.' },
    { id: 'sun', name: 'Sol', category: 'Estrella', diameterM: 1.3927e9, label: '1.39M km', color: '#fde047', desc: 'Estrella enana amarilla; ~109 veces el diámetro de la Tierra.' },
    { id: 'sirius_a', name: 'Sirio A', category: 'Estrella', diameterM: 2.38e9, label: '2.38M km', color: '#e0f2fe', desc: '1.71 veces el diámetro del Sol y 25 veces más luminosa.' },
    { id: 'betelgeuse', name: 'Betelgeuse', category: 'Supergigante', diameterM: 1.23e12, label: '1,230M km (~8.2 UA)', color: '#ef4444', desc: 'Supergigante roja tan grande que engulliría la órbita de Marte y casi la de Júpiter.' },
    { id: 'neptune_orbit', name: 'Órbita de Neptuno', category: 'Sistema', diameterM: 9.0e12, label: '60.1 UA', color: '#22d3ee', desc: 'Diámetro aproximado de la región planetaria principal del Sistema Solar.' },
    { id: 'ton618', name: 'TON 618 (Horizonte)', category: 'Agujero Negro', diameterM: 3.9e14, label: '390,000M km (~2,600 UA)', color: '#c084fc', desc: 'Uno de los mayores agujeros negros supermasivos conocidos (~66,000M M☉).' },
    { id: 'oort_cloud', name: 'Nube de Oort', category: 'Sistema', diameterM: 1.5e16, label: '~1.6 años luz', color: '#67e8f9', desc: 'Esfera helada teórica de cometas que rodea el Sistema Solar.' },
    { id: 'milky_way', name: 'Vía Láctea', category: 'Galaxia', diameterM: 1.0e21, label: '~105,700 AL', color: '#a78bfa', desc: 'Nuestra galaxia espiral barrada con cientos de miles de millones de estrellas.' },
    { id: 'andromeda', name: 'Andrómeda (M31)', category: 'Galaxia', diameterM: 2.08e21, label: '~220,000 AL', color: '#fde68a', desc: 'Aproximadamente el doble de ancha que la Vía Láctea.' },
    { id: 'laniakea', name: 'Supercúmulo Laniakea', category: 'Supercúmulo', diameterM: 4.92e24, label: '~520M AL', color: '#f472b6', desc: 'Hogar cósmico de más de 100,000 galaxias unidas por flujos gravitacionales.' },
    { id: 'observable_universe', name: 'Universo Observable', category: 'Cosmos', diameterM: 8.8e26, label: '~93,000M AL', color: '#34d399', desc: 'Todo el volumen del cosmos cuya luz ha podido alcanzarnos desde el Big Bang.' },
    { id: 'multiverse_bubble', name: 'Burbuja del Multiverso*', category: 'Teórico', diameterM: 1.0e29, label: '>10²⁹ m (hipotético)', color: '#fb7185', desc: 'Estimación conceptual ilustrativa para un dominio inflacionario eterno.' },
  ];

  const COMPARE_MAP = {};
  COMPARE_OBJECTS.forEach((o) => { COMPARE_MAP[o.id] = o; });

  function formatMeters(m) {
    if (!Number.isFinite(m) || m <= 0) return '0 m';
    if (m >= 1e28) {
      const exp = Math.floor(Math.log10(m));
      const mant = Math.pow(10, Math.log10(m) - exp);
      return `${mant.toFixed(1)}×10^${exp} m`;
    }
    if (m >= 1e24) {
      const mly = m / (METERS_PER_LY * 1e6);
      if (mly >= 1000) return (mly / 1000).toFixed(1) + 'B AL';
      return mly.toFixed(1) + 'M AL';
    }
    if (m >= METERS_PER_LY * 0.5) {
      const ly = m / METERS_PER_LY;
      if (ly >= 1000) return Math.round(ly).toLocaleString('es-MX') + ' AL';
      return ly.toFixed(1) + ' AL';
    }
    if (m >= METERS_PER_AU * 5) {
      return (m / METERS_PER_AU).toFixed(1) + ' UA';
    }
    if (m >= 1e9) {
      return (m / 1e6).toFixed(1) + 'M km';
    }
    if (m >= 1e3) {
      return Math.round(m / 1e3).toLocaleString('es-MX') + ' km';
    }
    return m.toFixed(0) + ' m';
  }

  function formatRatio(ratio) {
    if (!Number.isFinite(ratio) || ratio <= 0) return '1×';
    if (ratio >= 1e9) return ratio.toExponential(2).replace('+', '') + '×';
    if (ratio >= 10000) return Math.round(ratio).toLocaleString('es-MX') + '×';
    if (ratio >= 100) return ratio.toFixed(0) + '×';
    if (ratio >= 10) return ratio.toFixed(1) + '×';
    return ratio.toFixed(2) + '×';
  }

  function compareObjects(idA, idB) {
    const a = COMPARE_MAP[idA] || COMPARE_OBJECTS[3];
    const b = COMPARE_MAP[idB] || COMPARE_OBJECTS[7];
    const ratio = b.diameterM / a.diameterM;
    const larger = b.diameterM >= a.diameterM ? b : a;
    const smaller = b.diameterM >= a.diameterM ? a : b;
    const bigOverSmall = larger.diameterM / smaller.diameterM;
    const volumeRatio = Math.pow(bigOverSmall, 3);
    const lightSecSmall = smaller.diameterM / 299792458;
    const lightSecLarge = larger.diameterM / 299792458;
    const orders = Math.abs(Math.log10(b.diameterM) - Math.log10(a.diameterM));
    return {
      a,
      b,
      ratio,
      larger,
      smaller,
      bigOverSmall,
      bigOverSmallLabel: formatRatio(bigOverSmall),
      volumeRatioLabel: formatRatio(volumeRatio),
      ordersOfMagnitude: orders,
      lightTravelA: formatLightTime(a.diameterM / 299792458),
      lightTravelB: formatLightTime(b.diameterM / 299792458),
      lightTravelSmall: formatLightTime(lightSecSmall),
      lightTravelLarge: formatLightTime(lightSecLarge),
    };
  }

  function formatLightTime(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return '0 s';
    if (sec < 1) return (sec * 1000).toFixed(1) + ' ms';
    if (sec < 120) return sec.toFixed(2) + ' s';
    if (sec < 7200) return (sec / 60).toFixed(1) + ' min';
    if (sec < 172800) return (sec / 3600).toFixed(1) + ' h';
    const years = sec / (365.25 * 86400);
    if (years < 1) return (sec / 86400).toFixed(1) + ' días';
    if (years >= 1e9) return (years / 1e9).toFixed(1) + 'B años';
    if (years >= 1e6) return (years / 1e6).toFixed(1) + 'M años';
    if (years >= 1000) return Math.round(years).toLocaleString('es-MX') + ' años';
    return years.toFixed(1) + ' años';
  }

  function formatScaleTelemetry(logScale) {
    const s = Math.max(0, Math.min(SCALES.length - 1, Number(logScale) || 0));
    const idx = Math.floor(s);
    const frac = s - idx;
    const cur = SCALES[idx];
    const next = SCALES[Math.min(SCALES.length - 1, idx + 1)];
    const logM = Math.log10(cur.diameterMeters) * (1 - frac) + Math.log10(next.diameterMeters) * frac;
    const diameterM = Math.pow(10, logM);
    const nearestIdx = Math.max(0, Math.min(SCALES.length - 1, Math.round(s)));
    const nearest = SCALES[nearestIdx];
    const exp = Math.floor(logM);
    const mant = Math.pow(10, logM - exp);
    return {
      scale: s,
      nearestIdx,
      nearest,
      logMeters: logM,
      diameterMeters: diameterM,
      sciLabel: `${mant.toFixed(1)}×10^${exp} m`,
      humanLabel: formatMeters(diameterM),
      lightTimeLabel: formatLightTime(diameterM / 299792458),
      metersLabel: `10^${logM.toFixed(2)} m`,
    };
  }

  return {
    SCALES,
    NEARBY_STARS,
    LOCAL_GALAXIES,
    COMPARE_OBJECTS,
    METERS_PER_LY,
    METERS_PER_AU,
    compareObjects,
    formatScaleTelemetry,
    formatMeters,
    formatLightTime,
    formatRatio,
  };
})();
