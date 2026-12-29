/**
 * =========================================================================
 * DADO 3D & RETOS v1.1 · MOTOR 3D THREE.JS + FÍSICA REALISTA CANNON.JS
 * - Cuerpos rígidos poliédricos reales (Box para D6, ConvexPolyhedron para D4..D20)
 * - 6 materiales/skins PBR (madera, cristal, metal, neón, mármol, clásico) + 6 tapetes 3D
 * - Rebotan sobre vértices, aristas y caras reales con fricción y colisiones entre sí
 * - CERO slerp ni auto-acomodo artificial: se lee la cara superior real al detenerse
 * =========================================================================
 */
window.DADO_ENGINE = (function () {
  'use strict';

  const DIE_COLORS = {
    4:  { body: '#064e3b', edge: '#34d399', text: '#ecfdf5', glow: '#34d399' },
    6:  { body: '#f8fafc', edge: '#e2e8f0', text: '#0f172a', glow: '#f8fafc' },
    8:  { body: '#1e3a8a', edge: '#60a5fa', text: '#eff6ff', glow: '#60a5fa' },
    10: { body: '#4c1d95', edge: '#c084fc', text: '#faf5ff', glow: '#c084fc' },
    12: { body: '#78350f', edge: '#fbbf24', text: '#fffbeb', glow: '#fbbf24' },
    20: { body: '#881337', edge: '#fb7185', text: '#fff1f2', glow: '#fb7185' },
  };

  const GROUP_ENV = 1;
  const GROUP_DICE = 2;
  const MAX_RECORD_FRAMES = 420;
  const DEFAULT_CAM_POS = { x: 0, y: 8.6, z: 6.2 };
  const DEFAULT_CAM_LOOK = { x: 0, y: 0.15, z: 0.15 };

  const SKINS = window.DADO_SKINS;
  let appearance = { diceSkin: 'classic', tableMat: 'studio', diceAccent: 'by_type' };

  let THREE = null;
  let CANNON = null;
  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let world = null;
  let diceMat = null;
  let feltContactMat = null;
  let wallBodies = null;
  let hemiLight = null;
  let rimLeftLight = null;
  let rimRightLight = null;
  let floorMesh = null;
  let floorMat3d = null;
  let ringMesh = null;
  let activeDice = [];
  let geometryCache = {};
  let rafId = null;
  let lastTime = 0;
  let rolling = false;
  let silentSim = false;
  let rollResolver = null;
  let rollElapsed = 0;
  let rollSafetyTimer = null;
  let currentRecording = null;
  let lastRollRecording = null;
  let replayState = null;
  let cameraReturning = false;
  let camLookCurrent = { x: DEFAULT_CAM_LOOK.x, y: DEFAULT_CAM_LOOK.y, z: DEFAULT_CAM_LOOK.z };
  let boundsX = 4.6;
  let boundsZ = 2.65;
  let resizeObserver = null;
  let flickVec = { x: 0, z: 0 };
  let dragStart = null;
  let onBounceCb = null;
  let onLiveFrameCb = null;
  let lastLiveFrameSent = 0;
  let liveRemoteMode = false;
  let liveRemoteTargets = null;

  function secureFloat() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  function secureInt(maxExclusive) {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
      let val;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  function randomUniformQuaternion() {
    const u1 = secureFloat();
    const u2 = secureFloat() * Math.PI * 2;
    const u3 = secureFloat() * Math.PI * 2;
    const sq1 = Math.sqrt(1 - u1);
    const sq2 = Math.sqrt(u1);
    return new THREE.Quaternion(
      sq1 * Math.sin(u2),
      sq1 * Math.cos(u2),
      sq2 * Math.sin(u3),
      sq2 * Math.cos(u3)
    ).normalize();
  }

  function getDieColor(sides) {
    if (sides === 'jenga') {
      return { body: '#d97706', edge: '#fbbf24', text: '#ffffff', glow: '#fbbf24' };
    }
    if (SKINS && typeof SKINS.resolveDiePalette === 'function') {
      return SKINS.resolveDiePalette(sides, appearance.diceSkin, appearance.diceAccent);
    }
    return DIE_COLORS[sides] || DIE_COLORS[6];
  }

  function getDieRadius(sides) {
    if (sides === 'jenga') return 0.68;
    if (sides === 4) return 0.72;
    if (sides === 6) return 0.68;
    if (sides === 8) return 0.7;
    if (sides === 10) return 0.72;
    if (sides === 12) return 0.74;
    return 0.78;
  }

  function createRoundedBoxGeometry(size, bevelRadius, segments) {
    const geom = new THREE.BoxGeometry(size, size, size, segments, segments, segments);
    const inner = size / 2 - bevelRadius;
    const pos = geom.getAttribute('position');
    const v = new THREE.Vector3();
    const c = new THREE.Vector3();
    const dir = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      c.set(
        Math.max(-inner, Math.min(inner, v.x)),
        Math.max(-inner, Math.min(inner, v.y)),
        Math.max(-inner, Math.min(inner, v.z))
      );
      dir.subVectors(v, c);
      if (dir.lengthSq() > 1e-8) {
        dir.normalize().multiplyScalar(bevelRadius);
        v.copy(c).add(dir);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    geom.computeVertexNormals();
    return geom;
  }

  function makeD6PipTexture(value) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    const grad = ctx.createRadialGradient(size * 0.42, size * 0.36, 14, size * 0.5, size * 0.5, size * 0.72);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.72, '#f1f5f9');
    grad.addColorStop(1, '#dce3ec');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const lo = size * 0.28;
    const mid = size * 0.5;
    const hi = size * 0.72;
    const layouts = {
      1: [[mid, mid]],
      2: [[lo, lo], [hi, hi]],
      3: [[lo, lo], [mid, mid], [hi, hi]],
      4: [[lo, lo], [hi, lo], [lo, hi], [hi, hi]],
      5: [[lo, lo], [hi, lo], [mid, mid], [lo, hi], [hi, hi]],
      6: [[lo, lo], [hi, lo], [lo, mid], [hi, mid], [lo, hi], [hi, hi]],
    };
    const pts = layouts[value] || layouts[1];
    const pipR = value === 1 ? 29 : 21;
    const isRed = value === 1;

    pts.forEach(function (pt) {
      const x = pt[0];
      const y = pt[1];
      ctx.beginPath();
      ctx.arc(x + 1.5, y + 2, pipR + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();

      const pg = ctx.createRadialGradient(x - pipR * 0.25, y - pipR * 0.28, pipR * 0.15, x, y, pipR);
      if (isRed) {
        pg.addColorStop(0, '#ef4444');
        pg.addColorStop(0.65, '#dc2626');
        pg.addColorStop(1, '#991b1b');
      } else {
        pg.addColorStop(0, '#334155');
        pg.addColorStop(0.55, '#0f172a');
        pg.addColorStop(1, '#020617');
      }
      ctx.beginPath();
      ctx.arc(x, y, pipR, 0, Math.PI * 2);
      ctx.fillStyle = pg;
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function makeFaceTexture(label, palette, sides) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    ctx.fillStyle = palette.body;
    ctx.fillRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(size * 0.5, size * 0.44, 10, size * 0.5, size * 0.5, size * 0.62);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const txt = String(label);
    let fontSize = 112;
    if (sides === 20) fontSize = txt.length > 1 ? 74 : 84;
    else if (sides === 12) fontSize = txt.length > 1 ? 80 : 92;
    else if (sides === 10) fontSize = txt.length > 1 ? 68 : 78;
    else if (sides === 8) fontSize = 78;
    else if (sides === 4) fontSize = 86;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fontSize + 'px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillText(txt, size / 2 + 3, size / 2 + 4);
    ctx.fillStyle = palette.text;
    ctx.fillText(txt, size / 2, size / 2);

    if (sides > 6 && (txt === '6' || txt === '9')) {
      ctx.fillStyle = palette.edge;
      ctx.fillRect(size / 2 - 22, size / 2 + fontSize * 0.44, 44, 7);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createD10RawGeometry(radius) {
    const verts = [];
    const indices = [];
    const h = radius * 1.08;
    const eq = radius * 0.96;
    const cos36 = Math.cos(Math.PI / 5);
    const yOff = h * ((1 - cos36) / (1 + cos36));

    verts.push(0, h, 0);
    verts.push(0, -h, 0);

    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5;
      verts.push(Math.cos(a) * eq, yOff, Math.sin(a) * eq);
    }
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) * 2 * Math.PI) / 5;
      verts.push(Math.cos(a) * eq, -yOff, Math.sin(a) * eq);
    }

    for (let i = 0; i < 5; i++) {
      const u0 = 2 + i;
      const u1 = 2 + ((i + 1) % 5);
      const l0 = 7 + i;
      const lPrev = 7 + ((i + 4) % 5);
      indices.push(0, l0, u0);
      indices.push(0, u1, l0);
      indices.push(1, lPrev, u0);
      indices.push(1, u0, l0);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    return g;
  }

  function makeStandardFaceMaterial(texBundle, skinMeta) {
    const mapTex = new THREE.CanvasTexture(texBundle.mapCanvas);
    mapTex.anisotropy = 4;
    mapTex.needsUpdate = true;

    const opts = {
      map: mapTex,
      roughness: skinMeta ? skinMeta.roughness : 0.22,
      metalness: skinMeta ? skinMeta.metalness : 0.06,
      transparent: Boolean(skinMeta && skinMeta.transparent),
      opacity: skinMeta ? skinMeta.opacity : 1.0,
    };

    if (skinMeta && skinMeta.emissive && texBundle.emissiveCanvas) {
      const emTex = new THREE.CanvasTexture(texBundle.emissiveCanvas);
      emTex.anisotropy = 4;
      emTex.needsUpdate = true;
      opts.emissive = new THREE.Color('#ffffff');
      opts.emissiveMap = emTex;
      opts.emissiveIntensity = 1.18;
    }

    return new THREE.MeshStandardMaterial(opts);
  }

  function disposeGeometryCache() {
    Object.keys(geometryCache).forEach(function (k) {
      const entry = geometryCache[k];
      if (!entry) return;
      if (Array.isArray(entry.materials)) {
        entry.materials.forEach(function (mat) {
          if (mat.map && typeof mat.map.dispose === 'function') mat.map.dispose();
          if (mat.emissiveMap && typeof mat.emissiveMap.dispose === 'function') mat.emissiveMap.dispose();
          if (typeof mat.dispose === 'function') mat.dispose();
        });
      }
      if (entry.geometry && typeof entry.geometry.dispose === 'function') entry.geometry.dispose();
      if (entry.edgeGeom && typeof entry.edgeGeom.dispose === 'function') entry.edgeGeom.dispose();
    });
    geometryCache = {};
  }

  function applyTableMat(matId) {
    if (!SKINS) return;
    const mat = SKINS.getMat(matId);
    if (floorMat3d) {
      if (floorMat3d.map && typeof floorMat3d.map.dispose === 'function') floorMat3d.map.dispose();
      const tex = new THREE.CanvasTexture(SKINS.drawMatFloorCanvas(mat.id));
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      floorMat3d.map = tex;
      floorMat3d.needsUpdate = true;
    }
    if (ringMesh && ringMesh.material) {
      ringMesh.material.color.set(mat.ringColor);
      ringMesh.material.opacity = mat.ringOpacity;
    }
    if (hemiLight) {
      hemiLight.color.set(mat.hemiSky);
      hemiLight.groundColor.set(mat.hemiGround);
    }
    if (rimLeftLight) rimLeftLight.color.set(mat.rimLeft);
    if (rimRightLight) rimRightLight.color.set(mat.rimRight);
    if (feltContactMat) {
      feltContactMat.friction = mat.friction;
      feltContactMat.restitution = mat.restitution;
    }
  }

  function buildPolyhedronData(sides) {
    const cacheKey = appearance.diceSkin + ':' + appearance.diceAccent + ':' + sides;
    if (geometryCache[cacheKey]) return geometryCache[cacheKey];
    const skinMeta = SKINS ? SKINS.getSkin(appearance.diceSkin) : null;
    const palette = getDieColor(sides);
    const radius = getDieRadius(sides);

    if (sides === 'jenga') {
      const boxSize = radius * 1.62;
      const half = boxSize / 2;
      const geom = createRoundedBoxGeometry(boxSize, boxSize * 0.09, 6);
      const values = [1, 2, 3, 4, 5, 6];
      const normals = [
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(-1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, -1, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, -1),
      ];
      const materials = values.map(function (v) {
        if (SKINS && typeof SKINS.drawJengaFaceCanvas === 'function') {
          return makeStandardFaceMaterial(SKINS.drawJengaFaceCanvas(v, appearance.diceSkin), skinMeta);
        }
        return new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45, metalness: 0.04 });
      });
      const cannonShape = CANNON ? new CANNON.Box(new CANNON.Vec3(half, half, half)) : null;
      const entry = {
        geometry: geom,
        edgeGeom: null,
        edgeColor: '#fbbf24',
        edgeOpacity: skinMeta ? skinMeta.edgeOpacity : 0.55,
        materials: materials,
        faceValues: values,
        faceNormals: normals,
        radius: radius,
        restHeight: half,
        cannonShape: cannonShape,
      };
      geometryCache[cacheKey] = entry;
      return entry;
    }

    if (sides === 6) {
      const boxSize = radius * 1.62;
      const half = boxSize / 2;
      const geom = createRoundedBoxGeometry(boxSize, boxSize * 0.16, 6);
      const values = [3, 4, 1, 6, 2, 5];
      const normals = [
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(-1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, -1, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, -1),
      ];
      const materials = values.map(function (v) {
        if (SKINS && typeof SKINS.drawD6FaceCanvas === 'function') {
          return makeStandardFaceMaterial(SKINS.drawD6FaceCanvas(v, appearance.diceSkin, appearance.diceAccent), skinMeta);
        }
        return new THREE.MeshStandardMaterial({
          map: makeD6PipTexture(v),
          roughness: 0.18,
          metalness: 0.04,
        });
      });
      const cannonShape = CANNON ? new CANNON.Box(new CANNON.Vec3(half, half, half)) : null;
      const edgeGeom = null;
      const entry = {
        geometry: geom,
        edgeGeom: edgeGeom,
        edgeColor: palette.edge,
        edgeOpacity: skinMeta ? skinMeta.edgeOpacity : 0.72,
        materials: materials,
        faceValues: values,
        faceNormals: normals,
        radius: radius,
        restHeight: half,
        cannonShape: cannonShape,
      };
      geometryCache[cacheKey] = entry;
      return entry;
    }

    let raw;
    if (sides === 4) raw = new THREE.TetrahedronGeometry(radius * 1.18, 0);
    else if (sides === 8) raw = new THREE.OctahedronGeometry(radius * 1.08, 0);
    else if (sides === 10) raw = createD10RawGeometry(radius * 0.96);
    else if (sides === 12) raw = new THREE.DodecahedronGeometry(radius * 1.02, 0);
    else raw = new THREE.IcosahedronGeometry(radius * 1.02, 0);

    const nonIdx = raw.index ? raw.toNonIndexed() : raw.clone();
    nonIdx.computeVertexNormals();
    const pos = nonIdx.getAttribute('position');
    const triCount = pos.count / 3;

    const groups = [];
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const fn = new THREE.Vector3();

    for (let t = 0; t < triCount; t++) {
      va.fromBufferAttribute(pos, t * 3);
      vb.fromBufferAttribute(pos, t * 3 + 1);
      vc.fromBufferAttribute(pos, t * 3 + 2);
      ab.subVectors(vb, va);
      ac.subVectors(vc, va);
      fn.crossVectors(ab, ac).normalize();

      let targetGroup = null;
      for (let g = 0; g < groups.length; g++) {
        if (groups[g].normal.dot(fn) > 0.985) {
          targetGroup = groups[g];
          break;
        }
      }
      if (!targetGroup) {
        targetGroup = { normal: fn.clone(), tris: [] };
        groups.push(targetGroup);
      }
      targetGroup.tris.push([va.clone(), vb.clone(), vc.clone()]);
    }

    // Deduplicated vertex table for Cannon.js ConvexPolyhedron
    const uniqueVerts = [];
    const cannonVerts = [];
    function getUniqueVertexIndex(pt) {
      for (let i = 0; i < uniqueVerts.length; i++) {
        if (uniqueVerts[i].distanceToSquared(pt) < 1e-6) return i;
      }
      uniqueVerts.push(pt.clone());
      if (CANNON) cannonVerts.push(new CANNON.Vec3(pt.x, pt.y, pt.z));
      return uniqueVerts.length - 1;
    }

    const newPositions = [];
    const newNormals = [];
    const newUvs = [];
    const faceValues = [];
    const faceNormals = [];
    const materials = [];
    const cannonFaces = [];
    const outGeom = new THREE.BufferGeometry();

    let vCursor = 0;
    const worldUp = new THREE.Vector3(0, 1, 0);
    const altUp = new THREE.Vector3(0, 0, 1);

    for (let f = 0; f < groups.length; f++) {
      const grp = groups[f];
      const n = grp.normal.clone().normalize();
      const centroid = new THREE.Vector3();
      let vertTotal = 0;
      for (let ti = 0; ti < grp.tris.length; ti++) {
        for (let k = 0; k < 3; k++) {
          centroid.add(grp.tris[ti][k]);
          vertTotal++;
        }
      }
      centroid.divideScalar(vertTotal);
      if (centroid.dot(n) < 0) n.negate();

      const refUp = Math.abs(n.dot(worldUp)) > 0.92 ? altUp : worldUp;
      const uAxis = new THREE.Vector3().crossVectors(refUp, n).normalize();
      const vAxis = new THREE.Vector3().crossVectors(n, uAxis).normalize();

      let maxExtent = 0.001;
      const faceIdxSet = [];
      for (let ti = 0; ti < grp.tris.length; ti++) {
        for (let k = 0; k < 3; k++) {
          const pt = grp.tris[ti][k];
          const rel = pt.clone().sub(centroid);
          maxExtent = Math.max(maxExtent, Math.abs(rel.dot(uAxis)), Math.abs(rel.dot(vAxis)));
          const uIdx = getUniqueVertexIndex(pt);
          if (faceIdxSet.indexOf(uIdx) === -1) faceIdxSet.push(uIdx);
        }
      }

      // Sort polygon face indices strictly CCW when viewed from outside
      faceIdxSet.sort(function (ia, ib) {
        const ra = uniqueVerts[ia].clone().sub(centroid);
        const rb = uniqueVerts[ib].clone().sub(centroid);
        return Math.atan2(ra.dot(vAxis), ra.dot(uAxis)) - Math.atan2(rb.dot(vAxis), rb.dot(uAxis));
      });
      if (faceIdxSet.length >= 3) {
        const e1 = uniqueVerts[faceIdxSet[1]].clone().sub(uniqueVerts[faceIdxSet[0]]);
        const e2 = uniqueVerts[faceIdxSet[2]].clone().sub(uniqueVerts[faceIdxSet[0]]);
        if (e1.cross(e2).dot(n) < 0) faceIdxSet.reverse();
        cannonFaces.push(faceIdxSet);
      }

      const uvScale = sides === 4 ? 0.34 : (sides === 10 ? 0.38 : 0.42);
      const start = vCursor;
      const triE1 = new THREE.Vector3();
      const triE2 = new THREE.Vector3();
      const triN = new THREE.Vector3();
      for (let ti = 0; ti < grp.tris.length; ti++) {
        const tri = grp.tris[ti];
        let p0 = tri[0];
        let p1 = tri[1];
        let p2 = tri[2];
        triE1.subVectors(p1, p0);
        triE2.subVectors(p2, p0);
        triN.crossVectors(triE1, triE2);
        if (triN.dot(n) < 0) {
          const tmpPt = p1;
          p1 = p2;
          p2 = tmpPt;
        }
        const ordered = [p0, p1, p2];
        for (let k = 0; k < 3; k++) {
          const pt = ordered[k];
          const rel = pt.clone().sub(centroid);
          const u = 0.5 + (rel.dot(uAxis) / maxExtent) * uvScale;
          const v = 0.5 + (rel.dot(vAxis) / maxExtent) * uvScale;
          newPositions.push(pt.x, pt.y, pt.z);
          newNormals.push(n.x, n.y, n.z);
          newUvs.push(u, v);
          vCursor++;
        }
      }

      const val = f + 1;
      outGeom.addGroup(start, vCursor - start, f);
      faceValues.push(val);
      faceNormals.push(n);
      if (SKINS && typeof SKINS.drawPolyFaceCanvas === 'function') {
        materials.push(makeStandardFaceMaterial(SKINS.drawPolyFaceCanvas(val, sides, appearance.diceSkin, appearance.diceAccent), skinMeta));
      } else {
        materials.push(new THREE.MeshStandardMaterial({
          map: makeFaceTexture(val, palette, sides),
          roughness: 0.26,
          metalness: 0.16,
        }));
      }
    }

    outGeom.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
    outGeom.setAttribute('normal', new THREE.Float32BufferAttribute(newNormals, 3));
    outGeom.setAttribute('uv', new THREE.Float32BufferAttribute(newUvs, 2));

    let cannonShape = null;
    if (CANNON && cannonVerts.length >= 4 && cannonFaces.length >= 4) {
      cannonShape = new CANNON.ConvexPolyhedron(cannonVerts, cannonFaces);
    }

    const edgeGeom = new THREE.EdgesGeometry(raw, 18);
    const entry = {
      geometry: outGeom,
      edgeGeom: edgeGeom,
      materials: materials,
      faceValues: faceValues,
      faceNormals: faceNormals,
      radius: radius,
      restHeight: radius * 0.92,
      edgeColor: palette.edge,
      edgeOpacity: skinMeta ? skinMeta.edgeOpacity : 0.72,
      cannonShape: cannonShape,
    };
    geometryCache[cacheKey] = entry;
    return entry;
  }

  function clearDice() {
    activeDice.forEach(function (d) {
      if (scene && d.mesh) scene.remove(d.mesh);
      if (world && d.body) world.removeBody(d.body);
    });
    activeDice = [];
  }

  function readPhysicalTopFace(die) {
    // D4 reads the slanted front face visible to the camera; all others read flat top face (+Y)
    const targetUp = die.sides === 4
      ? new THREE.Vector3(0, 0.58, 0.81).normalize()
      : new THREE.Vector3(0, 1, 0);
    let bestIdx = 0;
    let bestDot = -Infinity;
    const tmp = new THREE.Vector3();

    for (let f = 0; f < die.data.faceNormals.length; f++) {
      tmp.copy(die.data.faceNormals[f]).applyQuaternion(die.mesh.quaternion).normalize();
      const dot = tmp.dot(targetUp);
      if (dot > bestDot) {
        bestDot = dot;
        bestIdx = f;
      }
    }
    return die.data.faceValues[bestIdx];
  }

  function computePreviewQuaternion(data, faceIdx, yaw) {
    const localNormal = data.faceNormals[faceIdx].clone().normalize();
    const targetUp = new THREE.Vector3(0, 1, 0);
    const qAlign = new THREE.Quaternion().setFromUnitVectors(localNormal, targetUp);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return qYaw.multiply(qAlign).normalize();
  }

  function spawnDice(traySpecs, isRoll) {
    clearDice();
    const specs = (Array.isArray(traySpecs) && traySpecs.length) ? traySpecs.slice(0, 12) : [6];
    const cols = Math.min(specs.length, Math.max(2, Math.ceil(Math.sqrt(specs.length * 1.4))));
    const rows = Math.ceil(specs.length / cols);

    const launchPositions = [];
    if (isRoll) {
      const availX = Math.max(1.85, (boundsX - 0.9) * 2);
      const availZ = Math.max(1.85, (boundsZ - 0.85) * 2);
      const lSpaceX = cols > 1 ? Math.max(1.85, availX / (cols - 1)) : 0;
      const lSpaceZ = rows > 1 ? Math.max(1.85, availZ / (rows - 1)) : 0;
      for (let i = 0; i < specs.length; i++) {
        const r = i % cols;
        const c = Math.floor(i / cols);
        const gx = (r - (cols - 1) / 2) * Math.min(lSpaceX, availX / Math.max(1, cols - 1 || 1));
        const gz = (c - (rows - 1) / 2) * Math.min(lSpaceZ, availZ / Math.max(1, rows - 1 || 1));
        const sx = Math.max(-boundsX + 0.9, Math.min(boundsX - 0.9, gx + (secureFloat() - 0.5) * 0.4 - flickVec.x * 1.1));
        const sz = Math.max(-boundsZ + 0.85, Math.min(boundsZ - 0.85, gz + (secureFloat() - 0.5) * 0.35 - flickVec.z * 0.85));
        const sy = 4.2 + (c % 2) * 1.2 + Math.floor(i / cols) * 0.35 + secureFloat() * 0.8;
        launchPositions.push({ x: sx, y: sy, z: sz });
      }
      // Guarantee non-overlapping launch grid (minDist >= 1.85)
      const minLaunchDist = 1.85;
      for (let iter = 0; iter < 6; iter++) {
        for (let i = 0; i < launchPositions.length; i++) {
          for (let j = i + 1; j < launchPositions.length; j++) {
            const a = launchPositions[i];
            const b = launchPositions[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let dz = b.z - a.z;
            const dist = Math.hypot(dx, dy, dz);
            if (dist < minLaunchDist) {
              if (dist < 1e-4) {
                dx = 0; dy = 1; dz = 0;
              } else {
                dx /= dist; dy /= dist; dz /= dist;
              }
              const push = (minLaunchDist - dist) * 0.52;
              a.x = Math.max(-boundsX + 0.9, Math.min(boundsX - 0.9, a.x - dx * push * 0.5));
              b.x = Math.max(-boundsX + 0.9, Math.min(boundsX - 0.9, b.x + dx * push * 0.5));
              a.z = Math.max(-boundsZ + 0.85, Math.min(boundsZ - 0.85, a.z - dz * push * 0.5));
              b.z = Math.max(-boundsZ + 0.85, Math.min(boundsZ - 0.85, b.z + dz * push * 0.5));
              if (a.y <= b.y) b.y += push * 1.4;
              else a.y += push * 1.4;
            }
          }
        }
      }
    }

    specs.forEach(function (sides, idx) {
      const data = buildPolyhedronData(sides);
      const mesh = new THREE.Mesh(data.geometry, data.materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (data.edgeGeom) {
        const line = new THREE.LineSegments(
          data.edgeGeom,
          new THREE.LineBasicMaterial({ color: data.edgeColor, transparent: true, opacity: data.edgeOpacity || 0.72 })
        );
        mesh.add(line);
      }

      const r = idx % cols;
      const c = Math.floor(idx / cols);
      const spacingX = Math.min(2.15, (boundsX * 1.55) / Math.max(1, cols));
      const spacingZ = Math.min(1.95, (boundsZ * 1.45) / Math.max(1, rows));
      const restX = (r - (cols - 1) / 2) * spacingX;
      const restZ = (c - (rows - 1) / 2) * spacingZ;
      const restY = data.restHeight || data.radius;

      let body = null;
      if (world && CANNON && data.cannonShape) {
        body = new CANNON.Body({
          mass: 1,
          shape: data.cannonShape,
          material: diceMat,
          linearDamping: 0.08,
          angularDamping: 0.12,
          allowSleep: true,
          sleepSpeedLimit: 0.12,
          sleepTimeLimit: 0.36,
          collisionFilterGroup: GROUP_DICE,
          collisionFilterMask: GROUP_ENV,
        });
        body.addEventListener('collide', function (e) {
          if (!rolling || !e || !e.contact) return;
          const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
          if (Number.isFinite(impact) && impact > 1.2) {
            const norm = Math.min(1, impact / 12);
            if (currentRecording && currentRecording.bounces.length < 80) {
              currentRecording.bounces.push({ t: rollElapsed, intensity: norm });
            }
            if (onBounceCb && !silentSim) onBounceCb(norm);
          }
        });
      }

      if (isRoll) {
        const q = randomUniformQuaternion();
        const lp = launchPositions[idx] || { x: restX, y: 4.5 + idx * 0.35, z: restZ };
        const startX = lp.x;
        const startZ = lp.z;
        const startY = lp.y;

        mesh.position.set(startX, startY, startZ);
        mesh.quaternion.copy(q);

        if (body) {
          body.position.set(startX, startY, startZ);
          body.quaternion.set(q.x, q.y, q.z, q.w);
          const signX = secureFloat() < 0.5 ? -1 : 1;
          const signZ = secureFloat() < 0.5 ? -1 : 1;
          body.velocity.set(
            signX * (4.0 + secureFloat() * 5.2) + flickVec.x * 7.5,
            1.2 + secureFloat() * 2.5,
            signZ * (2.8 + secureFloat() * 4.2) + flickVec.z * 5.5
          );
          body.angularVelocity.set(
            (secureFloat() < 0.5 ? -1 : 1) * (13 + secureFloat() * 14),
            (secureFloat() < 0.5 ? -1 : 1) * (10 + secureFloat() * 12),
            (secureFloat() < 0.5 ? -1 : 1) * (13 + secureFloat() * 14)
          );
          body.wakeUp();
        }
      } else {
        const previewIdx = secureInt(data.faceValues.length);
        const q = computePreviewQuaternion(data, previewIdx, (secureFloat() - 0.5) * 0.5);
        mesh.position.set(restX, restY, restZ);
        mesh.quaternion.copy(q);
        if (body) {
          body.position.set(restX, restY, restZ);
          body.quaternion.set(q.x, q.y, q.z, q.w);
          body.sleep();
        }
      }

      scene.add(mesh);
      if (world && body) world.addBody(body);

      activeDice.push({
        sides: sides,
        data: data,
        mesh: mesh,
        body: body,
        radius: data.radius,
        restX: restX,
        restZ: restZ,
        color: getDieColor(sides).edge,
      });
    });

    flickVec = { x: 0, z: 0 };
  }

  function updateWallPositions() {
    if (!wallBodies) return;
    wallBodies.right.position.set(boundsX, 0, 0);
    wallBodies.left.position.set(-boundsX, 0, 0);
    wallBodies.back.position.set(0, 0, -boundsZ);
    wallBodies.front.position.set(0, 0, boundsZ);
  }

  function initPhysicsWorld() {
    if (!window.CANNON) return;
    CANNON = window.CANNON;
    world = new CANNON.World();
    world.gravity.set(0, -34, 0);
    world.broadphase = new CANNON.NaiveBroadphase();
    world.solver.iterations = 14;
    world.allowSleep = true;
    world.quatNormalizeSkip = 0;
    world.quatNormalizeFast = false;

    diceMat = new CANNON.Material('dice');
    const feltMat = new CANNON.Material('felt');
    const wallMat = new CANNON.Material('wall');

    feltContactMat = new CANNON.ContactMaterial(diceMat, feltMat, { friction: 0.36, restitution: 0.44 });
    world.addContactMaterial(feltContactMat);
    world.addContactMaterial(new CANNON.ContactMaterial(diceMat, wallMat, { friction: 0.15, restitution: 0.52 }));
    world.addContactMaterial(new CANNON.ContactMaterial(diceMat, diceMat, { friction: 0.12, restitution: 0.55 }));

    const floor = new CANNON.Body({
      mass: 0,
      material: feltMat,
      shape: new CANNON.Plane(),
      collisionFilterGroup: GROUP_ENV,
      collisionFilterMask: GROUP_DICE,
    });
    floor.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    world.addBody(floor);

    function makeWall(axis, angle) {
      const w = new CANNON.Body({
        mass: 0,
        material: wallMat,
        shape: new CANNON.Plane(),
        collisionFilterGroup: GROUP_ENV,
        collisionFilterMask: GROUP_DICE,
      });
      if (angle !== 0) w.quaternion.setFromAxisAngle(axis, angle);
      world.addBody(w);
      return w;
    }

    wallBodies = {
      right: makeWall(new CANNON.Vec3(0, 1, 0), -Math.PI / 2),
      left: makeWall(new CANNON.Vec3(0, 1, 0), Math.PI / 2),
      back: makeWall(new CANNON.Vec3(0, 1, 0), 0),
      front: makeWall(new CANNON.Vec3(0, 1, 0), Math.PI),
    };
    updateWallPositions();
  }

  function clearRollSafetyTimer() {
    if (rollSafetyTimer !== null) {
      clearTimeout(rollSafetyTimer);
      rollSafetyTimer = null;
    }
  }

  function recoverDieBody(d) {
    if (!d || !d.body) return;
    const rx = Number.isFinite(d.restX) ? d.restX : 0;
    const rz = Number.isFinite(d.restZ) ? d.restZ : 0;
    const ry = d.data.restHeight || d.radius || 0.72;
    d.body.position.set(rx, ry, rz);
    d.body.velocity.set(0, 0, 0);
    d.body.angularVelocity.set(0, 0, 0);
    const q = randomUniformQuaternion();
    d.body.quaternion.set(q.x, q.y, q.z, q.w);
    if (typeof d.body.sleep === 'function') d.body.sleep();
    d.mesh.position.set(rx, ry, rz);
    d.mesh.quaternion.copy(q);
  }

  function isDieBodyFinite(b) {
    if (!b || !b.position || !b.quaternion || !b.velocity || !b.angularVelocity) return false;
    const ok = Number.isFinite(b.position.x) && Number.isFinite(b.position.y) && Number.isFinite(b.position.z)
      && Number.isFinite(b.quaternion.x) && Number.isFinite(b.quaternion.y)
      && Number.isFinite(b.quaternion.z) && Number.isFinite(b.quaternion.w)
      && Number.isFinite(b.velocity.x) && Number.isFinite(b.velocity.y) && Number.isFinite(b.velocity.z)
      && Number.isFinite(b.angularVelocity.x) && Number.isFinite(b.angularVelocity.y) && Number.isFinite(b.angularVelocity.z);
    if (!ok) return false;
    const qLenSq = b.quaternion.x * b.quaternion.x + b.quaternion.y * b.quaternion.y
      + b.quaternion.z * b.quaternion.z + b.quaternion.w * b.quaternion.w;
    return Number.isFinite(qLenSq) && qLenSq > 1e-6;
  }

  // Elastic sphere-pair collision solver avoids Cannon.js 0.6.2 ConvexPolyhedron×ConvexPolyhedron crashes
  function resolveDicePairCollisions() {
    const n = activeDice.length;
    if (n < 2) return;
    const restitution = 0.5;
    for (let i = 0; i < n; i++) {
      const a = activeDice[i];
      if (!a.body || !isDieBodyFinite(a.body)) continue;
      for (let j = i + 1; j < n; j++) {
        const b = activeDice[j];
        if (!b.body || !isDieBodyFinite(b.body)) continue;
        let dx = b.body.position.x - a.body.position.x;
        let dy = b.body.position.y - a.body.position.y;
        let dz = b.body.position.z - a.body.position.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const minDist = (a.radius + b.radius) * 0.96;
        if (!Number.isFinite(distSq) || distSq >= minDist * minDist) continue;

        let dist = Math.sqrt(distSq);
        let nx;
        let ny;
        let nz;
        if (dist < 1e-4) {
          nx = 1; ny = 0.15; nz = 0;
          const nl = Math.hypot(nx, ny, nz);
          nx /= nl; ny /= nl; nz /= nl;
          dist = 0;
        } else {
          nx = dx / dist;
          ny = dy / dist;
          nz = dz / dist;
        }

        const overlap = (minDist - dist) * 0.5;
        a.body.position.x -= nx * overlap;
        a.body.position.y = Math.max(0.25, a.body.position.y - ny * overlap);
        a.body.position.z -= nz * overlap;
        b.body.position.x += nx * overlap;
        b.body.position.y = Math.max(0.25, b.body.position.y + ny * overlap);
        b.body.position.z += nz * overlap;

        const rvx = b.body.velocity.x - a.body.velocity.x;
        const rvy = b.body.velocity.y - a.body.velocity.y;
        const rvz = b.body.velocity.z - a.body.velocity.z;
        const vn = rvx * nx + rvy * ny + rvz * nz;
        if (Number.isFinite(vn) && vn < 0) {
          const jImp = -(1 + restitution) * vn * 0.5;
          a.body.velocity.x -= jImp * nx;
          a.body.velocity.y -= jImp * ny;
          a.body.velocity.z -= jImp * nz;
          b.body.velocity.x += jImp * nx;
          b.body.velocity.y += jImp * ny;
          b.body.velocity.z += jImp * nz;

          // Subtle spin transfer for natural tumbling on die-to-die impacts
          const spin = Math.min(2.6, Math.abs(vn) * 0.25);
          a.body.angularVelocity.x -= nz * spin;
          a.body.angularVelocity.z += nx * spin;
          b.body.angularVelocity.x += nz * spin;
          b.body.angularVelocity.z -= nx * spin;

          if (Math.abs(vn) > 0.35) {
            if (typeof a.body.wakeUp === 'function') a.body.wakeUp();
            if (typeof b.body.wakeUp === 'function') b.body.wakeUp();
          }
          if (Math.abs(vn) > 1.2) {
            const norm = Math.min(1, Math.abs(vn) / 12);
            if (rolling && currentRecording && currentRecording.bounces.length < 80) {
              currentRecording.bounces.push({ t: rollElapsed, intensity: norm });
            }
            if (onBounceCb) onBounceCb(norm);
          }
        }
      }
    }
  }

  function captureRecordingFrame(t) {
    if (!currentRecording || currentRecording.frames.length >= MAX_RECORD_FRAMES) return;
    const poses = activeDice.map(function (d) {
      const p = d.mesh.position;
      const q = d.mesh.quaternion;
      return [
        Number.isFinite(p.x) ? p.x : 0,
        Number.isFinite(p.y) ? p.y : 0.72,
        Number.isFinite(p.z) ? p.z : 0,
        Number.isFinite(q.x) ? q.x : 0,
        Number.isFinite(q.y) ? q.y : 0,
        Number.isFinite(q.z) ? q.z : 0,
        Number.isFinite(q.w) ? q.w : 1,
      ];
    });
    currentRecording.frames.push({ t: t, poses: poses });
  }

  function applyPoseArray(poses) {
    if (!Array.isArray(poses)) return;
    for (let i = 0; i < activeDice.length && i < poses.length; i++) {
      const p = poses[i];
      if (!p || p.length < 7) continue;
      activeDice[i].mesh.position.set(p[0], p[1], p[2]);
      activeDice[i].mesh.quaternion.set(p[3], p[4], p[5], p[6]);
      if (activeDice[i].body) {
        activeDice[i].body.position.set(p[0], p[1], p[2]);
        activeDice[i].body.quaternion.set(p[3], p[4], p[5], p[6]);
        if (typeof activeDice[i].body.sleep === 'function') activeDice[i].body.sleep();
      }
    }
  }

  function specsEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function stepReplay(dt) {
    if (!replayState || !lastRollRecording || !lastRollRecording.frames.length) return;
    const frames = lastRollRecording.frames;
    const endTime = frames[frames.length - 1].t;
    replayState.time += dt * replayState.speed;

    const clampedT = Math.min(endTime, replayState.time);
    let idxA = 0;
    while (idxA < frames.length - 2 && frames[idxA + 1].t < clampedT) {
      idxA++;
    }
    const fA = frames[idxA];
    const fB = frames[Math.min(frames.length - 1, idxA + 1)];
    const span = fB.t - fA.t;
    const alpha = span > 1e-5 ? Math.max(0, Math.min(1, (clampedT - fA.t) / span)) : 0;

    if (THREE) {
      const qA = new THREE.Quaternion();
      const qB = new THREE.Quaternion();
      for (let i = 0; i < activeDice.length && i < fA.poses.length && i < fB.poses.length; i++) {
        const a = fA.poses[i];
        const b = fB.poses[i];
        const px = a[0] + (b[0] - a[0]) * alpha;
        const py = a[1] + (b[1] - a[1]) * alpha;
        const pz = a[2] + (b[2] - a[2]) * alpha;
        if (Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz)) {
          activeDice[i].mesh.position.set(px, py, pz);
        }
        qA.set(a[3], a[4], a[5], a[6]);
        qB.set(b[3], b[4], b[5], b[6]);
        if (typeof qA.slerp === 'function') qA.slerp(qB, alpha);
        if (Number.isFinite(qA.x) && Number.isFinite(qA.y) && Number.isFinite(qA.z) && Number.isFinite(qA.w)) {
          activeDice[i].mesh.quaternion.copy(qA);
        }
      }
    }

    // Reproducir sonidos de rebote sincronizados durante la cámara lenta
    if (onBounceCb && Array.isArray(lastRollRecording.bounces)) {
      while (replayState.bounceIdx < lastRollRecording.bounces.length &&
             lastRollRecording.bounces[replayState.bounceIdx].t <= clampedT) {
        onBounceCb(lastRollRecording.bounces[replayState.bounceIdx].intensity);
        replayState.bounceIdx++;
      }
    }

    // Cámara cinematográfica: acercamiento suave con ligero paneo orbital (omitido en staticCamera para salas en vivo)
    if (camera && !replayState.staticCamera) {
      const progress = endTime > 0.01 ? Math.min(1, replayState.time / Math.max(0.1, endTime)) : 1;
      const ease = 1 - Math.pow(1 - progress, 2);
      const focusIdx = replayState.focusIndex >= 0 && replayState.focusIndex < activeDice.length
        ? replayState.focusIndex
        : 0;
      const targetDie = activeDice[focusIdx];
      let tx = DEFAULT_CAM_LOOK.x;
      let ty = DEFAULT_CAM_LOOK.y;
      let tz = DEFAULT_CAM_LOOK.z;
      let cx = DEFAULT_CAM_POS.x;
      let cy = DEFAULT_CAM_POS.y;
      let cz = DEFAULT_CAM_POS.z;

      if (targetDie && replayState.focusIndex >= 0) {
        tx = targetDie.mesh.position.x * 0.82;
        ty = Math.max(0.25, targetDie.mesh.position.y * 0.55);
        tz = targetDie.mesh.position.z * 0.82;
        const orbit = (replayState.kind === 'crit' ? 0.55 : -0.45) * (ease - 0.5);
        const dist = 4.65;
        cx = tx + Math.sin(orbit) * dist * 0.68;
        cy = 4.15;
        cz = tz + Math.cos(orbit) * dist * 0.72;
      } else {
        const orbit = Math.sin(progress * Math.PI) * 0.9;
        cx = DEFAULT_CAM_POS.x + orbit;
        cy = 6.9;
        cz = 5.1;
      }

      const lerpFactor = Math.min(1, dt * 4.5);
      camera.position.x += (cx - camera.position.x) * lerpFactor;
      camera.position.y += (cy - camera.position.y) * lerpFactor;
      camera.position.z += (cz - camera.position.z) * lerpFactor;
      camLookCurrent.x += (tx - camLookCurrent.x) * lerpFactor;
      camLookCurrent.y += (ty - camLookCurrent.y) * lerpFactor;
      camLookCurrent.z += (tz - camLookCurrent.z) * lerpFactor;
      camera.lookAt(camLookCurrent.x, camLookCurrent.y, camLookCurrent.z);
    }

    // Breve pausa dramática sobre el resultado final antes de volver a la vista general
    const endPause = replayState.staticCamera ? 0.12 : 0.55;
    if (replayState.time >= endTime + endPause) {
      const doneCb = replayState.resolve;
      const onDone = replayState.onDone;
      replayState = null;
      applyPoseArray(frames[frames.length - 1].poses);
      cameraReturning = true;
      if (typeof onDone === 'function') onDone(true);
      if (typeof doneCb === 'function') doneCb(true);
    }
  }

  function stepCameraReturn(dt) {
    if (!cameraReturning || !camera) return;
    const f = Math.min(1, dt * 5.2);
    camera.position.x += (DEFAULT_CAM_POS.x - camera.position.x) * f;
    camera.position.y += (DEFAULT_CAM_POS.y - camera.position.y) * f;
    camera.position.z += (DEFAULT_CAM_POS.z - camera.position.z) * f;
    camLookCurrent.x += (DEFAULT_CAM_LOOK.x - camLookCurrent.x) * f;
    camLookCurrent.y += (DEFAULT_CAM_LOOK.y - camLookCurrent.y) * f;
    camLookCurrent.z += (DEFAULT_CAM_LOOK.z - camLookCurrent.z) * f;
    camera.lookAt(camLookCurrent.x, camLookCurrent.y, camLookCurrent.z);
    const dist = Math.hypot(
      camera.position.x - DEFAULT_CAM_POS.x,
      camera.position.y - DEFAULT_CAM_POS.y,
      camera.position.z - DEFAULT_CAM_POS.z
    );
    if (dist < 0.03) {
      camera.position.set(DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z);
      camLookCurrent = { x: DEFAULT_CAM_LOOK.x, y: DEFAULT_CAM_LOOK.y, z: DEFAULT_CAM_LOOK.z };
      camera.lookAt(camLookCurrent.x, camLookCurrent.y, camLookCurrent.z);
      cameraReturning = false;
    }
  }

  function stopReplay() {
    if (!replayState) {
      if (camera) cameraReturning = true;
      return;
    }
    const doneCb = replayState.resolve;
    const onDone = replayState.onDone;
    replayState = null;
    if (lastRollRecording && lastRollRecording.frames.length) {
      applyPoseArray(lastRollRecording.frames[lastRollRecording.frames.length - 1].poses);
    }
    cameraReturning = true;
    if (typeof onDone === 'function') onDone(false);
    if (typeof doneCb === 'function') doneCb(false);
  }

  function replayLastRoll(opts) {
    if (!scene || rolling || !lastRollRecording || lastRollRecording.frames.length < 2) {
      return Promise.resolve(false);
    }
    stopReplay();
    const options = opts && typeof opts === 'object' ? opts : {};
    const speed = Math.max(0.15, Math.min(2.0, Number(options.speed) || 0.5));
    const tailSeconds = Math.max(0, Number(options.tailSeconds) || 0);
    const focusIndex = Number.isInteger(options.focusIndex) ? options.focusIndex : -1;
    const kind = options.kind || 'normal';

    const curSpecs = activeDice.map(function (d) { return d.sides; });
    if (!specsEqual(curSpecs, lastRollRecording.specs)) {
      spawnDice(lastRollRecording.specs, false);
    }

    const frames = lastRollRecording.frames;
    const endTime = frames[frames.length - 1].t;
    const startTime = Number.isFinite(Number(options.startAtSec))
      ? Math.max(0, Math.min(endTime, Number(options.startAtSec)))
      : (tailSeconds > 0 ? Math.max(0, endTime - tailSeconds) : 0);
    let bounceIdx = 0;
    if (Array.isArray(lastRollRecording.bounces)) {
      while (bounceIdx < lastRollRecording.bounces.length && lastRollRecording.bounces[bounceIdx].t < startTime) {
        bounceIdx++;
      }
    }

    cameraReturning = false;
    return new Promise(function (resolve) {
      replayState = {
        time: startTime,
        speed: speed,
        focusIndex: focusIndex,
        kind: kind,
        staticCamera: Boolean(options.staticCamera),
        bounceIdx: bounceIdx,
        onDone: typeof options.onDone === 'function' ? options.onDone : null,
        resolve: resolve,
      };
    });
  }

  function round3(n) {
    return Math.round((Number(n) || 0) * 1000) / 1000;
  }

  function isValidDieSpec(s) {
    return s === 'jenga' || s === 4 || s === 6 || s === 8 || s === 10 || s === 12 || s === 20;
  }

  function exportCompactRecording(maxFrames) {
    if (!hasReplay()) return null;
    const srcFrames = lastRollRecording.frames;
    const limit = Math.max(2, Math.min(60, parseInt(maxFrames, 10) || 36));
    let sampled;
    if (srcFrames.length <= limit) {
      sampled = srcFrames;
    } else {
      sampled = [];
      for (let i = 0; i < limit; i++) {
        const idx = i === limit - 1
          ? srcFrames.length - 1
          : Math.round((i / (limit - 1)) * (srcFrames.length - 1));
        sampled.push(srcFrames[idx]);
      }
    }
    const frames = sampled.map(function (fr) {
      return {
        t: round3(fr.t),
        poses: fr.poses.map(function (p) {
          return [round3(p[0]), round3(p[1]), round3(p[2]), round3(p[3]), round3(p[4]), round3(p[5]), round3(p[6])];
        }),
      };
    });
    const bounces = Array.isArray(lastRollRecording.bounces)
      ? lastRollRecording.bounces.slice(0, 24).map(function (b) {
          return { t: round3(b.t), intensity: round3(b.intensity) };
        })
      : [];
    return {
      specs: lastRollRecording.specs.slice(),
      duration: round3(frames[frames.length - 1].t),
      frames: frames,
      bounces: bounces,
    };
  }

  function sanitizeExternalRecording(rec) {
    if (!rec || typeof rec !== 'object') return null;
    if (!Array.isArray(rec.specs) || rec.specs.length < 1 || rec.specs.length > 12) return null;
    const specs = [];
    for (let i = 0; i < rec.specs.length; i++) {
      const raw = rec.specs[i];
      const spec = raw === 'jenga' ? 'jenga' : Number(raw);
      if (!isValidDieSpec(spec)) return null;
      specs.push(spec);
    }
    if (!Array.isArray(rec.frames) || rec.frames.length < 2) return null;
    const frames = [];
    for (let f = 0; f < rec.frames.length; f++) {
      const fr = rec.frames[f];
      if (!fr || !Number.isFinite(Number(fr.t)) || !Array.isArray(fr.poses) || fr.poses.length !== specs.length) {
        return null;
      }
      const poses = [];
      for (let p = 0; p < fr.poses.length; p++) {
        const arr = fr.poses[p];
        if (!Array.isArray(arr) || arr.length !== 7) return null;
        const cleanPose = [];
        for (let k = 0; k < 7; k++) {
          const val = Number(arr[k]);
          if (!Number.isFinite(val)) return null;
          cleanPose.push(val);
        }
        poses.push(cleanPose);
      }
      frames.push({ t: Number(fr.t), poses: poses });
    }
    const bounces = Array.isArray(rec.bounces)
      ? rec.bounces.slice(0, 32).filter(function (b) {
          return b && Number.isFinite(Number(b.t)) && Number.isFinite(Number(b.intensity));
        }).map(function (b) {
          return { t: Number(b.t), intensity: Math.max(0.05, Math.min(1, Number(b.intensity))) };
        })
      : [];
    return {
      specs: specs,
      duration: frames[frames.length - 1].t,
      frames: frames,
      bounces: bounces,
    };
  }

  function playExternalRecording(rec, opts) {
    const cleanRec = sanitizeExternalRecording(rec);
    if (!cleanRec || !scene) return Promise.resolve(false);
    stopReplay();
    lastRollRecording = cleanRec;
    const curSpecs = activeDice.map(function (d) { return d.sides; });
    if (!specsEqual(curSpecs, cleanRec.specs)) {
      spawnDice(cleanRec.specs, false);
    }
    const options = Object.assign({ speed: 1, staticCamera: true }, opts && typeof opts === 'object' ? opts : {});
    return replayLastRoll(options);
  }

  function showSettledRecording(rec) {
    const cleanRec = sanitizeExternalRecording(rec);
    if (!cleanRec || !scene) return false;
    stopReplay();
    lastRollRecording = cleanRec;
    const curSpecs = activeDice.map(function (d) { return d.sides; });
    if (!specsEqual(curSpecs, cleanRec.specs)) {
      spawnDice(cleanRec.specs, false);
    }
    applyPoseArray(cleanRec.frames[cleanRec.frames.length - 1].poses);
    return true;
  }

  function hasReplay() {
    return Boolean(lastRollRecording && Array.isArray(lastRollRecording.frames) && lastRollRecording.frames.length >= 2);
  }

  function isReplaying() {
    return Boolean(replayState);
  }

  function getLastRecordingMeta() {
    if (!hasReplay()) return null;
    const frames = lastRollRecording.frames;
    return {
      frames: frames.length,
      duration: frames[frames.length - 1].t,
      specs: lastRollRecording.specs.slice(),
      bounces: Array.isArray(lastRollRecording.bounces) ? lastRollRecording.bounces.length : 0,
    };
  }

  function applyLiveFrame(specs, poses) {
    if (!scene || !Array.isArray(specs) || !Array.isArray(poses) || !specs.length || poses.length !== specs.length) {
      return false;
    }
    if (replayState) stopReplay();
    const curSpecs = activeDice.map(function (d) { return d.sides; });
    if (!specsEqual(curSpecs, specs)) {
      spawnDice(specs, false);
    }
    if (!liveRemoteMode) {
      applyPoseArray(poses);
    }
    liveRemoteMode = true;
    liveRemoteTargets = poses;
    return true;
  }

  function endLiveFrameStream(finalPoses) {
    liveRemoteMode = false;
    liveRemoteTargets = null;
    if (Array.isArray(finalPoses) && finalPoses.length) {
      applyPoseArray(finalPoses);
    }
  }

  function stepLiveRemote(dt) {
    if (!liveRemoteMode || !liveRemoteTargets || !THREE) return;
    const f = Math.min(1, dt * 28);
    const qTarget = new THREE.Quaternion();
    for (let i = 0; i < activeDice.length && i < liveRemoteTargets.length; i++) {
      const p = liveRemoteTargets[i];
      if (!Array.isArray(p) || p.length !== 7) continue;
      const m = activeDice[i].mesh;
      if (Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2])) {
        m.position.x += (p[0] - m.position.x) * f;
        m.position.y += (p[1] - m.position.y) * f;
        m.position.z += (p[2] - m.position.z) * f;
      }
      if (Number.isFinite(p[3]) && Number.isFinite(p[4]) && Number.isFinite(p[5]) && Number.isFinite(p[6])) {
        qTarget.set(p[3], p[4], p[5], p[6]);
        if (typeof m.quaternion.slerp === 'function') m.quaternion.slerp(qTarget, f);
        else m.quaternion.copy(qTarget);
      }
    }
  }

  function emitLiveFrameNow() {
    if (!onLiveFrameCb || !activeDice.length) return;
    const poses = activeDice.map(function (d) {
      const p = d.mesh.position;
      const q = d.mesh.quaternion;
      return [round3(p.x), round3(p.y), round3(p.z), round3(q.x), round3(q.y), round3(q.z), round3(q.w)];
    });
    const specs = activeDice.map(function (d) { return d.sides; });
    onLiveFrameCb(poses, specs, rollElapsed);
  }

  function precomputeRoll(traySpecs) {
    const specs = (Array.isArray(traySpecs) && traySpecs.length) ? traySpecs.slice(0, 12) : [6];
    if (!scene || !world || !CANNON) {
      const results = specs.map(function (s) {
        const maxFace = s === 'jenga' ? 6 : (Number(s) || 6);
        return { sides: s, value: secureInt(maxFace) + 1, color: getDieColor(s).edge };
      });
      return {
        results: results,
        total: results.reduce(function (a, b) { return a + b.value; }, 0),
        recording: null,
        compactRecording: null,
      };
    }
    if (rolling) return null;
    stopReplay();
    liveRemoteMode = false;
    liveRemoteTargets = null;

    // Preservar poses actuales en reposo si coinciden los specs
    let prevPoses = null;
    const prevSpecs = activeDice.map(function (d) { return d.sides; });
    if (activeDice.length && specsEqual(prevSpecs, specs)) {
      prevPoses = activeDice.map(function (d) {
        const p = d.mesh.position;
        const q = d.mesh.quaternion;
        return [p.x, p.y, p.z, q.x, q.y, q.z, q.w];
      });
    }

    silentSim = true;
    rolling = true;
    rollElapsed = 0;
    spawnDice(specs, true);
    currentRecording = {
      specs: activeDice.map(function (d) { return d.sides; }),
      frames: [],
      bounces: [],
      duration: 0,
    };
    captureRecordingFrame(0);

    const dt = 1 / 60;
    for (let step = 0; step < 360; step++) {
      rollElapsed += dt;
      try {
        world.step(dt);
      } catch (_) {
        for (let i = 0; i < activeDice.length; i++) {
          if (!isDieBodyFinite(activeDice[i].body)) recoverDieBody(activeDice[i]);
        }
      }
      resolveDicePairCollisions();

      let allStopped = true;
      for (let i = 0; i < activeDice.length; i++) {
        const d = activeDice[i];
        if (!d.body) continue;
        if (!isDieBodyFinite(d.body)) {
          recoverDieBody(d);
          continue;
        }
        const pad = 0.25;
        if (d.body.position.x > boundsX - pad) {
          d.body.position.x = boundsX - pad;
          d.body.velocity.x = -Math.abs(d.body.velocity.x) * 0.5;
        } else if (d.body.position.x < -boundsX + pad) {
          d.body.position.x = -boundsX + pad;
          d.body.velocity.x = Math.abs(d.body.velocity.x) * 0.5;
        }
        if (d.body.position.z > boundsZ - pad) {
          d.body.position.z = boundsZ - pad;
          d.body.velocity.z = -Math.abs(d.body.velocity.z) * 0.5;
        } else if (d.body.position.z < -boundsZ + pad) {
          d.body.position.z = -boundsZ + pad;
          d.body.velocity.z = Math.abs(d.body.velocity.z) * 0.5;
        }
        if (d.body.position.y < 0.05) {
          d.body.position.y = d.data.restHeight || d.radius;
          if (d.body.velocity.y < 0) d.body.velocity.y = 0;
        } else if (d.body.position.y > 14) {
          d.body.position.y = 14;
          if (d.body.velocity.y > 0) d.body.velocity.y = -2;
        }
        d.mesh.position.copy(d.body.position);
        d.mesh.quaternion.copy(d.body.quaternion);

        const sleeping = d.body.sleepState === CANNON.Body.SLEEPING;
        const slowEnough = rollElapsed > 0.65 && d.body.velocity.length() < 0.08 && d.body.angularVelocity.length() < 0.14;
        if (!sleeping && !slowEnough) allStopped = false;
      }

      captureRecordingFrame(rollElapsed);
      if (allStopped) break;
    }

    captureRecordingFrame(rollElapsed);
    currentRecording.duration = rollElapsed;
    const results = activeDice.map(function (d) {
      if (d.body && !isDieBodyFinite(d.body)) recoverDieBody(d);
      return { sides: d.sides, value: readPhysicalTopFace(d), color: d.color };
    });
    const total = results.reduce(function (s, r) { return s + r.value; }, 0);
    if (currentRecording.frames.length >= 2) {
      lastRollRecording = currentRecording;
    }
    const fullRec = lastRollRecording;
    const compactRec = exportCompactRecording(42);
    currentRecording = null;
    rolling = false;
    silentSim = false;

    // Dejar los dados en reposo limpio durante la breve espera de sincronizacion
    if (prevPoses && prevPoses.length === activeDice.length) {
      applyPoseArray(prevPoses);
    } else {
      spawnDice(specs, false);
    }

    return {
      results: results,
      total: total,
      recording: fullRec,
      compactRecording: compactRec,
    };
  }

  function finishRoll(fallbackRandom) {
    if (!rolling && !rollResolver) {
      clearRollSafetyTimer();
      return;
    }
    clearRollSafetyTimer();
    rolling = false;
    if (currentRecording && !fallbackRandom) {
      captureRecordingFrame(rollElapsed);
      currentRecording.duration = rollElapsed;
      if (currentRecording.frames.length >= 2) {
        lastRollRecording = currentRecording;
      }
    }
    currentRecording = null;
    const results = activeDice.map(function (d) {
      if (fallbackRandom) {
        const maxFace = d.sides === 'jenga' ? 6 : (Number(d.sides) || 6);
        return { sides: d.sides, value: secureInt(maxFace) + 1, color: d.color };
      }
      if (d.body && !isDieBodyFinite(d.body)) recoverDieBody(d);
      return { sides: d.sides, value: readPhysicalTopFace(d), color: d.color };
    });
    const total = results.reduce(function (s, r) { return s + r.value; }, 0);
    const cb = rollResolver;
    rollResolver = null;
    if (typeof cb === 'function') cb({ results: results, total: total });
  }

  function stepPhysics(dt) {
    if (!rolling || !activeDice.length) return;
    rollElapsed += dt;

    if (!world || !CANNON) {
      finishRoll(true);
      return;
    }

    try {
      world.step(1 / 60, dt, 3);
    } catch (_) {
      // Recover any corrupted bodies so the simulation never stalls
      for (let i = 0; i < activeDice.length; i++) {
        if (!isDieBodyFinite(activeDice[i].body)) recoverDieBody(activeDice[i]);
      }
    }

    resolveDicePairCollisions();

    let allStopped = true;
    for (let i = 0; i < activeDice.length; i++) {
      const d = activeDice[i];
      if (!d.body) continue;

      if (!isDieBodyFinite(d.body)) {
        recoverDieBody(d);
        continue;
      }

      // Safety clamp in case a very fast die ever tunnels past a wall plane
      const pad = 0.25;
      if (d.body.position.x > boundsX - pad) {
        d.body.position.x = boundsX - pad;
        d.body.velocity.x = -Math.abs(d.body.velocity.x) * 0.5;
      } else if (d.body.position.x < -boundsX + pad) {
        d.body.position.x = -boundsX + pad;
        d.body.velocity.x = Math.abs(d.body.velocity.x) * 0.5;
      }
      if (d.body.position.z > boundsZ - pad) {
        d.body.position.z = boundsZ - pad;
        d.body.velocity.z = -Math.abs(d.body.velocity.z) * 0.5;
      } else if (d.body.position.z < -boundsZ + pad) {
        d.body.position.z = -boundsZ + pad;
        d.body.velocity.z = Math.abs(d.body.velocity.z) * 0.5;
      }
      if (d.body.position.y < 0.05) {
        d.body.position.y = d.data.restHeight || d.radius;
        if (d.body.velocity.y < 0) d.body.velocity.y = 0;
      } else if (d.body.position.y > 14) {
        d.body.position.y = 14;
        if (d.body.velocity.y > 0) d.body.velocity.y = -2;
      }

      d.mesh.position.copy(d.body.position);
      d.mesh.quaternion.copy(d.body.quaternion);

      const sleeping = d.body.sleepState === CANNON.Body.SLEEPING;
      const slowEnough = rollElapsed > 0.65 && d.body.velocity.length() < 0.08 && d.body.angularVelocity.length() < 0.14;
      if (!sleeping && !slowEnough) {
        allStopped = false;
      }
    }

    if (currentRecording) captureRecordingFrame(rollElapsed);
    if (onLiveFrameCb && (rollElapsed - lastLiveFrameSent >= 0.033 || rollElapsed === 0)) {
      lastLiveFrameSent = rollElapsed;
      emitLiveFrameNow();
    }

    // Wait for true physical stop (zero slerp, zero auto-leveling)
    if (allStopped || rollElapsed > 6.0) {
      finishRoll(false);
    }
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    if (replayState) {
      stepReplay(dt);
    } else if (liveRemoteMode) {
      stepLiveRemote(dt);
    } else {
      stepPhysics(dt);
      if (cameraReturning && !rolling) stepCameraReturn(dt);
    }
    renderer.render(scene, camera);
  }

  function resize() {
    if (!canvas || !renderer || !camera) return;
    const parent = canvas.parentElement;
    const w = (parent && parent.clientWidth) || window.innerWidth;
    const h = (parent && parent.clientHeight) || 360;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const aspect = w / Math.max(1, h);
    boundsX = Math.max(3.0, Math.min(5.2, 2.75 * aspect));
    boundsZ = 2.65;
    updateWallPositions();
  }

  function init(canvasEl, callbacks) {
    if (!window.THREE || !canvasEl) return false;
    THREE = window.THREE;
    canvas = canvasEl;
    onBounceCb = callbacks && typeof callbacks.onBounce === 'function' ? callbacks.onBounce : null;
    onLiveFrameCb = callbacks && typeof callbacks.onLiveFrame === 'function' ? callbacks.onLiveFrame : null;

    initPhysicsWorld();

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();

    if (SKINS && typeof SKINS.drawStudioEnvCanvas === 'function') {
      try {
        const envTex = new THREE.CanvasTexture(SKINS.drawStudioEnvCanvas());
        envTex.mapping = THREE.EquirectangularReflectionMapping;
        envTex.needsUpdate = true;
        scene.environment = envTex;
      } catch (_) {}
    }

    camera = new THREE.PerspectiveCamera(36, 1.6, 0.1, 100);
    camera.position.set(DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z);
    camLookCurrent = { x: DEFAULT_CAM_LOOK.x, y: DEFAULT_CAM_LOOK.y, z: DEFAULT_CAM_LOOK.z };
    camera.lookAt(camLookCurrent.x, camLookCurrent.y, camLookCurrent.z);

    hemiLight = new THREE.HemisphereLight('#dbeafe', '#0f172a', 1.15);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.15);
    keyLight.position.set(4.5, 11, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    scene.add(keyLight);

    rimLeftLight = new THREE.PointLight('#22d3ee', 0.9, 18);
    rimLeftLight.position.set(-5.5, 4.2, -3.2);
    scene.add(rimLeftLight);

    rimRightLight = new THREE.PointLight('#818cf8', 0.8, 18);
    rimRightLight.position.set(5.5, 3.8, -2.5);
    scene.add(rimRightLight);

    floorMat3d = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0.04,
    });
    floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), floorMat3d);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 18),
      new THREE.ShadowMaterial({ opacity: 0.42 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.22, 64),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.006;
    scene.add(ringMesh);

    applyTableMat(appearance.tableMat);

    canvas.addEventListener('pointerdown', function (e) {
      dragStart = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!dragStart) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      const dist = Math.hypot(dx, dy);
      dragStart = null;
      if (dist > 22 && callbacks && typeof callbacks.onFlick === 'function') {
        flickVec = {
          x: Math.max(-1.2, Math.min(1.2, dx / 120)),
          z: Math.max(-1.2, Math.min(1.2, dy / 120)),
        };
        callbacks.onFlick();
      } else if (dist <= 12 && callbacks && typeof callbacks.onTap === 'function') {
        callbacks.onTap();
      }
    });

    resize();
    if (window.ResizeObserver && canvas.parentElement) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', resize);
    }

    lastTime = performance.now();
    rafId = requestAnimationFrame(animate);
    return true;
  }

  function setPreviewDice(traySpecs) {
    if (!scene || rolling) return;
    stopReplay();
    spawnDice(traySpecs, false);
  }

  function roll(traySpecs) {
    if (!scene) {
      const specs = (Array.isArray(traySpecs) && traySpecs.length) ? traySpecs : [6];
      const results = specs.map(function (s) {
        const maxFace = s === 'jenga' ? 6 : (Number(s) || 6);
        return { sides: s, value: secureInt(maxFace) + 1, color: getDieColor(s).edge };
      });
      return Promise.resolve({
        results: results,
        total: results.reduce(function (a, b) { return a + b.value; }, 0),
      });
    }
    if (rolling) return Promise.resolve(null);
    stopReplay();
    cameraReturning = true;
    clearRollSafetyTimer();
    rolling = true;
    rollElapsed = 0;
    lastLiveFrameSent = -1;
    liveRemoteMode = false;
    liveRemoteTargets = null;
    spawnDice(traySpecs, true);
    currentRecording = {
      specs: activeDice.map(function (d) { return d.sides; }),
      frames: [],
      bounces: [],
      duration: 0,
    };
    captureRecordingFrame(0);
    if (onLiveFrameCb) {
      lastLiveFrameSent = 0;
      emitLiveFrameNow();
    }
    return new Promise(function (resolve) {
      rollResolver = resolve;
      rollSafetyTimer = setTimeout(function () {
        finishRoll(false);
      }, 7500);
    });
  }

  function isRolling() {
    return rolling;
  }

  function setAppearance(next) {
    if (!next || typeof next !== 'object') return appearance;
    const prevSkin = appearance.diceSkin;
    const prevMat = appearance.tableMat;
    const prevAccent = appearance.diceAccent;

    appearance = {
      diceSkin: SKINS ? SKINS.sanitizeSkin(next.diceSkin || prevSkin) : (next.diceSkin || prevSkin),
      tableMat: SKINS ? SKINS.sanitizeMat(next.tableMat || prevMat) : (next.tableMat || prevMat),
      diceAccent: SKINS ? SKINS.sanitizeAccent(next.diceAccent || prevAccent) : (next.diceAccent || prevAccent),
    };

    if (scene && appearance.tableMat !== prevMat) {
      applyTableMat(appearance.tableMat);
    }

    if (scene && (appearance.diceSkin !== prevSkin || appearance.diceAccent !== prevAccent)) {
      disposeGeometryCache();
      if (activeDice.length && !rolling) {
        activeDice.forEach(function (d) {
          const data = buildPolyhedronData(d.sides);
          d.data = data;
          d.color = getDieColor(d.sides).edge;
          d.mesh.material = data.materials;
          // Reemplazar aristas
          while (d.mesh.children.length) d.mesh.remove(d.mesh.children[0]);
          if (data.edgeGeom) {
            const line = new THREE.LineSegments(
              data.edgeGeom,
              new THREE.LineBasicMaterial({ color: data.edgeColor, transparent: true, opacity: data.edgeOpacity || 0.72 })
            );
            d.mesh.add(line);
          }
        });
      }
    }

    return Object.assign({}, appearance);
  }

  function getAppearance() {
    return Object.assign({}, appearance);
  }

  return {
    init,
    setPreviewDice,
    setAppearance,
    getAppearance,
    roll,
    precomputeRoll,
    isRolling,
    hasReplay,
    isReplaying,
    replayLastRoll,
    stopReplay,
    exportCompactRecording,
    playExternalRecording,
    showSettledRecording,
    applyLiveFrame,
    endLiveFrameStream,
    getLastRecordingMeta,
    resize,
    getDieColor,
  };
})();
