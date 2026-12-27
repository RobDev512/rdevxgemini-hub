/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · MOTOR FÍSICO N-CUERPOS 3D (window.GRAVITY_PHYSICS)
 * - Integrador Velocity-Verlet 3D (x, y, z) con 4 sub-pasos y softening
 * - Fusiones con conservación de momento lineal 3D
 * - 10 tipos de cuerpos celestes + 8 sistemas + generadores dinámicos
 * =========================================================================
 */
window.GRAVITY_PHYSICS = (function () {
  'use strict';

  const DEFAULT_G = 1.0;
  const GRAVITY_SCALE = 120;
  const SOFTENING_SQ = 9;
  const SUB_STEPS = 4;

  const BODY_TYPES = {
    // Menores
    asteroid: {
      type: 'asteroid',
      name: 'Asteroide',
      category: 'minor',
      mass: 1,
      radius: 4,
      color: '#94a3b8',
      glow: 'rgba(148, 163, 184, 0.65)',
      trailColor: '#94a3b8',
    },
    comet: {
      type: 'comet',
      name: 'Cometa',
      category: 'minor',
      mass: 0.7,
      radius: 3.8,
      color: '#bae6fd',
      glow: 'rgba(125, 211, 252, 0.92)',
      trailColor: '#7dd3fc',
      cometTail: true,
    },
    moon: {
      type: 'moon',
      name: 'Luna',
      category: 'minor',
      mass: 2.2,
      radius: 4.8,
      color: '#cbd5e1',
      glow: 'rgba(203, 213, 225, 0.65)',
      trailColor: '#cbd5e1',
    },
    // Planetas
    rocky: {
      type: 'rocky',
      name: 'Rocoso',
      category: 'planets',
      mass: 12,
      radius: 7.5,
      color: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.78)',
      trailColor: '#38bdf8',
    },
    habitable: {
      type: 'habitable',
      name: 'Habitable',
      category: 'planets',
      mass: 15,
      radius: 8.2,
      color: '#34d399',
      glow: 'rgba(52, 211, 153, 0.85)',
      trailColor: '#34d399',
      atmosphere: true,
    },
    gas: {
      type: 'gas',
      name: 'Gaseoso',
      category: 'planets',
      mass: 55,
      radius: 13,
      color: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.78)',
      trailColor: '#fbbf24',
      rings: true,
    },
    // Estrellas / Extremos
    star: {
      type: 'star',
      name: 'Estrella',
      category: 'stars',
      mass: 1200,
      radius: 21,
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.92)',
      trailColor: '#fb923c',
      emissive: true,
    },
    red_giant: {
      type: 'red_giant',
      name: 'Gigante Roja',
      category: 'stars',
      mass: 1850,
      radius: 29,
      color: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.88)',
      trailColor: '#fb7185',
      emissive: true,
    },
    neutron: {
      type: 'neutron',
      name: 'Púlsar',
      category: 'stars',
      mass: 2400,
      radius: 11,
      color: '#a78bfa',
      glow: 'rgba(167, 139, 250, 0.96)',
      trailColor: '#c4b5fd',
      emissive: true,
    },
    blackhole: {
      type: 'blackhole',
      name: 'Agujero Negro',
      category: 'stars',
      mass: 5000,
      radius: 18,
      color: '#020617',
      glow: 'rgba(249, 115, 22, 0.96)',
      trailColor: '#f97316',
      accretion: true,
    },
  };

  let nextIdSeq = 1;

  function makeBody(opts) {
    const def = BODY_TYPES[opts.type] || BODY_TYPES.rocky;
    const mass = typeof opts.mass === 'number' && opts.mass > 0 ? opts.mass : def.mass;
    return {
      id: opts.id || `b_${Date.now()}_${nextIdSeq++}`,
      name: opts.name || def.name,
      type: def.type,
      x: opts.x || 0,
      y: opts.y || 0,
      z: opts.z || 0,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      vz: opts.vz || 0,
      mass,
      radius: opts.radius || radiusFromMass(mass, def.type),
      color: opts.color || def.color,
      pinned: Boolean(opts.pinned),
      trail: Array.isArray(opts.trail) ? opts.trail.slice(-140) : [],
    };
  }

  function radiusFromMass(mass, type) {
    const m = Math.max(0.25, mass);
    switch (type) {
      case 'blackhole': return Math.max(12, Math.min(34, 10 + Math.cbrt(m) * 0.48));
      case 'neutron': return Math.max(7.5, Math.min(18, 6.5 + Math.cbrt(m) * 0.34));
      case 'red_giant': return Math.max(19, Math.min(46, 14 + Math.cbrt(m) * 1.2));
      case 'star': return Math.max(14, Math.min(38, 10 + Math.cbrt(m) * 1.1));
      case 'gas': return Math.max(9, Math.min(24, 6.2 + Math.cbrt(m) * 1.8));
      case 'habitable': return Math.max(5.5, Math.min(17, 4.4 + Math.cbrt(m) * 1.55));
      case 'comet': return Math.max(3, Math.min(7, 3 + Math.cbrt(m) * 0.9));
      case 'moon': return Math.max(3.5, Math.min(9, 3.3 + Math.cbrt(m) * 1.1));
      case 'asteroid': return Math.max(2.8, Math.min(8, 2.8 + Math.cbrt(m) * 1.05));
      case 'rocky':
      default:
        return Math.max(4.5, Math.min(16, 3.8 + Math.cbrt(m) * 1.6));
    }
  }

  function findNearestStar(body, bodies) {
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < bodies.length; i += 1) {
      const other = bodies[i];
      if (other.id === body.id) continue;
      if (other.type !== 'star' && other.type !== 'red_giant' && other.type !== 'neutron' && other.type !== 'blackhole') continue;
      const d = Math.hypot(other.x - body.x, other.y - body.y, (other.z || 0) - (body.z || 0));
      const score = d / Math.sqrt(Math.max(1, other.mass));
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    return best;
  }

  function computeAccelerations(bodies, G) {
    const n = bodies.length;
    const ax = new Float64Array(n);
    const ay = new Float64Array(n);
    const az = new Float64Array(n);
    const effG = G * GRAVITY_SCALE;

    for (let i = 0; i < n; i += 1) {
      const bi = bodies[i];
      const biz = bi.z || 0;
      for (let j = i + 1; j < n; j += 1) {
        const bj = bodies[j];
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const dz = (bj.z || 0) - biz;
        const distSq = dx * dx + dy * dy + dz * dz + SOFTENING_SQ;
        const invDist = 1 / Math.sqrt(distSq);
        const invDist3 = invDist * invDist * invDist;
        const f = effG * invDist3;
        ax[i] += f * bj.mass * dx;
        ay[i] += f * bj.mass * dy;
        az[i] += f * bj.mass * dz;
        ax[j] -= f * bi.mass * dx;
        ay[j] -= f * bi.mass * dy;
        az[j] -= f * bi.mass * dz;
      }
    }
    return { ax, ay, az };
  }

  function upgradeMergedType(t1, t2, totalMass) {
    const priority = { asteroid: 1, comet: 1, moon: 2, rocky: 3, habitable: 3, gas: 4, star: 5, red_giant: 6, neutron: 7, blackhole: 8 };
    let winner = (priority[t1] || 0) >= (priority[t2] || 0) ? t1 : t2;
    if (winner !== 'blackhole' && winner !== 'neutron') {
      if (totalMass >= 4200) winner = 'blackhole';
      else if (totalMass >= 1700 && winner !== 'red_giant') winner = 'star';
      else if (totalMass >= 500) winner = winner === 'red_giant' ? 'red_giant' : 'star';
      else if (totalMass >= 40 && (winner === 'rocky' || winner === 'habitable')) winner = 'gas';
      else if (totalMass >= 8 && (winner === 'asteroid' || winner === 'comet' || winner === 'moon')) winner = 'rocky';
    }
    return winner;
  }

  function stepSimulation(bodies, dt, G, options) {
    const opts = options || {};
    const allowMerge = opts.merge !== false;
    const mergers = [];
    if (!bodies.length || dt <= 0) return { bodies, mergers };

    const h = dt / SUB_STEPS;
    let list = bodies;

    for (let s = 0; s < SUB_STEPS; s += 1) {
      const n = list.length;
      if (!n) break;
      const a0 = computeAccelerations(list, G);

      for (let i = 0; i < n; i += 1) {
        const b = list[i];
        if (b.pinned) continue;
        b.vx += a0.ax[i] * (h * 0.5);
        b.vy += a0.ay[i] * (h * 0.5);
        b.vz = (b.vz || 0) + a0.az[i] * (h * 0.5);
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z = (b.z || 0) + b.vz * h;
      }

      const a1 = computeAccelerations(list, G);

      for (let i = 0; i < n; i += 1) {
        const b = list[i];
        if (b.pinned) continue;
        b.vx += a1.ax[i] * (h * 0.5);
        b.vy += a1.ay[i] * (h * 0.5);
        b.vz = (b.vz || 0) + a1.az[i] * (h * 0.5);
      }

      if (allowMerge && list.length > 1) {
        const dead = new Set();
        for (let i = 0; i < list.length; i += 1) {
          if (dead.has(i)) continue;
          for (let j = i + 1; j < list.length; j += 1) {
            if (dead.has(j)) continue;
            const bi = list[i];
            const bj = list[j];
            const dx = bj.x - bi.x;
            const dy = bj.y - bi.y;
            const dz = (bj.z || 0) - (bi.z || 0);
            const dist = Math.hypot(dx, dy, dz);
            if (dist < (bi.radius + bj.radius) * 0.9) {
              const totalMass = bi.mass + bj.mass;
              const keeper = bi.pinned ? bi : (bj.pinned ? bj : (bi.mass >= bj.mass ? bi : bj));
              const absorbed = keeper === bi ? bj : bi;
              const deadIdx = absorbed === bj ? j : i;

              const newVx = (bi.vx * bi.mass + bj.vx * bj.mass) / totalMass;
              const newVy = (bi.vy * bi.mass + bj.vy * bj.mass) / totalMass;
              const newVz = ((bi.vz || 0) * bi.mass + (bj.vz || 0) * bj.mass) / totalMass;
              const newX = keeper.pinned ? keeper.x : (bi.x * bi.mass + bj.x * bj.mass) / totalMass;
              const newY = keeper.pinned ? keeper.y : (bi.y * bi.mass + bj.y * bj.mass) / totalMass;
              const newZ = keeper.pinned ? (keeper.z || 0) : ((bi.z || 0) * bi.mass + (bj.z || 0) * bj.mass) / totalMass;
              const newType = upgradeMergedType(bi.type, bj.type, totalMass);
              const def = BODY_TYPES[newType] || BODY_TYPES.rocky;

              keeper.x = newX;
              keeper.y = newY;
              keeper.z = newZ;
              if (!keeper.pinned) {
                keeper.vx = newVx;
                keeper.vy = newVy;
                keeper.vz = newVz;
              }
              keeper.mass = totalMass;
              if (newType !== keeper.type) {
                keeper.type = newType;
                keeper.color = def.color;
              }
              keeper.radius = radiusFromMass(totalMass, keeper.type);

              mergers.push({
                x: absorbed.x,
                y: absorbed.y,
                z: absorbed.z || 0,
                mass: totalMass,
                color: absorbed.color,
                radius: Math.max(8, absorbed.radius * 2.4),
              });

              dead.add(deadIdx);
              if (deadIdx === i) break;
            }
          }
        }
        if (dead.size) {
          list = list.filter((_, idx) => !dead.has(idx));
        }
      }
    }

    return { bodies: list, mergers };
  }

  function computeCircularVelocity(x, y, z, bodies, G) {
    const pz = typeof z === 'number' ? z : 0;
    // Backward-compatible signature if caller passed (x, y, bodies, G)
    let list = bodies;
    let grav = G;
    let posZ = pz;
    if (Array.isArray(z)) {
      list = z;
      grav = bodies;
      posZ = 0;
    }
    if (!list || !list.length) return { vx: 0, vy: 0, vz: 0, dominant: null };
    let best = null;
    let bestPull = -1;
    list.forEach((b) => {
      const dx = x - b.x;
      const dy = y - b.y;
      const dz = posZ - (b.z || 0);
      const r2 = dx * dx + dy * dy + dz * dz + SOFTENING_SQ;
      const pull = b.mass / r2;
      if (pull > bestPull) {
        bestPull = pull;
        best = b;
      }
    });
    if (!best) return { vx: 0, vy: 0, vz: 0, dominant: null };
    const dx = x - best.x;
    const dy = y - best.y;
    const r = Math.hypot(dx, dy);
    if (r < 4) return { vx: best.vx, vy: best.vy, vz: best.vz || 0, dominant: best };
    const speed = Math.sqrt((grav * GRAVITY_SCALE * best.mass) / Math.sqrt(r * r + SOFTENING_SQ));
    const tx = -dy / r;
    const ty = dx / r;
    return {
      vx: best.vx + tx * speed,
      vy: best.vy + ty * speed,
      vz: best.vz || 0,
      dominant: best,
    };
  }

  function predictTrajectory(candidate, bodies, G, steps, dt) {
    const numSteps = steps || 95;
    const stepDt = dt || 0.032;
    const clones = bodies.map((b) => ({
      x: b.x,
      y: b.y,
      z: b.z || 0,
      vx: b.vx,
      vy: b.vy,
      vz: b.vz || 0,
      mass: b.mass,
      radius: b.radius,
      pinned: b.pinned,
      type: b.type,
      color: b.color,
    }));
    const cand = {
      x: candidate.x,
      y: candidate.y,
      z: candidate.z || 0,
      vx: candidate.vx,
      vy: candidate.vy,
      vz: candidate.vz || 0,
      mass: candidate.mass,
      radius: candidate.radius || radiusFromMass(candidate.mass, candidate.type),
      pinned: false,
      type: candidate.type,
      color: candidate.color,
    };
    clones.push(cand);

    const points = [{ x: cand.x, y: cand.y, z: cand.z }];
    let sim = clones;
    for (let i = 0; i < numSteps; i += 1) {
      const res = stepSimulation(sim, stepDt, G, { merge: false });
      sim = res.bodies;
      points.push({ x: cand.x, y: cand.y, z: cand.z });
    }
    return points;
  }

  function orbitalSpeed(centralMass, r, G) {
    const effG = (G == null ? DEFAULT_G : G) * GRAVITY_SCALE;
    return Math.sqrt((effG * centralMass) / Math.sqrt(r * r + SOFTENING_SQ));
  }

  function zeroNetMomentum(bodies) {
    if (!bodies.length) return bodies;
    let totalM = 0, px = 0, py = 0, pz = 0;
    bodies.forEach((b) => {
      if (b.pinned) return;
      totalM += b.mass;
      px += b.mass * b.vx;
      py += b.mass * b.vy;
      pz += b.mass * (b.vz || 0);
    });
    if (totalM <= 0) return bodies;
    const vx0 = px / totalM;
    const vy0 = py / totalM;
    const vz0 = pz / totalM;
    bodies.forEach((b) => {
      if (b.pinned) return;
      b.vx -= vx0;
      b.vy -= vy0;
      b.vz = (b.vz || 0) - vz0;
    });
    return bodies;
  }

  function computeKeplerOrbitPoints(body, bodies, G, segments) {
    if (!body || body.pinned || !bodies || bodies.length < 2) return null;
    // Choose the dominant massive parent exerting strongest pull
    let parent = null;
    let bestPull = -1;
    for (let i = 0; i < bodies.length; i += 1) {
      const other = bodies[i];
      if (other.id === body.id || other.mass <= body.mass * 2.4) continue;
      const dx = body.x - other.x;
      const dy = body.y - other.y;
      const dz = (body.z || 0) - (other.z || 0);
      const r2 = dx * dx + dy * dy + dz * dz + SOFTENING_SQ;
      const pull = other.mass / r2;
      if (pull > bestPull) {
        bestPull = pull;
        parent = other;
      }
    }
    if (!parent) return null;

    const mu = (G == null ? DEFAULT_G : G) * GRAVITY_SCALE * (parent.mass + body.mass);
    const rx = body.x - parent.x;
    const ry = body.y - parent.y;
    const rz = (body.z || 0) - (parent.z || 0);
    const vx = body.vx - parent.vx;
    const vy = body.vy - parent.vy;
    const vz = (body.vz || 0) - (parent.vz || 0);

    const r = Math.hypot(rx, ry, rz);
    const v2 = vx * vx + vy * vy + vz * vz;
    if (r < 2 || mu <= 0) return null;

    // Specific angular momentum h = r x v
    const hx = ry * vz - rz * vy;
    const hy = rz * vx - rx * vz;
    const hz = rx * vy - ry * vx;
    const hMag = Math.hypot(hx, hy, hz);
    if (hMag < 1e-3) return null;

    // Specific orbital energy eps = v^2 / 2 - mu / r
    const eps = v2 * 0.5 - mu / r;
    if (eps >= -1e-4) return null; // Parabolic / hyperbolic (unbound)

    const a = -mu / (2 * eps);
    if (!Number.isFinite(a) || a <= 0 || a > 4200) return null;

    // Eccentricity vector eVec = (v x h) / mu - r / |r|
    const ex = (vy * hz - vz * hy) / mu - rx / r;
    const ey = (vz * hx - vx * hz) / mu - ry / r;
    const ez = (vx * hy - vy * hx) / mu - rz / r;
    const e = Math.hypot(ex, ey, ez);
    if (!Number.isFinite(e) || e >= 0.96) return null;

    const b = a * Math.sqrt(Math.max(0.0001, 1 - e * e));

    // Orthonormal basis (P, Q) in orbital plane
    let px, py, pz;
    if (e > 0.008) {
      px = ex / e; py = ey / e; pz = ez / e;
    } else {
      px = rx / r; py = ry / r; pz = rz / r;
    }
    const nx = hx / hMag;
    const ny = hy / hMag;
    const nz = hz / hMag;
    // Q = n x P
    const qx = ny * pz - nz * py;
    const qy = nz * px - nx * pz;
    const qz = nx * py - ny * px;

    const count = segments || 72;
    const pts = [];
    for (let i = 0; i <= count; i += 1) {
      const E = (i / count) * Math.PI * 2;
      const cE = Math.cos(E) - e;
      const sE = Math.sin(E);
      pts.push({
        x: parent.x + a * cE * px + b * sE * qx,
        y: parent.y + a * cE * py + b * sE * qy,
        z: (parent.z || 0) + a * cE * pz + b * sE * qz,
      });
    }
    return pts;
  }

  function findMostMassive(bodies) {
    let best = null;
    bodies.forEach((b) => {
      if (!best || b.mass > best.mass) best = b;
    });
    return best;
  }

  function spawnAsteroidBelt(bodies, G, is3D) {
    const anchor = findMostMassive(bodies) || { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mass: 2000, radius: 20 };
    const created = [];
    const count = 14;
    const baseR = Math.max(120, anchor.radius * 7.5 + 80);
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.28;
      const r = baseR + (Math.random() - 0.5) * 70;
      const v = orbitalSpeed(anchor.mass, r, G) * (0.96 + Math.random() * 0.08);
      const zOff = is3D ? (Math.random() - 0.5) * 38 : 0;
      const vzOff = is3D ? (Math.random() - 0.5) * 16 : 0;
      created.push(makeBody({
        name: `Asteroide ${i + 1}`,
        type: i % 5 === 0 ? 'moon' : 'asteroid',
        mass: 0.7 + Math.random() * 1.4,
        x: anchor.x + Math.cos(ang) * r,
        y: anchor.y + Math.sin(ang) * r,
        z: (anchor.z || 0) + zOff,
        vx: anchor.vx - Math.sin(ang) * v,
        vy: anchor.vy + Math.cos(ang) * v,
        vz: (anchor.vz || 0) + vzOff,
      }));
    }
    return created;
  }

  function spawnCometShower(bodies, G, is3D) {
    const anchor = findMostMassive(bodies) || { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mass: 2000, radius: 20 };
    const created = [];
    const count = 6;
    for (let i = 0; i < count; i += 1) {
      const ang = Math.PI * 0.15 + (Math.random() - 0.5) * 1.1 + i * 0.45;
      const r = 340 + Math.random() * 160;
      const v = orbitalSpeed(anchor.mass, r, G) * (0.52 + Math.random() * 0.22); // Eccentric dive!
      const zOff = is3D ? (Math.random() - 0.5) * 150 : 0;
      const vzOff = is3D ? -Math.sign(zOff || 1) * (20 + Math.random() * 35) : 0;
      created.push(makeBody({
        name: `Cometa C-${Math.floor(Math.random() * 90 + 10)}`,
        type: 'comet',
        mass: 0.6 + Math.random() * 0.5,
        x: anchor.x + Math.cos(ang) * r,
        y: anchor.y + Math.sin(ang) * r,
        z: (anchor.z || 0) + zOff,
        vx: anchor.vx - Math.sin(ang) * v,
        vy: anchor.vy + Math.cos(ang) * v,
        vz: (anchor.vz || 0) + vzOff,
      }));
    }
    return created;
  }

  function buildPreset(id) {
    switch (id) {
      case 'binary_stars': {
        const mStar = 1100;
        const sep = 150;
        const vBin = Math.sqrt((GRAVITY_SCALE * mStar) / (4 * (sep / 2))) * 0.72;
        const mTotal = mStar * 2;
        return zeroNetMomentum([
          makeBody({ id: 'bs_1', name: 'Alfa', type: 'star', mass: mStar, x: -sep / 2, y: 0, z: 0, vx: 0, vy: -vBin, vz: 0, color: '#fb923c' }),
          makeBody({ id: 'bs_2', name: 'Beta', type: 'star', mass: mStar, x: sep / 2, y: 0, z: 0, vx: 0, vy: vBin, vz: 0, color: '#38bdf8' }),
          makeBody({ id: 'bs_p1', name: 'Tatooine', type: 'habitable', mass: 14, x: 0, y: 265, z: 18, vx: orbitalSpeed(mTotal, 265), vy: 0, vz: -18, color: '#34d399' }),
          makeBody({ id: 'bs_p2', name: 'Gaseoso', type: 'gas', mass: 52, x: -395, y: 0, z: -26, vx: 0, vy: -orbitalSpeed(mTotal, 395), vz: 20, color: '#fbbf24' }),
        ]);
      }
      case 'figure_eight': {
        const scale = 190;
        const m = 420;
        const vScale = Math.sqrt((GRAVITY_SCALE * m) / scale);
        return [
          makeBody({ id: 'f8_1', name: 'Cuerpo A', type: 'star', mass: m, radius: 14, x: -0.97000436 * scale, y: 0.24308753 * scale, z: 0, vx: 0.466203685 * vScale, vy: 0.43236573 * vScale, vz: 0, color: '#22d3ee' }),
          makeBody({ id: 'f8_2', name: 'Cuerpo B', type: 'star', mass: m, radius: 14, x: 0.97000436 * scale, y: -0.24308753 * scale, z: 0, vx: 0.466203685 * vScale, vy: 0.43236573 * vScale, vz: 0, color: '#fb923c' }),
          makeBody({ id: 'f8_3', name: 'Cuerpo C', type: 'star', mass: m, radius: 14, x: 0, y: 0, z: 0, vx: -0.93240737 * vScale, vy: -0.86473146 * vScale, vz: 0, color: '#a78bfa' }),
        ];
      }
      case 'blackhole_accretion': {
        const mBh = 5000;
        const bodies = [
          makeBody({ id: 'bh_0', name: 'Sagitario A*', type: 'blackhole', mass: mBh, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, pinned: true }),
        ];
        const count = 20;
        const colors = ['#fbbf24', '#fb923c', '#f43f5e', '#38bdf8', '#a78bfa'];
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.14;
          const r = 105 + (i % 5) * 44;
          const v = orbitalSpeed(mBh, r) * (0.97 + ((i % 3) - 1) * 0.03);
          const tilt = Math.sin(angle * 2) * 28;
          const isGas = i % 6 === 0;
          bodies.push(makeBody({
            id: `bh_d_${i}`,
            name: isGas ? `Nube ${i + 1}` : `Fragmento ${i + 1}`,
            type: isGas ? 'rocky' : 'asteroid',
            mass: isGas ? 6 : 1.5,
            x: Math.cos(angle) * r,
            y: Math.sin(angle) * r,
            z: tilt,
            vx: -Math.sin(angle) * v,
            vy: Math.cos(angle) * v,
            vz: -Math.cos(angle * 2) * 22,
            color: colors[i % colors.length],
          }));
        }
        return bodies;
      }
      case 'galaxy_clash': {
        const mS = 900;
        const bodies = [
          makeBody({ id: 'gc_s1', name: 'Sol I', type: 'star', mass: mS, x: -250, y: -90, z: -40, vx: 110, vy: 22, vz: 14, color: '#fb923c' }),
          makeBody({ id: 'gc_s2', name: 'Sol II', type: 'red_giant', mass: mS, x: 250, y: 90, z: 40, vx: -110, vy: -22, vz: -14, color: '#f43f5e' }),
        ];
        const radii = [70, 115, 160];
        radii.forEach((r, idx) => {
          const v = orbitalSpeed(mS, r);
          const ang = idx * 2.1;
          bodies.push(makeBody({
            id: `gc_a_${idx}`,
            name: `A-${idx + 1}`,
            type: idx === 2 ? 'gas' : 'rocky',
            mass: idx === 2 ? 32 : 8,
            x: -250 + Math.cos(ang) * r,
            y: -90 + Math.sin(ang) * r,
            z: -40 + (idx - 1) * 16,
            vx: 110 - Math.sin(ang) * v,
            vy: 22 + Math.cos(ang) * v,
            vz: 14,
            color: '#fbbf24',
          }));
          bodies.push(makeBody({
            id: `gc_b_${idx}`,
            name: `B-${idx + 1}`,
            type: idx === 2 ? 'gas' : 'habitable',
            mass: idx === 2 ? 32 : 10,
            x: 250 - Math.cos(ang) * r,
            y: 90 - Math.sin(ang) * r,
            z: 40 - (idx - 1) * 18,
            vx: -110 + Math.sin(ang) * v,
            vy: -22 - Math.cos(ang) * v,
            vz: -14,
            color: '#67e8f9',
          }));
        });
        return bodies;
      }
      case 'gas_moons': {
        const mGas = 1400;
        return [
          makeBody({ id: 'gm_0', name: 'Saturno X', type: 'gas', mass: mGas, radius: 24, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, pinned: true, color: '#fbbf24' }),
          makeBody({ id: 'gm_1', name: 'Ío', type: 'moon', mass: 6, x: 95, y: 0, z: 0, vx: 0, vy: orbitalSpeed(mGas, 95), vz: 10, color: '#facc15' }),
          makeBody({ id: 'gm_2', name: 'Europa', type: 'habitable', mass: 9, x: 0, y: -148, z: 12, vx: orbitalSpeed(mGas, 148), vy: 0, vz: -12, color: '#7dd3fc' }),
          makeBody({ id: 'gm_3', name: 'Ganímedes', type: 'moon', mass: 14, x: -215, y: 0, z: -18, vx: 0, vy: -orbitalSpeed(mGas, 215), vz: 18, color: '#94a3b8' }),
          makeBody({ id: 'gm_4', name: 'Titán', type: 'rocky', mass: 18, x: 0, y: 290, z: 22, vx: -orbitalSpeed(mGas, 290), vy: 0, vz: -14, color: '#fb923c' }),
          makeBody({ id: 'gm_c1', name: 'Halley', type: 'comet', mass: 0.7, x: 260, y: 210, z: 45, vx: -orbitalSpeed(mGas, 330) * 0.58, vy: orbitalSpeed(mGas, 330) * 0.35, vz: -22 }),
        ];
      }
      case 'pulsar_dance': {
        const mN = 2400;
        const mS = 950;
        const rSep = 200;
        const vN = orbitalSpeed(mS, rSep) * 0.36;
        const vS = orbitalSpeed(mN, rSep) * 0.64;
        return [
          makeBody({ id: 'pd_n', name: 'Púlsar', type: 'neutron', mass: mN, x: -70, y: 0, z: 0, vx: 0, vy: -vN, vz: 0 }),
          makeBody({ id: 'pd_s', name: 'Gigante Roja', type: 'red_giant', mass: mS, radius: 22, x: 130, y: 0, z: 0, vx: 0, vy: vS, vz: 0 }),
          makeBody({ id: 'pd_p1', name: 'Órbita Alta', type: 'habitable', mass: 12, x: 0, y: -330, z: 45, vx: orbitalSpeed(mN + mS, 330), vy: 0, vz: -28 }),
          makeBody({ id: 'pd_c1', name: 'Cometa X', type: 'comet', mass: 0.8, x: 350, y: 120, z: 70, vx: -60, vy: -orbitalSpeed(mN + mS, 370) * 0.72, vz: -30 }),
        ];
      }
      case 'empty_space':
        return [];
      case 'solar_full': {
        const mSun = 8000;
        const rEarth = 235;
        const mEarth = 62;
        const vEarth = orbitalSpeed(mSun + mEarth, rEarth);
        const dMoon = 13.5; // ~42% of Earth's Hill radius (~32.2)
        const vMoonRel = Math.sqrt((GRAVITY_SCALE * (mEarth + 0.08) * dMoon * dMoon) / Math.pow(dMoon * dMoon + SOFTENING_SQ, 1.5));
        return zeroNetMomentum([
          makeBody({ id: 'sf_sun', name: 'Sol', type: 'star', mass: mSun, radius: 22, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }),
          makeBody({ id: 'sf_mer', name: 'Mercurio', type: 'asteroid', mass: 0.4, radius: 3.6, x: 85, y: 0, z: 3, vx: 0, vy: orbitalSpeed(mSun + 0.4, 85), vz: -4, color: '#cbd5e1' }),
          makeBody({ id: 'sf_ven', name: 'Venus', type: 'rocky', mass: 1.5, radius: 5.8, x: -145, y: 0, z: -4, vx: 0, vy: -orbitalSpeed(mSun + 1.5, 145), vz: 4, color: '#fde047' }),
          makeBody({ id: 'sf_ear', name: 'Tierra', type: 'habitable', mass: mEarth, radius: 6.8, x: 0, y: -rEarth, z: 0, vx: vEarth, vy: 0, vz: 0, color: '#38bdf8' }),
          makeBody({ id: 'sf_mon', name: 'Luna', type: 'moon', mass: 0.08, radius: 2.0, x: 0, y: -(rEarth + dMoon), z: 0, vx: vEarth + vMoonRel, vy: 0, vz: 0, color: '#e2e8f0' }),
          makeBody({ id: 'sf_mar', name: 'Marte', type: 'rocky', mass: 1.0, radius: 5.2, x: 305, y: 0, z: 6, vx: 0, vy: orbitalSpeed(mSun + 1.0, 305), vz: -5, color: '#f87171' }),
          makeBody({ id: 'sf_jup', name: 'Júpiter', type: 'gas', mass: 24, radius: 13.5, x: -395, y: 0, z: -10, vx: 0, vy: -orbitalSpeed(mSun + 24, 395), vz: 5, color: '#fb923c' }),
          makeBody({ id: 'sf_sat', name: 'Saturno', type: 'gas', mass: 18, radius: 11.8, x: 0, y: 495, z: 12, vx: -orbitalSpeed(mSun + 18, 495), vy: 0, vz: -4, color: '#fbbf24' }),
          makeBody({ id: 'sf_ura', name: 'Urano', type: 'rocky', mass: 6, radius: 8.8, x: 590, y: 0, z: -14, vx: 0, vy: orbitalSpeed(mSun + 6, 590), vz: 4, color: '#67e8f9' }),
          makeBody({ id: 'sf_nep', name: 'Neptuno', type: 'rocky', mass: 7, radius: 8.8, x: -685, y: 0, z: 16, vx: 0, vy: -orbitalSpeed(mSun + 7, 685), vz: -4, color: '#3b82f6' }),
          makeBody({ id: 'sf_plu', name: 'Plutón', type: 'moon', mass: 0.2, radius: 3.2, x: 0, y: -775, z: 65, vx: orbitalSpeed(mSun + 0.2, 775), vy: 0, vz: -12, color: '#cbd5e1' }),
        ]);
      }
      case 'solar_mini':
      default: {
        const mSun = 6000;
        const rEarth = 270;
        const mEarth = 32;
        const vEarth = orbitalSpeed(mSun + mEarth, rEarth);
        const dMoon = 14.5; // ~44% of Earth's Hill radius (~32.7), clear of radii (8.5+2.4=10.9)
        const vMoonRel = orbitalSpeed(mEarth + 0.12, dMoon);
        return zeroNetMomentum([
          makeBody({ id: 'sm_sun', name: 'Sol', type: 'star', mass: mSun, radius: 23, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }),
          makeBody({ id: 'sm_mer', name: 'Mercurio', type: 'asteroid', mass: 0.6, radius: 4.5, x: 105, y: 0, z: 4, vx: 0, vy: orbitalSpeed(mSun + 0.6, 105), vz: -6, color: '#cbd5e1' }),
          makeBody({ id: 'sm_ven', name: 'Venus', type: 'rocky', mass: 2.2, radius: 7, x: -175, y: 0, z: -6, vx: 0, vy: -orbitalSpeed(mSun + 2.2, 175), vz: 6, color: '#fde047' }),
          makeBody({ id: 'sm_ear', name: 'Tierra', type: 'habitable', mass: mEarth, radius: 8.5, x: 0, y: -rEarth, z: 0, vx: vEarth, vy: 0, vz: 0, color: '#38bdf8' }),
          makeBody({ id: 'sm_mon', name: 'Luna', type: 'moon', mass: 0.12, radius: 2.4, x: 0, y: -(rEarth + dMoon), z: 0, vx: vEarth + vMoonRel, vy: 0, vz: 0, color: '#e2e8f0' }),
          makeBody({ id: 'sm_mar', name: 'Marte', type: 'rocky', mass: 1.4, radius: 6.5, x: 370, y: 0, z: 12, vx: 0, vy: orbitalSpeed(mSun + 1.4, 370), vz: -8, color: '#f87171' }),
          makeBody({ id: 'sm_jup', name: 'Júpiter', type: 'gas', mass: 32, radius: 14.5, x: -500, y: 0, z: -18, vx: 0, vy: -orbitalSpeed(mSun + 32, 500), vz: 8, color: '#fbbf24' }),
          makeBody({ id: 'sm_com', name: 'Cometa', type: 'comet', mass: 0.25, radius: 3.4, x: 520, y: 0, z: 85, vx: 0, vy: orbitalSpeed(mSun, 520) * 0.72, vz: 28 }),
        ]);
      }
    }
  }

  const PRESETS = {
    solar_mini: { id: 'solar_mini', name: 'Sistema Solar Mini', desc: 'Estrella, planetas, Luna y un cometa' },
    solar_full: { id: 'solar_full', name: 'Sistema Solar Completo', desc: 'Sol, los 8 planetas, Luna y Plutón' },
    binary_stars: { id: 'binary_stars', name: 'Estrellas Binarias', desc: 'Dos estrellas con planetas circumbinarios' },
    figure_eight: { id: 'figure_eight', name: 'Coreografía 3 Cuerpos (Figura 8)', desc: 'Solución clásica periódica de tres masas' },
    blackhole_accretion: { id: 'blackhole_accretion', name: 'Agujero Negro y Disco', desc: '20 cuerpos orbitando un disco 3D inclinado' },
    galaxy_clash: { id: 'galaxy_clash', name: 'Encuentro de Sistemas', desc: 'Sol + Gigante Roja en rumbo de colisión' },
    gas_moons: { id: 'gas_moons', name: 'Gigante con Lunas', desc: 'Gigante con anillos, 4 lunas y cometa Halley' },
    pulsar_dance: { id: 'pulsar_dance', name: 'Danza de Neutrones', desc: 'Púlsar masivo, Gigante Roja y cometa' },
    empty_space: { id: 'empty_space', name: 'Espacio Vacío (Lienzo Libre)', desc: 'Empieza desde cero en 2D o 3D' },
  };

  return {
    DEFAULT_G,
    GRAVITY_SCALE,
    SOFTENING_SQ,
    BODY_TYPES,
    PRESETS,
    makeBody,
    radiusFromMass,
    findNearestStar,
    computeCircularVelocity,
    computeKeplerOrbitPoints,
    stepSimulation,
    predictTrajectory,
    spawnAsteroidBelt,
    spawnCometShower,
    buildPreset,
  };
})();
