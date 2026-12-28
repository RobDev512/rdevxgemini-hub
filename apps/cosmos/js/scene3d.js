/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · MOTOR 3D THREE.JS (window.COSMOS_SCENE3D)
 * - 7 capas logarítmicas con ANCLAJE JERÁRQUICO REAL:
 *   Tierra (órbita real) ↔ Sol (8 planetas, 4 anillos, 20 lunas, Kuiper)
 *   ↔ Vecindario Estelar (1 AL = 1.35 u) ↔ Vía Láctea (Brazo de Orión)
 *   ↔ Laniakea (12,000 galaxias + 180 ríos) ↔ Esfera Plasma CMB
 *   ↔ Multiverso (2,777 universos plasma separados, casi infinito)
 * - Cámara Dual: Guiada (orbital) y Libre (vuelo 3D WASD / Flechas / Q / E)
 * =========================================================================
 */
window.COSMOS_SCENE3D = (function () {
  'use strict';

  const LAYER_COUNT = 7;
  const SCALE_EXP = 1.55;

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let bgStars = null;
  let sunDirLight = null;
  const layers = [];
  const layerData = [];
  const landmarks = [];

  // Estado de cámara dual (guided | free)
  let cameraMode = 'guided';
  let yaw = 0.65;
  let pitch = 0.38;
  let distance = 36;
  let targetYaw = 0.65;
  let targetPitch = 0.38;
  let targetDistance = 36;
  const panOffset = new THREE.Vector3(0, 0, 0);
  const targetPanOffset = new THREE.Vector3(0, 0, 0);

  // Posición y orientación en modo libre
  const freePos = new THREE.Vector3(0, 14, 34);
  const freeTargetPos = new THREE.Vector3(0, 14, 34);
  let freeYaw = 0;
  let freePitch = -0.35;
  let freeTargetYaw = 0;
  let freeTargetPitch = -0.35;

  let simTime = 0;
  let lastLogScale = 1.0;
  let showGuides = true;
  let focusedLmId = null;

  const texCache = {};
  let multiverseStats = { heroCount: 0, midCount: 0, farCount: 0, minSurfaceGap: 0 };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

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

  function parseHexRgb(hex) {
    const h = String(hex || '#ffffff').replace('#', '');
    const n = parseInt(h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // Halo circular suave con caída exponencial (sin borde tipo "huevo")
  function makeExponentialGlowTexture(hexColor, power, maxAlpha) {
    const p = power || 2.8;
    const aMax = maxAlpha !== undefined ? maxAlpha : 1.0;
    const key = `expglow_${hexColor}_${p}_${aMax}`;
    if (texCache[key]) return texCache[key];
    const [r, gr, b] = parseHexRgb(hexColor);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 60);
    const stops = [0, 0.12, 0.25, 0.42, 0.6, 0.78, 0.92, 1.0];
    stops.forEach((t) => {
      const alpha = t >= 1 ? 0 : aMax * Math.pow(1 - t, p);
      grad.addColorStop(t, `rgba(${r},${gr},${b},${alpha.toFixed(4)})`);
    });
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
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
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
    const w = kind === 'earth' || kind === 'sun' ? 320 : 256;
    const h = kind === 'earth' || kind === 'sun' ? 160 : 128;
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
            r = 10 + depth * 28;
            gr = 48 + depth * 92;
            b = 122 + depth * 108;
          } else {
            const elev = (n - 0.51) / 0.49;
            if (elev < 0.35) { r = 40 + elev * 75; gr = 126 + elev * 85; b = 56 + elev * 20; }
            else if (elev < 0.68) { r = 118 + elev * 95; gr = 138 + elev * 48; b = 75 + elev * 32; }
            else { r = 198 + elev * 52; gr = 192 + elev * 50; b = 186 + elev * 54; }
          }
        } else if (kind === 'earth_clouds') {
          const n = fbm3(nx * 3.1 + 4.2, ny * 2.6 - 1.1, nz * 3.1 + 0.5, 4);
          const alpha = clamp((n - 0.53) * 3.2, 0, 1);
          r = 246; gr = 250; b = 255; a = Math.round(alpha * 225);
        } else if (kind === 'moon') {
          const n = fbm3(nx * 3.5 + 0.4, ny * 3.5, nz * 3.5 + 1.8, 4);
          const cr = fbm3(nx * 9.0, ny * 9.0, nz * 9.0, 2);
          const shade = 118 + n * 78 + (cr < 0.38 ? -30 : 0);
          r = shade; gr = shade + 2; b = shade + 6;
        } else if (kind === 'mercury') {
          const n = fbm3(nx * 4.2 + 2.1, ny * 4.2, nz * 4.2 - 1.3, 4);
          const shade = 102 + n * 86;
          r = shade + 6; gr = shade + 2; b = shade - 4;
        } else if (kind === 'venus') {
          const turb = (fbm3(nx * 2.8, ny * 4.6, nz * 2.8, 4) - 0.5) * 0.28;
          const swirl = Math.sin((ny + turb) * 10) * 0.5 + 0.5;
          r = 205 + swirl * 38;
          gr = 172 + swirl * 42;
          b = 112 + swirl * 36;
        } else if (kind === 'mars') {
          const n = fbm3(nx * 3.1 + 0.8, ny * 3.1 - 0.4, nz * 3.1 + 1.2, 4);
          const polar = Math.abs(ny);
          if (polar > 0.89 + (n - 0.5) * 0.1) {
            r = 232; gr = 224; b = 216;
          } else {
            r = 138 + n * 88;
            gr = 68 + n * 58;
            b = 42 + n * 34;
          }
        } else if (kind === 'sun') {
          const n = fbm3(nx * 5.0 + 0.2, ny * 5.0 + 0.5, nz * 5.0, 4);
          const spots = fbm3(nx * 11.0, ny * 11.0, nz * 11.0, 3);
          const t = clamp(n * 1.22 + (spots - 0.5) * 0.25, 0, 1);
          r = 255;
          gr = 112 + t * 138;
          b = 20 + Math.pow(t, 2.2) * 195;
        } else if (kind === 'jupiter') {
          const turb = (fbm3(nx * 3.2, ny * 8.0, nz * 3.2, 4) - 0.5) * 0.24;
          const band = Math.sin((ny + turb) * 21) * 0.5 + 0.5;
          r = 165 + band * 72;
          gr = 118 + band * 78;
          b = 82 + band * 60;
          // Gran Mancha Roja
          const dSpot = Math.hypot((u - 0.35) * 2.2, (v - 0.62) * 5.2);
          if (dSpot < 0.22) {
            const st = 1 - dSpot / 0.22;
            r = r * (1 - st * 0.65) + 214 * (st * 0.65);
            gr = gr * (1 - st * 0.65) + 88 * (st * 0.65);
            b = b * (1 - st * 0.65) + 56 * (st * 0.65);
          }
        } else if (kind === 'saturn') {
          const turb = (fbm3(nx * 2.4, ny * 6.0, nz * 2.4, 3) - 0.5) * 0.1;
          const band = Math.sin((ny + turb) * 18) * 0.5 + 0.5;
          r = 198 + band * 44;
          gr = 176 + band * 40;
          b = 128 + band * 42;
        } else if (kind === 'uranus') {
          const band = Math.sin(ny * 8) * 0.5 + 0.5;
          r = 124 + band * 34;
          gr = 208 + band * 26;
          b = 224 + band * 22;
        } else if (kind === 'neptune') {
          const turb = (fbm3(nx * 3.0, ny * 5.5, nz * 3.0, 3) - 0.5) * 0.16;
          const band = Math.sin((ny + turb) * 14) * 0.5 + 0.5;
          r = 38 + band * 42;
          gr = 82 + band * 68;
          b = 196 + band * 48;
          const dSpot = Math.hypot((u - 0.62) * 2.6, (v - 0.58) * 5.6);
          if (dSpot < 0.2) {
            const st = 1 - dSpot / 0.2;
            r *= 1 - st * 0.35;
            gr *= 1 - st * 0.35;
          }
        }

        d[idx] = clamp(Math.round(r), 0, 255);
        d[idx + 1] = clamp(Math.round(gr), 0, 255);
        d[idx + 2] = clamp(Math.round(b), 0, 255);
        d[idx + 3] = a;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  // Geometría de anillo con UVs radiales explícitos (corrige RingGeometry r128)
  function makeRadialRingGeometry(innerR, outerR, segments) {
    const geo = new THREE.RingGeometry(innerR, outerR, segments || 96, 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const rad = Math.sqrt(x * x + y * y);
      const u = clamp((rad - innerR) / Math.max(0.0001, outerR - innerR), 0, 1);
      uv.setXY(i, u, 0.5);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function makePlanetRingTexture(kind) {
    const key = `ring_${kind}`;
    if (texCache[key]) return texCache[key];
    const w = kind === 'saturn' ? 512 : 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = 16;
    const g = c.getContext('2d');

    for (let x = 0; x < w; x += 1) {
      const t = x / (w - 1);
      let r = 220; let gr = 200; let b = 165; let alpha = 0;

      if (kind === 'saturn') {
        // Anillo C (interior translúcido) -> B (denso brillante) -> División de Cassini -> A (bandas + brecha Encke) -> F
        if (t < 0.04) alpha = 0;
        else if (t < 0.22) {
          r = 168; gr = 148; b = 118;
          alpha = 0.22 + 0.14 * Math.sin(t * 140);
        } else if (t < 0.58) {
          const micro = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 73);
          r = 238; gr = 216; b = 172;
          alpha = 0.92 * micro;
        } else if (t < 0.65) {
          alpha = 0.06; // División de Cassini
        } else if (t < 0.91) {
          const encke = t > 0.84 && t < 0.86 ? 0.12 : 1;
          const micro = 0.86 + 0.14 * Math.sin(t * 190);
          r = 218; gr = 198; b = 162;
          alpha = 0.68 * micro * encke;
        } else if (t > 0.955 && t < 0.978) {
          r = 240; gr = 226; b = 196;
          alpha = 0.45; // Anillo F exterior fino
        }
      } else if (kind === 'jupiter') {
        r = 196; gr = 170; b = 138;
        alpha = Math.sin(t * Math.PI) * (0.28 + 0.18 * Math.sin(t * 48));
        if (t < 0.25) alpha *= 0.45;
      } else if (kind === 'uranus') {
        r = 148; gr = 216; b = 236;
        // Varios anillos muy finos y espaciados (tipo Épsilon)
        const rings =
          (t > 0.14 && t < 0.18 ? 0.55 : 0) +
          (t > 0.34 && t < 0.38 ? 0.45 : 0) +
          (t > 0.56 && t < 0.6 ? 0.6 : 0) +
          (t > 0.72 && t < 0.76 ? 0.5 : 0) +
          (t > 0.88 && t < 0.94 ? 0.95 : 0);
        alpha = rings * 0.85;
      } else if (kind === 'neptune') {
        r = 112; gr = 164; b = 244;
        const bands =
          (t > 0.24 && t < 0.3 ? 0.45 : 0) +
          (t > 0.52 && t < 0.58 ? 0.6 : 0) +
          (t > 0.84 && t < 0.91 ? 0.9 : 0);
        alpha = bands * 0.72;
      }

      g.fillStyle = `rgba(${r},${gr},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
      g.fillRect(x, 0, 1, 16);
    }

    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  // Paletas de plasma para nuestro universo (Planck CMB) y universos alternos
  const PLASMA_PALETTES = [
    { name: 'Planck Clásico', stops: ['#0b3c7c', '#1e88e5', '#7dd3fc', '#fde68a', '#f59e0b', '#dc2626'], glow: '#fb923c' },
    { name: 'Violeta-Magma', stops: ['#1e1b4b', '#5b21b6', '#a78bfa', '#f9a8d4', '#f43f5e', '#fbbf24'], glow: '#c084fc' },
    { name: 'Esmeralda-Solar', stops: ['#064e3b', '#059669', '#6ee7b7', '#fef08a', '#84cc16', '#f59e0b'], glow: '#34d399' },
    { name: 'Carmesí-Obsidiana', stops: ['#2a0612', '#7f1d1d', '#ef4444', '#fb923c', '#fde047', '#fffbeb'], glow: '#f87171' },
    { name: 'Zafiro-Hielo', stops: ['#082f49', '#0369a1', '#22d3ee', '#e0f2fe', '#818cf8', '#f0abfc'], glow: '#38bdf8' },
    { name: 'Ámbar-Oro', stops: ['#451a03', '#b45309', '#f59e0b', '#fef08a', '#fed7aa', '#ea580c'], glow: '#fbbf24' },
    { name: 'Turquesa-Coral', stops: ['#042f2e', '#0d9488', '#5eead4', '#fecdd3', '#fb7185', '#f43f5e'], glow: '#2dd4bf' },
    { name: 'Amatista-Neón', stops: ['#2e1065', '#6d28d9', '#c084fc', '#67e8f9', '#38bdf8', '#f472b6'], glow: '#e879f9' },
  ];

  function lerpColorRgb(stopsRgb, t) {
    const u = clamp(t, 0, 1) * (stopsRgb.length - 1);
    const i = Math.min(stopsRgb.length - 2, Math.floor(u));
    const f = u - i;
    const a = stopsRgb[i];
    const b = stopsRgb[i + 1];
    return [
      Math.round(a[0] + (b[0] - a[0]) * f),
      Math.round(a[1] + (b[1] - a[1]) * f),
      Math.round(a[2] + (b[2] - a[2]) * f),
    ];
  }

  // Textura procedural de esfera de plasma CMB (sin costuras en 3D)
  function makeCmbPlasmaTexture(paletteIdx, highRes) {
    const key = `cmb_${paletteIdx}_${highRes ? 'hi' : 'lo'}`;
    if (texCache[key]) return texCache[key];
    const pal = PLASMA_PALETTES[paletteIdx % PLASMA_PALETTES.length];
    const stopsRgb = pal.stops.map(parseHexRgb);
    const w = highRes ? 384 : 192;
    const h = highRes ? 192 : 96;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    const d = img.data;
    const seedOff = paletteIdx * 13.7 + 1.1;

    for (let y = 0; y < h; y += 1) {
      const lat = (y / h - 0.5) * Math.PI;
      const cosLat = Math.cos(lat);
      const sinLat = Math.sin(lat);
      for (let x = 0; x < w; x += 1) {
        const lon = (x / w) * Math.PI * 2;
        const nx = cosLat * Math.cos(lon);
        const ny = sinLat;
        const nz = cosLat * Math.sin(lon);
        // Fluctuaciones de plasma tipo anisotropía Planck CMB
        const n1 = fbm3(nx * 5.2 + seedOff, ny * 5.2 - seedOff * 0.4, nz * 5.2 + seedOff * 0.7, 4);
        const n2 = fbm3(nx * 14.5 - seedOff, ny * 14.5 + 3.2, nz * 14.5 - 2.1, 2);
        const val = clamp((n1 * 0.72 + n2 * 0.28 - 0.22) / 0.58, 0, 1);
        const [r, gr, b] = lerpColorRgb(stopsRgb, val);
        const idx = (y * w + x) * 4;
        d[idx] = r;
        d[idx + 1] = gr;
        d[idx + 2] = b;
        d[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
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
    const count = 3600;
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
      const r = 420 + rand() * 980;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[Math.floor(rand() * palette.length)];
      const bright = 0.4 + rand() * 0.6;
      col[i * 3] = c.r * bright;
      col[i * 3 + 1] = c.g * bright;
      col[i * 3 + 2] = c.b * bright;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 2.2,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    bgStars = new THREE.Points(geo, mat);
    scene.add(bgStars);
  }

  // Capa 0: Tierra y Luna (alta resolución; se bloquea sobre la posición orbital real en Capa 1)
  function buildLayerEarthMoon() {
    const group = new THREE.Group();

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 48, 32),
      new THREE.MeshStandardMaterial({
        map: makePlanetTexture('earth'),
        roughness: 0.68,
        metalness: 0.08,
        emissive: new THREE.Color('#0c2d52'),
        emissiveIntensity: 0.25,
      })
    );
    earth.rotation.z = 0.409;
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
        map: makeExponentialGlowTexture('#38bdf8', 3.4, 0.58),
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    atmo.scale.set(12.2, 12.2, 1);
    atmo.material.userData.baseOpacity = 0.75;
    group.add(atmo);

    const moonOrbitR = 13.5;
    const moonOrbit = makeOrbitRing(moonOrbitR, 0x38bdf8, 0.35);
    group.add(moonOrbit);

    const moonPivot = new THREE.Group();
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.04, 32, 24),
      new THREE.MeshStandardMaterial({
        map: makePlanetTexture('moon'),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    moon.position.set(moonOrbitR, 0.4, 0);
    moonPivot.add(moon);
    group.add(moonPivot);

    const leoRing = makeOrbitRing(6.1, 0x67e8f9, 0.2);
    leoRing.rotation.x = 0.24;
    group.add(leoRing);

    landmarks.push(
      { layer: 0, id: 'lm_earth', name: 'Tierra', subtitle: '12,742 km · 3.ª órbita solar', fact: 'Su campo magnético y atmósfera protegen la vida; vista real respecto al Sol.', color: '#38bdf8', getObject: () => earth },
      { layer: 0, id: 'lm_moon', name: 'Luna', subtitle: '3,475 km · 384,400 km de distancia', fact: 'Se aleja de la Tierra unos 3.8 cm cada año debido a las fuerzas de marea.', color: '#cbd5e1', getObject: () => moon }
    );

    registerMaterialFade(group);
    return { group, data: { earth, clouds, moonPivot, moon } };
  }

  // Capa 1: Sistema Solar Completo (8 planetas, 4 anillos radiales, 20 lunas, 2 cinturones, Plutón/Caronte)
  function buildLayerSolarSystem() {
    const group = new THREE.Group();
    const defs = (window.COSMOS_SCALES && window.COSMOS_SCALES.SOLAR_PLANETS) || [];

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(2.55, 48, 32),
      new THREE.MeshBasicMaterial({ map: makePlanetTexture('sun') })
    );
    group.add(sun);

    // Corona solar radial exponencial (estrictamente circular, sin efecto huevo)
    const coronaInner = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture('#fff7d6', 2.6, 0.82),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coronaInner.scale.set(9.2, 9.2, 1);
    coronaInner.material.userData.baseOpacity = 0.88;
    group.add(coronaInner);

    const coronaOuter = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture('#fb923c', 3.4, 0.42),
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coronaOuter.scale.set(17.5, 17.5, 1);
    coronaOuter.material.userData.baseOpacity = 0.65;
    group.add(coronaOuter);

    const planets = [];
    let earthMeshRef = null;
    const earthLocalPos = new THREE.Vector3(9.8, 0, 0);

    defs.forEach((pd) => {
      const orbit = makeOrbitRing(pd.r, pd.id === 'earth_s' ? 0x38bdf8 : 0x94a3b8, pd.id === 'earth_s' ? 0.34 : 0.2);
      group.add(orbit);

      const planetRoot = new THREE.Group();
      planetRoot.position.set(Math.cos(pd.angle) * pd.r, 0, Math.sin(pd.angle) * pd.r);
      group.add(planetRoot);

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = pd.tilt || 0;
      planetRoot.add(tiltGroup);

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.size, 32, 24),
        new THREE.MeshStandardMaterial({
          map: makePlanetTexture(pd.tex),
          roughness: 0.68,
          emissive: new THREE.Color(pd.color),
          emissiveIntensity: 0.14,
        })
      );
      tiltGroup.add(mesh);

      if (pd.id === 'earth_s') {
        earthMeshRef = planetRoot;
        earthLocalPos.copy(planetRoot.position);
      }

      if (pd.rings) {
        const ringGeo = makeRadialRingGeometry(pd.size * pd.rings.inner, pd.size * pd.rings.outer, 96);
        const ringMat = new THREE.MeshBasicMaterial({
          map: makePlanetRingTexture(pd.rings.kind),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: pd.rings.opacity,
          depthWrite: false,
        });
        ringMat.userData.baseOpacity = pd.rings.opacity;
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        tiltGroup.add(ring);
      }

      // Lunas del planeta
      const moonEntries = [];
      (pd.moons || []).forEach((md) => {
        const mOrbit = makeOrbitRing(md.r, 0x94a3b8, 0.16, 48);
        mOrbit.rotation.x = md.inc || 0;
        tiltGroup.add(mOrbit);

        const pivot = new THREE.Group();
        pivot.rotation.x = md.inc || 0;
        const mMesh = new THREE.Mesh(
          new THREE.SphereGeometry(md.size, 14, 10),
          new THREE.MeshStandardMaterial({
            color: md.color,
            roughness: 0.85,
            emissive: new THREE.Color(md.color),
            emissiveIntensity: 0.12,
          })
        );
        mMesh.position.set(Math.cos(md.phase) * md.r, 0, Math.sin(md.phase) * md.r);
        pivot.add(mMesh);
        tiltGroup.add(pivot);
        moonEntries.push({ def: md, pivot, mesh: mMesh });

        // Registrar las lunas más notables como etiquetas (para no saturar la vista)
        const notable = ['s_luna', 's_io', 's_europa', 's_ganymede', 's_callisto', 's_titan', 's_enceladus', 's_titania', 's_triton'];
        if (notable.includes(md.id)) {
          landmarks.push({
            layer: 1,
            id: 'lm_' + md.id,
            name: md.name,
            subtitle: `Luna de ${pd.name}`,
            fact: md.fact,
            color: md.color,
            getObject: () => mMesh,
          });
        }
      });

      planets.push({ def: pd, root: planetRoot, mesh, moons: moonEntries });
      landmarks.push({
        layer: 1,
        id: 'lm_' + pd.id,
        name: pd.name,
        subtitle: `${pd.auLabel} · ${pd.moons.length} ${pd.moons.length === 1 ? 'luna' : 'lunas'} mayores`,
        fact: pd.fact,
        color: pd.color,
        getObject: () => planetRoot,
      });
    });

    // Cinturón Principal de Asteroides (entre Marte y Júpiter)
    const astCount = 650;
    const astPos = new Float32Array(astCount * 3);
    const rand = seededRandom(101);
    for (let i = 0; i < astCount; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 13.8 + rand() * 2.1;
      astPos[i * 3] = Math.cos(a) * r;
      astPos[i * 3 + 1] = (rand() - 0.5) * 0.65;
      astPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const astGeo = new THREE.BufferGeometry();
    astGeo.setAttribute('position', new THREE.BufferAttribute(astPos, 3));
    const astMat = new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.2, transparent: true, opacity: 0.62, depthWrite: false });
    const belt = new THREE.Points(astGeo, astMat);
    group.add(belt);

    // Segundo cinturón: Cinturón de Kuiper (más allá de Neptuno)
    const kuiperCount = 1200;
    const kPos = new Float32Array(kuiperCount * 3);
    const kCol = new Float32Array(kuiperCount * 3);
    const iceA = new THREE.Color('#93c5fd');
    const iceB = new THREE.Color('#cbd5e1');
    for (let i = 0; i < kuiperCount; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 32.8 + rand() * 10.6;
      kPos[i * 3] = Math.cos(a) * r;
      kPos[i * 3 + 1] = (rand() - 0.5) * 2.8;
      kPos[i * 3 + 2] = Math.sin(a) * r;
      const mc = rand() > 0.45 ? iceA : iceB;
      kCol[i * 3] = mc.r;
      kCol[i * 3 + 1] = mc.g;
      kCol[i * 3 + 2] = mc.b;
    }
    const kGeo = new THREE.BufferGeometry();
    kGeo.setAttribute('position', new THREE.BufferAttribute(kPos, 3));
    kGeo.setAttribute('color', new THREE.BufferAttribute(kCol, 3));
    const kMat = new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.52, depthWrite: false });
    const kuiper = new THREE.Points(kGeo, kMat);
    group.add(kuiper);

    // Par binario Plutón y Caronte dentro del Cinturón de Kuiper
    const plutoOrbit = makeOrbitRing(36.2, 0x93c5fd, 0.2);
    plutoOrbit.rotation.x = 0.24;
    group.add(plutoOrbit);

    const plutoPivot = new THREE.Group();
    plutoPivot.rotation.x = 0.24;
    const plutoRoot = new THREE.Group();
    plutoRoot.position.set(36.2 * Math.cos(4.6), 0, 36.2 * Math.sin(4.6));
    const pluto = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#d6c6b8', roughness: 0.85, emissive: '#645448', emissiveIntensity: 0.15 })
    );
    const charon = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 })
    );
    charon.position.set(0.46, 0.04, 0);
    plutoRoot.add(pluto);
    plutoRoot.add(charon);
    plutoPivot.add(plutoRoot);
    group.add(plutoPivot);

    landmarks.push(
      { layer: 1, id: 'lm_sun', name: 'Sol', subtitle: '1.39M km · Estrella G2V', fact: 'Concentra el 99.86% de la masa del Sistema Solar.', color: '#fde047', getObject: () => sun },
      { layer: 1, id: 'lm_pluto', name: 'Plutón y Caronte', subtitle: 'Cinturón de Kuiper · ~39.5 UA', fact: 'Sistema binario helado en órbita inclinada dentro del Cinturón de Kuiper.', color: '#cbd5e1', getObject: () => plutoRoot },
      { layer: 1, id: 'lm_kuiper', name: 'Cinturón de Kuiper', subtitle: '30–50 UA · Objetos helados', fact: 'Segundo gran cinturón de cuerpos menores más allá de Neptuno.', color: '#93c5fd', getObject: () => kuiperAnchor }
    );
    const kuiperAnchor = new THREE.Object3D();
    kuiperAnchor.position.set(-37, 0, -10);
    group.add(kuiperAnchor);

    registerMaterialFade(group);
    return { group, data: { sun, planets, belt, kuiper, plutoRoot, plutoPivot, charon, earthMeshRef, earthLocalPos } };
  }

  // Capa 2: Vecindario Estelar (distancias proporcionales reales: 1 AL = 1.35 u)
  function buildLayerInterstellar() {
    const group = new THREE.Group();
    const stars = (window.COSMOS_SCALES && window.COSMOS_SCALES.NEARBY_STARS) || [];
    const lyScale = (window.COSMOS_SCALES && window.COSMOS_SCALES.LY_SCALE) || 1.35;

    // Esfera sutil de la Nube de Oort (~1.6 AL)
    const oortSphere = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.14 })
    );
    oortSphere.material.userData.baseOpacity = 0.14;
    oortSphere.material.userData.isGuide = true;
    group.add(oortSphere);

    // Anillos concéntricos reales (5, 10, 20, 40 AL)
    [5, 10, 20, 40].forEach((ly) => {
      group.add(makeOrbitRing(ly * lyScale, 0x38bdf8, 0.2, 96));
    });

    const rayPts = [];
    stars.forEach((st) => {
      const p = new THREE.Vector3(st.pos[0], st.pos[1], st.pos[2]);
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeExponentialGlowTexture(st.color, 2.8, 0.92),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      spr.position.copy(p);
      const sc = st.id === 'sol' ? 1.85 : st.size * 3.1;
      spr.scale.set(sc, sc, 1);
      spr.material.userData.baseOpacity = 0.9;
      group.add(spr);

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(st.id === 'sol' ? 0.14 : st.size * 0.24, 14, 10),
        new THREE.MeshBasicMaterial({ color: st.color })
      );
      core.position.copy(p);
      group.add(core);

      if (st.distLy > 0) {
        rayPts.push(new THREE.Vector3(0, 0, 0), p);
      }

      landmarks.push({
        layer: 2,
        id: 'lm_st_' + st.id,
        name: st.name,
        subtitle: st.distLy === 0 ? 'Centro local · Nube de Oort' : `${st.distLy} AL · ${st.type}`,
        fact: st.fact,
        color: st.color,
        getObject: () => core,
      });
    });

    const rayGeo = new THREE.BufferGeometry().setFromPoints(rayPts);
    const rayMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.18 });
    rayMat.userData.baseOpacity = 0.18;
    rayMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(rayGeo, rayMat));

    const dustCount = 1200;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const rand = seededRandom(202);
    const cols = [new THREE.Color('#67e8f9'), new THREE.Color('#e0f2fe'), new THREE.Color('#fde68a'), new THREE.Color('#c4b5fd')];
    for (let i = 0; i < dustCount; i += 1) {
      const r = 4 + Math.pow(rand(), 0.72) * 58;
      const a = rand() * Math.PI * 2;
      const h = (rand() - 0.5) * 32;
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
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Points(dustGeo, dustMat));

    registerMaterialFade(group);
    return { group, data: {} };
  }

  // Capa 3: Vía Láctea fotográfica (9,000 partículas finas, bulbo gaussiano suave, Brazo de Orión)
  function buildLayerMilkyWay() {
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    const count = 9000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(303);

    const cCore = new THREE.Color('#fff3c4');
    const cBulge = new THREE.Color('#fcd34d');
    const cArmIn = new THREE.Color('#f5d0fe');
    const cArmMid = new THREE.Color('#7dd3fc');
    const cArmOut = new THREE.Color('#6366f1');
    const cNebula = new THREE.Color('#f472b6');

    const gauss = () => (rand() + rand() + rand() - 1.5) * 0.9;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      if (i < count * 0.2) {
        // Bulbo elíptico suave y barra ahusada (sin rectángulo brusco)
        const t = gauss() * 3.6;
        const w = gauss() * 1.45;
        const y = gauss() * 0.95;
        const ang = 0.48;
        pos[i3] = t * Math.cos(ang) - w * Math.sin(ang);
        pos[i3 + 1] = y;
        pos[i3 + 2] = t * Math.sin(ang) + w * Math.cos(ang);
        const dist = Math.hypot(t / 4, w / 2);
        const mc = new THREE.Color().copy(cCore).lerp(cBulge, clamp(dist, 0, 1));
        const b = 0.55 + rand() * 0.4;
        col[i3] = mc.r * b;
        col[i3 + 1] = mc.g * b;
        col[i3 + 2] = mc.b * b;
      } else {
        const arm = i % 4;
        const r = Math.pow(rand(), 0.72) * 24.5 + 1.4;
        const spin = r * 0.265;
        const branch = (arm / 4) * Math.PI * 2;
        const spread = gauss() * (0.34 + r * 0.038);
        const angle = branch + spin + spread;
        const y = gauss() * (1.6 * Math.exp(-r / 12) + 0.24);
        pos[i3] = Math.cos(angle) * r;
        pos[i3 + 1] = y;
        pos[i3 + 2] = Math.sin(angle) * r;

        const frac = r / 26;
        const mixCol = new THREE.Color();
        if (rand() < 0.09) mixCol.copy(cNebula);
        else if (frac < 0.3) mixCol.copy(cBulge).lerp(cArmIn, frac / 0.3);
        else if (frac < 0.72) mixCol.copy(cArmIn).lerp(cArmMid, (frac - 0.3) / 0.42);
        else mixCol.copy(cArmMid).lerp(cArmOut, (frac - 0.72) / 0.28);
        const b = 0.42 + rand() * 0.52;
        col[i3] = mixCol.r * b;
        col[i3 + 1] = mixCol.g * b;
        col[i3 + 2] = mixCol.b * b;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.44,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    spinGroup.add(new THREE.Points(geo, mat));

    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture('#fde68a', 2.9, 0.82),
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coreGlow.scale.set(12.5, 9.5, 1);
    coreGlow.material.userData.baseOpacity = 0.82;
    spinGroup.add(coreGlow);

    // Baliza cyan del Sistema Solar en el Brazo de Orión (~26,700 AL del centro)
    const solGalLocal = new THREE.Vector3(10.8, 0.15, 4.75);
    const solMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    solMarker.position.copy(solGalLocal);
    spinGroup.add(solMarker);

    const solRing = makeOrbitRing(1.2, 0x22d3ee, 0.72, 48);
    solRing.position.copy(solGalLocal);
    spinGroup.add(solRing);

    const coreObj = new THREE.Object3D();
    spinGroup.add(coreObj);

    landmarks.push(
      { layer: 3, id: 'lm_sgr_a', name: 'Sagitario A*', subtitle: 'Centro galáctico · 4.1M M☉', fact: 'Agujero negro supermasivo en el corazón de la Vía Láctea.', color: '#fde047', getObject: () => coreObj },
      { layer: 3, id: 'lm_sol_beacon', name: 'Sistema Solar', subtitle: 'Brazo de Orión · ~26,700 AL', fact: 'El Sol orbita el centro galáctico a ~828,000 km/h (1 vuelta ≈ 230M años).', color: '#22d3ee', getObject: () => solMarker }
    );

    registerMaterialFade(group);
    return { group, data: { spinGroup, solGalLocal, solRing } };
  }

  // Capa 4: Grupo Local y Laniakea (12,000 galaxias + 180 ríos gravitacionales)
  function buildLayerLocalGroup() {
    const group = new THREE.Group();
    const gals = (window.COSMOS_SCALES && window.COSMOS_SCALES.LOCAL_GALAXIES) || [];
    const rand = seededRandom(404);
    const attractor = new THREE.Vector3(14.5, -1.2, -3.5);
    const mwNode = gals.find((g) => g.id === 'mw');
    const mwLanPos = mwNode ? new THREE.Vector3(mwNode.pos[0], mwNode.pos[1], mwNode.pos[2]) : new THREE.Vector3(-15.5, 2.4, 11.2);

    // Nodos principales y mini-galaxias
    const discs = [];
    gals.forEach((gal) => {
      const p = new THREE.Vector3(gal.pos[0], gal.pos[1], gal.pos[2]);
      const mini = new THREE.Group();
      mini.position.copy(p);
      mini.rotation.set((rand() - 0.5) * 0.7, rand() * Math.PI, (rand() - 0.5) * 0.7);

      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeExponentialGlowTexture(gal.color, 3.0, gal.spiral ? 0.9 : 0.75),
          transparent: true,
          opacity: gal.spiral ? 0.85 : 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const gs = gal.spiral ? gal.size * 2.1 : gal.size * 2.6;
      spr.scale.set(gs, gs * (gal.spiral ? 0.68 : 0.9), 1);
      spr.material.userData.baseOpacity = gal.spiral ? 0.85 : 0.65;
      mini.add(spr);

      const coreN = gal.spiral ? 120 : 200;
      const gPos = new Float32Array(coreN * 3);
      for (let i = 0; i < coreN; i += 1) {
        const r = Math.pow(rand(), 0.7) * gal.size * (gal.spiral ? 0.9 : 1.5);
        const a = rand() * Math.PI * 2 + (gal.spiral ? r * 2.1 : 0);
        gPos[i * 3] = Math.cos(a) * r;
        gPos[i * 3 + 1] = (rand() - 0.5) * gal.size * (gal.spiral ? 0.14 : 0.7);
        gPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      mini.add(new THREE.Points(gGeo, new THREE.PointsMaterial({
        color: gal.color,
        size: 0.28,
        map: makeSoftDotTexture(),
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })));

      group.add(mini);
      discs.push(mini);

      landmarks.push({
        layer: 4,
        id: 'lm_gal_' + gal.id,
        name: gal.name,
        subtitle: gal.distMly === 0 ? 'Borde del lóbulo de Virgo' : `${gal.distMly}M AL · ${gal.type}`,
        fact: gal.fact,
        color: gal.color,
        getObject: () => mini,
      });
    });

    // 180 ríos gravitacionales tipo Tully convergiendo al Gran Atractor (y puentes a Shapley / Perseo-Piscis)
    const flowPts = [];
    const flowCurves = [];
    const anchors = gals.filter((g) => g.id !== 'great_attractor');
    const cFlow = new THREE.Color('#f472b6');

    for (let i = 0; i < 180; i += 1) {
      const src = anchors[i % anchors.length];
      const target = src.id === 'shapley' ? new THREE.Vector3(30.5, 6.2, -12.5) : attractor;
      const startBase = new THREE.Vector3(src.pos[0], src.pos[1], src.pos[2]);
      const start = startBase.clone().add(new THREE.Vector3((rand() - 0.5) * 14, (rand() - 0.5) * 10, (rand() - 0.5) * 14));
      const mid = start.clone().lerp(target, 0.48).add(new THREE.Vector3((rand() - 0.5) * 7, (rand() - 0.5) * 6, (rand() - 0.5) * 7));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, src.id === 'perseus_pisces' ? mid.clone().add(new THREE.Vector3(-8, 2, -4)) : target);
      flowCurves.push(curve);
      const pts = curve.getPoints(12);
      for (let j = 0; j < pts.length - 1; j += 1) {
        flowPts.push(pts[j], pts[j + 1]);
      }
    }
    const flowGeo = new THREE.BufferGeometry().setFromPoints(flowPts);
    const flowMat = new THREE.LineBasicMaterial({ color: cFlow, transparent: true, opacity: 0.22 });
    flowMat.userData.baseOpacity = 0.22;
    flowMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(flowGeo, flowMat));

    // 12,000 galaxias distribuidas densamente a lo largo de los filamentos y lóbulos de Laniakea
    const galCount = 12000;
    const galPos = new Float32Array(galCount * 3);
    const galCol = new Float32Array(galCount * 3);
    const pal = [
      new THREE.Color('#f472b6'),
      new THREE.Color('#fbbf24'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#a78bfa'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#fb923c'),
    ];
    for (let i = 0; i < galCount; i += 1) {
      const i3 = i * 3;
      let p;
      let c;
      if (i < galCount * 0.72) {
        const cv = flowCurves[i % flowCurves.length];
        const t = Math.pow(rand(), 0.85);
        p = cv.getPoint(t);
        const spread = 0.9 + (1 - Math.abs(t - 0.5)) * 2.2;
        p.x += (rand() - 0.5) * spread * 1.4;
        p.y += (rand() - 0.5) * spread;
        p.z += (rand() - 0.5) * spread * 1.4;
        c = t > 0.72 ? pal[5] : pal[i % 4];
      } else {
        // Halo difuso de cúmulos en el volumen de Laniakea
        const node = gals[i % gals.length];
        const rad = Math.pow(rand(), 0.65) * (node.size * 2.8 + 4.5);
        const th = rand() * Math.PI * 2;
        const ph = Math.acos(2 * rand() - 1);
        p = new THREE.Vector3(
          node.pos[0] + rad * Math.sin(ph) * Math.cos(th),
          node.pos[1] + rad * Math.cos(ph) * 0.65,
          node.pos[2] + rad * Math.sin(ph) * Math.sin(th)
        );
        c = new THREE.Color(node.color);
      }
      galPos[i3] = p.x;
      galPos[i3 + 1] = p.y;
      galPos[i3 + 2] = p.z;
      const b = 0.35 + rand() * 0.62;
      galCol[i3] = c.r * b;
      galCol[i3 + 1] = c.g * b;
      galCol[i3 + 2] = c.b * b;
    }
    const gAllGeo = new THREE.BufferGeometry();
    gAllGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
    gAllGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
    const gAllMat = new THREE.PointsMaterial({
      size: 0.34,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Points(gAllGeo, gAllMat));

    registerMaterialFade(group);
    return { group, data: { discs, mwLanPos } };
  }

  // Capa 5: Universo Observable (Esfera de Plasma CMB + Red Cósmica interior)
  function buildLayerObservableUniverse() {
    const group = new THREE.Group();
    const rand = seededRandom(505);

    // Red Cósmica interior (200 nodos + 4,500 galaxias/filamentos)
    const nodeCount = 200;
    const nodes = [];
    const nodePos = new Float32Array(nodeCount * 3);
    const nodeCol = new Float32Array(nodeCount * 3);
    const cNodeA = new THREE.Color('#38bdf8');
    const cNodeB = new THREE.Color('#fde68a');
    const cNodeC = new THREE.Color('#fb923c');

    for (let i = 0; i < nodeCount; i += 1) {
      const r = 1.5 + Math.pow(rand(), 0.6) * 20.5;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const v = new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
      nodes.push(v);
      nodePos[i * 3] = v.x;
      nodePos[i * 3 + 1] = v.y;
      nodePos[i * 3 + 2] = v.z;
      const mc = i % 3 === 0 ? cNodeA : i % 3 === 1 ? cNodeB : cNodeC;
      nodeCol[i * 3] = mc.r;
      nodeCol[i * 3 + 1] = mc.g;
      nodeCol[i * 3 + 2] = mc.b;
    }

    const linePts = [];
    for (let i = 0; i < nodeCount; i += 1) {
      let links = 0;
      for (let j = i + 1; j < nodeCount && links < 4; j += 1) {
        if (nodes[i].distanceTo(nodes[j]) < 7.2) {
          linePts.push(nodes[i], nodes[j]);
          links += 1;
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.24 });
    lineMat.userData.baseOpacity = 0.24;
    group.add(new THREE.LineSegments(lineGeo, lineMat));

    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
    nodeGeo.setAttribute('color', new THREE.BufferAttribute(nodeCol, 3));
    group.add(new THREE.Points(nodeGeo, new THREE.PointsMaterial({
      size: 0.85,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })));

    // Punto central "Aquí estamos (Laniakea)"
    const hereDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    group.add(hereDot);

    // Esfera de plasma CMB de doble cara (Planck Clásico)
    const cmbTex = makeCmbPlasmaTexture(0, true);
    const cmbBack = new THREE.Mesh(
      new THREE.SphereGeometry(24.5, 48, 36),
      new THREE.MeshBasicMaterial({
        map: cmbTex,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      })
    );
    cmbBack.material.userData.baseOpacity = 0.84;
    group.add(cmbBack);

    const cmbFront = new THREE.Mesh(
      new THREE.SphereGeometry(24.6, 48, 36),
      new THREE.MeshBasicMaterial({
        map: cmbTex,
        side: THREE.FrontSide,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    cmbFront.material.userData.baseOpacity = 0.34;
    cmbFront.material.userData.isCmbFront = true;
    group.add(cmbFront);

    const cmbCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture('#fb923c', 3.0, 0.38),
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cmbCorona.scale.set(66, 66, 1);
    cmbCorona.material.userData.baseOpacity = 0.55;
    group.add(cmbCorona);

    const cmbAnchor = new THREE.Object3D();
    cmbAnchor.position.set(17.5, 11.2, 13.0);
    group.add(cmbAnchor);

    landmarks.push(
      { layer: 5, id: 'lm_here', name: 'Aquí estamos', subtitle: 'Laniakea · Centro de observación', fact: 'Todo observador en el cosmos se ve en el centro de su propia esfera observable.', color: '#ffffff', getObject: () => hereDot },
      { layer: 5, id: 'lm_cmb', name: 'Horizonte CMB', subtitle: 'Esfera de plasma · ~93B AL', fact: 'Fluctuaciones cuánticas de temperatura (azul frío / ámbar caliente) tras el Big Bang.', color: '#fb923c', getObject: () => cmbAnchor }
    );

    registerMaterialFade(group);
    return { group, data: { cmbBack, cmbFront, cmbCorona } };
  }

  // Capa 6: Multiverso casi infinito de bolas de plasma (MUY separadas, sin encimarse)
  function buildLayerMultiverse() {
    const group = new THREE.Group();
    const rand = seededRandom(606);
    const bubbles = [];

    const sharedHeroGeo = new THREE.SphereGeometry(1, 32, 24);
    const sharedMidGeo = new THREE.SphereGeometry(1, 16, 12);
    const paletteMats = PLASMA_PALETTES.map((pal, idx) => ({
      mat: new THREE.MeshBasicMaterial({ map: makeCmbPlasmaTexture(idx, idx === 0), transparent: true, opacity: 0.96 }),
      glowTex: makeExponentialGlowTexture(pal.glow, 3.0, 0.5),
      color: pal.glow,
      name: pal.name,
    }));

    // Nivel 1: 37 universos plasma héroes (Nuestro Universo + 36 vecinos bien separados)
    const placed = [];
    const addBubble = (pos, rad, palIdx, isOurs, isHero) => {
      const bGroup = new THREE.Group();
      bGroup.position.copy(pos);

      const pMat = paletteMats[palIdx];
      const sphere = new THREE.Mesh(isHero ? sharedHeroGeo : sharedMidGeo, pMat.mat);
      sphere.scale.setScalar(rad);
      sphere.rotation.set(rand() * Math.PI, rand() * Math.PI, 0);
      bGroup.add(sphere);

      if (isHero) {
        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: pMat.glowTex,
            transparent: true,
            opacity: isOurs ? 0.8 : 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glow.scale.set(rad * 3.1, rad * 3.1, 1);
        glow.material.userData.baseOpacity = isOurs ? 0.8 : 0.55;
        bGroup.add(glow);
      }

      group.add(bGroup);
      placed.push({ pos: pos.clone(), rad });
      bubbles.push({
        group: bGroup,
        sphere,
        basePos: pos.clone(),
        baseRad: rad,
        phase: rand() * Math.PI * 2,
        rotSpeed: (rand() - 0.5) * 0.14,
        isOurs,
      });
      return bGroup;
    };

    const ourGroup = addBubble(new THREE.Vector3(0, 0, 0), 3.2, 0, true, true);
    landmarks.push({
      layer: 6,
      id: 'lm_our_uni',
      name: 'Nuestro Universo',
      subtitle: 'Planck CMB · 93B AL',
      fact: 'Nuestro universo observable flotando en el vacío cuántico inflacionario.',
      color: '#fb923c',
      getObject: () => ourGroup,
    });

    let minGap = Infinity;
    let attempts = 0;
    while (placed.length < 37 && attempts < 5000) {
      attempts += 1;
      const rad = 2.0 + rand() * 2.4;
      const dist = 28 + Math.pow(rand(), 0.72) * 124;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const pos = new THREE.Vector3(dist * Math.sin(ph) * Math.cos(th), dist * Math.cos(ph), dist * Math.sin(ph) * Math.sin(th));
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        const d = pos.distanceTo(placed[j].pos);
        const minReq = (rad + placed[j].rad) * 3.4 + 12.0;
        if (d < minReq) { ok = false; break; }
      }
      if (!ok) continue;
      for (let j = 0; j < placed.length; j += 1) {
        const gap = pos.distanceTo(placed[j].pos) - rad - placed[j].rad;
        if (gap < minGap) minGap = gap;
      }
      const palIdx = 1 + (placed.length % (paletteMats.length - 1));
      const bg = addBubble(pos, rad, palIdx, false, true);
      if (placed.length === 3 || placed.length === 8 || placed.length === 14) {
        landmarks.push({
          layer: 6,
          id: 'lm_uni_' + placed.length,
          name: `Universo #${placed.length}`,
          subtitle: `Plasma · ${paletteMats[palIdx].name}`,
          fact: 'Universo burbuja separado por inflación eterna; posibles constantes físicas distintas.',
          color: paletteMats[palIdx].color,
          getObject: () => bg,
        });
      }
    }

    const heroCount = placed.length;

    // Nivel 2: 140 universos de media distancia (165..400 u), sin solapamiento
    let midCount = 0;
    attempts = 0;
    while (midCount < 140 && attempts < 6000) {
      attempts += 1;
      const rad = 1.6 + rand() * 3.0;
      const dist = 165 + rand() * 235;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const pos = new THREE.Vector3(dist * Math.sin(ph) * Math.cos(th), dist * Math.cos(ph), dist * Math.sin(ph) * Math.sin(th));
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        if (pos.distanceTo(placed[j].pos) < (rad + placed[j].rad) * 2.4 + 10.0) { ok = false; break; }
      }
      if (!ok) continue;
      const palIdx = 1 + (midCount % (paletteMats.length - 1));
      addBubble(pos, rad, palIdx, false, false);
      midCount += 1;
    }

    // Nivel 3: 2,600 universos lejanos (340..1200 u) para efecto océano casi infinito
    const farCount = 2600;
    const fPos = new Float32Array(farCount * 3);
    const fCol = new Float32Array(farCount * 3);
    for (let i = 0; i < farCount; i += 1) {
      const dist = 340 + Math.pow(rand(), 0.78) * 860;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      fPos[i * 3] = dist * Math.sin(ph) * Math.cos(th);
      fPos[i * 3 + 1] = dist * Math.cos(ph);
      fPos[i * 3 + 2] = dist * Math.sin(ph) * Math.sin(th);
      const pc = new THREE.Color(PLASMA_PALETTES[i % PLASMA_PALETTES.length].glow);
      const br = 0.48 + rand() * 0.52;
      fCol[i * 3] = pc.r * br;
      fCol[i * 3 + 1] = pc.g * br;
      fCol[i * 3 + 2] = pc.b * br;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
    group.add(new THREE.Points(fGeo, new THREE.PointsMaterial({
      size: 6.2,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })));

    multiverseStats = {
      heroCount,
      midCount,
      farCount,
      minSurfaceGap: Number.isFinite(minGap) ? Number(minGap.toFixed(2)) : 0,
    };

    registerMaterialFade(group);
    return { group, data: { bubbles } };
  }

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas || !window.THREE) return false;

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x02050c, 1);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.08, 3500);

    const ambient = new THREE.AmbientLight(0xdbeafe, 0.78);
    scene.add(ambient);
    sunDirLight = new THREE.DirectionalLight(0xfff7e6, 1.55);
    sunDirLight.position.set(22, 16, 18);
    scene.add(sunDirLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.42);
    rimLight.position.set(-22, -12, -18);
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
    if (cameraMode === 'free') {
      freeYaw += (freeTargetYaw - freeYaw) * 0.16;
      freePitch += (freeTargetPitch - freePitch) * 0.16;
      freePos.lerp(freeTargetPos, 0.16);
      const cp = Math.cos(freePitch);
      const dir = new THREE.Vector3(
        cp * Math.sin(freeYaw),
        Math.sin(freePitch),
        cp * Math.cos(freeYaw)
      );
      camera.position.copy(freePos);
      camera.lookAt(freePos.clone().add(dir));
      return;
    }

    yaw += (targetYaw - yaw) * 0.14;
    pitch += (targetPitch - pitch) * 0.14;
    distance += (targetDistance - distance) * 0.14;
    panOffset.lerp(targetPanOffset, 0.14);

    if (focusedLmId) {
      const lm = landmarks.find((l) => l.id === focusedLmId);
      if (lm && layers[lm.layer] && layers[lm.layer].visible) {
        const wp = new THREE.Vector3();
        lm.getObject().getWorldPosition(wp);
        targetPanOffset.copy(wp);
      }
    }

    const cp = Math.cos(pitch);
    camera.position.set(
      panOffset.x + distance * cp * Math.sin(yaw),
      panOffset.y + distance * Math.sin(pitch),
      panOffset.z + distance * cp * Math.cos(yaw)
    );
    camera.lookAt(panOffset);
  }

  function setCameraMode(mode) {
    const next = mode === 'free' ? 'free' : 'guided';
    if (next === cameraMode) return;
    if (next === 'free') {
      freePos.copy(camera.position);
      freeTargetPos.copy(camera.position);
      const lookDir = new THREE.Vector3().subVectors(panOffset, camera.position).normalize();
      freeYaw = Math.atan2(lookDir.x, lookDir.z);
      freePitch = clamp(Math.asin(clamp(lookDir.y, -1, 1)), -1.45, 1.45);
      freeTargetYaw = freeYaw;
      freeTargetPitch = freePitch;
      focusedLmId = null;
    } else {
      targetPanOffset.set(0, 0, 0);
      focusedLmId = null;
    }
    cameraMode = next;
  }

  function getCameraMode() {
    return cameraMode;
  }

  function orbitBy(dx, dy) {
    if (cameraMode === 'free') {
      freeTargetYaw -= dx * 0.0052;
      freeTargetPitch = clamp(freeTargetPitch - dy * 0.0052, -1.45, 1.45);
    } else {
      targetYaw -= dx * 0.0068;
      targetPitch = clamp(targetPitch + dy * 0.0065, -1.42, 1.42);
    }
  }

  function panBy(dx, dy) {
    const factor = distance * 0.0014;
    if (cameraMode === 'free') {
      const fwd = new THREE.Vector3(Math.sin(freeYaw), 0, Math.cos(freeYaw));
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      freeTargetPos.addScaledVector(right, -dx * factor * 2.5);
      freeTargetPos.y += dy * factor * 2.5;
    } else {
      focusedLmId = null;
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      targetPanOffset.addScaledVector(right, -dx * factor);
      targetPanOffset.y += dy * factor;
    }
  }

  function moveFree(forward, right, up, dt, boost) {
    if (cameraMode !== 'free') return;
    const speed = (boost ? 64 : 22) * dt;
    const cp = Math.cos(freeTargetPitch);
    const fwd = new THREE.Vector3(cp * Math.sin(freeTargetYaw), Math.sin(freeTargetPitch), cp * Math.cos(freeTargetYaw)).normalize();
    const rgt = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    freeTargetPos.addScaledVector(fwd, forward * speed);
    freeTargetPos.addScaledVector(rgt, right * speed);
    freeTargetPos.y += up * speed;
  }

  function dollyFree(delta) {
    if (cameraMode !== 'free') return;
    const cp = Math.cos(freeTargetPitch);
    const fwd = new THREE.Vector3(cp * Math.sin(freeTargetYaw), Math.sin(freeTargetPitch), cp * Math.cos(freeTargetYaw)).normalize();
    freeTargetPos.addScaledVector(fwd, -delta * 0.06);
  }

  function focusLandmark(lmId) {
    const lm = landmarks.find((l) => l.id === lmId);
    if (!lm) return false;
    const wp = new THREE.Vector3();
    lm.getObject().getWorldPosition(wp);
    if (cameraMode === 'free') {
      const dir = new THREE.Vector3().subVectors(freeTargetPos, wp);
      if (dir.lengthSq() < 0.01) dir.set(0.4, 0.3, 1);
      dir.normalize();
      freeTargetPos.copy(wp).addScaledVector(dir, 14);
      const look = new THREE.Vector3().subVectors(wp, freeTargetPos).normalize();
      freeTargetYaw = Math.atan2(look.x, look.z);
      freeTargetPitch = clamp(Math.asin(clamp(look.y, -1, 1)), -1.45, 1.45);
    } else {
      focusedLmId = lmId;
      targetPanOffset.copy(wp);
    }
    return true;
  }

  function resetCamera() {
    focusedLmId = null;
    if (cameraMode === 'free') {
      freeTargetPos.set(0, 14, 34);
      freeTargetYaw = Math.PI;
      freeTargetPitch = -0.38;
    } else {
      targetYaw = 0.65;
      targetPitch = 0.38;
      targetDistance = 36;
      targetPanOffset.set(0, 0, 0);
    }
  }

  function setShowGuides(flag) {
    showGuides = Boolean(flag);
  }

  function applyLayerFade(group, fade, cmbFrontOpacity) {
    if (fade <= 0.012) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.traverse((child) => {
      if (!child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        const base = m.userData.isCmbFront && cmbFrontOpacity !== undefined
          ? cmbFrontOpacity
          : (typeof m.userData.baseOpacity === 'number' ? m.userData.baseOpacity : 1);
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

    // Animaciones de cada capa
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
      d1.kuiper.rotation.y = simTime * 0.025 * rotation;
      d1.plutoPivot.rotation.y = simTime * 0.032 * rotation;
      d1.charon.position.set(Math.cos(simTime * 1.1) * 0.46, 0.04, Math.sin(simTime * 1.1) * 0.46);
      d1.planets.forEach((p) => {
        const ang = p.def.angle + simTime * p.def.speed * 0.32 * rotation;
        p.root.position.set(Math.cos(ang) * p.def.r, 0, Math.sin(ang) * p.def.r);
        p.mesh.rotation.y = simTime * 0.45 * rotation;
        if (p.def.id === 'earth_s') {
          d1.earthLocalPos.copy(p.root.position);
        }
        p.moons.forEach((m) => {
          const ma = m.def.phase + simTime * m.def.speed * 0.45 * rotation;
          m.mesh.position.set(Math.cos(ma) * m.def.r, 0, Math.sin(ma) * m.def.r);
        });
      });
      // En Capa 0, el Sol ilumina a la Tierra desde su dirección orbital real
      if (sunDirLight && logScale < 0.9) {
        const dir = d1.earthLocalPos.clone().negate().normalize();
        sunDirLight.position.set(dir.x * 40, 12, dir.z * 40);
      } else if (sunDirLight) {
        sunDirLight.position.set(22, 16, 18);
      }
    }

    const d3 = layerData[3];
    const solGalRot = new THREE.Vector3(10.8, 0.15, 4.75);
    if (d3) {
      d3.spinGroup.rotation.y = simTime * 0.045 * rotation;
      d3.solRing.rotation.z = simTime * 0.7;
      solGalRot.copy(d3.solGalLocal).applyAxisAngle(new THREE.Vector3(0, 1, 0), d3.spinGroup.rotation.y);
    }

    const d4 = layerData[4];
    if (d4) {
      d4.discs.forEach((disc, i) => {
        disc.rotation.y += dt * (playing ? 0.07 * rotation * speed : 0) * (i % 2 === 0 ? 1 : -1);
      });
    }

    const d5 = layerData[5];
    if (d5) {
      const pulse = 1 + (expansion - 1) * 0.12 + Math.sin(simTime * 0.35) * 0.014;
      d5.cmbBack.scale.setScalar(pulse);
      d5.cmbFront.scale.setScalar(pulse);
      d5.cmbBack.rotation.y = simTime * 0.012 * rotation;
      d5.cmbFront.rotation.y = simTime * 0.012 * rotation;
    }

    const d6 = layerData[6];
    if (d6) {
      const stretch = 1 + (expansion - 1) * 0.2 + (darkEnergy - 1) * 0.22;
      d6.bubbles.forEach((b) => {
        const drift = Math.sin(simTime * 0.35 + b.phase) * 0.04 * darkEnergy;
        b.group.position.copy(b.basePos).multiplyScalar(Math.max(0.75, stretch + drift));
        b.sphere.rotation.y = simTime * (b.rotSpeed || 0.05) * rotation;
        b.group.scale.setScalar(Math.max(0.65, 1 + (darkEnergy - 1) * 0.12));
      });
    }

    // Cálculo de escalas y anclajes jerárquicos reales
    const scales = [];
    for (let i = 0; i < LAYER_COUNT; i += 1) {
      scales[i] = clamp(Math.pow(10, (i - logScale) * SCALE_EXP), 0.001, 420);
      layers[i].position.set(0, 0, 0);
    }

    // Anclaje Tierra (Capa 0) ↔ Órbita terrestre en Sistema Solar (Capa 1)
    if (d1 && logScale < 1.1) {
      const t01 = smoothstep(0.08, 0.88, logScale);
      layers[1].position.copy(d1.earthLocalPos).multiplyScalar(-(1 - t01) * scales[1]);
      layers[0].position.copy(d1.earthLocalPos).multiplyScalar(t01 * scales[1]);
    }

    // Anclaje Vecindario Estelar (Capa 2) ↔ Brazo de Orión en Vía Láctea (Capa 3)
    if (d3 && logScale > 1.7 && logScale < 3.2) {
      const t23 = smoothstep(2.08, 2.92, logScale);
      layers[3].position.copy(solGalRot).multiplyScalar(-(1 - t23) * scales[3]);
      layers[2].position.copy(solGalRot).multiplyScalar(t23 * scales[3]);
    }

    // Anclaje Vía Láctea (Capa 3) ↔ Borde del lóbulo de Virgo en Laniakea (Capa 4)
    if (d4 && logScale > 2.7 && logScale < 4.2) {
      const t34 = smoothstep(3.08, 3.92, logScale);
      layers[4].position.copy(d4.mwLanPos).multiplyScalar(-(1 - t34) * scales[4]);
      layers[3].position.copy(d4.mwLanPos).multiplyScalar(t34 * scales[4]);
    }

    // Ventanas de fundido limpias (evitan halos gigantes encimados)
    const fades = [
      1 - smoothstep(0.18, 0.72, logScale), // 0: Tierra-Luna
      smoothstep(0.12, 0.65, logScale) * (1 - smoothstep(1.22, 1.82, logScale)), // 1: Sistema Solar
      smoothstep(1.22, 1.88, logScale) * (1 - smoothstep(2.12, 2.75, logScale)), // 2: Estrellas
      smoothstep(2.18, 2.78, logScale) * (1 - smoothstep(3.22, 3.85, logScale)), // 3: Vía Láctea
      smoothstep(3.18, 3.78, logScale) * (1 - smoothstep(4.22, 4.85, logScale)), // 4: Laniakea
      smoothstep(4.2, 4.82, logScale) * (1 - smoothstep(5.32, 5.92, logScale)),  // 5: Universo Observable
      smoothstep(5.22, 5.82, logScale), // 6: Multiverso
    ];

    const cmbFrontOpacity = 0.26 + smoothstep(5.0, 5.55, logScale) * 0.68;

    for (let i = 0; i < LAYER_COUNT; i += 1) {
      const expFactor = i >= 4 ? 1 + (expansion - 1) * 0.08 : 1;
      layers[i].scale.setScalar(clamp(scales[i] * expFactor, 0.001, 420));
      applyLayerFade(layers[i], fades[i], i === 5 ? cmbFrontOpacity : undefined);
    }

    if (bgStars) {
      bgStars.rotation.y = simTime * 0.003 * rotation + logScale * 0.14;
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
      if (rel > 0.62) continue;
      if (!layers[lm.layer] || !layers[lm.layer].visible) continue;
      const obj = lm.getObject();
      if (!obj) continue;
      obj.getWorldPosition(v);
      v.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
      out.push({
        id: lm.id,
        name: lm.name,
        subtitle: lm.subtitle,
        fact: lm.fact,
        color: lm.color,
        x: sx,
        y: sy,
        alpha: clamp(1 - rel / 0.62, 0, 1),
      });
    }
    return out;
  }

  function exportPngDataUrl() {
    if (!canvas) return '';
    return canvas.toDataURL('image/png');
  }

  function getCameraState() {
    return { mode: cameraMode, yaw: targetYaw, pitch: targetPitch, distance: targetDistance, logScale: lastLogScale };
  }

  function getMultiverseLayoutStats() {
    return { ...multiverseStats };
  }

  return {
    init,
    resize,
    render,
    orbitBy,
    panBy,
    moveFree,
    dollyFree,
    focusLandmark,
    setCameraMode,
    getCameraMode,
    resetCamera,
    setShowGuides,
    projectLandmarks,
    exportPngDataUrl,
    getCameraState,
    getMultiverseLayoutStats,
  };
})();
