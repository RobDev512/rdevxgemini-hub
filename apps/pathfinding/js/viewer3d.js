/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v2.0 · VISOR 3D (window.PATH_VIEWER3D)
 * - Motor Three.js r128 con InstancedMesh (60 FPS incluso en 111×67)
 * - Atmósfera con partículas, orbes de energía coleccionables, flechas guía y chispas
 * - Minimapa en vivo, raycasting interactivo en Orbital y Pointer Lock (ESC) en FPV
 * - Geometrías: Cuadrada (cubos) y Hexagonal odd-r (prismas hexagonales)
 * =========================================================================
 */
window.PATH_VIEWER3D = (function () {
  'use strict';

  const HEX_R = 0.62;
  const HEX_W = Math.sqrt(3) * HEX_R;

  function cellToWorld(r, c, rows, cols, geometry) {
    if (geometry === 'hex') {
      const centerX = ((cols - 1) * HEX_W + HEX_W * 0.5) * 0.5;
      const centerZ = ((rows - 1) * HEX_R * 1.5) * 0.5;
      const x = c * HEX_W + ((r & 1) === 1 ? HEX_W * 0.5 : 0) - centerX;
      const z = r * (HEX_R * 1.5) - centerZ;
      return { x, z };
    }
    return {
      x: c - (cols - 1) * 0.5,
      z: r - (rows - 1) * 0.5,
    };
  }

  function buildPathWaypoints(path, rows, cols, geometry, elevation) {
    if (!Array.isArray(path) || !path.length) return [];
    const y = typeof elevation === 'number' ? elevation : 0.24;
    return path.map((pt) => {
      const w = cellToWorld(pt.r, pt.c, rows, cols, geometry);
      return { x: w.x, y, z: w.z };
    });
  }

  function generatePathOrbs(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length < 4) return [];
    const innerCount = waypoints.length - 2;
    const step = Math.max(2, Math.ceil(innerCount / 14));
    const orbs = [];
    for (let i = 2; i < waypoints.length - 1; i += step) {
      if (orbs.length >= 16) break;
      orbs.push({
        idx: orbs.length,
        wpIndex: i,
        x: waypoints[i].x,
        y: 0.68,
        z: waypoints[i].z,
        collected: false,
      });
    }
    if (orbs.length < 3 && innerCount >= 3) {
      const seen = new Set(orbs.map((o) => o.wpIndex));
      const picks = [
        Math.max(1, Math.floor(waypoints.length * 0.25)),
        Math.max(1, Math.floor(waypoints.length * 0.5)),
        Math.max(1, Math.floor(waypoints.length * 0.75)),
      ];
      picks.forEach((wpIndex) => {
        if (!seen.has(wpIndex) && wpIndex > 0 && wpIndex < waypoints.length - 1) {
          seen.add(wpIndex);
          orbs.push({
            idx: orbs.length,
            wpIndex,
            x: waypoints[wpIndex].x,
            y: 0.68,
            z: waypoints[wpIndex].z,
            collected: false,
          });
        }
      });
    }
    return orbs.sort((a, b) => a.wpIndex - b.wpIndex).map((o, i) => ({ ...o, idx: i }));
  }

  function samplePathPose(waypoints, t) {
    if (!Array.isArray(waypoints) || !waypoints.length) {
      return { x: 0, y: 0.24, z: 0, dx: 1, dz: 0 };
    }
    if (waypoints.length === 1) {
      return { x: waypoints[0].x, y: waypoints[0].y, z: waypoints[0].z, dx: 1, dz: 0 };
    }
    const clampedT = Math.max(0, Math.min(1, Number(t) || 0));
    const cum = new Array(waypoints.length);
    cum[0] = 0;
    for (let i = 1; i < waypoints.length; i += 1) {
      const dx = waypoints[i].x - waypoints[i - 1].x;
      const dy = waypoints[i].y - waypoints[i - 1].y;
      const dz = waypoints[i].z - waypoints[i - 1].z;
      cum[i] = cum[i - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    const totalLen = cum[cum.length - 1];
    if (totalLen <= 1e-6) {
      return { x: waypoints[0].x, y: waypoints[0].y, z: waypoints[0].z, dx: 1, dz: 0 };
    }

    const pointAt = (u) => {
      const target = Math.max(0, Math.min(1, u)) * totalLen;
      let idx = 1;
      while (idx < cum.length - 1 && cum[idx] < target) idx += 1;
      const segLen = Math.max(1e-6, cum[idx] - cum[idx - 1]);
      const local = (target - cum[idx - 1]) / segLen;
      const a = waypoints[idx - 1];
      const b = waypoints[idx];
      return {
        x: a.x + (b.x - a.x) * local,
        y: a.y + (b.y - a.y) * local,
        z: a.z + (b.z - a.z) * local,
      };
    };

    const pos = pointAt(clampedT);
    const ahead = pointAt(Math.min(1, clampedT + 0.045));
    let vx = ahead.x - pos.x;
    let vz = ahead.z - pos.z;
    let vLen = Math.sqrt(vx * vx + vz * vz);
    if (vLen < 1e-5) {
      const back = pointAt(Math.max(0, clampedT - 0.045));
      vx = pos.x - back.x;
      vz = pos.z - back.z;
      vLen = Math.sqrt(vx * vx + vz * vz) || 1;
    }
    return {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      dx: vx / vLen,
      dz: vz / vLen,
    };
  }

  function clampOrbitAngles(phi) {
    return Math.max(0.14, Math.min(Math.PI * 0.5 - 0.06, Number(phi) || 0.72));
  }

  function worldToCell(wx, wz, rows, cols, geometry) {
    if (geometry === 'hex') {
      const centerX = ((cols - 1) * HEX_W + HEX_W * 0.5) * 0.5;
      const centerZ = ((rows - 1) * HEX_R * 1.5) * 0.5;
      const r = Math.round((wz + centerZ) / (HEX_R * 1.5));
      if (r < 0 || r >= rows) return null;
      const c = Math.round((wx + centerX - ((r & 1) === 1 ? HEX_W * 0.5 : 0)) / HEX_W);
      if (c < 0 || c >= cols) return null;
      return { r, c };
    }
    const c = Math.round(wx + (cols - 1) * 0.5);
    const r = Math.round(wz + (rows - 1) * 0.5);
    if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
    return { r, c };
  }

  function hasWallCollision(wx, wz, grid, geometry) {
    if (!Array.isArray(grid) || !grid.length || !Array.isArray(grid[0])) return true;
    const rows = grid.length;
    const cols = grid[0].length;
    const cell = worldToCell(wx, wz, rows, cols, geometry);
    if (!cell) return true;
    return grid[cell.r][cell.c] === 1;
  }

  function isSupported() {
    if (typeof window === 'undefined' || typeof window.THREE === 'undefined') return false;
    try {
      const testCanvas = document.createElement('canvas');
      return Boolean(
        window.WebGLRenderingContext &&
        (testCanvas.getContext('webgl2') || testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl'))
      );
    } catch (_) {
      return false;
    }
  }

  function createController(canvasEl, callbacks) {
    const THREE = window.THREE;
    const cb = callbacks && typeof callbacks === 'object' ? callbacks : {};
    const minimapCanvas = cb.minimapCanvas || null;
    const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x050812, 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050812);
    scene.fog = new THREE.FogExp2(0x050812, 0.011);

    const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 320);

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xa5f3fc, 0x0f172a, 0.95);
    scene.add(hemi);

    const dirMain = new THREE.DirectionalLight(0xe0f2fe, 1.08);
    dirMain.position.set(18, 36, 20);
    scene.add(dirMain);

    const dirRim = new THREE.DirectionalLight(0x818cf8, 0.58);
    dirRim.position.set(-22, 18, -16);
    scene.add(dirRim);

    const explorerLight = new THREE.PointLight(0xfacc15, 2.5, 13);
    explorerLight.position.set(0, 1.4, 0);
    scene.add(explorerLight);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let visitedGroup = null;
    let animatedMarkers = [];
    let orbItems = [];
    let burstEffects = [];
    let ambientPoints = null;
    let explorerMesh = null;
    let selectionRing = null;
    let visitedSet = new Set();

    // Raycasting helpers
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointerNdc = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();

    // Scene state
    let currentScene = null;
    let pathWaypoints = [];
    let cameraMode = 'orbit';
    let showVisited = true;
    let playing = false;
    let progress = 0;
    let speedMult = 1;
    let rafId = null;
    let lastTs = 0;
    let clockTime = 0;
    let collectedOrbs = 0;
    let goalTriggered = false;
    let lastCellKey = '';
    let pointerLocked = false;
    let lastClickAt = 0;

    // Orbit camera state
    const orbit = {
      target: new THREE.Vector3(0, 0, 0),
      curTarget: new THREE.Vector3(0, 0, 0),
      theta: 0.42,
      curTheta: 0.42,
      phi: 0.72,
      curPhi: 0.72,
      radius: 34,
      curRadius: 34,
      minRadius: 4,
      maxRadius: 150,
    };

    // FPV free-look & WASD state
    const fpv = {
      yawOffset: 0,
      pitchOffset: 0,
      pos: new THREE.Vector3(0, 0.72, 0),
      yaw: 0,
      freeActive: false,
    };
    const keysDown = new Set();
    let pointerState = null;

    function disposeGroup(group) {
      if (!group) return;
      group.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m && m.dispose && m.dispose());
          else if (typeof obj.material.dispose === 'function') obj.material.dispose();
        }
      });
    }

    function clearWorld() {
      while (worldGroup.children.length) {
        const child = worldGroup.children[0];
        disposeGroup(child);
        worldGroup.remove(child);
      }
      visitedGroup = null;
      animatedMarkers = [];
      orbItems = [];
      burstEffects = [];
      ambientPoints = null;
      explorerMesh = null;
      selectionRing = null;
      visitedSet = new Set();
    }

    function spawnBurst(x, y, z, colorHex, count) {
      const n = count || 16;
      const positions = new Float32Array(n * 3);
      const velocities = [];
      for (let i = 0; i < n; i += 1) {
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
        const spd = 1.6 + Math.random() * 2.4;
        velocities.push({
          vx: Math.cos(ang) * spd,
          vy: 1.4 + Math.random() * 2.6,
          vz: Math.sin(ang) * spd,
        });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ color: colorHex, size: 0.24, transparent: true, opacity: 1 });
      const pts = new THREE.Points(geo, mat);
      worldGroup.add(pts);
      burstEffects.push({ pts, geo, mat, velocities, age: 0, life: 0.72 });
    }

    function addInstancedTiles(cells, geom, mat, yPos, scaleY) {
      if (!cells.length || !currentScene) return null;
      const mesh = new THREE.InstancedMesh(geom, mat, cells.length);
      const dummy = new THREE.Object3D();
      const { rows, cols, geometry } = currentScene;
      for (let i = 0; i < cells.length; i += 1) {
        const w = cellToWorld(cells[i].r, cells[i].c, rows, cols, geometry);
        dummy.position.set(w.x, yPos, w.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, scaleY || 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
    }

    function createBeacon(r, c, colorHex, kind) {
      const { rows, cols, geometry } = currentScene;
      const w = cellToWorld(r, c, rows, cols, geometry);
      const group = new THREE.Group();
      group.position.set(w.x, 0, w.z);

      const ringGeo = new THREE.RingGeometry(0.28, 0.46, 28);
      const ringMat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.082;
      group.add(ring);

      const crystalGeo = kind === 'meet'
        ? new THREE.OctahedronGeometry(0.28, 0)
        : (kind === 'checkpoint' ? new THREE.OctahedronGeometry(0.22, 0) : new THREE.OctahedronGeometry(0.32, 0));
      const crystalMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.3,
      });
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.y = kind === 'checkpoint' ? 0.88 : 1.05;
      group.add(crystal);

      const beamGeo = new THREE.CylinderGeometry(0.05, 0.14, kind === 'checkpoint' ? 0.78 : 1.25, 10);
      const beamMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.32 });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = kind === 'checkpoint' ? 0.4 : 0.62;
      group.add(beam);

      worldGroup.add(group);
      animatedMarkers.push({ mesh: crystal, baseY: crystal.position.y, speed: kind === 'meet' ? 2.6 : 1.8, phase: r * 0.5 + c * 0.3 });
    }

    function createAmbientParticles(spanW, spanH) {
      const count = 320;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = [
        new THREE.Color(0x22d3ee),
        new THREE.Color(0x818cf8),
        new THREE.Color(0xfacc15),
        new THREE.Color(0x34d399),
      ];
      for (let i = 0; i < count; i += 1) {
        positions[i * 3] = (Math.random() - 0.5) * (spanW * 1.45);
        positions[i * 3 + 1] = 0.8 + Math.random() * 8.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * (spanH * 1.45);
        const col = palette[i % palette.length];
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.65 });
      ambientPoints = new THREE.Points(geo, mat);
      worldGroup.add(ambientPoints);
    }

    function notifyCellStep(wx, wz) {
      if (!currentScene) return;
      const cell = worldToCell(wx, wz, currentScene.rows, currentScene.cols, currentScene.geometry);
      if (!cell) return;
      const k = `${cell.r},${cell.c}`;
      if (k !== lastCellKey) {
        lastCellKey = k;
        const terrainVal = currentScene.grid[cell.r][cell.c];
        if (cb.onCellStep) cb.onCellStep(terrainVal, progress, cell);
        if (currentScene.goal && cell.r === currentScene.goal.r && cell.c === currentScene.goal.c && !goalTriggered) {
          triggerGoalReached();
        }
      }
    }

    function checkOrbCollection(wx, wz) {
      if (!orbItems.length) return;
      for (let i = 0; i < orbItems.length; i += 1) {
        const orb = orbItems[i];
        if (orb.collected) continue;
        const d = Math.hypot(wx - orb.x, wz - orb.z);
        if (d < 0.72) {
          orb.collected = true;
          orb.mesh.visible = false;
          collectedOrbs += 1;
          spawnBurst(orb.x, orb.y, orb.z, 0xfacc15, 16);
          if (cb.onOrbCollect) cb.onOrbCollect(collectedOrbs, orbItems.length);
        }
      }
    }

    function triggerGoalReached() {
      if (goalTriggered) return;
      goalTriggered = true;
      if (currentScene && currentScene.goal) {
        const g = cellToWorld(currentScene.goal.r, currentScene.goal.c, currentScene.rows, currentScene.cols, currentScene.geometry);
        spawnBurst(g.x, 1.0, g.z, 0xfacc15, 28);
        spawnBurst(g.x, 1.2, g.z, 0xfb7185, 20);
      }
      if (cb.onGoalReached) cb.onGoalReached({ collectedOrbs, totalOrbs: orbItems.length });
    }

    function resetCamera() {
      if (!currentScene) return;
      const { rows, cols, geometry } = currentScene;
      const spanW = geometry === 'hex' ? cols * HEX_W : cols;
      const spanH = geometry === 'hex' ? rows * HEX_R * 1.5 : rows;
      const maxSpan = Math.max(spanW, spanH, 10);
      orbit.target.set(0, 0, 0);
      orbit.theta = 0.36;
      orbit.phi = 0.68;
      orbit.radius = maxSpan * 1.06;
      orbit.minRadius = 4;
      orbit.maxRadius = maxSpan * 3.0;
      scene.fog.density = Math.max(0.0022, Math.min(0.015, 0.38 / Math.max(18, maxSpan)));
      fpv.yawOffset = 0;
      fpv.pitchOffset = 0;
      fpv.freeActive = false;
      syncFpvFromProgress();
    }

    function syncFpvFromProgress() {
      if (pathWaypoints.length > 0) {
        const pose = samplePathPose(pathWaypoints, progress);
        fpv.pos.set(pose.x, 0.72, pose.z);
        fpv.yaw = Math.atan2(-pose.dx, -pose.dz);
        if (explorerMesh) {
          explorerMesh.position.set(pose.x, 0.42, pose.z);
        }
        explorerLight.position.set(pose.x, 1.35, pose.z);
      } else if (currentScene && currentScene.start) {
        const w = cellToWorld(currentScene.start.r, currentScene.start.c, currentScene.rows, currentScene.cols, currentScene.geometry);
        fpv.pos.set(w.x, 0.72, w.z);
        fpv.yaw = 0;
        explorerLight.position.set(w.x, 1.35, w.z);
      }
    }

    function drawMinimap() {
      if (!minimapCtx || !minimapCanvas || !currentScene) return;
      const w = minimapCanvas.width;
      const h = minimapCanvas.height;
      minimapCtx.fillStyle = 'rgba(5, 8, 18, 0.96)';
      minimapCtx.fillRect(0, 0, w, h);

      const { rows, cols, grid, trace, start, goal } = currentScene;
      const pad = 5;
      const cellW = (w - pad * 2) / cols;
      const cellH = (h - pad * 2) / rows;
      const cell = Math.min(cellW, cellH);
      const ox = (w - cell * cols) * 0.5;
      const oy = (h - cell * rows) * 0.5;

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const v = grid[r][c];
          if (v === 0) continue;
          if (v === 1) minimapCtx.fillStyle = '#334155';
          else if (v === 2) minimapCtx.fillStyle = 'rgba(217,119,6,0.75)';
          else if (v === 3) minimapCtx.fillStyle = 'rgba(250,204,21,0.55)';
          else if (v === 4) minimapCtx.fillStyle = 'rgba(5,150,105,0.8)';
          minimapCtx.fillRect(ox + c * cell, oy + r * cell, Math.max(1, cell), Math.max(1, cell));
        }
      }

      if (trace && trace.found && Array.isArray(trace.path) && trace.path.length > 1) {
        minimapCtx.strokeStyle = '#facc15';
        minimapCtx.lineWidth = 1.6;
        minimapCtx.beginPath();
        for (let i = 0; i < trace.path.length; i += 1) {
          const px = ox + (trace.path[i].c + 0.5) * cell;
          const py = oy + (trace.path[i].r + 0.5) * cell;
          if (i === 0) minimapCtx.moveTo(px, py);
          else minimapCtx.lineTo(px, py);
        }
        minimapCtx.stroke();
      }

      // Remaining orbs
      orbItems.forEach((orb) => {
        if (orb.collected) return;
        const cPt = worldToCell(orb.x, orb.z, rows, cols, currentScene.geometry);
        if (!cPt) return;
        minimapCtx.fillStyle = '#fde047';
        minimapCtx.beginPath();
        minimapCtx.arc(ox + (cPt.c + 0.5) * cell, oy + (cPt.r + 0.5) * cell, 2.0, 0, Math.PI * 2);
        minimapCtx.fill();
      });

      // Start & Goal dots
      minimapCtx.fillStyle = '#34d399';
      minimapCtx.beginPath();
      minimapCtx.arc(ox + (start.c + 0.5) * cell, oy + (start.r + 0.5) * cell, 2.7, 0, Math.PI * 2);
      minimapCtx.fill();

      minimapCtx.fillStyle = '#fb7185';
      minimapCtx.beginPath();
      minimapCtx.arc(ox + (goal.c + 0.5) * cell, oy + (goal.r + 0.5) * cell, 2.7, 0, Math.PI * 2);
      minimapCtx.fill();

      // Explorer direction triangle
      const curCell = worldToCell(fpv.pos.x, fpv.pos.z, rows, cols, currentScene.geometry);
      if (curCell) {
        const px = ox + (curCell.c + 0.5) * cell;
        const py = oy + (curCell.r + 0.5) * cell;
        const yawTotal = fpv.yaw + fpv.yawOffset;
        const fx = -Math.sin(yawTotal);
        const fz = -Math.cos(yawTotal);
        minimapCtx.save();
        minimapCtx.translate(px, py);
        minimapCtx.rotate(Math.atan2(fz, fx));
        minimapCtx.fillStyle = '#ffffff';
        minimapCtx.beginPath();
        minimapCtx.moveTo(4.6, 0);
        minimapCtx.lineTo(-3, -2.6);
        minimapCtx.lineTo(-3, 2.6);
        minimapCtx.closePath();
        minimapCtx.fill();
        minimapCtx.restore();
      }
    }

    function loadScene(sceneData) {
      if (!sceneData || !Array.isArray(sceneData.grid) || !sceneData.grid.length) return;
      clearWorld();
      currentScene = sceneData;
      const { rows, cols, geometry, grid, trace, meta, start, goal, checkpoints } = sceneData;
      const isHex = geometry === 'hex';

      const spanW = (isHex ? cols * HEX_W + HEX_W : cols) + 1.4;
      const spanH = (isHex ? rows * HEX_R * 1.5 + HEX_R : rows) + 1.4;
      const floorGeo = new THREE.BoxGeometry(spanW, 0.3, spanH);
      const floorMat = new THREE.MeshStandardMaterial({ color: 0x070d1c, roughness: 0.9, metalness: 0.1 });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = -0.15;
      worldGroup.add(floor);

      const gridHelper = new THREE.GridHelper(Math.max(spanW, spanH), Math.max(8, Math.min(48, Math.max(rows, cols))), 0x1e293b, 0x0f172a);
      gridHelper.position.y = 0.008;
      worldGroup.add(gridHelper);

      createAmbientParticles(spanW, spanH);

      const wallCells = [];
      const mudCells = [];
      const sandCells = [];
      const swampCells = [];
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const v = grid[r][c];
          if (v === 1) wallCells.push({ r, c });
          else if (v === 2) mudCells.push({ r, c });
          else if (v === 3) sandCells.push({ r, c });
          else if (v === 4) swampCells.push({ r, c });
        }
      }

      const wallGeo = isHex
        ? new THREE.CylinderGeometry(HEX_R * 0.94, HEX_R * 0.94, 1.32, 6)
        : new THREE.BoxGeometry(0.95, 1.32, 0.95);
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.28 });
      const wallMesh = addInstancedTiles(wallCells, wallGeo, wallMat, 0.66, 1);
      if (wallMesh) worldGroup.add(wallMesh);

      const capGeo = isHex
        ? new THREE.CylinderGeometry(HEX_R * 0.96, HEX_R * 0.96, 0.07, 6)
        : new THREE.BoxGeometry(0.96, 0.07, 0.96);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x0e7490,
        emissiveIntensity: 0.24,
        roughness: 0.45,
        metalness: 0.5,
      });
      const capMesh = addInstancedTiles(wallCells, capGeo, capMat, 1.355, 1);
      if (capMesh) worldGroup.add(capMesh);

      const tileGeo = isHex
        ? new THREE.CylinderGeometry(HEX_R * 0.92, HEX_R * 0.92, 0.06, 6)
        : new THREE.BoxGeometry(0.94, 0.06, 0.94);

      if (sandCells.length) {
        const sandMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, emissive: 0x713f12, emissiveIntensity: 0.25, roughness: 0.85 });
        worldGroup.add(addInstancedTiles(sandCells, tileGeo, sandMat, 0.03, 1));
      }
      if (mudCells.length) {
        const mudMat = new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0x78350f, emissiveIntensity: 0.3, roughness: 0.9 });
        worldGroup.add(addInstancedTiles(mudCells, tileGeo, mudMat, 0.03, 1));
      }
      if (swampCells.length) {
        const swampMat = new THREE.MeshStandardMaterial({ color: 0x047857, emissive: 0x064e3b, emissiveIntensity: 0.35, roughness: 0.82 });
        worldGroup.add(addInstancedTiles(swampCells, tileGeo, swampMat, 0.03, 1));
      }

      // Visited wave layer
      visitedGroup = new THREE.Group();
      visitedGroup.visible = showVisited;
      visitedSet = new Set();
      if (trace && Array.isArray(trace.events)) {
        const fwdCells = [];
        const revCells = [];
        const seenF = new Set();
        const seenB = new Set();
        for (let i = 0; i < trace.events.length; i += 1) {
          const ev = trace.events[i];
          if (ev.type !== 'visit') continue;
          const k = ev.r * cols + ev.c;
          visitedSet.add(k);
          if (ev.side === 'b') {
            if (!seenB.has(k)) { seenB.add(k); revCells.push({ r: ev.r, c: ev.c }); }
          } else {
            if (!seenF.has(k)) { seenF.add(k); fwdCells.push({ r: ev.r, c: ev.c }); }
          }
        }
        const visGeo = isHex
          ? new THREE.CylinderGeometry(HEX_R * 0.78, HEX_R * 0.78, 0.035, 6)
          : new THREE.BoxGeometry(0.8, 0.035, 0.8);
        if (fwdCells.length) {
          const colHex = (meta && meta.color) ? new THREE.Color(meta.color) : new THREE.Color(0x22d3ee);
          const fwdMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.38 });
          visitedGroup.add(addInstancedTiles(fwdCells, visGeo, fwdMat, 0.072, 1));
        }
        if (revCells.length) {
          const revMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.38 });
          visitedGroup.add(addInstancedTiles(revCells, visGeo, revMat, 0.075, 1));
        }
      }
      worldGroup.add(visitedGroup);

      // Selection ring for Orbital raycasting
      const selGeo = new THREE.RingGeometry(0.42, 0.56, 24);
      const selMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
      selectionRing = new THREE.Mesh(selGeo, selMat);
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.14;
      selectionRing.visible = false;
      worldGroup.add(selectionRing);

      createBeacon(start.r, start.c, 0x34d399, 'start');
      createBeacon(goal.r, goal.c, 0xfb7185, 'goal');
      if (Array.isArray(checkpoints)) {
        checkpoints.forEach((cp) => createBeacon(cp.r, cp.c, 0x38bdf8, 'checkpoint'));
      }
      if (trace && Array.isArray(trace.meetingPoints)) {
        trace.meetingPoints.forEach((mp) => createBeacon(mp.r, mp.c, 0xe0f2fe, 'meet'));
      }

      // Optimal path tube + directional chevrons + collectible orbs
      if (trace && trace.found && Array.isArray(trace.path) && trace.path.length >= 2) {
        pathWaypoints = buildPathWaypoints(trace.path, rows, cols, geometry, 0.24);
        const curvePts = pathWaypoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.14);
        const tubularSegs = Math.min(800, Math.max(24, pathWaypoints.length * 4));
        const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.13, 10, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xfacc15,
          emissiveIntensity: 0.92,
          roughness: 0.2,
          metalness: 0.15,
        });
        worldGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        // Collectible energy orbs
        const orbDefs = generatePathOrbs(pathWaypoints);
        const orbGeo = new THREE.OctahedronGeometry(0.19, 1);
        orbDefs.forEach((def) => {
          const orbMat = new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0x38bdf8,
            emissiveIntensity: 1.05,
            roughness: 0.15,
            metalness: 0.4,
          });
          const mesh = new THREE.Mesh(orbGeo, orbMat);
          mesh.position.set(def.x, def.y, def.z);
          worldGroup.add(mesh);
          orbItems.push({ ...def, mesh, baseY: def.y });
        });

        // Directional guide chevrons along the corridor
        const arrowGeo = new THREE.ConeGeometry(0.12, 0.28, 4);
        const arrowMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.72 });
        const arrowStep = Math.max(2, Math.floor(pathWaypoints.length / 18));
        for (let i = 1; i < pathWaypoints.length - 1; i += arrowStep) {
          const a = pathWaypoints[i];
          const b = pathWaypoints[i + 1];
          const arrow = new THREE.Mesh(arrowGeo, arrowMat);
          arrow.position.set(a.x, 0.36, a.z);
          arrow.rotation.x = Math.PI / 2;
          const dirAngle = Math.atan2(b.x - a.x, b.z - a.z);
          arrow.rotation.z = -dirAngle;
          worldGroup.add(arrow);
        }

        const expGeo = new THREE.SphereGeometry(0.24, 18, 18);
        const expMat = new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xfacc15,
          emissiveIntensity: 1.2,
          roughness: 0.15,
        });
        explorerMesh = new THREE.Mesh(expGeo, expMat);
        worldGroup.add(explorerMesh);
      } else {
        pathWaypoints = [];
      }

      progress = 0;
      playing = false;
      collectedOrbs = 0;
      goalTriggered = false;
      lastCellKey = '';
      resetCamera();
      orbit.curTarget.copy(orbit.target);
      orbit.curTheta = orbit.theta;
      orbit.curPhi = orbit.phi;
      orbit.curRadius = orbit.radius;
      if (cb.onOrbCollect) cb.onOrbCollect(0, orbItems.length);
      if (cb.onProgress) cb.onProgress(progress, pathWaypoints.length);
      if (cb.onPlayState) cb.onPlayState(playing);
      renderOnce();
    }

    function resetOrbsAndReplay() {
      collectedOrbs = 0;
      goalTriggered = false;
      lastCellKey = '';
      orbItems.forEach((orb) => {
        orb.collected = false;
        orb.mesh.visible = true;
      });
      progress = 0;
      fpv.freeActive = false;
      fpv.yawOffset = 0;
      fpv.pitchOffset = 0;
      syncFpvFromProgress();
      if (cb.onOrbCollect) cb.onOrbCollect(0, orbItems.length);
      if (cb.onProgress) cb.onProgress(0, pathWaypoints.length);
      renderOnce();
    }

    function setCameraMode(mode) {
      cameraMode = mode === 'fpv' ? 'fpv' : 'orbit';
      fpv.yawOffset = 0;
      fpv.pitchOffset = 0;
      if (cameraMode === 'orbit' && pointerLocked) {
        exitPointerLock();
      }
      if (cameraMode === 'fpv') {
        fpv.freeActive = false;
        syncFpvFromProgress();
      }
      renderOnce();
    }

    function setPlaying(val) {
      playing = Boolean(val);
      if (playing && progress >= 1 && pathWaypoints.length > 1) {
        resetOrbsAndReplay();
      }
      if (playing) fpv.freeActive = false;
      if (cb.onPlayState) cb.onPlayState(playing);
    }

    function setProgress(t) {
      progress = Math.max(0, Math.min(1, Number(t) || 0));
      if (progress < 0.98) goalTriggered = false;
      fpv.freeActive = false;
      syncFpvFromProgress();
      checkOrbCollection(fpv.pos.x, fpv.pos.z);
      if (cb.onProgress) cb.onProgress(progress, pathWaypoints.length);
      renderOnce();
    }

    function setSpeed(mult) {
      const m = Number(mult);
      if (Number.isFinite(m) && m > 0) speedMult = m;
    }

    function setShowVisited(val) {
      showVisited = Boolean(val);
      if (visitedGroup) visitedGroup.visible = showVisited;
      renderOnce();
    }

    function requestPointerLock() {
      if (cameraMode !== 'fpv') return;
      if (canvasEl && typeof canvasEl.requestPointerLock === 'function') {
        try {
          const p = canvasEl.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
    }

    function exitPointerLock() {
      if (document.pointerLockElement === canvasEl && typeof document.exitPointerLock === 'function') {
        try {
          document.exitPointerLock();
        } catch (_) {}
      }
    }

    function isPointerLocked() {
      return pointerLocked;
    }

    function resize() {
      const rect = canvasEl.parentElement ? canvasEl.parentElement.getBoundingClientRect() : canvasEl.getBoundingClientRect();
      const w = Math.max(200, Math.round(rect.width));
      const h = Math.max(160, Math.round(rect.height));
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderOnce();
    }

    function updateCameraAndWorld(dt) {
      clockTime += dt;

      if (ambientPoints) {
        ambientPoints.rotation.y += dt * 0.015;
      }

      for (let i = 0; i < animatedMarkers.length; i += 1) {
        const am = animatedMarkers[i];
        am.mesh.rotation.y += dt * am.speed;
        am.mesh.position.y = am.baseY + Math.sin(clockTime * 2.4 + am.phase) * 0.1;
      }

      for (let i = 0; i < orbItems.length; i += 1) {
        const orb = orbItems[i];
        if (orb.collected) continue;
        orb.mesh.rotation.y += dt * 2.4;
        orb.mesh.position.y = orb.baseY + Math.sin(clockTime * 3.1 + orb.idx * 0.8) * 0.09;
      }

      // Update spark burst particles
      for (let i = burstEffects.length - 1; i >= 0; i -= 1) {
        const b = burstEffects[i];
        b.age += dt;
        if (b.age >= b.life) {
          worldGroup.remove(b.pts);
          b.geo.dispose();
          b.mat.dispose();
          burstEffects.splice(i, 1);
          continue;
        }
        const arr = b.geo.attributes.position.array;
        for (let k = 0; k < b.velocities.length; k += 1) {
          const vel = b.velocities[k];
          arr[k * 3] += vel.vx * dt;
          arr[k * 3 + 1] += vel.vy * dt;
          arr[k * 3 + 2] += vel.vz * dt;
          vel.vy -= 5.2 * dt;
        }
        b.geo.attributes.position.needsUpdate = true;
        b.mat.opacity = Math.max(0, 1 - b.age / b.life);
      }

      // Auto-play traversal
      if (playing && pathWaypoints.length > 1) {
        const durationSec = Math.max(3.5, Math.min(22, pathWaypoints.length * 0.24));
        progress += (dt * speedMult) / durationSec;
        if (progress >= 1) {
          progress = 1;
          playing = false;
          if (cb.onPlayState) cb.onPlayState(false);
          syncFpvFromProgress();
          checkOrbCollection(fpv.pos.x, fpv.pos.z);
          notifyCellStep(fpv.pos.x, fpv.pos.z);
          triggerGoalReached();
        } else {
          syncFpvFromProgress();
          checkOrbCollection(fpv.pos.x, fpv.pos.z);
          notifyCellStep(fpv.pos.x, fpv.pos.z);
        }
        if (cb.onProgress) cb.onProgress(progress, pathWaypoints.length);
      }

      // Manual WASD + Shift sprint in FPV
      if (cameraMode === 'fpv' && currentScene && keysDown.size > 0) {
        const hasMove = keysDown.has('w') || keysDown.has('s') || keysDown.has('a') || keysDown.has('d')
          || keysDown.has('arrowup') || keysDown.has('arrowdown') || keysDown.has('arrowleft') || keysDown.has('arrowright');
        if (hasMove) {
          if (playing) {
            playing = false;
            if (cb.onPlayState) cb.onPlayState(false);
          }
          const sprint = keysDown.has('shift') ? 1.7 : 1.0;
          const moveSpd = 5.4 * sprint * Math.min(2.5, Math.max(0.5, speedMult)) * dt;
          const yawTotal = fpv.yaw + fpv.yawOffset;
          const fwdX = -Math.sin(yawTotal);
          const fwdZ = -Math.cos(yawTotal);
          const rightX = Math.cos(yawTotal);
          const rightZ = -Math.sin(yawTotal);
          let mx = 0;
          let mz = 0;
          if (keysDown.has('w') || keysDown.has('arrowup')) { mx += fwdX; mz += fwdZ; }
          if (keysDown.has('s') || keysDown.has('arrowdown')) { mx -= fwdX; mz -= fwdZ; }
          if (keysDown.has('d') || keysDown.has('arrowright')) { mx += rightX; mz += rightZ; }
          if (keysDown.has('a') || keysDown.has('arrowleft')) { mx -= rightX; mz -= rightZ; }
          const len = Math.hypot(mx, mz);
          if (len > 0) {
            fpv.freeActive = true;
            const nx = fpv.pos.x + (mx / len) * moveSpd;
            const nz = fpv.pos.z + (mz / len) * moveSpd;
            let bumped = false;
            if (!hasWallCollision(nx, fpv.pos.z, currentScene.grid, currentScene.geometry)) fpv.pos.x = nx;
            else bumped = true;
            if (!hasWallCollision(fpv.pos.x, nz, currentScene.grid, currentScene.geometry)) fpv.pos.z = nz;
            else bumped = true;
            if (bumped && cb.onWallBump) cb.onWallBump();
            explorerLight.position.set(fpv.pos.x, 1.35, fpv.pos.z);
            checkOrbCollection(fpv.pos.x, fpv.pos.z);
            notifyCellStep(fpv.pos.x, fpv.pos.z);
          }
        }
      }

      if (cameraMode === 'orbit') {
        const damp = Math.min(1, dt * 10);
        orbit.curTheta += (orbit.theta - orbit.curTheta) * damp;
        orbit.curPhi += (orbit.phi - orbit.curPhi) * damp;
        orbit.curRadius += (orbit.radius - orbit.curRadius) * damp;
        orbit.curTarget.lerp(orbit.target, damp);
        const sinPhi = Math.sin(orbit.curPhi);
        camera.position.set(
          orbit.curTarget.x + orbit.curRadius * sinPhi * Math.sin(orbit.curTheta),
          orbit.curTarget.y + orbit.curRadius * Math.cos(orbit.curPhi),
          orbit.curTarget.z + orbit.curRadius * sinPhi * Math.cos(orbit.curTheta)
        );
        camera.lookAt(orbit.curTarget);
      } else {
        const bob = (playing || fpv.freeActive && keysDown.size > 0) ? Math.sin(clockTime * 8.5) * 0.032 : 0;
        const yawTotal = fpv.yaw + fpv.yawOffset;
        const pitch = Math.max(-0.62, Math.min(0.62, -0.05 + fpv.pitchOffset));
        camera.position.set(fpv.pos.x, fpv.pos.y + bob, fpv.pos.z);
        const lookDist = 3.6;
        camera.lookAt(
          fpv.pos.x - Math.sin(yawTotal) * Math.cos(pitch) * lookDist,
          fpv.pos.y + bob + Math.sin(pitch) * lookDist,
          fpv.pos.z - Math.cos(yawTotal) * Math.cos(pitch) * lookDist
        );
      }

      drawMinimap();
    }

    function renderOnce() {
      updateCameraAndWorld(0);
      renderer.render(scene, camera);
    }

    function loop(ts) {
      if (rafId == null) return;
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      updateCameraAndWorld(dt);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    }

    function startLoop() {
      if (rafId != null) return;
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }

    function stopLoop() {
      if (rafId != null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      keysDown.clear();
    }

    function capturePngDataUrl() {
      renderOnce();
      return canvasEl.toDataURL('image/png');
    }

    function raycastCell(clientX, clientY) {
      if (!currentScene) return null;
      const rect = canvasEl.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return null;
      const cell = worldToCell(hitPoint.x, hitPoint.z, currentScene.rows, currentScene.cols, currentScene.geometry);
      if (!cell) return null;
      const w = cellToWorld(cell.r, cell.c, currentScene.rows, currentScene.cols, currentScene.geometry);
      return { r: cell.r, c: cell.c, wx: w.x, wz: w.z };
    }

    const onPointerDown = (e) => {
      pointerState = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        moved: 0,
        pan: e.button === 2 || e.shiftKey,
      };
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
    };

    const onPointerMove = (e) => {
      if (pointerLocked && cameraMode === 'fpv') {
        fpv.yawOffset -= (e.movementX || 0) * 0.0028;
        fpv.pitchOffset = Math.max(-0.58, Math.min(0.58, fpv.pitchOffset - (e.movementY || 0) * 0.0024));
        return;
      }
      if (!pointerState || pointerState.id !== e.pointerId) return;
      const dx = e.clientX - pointerState.x;
      const dy = e.clientY - pointerState.y;
      pointerState.moved += Math.hypot(dx, dy);
      pointerState.x = e.clientX;
      pointerState.y = e.clientY;
      if (cameraMode === 'orbit') {
        if (pointerState.pan) {
          const panScale = orbit.curRadius * 0.0014;
          const right = new THREE.Vector3(Math.cos(orbit.curTheta), 0, -Math.sin(orbit.curTheta));
          const fwd = new THREE.Vector3(-Math.sin(orbit.curTheta), 0, -Math.cos(orbit.curTheta));
          orbit.target.addScaledVector(right, -dx * panScale);
          orbit.target.addScaledVector(fwd, dy * panScale);
        } else {
          orbit.theta -= dx * 0.007;
          orbit.phi = clampOrbitAngles(orbit.phi - dy * 0.007);
        }
      } else {
        fpv.yawOffset -= dx * 0.006;
        fpv.pitchOffset = Math.max(-0.58, Math.min(0.58, fpv.pitchOffset - dy * 0.005));
      }
    };

    const onPointerUp = (e) => {
      if (pointerState && pointerState.id === e.pointerId && pointerState.moved < 5) {
        if (cameraMode === 'fpv' && !pointerLocked) {
          requestPointerLock();
        } else if (cameraMode === 'orbit' && currentScene) {
          const hit = raycastCell(e.clientX, e.clientY);
          if (hit) {
            const now = performance.now();
            const isDouble = now - lastClickAt < 320;
            lastClickAt = now;
            if (selectionRing) {
              selectionRing.position.set(hit.wx, 0.14, hit.wz);
              selectionRing.visible = true;
            }
            if (isDouble) {
              orbit.target.set(hit.wx, 0, hit.wz);
              orbit.radius = Math.max(orbit.minRadius + 2, orbit.radius * 0.65);
            }
            if (cb.onCellPick) {
              const k = hit.r * currentScene.cols + hit.c;
              cb.onCellPick({ r: hit.r, c: hit.c, cellVal: currentScene.grid[hit.r][hit.c], visited: visitedSet.has(k) });
            }
          }
        }
      }
      pointerState = null;
    };

    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === canvasEl;
      if (cb.onPointerLockChange) cb.onPointerLockChange(pointerLocked);
    };

    const onWheel = (e) => {
      if (cameraMode !== 'orbit') return;
      e.preventDefault();
      orbit.radius = Math.max(orbit.minRadius, Math.min(orbit.maxRadius, orbit.radius * (1 + e.deltaY * 0.0012)));
    };
    const onContextMenu = (e) => e.preventDefault();
    const onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k === 'shift' || k.startsWith('arrow')) {
        keysDown.add(k);
      }
    };
    const onKeyUp = (e) => {
      keysDown.delete(e.key.toLowerCase());
    };

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerUp);
    canvasEl.addEventListener('wheel', onWheel, { passive: false });
    canvasEl.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function dispose() {
      exitPointerLock();
      stopLoop();
      clearWorld();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointercancel', onPointerUp);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.dispose();
    }

    return {
      loadScene,
      setCameraMode,
      setPlaying,
      setProgress,
      setSpeed,
      setShowVisited,
      resetCamera,
      resetOrbsAndReplay,
      requestPointerLock,
      exitPointerLock,
      isPointerLocked,
      resize,
      capturePngDataUrl,
      startLoop,
      stopLoop,
      dispose,
    };
  }

  return {
    isSupported,
    createController,
    cellToWorld,
    buildPathWaypoints,
    generatePathOrbs,
    samplePathPose,
    clampOrbitAngles,
    hasWallCollision,
  };
})();
