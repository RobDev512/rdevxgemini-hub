/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v2.0 · VISOR 3D (window.PATH_VIEWER3D)
 * - Motor Three.js r128 con InstancedMesh y geometrías suaves HD
 * - 3 modos separados: Orbital, Recorrido (video) y Juego (1ª/3ª persona + salto)
 * - Colisiones deslizantes con push-out iterativo (sin atascos en muros/esquinas)
 * - Minimapa Radar local / Mapa completo HD con soporte hexagonal
 * - Pointer Lock (ESC libera) + auto-liberación en Meta + rueda para velocidad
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

  function hasWallCollision(wx, wz, grid, geometry, radius) {
    if (!Array.isArray(grid) || !grid.length || !Array.isArray(grid[0])) return true;
    const rows = grid.length;
    const cols = grid[0].length;
    const rad = typeof radius === 'number' && Number.isFinite(radius) ? Math.max(0, radius) : 0.28;

    if (geometry === 'hex') {
      const maxX = ((cols - 1) * HEX_W + HEX_W * 0.5) * 0.5 + HEX_R * 0.65 - rad;
      const maxZ = ((rows - 1) * HEX_R * 1.5) * 0.5 + HEX_R * 0.65 - rad;
      if (wx < -maxX || wx > maxX || wz < -maxZ || wz > maxZ) return true;

      const centerX = ((cols - 1) * HEX_W + HEX_W * 0.5) * 0.5;
      const centerZ = ((rows - 1) * HEX_R * 1.5) * 0.5;
      const approxR = Math.round((wz + centerZ) / (HEX_R * 1.5));
      const approxC = Math.round((wx + centerX) / HEX_W);
      const hitDist = HEX_R * 0.9 + rad * 0.72;
      const hitDistSq = hitDist * hitDist;

      for (let dr = -2; dr <= 2; dr += 1) {
        const r = approxR + dr;
        if (r < 0 || r >= rows) continue;
        for (let dc = -2; dc <= 2; dc += 1) {
          const c = approxC + dc;
          if (c < 0 || c >= cols) continue;
          if (grid[r][c] !== 1) continue;
          const wc = cellToWorld(r, c, rows, cols, 'hex');
          const dx = wx - wc.x;
          const dz = wz - wc.z;
          if (dx * dx + dz * dz < hitDistSq) return true;
        }
      }
      return false;
    }

    // Square grid: exact circle vs wall AABB test
    const halfW = cols * 0.5;
    const halfH = rows * 0.5;
    if (wx < -halfW + rad || wx > halfW - rad || wz < -halfH + rad || wz > halfH - rad) return true;

    const approxC = Math.round(wx + (cols - 1) * 0.5);
    const approxR = Math.round(wz + (rows - 1) * 0.5);
    const wallHalf = 0.48;
    const radSq = rad * rad;

    for (let dr = -1; dr <= 1; dr += 1) {
      const r = approxR + dr;
      if (r < 0 || r >= rows) continue;
      for (let dc = -1; dc <= 1; dc += 1) {
        const c = approxC + dc;
        if (c < 0 || c >= cols) continue;
        if (grid[r][c] !== 1) continue;
        const wc = cellToWorld(r, c, rows, cols, 'square');
        const clX = Math.max(wc.x - wallHalf, Math.min(wc.x + wallHalf, wx));
        const clZ = Math.max(wc.z - wallHalf, Math.min(wc.z + wallHalf, wz));
        const dx = wx - clX;
        const dz = wz - clZ;
        if (dx * dx + dz * dz < radSq) return true;
      }
    }
    return false;
  }

  function resolveWallCollisions(wx, wz, grid, geometry, radius) {
    let x = Number(wx) || 0;
    let z = Number(wz) || 0;
    if (!Array.isArray(grid) || !grid.length || !Array.isArray(grid[0])) {
      return { x, z, collided: false };
    }
    const rows = grid.length;
    const cols = grid[0].length;
    const isHex = geometry === 'hex';
    const defaultRad = isHex ? 0.19 : 0.23;
    const rad = typeof radius === 'number' && Number.isFinite(radius) ? Math.max(0.05, radius) : defaultRad;
    let collided = false;

    if (isHex) {
      const centerX = ((cols - 1) * HEX_W + HEX_W * 0.5) * 0.5;
      const centerZ = ((rows - 1) * HEX_R * 1.5) * 0.5;
      const maxX = centerX + HEX_R * 0.65 - rad;
      const maxZ = centerZ + HEX_R * 0.65 - rad;
      const hitDist = HEX_R * 0.86 + rad;
      const hitDistSq = hitDist * hitDist;

      for (let pass = 0; pass < 3; pass += 1) {
        if (x < -maxX) { x = -maxX; collided = true; }
        else if (x > maxX) { x = maxX; collided = true; }
        if (z < -maxZ) { z = -maxZ; collided = true; }
        else if (z > maxZ) { z = maxZ; collided = true; }

        const approxR = Math.round((z + centerZ) / (HEX_R * 1.5));
        const approxC = Math.round((x + centerX) / HEX_W);
        for (let dr = -2; dr <= 2; dr += 1) {
          const r = approxR + dr;
          if (r < 0 || r >= rows) continue;
          for (let dc = -2; dc <= 2; dc += 1) {
            const c = approxC + dc;
            if (c < 0 || c >= cols || grid[r][c] !== 1) continue;
            const wc = cellToWorld(r, c, rows, cols, 'hex');
            const dx = x - wc.x;
            const dz = z - wc.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < hitDistSq) {
              collided = true;
              if (dSq > 1e-10) {
                const d = Math.sqrt(dSq);
                const push = hitDist - d;
                x += (dx / d) * push;
                z += (dz / d) * push;
              } else {
                x += hitDist;
              }
            }
          }
        }
      }
      if (x < -maxX) { x = -maxX; collided = true; }
      else if (x > maxX) { x = maxX; collided = true; }
      if (z < -maxZ) { z = -maxZ; collided = true; }
      else if (z > maxZ) { z = maxZ; collided = true; }
      return { x, z, collided };
    }

    // Square grid: iterative circle-vs-AABB push-out for smooth wall sliding
    const maxX = cols * 0.5 - rad;
    const maxZ = rows * 0.5 - rad;
    const wallHalf = 0.48;
    const radSq = rad * rad;

    for (let pass = 0; pass < 3; pass += 1) {
      if (x < -maxX) { x = -maxX; collided = true; }
      else if (x > maxX) { x = maxX; collided = true; }
      if (z < -maxZ) { z = -maxZ; collided = true; }
      else if (z > maxZ) { z = maxZ; collided = true; }

      const approxC = Math.round(x + (cols - 1) * 0.5);
      const approxR = Math.round(z + (rows - 1) * 0.5);
      for (let dr = -1; dr <= 1; dr += 1) {
        const r = approxR + dr;
        if (r < 0 || r >= rows) continue;
        for (let dc = -1; dc <= 1; dc += 1) {
          const c = approxC + dc;
          if (c < 0 || c >= cols || grid[r][c] !== 1) continue;
          const wc = cellToWorld(r, c, rows, cols, 'square');
          const clX = Math.max(wc.x - wallHalf, Math.min(wc.x + wallHalf, x));
          const clZ = Math.max(wc.z - wallHalf, Math.min(wc.z + wallHalf, z));
          const dx = x - clX;
          const dz = z - clZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < radSq) {
            collided = true;
            if (dSq > 1e-10) {
              const d = Math.sqrt(dSq);
              const push = rad - d;
              x += (dx / d) * push;
              z += (dz / d) * push;
            } else {
              // Inside AABB: push out along minimum penetration axis
              const penLeft = x - (wc.x - wallHalf);
              const penRight = (wc.x + wallHalf) - x;
              const penTop = z - (wc.z - wallHalf);
              const penBottom = (wc.z + wallHalf) - z;
              const minPen = Math.min(penLeft, penRight, penTop, penBottom);
              if (minPen === penLeft) x = wc.x - wallHalf - rad;
              else if (minPen === penRight) x = wc.x + wallHalf + rad;
              else if (minPen === penTop) z = wc.z - wallHalf - rad;
              else z = wc.z + wallHalf + rad;
            }
          }
        }
      }
    }
    if (x < -maxX) { x = -maxX; collided = true; }
    else if (x > maxX) { x = maxX; collided = true; }
    if (z < -maxZ) { z = -maxZ; collided = true; }
    else if (z > maxZ) { z = maxZ; collided = true; }
    return { x, z, collided };
  }

  function clampPitchForMode(val, mode, perspective) {
    const v = Number(val) || 0;
    if (mode === 'game' && perspective === 'tpv') {
      return Math.max(-1.15, Math.min(0.96, v));
    }
    return Math.max(-1.15, Math.min(1.50, v));
  }

  function clampTouchStick(dx, dy, maxR) {
    const r = Math.max(1, Number(maxR) || 34);
    const x = Number(dx) || 0;
    const y = Number(dy) || 0;
    const dist = Math.hypot(x, y);
    if (dist <= 0.0001) return { x: 0, y: 0, nx: 0, ny: 0 };
    const clamped = Math.min(dist, r);
    const scale = clamped / dist;
    const ox = x * scale;
    const oy = y * scale;
    let nx = ox / r;
    let ny = oy / r;
    if (Math.hypot(nx, ny) < 0.08) {
      nx = 0;
      ny = 0;
    }
    return { x: ox, y: oy, nx, ny };
  }

  function computeTpvCameraRay(pivotX, pivotY, pivotZ, yaw, elev, idealDist, grid, geometry) {
    const WALL_CLEAR_Y = 1.48;
    const CRANE_Y = 1.54;
    const MIN_CAM_Y = 0.22;
    const CAM_COL_RAD = 0.15;
    const dist = Math.max(0.4, Number(idealDist) || 2.45);
    const cosE = Math.cos(elev);
    const sinE = Math.sin(elev);
    const backX = Math.sin(yaw);
    const backZ = Math.cos(yaw);
    const dx = backX * dist * cosE;
    const dz = backZ * dist * cosE;
    const rawEndY = pivotY + dist * sinE;
    let endY = Math.max(MIN_CAM_Y, rawEndY);
    let dy = endY - pivotY;

    const steps = 28;
    let safeT = 1;
    let occluded = false;
    let craned = false;

    if (endY < WALL_CLEAR_Y && Array.isArray(grid) && grid.length > 0) {
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        const sx = pivotX + dx * t;
        const sz = pivotZ + dz * t;
        const sy = Math.max(MIN_CAM_Y, pivotY + dy * t);
        if (sy < WALL_CLEAR_Y && hasWallCollision(sx, sz, grid, geometry, CAM_COL_RAD)) {
          if (elev >= 0.22) {
            // Normal/mid angle: lift cleanly above maze walls instead of zooming into the character
            endY = Math.max(endY, CRANE_Y);
            dy = endY - pivotY;
            safeT = 1;
            occluded = false;
            craned = true;
          } else {
            // Explicit low-angle floor look: retract cleanly before the wall so camera never clips
            let lo = (s - 1) / steps;
            let hi = t;
            for (let it = 0; it < 6; it += 1) {
              const mid = (lo + hi) * 0.5;
              const mx = pivotX + dx * mid;
              const mz = pivotZ + dz * mid;
              const my = Math.max(MIN_CAM_Y, pivotY + dy * mid);
              if (my < WALL_CLEAR_Y && hasWallCollision(mx, mz, grid, geometry, CAM_COL_RAD)) {
                hi = mid;
              } else {
                lo = mid;
              }
            }
            safeT = Math.max(0.0, lo - 0.02);
            occluded = true;
            craned = false;
          }
          break;
        }
      }
    }

    return {
      x: pivotX + dx * safeT,
      y: Math.max(MIN_CAM_Y, pivotY + dy * safeT),
      z: pivotZ + dz * safeT,
      dx,
      dy,
      dz,
      t: safeT,
      dist: safeT * dist,
      occluded,
      craned,
    };
  }

  function stepAngleToward(current, target, alpha) {
    const TWO_PI = Math.PI * 2;
    const diff = (((target - current + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI - Math.PI;
    const a = Math.max(0, Math.min(1, Number(alpha) || 0));
    return current + diff * a;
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

    const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 320);
    camera.rotation.order = 'YXZ';

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.98);
    scene.add(hemi);

    const dirMain = new THREE.DirectionalLight(0xe0f2fe, 1.12);
    dirMain.position.set(18, 36, 20);
    scene.add(dirMain);

    const dirRim = new THREE.DirectionalLight(0x818cf8, 0.62);
    dirRim.position.set(-22, 18, -16);
    scene.add(dirRim);

    const explorerLight = new THREE.PointLight(0xfacc15, 2.6, 14);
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
    let playerAvatar = null;
    let playerShadowHalo = null;
    let playerShadowMats = [];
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
    let cameraMode = 'orbit'; // 'orbit' | 'tour' | 'game'
    let gamePerspective = 'fpv'; // 'fpv' | 'tpv'
    let minimapMode = 'full';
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

    // Jump physics constants for Game mode
    const GAME_GRAVITY = -17.5;
    const GAME_JUMP_VEL = 6.4;
    let playerY = 0;
    let playerVy = 0;
    let playerGrounded = true;

    // Minimap offscreen cache & continuous world bounds
    let minimapFullCache = null;
    let minimapCacheKey = '';
    let worldBounds = null;

    // Spring-arm 3rd-person camera state
    let tpvCurT = 1;
    let tpvCurY = 1.8;
    let tpvInitialized = false;
    let avatarYaw = 0;
    let targetAvatarYaw = 0;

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

    // FPV free-look & WASD state with smoothing for Precision Touchpads
    const fpv = {
      yawOffset: 0,
      pitchOffset: 0,
      targetYawOffset: 0,
      targetPitchOffset: 0,
      pos: new THREE.Vector3(0, 0.72, 0),
      yaw: 0,
      freeActive: false,
    };
    const keysDown = new Set();
    const touchInput = { moveX: 0, moveY: 0, sprint: false };
    const activeTouchPts = new Map();
    let pinchLastDist = 0;
    let pointerState = null;

    function setTouchMove(x, y) {
      const mx = Number(x) || 0;
      const my = Number(y) || 0;
      const len = Math.hypot(mx, my);
      if (len < 0.08) {
        touchInput.moveX = 0;
        touchInput.moveY = 0;
      } else if (len > 1) {
        touchInput.moveX = mx / len;
        touchInput.moveY = my / len;
      } else {
        touchInput.moveX = mx;
        touchInput.moveY = my;
      }
    }

    function setTouchSprint(active) {
      touchInput.sprint = Boolean(active);
    }

    function clearTouchInput() {
      touchInput.moveX = 0;
      touchInput.moveY = 0;
      touchInput.sprint = false;
    }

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
      playerAvatar = null;
      playerShadowHalo = null;
      playerShadowMats = [];
      selectionRing = null;
      visitedSet = new Set();
      minimapFullCache = null;
      minimapCacheKey = '';
      worldBounds = null;
    }

    function spawnBurst(x, y, z, colorHex, count) {
      const n = count || 18;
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
      const mat = new THREE.PointsMaterial({ color: colorHex, size: 0.22, transparent: true, opacity: 1 });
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

      const baseRingGeo = new THREE.TorusGeometry(0.38, 0.032, 12, 36);
      const baseRingMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
      const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.09;
      group.add(baseRing);

      // Smooth core sphere + tilted orbital torus halo
      const coreGroup = new THREE.Group();
      coreGroup.position.y = kind === 'checkpoint' ? 0.86 : 1.04;

      const coreRad = kind === 'checkpoint' ? 0.17 : (kind === 'meet' ? 0.21 : 0.24);
      const coreGeo = new THREE.SphereGeometry(coreRad, 24, 20);
      const coreMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.95,
        roughness: 0.16,
        metalness: 0.35,
      });
      coreGroup.add(new THREE.Mesh(coreGeo, coreMat));

      const haloGeo = new THREE.TorusGeometry(coreRad * 1.48, 0.022, 12, 36);
      const haloMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: colorHex,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI * 0.34;
      coreGroup.add(halo);

      group.add(coreGroup);

      const beamGeo = new THREE.CylinderGeometry(0.04, 0.13, kind === 'checkpoint' ? 0.74 : 1.18, 24, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.24, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = kind === 'checkpoint' ? 0.38 : 0.6;
      group.add(beam);

      worldGroup.add(group);
      animatedMarkers.push({ mesh: coreGroup, baseY: coreGroup.position.y, speed: kind === 'meet' ? 2.4 : 1.65, phase: r * 0.5 + c * 0.3 });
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
        positions[i * 3 + 1] = 0.85 + Math.random() * 8.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * (spanH * 1.45);
        const col = palette[i % palette.length];
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, opacity: 0.62 });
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
          spawnBurst(orb.x, orb.y, orb.z, 0xfacc15, 18);
          if (cb.onOrbCollect) cb.onOrbCollect(collectedOrbs, orbItems.length);
        }
      }
    }

    function exitPointerLock() {
      if (document.pointerLockElement === canvasEl && typeof document.exitPointerLock === 'function') {
        try {
          document.exitPointerLock();
        } catch (_) {}
      }
    }

    function triggerGoalReached() {
      if (goalTriggered) return;
      goalTriggered = true;
      playing = false;
      keysDown.clear();
      clearTouchInput();
      resetJumpState();
      // Auto-release pointer lock so user can click Replay / controls without pressing ESC
      exitPointerLock();
      if (cb.onPlayState) cb.onPlayState(false);
      if (currentScene && currentScene.goal) {
        const g = cellToWorld(currentScene.goal.r, currentScene.goal.c, currentScene.rows, currentScene.cols, currentScene.geometry);
        spawnBurst(g.x, 1.0, g.z, 0xfacc15, 28);
        spawnBurst(g.x, 1.2, g.z, 0xfb7185, 22);
      }
      if (cb.onGoalReached) cb.onGoalReached({ collectedOrbs, totalOrbs: orbItems.length, mode: cameraMode });
    }

    function resetJumpState() {
      playerY = 0;
      playerVy = 0;
      playerGrounded = true;
    }

    function triggerJump() {
      if (cameraMode !== 'game' || !playerGrounded || goalTriggered) return false;
      playerVy = GAME_JUMP_VEL;
      playerGrounded = false;
      if (cb.onJump) cb.onJump();
      return true;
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
      scene.fog.density = Math.max(0.0022, Math.min(0.015, 0.36 / Math.max(18, maxSpan)));
      fpv.yawOffset = 0;
      fpv.pitchOffset = 0;
      fpv.targetYawOffset = 0;
      fpv.targetPitchOffset = 0;
      fpv.freeActive = false;
      tpvInitialized = false;
      syncFpvFromProgress();
      avatarYaw = fpv.yaw;
      targetAvatarYaw = fpv.yaw;
    }

    function syncFpvFromProgress() {
      if (pathWaypoints.length > 0) {
        const pose = samplePathPose(pathWaypoints, progress);
        fpv.pos.set(pose.x, 0.72, pose.z);
        fpv.yaw = Math.atan2(-pose.dx, -pose.dz);
        avatarYaw = fpv.yaw;
        targetAvatarYaw = fpv.yaw;
        if (explorerMesh) {
          explorerMesh.position.set(pose.x, 0.42, pose.z);
        }
        explorerLight.position.set(pose.x, 1.35, pose.z);
      } else if (currentScene && currentScene.start) {
        const w = cellToWorld(currentScene.start.r, currentScene.start.c, currentScene.rows, currentScene.cols, currentScene.geometry);
        fpv.pos.set(w.x, 0.72, w.z);
        fpv.yaw = 0;
        avatarYaw = 0;
        targetAvatarYaw = 0;
        explorerLight.position.set(w.x, 1.35, w.z);
      }
    }

    function drawHexTile(ctx, cx, cy, r) {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const ang = Math.PI / 6 + (i * Math.PI) / 3;
        const hx = cx + r * Math.cos(ang);
        const hy = cy + r * Math.sin(ang);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
    }

    function ensureFullMapCache(cssW, cssH, dpr) {
      const key = `${cssW}x${cssH}x${dpr}`;
      if (minimapFullCache && minimapCacheKey === key) return;
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(cssW * dpr));
      off.height = Math.max(1, Math.round(cssH * dpr));
      const octx = off.getContext('2d');
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);

      octx.fillStyle = '#050914';
      octx.fillRect(0, 0, cssW, cssH);

      const { rows, cols, grid, start, goal, geometry } = currentScene;
      const isHex = geometry === 'hex';
      const bounds = worldBounds || { minX: -cols * 0.5, maxX: cols * 0.5, minZ: -rows * 0.5, maxZ: rows * 0.5 };
      const spanX = Math.max(1, bounds.maxX - bounds.minX);
      const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
      const pad = 6;
      const pxPerUnit = Math.min((cssW - pad * 2) / spanX, (cssH - pad * 2) / spanZ);
      const midX = (bounds.minX + bounds.maxX) * 0.5;
      const midZ = (bounds.minZ + bounds.maxZ) * 0.5;
      const toMap = (wx, wz) => ({
        x: cssW * 0.5 + (wx - midX) * pxPerUnit,
        y: cssH * 0.5 + (wz - midZ) * pxPerUnit,
      });

      const tileSize = Math.max(1.2, (isHex ? HEX_R * 1.92 : 0.98) * pxPerUnit);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const v = grid[r][c];
          if (v === 0) continue;
          const wc = cellToWorld(r, c, rows, cols, geometry);
          const p = toMap(wc.x, wc.z);
          if (v === 1) octx.fillStyle = '#475569';
          else if (v === 2) octx.fillStyle = 'rgba(217,119,6,0.82)';
          else if (v === 3) octx.fillStyle = 'rgba(250,204,21,0.65)';
          else if (v === 4) octx.fillStyle = 'rgba(5,150,105,0.85)';
          if (isHex) {
            drawHexTile(octx, p.x, p.y, Math.max(1.2, HEX_R * 0.95 * pxPerUnit));
            octx.fill();
          } else {
            octx.fillRect(p.x - tileSize * 0.5, p.y - tileSize * 0.5, tileSize, tileSize);
          }
        }
      }

      if (pathWaypoints.length > 1) {
        octx.strokeStyle = '#facc15';
        octx.lineWidth = 2.0;
        octx.lineJoin = 'round';
        octx.lineCap = 'round';
        octx.beginPath();
        for (let i = 0; i < pathWaypoints.length; i += 1) {
          const p = toMap(pathWaypoints[i].x, pathWaypoints[i].z);
          if (i === 0) octx.moveTo(p.x, p.y);
          else octx.lineTo(p.x, p.y);
        }
        octx.stroke();
      }

      if (start) {
        const sw = cellToWorld(start.r, start.c, rows, cols, geometry);
        const sp = toMap(sw.x, sw.z);
        octx.fillStyle = '#34d399';
        octx.beginPath(); octx.arc(sp.x, sp.y, 3.3, 0, Math.PI * 2); octx.fill();
      }
      if (goal) {
        const gw = cellToWorld(goal.r, goal.c, rows, cols, geometry);
        const gp = toMap(gw.x, gw.z);
        octx.fillStyle = '#fb7185';
        octx.beginPath(); octx.arc(gp.x, gp.y, 3.3, 0, Math.PI * 2); octx.fill();
      }

      minimapFullCache = off;
      minimapCacheKey = key;
    }

    function drawMinimap() {
      if (!minimapCtx || !minimapCanvas || !currentScene) return;
      const cssW = minimapCanvas.clientWidth || 196;
      const cssH = minimapCanvas.clientHeight || 136;
      const vvScale = (window.visualViewport && Number(window.visualViewport.scale) > 1)
        ? Number(window.visualViewport.scale)
        : 1;
      const dpr = Math.min(4, Math.max(2, (window.devicePixelRatio || 1) * vvScale));
      const targetW = Math.max(1, Math.round(cssW * dpr));
      const targetH = Math.max(1, Math.round(cssH * dpr));
      if (minimapCanvas.width !== targetW || minimapCanvas.height !== targetH) {
        minimapCanvas.width = targetW;
        minimapCanvas.height = targetH;
      }
      const ctx = minimapCtx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const { rows, cols, grid, start, goal, geometry } = currentScene;
      const isHex = geometry === 'hex';
      const yawTotal = fpv.yaw + fpv.yawOffset;
      const ang = Math.atan2(-Math.cos(yawTotal), -Math.sin(yawTotal));

      if (minimapMode === 'radar') {
        ctx.fillStyle = '#050914';
        ctx.fillRect(0, 0, cssW, cssH);

        const cxMid = cssW * 0.5;
        const cyMid = cssH * 0.5;
        const pxPerUnit = isHex
          ? Math.min((cssW - 12) / (13.5 * HEX_W), (cssH - 12) / (9.5 * HEX_R * 1.5))
          : Math.min((cssW - 12) / 13.5, (cssH - 12) / 9.5);
        const worldToRadar = (wx, wz) => ({
          x: cxMid + (wx - fpv.pos.x) * pxPerUnit,
          y: cyMid + (wz - fpv.pos.z) * pxPerUnit,
        });

        const approx = worldToCell(fpv.pos.x, fpv.pos.z, rows, cols, geometry) || start || { r: 0, c: 0 };
        const minR = Math.max(0, approx.r - 8);
        const maxR = Math.min(rows - 1, approx.r + 8);
        const minC = Math.max(0, approx.c - 10);
        const maxC = Math.min(cols - 1, approx.c + 10);

        ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
        ctx.lineWidth = 0.65;
        const sqSize = Math.max(2, 0.96 * pxPerUnit);
        const hexRad = Math.max(2, HEX_R * 0.96 * pxPerUnit);

        for (let r = minR; r <= maxR; r += 1) {
          for (let c = minC; c <= maxC; c += 1) {
            const wc = cellToWorld(r, c, rows, cols, geometry);
            const p = worldToRadar(wc.x, wc.z);
            if (p.x < -sqSize - 4 || p.x > cssW + sqSize + 4 || p.y < -sqSize - 4 || p.y > cssH + sqSize + 4) continue;
            const v = grid[r][c];
            if (v === 1) ctx.fillStyle = '#475569';
            else if (v === 2) ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
            else if (v === 3) ctx.fillStyle = 'rgba(250, 204, 21, 0.52)';
            else if (v === 4) ctx.fillStyle = 'rgba(5, 150, 105, 0.78)';
            else ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            if (isHex) {
              drawHexTile(ctx, p.x, p.y, hexRad);
              ctx.fill();
              ctx.stroke();
            } else {
              ctx.fillRect(p.x - sqSize * 0.5, p.y - sqSize * 0.5, sqSize, sqSize);
              ctx.strokeRect(p.x - sqSize * 0.5, p.y - sqSize * 0.5, sqSize, sqSize);
            }
          }
        }

        if (pathWaypoints.length > 1) {
          ctx.save();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.4;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let i = 0; i < pathWaypoints.length; i += 1) {
            const p = worldToRadar(pathWaypoints[i].x, pathWaypoints[i].z);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
          ctx.restore();
        }

        for (let i = 0; i < orbItems.length; i += 1) {
          const orb = orbItems[i];
          if (orb.collected) continue;
          const rp = worldToRadar(orb.x, orb.z);
          if (rp.x < -6 || rp.x > cssW + 6 || rp.y < -6 || rp.y > cssH + 6) continue;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (start) {
          const sw = cellToWorld(start.r, start.c, rows, cols, geometry);
          const sp = worldToRadar(sw.x, sw.z);
          ctx.fillStyle = '#34d399';
          ctx.beginPath(); ctx.arc(sp.x, sp.y, 3.8, 0, Math.PI * 2); ctx.fill();
        }
        if (goal) {
          const gw = cellToWorld(goal.r, goal.c, rows, cols, geometry);
          const gp = worldToRadar(gw.x, gw.z);
          ctx.fillStyle = '#fb7185';
          ctx.beginPath(); ctx.arc(gp.x, gp.y, 3.8, 0, Math.PI * 2); ctx.fill();
        }

        // Player vision cone + sharp directional arrow anchored smoothly at center
        ctx.save();
        ctx.translate(cxMid, cyMid);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 28, -0.52, 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(6.2, 0);
        ctx.lineTo(-4.0, -3.6);
        ctx.lineTo(-4.0, 3.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // Full map mode with cached static maze layer
        ensureFullMapCache(cssW, cssH, dpr);
        ctx.drawImage(minimapFullCache, 0, 0, cssW, cssH);

        const bounds = worldBounds || { minX: -cols * 0.5, maxX: cols * 0.5, minZ: -rows * 0.5, maxZ: rows * 0.5 };
        const spanX = Math.max(1, bounds.maxX - bounds.minX);
        const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
        const pad = 6;
        const pxPerUnit = Math.min((cssW - pad * 2) / spanX, (cssH - pad * 2) / spanZ);
        const midX = (bounds.minX + bounds.maxX) * 0.5;
        const midZ = (bounds.minZ + bounds.maxZ) * 0.5;
        const toMap = (wx, wz) => ({
          x: cssW * 0.5 + (wx - midX) * pxPerUnit,
          y: cssH * 0.5 + (wz - midZ) * pxPerUnit,
        });

        for (let i = 0; i < orbItems.length; i += 1) {
          const orb = orbItems[i];
          if (orb.collected) continue;
          const op = toMap(orb.x, orb.z);
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(op.x, op.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        const pp = toMap(fpv.pos.x, fpv.pos.z);
        ctx.save();
        ctx.translate(pp.x, pp.y);
        ctx.rotate(ang);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(5.4, 0);
        ctx.lineTo(-3.5, -2.9);
        ctx.lineTo(-3.5, 2.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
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
      worldBounds = {
        minX: -spanW * 0.5,
        maxX: spanW * 0.5,
        minZ: -spanH * 0.5,
        maxZ: spanH * 0.5,
      };
      minimapFullCache = null;
      minimapCacheKey = '';
      const floorGeo = new THREE.BoxGeometry(spanW, 0.3, spanH);
      const floorMat = new THREE.MeshStandardMaterial({ color: 0x070d1c, roughness: 0.85, metalness: 0.14 });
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

      // Smooth satin-finish walls + refined glowing top caps
      const wallGeo = isHex
        ? new THREE.CylinderGeometry(HEX_R * 0.94, HEX_R * 0.94, 1.32, 6)
        : new THREE.BoxGeometry(0.96, 1.32, 0.96);
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.34 });
      const wallMesh = addInstancedTiles(wallCells, wallGeo, wallMat, 0.66, 1);
      if (wallMesh) worldGroup.add(wallMesh);

      const capGeo = isHex
        ? new THREE.CylinderGeometry(HEX_R * 0.96, HEX_R * 0.96, 0.075, 6)
        : new THREE.BoxGeometry(0.97, 0.075, 0.97);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x0e7490,
        emissiveIntensity: 0.28,
        roughness: 0.38,
        metalness: 0.52,
      });
      const capMesh = addInstancedTiles(wallCells, capGeo, capMat, 1.355, 1);
      if (capMesh) worldGroup.add(capMesh);

      const tileGeo = isHex
        ? new THREE.CylinderGeometry(HEX_R * 0.92, HEX_R * 0.92, 0.06, 6)
        : new THREE.BoxGeometry(0.94, 0.06, 0.94);

      if (sandCells.length) {
        const sandMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, emissive: 0x713f12, emissiveIntensity: 0.25, roughness: 0.78 });
        worldGroup.add(addInstancedTiles(sandCells, tileGeo, sandMat, 0.03, 1));
      }
      if (mudCells.length) {
        const mudMat = new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0x78350f, emissiveIntensity: 0.3, roughness: 0.84 });
        worldGroup.add(addInstancedTiles(mudCells, tileGeo, mudMat, 0.03, 1));
      }
      if (swampCells.length) {
        const swampMat = new THREE.MeshStandardMaterial({ color: 0x047857, emissive: 0x064e3b, emissiveIntensity: 0.35, roughness: 0.76 });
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
      const selGeo = new THREE.RingGeometry(0.42, 0.56, 36);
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

      // Smooth optimal path tube (18 radial segments) + smooth orbs + smooth arrows
      if (trace && trace.found && Array.isArray(trace.path) && trace.path.length >= 2) {
        pathWaypoints = buildPathWaypoints(trace.path, rows, cols, geometry, 0.24);
        const curvePts = pathWaypoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.14);
        const tubularSegs = Math.min(900, Math.max(36, pathWaypoints.length * 5));
        const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.125, 18, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xfacc15,
          emissiveIntensity: 0.9,
          roughness: 0.16,
          metalness: 0.2,
        });
        worldGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        // Collectible energy orbs: smooth sphere + tilted holographic torus ring
        const orbDefs = generatePathOrbs(pathWaypoints);
        const orbCoreGeo = new THREE.SphereGeometry(0.15, 24, 20);
        const orbRingGeo = new THREE.TorusGeometry(0.24, 0.02, 14, 36);
        orbDefs.forEach((def) => {
          const orbGroup = new THREE.Group();
          orbGroup.position.set(def.x, def.y, def.z);
          const coreMat = new THREE.MeshStandardMaterial({
            color: 0xfef9c3,
            emissive: 0x38bdf8,
            emissiveIntensity: 1.05,
            roughness: 0.12,
            metalness: 0.35,
          });
          const ringMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xfacc15,
            emissiveIntensity: 0.85,
            roughness: 0.18,
          });
          orbGroup.add(new THREE.Mesh(orbCoreGeo, coreMat));
          const ring = new THREE.Mesh(orbRingGeo, ringMat);
          ring.rotation.x = Math.PI * 0.32;
          orbGroup.add(ring);
          worldGroup.add(orbGroup);
          orbItems.push({ ...def, mesh: orbGroup, baseY: def.y });
        });

        // Smooth directional cones
        const arrowGeo = new THREE.ConeGeometry(0.11, 0.26, 20);
        const arrowMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.78 });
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

        const expGeo = new THREE.SphereGeometry(0.24, 28, 22);
        const expMat = new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xfacc15,
          emissiveIntensity: 1.2,
          roughness: 0.12,
        });
        explorerMesh = new THREE.Mesh(expGeo, expMat);
        worldGroup.add(explorerMesh);
      } else {
        pathWaypoints = [];
      }

      // Player avatar for 3rd-person Game mode
      playerAvatar = new THREE.Group();
      const bodyGeo = new THREE.SphereGeometry(0.22, 24, 20);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0e7490,
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.62,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.position.y = 0.28;
      playerAvatar.add(bodyMesh);

      const ringGeo = new THREE.TorusGeometry(0.29, 0.025, 12, 32);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xfacc15,
        emissiveIntensity: 0.72,
        roughness: 0.2,
        metalness: 0.5,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI * 0.44;
      ringMesh.position.y = 0.28;
      playerAvatar.add(ringMesh);

      const visorGeo = new THREE.SphereGeometry(0.11, 16, 12);
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0xf0f9ff,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.25,
        roughness: 0.1,
      });
      const visorMesh = new THREE.Mesh(visorGeo, visorMat);
      visorMesh.scale.set(1.35, 0.48, 0.68);
      visorMesh.position.set(0, 0.36, -0.20);
      playerAvatar.add(visorMesh);

      const noseGeo = new THREE.ConeGeometry(0.10, 0.24, 20);
      const noseMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.05,
        roughness: 0.18,
      });
      const noseMesh = new THREE.Mesh(noseGeo, noseMat);
      noseMesh.rotation.x = -Math.PI / 2;
      noseMesh.position.set(0, 0.36, -0.28);
      playerAvatar.add(noseMesh);

      playerAvatar.visible = false;
      worldGroup.add(playerAvatar);

      playerShadowHalo = new THREE.Group();
      const shadowHaloGeo = new THREE.RingGeometry(0.2, 0.33, 28);
      const shadowHaloMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
      });
      const shadowRingMesh = new THREE.Mesh(shadowHaloGeo, shadowHaloMat);
      shadowRingMesh.rotation.x = -Math.PI / 2;
      playerShadowHalo.add(shadowRingMesh);

      const ptrGeo = new THREE.ConeGeometry(0.11, 0.20, 3);
      const ptrMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const ptrMesh = new THREE.Mesh(ptrGeo, ptrMat);
      ptrMesh.rotation.x = -Math.PI / 2;
      ptrMesh.scale.set(1, 1, 0.08);
      ptrMesh.position.set(0, 0.004, -0.42);
      playerShadowHalo.add(ptrMesh);

      playerShadowMats = [shadowHaloMat, ptrMat];
      playerShadowHalo.position.y = 0.035;
      playerShadowHalo.visible = false;
      worldGroup.add(playerShadowHalo);

      progress = 0;
      playing = false;
      collectedOrbs = 0;
      goalTriggered = false;
      lastCellKey = '';
      tpvInitialized = false;
      resetJumpState();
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
      fpv.targetYawOffset = 0;
      fpv.targetPitchOffset = 0;
      resetJumpState();
      syncFpvFromProgress();
      if (cb.onOrbCollect) cb.onOrbCollect(0, orbItems.length);
      if (cb.onProgress) cb.onProgress(0, pathWaypoints.length);
      renderOnce();
    }

    function normalizeMode(mode) {
      if (mode === 'tour') return 'tour';
      if (mode === 'game' || mode === 'fpv') return 'game';
      return 'orbit';
    }

    function setCameraMode(mode) {
      const next = normalizeMode(mode);
      const prev = cameraMode;
      cameraMode = next;
      minimapMode = cameraMode === 'game' ? 'radar' : 'full';
      fpv.yawOffset = 0;
      fpv.pitchOffset = 0;
      fpv.targetYawOffset = 0;
      fpv.targetPitchOffset = 0;
      tpvInitialized = false;
      if (cameraMode !== 'game') {
        clearTouchInput();
        resetJumpState();
      }
      if (cameraMode === 'orbit' && pointerLocked) {
        exitPointerLock();
      }
      if (cameraMode === 'game') {
        playing = false;
        if (cb.onPlayState) cb.onPlayState(false);
        if (prev !== 'game' && (goalTriggered || progress >= 0.98) && !fpv.freeActive) {
          startGameFromBeginning();
          return;
        }
        if (prev !== 'game' && !fpv.freeActive) {
          syncFpvFromProgress();
        }
      } else if (cameraMode === 'tour') {
        fpv.freeActive = false;
        syncFpvFromProgress();
      }
      renderOnce();
    }

    function startTourFromBeginning() {
      resetOrbsAndReplay();
      cameraMode = 'tour';
      minimapMode = 'full';
      fpv.freeActive = false;
      if (pathWaypoints.length > 1) {
        playing = true;
      } else {
        playing = false;
      }
      if (cb.onPlayState) cb.onPlayState(playing);
      renderOnce();
    }

    function startGameFromBeginning() {
      resetOrbsAndReplay();
      cameraMode = 'game';
      minimapMode = 'radar';
      playing = false;
      fpv.freeActive = true;
      tpvInitialized = false;
      clearTouchInput();
      resetJumpState();
      if (currentScene && currentScene.start) {
        const sw = cellToWorld(currentScene.start.r, currentScene.start.c, currentScene.rows, currentScene.cols, currentScene.geometry);
        fpv.pos.set(sw.x, 0.72, sw.z);
        if (pathWaypoints.length > 1) {
          const pose = samplePathPose(pathWaypoints, 0);
          fpv.yaw = Math.atan2(-pose.dx, -pose.dz);
        } else {
          fpv.yaw = 0;
        }
        avatarYaw = fpv.yaw;
        targetAvatarYaw = fpv.yaw;
        explorerLight.position.set(fpv.pos.x, 1.35, fpv.pos.z);
      }
      if (cb.onPlayState) cb.onPlayState(false);
      renderOnce();
    }

    function setGamePerspective(persp) {
      gamePerspective = persp === 'tpv' ? 'tpv' : 'fpv';
      fpv.targetPitchOffset = clampPitchForMode(fpv.targetPitchOffset, cameraMode, gamePerspective);
      fpv.pitchOffset = clampPitchForMode(fpv.pitchOffset, cameraMode, gamePerspective);
      tpvInitialized = false;
      renderOnce();
    }

    function toggleGamePerspective() {
      gamePerspective = gamePerspective === 'tpv' ? 'fpv' : 'tpv';
      fpv.targetPitchOffset = clampPitchForMode(fpv.targetPitchOffset, cameraMode, gamePerspective);
      fpv.pitchOffset = clampPitchForMode(fpv.pitchOffset, cameraMode, gamePerspective);
      tpvInitialized = false;
      renderOnce();
      return gamePerspective;
    }

    function getGamePerspective() {
      return gamePerspective;
    }

    function setMinimapMode(mode) {
      minimapMode = mode === 'radar' ? 'radar' : 'full';
      drawMinimap();
    }

    function toggleMinimapMode() {
      minimapMode = minimapMode === 'radar' ? 'full' : 'radar';
      drawMinimap();
      return minimapMode;
    }

    function getMinimapMode() {
      return minimapMode;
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
      if (cameraMode !== 'game' && cameraMode !== 'tour') return;
      if (goalTriggered && cameraMode === 'game') return;
      if (canvasEl && typeof canvasEl.requestPointerLock === 'function') {
        try {
          const p = canvasEl.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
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

      if (ambientPoints) ambientPoints.rotation.y += dt * 0.015;

      for (let i = 0; i < animatedMarkers.length; i += 1) {
        const am = animatedMarkers[i];
        am.mesh.rotation.y += dt * am.speed;
        am.mesh.position.y = am.baseY + Math.sin(clockTime * 2.4 + am.phase) * 0.09;
      }

      for (let i = 0; i < orbItems.length; i += 1) {
        const orb = orbItems[i];
        if (orb.collected) continue;
        orb.mesh.rotation.y += dt * 2.2;
        orb.mesh.position.y = orb.baseY + Math.sin(clockTime * 3.0 + orb.idx * 0.8) * 0.08;
      }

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

      // Auto-play traversal (Tour & Orbit preview only; never in Game mode)
      if (playing && pathWaypoints.length > 1 && cameraMode !== 'game') {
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

      // Vertical jump physics in Game mode (frozen once Goal is reached)
      if (cameraMode === 'game' && !goalTriggered && !playerGrounded && dt > 0) {
        playerVy += GAME_GRAVITY * dt;
        playerY += playerVy * dt;
        if (playerY <= 0) {
          const hitHard = playerVy < -0.5;
          playerY = 0;
          playerVy = 0;
          playerGrounded = true;
          if (hitHard && cb.onLand) cb.onLand();
        }
      }

      // Manual WASD + Shift + analog touch joystick in Game mode with smooth push-out sliding collisions (frozen at Goal)
      if (cameraMode === 'game' && !goalTriggered && currentScene) {
        let kbX = 0;
        let kbY = 0;
        if (keysDown.has('w') || keysDown.has('arrowup')) kbY += 1;
        if (keysDown.has('s') || keysDown.has('arrowdown')) kbY -= 1;
        if (keysDown.has('d') || keysDown.has('arrowright')) kbX += 1;
        if (keysDown.has('a') || keysDown.has('arrowleft')) kbX -= 1;
        const inX = kbX + touchInput.moveX;
        const inY = kbY + touchInput.moveY;
        const rawLen = Math.hypot(inX, inY);
        if (rawLen > 0.01) {
          const mag = Math.min(1, rawLen);
          const sprint = (keysDown.has('shift') || touchInput.sprint) ? 1.7 : 1.0;
          const moveSpd = 5.0 * sprint * Math.min(2.6, Math.max(0.45, speedMult)) * mag * dt;
          const yawTotal = fpv.yaw + fpv.yawOffset;
          const fwdX = -Math.sin(yawTotal);
          const fwdZ = -Math.cos(yawTotal);
          const rightX = Math.cos(yawTotal);
          const rightZ = -Math.sin(yawTotal);
          const nx = inX / rawLen;
          const ny = inY / rawLen;
          const mx = rightX * nx + fwdX * ny;
          const mz = rightZ * nx + fwdZ * ny;
          const len = Math.hypot(mx, mz);
          if (len > 0) {
            fpv.freeActive = true;
            targetAvatarYaw = Math.atan2(-mx, -mz);
            const colRad = currentScene.geometry === 'hex' ? 0.19 : 0.23;
            const targetX = fpv.pos.x + (mx / len) * moveSpd;
            const targetZ = fpv.pos.z + (mz / len) * moveSpd;
            const resolved = resolveWallCollisions(targetX, targetZ, currentScene.grid, currentScene.geometry, colRad);
            const movedDist = Math.hypot(resolved.x - fpv.pos.x, resolved.z - fpv.pos.z);
            fpv.pos.x = resolved.x;
            fpv.pos.z = resolved.z;
            if (resolved.collided && movedDist < moveSpd * 0.2 && cb.onWallBump) cb.onWallBump();
            explorerLight.position.set(fpv.pos.x, 1.35 + playerY, fpv.pos.z);
            checkOrbCollection(fpv.pos.x, fpv.pos.z);
            notifyCellStep(fpv.pos.x, fpv.pos.z);
          }
        }
      }

      // Frame-rate independent exponential smoothing for look rotation
      const lookAlpha = dt > 0 ? (1 - Math.exp(-dt * 24)) : 1;
      fpv.yawOffset += (fpv.targetYawOffset - fpv.yawOffset) * lookAlpha;
      fpv.pitchOffset += (fpv.targetPitchOffset - fpv.pitchOffset) * lookAlpha;

      if (explorerMesh) {
        explorerMesh.visible = cameraMode !== 'game';
      }
      const showAvatar = cameraMode === 'game' && gamePerspective === 'tpv';
      const yawTotal = fpv.yaw + fpv.yawOffset;
      const avatarAlpha = dt > 0 ? (1 - Math.exp(-dt * 16)) : 1;
      avatarYaw = stepAngleToward(avatarYaw, targetAvatarYaw, avatarAlpha);
      if (playerAvatar) {
        playerAvatar.visible = showAvatar;
        if (showAvatar) {
          playerAvatar.position.set(fpv.pos.x, playerY, fpv.pos.z);
          playerAvatar.rotation.y = avatarYaw;
        }
      }
      if (playerShadowHalo) {
        playerShadowHalo.visible = showAvatar;
        if (showAvatar) {
          playerShadowHalo.position.set(fpv.pos.x, 0.035, fpv.pos.z);
          playerShadowHalo.rotation.y = avatarYaw;
          const sc = Math.max(0.55, 1 - playerY * 0.22);
          playerShadowHalo.scale.set(sc, 1, sc);
          const fade = Math.max(0.18, 0.52 - playerY * 0.14);
          if (playerShadowMats[0]) playerShadowMats[0].opacity = fade;
          if (playerShadowMats[1]) playerShadowMats[1].opacity = Math.min(1, fade * 1.6);
        }
      }

      if (cameraMode === 'orbit') {
        const damp = dt > 0 ? Math.min(1, dt * 10) : 1;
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
      } else if (cameraMode === 'game' && gamePerspective === 'tpv') {
        const elev = Math.max(-0.32, Math.min(Math.PI * 0.5, 0.64 - fpv.pitchOffset));
        const overheadBlend = Math.max(0, Math.min(1, (elev - 0.9) / (Math.PI * 0.5 - 0.9)));
        const idealDist = 2.45 - overheadBlend * 0.40;
        const pivotY = playerY + 0.58;
        const ray = computeTpvCameraRay(
          fpv.pos.x,
          pivotY,
          fpv.pos.z,
          yawTotal,
          elev,
          idealDist,
          currentScene ? currentScene.grid : null,
          currentScene ? currentScene.geometry : 'square'
        );

        const targetCamY = Math.max(0.22, pivotY + ray.dy * ray.t);
        if (!tpvInitialized || dt <= 0) {
          tpvCurT = ray.t;
          tpvCurY = targetCamY;
          tpvInitialized = true;
        } else {
          if (ray.t < tpvCurT) {
            tpvCurT += (ray.t - tpvCurT) * (1 - Math.exp(-dt * 26));
            if (tpvCurT > ray.t + 0.01) tpvCurT = ray.t;
          } else {
            tpvCurT += (ray.t - tpvCurT) * (1 - Math.exp(-dt * 6.5));
          }
          if (targetCamY > tpvCurY) {
            tpvCurY += (targetCamY - tpvCurY) * (1 - Math.exp(-dt * 22));
            if (tpvCurY < targetCamY - 0.02 && ray.craned) tpvCurY = targetCamY;
          } else {
            tpvCurY += (targetCamY - tpvCurY) * (1 - Math.exp(-dt * 8));
          }
        }

        const camX = fpv.pos.x + ray.dx * tpvCurT;
        const camY = Math.max(0.22, tpvCurY);
        const camZ = fpv.pos.z + ray.dz * tpvCurT;

        // Gimbal-free YXZ orientation from unlagged yaw-plane geometry (zero flip/spin at 90 deg overhead)
        const horizDist = idealDist * Math.max(0, Math.cos(elev)) * tpvCurT;
        const lead = 0.42 * Math.max(0, Math.cos(elev));
        const horizSpan = horizDist + lead;
        const vertLead = (1 - overheadBlend) * Math.sin(Math.max(-0.45, Math.min(0.65, fpv.pitchOffset))) * 0.34;
        const vertSpan = (pivotY + vertLead) - camY;
        const tpvPitch = Math.max(-Math.PI * 0.5, Math.min(0.85, Math.atan2(vertSpan, Math.max(0, horizSpan))));

        camera.position.set(camX, camY, camZ);
        camera.rotation.order = 'YXZ';
        camera.rotation.set(tpvPitch, yawTotal, 0, 'YXZ');
      } else {
        const isMoving = (cameraMode === 'tour' && playing)
          || (cameraMode === 'game' && !goalTriggered && playerGrounded && fpv.freeActive && (keysDown.size > 0 || Math.hypot(touchInput.moveX, touchInput.moveY) > 0.08));
        const bob = isMoving ? Math.sin(clockTime * 8.2) * 0.028 : 0;
        const eyeY = fpv.pos.y + (cameraMode === 'game' ? playerY : 0) + bob;
        const pitch = Math.max(-1.15, Math.min(1.50, -0.05 + fpv.pitchOffset));
        camera.position.set(fpv.pos.x, eyeY, fpv.pos.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.set(pitch, yawTotal, 0, 'YXZ');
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
      clearTouchInput();
      activeTouchPts.clear();
      pinchLastDist = 0;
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

    // Dedicated document mousemove listener for seamless Pointer Lock on laptop touchpads
    const onDocumentMouseMove = (e) => {
      if (!pointerLocked || (cameraMode !== 'game' && cameraMode !== 'tour')) return;
      if (cameraMode === 'game' && goalTriggered) return;
      const mx = Math.max(-120, Math.min(120, e.movementX || 0));
      const my = Math.max(-120, Math.min(120, e.movementY || 0));
      fpv.targetYawOffset -= mx * 0.0032;
      fpv.targetPitchOffset = clampPitchForMode(fpv.targetPitchOffset - my * 0.0028, cameraMode, gamePerspective);
    };

    const onPointerDown = (e) => {
      if (e.pointerType === 'touch') {
        activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchPts.size === 2) {
          const pts = Array.from(activeTouchPts.values());
          pinchLastDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        }
      }
      pointerState = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        moved: 0,
        pan: e.button === 2 || e.shiftKey,
        isTouch: e.pointerType === 'touch',
      };
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
    };

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch' && activeTouchPts.has(e.pointerId)) {
        activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (cameraMode === 'orbit' && activeTouchPts.size === 2) {
          const pts = Array.from(activeTouchPts.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (pinchLastDist > 1 && dist > 1) {
            orbit.radius = Math.max(orbit.minRadius, Math.min(orbit.maxRadius, orbit.radius * (pinchLastDist / dist)));
          }
          pinchLastDist = dist;
          return;
        }
      }
      if (pointerLocked && (cameraMode === 'game' || cameraMode === 'tour')) return;
      if (!pointerState || pointerState.id !== e.pointerId) return;
      if (cameraMode === 'game' && goalTriggered) return;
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
        fpv.targetYawOffset -= dx * 0.0065;
        fpv.targetPitchOffset = clampPitchForMode(fpv.targetPitchOffset - dy * 0.0055, cameraMode, gamePerspective);
      }
    };

    const onPointerUp = (e) => {
      if (e.pointerType === 'touch') {
        activeTouchPts.delete(e.pointerId);
        if (activeTouchPts.size < 2) pinchLastDist = 0;
      }
      if (pointerState && pointerState.id === e.pointerId && pointerState.moved < 5) {
        if ((cameraMode === 'game' || cameraMode === 'tour') && !pointerLocked && e.pointerType !== 'touch') {
          if (!(cameraMode === 'game' && goalTriggered)) requestPointerLock();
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
      if (cameraMode === 'game' || cameraMode === 'tour') {
        e.preventDefault();
        if (cb.onSpeedWheel) cb.onSpeedWheel(e.deltaY < 0 ? 0.25 : -0.25);
        return;
      }
      e.preventDefault();
      orbit.radius = Math.max(orbit.minRadius, Math.min(orbit.maxRadius, orbit.radius * (1 + e.deltaY * 0.0012)));
    };
    const onContextMenu = (e) => e.preventDefault();
    const onKeyDown = (e) => {
      if (cameraMode === 'game' && goalTriggered) return;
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
    document.addEventListener('mousemove', onDocumentMouseMove);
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
      document.removeEventListener('mousemove', onDocumentMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.dispose();
    }

    return {
      loadScene,
      setCameraMode,
      setGamePerspective,
      toggleGamePerspective,
      getGamePerspective,
      triggerJump,
      setTouchMove,
      setTouchSprint,
      clearTouchInput,
      startTourFromBeginning,
      startGameFromBeginning,
      setMinimapMode,
      toggleMinimapMode,
      getMinimapMode,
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
    resolveWallCollisions,
    clampPitchForMode,
    computeTpvCameraRay,
    stepAngleToward,
    clampTouchStick,
  };
})();
