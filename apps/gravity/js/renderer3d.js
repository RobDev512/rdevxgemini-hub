/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · RENDERIZADOR 3D REALISTA (window.GRAVITY_RENDERER_3D)
 * - Texturas procedurales equirectangulares (soles, gaseosos, habitables, rocosos)
 * - Agujero negro estilo Gargantua (sombra, anillo de fotones, disco espiral y jets)
 * - Púlsar con haces relativistas rotatorios, cometas con doble cola y asteroides 3D
 * =========================================================================
 */
window.GRAVITY_RENDERER_3D = (function () {
  'use strict';

  function hexToRgb(hex) {
    const clean = String(hex || '#38bdf8').replace('#', '');
    const n = parseInt(clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean, 16);
    if (Number.isNaN(n)) return { r: 56, g: 189, b: 248 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function clamp255(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
  }

  function rgbStr(r, g, b, a) {
    if (a == null) return `rgb(${clamp255(r)},${clamp255(g)},${clamp255(b)})`;
    return `rgba(${clamp255(r)},${clamp255(g)},${clamp255(b)},${a})`;
  }

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function create(canvas) {
    const THREE = window.THREE;
    if (!THREE || !canvas) {
      return { available: false };
    }

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
      });
    } catch (_) {
      return { available: false };
    }

    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x03060d, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x03060d, 0.00024);

    const cam = new THREE.PerspectiveCamera(48, 16 / 9, 1, 14000);
    const orbit = {
      yaw: 0.65,
      pitch: 0.46,
      distance: 920,
      target: new THREE.Vector3(0, 0, 0),
    };

    // Lights
    scene.add(new THREE.AmbientLight(0x52658a, 0.58));
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x090f1d, 0.38));

    // 360° starfield with subtle nebula dust
    const starCount = 1800;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const sRng = seededRand(42019);
    for (let i = 0; i < starCount; i += 1) {
      const r = 2400 + sRng() * 2800;
      const theta = sRng() * Math.PI * 2;
      const phi = Math.acos(2 * sRng() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const tint = i % 9 === 0 ? [0.68, 0.9, 1.0] : (i % 13 === 0 ? [1.0, 0.84, 0.62] : [0.95, 0.97, 1.0]);
      starCols[i * 3] = tint[0];
      starCols[i * 3 + 1] = tint[1];
      starCols[i * 3 + 2] = tint[2];
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    scene.add(new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 2.5, vertexColors: true, transparent: true, opacity: 0.86 })
    ));

    // Dynamic Einstein spacetime curvature mesh (deformed by gravitational potential)
    const GRID_SIZE = 2200;
    const GRID_SEG = 44;
    const gridGeo = new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE, GRID_SEG, GRID_SEG);
    gridGeo.rotateX(-Math.PI / 2);
    const gridVertCount = gridGeo.attributes.position.count;
    const gridBaseXZ = new Float32Array(gridVertCount * 2);
    const gridColors = new Float32Array(gridVertCount * 3);
    const gPosAttr = gridGeo.attributes.position;
    for (let i = 0; i < gridVertCount; i += 1) {
      gridBaseXZ[i * 2] = gPosAttr.getX(i);
      gridBaseXZ[i * 2 + 1] = gPosAttr.getZ(i);
      gridColors[i * 3] = 0.12;
      gridColors[i * 3 + 1] = 0.26;
      gridColors[i * 3 + 2] = 0.46;
    }
    gridGeo.setAttribute('color', new THREE.BufferAttribute(gridColors, 3));
    const gridMesh = new THREE.Mesh(
      gridGeo,
      new THREE.MeshBasicMaterial({
        wireframe: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    gridMesh.visible = false;
    scene.add(gridMesh);

    // Procedural texture caches
    const texCache = new Map();
    const glowTexCache = new Map();

    function getGlowTexture(hexColor, innerStop) {
      const key = `${hexColor}:${innerStop || 0.25}`;
      if (glowTexCache.has(key)) return glowTexCache.get(key);
      const cv = document.createElement('canvas');
      cv.width = 192;
      cv.height = 192;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(96, 96, 4, 96, 96, 94);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(innerStop || 0.24, hexColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 192, 192);
      const tex = new THREE.CanvasTexture(cv);
      glowTexCache.set(key, tex);
      return tex;
    }

    // Fast seamless 3D value noise & FBM for seam-free spherical ImageData textures
    function hash3(ix, iy, iz, seed) {
      let h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    function noise3(x, y, z, seed) {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      let fx = x - ix, fy = y - iy, fz = z - iz;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      fz = fz * fz * (3 - 2 * fz);
      const n000 = hash3(ix, iy, iz, seed);
      const n100 = hash3(ix + 1, iy, iz, seed);
      const n010 = hash3(ix, iy + 1, iz, seed);
      const n110 = hash3(ix + 1, iy + 1, iz, seed);
      const n001 = hash3(ix, iy, iz + 1, seed);
      const n101 = hash3(ix + 1, iy, iz + 1, seed);
      const n011 = hash3(ix, iy + 1, iz + 1, seed);
      const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);
      const nx00 = n000 + (n100 - n000) * fx;
      const nx10 = n010 + (n110 - n010) * fx;
      const nx01 = n001 + (n101 - n001) * fx;
      const nx11 = n011 + (n111 - n011) * fx;
      const nxy0 = nx00 + (nx10 - nx00) * fy;
      const nxy1 = nx01 + (nx11 - nx01) * fy;
      return nxy0 + (nxy1 - nxy0) * fz;
    }

    function fbm3(x, y, z, octaves, seed) {
      let sum = 0, amp = 0.5, freq = 1, norm = 0;
      for (let i = 0; i < octaves; i += 1) {
        sum += noise3(x * freq, y * freq, z * freq, seed + i * 17) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
      }
      return sum / norm;
    }

    function makeSolarTexture(baseHex, isRedGiant) {
      const key = `solar_fbm:${baseHex}:${isRedGiant}`;
      if (texCache.has(key)) return texCache.get(key);
      const w = 384, h = 192;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      const img = c.createImageData(w, h);
      const d = img.data;
      const seed = hashString(key) & 0xffff;

      for (let y = 0; y < h; y += 1) {
        const v = (y + 0.5) / h;
        const phi = v * Math.PI;
        const sinP = Math.sin(phi);
        const ny = Math.cos(phi);
        for (let x = 0; x < w; x += 1) {
          const theta = (x / w) * Math.PI * 2;
          const nx = Math.cos(theta) * sinP;
          const nz = Math.sin(theta) * sinP;
          // Domain-warped plasma granulation
          const warp = fbm3(nx * 3.2, ny * 3.2, nz * 3.2, 3, seed);
          const gran = fbm3(nx * 6.5 + warp * 1.1, ny * 6.5 + warp * 1.1, nz * 6.5 + warp * 1.1, 4, seed + 5);
          const micro = fbm3(nx * 14, ny * 14, nz * 14, 2, seed + 13);
          const t = Math.max(0, Math.min(1, gran * 0.72 + micro * 0.28 + 0.14));

          // Incandescent blackbody ramp (bright white-gold center, rich fiery orange lanes, NO muddy black blotches)
          let r, g, b;
          if (isRedGiant) {
            r = 155 + t * 100;
            g = Math.pow(t, 1.55) * 195;
            b = Math.pow(t, 2.9) * 125;
          } else {
            r = 215 + t * 40;
            g = 90 + Math.pow(t, 1.2) * 165;
            b = Math.pow(t, 2.15) * 215;
          }
          const idx = (y * w + x) * 4;
          d[idx] = clamp255(r);
          d[idx + 1] = clamp255(g);
          d[idx + 2] = clamp255(b);
          d[idx + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      texCache.set(key, tex);
      return tex;
    }

    function makeGasGiantTexture(baseHex) {
      const key = `gas_fbm:${baseHex}`;
      if (texCache.has(key)) return texCache.get(key);
      const w = 384, h = 192;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      const img = c.createImageData(w, h);
      const d = img.data;
      const base = hexToRgb(baseHex);
      const seed = hashString(key) & 0xffff;

      for (let y = 0; y < h; y += 1) {
        const v = (y + 0.5) / h;
        const phi = v * Math.PI;
        const sinP = Math.sin(phi);
        const ny = Math.cos(phi);
        const poleDark = 1 - Math.pow(Math.abs(ny), 2.3) * 0.4;
        for (let x = 0; x < w; x += 1) {
          const u = x / w;
          const theta = u * Math.PI * 2;
          const nx = Math.cos(theta) * sinP;
          const nz = Math.sin(theta) * sinP;
          const turb = fbm3(nx * 3.8, ny * 8.5, nz * 3.8, 4, seed);
          const lat = ny + (turb - 0.5) * 0.16;
          const band1 = Math.sin(lat * 18) * 0.5 + 0.5;
          const band2 = Math.cos(lat * 39 + turb * 2.5) * 0.5 + 0.5;
          const mix = band1 * 0.65 + band2 * 0.35;

          // Great Red Spot
          const du = ((u - 0.52) + 1.5) % 1 - 0.5;
          const dv = v - 0.63;
          const spotDist = Math.hypot(du * 7.5, dv * 15);
          const spot = spotDist < 1 ? Math.pow(1 - spotDist, 1.35) : 0;

          let r = (base.r * (0.62 + mix * 0.58) + 28 * mix) * poleDark;
          let g = (base.g * (0.58 + mix * 0.56) + 22 * mix) * poleDark;
          let b = (base.b * (0.55 + mix * 0.62) + 18 * mix) * poleDark;
          if (spot > 0) {
            r = r * (1 - spot * 0.72) + 205 * (spot * 0.72);
            g = g * (1 - spot * 0.72) + 78 * (spot * 0.72);
            b = b * (1 - spot * 0.72) + 42 * (spot * 0.72);
          }
          const idx = (y * w + x) * 4;
          d[idx] = clamp255(r);
          d[idx + 1] = clamp255(g);
          d[idx + 2] = clamp255(b);
          d[idx + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      texCache.set(key, tex);
      return tex;
    }

    function makeGasRingTexture() {
      const key = 'gas_ring';
      if (texCache.has(key)) return texCache.get(key);
      const w = 256, h = 16;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      for (let x = 0; x < w; x += 1) {
        const t = x / w;
        const edgeFade = Math.sin(t * Math.PI);
        // Cassini division gap around t = 0.62..0.69
        const cassini = (t > 0.62 && t < 0.69) ? 0.1 : 1;
        const fine = 0.62 + 0.38 * Math.sin(t * 95) * Math.cos(t * 37);
        const alpha = Math.max(0, Math.min(0.85, edgeFade * cassini * fine * 0.92));
        const r = 218 + 30 * Math.sin(t * 42);
        const g = 195 + 28 * Math.sin(t * 42);
        const b = 148 + 20 * Math.cos(t * 28);
        c.fillStyle = rgbStr(r, g, b, alpha);
        c.fillRect(x, 0, 1, h);
      }
      const tex = new THREE.CanvasTexture(cv);
      texCache.set(key, tex);
      return tex;
    }

    function makeHabitableTexture(baseHex) {
      const key = `hab_fbm:${baseHex}`;
      if (texCache.has(key)) return texCache.get(key);
      const w = 384, h = 192;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      const img = c.createImageData(w, h);
      const d = img.data;
      const seed = hashString(key) & 0xffff;

      for (let y = 0; y < h; y += 1) {
        const v = (y + 0.5) / h;
        const phi = v * Math.PI;
        const sinP = Math.sin(phi);
        const ny = Math.cos(phi);
        const absLat = Math.abs(ny);
        for (let x = 0; x < w; x += 1) {
          const theta = (x / w) * Math.PI * 2;
          const nx = Math.cos(theta) * sinP;
          const nz = Math.sin(theta) * sinP;
          const elev = fbm3(nx * 2.5, ny * 2.5, nz * 2.5, 5, seed);
          const clouds = fbm3(nx * 3.6 + 1.2, ny * 5.2, nz * 3.6 - 0.7, 4, seed + 29);

          let r, g, b;
          if (absLat > 0.86 - (elev - 0.5) * 0.14) {
            r = 235; g = 244; b = 252; // Polar ice cap
          } else if (elev < 0.49) {
            const shelf = Math.max(0, (elev - 0.42) / 0.07);
            r = 4 + shelf * 16;
            g = 52 + shelf * 112;
            b = 112 + shelf * 92;
          } else if (elev < 0.54) {
            r = 42; g = 148; b = 78; // Coastal green
          } else if (elev < 0.66) {
            const dry = Math.max(0, Math.min(1, (0.38 - absLat) * 2.4));
            r = 38 + dry * 158;
            g = 128 + dry * 28;
            b = 64 + dry * 18;
          } else {
            r = 165; g = 158; b = 152; // Mountain ridge
          }

          if (clouds > 0.58) {
            const ca = Math.min(0.82, (clouds - 0.58) * 3.2);
            r = r * (1 - ca) + 248 * ca;
            g = g * (1 - ca) + 250 * ca;
            b = b * (1 - ca) + 255 * ca;
          }

          const idx = (y * w + x) * 4;
          d[idx] = clamp255(r);
          d[idx + 1] = clamp255(g);
          d[idx + 2] = clamp255(b);
          d[idx + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      texCache.set(key, tex);
      return tex;
    }

    function makeRockyTexture(baseHex, craters) {
      const key = `rocky_fbm:${baseHex}:${craters}`;
      if (texCache.has(key)) return texCache.get(key);
      const w = 384, h = 192;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      const img = c.createImageData(w, h);
      const d = img.data;
      const base = hexToRgb(baseHex);
      const seed = hashString(key) & 0xffff;

      for (let y = 0; y < h; y += 1) {
        const v = (y + 0.5) / h;
        const phi = v * Math.PI;
        const sinP = Math.sin(phi);
        const ny = Math.cos(phi);
        for (let x = 0; x < w; x += 1) {
          const theta = (x / w) * Math.PI * 2;
          const nx = Math.cos(theta) * sinP;
          const nz = Math.sin(theta) * sinP;
          const n = fbm3(nx * 4.2, ny * 4.2, nz * 4.2, 5, seed);
          const shade = 0.56 + n * 0.78;
          const idx = (y * w + x) * 4;
          d[idx] = clamp255(base.r * shade);
          d[idx + 1] = clamp255(base.g * shade);
          d[idx + 2] = clamp255(base.b * shade);
          d[idx + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);

      // Subtle shaded impact craters
      const rng = seededRand(seed + 91);
      for (let i = 0; i < craters * 2; i += 1) {
        const x = rng() * w;
        const y = 12 + rng() * (h - 24);
        const r = 2 + rng() * 9;
        c.fillStyle = rgbStr(base.r * 0.45, base.g * 0.45, base.b * 0.45, 0.42);
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgbStr(base.r + 52, base.g + 52, base.b + 52, 0.34);
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(x - 0.7, y - 0.7, r, 0, Math.PI * 2);
        c.stroke();
      }

      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      texCache.set(key, tex);
      return tex;
    }

    function makeAccretionDiskTexture() {
      const key = 'accretion_disk';
      if (texCache.has(key)) return texCache.get(key);
      const size = 512;
      const cv = document.createElement('canvas');
      cv.width = size; cv.height = size;
      const c = cv.getContext('2d');
      const cx = size / 2;
      const cy = size / 2;
      const g = c.createRadialGradient(cx, cy, size * 0.16, cx, cy, size * 0.5);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(0.18, 'rgba(255, 253, 235, 1)');
      g.addColorStop(0.28, 'rgba(253, 186, 116, 0.94)');
      g.addColorStop(0.52, 'rgba(234, 88, 12, 0.68)');
      g.addColorStop(0.78, 'rgba(153, 27, 27, 0.28)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);

      const rng = seededRand(9907);
      for (let i = 0; i < 120; i += 1) {
        const rad = size * (0.19 + rng() * 0.28);
        const start = rng() * Math.PI * 2;
        const arc = 0.5 + rng() * 1.6;
        c.strokeStyle = rng() > 0.42 ? 'rgba(255, 248, 220, 0.4)' : 'rgba(251, 146, 60, 0.32)';
        c.lineWidth = 1.4 + rng() * 3.8;
        c.beginPath();
        c.arc(cx, cy, rad, start, start + arc);
        c.stroke();
      }
      const tex = new THREE.CanvasTexture(cv);
      texCache.set(key, tex);
      return tex;
    }

    function makePhotonRingTexture() {
      const key = 'photon_ring';
      if (texCache.has(key)) return texCache.get(key);
      const size = 256;
      const cv = document.createElement('canvas');
      cv.width = size; cv.height = size;
      const c = cv.getContext('2d');
      const cx = size / 2;
      const cy = size / 2;
      const g = c.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.48);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(0.28, 'rgba(255, 248, 220, 0.96)');
      g.addColorStop(0.36, 'rgba(251, 146, 60, 0.72)');
      g.addColorStop(0.54, 'rgba(194, 65, 12, 0.22)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
      const tex = new THREE.CanvasTexture(cv);
      texCache.set(key, tex);
      return tex;
    }

    // Shared geometries
    const sphereGeo = new THREE.SphereGeometry(1, 32, 24);
    const asteroidGeo = new THREE.IcosahedronGeometry(1, 1);
    const aPos = asteroidGeo.attributes.position;
    const aRng = seededRand(7721);
    for (let i = 0; i < aPos.count; i += 1) {
      const vx = aPos.getX(i);
      const vy = aPos.getY(i);
      const vz = aPos.getZ(i);
      const scale = 0.76 + (Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.7) * 0.16) + (aRng() - 0.5) * 0.08;
      aPos.setXYZ(i, vx * scale, vy * scale, vz * scale);
    }
    asteroidGeo.computeVertexNormals();

    const gasRingGeo = new THREE.RingGeometry(1.36, 2.28, 64);
    // Map ring UVs radially from inner (u=0) to outer (u=1)
    const rPos = gasRingGeo.attributes.position;
    const rUv = gasRingGeo.attributes.uv;
    for (let i = 0; i < rPos.count; i += 1) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const dist = Math.hypot(x, y);
      rUv.setXY(i, (dist - 1.36) / (2.28 - 1.36), 0.5);
    }

    const diskPlaneGeo = new THREE.PlaneGeometry(6.4, 6.4);
    const photonGeo = new THREE.RingGeometry(0.98, 1.48, 64);
    const selRingGeo = new THREE.RingGeometry(1.5, 1.62, 40);
    const tailGeo = new THREE.ConeGeometry(0.45, 1, 12, 1, true);
    tailGeo.translate(0, -0.5, 0);
    tailGeo.rotateX(Math.PI / 2);
    const jetGeo = new THREE.ConeGeometry(0.28, 5.2, 14, 1, true);

    const meshPool = new Map();
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);

    // Trajectory preview
    const previewGeo = new THREE.BufferGeometry();
    const previewLine = new THREE.Line(
      previewGeo,
      new THREE.LineDashedMaterial({ color: 0x22d3ee, dashSize: 10, gapSize: 7, transparent: true, opacity: 0.85 })
    );
    previewLine.visible = false;
    scene.add(previewLine);

    const ghostMesh = new THREE.Mesh(
      sphereGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58 })
    );
    ghostMesh.visible = false;
    scene.add(ghostMesh);

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const tmpVec = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);

    function toThree(x, y, z) {
      return new THREE.Vector3(x, z || 0, y);
    }

    function updateCamera() {
      orbit.pitch = Math.max(-1.42, Math.min(1.42, orbit.pitch));
      orbit.distance = Math.max(85, Math.min(4800, orbit.distance));
      const cp = Math.cos(orbit.pitch);
      const sp = Math.sin(orbit.pitch);
      cam.position.set(
        orbit.target.x + orbit.distance * cp * Math.sin(orbit.yaw),
        orbit.target.y + orbit.distance * sp,
        orbit.target.z + orbit.distance * cp * Math.cos(orbit.yaw)
      );
      cam.lookAt(orbit.target);
    }

    function resize(width, height) {
      const w = Math.max(300, width);
      const h = Math.max(300, height);
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      updateCamera();
    }

    function createPoolEntry(body, PHYSICS) {
      const def = PHYSICS.BODY_TYPES[body.type] || PHYSICS.BODY_TYPES.rocky;
      const group = new THREE.Group();
      const baseColor = body.color || def.color;

      let sphere;
      let glow;
      let ring = null;
      let lensedHalo = null;
      let photonRing = null;
      let jets = null;
      let atmo = null;
      let tail = null;
      let dustTail = null;
      let light = null;

      if (body.type === 'blackhole') {
        // Pure dark event horizon shadow
        sphere = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0x000000 }));
        group.add(sphere);

        // Camera-facing gravitational lensing halo + photon ring (Gargantua look)
        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: makePhotonRingTexture(),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.96,
        }));
        group.add(glow);

        photonRing = new THREE.Mesh(
          photonGeo,
          new THREE.MeshBasicMaterial({
            color: 0xffedd5,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        group.add(photonRing);

        // Warped top/bottom lensed vertical halo ring
        lensedHalo = new THREE.Mesh(
          new THREE.RingGeometry(1.06, 1.55, 64),
          new THREE.MeshBasicMaterial({
            color: 0xfb923c,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        group.add(lensedHalo);

        // Swirling accretion disk
        ring = new THREE.Mesh(
          diskPlaneGeo,
          new THREE.MeshBasicMaterial({
            map: makeAccretionDiskTexture(),
            side: THREE.DoubleSide,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.95,
          })
        );
        ring.rotation.x = Math.PI / 2 - 0.18;
        group.add(ring);

        // Faint relativistic polar jets
        jets = new THREE.Group();
        const jetMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.18,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const jTop = new THREE.Mesh(jetGeo, jetMat);
        jTop.position.y = 3.2;
        jTop.rotation.x = Math.PI;
        const jBot = new THREE.Mesh(jetGeo, jetMat);
        jBot.position.y = -3.2;
        jets.add(jTop, jBot);
        group.add(jets);
      } else if (body.type === 'neutron') {
        sphere = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0xf5f3ff }));
        group.add(sphere);

        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getGlowTexture('#a78bfa', 0.22),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.96,
        }));
        group.add(glow);

        jets = new THREE.Group();
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const b1 = new THREE.Mesh(jetGeo, beamMat);
        b1.position.y = 3.4;
        b1.rotation.x = Math.PI;
        const b2 = new THREE.Mesh(jetGeo, beamMat);
        b2.position.y = -3.4;
        jets.add(b1, b2);
        jets.rotation.z = 0.52;
        group.add(jets);

        light = new THREE.PointLight(0xc4b5fd, 1.35, 2200, 1.2);
        group.add(light);
      } else if (body.type === 'star' || body.type === 'red_giant') {
        const isRG = body.type === 'red_giant';
        sphere = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshBasicMaterial({ map: makeSolarTexture(baseColor, isRG) })
        );
        group.add(sphere);

        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getGlowTexture(isRG ? '#fb7185' : '#fb923c', 0.22),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.88,
        }));
        group.add(glow);

        light = new THREE.PointLight(isRG ? 0xfb7185 : 0xffedd5, isRG ? 1.5 : 1.75, 2800, 1.15);
        group.add(light);
      } else if (body.type === 'gas') {
        sphere = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshStandardMaterial({
            map: makeGasGiantTexture(baseColor),
            roughness: 0.62,
            metalness: 0.05,
          })
        );
        group.add(sphere);

        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getGlowTexture(baseColor, 0.3),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.22,
        }));
        group.add(glow);

        ring = new THREE.Mesh(
          gasRingGeo,
          new THREE.MeshBasicMaterial({
            map: makeGasRingTexture(),
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
            opacity: 0.9,
          })
        );
        ring.rotation.x = Math.PI / 2 - 0.36;
        ring.rotation.z = 0.22;
        group.add(ring);
      } else if (body.type === 'habitable') {
        sphere = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshStandardMaterial({
            map: makeHabitableTexture(baseColor),
            roughness: 0.56,
            metalness: 0.1,
          })
        );
        group.add(sphere);

        // Translucent atmospheric scattering shell
        atmo = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.22,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.BackSide,
          })
        );
        atmo.scale.setScalar(1.12);
        group.add(atmo);

        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getGlowTexture('#38bdf8', 0.32),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.38,
        }));
        group.add(glow);
      } else if (body.type === 'asteroid' || body.type === 'comet') {
        const isComet = body.type === 'comet';
        sphere = new THREE.Mesh(
          asteroidGeo,
          new THREE.MeshStandardMaterial({
            map: makeRockyTexture(isComet ? '#cffafe' : baseColor, 18),
            roughness: isComet ? 0.45 : 0.92,
            metalness: isComet ? 0.15 : 0.22,
          })
        );
        group.add(sphere);

        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getGlowTexture(isComet ? '#bae6fd' : baseColor, 0.25),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: isComet ? 0.9 : 0.15,
        }));
        group.add(glow);

        if (isComet) {
          tail = new THREE.Mesh(
            tailGeo,
            new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.55,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          dustTail = new THREE.Mesh(
            tailGeo,
            new THREE.MeshBasicMaterial({
              color: 0xfde68a,
              transparent: true,
              opacity: 0.25,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          scene.add(tail, dustTail);
        }
      } else {
        // rocky & moon
        sphere = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshStandardMaterial({
            map: makeRockyTexture(baseColor, body.type === 'moon' ? 28 : 16),
            roughness: 0.85,
            metalness: 0.08,
          })
        );
        group.add(sphere);

        glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getGlowTexture(baseColor, 0.35),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.18,
        }));
        group.add(glow);
      }

      const selRing = new THREE.Mesh(
        selRingGeo,
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      selRing.visible = false;
      group.add(selRing);

      const trailGeo = new THREE.BufferGeometry();
      const trailMat = new THREE.LineBasicMaterial({
        color: body.type === 'blackhole' ? 0xf97316 : (baseColor || def.trailColor),
        transparent: true,
        opacity: 0.52,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      scene.add(trailLine);

      const orbitGeo = new THREE.BufferGeometry();
      const orbitMat = new THREE.LineBasicMaterial({
        color: body.type === 'blackhole' ? 0xf97316 : (baseColor || def.trailColor),
        transparent: true,
        opacity: 0.28,
      });
      const orbitLine = new THREE.Line(orbitGeo, orbitMat);
      orbitLine.visible = false;
      scene.add(orbitLine);

      scene.add(group);
      return {
        group, sphere, glow, ring, lensedHalo, photonRing, jets, atmo,
        tail, dustTail, selRing, light, trailLine, trailGeo, trailMat,
        orbitLine, orbitGeo, orbitMat, type: body.type,
      };
    }

    function disposeEntry(entry) {
      scene.remove(entry.group);
      scene.remove(entry.trailLine);
      scene.remove(entry.orbitLine);
      entry.trailGeo.dispose();
      entry.trailMat.dispose();
      entry.orbitGeo.dispose();
      entry.orbitMat.dispose();
      if (entry.tail) scene.remove(entry.tail);
      if (entry.dustTail) scene.remove(entry.dustTail);
      if (entry.sphere.material) entry.sphere.material.dispose();
      if (entry.glow.material) entry.glow.material.dispose();
      if (entry.ring && entry.ring.material) entry.ring.material.dispose();
    }

    function syncBodies(bodies, selectedId, showTrails, showGrid, PHYSICS, shockwaves, showOrbits, G) {
      gridMesh.visible = Boolean(showGrid);
      if (gridMesh.visible) {
        const pos = gridGeo.attributes.position;
        const col = gridGeo.attributes.color;
        const gScale = Math.max(0.2, G || 1);
        for (let i = 0; i < gridVertCount; i += 1) {
          const gx = gridBaseXZ[i * 2];
          const gz = gridBaseXZ[i * 2 + 1];
          let well = 0;
          for (let j = 0; j < bodies.length; j += 1) {
            const b = bodies[j];
            const dx = gx - b.x;
            const dz = gz - b.y;
            const d2 = dx * dx + dz * dz + 1900;
            well += (b.mass * 1.45 * gScale) / Math.sqrt(d2);
          }
          const depth = Math.min(280, well);
          pos.setY(i, -depth - 12);
          const t = Math.min(1, depth / 170);
          // Flat slate-blue -> cyan slope -> warm amber deep gravity well
          if (t < 0.5) {
            const k = t * 2;
            col.setXYZ(i, 0.1 + k * 0.04, 0.22 + k * 0.58, 0.4 + k * 0.52);
          } else {
            const k = (t - 0.5) * 2;
            col.setXYZ(i, 0.14 + k * 0.84, 0.8 - k * 0.26, 0.92 - k * 0.72);
          }
        }
        pos.needsUpdate = true;
        col.needsUpdate = true;
      }
      const nowSec = performance.now() * 0.001;
      const alive = new Set();

      bodies.forEach((b) => {
        alive.add(b.id);
        let entry = meshPool.get(b.id);
        if (!entry || entry.type !== b.type) {
          if (entry) disposeEntry(entry);
          entry = createPoolEntry(b, PHYSICS);
          meshPool.set(b.id, entry);
        }

        const def = PHYSICS.BODY_TYPES[b.type] || PHYSICS.BODY_TYPES.rocky;
        entry.group.position.set(b.x, b.z || 0, b.y);
        entry.sphere.scale.setScalar(b.radius);

        // Realistic gentle axial spin
        if (b.type === 'asteroid' || b.type === 'comet') {
          entry.sphere.rotation.x += 0.012;
          entry.sphere.rotation.y += 0.018;
        } else if (b.type === 'star' || b.type === 'red_giant') {
          entry.sphere.rotation.y += 0.0025;
        } else if (b.type === 'gas' || b.type === 'habitable' || b.type === 'rocky' || b.type === 'moon') {
          entry.sphere.rotation.y += 0.006;
        }

        if (b.type === 'blackhole') {
          entry.glow.scale.set(b.radius * 4.4, b.radius * 4.4, 1);
          if (entry.photonRing) {
            entry.photonRing.scale.setScalar(b.radius);
            entry.photonRing.lookAt(cam.position);
          }
          if (entry.lensedHalo) {
            entry.lensedHalo.scale.set(b.radius * 1.05, b.radius * 1.48, 1);
            entry.lensedHalo.lookAt(cam.position);
          }
          if (entry.ring) {
            entry.ring.scale.setScalar(b.radius);
            entry.ring.rotation.z = -nowSec * 0.9;
          }
          if (entry.jets) {
            entry.jets.scale.setScalar(b.radius);
          }
        } else if (b.type === 'neutron') {
          entry.glow.scale.set(b.radius * 4.8, b.radius * 4.8, 1);
          if (entry.jets) {
            entry.jets.scale.setScalar(b.radius);
            entry.jets.rotation.y = nowSec * 4.5;
          }
        } else {
          const glowScale = def.emissive
            ? b.radius * 5.0
            : (b.type === 'comet' ? b.radius * 4.6 : (b.type === 'habitable' ? b.radius * 3.1 : b.radius * 2.5));
          entry.glow.scale.set(glowScale, glowScale, 1);
          if (entry.ring) entry.ring.scale.setScalar(b.radius);
          if (entry.atmo) entry.atmo.scale.setScalar(b.radius * 1.13);
        }

        entry.selRing.visible = b.id === selectedId;
        if (entry.selRing.visible) {
          entry.selRing.scale.setScalar(b.radius);
          entry.selRing.lookAt(cam.position);
        }

        // Comet dual tails (ion + dust) pointing away from nearest star
        if (entry.tail) {
          const star = PHYSICS.findNearestStar(b, bodies);
          if (star) {
            const dx = b.x - star.x;
            const dy = b.y - star.y;
            const dz = (b.z || 0) - (star.z || 0);
            const dist = Math.hypot(dx, dy, dz) || 1;
            const tailLen = Math.max(28, Math.min(108, 3200 / (dist + 60)));
            entry.tail.visible = true;
            entry.tail.position.set(b.x, b.z || 0, b.y);
            entry.tail.scale.set(b.radius * 1.2, b.radius * 1.2, tailLen);
            tmpVec.set(b.x + (dx / dist) * 10, (b.z || 0) + (dz / dist) * 10, b.y + (dy / dist) * 10);
            entry.tail.lookAt(tmpVec);
            if (entry.dustTail) {
              entry.dustTail.visible = true;
              entry.dustTail.position.set(b.x, b.z || 0, b.y);
              entry.dustTail.scale.set(b.radius * 2.2, b.radius * 2.2, tailLen * 0.72);
              tmpVec.set(b.x + (dx / dist) * 10 - (b.vx || 0) * 0.015, (b.z || 0) + (dz / dist) * 10, b.y + (dy / dist) * 10 - (b.vy || 0) * 0.015);
              entry.dustTail.lookAt(tmpVec);
            }
          } else {
            entry.tail.visible = false;
            if (entry.dustTail) entry.dustTail.visible = false;
          }
        }

        // Trail
        if (showTrails && b.trail && b.trail.length >= 2) {
          const len = b.trail.length;
          const arr = new Float32Array(len * 3);
          for (let i = 0; i < len; i += 1) {
            arr[i * 3] = b.trail[i].x;
            arr[i * 3 + 1] = b.trail[i].z || 0;
            arr[i * 3 + 2] = b.trail[i].y;
          }
          entry.trailGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
          entry.trailLine.visible = true;
        } else {
          entry.trailLine.visible = false;
        }

        // Keplerian orbit ring
        if (showOrbits && typeof PHYSICS.computeKeplerOrbitPoints === 'function') {
          const opts = PHYSICS.computeKeplerOrbitPoints(b, bodies, G, 64);
          if (opts && opts.length > 2) {
            const arr = new Float32Array(opts.length * 3);
            for (let i = 0; i < opts.length; i += 1) {
              arr[i * 3] = opts[i].x;
              arr[i * 3 + 1] = opts[i].z || 0;
              arr[i * 3 + 2] = opts[i].y;
            }
            entry.orbitGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
            entry.orbitLine.visible = true;
          } else {
            entry.orbitLine.visible = false;
          }
        } else {
          entry.orbitLine.visible = false;
        }
      });

      for (const [id, entry] of meshPool.entries()) {
        if (!alive.has(id)) {
          disposeEntry(entry);
          meshPool.delete(id);
        }
      }

      while (fxGroup.children.length) {
        const ch = fxGroup.children.pop();
        if (ch.material) ch.material.dispose();
      }
      if (shockwaves && shockwaves.length) {
        shockwaves.forEach((sw) => {
          const ring = new THREE.Mesh(
            selRingGeo,
            new THREE.MeshBasicMaterial({ color: sw.color || '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: Math.max(0, sw.alpha) })
          );
          ring.position.set(sw.x, sw.z || 0, sw.y);
          ring.scale.setScalar(sw.r * 0.68);
          ring.lookAt(cam.position);
          fxGroup.add(ring);
        });
      }
    }

    function setPreview(points, candidate) {
      if (!points || points.length < 2) {
        previewLine.visible = false;
        ghostMesh.visible = false;
        return;
      }
      const arr = new Float32Array(points.length * 3);
      for (let i = 0; i < points.length; i += 1) {
        arr[i * 3] = points[i].x;
        arr[i * 3 + 1] = points[i].z || 0;
        arr[i * 3 + 2] = points[i].y;
      }
      previewGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      previewLine.computeLineDistances();
      previewLine.visible = true;

      if (candidate) {
        ghostMesh.position.set(candidate.x, candidate.z || 0, candidate.y);
        ghostMesh.scale.setScalar(candidate.radius || 8);
        ghostMesh.material.color.set(candidate.color || '#38bdf8');
        ghostMesh.visible = true;
      } else {
        ghostMesh.visible = false;
      }
    }

    function orbitBy(dx, dy) {
      orbit.yaw -= dx * 0.0065;
      orbit.pitch += dy * 0.0058;
      updateCamera();
    }

    function panBy(dx, dy) {
      const panScale = orbit.distance * 0.0014;
      const right = new THREE.Vector3();
      cam.getWorldDirection(tmpVec);
      right.crossVectors(tmpVec, upVec).normalize();
      const forwardFlat = new THREE.Vector3(tmpVec.x, 0, tmpVec.z).normalize();
      orbit.target.addScaledVector(right, -dx * panScale);
      orbit.target.addScaledVector(forwardFlat, dy * panScale);
      updateCamera();
    }

    function zoomBy(factor) {
      orbit.distance *= factor;
      updateCamera();
    }

    function getZoomPercent() {
      return Math.round((920 / orbit.distance) * 100);
    }

    function fitBodies(bodies) {
      if (!bodies || !bodies.length) {
        orbit.target.set(0, 0, 0);
        orbit.distance = 820;
        orbit.yaw = 0.55;
        orbit.pitch = 0.44;
        updateCamera();
        return;
      }
      let maxR = 160;
      let cx = 0, cy = 0, cz = 0;
      bodies.forEach((b) => { cx += b.x; cy += b.y; cz += b.z || 0; });
      cx /= bodies.length; cy /= bodies.length; cz /= bodies.length;
      bodies.forEach((b) => {
        maxR = Math.max(maxR, Math.hypot(b.x - cx, b.y - cy, (b.z || 0) - cz) + b.radius + 40);
      });
      orbit.target.set(cx, cz, cy);
      orbit.distance = Math.max(260, Math.min(2800, maxR * 2.15));
      orbit.pitch = Math.max(0.28, Math.min(0.68, orbit.pitch));
      updateCamera();
    }

    function followPoint(x, y, z) {
      orbit.target.lerp(toThree(x, y, z), 0.14);
      updateCamera();
    }

    function screenToPlane(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, cam);
      plane.constant = -orbit.target.y;
      if (raycaster.ray.intersectPlane(plane, hitPt)) {
        return { x: hitPt.x, y: hitPt.z, z: hitPt.y };
      }
      return { x: orbit.target.x, y: orbit.target.z, z: orbit.target.y };
    }

    function projectBodies(bodies) {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 960;
      const h = rect.height || 560;
      const out = [];
      bodies.forEach((b) => {
        tmpVec.set(b.x, b.z || 0, b.y);
        tmpVec.project(cam);
        if (tmpVec.z < -1 || tmpVec.z > 1) return;
        const sx = (tmpVec.x * 0.5 + 0.5) * w;
        const sy = (-tmpVec.y * 0.5 + 0.5) * h;
        const dist = cam.position.distanceTo(toThree(b.x, b.y, b.z));
        const pxR = Math.max(4, (b.radius / Math.max(40, dist)) * h * 0.95);
        out.push({ id: b.id, name: b.name, x: sx, y: sy, radius: pxR, color: b.color, type: b.type });
      });
      return out;
    }

    function pickBody(clientX, clientY, bodies) {
      const rect = canvas.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const projected = projectBodies(bodies);
      let best = null;
      let bestDist = Infinity;
      projected.forEach((p) => {
        const hitR = Math.max(14, p.radius + 7);
        const d = Math.hypot(lx - p.x, ly - p.y);
        if (d <= hitR && d < bestDist) {
          bestDist = d;
          best = bodies.find((b) => b.id === p.id) || null;
        }
      });
      return best;
    }

    function render() {
      renderer.render(scene, cam);
    }

    return {
      available: true,
      resize,
      syncBodies,
      setPreview,
      orbitBy,
      panBy,
      zoomBy,
      getZoomPercent,
      fitBodies,
      followPoint,
      screenToPlane,
      projectBodies,
      pickBody,
      render,
    };
  }

  return { create };
})();
