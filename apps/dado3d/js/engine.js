/**
 * =========================================================================
 * DADO 3D & RETOS v1.0 · MOTOR 3D THREE.JS (window.DADO_ENGINE)
 * - Dados poliédricos reales: D4, D6, D8, D10, D12, D20 con números en Canvas
 * - Física 3D de rebote sobre tapete oscuro con sombras suaves y choque entre dados
 * - Resultado criptográfico justo (crypto.getRandomValues) alineado al rostro visible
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

  let THREE = null;
  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let activeDice = [];
  let geometryCache = {};
  let rafId = null;
  let lastTime = 0;
  let rolling = false;
  let rollResolver = null;
  let settleStarted = false;
  let settleElapsed = 0;
  let rollElapsed = 0;
  let boundsX = 4.6;
  let boundsZ = 2.9;
  let resizeObserver = null;
  let flickVec = { x: 0, z: 0 };
  let dragStart = null;
  let onBounceCb = null;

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

  function getDieColor(sides) {
    return DIE_COLORS[sides] || DIE_COLORS[6];
  }

  function getDieRadius(sides) {
    if (sides === 4) return 0.72;
    if (sides === 6) return 0.68;
    if (sides === 8) return 0.7;
    if (sides === 10) return 0.72;
    if (sides === 12) return 0.74;
    return 0.78;
  }

  function secureFloat() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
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

    // Glossy warm ivory-white surface
    const grad = ctx.createRadialGradient(size * 0.42, size * 0.36, 14, size * 0.5, size * 0.5, size * 0.72);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.72, '#f1f5f9');
    grad.addColorStop(1, '#dce3ec');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Keep pips well inside [0.27..0.73] so bevels never distort them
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
      // Subtle recessed rim highlight
      ctx.beginPath();
      ctx.arc(x + 1.5, y + 2, pipR + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();

      // Inner dimple shading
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

    // Subtle radial sheen
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.44, 10, size * 0.5, size * 0.5, size * 0.62);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Border highlight for crisp D6 edges
    if (sides === 6) {
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, size - 20, size - 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 22, size - 44, size - 44);
    }

    const txt = String(label);
    let fontSize = 112;
    if (sides === 20) fontSize = txt.length > 1 ? 74 : 84;
    else if (sides === 12) fontSize = txt.length > 1 ? 80 : 92;
    else if (sides === 10) fontSize = txt.length > 1 ? 68 : 78;
    else if (sides === 8) fontSize = 78;
    else if (sides === 4) fontSize = 86;
    else fontSize = 116;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fontSize + 'px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillText(txt, size / 2 + 3, size / 2 + 4);
    ctx.fillStyle = palette.text;
    ctx.fillText(txt, size / 2, size / 2);

    // Underline 6 and 9 on multi-digit dice for legibility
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
    // Exact pentagonal trapezohedron coplanarity: yOff = h * (1 - cos(36°)) / (1 + cos(36°))
    const cos36 = Math.cos(Math.PI / 5);
    const yOff = h * ((1 - cos36) / (1 + cos36));

    // 0: top pole, 1: bottom pole
    verts.push(0, h, 0);
    verts.push(0, -h, 0);

    // 2..6: upper ring, 7..11: lower ring (offset 36 deg)
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5;
      verts.push(Math.cos(a) * eq, yOff, Math.sin(a) * eq);
    }
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) * 2 * Math.PI) / 5;
      verts.push(Math.cos(a) * eq, -yOff, Math.sin(a) * eq);
    }

    // 5 upper kites + 5 lower kites (CCW outward)
    for (let i = 0; i < 5; i++) {
      const u0 = 2 + i;
      const u1 = 2 + ((i + 1) % 5);
      const l0 = 7 + i;
      const lPrev = 7 + ((i + 4) % 5);
      indices.push(0, l0, u0);
      indices.push(0, u1, l0);
      indices.push(1, u0, lPrev);
      indices.push(1, l0, u0);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    return g;
  }

  /**
   * Builds a non-indexed BufferGeometry grouped by real polygon face, with
   * upright planar UVs and outward normals per face so canvas textures align cleanly.
   */
  function buildPolyhedronData(sides) {
    if (geometryCache[sides]) return geometryCache[sides];
    const palette = getDieColor(sides);
    const radius = getDieRadius(sides);

    if (sides === 6) {
      const boxSize = radius * 1.62;
      const geom = createRoundedBoxGeometry(boxSize, boxSize * 0.16, 6);
      // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z (opposite faces sum to 7)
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
        return new THREE.MeshStandardMaterial({
          map: makeD6PipTexture(v),
          roughness: 0.18,
          metalness: 0.04,
        });
      });
      const entry = {
        geometry: geom,
        materials: materials,
        faceValues: values,
        faceNormals: normals,
        radius: radius,
        restHeight: boxSize / 2,
      };
      geometryCache[sides] = entry;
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

    // Group coplanar triangles into real faces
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

    // Reconstruct BufferGeometry ordered by face group with custom UVs
    const newPositions = [];
    const newNormals = [];
    const newUvs = [];
    const faceValues = [];
    const faceNormals = [];
    const materials = [];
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

      // Ensure outward normal
      if (centroid.dot(n) < 0) n.negate();

      const refUp = Math.abs(n.dot(worldUp)) > 0.92 ? altUp : worldUp;
      const uAxis = new THREE.Vector3().crossVectors(refUp, n).normalize();
      const vAxis = new THREE.Vector3().crossVectors(n, uAxis).normalize();

      // Determine max radial extent for clean UV scaling
      let maxExtent = 0.001;
      for (let ti = 0; ti < grp.tris.length; ti++) {
        for (let k = 0; k < 3; k++) {
          const rel = grp.tris[ti][k].clone().sub(centroid);
          maxExtent = Math.max(maxExtent, Math.abs(rel.dot(uAxis)), Math.abs(rel.dot(vAxis)));
        }
      }
      const uvScale = sides === 4 ? 0.34 : (sides === 10 ? 0.38 : 0.42);
      const start = vCursor;

      for (let ti = 0; ti < grp.tris.length; ti++) {
        const tri = grp.tris[ti];
        for (let k = 0; k < 3; k++) {
          const pt = tri[k];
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
      materials.push(new THREE.MeshStandardMaterial({
        map: makeFaceTexture(val, palette, sides),
        roughness: 0.26,
        metalness: 0.16,
      }));
    }

    outGeom.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
    outGeom.setAttribute('normal', new THREE.Float32BufferAttribute(newNormals, 3));
    outGeom.setAttribute('uv', new THREE.Float32BufferAttribute(newUvs, 2));

    // Add subtle crisp wireframe edge outline for readability
    const edgeGeom = new THREE.EdgesGeometry(raw, 18);
    const entry = {
      geometry: outGeom,
      edgeGeom: edgeGeom,
      materials: materials,
      faceValues: faceValues,
      faceNormals: faceNormals,
      radius: radius,
      edgeColor: palette.edge,
    };
    geometryCache[sides] = entry;
    return entry;
  }

  function clearDiceMeshes() {
    if (!scene) return;
    activeDice.forEach(function (d) {
      scene.remove(d.mesh);
    });
    activeDice = [];
  }

  function computeTargetQuaternion(die, faceIdx) {
    const localNormal = die.data.faceNormals[faceIdx].clone().normalize();
    // Tilt D4 slightly toward camera (+Z/+Y) so the winning face reads clearly
    const targetUp = die.sides === 4
      ? new THREE.Vector3(0, 0.72, 0.69).normalize()
      : new THREE.Vector3(0, 1, 0);
    const qAlign = new THREE.Quaternion().setFromUnitVectors(localNormal, targetUp);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), die.finalYaw);
    return qYaw.multiply(qAlign);
  }

  function spawnDice(traySpecs, isRoll) {
    clearDiceMeshes();
    const specs = (Array.isArray(traySpecs) && traySpecs.length) ? traySpecs.slice(0, 12) : [6];
    const cols = Math.min(specs.length, Math.max(2, Math.ceil(Math.sqrt(specs.length * 1.4))));
    const rows = Math.ceil(specs.length / cols);

    specs.forEach(function (sides, idx) {
      const data = buildPolyhedronData(sides);
      const mesh = new THREE.Mesh(data.geometry, data.materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (data.edgeGeom) {
        const line = new THREE.LineSegments(
          data.edgeGeom,
          new THREE.LineBasicMaterial({ color: data.edgeColor, transparent: true, opacity: 0.72 })
        );
        mesh.add(line);
      }

      const r = idx % cols;
      const c = Math.floor(idx / cols);
      const spacingX = Math.min(2.2, (boundsX * 1.65) / Math.max(1, cols));
      const spacingZ = Math.min(2.0, (boundsZ * 1.55) / Math.max(1, rows));
      const restX = (r - (cols - 1) / 2) * spacingX;
      const restZ = (c - (rows - 1) / 2) * spacingZ;

      const faceCount = data.faceValues.length;
      const previewFaceIdx = secureInt(faceCount);
      const restY = data.restHeight || data.radius;

      const die = {
        sides: sides,
        data: data,
        mesh: mesh,
        radius: data.radius,
        restHeight: restY,
        winFaceIdx: previewFaceIdx,
        value: data.faceValues[previewFaceIdx],
        color: getDieColor(sides).edge,
        finalYaw: (secureFloat() - 0.5) * 0.75,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        targetQuat: null,
        settled: !isRoll,
      };

      if (isRoll) {
        // Start from a uniformly random 3D orientation & throw with lively spin/velocity
        const launchX = restX + (secureFloat() - 0.5) * 2.8 - flickVec.x * 2.2;
        const launchZ = restZ + (secureFloat() - 0.5) * 2.0 - flickVec.z * 1.6;
        mesh.position.set(
          Math.max(-boundsX + die.radius, Math.min(boundsX - die.radius, launchX)),
          4.2 + secureFloat() * 1.8 + idx * 0.16,
          Math.max(-boundsZ + die.radius, Math.min(boundsZ - die.radius, launchZ))
        );
        mesh.quaternion.copy(randomUniformQuaternion());

        const signX = secureFloat() < 0.5 ? -1 : 1;
        const signZ = secureFloat() < 0.5 ? -1 : 1;
        die.vel.set(
          (signX * (4.5 + secureFloat() * 5.0)) + flickVec.x * 6.5,
          1.4 + secureFloat() * 2.8,
          (signZ * (3.2 + secureFloat() * 4.2)) + flickVec.z * 5.2
        );
        die.angVel.set(
          (secureFloat() < 0.5 ? -1 : 1) * (14 + secureFloat() * 14),
          (secureFloat() < 0.5 ? -1 : 1) * (10 + secureFloat() * 12),
          (secureFloat() < 0.5 ? -1 : 1) * (14 + secureFloat() * 14)
        );
      } else {
        die.targetQuat = computeTargetQuaternion(die, previewFaceIdx);
        mesh.position.set(restX, restY, restZ);
        mesh.quaternion.copy(die.targetQuat);
      }

      scene.add(mesh);
      activeDice.push(die);
    });

    flickVec = { x: 0, z: 0 };
  }

  function pickNaturalTopFace(die) {
    const targetUp = die.sides === 4
      ? new THREE.Vector3(0, 0.72, 0.69).normalize()
      : new THREE.Vector3(0, 1, 0);
    let bestIdx = 0;
    let bestDot = -Infinity;
    const bestWorldN = new THREE.Vector3(0, 1, 0);
    const tmp = new THREE.Vector3();

    for (let f = 0; f < die.data.faceNormals.length; f++) {
      tmp.copy(die.data.faceNormals[f]).applyQuaternion(die.mesh.quaternion).normalize();
      const dot = tmp.dot(targetUp);
      if (dot > bestDot) {
        bestDot = dot;
        bestIdx = f;
        bestWorldN.copy(tmp);
      }
    }

    const qDelta = new THREE.Quaternion().setFromUnitVectors(bestWorldN, targetUp);
    die.winFaceIdx = bestIdx;
    die.value = die.data.faceValues[bestIdx];
    die.targetQuat = qDelta.multiply(die.mesh.quaternion.clone()).normalize();
  }

  function stepPhysics(dt) {
    if (!activeDice.length || !rolling) return;

    rollElapsed += dt;
    const gravity = -30;
    const restitution = 0.56;
    const frameScale = dt * 60;
    let allSettledReady = true;

    for (let i = 0; i < activeDice.length; i++) {
      const d = activeDice[i];
      if (d.settled) continue;

      const groundY = d.restHeight || d.radius;

      if (!settleStarted) {
        d.vel.y += gravity * dt;
        d.mesh.position.addScaledVector(d.vel, dt);

        // Integrate angular tumbling
        const dq = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(d.angVel.x * dt, d.angVel.y * dt, d.angVel.z * dt, 'XYZ')
        );
        d.mesh.quaternion.premultiply(dq).normalize();

        // Floor bounce with subtle corner-kick impulse and rolling coupling
        if (d.mesh.position.y < groundY) {
          d.mesh.position.y = groundY;
          const impactY = Math.abs(d.vel.y);
          if (impactY > 0.9) {
            if (onBounceCb) onBounceCb(Math.min(1, impactY / 11));
            d.vel.y = impactY * restitution;
            // Subtle organic kick off edges so dice tumble naturally across the felt
            const kick = Math.min(2.6, impactY * 0.28);
            d.vel.x = d.vel.x * 0.84 + (secureFloat() - 0.5) * kick;
            d.vel.z = d.vel.z * 0.84 + (secureFloat() - 0.5) * kick;
            d.angVel.x += (secureFloat() - 0.5) * impactY * 1.4;
            d.angVel.y += (secureFloat() - 0.5) * impactY * 0.9;
            d.angVel.z += (secureFloat() - 0.5) * impactY * 1.4;
            d.angVel.multiplyScalar(0.86);
          } else {
            d.vel.y = 0;
            // Couple horizontal motion to rolling spin on the felt
            d.angVel.x += ((d.vel.z / d.radius) - d.angVel.x) * Math.min(1, dt * 8);
            d.angVel.z += ((-d.vel.x / d.radius) - d.angVel.z) * Math.min(1, dt * 8);
            d.vel.x *= Math.pow(0.96, frameScale);
            d.vel.z *= Math.pow(0.96, frameScale);
            d.angVel.multiplyScalar(Math.pow(0.945, frameScale));
          }
        } else {
          // Very light air drag while airborne
          d.vel.x *= Math.pow(0.996, frameScale);
          d.vel.z *= Math.pow(0.996, frameScale);
          d.angVel.multiplyScalar(Math.pow(0.992, frameScale));
        }

        // Cushioned tray wall bounces with spin
        if (d.mesh.position.x > boundsX - d.radius) {
          d.mesh.position.x = boundsX - d.radius;
          d.vel.x = -Math.abs(d.vel.x) * 0.68;
          d.angVel.z += Math.abs(d.vel.x) * 0.9;
          if (onBounceCb) onBounceCb(Math.min(1, Math.abs(d.vel.x) / 9));
        } else if (d.mesh.position.x < -boundsX + d.radius) {
          d.mesh.position.x = -boundsX + d.radius;
          d.vel.x = Math.abs(d.vel.x) * 0.68;
          d.angVel.z -= Math.abs(d.vel.x) * 0.9;
          if (onBounceCb) onBounceCb(Math.min(1, Math.abs(d.vel.x) / 9));
        }
        if (d.mesh.position.z > boundsZ - d.radius) {
          d.mesh.position.z = boundsZ - d.radius;
          d.vel.z = -Math.abs(d.vel.z) * 0.68;
          d.angVel.x -= Math.abs(d.vel.z) * 0.9;
          if (onBounceCb) onBounceCb(Math.min(1, Math.abs(d.vel.z) / 9));
        } else if (d.mesh.position.z < -boundsZ + d.radius) {
          d.mesh.position.z = -boundsZ + d.radius;
          d.vel.z = Math.abs(d.vel.z) * 0.68;
          d.angVel.x += Math.abs(d.vel.z) * 0.9;
          if (onBounceCb) onBounceCb(Math.min(1, Math.abs(d.vel.z) / 9));
        }

        const linSpd = d.vel.length();
        const angSpd = d.angVel.length();
        if (linSpd > 0.24 || angSpd > 0.8 || d.mesh.position.y > groundY + 0.05) {
          allSettledReady = false;
        }
      }
    }

    // Die-to-die elastic separation
    if (!settleStarted) {
      for (let i = 0; i < activeDice.length; i++) {
        for (let j = i + 1; j < activeDice.length; j++) {
          const a = activeDice[i];
          const b = activeDice[j];
          const dx = b.mesh.position.x - a.mesh.position.x;
          const dz = b.mesh.position.z - a.mesh.position.z;
          const dist = Math.hypot(dx, dz) || 0.001;
          const minDist = (a.radius + b.radius) * 1.06;
          if (dist < minDist) {
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = (minDist - dist) * 0.52;
            a.mesh.position.x -= nx * overlap;
            a.mesh.position.z -= nz * overlap;
            b.mesh.position.x += nx * overlap;
            b.mesh.position.z += nz * overlap;

            const relVx = b.vel.x - a.vel.x;
            const relVz = b.vel.z - a.vel.z;
            const sepVel = relVx * nx + relVz * nz;
            if (sepVel < 0) {
              const imp = -sepVel * 0.72;
              a.vel.x -= nx * imp;
              a.vel.z -= nz * imp;
              b.vel.x += nx * imp;
              b.vel.z += nz * imp;
              a.angVel.y += (secureFloat() - 0.5) * imp * 1.8;
              b.angVel.y += (secureFloat() - 0.5) * imp * 1.8;
              if (onBounceCb && imp > 0.8) onBounceCb(Math.min(1, imp / 7));
            }
          }
        }
      }
    }

    // Once naturally slowed, read the real top face and gently rock flat (ZERO snap/reversal)
    if (!settleStarted && (allSettledReady || rollElapsed > 3.6)) {
      settleStarted = true;
      settleElapsed = 0;
      for (let i = 0; i < activeDice.length; i++) {
        pickNaturalTopFace(activeDice[i]);
      }
    }

    if (settleStarted) {
      settleElapsed += dt;
      const t = Math.min(1, settleElapsed / 0.24);
      const ease = 1 - Math.pow(1 - t, 3);
      for (let i = 0; i < activeDice.length; i++) {
        const d = activeDice[i];
        const groundY = d.restHeight || d.radius;
        d.mesh.position.y += (groundY - d.mesh.position.y) * Math.min(1, dt * 16);
        d.mesh.quaternion.slerp(d.targetQuat, Math.min(1, ease * 0.45 + dt * 12));
      }
      if (t >= 1) {
        for (let i = 0; i < activeDice.length; i++) {
          const d = activeDice[i];
          d.mesh.position.y = d.restHeight || d.radius;
          d.mesh.quaternion.copy(d.targetQuat);
          d.settled = true;
        }
        rolling = false;
        settleStarted = false;
        const results = activeDice.map(function (d) {
          return { sides: d.sides, value: d.value, color: d.color };
        });
        const total = results.reduce(function (s, r) { return s + r.value; }, 0);
        const cb = rollResolver;
        rollResolver = null;
        if (typeof cb === 'function') cb({ results: results, total: total });
      }
    }
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    stepPhysics(dt);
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
  }

  function init(canvasEl, callbacks) {
    if (!window.THREE || !canvasEl) return false;
    THREE = window.THREE;
    canvas = canvasEl;
    onBounceCb = callbacks && typeof callbacks.onBounce === 'function' ? callbacks.onBounce : null;

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(36, 1.6, 0.1, 100);
    camera.position.set(0, 8.6, 6.2);
    camera.lookAt(0, 0.15, 0.15);

    // Lighting
    scene.add(new THREE.HemisphereLight('#dbeafe', '#0f172a', 1.15));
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

    const rimCyan = new THREE.PointLight('#22d3ee', 0.9, 18);
    rimCyan.position.set(-5.5, 4.2, -3.2);
    scene.add(rimCyan);

    const rimIndigo = new THREE.PointLight('#818cf8', 0.8, 18);
    rimIndigo.position.set(5.5, 3.8, -2.5);
    scene.add(rimIndigo);

    // Invisible shadow-receiving felt plane
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 18),
      new THREE.ShadowMaterial({ opacity: 0.42 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Subtle tabletop grid ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.22, 64),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.14, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    scene.add(ring);

    // Pointer flick gesture support
    canvas.addEventListener('pointerdown', function (e) {
      dragStart = { x: e.clientX, y: e.clientY, t: performance.now() };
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
    spawnDice(traySpecs, false);
  }

  function roll(traySpecs) {
    if (!scene) {
      // Offline fallback if Three.js failed to load
      const specs = (Array.isArray(traySpecs) && traySpecs.length) ? traySpecs : [6];
      const results = specs.map(function (s) {
        return { sides: s, value: secureInt(s) + 1, color: getDieColor(s).edge };
      });
      return Promise.resolve({
        results: results,
        total: results.reduce(function (a, b) { return a + b.value; }, 0),
      });
    }
    if (rolling) return Promise.resolve(null);
    rolling = true;
    settleStarted = false;
    rollElapsed = 0;
    settleElapsed = 0;
    spawnDice(traySpecs, true);
    return new Promise(function (resolve) {
      rollResolver = resolve;
    });
  }

  function isRolling() {
    return rolling;
  }

  return {
    init,
    setPreviewDice,
    roll,
    isRolling,
    resize,
    getDieColor,
  };
})();
