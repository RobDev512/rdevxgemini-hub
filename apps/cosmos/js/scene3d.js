/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · MOTOR 3D THREE.JS (window.COSMOS_SCENE3D)
 * - Spatial Chunked Frustum Culling: cada campo de partículas, galaxia y
 *   lote instanciado solo se renderiza si cae dentro del cono visual
 * - 9 escalas de alta densidad:
 *   16k fondo · 4k asteroides · 1.4k Troyanos · 8k Kuiper · Halley · 6 enanos
 *   8k Oort · 40 estrellas · 18k burbuja local
 *   60k Vía Láctea + Sagitario A* · Campo Profundo HD (1,550 galaxias 3D en
 *   512×512 + 75k lejanas) · 90k Laniakea (24 estructuras)
 *   80k Red Cósmica (650 filamentos) · CMB · 37,500 universos en Multiverso
 * - Encuadre cinematográfico ideal + API del Tour Cósmico documental
 * =========================================================================
 */
window.COSMOS_SCENE3D = (function () {
  'use strict';

  const LAYER_COUNT = 9;
  const SCALE_EXP = 1.55;
  const UNI_EXP = 0.88;
  const HANDOFF_LOG_SCALE = 7.62;
  const OUR_UNI_BASE_R = 24.5 / Math.pow(10, UNI_EXP);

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

  // Estado de cámara dual (arranca encuadrado cómodamente en Sistema Solar)
  let cameraMode = 'guided';
  let yaw = 0.65;
  let pitch = 0.52;
  let distance = 64;
  let targetYaw = 0.65;
  let targetPitch = 0.52;
  let targetDistance = 64;
  const panOffset = new THREE.Vector3(0, 0, 0);
  const targetPanOffset = new THREE.Vector3(0, 0, 0);

  const freePos = new THREE.Vector3(0, 26, 58);
  const freeTargetPos = new THREE.Vector3(0, 26, 58);
  let freeYaw = Math.PI;
  let freePitch = -0.42;
  let freeTargetYaw = Math.PI;
  let freeTargetPitch = -0.42;

  let simTime = 0;
  let lastLogScale = 1.0;
  let showGuides = true;
  let focusedLmId = null;
  let selectedPickId = null;

  const texCache = {};
  let multiverseStats = { heroCount: 0, midCount: 0, farCount: 0, minSurfaceGap: 0 };
  let deepFieldStats = { heroGalaxies: 0, hudfClickable: 0, instancedGalaxies: 0, totalTexturedGalaxies: 0, farPoints: 0 };
  let renderStats = { activeChunks: 0, totalChunks: 0, culledCount: 0, visiblePickables: 0, totalPickables: 0 };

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
    const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
    const fx = x - ix; const fy = y - iy; const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx); const uy = fy * fy * (3 - 2 * fy); const uz = fz * fz * (3 - 2 * fz);
    const n000 = hash3(ix, iy, iz); const n100 = hash3(ix + 1, iy, iz);
    const n010 = hash3(ix, iy + 1, iz); const n110 = hash3(ix + 1, iy + 1, iz);
    const n001 = hash3(ix, iy, iz + 1); const n101 = hash3(ix + 1, iy, iz + 1);
    const n011 = hash3(ix, iy + 1, iz + 1); const n111 = hash3(ix + 1, iy + 1, iz + 1);
    const nx00 = n000 + (n100 - n000) * ux; const nx10 = n010 + (n110 - n010) * ux;
    const nx01 = n001 + (n101 - n001) * ux; const nx11 = n011 + (n111 - n011) * ux;
    return (nx00 + (nx10 - nx00) * uy) + ((nx01 + (nx11 - nx01) * uy) - (nx00 + (nx10 - nx00) * uy)) * uz;
  }

  function fbm3(x, y, z, octaves) {
    let val = 0; let amp = 0.5; let freq = 1.0;
    const oct = octaves || 4;
    for (let i = 0; i < oct; i += 1) {
      val += amp * noise3(x * freq, y * freq, z * freq);
      freq *= 2.02; amp *= 0.5;
    }
    return val;
  }

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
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
    const a = stopsRgb[i]; const b = stopsRgb[i + 1];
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
        layer: info.layer, id: info.id, name: info.name, subtitle: info.subtitle,
        fact: info.fact, color: info.color, inspectDist: info.inspectDist || 12,
        getObject: info.getObject,
      });
    }
  }

  function registerCullable(obj, radius, maxDist, layerIdx, isChunk) {
    if (!obj) return;
    cullables.push({
      obj,
      radius: radius || 1,
      maxDist: maxDist || 99999,
      layerIdx: layerIdx === undefined ? -1 : layerIdx,
      isChunk: Boolean(isChunk),
    });
  }

  // Divide cualquier nube masiva en sectores espaciales 3D para Frustum Culling real
  function buildChunkedPointCloud(positions, colors, matOpts, gridDiv, maxDist, layerIdx) {
    const n = Math.floor(positions.length / 3);
    const gDiv = Math.max(1, gridDiv || 3);
    const group = new THREE.Group();
    if (n === 0) return group;

    let minX = Infinity; let maxX = -Infinity;
    let minY = Infinity; let maxY = -Infinity;
    let minZ = Infinity; let maxZ = -Infinity;
    for (let i = 0; i < n; i += 1) {
      const x = positions[i * 3]; const y = positions[i * 3 + 1]; const z = positions[i * 3 + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const spanX = Math.max(0.001, maxX - minX);
    const spanY = Math.max(0.001, maxY - minY);
    const spanZ = Math.max(0.001, maxZ - minZ);

    const buckets = new Map();
    for (let i = 0; i < n; i += 1) {
      const x = positions[i * 3]; const y = positions[i * 3 + 1]; const z = positions[i * 3 + 2];
      const ix = Math.min(gDiv - 1, Math.floor(((x - minX) / spanX) * gDiv));
      const iy = Math.min(gDiv - 1, Math.floor(((y - minY) / spanY) * gDiv));
      const iz = Math.min(gDiv - 1, Math.floor(((z - minZ) / spanZ) * gDiv));
      const key = (ix * gDiv + iy) * gDiv + iz;
      let list = buckets.get(key);
      if (!list) { list = []; buckets.set(key, list); }
      list.push(i);
    }

    const sharedMat = new THREE.PointsMaterial(matOpts);
    sharedMat.userData = sharedMat.userData || {};
    sharedMat.userData.baseOpacity = matOpts.opacity !== undefined ? matOpts.opacity : 1;

    buckets.forEach((idxs) => {
      const count = idxs.length;
      let cx = 0; let cy = 0; let cz = 0;
      for (let k = 0; k < count; k += 1) {
        const i3 = idxs[k] * 3;
        cx += positions[i3]; cy += positions[i3 + 1]; cz += positions[i3 + 2];
      }
      cx /= count; cy /= count; cz /= count;

      const cPos = new Float32Array(count * 3);
      const cCol = colors ? new Float32Array(count * 3) : null;
      let maxR2 = 0;
      for (let k = 0; k < count; k += 1) {
        const i3 = idxs[k] * 3;
        const dx = positions[i3] - cx; const dy = positions[i3 + 1] - cy; const dz = positions[i3 + 2] - cz;
        cPos[k * 3] = dx; cPos[k * 3 + 1] = dy; cPos[k * 3 + 2] = dz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > maxR2) maxR2 = d2;
        if (cCol) {
          cCol[k * 3] = colors[i3]; cCol[k * 3 + 1] = colors[i3 + 1]; cCol[k * 3 + 2] = colors[i3 + 2];
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      if (cCol) geo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
      const pts = new THREE.Points(geo, sharedMat);
      pts.position.set(cx, cy, cz);
      group.add(pts);
      registerCullable(pts, Math.sqrt(maxR2) + 0.5, maxDist || 99999, layerIdx, true);
    });

    return group;
  }

  function makeExponentialGlowTexture(hexColor, power, maxAlpha) {
    const p = power || 2.8;
    const aMax = maxAlpha !== undefined ? maxAlpha : 1.0;
    const key = `expglow_${hexColor}_${p}_${aMax}`;
    if (texCache[key]) return texCache[key];
    const [r, gr, b] = parseHexRgb(hexColor);
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 60);
    [0, 0.12, 0.25, 0.42, 0.6, 0.78, 0.92, 1.0].forEach((t) => {
      grad.addColorStop(t, `rgba(${r},${gr},${b},${(t >= 1 ? 0 : aMax * Math.pow(1 - t, p)).toFixed(4)})`);
    });
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  function makeSoftDotTexture() {
    if (texCache.softDot) return texCache.softDot;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    texCache.softDot = tex;
    return tex;
  }

  function makeDiffractionCrossTexture(hexColor) {
    const key = `diff_${hexColor}`;
    if (texCache[key]) return texCache[key];
    const [r, gr, b] = parseHexRgb(hexColor || '#fff9db');
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 48);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, `rgba(${r},${gr},${b},0.75)`);
    grad.addColorStop(0.65, `rgba(${r},${gr},${b},0.12)`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = `rgba(${r},${gr},${b},0.48)`; g.lineWidth = 2;
    g.beginPath(); g.moveTo(18, 18); g.lineTo(110, 110); g.moveTo(110, 18); g.lineTo(18, 110); g.stroke();
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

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
    const w = 192; const h = 96;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); const img = g.createImageData(w, h); const d = img.data;
    const off = sp.charCodeAt(0) * 1.7;
    for (let y = 0; y < h; y += 1) {
      const lat = (y / h - 0.5) * Math.PI; const cl = Math.cos(lat); const sl = Math.sin(lat);
      for (let x = 0; x < w; x += 1) {
        const lon = (x / w) * Math.PI * 2;
        const nx = cl * Math.cos(lon); const ny = sl; const nz = cl * Math.sin(lon);
        const gran = fbm3(nx * 5.8 + off, ny * 5.8, nz * 5.8 - off, 4);
        const spot = fbm3(nx * 11.0 - off, ny * 11.0 + 1.3, nz * 11.0, 2);
        const [r, gr, b] = lerpColorRgb(stopsRgb, clamp(gran * 0.95 + (spot < 0.36 ? -0.32 : (spot - 0.5) * 0.25), 0, 1));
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
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); const img = g.createImageData(w, h); const d = img.data;
    for (let y = 0; y < h; y += 1) {
      const v = y / h; const lat = (v - 0.5) * Math.PI; const cosLat = Math.cos(lat); const sinLat = Math.sin(lat);
      for (let x = 0; x < w; x += 1) {
        const u = x / w; const lon = u * Math.PI * 2;
        const nx = cosLat * Math.cos(lon); const ny = sinLat; const nz = cosLat * Math.sin(lon);
        const idx = (y * w + x) * 4;
        let r = 180; let gr = 180; let b = 180; let a = 255;
        if (kind === 'earth') {
          const n = fbm3(nx * 2.4 + 1.3, ny * 2.4 + 0.7, nz * 2.4 + 2.1, 5);
          if (Math.abs(ny) > 0.84 + (n - 0.5) * 0.14) { r = 236; gr = 244; b = 252; }
          else if (n < 0.51) { const dp = n / 0.51; r = 10 + dp * 28; gr = 48 + dp * 92; b = 122 + dp * 108; }
          else {
            const el = (n - 0.51) / 0.49;
            if (el < 0.35) { r = 40 + el * 75; gr = 126 + el * 85; b = 56 + el * 20; }
            else if (el < 0.68) { r = 118 + el * 95; gr = 138 + el * 48; b = 75 + el * 32; }
            else { r = 198 + el * 52; gr = 192 + el * 50; b = 186 + el * 54; }
          }
        } else if (kind === 'earth_clouds') {
          const n = fbm3(nx * 3.1 + 4.2, ny * 2.6 - 1.1, nz * 3.1 + 0.5, 4);
          r = 246; gr = 250; b = 255; a = Math.round(clamp((n - 0.53) * 3.2, 0, 1) * 225);
        } else if (kind === 'moon') {
          const n = fbm3(nx * 3.5 + 0.4, ny * 3.5, nz * 3.5 + 1.8, 4);
          const cr = fbm3(nx * 9.0, ny * 9.0, nz * 9.0, 2);
          const s = 118 + n * 78 + (cr < 0.38 ? -30 : 0); r = s; gr = s + 2; b = s + 6;
        } else if (kind === 'mercury') {
          const s = 102 + fbm3(nx * 4.2 + 2.1, ny * 4.2, nz * 4.2 - 1.3, 4) * 86; r = s + 6; gr = s + 2; b = s - 4;
        } else if (kind === 'venus') {
          const sw = Math.sin((ny + (fbm3(nx * 2.8, ny * 4.6, nz * 2.8, 4) - 0.5) * 0.28) * 10) * 0.5 + 0.5;
          r = 205 + sw * 38; gr = 172 + sw * 42; b = 112 + sw * 36;
        } else if (kind === 'mars') {
          const n = fbm3(nx * 3.1 + 0.8, ny * 3.1 - 0.4, nz * 3.1 + 1.2, 4);
          if (Math.abs(ny) > 0.89 + (n - 0.5) * 0.1) { r = 232; gr = 224; b = 216; }
          else { r = 138 + n * 88; gr = 68 + n * 58; b = 42 + n * 34; }
        } else if (kind === 'sun') {
          const t = clamp(fbm3(nx * 5.0 + 0.2, ny * 5.0 + 0.5, nz * 5.0, 4) * 1.22 + (fbm3(nx * 11.0, ny * 11.0, nz * 11.0, 3) - 0.5) * 0.25, 0, 1);
          r = 255; gr = 112 + t * 138; b = 20 + Math.pow(t, 2.2) * 195;
        } else if (kind === 'jupiter') {
          const band = Math.sin((ny + (fbm3(nx * 3.2, ny * 8.0, nz * 3.2, 4) - 0.5) * 0.24) * 21) * 0.5 + 0.5;
          r = 165 + band * 72; gr = 118 + band * 78; b = 82 + band * 60;
          const dSpot = Math.hypot((u - 0.35) * 2.2, (v - 0.62) * 5.2);
          if (dSpot < 0.22) { const st = 1 - dSpot / 0.22; r = r * (1 - st * 0.65) + 214 * st * 0.65; gr = gr * (1 - st * 0.65) + 88 * st * 0.65; b = b * (1 - st * 0.65) + 56 * st * 0.65; }
        } else if (kind === 'saturn') {
          const band = Math.sin((ny + (fbm3(nx * 2.4, ny * 6.0, nz * 2.4, 3) - 0.5) * 0.1) * 18) * 0.5 + 0.5;
          r = 198 + band * 44; gr = 176 + band * 40; b = 128 + band * 42;
        } else if (kind === 'uranus') {
          const band = Math.sin(ny * 8) * 0.5 + 0.5; r = 124 + band * 34; gr = 208 + band * 26; b = 224 + band * 22;
        } else if (kind === 'neptune') {
          const band = Math.sin((ny + (fbm3(nx * 3.0, ny * 5.5, nz * 3.0, 3) - 0.5) * 0.16) * 14) * 0.5 + 0.5;
          r = 38 + band * 42; gr = 82 + band * 68; b = 196 + band * 48;
        }
        d[idx] = clamp(Math.round(r), 0, 255); d[idx + 1] = clamp(Math.round(gr), 0, 255);
        d[idx + 2] = clamp(Math.round(b), 0, 255); d[idx + 3] = a;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

  function makeRadialRingGeometry(innerR, outerR, segments) {
    const geo = new THREE.RingGeometry(innerR, outerR, segments || 96, 2);
    const pos = geo.attributes.position; const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      const rad = Math.sqrt(pos.getX(i) * pos.getX(i) + pos.getY(i) * pos.getY(i));
      uv.setXY(i, clamp((rad - innerR) / Math.max(0.0001, outerR - innerR), 0, 1), 0.5);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function makePlanetRingTexture(kind) {
    const key = `ring_${kind}`;
    if (texCache[key]) return texCache[key];
    const w = kind === 'saturn' ? 512 : 256;
    const c = document.createElement('canvas'); c.width = w; c.height = 16;
    const g = c.getContext('2d');
    for (let x = 0; x < w; x += 1) {
      const t = x / (w - 1);
      let r = 220; let gr = 200; let b = 165; let alpha = 0;
      if (kind === 'saturn') {
        if (t < 0.04) alpha = 0;
        else if (t < 0.22) { r = 168; gr = 148; b = 118; alpha = 0.22 + 0.14 * Math.sin(t * 140); }
        else if (t < 0.58) { r = 238; gr = 216; b = 172; alpha = 0.92 * (0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 73)); }
        else if (t < 0.65) alpha = 0.06;
        else if (t < 0.91) { r = 218; gr = 198; b = 162; alpha = 0.68 * (0.86 + 0.14 * Math.sin(t * 190)) * (t > 0.84 && t < 0.86 ? 0.12 : 1); }
        else if (t > 0.955 && t < 0.978) { r = 240; gr = 226; b = 196; alpha = 0.45; }
      } else if (kind === 'jupiter') {
        r = 196; gr = 170; b = 138; alpha = Math.sin(t * Math.PI) * (0.28 + 0.18 * Math.sin(t * 48)) * (t < 0.25 ? 0.45 : 1);
      } else if (kind === 'uranus') {
        r = 148; gr = 216; b = 236;
        alpha = ((t > 0.14 && t < 0.18 ? 0.55 : 0) + (t > 0.34 && t < 0.38 ? 0.45 : 0) + (t > 0.56 && t < 0.6 ? 0.6 : 0) + (t > 0.72 && t < 0.76 ? 0.5 : 0) + (t > 0.88 && t < 0.94 ? 0.95 : 0)) * 0.85;
      } else if (kind === 'neptune') {
        r = 112; gr = 164; b = 244;
        alpha = ((t > 0.24 && t < 0.3 ? 0.45 : 0) + (t > 0.52 && t < 0.58 ? 0.6 : 0) + (t > 0.84 && t < 0.91 ? 0.9 : 0)) * 0.72;
      } else if (kind === 'accretion') {
        r = 255; gr = Math.round(240 - t * 145); b = Math.round(180 * Math.pow(1 - t, 2.1));
        alpha = Math.min(1, Math.pow(1 - t, 0.72) * (0.72 + 0.28 * Math.sin(t * 62)) * 1.15) * (t < 0.05 ? t / 0.05 : 1);
      }
      g.fillStyle = `rgba(${r},${gr},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
      g.fillRect(x, 0, 1, 16);
    }
    const tex = new THREE.CanvasTexture(c);
    texCache[key] = tex;
    return tex;
  }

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
    const stopsRgb = PLASMA_PALETTES[paletteIdx % PLASMA_PALETTES.length].stops.map(parseHexRgb);
    const w = highRes ? 320 : 160; const h = highRes ? 160 : 80;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); const img = g.createImageData(w, h); const d = img.data;
    const off = paletteIdx * 13.7 + 1.1;
    for (let y = 0; y < h; y += 1) {
      const lat = (y / h - 0.5) * Math.PI; const cl = Math.cos(lat); const sl = Math.sin(lat);
      for (let x = 0; x < w; x += 1) {
        const lon = (x / w) * Math.PI * 2;
        const nx = cl * Math.cos(lon); const ny = sl; const nz = cl * Math.sin(lon);
        const n1 = fbm3(nx * 5.2 + off, ny * 5.2 - off * 0.4, nz * 5.2 + off * 0.7, 4);
        const n2 = fbm3(nx * 14.5 - off, ny * 14.5 + 3.2, nz * 14.5 - 2.1, 2);
        const [r, gr, b] = lerpColorRgb(stopsRgb, clamp((n1 * 0.72 + n2 * 0.28 - 0.22) / 0.58, 0, 1));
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

  const GALAXY_MORPHS = ['spiral_blue', 'spiral_gold', 'spiral_cyan', 'spiral_barred', 'spiral_rose', 'elliptical', 'ring', 'edge_on'];

  function makeGalaxyTexture(morph) {
    const mKey = GALAXY_MORPHS.indexOf(morph) >= 0 ? morph : 'spiral_blue';
    const key = `gal_hd_${mKey}`;
    if (texCache[key]) return texCache[key];

    const size = 512;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size); const d = img.data;
    const mid = size * 0.5;
    const invMid = 1 / mid;

    const paletteCfg = {
      spiral_blue: { stops: [[255, 251, 232], [219, 234, 254], [96, 165, 250], [37, 99, 235]], arms: 2, twist: 2.95, h2: ['#f472b6', '#67e8f9', '#93c5fd'], starCount: 3200, knots: 105 },
      spiral_gold: { stops: [[255, 253, 240], [254, 240, 138], [245, 158, 11], [180, 83, 9]], arms: 3, twist: 2.75, h2: ['#fde047', '#fb923c', '#f9a8d4'], starCount: 3000, knots: 85 },
      spiral_cyan: { stops: [[255, 255, 255], [165, 243, 252], [34, 211, 238], [79, 70, 229]], arms: 3, twist: 3.1, h2: ['#67e8f9', '#c084fc', '#f472b6'], starCount: 3400, knots: 110 },
      spiral_barred: { stops: [[255, 251, 228], [253, 224, 71], [125, 211, 252], [59, 130, 246]], arms: 2, twist: 2.65, h2: ['#fb7185', '#38bdf8', '#fde047'], starCount: 3300, knots: 115 },
      spiral_rose: { stops: [[255, 248, 240], [253, 164, 175], [236, 72, 153], [126, 34, 206]], arms: 2, twist: 2.85, h2: ['#f472b6', '#fb7185', '#67e8f9'], starCount: 3500, knots: 130 },
      elliptical: { stops: [[255, 253, 244], [254, 235, 200], [245, 195, 135], [180, 110, 52]], arms: 0, twist: 0, h2: ['#fef08a', '#fed7aa'], starCount: 2400, knots: 40 },
      ring: { stops: [[255, 250, 224], [125, 211, 252], [56, 189, 248], [139, 92, 246]], arms: 0, twist: 0, h2: ['#38bdf8', '#f472b6', '#bae6fd'], starCount: 3000, knots: 95 },
      edge_on: { stops: [[255, 252, 236], [253, 224, 132], [217, 155, 86], [120, 72, 48]], arms: 0, twist: 0, h2: ['#fb7185', '#fde047', '#93c5fd'], starCount: 2800, knots: 72 },
    }[mKey];

    const stops = paletteCfg.stops;
    const nStops = stops.length - 1;
    const seedVal = 701 + GALAXY_MORPHS.indexOf(mKey) * 197;
    const rand = seededRandom(seedVal);

    // Pasada analítica ultrarrápida (espirales logarítmicas + bandas oscuras de polvo, sin asignaciones)
    for (let y = 0; y < size; y += 1) {
      const dy = (y - mid) * invMid;
      const dy2 = dy * dy;
      const rowOff = y * size;
      for (let x = 0; x < size; x += 1) {
        const dx = (x - mid) * invMid;
        const r2 = dx * dx + dy2;
        if (r2 >= 1) continue;
        const r = Math.sqrt(r2);
        const ang = Math.atan2(dy, dx);
        const feather = 1 - r2 * r2;
        let bright = 0;
        let dust = 1;
        let colT = r;

        if (mKey === 'elliptical') {
          bright = Math.exp(-Math.pow(r / 0.36, 0.72) * 1.45) * 1.25;
          const micro = 0.94 + 0.06 * Math.sin(dx * 34 + dy * 18) * Math.cos(dy * 29 - dx * 15);
          bright *= micro;
          colT = r * 1.18;
        } else if (mKey === 'edge_on') {
          const rx = dx < 0 ? -dx : dx;
          const ay = dy < 0 ? -dy : dy;
          const oneMinusRx = rx < 1 ? 1 - rx : 0;
          const disc = Math.exp(-dy2 / 0.0068) * oneMinusRx * Math.sqrt(Math.sqrt(oneMinusRx)) * 1.05;
          const bulge = Math.exp(-(dx * dx) / 0.032 - dy2 / 0.024) * 1.22;
          const halo = Math.exp(-(dx * dx) / 0.14 - dy2 / 0.08) * 0.24;
          const laneTurb = Math.sin(dx * 24) * 0.008 + Math.cos(dx * 53 + 1.2) * 0.004;
          const ldRaw = dy - laneTurb;
          const laneDist = ldRaw < 0 ? -ldRaw : ldRaw;
          dust = laneDist < 0.026 && rx > 0.05 && rx < 0.92
            ? 0.16 + 0.84 * (laneDist / 0.026) * Math.sqrt(laneDist / 0.026)
            : 1;
          bright = disc + bulge + halo;
          colT = rx * 0.95 + ay * 0.55;
        } else if (mKey === 'ring') {
          const core = Math.exp(-r2 / 0.028) * 1.25;
          const ringDist = (r - 0.64) / 0.095;
          const turb = Math.sin(ang * 9 + r * 20) * 0.16 + Math.cos(ang * 17 - r * 31) * 0.1;
          const outerRing = Math.exp(-ringDist * ringDist) * (0.82 + turb);
          const innerD = (r - 0.34) / 0.045;
          const innerRing = Math.exp(-innerD * innerD) * 0.32;
          const sp0 = Math.cos(ang * 6 + r * 8) * 0.5 + 0.5;
          const sp2 = sp0 * sp0;
          const spokes = sp2 * sp2 * (r > 0.18 && r < 0.62 ? 0.22 : 0);
          bright = core + outerRing * 1.08 + innerRing + spokes;
          dust = r > 0.48 && r < 0.57 ? 0.52 : 1;
          colT = r < 0.28 ? r * 1.1 : 0.45 + (r - 0.28) * 0.82;
        } else {
          const arms = paletteCfg.arms;
          const logR = Math.log(r + 0.085);
          const phase = ang * arms + logR * paletteCfg.twist * arms;
          const warp = 0.28 * Math.sin(ang * 5 - r * 16) + 0.16 * Math.cos(ang * 11 + r * 27);
          const armBase = Math.cos(phase + warp) * 0.5 + 0.5;
          const armSharp = armBase > 0 ? armBase * armBase * Math.sqrt(armBase) : 0;
          const fineStrands = 0.78 + 0.22 * Math.sin(ang * 14 + logR * 19) * Math.cos(dx * 28 - dy * 28);
          const dustWave = Math.cos(phase + 0.65 + warp * 0.8);
          dust = (dustWave > 0.68 && r > 0.12 && r < 0.88)
            ? 1 - (dustWave - 0.68) * 1.95
            : 1;
          const core = Math.exp(-r2 / (mKey === 'spiral_barred' ? 0.018 : 0.028)) * 1.32;
          let bar = 0;
          if (mKey === 'spiral_barred') {
            const bRotX = dx * 0.88 + dy * 0.47;
            const bRotY = -dx * 0.47 + dy * 0.88;
            bar = Math.exp(-(bRotX * bRotX) / 0.095 - (bRotY * bRotY) / 0.0085) * 0.92;
          }
          const omr = 1 - r;
          const disk = omr * Math.sqrt(Math.sqrt(omr * omr)) * (0.14 + 1.05 * armSharp * fineStrands);
          const w0 = Math.cos(phase * 2 - 0.4) * 0.5 + 0.5;
          const wisps = w0 * w0 * w0 * omr * 0.22;
          bright = core + bar + disk + wisps;
          colT = r * 1.08 + (1 - armSharp) * 0.18 - (core > 0.45 ? 0.3 : 0);
        }

        const ct = colT < 0 ? 0 : colT > 1 ? 1 : colT;
        const cu = ct * nStops;
        const ci = cu >= nStops ? nStops - 1 : cu | 0;
        const cf = cu - ci;
        const ca = stops[ci];
        const cb = stops[ci + 1];
        const shade = dust < 0.14 ? 0.14 : dust > 1 ? 1 : dust;
        const alpha = bright * feather * (0.65 + 0.35 * shade);
        const aClamped = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
        const idx = (rowOff + x) * 4;
        d[idx] = ((ca[0] + (cb[0] - ca[0]) * cf) * shade) | 0;
        d[idx + 1] = ((ca[1] + (cb[1] - ca[1]) * cf) * shade) | 0;
        d[idx + 2] = ((ca[2] + (cb[2] - ca[2]) * cf) * shade) | 0;
        d[idx + 3] = (aClamped * 255) | 0;
      }
    }
    g.putImageData(img, 0, 0);

    // Núcleo brillante suave
    if (typeof g.createRadialGradient === 'function') {
      const cGrad = g.createRadialGradient(mid, mid, 0, mid, mid, mKey === 'edge_on' ? 68 : 82);
      cGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
      cGrad.addColorStop(0.24, `rgba(${stops[0][0]},${stops[0][1]},${stops[0][2]},0.48)`);
      cGrad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cGrad;
      g.fillRect(0, 0, size, size);
    }

    // Filamentos H-II (cúmulos rosados/cian de formación estelar)
    const h2List = paletteCfg.h2 || ['#f472b6', '#67e8f9'];
    const sampleGalPos = (useRing) => {
      let x = 0; let y = 0;
      if (mKey === 'edge_on') {
        const sx = (rand() - 0.5) * 1.78;
        const spread = Math.exp(-Math.abs(sx) * 2.1) * 0.08 + 0.018;
        x = sx; y = (rand() + rand() - 1) * spread;
      } else if (mKey === 'elliptical') {
        const r = Math.pow(rand(), 1.35) * 0.86;
        const a = rand() * Math.PI * 2;
        x = Math.cos(a) * r; y = Math.sin(a) * r;
      } else if (mKey === 'ring') {
        const r = useRing || rand() < 0.72 ? 0.64 + (rand() - 0.5) * 0.14 : Math.pow(rand(), 1.1) * 0.34;
        const a = rand() * Math.PI * 2;
        x = Math.cos(a) * r; y = Math.sin(a) * r;
      } else {
        const r = 0.06 + Math.pow(rand(), 0.76) * 0.88;
        const armIdx = Math.floor(rand() * paletteCfg.arms);
        const logR = Math.log(r + 0.085);
        const baseA = (armIdx / paletteCfg.arms) * Math.PI * 2 - logR * paletteCfg.twist;
        const scatter = (rand() + rand() - 1) * (0.28 + r * 0.18);
        const a = baseA + scatter;
        x = Math.cos(a) * r; y = Math.sin(a) * r;
        if (mKey === 'spiral_barred' && rand() < 0.22) {
          const t = (rand() - 0.5) * 0.78;
          const w = (rand() - 0.5) * 0.12;
          x = t * 0.88 - w * 0.47; y = t * 0.47 + w * 0.88;
        }
      }
      return [mid + x * mid * 0.96, mid + y * mid * 0.96, Math.hypot(x, y)];
    };

    for (let i = 0; i < paletteCfg.knots; i += 1) {
      const [kx, ky, kr] = sampleGalPos(true);
      const rad = 2.4 + rand() * 5.8;
      const colHex = h2List[i % h2List.length];
      const [hr, hg, hb] = parseHexRgb(colHex);
      if (typeof g.createRadialGradient === 'function') {
        const kg = g.createRadialGradient(kx, ky, 0, kx, ky, rad);
        kg.addColorStop(0, `rgba(255,255,255,${(0.65 * (1 - kr * 0.35)).toFixed(2)})`);
        kg.addColorStop(0.35, `rgba(${hr},${hg},${hb},${(0.75 * (1 - kr * 0.3)).toFixed(2)})`);
        kg.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
        g.fillStyle = kg;
        g.fillRect(kx - rad, ky - rad, rad * 2, rad * 2);
      }
    }

    // 2,400–3,500 estrellas puntuales nítidas resueltas a lo largo de los brazos
    for (let i = 0; i < paletteCfg.starCount; i += 1) {
      const [sx, sy, sr] = sampleGalPos(false);
      if (sr > 0.96) continue;
      const sz = rand() < 0.08 ? 2.1 : rand() < 0.35 ? 1.45 : 1.0;
      const pMix = rand();
      let fill;
      if (pMix < 0.5) fill = 'rgba(255,255,255,0.92)';
      else if (pMix < 0.78) fill = `rgba(${stops[1][0]},${stops[1][1]},${stops[1][2]},0.86)`;
      else fill = `rgba(${stops[2][0]},${stops[2][1]},${stops[2][2]},0.82)`;
      g.fillStyle = fill;
      g.fillRect(sx, sy, sz, sz);
    }

    const tex = new THREE.CanvasTexture(c);
    const maxAniso = renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? Math.min(16, renderer.capabilities.getMaxAnisotropy())
      : 8;
    tex.anisotropy = maxAniso;
    if (THREE.LinearMipmapLinearFilter) tex.minFilter = THREE.LinearMipmapLinearFilter;
    if (THREE.LinearFilter) tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    texCache[key] = tex;
    return tex;
  }

  function buildHeroGalaxyStarCloud(morph, size, seed) {
    const count = 240;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(seed);
    const half = size * 0.48;
    const cCore = new THREE.Color('#fffbeb');
    const cMid = new THREE.Color(
      morph === 'spiral_gold' ? '#fde047'
        : morph === 'spiral_rose' ? '#f472b6'
          : morph === 'elliptical' ? '#fed7aa'
            : morph === 'edge_on' ? '#fcd34d'
              : '#7dd3fc'
    );
    const cOut = new THREE.Color(morph === 'spiral_rose' ? '#c084fc' : morph === 'spiral_gold' ? '#fb923c' : '#60a5fa');
    const arms = morph === 'spiral_gold' || morph === 'spiral_cyan' ? 3 : 2;
    const twist = morph === 'spiral_cyan' ? 3.1 : 2.75;

    for (let i = 0; i < count; i += 1) {
      let x = 0; let y = 0; let z = 0; let t = 0;
      if (morph === 'elliptical') {
        const r = Math.pow(rand(), 1.2) * half * 0.9;
        const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
        x = r * Math.sin(ph) * Math.cos(th); y = r * Math.sin(ph) * Math.sin(th); z = r * Math.cos(ph) * 0.65;
        t = r / half;
      } else if (morph === 'edge_on') {
        const rx = (rand() - 0.5) * 1.92 * half;
        const ry = (rand() + rand() - 1) * (Math.abs(rx) < half * 0.25 ? half * 0.16 : half * 0.045);
        const rz = (rand() - 0.5) * half * 0.18;
        x = rx; y = ry; z = rz; t = Math.abs(rx) / half;
      } else if (morph === 'ring') {
        const isRing = rand() < 0.72;
        const r = isRing ? half * (0.62 + (rand() - 0.5) * 0.15) : Math.pow(rand(), 1.1) * half * 0.24;
        const a = rand() * Math.PI * 2;
        x = Math.cos(a) * r; y = Math.sin(a) * r; z = (rand() - 0.5) * half * (isRing ? 0.04 : 0.12);
        t = r / half;
      } else {
        const rNorm = 0.05 + Math.pow(rand(), 0.78) * 0.9;
        const arm = i % arms;
        const a = (arm / arms) * Math.PI * 2 - Math.log(rNorm + 0.085) * twist + (rand() + rand() - 1) * 0.36;
        const r = rNorm * half;
        x = Math.cos(a) * r; y = Math.sin(a) * r;
        z = (rand() + rand() - 1) * half * (rNorm < 0.24 ? 0.14 : 0.04);
        t = rNorm;
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const mc = new THREE.Color().copy(t < 0.28 ? cCore : cMid).lerp(cOut, clamp(t, 0, 1));
      const br = 0.65 + rand() * 0.35;
      col[i * 3] = mc.r * br; col[i * 3 + 1] = mc.g * br; col[i * 3 + 2] = mc.b * br;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: Math.max(0.14, size * 0.032),
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    mat.userData.baseOpacity = 0.85;
    return new THREE.Points(geo, mat);
  }

  // 16,000 estrellas de fondo en sectores espaciales con frustum culling
  function buildBackgroundStars() {
    const count = 16000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(4242);
    const palette = [
      new THREE.Color('#ffffff'), new THREE.Color('#bae6fd'), new THREE.Color('#fde68a'),
      new THREE.Color('#ddd6fe'), new THREE.Color('#fed7aa'),
    ];
    for (let i = 0; i < count; i += 1) {
      const r = 700 + rand() * 2400;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph);
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const c = palette[Math.floor(rand() * palette.length)];
      const br = 0.36 + rand() * 0.64;
      col[i * 3] = c.r * br; col[i * 3 + 1] = c.g * br; col[i * 3 + 2] = c.b * br;
    }
    bgStars = buildChunkedPointCloud(pos, col, {
      size: 2.8, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending,
    }, 3, 99999, -1);
    scene.add(bgStars);
  }

  // Capa 0: Tierra y Luna
  function buildLayerEarthMoon() {
    const group = new THREE.Group();
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 48, 32),
      new THREE.MeshStandardMaterial({ map: makePlanetTexture('earth'), roughness: 0.68, metalness: 0.08, emissive: new THREE.Color('#0c2d52'), emissiveIntensity: 0.25 })
    );
    earth.rotation.z = 0.409; group.add(earth);
    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(3.92, 40, 28),
      new THREE.MeshStandardMaterial({ map: makePlanetTexture('earth_clouds'), transparent: true, opacity: 0.88, depthWrite: false })
    );
    clouds.material.userData.baseOpacity = 0.88; group.add(clouds);
    const atmo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeExponentialGlowTexture('#38bdf8', 3.4, 0.58), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    atmo.scale.set(12.2, 12.2, 1); atmo.material.userData.baseOpacity = 0.75; group.add(atmo);
    group.add(makeOrbitRing(13.5, 0x38bdf8, 0.35));
    const moonPivot = new THREE.Group();
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1.04, 32, 24), new THREE.MeshStandardMaterial({ map: makePlanetTexture('moon'), roughness: 0.92, metalness: 0.02 }));
    moon.position.set(13.5, 0.4, 0); moonPivot.add(moon); group.add(moonPivot);
    const leoRing = makeOrbitRing(6.1, 0x67e8f9, 0.2); leoRing.rotation.x = 0.24; group.add(leoRing);

    registerPickable(earth, { layer: 0, id: 'lm_earth', name: 'Tierra', subtitle: '12,742 km · 3.ª órbita solar', fact: 'Su campo magnético y atmósfera protegen la vida; vista real respecto al Sol.', color: '#38bdf8', inspectDist: 16, getObject: () => earth }, true);
    registerPickable(moon, { layer: 0, id: 'lm_moon', name: 'Luna', subtitle: '3,475 km · 384,400 km de distancia', fact: 'Se aleja de la Tierra unos 3.8 cm cada año debido a las fuerzas de marea.', color: '#cbd5e1', inspectDist: 6.5, getObject: () => moon }, true);

    registerMaterialFade(group);
    return { group, data: { earth, clouds, moonPivot, moon } };
  }

  // Capa 1: Sistema Solar (4k asteroides, 1.4k Troyanos, 8k Kuiper, 6 enanos, Cometa Halley, 20 lunas)
  function buildLayerSolarSystem() {
    const group = new THREE.Group();
    const defs = (window.COSMOS_SCALES && window.COSMOS_SCALES.SOLAR_PLANETS) || [];
    const dwarfs = (window.COSMOS_SCALES && window.COSMOS_SCALES.DWARF_PLANETS) || [];

    const sun = new THREE.Mesh(new THREE.SphereGeometry(2.55, 48, 32), new THREE.MeshBasicMaterial({ map: makePlanetTexture('sun') }));
    group.add(sun);
    const cIn = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture('#fff7d6', 2.6, 0.82), transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
    cIn.scale.set(9.2, 9.2, 1); cIn.material.userData.baseOpacity = 0.88; group.add(cIn);
    const cOut = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture('#fb923c', 3.4, 0.42), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    cOut.scale.set(17.5, 17.5, 1); cOut.material.userData.baseOpacity = 0.65; group.add(cOut);
    registerPickable(sun, { layer: 1, id: 'lm_sun', name: 'Sol', subtitle: '1.39M km · Estrella G2V', fact: 'Concentra el 99.86% de la masa del Sistema Solar.', color: '#fde047', inspectDist: 10, getObject: () => sun }, true);

    const planets = [];
    const earthLocalPos = new THREE.Vector3(9.8, 0, 0);
    const notableMoons = ['s_luna', 's_io', 's_europa', 's_ganymede', 's_callisto', 's_titan', 's_enceladus', 's_titania', 's_triton'];

    defs.forEach((pd) => {
      group.add(makeOrbitRing(pd.r, pd.id === 'earth_s' ? 0x38bdf8 : 0x94a3b8, pd.id === 'earth_s' ? 0.34 : 0.2));
      const planetRoot = new THREE.Group();
      planetRoot.position.set(Math.cos(pd.angle) * pd.r, 0, Math.sin(pd.angle) * pd.r);
      group.add(planetRoot);
      const tiltGroup = new THREE.Group(); tiltGroup.rotation.z = pd.tilt || 0; planetRoot.add(tiltGroup);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.size, 32, 24),
        new THREE.MeshStandardMaterial({ map: makePlanetTexture(pd.tex), roughness: 0.68, emissive: new THREE.Color(pd.color), emissiveIntensity: 0.14 })
      );
      tiltGroup.add(mesh);
      if (pd.id === 'earth_s') earthLocalPos.copy(planetRoot.position);
      if (pd.rings) {
        const ringMat = new THREE.MeshBasicMaterial({ map: makePlanetRingTexture(pd.rings.kind), side: THREE.DoubleSide, transparent: true, opacity: pd.rings.opacity, depthWrite: false });
        ringMat.userData.baseOpacity = pd.rings.opacity;
        const ring = new THREE.Mesh(makeRadialRingGeometry(pd.size * pd.rings.inner, pd.size * pd.rings.outer, 96), ringMat);
        ring.rotation.x = Math.PI / 2; tiltGroup.add(ring);
      }
      const moonsGroup = new THREE.Group(); tiltGroup.add(moonsGroup);
      const moonEntries = [];
      (pd.moons || []).forEach((md) => {
        const mOrbit = makeOrbitRing(md.r, 0x94a3b8, 0.16, 48); mOrbit.rotation.x = md.inc || 0; moonsGroup.add(mOrbit);
        const pivot = new THREE.Group(); pivot.rotation.x = md.inc || 0;
        const mMesh = new THREE.Mesh(new THREE.SphereGeometry(md.size, 16, 12), new THREE.MeshStandardMaterial({ color: md.color, roughness: 0.85, emissive: new THREE.Color(md.color), emissiveIntensity: 0.14 }));
        mMesh.position.set(Math.cos(md.phase) * md.r, 0, Math.sin(md.phase) * md.r);
        pivot.add(mMesh); moonsGroup.add(pivot);
        moonEntries.push({ def: md, pivot, mesh: mMesh });
        registerPickable(mMesh, { layer: 1, id: 'lm_' + md.id, name: md.name, subtitle: `Luna de ${pd.name}`, fact: md.fact, color: md.color, inspectDist: Math.max(1.2, md.size * 18), getObject: () => mMesh }, notableMoons.includes(md.id));
      });
      registerCullable(planetRoot, pd.size * 4.5 + 1.5, 420, 1, false);
      planets.push({ def: pd, root: planetRoot, mesh, moons: moonEntries });
      registerPickable(mesh, { layer: 1, id: 'lm_' + pd.id, name: pd.name, subtitle: `${pd.auLabel} · ${pd.moons.length} ${pd.moons.length === 1 ? 'luna' : 'lunas'} mayores`, fact: pd.fact, color: pd.color, inspectDist: Math.max(3.2, pd.size * 5.8), getObject: () => planetRoot }, true);
    });

    const rand = seededRandom(101);
    const astCount = 4000;
    const astPos = new Float32Array(astCount * 3);
    for (let i = 0; i < astCount; i += 1) {
      const a = rand() * Math.PI * 2; const r = 13.7 + rand() * 2.5;
      astPos[i * 3] = Math.cos(a) * r; astPos[i * 3 + 1] = (rand() - 0.5) * 0.85; astPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const belt = buildChunkedPointCloud(astPos, null, { color: 0xcbd5e1, size: 0.18, transparent: true, opacity: 0.58, depthWrite: false }, 3, 280, 1);
    group.add(belt);

    // 1,400 Troyanos de Júpiter (L4 · Griegos y L5 · Troyanos, bloqueados a ±60°)
    const trojanCount = 1400;
    const tPos = new Float32Array(trojanCount * 3);
    const tCol = new Float32Array(trojanCount * 3);
    const trojanPal = [
      new THREE.Color('#cbd5e1'),
      new THREE.Color('#d6c6b8'),
      new THREE.Color('#e5c88c'),
      new THREE.Color('#94a3b8'),
    ];
    const jupBaseAngle = 0.9;
    const jupBaseR = 17.6;
    const gaussT = () => (rand() + rand() + rand() - 1.5) / 1.5;
    for (let i = 0; i < trojanCount; i += 1) {
      const side = i % 2 === 0 ? Math.PI / 3 : -Math.PI / 3;
      const aSpread = gaussT() * 0.58;
      const a = jupBaseAngle + side + aSpread;
      const r = jupBaseR + gaussT() * 1.45;
      tPos[i * 3] = Math.cos(a) * r;
      tPos[i * 3 + 1] = gaussT() * 1.35;
      tPos[i * 3 + 2] = Math.sin(a) * r;
      const c = trojanPal[Math.floor(rand() * trojanPal.length)];
      const br = 0.58 + rand() * 0.42;
      tCol[i * 3] = c.r * br; tCol[i * 3 + 1] = c.g * br; tCol[i * 3 + 2] = c.b * br;
    }
    const trojans = buildChunkedPointCloud(tPos, tCol, { size: 0.14, vertexColors: true, transparent: true, opacity: 0.44, depthWrite: false }, 2, 280, 1);
    const regionHitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    regionHitMat.userData.baseOpacity = 0;

    // Hit mesh completo del Cinturón Principal de Asteroides (2.2–3.3 UA)
    const mainBeltGeo = new THREE.TorusGeometry(14.95, 1.35, 10, 64);
    mainBeltGeo.rotateX(Math.PI / 2);
    const mainBeltHit = new THREE.Mesh(mainBeltGeo, regionHitMat);
    mainBeltHit.scale.set(1, 0.5, 1);
    group.add(mainBeltHit);
    const mainBeltAnchor = new THREE.Object3D();
    mainBeltAnchor.position.set(10.6, 0, -10.6);
    group.add(mainBeltAnchor);
    registerPickable(mainBeltHit, {
      layer: 1, id: 'lm_main_belt', name: 'Cinturón de Asteroides',
      subtitle: '2.2–3.3 UA · Entre Marte y Júpiter',
      fact: 'Alberga millones de cuerpos rocosos y metálicos remanentes de la formación del Sistema Solar; Ceres concentra casi un tercio de su masa total.',
      color: '#cbd5e1', inspectDist: 22, isRegionHit: true, getObject: () => mainBeltAnchor,
    }, true);

    // Hit arcs completos para Troyanos L4 (Griegos) y L5 (Troyanos), girando junto a Júpiter
    const l4Ang = jupBaseAngle + Math.PI / 3;
    const l5Ang = jupBaseAngle - Math.PI / 3;
    const arcSpan = 1.18;
    const l4Geo = new THREE.TorusGeometry(jupBaseR, 1.75, 8, 24, arcSpan);
    l4Geo.rotateZ(l4Ang - arcSpan / 2);
    l4Geo.rotateX(Math.PI / 2);
    const l4Hit = new THREE.Mesh(l4Geo, regionHitMat);
    trojans.add(l4Hit);
    const l4Anchor = new THREE.Object3D();
    l4Anchor.position.set(Math.cos(l4Ang) * jupBaseR, 0, Math.sin(l4Ang) * jupBaseR);
    trojans.add(l4Anchor);
    registerPickable(l4Hit, {
      layer: 1, id: 'lm_trojans_l4', name: 'Troyanos L4',
      subtitle: '5.20 UA · Campo Griego (+60°)',
      fact: 'Enjambre real de miles de asteroides atrapados en el punto de Lagrange L4, siempre 60° delante de Júpiter.',
      color: '#e5c88c', inspectDist: 16, isRegionHit: true, getObject: () => l4Anchor,
    }, true);

    const l5Geo = new THREE.TorusGeometry(jupBaseR, 1.75, 8, 24, arcSpan);
    l5Geo.rotateZ(l5Ang - arcSpan / 2);
    l5Geo.rotateX(Math.PI / 2);
    const l5Hit = new THREE.Mesh(l5Geo, regionHitMat);
    trojans.add(l5Hit);
    const l5Anchor = new THREE.Object3D();
    l5Anchor.position.set(Math.cos(l5Ang) * jupBaseR, 0, Math.sin(l5Ang) * jupBaseR);
    trojans.add(l5Anchor);
    registerPickable(l5Hit, {
      layer: 1, id: 'lm_trojans_l5', name: 'Troyanos L5',
      subtitle: '5.20 UA · Campo Troyano (−60°)',
      fact: 'Segundo enjambre de asteroides atrapado en equilibrio gravitacional en L5, siempre 60° detrás de Júpiter.',
      color: '#d6c6b8', inspectDist: 16, isRegionHit: true, getObject: () => l5Anchor,
    }, true);
    group.add(trojans);

    const kCount = 8000;
    const kPos = new Float32Array(kCount * 3);
    const kCol = new Float32Array(kCount * 3);
    const iceA = new THREE.Color('#93c5fd'); const iceB = new THREE.Color('#cbd5e1');
    for (let i = 0; i < kCount; i += 1) {
      const a = rand() * Math.PI * 2; const r = 32.5 + rand() * 13.0;
      kPos[i * 3] = Math.cos(a) * r; kPos[i * 3 + 1] = (rand() - 0.5) * 3.4; kPos[i * 3 + 2] = Math.sin(a) * r;
      const mc = rand() > 0.45 ? iceA : iceB;
      kCol[i * 3] = mc.r; kCol[i * 3 + 1] = mc.g; kCol[i * 3 + 2] = mc.b;
    }
    const kuiper = buildChunkedPointCloud(kPos, kCol, { size: 0.2, vertexColors: true, transparent: true, opacity: 0.54, depthWrite: false }, 3, 420, 1);
    group.add(kuiper);

    const dwarfEntries = [];
    dwarfs.forEach((dw) => {
      const orb = makeOrbitRing(dw.r, 0x93c5fd, 0.16); orb.rotation.x = dw.inc || 0; group.add(orb);
      const pivot = new THREE.Group(); pivot.rotation.x = dw.inc || 0;
      const root = new THREE.Group(); root.position.set(dw.r * Math.cos(dw.angle), 0, dw.r * Math.sin(dw.angle));
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(dw.size, 18, 14), new THREE.MeshStandardMaterial({ color: dw.color, roughness: 0.85, emissive: dw.color, emissiveIntensity: 0.16 }));
      if (dw.elongate) mesh.scale.set(1.6, 0.85, 1.0);
      root.add(mesh);
      let charon = null;
      if (dw.hasCharon) {
        charon = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 }));
        charon.position.set(0.46, 0.04, 0); root.add(charon);
        registerPickable(charon, { layer: 1, id: 'lm_charon', name: 'Caronte', subtitle: 'Luna mayor de Plutón', fact: 'Tan grande respecto a Plutón que ambos orbitan un baricentro exterior.', color: '#94a3b8', inspectDist: 1.4, getObject: () => charon }, false);
      }
      pivot.add(root); group.add(pivot);
      registerCullable(root, 1.2, 420, 1, false);
      dwarfEntries.push({ def: dw, pivot, root, charon });
      registerPickable(mesh, { layer: 1, id: 'lm_' + dw.id, name: dw.name, subtitle: dw.auLabel, fact: dw.fact, color: dw.color, inspectDist: 2.2, getObject: () => root }, dw.id === 'pluto' || dw.id === 'ceres' || dw.id === 'sedna');
    });

    const halleyGroup = new THREE.Group();
    const halleyCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
    const halleyTail = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 3.6, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    halleyTail.position.z = -1.8; halleyTail.rotation.x = Math.PI / 2;
    halleyGroup.add(halleyCore); halleyGroup.add(halleyTail);
    group.add(halleyGroup);
    registerPickable(halleyCore, { layer: 1, id: 'lm_halley', name: 'Cometa Halley', subtitle: 'Órbita elíptica · ~75 años', fact: 'El cometa periódico más célebre; su cola de gas ionizado siempre apunta lejos del Sol.', color: '#67e8f9', inspectDist: 3.2, getObject: () => halleyGroup }, false);

    // Hit mesh completo del Cinturón de Kuiper (30–50 UA)
    const kuiperGeo = new THREE.TorusGeometry(39.0, 6.4, 10, 64);
    kuiperGeo.rotateX(Math.PI / 2);
    const kuiperHit = new THREE.Mesh(kuiperGeo, regionHitMat);
    kuiperHit.scale.set(1, 0.34, 1);
    group.add(kuiperHit);
    const kuiperAnchor = new THREE.Object3D(); kuiperAnchor.position.set(-37, 0, -10); group.add(kuiperAnchor);
    registerPickable(kuiperHit, {
      layer: 1, id: 'lm_kuiper', name: 'Cinturón de Kuiper',
      subtitle: '30–50 UA · Objetos helados transneptunianos',
      fact: 'Segundo gran cinturón más allá de Neptuno, hogar de Plutón, Haumea, Makemake y miles de mundos de hielo y cometas de periodo corto.',
      color: '#93c5fd', inspectDist: 34, isRegionHit: true, getObject: () => kuiperAnchor,
    }, true);

    registerMaterialFade(group);
    return { group, data: { sun, planets, belt, trojans, kuiper, dwarfs: dwarfEntries, halleyGroup, earthLocalPos } };
  }

  // Capa 2: Vecindario Estelar (8k Oort en octantes, 40 estrellas reales, 18k fondo local)
  function buildLayerInterstellar() {
    const group = new THREE.Group();
    const stars = (window.COSMOS_SCALES && window.COSMOS_SCALES.NEARBY_STARS) || [];
    const lyScale = (window.COSMOS_SCALES && window.COSMOS_SCALES.LY_SCALE) || 1.35;
    const rand = seededRandom(202);

    const oortCount = 8000;
    const oortPos = new Float32Array(oortCount * 3);
    const oortCol = new Float32Array(oortCount * 3);
    const oortA = new THREE.Color('#38bdf8'); const oortB = new THREE.Color('#0284c7'); const oortC = new THREE.Color('#bae6fd');
    for (let i = 0; i < oortCount; i += 1) {
      const r = 1.15 + Math.pow(rand(), 0.34) * 1.28;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      oortPos[i * 3] = r * Math.sin(ph) * Math.cos(th); oortPos[i * 3 + 1] = r * Math.cos(ph); oortPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const t = rand(); const mc = t < 0.45 ? oortA : t < 0.8 ? oortB : oortC; const br = 0.32 + (r / 2.43) * 0.68;
      oortCol[i * 3] = mc.r * br; oortCol[i * 3 + 1] = mc.g * br; oortCol[i * 3 + 2] = mc.b * br;
    }
    const oortCloud = buildChunkedPointCloud(oortPos, oortCol, { size: 0.14, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.64, blending: THREE.AdditiveBlending, depthWrite: false }, 2, 120, 2);
    group.add(oortCloud);

    const oortGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture('#0ea5e9', 2.4, 0.24), transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false }));
    oortGlow.scale.set(5.4, 5.4, 1); oortGlow.material.userData.baseOpacity = 0.58; group.add(oortGlow);
    const sunCross = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeDiffractionCrossTexture('#fef9c3'), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    sunCross.scale.set(1.5, 1.5, 1); sunCross.material.userData.baseOpacity = 0.95; group.add(sunCross);
    const oortHit = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    oortHit.material.userData.baseOpacity = 0; group.add(oortHit);
    registerPickable(oortHit, { layer: 2, id: 'lm_oort', name: 'Nube de Oort', subtitle: '~100,000 UA (~1.6 AL)', fact: 'Envoltura esférica de billones de núcleos cometarios helados.', color: '#38bdf8', inspectDist: 7.5, getObject: () => oortHit }, false);

    [5, 10, 20, 40].forEach((ly) => group.add(makeOrbitRing(ly * lyScale, 0x38bdf8, 0.14, 96)));

    const rayPts = [];
    const companionPivots = [];
    const prominentLabels = ['sol', 'proxima', 'barnard', 'sirius', 'epsilon_eri', 'procyon', 'tau_ceti', 'altair', 'vega', 'fomalhaut', 'pollux', 'arcturus', 'trappist1', 'betelgeuse', 'rigel', 'antares', 'deneb', 'alnilam'];

    stars.forEach((st) => {
      const p = new THREE.Vector3(st.pos[0], st.pos[1], st.pos[2]);
      const stGroup = new THREE.Group(); stGroup.position.copy(p); group.add(stGroup);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture(st.color, 2.7, 0.88), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      const sc = st.id === 'sol' ? 1.45 : st.size * 3.4; spr.scale.set(sc, sc, 1); spr.material.userData.baseOpacity = 0.9; stGroup.add(spr);
      const rad = st.id === 'sol' ? 0.14 : st.size * 0.34;
      const core = new THREE.Mesh(new THREE.SphereGeometry(rad, 32, 24), new THREE.MeshBasicMaterial({ map: makeStarTexture(st.spectral || 'G') }));
      stGroup.add(core);

      if (st.debrisRing) {
        const dRing = new THREE.Mesh(makeRadialRingGeometry(rad * 2.2, rad * 3.2, 64), new THREE.MeshBasicMaterial({ color: '#bae6fd', side: THREE.DoubleSide, transparent: true, opacity: 0.32, depthWrite: false }));
        dRing.rotation.x = Math.PI / 2.4; dRing.material.userData.baseOpacity = 0.32; stGroup.add(dRing);
      }
      if (st.distLy > 0 && st.distLy < 60) rayPts.push(new THREE.Vector3(0, 0, 0), p);
      registerCullable(stGroup, rad * 5 + 2.0, 400, 2, false);

      registerPickable(core, {
        layer: 2, id: 'lm_st_' + st.id, name: st.name,
        subtitle: st.distLy === 0 ? 'Centro local · Nube de Oort' : `${st.distLy} AL · ${st.type}`,
        fact: `${st.fact} Temperatura: ~${st.tempK.toLocaleString('es-MX')} K.`,
        color: st.color, inspectDist: st.companions ? 3.2 : Math.max(2.0, rad * 6.5), getObject: () => core,
      }, prominentLabels.includes(st.id));

      if (st.companions && st.companions.length) {
        const compGroup = new THREE.Group(); stGroup.add(compGroup);
        st.companions.forEach((cp) => {
          compGroup.add(makeOrbitRing(cp.r, 0x94a3b8, 0.25, 48));
          const cMesh = new THREE.Mesh(new THREE.SphereGeometry(cp.size, 18, 14), new THREE.MeshStandardMaterial({ color: cp.color, roughness: 0.72, emissive: cp.color, emissiveIntensity: 0.25 }));
          cMesh.position.set(Math.cos(cp.phase) * cp.r, 0, Math.sin(cp.phase) * cp.r);
          compGroup.add(cMesh); companionPivots.push({ mesh: cMesh, def: cp });
          registerPickable(cMesh, { layer: 2, id: `lm_cp_${st.id}_${cp.name}`, name: `${st.name} ${cp.name}`, subtitle: `Exoplaneta / Compañera de ${st.name}`, fact: `Orbita alrededor de ${st.name} a ${st.distLy} años luz.`, color: cp.color, inspectDist: 1.4, getObject: () => cMesh }, false);
        });
        registerCullable(compGroup, 2.2, 85, 2, false);
      }
    });

    const rayGeo = new THREE.BufferGeometry().setFromPoints(rayPts);
    const rayMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.14 });
    rayMat.userData.baseOpacity = 0.14; rayMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(rayGeo, rayMat));

    const dustCount = 18000;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const cols = [new THREE.Color('#67e8f9'), new THREE.Color('#e0f2fe'), new THREE.Color('#fde68a'), new THREE.Color('#c4b5fd'), new THREE.Color('#fed7aa')];
    for (let i = 0; i < dustCount; i += 1) {
      const r = 6 + Math.pow(rand(), 0.7) * 155; const a = rand() * Math.PI * 2; const h = (rand() - 0.5) * 90;
      dustPos[i * 3] = Math.cos(a) * r; dustPos[i * 3 + 1] = h; dustPos[i * 3 + 2] = Math.sin(a) * r;
      const c = cols[Math.floor(rand() * cols.length)]; const br = 0.34 + rand() * 0.62;
      dustCol[i * 3] = c.r * br; dustCol[i * 3 + 1] = c.g * br; dustCol[i * 3 + 2] = c.b * br;
    }
    group.add(buildChunkedPointCloud(dustPos, dustCol, { size: 0.42, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false }, 3, 380, 2));

    registerMaterialFade(group);
    return { group, data: { oortCloud, companionPivots } };
  }

  // Capa 3: Vía Láctea (60,000 estrellas en sectores) + Sagitario A* + 14 hitos
  function buildLayerMilkyWay() {
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    const count = 60000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rand = seededRandom(303);
    const cCore = new THREE.Color('#fffbeb'); const cBulge = new THREE.Color('#fcd34d');
    const cArmIn = new THREE.Color('#f5d0fe'); const cArmMid = new THREE.Color('#7dd3fc');
    const cArmOut = new THREE.Color('#818cf8'); const cNebula = new THREE.Color('#f472b6');
    const gauss = () => (rand() + rand() + rand() - 1.5) * 0.9;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      if (i < count * 0.2) {
        const t = gauss() * 3.8; const w = gauss() * 1.55; const y = gauss() * 1.0; const ang = 0.48;
        pos[i3] = t * Math.cos(ang) - w * Math.sin(ang); pos[i3 + 1] = y; pos[i3 + 2] = t * Math.sin(ang) + w * Math.cos(ang);
        const mc = new THREE.Color().copy(cCore).lerp(cBulge, clamp(Math.hypot(t / 4, w / 2), 0, 1));
        const b = 0.62 + rand() * 0.38; col[i3] = mc.r * b; col[i3 + 1] = mc.g * b; col[i3 + 2] = mc.b * b;
      } else {
        const arm = i % 4; const r = Math.pow(rand(), 0.72) * 26.5 + 1.3;
        const angle = (arm / 4) * Math.PI * 2 + r * 0.265 + gauss() * (0.34 + r * 0.036);
        const y = gauss() * (1.5 * Math.exp(-r / 12) + 0.24);
        pos[i3] = Math.cos(angle) * r; pos[i3 + 1] = y; pos[i3 + 2] = Math.sin(angle) * r;
        const frac = r / 27; const mixCol = new THREE.Color();
        if (rand() < 0.1) mixCol.copy(cNebula);
        else if (frac < 0.3) mixCol.copy(cBulge).lerp(cArmIn, frac / 0.3);
        else if (frac < 0.72) mixCol.copy(cArmIn).lerp(cArmMid, (frac - 0.3) / 0.42);
        else mixCol.copy(cArmMid).lerp(cArmOut, (frac - 0.72) / 0.28);
        const b = 0.48 + rand() * 0.52; col[i3] = mixCol.r * b; col[i3 + 1] = mixCol.g * b; col[i3 + 2] = mixCol.b * b;
      }
    }
    spinGroup.add(buildChunkedPointCloud(pos, col, { size: 0.48, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }, 3, 280, 3));

    for (let i = 0; i < 50; i += 1) {
      const a = (i / 50) * Math.PI * 2; const r = 4.5 + (i % 5) * 4.2;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture(i % 3 === 0 ? '#f472b6' : '#60a5fa', 2.8, 0.24), transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }));
      spr.position.set(Math.cos(a) * r, (rand() - 0.5) * 0.9, Math.sin(a) * r); spr.scale.set(9.2, 5.8, 1); spr.material.userData.baseOpacity = 0.48;
      spinGroup.add(spr);
    }

    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture('#fde68a', 2.8, 0.78), transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }));
    coreGlow.scale.set(13.5, 10.2, 1); coreGlow.material.userData.baseOpacity = 0.86; spinGroup.add(coreGlow);

    const bhGroup = new THREE.Group(); spinGroup.add(bhGroup);
    const bhShadow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), new THREE.MeshBasicMaterial({ color: 0x000000 })); bhGroup.add(bhShadow);
    const photonRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.028, 16, 64), new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.98 }));
    photonRing.material.userData.baseOpacity = 0.98; bhGroup.add(photonRing);
    const accDisk = new THREE.Mesh(makeRadialRingGeometry(0.44, 1.85, 96), new THREE.MeshBasicMaterial({ map: makePlanetRingTexture('accretion'), side: THREE.DoubleSide, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    accDisk.rotation.x = Math.PI / 2 - 0.16; accDisk.material.userData.baseOpacity = 0.95; bhGroup.add(accDisk);
    const lensRing = new THREE.Mesh(makeRadialRingGeometry(0.4, 1.15, 72), new THREE.MeshBasicMaterial({ map: makePlanetRingTexture('accretion'), side: THREE.DoubleSide, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    lensRing.material.userData.baseOpacity = 0.7; bhGroup.add(lensRing);
    const jetMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }); jetMat.userData.baseOpacity = 0.24;
    const jTop = new THREE.Mesh(new THREE.ConeGeometry(0.22, 3.2, 16, 1, true), jetMat); jTop.position.y = 1.9; jTop.rotation.x = Math.PI;
    const jBot = new THREE.Mesh(new THREE.ConeGeometry(0.22, 3.2, 16, 1, true), jetMat); jBot.position.y = -1.9;
    bhGroup.add(jTop); bhGroup.add(jBot);
    const s2Orbit = makeOrbitRing(1.65, 0x38bdf8, 0.3, 48); s2Orbit.rotation.x = 0.65; bhGroup.add(s2Orbit);
    const s2Pivot = new THREE.Group(); s2Pivot.rotation.x = 0.65;
    const s2Star = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
    s2Star.position.set(1.65, 0, 0); s2Pivot.add(s2Star); bhGroup.add(s2Pivot);
    registerCullable(bhGroup, 3.8, 160, 3, false);

    registerPickable(bhShadow, { layer: 3, id: 'lm_sgr_a', name: 'Sagitario A*', subtitle: 'Agujero negro supermasivo · 4.1M M☉', fact: 'Su horizonte de sucesos mide ~24M km; rodeado por un disco de plasma incandescente.', color: '#fde047', inspectDist: 3.1, getObject: () => bhGroup }, true);
    registerPickable(s2Star, { layer: 3, id: 'lm_s2', name: 'Estrella S2', subtitle: 'Órbita cercana a Sagitario A*', fact: 'Alcanza el 2.5% de la velocidad de la luz en su paso más cercano al agujero negro.', color: '#bae6fd', inspectDist: 2.2, getObject: () => s2Star }, false);

    const solGalLocal = new THREE.Vector3(10.8, 0.15, 4.75);
    const solMarker = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    solMarker.position.copy(solGalLocal); spinGroup.add(solMarker);
    const solRing = makeOrbitRing(1.2, 0x22d3ee, 0.72, 48); solRing.position.copy(solGalLocal); spinGroup.add(solRing);
    registerPickable(solMarker, { layer: 3, id: 'lm_sol_beacon', name: 'Sistema Solar', subtitle: 'Brazo de Orión · ~26,700 AL', fact: 'El Sol orbita el centro galáctico a ~828,000 km/h (1 vuelta ≈ 230M años).', color: '#22d3ee', inspectDist: 7.5, getObject: () => solMarker }, true);

    const galLandmarks = [
      { id: 'lm_mw_bulge', name: 'Bulbo Galáctico', sub: 'Núcleo dorado de estrellas antiguas', pos: [2.8, 0.6, -1.8], color: '#fcd34d', fact: 'Concentración densa de millones de estrellas viejas rodeando la barra central.' },
      { id: 'lm_arm_perseus', name: 'Brazo de Perseo', sub: 'Brazo espiral mayor exterior', pos: [-14.2, 0.1, 8.6], color: '#60a5fa', fact: 'Uno de los dos brazos espirales principales de la Vía Láctea.' },
      { id: 'lm_arm_scutum', name: 'Brazo Escudo-Centauro', sub: 'Brazo espiral mayor interior', pos: [5.4, 0.1, -13.8], color: '#c084fc', fact: 'Rico en cúmulos estelares jóvenes y regiones de formación estelar.' },
      { id: 'lm_arm_sag', name: 'Brazo Sagitario-Carina', sub: 'Brazo secundario interior', pos: [-6.8, 0.1, -6.2], color: '#f472b6', fact: 'Contiene nebulosas famosas como Carina y la Laguna.' },
      { id: 'lm_orion_neb', name: 'Nebulosa de Orión (M42)', sub: 'Vivero estelar · ~1,344 AL', pos: [11.9, 0.35, 3.6], color: '#f472b6', fact: 'Región de gas ionizado visible a simple vista donde nacen cientos de estrellas.' },
      { id: 'lm_pleiades', name: 'Pléyades (M45)', sub: 'Cúmulo abierto · ~444 AL', pos: [10.1, 0.25, 5.5], color: '#7dd3fc', fact: 'Joven cúmulo azul de más de 1,000 estrellas.' },
      { id: 'lm_omega_cen', name: 'Omega Centauri', sub: 'Cúmulo globular · ~17,000 AL', pos: [4.2, 4.6, 8.5], color: '#fde68a', fact: 'El mayor cúmulo globular de la galaxia.' },
      { id: 'lm_m1_crab', name: 'Nebulosa del Cangrejo (M1)', sub: 'Remanente de supernova · 6,500 AL', pos: [14.5, 0.2, -1.8], color: '#38bdf8', fact: 'Restos de la supernova de 1054 con un púlsar girando 30 veces por segundo.' },
      { id: 'lm_m16_eagle', name: 'Nebulosa del Águila (M16)', sub: 'Pilares de la Creación · 5,700 AL', pos: [7.1, -0.2, 3.8], color: '#fb923c', fact: 'Columnas de gas interestelar donde nacen nuevas estrellas masivas.' },
      { id: 'lm_carina', name: 'Nebulosa de Carina', sub: 'Supervivero estelar · 8,500 AL', pos: [12.1, -0.4, 8.2], color: '#f43f5e', fact: 'Hogar de Eta Carinae, una de las estrellas más masivas conocidas.' },
      { id: 'lm_m13', name: 'Cúmulo de Hércules (M13)', sub: 'Cúmulo globular · 22,200 AL', pos: [-3.4, 6.8, 12.1], color: '#fef08a', fact: 'Más de 300,000 estrellas compactadas en el halo galáctico.' },
    ];
    galLandmarks.forEach((gl) => {
      const mk = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshBasicMaterial({ color: gl.color, transparent: true, opacity: 0.72 }));
      mk.position.set(gl.pos[0], gl.pos[1], gl.pos[2]); mk.material.userData.baseOpacity = 0.72;
      spinGroup.add(mk);
      registerPickable(mk, { layer: 3, id: gl.id, name: gl.name, subtitle: gl.sub, fact: gl.fact, color: gl.color, inspectDist: 8, getObject: () => mk }, false);
    });

    registerMaterialFade(group);
    return { group, data: { spinGroup, solGalLocal, solRing, bhGroup, accDisk, lensRing, s2Pivot } };
  }

  // Capa 4: Campo Profundo HD (Hubble / JWST) — 30 héroes + 320 HUDF + 1,200 instanciadas = 1,550 galaxias 3D + 75,000 lejanas
  function buildLayerDeepField() {
    const group = new THREE.Group();
    const heroGals = (window.COSMOS_SCALES && window.COSMOS_SCALES.DEEP_FIELD_GALAXIES) || [];
    const rand = seededRandom(4444);
    const morphs = GALAXY_MORPHS;
    const sharedPlane = new THREE.PlaneGeometry(1, 1);
    const sharedHitGeo = new THREE.SphereGeometry(0.5, 10, 8);
    const morphMats = {};
    morphs.forEach((m) => {
      morphMats[m] = new THREE.MeshBasicMaterial({
        map: makeGalaxyTexture(m), side: THREE.DoubleSide,
        transparent: true, opacity: 0.96, alphaTest: 0.01,
        blending: THREE.NormalBlending, depthWrite: false,
      });
      morphMats[m].userData.baseOpacity = 0.96;
    });
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    hitMat.userData.baseOpacity = 0;

    const galaxyPlanes = [];
    const majorLabels = ['df_mw', 'df_m31', 'df_m51', 'df_m104', 'df_m101', 'df_ngc1300', 'df_cartwheel', 'df_hoag', 'df_m87', 'df_ic1101', 'df_antennae', 'df_m74', 'df_ngc253', 'df_jades'];

    const placeGalaxy = (id, name, morph, pos, size, color, subtitle, fact, showLabel, rot, isHero, heroIdx) => {
      const gWrap = new THREE.Group();
      gWrap.position.set(pos[0], pos[1], pos[2]);
      gWrap.rotation.set(rot[0], rot[1], rot[2]);

      const plane = new THREE.Mesh(sharedPlane, morphMats[morph] || morphMats.spiral_blue);
      plane.scale.set(size, size, 1);
      gWrap.add(plane);

      if (isHero) {
        gWrap.add(buildHeroGalaxyStarCloud(morph, size, 9001 + (heroIdx || 0) * 37));
      }

      const hit = new THREE.Mesh(sharedHitGeo, hitMat);
      hit.scale.setScalar(Math.max(1.2, size * 0.9));
      gWrap.add(hit);

      group.add(gWrap);
      galaxyPlanes.push(gWrap);
      registerCullable(gWrap, size * 0.8 + 1.5, 520, 4, false);
      registerPickable(hit, {
        layer: 4, id, name, subtitle, fact, color,
        inspectDist: Math.max(5.5, size * 2.2), getObject: () => gWrap,
      }, showLabel);
    };

    heroGals.forEach((g, idx) => {
      placeGalaxy(
        g.id, g.name, g.morph, g.pos, g.size, g.color,
        g.distMly === 0 ? 'Referencia local · Espiral barrada' : `${g.distMly.toLocaleString('es-MX')}M AL · ${g.morph.replace('_', ' ')}`,
        g.fact, majorLabels.includes(g.id),
        [(rand() - 0.5) * Math.PI * 0.85, (rand() - 0.5) * Math.PI * 0.85, rand() * Math.PI],
        true, idx
      );
    });

    const hudfCount = 320;
    const paletteHex = {
      spiral_blue: '#60a5fa', spiral_gold: '#fbbf24', spiral_cyan: '#67e8f9',
      spiral_barred: '#7dd3fc', spiral_rose: '#f472b6', elliptical: '#fed7aa',
      ring: '#38bdf8', edge_on: '#fcd34d',
    };
    for (let i = 0; i < hudfCount; i += 1) {
      const m = morphs[i % morphs.length];
      const r = 12 + Math.pow(rand(), 0.65) * 158;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      const pos = [r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)];
      const sz = 2.4 + rand() * 3.6;
      const zVal = (0.04 + (r / 170) * 7.2).toFixed(2);
      const dMly = Math.round(r * 72);
      placeGalaxy(
        `df_hudf_${i + 1}`, `HUDF-${String(i + 1).padStart(3, '0')}`, m, pos, sz,
        paletteHex[m] || '#93c5fd', `Corrimiento al rojo z ≈ ${zVal} · ~${dMly.toLocaleString('es-MX')}M AL`,
        `Galaxia ${m.replace('_', ' ')} en alta resolución estilo Hubble / JWST.`, false,
        [rand() * Math.PI, rand() * Math.PI, rand() * Math.PI],
        false, i
      );
    }

    // 1,200 galaxias 3D en HD instanciadas (8 octantes espaciales × 8 morfologías)
    const instTotal = 1200;
    const instBuckets = new Map();
    for (let i = 0; i < instTotal; i += 1) {
      const mIdx = i % morphs.length;
      const r = 16 + Math.pow(rand(), 0.62) * 229;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      const px = r * Math.sin(ph) * Math.cos(th);
      const py = r * Math.cos(ph);
      const pz = r * Math.sin(ph) * Math.sin(th);
      const oct = (px >= 0 ? 4 : 0) + (py >= 0 ? 2 : 0) + (pz >= 0 ? 1 : 0);
      const bKey = `${mIdx}_${oct}`;
      let list = instBuckets.get(bKey);
      if (!list) { list = { morph: morphs[mIdx], items: [] }; instBuckets.set(bKey, list); }
      list.items.push({
        x: px, y: py, z: pz,
        rx: rand() * Math.PI, ry: rand() * Math.PI, rz: rand() * Math.PI,
        s: 1.6 + rand() * 4.2,
      });
    }

    const dummy = new THREE.Object3D();
    if (typeof THREE.InstancedMesh === 'function') {
      instBuckets.forEach((bucket) => {
        const items = bucket.items;
        const count = items.length;
        if (!count) return;
        let cx = 0; let cy = 0; let cz = 0;
        for (let k = 0; k < count; k += 1) { cx += items[k].x; cy += items[k].y; cz += items[k].z; }
        cx /= count; cy /= count; cz /= count;

        const inst = new THREE.InstancedMesh(sharedPlane, morphMats[bucket.morph] || morphMats.spiral_blue, count);
        inst.position.set(cx, cy, cz);
        inst.frustumCulled = false;

        let maxR2 = 0;
        for (let k = 0; k < count; k += 1) {
          const it = items[k];
          const lx = it.x - cx; const ly = it.y - cy; const lz = it.z - cz;
          const d2 = lx * lx + ly * ly + lz * lz;
          if (d2 > maxR2) maxR2 = d2;
          dummy.position.set(lx, ly, lz);
          dummy.rotation.set(it.rx, it.ry, it.rz);
          dummy.scale.set(it.s, it.s, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(k, dummy.matrix);
        }
        if (inst.instanceMatrix) inst.instanceMatrix.needsUpdate = true;
        group.add(inst);
        registerCullable(inst, Math.sqrt(maxR2) + 3.5, 560, 4, true);
      });
    }

    const farCount = 75000;
    const fPos = new Float32Array(farCount * 3);
    const fCol = new Float32Array(farCount * 3);
    const dfCols = [new THREE.Color('#60a5fa'), new THREE.Color('#fde68a'), new THREE.Color('#fb7185'), new THREE.Color('#c084fc'), new THREE.Color('#67e8f9'), new THREE.Color('#ef4444')];
    for (let i = 0; i < farCount; i += 1) {
      const r = 22 + Math.pow(rand(), 0.62) * 238;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      fPos[i * 3] = r * Math.sin(ph) * Math.cos(th); fPos[i * 3 + 1] = r * Math.cos(ph); fPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const c = dfCols[i % dfCols.length]; const br = 0.36 + rand() * 0.64;
      fCol[i * 3] = c.r * br; fCol[i * 3 + 1] = c.g * br; fCol[i * 3 + 2] = c.b * br;
    }
    group.add(buildChunkedPointCloud(fPos, fCol, {
      size: 0.65, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false,
    }, 3, 560, 4));

    deepFieldStats = {
      heroGalaxies: heroGals.length,
      hudfClickable: hudfCount,
      instancedGalaxies: instTotal,
      totalTexturedGalaxies: heroGals.length + hudfCount + instTotal,
      farPoints: farCount,
    };

    registerMaterialFade(group);
    return { group, data: { galaxyPlanes } };
  }

  // Capa 5: Grupo Local y Laniakea (90,000 galaxias en sectores, 420 ríos, 24 estructuras)
  function buildLayerLocalGroup() {
    const group = new THREE.Group();
    const gals = (window.COSMOS_SCALES && window.COSMOS_SCALES.LOCAL_GALAXIES) || [];
    const rand = seededRandom(404);
    const attractor = new THREE.Vector3(14.5, -1.2, -3.5);
    const mwNode = gals.find((g) => g.id === 'mw');
    const mwLanPos = mwNode ? new THREE.Vector3(mwNode.pos[0], mwNode.pos[1], mwNode.pos[2]) : new THREE.Vector3(-15.5, 2.4, 11.2);
    const majorLabels = ['mw', 'andromeda', 'virgo', 'fornax', 'hydra_centaurus', 'great_attractor', 'pavo_indus', 'shapley', 'perseus_pisces', 'coma', 'norma_cluster', 'centaurus_a', 'vela'];
    const hdGalPlane = new THREE.PlaneGeometry(1, 1);
    const hdNodeMorph = {
      mw: 'spiral_barred', andromeda: 'spiral_gold', triangulum: 'spiral_blue',
      m101: 'spiral_cyan', m51: 'spiral_blue', sombrero: 'edge_on',
      centaurus_a: 'edge_on', virgo: 'elliptical',
    };

    const discs = [];
    gals.forEach((gal) => {
      const p = new THREE.Vector3(gal.pos[0], gal.pos[1], gal.pos[2]);
      const mini = new THREE.Group(); mini.position.copy(p);
      mini.rotation.set((rand() - 0.5) * 0.7, rand() * Math.PI, (rand() - 0.5) * 0.7);
      const nodeMorph = hdNodeMorph[gal.id];
      if (nodeMorph) {
        const gMat = new THREE.MeshBasicMaterial({
          map: makeGalaxyTexture(nodeMorph), side: THREE.DoubleSide,
          transparent: true, opacity: 0.96, alphaTest: 0.01,
          blending: THREE.NormalBlending, depthWrite: false,
        });
        gMat.userData.baseOpacity = 0.96;
        const disc = new THREE.Mesh(hdGalPlane, gMat);
        const ds = gal.size * 2.25;
        disc.scale.set(ds, ds, 1);
        disc.rotation.x = Math.PI * 0.5;
        mini.add(disc);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture(gal.color, 3.4, 0.34), transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false }));
        const hs = gal.size * 2.4; halo.scale.set(hs, hs * 0.75, 1); halo.material.userData.baseOpacity = 0.36; mini.add(halo);
      } else {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture(gal.color, 3.0, gal.spiral ? 0.9 : 0.72), transparent: true, opacity: gal.spiral ? 0.85 : 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
        const gs = gal.spiral ? gal.size * 2.1 : gal.size * 2.6; spr.scale.set(gs, gs * (gal.spiral ? 0.68 : 0.9), 1); spr.material.userData.baseOpacity = gal.spiral ? 0.85 : 0.65; mini.add(spr);
      }
      const coreN = gal.spiral ? 200 : 280;
      const gPos = new Float32Array(coreN * 3);
      for (let i = 0; i < coreN; i += 1) {
        const r = Math.pow(rand(), 0.7) * gal.size * (gal.spiral ? 0.95 : 1.5);
        const a = rand() * Math.PI * 2 + (gal.spiral ? r * 2.1 : 0);
        gPos[i * 3] = Math.cos(a) * r; gPos[i * 3 + 1] = (rand() - 0.5) * gal.size * (gal.spiral ? 0.14 : 0.7); gPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      mini.add(new THREE.Points(gGeo, new THREE.PointsMaterial({ color: gal.color, size: 0.28, map: makeSoftDotTexture(), transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })));
      const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.8, gal.size * 0.6), 12, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.material.userData.baseOpacity = 0; mini.add(hit);
      group.add(mini); discs.push(mini);
      registerCullable(mini, gal.size * 3.2 + 2.0, 480, 5, false);
      registerPickable(hit, { layer: 5, id: 'lm_gal_' + gal.id, name: gal.name, subtitle: gal.distMly === 0 ? 'Borde del lóbulo de Virgo' : `${gal.distMly}M AL · ${gal.type}`, fact: gal.fact, color: gal.color, inspectDist: Math.max(8, gal.size * 4.5), getObject: () => mini }, majorLabels.includes(gal.id));
    });

    const flowPts = []; const flowCurves = [];
    const anchors = gals.filter((g) => g.id !== 'great_attractor');
    for (let i = 0; i < 420; i += 1) {
      const src = anchors[i % anchors.length];
      const target = src.id === 'shapley' ? new THREE.Vector3(30.5, 6.2, -12.5) : attractor;
      const start = new THREE.Vector3(src.pos[0], src.pos[1], src.pos[2]).add(new THREE.Vector3((rand() - 0.5) * 16, (rand() - 0.5) * 12, (rand() - 0.5) * 16));
      const mid = start.clone().lerp(target, 0.48).add(new THREE.Vector3((rand() - 0.5) * 8, (rand() - 0.5) * 6, (rand() - 0.5) * 8));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, src.id === 'perseus_pisces' ? mid.clone().add(new THREE.Vector3(-8, 2, -4)) : target);
      flowCurves.push(curve);
      const pts = curve.getPoints(9);
      for (let j = 0; j < pts.length - 1; j += 1) flowPts.push(pts[j], pts[j + 1]);
    }
    const flowMat = new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.17 });
    flowMat.userData.baseOpacity = 0.17; flowMat.userData.isGuide = true;
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(flowPts), flowMat));

    const galCount = 90000;
    const galPos = new Float32Array(galCount * 3);
    const galCol = new Float32Array(galCount * 3);
    const pal = [new THREE.Color('#f472b6'), new THREE.Color('#fbbf24'), new THREE.Color('#38bdf8'), new THREE.Color('#a78bfa'), new THREE.Color('#fde68a'), new THREE.Color('#fb923c')];
    for (let i = 0; i < galCount; i += 1) {
      const i3 = i * 3; let p; let c;
      if (i < galCount * 0.72) {
        const cv = flowCurves[i % flowCurves.length]; const t = Math.pow(rand(), 0.85);
        p = cv.getPoint(t); const spread = 0.85 + (1 - Math.abs(t - 0.5)) * 2.5;
        p.x += (rand() - 0.5) * spread * 1.4; p.y += (rand() - 0.5) * spread; p.z += (rand() - 0.5) * spread * 1.4;
        c = t > 0.72 ? pal[5] : pal[i % 4];
      } else {
        const node = gals[i % gals.length]; const rad = Math.pow(rand(), 0.65) * (node.size * 3.2 + 5.2);
        const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
        p = new THREE.Vector3(node.pos[0] + rad * Math.sin(ph) * Math.cos(th), node.pos[1] + rad * Math.cos(ph) * 0.65, node.pos[2] + rad * Math.sin(ph) * Math.sin(th));
        c = new THREE.Color(node.color);
      }
      galPos[i3] = p.x; galPos[i3 + 1] = p.y; galPos[i3 + 2] = p.z;
      const b = 0.34 + rand() * 0.64; galCol[i3] = c.r * b; galCol[i3 + 1] = c.g * b; galCol[i3 + 2] = c.b * b;
    }
    group.add(buildChunkedPointCloud(galPos, galCol, { size: 0.31, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }, 3, 480, 5));

    registerMaterialFade(group);
    return { group, data: { discs, mwLanPos } };
  }

  // Capa 6: La Red Cósmica (Illustris / Millennium — 220 nodos, 650 filamentos, 80,000 partículas)
  function buildLayerCosmicWeb() {
    const group = new THREE.Group();
    const cwNodesData = (window.COSMOS_SCALES && window.COSMOS_SCALES.COSMIC_WEB_NODES) || [];
    const rand = seededRandom(6666);

    const nodeCount = 220;
    const nodes = [];
    for (let i = 0; i < nodeCount; i += 1) {
      const r = 4.0 + Math.pow(rand(), 0.56) * 42.0;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      nodes.push(new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)));
    }

    const bridges = [];
    for (let i = 0; i < 650; i += 1) {
      const a = nodes[i % nodeCount];
      let b = nodes[(i * 11 + 5) % nodeCount];
      let bestD = Infinity;
      for (let k = 0; k < 18; k += 1) {
        const cand = nodes[Math.floor(rand() * nodeCount)];
        const d = a.distanceTo(cand);
        if (d > 4.0 && d < bestD) { bestD = d; b = cand; }
      }
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((rand() - 0.5) * 6.5, (rand() - 0.5) * 6.5, (rand() - 0.5) * 6.5));
      bridges.push(new THREE.QuadraticBezierCurve3(a, mid, b));
    }

    const webCount = 80000;
    const wPos = new Float32Array(webCount * 3);
    const wCol = new Float32Array(webCount * 3);
    const cCore = new THREE.Color('#fffbeb');
    const cGold = new THREE.Color('#fbbf24');
    const cMag = new THREE.Color('#e879f9');
    const cCyan = new THREE.Color('#38bdf8');
    for (let i = 0; i < webCount; i += 1) {
      let pt; let c;
      if (i < webCount * 0.78) {
        const cv = bridges[i % bridges.length];
        const t = rand();
        pt = cv.getPoint(t);
        const endProx = Math.abs(t - 0.5) * 2;
        const spread = 0.25 + (1 - endProx) * 1.45;
        pt.x += (rand() - 0.5) * spread; pt.y += (rand() - 0.5) * spread; pt.z += (rand() - 0.5) * spread;
        c = endProx > 0.75 ? cCore : endProx > 0.45 ? cGold : (i % 2 === 0 ? cMag : cCyan);
      } else {
        const nd = nodes[i % nodes.length];
        const rad = Math.pow(rand(), 0.75) * 3.8;
        const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
        pt = new THREE.Vector3(nd.x + rad * Math.sin(ph) * Math.cos(th), nd.y + rad * Math.cos(ph), nd.z + rad * Math.sin(ph) * Math.sin(th));
        c = rad < 1.2 ? cCore : cGold;
      }
      wPos[i * 3] = pt.x; wPos[i * 3 + 1] = pt.y; wPos[i * 3 + 2] = pt.z;
      const br = 0.34 + rand() * 0.66;
      wCol[i * 3] = c.r * br; wCol[i * 3 + 1] = c.g * br; wCol[i * 3 + 2] = c.b * br;
    }
    group.add(buildChunkedPointCloud(wPos, wCol, {
      size: 0.44, map: makeSoftDotTexture(), vertexColors: true,
      transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false,
    }, 3, 460, 6));

    for (let i = 0; i < 48; i += 1) {
      const nd = nodes[i];
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeExponentialGlowTexture(i % 2 === 0 ? '#fbbf24' : '#c084fc', 2.8, 0.35),
        transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      spr.position.copy(nd); spr.scale.set(6.8, 6.8, 1); spr.material.userData.baseOpacity = 0.55;
      group.add(spr);
      registerCullable(spr, 3.8, 420, 6, false);
    }

    cwNodesData.forEach((cn) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(cn.id === 'cw_laniakea' ? 0.55 : 0.44, 14, 10),
        new THREE.MeshBasicMaterial({ color: cn.color })
      );
      m.position.set(cn.pos[0], cn.pos[1], cn.pos[2]);
      group.add(m);
      registerPickable(m, {
        layer: 6, id: cn.id, name: cn.name, subtitle: cn.sub,
        fact: cn.fact, color: cn.color, inspectDist: 14, getObject: () => m,
      }, Boolean(cn.show));
    });

    registerMaterialFade(group);
    return { group, data: {} };
  }

  // Capa 7: Universo Observable (18,000 puntos interiores que se desvanecen + Esfera Plasma CMB)
  function buildLayerObservableUniverse() {
    const group = new THREE.Group();
    const rand = seededRandom(505);
    const webGroup = new THREE.Group(); group.add(webGroup);

    const nodeCount = 120; const nodes = [];
    for (let i = 0; i < nodeCount; i += 1) {
      const r = 2.0 + Math.pow(rand(), 0.58) * 19.5;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      nodes.push(new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)));
    }
    const bridges = [];
    for (let i = 0; i < 320; i += 1) {
      const a = nodes[i % nodeCount]; let b = nodes[(i * 7 + 3) % nodeCount]; let bestD = Infinity;
      for (let k = 0; k < 14; k += 1) {
        const cand = nodes[Math.floor(rand() * nodeCount)]; const d = a.distanceTo(cand);
        if (d > 2 && d < bestD) { bestD = d; b = cand; }
      }
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((rand() - 0.5) * 4.2, (rand() - 0.5) * 4.2, (rand() - 0.5) * 4.2));
      bridges.push(new THREE.QuadraticBezierCurve3(a, mid, b));
    }

    const webCount = 18000;
    const wPos = new Float32Array(webCount * 3);
    const wCol = new Float32Array(webCount * 3);
    const wcA = new THREE.Color('#38bdf8'); const wcB = new THREE.Color('#fde68a');
    const wcC = new THREE.Color('#fb923c'); const wcD = new THREE.Color('#c084fc');
    for (let i = 0; i < webCount; i += 1) {
      const cv = bridges[i % bridges.length]; const t = rand(); const pt = cv.getPoint(t);
      const spread = 0.35 + Math.sin(t * Math.PI) * 1.15;
      pt.x += (rand() - 0.5) * spread; pt.y += (rand() - 0.5) * spread; pt.z += (rand() - 0.5) * spread;
      if (pt.length() > 23.4) pt.setLength(23.4);
      wPos[i * 3] = pt.x; wPos[i * 3 + 1] = pt.y; wPos[i * 3 + 2] = pt.z;
      const mc = i % 5 === 0 ? wcB : i % 3 === 0 ? wcC : i % 4 === 0 ? wcD : wcA;
      const br = 0.4 + rand() * 0.6; wCol[i * 3] = mc.r * br; wCol[i * 3 + 1] = mc.g * br; wCol[i * 3 + 2] = mc.b * br;
    }
    webGroup.add(buildChunkedPointCloud(wPos, wCol, { size: 0.4, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }, 3, 280, 7));

    const hereDot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    webGroup.add(hereDot);
    registerPickable(hereDot, { layer: 7, id: 'lm_here', name: 'Aquí estamos', subtitle: 'Red Cósmica · Centro observable', fact: 'Todo observador se ve en el centro de su propia esfera de luz.', color: '#ffffff', inspectDist: 10, getObject: () => hereDot }, true);

    const cmbTex = makeCmbPlasmaTexture(0, true);
    const cmbBack = new THREE.Mesh(new THREE.SphereGeometry(24.5, 48, 36), new THREE.MeshBasicMaterial({ map: cmbTex, side: THREE.BackSide, transparent: true, opacity: 0.86, depthWrite: false }));
    cmbBack.material.userData.baseOpacity = 0.86; group.add(cmbBack);
    const cmbFront = new THREE.Mesh(new THREE.SphereGeometry(24.5, 48, 36), new THREE.MeshBasicMaterial({ map: cmbTex, side: THREE.FrontSide, transparent: true, opacity: 0.3, depthWrite: false }));
    cmbFront.material.userData.baseOpacity = 0.3; cmbFront.material.userData.isCmbFront = true; group.add(cmbFront);
    const cmbCorona = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExponentialGlowTexture('#fb923c', 3.0, 0.36), transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false }));
    cmbCorona.scale.set(66, 66, 1); cmbCorona.material.userData.baseOpacity = 0.52; group.add(cmbCorona);

    const cmbAnchor = new THREE.Object3D(); cmbAnchor.position.set(17.5, 11.2, 13.0); group.add(cmbAnchor);
    landmarks.push({ layer: 7, id: 'lm_cmb', name: 'Horizonte CMB', subtitle: 'Esfera de plasma · ~93B AL', fact: 'Fluctuaciones cuánticas de temperatura tras el Big Bang.', color: '#fb923c', inspectDist: 42, getObject: () => cmbAnchor });

    registerMaterialFade(group);
    return { group, data: { webGroup, cmbBack, cmbFront, cmbCorona } };
  }

  // Capa 8: Multiverso COLOSAL (300 héroes + 1,200 medios + 36,000 lejanos en 27 sectores)
  function buildLayerMultiverse() {
    const group = new THREE.Group();
    const rand = seededRandom(606);
    const bubbles = [];
    const sharedHeroGeo = new THREE.SphereGeometry(1, 24, 18);
    const sharedMidGeo = new THREE.SphereGeometry(1, 12, 9);
    const paletteMats = PLASMA_PALETTES.map((pal, idx) => ({
      mat: new THREE.MeshBasicMaterial({ map: makeCmbPlasmaTexture(idx, idx === 0), transparent: true, opacity: 0.96 }),
      glowTex: makeExponentialGlowTexture(pal.glow, 3.0, 0.44),
      color: pal.glow, name: pal.name,
    }));

    const placed = [];
    const curvatures = ['Plana (k ≈ 0)', 'Abierta (k < 0)', 'Cerrada (k > 0)'];
    let ourUniGroup = null;

    const addBubble = (pos, rad, palIdx, isOurs, isHero, idxLabel) => {
      const bGroup = new THREE.Group(); bGroup.position.copy(pos);
      const pMat = paletteMats[palIdx];
      const sphere = new THREE.Mesh(isHero ? sharedHeroGeo : sharedMidGeo, pMat.mat);
      sphere.scale.setScalar(rad); sphere.rotation.set(rand() * Math.PI, rand() * Math.PI, 0); bGroup.add(sphere);

      if (isHero) {
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: pMat.glowTex, transparent: true, opacity: isOurs ? 0.78 : 0.46, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.scale.set(rad * 2.9, rad * 2.9, 1); glow.material.userData.baseOpacity = isOurs ? 0.78 : 0.46; bGroup.add(glow);
        const gVal = (0.4 + ((idxLabel * 37) % 19) * 0.1).toFixed(1);
        const lVal = (0.2 + ((idxLabel * 53) % 24) * 0.1).toFixed(1);
        const ageVal = (6 + ((idxLabel * 17) % 28)).toFixed(0);
        registerPickable(sphere, {
          layer: 8, id: isOurs ? 'lm_our_uni' : `lm_uni_${idxLabel}`,
          name: isOurs ? 'Nuestro Universo' : `Universo #${idxLabel}`,
          subtitle: isOurs ? 'Planck CMB · 93B AL' : `${pMat.name} · ${curvatures[idxLabel % 3]}`,
          fact: isOurs ? 'Nuestro universo observable flotando en el vacío cuántico inflacionario.' : `Parámetros hipotéticos: G ≈ ${gVal}×, Λ ≈ ${lVal}×, edad ~${ageVal}B años.`,
          color: pMat.color, inspectDist: Math.max(10, rad * 3.8), getObject: () => bGroup,
        }, isOurs || idxLabel === 4 || idxLabel === 11 || idxLabel === 19 || idxLabel === 28);
      }

      group.add(bGroup); placed.push({ pos: pos.clone(), rad });
      bubbles.push({ group: bGroup, sphere, basePos: pos.clone(), baseRad: rad, phase: rand() * Math.PI * 2, rotSpeed: (rand() - 0.5) * 0.12, isOurs });
      if (!isOurs) registerCullable(bGroup, rad * 2.2, isHero ? 640 : 1120, 8, false);
      return bGroup;
    };

    ourUniGroup = addBubble(new THREE.Vector3(0, 0, 0), OUR_UNI_BASE_R, 0, true, true, 0);

    let minGap = Infinity; let attempts = 0;
    while (placed.length < 300 && attempts < 45000) {
      attempts += 1;
      const rad = 2.0 + rand() * 2.5; const dist = 18 + Math.pow(rand(), 0.72) * 237;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      const pos = new THREE.Vector3(dist * Math.sin(ph) * Math.cos(th), dist * Math.cos(ph), dist * Math.sin(ph) * Math.sin(th));
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        if (pos.distanceTo(placed[j].pos) < (rad + placed[j].rad) * 1.85 + 6.8) { ok = false; break; }
      }
      if (!ok) continue;
      for (let j = 0; j < placed.length; j += 1) {
        const gap = pos.distanceTo(placed[j].pos) - rad - placed[j].rad;
        if (gap < minGap) minGap = gap;
      }
      addBubble(pos, rad, 1 + (placed.length % (paletteMats.length - 1)), false, true, placed.length);
    }
    const heroCount = placed.length;

    let midCount = 0; attempts = 0;
    while (midCount < 1200 && attempts < 30000) {
      attempts += 1;
      const rad = 2.4 + rand() * 4.2; const dist = 210 + rand() * 650;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      const pos = new THREE.Vector3(dist * Math.sin(ph) * Math.cos(th), dist * Math.cos(ph), dist * Math.sin(ph) * Math.sin(th));
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        if (pos.distanceTo(placed[j].pos) < (rad + placed[j].rad) * 1.6 + 4.8) { ok = false; break; }
      }
      if (!ok) continue;
      addBubble(pos, rad, 1 + (midCount % (paletteMats.length - 1)), false, false, heroCount + midCount);
      midCount += 1;
    }

    const farCount = 36000;
    const fPos = new Float32Array(farCount * 3);
    const fCol = new Float32Array(farCount * 3);
    for (let i = 0; i < farCount; i += 1) {
      const dist = 560 + Math.pow(rand(), 0.78) * 2240;
      const th = rand() * Math.PI * 2; const ph = Math.acos(2 * rand() - 1);
      fPos[i * 3] = dist * Math.sin(ph) * Math.cos(th); fPos[i * 3 + 1] = dist * Math.cos(ph); fPos[i * 3 + 2] = dist * Math.sin(ph) * Math.sin(th);
      const pc = new THREE.Color(PLASMA_PALETTES[i % PLASMA_PALETTES.length].glow);
      const br = 0.44 + rand() * 0.56; fCol[i * 3] = pc.r * br; fCol[i * 3 + 1] = pc.g * br; fCol[i * 3 + 2] = pc.b * br;
    }
    group.add(buildChunkedPointCloud(fPos, fCol, { size: 8.2, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }, 3, 3400, 8));

    multiverseStats = { heroCount, midCount, farCount, minSurfaceGap: Number.isFinite(minGap) ? Number(minGap.toFixed(2)) : 0 };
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
    camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.08, 6500);
    raycaster = new THREE.Raycaster();
    frustum = new THREE.Frustum();
    projScreenMatrix = new THREE.Matrix4();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    sunDirLight = new THREE.DirectionalLight(0xfff7e6, 1.55); sunDirLight.position.set(22, 16, 18); scene.add(sunDirLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.42); rimLight.position.set(-22, -12, -18); scene.add(rimLight);

    buildBackgroundStars();

    selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.045, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, depthWrite: false })
    );
    selectionRing.visible = false; scene.add(selectionRing);

    [
      buildLayerEarthMoon,
      buildLayerSolarSystem,
      buildLayerInterstellar,
      buildLayerMilkyWay,
      buildLayerDeepField,
      buildLayerLocalGroup,
      buildLayerCosmicWeb,
      buildLayerObservableUniverse,
      buildLayerMultiverse,
    ].forEach((fn) => {
      const built = fn(); scene.add(built.group); layers.push(built.group); layerData.push(built.data);
    });

    resize();
    updateCamera();
    return true;
  }

  function resize() {
    if (!renderer || !canvas || !camera) return;
    const rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width)); const h = Math.max(1, Math.floor(rect.height));
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function updateCamera() {
    if (cameraMode === 'free') {
      freeYaw += (freeTargetYaw - freeYaw) * 0.16;
      freePitch += (freeTargetPitch - freePitch) * 0.16;
      freePos.lerp(freeTargetPos, 0.16);
      const cp = Math.cos(freePitch);
      camera.position.copy(freePos);
      camera.lookAt(freePos.clone().add(new THREE.Vector3(cp * Math.sin(freeYaw), Math.sin(freePitch), cp * Math.cos(freeYaw))));
      return;
    }
    yaw += (targetYaw - yaw) * 0.12;
    pitch += (targetPitch - pitch) * 0.12;
    distance += (targetDistance - distance) * 0.12;
    panOffset.lerp(targetPanOffset, 0.12);
    if (focusedLmId) {
      const info = pickInfoById.get(focusedLmId);
      if (info && layers[info.layer] && layers[info.layer].visible) {
        const wp = new THREE.Vector3(); info.getObject().getWorldPosition(wp); targetPanOffset.copy(wp);
      }
    }
    const cp = Math.cos(pitch);
    camera.position.set(panOffset.x + distance * cp * Math.sin(yaw), panOffset.y + distance * Math.sin(pitch), panOffset.z + distance * cp * Math.cos(yaw));
    camera.lookAt(panOffset);
  }

  function updateFrustumCulling() {
    if (!camera || !frustum || !projScreenMatrix) return;
    if (scene && typeof scene.updateMatrixWorld === 'function') scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    const wp = new THREE.Vector3(); const ws = new THREE.Vector3(); const sphere = new THREE.Sphere();
    let activeChunks = 0; let totalChunks = 0; let culled = 0;

    for (let i = 0; i < cullables.length; i += 1) {
      const c = cullables[i];
      if (c.layerIdx >= 0 && (!layers[c.layerIdx] || !layers[c.layerIdx].visible)) continue;
      if (c.isChunk) totalChunks += 1;
      c.obj.getWorldPosition(wp);
      c.obj.getWorldScale(ws);
      const rad = c.radius * Math.max(ws.x, ws.y, ws.z);
      sphere.set(wp, rad);
      const dist = camera.position.distanceTo(wp);
      const inside = dist <= c.maxDist && frustum.intersectsSphere(sphere);
      c.obj.visible = inside;
      if (inside) { if (c.isChunk) activeChunks += 1; }
      else culled += 1;
    }

    let visPick = 0;
    for (let i = 0; i < pickables.length; i += 1) {
      const p = pickables[i]; const info = p.userData.pickInfo;
      if (info && layers[info.layer] && layers[info.layer].visible && p.visible) visPick += 1;
    }
    renderStats = { activeChunks, totalChunks, culledCount: culled, visiblePickables: visPick, totalPickables: pickables.length };
  }

  function getNearestObjectDist() {
    if (!camera) return 18;
    let best = 60; const wp = new THREE.Vector3();
    for (let i = 0; i < pickables.length; i += 1) {
      const p = pickables[i]; const info = p.userData.pickInfo;
      if (!info || !layers[info.layer] || !layers[info.layer].visible) continue;
      p.getWorldPosition(wp); const d = camera.position.distanceTo(wp);
      if (d < best) best = d;
    }
    return best;
  }

  function applyIdealFraming(scaleIdx) {
    const arr = (window.COSMOS_SCALES && window.COSMOS_SCALES.IDEAL_CAMERA_BY_SCALE) || [];
    const idx = clamp(Math.round(scaleIdx), 0, Math.max(0, arr.length - 1));
    const preset = arr[idx];
    if (!preset) return;
    if (cameraMode === 'guided') {
      focusedLmId = null;
      targetPanOffset.set(0, 0, 0);
      targetDistance = preset.distance;
      targetPitch = preset.pitch;
    }
  }

  function setTourCamera(dist, pitchVal, yawStep) {
    if (cameraMode !== 'guided') return;
    focusedLmId = null;
    targetPanOffset.set(0, 0, 0);
    if (Number.isFinite(dist)) targetDistance = dist;
    if (Number.isFinite(pitchVal)) targetPitch = clamp(pitchVal, -1.2, 1.2);
    if (Number.isFinite(yawStep)) targetYaw += yawStep;
  }

  function setCameraMode(mode) {
    const next = mode === 'free' ? 'free' : 'guided';
    if (next === cameraMode) return;
    if (next === 'free') {
      freePos.copy(camera.position); freeTargetPos.copy(camera.position);
      const lookDir = new THREE.Vector3().subVectors(panOffset, camera.position).normalize();
      freeYaw = Math.atan2(lookDir.x, lookDir.z); freePitch = clamp(Math.asin(clamp(lookDir.y, -1, 1)), -1.45, 1.45);
      freeTargetYaw = freeYaw; freeTargetPitch = freePitch; focusedLmId = null;
    } else {
      targetPanOffset.set(0, 0, 0); focusedLmId = null;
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
      freeTargetPos.addScaledVector(right, -dx * factor * 2.5); freeTargetPos.y += dy * factor * 2.5;
    } else {
      focusedLmId = null;
      targetPanOffset.addScaledVector(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), -dx * factor);
      targetPanOffset.y += dy * factor;
    }
  }

  function moveFree(forward, right, up, dt, boost) {
    if (cameraMode !== 'free') return;
    const speed = clamp(getNearestObjectDist() * 1.15, 3.2, 54) * (boost ? 3.5 : 1) * dt;
    const cp = Math.cos(freeTargetPitch);
    const fwd = new THREE.Vector3(cp * Math.sin(freeTargetYaw), Math.sin(freeTargetPitch), cp * Math.cos(freeTargetYaw)).normalize();
    const rgt = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    freeTargetPos.addScaledVector(fwd, forward * speed); freeTargetPos.addScaledVector(rgt, right * speed); freeTargetPos.y += up * speed;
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
    const wp = new THREE.Vector3(); info.getObject().getWorldPosition(wp);
    const dist = info.inspectDist || 12;
    if (cameraMode === 'free') {
      const dir = new THREE.Vector3().subVectors(freeTargetPos, wp);
      if (dir.lengthSq() < 0.01) dir.set(0.4, 0.28, 1); dir.normalize();
      freeTargetPos.copy(wp).addScaledVector(dir, dist);
      const look = new THREE.Vector3().subVectors(wp, freeTargetPos).normalize();
      freeTargetYaw = Math.atan2(look.x, look.z); freeTargetPitch = clamp(Math.asin(clamp(look.y, -1, 1)), -1.45, 1.45);
    } else {
      focusedLmId = lmId; targetPanOffset.copy(wp); targetDistance = clamp(dist, 2.2, 85);
    }
    return true;
  }

  function setSelectedObject(id) { selectedPickId = id || null; }

  function pickAtScreen(clientX, clientY) {
    if (!camera || !canvas || !raycaster) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const visMeshes = [];
    for (let i = 0; i < pickables.length; i += 1) {
      const m = pickables[i]; const info = m.userData.pickInfo;
      if (!info || !layers[info.layer] || !layers[info.layer].visible) continue;
      if (m.parent && !m.parent.visible) continue;
      visMeshes.push(m);
    }
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hits = raycaster.intersectObjects(visMeshes, false);
    if (hits && hits.length > 0) {
      const solidHit = hits.find((h) => h.object && h.object.userData.pickInfo && !h.object.userData.pickInfo.isRegionHit);
      if (solidHit) return solidHit.object.userData.pickInfo;
      if (hits[0].object && hits[0].object.userData.pickInfo) return hits[0].object.userData.pickInfo;
    }

    const sxT = clientX - rect.left; const syT = clientY - rect.top;
    let bestInfo = null; let bestDist = 22; const v = new THREE.Vector3();
    for (let i = 0; i < visMeshes.length; i += 1) {
      const info = visMeshes[i].userData.pickInfo;
      if (!info || info.isRegionHit) continue;
      visMeshes[i].getWorldPosition(v); v.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const d = Math.hypot((v.x * 0.5 + 0.5) * rect.width - sxT, (-v.y * 0.5 + 0.5) * rect.height - syT);
      if (d < bestDist) { bestDist = d; bestInfo = info; }
    }
    return bestInfo;
  }

  function resetCamera() {
    focusedLmId = null; selectedPickId = null;
    const arr = (window.COSMOS_SCALES && window.COSMOS_SCALES.IDEAL_CAMERA_BY_SCALE) || [];
    const preset = arr[clamp(Math.round(lastLogScale), 0, Math.max(0, arr.length - 1))] || { distance: 64, pitch: 0.52 };
    if (cameraMode === 'free') {
      freeTargetPos.set(0, preset.distance * Math.sin(preset.pitch), preset.distance * Math.cos(preset.pitch));
      freeTargetYaw = Math.PI; freeTargetPitch = -preset.pitch;
    } else {
      targetYaw = 0.65; targetPitch = preset.pitch; targetDistance = preset.distance; targetPanOffset.set(0, 0, 0);
    }
  }

  function setShowGuides(flag) { showGuides = Boolean(flag); }

  function applyLayerFade(group, fade, overrides) {
    if (fade <= 0.012) { group.visible = false; return; }
    group.visible = true;
    group.traverse((child) => {
      if (!child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        let base = typeof m.userData.baseOpacity === 'number' ? m.userData.baseOpacity : 1;
        if (overrides && m.userData.isCmbFront && overrides.cmbFront !== undefined) base = overrides.cmbFront;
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
    if (d0) { d0.earth.rotation.y = simTime * 0.25 * rotation; d0.clouds.rotation.y = simTime * 0.31 * rotation; d0.moonPivot.rotation.y = simTime * 0.42 * rotation; }

    const d1 = layerData[1];
    if (d1) {
      d1.sun.rotation.y = simTime * 0.14 * rotation;
      d1.belt.rotation.y = -simTime * 0.07 * rotation;
      if (d1.trojans) d1.trojans.rotation.y = -simTime * 0.42 * 0.32 * rotation;
      d1.kuiper.rotation.y = -simTime * 0.022 * rotation;
      if (d1.halleyGroup) {
        const ha = simTime * 0.28 * rotation + 1.2;
        const hx = Math.cos(ha) * 26 - 14; const hz = Math.sin(ha) * 10.5; const hy = Math.sin(ha) * 5.2;
        d1.halleyGroup.position.set(hx, hy, hz);
        d1.halleyGroup.lookAt(0, 0, 0);
      }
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
        p.moons.forEach((m) => { const ma = m.def.phase + simTime * m.def.speed * 0.45 * rotation; m.mesh.position.set(Math.cos(ma) * m.def.r, 0, Math.sin(ma) * m.def.r); });
      });
      if (sunDirLight && logScale < 0.9) {
        const dir = d1.earthLocalPos.clone().negate().normalize();
        sunDirLight.position.set(dir.x * 40, 12, dir.z * 40);
      } else if (sunDirLight) sunDirLight.position.set(22, 16, 18);
    }

    const d2 = layerData[2];
    if (d2) {
      d2.oortCloud.rotation.y = simTime * 0.02 * rotation;
      d2.companionPivots.forEach((cp) => { const a = cp.def.phase + simTime * cp.def.speed * 0.45 * rotation; cp.mesh.position.set(Math.cos(a) * cp.def.r, 0, Math.sin(a) * cp.def.r); });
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

    const d5 = layerData[5];
    if (d5) d5.discs.forEach((disc, i) => { disc.rotation.y += dt * (playing ? 0.07 * rotation * speed : 0) * (i % 2 === 0 ? 1 : -1); });

    const d7 = layerData[7];
    if (d7) {
      const pulse = 1 + (expansion - 1) * 0.12 + Math.sin(simTime * 0.35) * 0.012;
      d7.cmbBack.scale.setScalar(pulse); d7.cmbFront.scale.setScalar(pulse);
      d7.cmbBack.rotation.y = simTime * 0.012 * rotation; d7.cmbFront.rotation.y = simTime * 0.012 * rotation;
      d7.webGroup.visible = (1 - smoothstep(7.05, 7.38, logScale)) > 0.02;
    }

    const d8 = layerData[8];
    if (d8) {
      const stretch = 1 + (expansion - 1) * 0.2 + (darkEnergy - 1) * 0.22;
      d8.bubbles.forEach((b) => {
        if (b.isOurs) { b.sphere.rotation.y = simTime * 0.012 * rotation; return; }
        const drift = Math.sin(simTime * 0.35 + b.phase) * 0.03 * darkEnergy;
        b.group.position.copy(b.basePos).multiplyScalar(Math.max(0.78, stretch + drift));
        b.sphere.rotation.y = simTime * (b.rotSpeed || 0.05) * rotation;
        b.group.scale.setScalar(Math.max(0.65, 1 + (darkEnergy - 1) * 0.12));
      });
    }

    const scales = [];
    for (let i = 0; i < LAYER_COUNT; i += 1) {
      if (i === 7 && logScale >= 7) scales[i] = clamp(Math.pow(10, (7 - logScale) * UNI_EXP), 0.001, 420);
      else if (i === 8) scales[i] = clamp(Math.pow(10, (8 - logScale) * UNI_EXP), 0.001, 420);
      else scales[i] = clamp(Math.pow(10, (i - logScale) * SCALE_EXP), 0.001, 420);
      layers[i].position.set(0, 0, 0);
    }

    if (d1 && logScale < 1.1) { const t01 = smoothstep(0.08, 0.88, logScale); layers[1].position.copy(d1.earthLocalPos).multiplyScalar(-(1 - t01) * scales[1]); layers[0].position.copy(d1.earthLocalPos).multiplyScalar(t01 * scales[1]); }
    if (d3 && logScale > 1.7 && logScale < 3.2) { const t23 = smoothstep(2.08, 2.92, logScale); layers[3].position.copy(solGalRot).multiplyScalar(-(1 - t23) * scales[3]); layers[2].position.copy(solGalRot).multiplyScalar(t23 * scales[3]); }
    if (d5 && logScale > 3.7 && logScale < 5.2) { const t45 = smoothstep(4.08, 4.92, logScale); layers[5].position.copy(d5.mwLanPos).multiplyScalar(-(1 - t45) * scales[5]); layers[4].position.copy(d5.mwLanPos).multiplyScalar(t45 * scales[5]); }

    const fades = [
      1 - smoothstep(0.18, 0.72, logScale),
      smoothstep(0.12, 0.65, logScale) * (1 - smoothstep(1.22, 1.82, logScale)),
      smoothstep(1.22, 1.88, logScale) * (1 - smoothstep(2.12, 2.75, logScale)),
      smoothstep(2.18, 2.78, logScale) * (1 - smoothstep(3.22, 3.85, logScale)),
      smoothstep(3.18, 3.78, logScale) * (1 - smoothstep(4.22, 4.85, logScale)),
      smoothstep(4.18, 4.78, logScale) * (1 - smoothstep(5.22, 5.85, logScale)),
      smoothstep(5.18, 5.78, logScale) * (1 - smoothstep(6.22, 6.85, logScale)),
      logScale < HANDOFF_LOG_SCALE ? smoothstep(6.2, 6.82, logScale) : 0,
      smoothstep(7.22, 7.75, logScale),
    ];
    const cmbFrontOpacity = 0.22 + smoothstep(6.95, 7.42, logScale) * 0.76;

    for (let i = 0; i < LAYER_COUNT; i += 1) {
      layers[i].scale.setScalar(clamp(scales[i] * (i >= 5 && i < 8 ? 1 + (expansion - 1) * 0.06 : 1), 0.001, 420));
      applyLayerFade(layers[i], fades[i], i === 7 ? { cmbFront: cmbFrontOpacity } : undefined);
    }
    if (d8 && d8.ourUniGroup) d8.ourUniGroup.visible = logScale >= HANDOFF_LOG_SCALE;
    if (bgStars) bgStars.rotation.y = simTime * 0.003 * rotation + logScale * 0.14;

    updateCamera();
    updateFrustumCulling();

    if (selectionRing) {
      const info = selectedPickId ? pickInfoById.get(selectedPickId) : null;
      if (info && layers[info.layer] && layers[info.layer].visible) {
        const wp = new THREE.Vector3(); info.getObject().getWorldPosition(wp);
        selectionRing.position.copy(wp);
        selectionRing.scale.setScalar(Math.max(0.35, (info.inspectDist || 6) * 0.18) * (1 + Math.sin(simTime * 4) * 0.08));
        selectionRing.lookAt(camera.position); selectionRing.visible = true;
      } else selectionRing.visible = false;
    }
    renderer.render(scene, camera);
  }

  function projectLandmarks(logScale) {
    if (!camera || !canvas) return [];
    const w = canvas.clientWidth || 1; const h = canvas.clientHeight || 1;
    const out = []; const v = new THREE.Vector3();
    for (let i = 0; i < landmarks.length; i += 1) {
      const lm = landmarks[i];
      const rel = Math.abs(lm.layer - logScale);
      if (rel > 0.62 || !layers[lm.layer] || !layers[lm.layer].visible) continue;
      const obj = lm.getObject();
      if (!obj || (obj.parent && !obj.parent.visible)) continue;
      obj.getWorldPosition(v); v.project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w; const sy = (-v.y * 0.5 + 0.5) * h;
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
      out.push({ id: lm.id, name: lm.name, subtitle: lm.subtitle, fact: lm.fact, color: lm.color, x: sx, y: sy, alpha: clamp(1 - rel / 0.62, 0, 1) });
    }
    return out;
  }

  function exportPngDataUrl() { return canvas ? canvas.toDataURL('image/png') : ''; }
  function getCanvas() { return canvas; }
  function getCameraState() { return { mode: cameraMode, yaw: targetYaw, pitch: targetPitch, distance: targetDistance, logScale: lastLogScale }; }
  function getMultiverseLayoutStats() { return { ...multiverseStats }; }
  function getRenderStats() { return { ...renderStats, multiverse: { ...multiverseStats }, deepField: { ...deepFieldStats } }; }
  function getHandoffState() {
    const l7Vis = Boolean(layers[7] && layers[7].visible);
    const l8OurVis = Boolean(layerData[8] && layerData[8].ourUniGroup && layerData[8].ourUniGroup.visible && layers[8] && layers[8].visible);
    return { layer7Visible: l7Vis, layer8OurUniVisible: l8OurVis, doubleSphere: l7Vis && l8OurVis };
  }

  return {
    init, resize, render, orbitBy, panBy, moveFree, dollyFree,
    focusLandmark, setSelectedObject, pickAtScreen,
    setCameraMode, getCameraMode, applyIdealFraming, setTourCamera, resetCamera,
    setShowGuides, projectLandmarks, exportPngDataUrl, getCanvas,
    getCameraState, getMultiverseLayoutStats, getRenderStats, getHandoffState,
  };
})();
