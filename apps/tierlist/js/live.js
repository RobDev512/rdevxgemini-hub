/**
 * =========================================================================
 * TIER LIST MAKER v2.0 · PÁGINA DE VOTACIÓN Y PROMEDIO EN VIVO (live.js)
 * =========================================================================
 */
(function () {
  'use strict';

  const COLLAB = window.TIER_COLLAB;
  const STORAGE = window.TIER_STORAGE;

  let roomCode = '';
  let roomData = null;
  let channel = null;
  let pollTimer = null;
  let activeTab = 'vote';
  let draftRankings = {};
  const voterId = COLLAB.getOrCreateVoterId();

  const el = {
    toastContainer: document.getElementById('toast-container'),
    liveTitle: document.getElementById('live-title'),
    liveStatusBadge: document.getElementById('live-status-badge'),
    liveCodeBadge: document.getElementById('live-code-badge'),
    liveVotersBadge: document.getElementById('live-voters-badge'),
    liveRefreshBtn: document.getElementById('live-refresh-btn'),
    liveCopyLinkBtn: document.getElementById('live-copy-link-btn'),
    liveExportPngBtn: document.getElementById('live-export-png-btn'),

    joinCard: document.getElementById('live-join-card'),
    joinHint: document.getElementById('live-join-hint'),
    joinForm: document.getElementById('live-join-form'),
    joinInput: document.getElementById('live-join-input'),
    closedBanner: document.getElementById('live-closed-banner'),
    closedMeta: document.getElementById('live-closed-meta'),
    workspace: document.getElementById('live-workspace'),

    tabVote: document.getElementById('live-tab-vote'),
    tabAverage: document.getElementById('live-tab-average'),
    tabBreakdown: document.getElementById('live-tab-breakdown'),
    panelVote: document.getElementById('live-panel-vote'),
    panelAverage: document.getElementById('live-panel-average'),
    panelBreakdown: document.getElementById('live-panel-breakdown'),

    voterName: document.getElementById('live-voter-name'),
    voteProgress: document.getElementById('live-vote-progress'),
    clearVoteBtn: document.getElementById('live-clear-vote-btn'),
    submitVoteBtn: document.getElementById('live-submit-vote-btn'),
    voteItems: document.getElementById('live-vote-items'),
    voteCodeBox: document.getElementById('live-vote-code-box'),
    voteCodeInput: document.getElementById('live-vote-code-input'),
    copyCodeBtn: document.getElementById('live-copy-code-btn'),
    copyWhatsappBtn: document.getElementById('live-copy-whatsapp-btn'),

    kpiVoters: document.getElementById('live-kpi-voters'),
    kpiVotes: document.getElementById('live-kpi-votes'),
    kpiConsensus: document.getElementById('live-kpi-consensus'),
    kpiControversial: document.getElementById('live-kpi-controversial'),
    averageBoard: document.getElementById('live-average-board'),
    breakdownList: document.getElementById('live-breakdown-list'),
    votersList: document.getElementById('live-voters-list'),
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    if (!el.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2';
    toast.textContent = msg;
    el.toastContainer.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.remove('opacity-0', 'translate-y-2'); });
    setTimeout(function () {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(function () { toast.remove(); }, 300);
    }, 2800);
  }

  function setStatus(kind, text) {
    if (!el.liveStatusBadge) return;
    const map = {
      live: 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[10px] font-extrabold shrink-0',
      closed: 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold shrink-0',
      wait: 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[10px] font-extrabold shrink-0',
      err: 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[10px] font-extrabold shrink-0',
    };
    el.liveStatusBadge.className = map[kind] || map.wait;
    el.liveStatusBadge.textContent = text;
  }

  function setTab(tab) {
    activeTab = (tab === 'average' || tab === 'breakdown') ? tab : 'vote';
    const isVote = activeTab === 'vote';
    const isAvg = activeTab === 'average';
    const isBreak = activeTab === 'breakdown';

    if (el.panelVote) el.panelVote.classList.toggle('hidden', !isVote);
    if (el.panelAverage) el.panelAverage.classList.toggle('hidden', !isAvg);
    if (el.panelBreakdown) el.panelBreakdown.classList.toggle('hidden', !isBreak);

    const activeCls = 'py-2 rounded-xl text-xs font-black transition bg-cyan-500/20 border border-cyan-400/45 text-cyan-100';
    const idleCls = 'py-2 rounded-xl text-xs font-bold transition text-slate-400 border border-transparent hover:text-white';
    if (el.tabVote) el.tabVote.className = isVote ? activeCls : idleCls;
    if (el.tabAverage) el.tabAverage.className = isAvg ? activeCls : idleCls;
    if (el.tabBreakdown) el.tabBreakdown.className = isBreak ? activeCls : idleCls;
  }

  function applyRoomData(data, fromPoll) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.tiers)) return;
    roomData = data;
    roomCode = COLLAB.sanitizeRoomCode(data.roomCode || roomCode);

    if (!fromPoll && !Object.keys(draftRankings).length && Array.isArray(data.votes)) {
      const prev = data.votes.find(function (v) { return v && v.voterId === voterId; });
      if (prev && prev.rankings) {
        draftRankings = Object.assign({}, prev.rankings);
        if (el.voterName && !el.voterName.value && prev.voterName) {
          el.voterName.value = prev.voterName;
        }
      }
    }
    renderAll();
  }

  function getConsensus() {
    if (!roomData) return null;
    return COLLAB.computeCommunityAverage(
      roomData.tiers || [],
      roomData.items || [],
      roomData.votes || [],
      { includeHostVote: Boolean(roomData.includeHostVote) }
    );
  }

  function renderVotePanel() {
    if (!roomData || !el.voteItems) return;
    const tiers = roomData.tiers || [];
    const items = roomData.items || [];
    const closed = Boolean(roomData.roomClosed);
    const votedCount = items.filter(function (it) {
      return Number.isInteger(draftRankings[it.id]);
    }).length;

    if (el.voteProgress) el.voteProgress.textContent = votedCount + ' / ' + items.length + ' votados';
    if (el.submitVoteBtn) el.submitVoteBtn.disabled = closed || !items.length;
    if (el.clearVoteBtn) el.clearVoteBtn.disabled = closed || !votedCount;

    if (!items.length) {
      el.voteItems.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-800">El anfitrión aún no ha añadido tarjetas a esta Tier List.</p>';
      return;
    }

    el.voteItems.innerHTML = items.map(function (it) {
      const picked = Number.isInteger(draftRankings[it.id]) ? draftRankings[it.id] : -1;
      const thumb = it.image
        ? '<img src="' + it.image + '" alt="" class="w-11 h-11 rounded-xl object-cover border border-white/15 shrink-0" />'
        : '<div class="w-11 h-11 rounded-xl flex items-center justify-center text-[10px] font-black text-white shrink-0 border border-white/15 px-1 text-center leading-tight overflow-hidden" style="background:' + escapeHtml(it.color || '#1e293b') + ';">' + escapeHtml((it.text || '').slice(0, 8)) + '</div>';
      const pills = tiers.map(function (t, ti) {
        const isSel = picked === ti;
        return '<button type="button" data-vote-item="' + escapeHtml(it.id) + '" data-vote-tier="' + ti + '" class="live-tier-pill' + (isSel ? ' is-selected' : '') + '"' +
          (closed ? ' disabled' : '') +
          ' style="background:' + (isSel ? escapeHtml(t.color) : 'rgba(15,23,42,0.9)') + ';border-color:' + escapeHtml(t.color) + ';color:' + (isSel ? '#080d1a' : '#e2e8f0') + ';">' +
          escapeHtml(t.label) +
        '</button>';
      }).join('');
      return (
        '<div class="live-vote-card">' +
          '<div class="flex items-center gap-3 min-w-0 flex-1">' +
            thumb +
            '<div class="min-w-0 flex-1">' +
              '<p class="text-xs sm:text-sm font-black text-white truncate">' + escapeHtml(it.text || 'Imagen') + '</p>' +
              (it.note ? '<p class="text-[10px] text-amber-200/80 truncate">' + escapeHtml(it.note) + '</p>' : '') +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-1.5">' + pills + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderAveragePanel(consensus) {
    if (!roomData || !consensus) return;
    if (el.kpiVoters) el.kpiVoters.textContent = String(consensus.totalVoters);
    if (el.kpiVotes) el.kpiVotes.textContent = String(consensus.totalBallots);
    if (el.kpiConsensus) {
      el.kpiConsensus.textContent = consensus.highestConsensus
        ? (consensus.highestConsensus.item.text || 'Imagen') + ' (' + consensus.highestConsensus.scorePct + '%)'
        : '—';
    }
    if (el.kpiControversial) {
      el.kpiControversial.textContent = consensus.mostControversial
        ? (consensus.mostControversial.item.text || 'Imagen') + ' (DS ' + consensus.mostControversial.stdDev + ')'
        : '—';
    }

    if (!el.averageBoard) return;
    el.averageBoard.innerHTML = consensus.consensusTiers.map(function (tier) {
      const cards = tier.items.map(function (it) {
        const st = consensus.itemStats[it.id];
        const cardStyle = 'cursor:default;' + (it.image ? '' : ('background:' + escapeHtml(it.color || '#1e293b') + ';'));
        return (
          '<div class="tier-card is-square" style="' + cardStyle + '">' +
            (it.image ? '<img src="' + it.image + '" alt="" />' : '<span class="card-text-only">' + escapeHtml(it.text || '') + '</span>') +
            (st ? '<span class="card-caption-overlay">' + st.scorePct + '% · ' + st.voteCount + 'v</span>' : '') +
          '</div>'
        );
      }).join('');
      return (
        '<div class="tier-row">' +
          '<div class="tier-label-cell" style="background:' + escapeHtml(tier.color) + ';cursor:default;">' + escapeHtml(tier.label) + '</div>' +
          '<div class="tier-dropzone">' + (cards || '<span class="text-[11px] text-slate-600 px-2">Sin elementos todavía</span>') + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderBreakdownPanel(consensus) {
    if (!roomData || !consensus) return;
    const tiers = roomData.tiers || [];
    const items = roomData.items || [];

    if (el.breakdownList) {
      el.breakdownList.innerHTML = items.map(function (it) {
        const st = consensus.itemStats[it.id] || { voteCount: 0, scorePct: 0, distribution: [] };
        const segs = st.voteCount > 0
          ? tiers.map(function (t, ti) {
              const cnt = st.distribution[ti] || 0;
              if (!cnt) return '';
              const pct = Math.round((cnt / st.voteCount) * 100);
              return '<span class="live-dist-seg" style="width:' + pct + '%;background:' + escapeHtml(t.color) + ';" title="' + escapeHtml(t.label) + ': ' + cnt + '"></span>';
            }).join('')
          : '';
        return (
          '<div class="p-3 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-2">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="text-xs font-black text-white truncate">' + escapeHtml(it.text || 'Imagen') + '</span>' +
              '<span class="text-[10px] font-extrabold text-cyan-200 tabular-nums shrink-0">' +
                (st.voteCount ? (st.scorePct + '% · ' + st.voteCount + (st.voteCount === 1 ? ' voto' : ' votos')) : 'Sin votos') +
              '</span>' +
            '</div>' +
            '<div class="live-dist-bar">' + segs + '</div>' +
          '</div>'
        );
      }).join('');
    }

    if (el.votersList) {
      if (!consensus.ballots.length) {
        el.votersList.innerHTML = '<p class="text-xs text-slate-500 py-4 text-center">Aún no hay votos registrados.</p>';
      } else {
        el.votersList.innerHTML = consensus.ballots.map(function (b) {
          const n = Object.keys(b.rankings || {}).length;
          return (
            '<div class="px-3 py-2 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-2">' +
              '<span class="text-xs font-bold text-slate-200 truncate">' + escapeHtml(b.voterName || 'Invitado') + '</span>' +
              '<span class="text-[10px] font-extrabold text-emerald-300 tabular-nums shrink-0">' + n + ' ítems</span>' +
            '</div>'
          );
        }).join('');
      }
    }
  }

  function renderAll() {
    if (!roomData) {
      if (el.joinCard) el.joinCard.classList.remove('hidden');
      if (el.workspace) el.workspace.classList.add('hidden');
      if (el.closedBanner) el.closedBanner.classList.add('hidden');
      return;
    }

    if (el.joinCard) el.joinCard.classList.add('hidden');
    if (el.workspace) el.workspace.classList.remove('hidden');
    if (el.liveTitle) el.liveTitle.textContent = roomData.title || 'Tier List en Vivo';
    if (el.liveCodeBadge) {
      el.liveCodeBadge.textContent = roomCode;
      el.liveCodeBadge.classList.remove('hidden');
    }

    const consensus = getConsensus();
    if (el.liveVotersBadge) {
      el.liveVotersBadge.textContent = consensus.totalVoters + (consensus.totalVoters === 1 ? ' votante' : ' votantes');
      el.liveVotersBadge.classList.remove('hidden');
    }

    if (roomData.roomClosed) {
      setStatus('closed', 'Cerrada');
      if (el.closedBanner) el.closedBanner.classList.remove('hidden');
      if (el.closedMeta) {
        el.closedMeta.textContent = roomData.roomClosedBy ? ('Por ' + roomData.roomClosedBy) : '';
      }
    } else {
      setStatus('live', 'En vivo');
      if (el.closedBanner) el.closedBanner.classList.add('hidden');
    }

    renderVotePanel();
    renderAveragePanel(consensus);
    renderBreakdownPanel(consensus);
  }

  function bindChannel(code) {
    if (channel && typeof channel.close === 'function') {
      try { channel.close(); } catch (_) {}
    }
    channel = COLLAB.createChannel(code);
    if (!channel) return;
    channel.onmessage = function (ev) {
      const msg = ev && ev.data;
      if (!msg || msg.roomCode !== code) return;
      if (msg.type === 'tierlist_room_update' && msg.payload) {
        applyRoomData(msg.payload, true);
      } else if (msg.type === 'tierlist_vote_submit' && msg.vote && roomData) {
        roomData.votes = COLLAB.mergeVote(roomData.votes || [], msg.vote, (roomData.tiers || []).length);
        renderAll();
      }
    };
  }

  async function loadRoom(code, showMsg) {
    const clean = COLLAB.sanitizeRoomCode(code);
    if (!clean) {
      setStatus('wait', 'Sin sala');
      renderAll();
      return;
    }
    roomCode = clean;
    if (el.joinInput) el.joinInput.value = clean;
    bindChannel(clean);

    const local = COLLAB.readLocal(clean);
    if (local && local.app === 'tierlist') {
      applyRoomData(local, false);
    }

    setStatus('wait', 'Sincronizando...');
    const res = await COLLAB.fetchRoom(clean);
    if (res && res.ok && !res.empty && res.data && res.data.app === 'tierlist') {
      COLLAB.publishLocal(clean, res.data, channel);
      applyRoomData(res.data, Boolean(local));
      if (showMsg) showToast('Sala actualizada.');
    } else if (!local) {
      setStatus('err', 'No encontrada');
      if (el.joinHint) el.joinHint.textContent = 'No encontramos la sala ' + clean + '. Verifica el código o pide al anfitrión que publique la lista.';
      if (showMsg) showToast('No se encontró la sala ' + clean + '.');
    } else {
      renderAll();
    }
  }

  async function submitVote() {
    if (!roomData || roomData.roomClosed) return;
    const count = Object.keys(draftRankings).length;
    if (!count) {
      showToast('Clasifica al menos un elemento antes de enviar tu voto.');
      return;
    }
    const name = COLLAB.saveVoterName(el.voterName ? el.voterName.value : '') || 'Invitado';
    const vote = COLLAB.sanitizeVote({
      voterId: voterId,
      voterName: name,
      rankings: draftRankings,
      submittedAt: Date.now(),
    }, (roomData.tiers || []).length);
    if (!vote) return;

    roomData.votes = COLLAB.mergeVote(roomData.votes || [], vote, (roomData.tiers || []).length);
    roomData.updatedAt = Date.now();
    COLLAB.publishLocal(roomCode, roomData, channel);
    COLLAB.broadcastVoteLocal(roomCode, vote, channel);

    const code = COLLAB.encodeVoteCode(roomCode, vote);
    if (el.voteCodeInput) el.voteCodeInput.value = code;
    if (el.voteCodeBox) el.voteCodeBox.classList.remove('hidden');

    if (COLLAB.hasEditorSession() && COLLAB.canEditRoom(roomData.roomOwner)) {
      await COLLAB.publishRoom(roomCode, roomData, channel);
    }

    renderAll();
    showToast('Voto enviado (' + count + ' elementos).');
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async function () {
      if (!roomCode || (typeof document !== 'undefined' && document.hidden)) return;
      const res = await COLLAB.fetchRoom(roomCode);
      if (res && res.ok && !res.empty && res.data && res.data.app === 'tierlist') {
        const incomingTs = Number(res.data.updatedAt) || 0;
        const currentTs = roomData ? (Number(roomData.updatedAt) || 0) : 0;
        if (!roomData || incomingTs >= currentTs) {
          applyRoomData(res.data, true);
        }
      }
    }, 6000);
  }

  function bindEvents() {
    if (el.joinForm) {
      el.joinForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const clean = COLLAB.sanitizeRoomCode(el.joinInput ? el.joinInput.value : '');
        if (!clean) { showToast('Ingresa un código válido (4 a 12 caracteres).'); return; }
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('room', clean);
          window.history.replaceState({}, '', url.toString());
        } catch (_) {}
        draftRankings = {};
        loadRoom(clean, true);
      });
    }

    if (el.tabVote) el.tabVote.addEventListener('click', function () { setTab('vote'); });
    if (el.tabAverage) el.tabAverage.addEventListener('click', function () { setTab('average'); });
    if (el.tabBreakdown) el.tabBreakdown.addEventListener('click', function () { setTab('breakdown'); });

    if (el.voteItems) {
      el.voteItems.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-vote-item]');
        if (!btn || (roomData && roomData.roomClosed)) return;
        const itemId = btn.getAttribute('data-vote-item');
        const tierIdx = parseInt(btn.getAttribute('data-vote-tier'), 10);
        if (!itemId || !Number.isInteger(tierIdx)) return;
        if (draftRankings[itemId] === tierIdx) delete draftRankings[itemId];
        else draftRankings[itemId] = tierIdx;
        renderVotePanel();
      });
    }

    if (el.clearVoteBtn) {
      el.clearVoteBtn.addEventListener('click', function () {
        draftRankings = {};
        renderVotePanel();
      });
    }
    if (el.submitVoteBtn) el.submitVoteBtn.addEventListener('click', submitVote);

    if (el.copyCodeBtn) {
      el.copyCodeBtn.addEventListener('click', function () {
        if (!el.voteCodeInput || !el.voteCodeInput.value) return;
        STORAGE.copyTextReliable(el.voteCodeInput.value).then(function (ok) {
          if (ok) showToast('Código de voto copiado.');
        });
      });
    }
    if (el.copyWhatsappBtn) {
      el.copyWhatsappBtn.addEventListener('click', function () {
        if (!el.voteCodeInput || !el.voteCodeInput.value || !roomData) return;
        const msg = 'Mi voto para "' + (roomData.title || 'Tier List') + '" (sala ' + roomCode + '):\n' + el.voteCodeInput.value;
        STORAGE.copyTextReliable(msg).then(function (ok) {
          if (ok) showToast('Mensaje listo para WhatsApp.');
        });
      });
    }

    if (el.liveRefreshBtn) {
      el.liveRefreshBtn.addEventListener('click', function () {
        if (roomCode) loadRoom(roomCode, true);
      });
    }
    if (el.liveCopyLinkBtn) {
      el.liveCopyLinkBtn.addEventListener('click', function () {
        if (!roomCode) return;
        const link = COLLAB.buildLiveUrl(roomCode, window.location.href);
        STORAGE.copyTextReliable(link).then(function (ok) {
          if (ok) showToast('Enlace de la sala copiado.');
        });
      });
    }
    if (el.liveExportPngBtn) {
      el.liveExportPngBtn.addEventListener('click', function () {
        if (!roomData) return;
        const consensus = getConsensus();
        const exportState = {
          title: (roomData.title || 'Tier List') + ' · Comunidad (' + consensus.totalVoters + ')',
          cardStyle: roomData.cardStyle || 'square',
          tiers: consensus.consensusTiers,
          pool: consensus.unvotedItems,
        };
        STORAGE.exportTierListPNG(exportState, { format: 'auto', bgTheme: 'cyber', watermarkEnabled: true }).then(function (file) {
          showToast('PNG HD descargado: ' + file);
        }).catch(function () {
          showToast('No se pudo exportar la imagen PNG.');
        });
      });
    }

    window.addEventListener('storage', function (e) {
      if (e.key === COLLAB.LOCAL_ROOM_PREFIX + roomCode && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && parsed.app === 'tierlist') applyRoomData(parsed, true);
        } catch (_) {}
      }
    });
  }

  function init() {
    if (el.voterName) el.voterName.value = COLLAB.getSavedVoterName();
    bindEvents();
    const params = new URLSearchParams(window.location.search || '');
    const initialCode = COLLAB.sanitizeRoomCode(params.get('room') || '');
    if (initialCode) {
      loadRoom(initialCode, false);
    } else {
      setStatus('wait', 'Sin sala');
      renderAll();
    }
    startPolling();
  }

  init();
})();
