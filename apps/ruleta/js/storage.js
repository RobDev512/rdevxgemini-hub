/**
 * =========================================================================
 * RULETA UNIVERSAL v4.0 · PERSISTENCIA, BANCO DE SONIDOS, SALAS EN VIVO, LINK #RDEV Y ESTADÍSTICAS
 * (window.RULETA_STORAGE)
 * - Conserva intactas y retrocompatibles las claves:
 *   • ruleta_universal_v3
 *   • ruleta_universal_v2 (migración automática)
 *   • ruleta_universal_presets_v3
 * - Soporte de 1 a 6 ruletas, pesos por opción (×1..×20), velocidades y link #rdev=...
 * - Exportación JSON, formato WhatsApp y Excel (.xlsx SheetJS / CSV UTF-8 BOM)
 * =========================================================================
 */
(function () {
  'use strict';

  const APP_VERSION = 'v4.0';
  const APP_CODENAME = 'Edición Estudio';
  const STORAGE_KEY = 'ruleta_universal_v3';
  const LEGACY_STORAGE_KEY = 'ruleta_universal_v2';
  const PRESETS_STORAGE_KEY = 'ruleta_universal_presets_v3';
  const CUSTOM_AUDIO_STORAGE_KEY = 'ruleta_universal_audio_v3';
  const LIVE_ROOM_STORAGE_PREFIX = 'ruleta_live_room_';
  const MAX_AUDIO_BANK_ITEMS = 16;
  const MAX_STATS_HISTORY = 500;
  const MAX_CUSTOM_AUDIO_LEN = 900000;

  function sanitizeRoomCode(raw) {
    const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4 || clean.length > 12) return '';
    return clean;
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'RUL';
    for (let i = 0; i < 4; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  function normalizeAudioBankState(raw) {
    const empty = { bank: [], assigned: { tick: null, win: null, complete: null } };
    if (!raw || typeof raw !== 'object') return empty;

    if (Array.isArray(raw.bank)) {
      const seen = new Set();
      for (let i = 0; i < raw.bank.length && empty.bank.length < MAX_AUDIO_BANK_ITEMS; i++) {
        const it = raw.bank[i];
        if (!it || typeof it !== 'object') continue;
        const dataUrl = sanitizeAudioDataUrl(it.dataUrl);
        if (!dataUrl) continue;
        const id = (typeof it.id === 'string' && it.id.trim()) ? it.id.trim() : ('snd_' + Date.now() + '_' + i);
        if (seen.has(id)) continue;
        seen.add(id);
        empty.bank.push({
          id,
          name: String(it.name || 'Audio personalizado').trim().slice(0, 48) || 'Audio personalizado',
          dataUrl,
          createdAt: Number(it.createdAt) || Date.now(),
        });
      }
      const asg = (raw.assigned && typeof raw.assigned === 'object') ? raw.assigned : {};
      ['tick', 'win', 'complete'].forEach((slot) => {
        const sid = typeof asg[slot] === 'string' ? asg[slot] : null;
        empty.assigned[slot] = (sid && seen.has(sid)) ? sid : null;
      });
      return empty;
    }

    // Automatic backward-compatible migration from v3.5 { tick, win, complete }
    ['tick', 'win', 'complete'].forEach((slot, idx) => {
      const entry = raw[slot];
      if (entry && typeof entry === 'object') {
        const dataUrl = sanitizeAudioDataUrl(entry.dataUrl);
        if (dataUrl && empty.bank.length < MAX_AUDIO_BANK_ITEMS) {
          const id = 'snd_mig_' + slot + '_' + idx;
          empty.bank.push({
            id,
            name: String(entry.name || 'Audio personalizado').trim().slice(0, 48) || 'Audio personalizado',
            dataUrl,
            createdAt: Date.now(),
          });
          empty.assigned[slot] = id;
        }
      }
    });
    return empty;
  }

  function resolveAssignedAudioMap(audioState) {
    const norm = normalizeAudioBankState(audioState);
    const byId = new Map();
    norm.bank.forEach((b) => byId.set(b.id, b));
    const map = { tick: null, win: null, complete: null };
    ['tick', 'win', 'complete'].forEach((slot) => {
      const id = norm.assigned[slot];
      map[slot] = (id && byId.has(id)) ? { name: byId.get(id).name, dataUrl: byId.get(id).dataUrl } : null;
    });
    return map;
  }

  function sanitizeLiveNotice(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const kind = String(raw.kind || '').trim();
    if (!['winner', 'complete', 'eliminated', 'info'].includes(kind)) return null;
    const cleanPicks = Array.isArray(raw.picks)
      ? raw.picks.slice(0, MAX_WHEELS)
          .filter((p) => p && typeof p.val === 'string' && p.val.trim())
          .map((p, idx) => ({
            wheelIdx: typeof p.wheelIdx === 'number' ? p.wheelIdx : idx,
            wheelName: String(p.wheelName || `Ruleta ${(typeof p.wheelIdx === 'number' ? p.wheelIdx : idx) + 1}`).slice(0, 24),
            val: String(p.val || '').slice(0, 60),
            color: String(p.color || '#6366f1').slice(0, 24),
          }))
      : [];
    return {
      id: String(raw.id || '').slice(0, 64),
      kind,
      title: String(raw.title || '').slice(0, 90),
      subtitle: String(raw.subtitle || '').slice(0, 160),
      picks: cleanPicks,
      autoAssigned: Boolean(raw.autoAssigned),
      combineAllWheels: Boolean(raw.combineAllWheels),
      nextAutoTitle: String(raw.nextAutoTitle || '').slice(0, 80),
      nextAutoChain: String(raw.nextAutoChain || '').slice(0, 140),
      showAt: Number(raw.showAt) || 0,
      createdAt: Number(raw.createdAt) || Date.now(),
    };
  }

  function buildLiveRoomPayload(state, roomCode, spinEvent) {
    const code = sanitizeRoomCode(roomCode);
    const n = Math.max(1, Math.min(MAX_WHEELS, Number(state.wheelCount) || 1));
    const activeWheels = (state.wheels || []).slice(0, n).map((w, idx) => ({
      name: (w && typeof w.name === 'string' && w.name.trim()) ? w.name.trim().slice(0, 24) : `Ruleta ${idx + 1}`,
      autoRemove: Boolean(w && w.autoRemove),
      items: ((w && w.items) || []).map((it) => ({
        text: String((it && it.text) || '').slice(0, 44),
        weight: clampWeight(it && it.weight),
      })),
      removed: ((w && w.removed) || []).map((it) => ({
        text: String((it && it.text) || '').slice(0, 44),
        weight: clampWeight(it && it.weight),
      })),
    }));
    const cleanResults = ((state.results || []).slice(0, 60)).map((r) => {
      const entry = {
        id: r.id,
        autoAssigned: Boolean(r.autoAssigned),
        time: r.time || '',
        picks: (r.picks || []).map((p) => ({
          wheelIdx: Number(p.wheelIdx) || 0,
          wheelName: String(p.wheelName || ''),
          val: String(p.val || ''),
          color: String(p.color || '#6366f1'),
        })),
      };
      if (typeof r.groupIdx === 'number') entry.groupIdx = r.groupIdx;
      if (typeof r.groupLabel === 'string' && r.groupLabel) entry.groupLabel = r.groupLabel.slice(0, 24);
      return entry;
    });
    return {
      type: 'ruleta_live_v4',
      version: APP_VERSION,
      roomCode: code,
      title: String(state.appTitle || 'Ruleta Universal').slice(0, 48),
      updatedAt: Date.now(),
      wheelCount: n,
      combineAllWheels: Boolean(state.combineAllWheels),
      spinSpeed: VALID_SPEEDS.includes(state.spinSpeed) ? state.spinSpeed : 'normal',
      visualTheme: VALID_VISUAL_THEMES.includes(state.visualTheme) ? state.visualTheme : 'studio',
      wheelMaterial: VALID_WHEEL_MATERIALS.includes(state.wheelMaterial) ? state.wheelMaterial : 'classic',
      fastElimination: Boolean(state.fastElimination),
      customPalette: normalizeCustomPalette(state.customPalette),
      gameFinished: Boolean(state.gameFinished),
      wheels: activeWheels,
      results: cleanResults,
      angles: (state.angles || []).slice(0, n),
      highlights: (state.highlights || []).slice(0, n),
      spinEvent: spinEvent || null,
      notice: sanitizeLiveNotice(state.liveRoom && state.liveRoom.notice),
    };
  }

  function saveLocalLiveRoom(roomCode, payload) {
    const code = sanitizeRoomCode(roomCode);
    if (!code || !payload) return false;
    try {
      localStorage.setItem(LIVE_ROOM_STORAGE_PREFIX + code, JSON.stringify(payload));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadLocalLiveRoom(roomCode) {
    const code = sanitizeRoomCode(roomCode);
    if (!code) return null;
    try {
      const raw = localStorage.getItem(LIVE_ROOM_STORAGE_PREFIX + code);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && parsed.type === 'ruleta_live_v4') ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function sanitizeAudioDataUrl(raw) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim();
    if (!s || s.length > MAX_CUSTOM_AUDIO_LEN) return '';
    if (/^data:audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4|aac|m4a|flac);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
    return '';
  }

  function normalizeStatsHistory(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length && out.length < MAX_STATS_HISTORY; i++) {
      const e = arr[i];
      if (!e || typeof e !== 'object') continue;
      const text = String(e.text || '').trim().slice(0, 44);
      if (!text) continue;
      out.push({
        wheelIdx: Math.max(0, Math.min(MAX_WHEELS - 1, Math.round(Number(e.wheelIdx) || 0))),
        text,
        weight: clampWeight(e.weight),
        totalWeight: Math.max(1, Math.round(Number(e.totalWeight) || 1)),
        ts: Number(e.ts) || Date.now(),
      });
    }
    return out;
  }

  function loadCustomAudio() {
    try {
      const raw = localStorage.getItem(CUSTOM_AUDIO_STORAGE_KEY);
      if (!raw) return normalizeAudioBankState(null);
      return normalizeAudioBankState(JSON.parse(raw));
    } catch (_) {
      return normalizeAudioBankState(null);
    }
  }

  function saveCustomAudio(audioState) {
    const clean = normalizeAudioBankState(audioState);
    try {
      localStorage.setItem(CUSTOM_AUDIO_STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch (_) {
      return false;
    }
  }
  const MAX_WHEELS = 8;
  const MAX_WEIGHT = 20;
  const VALID_SPEEDS = ['fast', 'normal', 'suspense'];
  const VALID_VISUAL_THEMES = ['studio', 'neon', 'casino', 'minimal', 'pastel'];
  const VALID_WHEEL_MATERIALS = ['classic', 'wood', 'glass', 'metal', 'matte'];
  const MAX_ITEM_IMAGE_LEN = 85000;

  function sanitizeItemImage(raw) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim();
    if (!s || s.length > MAX_ITEM_IMAGE_LEN) return '';
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
    return '';
  }
  const DEFAULT_CUSTOM_PALETTE_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'];
  const MAX_CUSTOM_COLORS = 12;
  const MIN_CUSTOM_COLORS = 2;
  const MAX_SAVED_PALETTES = 12;
  const SHARE_HASH_PREFIX = '#rdev=';

  function sanitizeHexColor(raw, fallback = '#6366f1') {
    const s = String(raw == null ? '' : raw).trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^[0-9a-fA-F]{6}$/.test(s)) return '#' + s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    }
    return fallback;
  }

  function normalizeCustomPalette(raw) {
    const enabled = Boolean(raw && raw.enabled);
    const list = raw && Array.isArray(raw.colors) ? raw.colors : [];
    const cleaned = list
      .map((c) => sanitizeHexColor(c, ''))
      .filter((c) => /^#[0-9a-f]{6}$/.test(c))
      .slice(0, MAX_CUSTOM_COLORS);
    return {
      enabled,
      colors: cleaned.length >= MIN_CUSTOM_COLORS ? cleaned : DEFAULT_CUSTOM_PALETTE_COLORS.slice(),
    };
  }

  function normalizeSavedPalettes(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    const seen = new Set();
    for (let i = 0; i < arr.length && out.length < MAX_SAVED_PALETTES; i++) {
      const p = arr[i];
      if (!p || typeof p !== 'object') continue;
      const name = String(p.name || '').trim().slice(0, 28);
      if (!name) continue;
      const colors = Array.isArray(p.colors)
        ? p.colors.map((c) => sanitizeHexColor(c, '')).filter((c) => /^#[0-9a-f]{6}$/.test(c)).slice(0, MAX_CUSTOM_COLORS)
        : [];
      if (colors.length < MIN_CUSTOM_COLORS) continue;
      const id = (typeof p.id === 'string' && p.id.trim()) ? p.id.trim() : ('pal_' + Date.now() + '_' + i);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name, colors });
    }
    return out;
  }

  function clampWeight(w) {
    const n = Math.round(Number(w));
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(MAX_WEIGHT, n);
  }

  /**
   * Normaliza un ítem desde string ("Pizza" o "Pizza *3"), tupla ["Pizza", 3] u objeto { text, weight }.
   */
  function normalizeItem(raw, parseShorthand = false) {
    if (raw == null) return null;
    if (Array.isArray(raw)) {
      const txt = String(raw[0] == null ? '' : raw[0]).trim().slice(0, 44);
      if (!txt) return null;
      return { text: txt, weight: clampWeight(raw[1]) };
    }
    if (typeof raw === 'object') {
      const txt = String(raw.text == null ? '' : raw.text).trim().slice(0, 44);
      if (!txt) return null;
      const img = sanitizeItemImage(raw.image);
      const out = { text: txt, weight: clampWeight(raw.weight) };
      if (img) out.image = img;
      return out;
    }
    let str = String(raw).trim();
    if (!str) return null;
    let weight = 1;
    if (parseShorthand) {
      const m = str.match(/^(.*?)\s*(?:\*|[xX×])\s*(\d{1,2})$/);
      if (m && m[1].trim()) {
        str = m[1].trim();
        weight = clampWeight(parseInt(m[2], 10));
      }
    }
    return { text: str.slice(0, 44), weight };
  }

  function normalizeItemList(arr, parseShorthand = false) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const norm = normalizeItem(arr[i], parseShorthand);
      if (norm) out.push(norm);
    }
    return out;
  }

  function createDefaultWheel(index) {
    return {
      name: `Ruleta ${index + 1}`,
      items: [],
      removed: [],
      autoRemove: true,
    };
  }

  function normalizeWheelObj(raw, index) {
    const def = createDefaultWheel(index);
    if (!raw || typeof raw !== 'object') return def;
    return {
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 24) : def.name,
      items: normalizeItemList(raw.items, false),
      removed: normalizeItemList(raw.removed, false),
      autoRemove: typeof raw.autoRemove === 'boolean' ? raw.autoRemove : true,
    };
  }

  /**
   * Normaliza resultados antiguos ({ r1Val, r2Val }) o nuevos ({ picks: [...] }).
   */
  function normalizeResultEntry(entry, wheels) {
    if (!entry || typeof entry !== 'object') return null;
    if (Array.isArray(entry.picks) && entry.picks.length > 0) {
      const out = {
        id: entry.id || Date.now() + Math.floor(Math.random() * 1000),
        picks: entry.picks
          .filter((p) => p && typeof p.val === 'string' && p.val.trim())
          .map((p, idx) => {
            const img = sanitizeItemImage(p.image);
            const res = {
              wheelIdx: typeof p.wheelIdx === 'number' ? p.wheelIdx : idx,
              wheelName: p.wheelName || (wheels[p.wheelIdx] && wheels[p.wheelIdx].name) || `Ruleta ${(p.wheelIdx || idx) + 1}`,
              val: p.val,
              color: p.color || '#6366f1',
            };
            if (img) res.image = img;
            return res;
          }),
        autoAssigned: Boolean(entry.autoAssigned),
        time: entry.time || '',
      };
      if (typeof entry.groupIdx === 'number') out.groupIdx = entry.groupIdx;
      if (typeof entry.groupLabel === 'string' && entry.groupLabel) out.groupLabel = entry.groupLabel.slice(0, 24);
      return out;
    }
    // Migración transparente de entradas v3.1 / v2
    const picks = [];
    if (entry.r1Val) {
      picks.push({
        wheelIdx: 0,
        wheelName: (wheels[0] && wheels[0].name) || 'Ruleta 1',
        val: entry.r1Val,
        color: entry.r1Color || '#6366f1',
      });
    }
    if (entry.r2Val) {
      picks.push({
        wheelIdx: 1,
        wheelName: (wheels[1] && wheels[1].name) || 'Ruleta 2',
        val: entry.r2Val,
        color: entry.r2Color || '#06b6d4',
      });
    }
    if (picks.length === 0) return null;
    return {
      id: entry.id || Date.now() + Math.floor(Math.random() * 1000),
      picks,
      autoAssigned: Boolean(entry.autoAssigned),
      time: entry.time || '',
    };
  }

  function extractWheelsFromSaved(saved) {
    const wheels = Array.from({ length: MAX_WHEELS }, (_, i) => createDefaultWheel(i));
    if (Array.isArray(saved.wheels) && saved.wheels.length > 0) {
      for (let i = 0; i < Math.min(MAX_WHEELS, saved.wheels.length); i++) {
        wheels[i] = normalizeWheelObj(saved.wheels[i], i);
      }
    } else {
      if (saved.r1) wheels[0] = normalizeWheelObj(saved.r1, 0);
      if (saved.r2) wheels[1] = normalizeWheelObj(saved.r2, 1);
    }
    return wheels;
  }

  function loadStateInto(state, validSoundThemes) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);

        if (typeof saved.appTitle === 'string' && saved.appTitle.trim()) {
          state.appTitle = saved.appTitle.trim().slice(0, 48);
        }

        const rawCount = typeof saved.wheelCount === 'number' ? saved.wheelCount : saved.mode;
        if (typeof rawCount === 'number' && rawCount >= 1 && rawCount <= MAX_WHEELS) {
          state.wheelCount = Math.round(rawCount);
        }

        if (typeof saved.gameFinished === 'boolean') state.gameFinished = saved.gameFinished;
        if (typeof saved.combineAllWheels === 'boolean') state.combineAllWheels = saved.combineAllWheels;
        if (VALID_SPEEDS.includes(saved.spinSpeed)) state.spinSpeed = saved.spinSpeed;

        state.wheels = extractWheelsFromSaved(saved);

        if (Array.isArray(saved.results)) {
          state.results = saved.results
            .map((r) => normalizeResultEntry(r, state.wheels))
            .filter(Boolean);
        }

        if (typeof saved.groupByIdx === 'number' && saved.groupByIdx >= 0 && saved.groupByIdx < MAX_WHEELS) {
          state.groupByIdx = saved.groupByIdx;
        } else if (saved.groupBy === 'r2') {
          state.groupByIdx = 1;
        } else {
          state.groupByIdx = 0;
        }

        if (typeof saved.soundEnabled === 'boolean') state.soundEnabled = saved.soundEnabled;
        if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) state.volume = saved.volume;
        if (Array.isArray(validSoundThemes) && validSoundThemes.includes(saved.soundTheme)) {
          state.soundTheme = saved.soundTheme;
        }
        if (VALID_VISUAL_THEMES.includes(saved.visualTheme)) {
          state.visualTheme = saved.visualTheme;
        }
        if (VALID_WHEEL_MATERIALS.includes(saved.wheelMaterial)) {
          state.wheelMaterial = saved.wheelMaterial;
        }
        state.fastElimination = Boolean(saved.fastElimination);
        state.customPalette = normalizeCustomPalette(saved.customPalette);
        state.savedPalettes = normalizeSavedPalettes(saved.savedPalettes);
        state.statsHistory = normalizeStatsHistory(saved.statsHistory);
      }

      const rawPresets = localStorage.getItem(PRESETS_STORAGE_KEY);
      if (rawPresets) {
        const parsedPresets = JSON.parse(rawPresets);
        if (Array.isArray(parsedPresets)) {
          state.presets = parsedPresets.filter((p) => p && typeof p.id === 'string' && typeof p.presetName === 'string');
        }
      }
    } catch (err) {
      console.warn('Error leyendo localStorage:', err);
    }
  }

  function toLegacyWheelMirror(w, index) {
    if (!w) return { name: `Ruleta ${index + 1}`, items: [], removed: [], autoRemove: true };
    return {
      name: w.name || `Ruleta ${index + 1}`,
      items: (w.items || []).map((it) => it.text),
      removed: (w.removed || []).map((it) => it.text),
      autoRemove: Boolean(w.autoRemove),
    };
  }

  function saveState(state) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          appTitle: state.appTitle,
          wheelCount: state.wheelCount,
          combineAllWheels: Boolean(state.combineAllWheels),
          mode: state.wheelCount <= 2 ? state.wheelCount : 2, // espejo retrocompatible
          spinSpeed: state.spinSpeed,
          gameFinished: state.gameFinished,
          wheels: state.wheels,
          r1: toLegacyWheelMirror(state.wheels[0], 0),
          r2: toLegacyWheelMirror(state.wheels[1], 1),
          results: state.results,
          groupByIdx: state.groupByIdx,
          soundEnabled: state.soundEnabled,
          volume: state.volume,
          soundTheme: state.soundTheme,
          visualTheme: VALID_VISUAL_THEMES.includes(state.visualTheme) ? state.visualTheme : 'studio',
          wheelMaterial: VALID_WHEEL_MATERIALS.includes(state.wheelMaterial) ? state.wheelMaterial : 'classic',
          fastElimination: Boolean(state.fastElimination),
          customPalette: normalizeCustomPalette(state.customPalette),
          savedPalettes: normalizeSavedPalettes(state.savedPalettes),
          statsHistory: normalizeStatsHistory(state.statsHistory),
        })
      );
    } catch (_) { /* Silenciar si cuota excedida */ }
  }

  function savePresets(presets) {
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
    } catch (_) { /* Silenciar si cuota excedida */ }
  }

  function buildConfigSnapshot(state, presetName) {
    const activeWheels = state.wheels.slice(0, state.wheelCount).map((w, idx) => ({
      name: (w.name || '').trim() || `Ruleta ${idx + 1}`,
      items: [...w.items, ...w.removed].map((it) => {
        const obj = { text: it.text, weight: clampWeight(it.weight) };
        const img = sanitizeItemImage(it.image);
        if (img) obj.image = img;
        return obj;
      }),
      autoRemove: Boolean(w.autoRemove),
    }));

    return {
      id: 'preset_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      presetName: String(presetName || '').trim().slice(0, 40),
      version: APP_VERSION,
      savedAt: new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }),
      appTitle: state.appTitle,
      wheelCount: state.wheelCount,
      combineAllWheels: Boolean(state.combineAllWheels),
      mode: state.wheelCount,
      spinSpeed: state.spinSpeed,
      wheels: activeWheels,
      r1: toLegacyWheelMirror({ ...activeWheels[0], removed: [] }, 0),
      r2: activeWheels[1] ? toLegacyWheelMirror({ ...activeWheels[1], removed: [] }, 1) : createDefaultWheel(1),
      soundTheme: state.soundTheme,
      visualTheme: VALID_VISUAL_THEMES.includes(state.visualTheme) ? state.visualTheme : 'studio',
      wheelMaterial: VALID_WHEEL_MATERIALS.includes(state.wheelMaterial) ? state.wheelMaterial : 'classic',
      fastElimination: Boolean(state.fastElimination),
      customPalette: normalizeCustomPalette(state.customPalette),
    };
  }

  function normalizeConfigSnapshot(cfg) {
    if (!cfg || typeof cfg !== 'object') return null;
    if (!Array.isArray(cfg.wheels) && !cfg.r1 && !cfg.r2) return null;

    const rawCount = typeof cfg.wheelCount === 'number'
      ? cfg.wheelCount
      : Array.isArray(cfg.wheels) && cfg.wheels.length > 0
      ? cfg.wheels.length
      : cfg.mode === 2
      ? 2
      : 1;
    const wheelCount = Math.max(1, Math.min(MAX_WHEELS, Math.round(rawCount)));
    const wheels = extractWheelsFromSaved(cfg);
    // Unir eliminadas si vinieran en algún respaldo
    wheels.forEach((w) => {
      if (w.removed.length > 0) {
        w.items.push(...w.removed);
        w.removed = [];
      }
    });

    return {
      appTitle: typeof cfg.appTitle === 'string' && cfg.appTitle.trim() ? cfg.appTitle.trim().slice(0, 48) : 'Ruleta Universal',
      wheelCount,
      combineAllWheels: typeof cfg.combineAllWheels === 'boolean' ? cfg.combineAllWheels : null,
      spinSpeed: VALID_SPEEDS.includes(cfg.spinSpeed) ? cfg.spinSpeed : null,
      soundTheme: cfg.soundTheme || null,
      visualTheme: VALID_VISUAL_THEMES.includes(cfg.visualTheme) ? cfg.visualTheme : null,
      wheelMaterial: VALID_WHEEL_MATERIALS.includes(cfg.wheelMaterial) ? cfg.wheelMaterial : null,
      fastElimination: typeof cfg.fastElimination === 'boolean' ? cfg.fastElimination : null,
      customPalette: cfg.customPalette && typeof cfg.customPalette === 'object' ? normalizeCustomPalette(cfg.customPalette) : null,
      wheels,
    };
  }

  // =========================================================================
  // COMPARTIR RULETA POR ENLACE DIRECTO (#rdev=...)
  // =========================================================================

  function encodeBase64UrlUtf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeBase64UrlUtf8(b64url) {
    let b64 = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function buildShareUrl(state) {
    const compact = {
      t: state.appTitle,
      n: state.wheelCount,
      s: state.spinSpeed,
      th: state.soundTheme,
      w: state.wheels.slice(0, state.wheelCount).map((w, idx) => ({
        nm: (w.name || '').trim() || `Ruleta ${idx + 1}`,
        ar: w.autoRemove ? 1 : 0,
        i: [...w.items, ...w.removed].map((it) => (it.weight > 1 ? [it.text, it.weight] : it.text)),
      })),
    };
    if (VALID_VISUAL_THEMES.includes(state.visualTheme) && state.visualTheme !== 'studio') {
      compact.vt = state.visualTheme;
    }
    if (VALID_WHEEL_MATERIALS.includes(state.wheelMaterial) && state.wheelMaterial !== 'classic') {
      compact.wm = state.wheelMaterial;
    }
    if (state.fastElimination) {
      compact.fe = 1;
    }
    if (state.combineAllWheels) {
      compact.ca = 1;
    }
    if (state.customPalette && state.customPalette.enabled && Array.isArray(state.customPalette.colors) && state.customPalette.colors.length >= MIN_CUSTOM_COLORS) {
      compact.cp = state.customPalette.colors.slice(0, MAX_CUSTOM_COLORS).map((c) => sanitizeHexColor(c).replace('#', ''));
    }
    const encoded = encodeBase64UrlUtf8(JSON.stringify(compact));
    const base = window.location.href.split('#')[0];
    return `${base}${SHARE_HASH_PREFIX}${encoded}`;
  }

  function readShareHash() {
    try {
      const hash = window.location.hash || '';
      if (!hash.startsWith(SHARE_HASH_PREFIX)) return null;
      const token = hash.slice(SHARE_HASH_PREFIX.length).trim();
      if (!token) return null;
      const decoded = JSON.parse(decodeBase64UrlUtf8(token));
      if (!decoded || !Array.isArray(decoded.w) || decoded.w.length === 0) return null;

      const wheels = Array.from({ length: MAX_WHEELS }, (_, i) => createDefaultWheel(i));
      const count = Math.max(1, Math.min(MAX_WHEELS, Number(decoded.n) || decoded.w.length));
      for (let i = 0; i < Math.min(MAX_WHEELS, decoded.w.length); i++) {
        const src = decoded.w[i] || {};
        wheels[i] = {
          name: typeof src.nm === 'string' && src.nm.trim() ? src.nm.trim().slice(0, 24) : `Ruleta ${i + 1}`,
          items: normalizeItemList(src.i, false),
          removed: [],
          autoRemove: src.ar !== 0,
        };
      }

      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }

      return {
        appTitle: typeof decoded.t === 'string' && decoded.t.trim() ? decoded.t.trim().slice(0, 48) : 'Ruleta Universal',
        wheelCount: count,
        spinSpeed: VALID_SPEEDS.includes(decoded.s) ? decoded.s : null,
        soundTheme: decoded.th || null,
        visualTheme: VALID_VISUAL_THEMES.includes(decoded.vt) ? decoded.vt : null,
        wheelMaterial: VALID_WHEEL_MATERIALS.includes(decoded.wm) ? decoded.wm : null,
        fastElimination: decoded.fe === 1 ? true : null,
        combineAllWheels: decoded.ca === 1 ? true : false,
        customPalette: Array.isArray(decoded.cp) && decoded.cp.length >= MIN_CUSTOM_COLORS
          ? normalizeCustomPalette({ enabled: true, colors: decoded.cp })
          : null,
        wheels,
      };
    } catch (err) {
      console.warn('No se pudo decodificar el enlace compartido:', err);
      return null;
    }
  }

  // =========================================================================
  // ARCHIVOS JSON, WHATSAPP Y EXCEL (.XLSX / .CSV)
  // =========================================================================

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function sanitizeFilename(name) {
    return (
      String(name || 'ruleta_universal')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'ruleta_universal'
    );
  }

  function exportConfigJSON(state) {
    const snapshot = buildConfigSnapshot(state, state.appTitle || 'Ruleta Universal');
    const payload = {
      app: 'Ruleta Universal',
      version: APP_VERSION,
      codename: APP_CODENAME,
      exportedAt: new Date().toISOString(),
      config: snapshot,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const filename = `${sanitizeFilename(state.appTitle)}_${APP_VERSION}.json`;
    triggerBlobDownload(blob, filename);
    return filename;
  }

  function parseImportedConfig(rawText) {
    const parsed = JSON.parse(String(rawText || ''));
    const cfg = parsed && parsed.config ? parsed.config : parsed;
    return normalizeConfigSnapshot(cfg);
  }

  /**
   * Agrupa resultados multi-ruleta usando la ruleta `groupByIdx` como clave.
   */
  function buildGroupedResults(results, groupByIdx = 0) {
    const map = new Map();
    const ordered = [...results].reverse();
    ordered.forEach((entry) => {
      if (!Array.isArray(entry.picks) || entry.picks.length < 2) return;
      const keyPick = entry.picks.find((p) => p.wheelIdx === groupByIdx);
      if (!keyPick) return;
      const otherPicks = entry.picks.filter((p) => p.wheelIdx !== groupByIdx);
      if (otherPicks.length === 0) return;

      const key = keyPick.val;
      const combinedVal = otherPicks.map((p) => p.val).join(' · ');
      if (!map.has(key)) {
        map.set(key, { key, color: keyPick.color, values: [] });
      }
      map.get(key).values.push({ val: combinedVal, auto: Boolean(entry.autoAssigned) });
    });
    return Array.from(map.values());
  }

  function buildPairedResultsByWheel(results, wheelCount) {
    const labels = ['A', 'B', 'C', 'D'];
    const map = new Map();
    const ordered = [...(results || [])].reverse();
    ordered.forEach((entry) => {
      if (!entry || !Array.isArray(entry.picks) || entry.picks.length === 0) return;
      const firstPick = entry.picks[0];
      const gIdx = typeof entry.groupIdx === 'number'
        ? entry.groupIdx
        : Math.floor((Number(firstPick.wheelIdx) || 0) / 2);
      const label = (typeof entry.groupLabel === 'string' && entry.groupLabel)
        ? entry.groupLabel
        : `Rueda ${labels[gIdx] || (gIdx + 1)}`;
      if (!map.has(gIdx)) {
        map.set(gIdx, {
          groupIdx: gIdx,
          groupLabel: label,
          color: firstPick.color || '#6366f1',
          entries: [],
        });
      }
      map.get(gIdx).entries.push(entry);
    });
    return Array.from(map.values()).sort((a, b) => a.groupIdx - b.groupIdx);
  }

  function formatWhatsAppText(state) {
    const lines = [`🎡 *${state.appTitle}*`, '📋 *Resultados del sorteo*', ''];

    if (!state.combineAllWheels && state.wheelCount >= 3) {
      const byWheel = buildPairedResultsByWheel(state.results, state.wheelCount);
      if (byWheel.length > 0) {
        byWheel.forEach((grp, gPos) => {
          if (gPos > 0) lines.push('');
          lines.push(`*${grp.groupLabel}*`);
          grp.entries.forEach((entry) => {
            const sfx = entry.autoAssigned ? ' _(auto)_' : '';
            if (entry.picks.length >= 2) {
              const first = entry.picks[0].val;
              const rest = entry.picks.slice(1).map((p) => p.val).join(' → ');
              lines.push(`• *${first}* → ${rest}${sfx}`);
            } else {
              lines.push(`• *${entry.picks[0].val}*${sfx}`);
            }
          });
        });
        return lines.join('\n').trim();
      }
    }

    if (state.wheelCount >= 2) {
      const grouped = buildGroupedResults(state.results, state.groupByIdx);
      if (grouped.length > 0) {
        grouped.forEach((g) => {
          if (g.values.length === 1) {
            const sfx = g.values[0].auto ? ' _(auto)_' : '';
            lines.push(`• *${g.key}* → ${g.values[0].val}${sfx}`);
          } else {
            lines.push(`• *${g.key}* (${g.values.length}):`);
            g.values.forEach((v) => {
              const sfx = v.auto ? ' _(auto)_' : '';
              lines.push(`   - ${v.val}${sfx}`);
            });
          }
        });
        return lines.join('\n').trim();
      }
    }

    [...state.results].reverse().forEach((r, i) => {
      const sfx = r.autoAssigned ? ' _(auto)_' : '';
      const chain = (r.picks || []).map((p) => p.val).join(' → ');
      lines.push(`${i + 1}. ${chain}${sfx}`);
    });

    return lines.join('\n').trim();
  }

  function copyFallbackExecCommand(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      console.warn('Error al copiar:', err);
      return false;
    }
  }

  async function copyTextReliable(text) {
    if (navigator.clipboard && window.isSecureContext && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    return copyFallbackExecCommand(text);
  }

  function exportResultsExcel(state, wheelNames) {
    if (!Array.isArray(state.results) || state.results.length === 0) {
      return { ok: false, reason: 'empty' };
    }

    const ordered = [...state.results].reverse();
    const count = state.wheelCount;
    const names = Array.from({ length: count }, (_, i) => wheelNames[i] || `Ruleta ${i + 1}`);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const baseFile = `${sanitizeFilename(state.appTitle)}_resultados_${dateStamp}`;

    const independentPairs = !state.combineAllWheels && count >= 3;
    let header;
    let rows;
    let groupedRows = [];
    let sheet2Header = [];
    let sheet2Name = 'Agrupado';

    if (independentPairs) {
      header = ['#', 'Rueda', 'Anillo Exterior', 'Anillo Interior', 'Tipo', 'Hora'];
      const labels = ['A', 'B', 'C', 'D'];
      rows = ordered.map((r, i) => {
        const tipo = r.autoAssigned ? 'Automática (descarte)' : 'Giro';
        const firstPick = (r.picks && r.picks[0]) || { wheelIdx: 0, val: '' };
        const gIdx = typeof r.groupIdx === 'number' ? r.groupIdx : Math.floor((Number(firstPick.wheelIdx) || 0) / 2);
        const label = r.groupLabel || `Rueda ${labels[gIdx] || (gIdx + 1)}`;
        const secondPick = (r.picks && r.picks[1]) || { val: '' };
        return [i + 1, label, firstPick.val || '', secondPick.val || '', tipo, r.time || ''];
      });
      const byWheel = buildPairedResultsByWheel(state.results, count);
      sheet2Name = 'Por Rueda';
      sheet2Header = ['Rueda', 'Cantidad', 'Asignaciones'];
      groupedRows = byWheel.map((grp) => [
        grp.groupLabel,
        grp.entries.length,
        grp.entries.map((e) => e.picks.map((p) => p.val).join(' → ') + (e.autoAssigned ? ' (auto)' : '')).join(', '),
      ]);
    } else {
      header = ['#', ...names, 'Tipo', 'Hora'];
      rows = ordered.map((r, i) => {
        const tipo = r.autoAssigned ? 'Automática (descarte)' : 'Giro';
        const cols = Array.from({ length: count }, (_, wIdx) => {
          const found = (r.picks || []).find((p) => p.wheelIdx === wIdx);
          return found ? found.val : '';
        });
        return [i + 1, ...cols, tipo, r.time || ''];
      });
      const grouped = count >= 2 ? buildGroupedResults(state.results, state.groupByIdx) : [];
      const groupKeyName = names[state.groupByIdx] || names[0];
      const otherNames = names.filter((_, idx) => idx !== state.groupByIdx).join(' · ') || 'Asignaciones';
      sheet2Header = [groupKeyName, 'Cantidad', otherNames];
      groupedRows = grouped.map((g) => [
        g.key,
        g.values.length,
        g.values.map((v) => v.val + (v.auto ? ' (auto)' : '')).join(', '),
      ]);
    }

    if (window.XLSX && window.XLSX.utils) {
      try {
        const XLSX = window.XLSX;
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([
          [state.appTitle],
          [`Exportado: ${new Date().toLocaleString('es-MX')}`],
          [],
          header,
          ...rows,
        ]);
        ws['!cols'] = independentPairs
          ? [{ wch: 5 }, { wch: 14 }, { wch: 26 }, { wch: 26 }, { wch: 22 }, { wch: 10 }]
          : [{ wch: 5 }, ...names.map(() => ({ wch: 26 })), { wch: 22 }, { wch: 10 }];
        XLSX.utils.book_append_sheet(wb, ws, 'Resultados');

        if (groupedRows.length > 0) {
          const ws2 = XLSX.utils.aoa_to_sheet([sheet2Header, ...groupedRows]);
          ws2['!cols'] = [{ wch: 28 }, { wch: 10 }, { wch: 54 }];
          XLSX.utils.book_append_sheet(wb, ws2, sheet2Name);
        }

        const filename = `${baseFile}.xlsx`;
        XLSX.writeFile(wb, filename);
        return { ok: true, format: 'xlsx', filename };
      } catch (err) {
        console.warn('Error con SheetJS, usando respaldo CSV:', err);
      }
    }

    const csvCell = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvLines = [header, ...rows].map((r) => r.map(csvCell).join(','));
    if (groupedRows.length > 0) {
      csvLines.push('', sheet2Header.map(csvCell).join(','));
      groupedRows.forEach((r) => csvLines.push(r.map(csvCell).join(',')));
    }
    const filename = `${baseFile}.csv`;
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    return { ok: true, format: 'csv', filename };
  }

  window.RULETA_STORAGE = {
    APP_VERSION,
    APP_CODENAME,
    STORAGE_KEY,
    LEGACY_STORAGE_KEY,
    PRESETS_STORAGE_KEY,
    CUSTOM_AUDIO_STORAGE_KEY,
    MAX_AUDIO_BANK_ITEMS,
    MAX_STATS_HISTORY,
    MAX_CUSTOM_AUDIO_LEN,
    sanitizeAudioDataUrl,
    normalizeAudioBankState,
    resolveAssignedAudioMap,
    sanitizeRoomCode,
    generateRoomCode,
    sanitizeLiveNotice,
    buildLiveRoomPayload,
    saveLocalLiveRoom,
    loadLocalLiveRoom,
    normalizeStatsHistory,
    loadCustomAudio,
    saveCustomAudio,
    MAX_WHEELS,
    MAX_WEIGHT,
    VALID_SPEEDS,
    VALID_VISUAL_THEMES,
    VALID_WHEEL_MATERIALS,
    sanitizeItemImage,
    DEFAULT_CUSTOM_PALETTE_COLORS,
    MAX_CUSTOM_COLORS,
    MIN_CUSTOM_COLORS,
    MAX_SAVED_PALETTES,
    sanitizeHexColor,
    normalizeCustomPalette,
    normalizeSavedPalettes,
    clampWeight,
    normalizeItem,
    normalizeItemList,
    createDefaultWheel,
    normalizeConfigSnapshot,
    loadStateInto,
    saveState,
    savePresets,
    buildConfigSnapshot,
    parseImportedConfig,
    exportConfigJSON,
    buildShareUrl,
    readShareHash,
    buildGroupedResults,
    buildPairedResultsByWheel,
    formatWhatsAppText,
    copyTextReliable,
    exportResultsExcel,
    sanitizeFilename,
    triggerBlobDownload,
  };
})();
