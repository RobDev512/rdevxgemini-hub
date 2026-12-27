/**
 * =========================================================================
 * SANDBOX DE GRAVEDAD · MOTOR FÍSICO N-CUERPOS (window.GRAVITY_PHYSICS)
 * - Integrador Velocity-Verlet con 4 sub-pasos y softening anti-singularidad
 * - Fusiones con conservación de momento lineal
 * - 6 tipos de cuerpos celestes + 8 sistemas preconfigurados
 * =========================================================================
 */
window.GRAVITY_PHYSICS = (function () {
  'use strict';

  const DEFAULT_G = 1.0;
  const GRAVITY_SCALE = 120; // Scales UI G=1.0 to visually pleasing orbital speeds
  const SOFTENING_SQ = 36;
  const SUB_STEPS = 4;

  const BODY_TYPES = {
    asteroid: {
      type: 'asteroid',
      name: 'Asteroide',
      mass: 1,
      radius: 4,
      color: '#94a3b8',
      glow: 'rgba(148, 163, 184, 0.65)',
      trailColor: '#94a3b8',
    },
    rocky: {
      type: 'rocky',
      name: 'Rocoso',
      mass: 12,
      radius: 7.5,
      color: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.78)',
      trailColor: '#38bdf8',
    },
    gas: {
      type: 'gas',
      name: 'Gaseoso',
      mass: 55,
      radius: 13,
      color: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.78)',
      trailColor: '#fbbf24',
      rings: true,
    },
    star: {
      type: 'star',
      name: 'Estrella',
      mass: 1200,
      radius: 22,
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.92)',
      trailColor: '#fb923c',
      emissive: true,
    },
    neutron: {
      type: 'neutron',
      name: 'Neutrones',
      mass: 2400,
      radius: 12,
      color: '#a78bfa',
      glow: 'rgba(167, 139, 250, 0.96)',
      trailColor: '#a78bfa',
      emissive: true,
    },
    blackhole: {
      type: 'blackhole',
      name: 'Agujero Negro',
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
    const body = {
      id: opts.id || `b_${Date.now()}_${nextIdSeq++}`,
      name: opts.name || def.name,
      type: def.type,
      x: opts.x || 0,
      y: opts.y || 0,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      mass,
      radius: opts.radius || radiusFromMass(mass, def.type),
      color: opts.color || def.color,
      pinned: Boolean(opts.pinned),
      trail: Array.isArray(opts.trail) ? opts.trail.slice(-140) : [],
    };
    return body;
  }

  function radiusFromMass(mass, type) {
    const m = Math.max(0.25, mass);
    switch (type) {
      case 'blackhole': return Math.max(12, Math.min(34, 10 + Math.cbrt(m) * 0.48));
      case 'neutron': return Math.max(8, Math.min(20, 7 + Math.cbrt(m) * 0.36));
      case 'star': return Math.max(14, Math.min(40, 10 + Math.cbrt(m) * 1.15));
      case 'gas': return Math.max(9, Math.min(24, 6.2 + Math.cbrt(m) * 1.8));
      case 'asteroid': return Math.max(3, Math.min(8, 3 + Math.cbrt(m) * 1.1));
      case 'rocky':
      default:
        return Math.max(4.5, Math.min(16, 3.8 + Math.cbrt(m) * 1.65));
    }
  }

  function computeAccelerations(bodies, G) {
    const n = bodies.length;
    const ax = new Float64Array(n);
    const ay = new Float64Array(n);
    const effG = G * GRAVITY_SCALE;

    for (let i = 0; i < n; i += 1) {
      const bi = bodies[i];
      for (let j = i + 1; j < n; j += 1) {
        const bj = bodies[j];
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const distSq = dx * dx + dy * dy + SOFTENING_SQ;
        const invDist = 1 / Math.sqrt(distSq);
        const invDist3 = invDist * invDist * invDist;
        const f = effG * invDist3;
        ax[i] += f * bj.mass * dx;
        ay[i] += f * bj.mass * dy;
        ax[j] -= f * bi.mass * dx;
        ay[j] -= f * bi.mass * dy;
      }
    }
    return { ax, ay };
  }

  function upgradeMergedType(t1, t2, totalMass) {
    const priority = { asteroid: 1, rocky: 2, gas: 3, star: 4, neutron: 5, blackhole: 6 };
    let winner = (priority[t1] || 0) >= (priority[t2] || 0) ? t1 : t2;
    if (winner !== 'blackhole' && winner !== 'neutron') {
      if (totalMass >= 4200) winner = 'blackhole';
      else if (totalMass >= 500) winner = 'star';
      else if (totalMass >= 40 && winner === 'rocky') winner = 'gas';
      else if (totalMass >= 8 && winner === 'asteroid') winner = 'rocky';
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

      // Velocity-Verlet half-kick + drift
      for (let i = 0; i < n; i += 1) {
        const b = list[i];
        if (b.pinned) continue;
        b.vx += a0.ax[i] * (h * 0.5);
        b.vy += a0.ay[i] * (h * 0.5);
        b.x += b.vx * h;
        b.y += b.vy * h;
      }

      const a1 = computeAccelerations(list, G);

      // Second half-kick
      for (let i = 0; i < n; i += 1) {
        const b = list[i];
        if (b.pinned) continue;
        b.vx += a1.ax[i] * (h * 0.5);
        b.vy += a1.ay[i] * (h * 0.5);
      }

      // Pairwise collision mergers conserving linear momentum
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
            const dist = Math.hypot(dx, dy);
            if (dist < (bi.radius + bj.radius) * 0.9) {
              const totalMass = bi.mass + bj.mass;
              const keeper = bi.pinned ? bi : (bj.pinned ? bj : (bi.mass >= bj.mass ? bi : bj));
              const absorbed = keeper === bi ? bj : bi;
              const deadIdx = absorbed === bj ? j : i;

              const newVx = (bi.vx * bi.mass + bj.vx * bj.mass) / totalMass;
              const newVy = (bi.vy * bi.mass + bj.vy * bj.mass) / totalMass;
              const newX = keeper.pinned ? keeper.x : (bi.x * bi.mass + bj.x * bj.mass) / totalMass;
              const newY = keeper.pinned ? keeper.y : (bi.y * bi.mass + bj.y * bj.mass) / totalMass;
              const newType = upgradeMergedType(bi.type, bj.type, totalMass);
              const def = BODY_TYPES[newType] || BODY_TYPES.rocky;

              keeper.x = newX;
              keeper.y = newY;
              if (!keeper.pinned) {
                keeper.vx = newVx;
                keeper.vy = newVy;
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

  function computeCircularVelocity(x, y, bodies, G) {
    if (!bodies.length) return { vx: 0, vy: 0, dominant: null };
    // Pick body with highest gravitational acceleration pull at (x, y)
    let best = null;
    let bestPull = -1;
    bodies.forEach((b) => {
      const dx = x - b.x;
      const dy = y - b.y;
      const r2 = dx * dx + dy * dy + SOFTENING_SQ;
      const pull = b.mass / r2;
      if (pull > bestPull) {
        bestPull = pull;
        best = b;
      }
    });
    if (!best) return { vx: 0, vy: 0, dominant: null };
    const dx = x - best.x;
    const dy = y - best.y;
    const r = Math.hypot(dx, dy);
    if (r < 4) return { vx: best.vx, vy: best.vy, dominant: best };
    const speed = Math.sqrt((G * GRAVITY_SCALE * best.mass) / Math.sqrt(r * r + SOFTENING_SQ));
    // Tangential counter-clockwise vector
    const tx = -dy / r;
    const ty = dx / r;
    return {
      vx: best.vx + tx * speed,
      vy: best.vy + ty * speed,
      dominant: best,
    };
  }

  function predictTrajectory(candidate, bodies, G, steps, dt) {
    const numSteps = steps || 95;
    const stepDt = dt || 0.032;
    const clones = bodies.map((b) => ({
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      mass: b.mass,
      radius: b.radius,
      pinned: b.pinned,
      type: b.type,
      color: b.color,
      isCand: false,
    }));
    const cand = {
      x: candidate.x,
      y: candidate.y,
      vx: candidate.vx,
      vy: candidate.vy,
      mass: candidate.mass,
      radius: candidate.radius || radiusFromMass(candidate.mass, candidate.type),
      pinned: false,
      type: candidate.type,
      color: candidate.color,
      isCand: true,
    };
    clones.push(cand);

    const points = [{ x: cand.x, y: cand.y }];
    let sim = clones;
    for (let i = 0; i < numSteps; i += 1) {
      const res = stepSimulation(sim, stepDt, G, { merge: false });
      sim = res.bodies;
      points.push({ x: cand.x, y: cand.y });
    }
    return points;
  }

  function orbitalSpeed(centralMass, r, G) {
    const effG = (G == null ? DEFAULT_G : G) * GRAVITY_SCALE;
    return Math.sqrt((effG * centralMass) / Math.sqrt(r * r + SOFTENING_SQ));
  }

  function buildPreset(id) {
    switch (id) {
      case 'binary_stars': {
        const mStar = 1100;
        const sep = 150;
        const vBin = Math.sqrt((GRAVITY_SCALE * mStar) / (4 * (sep / 2))) * 0.72;
        const mTotal = mStar * 2;
        return [
          makeBody({ id: 'bs_1', name: 'Alfa', type: 'star', mass: mStar, x: -sep / 2, y: 0, vx: 0, vy: -vBin, color: '#fb923c' }),
          makeBody({ id: 'bs_2', name: 'Beta', type: 'star', mass: mStar, x: sep / 2, y: 0, vx: 0, vy: vBin, color: '#38bdf8' }),
          makeBody({ id: 'bs_p1', name: 'Tatooine', type: 'rocky', mass: 12, x: 0, y: 265, vx: orbitalSpeed(mTotal, 265), vy: 0, color: '#34d399' }),
          makeBody({ id: 'bs_p2', name: 'Gaseoso', type: 'gas', mass: 50, x: -395, y: 0, vx: 0, vy: -orbitalSpeed(mTotal, 395), color: '#fbbf24' }),
        ];
      }
      case 'figure_eight': {
        // Scaled classic 3-body Chenciner-Montgomery figure-8 choreography
        const scale = 190;
        const m = 420;
        const vScale = Math.sqrt((GRAVITY_SCALE * m) / scale);
        return [
          makeBody({ id: 'f8_1', name: 'Cuerpo A', type: 'star', mass: m, radius: 14, x: -0.97000436 * scale, y: 0.24308753 * scale, vx: 0.466203685 * vScale, vy: 0.43236573 * vScale, color: '#22d3ee' }),
          makeBody({ id: 'f8_2', name: 'Cuerpo B', type: 'star', mass: m, radius: 14, x: 0.97000436 * scale, y: -0.24308753 * scale, vx: 0.466203685 * vScale, vy: 0.43236573 * vScale, color: '#fb923c' }),
          makeBody({ id: 'f8_3', name: 'Cuerpo C', type: 'star', mass: m, radius: 14, x: 0, y: 0, vx: -0.93240737 * vScale, vy: -0.86473146 * vScale, color: '#a78bfa' }),
        ];
      }
      case 'blackhole_accretion': {
        const mBh = 5000;
        const bodies = [
          makeBody({ id: 'bh_0', name: 'Sagitario A*', type: 'blackhole', mass: mBh, x: 0, y: 0, vx: 0, vy: 0, pinned: true }),
        ];
        const count = 20;
        const colors = ['#fbbf24', '#fb923c', '#f43f5e', '#38bdf8', '#a78bfa'];
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.14;
          const r = 105 + (i % 5) * 44;
          const v = orbitalSpeed(mBh, r) * (0.97 + ((i % 3) - 1) * 0.03);
          const isGas = i % 6 === 0;
          bodies.push(makeBody({
            id: `bh_d_${i}`,
            name: isGas ? `Nube ${i + 1}` : `Fragmento ${i + 1}`,
            type: isGas ? 'rocky' : 'asteroid',
            mass: isGas ? 6 : 1.5,
            x: Math.cos(angle) * r,
            y: Math.sin(angle) * r,
            vx: -Math.sin(angle) * v,
            vy: Math.cos(angle) * v,
            color: colors[i % colors.length],
          }));
        }
        return bodies;
      }
      case 'galaxy_clash': {
        const mS = 900;
        const bodies = [
          makeBody({ id: 'gc_s1', name: 'Sol I', type: 'star', mass: mS, x: -250, y: -90, vx: 110, vy: 22, color: '#fb923c' }),
          makeBody({ id: 'gc_s2', name: 'Sol II', type: 'star', mass: mS, x: 250, y: 90, vx: -110, vy: -22, color: '#38bdf8' }),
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
            vx: 110 - Math.sin(ang) * v,
            vy: 22 + Math.cos(ang) * v,
            color: '#fbbf24',
          }));
          bodies.push(makeBody({
            id: `gc_b_${idx}`,
            name: `B-${idx + 1}`,
            type: idx === 2 ? 'gas' : 'rocky',
            mass: idx === 2 ? 32 : 8,
            x: 250 - Math.cos(ang) * r,
            y: 90 - Math.sin(ang) * r,
            vx: -110 + Math.sin(ang) * v,
            vy: -22 - Math.cos(ang) * v,
            color: '#67e8f9',
          }));
        });
        return bodies;
      }
      case 'gas_moons': {
        const mGas = 1400;
        return [
          makeBody({ id: 'gm_0', name: 'Saturno X', type: 'gas', mass: mGas, radius: 24, x: 0, y: 0, vx: 0, vy: 0, pinned: true, color: '#fbbf24' }),
          makeBody({ id: 'gm_1', name: 'Ío', type: 'rocky', mass: 6, x: 95, y: 0, vx: 0, vy: orbitalSpeed(mGas, 95), color: '#facc15' }),
          makeBody({ id: 'gm_2', name: 'Europa', type: 'rocky', mass: 8, x: 0, y: -148, vx: orbitalSpeed(mGas, 148), vy: 0, color: '#7dd3fc' }),
          makeBody({ id: 'gm_3', name: 'Ganímedes', type: 'rocky', mass: 14, x: -215, y: 0, vx: 0, vy: -orbitalSpeed(mGas, 215), color: '#94a3b8' }),
          makeBody({ id: 'gm_4', name: 'Titán', type: 'rocky', mass: 18, x: 0, y: 290, vx: -orbitalSpeed(mGas, 290), vy: 0, color: '#fb923c' }),
          makeBody({ id: 'gm_a1', name: 'Asteroide 1', type: 'asteroid', mass: 1, x: 180, y: 180, vx: -orbitalSpeed(mGas, Math.hypot(180, 180)) * 0.7, vy: orbitalSpeed(mGas, Math.hypot(180, 180)) * 0.7 }),
        ];
      }
      case 'pulsar_dance': {
        const mN = 2400;
        const mS = 900;
        const rSep = 200;
        const vN = orbitalSpeed(mS, rSep) * 0.36;
        const vS = orbitalSpeed(mN, rSep) * 0.64;
        return [
          makeBody({ id: 'pd_n', name: 'Púlsar', type: 'neutron', mass: mN, x: -70, y: 0, vx: 0, vy: -vN }),
          makeBody({ id: 'pd_s', name: 'Gigante', type: 'star', mass: mS, radius: 19, x: 130, y: 0, vx: 0, vy: vS, color: '#fb7185' }),
          makeBody({ id: 'pd_p1', name: 'Órbita Alta', type: 'rocky', mass: 10, x: 0, y: -330, vx: orbitalSpeed(mN + mS, 330), vy: 0, color: '#38bdf8' }),
          makeBody({ id: 'pd_p2', name: 'Errante', type: 'rocky', mass: 6, x: 350, y: 120, vx: -60, vy: -orbitalSpeed(mN + mS, 370) * 0.85, color: '#34d399' }),
        ];
      }
      case 'empty_space':
        return [];
      case 'solar_mini':
      default: {
        const mSun = 2400;
        const vEarth = orbitalSpeed(mSun, 210);
        return [
          makeBody({ id: 'sm_sun', name: 'Sol', type: 'star', mass: mSun, radius: 24, x: 0, y: 0, vx: 0, vy: 0 }),
          makeBody({ id: 'sm_mer', name: 'Mercurio', type: 'asteroid', mass: 2, radius: 4.5, x: 96, y: 0, vx: 0, vy: orbitalSpeed(mSun, 96), color: '#cbd5e1' }),
          makeBody({ id: 'sm_ven', name: 'Venus', type: 'rocky', mass: 9, radius: 7, x: -148, y: 0, vx: 0, vy: -orbitalSpeed(mSun, 148), color: '#fde047' }),
          makeBody({ id: 'sm_ear', name: 'Tierra', type: 'rocky', mass: 14, radius: 8, x: 0, y: -210, vx: vEarth, vy: 0, color: '#38bdf8' }),
          makeBody({ id: 'sm_mon', name: 'Luna', type: 'asteroid', mass: 0.6, radius: 3, x: 0, y: -230, vx: vEarth + orbitalSpeed(14, 20), vy: 0, color: '#e2e8f0' }),
          makeBody({ id: 'sm_mar', name: 'Marte', type: 'rocky', mass: 7, radius: 6.5, x: 278, y: 0, vx: 0, vy: orbitalSpeed(mSun, 278), color: '#f87171' }),
          makeBody({ id: 'sm_jup', name: 'Júpiter', type: 'gas', mass: 65, radius: 14, x: -375, y: 0, vx: 0, vy: -orbitalSpeed(mSun, 375), color: '#fbbf24' }),
        ];
      }
    }
  }

  const PRESETS = {
    solar_mini: { id: 'solar_mini', name: 'Sistema Solar Mini', desc: 'Estrella, 5 planetas en órbita y 1 luna' },
    binary_stars: { id: 'binary_stars', name: 'Estrellas Binarias', desc: 'Dos estrellas en danza con planetas circumbinarios' },
    figure_eight: { id: 'figure_eight', name: 'Coreografía 3 Cuerpos (Figura 8)', desc: 'Solución clásica periódica de tres masas iguales' },
    blackhole_accretion: { id: 'blackhole_accretion', name: 'Agujero Negro y Disco', desc: 'Agujero negro rodeado por 20 cuerpos en órbita' },
    galaxy_clash: { id: 'galaxy_clash', name: 'Encuentro de Sistemas', desc: 'Dos mini-sistemas en rumbo de colisión y fusión' },
    gas_moons: { id: 'gas_moons', name: 'Gigante con Lunas', desc: 'Gigante gaseoso con anillos y 4 lunas orbitales' },
    pulsar_dance: { id: 'pulsar_dance', name: 'Danza de Neutrones', desc: 'Púlsar masivo y gigante roja con órbitas altas' },
    empty_space: { id: 'empty_space', name: 'Espacio Vacío (Lienzo Libre)', desc: 'Empieza desde cero y lanza tu propio universo' },
  };

  return {
    DEFAULT_G,
    GRAVITY_SCALE,
    SOFTENING_SQ,
    BODY_TYPES,
    PRESETS,
    makeBody,
    radiusFromMass,
    computeCircularVelocity,
    stepSimulation,
    predictTrajectory,
    buildPreset,
  };
})();
