/**
 * =========================================================================
 * TORNEO & EQUIPOS v1.5 · MODO MARCADOR TV (window.BRACKETS_TV)
 * - Overlay de alto contraste para proyectores, TVs y monitores secundarios
 * - Vistas: En Juego (marcador gigante + podio), Llaves (single/double), Grupos
 * - Auto-rotación opcional cada 12s, reloj en vivo, Pantalla completa y atajos:
 *   T (abrir/cerrar), Esc (salir), F (pantalla completa), 1/2/3 (vistas)
 * - Si canEdit() es true: permite ajustar marcadores (-/+) y avanzar ganador
 * =========================================================================
 */
window.BRACKETS_TV = (function () {
  'use strict';

  let config = null;
  let overlayEl = null;
  let openState = false;
  let currentView = 'live'; // 'live' | 'bracket' | 'groups'
  let selectedMatchKey = '';
  let autoRotate = false;
  let rotateTimer = null;
  let clockTimer = null;
  let bound = false;

  const VIEW_ORDER = ['live', 'bracket', 'groups', 'league'];

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getState() {
    return (config && typeof config.getState === 'function') ? (config.getState() || {}) : {};
  }

  function canEdit() {
    return Boolean(config && typeof config.canEdit === 'function' && config.canEdit());
  }

  function getRoomCode() {
    return (config && typeof config.getRoomCode === 'function') ? String(config.getRoomCode() || '') : '';
  }

  function hasBracketData(st) {
    if (st.bracketFormat === 'double' && st.doubleElim && st.doubleElim.winners) return true;
    return Boolean(st.bracket && Array.isArray(st.bracket.rounds) && st.bracket.rounds.length > 0);
  }

  function hasGroupsData(st) {
    return Boolean(st.groupStage && Array.isArray(st.groupStage.groups) && st.groupStage.groups.length > 0 && window.BRACKETS_GROUPS);
  }

  function hasLeagueData(st) {
    return Boolean(st.league && Array.isArray(st.league.matchdays) && st.league.matchdays.length > 0 && window.BRACKETS_LEAGUE);
  }

  function getAvailableViews(st) {
    const views = ['live'];
    if (hasBracketData(st)) views.push('bracket');
    if (hasGroupsData(st)) views.push('groups');
    if (hasLeagueData(st)) views.push('league');
    return views;
  }

  function collectPendingMatches(st) {
    const list = [];
    if (st.bracketFormat === 'double' && st.doubleElim && window.BRACKETS_DOUBLE_ELIM) {
      window.BRACKETS_DOUBLE_ELIM.getPendingMatches(st.doubleElim).forEach(function (it) {
        list.push({
          key: it.tree + ':' + it.roundIdx + ':' + it.matchIdx,
          kind: 'bracket',
          tree: it.tree,
          roundIdx: it.roundIdx,
          matchIdx: it.matchIdx,
          label: it.label,
          badgeCls: it.color === 'purple' ? 'is-purple' : (it.color === 'amber' ? 'is-amber' : (it.color === 'rose' ? 'is-rose' : 'is-cyan')),
          match: it.match,
          canPick: true,
        });
      });
    } else if (st.bracket && Array.isArray(st.bracket.rounds)) {
      st.bracket.rounds.forEach(function (rnd, rIdx) {
        rnd.matches.forEach(function (m, mIdx) {
          if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
            list.push({
              key: 'main:' + rIdx + ':' + mIdx,
              kind: 'bracket',
              tree: 'main',
              roundIdx: rIdx,
              matchIdx: mIdx,
              label: rnd.label,
              badgeCls: rIdx === st.bracket.rounds.length - 1 ? 'is-amber' : 'is-cyan',
              match: m,
              canPick: true,
            });
          }
        });
      });
      if (st.thirdPlaceEnabled !== false && st.bracket.thirdPlace && st.bracket.thirdPlace.a && st.bracket.thirdPlace.b && !st.bracket.thirdPlace.winner) {
        list.push({
          key: 'third:0:0',
          kind: 'bracket',
          tree: 'third',
          roundIdx: 0,
          matchIdx: 0,
          label: '3er Lugar',
          badgeCls: 'is-amber',
          match: st.bracket.thirdPlace,
          canPick: true,
        });
      }
      if (st.consolationEnabled !== false && st.bracket.consolation && Array.isArray(st.bracket.consolation.rounds)) {
        st.bracket.consolation.rounds.forEach(function (rnd, rIdx) {
          rnd.matches.forEach(function (m, mIdx) {
            if (m.a && m.b && !m.a.bye && !m.b.bye && !m.winner) {
              list.push({
                key: 'cons:' + rIdx + ':' + mIdx,
                kind: 'bracket',
                tree: 'cons',
                roundIdx: rIdx,
                matchIdx: mIdx,
                label: rnd.label,
                badgeCls: 'is-purple',
                match: m,
                canPick: true,
              });
            }
          });
        });
      }
    }

    if (hasGroupsData(st)) {
      const G = window.BRACKETS_GROUPS;
      const allowDraws = st.groupStage.config && st.groupStage.config.allowDraws !== false;
      st.groupStage.groups.forEach(function (g, gIdx) {
        const rounds = Array.isArray(g.rounds) ? g.rounds : [];
        for (let r = 0; r < rounds.length; r++) {
          const pending = (rounds[r].matches || []).map(function (m, mIdx) {
            return { m: m, mIdx: mIdx };
          }).filter(function (x) {
            return x.m && x.m.a && x.m.b && !G.isMatchPlayed(x.m, allowDraws);
          });
          if (pending.length) {
            pending.forEach(function (x) {
              list.push({
                key: 'group:' + gIdx + ':' + r + ':' + x.mIdx,
                kind: 'group',
                groupIdx: gIdx,
                roundIdx: r,
                matchIdx: x.mIdx,
                label: g.name + ' · ' + rounds[r].label,
                badgeCls: 'is-cyan',
                match: x.m,
                canPick: false,
              });
            });
            break;
          }
        }
      });
    }

    if (hasLeagueData(st)) {
      const L = window.BRACKETS_LEAGUE;
      const allowDraws = st.league.allowDraws !== false;
      const mds = st.league.matchdays || [];
      for (let mdIdx = mds.length - 1; mdIdx >= 0; mdIdx--) {
        const pending = (mds[mdIdx].matches || []).map(function (m, mIdx) { return { m: m, mIdx: mIdx }; })
          .filter(function (x) { return x.m && !L.isMatchPlayed(x.m, allowDraws); });
        if (pending.length) {
          pending.forEach(function (x) {
            list.push({
              key: 'league:' + mdIdx + ':' + x.mIdx,
              kind: 'league',
              matchdayIdx: mdIdx,
              matchIdx: x.mIdx,
              label: (st.league.seasonName || 'Liga') + ' · ' + mds[mdIdx].label,
              badgeCls: 'is-amber',
              match: {
                a: { name: x.m.aName, members: x.m.aMembers || [] },
                b: { name: x.m.bName, members: x.m.bMembers || [] },
                scoreA: x.m.scoreA,
                scoreB: x.m.scoreB,
              },
              canPick: false,
            });
          });
          break;
        }
      }
    }

    return list;
  }

  function getChampionSummary(st) {
    if (st.bracketFormat === 'double' && st.doubleElim && window.BRACKETS_DOUBLE_ELIM) {
      return window.BRACKETS_DOUBLE_ELIM.getSummary(st.doubleElim);
    }
    if (st.bracket && Array.isArray(st.bracket.rounds) && st.bracket.rounds.length) {
      const f = st.bracket.rounds[st.bracket.rounds.length - 1].matches[0];
      if (!f || !f.winner) return null;
      const ru = f.a && f.b ? (String(f.winner.id) === String(f.a.id) ? f.b : f.a) : null;
      const tp = st.thirdPlaceEnabled !== false && st.bracket.thirdPlace && st.bracket.thirdPlace.winner
        ? st.bracket.thirdPlace.winner
        : null;
      return {
        champion: f.winner,
        runnerUp: ru && !ru.bye ? ru : null,
        third: tp,
      };
    }
    return null;
  }

  function formatBadgeText(st) {
    if (st.bracketFormat === 'double' && st.doubleElim) return 'Doble Eliminación';
    if (hasBracketData(st)) return 'Eliminación Directa';
    if (hasGroupsData(st)) return 'Fase de Grupos';
    if (hasLeagueData(st)) return st.league.seasonName || 'Liga Multi-Jornada';
    return 'Torneo';
  }

  function renderCompactTreeHtml(rounds, title, tone) {
    const cls = tone === 'purple' ? 'is-losers' : (tone === 'amber' ? 'is-gf' : '');
    return (
      '<div class="tv-tree-section">' +
        '<p class="tv-section-label ' + (tone === 'purple' ? 'text-purple-300' : 'text-cyan-300') + '">' + escapeHtml(title) + '</p>' +
        '<div class="tv-tree-scroll custom-scroll">' +
          '<div class="tv-tree-board">' +
            rounds.map(function (rnd) {
              return (
                '<div class="tv-tree-round">' +
                  '<p class="tv-tree-round-title">' + escapeHtml(rnd.label) + '</p>' +
                  '<div class="tv-tree-matches">' +
                    rnd.matches.map(function (m) {
                      const aName = m.a ? (m.a.bye ? 'BYE' : m.a.name) : 'Por definir';
                      const bName = m.b ? (m.b.bye ? 'BYE' : m.b.name) : 'Por definir';
                      const aWon = Boolean(m.winner && m.a && String(m.winner.id) === String(m.a.id));
                      const bWon = Boolean(m.winner && m.b && String(m.winner.id) === String(m.b.id));
                      return (
                        '<div class="tv-mini-match ' + cls + '">' +
                          '<div class="tv-mini-slot' + (aWon ? ' is-win' : '') + '"><span>' + escapeHtml(aName) + '</span><strong>' + escapeHtml(m.scoreA === '' || m.scoreA == null ? '-' : m.scoreA) + '</strong></div>' +
                          '<div class="tv-mini-slot' + (bWon ? ' is-win' : '') + '"><span>' + escapeHtml(bName) + '</span><strong>' + escapeHtml(m.scoreB === '' || m.scoreB == null ? '-' : m.scoreB) + '</strong></div>' +
                        '</div>'
                      );
                    }).join('') +
                  '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderLiveView(st) {
    const editable = canEdit();
    const pending = collectPendingMatches(st);
    const champ = getChampionSummary(st);

    if (champ && champ.champion && pending.length === 0) {
      return (
        '<div class="tv-hero-card tv-podium-card">' +
          '<div class="tv-podium-icon">' +
            '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' +
          '</div>' +
          '<p class="tv-eyebrow text-amber-300">Campeón del Torneo</p>' +
          '<h2 class="tv-champ-title">' + escapeHtml(champ.champion.name) + '</h2>' +
          '<div class="tv-podium-row">' +
            '<div class="tv-podium-pill"><span>Subcampeón</span><strong>' + escapeHtml(champ.runnerUp ? champ.runnerUp.name : '—') + '</strong></div>' +
            (champ.third ? '<div class="tv-podium-pill is-third"><span>3er Lugar</span><strong>' + escapeHtml(champ.third.name) + '</strong></div>' : '') +
          '</div>' +
        '</div>'
      );
    }

    if (!pending.length) {
      if (hasGroupsData(st)) {
        const sum = window.BRACKETS_GROUPS.getGroupStageSummary(st.groupStage);
        if (sum.leader) {
          return (
            '<div class="tv-hero-card tv-podium-card">' +
              '<p class="tv-eyebrow text-emerald-300">' + (sum.isComplete ? 'Liga Completada' : 'Líder Actual') + '</p>' +
              '<h2 class="tv-champ-title">' + escapeHtml(sum.leader.name) + '</h2>' +
              '<div class="tv-podium-row">' +
                '<div class="tv-podium-pill"><span>Puntos</span><strong>' + sum.leader.pts + ' pts</strong></div>' +
                '<div class="tv-podium-pill"><span>Progreso</span><strong>' + sum.playedMatches + '/' + sum.totalMatches + '</strong></div>' +
              '</div>' +
            '</div>'
          );
        }
      }
      return (
        '<div class="tv-hero-card">' +
          '<p class="tv-eyebrow text-slate-400">Esperando partidos</p>' +
          '<h2 class="tv-empty-title">No hay enfrentamientos activos</h2>' +
          '<p class="text-sm text-slate-400">Sortea una fase de grupos o llaves para proyectar el marcador en pantalla grande.</p>' +
        '</div>'
      );
    }

    let hero = pending.find(function (p) { return p.key === selectedMatchKey; });
    if (!hero) {
      hero = pending[0];
      selectedMatchKey = hero.key;
    }

    const m = hero.match;
    const sA = m.scoreA === '' || m.scoreA == null ? 0 : parseInt(m.scoreA, 10) || 0;
    const sB = m.scoreB === '' || m.scoreB == null ? 0 : parseInt(m.scoreB, 10) || 0;
    const rawA = m.scoreA === '' || m.scoreA == null ? '0' : String(m.scoreA);
    const rawB = m.scoreB === '' || m.scoreB == null ? '0' : String(m.scoreB);
    const aMem = Array.isArray(m.a.members) && m.a.members.length ? m.a.members.join(' · ') : '';
    const bMem = Array.isArray(m.b.members) && m.b.members.length ? m.b.members.join(' · ') : '';

    const nextItems = pending.filter(function (p) { return p.key !== hero.key; }).slice(0, 6);

    return (
      '<div class="tv-hero-card">' +
        '<div class="tv-hero-top">' +
          '<span class="tv-round-badge ' + hero.badgeCls + '">' + escapeHtml(hero.label) + '</span>' +
          (champ && champ.resetActive ? '<span class="tv-round-badge is-rose">Reset Activo</span>' : '') +
        '</div>' +

        '<div class="tv-matchup">' +
          '<div class="tv-team-col is-left">' +
            '<p class="tv-team-name">' + escapeHtml(m.a.name) + '</p>' +
            (aMem ? '<p class="tv-team-members">' + escapeHtml(aMem) + '</p>' : '') +
            (editable && hero.canPick
              ? '<button type="button" class="tv-win-btn" data-tv-win="' + escapeHtml(hero.key) + '" data-tv-side="a">Avanza ' + escapeHtml(m.a.name) + '</button>'
              : '') +
          '</div>' +

          '<div class="tv-scoreboard">' +
            '<div class="tv-score-box">' +
              (editable ? '<button type="button" class="tv-step-btn" data-tv-delta="-1" data-tv-side="a" aria-label="Restar a A">-</button>' : '') +
              '<span class="tv-score-num">' + escapeHtml(rawA) + '</span>' +
              (editable ? '<button type="button" class="tv-step-btn" data-tv-delta="1" data-tv-side="a" aria-label="Sumar a A">+</button>' : '') +
            '</div>' +
            '<span class="tv-vs">VS</span>' +
            '<div class="tv-score-box">' +
              (editable ? '<button type="button" class="tv-step-btn" data-tv-delta="-1" data-tv-side="b" aria-label="Restar a B">-</button>' : '') +
              '<span class="tv-score-num">' + escapeHtml(rawB) + '</span>' +
              (editable ? '<button type="button" class="tv-step-btn" data-tv-delta="1" data-tv-side="b" aria-label="Sumar a B">+</button>' : '') +
            '</div>' +
          '</div>' +

          '<div class="tv-team-col is-right">' +
            '<p class="tv-team-name">' + escapeHtml(m.b.name) + '</p>' +
            (bMem ? '<p class="tv-team-members">' + escapeHtml(bMem) + '</p>' : '') +
            (editable && hero.canPick
              ? '<button type="button" class="tv-win-btn" data-tv-win="' + escapeHtml(hero.key) + '" data-tv-side="b">Avanza ' + escapeHtml(m.b.name) + '</button>'
              : '') +
          '</div>' +
        '</div>' +

        (editable && hero.kind === 'group'
          ? '<p class="text-xs text-slate-400 text-center">Ajusta el marcador con <strong>- / +</strong>; la tabla de posiciones se recalcula al instante.</p>'
          : '') +
      '</div>' +

      (nextItems.length
        ? '<div class="tv-upnext-wrap">' +
            '<p class="tv-section-label text-slate-400">Siguientes partidos (' + nextItems.length + ')</p>' +
            '<div class="tv-upnext-grid">' +
              nextItems.map(function (it) {
                return (
                  '<button type="button" class="tv-upnext-card" data-tv-select="' + escapeHtml(it.key) + '">' +
                    '<span class="tv-round-badge ' + it.badgeCls + '">' + escapeHtml(it.label) + '</span>' +
                    '<div class="tv-upnext-names">' +
                      '<strong>' + escapeHtml(it.match.a.name) + '</strong>' +
                      '<span>vs</span>' +
                      '<strong>' + escapeHtml(it.match.b.name) + '</strong>' +
                    '</div>' +
                  '</button>'
                );
              }).join('') +
            '</div>' +
          '</div>'
        : '')
    );
  }

  function renderBracketView(st) {
    if (st.bracketFormat === 'double' && st.doubleElim) {
      const de = st.doubleElim;
      const gf = de.grandFinal;
      const reset = de.grandFinalReset;
      return (
        '<div class="tv-bracket-stack">' +
          renderCompactTreeHtml(de.winners.rounds, 'Llave de Ganadores (Winners)', 'cyan') +
          renderCompactTreeHtml(de.losers.rounds, 'Llave de Perdedores (Losers)', 'purple') +
          '<div class="tv-gf-row">' +
            '<div class="tv-mini-match is-gf" style="min-width:260px;">' +
              '<p class="tv-gf-label">Gran Final</p>' +
              '<div class="tv-mini-slot' + (gf.winner && gf.a && gf.winner.id === gf.a.id ? ' is-win' : '') + '"><span>' + escapeHtml(gf.a ? gf.a.name : 'Por definir') + '</span><strong>' + escapeHtml(gf.scoreA === '' || gf.scoreA == null ? '-' : gf.scoreA) + '</strong></div>' +
              '<div class="tv-mini-slot' + (gf.winner && gf.b && gf.winner.id === gf.b.id ? ' is-win' : '') + '"><span>' + escapeHtml(gf.b ? gf.b.name : 'Por definir') + '</span><strong>' + escapeHtml(gf.scoreB === '' || gf.scoreB == null ? '-' : gf.scoreB) + '</strong></div>' +
            '</div>' +
            (reset && reset.active
              ? '<div class="tv-mini-match is-gf-reset" style="min-width:260px;">' +
                  '<p class="tv-gf-label text-rose-300">Gran Final (Reset)</p>' +
                  '<div class="tv-mini-slot' + (reset.winner && reset.a && reset.winner.id === reset.a.id ? ' is-win' : '') + '"><span>' + escapeHtml(reset.a ? reset.a.name : 'Por definir') + '</span><strong>' + escapeHtml(reset.scoreA === '' || reset.scoreA == null ? '-' : reset.scoreA) + '</strong></div>' +
                  '<div class="tv-mini-slot' + (reset.winner && reset.b && reset.winner.id === reset.b.id ? ' is-win' : '') + '"><span>' + escapeHtml(reset.b ? reset.b.name : 'Por definir') + '</span><strong>' + escapeHtml(reset.scoreB === '' || reset.scoreB == null ? '-' : reset.scoreB) + '</strong></div>' +
                '</div>'
              : '') +
          '</div>' +
        '</div>'
      );
    }

    if (st.bracket && Array.isArray(st.bracket.rounds)) {
      let html = '<div class="tv-bracket-stack">' + renderCompactTreeHtml(st.bracket.rounds, 'Llave Principal', 'cyan');
      if (st.consolationEnabled !== false && st.bracket.consolation && Array.isArray(st.bracket.consolation.rounds)) {
        html += renderCompactTreeHtml(st.bracket.consolation.rounds, 'Llave de Perdedores · Consolación', 'purple');
      }
      html += '</div>';
      return html;
    }

    return '<div class="tv-hero-card"><p class="text-slate-400">No hay llaves activas.</p></div>';
  }

  function renderGroupsView(st) {
    if (!hasGroupsData(st)) {
      return '<div class="tv-hero-card"><p class="text-slate-400">No hay fase de grupos activa.</p></div>';
    }
    const sum = window.BRACKETS_GROUPS.getGroupStageSummary(st.groupStage);
    const colsClass = sum.groupTables.length > 1 ? 'tv-groups-grid is-multi' : 'tv-groups-grid';
    return (
      '<div class="' + colsClass + '">' +
        sum.groupTables.map(function (gt) {
          return (
            '<div class="tv-group-card">' +
              '<div class="flex items-center justify-between gap-2 mb-3">' +
                '<div class="flex items-center gap-2">' +
                  '<span class="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black inline-flex items-center justify-center">' + escapeHtml(gt.group.letter) + '</span>' +
                  '<h3 class="text-base font-black text-white">' + escapeHtml(gt.group.name) + '</h3>' +
                '</div>' +
                '<span class="text-xs font-bold text-slate-400">' + gt.played + '/' + gt.total + ' jugados</span>' +
              '</div>' +
              '<div class="group-table-wrap">' +
                '<table class="group-table tv-table">' +
                  '<thead><tr><th>#</th><th class="col-team">Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th><th>Racha</th></tr></thead>' +
                  '<tbody>' +
                    gt.standings.map(function (row) {
                      const dgStr = row.dg > 0 ? ('+' + row.dg) : String(row.dg);
                      const dgCls = row.dg > 0 ? 'text-emerald-300' : (row.dg < 0 ? 'text-rose-300' : 'text-slate-400');
                      const formHtml = row.form.length
                        ? '<span class="form-strip">' + row.form.map(function (f) {
                            return '<span class="form-dot ' + (f === 'W' ? 'is-w' : (f === 'D' ? 'is-d' : 'is-l')) + '">' + (f === 'W' ? 'G' : (f === 'D' ? 'E' : 'P')) + '</span>';
                          }).join('') + '</span>'
                        : '<span class="text-slate-600">-</span>';
                      return (
                        '<tr class="' + (row.qualified ? 'is-qualified' : '') + '">' +
                          '<td><span class="pos-badge' + (row.qualified ? ' is-q' : '') + '">' + row.pos + '</span></td>' +
                          '<td class="col-team">' + escapeHtml(row.name) + '</td>' +
                          '<td>' + row.pj + '</td>' +
                          '<td class="text-emerald-300 font-semibold">' + row.g + '</td>' +
                          '<td class="text-amber-200">' + row.e + '</td>' +
                          '<td class="text-rose-300">' + row.p + '</td>' +
                          '<td class="font-bold ' + dgCls + '">' + dgStr + '</td>' +
                          '<td class="font-black text-white text-sm">' + row.pts + '</td>' +
                          '<td>' + formHtml + '</td>' +
                        '</tr>'
                      );
                    }).join('') +
                  '</tbody>' +
                '</table>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>'
    );
  }

  function renderLeagueView(st) {
    if (!hasLeagueData(st)) {
      return '<div class="tv-hero-card"><p class="text-slate-400">No hay liga activa.</p></div>';
    }
    const sum = window.BRACKETS_LEAGUE.getLeagueSummary(st.league);
    const mvp = sum.leaderboard.seasonMvp;
    const topPlayers = sum.leaderboard.players.filter(function (p) { return p.score > 0; }).slice(0, 6);
    return (
      '<div class="tv-league-grid">' +
        '<div class="tv-group-card">' +
          '<div class="flex items-center justify-between gap-2 mb-3">' +
            '<h3 class="text-base font-black text-white">' + escapeHtml(st.league.seasonName || 'Tabla de Liga') + '</h3>' +
            '<span class="text-xs font-bold text-slate-400">' + sum.playedMatches + '/' + sum.totalMatches + ' jugados</span>' +
          '</div>' +
          '<div class="group-table-wrap">' +
            '<table class="group-table tv-table">' +
              '<thead><tr><th>#</th><th class="col-team">Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr></thead>' +
              '<tbody>' +
                sum.standings.map(function (r) {
                  const dg = r.dg > 0 ? ('+' + r.dg) : String(r.dg);
                  return (
                    '<tr class="' + (r.pos === 1 ? 'is-qualified' : '') + '">' +
                      '<td><span class="pos-badge' + (r.pos === 1 ? ' is-q' : '') + '">' + r.pos + '</span></td>' +
                      '<td class="col-team">' + escapeHtml(r.name) + '</td>' +
                      '<td>' + r.pj + '</td><td class="text-emerald-300 font-semibold">' + r.g + '</td>' +
                      '<td class="text-amber-200">' + r.e + '</td><td class="text-rose-300">' + r.p + '</td>' +
                      '<td>' + dg + '</td><td class="font-black text-white">' + r.pts + '</td>' +
                    '</tr>'
                  );
                }).join('') +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
        '<div class="tv-group-card">' +
          '<h3 class="text-base font-black text-amber-300 mb-3">MVP y Estadísticas</h3>' +
          (mvp
            ? '<div class="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/45 mb-3">' +
                '<p class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">MVP de la Temporada</p>' +
                '<p class="text-2xl font-black text-white">' + escapeHtml(mvp.name) + '</p>' +
                '<p class="text-xs text-slate-300">Índice ' + mvp.score + ' · G:' + mvp.goals + ' · A:' + mvp.assists + ' · MVP:' + mvp.mvps + '</p>' +
              '</div>'
            : '<p class="text-xs text-slate-400 mb-3">Registra estadísticas en los partidos para calcular el MVP.</p>') +
          (topPlayers.length
            ? '<div class="space-y-1.5">' +
                topPlayers.map(function (p) {
                  return '<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-sm">' +
                    '<span class="font-bold text-white truncate">' + p.rank + '. ' + escapeHtml(p.name) + '</span>' +
                    '<span class="text-xs font-extrabold text-cyan-300 tabular-nums shrink-0">' + p.score + ' pts</span>' +
                  '</div>';
                }).join('') +
              '</div>'
            : '') +
        '</div>' +
      '</div>'
    );
  }

  function updateClock() {
    if (!overlayEl) return;
    const elClock = overlayEl.querySelector('#tv-clock');
    if (!elClock) return;
    try {
      elClock.textContent = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (_) {
      elClock.textContent = '';
    }
  }

  function render() {
    if (!overlayEl || !openState) return;
    const st = getState();
    const views = getAvailableViews(st);
    if (views.indexOf(currentView) === -1) currentView = views[0];

    const room = getRoomCode();
    const viewLabels = { live: 'En Juego', bracket: 'Llaves', groups: 'Grupos', league: 'Liga' };
    const bodyHtml = currentView === 'bracket'
      ? renderBracketView(st)
      : (currentView === 'groups'
        ? renderGroupsView(st)
        : (currentView === 'league' ? renderLeagueView(st) : renderLiveView(st)));

    overlayEl.innerHTML =
      '<div class="tv-header">' +
        '<div class="tv-brand">' +
          '<span class="tv-live-dot"></span>' +
          '<div class="min-w-0">' +
            '<p class="tv-title">' + escapeHtml(st.title || 'Torneo & Equipos') + '</p>' +
            '<p class="tv-sub">' + escapeHtml(formatBadgeText(st)) + (room ? ' · Sala ' + escapeHtml(room) : '') + '</p>' +
          '</div>' +
        '</div>' +

        '<div class="tv-controls">' +
          '<div class="tv-tabs">' +
            views.map(function (v) {
              return '<button type="button" class="tv-view-pill' + (currentView === v ? ' is-active' : '') + '" data-tv-view="' + v + '">' + viewLabels[v] + '</button>';
            }).join('') +
          '</div>' +

          (views.length > 1
            ? '<button type="button" class="tv-ctrl-btn' + (autoRotate ? ' is-active' : '') + '" data-tv-auto title="Rotar vistas automáticamente cada 12s">Auto 12s</button>'
            : '') +

          '<span id="tv-clock" class="tv-clock tabular-nums"></span>' +

          '<button type="button" class="tv-icon-btn" data-tv-fs title="Pantalla completa (F)" aria-label="Pantalla completa">' +
            '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>' +
          '</button>' +

          '<button type="button" class="tv-ctrl-btn is-exit" data-tv-close title="Salir del modo TV (Esc)">Salir</button>' +
        '</div>' +
      '</div>' +

      '<div class="tv-main custom-scroll">' + bodyHtml + '</div>';

    updateClock();
  }

  function startTimers() {
    stopTimers();
    clockTimer = setInterval(updateClock, 1000);
    if (autoRotate) {
      rotateTimer = setInterval(function () {
        if (!openState) return;
        const views = getAvailableViews(getState());
        if (views.length < 2) return;
        const idx = views.indexOf(currentView);
        currentView = views[(idx + 1) % views.length];
        render();
      }, 12000);
    }
  }

  function stopTimers() {
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
    if (rotateTimer) { clearInterval(rotateTimer); rotateTimer = null; }
  }

  function toggleFullscreen() {
    if (!overlayEl || typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } else if (overlayEl.requestFullscreen) {
      overlayEl.requestFullscreen().catch(function () {});
    }
  }

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    if (typeof document === 'undefined' || !document.body) return null;
    overlayEl = document.createElement('div');
    overlayEl.id = 'tv-overlay';
    overlayEl.className = 'tv-overlay hidden';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', 'Modo Marcador TV');

    overlayEl.addEventListener('click', function (e) {
      const closeBtn = e.target.closest('[data-tv-close]');
      if (closeBtn) { close(); return; }

      const fsBtn = e.target.closest('[data-tv-fs]');
      if (fsBtn) { toggleFullscreen(); return; }

      const autoBtn = e.target.closest('[data-tv-auto]');
      if (autoBtn) {
        autoRotate = !autoRotate;
        startTimers();
        render();
        return;
      }

      const viewBtn = e.target.closest('[data-tv-view]');
      if (viewBtn) {
        currentView = viewBtn.getAttribute('data-tv-view') || 'live';
        render();
        return;
      }

      const selBtn = e.target.closest('[data-tv-select]');
      if (selBtn) {
        selectedMatchKey = selBtn.getAttribute('data-tv-select') || '';
        render();
        return;
      }

      const deltaBtn = e.target.closest('[data-tv-delta]');
      if (deltaBtn && canEdit() && config && typeof config.onScoreChange === 'function') {
        const side = deltaBtn.getAttribute('data-tv-side');
        const delta = parseInt(deltaBtn.getAttribute('data-tv-delta'), 10) || 0;
        const st = getState();
        const pending = collectPendingMatches(st);
        const hero = pending.find(function (p) { return p.key === selectedMatchKey; }) || pending[0];
        if (!hero) return;
        const curRaw = side === 'a' ? hero.match.scoreA : hero.match.scoreB;
        const cur = curRaw === '' || curRaw == null ? 0 : (parseInt(curRaw, 10) || 0);
        const next = Math.max(0, Math.min(999, cur + delta));
        config.onScoreChange(hero, side, String(next));
        render();
        return;
      }

      const winBtn = e.target.closest('[data-tv-win]');
      if (winBtn && canEdit() && config && typeof config.onPickWinner === 'function') {
        const key = winBtn.getAttribute('data-tv-win');
        const side = winBtn.getAttribute('data-tv-side');
        const st = getState();
        const pending = collectPendingMatches(st);
        const hero = pending.find(function (p) { return p.key === key; });
        if (!hero || !hero.canPick) return;
        config.onPickWinner(hero, side);
        selectedMatchKey = '';
        render();
      }
    });

    document.body.appendChild(overlayEl);
    return overlayEl;
  }

  function open(initialView) {
    const el = ensureOverlay();
    if (!el) return false;
    openState = true;
    const views = getAvailableViews(getState());
    if (initialView && views.indexOf(initialView) !== -1) currentView = initialView;
    else if (views.indexOf(currentView) === -1) currentView = views[0];
    el.classList.remove('hidden');
    if (document.body && document.body.style) document.body.style.overflow = 'hidden';
    render();
    startTimers();
    return true;
  }

  function close() {
    openState = false;
    stopTimers();
    if (overlayEl) overlayEl.classList.add('hidden');
    if (document.body && document.body.style) document.body.style.overflow = '';
    if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  function toggle() {
    if (openState) close();
    else open();
  }

  function refresh() {
    if (openState) render();
  }

  function isOpen() {
    return openState;
  }

  function setView(v) {
    const views = getAvailableViews(getState());
    if (views.indexOf(v) !== -1) {
      currentView = v;
      if (openState) render();
      return true;
    }
    return false;
  }

  function isTypingTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
  }

  function bindKeys() {
    if (bound || typeof document === 'undefined' || !document.addEventListener) return;
    bound = true;
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && openState) {
        e.stopPropagation();
        close();
        return;
      }
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = String(e.key || '').toLowerCase();
      if (k === 't') {
        e.preventDefault();
        toggle();
        return;
      }
      if (!openState) return;
      if (k === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (k === '1' || k === '2' || k === '3' || k === '4') {
        const idx = parseInt(k, 10) - 1;
        setView(VIEW_ORDER[idx]);
      }
    });
  }

  function init(cfg) {
    config = cfg || {};
    ensureOverlay();
    bindKeys();
  }

  return {
    init: init,
    open: open,
    close: close,
    toggle: toggle,
    refresh: refresh,
    isOpen: isOpen,
    setView: setView,
  };
})();
