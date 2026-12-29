/**
 * =========================================================================
 * TIER LIST MAKER v1.3 · ETIQUETAS, FILTROS Y COMPARACIÓN A VS B (window.TIER_COMPARE)
 * - Duelo 1 vs 1 con puntuación Elo para auto-clasificar tarjetas en tus filas
 * - Comparador Lista A vs Lista B (afinidad, exactas, diferencias y exclusivas)
 * - Recolección de etiquetas y coincidencia de búsqueda por texto, etiqueta y nota
 * - Funciones puras compatibles con Node VM sin DOM
 * =========================================================================
 */
window.TIER_COMPARE = (function () {
  'use strict';

  function pairKey(idA, idB) {
    return idA < idB ? (idA + '||' + idB) : (idB + '||' + idA);
  }

  function pickNextPair(session) {
    const items = session.items || [];
    if (items.length < 2) return null;
    const seen = session.pairsSeen || {};
    const countMap = session.appearances || {};

    let bestPair = null;
    let bestScore = Infinity;

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const key = pairKey(a.id, b.id);
        const timesSeen = seen[key] || 0;
        const appSum = (countMap[a.id] || 0) + (countMap[b.id] || 0);
        const ratingGap = Math.abs((session.ratings[a.id] || 1000) - (session.ratings[b.id] || 1000));
        const score = timesSeen * 1000 + appSum * 12 + ratingGap * 0.02 + Math.random() * 0.8;
        if (score < bestScore) {
          bestScore = score;
          bestPair = [a, b];
        }
      }
    }
    return bestPair;
  }

  function createDuelSession(items) {
    const list = Array.isArray(items) ? items.slice() : [];
    const ratings = {};
    const appearances = {};
    list.forEach(function (it) {
      ratings[it.id] = 1000;
      appearances[it.id] = 0;
    });
    const session = {
      items: list,
      ratings: ratings,
      appearances: appearances,
      pairsSeen: {},
      votes: 0,
      history: [],
      currentPair: null,
    };
    session.currentPair = pickNextPair(session);
    return session;
  }

  function recordDuelVote(session, winner) {
    if (!session || !Array.isArray(session.currentPair) || session.currentPair.length !== 2) return session;
    const a = session.currentPair[0];
    const b = session.currentPair[1];
    const key = pairKey(a.id, b.id);
    session.pairsSeen[key] = (session.pairsSeen[key] || 0) + 1;

    if (winner !== 'skip') {
      const rA = Number.isFinite(session.ratings[a.id]) ? session.ratings[a.id] : 1000;
      const rB = Number.isFinite(session.ratings[b.id]) ? session.ratings[b.id] : 1000;
      const expectedA = 1 / (1 + Math.pow(10, (rB - rA) / 400));
      const expectedB = 1 - expectedA;
      const scoreA = winner === 'a' ? 1 : (winner === 'tie' ? 0.5 : 0);
      const scoreB = 1 - scoreA;
      const K = 32;
      session.ratings[a.id] = Math.round(rA + K * (scoreA - expectedA));
      session.ratings[b.id] = Math.round(rB + K * (scoreB - expectedB));
      session.appearances[a.id] = (session.appearances[a.id] || 0) + 1;
      session.appearances[b.id] = (session.appearances[b.id] || 0) + 1;
      session.votes += 1;
      session.history.unshift({ aId: a.id, bId: b.id, winner: winner });
      if (session.history.length > 50) session.history.length = 50;
    }

    session.currentPair = pickNextPair(session);
    return session;
  }

  function getDuelRanking(session) {
    if (!session || !Array.isArray(session.items)) return [];
    return session.items.slice().sort(function (a, b) {
      const diff = (session.ratings[b.id] || 1000) - (session.ratings[a.id] || 1000);
      if (diff !== 0) return diff;
      return String(a.text || '').localeCompare(String(b.text || ''));
    });
  }

  function distributeRankingToTiers(rankedItems, tiers) {
    const cleanTiers = (Array.isArray(tiers) ? tiers : []).map(function (t) {
      return {
        id: t.id,
        label: t.label,
        color: t.color,
        items: [],
      };
    });
    if (!cleanTiers.length || !Array.isArray(rankedItems) || !rankedItems.length) return cleanTiers;
    const totalItems = rankedItems.length;
    const tierCount = cleanTiers.length;
    rankedItems.forEach(function (item, idx) {
      const targetIdx = Math.min(tierCount - 1, Math.floor((idx / totalItems) * tierCount));
      cleanTiers[targetIdx].items.push(item);
    });
    return cleanTiers;
  }

  function indexRankedList(list) {
    const map = {};
    const tiers = (list && Array.isArray(list.tiers)) ? list.tiers : [];
    const maxIdx = Math.max(1, tiers.length - 1);
    tiers.forEach(function (tier, ti) {
      (tier.items || []).forEach(function (it) {
        const label = String((it && it.text) || '').trim();
        if (!label) return;
        const key = label.toLowerCase();
        if (!map[key]) {
          map[key] = {
            key: key,
            text: label,
            tierLabel: tier.label || ('N' + (ti + 1)),
            tierColor: tier.color || '#22d3ee',
            tierIndex: ti,
            tierRatio: tiers.length <= 1 ? 0 : (ti / maxIdx),
          };
        }
      });
    });
    return map;
  }

  function compareTwoLists(listA, listB) {
    const mapA = indexRankedList(listA);
    const mapB = indexRankedList(listB);
    const common = [];
    const onlyA = [];
    const onlyB = [];
    let exactMatches = 0;
    let closenessSum = 0;

    Object.keys(mapA).forEach(function (k) {
      const a = mapA[k];
      if (mapB[k]) {
        const b = mapB[k];
        const exact = a.tierIndex === b.tierIndex || a.tierLabel.toLowerCase() === b.tierLabel.toLowerCase();
        if (exact) exactMatches++;
        closenessSum += exact ? 1 : Math.max(0, 1 - Math.abs(a.tierRatio - b.tierRatio));
        common.push({
          key: k,
          text: a.text,
          tierA: a.tierLabel,
          colorA: a.tierColor,
          idxA: a.tierIndex,
          tierB: b.tierLabel,
          colorB: b.tierColor,
          idxB: b.tierIndex,
          diff: a.tierIndex - b.tierIndex, // >0 subio en B, <0 bajo en B
          exact: exact,
        });
      } else {
        onlyA.push(a);
      }
    });

    Object.keys(mapB).forEach(function (k) {
      if (!mapA[k]) onlyB.push(mapB[k]);
    });

    common.sort(function (x, y) {
      const ax = Math.min(x.idxA, x.idxB);
      const ay = Math.min(y.idxA, y.idxB);
      if (ax !== ay) return ax - ay;
      return x.text.localeCompare(y.text);
    });

    const unionSize = common.length + onlyA.length + onlyB.length;
    let affinityPct = 0;
    if (common.length > 0 && unionSize > 0) {
      const rankScore = closenessSum / common.length;
      const jaccard = common.length / unionSize;
      affinityPct = Math.round((rankScore * 0.72 + jaccard * 0.28) * 100);
    }

    return {
      common: common,
      exactMatches: exactMatches,
      onlyA: onlyA,
      onlyB: onlyB,
      affinityPct: Math.max(0, Math.min(100, affinityPct)),
    };
  }

  function collectAllTags(list) {
    const counts = {};
    const labels = {};
    const addFrom = function (arr) {
      (arr || []).forEach(function (it) {
        (it && Array.isArray(it.tags) ? it.tags : []).forEach(function (tag) {
          const clean = String(tag || '').trim();
          if (!clean) return;
          const k = clean.toLowerCase();
          counts[k] = (counts[k] || 0) + 1;
          if (!labels[k]) labels[k] = clean;
        });
      });
    };
    if (list && Array.isArray(list.tiers)) {
      list.tiers.forEach(function (t) { addFrom(t.items); });
    }
    if (list && Array.isArray(list.pool)) addFrom(list.pool);

    return Object.keys(counts)
      .map(function (k) { return { key: k, label: labels[k], count: counts[k] }; })
      .sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        return a.label.localeCompare(b.label);
      });
  }

  function matchesItemFilter(item, query, activeTag) {
    if (!item || typeof item !== 'object') return false;
    const tagClean = String(activeTag || '').trim().toLowerCase();
    if (tagClean) {
      const itemTags = Array.isArray(item.tags) ? item.tags.map(function (t) { return String(t || '').toLowerCase(); }) : [];
      if (itemTags.indexOf(tagClean) === -1) return false;
    }
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const hay = [
      item.text || '',
      item.note || '',
      Array.isArray(item.tags) ? item.tags.join(' ') : '',
    ].join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  return {
    createDuelSession,
    recordDuelVote,
    getDuelRanking,
    distributeRankingToTiers,
    compareTwoLists,
    collectAllTags,
    matchesItemFilter,
  };
})();
