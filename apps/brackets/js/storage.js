/**
 * =========================================================================
 * TORNEO & EQUIPOS v2.0 · PERSISTENCIA Y EXPORTACIÓN (window.BRACKETS_STORAGE)
 * - localStorage (rdev_brackets_v1, rdev_brackets_presets_v1)
 * - Portapapeles para WhatsApp, respaldo JSON y Excel (.xlsx via SheetJS / CSV)
 * =========================================================================
 */
window.BRACKETS_STORAGE = (function () {
  'use strict';

  const STATE_KEY = 'rdev_brackets_v1';
  const PRESETS_KEY = 'rdev_brackets_presets_v1';
  const MAX_PRESETS = 30;

  function safeRead(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function safeWrite(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch (_) {
      return false;
    }
  }

  function clampLevel(val) {
    const n = parseInt(val, 10);
    if (isNaN(n)) return 3;
    return Math.max(1, Math.min(5, n));
  }

  function normalizeParticipant(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const txt = raw.trim();
      if (!txt) return null;
      const m = txt.match(/^(.*?)\s*[\*|]\s*([1-5])\s*$/);
      if (m && m[1].trim()) {
        return {
          id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          name: m[1].trim().slice(0, 42),
          level: clampLevel(m[2]),
        };
      }
      return {
        id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        name: txt.slice(0, 42),
        level: 3,
      };
    }
    if (typeof raw === 'object' && typeof raw.name === 'string' && raw.name.trim()) {
      return {
        id: raw.id ? String(raw.id) : 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        name: raw.name.trim().slice(0, 42),
        level: clampLevel(raw.level),
      };
    }
    return null;
  }

  function loadState() {
    return safeRead(STATE_KEY);
  }

  function saveState(state) {
    const snapshot = {
      title: state.title,
      mode: state.mode,
      soundEnabled: state.soundEnabled,
      participants: state.participants,
      teamSettings: state.teamSettings,
      teams: state.teams,
      groupSettings: state.groupSettings || null,
      groupStage: state.groupStage || null,
      bracketFormat: state.bracketFormat === 'double' ? 'double' : 'single',
      doubleElim: state.doubleElim || null,
      league: state.league || null,
      history: Array.isArray(state.history) ? state.history : [],
      thirdPlaceEnabled: state.thirdPlaceEnabled,
      consolationEnabled: state.consolationEnabled,
      bracket: state.bracket,
    };
    return safeWrite(STATE_KEY, snapshot);
  }

  function loadPresets() {
    const list = safeRead(PRESETS_KEY);
    return Array.isArray(list) ? list : [];
  }

  function savePresets(list) {
    const trimmed = Array.isArray(list) ? list.slice(0, MAX_PRESETS) : [];
    return safeWrite(PRESETS_KEY, trimmed);
  }

  function copyTextReliable(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return fallbackCopy(text);
      });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function formatTeamsWhatsApp(state) {
    const lines = ['*' + (state.title || 'Torneo & Equipos') + ' — Equipos Generados*', ''];
    state.teams.forEach(function (team) {
      const avg = team.members.length
        ? (team.members.reduce(function (acc, m) { return acc + (m.level || 3); }, 0) / team.members.length).toFixed(1)
        : '0';
      lines.push('*' + team.name + '* (' + team.members.length + ' integrantes' + (state.teamSettings.balance ? ' · Prom. Nv ' + avg : '') + ')');
      team.members.forEach(function (m, idx) {
        const cap = team.captainId && team.captainId === m.id ? ' [Capitan]' : '';
        const lvl = state.teamSettings.balance ? ' (Nv ' + (m.level || 3) + ')' : '';
        lines.push('  ' + (idx + 1) + '. ' + m.name + cap + lvl);
      });
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  function formatBracketWhatsApp(state, summary) {
    if (state && state.bracketFormat === 'double' && state.doubleElim) {
      const de = state.doubleElim;
      const lines = ['*' + (state.title || 'Torneo & Equipos') + ' — Doble Eliminación*', ''];
      if (summary && summary.champion) {
        lines.push('*Campeon:* ' + summary.champion.name);
        if (summary.runnerUp) lines.push('*Subcampeon:* ' + summary.runnerUp.name);
        if (summary.third) lines.push('*Tercer lugar:* ' + summary.third.name);
        lines.push('');
      }
      function pushMatchLines(rounds, prefix) {
        (rounds || []).forEach(function (round) {
          lines.push('*' + round.label + '*');
          round.matches.forEach(function (m, idx) {
            const aName = m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir';
            const bName = m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir';
            const sA = m.scoreA !== '' && m.scoreA != null ? ' [' + m.scoreA + ']' : '';
            const sB = m.scoreB !== '' && m.scoreB != null ? ' [' + m.scoreB + ']' : '';
            const winTag = m.winner && !m.winner.bye ? '  -> Ganador: ' + m.winner.name : '';
            lines.push('  ' + prefix + (idx + 1) + ': ' + aName + sA + ' vs ' + bName + sB + winTag);
          });
          lines.push('');
        });
      }
      lines.push('*--- LLAVE DE GANADORES (WINNERS) ---*');
      pushMatchLines(de.winners && de.winners.rounds, 'W');
      lines.push('*--- LLAVE DE PERDEDORES (LOSERS) ---*');
      pushMatchLines(de.losers && de.losers.rounds, 'L');
      if (de.grandFinal) {
        const gf = de.grandFinal;
        lines.push('*--- GRAN FINAL ---*');
        lines.push(
          '  ' + (gf.a ? gf.a.name : 'Por definir') +
          (gf.scoreA !== '' && gf.scoreA != null ? ' [' + gf.scoreA + ']' : '') +
          ' vs ' + (gf.b ? gf.b.name : 'Por definir') +
          (gf.scoreB !== '' && gf.scoreB != null ? ' [' + gf.scoreB + ']' : '') +
          (gf.winner ? '  -> Ganador: ' + gf.winner.name : '')
        );
      }
      if (de.grandFinalReset && de.grandFinalReset.active) {
        const gr = de.grandFinalReset;
        lines.push('');
        lines.push('*--- GRAN FINAL (RESET) ---*');
        lines.push(
          '  ' + (gr.a ? gr.a.name : 'Por definir') +
          (gr.scoreA !== '' && gr.scoreA != null ? ' [' + gr.scoreA + ']' : '') +
          ' vs ' + (gr.b ? gr.b.name : 'Por definir') +
          (gr.scoreB !== '' && gr.scoreB != null ? ' [' + gr.scoreB + ']' : '') +
          (gr.winner ? '  -> Campeon: ' + gr.winner.name : '')
        );
      }
      return lines.join('\n').trim();
    }

    const bracket = state.bracket;
    const lines = ['*' + (state.title || 'Torneo & Equipos') + ' — Llaves de Torneo*', ''];

    if (summary && summary.champion) {
      lines.push('*Campeon:* ' + summary.champion.name);
      if (summary.runnerUp) lines.push('*Subcampeon:* ' + summary.runnerUp.name);
      if (summary.third) lines.push('*Tercer lugar:* ' + summary.third.name);
      lines.push('');
    }

    if (bracket && Array.isArray(bracket.rounds)) {
      bracket.rounds.forEach(function (round) {
        lines.push('*' + round.label + '*');
        round.matches.forEach(function (m, idx) {
          const aName = m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir';
          const bName = m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir';
          const sA = m.scoreA !== '' && m.scoreA != null ? ' [' + m.scoreA + ']' : '';
          const sB = m.scoreB !== '' && m.scoreB != null ? ' [' + m.scoreB + ']' : '';
          const winTag = m.winner ? '  -> Ganador: ' + m.winner.name : '';
          lines.push('  P' + (idx + 1) + ': ' + aName + sA + ' vs ' + bName + sB + winTag);
        });
        lines.push('');
      });
    }

    if (bracket && bracket.thirdPlace && state.thirdPlaceEnabled) {
      const tm = bracket.thirdPlace;
      const aName = tm.a ? tm.a.name : 'Perdedor Semi 1';
      const bName = tm.b ? tm.b.name : 'Perdedor Semi 2';
      const sA = tm.scoreA !== '' && tm.scoreA != null ? ' [' + tm.scoreA + ']' : '';
      const sB = tm.scoreB !== '' && tm.scoreB != null ? ' [' + tm.scoreB + ']' : '';
      const winTag = tm.winner ? '  -> 3er Lugar: ' + tm.winner.name : '';
      lines.push('*Partido por el 3er Lugar*');
      lines.push('  ' + aName + sA + ' vs ' + bName + sB + winTag);
      lines.push('');
    }

    if (bracket && bracket.consolation && state.consolationEnabled && Array.isArray(bracket.consolation.rounds)) {
      lines.push('*--- LLAVE DE PERDEDORES (CONSOLACION) ---*');
      if (summary && summary.consolationChamp) {
        lines.push('*Campeon Consolacion:* ' + summary.consolationChamp.name);
      }
      bracket.consolation.rounds.forEach(function (round) {
        lines.push('*' + round.label + '*');
        round.matches.forEach(function (m, idx) {
          const aName = m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir';
          const bName = m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir';
          const sA = m.scoreA !== '' && m.scoreA != null ? ' [' + m.scoreA + ']' : '';
          const sB = m.scoreB !== '' && m.scoreB != null ? ' [' + m.scoreB + ']' : '';
          const winTag = m.winner ? '  -> Ganador: ' + m.winner.name : '';
          lines.push('  C' + (idx + 1) + ': ' + aName + sA + ' vs ' + bName + sB + winTag);
        });
        lines.push('');
      });
    }

    return lines.join('\n').trim();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function slugTitle(str) {
    return String(str || 'torneo')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'torneo';
  }

  function exportCsvFallback(rows, filenameBase) {
    const csv = '\uFEFF' + rows.map(function (r) {
      return r.map(function (cell) {
        const s = String(cell == null ? '' : cell).replace(/"/g, '""');
        return '"' + s + '"';
      }).join(',');
    }).join('\r\n');
    const filename = filenameBase + '.csv';
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename);
    return { ok: true, format: 'csv', filename: filename };
  }

  function exportTeamsExcel(state) {
    if (!state.teams || !state.teams.length) return { ok: false };
    const base = slugTitle(state.title) + '_equipos';
    const maxLen = state.teams.reduce(function (m, t) { return Math.max(m, t.members.length); }, 0);
    const header = state.teams.map(function (t) { return t.name; });
    const rows = [header];
    for (let i = 0; i < maxLen; i++) {
      rows.push(state.teams.map(function (t) {
        const m = t.members[i];
        if (!m) return '';
        const cap = t.captainId === m.id ? ' (Capitan)' : '';
        return m.name + cap;
      }));
    }

    if (window.XLSX && window.XLSX.utils) {
      const wb = window.XLSX.utils.book_new();
      const ws = window.XLSX.utils.aoa_to_sheet(rows);
      window.XLSX.utils.book_append_sheet(wb, ws, 'Equipos');
      const detailRows = [['Equipo', 'Participante', 'Rol', 'Nivel']];
      state.teams.forEach(function (t) {
        t.members.forEach(function (m) {
          detailRows.push([t.name, m.name, t.captainId === m.id ? 'Capitan' : 'Integrante', m.level || 3]);
        });
      });
      const ws2 = window.XLSX.utils.aoa_to_sheet(detailRows);
      window.XLSX.utils.book_append_sheet(wb, ws2, 'Detalle');
      const filename = base + '.xlsx';
      window.XLSX.writeFile(wb, filename);
      return { ok: true, format: 'xlsx', filename: filename };
    }

    return exportCsvFallback(rows, base);
  }

  function exportBracketExcel(state, summary) {
    if (state && state.bracketFormat === 'double' && state.doubleElim) {
      const de = state.doubleElim;
      const base = slugTitle(state.title) + '_doble_eliminacion';
      const header = ['Ronda', 'Partido', 'Lado A', 'Marcador A', 'Lado B', 'Marcador B', 'Ganador'];
      function toRows(rounds, prefix) {
        const out = [header];
        (rounds || []).forEach(function (round) {
          round.matches.forEach(function (m, idx) {
            out.push([
              round.label,
              prefix + (idx + 1),
              m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir',
              m.scoreA !== '' && m.scoreA != null ? m.scoreA : '',
              m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir',
              m.scoreB !== '' && m.scoreB != null ? m.scoreB : '',
              m.winner && !m.winner.bye ? m.winner.name : '',
            ]);
          });
        });
        return out;
      }
      const wRows = toRows(de.winners && de.winners.rounds, 'W');
      const lRows = toRows(de.losers && de.losers.rounds, 'L');
      const gfRows = [header];
      if (de.grandFinal) {
        const gf = de.grandFinal;
        gfRows.push([
          'Gran Final', 'GF1',
          gf.a ? gf.a.name : 'Por definir',
          gf.scoreA !== '' && gf.scoreA != null ? gf.scoreA : '',
          gf.b ? gf.b.name : 'Por definir',
          gf.scoreB !== '' && gf.scoreB != null ? gf.scoreB : '',
          gf.winner ? gf.winner.name : '',
        ]);
      }
      if (de.grandFinalReset && de.grandFinalReset.active) {
        const gr = de.grandFinalReset;
        gfRows.push([
          'Gran Final (Reset)', 'GF2',
          gr.a ? gr.a.name : 'Por definir',
          gr.scoreA !== '' && gr.scoreA != null ? gr.scoreA : '',
          gr.b ? gr.b.name : 'Por definir',
          gr.scoreB !== '' && gr.scoreB != null ? gr.scoreB : '',
          gr.winner ? gr.winner.name : '',
        ]);
      }
      if (summary && summary.champion) {
        gfRows.push([]);
        gfRows.push(['Podio', 'Ganador']);
        gfRows.push(['Campeon', summary.champion.name]);
        if (summary.runnerUp) gfRows.push(['Subcampeon', summary.runnerUp.name]);
        if (summary.third) gfRows.push(['3er Lugar', summary.third.name]);
      }

      if (window.XLSX && window.XLSX.utils) {
        const wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(wRows), 'Winners');
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(lRows), 'Losers');
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(gfRows), 'Gran_Final');
        const filename = base + '.xlsx';
        window.XLSX.writeFile(wb, filename);
        return { ok: true, format: 'xlsx', filename: filename };
      }
      return exportCsvFallback(wRows.concat([[]], lRows, [[]], gfRows), base);
    }

    if (!state.bracket || !Array.isArray(state.bracket.rounds)) return { ok: false };
    const base = slugTitle(state.title) + '_llaves';
    const rows = [['Ronda', 'Partido', 'Lado A', 'Marcador A', 'Lado B', 'Marcador B', 'Ganador']];

    state.bracket.rounds.forEach(function (round) {
      round.matches.forEach(function (m, idx) {
        rows.push([
          round.label,
          'Partido ' + (idx + 1),
          m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir',
          m.scoreA !== '' && m.scoreA != null ? m.scoreA : '',
          m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir',
          m.scoreB !== '' && m.scoreB != null ? m.scoreB : '',
          m.winner ? m.winner.name : '',
        ]);
      });
    });

    if (state.bracket.thirdPlace && state.thirdPlaceEnabled) {
      const tm = state.bracket.thirdPlace;
      rows.push([
        '3er Lugar',
        'Definicion',
        tm.a ? tm.a.name : 'Por definir',
        tm.scoreA !== '' && tm.scoreA != null ? tm.scoreA : '',
        tm.b ? tm.b.name : 'Por definir',
        tm.scoreB !== '' && tm.scoreB != null ? tm.scoreB : '',
        tm.winner ? tm.winner.name : '',
      ]);
    }

    if (summary && summary.champion) {
      rows.push([]);
      rows.push(['Podio', 'Ganador']);
      rows.push(['Campeon', summary.champion.name]);
      if (summary.runnerUp) rows.push(['Subcampeon', summary.runnerUp.name]);
      if (summary.third) rows.push(['3er Lugar', summary.third.name]);
      if (summary.consolationChamp) rows.push(['Campeon Consolacion', summary.consolationChamp.name]);
    }

    if (state.bracket.consolation && state.consolationEnabled && Array.isArray(state.bracket.consolation.rounds)) {
      rows.push([]);
      rows.push(['LLAVE DE PERDEDORES (CONSOLACION)']);
      state.bracket.consolation.rounds.forEach(function (round) {
        round.matches.forEach(function (m, idx) {
          rows.push([
            'Cons. - ' + round.label,
            'Partido ' + (idx + 1),
            m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir',
            m.scoreA !== '' && m.scoreA != null ? m.scoreA : '',
            m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir',
            m.scoreB !== '' && m.scoreB != null ? m.scoreB : '',
            m.winner ? m.winner.name : '',
          ]);
        });
      });
    }

    if (window.XLSX && window.XLSX.utils) {
      const wb = window.XLSX.utils.book_new();
      const ws = window.XLSX.utils.aoa_to_sheet(rows);
      window.XLSX.utils.book_append_sheet(wb, ws, 'Llaves');
      const filename = base + '.xlsx';
      window.XLSX.writeFile(wb, filename);
      return { ok: true, format: 'xlsx', filename: filename };
    }

    return exportCsvFallback(rows, base);
  }

  function formatGroupsWhatsApp(state, summary) {
    const gs = state && state.groupStage;
    if (!gs || !Array.isArray(gs.groups) || !gs.groups.length) return '';
    const groupsApi = window.BRACKETS_GROUPS;
    const sum = summary || (groupsApi ? groupsApi.getGroupStageSummary(gs) : null);
    if (!sum) return '';

    const lines = ['*' + (state.title || 'Torneo & Equipos') + ' — Fase de Grupos*', ''];
    sum.groupTables.forEach(function (gt) {
      lines.push('*' + gt.group.name + '* (' + gt.played + '/' + gt.total + ' jugados)');
      gt.standings.forEach(function (row) {
        const dgText = row.dg > 0 ? ('+' + row.dg) : String(row.dg);
        const qTag = row.qualified ? ' [Q]' : '';
        lines.push(
          '  ' + row.pos + '. ' + row.name + qTag + ' | ' + row.pts + ' pts' +
          ' (PJ:' + row.pj + ' G:' + row.g + ' E:' + row.e + ' P:' + row.p + ' DG:' + dgText + ')'
        );
      });
      const playedLines = [];
      (gt.group.rounds || []).forEach(function (rnd) {
        (rnd.matches || []).forEach(function (m) {
          const played = groupsApi
            ? groupsApi.isMatchPlayed(m, gs.config && gs.config.allowDraws)
            : (m.scoreA !== '' && m.scoreA != null && m.scoreB !== '' && m.scoreB != null);
          if (played) {
            playedLines.push('  ' + rnd.label + ': ' + m.a.name + ' ' + m.scoreA + '-' + m.scoreB + ' ' + m.b.name);
          }
        });
      });
      if (playedLines.length) {
        lines.push('  Resultados:');
        lines.push.apply(lines, playedLines);
      }
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  function exportGroupsExcel(state, summary) {
    const gs = state && state.groupStage;
    if (!gs || !Array.isArray(gs.groups) || !gs.groups.length) return { ok: false };
    const groupsApi = window.BRACKETS_GROUPS;
    const sum = summary || (groupsApi ? groupsApi.getGroupStageSummary(gs) : null);
    if (!sum) return { ok: false };

    const base = slugTitle(state.title) + '_grupos';
    const standingsRows = [['Grupo', 'Pos', 'Equipo', 'PJ', 'G', 'E', 'P', 'GF', 'GC', 'DG', 'Pts', 'Clasifica']];
    const matchRows = [['Grupo', 'Jornada', 'Local', 'Marcador A', 'Marcador B', 'Visitante', 'Estado']];

    sum.groupTables.forEach(function (gt) {
      gt.standings.forEach(function (row) {
        standingsRows.push([
          gt.group.name,
          row.pos,
          row.name,
          row.pj,
          row.g,
          row.e,
          row.p,
          row.gf,
          row.gc,
          row.dg,
          row.pts,
          row.qualified ? 'Si' : 'No',
        ]);
      });

      (gt.group.rounds || []).forEach(function (rnd) {
        (rnd.matches || []).forEach(function (m) {
          const played = groupsApi
            ? groupsApi.isMatchPlayed(m, gs.config && gs.config.allowDraws)
            : (m.scoreA !== '' && m.scoreA != null && m.scoreB !== '' && m.scoreB != null);
          matchRows.push([
            gt.group.name,
            rnd.label,
            m.a ? m.a.name : '',
            m.scoreA !== '' && m.scoreA != null ? m.scoreA : '',
            m.scoreB !== '' && m.scoreB != null ? m.scoreB : '',
            m.b ? m.b.name : '',
            played ? 'Jugado' : 'Pendiente',
          ]);
        });
      });
    });

    if (window.XLSX && window.XLSX.utils) {
      const wb = window.XLSX.utils.book_new();
      const ws1 = window.XLSX.utils.aoa_to_sheet(standingsRows);
      const ws2 = window.XLSX.utils.aoa_to_sheet(matchRows);
      window.XLSX.utils.book_append_sheet(wb, ws1, 'Posiciones');
      window.XLSX.utils.book_append_sheet(wb, ws2, 'Jornadas');
      const filename = base + '.xlsx';
      window.XLSX.writeFile(wb, filename);
      return { ok: true, format: 'xlsx', filename: filename };
    }

    return exportCsvFallback(standingsRows.concat([[]], matchRows), base);
  }

  function formatLeagueWhatsApp(state) {
    const lg = state && state.league;
    const api = window.BRACKETS_LEAGUE;
    if (!lg || !api) return '';
    const sum = api.getLeagueSummary(lg);
    const lines = ['*' + (state.title || 'Torneo & Equipos') + ' — ' + (lg.seasonName || 'Liga') + '*', ''];
    if (sum.leader) lines.push('*Lider:* ' + sum.leader.name + ' (' + sum.leader.pts + ' pts)');
    if (sum.leaderboard.seasonMvp) lines.push('*MVP Temporada:* ' + sum.leaderboard.seasonMvp.name + ' (' + sum.leaderboard.seasonMvp.score + ' pts MVP)');
    lines.push('');
    lines.push('*Tabla General* (' + sum.playedMatches + '/' + sum.totalMatches + ' jugados)');
    sum.standings.forEach(function (r) {
      const dg = r.dg > 0 ? ('+' + r.dg) : String(r.dg);
      lines.push('  ' + r.pos + '. ' + r.name + ' | ' + r.pts + ' pts (PJ:' + r.pj + ' G:' + r.g + ' E:' + r.e + ' P:' + r.p + ' DG:' + dg + ')');
    });
    const topPlayers = sum.leaderboard.players.filter(function (p) { return p.score > 0; }).slice(0, 5);
    if (topPlayers.length) {
      lines.push('');
      lines.push('*Top Jugadores / MVP*');
      topPlayers.forEach(function (p) {
        lines.push('  ' + p.rank + '. ' + p.name + ' | Indice ' + p.score + ' (G:' + p.goals + ' A:' + p.assists + ' MVP:' + p.mvps + ')');
      });
    }
    if (lg.matchdays && lg.matchdays.length) {
      const lastMd = lg.matchdays[lg.matchdays.length - 1];
      lines.push('');
      lines.push('*' + lastMd.label + '*');
      (lastMd.matches || []).forEach(function (m) {
        const sA = m.scoreA !== '' && m.scoreA != null ? m.scoreA : '-';
        const sB = m.scoreB !== '' && m.scoreB != null ? m.scoreB : '-';
        const mvpTag = m.mvp ? (' [MVP: ' + m.mvp + ']') : '';
        lines.push('  ' + m.aName + ' ' + sA + '-' + sB + ' ' + m.bName + mvpTag);
      });
    }
    return lines.join('\n').trim();
  }

  function exportLeagueExcel(state) {
    const lg = state && state.league;
    const api = window.BRACKETS_LEAGUE;
    if (!lg || !api) return { ok: false };
    const sum = api.getLeagueSummary(lg);
    const base = slugTitle((state.title || 'liga') + '_' + (lg.seasonName || 'temporada'));

    const tableRows = [['Pos', 'Equipo', 'PJ', 'G', 'E', 'P', 'GF', 'GC', 'DG', 'MVPs', 'Pts']];
    sum.standings.forEach(function (r) {
      tableRows.push([r.pos, r.name, r.pj, r.g, r.e, r.p, r.gf, r.gc, r.dg, r.mvps, r.pts]);
    });

    const playerRows = [['Rank', 'Jugador', 'Equipo', 'PJ', 'Victorias', 'Goles/Pts', 'Asistencias', 'MVPs', 'Indice MVP']];
    sum.leaderboard.players.forEach(function (p) {
      playerRows.push([p.rank, p.name, p.teamName, p.pj, p.wins, p.goals, p.assists, p.mvps, p.score]);
    });

    const matchRows = [['Jornada', 'Fecha', 'Local', 'Marcador A', 'Marcador B', 'Visitante', 'MVP']];
    (lg.matchdays || []).forEach(function (md) {
      (md.matches || []).forEach(function (m) {
        matchRows.push([md.label, md.date || '', m.aName, m.scoreA != null ? m.scoreA : '', m.scoreB != null ? m.scoreB : '', m.bName, m.mvp || '']);
      });
    });

    const historyList = Array.isArray(state.history) ? state.history : [];
    const histRows = [['Fecha', 'Torneo', 'Formato', 'Campeon', 'Subcampeon', '3er Lugar', 'MVP', 'Anotador']];
    historyList.forEach(function (h) {
      histRows.push([h.archivedAt ? h.archivedAt.slice(0, 10) : '', h.title, h.formatLabel || h.format, h.champion, h.runnerUp, h.third, h.mvp, h.topScorer]);
    });

    if (window.XLSX && window.XLSX.utils) {
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(tableRows), 'Tabla_Liga');
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(playerRows), 'Jugadores_MVP');
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(matchRows), 'Jornadas');
      if (historyList.length) {
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(histRows), 'Historial');
      }
      const filename = base + '.xlsx';
      window.XLSX.writeFile(wb, filename);
      return { ok: true, format: 'xlsx', filename: filename };
    }

    return exportCsvFallback(tableRows.concat([[]], playerRows, [[]], matchRows), base);
  }

  function exportJSON(state) {
    const payload = {
      app: 'Torneo & Equipos',
      version: 'v2.0',
      exportedAt: new Date().toISOString(),
      state: {
        title: state.title,
        mode: state.mode,
        participants: state.participants,
        teamSettings: state.teamSettings,
        teams: state.teams,
        groupSettings: state.groupSettings || null,
        groupStage: state.groupStage || null,
        bracketFormat: state.bracketFormat === 'double' ? 'double' : 'single',
        doubleElim: state.doubleElim || null,
        league: state.league || null,
        history: Array.isArray(state.history) ? state.history : [],
        thirdPlaceEnabled: state.thirdPlaceEnabled,
        consolationEnabled: state.consolationEnabled,
        bracket: state.bracket,
      },
    };
    const filename = slugTitle(state.title) + '_' + new Date().toISOString().slice(0, 10) + '.json';
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), filename);
    return filename;
  }

  function parseImportedJSON(raw) {
    const parsed = JSON.parse(String(raw || ''));
    const src = parsed && parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;
    if (!src || !Array.isArray(src.participants)) return null;
    return src;
  }

  return {
    MAX_PRESETS: MAX_PRESETS,
    clampLevel: clampLevel,
    normalizeParticipant: normalizeParticipant,
    loadState: loadState,
    saveState: saveState,
    loadPresets: loadPresets,
    savePresets: savePresets,
    copyTextReliable: copyTextReliable,
    formatTeamsWhatsApp: formatTeamsWhatsApp,
    formatGroupsWhatsApp: formatGroupsWhatsApp,
    formatBracketWhatsApp: formatBracketWhatsApp,
    formatLeagueWhatsApp: formatLeagueWhatsApp,
    exportTeamsExcel: exportTeamsExcel,
    exportGroupsExcel: exportGroupsExcel,
    exportBracketExcel: exportBracketExcel,
    exportLeagueExcel: exportLeagueExcel,
    exportJSON: exportJSON,
    parseImportedJSON: parseImportedJSON,
  };
})();
