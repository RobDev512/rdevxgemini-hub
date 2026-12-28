/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · MOTOR 3D THREE.JS (window.COSMOS_SCENE3D)
 * - 7 capas con anclaje jerárquico real + handoff 1:1 Universo↔Multiverso
 * - Raycaster 3D + fallback pantalla (clic en cualquier planeta, luna,
 *   enano, estrella, Nube de Oort, Sagitario A*, galaxia o universo)
 * - Frustum culling + LOD por distancia en tiempo real (THREE.Frustum)
 * - Sagitario A* estilo Gargantua explorable + Estrella S2
 * - Nube de Oort realista (3,200 partículas heladas, cero wireframe)
 * - 24 estrellas con texturas espectrales fbm3 + exoplanetas TRAPPIST-1
 * - Laniakea (22,000 galaxias + 260 ríos) + Red Cósmica orgánica (14,000)
 * - Multiverso: 12 paletas, 110 héroes + 420 medios + 6,000 lejanos
 * =========================================================================
 */
window.COSMOS_SCENE3D = (function () {
  'use strict';

  const LAYER_COUNT = 7;
  const SCALE_EXP = 1.55;
  const UNI_EXP = 0.88;
  const HANDOFF_LOG_SCALE = 5.62;
  const OUR_UNI_BASE_R = 24.5 / Math.pow(10, UNI_EXP); // 3.231 (match exacto 1:1 con CMB r=24.5)

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let bgStars = null;
  let sunDirLight = null;
  let raycaster = null;
  let frustum = null;
  let projScreenMatrix = null;
  let selectionRing = null;

  const layers = [];
  const layerData = [];
  const landmarks = [];
  const pickables = [];
  const cullables = [];
  const pickInfoById = new Map();

  // Estado de cámara dual
  let cameraMode = 'guided';
  let yaw = 0.65;
  let pitch = 0.38;
  let distance = 36;
  let targetYaw = 0.65;
  let targetPitch = 0.38;
  let targetDistance = 36;
  const panOffset = new THREE.Vector3(0, 0, 0);
  const targetPanOffset = new THREE.Vector3(0, 0, 0);

  const freePos = new THREE.Vector3(0, 14, 34);
  const freeTargetPos = new THREE.Vector3(0, 14, 34);
  let freeYaw = Math.PI;
  let freePitch = -0.38;
  let freeTargetYaw = Math.PI;
  let freeTargetPitch = -0.38;

  let simTime = 0;
  let lastLogScale = 1.0;
  let showGuides = true;
  let focusedLmId = null;
  let selectedPickId = null;

  const texCache = {};
  let multiverseStats = { heroCount: 0, midCount: 0, farCount: 0, minSurfaceGap: 0 };
  let renderStats = { visiblePickables: 0, totalPickables: 0, culledCount: 0 };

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

  function registerPickable(mesh, info, showLabel) {
    if (!mesh || !info || !info.id) return;
    mesh.userData = mesh.userData || {};
    mesh.userData.pickInfo = info;
    pickables.push(mesh);
    pickInfoById.set(info.id, info);
    if (showLabel) {
      landmarks.push({
        layer: info.layer,
        id: info.id,
        name: info.name,
        subtitle: info.subtitle,
        fact: info.fact,
        color: info.color,
        inspectDist: info.inspectDist || 12,
        getObject: info.getObject,
      });
    }
  }

  function registerCullable(obj, radius, maxDist) {
    if (!obj) return;
    cullables.push({ obj, radius: radius || 1, maxDist: maxDist || 99999 });
  }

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

  // Cruz de difracción óptica sutil para el Sol en el centro de la Nube de Oort
  function makeDiffractionCrossTexture(hexColor) {
    const key = `diff_${hexColor}`;
    if (texCache[key]) return texCache[key];
    const [r, gr, b] = parseHexRgb(hexColor || '#fff9db');
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 48);
    grad.addColorStop(0, `rgba(255,255,255,1)`);
    grad.addColorStop(0.18, `rgba(${r},${gr},${b},0.75)`);
    grad.addColorStop(0.65, `rgba(${r},${gr},${b},0.12)`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    // Spikes diagonales tenues
    g.strokeStyle = `rgba(${r},${gr},${b},0.48)`;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(18, 18); g.lineTo(110, 110);
    g.moveTo(110, 18); g.lineTo(18, 110);
    g.stroke();
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  // Textura procedural granulada por clase espectral (M, K, G, F, A, B, M_GIANT)
  const STAR_PALETTES = {
    M: ['#7f1d1d', '#dc2626', '#f97316', '#fde047'],
    M_GIANT: ['#450a0a', '#b91c1c', '#ea580c', '#fed7aa'],
    K: ['#7c2d12', '#ea580c', '#fbbf24', '#fef3c7'],
    G: ['#b45309', '#f59e0b', '#fde047', '#fffbeb'],
    F: ['#ca8a04', '#fef08a', '#fef9c3', '#ffffff'],
    A: ['#38bdf8', '#bae6fd', '#e0f2fe', '#ffffff'],
    B: ['#1d4ed8', '#60a5fa', '#bae6fd', '#ffffff'],
  };

  function makeStarTexture(spectral) {
    const sp = STAR_PALETTES[spectral] ? spectral : 'G';
    const key = `star_${sp}`;
    if (texCache[key]) return texCache[key];
    const stopsRgb = STAR_PALETTES[sp].map(parseHexRgb);
    const w = 192;
    const h = 96;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    const d = img.data;
    const off = sp.charCodeAt(0) * 1.7;

    for (let y = 0; y < h; y += 1) {
      const lat = (y / h - 0.5) * Math.PI;
      const cl = Math.cos(lat);
      const sl = Math.sin(lat);
      for (let x = 0; x < w; x += 1) {
        const lon = (x / w) * Math.PI * 2;
        const nx = cl * Math.cos(lon);
        const ny = sl;
        const nz = cl * Math.sin(lon);
        const gran = fbm3(nx * 5.8 + off, ny * 5.8, nz * 5.8 - off, 4);
        const spot = fbm3(nx * 11.0 - off, ny * 11.0 + 1.3, nz * 11.0, 2);
        const v = clamp(gran * 0.95 + (spot < 0.36 ? -0.32 : (spot - 0.5) * 0.25), 0, 1);
        const [r, gr, b] = lerpColorRgb(stopsRgb, v);
        const idx = (y * w + x) * 4;
        d[idx] = r; d[idx + 1] = gr; d[idx + 2] = b; d[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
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
            r = 10 + depth * 28; gr = 48 + depth * 92; b = 122 + depth * 108;
          } else {
            const elev = (n - 0.51) / 0.49;
            if (elev < 0.35) { r = 40 + elev * 75; gr = 126 + elev * 85; b = 56 + elev * 20; }
            else if (elev < 0.68) { r = 118 + elev * 95; gr = 138 + elev * 48; b = 75 + elev * 32; }
            else { r = 198 + elev * 52; gr = 192 + elev * 50; b = 186 + elev * 54; }
          }
        } else if (kind === 'earth_clouds') {
          const n = fbm3(nx * 3.1 + 4.2, ny * 2.6 - 1.1, nz * 3.1 + 0.5, 4);
          r = 246; gr = 250; b = 255; a = Math.round(clamp((n - 0.53) * 3.2, 0, 1) * 225);
        } else if (kind === 'moon') {
          const n = fbm3(nx * 3.5 + 0.4, ny * 3.5, nz * 3.5 + 1.8, 4);
          const cr = fbm3(nx * 9.0, ny * 9.0, nz * 9.0, 2);
          const shade = 118 + n * 78 + (cr < 0.38 ? -30 : 0);
          r = shade; gr = shade + 2; b = shade + 6;
        } else if (kind === 'mercury') {
          const shade = 102 + fbm3(nx * 4.2 + 2.1, ny * 4.2, nz * 4.2 - 1.3, 4) * 86;
          r = shade + 6; gr = shade + 2; b = shade - 4;
        } else if (kind === 'venus') {
          const turb = (fbm3(nx * 2.8, ny * 4.6, nz * 2.8, 4) - 0.5) * 0.28;
          const swirl = Math.sin((ny + turb) * 10) * 0.5 + 0.5;
          r = 205 + swirl * 38; gr = 172 + swirl * 42; b = 112 + swirl * 36;
        } else if (kind === 'mars') {
          const n = fbm3(nx * 3.1 + 0.8, ny * 3.1 - 0.4, nz * 3.1 + 1.2, 4);
          if (Math.abs(ny) > 0.89 + (n - 0.5) * 0.1) { r = 232; gr = 224; b = 216; }
          else { r = 138 + n * 88; gr = 68 + n * 58; b = 42 + n * 34; }
        } else if (kind === 'sun') {
          const n = fbm3(nx * 5.0 + 0.2, ny * 5.0 + 0.5, nz * 5.0, 4);
          const spots = fbm3(nx * 11.0, ny * 11.0, nz * 11.0, 3);
          const t = clamp(n * 1.22 + (spots - 0.5) * 0.25, 0, 1);
          r = 255; gr = 112 + t * 138; b = 20 + Math.pow(t, 2.2) * 195;
        } else if (kind === 'jupiter') {
          const turb = (fbm3(nx * 3.2, ny * 8.0, nz * 3.2, 4) - 0.5) * 0.24;
          const band = Math.sin((ny + turb) * 21) * 0.5 + 0.5;
          r = 165 + band * 72; gr = 118 + band * 78; b = 82 + band * 60;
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
          r = 198 + band * 44; gr = 176 + band * 40; b = 128 + band * 42;
        } else if (kind === 'uranus') {
          const band = Math.sin(ny * 8) * 0.5 + 0.5;
          r = 124 + band * 34; gr = 208 + band * 26; b = 224 + band * 22;
        } else if (kind === 'neptune') {
          const turb = (fbm3(nx * 3.0, ny * 5.5, nz * 3.0, 3) - 0.5) * 0.16;
          const band = Math.sin((ny + turb) * 14) * 0.5 + 0.5;
          r = 38 + band * 42; gr = 82 + band * 68; b = 196 + band * 48;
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
        if (t < 0.04) alpha = 0;
        else if (t < 0.22) { r = 168; gr = 148; b = 118; alpha = 0.22 + 0.14 * Math.sin(t * 140); }
        else if (t < 0.58) { r = 238; gr = 216; b = 172; alpha = 0.92 * (0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 73)); }
        else if (t < 0.65) { alpha = 0.06; }
        else if (t < 0.91) { r = 218; gr = 198; b = 162; alpha = 0.68 * (0.86 + 0.14 * Math.sin(t * 190)) * (t > 0.84 && t < 0.86 ? 0.12 : 1); }
        else if (t > 0.955 && t < 0.978) { r = 240; gr = 226; b = 196; alpha = 0.45; }
      } else if (kind === 'jupiter') {
        r = 196; gr = 170; b = 138;
        alpha = Math.sin(t * Math.PI) * (0.28 + 0.18 * Math.sin(t * 48)) * (t < 0.25 ? 0.45 : 1);
      } else if (kind === 'uranus') {
        r = 148; gr = 216; b = 236;
        alpha = ((t > 0.14 && t < 0.18 ? 0.55 : 0) + (t > 0.34 && t < 0.38 ? 0.45 : 0) + (t > 0.56 && t < 0.6 ? 0.6 : 0) + (t > 0.72 && t < 0.76 ? 0.5 : 0) + (t > 0.88 && t < 0.94 ? 0.95 : 0)) * 0.85;
      } else if (kind === 'neptune') {
        r = 112; gr = 164; b = 244;
        alpha = ((t > 0.24 && t < 0.3 ? 0.45 : 0) + (t > 0.52 && t < 0.58 ? 0.6 : 0) + (t > 0.84 && t < 0.91 ? 0.9 : 0)) * 0.72;
      } else if (kind === 'accretion') {
        const glow = Math.pow(1 - t, 0.72);
        const streak = 0.72 + 0.28 * Math.sin(t * 62);
        r = 255;
        gr = Math.round(240 - t * 145);
        b = Math.round(180 * Math.pow(1 - t, 2.1));
        alpha = Math.min(1, glow * streak * 1.15) * (t < 0.05 ? t / 0.05 : 1);
      }

      g.fillStyle = `rgba(${r},${gr},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
      g.fillRect(x, 0, 1, 16);
    }

    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  // 12 paletas distintas de plasma para Nuestro Universo y el Multiverso
  const PLASMA_PALETTES = [
    { name: 'Planck Clásico', stops: ['#0b3c7c', '#1e88e5', '#7dd3fc', '#fde68a', '#f59e0b', '#dc2626'], glow: '#fb923c' },
    { name: 'Violeta-Magma', stops: ['#1e1b4b', '#5b21b6', '#a78bfa', '#f9a8d4', '#f43f5e', '#fbbf24'], glow: '#c084fc' },
    { name: 'Esmeralda-Solar', stops: ['#064e3b', '#059669', '#6ee7b7', '#fef08a', '#84cc16', '#f59e0b'], glow: '#34d399' },
    { name: 'Carmesí-Obsidiana', stops: ['#2a0612', '#7f1d1d', '#ef4444', '#fb923c', '#fde047', '#fffbeb'], glow: '#f87171' },
    { name: 'Zafiro-Hielo', stops: ['#082f49', '#0369a1', '#22d3ee', '#e0f2fe', '#818cf8', '#f0abfc'], glow: '#38bdf8' },
    { name: 'Ámbar-Oro', stops: ['#451a03', '#b45309', '#f59e0b', '#fef08a', '#fed7aa', '#ea580c'], glow: '#fbbf24' },
    { name: 'Turquesa-Coral', stops: ['#042f2e', '#0d9488', '#5eead4', '#fecdd3', '#fb7185', '#f43f5e'], glow: '#2dd4bf' },
    { name: 'Amatista-Neón', stops: ['#2e1065', '#6d28d9', '#c084fc', '#67e8f9', '#38bdf8', '#f472b6'], glow: '#e879f9' },
    { name: 'Jade-Cobre', stops: ['#052e16', '#15803d', '#4ade80', '#fed7aa', '#c2410c', '#fde047'], glow: '#4ade80' },
    { name: 'Cobalto-Rosa', stops: ['#0f172a', '#1d4ed8', '#60a5fa', '#f9a8d4', '#ec4899', '#fdf2f8'], glow: '#f472b6' },
    { name: 'Ocre-Índigo', stops: ['#1e1b4b', '#3730a3', '#818cf8', '#fdba74', '#ea580c', '#fef9c3'], glow: '#818cf8' },
    { name: 'Plasma-Marfil', stops: ['#1c1917', '#57534e', '#a8a29e', '#fde68a', '#fb923c', '#ffffff'], glow: '#fde68a' },
  ];

  function makeCmbPlasmaTexture(paletteIdx, highRes) {
    const key = `cmb_${paletteIdx}_${highRes ? 'hi' : 'lo'}`;
    if (texCache[key]) return texCache[key];
    const pal = PLASMA_PALETTES[paletteIdx % PLASMA_PALETTES.length];
    const stopsRgb = pal.stops.map(parseHexRgb);
    const w = highRes ? 320 : 160;
    const h = highRes ? 160 : 80;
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
        const n1 = fbm3(nx * 5.2 + seedOff, ny * 5.2 - seedOff * 0.4, nz * 5.2 + seedOff * 0.7, 4);
        const n2 = fbm3(nx * 14.5 - seedOff, ny * 14.5 + 3.2, nz * 14.5 - 2.1, 2);
        const val = clamp((n1 * 0.72 + n2 * 0.28 - 0.22) / 0.58, 0, 1);
        const [r, gr, b] = lerpColorRgb(stopsRgb, val);
        const idx = (y * w + x) * 4;
        d[idx] = r; d[idx + 1] = gr; d[idx + 2] = b; d[idx + 3] = 255;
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
    const count = 4200;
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
      const r = 650 + rand() * 1450;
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
    bgStars = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 2.5,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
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
        emissiveIntensity: 0.25,
      })
    );
    earth.rotation.z = 0.409;
    group.add(earth);

    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(3.92, 40, 28),
      new THREE.MeshStandardMaterial({ map: makePlanetTexture('earth_clouds'), transparent: true, opacity: 0.88, depthWrite: false })
    );
    clouds.material.userData.baseOpacity = 0.88;
    group.add(clouds);

    const atmo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#38bdf8', 3.4, 0.58),
      transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    atmo.scale.set(12.2, 12.2, 1);
    atmo.material.userData.baseOpacity = 0.75;
    group.add(atmo);

    const moonOrbitR = 13.5;
    group.add(makeOrbitRing(moonOrbitR, 0x38bdf8, 0.35));

    const moonPivot = new THREE.Group();
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.04, 32, 24),
      new THREE.MeshStandardMaterial({ map: makePlanetTexture('moon'), roughness: 0.92, metalness: 0.02 })
    );
    moon.position.set(moonOrbitR, 0.4, 0);
    moonPivot.add(moon);
    group.add(moonPivot);

    const leoRing = makeOrbitRing(6.1, 0x67e8f9, 0.2);
    leoRing.rotation.x = 0.24;
    group.add(leoRing);

    registerPickable(earth, {
      layer: 0, id: 'lm_earth', name: 'Tierra', subtitle: '12,742 km · 3.ª órbita solar',
      fact: 'Su campo magnético y atmósfera protegen la vida; vista real respecto al Sol.',
      color: '#38bdf8', inspectDist: 16, getObject: () => earth,
    }, true);
    registerPickable(moon, {
      layer: 0, id: 'lm_moon', name: 'Luna', subtitle: '3,475 km · 384,400 km de distancia',
      fact: 'Se aleja de la Tierra unos 3.8 cm cada año debido a las fuerzas de marea.',
      color: '#cbd5e1', inspectDist: 6.5, getObject: () => moon,
    }, true);

    registerMaterialFade(group);
    return { group, data: { earth, clouds, moonPivot, moon } };
  }

  // Capa 1: Sistema Solar Completo (8 planetas, 4 anillos, 20 lunas, 4 enanos, 2 cinturones)
  function buildLayerSolarSystem() {
    const group = new THREE.Group();
    const defs = (window.COSMOS_SCALES && window.COSMOS_SCALES.SOLAR_PLANETS) || [];
    const dwarfs = (window.COSMOS_SCALES && window.COSMOS_SCALES.DWARF_PLANETS) || [];

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(2.55, 48, 32),
      new THREE.MeshBasicMaterial({ map: makePlanetTexture('sun') })
    );
    group.add(sun);

    const coronaInner = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#fff7d6', 2.6, 0.82),
      transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    coronaInner.scale.set(9.2, 9.2, 1);
    coronaInner.material.userData.baseOpacity = 0.88;
    group.add(coronaInner);

    const coronaOuter = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#fb923c', 3.4, 0.42),
      transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    coronaOuter.scale.set(17.5, 17.5, 1);
    coronaOuter.material.userData.baseOpacity = 0.65;
    group.add(coronaOuter);

    registerPickable(sun, {
      layer: 1, id: 'lm_sun', name: 'Sol', subtitle: '1.39M km · Estrella G2V',
      fact: 'Concentra el 99.86% de la masa del Sistema Solar.',
      color: '#fde047', inspectDist: 10, getObject: () => sun,
    }, true);

    const planets = [];
    const earthLocalPos = new THREE.Vector3(9.8, 0, 0);

    defs.forEach((pd) => {
      group.add(makeOrbitRing(pd.r, pd.id === 'earth_s' ? 0x38bdf8 : 0x94a3b8, pd.id === 'earth_s' ? 0.34 : 0.2));

      const planetRoot = new THREE.Group();
      planetRoot.position.set(Math.cos(pd.angle) * pd.r, 0, Math.sin(pd.angle) * pd.r);
      group.add(planetRoot);

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = pd.tilt || 0;
      planetRoot.add(tiltGroup);

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.size, 32, 24),
        new THREE.MeshStandardMaterial({
          map: makePlanetTexture(pd.tex), roughness: 0.68,
          emissive: new THREE.Color(pd.color), emissiveIntensity: 0.14,
        })
      );
      tiltGroup.add(mesh);
      if (pd.id === 'earth_s') earthLocalPos.copy(planetRoot.position);

      if (pd.rings) {
        const ringGeo = makeRadialRingGeometry(pd.size * pd.rings.inner, pd.size * pd.rings.outer, 96);
        const ringMat = new THREE.MeshBasicMaterial({
          map: makePlanetRingTexture(pd.rings.kind), side: THREE.DoubleSide,
          transparent: true, opacity: pd.rings.opacity, depthWrite: false,
        });
        ringMat.userData.baseOpacity = pd.rings.opacity;
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        tiltGroup.add(ring);
      }

      // Subgrupo de lunas (con frustum culling + LOD)
      const moonsGroup = new THREE.Group();
      tiltGroup.add(moonsGroup);
      const moonEntries = [];
      const notableMoons = ['s_luna', 's_io', 's_europa', 's_ganymede', 's_callisto', 's_titan', 's_enceladus', 's_titania', 's_triton'];
      (pd.moons || []).forEach((md) => {
        const mOrbit = makeOrbitRing(md.r, 0x94a3b8, 0.16, 48);
        mOrbit.rotation.x = md.inc || 0;
        moonsGroup.add(mOrbit);

        const pivot = new THREE.Group();
        pivot.rotation.x = md.inc || 0;
        const mMesh = new THREE.Mesh(
          new THREE.SphereGeometry(md.size, 16, 12),
          new THREE.MeshStandardMaterial({
            color: md.color, roughness: 0.85,
            emissive: new THREE.Color(md.color), emissiveIntensity: 0.14,
          })
        );
        mMesh.position.set(Math.cos(md.phase) * md.r, 0, Math.sin(md.phase) * md.r);
        pivot.add(mMesh);
        moonsGroup.add(pivot);
        moonEntries.push({ def: md, pivot, mesh: mMesh });

        // TODAS las 20 lunas son seleccionables por clic 3D
        registerPickable(mMesh, {
          layer: 1, id: 'lm_' + md.id, name: md.name, subtitle: `Luna de ${pd.name}`,
          fact: md.fact, color: md.color, inspectDist: Math.max(1.2, md.size * 18), getObject: () => mMesh,
        }, notableMoons.includes(md.id));
      });
      if (moonEntries.length > 0) {
        registerCullable(moonsGroup, 3.8, 120);
      }

      planets.push({ def: pd, root: planetRoot, mesh, moons: moonEntries });
      registerPickable(mesh, {
        layer: 1, id: 'lm_' + pd.id, name: pd.name,
        subtitle: `${pd.auLabel} · ${pd.moons.length} ${pd.moons.length === 1 ? 'luna' : 'lunas'} mayores`,
        fact: pd.fact, color: pd.color, inspectDist: Math.max(2.6, pd.size * 5.2), getObject: () => planetRoot,
      }, true);
    });

    // Cinturón Principal (1,100 asteroides)
    const rand = seededRandom(101);
    const astCount = 1100;
    const astPos = new Float32Array(astCount * 3);
    for (let i = 0; i < astCount; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 13.8 + rand() * 2.3;
      astPos[i * 3] = Math.cos(a) * r;
      astPos[i * 3 + 1] = (rand() - 0.5) * 0.72;
      astPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const astGeo = new THREE.BufferGeometry();
    astGeo.setAttribute('position', new THREE.BufferAttribute(astPos, 3));
    const belt = new THREE.Points(astGeo, new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.2, transparent: true, opacity: 0.62, depthWrite: false }));
    group.add(belt);

    // Cinturón de Kuiper (2,200 objetos helados)
    const kuiperCount = 2200;
    const kPos = new Float32Array(kuiperCount * 3);
    const kCol = new Float32Array(kuiperCount * 3);
    const iceA = new THREE.Color('#93c5fd');
    const iceB = new THREE.Color('#cbd5e1');
    for (let i = 0; i < kuiperCount; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 32.6 + rand() * 11.4;
      kPos[i * 3] = Math.cos(a) * r;
      kPos[i * 3 + 1] = (rand() - 0.5) * 3.1;
      kPos[i * 3 + 2] = Math.sin(a) * r;
      const mc = rand() > 0.45 ? iceA : iceB;
      kCol[i * 3] = mc.r; kCol[i * 3 + 1] = mc.g; kCol[i * 3 + 2] = mc.b;
    }
    const kGeo = new THREE.BufferGeometry();
    kGeo.setAttribute('position', new THREE.BufferAttribute(kPos, 3));
    kGeo.setAttribute('color', new THREE.BufferAttribute(kCol, 3));
    const kuiper = new THREE.Points(kGeo, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.56, depthWrite: false }));
    group.add(kuiper);

    // 4 Planetas enanos (Ceres, Plutón/Caronte, Makemake, Eris)
    const dwarfEntries = [];
    dwarfs.forEach((dw) => {
      const orb = makeOrbitRing(dw.r, 0x93c5fd, 0.18);
      orb.rotation.x = dw.inc || 0;
      group.add(orb);

      const pivot = new THREE.Group();
      pivot.rotation.x = dw.inc || 0;
      const root = new THREE.Group();
      root.position.set(dw.r * Math.cos(dw.angle), 0, dw.r * Math.sin(dw.angle));
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(dw.size, 18, 14),
        new THREE.MeshStandardMaterial({ color: dw.color, roughness: 0.85, emissive: dw.color, emissiveIntensity: 0.15 })
      );
      root.add(mesh);

      let charon = null;
      if (dw.hasCharon) {
        charon = new THREE.Mesh(
          new THREE.SphereGeometry(0.095, 12, 10),
          new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 })
        );
        charon.position.set(0.46, 0.04, 0);
        root.add(charon);
        registerPickable(charon, {
          layer: 1, id: 'lm_charon', name: 'Caronte', subtitle: 'Luna mayor de Plutón',
          fact: 'Tan grande respecto a Plutón que ambos orbitan un baricentro exterior.',
          color: '#94a3b8', inspectDist: 1.4, getObject: () => charon,
        }, false);
      }

      pivot.add(root);
      group.add(pivot);
      dwarfEntries.push({ def: dw, pivot, root, charon });
      registerPickable(mesh, {
        layer: 1, id: 'lm_' + dw.id, name: dw.name, subtitle: dw.auLabel,
        fact: dw.fact, color: dw.color, inspectDist: 2.2, getObject: () => root,
      }, dw.id === 'pluto' || dw.id === 'ceres');
    });

    const kuiperAnchor = new THREE.Object3D();
    kuiperAnchor.position.set(-37, 0, -10);
    group.add(kuiperAnchor);
    landmarks.push({
      layer: 1, id: 'lm_kuiper', name: 'Cinturón de Kuiper', subtitle: '30–50 UA · Objetos helados',
      fact: 'Segundo gran cinturón de cuerpos menores más allá de Neptuno.',
      color: '#93c5fd', inspectDist: 28, getObject: () => kuiperAnchor,
    });

    registerMaterialFade(group);
    return { group, data: { sun, planets, belt, kuiper, dwarfs: dwarfEntries, earthLocalPos } };
  }

  // Capa 2: Vecindario Estelar (24 estrellas espectrales fbm3 + Nube de Oort de partículas + exoplanetas)
  function buildLayerInterstellar() {
    const group = new THREE.Group();
    const stars = (window.COSMOS_SCALES && window.COSMOS_SCALES.NEARBY_STARS) || [];
    const lyScale = (window.COSMOS_SCALES && window.COSMOS_SCALES.LY_SCALE) || 1.35;
    const rand = seededRandom(202);

    // Nube de Oort realista estilo Jon Lomberg (3,200 partículas heladas azules/cian, CERO wireframe)
    const oortCount = 3200;
    const oortPos = new Float32Array(oortCount * 3);
    const oortCol = new Float32Array(oortCount * 3);
    const oortA = new THREE.Color('#38bdf8');
    const oortB = new THREE.Color('#0284c7');
    const oortC = new THREE.Color('#bae6fd');
    for (let i = 0; i < oortCount; i += 1) {
      // Concentración natural en cáscara esférica exterior r ≈ 1.45..2.35
      const r = 1.15 + Math.pow(rand(), 0.35) * 1.2;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      oortPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      oortPos[i * 3 + 1] = r * Math.cos(ph);
      oortPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const t = rand();
      const mc = t < 0.45 ? oortA : t < 0.8 ? oortB : oortC;
      const br = 0.35 + (r / 2.35) * 0.65;
      oortCol[i * 3] = mc.r * br; oortCol[i * 3 + 1] = mc.g * br; oortCol[i * 3 + 2] = mc.b * br;
    }
    const oortGeo = new THREE.BufferGeometry();
    oortGeo.setAttribute('position', new THREE.BufferAttribute(oortPos, 3));
    oortGeo.setAttribute('color', new THREE.BufferAttribute(oortCol, 3));
    const oortCloud = new THREE.Points(oortGeo, new THREE.PointsMaterial({
      size: 0.14, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    group.add(oortCloud);

    // Aura suave de la Nube de Oort + cruz óptica sutil del Sol en el centro
    const oortGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#0ea5e9', 2.4, 0.24),
      transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    oortGlow.scale.set(5.4, 5.4, 1);
    oortGlow.material.userData.baseOpacity = 0.6;
    group.add(oortGlow);

    const sunCross = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeDiffractionCrossTexture('#fef9c3'),
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sunCross.scale.set(1.5, 1.5, 1);
    sunCross.material.userData.baseOpacity = 0.95;
    group.add(sunCross);

    const oortHit = new THREE.Mesh(
      new THREE.SphereGeometry(2.25, 16, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    oortHit.material.userData.baseOpacity = 0;
    group.add(oortHit);
    registerPickable(oortHit, {
      layer: 2, id: 'lm_oort', name: 'Nube de Oort', subtitle: '~100,000 UA (~1.6 AL)',
      fact: 'Inmensa envoltura esférica de billones de núcleos cometarios helados que rodea al Sistema Solar.',
      color: '#38bdf8', inspectDist: 7.5, getObject: () => oortHit,
    }, false);

    // Anillos concéntricos de referencia (5, 10, 20, 40 AL)
    [5, 10, 20, 40].forEach((ly) => {
      group.add(makeOrbitRing(ly * lyScale, 0x38bdf8, 0.16, 96));
    });

    const rayPts = [];
    const companionPivots = [];
    const starMeshes = [];
    const prominentLabels = ['sol', 'proxima', 'barnard', 'sirius', 'epsilon_eri', 'procyon', 'tau_ceti', 'altair', 'vega', 'fomalhaut', 'pollux', 'arcturus', 'trappist1'];

    stars.forEach((st) => {
      const p = new THREE.Vector3(st.pos[0], st.pos[1], st.pos[2]);
      const stGroup = new THREE.Group();
      stGroup.position.copy(p);
      group.add(stGroup);

      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture(st.color, 2.7, 0.88),
        transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      const sc = st.id === 'sol' ? 1.45 : st.size * 3.4;
      spr.scale.set(sc, sc, 1);
      spr.material.userData.baseOpacity = 0.9;
      stGroup.add(spr);

      // Esfera suave 32×24 con textura espectral granulada fbm3 (NO bola plana low-poly)
      const rad = st.id === 'sol' ? 0.14 : st.size * 0.34;
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 32, 24),
        new THREE.MeshBasicMaterial({ map: makeStarTexture(st.spectral || 'G') })
      );
      stGroup.add(core);
      starMeshes.push(core);

      if (st.distLy > 0) {
        rayPts.push(new THREE.Vector3(0, 0, 0), p);
      }

      registerPickable(core, {
        layer: 2, id: 'lm_st_' + st.id, name: st.name,
        subtitle: st.distLy === 0 ? 'Centro local · Nube de Oort' : `${st.distLy} AL · ${st.type}`,
        fact: `${st.fact} Temperatura superficial: ~${st.tempK.toLocaleString('es-MX')} K.`,
        color: st.color, inspectDist: st.companions ? 3.2 : Math.max(1.8, rad * 6.5),
        getObject: () => core,
      }, prominentLabels.includes(st.id));

      // Exoplanetas o compañeras (con frustum culling + LOD)
      if (st.companions && st.companions.length) {
        const compGroup = new THREE.Group();
        stGroup.add(compGroup);
        st.companions.forEach((cp) => {
          compGroup.add(makeOrbitRing(cp.r, 0x94a3b8, 0.25, 48));
          const cMesh = new THREE.Mesh(
            new THREE.SphereGeometry(cp.size, 18, 14),
            new THREE.MeshStandardMaterial({ color: cp.color, roughness: 0.72, emissive: cp.color, emissiveIntensity: 0.25 })
          );
          cMesh.position.set(Math.cos(cp.phase) * cp.r, 0, Math.sin(cp.phase) * cp.r);
          compGroup.add(cMesh);
          companionPivots.push({ mesh: cMesh, def: cp });
          registerPickable(cMesh, {
            layer: 2, id: `lm_cp_${st.id}_${cp.name}`, name: `${st.name} ${cp.name}`,
            subtitle: `Compañero / Exoplaneta en ${st.name}`,
            fact: `Orbita alrededor de ${st.name} a ${st.distLy} años luz de la Tierra.`,
            color: cp.color, inspectDist: 1.4, getObject: () => cMesh,
          }, false);
        });
        registerCullable(compGroup, 2.2, 65);
      }
    });

    const rayGeo = new THREE.BufferGeometry().setFromPoints(rayPts);
    const rayMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.14 });
    rayMat.userData.baseOpacity = 0.14;
    rayMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(rayGeo, rayMat));

    // 3,500 estrellas de fondo de la burbuja local
    const dustCount = 3500;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const cols = [new THREE.Color('#67e8f9'), new THREE.Color('#e0f2fe'), new THREE.Color('#fde68a'), new THREE.Color('#c4b5fd'), new THREE.Color('#fed7aa')];
    for (let i = 0; i < dustCount; i += 1) {
      const r = 6 + Math.pow(rand(), 0.7) * 78;
      const a = rand() * Math.PI * 2;
      const h = (rand() - 0.5) * 44;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = h;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
      const c = cols[Math.floor(rand() * cols.length)];
      const br = 0.35 + rand() * 0.6;
      dustCol[i * 3] = c.r * br; dustCol[i * 3 + 1] = c.g * br; dustCol[i * 3 + 2] = c.b * br;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
    group.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({
      size: 0.38, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, depthWrite: false,
    })));

    registerMaterialFade(group);
    return { group, data: { oortCloud, starMeshes, companionPivots } };
  }

  // Capa 3: Vía Láctea luminosa (18,000 estrellas) + Sagitario A* estilo Gargantua explorable
  function buildLayerMilkyWay() {
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    const count = 18000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(303);

    const cCore = new THREE.Color('#fffbeb');
    const cBulge = new THREE.Color('#fcd34d');
    const cArmIn = new THREE.Color('#f5d0fe');
    const cArmMid = new THREE.Color('#7dd3fc');
    const cArmOut = new THREE.Color('#818cf8');
    const cNebula = new THREE.Color('#f472b6');

    const gauss = () => (rand() + rand() + rand() - 1.5) * 0.9;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      if (i < count * 0.2) {
        const t = gauss() * 3.8;
        const w = gauss() * 1.55;
        const y = gauss() * 1.0;
        const ang = 0.48;
        pos[i3] = t * Math.cos(ang) - w * Math.sin(ang);
        pos[i3 + 1] = y;
        pos[i3 + 2] = t * Math.sin(ang) + w * Math.cos(ang);
        const dist = Math.hypot(t / 4, w / 2);
        const mc = new THREE.Color().copy(cCore).lerp(cBulge, clamp(dist, 0, 1));
        const b = 0.65 + rand() * 0.35;
        col[i3] = mc.r * b; col[i3 + 1] = mc.g * b; col[i3 + 2] = mc.b * b;
      } else {
        const arm = i % 4;
        const r = Math.pow(rand(), 0.72) * 25.5 + 1.3;
        const spin = r * 0.265;
        const branch = (arm / 4) * Math.PI * 2;
        const spread = gauss() * (0.34 + r * 0.036);
        const angle = branch + spin + spread;
        const y = gauss() * (1.5 * Math.exp(-r / 12) + 0.24);
        pos[i3] = Math.cos(angle) * r;
        pos[i3 + 1] = y;
        pos[i3 + 2] = Math.sin(angle) * r;

        const frac = r / 26;
        const mixCol = new THREE.Color();
        if (rand() < 0.1) mixCol.copy(cNebula);
        else if (frac < 0.3) mixCol.copy(cBulge).lerp(cArmIn, frac / 0.3);
        else if (frac < 0.72) mixCol.copy(cArmIn).lerp(cArmMid, (frac - 0.3) / 0.42);
        else mixCol.copy(cArmMid).lerp(cArmOut, (frac - 0.72) / 0.28);
        const b = 0.56 + rand() * 0.44;
        col[i3] = mixCol.r * b; col[i3 + 1] = mixCol.g * b; col[i3 + 2] = mixCol.b * b;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    spinGroup.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.56, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false,
    })));

    // Resplandores nebulosos a lo largo del disco para que brille con volumen
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const r = 5 + (i % 4) * 4.5;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture(i % 3 === 0 ? '#f472b6' : '#60a5fa', 2.8, 0.28),
        transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      spr.position.set(Math.cos(a) * r, (rand() - 0.5) * 0.8, Math.sin(a) * r);
      spr.scale.set(9.5, 6.2, 1);
      spr.material.userData.baseOpacity = 0.55;
      spinGroup.add(spr);
    }

    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#fde68a', 2.8, 0.78),
      transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    coreGlow.scale.set(13.5, 10.2, 1);
    coreGlow.material.userData.baseOpacity = 0.86;
    spinGroup.add(coreGlow);

    // ===== SAGITARIO A*: Agujero Negro Supermasivo 3D estilo Gargantua =====
    const bhGroup = new THREE.Group();
    spinGroup.add(bhGroup);

    const bhShadow = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000 })
    );
    bhGroup.add(bhShadow);

    const photonRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.028, 16, 64),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.98 })
    );
    photonRing.material.userData.baseOpacity = 0.98;
    bhGroup.add(photonRing);

    const accDisk = new THREE.Mesh(
      makeRadialRingGeometry(0.44, 1.85, 96),
      new THREE.MeshBasicMaterial({
        map: makePlanetRingTexture('accretion'), side: THREE.DoubleSide,
        transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    accDisk.rotation.x = Math.PI / 2 - 0.16;
    accDisk.material.userData.baseOpacity = 0.95;
    bhGroup.add(accDisk);

    const lensRing = new THREE.Mesh(
      makeRadialRingGeometry(0.4, 1.15, 72),
      new THREE.MeshBasicMaterial({
        map: makePlanetRingTexture('accretion'), side: THREE.DoubleSide,
        transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    lensRing.material.userData.baseOpacity = 0.7;
    bhGroup.add(lensRing);

    // Jets polares sutiles
    const jetMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false });
    jetMat.userData.baseOpacity = 0.24;
    const jetTop = new THREE.Mesh(new THREE.ConeGeometry(0.22, 3.2, 16, 1, true), jetMat);
    jetTop.position.y = 1.9;
    jetTop.rotation.x = Math.PI;
    const jetBot = new THREE.Mesh(new THREE.ConeGeometry(0.22, 3.2, 16, 1, true), jetMat);
    jetBot.position.y = -1.9;
    bhGroup.add(jetTop);
    bhGroup.add(jetBot);

    // Estrella S2 orbitando cerca de Sagitario A*
    const s2Orbit = makeOrbitRing(1.65, 0x38bdf8, 0.3, 48);
    s2Orbit.rotation.x = 0.65;
    bhGroup.add(s2Orbit);
    const s2Pivot = new THREE.Group();
    s2Pivot.rotation.x = 0.65;
    const s2Star = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd })
    );
    s2Star.position.set(1.65, 0, 0);
    s2Pivot.add(s2Star);
    bhGroup.add(s2Pivot);

    registerCullable(bhGroup, 3.8, 140);

    registerPickable(bhShadow, {
      layer: 3, id: 'lm_sgr_a', name: 'Sagitario A*', subtitle: 'Agujero negro supermasivo · 4.1M M☉',
      fact: 'Su horizonte de sucesos mide ~24 millones de km; rodeado por un disco de plasma incandescente.',
      color: '#fde047', inspectDist: 3.1, getObject: () => bhGroup,
    }, true);
    registerPickable(s2Star, {
      layer: 3, id: 'lm_s2', name: 'Estrella S2', subtitle: 'Órbita cercana a Sagitario A*',
      fact: 'Alcanza el 2.5% de la velocidad de la luz en su paso más cercano al agujero negro.',
      color: '#bae6fd', inspectDist: 2.2, getObject: () => s2Star,
    }, false);

    // Baliza cyan del Sistema Solar en el Brazo de Orión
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
    registerPickable(solMarker, {
      layer: 3, id: 'lm_sol_beacon', name: 'Sistema Solar', subtitle: 'Brazo de Orión · ~26,700 AL',
      fact: 'El Sol orbita el centro galáctico a ~828,000 km/h (1 vuelta ≈ 230M años).',
      color: '#22d3ee', inspectDist: 7.5, getObject: () => solMarker,
    }, true);

    // 7 hitos galácticos adicionales seleccionables
    const galLandmarks = [
      { id: 'lm_mw_bulge', name: 'Bulbo Galáctico', sub: 'Núcleo dorado de estrellas antiguas', pos: [2.8, 0.6, -1.8], color: '#fcd34d', fact: 'Concentración densa de millones de estrellas viejas rodeando la barra central.' },
      { id: 'lm_arm_perseus', name: 'Brazo de Perseo', sub: 'Brazo espiral mayor exterior', pos: [-14.2, 0.1, 8.6], color: '#60a5fa', fact: 'Uno de los dos brazos espirales principales de la Vía Láctea.' },
      { id: 'lm_arm_scutum', name: 'Brazo Escudo-Centauro', sub: 'Brazo espiral mayor interior', pos: [5.4, 0.1, -13.8], color: '#c084fc', fact: 'Rico en cúmulos estelares jóvenes y regiones de formación estelar.' },
      { id: 'lm_arm_sag', name: 'Brazo Sagitario-Carina', sub: 'Brazo secundario interior', pos: [-6.8, 0.1, -6.2], color: '#f472b6', fact: 'Contiene nebulosas famosas como Carina y la Laguna.' },
      { id: 'lm_orion_neb', name: 'Nebulosa de Orión (M42)', sub: 'Vivero estelar · ~1,344 AL', pos: [11.9, 0.35, 3.6], color: '#f472b6', fact: 'Región de gas ionizado visible a simple vista donde nacen cientos de estrellas.' },
      { id: 'lm_pleiades', name: 'Pléyades (M45)', sub: 'Cúmulo abierto · ~444 AL', pos: [10.1, 0.25, 5.5], color: '#7dd3fc', fact: 'Joven cúmulo azul de más de 1,000 estrellas envueltas en nebulosas de reflexión.' },
      { id: 'lm_omega_cen', name: 'Omega Centauri', sub: 'Cúmulo globular · ~17,000 AL', pos: [4.2, 4.6, 8.5], color: '#fde68a', fact: 'El mayor cúmulo globular de la galaxia; posible núcleo de una galaxia absorbida.' },
    ];
    galLandmarks.forEach((gl) => {
      const mk = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        new THREE.MeshBasicMaterial({ color: gl.color, transparent: true, opacity: 0.72 })
      );
      mk.position.set(gl.pos[0], gl.pos[1], gl.pos[2]);
      mk.material.userData.baseOpacity = 0.72;
      spinGroup.add(mk);
      registerPickable(mk, {
        layer: 3, id: gl.id, name: gl.name, subtitle: gl.sub,
        fact: gl.fact, color: gl.color, inspectDist: 8, getObject: () => mk,
      }, false);
    });

    registerMaterialFade(group);
    return { group, data: { spinGroup, solGalLocal, solRing, bhGroup, accDisk, lensRing, s2Pivot } };
  }

  // Capa 4: Grupo Local y Laniakea (22,000 galaxias + 260 ríos + 17 estructuras)
  function buildLayerLocalGroup() {
    const group = new THREE.Group();
    const gals = (window.COSMOS_SCALES && window.COSMOS_SCALES.LOCAL_GALAXIES) || [];
    const rand = seededRandom(404);
    const attractor = new THREE.Vector3(14.5, -1.2, -3.5);
    const mwNode = gals.find((g) => g.id === 'mw');
    const mwLanPos = mwNode ? new THREE.Vector3(mwNode.pos[0], mwNode.pos[1], mwNode.pos[2]) : new THREE.Vector3(-15.5, 2.4, 11.2);
    const majorLabels = ['mw', 'andromeda', 'virgo', 'fornax', 'hydra_centaurus', 'great_attractor', 'pavo_indus', 'shapley', 'perseus_pisces', 'coma'];

    const discs = [];
    gals.forEach((gal) => {
      const p = new THREE.Vector3(gal.pos[0], gal.pos[1], gal.pos[2]);
      const mini = new THREE.Group();
      mini.position.copy(p);
      mini.rotation.set((rand() - 0.5) * 0.7, rand() * Math.PI, (rand() - 0.5) * 0.7);

      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture(gal.color, 3.0, gal.spiral ? 0.9 : 0.72),
        transparent: true, opacity: gal.spiral ? 0.85 : 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      const gs = gal.spiral ? gal.size * 2.1 : gal.size * 2.6;
      spr.scale.set(gs, gs * (gal.spiral ? 0.68 : 0.9), 1);
      spr.material.userData.baseOpacity = gal.spiral ? 0.85 : 0.65;
      mini.add(spr);

      const coreN = gal.spiral ? 140 : 240;
      const gPos = new Float32Array(coreN * 3);
      for (let i = 0; i < coreN; i += 1) {
        const r = Math.pow(rand(), 0.7) * gal.size * (gal.spiral ? 0.95 : 1.5);
        const a = rand() * Math.PI * 2 + (gal.spiral ? r * 2.1 : 0);
        gPos[i * 3] = Math.cos(a) * r;
        gPos[i * 3 + 1] = (rand() - 0.5) * gal.size * (gal.spiral ? 0.14 : 0.7);
        gPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      mini.add(new THREE.Points(gGeo, new THREE.PointsMaterial({
        color: gal.color, size: 0.3, map: makeSoftDotTexture(),
        transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false,
      })));

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.8, gal.size * 0.6), 12, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.material.userData.baseOpacity = 0;
      mini.add(hit);

      group.add(mini);
      discs.push(mini);

      registerPickable(hit, {
        layer: 4, id: 'lm_gal_' + gal.id, name: gal.name,
        subtitle: gal.distMly === 0 ? 'Borde del lóbulo de Virgo' : `${gal.distMly}M AL · ${gal.type}`,
        fact: gal.fact, color: gal.color, inspectDist: Math.max(8, gal.size * 4.5), getObject: () => mini,
      }, majorLabels.includes(gal.id));
    });

    // 260 ríos gravitacionales tipo Tully
    const flowPts = [];
    const flowCurves = [];
    const anchors = gals.filter((g) => g.id !== 'great_attractor');
    for (let i = 0; i < 260; i += 1) {
      const src = anchors[i % anchors.length];
      const target = src.id === 'shapley' ? new THREE.Vector3(30.5, 6.2, -12.5) : attractor;
      const start = new THREE.Vector3(src.pos[0], src.pos[1], src.pos[2]).add(
        new THREE.Vector3((rand() - 0.5) * 15, (rand() - 0.5) * 11, (rand() - 0.5) * 15)
      );
      const mid = start.clone().lerp(target, 0.48).add(new THREE.Vector3((rand() - 0.5) * 8, (rand() - 0.5) * 6, (rand() - 0.5) * 8));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, src.id === 'perseus_pisces' ? mid.clone().add(new THREE.Vector3(-8, 2, -4)) : target);
      flowCurves.push(curve);
      const pts = curve.getPoints(10);
      for (let j = 0; j < pts.length - 1; j += 1) flowPts.push(pts[j], pts[j + 1]);
    }
    const flowGeo = new THREE.BufferGeometry().setFromPoints(flowPts);
    const flowMat = new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.2 });
    flowMat.userData.baseOpacity = 0.2;
    flowMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(flowGeo, flowMat));

    // 22,000 galaxias en los filamentos de Laniakea
    const galCount = 22000;
    const galPos = new Float32Array(galCount * 3);
    const galCol = new Float32Array(galCount * 3);
    const pal = [new THREE.Color('#f472b6'), new THREE.Color('#fbbf24'), new THREE.Color('#38bdf8'), new THREE.Color('#a78bfa'), new THREE.Color('#fde68a'), new THREE.Color('#fb923c')];
    for (let i = 0; i < galCount; i += 1) {
      const i3 = i * 3;
      let p; let c;
      if (i < galCount * 0.72) {
        const cv = flowCurves[i % flowCurves.length];
        const t = Math.pow(rand(), 0.85);
        p = cv.getPoint(t);
        const spread = 0.8 + (1 - Math.abs(t - 0.5)) * 2.4;
        p.x += (rand() - 0.5) * spread * 1.4;
        p.y += (rand() - 0.5) * spread;
        p.z += (rand() - 0.5) * spread * 1.4;
        c = t > 0.72 ? pal[5] : pal[i % 4];
      } else {
        const node = gals[i % gals.length];
        const rad = Math.pow(rand(), 0.65) * (node.size * 3.0 + 4.8);
        const th = rand() * Math.PI * 2;
        const ph = Math.acos(2 * rand() - 1);
        p = new THREE.Vector3(node.pos[0] + rad * Math.sin(ph) * Math.cos(th), node.pos[1] + rad * Math.cos(ph) * 0.65, node.pos[2] + rad * Math.sin(ph) * Math.sin(th));
        c = new THREE.Color(node.color);
      }
      galPos[i3] = p.x; galPos[i3 + 1] = p.y; galPos[i3 + 2] = p.z;
      const b = 0.34 + rand() * 0.64;
      galCol[i3] = c.r * b; galCol[i3 + 1] = c.g * b; galCol[i3 + 2] = c.b * b;
    }
    const gAllGeo = new THREE.BufferGeometry();
    gAllGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
    gAllGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
    group.add(new THREE.Points(gAllGeo, new THREE.PointsMaterial({
      size: 0.32, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    })));

    registerMaterialFade(group);
    return { group, data: { discs, mwLanPos } };
  }

  // Capa 5: Universo Observable (Red Cósmica ORGÁNICA de 14,000 puntos + Esfera Plasma CMB)
  function buildLayerObservableUniverse() {
    const group = new THREE.Group();
    const rand = seededRandom(505);

    const webGroup = new THREE.Group();
    group.add(webGroup);

    // 14,000 partículas distribuidas orgánicamente en 280 puentes curvos (sin triángulos duros)
    const nodeCount = 120;
    const nodes = [];
    for (let i = 0; i < nodeCount; i += 1) {
      const r = 2.0 + Math.pow(rand(), 0.58) * 19.5;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      nodes.push(new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)));
    }
    const bridges = [];
    for (let i = 0; i < 280; i += 1) {
      const a = nodes[i % nodeCount];
      let b = nodes[(i * 7 + 3) % nodeCount];
      let bestD = Infinity;
      for (let k = 0; k < 14; k += 1) {
        const cand = nodes[Math.floor(rand() * nodeCount)];
        const d = a.distanceTo(cand);
        if (d > 2 && d < bestD) { bestD = d; b = cand; }
      }
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((rand() - 0.5) * 4.5, (rand() - 0.5) * 4.5, (rand() - 0.5) * 4.5));
      bridges.push(new THREE.QuadraticBezierCurve3(a, mid, b));
    }

    const webCount = 14000;
    const wPos = new Float32Array(webCount * 3);
    const wCol = new Float32Array(webCount * 3);
    const wcA = new THREE.Color('#38bdf8');
    const wcB = new THREE.Color('#fde68a');
    const wcC = new THREE.Color('#fb923c');
    const wcD = new THREE.Color('#c084fc');
    for (let i = 0; i < webCount; i += 1) {
      const cv = bridges[i % bridges.length];
      const t = rand();
      const pt = cv.getPoint(t);
      const spread = 0.35 + Math.sin(t * Math.PI) * 1.1;
      pt.x += (rand() - 0.5) * spread;
      pt.y += (rand() - 0.5) * spread;
      pt.z += (rand() - 0.5) * spread;
      if (pt.length() > 23.4) pt.setLength(23.4);
      wPos[i * 3] = pt.x; wPos[i * 3 + 1] = pt.y; wPos[i * 3 + 2] = pt.z;
      const mc = i % 5 === 0 ? wcB : i % 3 === 0 ? wcC : i % 4 === 0 ? wcD : wcA;
      const br = 0.42 + rand() * 0.58;
      wCol[i * 3] = mc.r * br; wCol[i * 3 + 1] = mc.g * br; wCol[i * 3 + 2] = mc.b * br;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    wGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
    webGroup.add(new THREE.Points(wGeo, new THREE.PointsMaterial({
      size: 0.46, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    })));

    // Hitos seleccionables dentro del Universo Observable
    const webLandmarks = [
      { id: 'lm_here', name: 'Aquí estamos', sub: 'Laniakea · Centro de observación', pos: [0, 0, 0], color: '#ffffff', fact: 'Todo observador se encuentra en el centro de su propio horizonte observable.', show: true },
      { id: 'lm_herc_wall', name: 'Gran Muralla Hércules-Corona', sub: 'Mayor estructura conocida · ~10B AL', pos: [11.5, 6.2, -5.8], color: '#fde68a', fact: 'Agrupación colosal de galaxias detectada por estallidos de rayos gamma.', show: false },
      { id: 'lm_bootes', name: 'Vacío de Bootes', sub: 'Supervacío · ~330M AL', pos: [-9.8, 3.2, 6.4], color: '#38bdf8', fact: 'Una de las regiones más vacías conocidas del universo observable.', show: false },
      { id: 'lm_sloan', name: 'Gran Muralla Sloan', sub: 'Filamento · ~1,370M AL', pos: [-6.5, -7.8, -9.2], color: '#f472b6', fact: 'Colosal pared de galaxias con más de mil millones de años luz de longitud.', show: false },
    ];
    webLandmarks.forEach((wl) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(wl.id === 'lm_here' ? 0.42 : 0.34, 14, 10),
        new THREE.MeshBasicMaterial({ color: wl.color })
      );
      m.position.set(wl.pos[0], wl.pos[1], wl.pos[2]);
      webGroup.add(m);
      registerPickable(m, {
        layer: 5, id: wl.id, name: wl.name, subtitle: wl.sub,
        fact: wl.fact, color: wl.color, inspectDist: 10, getObject: () => m,
      }, wl.show);
    });

    // Esfera de plasma CMB (Planck Clásico) con handoff 1:1 hacia Multiverso
    const cmbTex = makeCmbPlasmaTexture(0, true);
    const cmbBack = new THREE.Mesh(
      new THREE.SphereGeometry(24.5, 48, 36),
      new THREE.MeshBasicMaterial({ map: cmbTex, side: THREE.BackSide, transparent: true, opacity: 0.84, depthWrite: false })
    );
    cmbBack.material.userData.baseOpacity = 0.84;
    group.add(cmbBack);

    const cmbFront = new THREE.Mesh(
      new THREE.SphereGeometry(24.5, 48, 36),
      new THREE.MeshBasicMaterial({ map: cmbTex, side: THREE.FrontSide, transparent: true, opacity: 0.28, depthWrite: false })
    );
    cmbFront.material.userData.baseOpacity = 0.28;
    cmbFront.material.userData.isCmbFront = true;
    group.add(cmbFront);

    const cmbCorona = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#fb923c', 3.0, 0.36),
      transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    cmbCorona.scale.set(66, 66, 1);
    cmbCorona.material.userData.baseOpacity = 0.52;
    group.add(cmbCorona);

    const cmbAnchor = new THREE.Object3D();
    cmbAnchor.position.set(17.5, 11.2, 13.0);
    group.add(cmbAnchor);
    landmarks.push({
      layer: 5, id: 'lm_cmb', name: 'Horizonte CMB', subtitle: 'Esfera de plasma · ~93B AL',
      fact: 'Fluctuaciones cuánticas de temperatura tras el Big Bang.',
      color: '#fb923c', inspectDist: 36, getObject: () => cmbAnchor,
    });

    registerMaterialFade(group);
    return { group, data: { webGroup, cmbBack, cmbFront, cmbCorona } };
  }

  // Capa 6: Multiverso ENORME (110 héroes seleccionables + 420 medios + 6,000 lejanos, ZERO overlap)
  function buildLayerMultiverse() {
    const group = new THREE.Group();
    const rand = seededRandom(606);
    const bubbles = [];

    const sharedHeroGeo = new THREE.SphereGeometry(1, 28, 20);
    const sharedMidGeo = new THREE.SphereGeometry(1, 14, 10);
    const paletteMats = PLASMA_PALETTES.map((pal, idx) => ({
      mat: new THREE.MeshBasicMaterial({ map: makeCmbPlasmaTexture(idx, idx === 0), transparent: true, opacity: 0.96 }),
      glowTex: makeExponentialGlowTexture(pal.glow, 3.0, 0.45),
      color: pal.glow,
      name: pal.name,
    }));

    const placed = [];
    const curvatures = ['Plana (k ≈ 0)', 'Abierta (k < 0)', 'Cerrada (k > 0)'];
    let ourUniGroup = null;

    const addBubble = (pos, rad, palIdx, isOurs, isHero, idxLabel) => {
      const bGroup = new THREE.Group();
      bGroup.position.copy(pos);

      const pMat = paletteMats[palIdx];
      const sphere = new THREE.Mesh(isHero ? sharedHeroGeo : sharedMidGeo, pMat.mat);
      sphere.scale.setScalar(rad);
      sphere.rotation.set(rand() * Math.PI, rand() * Math.PI, 0);
      bGroup.add(sphere);

      if (isHero) {
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: pMat.glowTex, transparent: true, opacity: isOurs ? 0.78 : 0.48,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        glow.scale.set(rad * 3.0, rad * 3.0, 1);
        glow.material.userData.baseOpacity = isOurs ? 0.78 : 0.48;
        bGroup.add(glow);

        const gVal = (0.4 + ((idxLabel * 37) % 19) * 0.1).toFixed(1);
        const lVal = (0.2 + ((idxLabel * 53) % 24) * 0.1).toFixed(1);
        const ageVal = (6 + ((idxLabel * 17) % 28)).toFixed(0);
        const curv = curvatures[idxLabel % curvatures.length];

        registerPickable(sphere, {
          layer: 6,
          id: isOurs ? 'lm_our_uni' : `lm_uni_${idxLabel}`,
          name: isOurs ? 'Nuestro Universo' : `Universo #${idxLabel}`,
          subtitle: isOurs ? 'Planck CMB · 93B AL' : `${pMat.name} · ${curv}`,
          fact: isOurs
            ? 'Nuestro universo observable flotando en el vacío cuántico inflacionario.'
            : `Parámetros hipotéticos: G ≈ ${gVal}×, Λ ≈ ${lVal}×, edad estimada ~${ageVal}B años.`,
          color: pMat.color,
          inspectDist: Math.max(10, rad * 3.8),
          getObject: () => bGroup,
        }, isOurs || idxLabel === 4 || idxLabel === 11 || idxLabel === 19 || idxLabel === 28);
      }

      group.add(bGroup);
      placed.push({ pos: pos.clone(), rad });
      const entry = {
        group: bGroup, sphere, basePos: pos.clone(), baseRad: rad,
        phase: rand() * Math.PI * 2, rotSpeed: (rand() - 0.5) * 0.12, isOurs,
      };
      bubbles.push(entry);

      if (!isOurs) {
        registerCullable(bGroup, rad * 2.2, isHero ? 420 : 760);
      }
      return bGroup;
    };

    ourUniGroup = addBubble(new THREE.Vector3(0, 0, 0), OUR_UNI_BASE_R, 0, true, true, 0);

    // Nivel 1: 110 universos héroes bien separados (18..168 u, gap >= 7.5 u)
    let minGap = Infinity;
    let attempts = 0;
    while (placed.length < 110 && attempts < 18000) {
      attempts += 1;
      const rad = 2.0 + rand() * 2.8;
      const dist = 18 + Math.pow(rand(), 0.72) * 150;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const pos = new THREE.Vector3(dist * Math.sin(ph) * Math.cos(th), dist * Math.cos(ph), dist * Math.sin(ph) * Math.sin(th));
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        if (pos.distanceTo(placed[j].pos) < (rad + placed[j].rad) * 2.1 + 7.5) { ok = false; break; }
      }
      if (!ok) continue;
      for (let j = 0; j < placed.length; j += 1) {
        const gap = pos.distanceTo(placed[j].pos) - rad - placed[j].rad;
        if (gap < minGap) minGap = gap;
      }
      const palIdx = 1 + (placed.length % (paletteMats.length - 1));
      addBubble(pos, rad, palIdx, false, true, placed.length);
    }
    const heroCount = placed.length;

    // Nivel 2: 420 universos de media distancia (165..520 u)
    let midCount = 0;
    attempts = 0;
    while (midCount < 420 && attempts < 16000) {
      attempts += 1;
      const rad = 2.4 + rand() * 3.8;
      const dist = 165 + rand() * 355;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const pos = new THREE.Vector3(dist * Math.sin(ph) * Math.cos(th), dist * Math.cos(ph), dist * Math.sin(ph) * Math.sin(th));
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        if (pos.distanceTo(placed[j].pos) < (rad + placed[j].rad) * 1.9 + 6.0) { ok = false; break; }
      }
      if (!ok) continue;
      const palIdx = 1 + (midCount % (paletteMats.length - 1));
      addBubble(pos, rad, palIdx, false, false, heroCount + midCount);
      midCount += 1;
    }

    // Nivel 3: 6,000 universos en el horizonte lejano (440..1900 u)
    const farCount = 6000;
    const fPos = new Float32Array(farCount * 3);
    const fCol = new Float32Array(farCount * 3);
    for (let i = 0; i < farCount; i += 1) {
      const dist = 440 + Math.pow(rand(), 0.78) * 1460;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      fPos[i * 3] = dist * Math.sin(ph) * Math.cos(th);
      fPos[i * 3 + 1] = dist * Math.cos(ph);
      fPos[i * 3 + 2] = dist * Math.sin(ph) * Math.sin(th);
      const pc = new THREE.Color(PLASMA_PALETTES[i % PLASMA_PALETTES.length].glow);
      const br = 0.46 + rand() * 0.54;
      fCol[i * 3] = pc.r * br; fCol[i * 3 + 1] = pc.g * br; fCol[i * 3 + 2] = pc.b * br;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
    group.add(new THREE.Points(fGeo, new THREE.PointsMaterial({
      size: 7.4, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    })));

    multiverseStats = {
      heroCount, midCount, farCount,
      minSurfaceGap: Number.isFinite(minGap) ? Number(minGap.toFixed(2)) : 0,
    };

    registerMaterialFade(group);
    return { group, data: { bubbles, ourUniGroup } };
  }

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas || !window.THREE) return false;

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x02050c, 1);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.08, 4500);
    raycaster = new THREE.Raycaster();
    frustum = new THREE.Frustum();
    projScreenMatrix = new THREE.Matrix4();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    sunDirLight = new THREE.DirectionalLight(0xfff7e6, 1.55);
    sunDirLight.position.set(22, 16, 18);
    scene.add(sunDirLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.42);
    rimLight.position.set(-22, -12, -18);
    scene.add(rimLight);

    buildBackgroundStars();

    // Anillo pulsante de selección 3D
    selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.045, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, depthWrite: false })
    );
    selectionRing.visible = false;
    scene.add(selectionRing);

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
      const dir = new THREE.Vector3(cp * Math.sin(freeYaw), Math.sin(freePitch), cp * Math.cos(freeYaw));
      camera.position.copy(freePos);
      camera.lookAt(freePos.clone().add(dir));
      return;
    }

    yaw += (targetYaw - yaw) * 0.14;
    pitch += (targetPitch - pitch) * 0.14;
    distance += (targetDistance - distance) * 0.14;
    panOffset.lerp(targetPanOffset, 0.14);

    if (focusedLmId) {
      const info = pickInfoById.get(focusedLmId);
      if (info && layers[info.layer] && layers[info.layer].visible) {
        const wp = new THREE.Vector3();
        info.getObject().getWorldPosition(wp);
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

  function updateFrustumCulling() {
    if (!camera || !frustum || !projScreenMatrix) return;
    camera.updateMatrixWorld();
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    const wp = new THREE.Vector3();
    const ws = new THREE.Vector3();
    const sphere = new THREE.Sphere();
    let culled = 0;

    for (let i = 0; i < cullables.length; i += 1) {
      const c = cullables[i];
      if (!c.obj.parent || !c.obj.parent.visible) continue;
      c.obj.getWorldPosition(wp);
      c.obj.getWorldScale(ws);
      const rad = c.radius * Math.max(ws.x, ws.y, ws.z);
      sphere.set(wp, rad);
      const dist = camera.position.distanceTo(wp);
      const inside = dist <= c.maxDist && frustum.intersectsSphere(sphere);
      c.obj.visible = inside;
      if (!inside) culled += 1;
    }

    let visPick = 0;
    for (let i = 0; i < pickables.length; i += 1) {
      const p = pickables[i];
      const info = p.userData.pickInfo;
      if (info && layers[info.layer] && layers[info.layer].visible && p.visible) visPick += 1;
    }
    renderStats = { visiblePickables: visPick, totalPickables: pickables.length, culledCount: culled };
  }

  function getNearestObjectDist() {
    if (!camera) return 18;
    let best = 60;
    const wp = new THREE.Vector3();
    for (let i = 0; i < pickables.length; i += 1) {
      const p = pickables[i];
      const info = p.userData.pickInfo;
      if (!info || !layers[info.layer] || !layers[info.layer].visible) continue;
      p.getWorldPosition(wp);
      const d = camera.position.distanceTo(wp);
      if (d < best) best = d;
    }
    return best;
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

  function getCameraMode() { return cameraMode; }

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
    const baseSpeed = clamp(getNearestObjectDist() * 1.15, 3.2, 48);
    const speed = baseSpeed * (boost ? 3.5 : 1) * dt;
    const cp = Math.cos(freeTargetPitch);
    const fwd = new THREE.Vector3(cp * Math.sin(freeTargetYaw), Math.sin(freeTargetPitch), cp * Math.cos(freeTargetYaw)).normalize();
    const rgt = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    freeTargetPos.addScaledVector(fwd, forward * speed);
    freeTargetPos.addScaledVector(rgt, right * speed);
    freeTargetPos.y += up * speed;
  }

  function dollyFree(delta) {
    if (cameraMode !== 'free') return;
    const step = clamp(getNearestObjectDist() * 0.0042, 0.015, 0.28);
    const cp = Math.cos(freeTargetPitch);
    const fwd = new THREE.Vector3(cp * Math.sin(freeTargetYaw), Math.sin(freeTargetPitch), cp * Math.cos(freeTargetYaw)).normalize();
    freeTargetPos.addScaledVector(fwd, clamp(-delta * step, -14, 14));
  }

  function focusLandmark(lmId) {
    const info = pickInfoById.get(lmId);
    if (!info) return false;
    selectedPickId = lmId;
    const wp = new THREE.Vector3();
    info.getObject().getWorldPosition(wp);
    const dist = info.inspectDist || 12;

    if (cameraMode === 'free') {
      const dir = new THREE.Vector3().subVectors(freeTargetPos, wp);
      if (dir.lengthSq() < 0.01) dir.set(0.4, 0.28, 1);
      dir.normalize();
      freeTargetPos.copy(wp).addScaledVector(dir, dist);
      const look = new THREE.Vector3().subVectors(wp, freeTargetPos).normalize();
      freeTargetYaw = Math.atan2(look.x, look.z);
      freeTargetPitch = clamp(Math.asin(clamp(look.y, -1, 1)), -1.45, 1.45);
    } else {
      focusedLmId = lmId;
      targetPanOffset.copy(wp);
      targetDistance = clamp(dist, 2.2, 65);
    }
    return true;
  }

  function setSelectedObject(id) {
    selectedPickId = id || null;
  }

  function pickAtScreen(clientX, clientY) {
    if (!camera || !canvas || !raycaster) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const visMeshes = [];
    for (let i = 0; i < pickables.length; i += 1) {
      const m = pickables[i];
      const info = m.userData.pickInfo;
      if (!info || !layers[info.layer] || !layers[info.layer].visible) continue;
      if (m.parent && !m.parent.visible) continue;
      visMeshes.push(m);
    }

    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hits = raycaster.intersectObjects(visMeshes, false);
    if (hits && hits.length > 0 && hits[0].object && hits[0].object.userData.pickInfo) {
      return hits[0].object.userData.pickInfo;
    }

    // Fallback por proximidad en pantalla para lunas o estrellas pequeñas
    const sxTarget = clientX - rect.left;
    const syTarget = clientY - rect.top;
    let bestInfo = null;
    let bestDist = 22;
    const v = new THREE.Vector3();
    for (let i = 0; i < visMeshes.length; i += 1) {
      const info = visMeshes[i].userData.pickInfo;
      visMeshes[i].getWorldPosition(v);
      v.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * rect.width;
      const sy = (-v.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - sxTarget, sy - syTarget);
      if (d < bestDist) { bestDist = d; bestInfo = info; }
    }
    return bestInfo;
  }

  function resetCamera() {
    focusedLmId = null;
    selectedPickId = null;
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

  function setShowGuides(flag) { showGuides = Boolean(flag); }

  function applyLayerFade(group, fade, overrides) {
    if (fade <= 0.012) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.traverse((child) => {
      if (!child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        let base = typeof m.userData.baseOpacity === 'number' ? m.userData.baseOpacity : 1;
        if (overrides && m.userData.isCmbFront && overrides.cmbFront !== undefined) {
          base = overrides.cmbFront;
        }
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

    if (playing) simTime += dt * speed;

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
      d1.dwarfs.forEach((dw) => {
        const ang = dw.def.angle + simTime * dw.def.speed * 0.3 * rotation;
        dw.root.position.set(Math.cos(ang) * dw.def.r, 0, Math.sin(ang) * dw.def.r);
        if (dw.charon) dw.charon.position.set(Math.cos(simTime * 1.1) * 0.46, 0.04, Math.sin(simTime * 1.1) * 0.46);
      });
      d1.planets.forEach((p) => {
        const ang = p.def.angle + simTime * p.def.speed * 0.32 * rotation;
        p.root.position.set(Math.cos(ang) * p.def.r, 0, Math.sin(ang) * p.def.r);
        p.mesh.rotation.y = simTime * 0.45 * rotation;
        if (p.def.id === 'earth_s') d1.earthLocalPos.copy(p.root.position);
        p.moons.forEach((m) => {
          const ma = m.def.phase + simTime * m.def.speed * 0.45 * rotation;
          m.mesh.position.set(Math.cos(ma) * m.def.r, 0, Math.sin(ma) * m.def.r);
        });
      });
      if (sunDirLight && logScale < 0.9) {
        const dir = d1.earthLocalPos.clone().negate().normalize();
        sunDirLight.position.set(dir.x * 40, 12, dir.z * 40);
      } else if (sunDirLight) {
        sunDirLight.position.set(22, 16, 18);
      }
    }

    const d2 = layerData[2];
    if (d2) {
      d2.oortCloud.rotation.y = simTime * 0.02 * rotation;
      d2.companionPivots.forEach((cp) => {
        const a = cp.def.phase + simTime * cp.def.speed * 0.45 * rotation;
        cp.mesh.position.set(Math.cos(a) * cp.def.r, 0, Math.sin(a) * cp.def.r);
      });
    }

    const d3 = layerData[3];
    const solGalRot = new THREE.Vector3(10.8, 0.15, 4.75);
    if (d3) {
      d3.spinGroup.rotation.y = simTime * 0.045 * rotation;
      d3.solRing.rotation.z = simTime * 0.7;
      d3.accDisk.rotation.z = simTime * 0.85 * rotation;
      d3.lensRing.rotation.z = -simTime * 0.55 * rotation;
      d3.s2Pivot.rotation.y = simTime * 0.95 * rotation;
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
      const pulse = 1 + (expansion - 1) * 0.12 + Math.sin(simTime * 0.35) * 0.012;
      d5.cmbBack.scale.setScalar(pulse);
      d5.cmbFront.scale.setScalar(pulse);
      d5.cmbBack.rotation.y = simTime * 0.012 * rotation;
      d5.cmbFront.rotation.y = simTime * 0.012 * rotation;
      // Ocultar la red cósmica interior suavemente antes de cerrar la esfera CMB
      const webAlpha = 1 - smoothstep(5.05, 5.38, logScale);
      d5.webGroup.visible = webAlpha > 0.02;
    }

    const d6 = layerData[6];
    if (d6) {
      const stretch = 1 + (expansion - 1) * 0.2 + (darkEnergy - 1) * 0.22;
      d6.bubbles.forEach((b) => {
        if (b.isOurs) {
          b.sphere.rotation.y = simTime * 0.012 * rotation;
          return;
        }
        const drift = Math.sin(simTime * 0.35 + b.phase) * 0.03 * darkEnergy;
        b.group.position.copy(b.basePos).multiplyScalar(Math.max(0.78, stretch + drift));
        b.sphere.rotation.y = simTime * (b.rotSpeed || 0.05) * rotation;
        b.group.scale.setScalar(Math.max(0.65, 1 + (darkEnergy - 1) * 0.12));
      });
    }

    // Escalas logarítmicas + empalme EXACTO 1:1 entre Universo Observable (5) y Multiverso (6)
    const scales = [];
    for (let i = 0; i < LAYER_COUNT; i += 1) {
      if (i === 5 && logScale >= 5) scales[i] = clamp(Math.pow(10, (5 - logScale) * UNI_EXP), 0.001, 420);
      else if (i === 6) scales[i] = clamp(Math.pow(10, (6 - logScale) * UNI_EXP), 0.001, 420);
      else scales[i] = clamp(Math.pow(10, (i - logScale) * SCALE_EXP), 0.001, 420);
      layers[i].position.set(0, 0, 0);
    }

    if (d1 && logScale < 1.1) {
      const t01 = smoothstep(0.08, 0.88, logScale);
      layers[1].position.copy(d1.earthLocalPos).multiplyScalar(-(1 - t01) * scales[1]);
      layers[0].position.copy(d1.earthLocalPos).multiplyScalar(t01 * scales[1]);
    }
    if (d3 && logScale > 1.7 && logScale < 3.2) {
      const t23 = smoothstep(2.08, 2.92, logScale);
      layers[3].position.copy(solGalRot).multiplyScalar(-(1 - t23) * scales[3]);
      layers[2].position.copy(solGalRot).multiplyScalar(t23 * scales[3]);
    }
    if (d4 && logScale > 2.7 && logScale < 4.2) {
      const t34 = smoothstep(3.08, 3.92, logScale);
      layers[4].position.copy(d4.mwLanPos).multiplyScalar(-(1 - t34) * scales[4]);
      layers[3].position.copy(d4.mwLanPos).multiplyScalar(t34 * scales[4]);
    }

    const fades = [
      1 - smoothstep(0.18, 0.72, logScale),
      smoothstep(0.12, 0.65, logScale) * (1 - smoothstep(1.22, 1.82, logScale)),
      smoothstep(1.22, 1.88, logScale) * (1 - smoothstep(2.12, 2.75, logScale)),
      smoothstep(2.18, 2.78, logScale) * (1 - smoothstep(3.22, 3.85, logScale)),
      smoothstep(3.18, 3.78, logScale) * (1 - smoothstep(4.22, 4.85, logScale)),
      logScale < HANDOFF_LOG_SCALE ? smoothstep(4.2, 4.82, logScale) : 0, // APAGADO EXACTO al cruzar HANDOFF_LOG_SCALE
      smoothstep(5.22, 5.75, logScale),
    ];

    const cmbFrontOpacity = 0.22 + smoothstep(4.95, 5.42, logScale) * 0.76;

    for (let i = 0; i < LAYER_COUNT; i += 1) {
      const expFactor = i >= 4 && i < 6 ? 1 + (expansion - 1) * 0.06 : 1;
      layers[i].scale.setScalar(clamp(scales[i] * expFactor, 0.001, 420));
      applyLayerFade(layers[i], fades[i], i === 5 ? { cmbFront: cmbFrontOpacity } : undefined);
    }

    // Nuestro Universo dentro de Multiverso SOLO visible desde HANDOFF_LOG_SCALE en adelante (NUNCA doble esfera)
    if (d6 && d6.ourUniGroup) {
      d6.ourUniGroup.visible = logScale >= HANDOFF_LOG_SCALE;
    }

    if (bgStars) bgStars.rotation.y = simTime * 0.003 * rotation + logScale * 0.14;

    updateCamera();
    updateFrustumCulling();

    // Anillo pulsante sobre el objeto seleccionado
    if (selectionRing) {
      const info = selectedPickId ? pickInfoById.get(selectedPickId) : null;
      if (info && layers[info.layer] && layers[info.layer].visible) {
        const wp = new THREE.Vector3();
        info.getObject().getWorldPosition(wp);
        selectionRing.position.copy(wp);
        const s = Math.max(0.35, (info.inspectDist || 6) * 0.18) * (1 + Math.sin(simTime * 4) * 0.08);
        selectionRing.scale.setScalar(s);
        selectionRing.lookAt(camera.position);
        selectionRing.visible = true;
      } else {
        selectionRing.visible = false;
      }
    }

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
      if (!obj || (obj.parent && !obj.parent.visible)) continue;
      obj.getWorldPosition(v);
      v.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
      out.push({
        id: lm.id, name: lm.name, subtitle: lm.subtitle, fact: lm.fact, color: lm.color,
        x: sx, y: sy, alpha: clamp(1 - rel / 0.62, 0, 1),
      });
    }
    return out;
  }

  function exportPngDataUrl() { return canvas ? canvas.toDataURL('image/png') : ''; }
  function getCameraState() { return { mode: cameraMode, yaw: targetYaw, pitch: targetPitch, distance: targetDistance, logScale: lastLogScale }; }
  function getMultiverseLayoutStats() { return { ...multiverseStats }; }
  function getRenderStats() { return { ...renderStats, multiverse: { ...multiverseStats } }; }
  function getHandoffState() {
    const l5Vis = Boolean(layers[5] && layers[5].visible);
    const l6OurVis = Boolean(layerData[6] && layerData[6].ourUniGroup && layerData[6].ourUniGroup.visible && layers[6] && layers[6].visible);
    return { layer5Visible: l5Vis, layer6OurUniVisible: l6OurVis, doubleSphere: l5Vis && l6OurVis };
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
    setSelectedObject,
    pickAtScreen,
    setCameraMode,
    getCameraMode,
    resetCamera,
    setShowGuides,
    projectLandmarks,
    exportPngDataUrl,
    getCameraState,
    getMultiverseLayoutStats,
    getRenderStats,
    getHandoffState,
  };
})();
