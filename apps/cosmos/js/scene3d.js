/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · MOTOR 3D THREE.JS (window.COSMOS_SCENE3D)
 * - 7 capas logarítmicas continuas:
 *   0: Tierra y Luna   1: Sistema Solar     2: Vecindario Estelar
 *   3: Vía Láctea      4: Grupo Local / Laniakea
 *   5: Universo Observable (Red Cósmica + CMB)   6: Multiverso (Burbujas)
 * - Texturas procedurales fbm3 sin costuras + partículas y filamentos 3D
 * =========================================================================
 */
window.COSMOS_SCENE3D = (function () {
  'use strict';

  const LAYER_COUNT = 7;

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let bgStars = null;
  const layers = [];
  const layerData = [];
  const landmarks = [];

  // Estado orbital de cámara
  let yaw = 0.62;
  let pitch = 0.42;
  let distance = 34;
  let targetYaw = 0.62;
  let targetPitch = 0.42;
  let targetDistance = 34;
  let panX = 0;
  let panY = 0;
  let targetPanX = 0;
  let targetPanY = 0;

  let simTime = 0;
  let lastLogScale = 0;
  let showGuides = true;

  const texCache = {};

  function hash3(x, y, z) {
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
    return h - Math.floor(h);
  }

  function noise3(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);

    const n000 = hash3(ix, iy, iz);
    const n100 = hash3(ix + 1, iy, iz);
    const n010 = hash3(ix, iy + 1, iz);
    const n110 = hash3(ix + 1, iy + 1, iz);
    const n001 = hash3(ix, iy, iz + 1);
    const n101 = hash3(ix + 1, iy, iz + 1);
    const n011 = hash3(ix, iy + 1, iz + 1);
    const n111 = hash3(ix + 1, iy + 1, iz + 1);

    const nx00 = n000 + (n100 - n000) * ux;
    const nx10 = n010 + (n110 - n010) * ux;
    const nx01 = n001 + (n101 - n001) * ux;
    const nx11 = n011 + (n111 - n011) * ux;
    const nxy0 = nx00 + (nx10 - nx00) * uy;
    const nxy1 = nx01 + (nx11 - nx01) * uy;
    return nxy0 + (nxy1 - nxy0) * uz;
  }

  function fbm3(x, y, z, octaves) {
    let val = 0;
    let amp = 0.5;
    let freq = 1.0;
    const oct = octaves || 4;
    for (let i = 0; i < oct; i += 1) {
      val += amp * noise3(x * freq, y * freq, z * freq);
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  }

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function makeGlowTexture(innerColor, midColor, outerAlpha) {
    const key = `glow_${innerColor}_${midColor}_${outerAlpha || 0}`;
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.28, midColor);
    grad.addColorStop(1, `rgba(0,0,0,${outerAlpha || 0})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  function makeSoftDotTexture() {
    if (texCache.softDot) return texCache.softDot;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 1, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.72)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    texCache.softDot = tex;
    return tex;
  }

  function makePlanetTexture(kind) {
    const key = `planet_${kind}`;
    if (texCache[key]) return texCache[key];
    const w = 256;
    const h = 128;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    const d = img.data;

    for (let y = 0; y < h; y += 1) {
      const v = y / h;
      const lat = (v - 0.5) * Math.PI;
      const cosLat = Math.cos(lat);
      const sinLat = Math.sin(lat);
      for (let x = 0; x < w; x += 1) {
        const u = x / w;
        const lon = u * Math.PI * 2;
        const nx = cosLat * Math.cos(lon);
        const ny = sinLat;
        const nz = cosLat * Math.sin(lon);
        const idx = (y * w + x) * 4;

        let r = 180; let gr = 180; let b = 180; let a = 255;

        if (kind === 'earth') {
          const n = fbm3(nx * 2.4 + 1.3, ny * 2.4 + 0.7, nz * 2.4 + 2.1, 5);
          const polar = Math.abs(ny);
          if (polar > 0.84 + (n - 0.5) * 0.14) {
            r = 236; gr = 244; b = 252;
          } else if (n < 0.51) {
            const depth = n / 0.51;
            r = 12 + depth * 28;
            gr = 52 + depth * 92;
            b = 125 + depth * 105;
          } else {
            const elev = (n - 0.51) / 0.49;
            if (elev < 0.35) { r = 42 + elev * 75; gr = 128 + elev * 85; b = 60 + elev * 20; }
            else if (elev < 0.68) { r = 115 + elev * 95; gr = 135 + elev * 50; b = 75 + elev * 35; }
            else { r = 195 + elev * 55; gr = 190 + elev * 52; b = 185 + elev * 55; }
          }
        } else if (kind === 'earth_clouds') {
          const n = fbm3(nx * 3.1 + 4.2, ny * 2.6 - 1.1, nz * 3.1 + 0.5, 4);
          const alpha = Math.max(0, Math.min(1, (n - 0.53) * 3.2));
          r = 245; gr = 250; b = 255; a = Math.round(alpha * 225);
        } else if (kind === 'moon') {
          const n = fbm3(nx * 3.5 + 0.4, ny * 3.5, nz * 3.5 + 1.8, 4);
          const cr = fbm3(nx * 9.0, ny * 9.0, nz * 9.0, 2);
          const shade = 120 + n * 75 + (cr < 0.38 ? -28 : 0);
          r = shade; gr = shade + 2; b = shade + 6;
        } else if (kind === 'sun') {
          const n = fbm3(nx * 4.5 + 0.2, ny * 4.5 + 0.5, nz * 4.5, 4);
          const t = Math.max(0, Math.min(1, n * 1.25));
          r = 255;
          gr = 120 + t * 130;
          b = 20 + Math.pow(t, 2.2) * 185;
        } else if (kind === 'jupiter') {
          const turb = (fbm3(nx * 3.2, ny * 8.0, nz * 3.2, 4) - 0.5) * 0.24;
          const band = Math.sin((ny + turb) * 20) * 0.5 + 0.5;
          r = 165 + band * 70;
          gr = 118 + band * 78;
          b = 82 + band * 62;
        } else if (kind === 'saturn') {
          const turb = (fbm3(nx * 2.4, ny * 6.0, nz * 2.4, 3) - 0.5) * 0.12;
          const band = Math.sin((ny + turb) * 16) * 0.5 + 0.5;
          r = 198 + band * 46;
          gr = 176 + band * 42;
          b = 126 + band * 46;
        }

        d[idx] = Math.max(0, Math.min(255, Math.round(r)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(gr)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        d[idx + 3] = a;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  function makeSaturnRingTexture() {
    if (texCache.saturnRing) return texCache.saturnRing;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 16;
    const g = c.getContext('2d');
    for (let x = 0; x < 256; x += 1) {
      const t = x / 256;
      let alpha = 0;
      if (t > 0.08 && t < 0.96) {
        alpha = 0.72 * Math.sin((t - 0.08) / 0.88 * Math.PI);
        if (t > 0.58 && t < 0.66) alpha *= 0.16; // División de Cassini
        alpha *= 0.75 + 0.25 * Math.sin(t * 70);
      }
      g.fillStyle = `rgba(232,208,158,${alpha.toFixed(3)})`;
      g.fillRect(x, 0, 1, 16);
    }
    const tex = new THREE.CanvasTexture(c);
    texCache.saturnRing = tex;
    return tex;
  }

  function makeOrbitRing(radius, color, opacity, segments) {
    const seg = segments || 128;
    const pts = [];
    for (let i = 0; i <= seg; i += 1) {
      const a = (i / seg) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    mat.userData.baseOpacity = opacity;
    mat.userData.isGuide = true;
    return new THREE.Line(geo, mat);
  }

  function registerMaterialFade(obj, isGuide) {
    obj.traverse((child) => {
      if (!child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (typeof m.userData.baseOpacity !== 'number') {
          m.userData.baseOpacity = m.opacity !== undefined ? m.opacity : 1;
        }
        if (isGuide) m.userData.isGuide = true;
        m.transparent = true;
      });
    });
  }

  function buildBackgroundStars() {
    const count = 2800;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(4242);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#ddd6fe'),
      new THREE.Color('#fed7aa'),
    ];
    for (let i = 0; i < count; i += 1) {
      const r = 180 + rand() * 340;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[Math.floor(rand() * palette.length)];
      const bright = 0.45 + rand() * 0.55;
      col[i * 3] = c.r * bright;
      col[i * 3 + 1] = c.g * bright;
      col[i * 3 + 2] = c.b * bright;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.35,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    bgStars = new THREE.Points(geo, mat);
    scene.add(bgStars);
  }

  // Capa 0: Tierra y Luna
  function buildLayerEarthMoon() {
    const group = new THREE.Group();

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 48, 32),
      new THREE.MeshStandardMaterial({
        map: makePlanetTexture('earth'),
        roughness: 0.68,
        metalness: 0.08,
        emissive: new THREE.Color('#0c2d52'),
        emissiveIntensity: 0.35,
      })
    );
    group.add(earth);

    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(3.92, 40, 28),
      new THREE.MeshStandardMaterial({
        map: makePlanetTexture('earth_clouds'),
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    clouds.material.userData.baseOpacity = 0.88;
    group.add(clouds);

    const atmo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture('rgba(56,189,248,0.0)', 'rgba(56,189,248,0.42)', 0),
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    atmo.scale.set(11.6, 11.6, 1);
    atmo.material.userData.baseOpacity = 0.85;
    group.add(atmo);

    const moonOrbitR = 13.5;
    const moonOrbit = makeOrbitRing(moonOrbitR, 0x38bdf8, 0.38);
    group.add(moonOrbit);

    const moonPivot = new THREE.Group();
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 32, 24),
      new THREE.MeshStandardMaterial({
        map: makePlanetTexture('moon'),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    moon.position.set(moonOrbitR, 0.35, 0);
    moonPivot.add(moon);
    group.add(moonPivot);

    // Anillo orbital LEO / geostacionario ilustrativo
    const leoRing = makeOrbitRing(6.2, 0x67e8f9, 0.22);
    leoRing.rotation.x = 0.25;
    group.add(leoRing);

    landmarks.push(
      { layer: 0, id: 'lm_earth', name: 'Tierra', subtitle: '12,742 km · Planeta rocoso', fact: 'Su campo magnético y atmósfera nos protegen de la radiación solar.', color: '#38bdf8', getObject: () => earth },
      { layer: 0, id: 'lm_moon', name: 'Luna', subtitle: '3,475 km · 384,400 km de distancia', fact: 'Se aleja de la Tierra unos 3.8 cm cada año debido a las fuerzas de marea.', color: '#cbd5e1', getObject: () => moon }
    );

    registerMaterialFade(group);
    return { group, data: { earth, clouds, moonPivot, moon } };
  }

  // Capa 1: Sistema Solar
  function buildLayerSolarSystem() {
    const group = new THREE.Group();

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 40, 28),
      new THREE.MeshBasicMaterial({ map: makePlanetTexture('sun') })
    );
    group.add(sun);

    const corona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture('rgba(255,246,196,0.95)', 'rgba(251,146,60,0.45)', 0),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    corona.scale.set(11.5, 11.5, 1);
    corona.material.userData.baseOpacity = 0.92;
    group.add(corona);

    const planetDefs = [
      { id: 'mercury', name: 'Mercurio', r: 4.5, size: 0.28, color: '#94a3b8', speed: 1.55, angle: 0.4, fact: 'Un año en Mercurio dura apenas 88 días terrestres.' },
      { id: 'venus', name: 'Venus', r: 6.2, size: 0.44, color: '#f5d08a', speed: 1.15, angle: 1.7, fact: 'Su atmósfera densa de CO₂ lo convierte en el planeta más caliente (465 °C).' },
      { id: 'earth_s', name: 'Tierra', r: 8.2, size: 0.48, color: '#38bdf8', speed: 0.92, angle: 2.8, tex: 'earth', fact: 'Tercer planeta desde el Sol, a 1 Unidad Astronómica (149.6M km).' },
      { id: 'mars', name: 'Marte', r: 10.2, size: 0.36, color: '#ea580c', speed: 0.72, angle: 4.2, fact: 'Alberga Valles Marineris, un cañón de más de 4,000 km de largo.' },
      { id: 'jupiter', name: 'Júpiter', r: 14.5, size: 1.18, color: '#f59e0b', speed: 0.42, angle: 0.9, tex: 'jupiter', fact: 'Su Gran Mancha Roja es una tormenta más grande que toda la Tierra.' },
      { id: 'saturn', name: 'Saturno', r: 19.2, size: 0.98, color: '#fde68a', speed: 0.30, angle: 3.4, tex: 'saturn', rings: true, fact: 'Sus anillos principales tienen apenas unos decenas de metros de grosor.' },
      { id: 'uranus', name: 'Urano', r: 23.6, size: 0.68, color: '#67e8f9', speed: 0.21, angle: 5.1, fact: 'Rota completamente inclinado de lado (97.8° sobre su eje).' },
      { id: 'neptune', name: 'Neptuno', r: 27.6, size: 0.65, color: '#3b82f6', speed: 0.16, angle: 2.0, fact: 'Fue descubierto por cálculo matemático antes de verse con telescopio.' },
    ];

    const planets = [];
    planetDefs.forEach((pd) => {
      const orbit = makeOrbitRing(pd.r, 0x94a3b8, 0.22);
      group.add(orbit);

      const mat = pd.tex
        ? new THREE.MeshStandardMaterial({ map: makePlanetTexture(pd.tex), roughness: 0.68, emissive: new THREE.Color(pd.color), emissiveIntensity: 0.18 })
        : new THREE.MeshStandardMaterial({ color: pd.color, roughness: 0.65, emissive: new THREE.Color(pd.color), emissiveIntensity: 0.25 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(pd.size, 24, 18), mat);
      mesh.position.set(Math.cos(pd.angle) * pd.r, 0, Math.sin(pd.angle) * pd.r);
      group.add(mesh);

      if (pd.rings) {
        const ringGeo = new THREE.RingGeometry(pd.size * 1.38, pd.size * 2.45, 64);
        const ringMat = new THREE.MeshBasicMaterial({
          map: makeSaturnRingTexture(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        ringMat.userData.baseOpacity = 0.9;
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2.3;
        mesh.add(ring);
      }

      planets.push({ def: pd, mesh });
      landmarks.push({
        layer: 1,
        id: 'lm_' + pd.id,
        name: pd.name,
        subtitle: `Órbita ${pd.r.toFixed(1)} u · Sistema Solar`,
        fact: pd.fact,
        color: pd.color,
        getObject: () => mesh,
      });
    });

    // Cinturón de asteroides
    const astCount = 420;
    const astPos = new Float32Array(astCount * 3);
    const rand = seededRandom(101);
    for (let i = 0; i < astCount; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 11.4 + rand() * 1.65;
      astPos[i * 3] = Math.cos(a) * r;
      astPos[i * 3 + 1] = (rand() - 0.5) * 0.6;
      astPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const astGeo = new THREE.BufferGeometry();
    astGeo.setAttribute('position', new THREE.BufferAttribute(astPos, 3));
    const astMat = new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.24, transparent: true, opacity: 0.68, depthWrite: false });
    const belt = new THREE.Points(astGeo, astMat);
    group.add(belt);

    landmarks.push({
      layer: 1,
      id: 'lm_sun',
      name: 'Sol',
      subtitle: '1.39M km · Estrella G2V',
      fact: 'Convierte 600 millones de toneladas de hidrógeno en helio cada segundo.',
      color: '#fde047',
      getObject: () => sun,
    });

    registerMaterialFade(group);
    return { group, data: { sun, planets, belt } };
  }

  // Capa 2: Vecindario Estelar
  function buildLayerInterstellar() {
    const group = new THREE.Group();
    const stars = window.COSMOS_SCALES ? window.COSMOS_SCALES.NEARBY_STARS : [];

    // Anillos concéntricos de referencia (10, 25, 50 AL)
    [6.5, 14.5, 24].forEach((rad) => {
      const ring = makeOrbitRing(rad, 0x38bdf8, 0.24);
      group.add(ring);
    });

    // Rayos sutiles desde el Sol a cada estrella vecina
    const rayPts = [];
    const starMeshes = [];

    stars.forEach((st) => {
      const p = new THREE.Vector3(st.pos[0], st.pos[1], st.pos[2]);
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeGlowTexture('#ffffff', st.color, 0),
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      spr.position.copy(p);
      const sc = st.size * 2.6;
      spr.scale.set(sc, sc, 1);
      spr.material.userData.baseOpacity = 0.95;
      group.add(spr);

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(st.size * 0.28, 16, 12),
        new THREE.MeshBasicMaterial({ color: st.color })
      );
      core.position.copy(p);
      group.add(core);
      starMeshes.push(core);

      if (st.distLy > 0) {
        rayPts.push(new THREE.Vector3(0, 0, 0), p);
      }

      landmarks.push({
        layer: 2,
        id: 'lm_st_' + st.id,
        name: st.name,
        subtitle: st.distLy === 0 ? 'Centro local · 0 AL' : `${st.distLy} AL · ${st.type}`,
        fact: st.fact,
        color: st.color,
        getObject: () => core,
      });
    });

    const rayGeo = new THREE.BufferGeometry().setFromPoints(rayPts);
    const rayMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.22 });
    rayMat.userData.baseOpacity = 0.22;
    rayMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(rayGeo, rayMat));

    // Polvo interestelar suave
    const dustCount = 900;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const rand = seededRandom(202);
    const cols = [new THREE.Color('#67e8f9'), new THREE.Color('#e0f2fe'), new THREE.Color('#fde68a'), new THREE.Color('#c4b5fd')];
    for (let i = 0; i < dustCount; i += 1) {
      const r = 2 + Math.pow(rand(), 0.7) * 28;
      const a = rand() * Math.PI * 2;
      const h = (rand() - 0.5) * 16;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = h;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
      const c = cols[Math.floor(rand() * cols.length)];
      dustCol[i * 3] = c.r;
      dustCol[i * 3 + 1] = c.g;
      dustCol[i * 3 + 2] = c.b;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.42,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Points(dustGeo, dustMat));

    registerMaterialFade(group);
    return { group, data: { starMeshes } };
  }

  // Capa 3: Vía Láctea (8,000 partículas espiral barrada de 4 brazos)
  function buildLayerMilkyWay() {
    const group = new THREE.Group();
    const count = 8000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(303);

    const cCore = new THREE.Color('#fef08a');
    const cArmIn = new THREE.Color('#f472b6');
    const cArmMid = new THREE.Color('#38bdf8');
    const cArmOut = new THREE.Color('#6366f1');

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const isBar = i < count * 0.16;
      if (isBar) {
        const t = (rand() - 0.5) * 9.5;
        const w = (rand() - 0.5) * 2.8;
        const y = (rand() - 0.5) * 1.4;
        const ang = 0.45;
        pos[i3] = t * Math.cos(ang) - w * Math.sin(ang);
        pos[i3 + 1] = y;
        pos[i3 + 2] = t * Math.sin(ang) + w * Math.cos(ang);
        const shade = 0.72 + rand() * 0.28;
        col[i3] = cCore.r * shade;
        col[i3 + 1] = cCore.g * shade;
        col[i3 + 2] = cCore.b * shade;
      } else {
        const arm = i % 4;
        const r = Math.pow(rand(), 0.72) * 24 + 1.2;
        const spin = r * 0.27;
        const branch = (arm / 4) * Math.PI * 2;
        const spread = (rand() - 0.5) * (0.65 + r * 0.085);
        const angle = branch + spin + spread * 0.45;
        const y = (rand() - 0.5) * (2.6 * Math.exp(-r / 15) + 0.4);
        pos[i3] = Math.cos(angle) * r;
        pos[i3 + 1] = y;
        pos[i3 + 2] = Math.sin(angle) * r;

        const frac = r / 25;
        const mixCol = new THREE.Color();
        if (frac < 0.35) mixCol.copy(cCore).lerp(cArmIn, frac / 0.35);
        else if (frac < 0.72) mixCol.copy(cArmIn).lerp(cArmMid, (frac - 0.35) / 0.37);
        else mixCol.copy(cArmMid).lerp(cArmOut, (frac - 0.72) / 0.28);
        const b = 0.58 + rand() * 0.42;
        col[i3] = mixCol.r * b;
        col[i3 + 1] = mixCol.g * b;
        col[i3 + 2] = mixCol.b * b;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.62,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const galaxy = new THREE.Points(geo, mat);
    group.add(galaxy);

    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture('rgba(255,250,210,1)', 'rgba(251,191,36,0.42)', 0),
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coreGlow.scale.set(13, 10, 1);
    coreGlow.material.userData.baseOpacity = 0.85;
    group.add(coreGlow);

    // Baliza cyan del Sistema Solar (~26,700 AL del centro)
    const solMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    solMarker.position.set(11.2, 0.25, 4.8);
    group.add(solMarker);

    const solRing = makeOrbitRing(1.5, 0x22d3ee, 0.7, 48);
    solRing.position.copy(solMarker.position);
    group.add(solRing);

    const coreObj = new THREE.Object3D();
    coreObj.position.set(0, 0, 0);
    group.add(coreObj);

    landmarks.push(
      { layer: 3, id: 'lm_sgr_a', name: 'Sagitario A*', subtitle: 'Centro galáctico · 4.1M M☉', fact: 'Agujero negro supermasivo en el corazón de la Vía Láctea.', color: '#fde047', getObject: () => coreObj },
      { layer: 3, id: 'lm_sol_beacon', name: 'Sistema Solar', subtitle: 'Brazo de Orión · ~26,700 AL', fact: 'El Sol tarda ~230 millones de años en completar una vuelta a la galaxia.', color: '#22d3ee', getObject: () => solMarker }
    );

    registerMaterialFade(group);
    return { group, data: { galaxy, coreGlow, solRing } };
  }

  // Capa 4: Grupo Local y Laniakea
  function buildLayerLocalGroup() {
    const group = new THREE.Group();
    const gals = window.COSMOS_SCALES ? window.COSMOS_SCALES.LOCAL_GALAXIES : [];
    const rand = seededRandom(404);
    const discs = [];

    gals.forEach((gal) => {
      const p = new THREE.Vector3(gal.pos[0], gal.pos[1], gal.pos[2]);
      const mini = new THREE.Group();
      mini.position.copy(p);
      mini.rotation.set((rand() - 0.5) * 0.9, rand() * Math.PI, (rand() - 0.5) * 0.9);

      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeGlowTexture('#ffffff', gal.color, 0),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      spr.scale.set(gal.size * 3.2, gal.size * 2.1, 1);
      spr.material.userData.baseOpacity = 0.9;
      mini.add(spr);

      // Enjambre de mini-estrellas alrededor de cada galaxia/cúmulo
      const n = 220;
      const gPos = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) {
        const r = Math.pow(rand(), 0.7) * gal.size * 1.4;
        const a = rand() * Math.PI * 2 + r * 0.9;
        gPos[i * 3] = Math.cos(a) * r;
        gPos[i * 3 + 1] = (rand() - 0.5) * gal.size * 0.3;
        gPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      const gMat = new THREE.PointsMaterial({
        color: gal.color,
        size: 0.36,
        map: makeSoftDotTexture(),
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      mini.add(new THREE.Points(gGeo, gMat));
      group.add(mini);
      discs.push(mini);

      landmarks.push({
        layer: 4,
        id: 'lm_gal_' + gal.id,
        name: gal.name,
        subtitle: gal.distMly === 0 ? 'Referencia local' : `${gal.distMly}M AL · ${gal.type}`,
        fact: gal.fact,
        color: gal.color,
        getObject: () => mini,
      });
    });

    // Filamentos de flujo gravitacional hacia el Gran Atractor
    const flowPts = [];
    const attractor = new THREE.Vector3(24.0, -7.0, 14.0);
    for (let i = 0; i < 36; i += 1) {
      const start = new THREE.Vector3((rand() - 0.5) * 44, (rand() - 0.5) * 24, (rand() - 0.5) * 40);
      const mid = start.clone().lerp(attractor, 0.5).add(new THREE.Vector3((rand() - 0.5) * 6, (rand() - 0.5) * 6, (rand() - 0.5) * 6));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, attractor);
      const pts = curve.getPoints(14);
      for (let j = 0; j < pts.length - 1; j += 1) {
        flowPts.push(pts[j], pts[j + 1]);
      }
    }
    const flowGeo = new THREE.BufferGeometry().setFromPoints(flowPts);
    const flowMat = new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.24 });
    flowMat.userData.baseOpacity = 0.24;
    group.add(new THREE.LineSegments(flowGeo, flowMat));

    registerMaterialFade(group);
    return { group, data: { discs } };
  }

  // Capa 5: Universo Observable (Red Cósmica 3D + Horizonte CMB)
  function buildLayerObservableUniverse() {
    const group = new THREE.Group();
    const rand = seededRandom(505);
    const nodeCount = 90;
    const nodes = [];
    const nodePos = new Float32Array(nodeCount * 3);
    const nodeCol = new Float32Array(nodeCount * 3);

    const cNode = new THREE.Color('#34d399');
    const cNode2 = new THREE.Color('#38bdf8');
    const cNode3 = new THREE.Color('#a78bfa');

    for (let i = 0; i < nodeCount; i += 1) {
      const r = 4 + Math.pow(rand(), 0.58) * 19.5;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const v = new THREE.Vector3(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
      nodes.push(v);
      nodePos[i * 3] = v.x;
      nodePos[i * 3 + 1] = v.y;
      nodePos[i * 3 + 2] = v.z;
      const mc = i % 3 === 0 ? cNode : i % 3 === 1 ? cNode2 : cNode3;
      nodeCol[i * 3] = mc.r;
      nodeCol[i * 3 + 1] = mc.g;
      nodeCol[i * 3 + 2] = mc.b;
    }

    const linePts = [];
    for (let i = 0; i < nodeCount; i += 1) {
      for (let j = i + 1; j < nodeCount; j += 1) {
        const d = nodes[i].distanceTo(nodes[j]);
        if (d < 10.5) {
          linePts.push(nodes[i], nodes[j]);
        }
      }
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3 });
    lineMat.userData.baseOpacity = 0.3;
    group.add(new THREE.LineSegments(lineGeo, lineMat));

    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
    nodeGeo.setAttribute('color', new THREE.BufferAttribute(nodeCol, 3));
    const nodeMat = new THREE.PointsMaterial({
      size: 1.55,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Points(nodeGeo, nodeMat));

    // Esfera del horizonte CMB (Fondo Cósmico de Microondas)
    const cmbSphere = new THREE.Mesh(
      new THREE.SphereGeometry(24.5, 42, 30),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        wireframe: true,
        transparent: true,
        opacity: 0.12,
      })
    );
    cmbSphere.material.userData.baseOpacity = 0.12;
    cmbSphere.material.userData.isGuide = true;
    group.add(cmbSphere);

    const cmbGlow = new THREE.Mesh(
      new THREE.SphereGeometry(24.2, 42, 30),
      new THREE.MeshBasicMaterial({
        color: 0x059669,
        transparent: true,
        opacity: 0.06,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    cmbGlow.material.userData.baseOpacity = 0.06;
    group.add(cmbGlow);

    const centerAnchor = new THREE.Object3D();
    group.add(centerAnchor);
    const horizonAnchor = new THREE.Object3D();
    horizonAnchor.position.set(18.5, 11.5, 10.2);
    group.add(horizonAnchor);

    landmarks.push(
      { layer: 5, id: 'lm_web', name: 'Red Cósmica', subtitle: 'Filamentos y vacíos · ~93B AL', fact: 'La gravedad teje las galaxias en una telaraña tridimensional de materia oscura y gas.', color: '#38bdf8', getObject: () => centerAnchor },
      { layer: 5, id: 'lm_cmb', name: 'Horizonte CMB', subtitle: 'Fondo Cósmico de Microondas', fact: 'La luz más antigua que podemos detectar, emitida 380,000 años después del Big Bang.', color: '#34d399', getObject: () => horizonAnchor }
    );

    registerMaterialFade(group);
    return { group, data: { webGroup: group, cmbSphere } };
  }

  // Capa 6: Multiverso (Inflación Eterna - 14 burbujas iridiscentes)
  function buildLayerMultiverse() {
    const group = new THREE.Group();
    const rand = seededRandom(606);
    const bubbles = [];
    const palette = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#fb7185', '#60a5fa'];

    for (let i = 0; i < 14; i += 1) {
      const isOurs = i === 0;
      const rad = isOurs ? 4.4 : 2.3 + rand() * 3.8;
      const bPos = isOurs
        ? new THREE.Vector3(0, 0, 0)
        : new THREE.Vector3((rand() - 0.5) * 34, (rand() - 0.5) * 20, (rand() - 0.5) * 30);

      const tint = isOurs ? '#34d399' : palette[i % palette.length];
      const bGroup = new THREE.Group();
      bGroup.position.copy(bPos);

      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 32, 24),
        new THREE.MeshPhongMaterial({
          color: tint,
          emissive: tint,
          emissiveIntensity: isOurs ? 0.35 : 0.24,
          transparent: true,
          opacity: isOurs ? 0.26 : 0.18,
          shininess: 90,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      shell.material.userData.baseOpacity = isOurs ? 0.26 : 0.18;
      bGroup.add(shell);

      const wire = new THREE.Mesh(
        new THREE.SphereGeometry(rad * 1.01, 18, 12),
        new THREE.MeshBasicMaterial({
          color: tint,
          wireframe: true,
          transparent: true,
          opacity: isOurs ? 0.24 : 0.1,
        })
      );
      wire.material.userData.baseOpacity = isOurs ? 0.24 : 0.1;
      wire.material.userData.isGuide = true;
      bGroup.add(wire);

      const core = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeGlowTexture('#ffffff', tint, 0),
          transparent: true,
          opacity: isOurs ? 0.92 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      core.scale.set(rad * 1.45, rad * 1.45, 1);
      core.material.userData.baseOpacity = isOurs ? 0.92 : 0.72;
      bGroup.add(core);

      group.add(bGroup);
      bubbles.push({
        group: bGroup,
        basePos: bPos.clone(),
        baseRad: rad,
        phase: rand() * Math.PI * 2,
        isOurs,
      });

      if (i === 0) {
        landmarks.push({ layer: 6, id: 'lm_our_uni', name: 'Nuestro Universo', subtitle: 'Burbuja observable · Λ positiva', fact: 'Modelo conceptual: nuestro universo observable sería una región entre infinitas.', color: '#34d399', getObject: () => bGroup });
      } else if (i === 3) {
        landmarks.push({ layer: 6, id: 'lm_bubble_alpha', name: 'Universo Burbuja #3', subtitle: 'Hipótesis de inflación eterna', fact: 'En la inflación eterna, otras burbujas podrían tener constantes físicas distintas.', color: tint, getObject: () => bGroup });
      } else if (i === 7) {
        landmarks.push({ layer: 6, id: 'lm_bubble_beta', name: 'Universo Burbuja #7', subtitle: 'Espacio cuántico en expansión', fact: 'Las burbujas se separan más rápido que la luz por la expansión del falso vacío.', color: tint, getObject: () => bGroup });
      }
    }

    registerMaterialFade(group);
    return { group, data: { bubbles } };
  }

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas || !window.THREE) return false;

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x03060f, 1);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.08, 1200);

    const ambient = new THREE.AmbientLight(0xdbeafe, 0.85);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(22, 16, 18);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-20, -10, -16);
    scene.add(rimLight);

    buildBackgroundStars();

    const builders = [
      buildLayerEarthMoon,
      buildLayerSolarSystem,
      buildLayerInterstellar,
      buildLayerMilkyWay,
      buildLayerLocalGroup,
      buildLayerObservableUniverse,
      buildLayerMultiverse,
    ];
    builders.forEach((fn) => {
      const built = fn();
      scene.add(built.group);
      layers.push(built.group);
      layerData.push(built.data);
    });

    resize();
    updateCamera();
    return true;
  }

  function resize() {
    if (!renderer || !canvas || !camera) return;
    const rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function updateCamera() {
    yaw += (targetYaw - yaw) * 0.14;
    pitch += (targetPitch - pitch) * 0.14;
    distance += (targetDistance - distance) * 0.14;
    panX += (targetPanX - panX) * 0.14;
    panY += (targetPanY - panY) * 0.14;

    const cp = Math.cos(pitch);
    const x = panX + distance * cp * Math.sin(yaw);
    const y = panY + distance * Math.sin(pitch);
    const z = distance * cp * Math.cos(yaw);
    camera.position.set(x, y, z);
    camera.lookAt(panX, panY, 0);
  }

  function orbitBy(dx, dy) {
    targetYaw -= dx * 0.0068;
    targetPitch = Math.max(-1.42, Math.min(1.42, targetPitch + dy * 0.0065));
  }

  function panBy(dx, dy) {
    const factor = distance * 0.0014;
    targetPanX = Math.max(-16, Math.min(16, targetPanX - dx * factor));
    targetPanY = Math.max(-12, Math.min(12, targetPanY + dy * factor));
  }

  function resetCamera() {
    targetYaw = 0.62;
    targetPitch = 0.42;
    targetDistance = 34;
    targetPanX = 0;
    targetPanY = 0;
  }

  function setShowGuides(flag) {
    showGuides = Boolean(flag);
  }

  function applyLayerFade(group, fade) {
    if (fade <= 0.015) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.traverse((child) => {
      if (!child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        const base = typeof m.userData.baseOpacity === 'number' ? m.userData.baseOpacity : 1;
        const guideFactor = m.userData.isGuide && !showGuides ? 0 : 1;
        m.opacity = base * fade * guideFactor;
        if (m.userData.isGuide) child.visible = guideFactor > 0;
      });
    });
  }

  function render(dt, state) {
    if (!renderer || !scene || !camera) return;
    const logScale = state.logScale || 0;
    const playing = state.playing !== false;
    const speed = state.speed || 1;
    const expansion = state.expansion !== undefined ? state.expansion : 1;
    const rotation = state.rotation !== undefined ? state.rotation : 1;
    const darkEnergy = state.darkEnergy !== undefined ? state.darkEnergy : 1;
    lastLogScale = logScale;

    if (playing) {
      simTime += dt * speed;
    }

    // Actualiza animaciones por capa
    const d0 = layerData[0];
    if (d0) {
      d0.earth.rotation.y = simTime * 0.25 * rotation;
      d0.clouds.rotation.y = simTime * 0.31 * rotation;
      d0.moonPivot.rotation.y = simTime * 0.42 * rotation;
    }

    const d1 = layerData[1];
    if (d1) {
      d1.sun.rotation.y = simTime * 0.14 * rotation;
      d1.belt.rotation.y = simTime * 0.08 * rotation;
      d1.planets.forEach((p) => {
        const ang = p.def.angle + simTime * p.def.speed * 0.35 * rotation;
        p.mesh.position.set(Math.cos(ang) * p.def.r, 0, Math.sin(ang) * p.def.r);
        p.mesh.rotation.y = simTime * 0.5;
      });
    }

    const d3 = layerData[3];
    if (d3) {
      d3.galaxy.rotation.y = simTime * 0.06 * rotation;
      d3.solRing.rotation.z = simTime * 0.8;
    }

    const d4 = layerData[4];
    if (d4) {
      d4.discs.forEach((disc, i) => {
        disc.rotation.y += dt * (playing ? 0.09 * rotation * speed : 0) * (i % 2 === 0 ? 1 : -1);
      });
    }

    const d5 = layerData[5];
    if (d5) {
      const pulse = 1 + (expansion - 1) * 0.14 + Math.sin(simTime * 0.4) * 0.02;
      d5.cmbSphere.scale.setScalar(pulse);
    }

    const d6 = layerData[6];
    if (d6) {
      const stretch = 1 + (expansion - 1) * 0.28 + (darkEnergy - 1) * 0.22;
      d6.bubbles.forEach((b) => {
        const drift = Math.sin(simTime * 0.45 + b.phase) * 0.12 * darkEnergy;
        b.group.position.copy(b.basePos).multiplyScalar(Math.max(0.55, stretch + drift * 0.35));
        const bScale = Math.max(0.6, 1 + (darkEnergy - 1) * 0.18 + Math.sin(simTime * 0.7 + b.phase) * 0.04);
        b.group.scale.setScalar(bScale);
      });
    }

    // Escala y fundido continuo logarítmico por capa
    for (let i = 0; i < LAYER_COUNT; i += 1) {
      const rel = i - logScale;
      const absRel = Math.abs(rel);
      const grp = layers[i];
      if (!grp) continue;
      if (absRel >= 1.35) {
        grp.visible = false;
        continue;
      }
      const scaleFactor = Math.pow(10, rel * 1.15);
      const expFactor = i >= 4 ? 1 + (expansion - 1) * 0.09 : 1;
      grp.scale.setScalar(Math.max(0.001, Math.min(240, scaleFactor * expFactor)));
      const fade = Math.pow(Math.max(0, 1 - absRel / 1.35), 1.35);
      applyLayerFade(grp, fade);
    }

    if (bgStars) {
      bgStars.rotation.y = simTime * 0.004 * rotation + logScale * 0.18;
    }

    updateCamera();
    renderer.render(scene, camera);
  }

  function projectLandmarks(logScale) {
    if (!camera || !canvas) return [];
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const out = [];
    const v = new THREE.Vector3();

    for (let i = 0; i < landmarks.length; i += 1) {
      const lm = landmarks[i];
      const rel = Math.abs(lm.layer - logScale);
      if (rel > 0.72) continue;
      const obj = lm.getObject();
      if (!obj || !layers[lm.layer] || !layers[lm.layer].visible) continue;
      obj.getWorldPosition(v);
      v.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
      out.push({
        id: lm.id,
        name: lm.name,
        subtitle: lm.subtitle,
        fact: lm.fact,
        color: lm.color,
        x: sx,
        y: sy,
        alpha: Math.max(0, Math.min(1, 1 - rel / 0.72)),
      });
    }
    return out;
  }

  function exportPngDataUrl() {
    if (!canvas) return '';
    return canvas.toDataURL('image/png');
  }

  function getCameraState() {
    return { yaw: targetYaw, pitch: targetPitch, distance: targetDistance, logScale: lastLogScale };
  }

  return {
    init,
    resize,
    render,
    orbitBy,
    panBy,
    resetCamera,
    setShowGuides,
    projectLandmarks,
    exportPngDataUrl,
    getCameraState,
  };
})();
