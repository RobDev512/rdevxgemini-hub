/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v2.0 · VISOR 3D (window.PATH_VIEWER3D)
 * - Motor Three.js r128 con InstancedMesh (60 FPS incluso en 111×67)
 * - Geometrías: Cuadrada (cubos) y Hexagonal odd-r (prismas hexagonales)
 * - Cámaras: Orbital suave (rotar/zoom/pan) y Primera Persona (recorrido FPV + WASD)
 * - Muros con tapa iluminada, terrenos (Arena/Lodo/Pantano), onda visitada y ruta neón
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
    scene.fog = new THREE.FogExp2(0x050812, 0.012);

    const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 320);

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xa5f3fc, 0x0f172a, 0.92);
    scene.add(hemi);

    const dirMain = new THREE.DirectionalLight(0xe0f2fe, 1.05);
    dirMain.position.set(18, 36, 20);
    scene.add(dirMain);

    const dirRim = new THREE.DirectionalLight(0x818cf8, 0.55);
    dirRim.position.set(-22, 18, -16);
    scene.add(dirRim);

    const explorerLight = new THREE.PointLight(0xfacc15, 2.2, 11);
    explorerLight.position.set(0, 1.4, 0);
    scene.add(explorerLight);

    // Dynamic world root cleared on loadScene
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let visitedGroup = null;
    let animatedMarkers = [];
    let explorerMesh = null;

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
      minRadius: 5,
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

    // Pointer interaction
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
      explorerMesh = null;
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

      const ringGeo = new THREE.RingGeometry(0.28, 0.44, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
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
      scene.fog.density = Math.max(0.0025, Math.min(0.018, 0.42 / Math.max(18, maxSpan)));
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
        explorerLight.position.set(pose.x, 1.25, pose.z);
      } else if (currentScene && currentScene.start) {
        const w = cellToWorld(currentScene.start.r, currentScene.start.c, currentScene.rows, currentScene.cols, currentScene.geometry);
        fpv.pos.set(w.x, 0.72, w.z);
        fpv.yaw = 0;
        explorerLight.position.set(w.x, 1.25, w.z);
      }
    }

    function loadScene(sceneData) {
      if (!sceneData || !Array.isArray(sceneData.grid) || !sceneData.grid.length) return;
      clearWorld();
      currentScene = sceneData;
      const { rows, cols, geometry, grid, trace, meta, start, goal, checkpoints } = sceneData;
      const isHex = geometry === 'hex';

      // Base floor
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

      // Bucket cells by type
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

      // Walls + glowing top caps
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
        emissiveIntensity: 0.22,
        roughness: 0.45,
        metalness: 0.5,
      });
      const capMesh = addInstancedTiles(wallCells, capGeo, capMat, 1.355, 1);
      if (capMesh) worldGroup.add(capMesh);

      // Terrain tiles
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
      if (trace && Array.isArray(trace.events)) {
        const fwdCells = [];
        const revCells = [];
        const seenF = new Set();
        const seenB = new Set();
        for (let i = 0; i < trace.events.length; i += 1) {
          const ev = trace.events[i];
          if (ev.type !== 'visit') continue;
          const k = ev.r * cols + ev.c;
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

      // Start, goal, checkpoints & meeting point beacons
      createBeacon(start.r, start.c, 0x34d399, 'start');
      createBeacon(goal.r, goal.c, 0xfb7185, 'goal');
      if (Array.isArray(checkpoints)) {
        checkpoints.forEach((cp) => createBeacon(cp.r, cp.c, 0x38bdf8, 'checkpoint'));
      }
      if (trace && Array.isArray(trace.meetingPoints)) {
        trace.meetingPoints.forEach((mp) => createBeacon(mp.r, mp.c, 0xe0f2fe, 'meet'));
      }

      // Optimal path golden neon tube
      if (trace && trace.found && Array.isArray(trace.path) && trace.path.length >= 2) {
        pathWaypoints = buildPathWaypoints(trace.path, rows, cols, geometry, 0.24);
        const curvePts = pathWaypoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.14);
        const tubularSegs = Math.min(800, Math.max(24, pathWaypoints.length * 4));
        const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.13, 10, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xfacc15,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.15,
        });
        worldGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        const orbGeo = new THREE.SphereGeometry(0.24, 18, 18);
        const orbMat = new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xfacc15,
          emissiveIntensity: 1.2,
          roughness: 0.15,
        });
        explorerMesh = new THREE.Mesh(orbGeo, orbMat);
        worldGroup.add(explorerMesh);
      } else {
        pathWaypoints = [];
      }

      progress = 0;
      playing = false;
      resetCamera();
      orbit.curTarget.copy(orbit.target);
      orbit.curTheta = orbit.theta;
      orbit.curPhi = orbit.phi;
      orbit.curRadius = orbit.radius;
      if (cb.onProgress) cb.onProgress(progress, pathWaypoints.length);
      if (cb.onPlayState) cb.onPlayState(playing);
      renderOnce();
    }

    function setCameraMode(mode) {
      cameraMode = mode === 'fpv' ? 'fpv' : 'orbit';
      fpv.yawOffset = 0;
      fpv.pitchOffset = 0;
      if (cameraMode === 'fpv') {
        fpv.freeActive = false;
        syncFpvFromProgress();
      }
      renderOnce();
    }

    function setPlaying(val) {
      playing = Boolean(val);
      if (playing && progress >= 1 && pathWaypoints.length > 1) {
        progress = 0;
      }
      if (playing) fpv.freeActive = false;
      if (cb.onPlayState) cb.onPlayState(playing);
    }

    function setProgress(t) {
      progress = Math.max(0, Math.min(1, Number(t) || 0));
      fpv.freeActive = false;
      syncFpvFromProgress();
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

      // Animate floating crystals
      for (let i = 0; i < animatedMarkers.length; i += 1) {
        const am = animatedMarkers[i];
        am.mesh.rotation.y += dt * am.speed;
        am.mesh.position.y = am.baseY + Math.sin(clockTime * 2.4 + am.phase) * 0.1;
      }

      // Advance path traversal when playing
      if (playing && pathWaypoints.length > 1) {
        const durationSec = Math.max(3.5, Math.min(22, pathWaypoints.length * 0.24));
        progress += (dt * speedMult) / durationSec;
        if (progress >= 1) {
          progress = 1;
          playing = false;
          if (cb.onPlayState) cb.onPlayState(false);
        }
        syncFpvFromProgress();
        if (cb.onProgress) cb.onProgress(progress, pathWaypoints.length);
      }

      // Optional WASD free walk in FPV when paused or no path
      if (cameraMode === 'fpv' && !playing && currentScene && keysDown.size > 0) {
        const moveSpd = 5.5 * dt;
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
          if (!hasWallCollision(nx, fpv.pos.z, currentScene.grid, currentScene.geometry)) fpv.pos.x = nx;
          if (!hasWallCollision(fpv.pos.x, nz, currentScene.grid, currentScene.geometry)) fpv.pos.z = nz;
          explorerLight.position.set(fpv.pos.x, 1.25, fpv.pos.z);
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
        const bob = playing ? Math.sin(clockTime * 8.5) * 0.03 : 0;
        const yawTotal = fpv.yaw + fpv.yawOffset;
        const pitch = Math.max(-0.65, Math.min(0.65, -0.06 + fpv.pitchOffset));
        camera.position.set(fpv.pos.x, fpv.pos.y + bob, fpv.pos.z);
        const lookDist = 3.5;
        camera.lookAt(
          fpv.pos.x - Math.sin(yawTotal) * Math.cos(pitch) * lookDist,
          fpv.pos.y + bob + Math.sin(pitch) * lookDist,
          fpv.pos.z - Math.cos(yawTotal) * Math.cos(pitch) * lookDist
        );
      }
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

    // Event handlers
    const onPointerDown = (e) => {
      pointerState = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        pan: e.button === 2 || e.shiftKey,
      };
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
    };

    const onPointerMove = (e) => {
      if (!pointerState || pointerState.id !== e.pointerId) return;
      const dx = e.clientX - pointerState.x;
      const dy = e.clientY - pointerState.y;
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
        fpv.pitchOffset = Math.max(-0.55, Math.min(0.55, fpv.pitchOffset - dy * 0.005));
      }
    };

    const onPointerUp = () => { pointerState = null; };
    const onWheel = (e) => {
      if (cameraMode !== 'orbit') return;
      e.preventDefault();
      orbit.radius = Math.max(orbit.minRadius, Math.min(orbit.maxRadius, orbit.radius * (1 + e.deltaY * 0.0012)));
    };
    const onContextMenu = (e) => e.preventDefault();
    const onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function dispose() {
      stopLoop();
      clearWorld();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointercancel', onPointerUp);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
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
    samplePathPose,
    clampOrbitAngles,
    hasWallCollision,
  };
})();
