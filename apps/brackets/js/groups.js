/**
 * =========================================================================
 * TORNEO & EQUIPOS v1.4 · MOTOR DE FASE DE GRUPOS / ROUND-ROBIN
 * (window.BRACKETS_GROUPS)
 * - Generador de calendario Round-Robin (Método del círculo / Berger)
 * - Soporta 1 a 8 grupos, tamaños pares o impares (con BYE automático)
 * - Solo Ida o Ida y Vuelta, puntos configurables, con o sin empates
 * - Tabla de posiciones automática con desempates:
 *   Pts -> DG -> GF -> Enfrentamiento directo (H2H) -> G -> Nombre
 * - Cruce mundialista para pasar clasificados a Llaves (Playoffs)
 * =========================================================================
 */
window.BRACKETS_GROUPS = (function () {
  'use strict';

  const MAX_GROUP_PARTICIPANTS = 64;
  const GROUP_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  const DEFAULT_CONFIG = {
    groupCount: 2,
    qualifyPerGroup: 2,
    doubleRound: false,
    allowDraws: true,
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
  };

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function defaultShuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function cloneTeamRef(t) {
    if (!t) return null;
    return {
      id: String(t.id),
      name: String(t.name || 'Equipo'),
      members: Array.isArray(t.members) ? t.members.slice() : [],
      seed: t.seed || null,
    };
  }

  function sanitizeConfig(raw, teamCount) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const pWin = parseInt(src.pointsWin, 10);
    const pDraw = parseInt(src.pointsDraw, 10);
    const pLoss = parseInt(src.pointsLoss, 10);
    const maxGroups = (typeof teamCount === 'number' && teamCount >= 2)
      ? Math.min(8, Math.max(1, Math.floor(teamCount / 2)))
      : 8;

    const rawG = parseInt(src.groupCount, 10);
    const rawQ = parseInt(src.qualifyPerGroup, 10);

    return {
      groupCount: clamp(isNaN(rawG) ? DEFAULT_CONFIG.groupCount : rawG, 1, maxGroups),
      qualifyPerGroup: clamp(isNaN(rawQ) ? DEFAULT_CONFIG.qualifyPerGroup : rawQ, 1, 4),
      doubleRound: Boolean(src.doubleRound),
      allowDraws: src.allowDraws !== false,
      pointsWin: clamp(isNaN(pWin) ? DEFAULT_CONFIG.pointsWin : pWin, 0, 10),
      pointsDraw: clamp(isNaN(pDraw) ? DEFAULT_CONFIG.pointsDraw : pDraw, 0, 10),
      pointsLoss: clamp(isNaN(pLoss) ? DEFAULT_CONFIG.pointsLoss : pLoss, 0, 10),
    };
  }

  function parseScore(val) {
    if (val === '' || val == null) return null;
    const s = String(val).trim();
    if (!/^\d+$/.test(s)) return null;
    const n = parseInt(s, 10);
    return isNaN(n) || n < 0 ? null : n;
  }

  function isMatchPlayed(match, allowDraws) {
    if (!match) return false;
    const sA = parseScore(match.scoreA);
    const sB = parseScore(match.scoreB);
    if (sA === null || sB === null) return false;
    if (allowDraws === false && sA === sB) return false;
    return true;
  }

  function isMatchDrawBlocked(match, allowDraws) {
    if (!match || allowDraws !== false) return false;
    const sA = parseScore(match.scoreA);
    const sB = parseScore(match.scoreB);
    return sA !== null && sB !== null && sA === sB;
  }

  function generateRoundRobinRounds(teams, groupIdx, doubleRound) {
    if (!Array.isArray(teams) || teams.length < 2) return [];
    const list = teams.map(cloneTeamRef);
    const isOdd = list.length % 2 === 1;
    if (isOdd) {
      list.push({ id: '__BYE__', name: 'BYE', bye: true, members: [] });
    }

    const n = list.length;
    const numFirstLeg = n - 1;
    const half = n / 2;
    const firstLeg = [];

    for (let r = 0; r < numFirstLeg; r++) {
      const matches = [];
      let byeTeam = null;
      for (let i = 0; i < half; i++) {
        let home = list[i];
        let away = list[n - 1 - i];
        if (i === 0 && r % 2 === 1) {
          const tmp = home;
          home = away;
          away = tmp;
        }
        if (home.bye) {
          byeTeam = cloneTeamRef(away);
          continue;
        }
        if (away.bye) {
          byeTeam = cloneTeamRef(home);
          continue;
        }
        matches.push({
          id: 'g' + groupIdx + '_r' + r + '_m' + matches.length,
          a: cloneTeamRef(home),
          b: cloneTeamRef(away),
          scoreA: '',
          scoreB: '',
        });
      }

      firstLeg.push({
        label: doubleRound ? ('Jornada ' + (r + 1) + ' (Ida)') : ('Jornada ' + (r + 1)),
        leg: 1,
        byeTeam: byeTeam,
        matches: matches,
      });

      // Rotación circular (fija posición 0, mueve el último a posición 1)
      const last = list.pop();
      list.splice(1, 0, last);
    }

    if (!doubleRound) return firstLeg;

    const secondLeg = firstLeg.map(function (round, rIdx) {
      const roundNum = numFirstLeg + rIdx + 1;
      const revIdx = numFirstLeg + rIdx;
      return {
        label: 'Jornada ' + roundNum + ' (Vuelta)',
        leg: 2,
        byeTeam: round.byeTeam ? cloneTeamRef(round.byeTeam) : null,
        matches: round.matches.map(function (m, mIdx) {
          return {
            id: 'g' + groupIdx + '_r' + revIdx + '_m' + mIdx,
            a: cloneTeamRef(m.b),
            b: cloneTeamRef(m.a),
            scoreA: '',
            scoreB: '',
          };
        }),
      };
    });

    return firstLeg.concat(secondLeg);
  }

  function buildGroupStage(rawEntrants, rawConfig, shuffleFn) {
    if (!Array.isArray(rawEntrants)) return null;
    const cleaned = rawEntrants
      .filter(function (e) { return e && typeof e.name === 'string' && e.name.trim(); })
      .slice(0, MAX_GROUP_PARTICIPANTS)
      .map(function (e, idx) {
        return {
          id: e.id ? String(e.id) : ('ge_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6)),
          name: e.name.trim().slice(0, 42),
          members: Array.isArray(e.members)
            ? e.members.map(function (m) { return typeof m === 'string' ? m : (m && m.name ? String(m.name) : ''); }).filter(Boolean)
            : [],
          seed: idx + 1,
        };
      });

    if (cleaned.length < 2) return null;

    const shuffler = typeof shuffleFn === 'function' ? shuffleFn : defaultShuffle;
    const list = shuffler(cleaned);
    const config = sanitizeConfig(rawConfig, list.length);

    const groups = [];
    for (let g = 0; g < config.groupCount; g++) {
      const letter = GROUP_LETTERS[g] || String(g + 1);
      groups.push({
        id: 'group_' + letter,
        letter: letter,
        name: config.groupCount === 1 ? 'Liga General' : ('Grupo ' + letter),
        teams: [],
        rounds: [],
      });
    }

    list.forEach(function (team, idx) {
      const target = groups[idx % config.groupCount];
      target.teams.push({
        id: team.id,
        name: team.name,
        members: team.members.slice(),
        seed: target.teams.length + 1,
      });
    });

    groups.forEach(function (group, gIdx) {
      group.rounds = generateRoundRobinRounds(group.teams, gIdx, config.doubleRound);
    });

    return {
      config: config,
      createdAt: new Date().toISOString(),
      groups: groups,
    };
  }

  function ensureH2H(h2h, idA, idB) {
    if (!h2h[idA]) h2h[idA] = {};
    if (!h2h[idA][idB]) h2h[idA][idB] = { pts: 0, dg: 0, gf: 0 };
    return h2h[idA][idB];
  }

  function computeGroupStandings(group, rawConfig) {
    if (!group || !Array.isArray(group.teams)) return [];
    const config = sanitizeConfig(rawConfig);
    const rowsById = {};
    const h2h = {};

    const rows = group.teams.map(function (t) {
      const row = {
        id: String(t.id),
        name: String(t.name || 'Equipo'),
        members: Array.isArray(t.members) ? t.members.slice() : [],
        seed: t.seed || null,
        pj: 0,
        g: 0,
        e: 0,
        p: 0,
        gf: 0,
        gc: 0,
        dg: 0,
        pts: 0,
        form: [],
        pos: 0,
        qualified: false,
      };
      rowsById[row.id] = row;
      return row;
    });

    const rounds = Array.isArray(group.rounds) ? group.rounds : [];
    rounds.forEach(function (round) {
      if (!round || !Array.isArray(round.matches)) return;
      round.matches.forEach(function (m) {
        if (!isMatchPlayed(m, config.allowDraws)) return;
        const a = m.a && rowsById[String(m.a.id)];
        const b = m.b && rowsById[String(m.b.id)];
        if (!a || !b) return;
        const sA = parseScore(m.scoreA);
        const sB = parseScore(m.scoreB);

        a.pj++;
        b.pj++;
        a.gf += sA;
        a.gc += sB;
        b.gf += sB;
        b.gc += sA;

        const ab = ensureH2H(h2h, a.id, b.id);
        const ba = ensureH2H(h2h, b.id, a.id);
        ab.gf += sA;
        ab.dg += (sA - sB);
        ba.gf += sB;
        ba.dg += (sB - sA);

        if (sA > sB) {
          a.g++;
          b.p++;
          a.pts += config.pointsWin;
          b.pts += config.pointsLoss;
          ab.pts += config.pointsWin;
          ba.pts += config.pointsLoss;
          a.form.push('W');
          b.form.push('L');
        } else if (sB > sA) {
          b.g++;
          a.p++;
          b.pts += config.pointsWin;
          a.pts += config.pointsLoss;
          ba.pts += config.pointsWin;
          ab.pts += config.pointsLoss;
          b.form.push('W');
          a.form.push('L');
        } else {
          a.e++;
          b.e++;
          a.pts += config.pointsDraw;
          b.pts += config.pointsDraw;
          ab.pts += config.pointsDraw;
          ba.pts += config.pointsDraw;
          a.form.push('D');
          b.form.push('D');
        }
      });
    });

    rows.forEach(function (row) {
      row.dg = row.gf - row.gc;
      if (row.form.length > 5) row.form = row.form.slice(-5);
    });

    rows.sort(function (a, b) {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (b.dg !== a.dg) return b.dg - a.dg;
      if (b.gf !== a.gf) return b.gf - a.gf;
      const ab = h2h[a.id] && h2h[a.id][b.id];
      const ba = h2h[b.id] && h2h[b.id][a.id];
      if (ab && ba) {
        if (ba.pts !== ab.pts) return ba.pts - ab.pts;
        if (ba.dg !== ab.dg) return ba.dg - ab.dg;
      }
      if (b.g !== a.g) return b.g - a.g;
      return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
    });

    const qLimit = Math.min(config.qualifyPerGroup, rows.length);
    rows.forEach(function (row, idx) {
      row.pos = idx + 1;
      row.qualified = idx < qLimit;
    });

    return rows;
  }

  function getGroupStageSummary(groupStage) {
    if (!groupStage || !Array.isArray(groupStage.groups) || !groupStage.groups.length) {
      return {
        groupTables: [],
        totalMatches: 0,
        playedMatches: 0,
        remainingMatches: 0,
        isComplete: false,
        leader: null,
      };
    }

    const config = sanitizeConfig(groupStage.config);
    let totalMatches = 0;
    let playedMatches = 0;

    const groupTables = groupStage.groups.map(function (group) {
      let gTotal = 0;
      let gPlayed = 0;
      (group.rounds || []).forEach(function (round) {
        (round.matches || []).forEach(function (m) {
          gTotal++;
          if (isMatchPlayed(m, config.allowDraws)) gPlayed++;
        });
      });
      totalMatches += gTotal;
      playedMatches += gPlayed;
      return {
        group: group,
        standings: computeGroupStandings(group, config),
        played: gPlayed,
        total: gTotal,
      };
    });

    const leader = (groupStage.groups.length === 1 && playedMatches > 0 && groupTables[0].standings.length > 0)
      ? groupTables[0].standings[0]
      : null;

    return {
      groupTables: groupTables,
      totalMatches: totalMatches,
      playedMatches: playedMatches,
      remainingMatches: Math.max(0, totalMatches - playedMatches),
      isComplete: totalMatches > 0 && playedMatches === totalMatches,
      leader: leader,
    };
  }

  function isPowerOf2(n) {
    return n >= 2 && (n & (n - 1)) === 0;
  }

  function buildQualifiedEntrantsForPlayoffs(groupStage) {
    if (!groupStage || !Array.isArray(groupStage.groups) || !groupStage.groups.length) {
      return { entrants: [], directPairs: false };
    }

    const config = sanitizeConfig(groupStage.config);
    const groups = groupStage.groups;
    const tables = groups.map(function (g) {
      return computeGroupStandings(g, config);
    });

    function toEntrant(row, groupLetter) {
      return {
        id: row.id,
        name: row.name,
        members: Array.isArray(row.members) ? row.members.slice() : [],
        groupTag: groupLetter + row.pos,
        pos: row.pos,
        pts: row.pts,
        dg: row.dg,
        gf: row.gf,
      };
    }

    // Caso 1: Liga única (1 grupo)
    if (groups.length === 1) {
      const qLimit = Math.min(config.qualifyPerGroup, tables[0].length);
      return {
        entrants: tables[0].slice(0, qLimit).map(function (row) {
          return toEntrant(row, groups[0].letter || 'A');
        }),
        directPairs: false,
      };
    }

    // Caso 2: Cruce mundialista exacto (2, 4 u 8 grupos con Top 2 por grupo)
    const allHaveAtLeast2 = tables.every(function (t) { return t.length >= 2; });
    if (config.qualifyPerGroup === 2 && isPowerOf2(groups.length) && groups.length <= 8 && allHaveAtLeast2) {
      const leftHalf = [];
      const rightHalf = [];
      for (let g = 0; g < groups.length; g += 2) {
        const gA = groups[g];
        const gB = groups[g + 1];
        const tA = tables[g];
        const tB = tables[g + 1];
        leftHalf.push(toEntrant(tA[0], gA.letter), toEntrant(tB[1], gB.letter));
        rightHalf.push(toEntrant(tB[0], gB.letter), toEntrant(tA[1], gA.letter));
      }
      return {
        entrants: leftHalf.concat(rightHalf),
        directPairs: true,
      };
    }

    // Caso 3: Otros formatos (3/5/6/7 grupos o Q=1,3,4) -> seeding global por puesto y rendimiento
    const pool = [];
    groups.forEach(function (g, gIdx) {
      const t = tables[gIdx];
      const qLimit = Math.min(config.qualifyPerGroup, t.length);
      for (let i = 0; i < qLimit; i++) {
        pool.push(toEntrant(t[i], g.letter));
      }
    });

    pool.sort(function (a, b) {
      if (a.pos !== b.pos) return a.pos - b.pos;
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (b.dg !== a.dg) return b.dg - a.dg;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
    });

    return {
      entrants: pool,
      directPairs: false,
    };
  }

  function simulateNextGroupRound(groupStage, randFn) {
    if (!groupStage || !Array.isArray(groupStage.groups) || !groupStage.groups.length) {
      return { resolved: 0, jornadaNumber: 0, isComplete: false };
    }

    const config = sanitizeConfig(groupStage.config);
    const rng = typeof randFn === 'function' ? randFn : Math.random;
    const maxRounds = groupStage.groups.reduce(function (m, g) {
      return Math.max(m, Array.isArray(g.rounds) ? g.rounds.length : 0);
    }, 0);

    let targetRoundIdx = -1;
    for (let r = 0; r < maxRounds; r++) {
      const hasPending = groupStage.groups.some(function (g) {
        const rnd = g.rounds && g.rounds[r];
        if (!rnd || !Array.isArray(rnd.matches)) return false;
        return rnd.matches.some(function (m) {
          return !isMatchPlayed(m, config.allowDraws);
        });
      });
      if (hasPending) {
        targetRoundIdx = r;
        break;
      }
    }

    if (targetRoundIdx === -1) {
      return { resolved: 0, jornadaNumber: 0, isComplete: true };
    }

    let resolved = 0;
    groupStage.groups.forEach(function (g) {
      const rnd = g.rounds && g.rounds[targetRoundIdx];
      if (!rnd || !Array.isArray(rnd.matches)) return;
      rnd.matches.forEach(function (m) {
        if (isMatchPlayed(m, config.allowDraws)) return;
        let sA = Math.floor(rng() * 5);
        let sB = Math.floor(rng() * 5);
        if (!config.allowDraws && sA === sB) {
          if (rng() < 0.5) sA++;
          else sB++;
        }
        m.scoreA = String(sA);
        m.scoreB = String(sB);
        resolved++;
      });
    });

    const summary = getGroupStageSummary(groupStage);
    return {
      resolved: resolved,
      jornadaNumber: targetRoundIdx + 1,
      isComplete: summary.isComplete,
    };
  }

  function resetGroupStageScores(groupStage) {
    if (!groupStage || !Array.isArray(groupStage.groups)) return;
    groupStage.groups.forEach(function (g) {
      (g.rounds || []).forEach(function (r) {
        (r.matches || []).forEach(function (m) {
          m.scoreA = '';
          m.scoreB = '';
        });
      });
    });
  }

  return {
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    MAX_GROUP_PARTICIPANTS: MAX_GROUP_PARTICIPANTS,
    GROUP_LETTERS: GROUP_LETTERS,
    sanitizeConfig: sanitizeConfig,
    parseScore: parseScore,
    isMatchPlayed: isMatchPlayed,
    isMatchDrawBlocked: isMatchDrawBlocked,
    generateRoundRobinRounds: generateRoundRobinRounds,
    buildGroupStage: buildGroupStage,
    computeGroupStandings: computeGroupStandings,
    getGroupStageSummary: getGroupStageSummary,
    buildQualifiedEntrantsForPlayoffs: buildQualifiedEntrantsForPlayoffs,
    simulateNextGroupRound: simulateNextGroupRound,
    resetGroupStageScores: resetGroupStageScores,
  };
})();
