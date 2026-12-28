/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · DATOS Y ESCALAS (window.COSMOS_SCALES)
 * - 9 escalas logarítmicas continuas:
 *   0 Tierra-Luna · 1 Sistema Solar · 2 Estrellas · 3 Vía Láctea
 *   4 Campo Profundo (Hubble/JWST) · 5 Laniakea · 6 La Red Cósmica
 *   7 Universo Observable · 8 Multiverso
 * =========================================================================
 */
window.COSMOS_SCALES = (function () {
  'use strict';

  const METERS_PER_LY = 9.4607304725808e15;
  const METERS_PER_AU = 1.495978707e11;

  const SCALES = [
    {
      id: 'earth_moon', index: 0, shortName: 'Tierra-Luna', name: 'Sistema Tierra y Luna',
      subtitle: 'Órbita cislunar y satélites artificiales',
      logMetersMin: 8.6, logMetersMax: 9.2, diameterLabel: '~8×10⁸ m', diameterMeters: 8.0e8,
      unitHint: 'Distancia media: 384,400 km (1.28 segundos luz)',
      color: '#38bdf8', accent: 'from-sky-400 to-emerald-400',
      fact: 'Entre la Tierra y la Luna caben los otros 7 planetas del Sistema Solar alineados con margen de sobra.',
    },
    {
      id: 'solar_system', index: 1, shortName: 'Sistema Solar', name: 'Sistema Solar',
      subtitle: '8 planetas, 20 lunas, 4 anillos, 6 enanos, Troyanos y Kuiper',
      logMetersMin: 12.8, logMetersMax: 13.5, diameterLabel: '~100 UA', diameterMeters: 1.5e13,
      unitHint: 'Neptuno a 30.1 UA · Cinturón de Kuiper hasta ~50 UA',
      color: '#fbbf24', accent: 'from-amber-400 to-orange-500',
      fact: 'Además del Cinturón Principal y Kuiper, Júpiter arrastra dos nubes de asteroides Troyanos en L4 y L5.',
    },
    {
      id: 'interstellar', index: 2, shortName: 'Estrellas', name: 'Vecindario Estelar',
      subtitle: '40 estrellas reales, Nube de Oort y sistemas planetarios',
      logMetersMin: 17.5, logMetersMax: 18.2, diameterLabel: '~90 AL', diameterMeters: 90 * METERS_PER_LY,
      unitHint: 'Próxima Centauri está a 4.24 años luz del Sol',
      color: '#67e8f9', accent: 'from-cyan-300 to-indigo-400',
      fact: 'Incluye las 3 estrellas del Cinturón de Orión, TRAPPIST-1 con 7 exoplanetas y Sirio con Sirio B.',
    },
    {
      id: 'milky_way', index: 3, shortName: 'Vía Láctea', name: 'Galaxia Vía Láctea',
      subtitle: 'Espiral barrada · 60,000 estrellas + Sagitario A* explorable',
      logMetersMin: 20.8, logMetersMax: 21.3, diameterLabel: '~105,700 AL', diameterMeters: 105700 * METERS_PER_LY,
      unitHint: 'El Sol orbita a ~26,700 AL de Sagitario A*',
      color: '#a78bfa', accent: 'from-indigo-400 to-violet-400',
      fact: 'Selecciona Sagitario A* y pulsa Entrar / Enfocar para acercarte al disco de acreción y a la estrella S2.',
    },
    {
      id: 'deep_field', index: 4, shortName: 'Galaxias', name: 'Campo Profundo (Hubble / JWST)',
      subtitle: '1,550 galaxias 3D en HD (espirales, barradas, elípticas y en anillo) + 75,000 lejanas',
      logMetersMin: 22.8, logMetersMax: 23.8, diameterLabel: '~35M AL', diameterMeters: 3.5e7 * METERS_PER_LY,
      unitHint: 'Inspirado en el Hubble Ultra Deep Field y JWST',
      color: '#38bdf8', accent: 'from-sky-400 to-fuchsia-400',
      fact: 'En una fracción diminuta del cielo del tamaño de un grano de arena, el Hubble reveló más de 10,000 galaxias.',
    },
    {
      id: 'local_group', index: 5, shortName: 'Laniakea', name: 'Grupo Local y Laniakea',
      subtitle: 'Red de 90,000 galaxias, 420 ríos y 24 estructuras reales',
      logMetersMin: 24.4, logMetersMax: 24.9, diameterLabel: '~520M AL', diameterMeters: 5.2e8 * METERS_PER_LY,
      unitHint: 'La Vía Láctea vive en el borde del lóbulo de Virgo',
      color: '#f472b6', accent: 'from-violet-400 to-fuchsia-400',
      fact: 'Laniakea se define como una cuenca gravitacional: ríos de galaxias convergen hacia Hidra-Centauro y Norma.',
    },
    {
      id: 'cosmic_web', index: 6, shortName: 'Red Cósmica', name: 'La Red Cósmica',
      subtitle: 'Telaraña 3D de 80,000 partículas, 650 filamentos y supervacíos',
      logMetersMin: 25.8, logMetersMax: 26.5, diameterLabel: '~12,000M AL', diameterMeters: 1.2e10 * METERS_PER_LY,
      unitHint: 'Materia oscura y gas tejiendo la arquitectura del cosmos',
      color: '#fbbf24', accent: 'from-amber-400 via-fuchsia-400 to-cyan-400',
      fact: 'A gran escala el universo parece una espuma cósmica: nodos densos unidos por filamentos rodeando enormes vacíos.',
    },
    {
      id: 'observable_universe', index: 7, shortName: 'Universo', name: 'Universo Observable',
      subtitle: 'Horizonte esférico de plasma primordial (Planck CMB)',
      logMetersMin: 26.8, logMetersMax: 27.1, diameterLabel: '~93,000M AL', diameterMeters: 9.3e10 * METERS_PER_LY,
      unitHint: 'Radiación cósmica de fondo (380,000 años tras el Big Bang)',
      color: '#34d399', accent: 'from-emerald-400 to-cyan-400',
      fact: 'Al alejarte, la red cósmica interior se funde suavemente y revela la cáscara completa de plasma Planck CMB.',
    },
    {
      id: 'multiverse', index: 8, shortName: 'Multiverso', name: 'Multiverso (Inflación Eterna)',
      subtitle: '37,500 universos burbuja de plasma separados en el vacío',
      logMetersMin: 28.6, logMetersMax: 30.0, diameterLabel: '>10²⁹ m (hipotético)', diameterMeters: 1.0e29,
      unitHint: '300 universos héroes seleccionables + 1,200 medios + 36,000 lejanos',
      color: '#fb7185', accent: 'from-fuchsia-400 via-amber-300 to-cyan-300',
      fact: 'En inflación eterna, los universos burbuja se multiplican sin fin separados por abismos en expansión.',
    },
  ];

  // Encuadre ideal por escala para saltos 1–9 y Tour Cósmico
  const IDEAL_CAMERA_BY_SCALE = [
    { distance: 32, pitch: 0.28 }, // 0: Tierra-Luna
    { distance: 64, pitch: 0.52 }, // 1: Sistema Solar
    { distance: 56, pitch: 0.35 }, // 2: Estrellas
    { distance: 54, pitch: 0.62 }, // 3: Vía Láctea
    { distance: 64, pitch: 0.30 }, // 4: Campo Profundo
    { distance: 72, pitch: 0.44 }, // 5: Laniakea
    { distance: 74, pitch: 0.36 }, // 6: Red Cósmica
    { distance: 64, pitch: 0.28 }, // 7: Universo Observable
    { distance: 86, pitch: 0.25 }, // 8: Multiverso
  ];

  const TOUR_STOPS = SCALES.map((sc, i) => ({
    scaleIndex: i,
    name: sc.name,
    holdSec: 5.5,
    travelSec: 4.0,
    yawDrift: 0.13,
    distance: IDEAL_CAMERA_BY_SCALE[i].distance,
    pitch: IDEAL_CAMERA_BY_SCALE[i].pitch,
  }));

  // 8 planetas, 4 sistemas de anillos, 20 lunas mayores
  const SOLAR_PLANETS = [
    {
      id: 'mercury', name: 'Mercurio', r: 5.5, size: 0.24, color: '#94a3b8', tex: 'mercury',
      speed: 1.65, angle: 0.4, tilt: 0.03, auLabel: '0.39 UA',
      fact: 'Un año en Mercurio dura apenas 88 días terrestres y carece de lunas.', moons: [],
    },
    {
      id: 'venus', name: 'Venus', r: 7.4, size: 0.39, color: '#f5d08a', tex: 'venus',
      speed: 1.22, angle: 1.75, tilt: 3.09, auLabel: '0.72 UA',
      fact: 'Rota en sentido retrógrado y su atmósfera densa de CO₂ alcanza 465 °C.', moons: [],
    },
    {
      id: 'earth_s', name: 'Tierra', r: 9.8, size: 0.42, color: '#38bdf8', tex: 'earth',
      speed: 0.96, angle: 2.75, tilt: 0.409, auLabel: '1.00 UA',
      fact: 'Tercer planeta desde el Sol; único mundo conocido con océanos y vida.',
      moons: [
        { id: 's_luna', name: 'Luna', r: 0.92, size: 0.11, color: '#cbd5e1', speed: 2.35, inc: 0.09, phase: 0.4, fact: 'Estabiliza la inclinación axial terrestre y origina las mareas oceánicas.' },
      ],
    },
    {
      id: 'mars', name: 'Marte', r: 12.2, size: 0.31, color: '#ea580c', tex: 'mars',
      speed: 0.76, angle: 4.15, tilt: 0.439, auLabel: '1.52 UA',
      fact: 'Alberga el Monte Olimpo (21.9 km) y dos pequeñas lunas asteroides.',
      moons: [
        { id: 's_phobos', name: 'Fobos', r: 0.56, size: 0.045, color: '#a8a29e', speed: 3.4, inc: 0.02, phase: 0.2, fact: 'Luna interior de Marte; orbita más rápido que la rotación marciana.' },
        { id: 's_deimos', name: 'Deimos', r: 0.78, size: 0.036, color: '#94a3b8', speed: 2.0, inc: 0.05, phase: 2.1, fact: 'Luna exterior diminuta e irregular de apenas 12 km de diámetro.' },
      ],
    },
    {
      id: 'jupiter', name: 'Júpiter', r: 17.6, size: 1.05, color: '#f59e0b', tex: 'jupiter',
      speed: 0.42, angle: 0.9, tilt: 0.055, auLabel: '5.20 UA',
      rings: { kind: 'jupiter', inner: 1.28, outer: 1.72, opacity: 0.22 },
      fact: 'Su sistema de anillos polvorientos fue descubierto por la sonda Voyager 1 en 1979.',
      moons: [
        { id: 's_io', name: 'Ío', r: 1.52, size: 0.09, color: '#fde047', speed: 3.2, inc: 0.01, phase: 0.5, fact: 'El cuerpo volcánicamente más activo de todo el Sistema Solar.' },
        { id: 's_europa', name: 'Europa', r: 1.88, size: 0.085, color: '#e2e8f0', speed: 2.4, inc: 0.02, phase: 1.9, fact: 'Bajo su corteza helada oculta un vasto océano global de agua líquida.' },
        { id: 's_ganymede', name: 'Ganímedes', r: 2.32, size: 0.12, color: '#cbd5e1', speed: 1.75, inc: 0.03, phase: 3.6, fact: 'La luna más grande del Sistema Solar; supera incluso a Mercurio.' },
        { id: 's_callisto', name: 'Calisto', r: 2.78, size: 0.105, color: '#94a3b8', speed: 1.25, inc: 0.04, phase: 5.0, fact: 'Su superficie oscura conserva los cráteres más antiguos del Sistema Solar.' },
      ],
    },
    {
      id: 'saturn', name: 'Saturno', r: 22.8, size: 0.92, color: '#fde68a', tex: 'saturn',
      speed: 0.3, angle: 3.25, tilt: 0.466, auLabel: '9.58 UA',
      rings: { kind: 'saturn', inner: 1.28, outer: 2.48, opacity: 0.96 },
      fact: 'Sus icónicos anillos de hielo y roca incluyen la División de Cassini y la brecha de Encke.',
      moons: [
        { id: 's_mimas', name: 'Mimas', r: 1.48, size: 0.048, color: '#e2e8f0', speed: 3.4, inc: 0.03, phase: 0.3, fact: 'Famosa por el enorme cráter Herschel que cubre un tercio de su diámetro.' },
        { id: 's_enceladus', name: 'Encélado', r: 1.72, size: 0.056, color: '#f8fafc', speed: 2.8, inc: 0.01, phase: 1.4, fact: 'Expulsa géiseres de agua al espacio desde un océano subterráneo.' },
        { id: 's_dione', name: 'Dione', r: 2.02, size: 0.066, color: '#cbd5e1', speed: 2.25, inc: 0.02, phase: 2.7, fact: 'Presenta acantilados brillantes de hielo fracturado.' },
        { id: 's_rhea', name: 'Rea', r: 2.34, size: 0.075, color: '#d6d3d1', speed: 1.8, inc: 0.03, phase: 4.1, fact: 'Segunda mayor luna de Saturno, compuesta en un 75% de hielo.' },
        { id: 's_titan', name: 'Titán', r: 2.95, size: 0.125, color: '#fbbf24', speed: 1.25, inc: 0.04, phase: 5.2, fact: 'Posee atmósfera densa de nitrógeno y lagos de metano líquido.' },
        { id: 's_iapetus', name: 'Jápeto', r: 3.48, size: 0.074, color: '#a8a29e', speed: 0.85, inc: 0.25, phase: 0.9, fact: 'Luna de doble tono: un hemisferio es oscuro como carbón y el otro brillante.' },
      ],
    },
    {
      id: 'uranus', name: 'Urano', r: 27.2, size: 0.64, color: '#67e8f9', tex: 'uranus',
      speed: 0.21, angle: 5.15, tilt: 1.707, auLabel: '19.2 UA',
      rings: { kind: 'uranus', inner: 1.42, outer: 2.02, opacity: 0.38 },
      fact: 'Gira casi acostado (97.8°), arrastrando consigo sus anillos finos y sus 5 lunas mayores.',
      moons: [
        { id: 's_miranda', name: 'Miranda', r: 1.3, size: 0.042, color: '#cbd5e1', speed: 3.1, inc: 0.04, phase: 0.2, fact: 'Tiene acantilados helados de hasta 20 km de altura (Verona Rupes).' },
        { id: 's_ariel', name: 'Ariel', r: 1.56, size: 0.056, color: '#e2e8f0', speed: 2.5, inc: 0.02, phase: 1.6, fact: 'La luna más brillante y geológicamente joven de Urano.' },
        { id: 's_umbriel', name: 'Umbriel', r: 1.84, size: 0.056, color: '#94a3b8', speed: 2.0, inc: 0.02, phase: 3.0, fact: 'La más oscura de las lunas principales uranianas.' },
        { id: 's_titania', name: 'Titania', r: 2.18, size: 0.072, color: '#dbeafe', speed: 1.55, inc: 0.03, phase: 4.3, fact: 'La mayor luna de Urano, atravesada por enormes cañones de hielo.' },
        { id: 's_oberon', name: 'Oberón', r: 2.5, size: 0.068, color: '#a8a29e', speed: 1.15, inc: 0.04, phase: 5.6, fact: 'La más lejana de las cinco grandes lunas uranianas.' },
      ],
    },
    {
      id: 'neptune', name: 'Neptuno', r: 30.8, size: 0.62, color: '#3b82f6', tex: 'neptune',
      speed: 0.16, angle: 2.05, tilt: 0.494, auLabel: '30.1 UA',
      rings: { kind: 'neptune', inner: 1.45, outer: 2.05, opacity: 0.28 },
      fact: 'Sus anillos tenues (Adams y Le Verrier) rodean al planeta con los vientos más veloces.',
      moons: [
        { id: 's_proteus', name: 'Proteo', r: 1.28, size: 0.044, color: '#94a3b8', speed: 2.7, inc: 0.02, phase: 1.1, fact: 'Satélite interior muy oscuro e irregular de ~420 km.' },
        { id: 's_triton', name: 'Tritón', r: 1.98, size: 0.095, color: '#e0f2fe', speed: -1.45, inc: 0.42, phase: 3.8, fact: 'Orbita en sentido retrógrado; es un objeto capturado del Cinturón de Kuiper.' },
      ],
    },
  ];

  // 6 Planetas enanos
  const DWARF_PLANETS = [
    { id: 'ceres', name: 'Ceres', r: 15.0, size: 0.15, color: '#a8a29e', speed: 0.56, angle: 2.35, inc: 0.18, auLabel: '2.77 UA · Cinturón Principal', fact: 'El mayor cuerpo del Cinturón Principal y único planeta enano del Sistema Solar interior.' },
    { id: 'pluto', name: 'Plutón y Caronte', r: 36.2, size: 0.19, color: '#d6c6b8', speed: 0.032, angle: 4.6, inc: 0.24, hasCharon: true, auLabel: '39.5 UA · Cinturón de Kuiper', fact: 'Sistema binario helado en órbita inclinada con corazón de hielo de nitrógeno.' },
    { id: 'haumea', name: 'Haumea', r: 37.6, size: 0.145, color: '#e2e8f0', speed: 0.03, angle: 0.2, inc: 0.49, elongate: true, auLabel: '43.1 UA · Cinturón de Kuiper', fact: 'Gira en menos de 4 horas, estirándose en un elipsoide con un anillo helado propio.' },
    { id: 'makemake', name: 'Makemake', r: 39.2, size: 0.16, color: '#d97757', speed: 0.028, angle: 1.45, inc: 0.34, auLabel: '45.8 UA · Cinturón de Kuiper', fact: 'Planeta enano brillante cubierto de metano congelado; posee una pequeña luna.' },
    { id: 'eris', name: 'Eris', r: 41.8, size: 0.185, color: '#f1f5f9', speed: 0.022, angle: 3.45, inc: 0.46, auLabel: '67.7 UA (apogeo) · Disco Disperso', fact: 'Uno de los planetas enanos más masivos conocidos; su hallazgo redefinió qué es un planeta.' },
    { id: 'sedna', name: 'Sedna', r: 45.2, size: 0.14, color: '#dc2626', speed: 0.015, angle: 5.5, inc: 0.21, auLabel: '76–937 UA · Nube Interior', fact: 'Uno de los objetos rojizos más lejanos conocidos; tarda ~11,400 años en orbitar el Sol.' },
  ];

  // 40 Estrellas reales (1 AL = 1.35 u)
  const LY_SCALE = 1.35;
  const NEARBY_STARS = [
    { id: 'sol', name: 'Sol (Sistema Solar)', spectral: 'G', type: 'Enana amarilla (G2V)', distLy: 0, pos: [0, 0, 0], color: '#fef08a', size: 0.55, tempK: 5778, fact: 'Nuestra estrella anfitriona en el centro de la esfera de la Nube de Oort.' },
    {
      id: 'proxima', name: 'Alfa / Próxima Centauri', spectral: 'K', type: 'Sistema triple (G2V/K1V/M5.5V)', distLy: 4.24,
      pos: [-2.6 * LY_SCALE, -1.0 * LY_SCALE, 3.2 * LY_SCALE], color: '#fb923c', size: 0.56, tempK: 3042,
      fact: 'A 4.24 AL; el sistema estelar más cercano al Sol. Próxima b orbita en su zona habitable.',
      companions: [{ name: 'Próxima b', r: 0.58, size: 0.06, color: '#38bdf8', speed: 2.1, phase: 0.4 }],
    },
    { id: 'barnard', name: 'Estrella de Barnard', spectral: 'M', type: 'Enana roja (M4V)', distLy: 5.96, pos: [4.2 * LY_SCALE, 1.5 * LY_SCALE, -4.0 * LY_SCALE], color: '#f87171', size: 0.44, tempK: 3134, fact: 'Posee el mayor movimiento propio conocido en el cielo terrestre.' },
    { id: 'luhman16', name: 'Luhman 16', spectral: 'M', type: 'Binaria de enanas marrones', distLy: 6.5, pos: [-4.8 * LY_SCALE, 3.1 * LY_SCALE, -3.1 * LY_SCALE], color: '#b45309', size: 0.38, tempK: 1350, fact: 'El tercer sistema más cercano al Sol; compuesto por dos enanas marrones.' },
    { id: 'wolf359', name: 'Wolf 359', spectral: 'M', type: 'Enana roja (M6.5V)', distLy: 7.86, pos: [3.1 * LY_SCALE, -4.4 * LY_SCALE, 5.7 * LY_SCALE], color: '#ef4444', size: 0.4, tempK: 2800, fact: 'Una de las estrellas más tenues y cercanas a la Tierra.' },
    { id: 'lalande', name: 'Lalande 21185', spectral: 'M', type: 'Enana roja (M2V)', distLy: 8.31, pos: [-2.2 * LY_SCALE, 6.2 * LY_SCALE, 4.9 * LY_SCALE], color: '#f87171', size: 0.46, tempK: 3601, fact: 'Cuarta estrella individual más cercana; posee al menos dos exoplanetas.' },
    {
      id: 'sirius', name: 'Sirio (Alfa Canis Majoris)', spectral: 'A', type: 'Binaria blanca (A1V + DA2)', distLy: 8.6,
      pos: [-5.8 * LY_SCALE, -2.1 * LY_SCALE, -6.0 * LY_SCALE], color: '#e0f2fe', size: 0.82, tempK: 9940,
      fact: 'La estrella más brillante del cielo nocturno terrestre, acompañada por Sirio B.',
      companions: [{ name: 'Sirio B', r: 0.92, size: 0.085, color: '#dbeafe', speed: 1.4, phase: 2.2 }],
    },
    { id: 'luyten', name: 'Luyten 726-8', spectral: 'M', type: 'Binaria fulgurante (M5.5V)', distLy: 8.73, pos: [6.4 * LY_SCALE, -1.8 * LY_SCALE, -5.6 * LY_SCALE], color: '#f87171', size: 0.42, tempK: 2670, fact: 'Prototipo de estrellas fulgurantes capaces de aumentar su brillo drásticamente.' },
    { id: 'ross154', name: 'Ross 154', spectral: 'M', type: 'Enana roja (M3.5V)', distLy: 9.7, pos: [1.9 * LY_SCALE, -7.2 * LY_SCALE, -6.1 * LY_SCALE], color: '#ef4444', size: 0.4, tempK: 3340, fact: 'Estrella fulgurante joven ubicada en la constelación de Sagitario.' },
    { id: 'ross248', name: 'Ross 248', spectral: 'M', type: 'Enana roja (M6V)', distLy: 10.3, pos: [-7.1 * LY_SCALE, 4.9 * LY_SCALE, -5.6 * LY_SCALE], color: '#f87171', size: 0.39, tempK: 2799, fact: 'En unos 33,000 años superará a Próxima como la estrella más cercana al Sol.' },
    {
      id: 'epsilon_eri', name: 'Épsilon Eridani', spectral: 'K', type: 'Enana naranja (K2V)', distLy: 10.5,
      pos: [7.6 * LY_SCALE, -3.2 * LY_SCALE, 6.5 * LY_SCALE], color: '#fdba74', size: 0.58, tempK: 5084,
      fact: 'Estrella joven con discos de polvo y un gigante gaseoso (Épsilon Eridani b).',
      companions: [{ name: 'b', r: 0.72, size: 0.075, color: '#f59e0b', speed: 1.3, phase: 1.2 }],
    },
    { id: 'lacaille', name: 'Lacaille 9352', spectral: 'M', type: 'Enana roja (M0.5V)', distLy: 10.7, pos: [-8.5 * LY_SCALE, -4.1 * LY_SCALE, 5.1 * LY_SCALE], color: '#fb923c', size: 0.46, tempK: 3692, fact: 'Alberga al menos dos supertierras cercanas a su zona habitable.' },
    { id: 'cyc61', name: '61 Cygni', spectral: 'K', type: 'Binaria naranja (K5V+K7V)', distLy: 11.4, pos: [8.8 * LY_SCALE, 6.2 * LY_SCALE, 3.8 * LY_SCALE], color: '#fb923c', size: 0.55, tempK: 4526, fact: 'Primera estrella cuya distancia real fue medida por paralaje en 1838.' },
    { id: 'procyon', name: 'Proción', spectral: 'F', type: 'Subgigante blanco-amarilla (F5IV)', distLy: 11.5, pos: [-7.4 * LY_SCALE, 2.2 * LY_SCALE, -8.5 * LY_SCALE], color: '#fef9c3', size: 0.72, tempK: 6530, fact: 'Acompañada por una densa enana blanca llamada Proción B.' },
    { id: 'struve', name: 'Struve 2398', spectral: 'M', type: 'Binaria de enanas rojas', distLy: 11.5, pos: [3.6 * LY_SCALE, 9.8 * LY_SCALE, -4.9 * LY_SCALE], color: '#f87171', size: 0.42, tempK: 3440, fact: 'Sistema binario unido en la constelación de Draco.' },
    { id: 'groom34', name: 'Groombridge 34', spectral: 'M', type: 'Binaria (M1.5V+M3.5V)', distLy: 11.6, pos: [-5.5 * LY_SCALE, 8.2 * LY_SCALE, 6.0 * LY_SCALE], color: '#ef4444', size: 0.44, tempK: 3600, fact: 'Posee un exoplaneta candidato de masa similar a Neptuno.' },
    { id: 'eps_indi', name: 'Épsilon Indi', spectral: 'K', type: 'Enana naranja (K5V)', distLy: 11.8, pos: [9.1 * LY_SCALE, -6.2 * LY_SCALE, 4.1 * LY_SCALE], color: '#fdba74', size: 0.58, tempK: 4649, fact: 'Sistema triple con dos enanas marrones en órbita lejana.' },
    { id: 'tau_ceti', name: 'Tau Ceti', spectral: 'G', type: 'Enana amarilla (G8.5V)', distLy: 11.9, pos: [9.8 * LY_SCALE, -0.7 * LY_SCALE, -6.7 * LY_SCALE], color: '#fde68a', size: 0.62, tempK: 5344, fact: 'Una de las estrellas de tipo solar más parecidas a la nuestra.' },
    { id: 'altair', name: 'Altair', spectral: 'A', type: 'Secuencia principal (A7V)', distLy: 16.7, pos: [12.9 * LY_SCALE, 4.1 * LY_SCALE, -9.8 * LY_SCALE], color: '#bae6fd', size: 0.74, tempK: 7550, fact: 'Gira en ~9 horas, lo que la achata notablemente en sus polos.' },
    { id: 'vega', name: 'Vega', spectral: 'A', type: 'Estrella azul-blanca (A0V)', distLy: 25.0, pos: [17.4 * LY_SCALE, 10.2 * LY_SCALE, 14.8 * LY_SCALE], color: '#93c5fd', size: 0.88, tempK: 9602, fact: 'Fue el estándar histórico de magnitud aparente 0.0 en astronomía.' },
    { id: 'fomalhaut', name: 'Fomalhaut', spectral: 'A', type: 'Estrella blanca (A3V)', distLy: 25.1, pos: [15.1 * LY_SCALE, -13.4 * LY_SCALE, 14.9 * LY_SCALE], color: '#e0f2fe', size: 0.84, tempK: 8590, debrisRing: true, fact: 'Rodeada por un espectacular anillo de escombros helados observado por JWST.' },
    { id: 'pollux', name: 'Pólux', spectral: 'K', type: 'Gigante naranja (K0III)', distLy: 33.8, pos: [-22.1 * LY_SCALE, 12.8 * LY_SCALE, -22.2 * LY_SCALE], color: '#fbbf24', size: 1.02, tempK: 4666, fact: 'Estrella gigante más cercana con un exoplaneta confirmado (Pólux b).' },
    { id: 'arcturus', name: 'Arturo', spectral: 'M_GIANT', type: 'Gigante naranja (K1.5III)', distLy: 36.7, pos: [-24.5 * LY_SCALE, 15.8 * LY_SCALE, 22.2 * LY_SCALE], color: '#fb923c', size: 1.18, tempK: 4286, fact: 'Gigante vieja ~25 veces más ancha que el Sol y 170 veces más luminosa.' },
    {
      id: 'trappist1', name: 'TRAPPIST-1', spectral: 'M', type: 'Enana ultrafría (M8V)', distLy: 40.6,
      pos: [-20.4 * LY_SCALE, -14.2 * LY_SCALE, 32.1 * LY_SCALE], color: '#ef4444', size: 0.56, tempK: 2566,
      fact: 'Sistema icónico con 7 exoplanetas rocosos (b–h); 3 en zona habitable.',
      companions: [
        { name: 'b', r: 0.48, size: 0.036, color: '#ea580c', speed: 3.4, phase: 0.2 },
        { name: 'c', r: 0.62, size: 0.038, color: '#f59e0b', speed: 2.8, phase: 1.1 },
        { name: 'd', r: 0.76, size: 0.032, color: '#fde68a', speed: 2.3, phase: 2.4 },
        { name: 'e', r: 0.92, size: 0.04, color: '#38bdf8', speed: 1.85, phase: 3.3 },
        { name: 'f', r: 1.08, size: 0.042, color: '#34d399', speed: 1.5, phase: 4.5 },
        { name: 'g', r: 1.24, size: 0.044, color: '#60a5fa', speed: 1.2, phase: 5.2 },
        { name: 'h', r: 1.42, size: 0.03, color: '#cbd5e1', speed: 0.9, phase: 0.8 },
      ],
    },
    { id: 'capella', name: 'Capella', spectral: 'G', type: 'Cuádruple gigante (G8III)', distLy: 42.9, pos: [28.0 * LY_SCALE, 19.5 * LY_SCALE, -26.0 * LY_SCALE], color: '#fde047', size: 1.08, tempK: 4970, fact: 'Sistema estelar cuádruple dominado por dos brillantes gigantes amarillas.' },
    { id: 'castor', name: 'Cástor', spectral: 'A', type: 'Sistema séxtuple (A1V)', distLy: 51.0, pos: [-31.0 * LY_SCALE, 14.0 * LY_SCALE, -38.0 * LY_SCALE], color: '#dbeafe', size: 0.94, tempK: 10286, fact: 'Impresionante sistema de seis estrellas ligadas gravitacionalmente en Géminis.' },
    { id: 'aldebaran', name: 'Aldebarán', spectral: 'M_GIANT', type: 'Gigante roja (K5III)', distLy: 65.3, pos: [42.0 * LY_SCALE, -12.0 * LY_SCALE, 48.0 * LY_SCALE], color: '#fb923c', size: 1.28, tempK: 3910, fact: 'Ojo brillante de Tauro; unas 44 veces el diámetro solar.' },
    { id: 'regulus', name: 'Regulus', spectral: 'B', type: 'Estrella azul-blanca (B8IV)', distLy: 79.3, pos: [-48.0 * LY_SCALE, 28.0 * LY_SCALE, 56.0 * LY_SCALE], color: '#93c5fd', size: 1.05, tempK: 12460, fact: 'Rota casi a velocidad de ruptura (~16 h) formando un esferoide achatado.' },
    { id: 'achernar', name: 'Achernar', spectral: 'B', type: 'Estrella azul rápida (B6V)', distLy: 139, pos: [62.0 * LY_SCALE, -38.0 * LY_SCALE, -42.0 * LY_SCALE], color: '#60a5fa', size: 1.12, tempK: 15000, fact: 'La estrella más achatada conocida: su ecuador es 35% más ancho que sus polos.' },
    { id: 'spica', name: 'Spica', spectral: 'B', type: 'Binaria azul (B1III-IV)', distLy: 250, pos: [-66.0 * LY_SCALE, -22.0 * LY_SCALE, -54.0 * LY_SCALE], color: '#60a5fa', size: 1.2, tempK: 25300, fact: 'Dos gigantes azules tan próximas que se deforman en gotas por gravedad.' },
    { id: 'bellatrix', name: 'Bellatrix', spectral: 'B', type: 'Gigante azul (B2III)', distLy: 250, pos: [68.0 * LY_SCALE, 26.0 * LY_SCALE, 44.0 * LY_SCALE], color: '#93c5fd', size: 1.16, tempK: 22000, fact: 'Una de las estrellas azules calientes más luminosas del hombro de Orión.' },
    { id: 'canopus', name: 'Canopus', spectral: 'F', type: 'Supergigante blanca (A9II)', distLy: 310, pos: [-54.0 * LY_SCALE, -46.0 * LY_SCALE, 60.0 * LY_SCALE], color: '#fef9c3', size: 1.38, tempK: 7400, fact: 'Segunda estrella más brillante del cielo nocturno tras Sirio.' },
    { id: 'mira', name: 'Mira (Omicron Ceti)', spectral: 'M_GIANT', type: 'Gigante roja pulsante', distLy: 300, pos: [52.0 * LY_SCALE, 34.0 * LY_SCALE, -64.0 * LY_SCALE], color: '#ef4444', size: 1.45, tempK: 3000, fact: 'Estrella variable pulsante que deja una estela de polvo de 13 años luz.' },
    { id: 'betelgeuse', name: 'Betelgeuse', spectral: 'M_GIANT', type: 'Supergigante roja (M1-M2)', distLy: 548, pos: [74.0 * LY_SCALE, -14.0 * LY_SCALE, -62.0 * LY_SCALE], color: '#ef4444', size: 1.65, tempK: 3600, fact: 'Si reemplazara al Sol, engulliría las órbitas de Mercurio, Venus, Tierra y Marte.' },
    { id: 'antares', name: 'Antares', spectral: 'M_GIANT', type: 'Supergigante roja (M1.5Iab)', distLy: 550, pos: [-78.0 * LY_SCALE, 18.0 * LY_SCALE, -68.0 * LY_SCALE], color: '#dc2626', size: 1.62, tempK: 3660, fact: 'Corazón de Escorpio; rival roja de Marte en brillo y color.' },
    { id: 'rigel', name: 'Rigel', spectral: 'B', type: 'Supergigante azul (B8Ia)', distLy: 863, pos: [82.0 * LY_SCALE, 42.0 * LY_SCALE, -52.0 * LY_SCALE], color: '#60a5fa', size: 1.56, tempK: 12100, fact: 'Alrededor de 120,000 veces más luminosa que nuestro Sol.' },
    { id: 'mintaka', name: 'Mintaka (δ Orionis)', spectral: 'B', type: 'Cinturón de Orión · Múltiple', distLy: 1200, pos: [38.0 * LY_SCALE, -48.0 * LY_SCALE, -72.0 * LY_SCALE], color: '#93c5fd', size: 1.32, tempK: 29500, fact: 'Estrella occidental del Cinturón de Orión, casi exactamente en el ecuador celeste.' },
    { id: 'alnitak', name: 'Alnitak (ζ Orionis)', spectral: 'B', type: 'Cinturón de Orión · Triple', distLy: 1260, pos: [46.0 * LY_SCALE, -52.0 * LY_SCALE, -68.0 * LY_SCALE], color: '#60a5fa', size: 1.38, tempK: 29500, fact: 'Estrella oriental del Cinturón de Orión; ilumina la Nebulosa de la Flama y Cabeza de Caballo.' },
    { id: 'alnilam', name: 'Alnilam (ε Orionis)', spectral: 'B', type: 'Cinturón de Orión · B0Ia', distLy: 2000, pos: [42.0 * LY_SCALE, -50.0 * LY_SCALE, -70.0 * LY_SCALE], color: '#bae6fd', size: 1.52, tempK: 27500, fact: 'Supergigante azul central del Cinturón de Orión; ~500,000 veces más luminosa que el Sol.' },
    { id: 'deneb', name: 'Deneb', spectral: 'A', type: 'Supergigante blanca (A2Ia)', distLy: 2615, pos: [-84.0 * LY_SCALE, 52.0 * LY_SCALE, 58.0 * LY_SCALE], color: '#e0f2fe', size: 1.6, tempK: 8525, fact: 'Una de las estrellas más lejanas visibles a simple vista (~200,000 L☉).' },
  ];

  // 30 Galaxias icónicas del Campo Profundo (Hubble / JWST) — 8 morfologías
  const DEEP_FIELD_GALAXIES = [
    { id: 'df_mw', name: 'Vía Láctea', morph: 'spiral_barred', pos: [0, 0, 0], size: 5.8, distMly: 0, color: '#67e8f9', fact: 'Nuestra galaxia espiral barrada en el corazón del campo profundo local.' },
    { id: 'df_m31', name: 'Andrómeda (M31)', morph: 'spiral_gold', pos: [14, 5, -12], size: 7.4, distMly: 2.54, color: '#fde68a', fact: 'La galaxia espiral gigante más cercana a la Vía Láctea.' },
    { id: 'df_m33', name: 'Triángulo (M33)', morph: 'spiral_blue', pos: [20, 2, -6], size: 4.5, distMly: 2.73, color: '#60a5fa', fact: 'Tercera mayor integrante del Grupo Local, rica en estrellas azules jóvenes.' },
    { id: 'df_m51', name: 'Remolino (M51)', morph: 'spiral_blue', pos: [-18, 9, -15], size: 6.2, distMly: 23.5, color: '#c084fc', fact: 'Icónica espiral de gran diseño en interacción gravitacional con NGC 5195.' },
    { id: 'df_m101', name: 'Molinete (M101)', morph: 'spiral_cyan', pos: [-26, -7, 14], size: 6.6, distMly: 21, color: '#7dd3fc', fact: 'Espiral asimétrica casi de frente de ~170,000 años luz de diámetro.' },
    { id: 'df_m104', name: 'Sombrero (M104)', morph: 'edge_on', pos: [11, -12, 22], size: 6.6, distMly: 31, color: '#fcd34d', fact: 'Célebre por su grueso anillo de polvo oscuro y enorme bulbo luminoso.' },
    { id: 'df_m81', name: 'Galaxia de Bode (M81)', morph: 'spiral_gold', pos: [-14, 18, 12], size: 5.8, distMly: 12, color: '#fbbf24', fact: 'Espiral clásica con brazos bien definidos en la Osa Mayor.' },
    { id: 'df_m82', name: 'Cigarro (M82)', morph: 'edge_on', pos: [-17, 21, 14], size: 4.5, distMly: 12, color: '#fb7185', fact: 'Galaxia con estallido estelar intenso y supervientos rojos.' },
    { id: 'df_m64', name: 'Ojo Negro (M64)', morph: 'spiral_gold', pos: [28, 14, 10], size: 5.2, distMly: 17, color: '#fb923c', fact: 'Sus regiones internas y externas rotan en direcciones opuestas.' },
    { id: 'df_m63', name: 'Girasol (M63)', morph: 'spiral_blue', pos: [-32, 4, -22], size: 5.4, distMly: 29, color: '#93c5fd', fact: 'Espiral floculenta repleta de jóvenes cúmulos azules.' },
    { id: 'df_ngc1300', name: 'NGC 1300', morph: 'spiral_barred', pos: [34, -15, -24], size: 7.2, distMly: 61, color: '#fde047', fact: 'Ejemplo clásico de galaxia espiral barrada observada por Hubble.' },
    { id: 'df_antennae', name: 'Galaxias Antenas', morph: 'spiral_rose', pos: [4, 24, -28], size: 6.2, distMly: 45, color: '#f472b6', fact: 'Par de galaxias en plena fusión formando millones de nuevas estrellas.' },
    { id: 'df_cartwheel', name: 'Rueda de Carro', morph: 'ring', pos: [-38, -18, 8], size: 6.8, distMly: 500, color: '#38bdf8', fact: 'Espectacular galaxia anular modelada por una colisión frontal cósmica.' },
    { id: 'df_hoag', name: 'Objeto de Hoag', morph: 'ring', pos: [40, 22, 18], size: 5.6, distMly: 600, color: '#bae6fd', fact: 'Galaxia anular casi perfectamente simétrica descubierta en 1950.' },
    { id: 'df_cena', name: 'Centaurus A', morph: 'edge_on', pos: [-8, -22, -16], size: 6.3, distMly: 13.7, color: '#fb7185', fact: 'Radiogalaxia activa con chorros de plasma originados en su agujero negro.' },
    { id: 'df_m87', name: 'Virgo A (M87)', morph: 'elliptical', pos: [24, -4, 34], size: 8.4, distMly: 53.5, color: '#fed7aa', fact: 'Elíptica gigante cuyo agujero negro (6.5B M☉) fue fotografiado por el EHT.' },
    { id: 'df_ic1101', name: 'IC 1101', morph: 'elliptical', pos: [-46, 12, -32], size: 10.0, distMly: 1045, color: '#fde68a', fact: 'Una de las galaxias elípticas más gigantescas conocidas (~4M AL).' },
    { id: 'df_ngc4565', name: 'Galaxia Aguja (NGC 4565)', morph: 'edge_on', pos: [18, 28, 26], size: 6.8, distMly: 40, color: '#f5d08a', fact: 'Espiral vista exactamente de canto con una nítida banda de polvo.' },
    { id: 'df_gnz11', name: 'GN-z11', morph: 'elliptical', pos: [-28, -32, 42], size: 4.1, distMly: 13400, color: '#ef4444', fact: 'Galaxia primordial ultra-distante observada apenas 400M años tras el Big Bang.' },
    { id: 'df_jades', name: 'JADES-GS-z14-0', morph: 'elliptical', pos: [52, -26, -42], size: 3.9, distMly: 13500, color: '#dc2626', fact: 'Una de las galaxias más antiguas y lejanas confirmadas por el JWST.' },
    { id: 'df_ngc253', name: 'Galaxia del Escultor (NGC 253)', morph: 'edge_on', pos: [-22, -14, -34], size: 6.4, distMly: 11.4, color: '#fb923c', fact: 'Galaxia de estallido estelar polvorienta y una de las espirales más brillantes del sur.' },
    { id: 'df_m83', name: 'Molinillo del Sur (M83)', morph: 'spiral_barred', pos: [36, 8, 26], size: 6.1, distMly: 15, color: '#f472b6', fact: 'Espiral barrada célebre por sus intensas regiones rosas H-II y múltiples supernovas.' },
    { id: 'df_ngc6946', name: 'Fuegos Artificiales (NGC 6946)', morph: 'spiral_rose', pos: [-40, 26, -8], size: 5.9, distMly: 25.2, color: '#fb7185', fact: 'Bautizada así por registrar diez supernovas observadas en apenas un siglo.' },
    { id: 'df_m74', name: 'Galaxia Fantasma (M74)', morph: 'spiral_blue', pos: [8, -28, 38], size: 6.0, distMly: 32, color: '#60a5fa', fact: 'Espiral de gran diseño vista de frente, capturada en gran detalle por JWST.' },
    { id: 'df_m106', name: 'Messier 106 (NGC 4258)', morph: 'spiral_cyan', pos: [-12, 34, 24], size: 6.2, distMly: 23.7, color: '#38bdf8', fact: 'Posee dos brazos anómalos de gas caliente impulsados por su agujero negro central.' },
    { id: 'df_ngc4414', name: 'NGC 4414', morph: 'spiral_gold', pos: [44, -22, 6], size: 5.4, distMly: 62, color: '#fde047', fact: 'Espiral floculenta rica en estrellas jóvenes azules en sus brazos externos.' },
    { id: 'df_ngc5866', name: 'Galaxia del Huso (NGC 5866)', morph: 'edge_on', pos: [-54, -8, 24], size: 5.8, distMly: 44, color: '#fcd34d', fact: 'Galaxia lenticular vista casi de canto con un finísimo disco oscuro de polvo.' },
    { id: 'df_mice', name: 'Galaxias Los Ratones (NGC 4676)', morph: 'spiral_rose', pos: [26, 36, -34], size: 5.9, distMly: 290, color: '#e879f9', fact: 'Dos espirales en plena colisión formando largas colas de marea estelares.' },
    { id: 'df_stephan', name: 'Quinteto de Stephan (NGC 7318)', morph: 'spiral_gold', pos: [-34, -36, -26], size: 6.5, distMly: 290, color: '#fbbf24', fact: 'Famoso grupo compacto de galaxias en interacción observado por Hubble y JWST.' },
    { id: 'df_macs', name: 'MACS0647-JD', morph: 'elliptical', pos: [58, 30, -48], size: 3.7, distMly: 13300, color: '#f87171', fact: 'Galaxia primordial captada mediante lente gravitacional a z ≈ 10.6.' },
  ];

  // 24 estructuras reales de Laniakea
  const LOCAL_GALAXIES = [
    { id: 'mw', name: 'Vía Láctea (Grupo Local)', type: 'Borde del lóbulo de Virgo', distMly: 0, pos: [-15.5, 2.4, 11.2], color: '#67e8f9', size: 1.7, spiral: true, fact: 'Nuestro Grupo Local reside en la periferia de la cuenca gravitacional de Laniakea.' },
    { id: 'lmc', name: 'Gran Nube de Magallanes', type: 'Galaxia satélite', distMly: 0.16, pos: [-16.6, 1.3, 12.1], color: '#bae6fd', size: 0.85, fact: 'Mayor galaxia satélite de la Vía Láctea, rica en formación estelar.' },
    { id: 'smc', name: 'Pequeña Nube de Magallanes', type: 'Galaxia satélite', distMly: 0.2, pos: [-17.1, 0.8, 10.6], color: '#93c5fd', size: 0.65, fact: 'Galaxia enana irregular ligada gravitacionalmente a nuestra galaxia.' },
    { id: 'andromeda', name: 'Andrómeda (M31)', type: 'Espiral gigante (Grupo Local)', distMly: 2.54, pos: [-13.2, 3.6, 8.9], color: '#fde68a', size: 2.0, spiral: true, fact: 'Mayor galaxia del Grupo Local; se dirige hacia la Vía Láctea a 110 km/s.' },
    { id: 'triangulum', name: 'Triángulo (M33)', type: 'Espiral (Grupo Local)', distMly: 2.73, pos: [-12.0, 2.0, 10.6], color: '#93c5fd', size: 1.15, spiral: true, fact: 'Tercera galaxia más grande de nuestro vecindario galáctico inmediato.' },
    { id: 'centaurus_a', name: 'Centaurus A (NGC 5128)', type: 'Radiogalaxia activa', distMly: 13.7, pos: [-10.2, -1.2, 12.6], color: '#fb7185', size: 1.45, fact: 'Galaxia elíptica con banda de polvo oscura y potentes chorros relativistas.' },
    { id: 'm101', name: 'Galaxia del Molinete (M101)', type: 'Espiral gigante', distMly: 21, pos: [-18.4, 5.2, 6.4], color: '#7dd3fc', size: 1.35, spiral: true, fact: 'Espiral de brazos abiertos que abarca casi 170,000 años luz.' },
    { id: 'm51', name: 'Galaxia del Remolino (M51)', type: 'Espiral interactuante', distMly: 23.5, pos: [-19.6, 4.1, 9.2], color: '#c084fc', size: 1.25, spiral: true, fact: 'Famosa pareja galáctica en interacción gravitacional en Canes Venatici.' },
    { id: 'sombrero', name: 'Galaxia del Sombrero (M104)', type: 'Espiral lenticular', distMly: 31, pos: [-11.8, -1.8, 7.6], color: '#fcd34d', size: 1.4, spiral: true, fact: 'Célebre por su enorme bulbo brillante y su prominente anillo de polvo oscuro.' },
    { id: 'virgo', name: 'Cúmulo de Virgo (M87)', type: 'Núcleo local (>1,300 galaxias)', distMly: 54, pos: [-7.2, 4.8, 3.2], color: '#f472b6', size: 3.1, fact: 'Nudo gravitacional que domina nuestro lóbulo; liderado por la elíptica M87.' },
    { id: 'fornax', name: 'Cúmulo de Fornax', type: 'Lóbulo sur cercano', distMly: 62, pos: [-17.5, -5.8, -2.5], color: '#a78bfa', size: 2.2, fact: 'Segundo cúmulo más rico dentro de los 100 millones de años luz.' },
    { id: 'antlia', name: 'Cúmulo de Antlia', type: 'Cúmulo de Hidra-Centauro', distMly: 132, pos: [-1.8, -3.5, 4.8], color: '#e879f9', size: 2.0, fact: 'Tercer cúmulo más cercano a nuestro Grupo Local tras Virgo y Fornax.' },
    { id: 'hydra_cluster', name: 'Cúmulo de Hidra (Abell 1060)', type: 'Cúmulo principal', distMly: 158, pos: [1.5, 2.8, -5.4], color: '#fbbf24', size: 2.4, fact: 'Cúmulo esférico rico que junto a Centauro forma el puente hacia Norma.' },
    { id: 'hydra_centaurus', name: 'Hidra-Centauro', type: 'Puente principal de Laniakea', distMly: 160, pos: [4.2, 1.4, -1.5], color: '#fbbf24', size: 3.4, fact: 'Eje vertebral de supercúmulos que alimenta al Gran Atractor.' },
    { id: 'centaurus_wall', name: 'Muro de Centauro', type: 'Mega-filamento', distMly: 190, pos: [9.2, 4.2, 4.6], color: '#fb923c', size: 2.5, fact: 'Autopista cósmica de galaxias que canaliza materia hacia Norma.' },
    { id: 'norma_cluster', name: 'Cúmulo de Norma (Abell 3627)', type: 'Corazón del Gran Atractor', distMly: 221, pos: [13.2, -0.4, -1.2], color: '#f97316', size: 2.8, fact: 'Cúmulo masivo parcialmente oculto tras el plano de la Vía Láctea.' },
    { id: 'great_attractor', name: 'Gran Atractor (Norma)', type: 'Centro dinámico de Laniakea', distMly: 250, pos: [14.5, -1.2, -3.5], color: '#fb923c', size: 4.1, fact: 'Cuenca central hacia donde fluyen ~100,000 galaxias dentro de Laniakea.' },
    { id: 'pavo_indus', name: 'Pavo-Indus', type: 'Lóbulo austral de Laniakea', distMly: 200, pos: [11.8, -8.5, 11.4], color: '#38bdf8', size: 2.8, fact: 'Una de las tres grandes ramas que integran la red de Laniakea.' },
    { id: 'southern', name: 'Supercúmulo Austral', type: 'Filamento de Laniakea', distMly: 185, pos: [-3.5, -9.2, -13.6], color: '#c084fc', size: 2.4, fact: 'Cadena de galaxias que fluye desde el hemisferio galáctico sur.' },
    { id: 'vela', name: 'Supercúmulo de Vela', type: 'Megaestructura tras el plano galáctico', distMly: 800, pos: [22.0, -10.5, -18.0], color: '#f43f5e', size: 3.5, fact: 'Supercúmulo inmenso descubierto en 2016 que también atrae a nuestra galaxia.' },
    { id: 'leo_cluster', name: 'Cúmulo de Leo (Abell 1367)', type: 'Muro CfA2', distMly: 330, pos: [-2.5, 13.8, 6.2], color: '#fde047', size: 2.4, fact: 'Cúmulo joven y activo vinculado gravitacionalmente con el Cúmulo de Coma.' },
    { id: 'shapley', name: 'Concentración de Shapley', type: 'Supercúmulo vecino (más allá)', distMly: 650, pos: [30.5, 6.2, -12.5], color: '#fb7185', size: 4.4, fact: 'Más masivo que el Gran Atractor; influye en el movimiento de toda Laniakea.' },
    { id: 'perseus_pisces', name: 'Perseo-Piscis', type: 'Cuenca vecina opuesta', distMly: 240, pos: [-26.5, 7.5, -16.8], color: '#34d399', size: 3.3, fact: 'Muro gigante separado de Laniakea por un gran vacío cósmico.' },
    { id: 'coma', name: 'Cúmulo de Coma', type: 'Gran Muralla CfA2', distMly: 321, pos: [-6.8, 16.2, -8.5], color: '#fde047', size: 3.1, fact: 'Más de 1,000 galaxias densamente unidas; clave en el descubrimiento de la materia oscura.' },
  ];

  // 10 macroestructuras famosas de la Red Cósmica
  const COSMIC_WEB_NODES = [
    { id: 'cw_laniakea', name: 'Laniakea (Aquí estamos)', sub: 'Cuenca local · ~520M AL', pos: [0, 0, 0], color: '#67e8f9', fact: 'Nuestra ubicación dentro de la telaraña de filamentos de materia oscura.', show: true },
    { id: 'cw_hercules', name: 'Gran Muralla Hércules-Corona', sub: 'Mayor estructura conocida · ~10B AL', pos: [22, 11, -14], color: '#fde047', fact: 'Colosal concentración de materia detectada por estallidos de rayos gamma.', show: true },
    { id: 'cw_sloan', name: 'Gran Muralla Sloan', sub: 'Filamento · ~1,370M AL', pos: [-16, -9, -18], color: '#f472b6', fact: 'Pared continua de galaxias más de tres veces más larga que la Gran Muralla CfA2.', show: true },
    { id: 'cw_pisces', name: 'Filamento Piscis-Cetus', sub: 'Complejo de supercúmulos · ~1B AL', pos: [-24, 14, 12], color: '#38bdf8', fact: 'Uno de los mayores complejos de supercúmulos conocidos del universo local.', show: true },
    { id: 'cw_arc', name: 'El Arco Gigante', sub: 'Arco galáctico · ~3.3B AL', pos: [-10, 22, -20], color: '#c084fc', fact: 'Estructura en media luna que abarca 1/15 del radio del universo observable.', show: true },
    { id: 'cw_southpole', name: 'Muro del Polo Sur', sub: 'Mega-muro · ~1,370M AL', pos: [14, -20, 16], color: '#fb923c', fact: 'Gigantesco arco de galaxias detrás de la zona de evitación galáctica.', show: false },
    { id: 'cw_bootes', name: 'Vacío de Bootes', sub: 'Supervacío · ~330M AL', pos: [8, 16, 18], color: '#60a5fa', fact: 'Región casi vacía donde apenas se han encontrado ~60 galaxias.', show: true },
    { id: 'cw_eridanus', name: 'Supervacío de Erídano', sub: 'Punto frío cósmico · ~1.8B AL', pos: [-22, -16, 20], color: '#34d399', fact: 'Enorme vacío correlacionado con la anomalía fría del fondo cósmico.', show: false },
    { id: 'cw_horologium', name: 'Supercúmulo de Horologium', sub: 'Nodo denso · ~550M AL', pos: [28, -4, -6], color: '#fbbf24', fact: 'Más de 5,000 grupos de galaxias (~10^17 masas solares).', show: false },
    { id: 'cw_corbor', name: 'Supercúmulo Corona Boreal', sub: 'Nodo masivo · ~950M AL', pos: [-6, 8, -28], color: '#fb7185', fact: 'Uno de los supercúmulos más densos y prominentes del cielo boreal.', show: false },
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
    if (m >= METERS_PER_AU * 5) return (m / METERS_PER_AU).toFixed(1) + ' UA';
    if (m >= 1e9) return (m / 1e6).toFixed(1) + 'M km';
    if (m >= 1e3) return Math.round(m / 1e3).toLocaleString('es-MX') + ' km';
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

  function compareObjects(idA, idB) {
    const a = COMPARE_MAP[idA] || COMPARE_OBJECTS[3];
    const b = COMPARE_MAP[idB] || COMPARE_OBJECTS[7];
    const ratio = b.diameterM / a.diameterM;
    const larger = b.diameterM >= a.diameterM ? b : a;
    const smaller = b.diameterM >= a.diameterM ? a : b;
    const bigOverSmall = larger.diameterM / smaller.diameterM;
    const volumeRatio = Math.pow(bigOverSmall, 3);
    const orders = Math.abs(Math.log10(b.diameterM) - Math.log10(a.diameterM));
    return {
      a, b, ratio, larger, smaller, bigOverSmall,
      bigOverSmallLabel: formatRatio(bigOverSmall),
      volumeRatioLabel: formatRatio(volumeRatio),
      ordersOfMagnitude: orders,
      lightTravelA: formatLightTime(a.diameterM / 299792458),
      lightTravelB: formatLightTime(b.diameterM / 299792458),
      lightTravelSmall: formatLightTime(smaller.diameterM / 299792458),
      lightTravelLarge: formatLightTime(larger.diameterM / 299792458),
    };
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
      scale: s, nearestIdx, nearest, logMeters: logM, diameterMeters: diameterM,
      sciLabel: `${mant.toFixed(1)}×10^${exp} m`,
      humanLabel: formatMeters(diameterM),
      lightTimeLabel: formatLightTime(diameterM / 299792458),
      metersLabel: `10^${logM.toFixed(2)} m`,
    };
  }

  return {
    SCALES,
    IDEAL_CAMERA_BY_SCALE,
    TOUR_STOPS,
    SOLAR_PLANETS,
    DWARF_PLANETS,
    LY_SCALE,
    NEARBY_STARS,
    DEEP_FIELD_GALAXIES,
    LOCAL_GALAXIES,
    COSMIC_WEB_NODES,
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
