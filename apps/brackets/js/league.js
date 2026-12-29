/**
 * =========================================================================
 * TORNEO & EQUIPOS v2.0 · LIGAS MULTI-JORNADA, ESTADÍSTICAS, MVP E HISTORIAL
 * (window.BRACKETS_LEAGUE)
 * - Ligas continuas con jornadas automáticas (rotación Berger) o partidos manuales
 * - Tabla general automática con desempates (Pts -> DG -> GF -> H2H -> G -> MVPs)
 * - Ranking individual de jugadores, goles/puntos, asistencias e Índice MVP
 * - Historial de temporadas/torneos y Salón de la Fama (Palmarés global)
 * =========================================================================
 */
window.BRACKETS_LEAGUE = (function () {
  'use strict';

  const MAX_HISTORY = 50;
  const MAX_MATCHDAYS = 30;
  const DEFAULT_SCORING = {
    win: 3,
    draw: 1,
    loss: 0,
    mvpBonus: 0,
  };

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function sanitizeScoring(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const w = parseInt(src.win, 10);
    const d = parseInt(src.draw, 10);
    const l = parseInt(src.loss, 10);
    const m = parseInt(src.mvpBonus, 10);
    return {
      win: clamp(isNaN(w) ? DEFAULT_SCORING.win : w, 0, 10),
      draw: clamp(isNaN(d) ? DEFAULT_SCORING.draw : d, 0, 10),
      loss: clamp(isNaN(l) ? DEFAULT_SCORING.loss : l, 0, 10),
      mvpBonus: clamp(isNaN(m) ? DEFAULT_SCORING.mvpBonus : m, 0, 5),
    };
  }

  function createEmptyLeague(seasonName, scoring, allowDraws) {
    const cleanName = String(seasonName || '').trim().slice(0, 48) || 'Temporada 1';
    return {
      seasonName: cleanName,
      scoring: sanitizeScoring(scoring),
      allowDraws: allowDraws !== false,
      teams: [],
      matchdays: [],
      createdAt: new Date().toISOString(),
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

  function normalizeEntrant(raw, idx) {
    if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return null;
    return {
      id: raw.id ? String(raw.id) : ('lt_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6)),
      name: raw.name.trim().slice(0, 42),
      members: Array.isArray(raw.members)
        ? raw.members.map(function (m) { return typeof m === 'string' ? m.trim() : (m && m.name ? String(m.name).trim() : ''); }).filter(Boolean)
        : [],
    };
  }

  function upsertTeam(league, team) {
    if (!league || !team) return;
    if (!Array.isArray(league.teams)) league.teams = [];
    const existing = league.teams.find(function (t) { return String(t.id) === String(team.id); });
    if (existing) {
      existing.name = team.name;
      if (Array.isArray(team.members) && team.members.length > 0) {
        existing.members = team.members.slice();
      }
    } else {
      league.teams.push({
        id: String(team.id),
        name: String(team.name),
        members: Array.isArray(team.members) ? team.members.slice() : [],
      });
    }
  }

  function buildBergerMatchdayPairs(teams, mdIndex) {
    const list = teams.map(function (t) { return { id: t.id, name: t.name, members: (t.members || []).slice(), bye: false }; });
    if (list.length % 2 === 1) {
      list.push({ id: '__BYE__', name: 'BYE', members: [], bye: true });
    }
    const n = list.length;
    const cycleLen = n - 1;
    const leg = Math.floor(mdIndex / cycleLen);
    const step = mdIndex % cycleLen;

    for (let s = 0; s < step; s++) {
      const last = list.pop();
      list.splice(1, 0, last);
    }

    const half = n / 2;
    const pairs = [];
    let byeTeam = null;
    for (let i = 0; i < half; i++) {
      let home = list[i];
      let away = list[n - 1 - i];
      if ((i === 0 && step % 2 === 1) || leg % 2 === 1) {
        const tmp = home;
        home = away;
        away = tmp;
      }
      if (home.bye) {
        byeTeam = { id: away.id, name: away.name };
        continue;
      }
      if (away.bye) {
        byeTeam = { id: home.id, name: home.name };
        continue;
      }
      pairs.push({ a: home, b: away });
    }
    return { pairs: pairs, byeTeam: byeTeam };
  }

  function addAutoMatchday(league, rawEntrants, shuffleFn) {
    const target = league || createEmptyLeague('Temporada 1', DEFAULT_SCORING, true);
    if (!Array.isArray(target.matchdays)) target.matchdays = [];
    if (target.matchdays.length >= MAX_MATCHDAYS) return null;

    const incoming = Array.isArray(rawEntrants)
      ? rawEntrants.map(normalizeEntrant).filter(Boolean).slice(0, 64)
      : [];

    if (incoming.length >= 2) {
      incoming.forEach(function (t) { upsertTeam(target, t); });
    }
    const roster = (target.teams || []).length >= 2
      ? target.teams.slice()
      : incoming;

    if (roster.length < 2) return null;

    // En la primera jornada barajamos si se pasó función
    const orderedRoster = (target.matchdays.length === 0 && typeof shuffleFn === 'function')
      ? shuffleFn(roster)
      : roster;
    if (target.matchdays.length === 0 && typeof shuffleFn === 'function') {
      target.teams = orderedRoster.map(function (t) {
        return { id: String(t.id), name: String(t.name), members: (t.members || []).slice() };
      });
    }

    const mdIdx = target.matchdays.length;
    const mdNum = mdIdx + 1;
    const generated = buildBergerMatchdayPairs(orderedRoster, mdIdx);

    const matches = generated.pairs.map(function (pair, idx) {
      return {
        id: 'lm_' + mdNum + '_' + idx + '_' + Math.random().toString(36).slice(2, 6),
        aId: String(pair.a.id),
        aName: String(pair.a.name),
        aMembers: Array.isArray(pair.a.members) ? pair.a.members.slice() : [],
        bId: String(pair.b.id),
        bName: String(pair.b.name),
        bMembers: Array.isArray(pair.b.members) ? pair.b.members.slice() : [],
        scoreA: '',
        scoreB: '',
        mvp: '',
        events: [],
      };
    });

    const md = {
      id: 'md_' + Date.now() + '_' + mdNum,
      number: mdNum,
      label: 'Jornada ' + mdNum,
      date: new Date().toISOString().slice(0, 10),
      byeTeam: generated.byeTeam,
      matches: matches,
    };
    target.matchdays.push(md);
    return md;
  }

  function addManualMatch(league, teamA, teamB, matchdayIdx) {
    if (!league || !teamA || !teamB) return null;
    if (String(teamA.id) === String(teamB.id)) return null;
    const a = normalizeEntrant(teamA, 0);
    const b = normalizeEntrant(teamB, 1);
    if (!a || !b) return null;

    upsertTeam(league, a);
    upsertTeam(league, b);

    if (!Array.isArray(league.matchdays)) league.matchdays = [];
    if (league.matchdays.length === 0) {
      league.matchdays.push({
        id: 'md_' + Date.now() + '_1',
        number: 1,
        label: 'Jornada 1',
        date: new Date().toISOString().slice(0, 10),
        byeTeam: null,
        matches: [],
      });
    }

    const idx = (typeof matchdayIdx === 'number' && matchdayIdx >= 0 && matchdayIdx < league.matchdays.length)
      ? matchdayIdx
      : league.matchdays.length - 1;
    const md = league.matchdays[idx];
    const match = {
      id: 'lm_man_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      aId: a.id,
      aName: a.name,
      aMembers: a.members.slice(),
      bId: b.id,
      bName: b.name,
      bMembers: b.members.slice(),
      scoreA: '',
      scoreB: '',
      mvp: '',
      events: [],
    };
    md.matches.push(match);
    return match;
  }

  function setMatchPlayerStats(match, mvpName, eventsList) {
    if (!match) return;
    match.mvp = String(mvpName || '').trim().slice(0, 42);
    const list = Array.isArray(eventsList) ? eventsList : [];
    match.events = list
      .map(function (ev) {
        if (!ev || typeof ev.player !== 'string' || !ev.player.trim()) return null;
        const g = clamp(parseInt(ev.goals, 10) || 0, 0, 99);
        const a = clamp(parseInt(ev.assists, 10) || 0, 0, 99);
        if (g === 0 && a === 0) return null;
        return {
          player: ev.player.trim().slice(0, 42),
          team: ev.team === 'b' ? 'b' : 'a',
          goals: g,
          assists: a,
        };
      })
      .filter(Boolean);
  }

  function resolveMvpTeamSide(match) {
    if (!match || !match.mvp) return null;
    const target = match.mvp.trim().toLowerCase();
    if (!target) return null;
    const aMem = Array.isArray(match.aMembers) ? match.aMembers : [];
    const bMem = Array.isArray(match.bMembers) ? match.bMembers : [];
    if (aMem.some(function (n) { return String(n).trim().toLowerCase() === target; })) return 'a';
    if (bMem.some(function (n) { return String(n).trim().toLowerCase() === target; })) return 'b';
    if (String(match.aName || '').trim().toLowerCase() === target) return 'a';
    if (String(match.bName || '').trim().toLowerCase() === target) return 'b';
    return null;
  }

  function ensureH2H(h2h, idA, idB) {
    if (!h2h[idA]) h2h[idA] = {};
    if (!h2h[idA][idB]) h2h[idA][idB] = { pts: 0, dg: 0, gf: 0 };
    return h2h[idA][idB];
  }

  function computeLeagueStandings(league) {
    if (!league) return [];
    const scoring = sanitizeScoring(league.scoring);
    const allowDraws = league.allowDraws !== false;
    const rowsById = {};
    const h2h = {};

    function ensureRow(id, name, members) {
      const key = String(id);
      if (!rowsById[key]) {
        rowsById[key] = {
          id: key,
          name: String(name || 'Equipo'),
          members: Array.isArray(members) ? members.slice() : [],
          pj: 0,
          g: 0,
          e: 0,
          p: 0,
          gf: 0,
          gc: 0,
          dg: 0,
          mvps: 0,
          pts: 0,
          form: [],
          pos: 0,
        };
      }
      return rowsById[key];
    }

    (league.teams || []).forEach(function (t) { ensureRow(t.id, t.name, t.members); });

    (league.matchdays || []).forEach(function (md) {
      (md.matches || []).forEach(function (m) {
        const a = ensureRow(m.aId, m.aName, m.aMembers);
        const b = ensureRow(m.bId, m.bName, m.bMembers);
        if (!isMatchPlayed(m, allowDraws)) return;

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
          a.pts += scoring.win;
          b.pts += scoring.loss;
          ab.pts += scoring.win;
          ba.pts += scoring.loss;
          a.form.push('W');
          b.form.push('L');
        } else if (sB > sA) {
          b.g++;
          a.p++;
          b.pts += scoring.win;
          a.pts += scoring.loss;
          ba.pts += scoring.win;
          ab.pts += scoring.loss;
          b.form.push('W');
          a.form.push('L');
        } else {
          a.e++;
          b.e++;
          a.pts += scoring.draw;
          b.pts += scoring.draw;
          ab.pts += scoring.draw;
          ba.pts += scoring.draw;
          a.form.push('D');
          b.form.push('D');
        }

        const mvpSide = resolveMvpTeamSide(m);
        if (mvpSide === 'a') {
          a.mvps++;
          a.pts += scoring.mvpBonus;
        } else if (mvpSide === 'b') {
          b.mvps++;
          b.pts += scoring.mvpBonus;
        }
      });
    });

    const rows = Object.keys(rowsById).map(function (k) {
      const r = rowsById[k];
      r.dg = r.gf - r.gc;
      if (r.form.length > 5) r.form = r.form.slice(-5);
      return r;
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
      if (b.mvps !== a.mvps) return b.mvps - a.mvps;
      return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
    });

    rows.forEach(function (r, idx) { r.pos = idx + 1; });
    return rows;
  }

  function computePlayerLeaderboard(league) {
    if (!league) return { players: [], seasonMvp: null, topScorer: null, topAssister: null };
    const allowDraws = league.allowDraws !== false;
    const byKey = {};

    function ensurePlayer(name, teamName) {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!byKey[key]) {
        byKey[key] = {
          name: clean,
          teamName: teamName || '',
          pj: 0,
          wins: 0,
          goals: 0,
          assists: 0,
          mvps: 0,
          score: 0,
          rank: 0,
        };
      } else if (!byKey[key].teamName && teamName) {
        byKey[key].teamName = teamName;
      }
      return byKey[key];
    }

    (league.teams || []).forEach(function (t) {
      const mems = Array.isArray(t.members) && t.members.length ? t.members : [t.name];
      mems.forEach(function (name) { ensurePlayer(name, t.name); });
    });

    (league.matchdays || []).forEach(function (md) {
      (md.matches || []).forEach(function (m) {
        const played = isMatchPlayed(m, allowDraws);
        const sA = played ? parseScore(m.scoreA) : null;
        const sB = played ? parseScore(m.scoreB) : null;

        if (played) {
          const aRoster = Array.isArray(m.aMembers) && m.aMembers.length ? m.aMembers : [m.aName];
          const bRoster = Array.isArray(m.bMembers) && m.bMembers.length ? m.bMembers : [m.bName];
          aRoster.forEach(function (n) {
            const p = ensurePlayer(n, m.aName);
            if (!p) return;
            p.pj++;
            if (sA > sB) p.wins++;
          });
          bRoster.forEach(function (n) {
            const p = ensurePlayer(n, m.bName);
            if (!p) return;
            p.pj++;
            if (sB > sA) p.wins++;
          });
        }

        if (Array.isArray(m.events)) {
          m.events.forEach(function (ev) {
            if (!ev || !ev.player) return;
            const teamName = ev.team === 'b' ? m.bName : m.aName;
            const p = ensurePlayer(ev.player, teamName);
            if (!p) return;
            p.goals += parseInt(ev.goals, 10) || 0;
            p.assists += parseInt(ev.assists, 10) || 0;
          });
        }

        if (m.mvp && String(m.mvp).trim()) {
          const side = resolveMvpTeamSide(m);
          const teamName = side === 'a' ? m.aName : (side === 'b' ? m.bName : '');
          const p = ensurePlayer(m.mvp, teamName);
          if (p) p.mvps++;
        }
      });
    });

    const players = Object.keys(byKey).map(function (k) {
      const p = byKey[k];
      p.score = Number((p.mvps * 5 + p.goals * 2 + p.assists * 1.5 + p.wins * 1).toFixed(1));
      return p;
    });

    players.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.mvps !== a.mvps) return b.mvps - a.mvps;
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
    });

    players.forEach(function (p, idx) { p.rank = idx + 1; });

    const seasonMvp = players.length && players[0].score > 0 ? players[0] : null;
    const byGoals = players.slice().sort(function (a, b) { return b.goals - a.goals || b.score - a.score; });
    const topScorer = byGoals.length && byGoals[0].goals > 0 ? byGoals[0] : null;
    const byAssists = players.slice().sort(function (a, b) { return b.assists - a.assists || b.score - a.score; });
    const topAssister = byAssists.length && byAssists[0].assists > 0 ? byAssists[0] : null;

    return {
      players: players,
      seasonMvp: seasonMvp,
      topScorer: topScorer,
      topAssister: topAssister,
    };
  }

  function getLeagueSummary(league) {
    if (!league || !Array.isArray(league.matchdays)) {
      return {
        standings: [],
        leaderboard: { players: [], seasonMvp: null, topScorer: null, topAssister: null },
        totalMatches: 0,
        playedMatches: 0,
        remainingMatches: 0,
        matchdaysCount: 0,
        leader: null,
      };
    }

    const allowDraws = league.allowDraws !== false;
    let totalMatches = 0;
    let playedMatches = 0;
    league.matchdays.forEach(function (md) {
      (md.matches || []).forEach(function (m) {
        totalMatches++;
        if (isMatchPlayed(m, allowDraws)) playedMatches++;
      });
    });

    const standings = computeLeagueStandings(league);
    const leaderboard = computePlayerLeaderboard(league);
    return {
      standings: standings,
      leaderboard: leaderboard,
      totalMatches: totalMatches,
      playedMatches: playedMatches,
      remainingMatches: Math.max(0, totalMatches - playedMatches),
      matchdaysCount: league.matchdays.length,
      leader: playedMatches > 0 && standings.length ? standings[0] : null,
    };
  }

  function simulateMatchday(league, matchdayIdx, randFn) {
    if (!league || !Array.isArray(league.matchdays) || !league.matchdays[matchdayIdx]) {
      return { resolved: 0, matchdayLabel: '' };
    }
    const rng = typeof randFn === 'function' ? randFn : Math.random;
    const md = league.matchdays[matchdayIdx];
    const allowDraws = league.allowDraws !== false;
    let resolved = 0;

    (md.matches || []).forEach(function (m) {
      if (isMatchPlayed(m, allowDraws)) return;
      let sA = Math.floor(rng() * 5);
      let sB = Math.floor(rng() * 5);
      if (!allowDraws && sA === sB) {
        if (rng() < 0.5) sA++;
        else sB++;
      }
      m.scoreA = String(sA);
      m.scoreB = String(sB);

      const aRoster = Array.isArray(m.aMembers) && m.aMembers.length ? m.aMembers : [m.aName];
      const bRoster = Array.isArray(m.bMembers) && m.bMembers.length ? m.bMembers : [m.bName];
      const eventsMap = {};
      function addStat(player, team, field) {
        const key = team + '|' + player;
        if (!eventsMap[key]) eventsMap[key] = { player: player, team: team, goals: 0, assists: 0 };
        eventsMap[key][field]++;
      }
      for (let i = 0; i < sA; i++) {
        const scorer = aRoster[Math.floor(rng() * aRoster.length)];
        addStat(scorer, 'a', 'goals');
        if (aRoster.length > 1 && rng() < 0.65) {
          const assister = aRoster[Math.floor(rng() * aRoster.length)];
          if (assister !== scorer) addStat(assister, 'a', 'assists');
        }
      }
      for (let i = 0; i < sB; i++) {
        const scorer = bRoster[Math.floor(rng() * bRoster.length)];
        addStat(scorer, 'b', 'goals');
        if (bRoster.length > 1 && rng() < 0.65) {
          const assister = bRoster[Math.floor(rng() * bRoster.length)];
          if (assister !== scorer) addStat(assister, 'b', 'assists');
        }
      }
      const evArr = Object.keys(eventsMap).map(function (k) { return eventsMap[k]; });
      const winPool = sA > sB ? aRoster : (sB > sA ? bRoster : aRoster.concat(bRoster));
      const mvp = winPool[Math.floor(rng() * winPool.length)] || '';
      setMatchPlayerStats(m, mvp, evArr);
      resolved++;
    });

    return { resolved: resolved, matchdayLabel: md.label };
  }

  function createHistoryEntry(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return null;
    const mode = snapshot.sourceMode || snapshot.mode || 'bracket';
    const title = String(snapshot.title || 'Torneo & Equipos').trim().slice(0, 60);

    if (mode === 'league' && snapshot.league && Array.isArray(snapshot.league.matchdays)) {
      const sum = getLeagueSummary(snapshot.league);
      if (sum.playedMatches === 0 && sum.standings.length === 0) return null;
      return {
        id: 'hist_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        archivedAt: new Date().toISOString(),
        title: title + ' · ' + (snapshot.league.seasonName || 'Temporada'),
        format: 'league',
        formatLabel: 'Liga Multi-Jornada',
        champion: sum.standings[0] ? sum.standings[0].name : '',
        runnerUp: sum.standings[1] ? sum.standings[1].name : '',
        third: sum.standings[2] ? sum.standings[2].name : '',
        mvp: sum.leaderboard.seasonMvp ? sum.leaderboard.seasonMvp.name : '',
        topScorer: sum.leaderboard.topScorer ? (sum.leaderboard.topScorer.name + ' (' + sum.leaderboard.topScorer.goals + ')') : '',
        participantsCount: sum.standings.length,
        matchesPlayed: sum.playedMatches,
        matchdaysCount: sum.matchdaysCount,
      };
    }

    if (mode === 'groups' && snapshot.groupStage && window.BRACKETS_GROUPS) {
      const sum = window.BRACKETS_GROUPS.getGroupStageSummary(snapshot.groupStage);
      if (!sum.totalMatches) return null;
      const top = sum.leader || (sum.groupTables[0] && sum.groupTables[0].standings[0]);
      const second = sum.groupTables[0] && sum.groupTables[0].standings[1];
      const third = sum.groupTables[0] && sum.groupTables[0].standings[2];
      return {
        id: 'hist_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        archivedAt: new Date().toISOString(),
        title: title,
        format: 'groups',
        formatLabel: snapshot.groupStage.groups.length === 1 ? 'Liga Round-Robin' : 'Fase de Grupos',
        champion: top ? top.name : '',
        runnerUp: second ? second.name : '',
        third: third ? third.name : '',
        mvp: '',
        topScorer: '',
        participantsCount: sum.groupTables.reduce(function (s, gt) { return s + gt.standings.length; }, 0),
        matchesPlayed: sum.playedMatches,
        matchdaysCount: 0,
      };
    }

    if (snapshot.bracketFormat === 'double' && snapshot.doubleElim && window.BRACKETS_DOUBLE_ELIM) {
      const sum = window.BRACKETS_DOUBLE_ELIM.getSummary(snapshot.doubleElim);
      if (!sum || !sum.champion) return null;
      return {
        id: 'hist_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        archivedAt: new Date().toISOString(),
        title: title,
        format: 'double',
        formatLabel: 'Doble Eliminación',
        champion: sum.champion.name,
        runnerUp: sum.runnerUp ? sum.runnerUp.name : '',
        third: sum.third ? sum.third.name : '',
        mvp: '',
        topScorer: '',
        participantsCount: snapshot.doubleElim.size || 0,
        matchesPlayed: 0,
        matchdaysCount: 0,
      };
    }

    if (snapshot.bracket && Array.isArray(snapshot.bracket.rounds) && snapshot.bracket.rounds.length) {
      const f = snapshot.bracket.rounds[snapshot.bracket.rounds.length - 1].matches[0];
      if (!f || !f.winner) return null;
      const ru = f.a && f.b ? (String(f.winner.id) === String(f.a.id) ? f.b : f.a) : null;
      const tp = snapshot.thirdPlaceEnabled !== false && snapshot.bracket.thirdPlace && snapshot.bracket.thirdPlace.winner
        ? snapshot.bracket.thirdPlace.winner
        : null;
      return {
        id: 'hist_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        archivedAt: new Date().toISOString(),
        title: title,
        format: 'single',
        formatLabel: 'Eliminación Directa',
        champion: f.winner.name,
        runnerUp: ru && !ru.bye ? ru.name : '',
        third: tp ? tp.name : '',
        mvp: '',
        topScorer: '',
        participantsCount: snapshot.bracket.size || 0,
        matchesPlayed: 0,
        matchdaysCount: 0,
      };
    }

    return null;
  }

  function computeHallOfFame(historyList) {
    if (!Array.isArray(historyList) || !historyList.length) return [];
    const map = {};

    function ensure(name) {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const k = clean.toLowerCase();
      if (!map[k]) {
        map[k] = {
          name: clean,
          titles: 0,
          runnerUps: 0,
          thirds: 0,
          podiums: 0,
          mvpAwards: 0,
        };
      }
      return map[k];
    }

    historyList.forEach(function (h) {
      if (!h) return;
      if (h.champion) {
        const c = ensure(h.champion);
        if (c) { c.titles++; c.podiums++; }
      }
      if (h.runnerUp) {
        const r = ensure(h.runnerUp);
        if (r) { r.runnerUps++; r.podiums++; }
      }
      if (h.third) {
        const t = ensure(h.third);
        if (t) { t.thirds++; t.podiums++; }
      }
      if (h.mvp) {
        const m = ensure(h.mvp);
        if (m) { m.mvpAwards++; }
      }
    });

    return Object.keys(map)
      .map(function (k) { return map[k]; })
      .sort(function (a, b) {
        if (b.titles !== a.titles) return b.titles - a.titles;
        if (b.runnerUps !== a.runnerUps) return b.runnerUps - a.runnerUps;
        if (b.thirds !== a.thirds) return b.thirds - a.thirds;
        if (b.mvpAwards !== a.mvpAwards) return b.mvpAwards - a.mvpAwards;
        return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
      });
  }

  return {
    MAX_HISTORY: MAX_HISTORY,
    MAX_MATCHDAYS: MAX_MATCHDAYS,
    DEFAULT_SCORING: DEFAULT_SCORING,
    sanitizeScoring: sanitizeScoring,
    createEmptyLeague: createEmptyLeague,
    parseScore: parseScore,
    isMatchPlayed: isMatchPlayed,
    isMatchDrawBlocked: isMatchDrawBlocked,
    addAutoMatchday: addAutoMatchday,
    addManualMatch: addManualMatch,
    setMatchPlayerStats: setMatchPlayerStats,
    computeLeagueStandings: computeLeagueStandings,
    computePlayerLeaderboard: computePlayerLeaderboard,
    getLeagueSummary: getLeagueSummary,
    simulateMatchday: simulateMatchday,
    createHistoryEntry: createHistoryEntry,
    computeHallOfFame: computeHallOfFame,
  };
})();
