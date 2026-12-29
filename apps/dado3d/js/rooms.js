/**
 * =========================================================================
 * DADO 3D & RETOS v2.0 · SALAS MULTIJUGADOR EN VIVO (window.DADO_ROOMS)
 * - Reutiliza endpoints existentes de RDev Sheets DB v2 (room_get / room_save / org_register / org_login)
 * - Sincronizacion instantanea local via BroadcastChannel + espejo localStorage
 * - Soporte de cierre y reapertura de sala por anfitrion o Admin Maestro
 * =========================================================================
 */
window.DADO_ROOMS = (function () {
  'use strict';

  const SESSION_KEY = 'rdev_dado3d_org_v2';
  const LOCAL_ROOM_PREFIX = 'rdev_dado3d_room_cache_';
  const CHANNEL_PREFIX = 'rdev_dado3d_live_';
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const VALID_DIE_SPECS = [4, 6, 8, 10, 12, 20];
  const VALID_SKINS = ['classic', 'wood', 'crystal', 'metal', 'neon', 'marble'];
  const VALID_MATS = ['studio', 'casino', 'tavern', 'neon', 'royal', 'slate'];
  const VALID_ACCENTS = ['by_type', 'ivory', 'gold', 'cyan', 'emerald', 'ruby'];
  const VALID_PRESETS = ['classic', 'bank', 'trivia', 'jenga', 'combat'];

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
        window.dispatchEvent(new CustomEvent('dado3d:org-changed', {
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
      const msg = { type: 'dado3d_room_update', roomCode: clean, payload: payload };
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

  function sanitizeTray(rawTray) {
    if (!Array.isArray(rawTray) || !rawTray.length) return [6, 6];
    if (rawTray.indexOf('jenga') !== -1) return ['jenga'];
    const out = [];
    for (let i = 0; i < rawTray.length && out.length < 12; i++) {
      const n = Number(rawTray[i]);
      if (VALID_DIE_SPECS.indexOf(n) !== -1) out.push(n);
    }
    return out.length ? out : [6, 6];
  }

  function sanitizeRollEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const dice = Array.isArray(entry.dice) ? entry.dice.slice(0, 12).map(function (d) {
      const sides = d && d.sides === 'jenga' ? 'jenga' : Number(d && d.sides) || 6;
      return {
        sides: sides,
        value: Math.max(1, Math.min(sides === 'jenga' ? 6 : sides, parseInt(d && d.value, 10) || 1)),
        dropped: Boolean(d && d.dropped),
        color: typeof (d && d.color) === 'string' ? String(d.color).slice(0, 16) : '',
      };
    }) : [];
    return {
      id: String(entry.id || ('r_' + Date.now())).slice(0, 40),
      time: String(entry.time || '').slice(0, 16),
      dice: dice,
      modifier: Number.isFinite(Number(entry.modifier)) ? Math.round(Number(entry.modifier)) : 0,
      critBonus: Number.isFinite(Number(entry.critBonus)) ? Math.round(Number(entry.critBonus)) : 0,
      total: Number.isFinite(Number(entry.total)) ? Math.round(Number(entry.total)) : 0,
      player: String(entry.player || '').trim().slice(0, 32),
      challenge: String(entry.challenge || '').trim().slice(0, 260),
      crit: Boolean(entry.crit),
      fumble: Boolean(entry.fumble),
      dc: entry.dc !== null && entry.dc !== undefined && entry.dc !== '' ? (parseInt(entry.dc, 10) || null) : null,
      dcPassed: entry.dcPassed === null || entry.dcPassed === undefined ? null : Boolean(entry.dcPassed),
      dcLabel: String(entry.dcLabel || '').slice(0, 24),
      macroName: String(entry.macroName || '').slice(0, 40),
      critThreshold: Number.isFinite(Number(entry.critThreshold)) ? parseInt(entry.critThreshold, 10) : 20,
    };
  }

  function sanitizeRollEvent(ev) {
    if (!ev || typeof ev !== 'object' || !ev.id) return null;
    const phase = ev.phase === 'rolling'
      ? 'rolling'
      : (ev.phase === 'scheduled' ? 'scheduled' : 'settled');
    const specs = sanitizeTray(ev.specs);
    const startedAt = Number.isFinite(Number(ev.startedAt)) ? Number(ev.startedAt) : Date.now();
    const out = {
      id: String(ev.id).slice(0, 48),
      startedAt: startedAt,
      scheduledStartAt: Number.isFinite(Number(ev.scheduledStartAt)) ? Number(ev.scheduledStartAt) : startedAt,
      duration: Number.isFinite(Number(ev.duration)) ? Number(ev.duration) : 0,
      phase: phase,
      specs: specs,
    };
    if (ev.entry) out.entry = sanitizeRollEntry(ev.entry);
    if (ev.recording && typeof ev.recording === 'object' && Array.isArray(ev.recording.frames) && ev.recording.frames.length >= 2) {
      out.recording = {
        specs: sanitizeTray(ev.recording.specs || specs),
        duration: Number.isFinite(Number(ev.recording.duration)) ? Number(ev.recording.duration) : 0,
        frames: ev.recording.frames.slice(0, 60),
        bounces: Array.isArray(ev.recording.bounces) ? ev.recording.bounces.slice(0, 28) : [],
      };
    }
    return out;
  }

  function buildLivePayload(state, opts) {
    const s = state && typeof state === 'object' ? state : {};
    const o = opts && typeof opts === 'object' ? opts : {};
    const roomCode = sanitizeRoomCode(o.roomCode || getActiveRoom() || '');
    const tCfg = s.table && typeof s.table === 'object' ? s.table : {};
    const preset = VALID_PRESETS.indexOf(tCfg.gamePreset) !== -1 ? tCfg.gamePreset : 'classic';
    const startingHp = Number.isFinite(Number(tCfg.startingHp)) ? Math.max(1, Math.min(999, Math.round(Number(tCfg.startingHp)))) : 20;
    const players = Array.isArray(s.players) ? s.players.slice(0, 24).map(function (p, idx) {
      const maxHp = Number.isFinite(Number(p && p.maxHp)) ? Math.max(1, Math.min(999, Math.round(Number(p.maxHp)))) : startingHp;
      const hp = Number.isFinite(Number(p && p.hp)) ? Math.max(0, Math.min(maxHp, Math.round(Number(p.hp)))) : maxHp;
      const lr = p && p.lastRoll !== undefined && p.lastRoll !== null
        ? (typeof p.lastRoll === 'string' ? String(p.lastRoll).slice(0, 16) : (Number.isFinite(Number(p.lastRoll)) ? Math.round(Number(p.lastRoll)) : null))
        : null;
      return {
        id: String((p && p.id) || ('pl_' + idx)).slice(0, 32),
        name: String((p && p.name) || ('Jugador ' + (idx + 1))).trim().slice(0, 32),
        color: String((p && p.color) || '#22d3ee').slice(0, 16),
        score: Number.isFinite(Number(p && p.score)) ? Math.round(Number(p.score)) : 0,
        hp: hp,
        maxHp: maxHp,
        lastRoll: lr,
      };
    }) : [];
    const turnIdx = players.length > 0
      ? Math.max(0, Math.min(players.length - 1, parseInt(s.turnIdx, 10) || 0))
      : 0;
    const history = Array.isArray(s.history) ? s.history.slice(0, 20).map(sanitizeRollEntry).filter(Boolean) : [];
    const roomClosed = Boolean(o.roomClosed);
    const timerSeconds = preset === 'trivia' ? 66 : 0;
    const timerRemaining = timerSeconds > 0
      ? Math.max(0, Math.min(timerSeconds, Number.isFinite(Number(o.timerRemaining)) ? Number(o.timerRemaining) : timerSeconds))
      : 0;

    return {
      app: 'dado3d',
      version: 'v2.0',
      roomCode: roomCode,
      roomClosed: roomClosed,
      roomClosedAt: roomClosed ? String(o.roomClosedAt || new Date().toISOString()) : '',
      roomClosedBy: roomClosed ? String(o.roomClosedBy || getCurrentActorName()).slice(0, 48) : '',
      roomOwner: String(o.roomOwner || getCurrentOwnerId() || '').slice(0, 48),
      updatedAt: Number.isFinite(Number(o.updatedAt)) ? Number(o.updatedAt) : Date.now(),
      title: String(s.title || 'Dado 3D · Mesa de Retos').trim().slice(0, 64),
      diceSkin: VALID_SKINS.indexOf(s.diceSkin) !== -1 ? s.diceSkin : 'classic',
      tableMat: VALID_MATS.indexOf(s.tableMat) !== -1 ? s.tableMat : 'studio',
      diceAccent: VALID_ACCENTS.indexOf(s.diceAccent) !== -1 ? s.diceAccent : 'by_type',
      cinematicEnabled: s.cinematicEnabled !== false,
      tray: sanitizeTray(s.tray),
      modifier: Number.isFinite(Number(s.modifier)) ? Math.max(-99, Math.min(99, Math.round(Number(s.modifier)))) : 0,
      d20Mode: typeof s.d20Mode === 'string' ? s.d20Mode.slice(0, 12) : 'normal',
      table: {
        gamePreset: preset,
        hpMode: Boolean(tCfg.hpMode),
        startingHp: startingHp,
        startingScore: Number.isFinite(Number(tCfg.startingScore)) ? Math.round(Number(tCfg.startingScore)) : 0,
        round: Number.isFinite(Number(tCfg.round)) ? Math.max(1, Math.round(Number(tCfg.round))) : 1,
        timerSeconds: timerSeconds,
        timerRemaining: timerRemaining,
        timerRunning: timerSeconds > 0 && Boolean(o.timerRunning),
        timerSyncedAt: Number.isFinite(Number(o.timerSyncedAt)) ? Number(o.timerSyncedAt) : Date.now(),
      },
      players: players,
      turnIdx: turnIdx,
      activeChallenge: String(o.activeChallenge || '').trim().slice(0, 260),
      lastRoll: o.lastRoll ? sanitizeRollEntry(o.lastRoll) : (history.length ? history[0] : null),
      rollEvent: o.rollEvent ? sanitizeRollEvent(o.rollEvent) : null,
      history: history,
    };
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
      return { ok: false, error: String((err && err.message) || 'Error de conexion') };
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
        error: (json && json.error) || 'Usuario o contrasena incorrectos.',
      };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || 'Error de conexion') };
    }
  }

  async function fetchRoom(roomCode) {
    const clean = sanitizeRoomCode(roomCode);
    if (!clean) return { ok: false, error: 'Codigo de sala invalido.' };
    if (!isCloudConfigured()) return { ok: false, error: 'Nube no configurada.' };
    try {
      const url = getCloudUrl() + '?action=room_get&room=' + encodeURIComponent(clean) + '&t=' + Date.now();
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) throw new Error('Error HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      return { ok: false, error: String((err && err.message) || 'Error de conexion') };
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
      const saveStart = Date.now();
      const json = await postCloud(bodyObj);
      const saveMs = Math.max(120, Date.now() - saveStart);
      if (json && json.ok) {
        const s = readSession() || {};
        s.activeRoom = json.roomCode || clean;
        if (!isMaster && Array.isArray(json.rooms)) s.rooms = json.rooms;
        writeSession(s);
        emitChange();
        return Object.assign({}, json, { roomCode: json.roomCode || clean, cloudSynced: true, localOnly: false, saveMs: saveMs, data: data });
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
        error: String((err && err.message) || 'Error de conexion'),
        data: data,
      };
    }
  }

  async function closeRoom(roomCode, currentPayload, existingChannel) {
    const clean = sanitizeRoomCode(roomCode);
    if (!clean) return { ok: false, error: 'Codigo de sala invalido.' };
    const base = (currentPayload && typeof currentPayload === 'object') ? Object.assign({}, currentPayload) : (readLocal(clean) || { app: 'dado3d', version: 'v2.0', title: 'Dado 3D' });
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
    if (!clean) return { ok: false, error: 'Codigo de sala invalido.' };
    const base = (currentPayload && typeof currentPayload === 'object') ? Object.assign({}, currentPayload) : (readLocal(clean) || { app: 'dado3d', version: 'v2.0', title: 'Dado 3D' });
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
    buildLivePayload,
    registerOrg,
    loginOrg,
    fetchRoom,
    publishRoom,
    closeRoom,
    reopenRoom,
  };
})();
