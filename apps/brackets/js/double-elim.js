/**
 * =========================================================================
 * TORNEO & EQUIPOS v1.5 · MOTOR DE DOBLE ELIMINACIÓN COMPLETA
 * (window.BRACKETS_DOUBLE_ELIM)
 * - Llave de Ganadores (Winners) + Llave de Perdedores (Losers) completa
 * - Anti-revancha inmediata en caídas de Winners -> Losers (orden invertido)
 * - Gran Final + Reset automático si gana el Campeón de Losers
 * - 3er lugar automático (perdedor de Final Losers)
 * - Reconciliación topológica idempotente (cero datos fantasma al editar)
 * =========================================================================
 */
window.BRACKETS_DOUBLE_ELIM = (function () {
  'use strict';

  const MAX_PARTICIPANTS = 32;
  const MIN_PARTICIPANTS = 3;

  function nextPowerOf2(n) {
    let p = 1;
    while (p < n) p *= 2;
    return p;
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

  function buildSeedOrder(size) {
    let seeds = [1, 2];
    while (seeds.length < size) {
      const nextSize = seeds.length * 2;
      const expanded = [];
      for (let i = 0; i < seeds.length; i++) {
        expanded.push(seeds[i]);
        expanded.push(nextSize + 1 - seeds[i]);
      }
      seeds = expanded;
    }
    return seeds;
  }

  function cloneEntrant(e) {
    if (!e) return null;
    return {
      id: String(e.id),
      name: String(e.name || 'Equipo'),
      bye: Boolean(e.bye),
      seed: e.seed || null,
      members: Array.isArray(e.members) ? e.members.slice() : [],
      groupTag: e.groupTag || null,
    };
  }

  function getWinnersRoundLabel(roundIdx, totalRounds) {
    const remaining = totalRounds - roundIdx;
    if (remaining === 1) return 'Final Winners';
    if (remaining === 2) return 'Semi Winners';
    if (remaining === 3) return 'Cuartos Winners';
    if (remaining === 4) return 'Octavos Winners';
    return 'Ronda ' + (roundIdx + 1) + ' Winners';
  }

  function getLosersRoundLabel(roundIdx, totalRounds) {
    const remaining = totalRounds - roundIdx;
    if (remaining === 1) return 'Final Losers';
    if (remaining === 2) return 'Semi Losers';
    return 'Losers R' + (roundIdx + 1);
  }

  function syncSlot(match, side, nextEntrant) {
    const prevId = match[side] ? String(match[side].id) : null;
    const nextId = nextEntrant ? String(nextEntrant.id) : null;
    if (prevId !== nextId) {
      match[side] = nextEntrant ? cloneEntrant(nextEntrant) : null;
      match.winner = null;
      match.scoreA = '';
      match.scoreB = '';
    }
  }

  function resolveAutoBye(match, byeIdPrefix) {
    if (!match) return;
    if (match.a && match.b) {
      if (match.a.bye && match.b.bye) {
        if (!match.winner || !match.winner.bye || match.winner.id !== byeIdPrefix) {
          match.winner = {
            id: byeIdPrefix,
            name: 'BYE',
            bye: true,
            seed: null,
            members: [],
            groupTag: null,
          };
        }
        return;
      }
      if (match.a.bye && !match.b.bye) {
        match.winner = cloneEntrant(match.b);
        return;
      }
      if (match.b.bye && !match.a.bye) {
        match.winner = cloneEntrant(match.a);
        return;
      }
    }
    if (match.winner) {
      const wId = String(match.winner.id);
      const matchesA = Boolean(match.a && !match.a.bye && String(match.a.id) === wId);
      const matchesB = Boolean(match.b && !match.b.bye && String(match.b.id) === wId);
      if (!matchesA && !matchesB) {
        match.winner = null;
      }
    }
  }

  function getLoserForDrop(match, byeId) {
    if (!match || !match.a || !match.b) return null;
    if (match.a.bye || match.b.bye) {
      return {
        id: byeId,
        name: 'BYE',
        bye: true,
        seed: null,
        members: [],
        groupTag: null,
      };
    }
    if (!match.winner) return null;
    const loser = String(match.winner.id) === String(match.a.id) ? match.b : match.a;
    return loser ? cloneEntrant(loser) : null;
  }

  function reconcileDoubleElim(de) {
    if (!de || !de.winners || !Array.isArray(de.winners.rounds) || !de.losers || !Array.isArray(de.losers.rounds)) {
      return de;
    }

    const wRounds = de.winners.rounds;
    const lRounds = de.losers.rounds;
    const gf = de.grandFinal;
    const gfReset = de.grandFinalReset;

    // 1. Barrido de Winners + caídas hacia Losers
    for (let wr = 0; wr < wRounds.length; wr++) {
      const matches = wRounds[wr].matches;
      for (let m = 0; m < matches.length; m++) {
        const match = matches[m];
        resolveAutoBye(match, 'wbye_' + wr + '_' + m);

        // Propagar ganador hacia siguiente ronda Winners o Gran Final (slot A)
        if (wr + 1 < wRounds.length) {
          const nextMatch = wRounds[wr + 1].matches[Math.floor(m / 2)];
          if (nextMatch) {
            syncSlot(nextMatch, m % 2 === 0 ? 'a' : 'b', match.winner);
          }
        } else if (gf) {
          syncSlot(gf, 'a', match.winner);
        }

        // Propagar perdedor hacia Losers
        const dropEntrant = getLoserForDrop(match, 'lbye_w' + wr + '_' + m);
        if (wr === 0) {
          const lr0 = lRounds[0];
          if (lr0 && lr0.matches[Math.floor(m / 2)]) {
            syncSlot(lr0.matches[Math.floor(m / 2)], m % 2 === 0 ? 'a' : 'b', dropEntrant);
          }
        } else {
          const targetLrIdx = 2 * wr - 1;
          const targetLr = lRounds[targetLrIdx];
          if (targetLr && targetLr.matches.length > 0) {
            // Orden invertido anti-revancha inmediata
            const invIdx = targetLr.matches.length - 1 - m;
            if (targetLr.matches[invIdx]) {
              syncSlot(targetLr.matches[invIdx], 'b', dropEntrant);
            }
          }
        }
      }
    }

    // 2. Barrido de Losers
    for (let lr = 0; lr < lRounds.length; lr++) {
      const matches = lRounds[lr].matches;
      for (let m = 0; m < matches.length; m++) {
        const match = matches[m];
        resolveAutoBye(match, 'lbye_r' + lr + '_' + m);

        if (lr === lRounds.length - 1) {
          if (gf) syncSlot(gf, 'b', match.winner);
        } else if (lr % 2 === 0) {
          // Ronda par -> mismo número de partidos en lr+1, entra al slot A
          const nextMatch = lRounds[lr + 1].matches[m];
          if (nextMatch) syncSlot(nextMatch, 'a', match.winner);
        } else {
          // Ronda impar -> se reduce a la mitad en lr+1
          const nextMatch = lRounds[lr + 1].matches[Math.floor(m / 2)];
          if (nextMatch) syncSlot(nextMatch, m % 2 === 0 ? 'a' : 'b', match.winner);
        }
      }
    }

    // 3. Gran Final y Reset
    if (gf) {
      resolveAutoBye(gf, 'gfbye');
      if (gfReset) {
        const needReset = Boolean(
          gf.winner &&
          gf.b &&
          !gf.b.bye &&
          gf.a &&
          !gf.a.bye &&
          String(gf.winner.id) === String(gf.b.id)
        );
        gfReset.active = needReset;
        if (needReset) {
          syncSlot(gfReset, 'a', gf.a);
          syncSlot(gfReset, 'b', gf.b);
          resolveAutoBye(gfReset, 'gfrbye');
        } else {
          gfReset.a = null;
          gfReset.b = null;
          gfReset.scoreA = '';
          gfReset.scoreB = '';
          gfReset.winner = null;
        }
      }
    }

    return de;
  }

  function buildDoubleElim(rawEntrants, options) {
    if (!Array.isArray(rawEntrants)) return null;
    const cleaned = rawEntrants
      .filter(function (e) { return e && typeof e.name === 'string' && e.name.trim(); })
      .slice(0, MAX_PARTICIPANTS)
      .map(function (e, idx) {
        return {
          id: e.id ? String(e.id) : ('de_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6)),
          name: e.name.trim().slice(0, 42),
          bye: false,
          seed: idx + 1,
          members: Array.isArray(e.members) ? e.members.slice() : [],
          groupTag: e.groupTag || null,
        };
      });

    if (cleaned.length < MIN_PARTICIPANTS) return null;

    const opts = options || {};
    const shuffler = typeof opts.shuffleFn === 'function' ? opts.shuffleFn : defaultShuffle;
    const keepOrder = Boolean(opts.seededOrder || opts.directPairs);
    const ordered = keepOrder ? cleaned.slice() : shuffler(cleaned);
    const size = nextPowerOf2(ordered.length);
    const k = Math.max(2, Math.round(Math.log2(size)));
    const seedOrder = buildSeedOrder(size);

    const slotBySeed = {};
    for (let s = 1; s <= size; s++) {
      if (s <= ordered.length) {
        const entry = ordered[s - 1];
        slotBySeed[s] = {
          id: entry.id,
          name: entry.name,
          bye: false,
          seed: s,
          members: entry.members.slice(),
          groupTag: entry.groupTag || null,
        };
      } else {
        slotBySeed[s] = {
          id: 'bye_' + s,
          name: 'BYE',
          bye: true,
          seed: s,
          members: [],
          groupTag: null,
        };
      }
    }

    // Construir Winners
    const wRounds = [];
    for (let wr = 0; wr < k; wr++) {
      const mCount = size / Math.pow(2, wr + 1);
      const matches = [];
      for (let m = 0; m < mCount; m++) {
        matches.push({
          id: 'dw_r' + wr + '_m' + m,
          a: null,
          b: null,
          scoreA: '',
          scoreB: '',
          winner: null,
        });
      }
      wRounds.push({
        label: getWinnersRoundLabel(wr, k),
        matches: matches,
      });
    }

    if (opts.directPairs && ordered.length === size) {
      for (let m = 0; m < wRounds[0].matches.length; m++) {
        wRounds[0].matches[m].a = cloneEntrant(slotBySeed[m * 2 + 1]);
        wRounds[0].matches[m].b = cloneEntrant(slotBySeed[m * 2 + 2]);
      }
    } else {
      for (let m = 0; m < wRounds[0].matches.length; m++) {
        wRounds[0].matches[m].a = cloneEntrant(slotBySeed[seedOrder[m * 2]]);
        wRounds[0].matches[m].b = cloneEntrant(slotBySeed[seedOrder[m * 2 + 1]]);
      }
    }

    // Construir Losers: 2 * (k - 1) rondas
    const lTotalRounds = 2 * (k - 1);
    const lRounds = [];
    for (let lr = 0; lr < lTotalRounds; lr++) {
      const mCount = Math.max(1, size / Math.pow(2, Math.floor(lr / 2) + 2));
      const matches = [];
      for (let m = 0; m < mCount; m++) {
        matches.push({
          id: 'dl_r' + lr + '_m' + m,
          a: null,
          b: null,
          scoreA: '',
          scoreB: '',
          winner: null,
        });
      }
      lRounds.push({
        label: getLosersRoundLabel(lr, lTotalRounds),
        matches: matches,
      });
    }

    const de = {
      format: 'double',
      size: size,
      winners: { rounds: wRounds },
      losers: { rounds: lRounds },
      grandFinal: { id: 'de_gf', a: null, b: null, scoreA: '', scoreB: '', winner: null },
      grandFinalReset: { id: 'de_gf_reset', active: false, a: null, b: null, scoreA: '', scoreB: '', winner: null },
    };

    return reconcileDoubleElim(de);
  }

  function findMatch(de, tree, roundIdx, matchIdx) {
    if (!de) return null;
    if (tree === 'de_winners' || tree === 'winners') {
      return de.winners && de.winners.rounds[roundIdx] && de.winners.rounds[roundIdx].matches[matchIdx] || null;
    }
    if (tree === 'de_losers' || tree === 'losers') {
      return de.losers && de.losers.rounds[roundIdx] && de.losers.rounds[roundIdx].matches[matchIdx] || null;
    }
    if (tree === 'de_gf' || tree === 'gf') return de.grandFinal || null;
    if (tree === 'de_gf_reset' || tree === 'gfReset') {
      return (de.grandFinalReset && de.grandFinalReset.active) ? de.grandFinalReset : null;
    }
    return null;
  }

  function getSummary(de) {
    if (!de || !de.winners || !de.losers) return null;
    const wFinal = de.winners.rounds[de.winners.rounds.length - 1].matches[0];
    const lFinal = de.losers.rounds[de.losers.rounds.length - 1].matches[0];
    const winnersChamp = wFinal && wFinal.winner && !wFinal.winner.bye ? wFinal.winner : null;
    const losersChamp = lFinal && lFinal.winner && !lFinal.winner.bye ? lFinal.winner : null;

    let third = null;
    if (lFinal && lFinal.winner && lFinal.a && lFinal.b && !lFinal.a.bye && !lFinal.b.bye) {
      third = String(lFinal.winner.id) === String(lFinal.a.id) ? lFinal.b : lFinal.a;
    }

    const gf = de.grandFinal;
    const gfReset = de.grandFinalReset;
    const resetActive = Boolean(gfReset && gfReset.active);

    let champion = null;
    let runnerUp = null;
    if (resetActive) {
      if (gfReset.winner && !gfReset.winner.bye && gfReset.a && gfReset.b) {
        champion = gfReset.winner;
        runnerUp = String(gfReset.winner.id) === String(gfReset.a.id) ? gfReset.b : gfReset.a;
      }
    } else if (gf && gf.winner && !gf.winner.bye && gf.a && gf.b) {
      if (String(gf.winner.id) === String(gf.a.id)) {
        champion = gf.winner;
        runnerUp = gf.b;
      }
    }

    return {
      champion: champion,
      runnerUp: runnerUp && !runnerUp.bye ? runnerUp : null,
      third: third && !third.bye ? third : null,
      winnersChamp: winnersChamp,
      losersChamp: losersChamp,
      resetActive: resetActive,
    };
  }

  function selectMatchWinner(de, tree, roundIdx, matchIdx, side) {
    const match = findMatch(de, tree, roundIdx, matchIdx);
    if (!match || !match.a || !match.b || match.a.bye || match.b.bye) {
      return { changed: false, isChampionDecided: false, resetTriggered: false, summary: getSummary(de) };
    }
    const prevReset = Boolean(de.grandFinalReset && de.grandFinalReset.active);
    const chosen = side === 'a' ? match.a : match.b;
    const changed = !match.winner || String(match.winner.id) !== String(chosen.id);
    if (!changed) {
      return { changed: false, isChampionDecided: false, resetTriggered: false, summary: getSummary(de) };
    }

    match.winner = cloneEntrant(chosen);
    reconcileDoubleElim(de);
    const summary = getSummary(de);
    const resetTriggered = !prevReset && Boolean(de.grandFinalReset && de.grandFinalReset.active);
    const isChampionDecided = Boolean(summary && summary.champion);

    return {
      changed: true,
      isChampionDecided: isChampionDecided,
      resetTriggered: resetTriggered,
      summary: summary,
    };
  }

  function getPendingMatches(de) {
    if (!de || !de.winners || !de.losers) return [];
    const items = [];
    de.winners.rounds.forEach(function (rnd, rIdx) {
      rnd.matches.forEach(function (m, mIdx) {
        if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
          items.push({ tree: 'de_winners', roundIdx: rIdx, matchIdx: mIdx, label: rnd.label, color: 'cyan', match: m });
        }
      });
    });
    de.losers.rounds.forEach(function (rnd, rIdx) {
      rnd.matches.forEach(function (m, mIdx) {
        if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
          items.push({ tree: 'de_losers', roundIdx: rIdx, matchIdx: mIdx, label: rnd.label, color: 'purple', match: m });
        }
      });
    });
    if (de.grandFinal && de.grandFinal.a && de.grandFinal.b && !de.grandFinal.a.bye && !de.grandFinal.b.bye && !de.grandFinal.winner) {
      items.push({ tree: 'de_gf', roundIdx: 0, matchIdx: 0, label: 'Gran Final', color: 'amber', match: de.grandFinal });
    }
    if (de.grandFinalReset && de.grandFinalReset.active && de.grandFinalReset.a && de.grandFinalReset.b && !de.grandFinalReset.winner) {
      items.push({ tree: 'de_gf_reset', roundIdx: 0, matchIdx: 0, label: 'Gran Final (Reset)', color: 'rose', match: de.grandFinalReset });
    }
    return items;
  }

  function simulateNextRound(de, randFn) {
    if (!de || !de.winners || !de.losers) {
      return { resolved: 0, isChampionDecided: false, resetTriggered: false, summary: null };
    }
    const rng = typeof randFn === 'function' ? randFn : Math.random;
    const prevReset = Boolean(de.grandFinalReset && de.grandFinalReset.active);
    let resolved = 0;

    function isReady(m) {
      return Boolean(m && m.a && m.b && !m.a.bye && !m.b.bye && !m.winner);
    }

    // 1. Primera ronda Winners pendiente
    for (let r = 0; r < de.winners.rounds.length; r++) {
      const pending = de.winners.rounds[r].matches.filter(isReady);
      if (pending.length) {
        pending.forEach(function (m) {
          m.winner = cloneEntrant(rng() < 0.5 ? m.a : m.b);
          resolved++;
        });
        break;
      }
    }

    // 2. Si no hubo en Winners, primera ronda Losers pendiente
    if (resolved === 0) {
      for (let r = 0; r < de.losers.rounds.length; r++) {
        const pending = de.losers.rounds[r].matches.filter(isReady);
        if (pending.length) {
          pending.forEach(function (m) {
            m.winner = cloneEntrant(rng() < 0.5 ? m.a : m.b);
            resolved++;
          });
          break;
        }
      }
    }

    // 3. Si no hubo en Losers, Gran Final
    if (resolved === 0 && isReady(de.grandFinal)) {
      de.grandFinal.winner = cloneEntrant(rng() < 0.5 ? de.grandFinal.a : de.grandFinal.b);
      resolved = 1;
    }

    // 4. Si tampoco, Reset de Gran Final
    if (resolved === 0 && de.grandFinalReset && de.grandFinalReset.active && isReady(de.grandFinalReset)) {
      de.grandFinalReset.winner = cloneEntrant(rng() < 0.5 ? de.grandFinalReset.a : de.grandFinalReset.b);
      resolved = 1;
    }

    if (resolved > 0) reconcileDoubleElim(de);
    const summary = getSummary(de);
    return {
      resolved: resolved,
      isChampionDecided: Boolean(resolved > 0 && summary && summary.champion),
      resetTriggered: !prevReset && Boolean(de.grandFinalReset && de.grandFinalReset.active),
      summary: summary,
    };
  }

  function resetProgress(de) {
    if (!de || !de.winners || !de.losers) return;
    de.winners.rounds.forEach(function (rnd, rIdx) {
      rnd.matches.forEach(function (m) {
        if (rIdx > 0) {
          m.a = null;
          m.b = null;
        }
        m.scoreA = '';
        m.scoreB = '';
        m.winner = null;
      });
    });
    de.losers.rounds.forEach(function (rnd) {
      rnd.matches.forEach(function (m) {
        m.a = null;
        m.b = null;
        m.scoreA = '';
        m.scoreB = '';
        m.winner = null;
      });
    });
    if (de.grandFinal) {
      de.grandFinal.a = null;
      de.grandFinal.b = null;
      de.grandFinal.scoreA = '';
      de.grandFinal.scoreB = '';
      de.grandFinal.winner = null;
    }
    if (de.grandFinalReset) {
      de.grandFinalReset.active = false;
      de.grandFinalReset.a = null;
      de.grandFinalReset.b = null;
      de.grandFinalReset.scoreA = '';
      de.grandFinalReset.scoreB = '';
      de.grandFinalReset.winner = null;
    }
    reconcileDoubleElim(de);
  }

  return {
    MAX_PARTICIPANTS: MAX_PARTICIPANTS,
    MIN_PARTICIPANTS: MIN_PARTICIPANTS,
    buildDoubleElim: buildDoubleElim,
    reconcileDoubleElim: reconcileDoubleElim,
    findMatch: findMatch,
    selectMatchWinner: selectMatchWinner,
    getSummary: getSummary,
    getPendingMatches: getPendingMatches,
    simulateNextRound: simulateNextRound,
    resetProgress: resetProgress,
  };
})();
