/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · RENDERIZADOR 3D THREE.JS (window.GRAVITY_RENDERER_3D)
 * - Mapeo de simulación (x, y, z) -> Three.js (x, z, y) (Y arriba)
 * - Estrellas luminosas, discos de acreción, anillos, colas de cometas
 * - Cámara orbital suave, raycast sobre el plano ecuatorial y proyección 2D
 * =========================================================================
 */
window.GRAVITY_RENDERER_3D = (function () {
  'use strict';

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
    renderer.setClearColor(0x04070f, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04070f, 0.00028);

    const cam = new THREE.PerspectiveCamera(48, 16 / 9, 1, 12000);
    const orbit = {
      yaw: 0.65,
      pitch: 0.58,
      distance: 920,
      target: new THREE.Vector3(0, 0, 0),
    };

    // Lights
    const amb = new THREE.AmbientLight(0x5a6e94, 0.72);
    scene.add(amb);
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.45);
    scene.add(hemi);

    // 360° starfield
    const starCount = 1600;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const r = 2400 + Math.random() * 2600;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const tint = i % 9 === 0 ? [0.7, 0.9, 1.0] : (i % 13 === 0 ? [1.0, 0.85, 0.65] : [0.95, 0.97, 1.0]);
      starCols[i * 3] = tint[0];
      starCols[i * 3 + 1] = tint[1];
      starCols[i * 3 + 2] = tint[2];
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 2.6, vertexColors: true, transparent: true, opacity: 0.82 })
    );
    scene.add(starPoints);

    // Optional equatorial grid
    const gridHelper = new THREE.GridHelper(1800, 36, 0x1e3a5f, 0x0f1f36);
    gridHelper.position.y = -2;
    gridHelper.visible = false;
    scene.add(gridHelper);

    // Shared glow texture cache
    const glowTexCache = new Map();
    function getGlowTexture(hexColor) {
      if (glowTexCache.has(hexColor)) return glowTexCache.get(hexColor);
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 128;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, hexColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(cv);
      glowTexCache.set(hexColor, tex);
      return tex;
    }

    const sphereGeo = new THREE.SphereGeometry(1, 24, 18);
    const ringGeo = new THREE.RingGeometry(1.38, 2.05, 48);
    const bhRingGeo = new THREE.RingGeometry(1.25, 2.4, 48);
    const selRingGeo = new THREE.RingGeometry(1.45, 1.58, 36);
    const tailGeo = new THREE.ConeGeometry(0.55, 1, 10, 1, true);
    tailGeo.translate(0, -0.5, 0);
    tailGeo.rotateX(Math.PI / 2);

    const meshPool = new Map(); // id -> { group, sphere, glow, ring, tail, trailLine, trailMat, selRing, light }
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);

    // Preview trajectory line + ghost sphere
    const previewGeo = new THREE.BufferGeometry();
    const previewLine = new THREE.Line(
      previewGeo,
      new THREE.LineDashedMaterial({ color: 0x22d3ee, dashSize: 10, gapSize: 7, transparent: true, opacity: 0.85 })
    );
    previewLine.visible = false;
    scene.add(previewLine);

    const ghostMesh = new THREE.Mesh(
      sphereGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6, wireframe: false })
    );
    ghostMesh.visible = false;
    scene.add(ghostMesh);

    // Raycaster & reusable vectors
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
      orbit.distance = Math.max(90, Math.min(4800, orbit.distance));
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

      let mat;
      if (body.type === 'blackhole') {
        mat = new THREE.MeshBasicMaterial({ color: 0x020617 });
      } else if (def.emissive) {
        mat = new THREE.MeshBasicMaterial({ color: body.color || def.color });
      } else {
        mat = new THREE.MeshStandardMaterial({
          color: body.color || def.color,
          roughness: body.type === 'gas' ? 0.55 : 0.72,
          metalness: body.type === 'asteroid' ? 0.25 : 0.08,
          emissive: body.type === 'habitable' ? 0x064e3b : 0x000000,
          emissiveIntensity: body.type === 'habitable' ? 0.35 : 0,
        });
      }

      const sphere = new THREE.Mesh(sphereGeo, mat);
      group.add(sphere);

      // Glow sprite
      const spriteColor = body.type === 'blackhole' ? '#f97316' : (body.color || def.color);
      const glowMat = new THREE.SpriteMaterial({
        map: getGlowTexture(spriteColor),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: def.emissive || body.type === 'blackhole' ? 0.92 : (def.atmosphere ? 0.55 : 0.28),
      });
      const glow = new THREE.Sprite(glowMat);
      group.add(glow);

      // Ring (for gas giant or black hole accretion disk)
      let ring = null;
      if (body.type === 'gas' || body.type === 'blackhole') {
        const isBh = body.type === 'blackhole';
        ring = new THREE.Mesh(
          isBh ? bhRingGeo : ringGeo,
          new THREE.MeshBasicMaterial({
            color: isBh ? 0xfb923c : 0xfde047,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: isBh ? 0.85 : 0.45,
          })
        );
        ring.rotation.x = Math.PI / 2 - 0.35;
        ring.rotation.z = 0.2;
        group.add(ring);
      }

      // Comet tail
      let tail = null;
      if (body.type === 'comet') {
        tail = new THREE.Mesh(
          tailGeo,
          new THREE.MeshBasicMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        scene.add(tail);
      }

      // Selection ring
      const selRing = new THREE.Mesh(
        selRingGeo,
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      selRing.visible = false;
      group.add(selRing);

      // Optional point light for stars
      let light = null;
      if (body.type === 'star' || body.type === 'red_giant' || body.type === 'neutron') {
        light = new THREE.PointLight(body.color || def.color, body.type === 'neutron' ? 1.15 : 1.5, 2200, 1.2);
        group.add(light);
      }

      // 3D Trail line
      const trailGeo = new THREE.BufferGeometry();
      const trailMat = new THREE.LineBasicMaterial({
        color: body.type === 'blackhole' ? 0xf97316 : (body.color || def.trailColor),
        transparent: true,
        opacity: 0.55,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      scene.add(trailLine);

      scene.add(group);
      return { group, sphere, glow, ring, tail, selRing, light, trailLine, trailGeo, trailMat, type: body.type };
    }

    function disposeEntry(entry) {
      scene.remove(entry.group);
      scene.remove(entry.trailLine);
      entry.trailGeo.dispose();
      entry.trailMat.dispose();
      if (entry.tail) scene.remove(entry.tail);
      if (entry.sphere.material) entry.sphere.material.dispose();
      if (entry.glow.material) entry.glow.material.dispose();
      if (entry.ring && entry.ring.material) entry.ring.material.dispose();
    }

    function syncBodies(bodies, selectedId, showTrails, showGrid, PHYSICS, shockwaves) {
      gridHelper.visible = Boolean(showGrid);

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

        const glowScale = def.emissive ? b.radius * 5.2 : (b.type === 'blackhole' ? b.radius * 4.4 : b.radius * 2.8);
        entry.glow.scale.set(glowScale, glowScale, 1);

        if (entry.ring) {
          entry.ring.scale.setScalar(b.radius);
          if (b.type === 'blackhole') entry.ring.rotation.z += 0.02;
        }

        entry.selRing.visible = b.id === selectedId;
        if (entry.selRing.visible) {
          entry.selRing.scale.setScalar(b.radius);
          entry.selRing.lookAt(cam.position);
        }

        // Comet tail away from nearest star
        if (entry.tail) {
          const star = PHYSICS.findNearestStar(b, bodies);
          if (star) {
            const dx = b.x - star.x;
            const dy = b.y - star.y;
            const dz = (b.z || 0) - (star.z || 0);
            const dist = Math.hypot(dx, dy, dz) || 1;
            const tailLen = Math.max(26, Math.min(95, 2800 / (dist + 60)));
            entry.tail.visible = true;
            entry.tail.position.set(b.x, b.z || 0, b.y);
            entry.tail.scale.set(b.radius * 1.4, b.radius * 1.4, tailLen);
            tmpVec.set(b.x + dx / dist * 10, (b.z || 0) + dz / dist * 10, b.y + dy / dist * 10);
            entry.tail.lookAt(tmpVec);
          } else {
            entry.tail.visible = false;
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
      });

      // Remove dead meshes
      for (const [id, entry] of meshPool.entries()) {
        if (!alive.has(id)) {
          disposeEntry(entry);
          meshPool.delete(id);
        }
      }

      // Sync shockwaves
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
        orbit.pitch = 0.56;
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
      orbit.pitch = Math.max(0.32, Math.min(0.75, orbit.pitch));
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
