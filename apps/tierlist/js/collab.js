/**
 * =========================================================================
 * TIER LIST MAKER v2.0 · COLABORACIÓN Y VOTACIÓN COMUNITARIA (window.TIER_COLLAB)
 * - Reutiliza endpoints existentes de RDev Sheets DB v2 (room_get / room_save / org_register / org_login)
 * - Sincronización instantánea local vía BroadcastChannel + espejo localStorage
 * - Motor de promedio comunitario en vivo (consenso, controversia, distribución por tier)
 * - Códigos de voto portables (TLVOTE1:...) para votación remota sin cuenta
 * =========================================================================
 */
window.TIER_COLLAB = (function () {
  'use strict';

  const SESSION_KEY = 'rdev_tierlist_org_v2';
  const LOCAL_ROOM_PREFIX = 'rdev_tierlist_room_cache_';
  const CHANNEL_PREFIX = 'rdev_tierlist_live_';
  const VOTER_ID_KEY = 'rdev_tierlist_voter_id_v2';
  const VOTER_NAME_KEY = 'rdev_tierlist_voter_name_v2';
  const VOTE_CODE_PREFIX = 'TLVOTE1:';
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const MAX_VOTES = 120;

  function getCloudUrl() {
    return (typeof window !== 'undefined' && window.RDEV_CLOUD && window.RDEV_CLOUD.CLOUD_URL)
      ? String(window.RDEV_CLOUD.CLOUD_URL)
      : '';
  }

  function isCloudConfigured() {
    const url = getCloudUrl();
    return Boolean(url && url.indexOf('https://script.google.com/') === 0);
  }

  function isMasterAdmin() {
    return Boolean(
      typeof window !== 'undefined' &&
      window.RDEV_CLOUD &&
      typeof window.RDEV_CLOUD.isAdmin === 'function' &&
      window.RDEV_CLOUD.isAdmin()
    );
  }

  function sanitizeRoomCode(raw) {
    const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4 || clean.length > 12) return '';
    return clean;
  }

  function generateRoomCode() {
    let out = '';
    if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(6);
      window.crypto.getRandomValues(buf);
      for (let i = 0; i < 6; i++) out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
      return out;
    }
    for (let i = 0; i < 6; i++) {
      out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return out;
  }

  function readSession() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeSession(data) {
    try {
      if (typeof localStorage === 'undefined') return;
      if (data) localStorage.setItem(SESSION_KEY, JSON.stringify(data));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function getOrgUser() {
    const s = readSession();
    if (!s || !s.username || !s.token) return null;
    return {
      username: String(s.username),
      displayName: String(s.displayName || s.username),
      token: String(s.token),
      rooms: Array.isArray(s.rooms) ? s.rooms.slice(0, 30) : [],
      activeRoom: sanitizeRoomCode(s.activeRoom || ''),
    };
  }

  function isOrgLoggedIn() {
    return Boolean(getOrgUser());
  }

  function hasEditorSession() {
    return isMasterAdmin() || isOrgLoggedIn();
  }

  function getCurrentActorName() {
    if (isMasterAdmin()) {
      if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.getDisplayUser === 'function') {
        return String(window.RDEV_CLOUD.getDisplayUser() || 'Admin');
      }
      return 'Admin';
    }
    const org = getOrgUser();
    if (org) return org.displayName || org.username;
    return 'Anfitrion';
  }

  function getCurrentOwnerId() {
    if (isMasterAdmin()) {
      if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.getAdminUser === 'function') {
        return String(window.RDEV_CLOUD.getAdminUser() || 'admin');
      }
      return 'admin';
    }
    const org = getOrgUser();
    return org ? org.username : '';
  }

  function getActiveRoom() {
    const s = readSession();
    return s ? sanitizeRoomCode(s.activeRoom || '') : '';
  }

  function setActiveRoom(code) {
    const clean = sanitizeRoomCode(code);
    const s = readSession() || {};
    s.activeRoom = clean;
    writeSession(s);
    emitChange();
    return clean;
  }

  function canEditRoom(roomOwner) {
    if (isMasterAdmin()) return true;
    const org = getOrgUser();
    if (!org) return false;
    const cleanOwner = String(roomOwner || '').trim().toLowerCase();
    if (!cleanOwner) return true;
    return cleanOwner === org.username.trim().toLowerCase();
  }

  function emitChange() {
    try {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('tierlist:org-changed', {
          detail: { org: getOrgUser(), isMaster: isMasterAdmin(), activeRoom: getActiveRoom() },
        }));
      }
    } catch (_) {}
  }

  function logoutOrg() {
    const s = readSession();
    const keepRoom = s ? sanitizeRoomCode(s.activeRoom || '') : '';
    writeSession(keepRoom ? { activeRoom: keepRoom } : null);
    emitChange();
  }

  function buildLiveUrl(code, currentHref) {
    const clean = sanitizeRoomCode(code);
    if (!clean) return '';
    const rel = './live.html?room=' + encodeURIComponent(clean);
    try {
      const base = currentHref || (typeof window !== 'undefined' && window.location ? window.location.href : '');
      if (base) return new URL(rel, base).href;
    } catch (_) {}
    return rel;
  }

  function createChannel(code) {
    const clean = sanitizeRoomCode(code);
    if (!clean) return null;
    try {
      if (typeof BroadcastChannel !== 'function') return null;
      return new BroadcastChannel(CHANNEL_PREFIX + clean);
    } catch (_) {
      return null;
    }
  }

  function publishLocal(code, payload, existingChannel) {
    const clean = sanitizeRoomCode(code);
    if (!clean || !payload || typeof payload !== 'object') return false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LOCAL_ROOM_PREFIX + clean, JSON.stringify(payload));
      }
    } catch (_) {}
    try {
      const msg = { type: 'tierlist_room_update', roomCode: clean, payload: payload };
      if (existingChannel && typeof existingChannel.postMessage === 'function') {
        existingChannel.postMessage(msg);
      } else {
        const tmp = createChannel(clean);
        if (tmp) {
          tmp.postMessage(msg);
          if (typeof tmp.close === 'function') tmp.close();
        }
      }
    } catch (_) {}
    return true;
  }

  function readLocal(code) {
    const clean = sanitizeRoomCode(code);
    if (!clean) return null;
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(LOCAL_ROOM_PREFIX + clean);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function broadcastVoteLocal(code, vote, existingChannel) {
    const clean = sanitizeRoomCode(code);
    if (!clean || !vote || typeof vote !== 'object') return false;
    try {
      const msg = { type: 'tierlist_vote_submit', roomCode: clean, vote: vote };
      if (existingChannel && typeof existingChannel.postMessage === 'function') {
        existingChannel.postMessage(msg);
      } else {
        const tmp = createChannel(clean);
        if (tmp) {
          tmp.postMessage(msg);
          if (typeof tmp.close === 'function') tmp.close();
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function getOrCreateVoterId() {
    try {
      if (typeof localStorage !== 'undefined') {
        const existing = localStorage.getItem(VOTER_ID_KEY);
        if (existing && existing.length >= 6) return existing;
        const created = 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem(VOTER_ID_KEY, created);
        return created;
      }
    } catch (_) {}
    return 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function getSavedVoterName() {
    try {
      if (typeof localStorage !== 'undefined') {
        return String(localStorage.getItem(VOTER_NAME_KEY) || '').trim().slice(0, 32);
      }
    } catch (_) {}
    return '';
  }

  function saveVoterName(name) {
    const clean = String(name || '').trim().slice(0, 32);
    try {
      if (typeof localStorage !== 'undefined') {
        if (clean) localStorage.setItem(VOTER_NAME_KEY, clean);
        else localStorage.removeItem(VOTER_NAME_KEY);
      }
    } catch (_) {}
    return clean;
  }

  function extractAllItems(list) {
    const safeList = list && typeof list === 'object' ? list : {};
    const tiers = Array.isArray(safeList.tiers) ? safeList.tiers : [];
    const pool = Array.isArray(safeList.pool) ? safeList.pool : [];
    const out = [];
    const seen = {};

    const pushItem = function (raw, hostTierIndex) {
      if (!raw || typeof raw !== 'object') return;
      const id = String(raw.id || '').trim().slice(0, 64);
      if (!id || seen[id]) return;
      seen[id] = true;
      out.push({
        id: id,
        text: String(raw.text || '').trim().slice(0, 48),
        image: typeof raw.image === 'string' ? raw.image : '',
        color: String(raw.color || '#1e293b').slice(0, 24),
        tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 5) : [],
        note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 240) : '',
        hostTierIndex: hostTierIndex,
      });
    };

    tiers.forEach(function (t, ti) {
      (Array.isArray(t && t.items) ? t.items : []).forEach(function (it) {
        pushItem(it, ti);
      });
    });
    pool.forEach(function (it) {
      pushItem(it, -1);
    });
    return out;
  }

  function sanitizeVote(raw, tierCount) {
    if (!raw || typeof raw !== 'object') return null;
    const maxTier = Math.max(0, (parseInt(tierCount, 10) || 1) - 1);
    const voterId = String(raw.voterId || raw.id || '').trim().slice(0, 48);
    if (!voterId) return null;
    const voterName = String(raw.voterName || raw.n || 'Invitado').trim().slice(0, 32) || 'Invitado';
    const srcRank = raw.rankings && typeof raw.rankings === 'object'
      ? raw.rankings
      : (raw.k && typeof raw.k === 'object' ? raw.k : {});
    const rankings = {};
    Object.keys(srcRank).forEach(function (itemId) {
      const cleanId = String(itemId || '').trim().slice(0, 64);
      if (!cleanId) return;
      const num = parseInt(srcRank[itemId], 10);
      if (!Number.isFinite(num) || num < 0 || num > maxTier) return;
      rankings[cleanId] = num;
    });
    return {
      voterId: voterId,
      voterName: voterName,
      rankings: rankings,
      submittedAt: Number.isFinite(Number(raw.submittedAt)) ? Number(raw.submittedAt) : Date.now(),
    };
  }

  function mergeVote(votesArr, incomingVote, tierCount) {
    const clean = sanitizeVote(incomingVote, tierCount);
    const list = Array.isArray(votesArr) ? votesArr.slice() : [];
    if (!clean) return list;
    const idx = list.findIndex(function (v) { return v && v.voterId === clean.voterId; });
    if (idx !== -1) {
      list[idx] = clean;
    } else {
      list.push(clean);
      if (list.length > MAX_VOTES) {
        list.sort(function (a, b) { return (a.submittedAt || 0) - (b.submittedAt || 0); });
        while (list.length > MAX_VOTES) list.shift();
      }
    }
    return list;
  }

  function computeCommunityAverage(tiers, items, votes, opts) {
    const safeTiers = Array.isArray(tiers) ? tiers : [];
    const safeItems = Array.isArray(items) ? items : [];
    const safeVotes = Array.isArray(votes) ? votes : [];
    const o = opts && typeof opts === 'object' ? opts : {};
    const tierCount = safeTiers.length;

    const ballots = [];
    let hasHostBallot = false;
    safeVotes.forEach(function (v) {
      const clean = sanitizeVote(v, tierCount);
      if (!clean) return;
      if (clean.voterId === '__host__') hasHostBallot = true;
      ballots.push(clean);
    });

    if (o.includeHostVote && !hasHostBallot) {
      const hostRankings = {};
      safeItems.forEach(function (it) {
        if (it && Number.isInteger(it.hostTierIndex) && it.hostTierIndex >= 0 && it.hostTierIndex < tierCount) {
          hostRankings[it.id] = it.hostTierIndex;
        }
      });
      if (Object.keys(hostRankings).length > 0) {
        ballots.unshift({
          voterId: '__host__',
          voterName: 'Anfitrion',
          rankings: hostRankings,
          submittedAt: Date.now(),
        });
      }
    }

    const consensusTiers = safeTiers.map(function (t) {
      return {
        id: t.id,
        label: t.label,
        color: t.color,
        items: [],
      };
    });
    const unvotedItems = [];
    const itemStats = {};
    let totalBallots = 0;
    let mostControversial = null;
    let highestConsensus = null;

    safeItems.forEach(function (it) {
      const dist = [];
      for (let d = 0; d < tierCount; d++) dist.push(0);
      const vals = [];
      ballots.forEach(function (b) {
        const val = b.rankings && b.rankings[it.id];
        if (Number.isInteger(val) && val >= 0 && val < tierCount) {
          dist[val] += 1;
          vals.push(val);
        }
      });

      const voteCount = vals.length;
      totalBallots += voteCount;
      if (!voteCount || !tierCount) {
        itemStats[it.id] = {
          itemId: it.id,
          voteCount: 0,
          avgIndex: null,
          assignedTierIndex: -1,
          scorePct: 0,
          distribution: dist,
          stdDev: 0,
        };
        unvotedItems.push(Object.assign({}, it));
        return;
      }

      const sum = vals.reduce(function (a, b) { return a + b; }, 0);
      const avgIndex = sum / voteCount;
      const assignedTierIndex = Math.max(0, Math.min(tierCount - 1, Math.round(avgIndex)));
      const scorePct = tierCount <= 1
        ? 100
        : Math.round(((tierCount - 1 - avgIndex) / (tierCount - 1)) * 100);
      const variance = vals.reduce(function (acc, v) { return acc + Math.pow(v - avgIndex, 2); }, 0) / voteCount;
      const stdDev = Math.sqrt(variance);

      const stat = {
        itemId: it.id,
        voteCount: voteCount,
        avgIndex: Math.round(avgIndex * 100) / 100,
        assignedTierIndex: assignedTierIndex,
        scorePct: Math.max(0, Math.min(100, scorePct)),
        distribution: dist,
        stdDev: Math.round(stdDev * 100) / 100,
      };
      itemStats[it.id] = stat;
      consensusTiers[assignedTierIndex].items.push(Object.assign({}, it, { _stat: stat }));

      if (voteCount >= 2) {
        if (!mostControversial || stat.stdDev > mostControversial.stdDev || (stat.stdDev === mostControversial.stdDev && stat.voteCount > mostControversial.voteCount)) {
          mostControversial = Object.assign({ item: it }, stat);
        }
        if (!highestConsensus || stat.stdDev < highestConsensus.stdDev || (stat.stdDev === highestConsensus.stdDev && stat.avgIndex < highestConsensus.avgIndex)) {
          highestConsensus = Object.assign({ item: it }, stat);
        }
      }
    });

    consensusTiers.forEach(function (t) {
      t.items.sort(function (a, b) {
        if (a._stat.avgIndex !== b._stat.avgIndex) return a._stat.avgIndex - b._stat.avgIndex;
        return b._stat.voteCount - a._stat.voteCount;
      });
      t.items = t.items.map(function (it) {
        const copy = Object.assign({}, it);
        delete copy._stat;
        return copy;
      });
    });

    return {
      consensusTiers: consensusTiers,
      unvotedItems: unvotedItems,
      itemStats: itemStats,
      totalVoters: ballots.length,
      totalBallots: totalBallots,
      mostControversial: mostControversial,
      highestConsensus: highestConsensus,
      ballots: ballots,
    };
  }

  function buildRoomPayload(list, opts) {
    const safeList = list && typeof list === 'object' ? list : {};
    const o = opts && typeof opts === 'object' ? opts : {};
    const roomCode = sanitizeRoomCode(o.roomCode || getActiveRoom() || '');
    const tiers = (Array.isArray(safeList.tiers) ? safeList.tiers : []).slice(0, 12).map(function (t, i) {
      return {
        id: String((t && t.id) || ('t_' + i)).slice(0, 48),
        label: String((t && t.label) || ('N' + (i + 1))).trim().slice(0, 24),
        color: String((t && t.color) || '#22d3ee').slice(0, 24),
      };
    });
    const items = extractAllItems(safeList);
    const votes = [];
    (Array.isArray(o.votes) ? o.votes : []).forEach(function (v) {
      const clean = sanitizeVote(v, tiers.length);
      if (clean) {
        const idx = votes.findIndex(function (x) { return x.voterId === clean.voterId; });
        if (idx !== -1) votes[idx] = clean;
        else votes.push(clean);
      }
    });
    const roomClosed = Boolean(o.roomClosed);
    return {
      app: 'tierlist',
      version: 'v2.0',
      roomCode: roomCode,
      roomClosed: roomClosed,
      roomClosedAt: roomClosed ? String(o.roomClosedAt || new Date().toISOString()) : '',
      roomClosedBy: roomClosed ? String(o.roomClosedBy || getCurrentActorName()).slice(0, 48) : '',
      roomOwner: String(o.roomOwner || getCurrentOwnerId() || '').slice(0, 48),
      updatedAt: Number.isFinite(Number(o.updatedAt)) ? Number(o.updatedAt) : Date.now(),
      title: String(safeList.title || 'Mi Tier List').trim().slice(0, 60),
      category: String(safeList.category || 'General').trim().slice(0, 24),
      cardStyle: safeList.cardStyle === 'pill' ? 'pill' : 'square',
      includeHostVote: Boolean(o.includeHostVote),
      tiers: tiers,
      items: items,
      votes: votes.slice(-MAX_VOTES),
    };
  }

  // UTF-8 safe base64url helpers (Browser + Node VM compatible)
  function toBase64Url(str) {
    let b64 = '';
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      b64 = Buffer.from(str, 'utf8').toString('base64');
    } else {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      b64 = btoa(bin);
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function fromBase64Url(b64url) {
    let b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeVoteCode(roomCode, vote) {
    const cleanRoom = sanitizeRoomCode(roomCode);
    if (!vote || typeof vote !== 'object') return '';
    const payload = {
      r: cleanRoom,
      id: String(vote.voterId || getOrCreateVoterId()).slice(0, 48),
      n: String(vote.voterName || 'Invitado').trim().slice(0, 32) || 'Invitado',
      k: vote.rankings && typeof vote.rankings === 'object' ? vote.rankings : {},
    };
    return VOTE_CODE_PREFIX + toBase64Url(JSON.stringify(payload));
  }

  function decodeVoteCode(rawText, tierCount) {
    const text = String(rawText || '');
    const tokens = text.split(/[\s\n\r,;]+/).filter(Boolean);
    const results = [];
    const maxTier = Number.isFinite(Number(tierCount)) ? Number(tierCount) : 20;

    tokens.forEach(function (tok) {
      let cleanTok = tok.trim();
      const hashIdx = cleanTok.indexOf('#vote=');
      if (hashIdx !== -1) cleanTok = cleanTok.slice(hashIdx + 6);
      if (cleanTok.indexOf(VOTE_CODE_PREFIX) !== 0) return;
      try {
        const json = fromBase64Url(cleanTok.slice(VOTE_CODE_PREFIX.length));
        const parsed = JSON.parse(json);
        if (!parsed || typeof parsed !== 'object') return;
        const vote = sanitizeVote(parsed, maxTier);
        if (!vote || !Object.keys(vote.rankings).length) return;
        results.push({
          roomCode: sanitizeRoomCode(parsed.r || ''),
          vote: vote,
        });
      } catch (_) {}
    });
    return results;
  }

  async function postCloud(bodyObj) {
    const url = getCloudUrl();
    if (!url) throw new Error('Nube no configurada.');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(bodyObj),
    });
    if (!res.ok) throw new Error('Error HTTP ' + res.status);
    return await res.json();
  }

  async function registerOrg(username, displayName, password) {
    if (!isCloudConfigured()) return { ok: false, error: 'Servicio en la nube no disponible.' };
    try {
      const json = await postCloud({
        action: 'org_register',
        username: String(username || '').trim(),
        displayName: String(displayName || '').trim(),
        password: String(password || ''),
      });
      if (json && json.ok && json.user) {
        const keepRoom = getActiveRoom();
        writeSession({
          username: json.user.username,
          displayName: json.user.displayName || json.user.username,
          token: json.user.token,
          rooms: [],
          activeRoom: keepRoom,
        });
        emitChange();
        return { ok: true, user: getOrgUser() };
      }
      return { ok: false, error: (json && json.error) || 'No se pudo crear la cuenta.' };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || 'Error de conexión') };
    }
  }

  async function loginOrg(username, password) {
    if (!isCloudConfigured()) return { ok: false, error: 'Servicio en la nube no disponible.' };
    try {
      const json = await postCloud({
        action: 'org_login',
        username: String(username || '').trim(),
        password: String(password || ''),
      });
      if (json && json.ok && json.user) {
        const keepRoom = getActiveRoom();
        writeSession({
          username: json.user.username,
          displayName: json.user.displayName || json.user.username,
          token: json.user.token,
          rooms: Array.isArray(json.user.rooms) ? json.user.rooms : [],
          activeRoom: keepRoom,
        });
        emitChange();
        return { ok: true, user: getOrgUser() };
      }
      return {
        ok: false,
        authError: Boolean(json && json.authError),
        error: (json && json.error) || 'Usuario o contraseña incorrectos.',
      };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || 'Error de conexión') };
    }
  }

  async function fetchRoom(roomCode) {
    const clean = sanitizeRoomCode(roomCode);
    if (!clean) return { ok: false, error: 'Código de sala inválido.' };
    if (!isCloudConfigured()) return { ok: false, error: 'Nube no configurada.' };
    try {
      const url = getCloudUrl() + '?action=room_get&room=' + encodeURIComponent(clean) + '&t=' + Date.now();
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) throw new Error('Error HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      return { ok: false, error: String((err && err.message) || 'Error de conexión') };
    }
  }

  async function publishRoom(roomCode, payload, existingChannel) {
    const clean = sanitizeRoomCode(roomCode) || generateRoomCode();
    const data = Object.assign({}, payload && typeof payload === 'object' ? payload : {}, {
      roomCode: clean,
      updatedAt: (payload && Number.isFinite(Number(payload.updatedAt))) ? Number(payload.updatedAt) : Date.now(),
    });
    publishLocal(clean, data, existingChannel);

    if (!isCloudConfigured() || !hasEditorSession()) {
      const s = readSession() || {};
      s.activeRoom = clean;
      writeSession(s);
      emitChange();
      return { ok: true, roomCode: clean, cloudSynced: false, localOnly: true, data: data };
    }

    const isMaster = isMasterAdmin();
    const org = getOrgUser();
    const bodyObj = {
      action: 'room_save',
      roomCode: clean,
      data: data,
    };
    if (isMaster) {
      bodyObj.user = window.RDEV_CLOUD.getAdminUser();
      bodyObj.password = window.RDEV_CLOUD.getSavedPassword();
    } else if (org) {
      bodyObj.token = org.token;
    }

    try {
      const json = await postCloud(bodyObj);
      if (json && json.ok) {
        const s = readSession() || {};
        s.activeRoom = json.roomCode || clean;
        if (!isMaster && Array.isArray(json.rooms)) s.rooms = json.rooms;
        writeSession(s);
        emitChange();
        return Object.assign({}, json, { roomCode: json.roomCode || clean, cloudSynced: true, localOnly: false, data: data });
      }
      if (json && json.authError && !isMaster && /inicia sesi/i.test(String(json.error || ''))) {
        logoutOrg();
      }
      return {
        ok: false,
        roomCode: clean,
        cloudSynced: false,
        localOnly: true,
        authError: Boolean(json && json.authError),
        error: (json && json.error) || 'No se pudo publicar en la nube.',
        data: data,
      };
    } catch (err) {
      return {
        ok: false,
        roomCode: clean,
        cloudSynced: false,
        localOnly: true,
        error: String((err && err.message) || 'Error de conexión'),
        data: data,
      };
    }
  }

  async function closeRoom(roomCode, currentPayload, existingChannel) {
    const clean = sanitizeRoomCode(roomCode);
    if (!clean) return { ok: false, error: 'Código de sala inválido.' };
    const base = (currentPayload && typeof currentPayload === 'object') ? Object.assign({}, currentPayload) : (readLocal(clean) || { app: 'tierlist', version: 'v2.0', title: 'Mi Tier List' });
    const closedAt = new Date().toISOString();
    const closedBy = getCurrentActorName();
    const closedPayload = Object.assign({}, base, {
      roomCode: clean,
      roomClosed: true,
      roomClosedAt: closedAt,
      roomClosedBy: closedBy,
      updatedAt: Date.now(),
    });
    const res = await publishRoom(clean, closedPayload, existingChannel);
    return Object.assign({}, res, { roomClosed: true, closedAt: closedAt, data: closedPayload });
  }

  async function reopenRoom(roomCode, currentPayload, existingChannel) {
    const clean = sanitizeRoomCode(roomCode);
    if (!clean) return { ok: false, error: 'Código de sala inválido.' };
    const base = (currentPayload && typeof currentPayload === 'object') ? Object.assign({}, currentPayload) : (readLocal(clean) || { app: 'tierlist', version: 'v2.0', title: 'Mi Tier List' });
    const reopened = Object.assign({}, base, {
      roomCode: clean,
      roomClosed: false,
      roomClosedAt: '',
      roomClosedBy: '',
      updatedAt: Date.now(),
    });
    const res = await publishRoom(clean, reopened, existingChannel);
    return Object.assign({}, res, { roomClosed: false, data: reopened });
  }

  return {
    SESSION_KEY,
    LOCAL_ROOM_PREFIX,
    CHANNEL_PREFIX,
    VOTER_ID_KEY,
    VOTER_NAME_KEY,
    VOTE_CODE_PREFIX,
    MAX_VOTES,
    getCloudUrl,
    isCloudConfigured,
    isMasterAdmin,
    sanitizeRoomCode,
    generateRoomCode,
    getOrgUser,
    isOrgLoggedIn,
    hasEditorSession,
    getCurrentActorName,
    getActiveRoom,
    setActiveRoom,
    canEditRoom,
    logoutOrg,
    buildLiveUrl,
    createChannel,
    publishLocal,
    readLocal,
    broadcastVoteLocal,
    getOrCreateVoterId,
    getSavedVoterName,
    saveVoterName,
    extractAllItems,
    sanitizeVote,
    mergeVote,
    computeCommunityAverage,
    buildRoomPayload,
    encodeVoteCode,
    decodeVoteCode,
    registerOrg,
    loginOrg,
    fetchRoom,
    publishRoom,
    closeRoom,
    reopenRoom,
  };
})();
