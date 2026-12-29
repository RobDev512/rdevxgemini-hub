/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v1.3 · ENLACES #rdev, JSON Y RETOS
 * - Compresión RLE sin pérdida para tableros 0..4 (A..E)
 * - Serialización compacta Base64url UTF-8 seguro para hash #rdev=...
 * - Exportación e importación JSON legible con validación estricta
 * - Galería determinista de 8 retos (cuadrada, hexagonal, pesos, checkpoints)
 * =========================================================================
 */
window.PATH_SHARE = (function () {
  'use strict';

  const CELL_TO_CHAR = ['A', 'B', 'C', 'D', 'E'];
  const CHAR_TO_CELL = { A: 0, B: 1, C: 2, D: 3, E: 4 };
  const MIN_ROWS = 5;
  const MAX_ROWS = 120;
  const MIN_COLS = 5;
  const MAX_COLS = 160;
  const MAX_TITLE_LEN = 60;
  const DEFAULT_ALGO_IDS = ['astar', 'bi_astar', 'dijkstra', 'bfs', 'bi_bfs', 'greedy', 'dfs'];
  const DEFAULT_COSTS = { 2: 5, 3: 3, 4: 10 };

  function getAlgoMeta() {
    if (window.PATH_ALGO && window.PATH_ALGO.ALGO_META) {
      return window.PATH_ALGO.ALGO_META;
    }
    const map = {};
    DEFAULT_ALGO_IDS.forEach((id) => { map[id] = { id }; });
    return map;
  }

  function getMaxCheckpoints() {
    if (window.PATH_ALGO && Number.isInteger(window.PATH_ALGO.MAX_CHECKPOINTS)) {
      return window.PATH_ALGO.MAX_CHECKPOINTS;
    }
    return 6;
  }

  function cleanTitle(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, MAX_TITLE_LEN);
  }

  function sanitizeCosts(raw) {
    if (window.PATH_ALGO && typeof window.PATH_ALGO.sanitizeTerrainCosts === 'function') {
      return window.PATH_ALGO.sanitizeTerrainCosts(raw);
    }
    const out = { 2: DEFAULT_COSTS[2], 3: DEFAULT_COSTS[3], 4: DEFAULT_COSTS[4] };
    if (Array.isArray(raw)) {
      [2, 3, 4].forEach((k, idx) => {
        const n = parseInt(raw[idx], 10);
        if (Number.isFinite(n)) out[k] = Math.max(2, Math.min(25, n));
      });
      return out;
    }
    if (raw && typeof raw === 'object') {
      [2, 3, 4].forEach((k) => {
        const n = parseInt(raw[k], 10);
        if (Number.isFinite(n)) out[k] = Math.max(2, Math.min(25, n));
      });
    }
    return out;
  }

  function rleEncodeGrid(grid) {
    if (!Array.isArray(grid) || !grid.length || !Array.isArray(grid[0])) return '';
    const rows = grid.length;
    const cols = grid[0].length;
    let out = '';
    let prev = -1;
    let count = 0;
    for (let r = 0; r < rows; r += 1) {
      const row = grid[r];
      for (let c = 0; c < cols; c += 1) {
        const rawV = row[c];
        const v = (rawV === 1 || rawV === 2 || rawV === 3 || rawV === 4) ? rawV : 0;
        if (v === prev) {
          count += 1;
        } else {
          if (count > 0) {
            out += CELL_TO_CHAR[prev] + (count > 1 ? String(count) : '');
          }
          prev = v;
          count = 1;
        }
      }
    }
    if (count > 0) {
      out += CELL_TO_CHAR[prev] + (count > 1 ? String(count) : '');
    }
    return out;
  }

  function rleDecodeGrid(str, rows, cols) {
    if (typeof str !== 'string' || !str.length) return null;
    if (!Number.isInteger(rows) || !Number.isInteger(cols)) return null;
    if (rows < MIN_ROWS || rows > MAX_ROWS || cols < MIN_COLS || cols > MAX_COLS) return null;
    if (!/^[A-E0-9]+$/.test(str)) return null;

    const total = rows * cols;
    const flat = new Uint8Array(total);
    let pos = 0;
    let i = 0;
    while (i < str.length) {
      const ch = str.charAt(i);
      const val = CHAR_TO_CELL[ch];
      if (val === undefined) return null;
      i += 1;
      let numStr = '';
      while (i < str.length) {
        const code = str.charCodeAt(i);
        if (code >= 48 && code <= 57) {
          numStr += str.charAt(i);
          i += 1;
        } else {
          break;
        }
      }
      const run = numStr.length ? parseInt(numStr, 10) : 1;
      if (!Number.isFinite(run) || run <= 0 || pos + run > total) return null;
      flat.fill(val, pos, pos + run);
      pos += run;
    }
    if (pos !== total) return null;

    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) {
      const row = new Array(cols);
      const base = r * cols;
      for (let c = 0; c < cols; c += 1) {
        row[c] = flat[base + c];
      }
      grid[r] = row;
    }
    return grid;
  }

  function encodeBase64Url(jsonStr) {
    const utf8 = encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (_, p1) =>
      String.fromCharCode(parseInt(p1, 16))
    );
    const b64 = btoa(utf8);
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeBase64Url(b64u) {
    if (typeof b64u !== 'string' || !b64u.length) return null;
    if (!/^[A-Za-z0-9\-_]+={0,2}$/.test(b64u)) return null;
    try {
      let b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4;
      if (pad === 2) b64 += '==';
      else if (pad === 3) b64 += '=';
      else if (pad === 1) return null;
      const bin = atob(b64);
      let pct = '';
      for (let i = 0; i < bin.length; i += 1) {
        pct += '%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2);
      }
      return decodeURIComponent(pct);
    } catch (_) {
      return null;
    }
  }

  function extractHashCode(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const hashMatch = trimmed.match(/#rdev=([A-Za-z0-9\-_=]+)/);
    if (hashMatch && hashMatch[1]) return hashMatch[1].replace(/=+$/, '');
    const bareMatch = trimmed.match(/^rdev=([A-Za-z0-9\-_=]+)$/);
    if (bareMatch && bareMatch[1]) return bareMatch[1].replace(/=+$/, '');
    if (/^[A-Za-z0-9\-_]{16,}={0,2}$/.test(trimmed)) return trimmed.replace(/=+$/, '');
    return null;
  }

  function encodeMazePayload(state, title) {
    if (!state || !Array.isArray(state.grid) || !state.grid.length) return '';
    const rows = state.grid.length;
    const cols = Array.isArray(state.grid[0]) ? state.grid[0].length : 0;
    if (rows < MIN_ROWS || cols < MIN_COLS) return '';
    const tc = sanitizeCosts(state.terrainCosts);
    const maxCp = getMaxCheckpoints();
    const cps = Array.isArray(state.checkpoints)
      ? state.checkpoints
          .filter((p) => p && Number.isInteger(p.r) && Number.isInteger(p.c))
          .slice(0, maxCp)
          .map((p) => [p.r, p.c])
      : [];
    const payload = {
      v: 1,
      n: cleanTitle(title || state.title || ''),
      g: state.geometry === 'hex' ? 'h' : 's',
      r: rows,
      c: cols,
      s: [state.start ? state.start.r : 1, state.start ? state.start.c : 1],
      e: [state.goal ? state.goal.r : rows - 2, state.goal ? state.goal.c : cols - 2],
      cp: cps,
      tc: [tc[2], tc[3], tc[4]],
      d: state.allowDiagonals ? 1 : 0,
      m: state.mode === 'single' ? 's' : 'r',
      a: state.selectedAlgo || 'astar',
      ra: Array.isArray(state.raceAlgos) && state.raceAlgos.length >= 2
        ? state.raceAlgos.slice(0, 4)
        : ['astar', 'bi_astar', 'bfs'],
      z: rleEncodeGrid(state.grid),
    };
    return encodeBase64Url(JSON.stringify(payload));
  }

  function normalizeDecodedObject(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const algoMeta = getAlgoMeta();
    const maxCp = getMaxCheckpoints();

    let rows;
    let cols;
    let grid;
    let geometry;
    let start;
    let goal;
    let rawCps;
    let terrainCosts;
    let allowDiagonals;
    let mode;
    let selectedAlgo;
    let raceAlgos;
    let title;

    if (typeof obj.z === 'string' && obj.v === 1) {
      // Compact #rdev format
      rows = obj.r;
      cols = obj.c;
      grid = rleDecodeGrid(obj.z, rows, cols);
      if (!grid) return null;
      geometry = obj.g === 'h' ? 'hex' : 'square';
      if (!Array.isArray(obj.s) || obj.s.length !== 2 || !Array.isArray(obj.e) || obj.e.length !== 2) return null;
      start = { r: obj.s[0], c: obj.s[1] };
      goal = { r: obj.e[0], c: obj.e[1] };
      rawCps = Array.isArray(obj.cp)
        ? obj.cp.filter((p) => Array.isArray(p) && p.length === 2).map((p) => ({ r: p[0], c: p[1] }))
        : [];
      terrainCosts = sanitizeCosts(Array.isArray(obj.tc)
        ? { 2: obj.tc[0], 3: obj.tc[1], 4: obj.tc[2] }
        : DEFAULT_COSTS);
      allowDiagonals = Boolean(obj.d);
      mode = obj.m === 's' ? 'single' : 'race';
      selectedAlgo = algoMeta[obj.a] ? obj.a : 'astar';
      raceAlgos = Array.isArray(obj.ra)
        ? obj.ra.filter((id) => Boolean(algoMeta[id])).slice(0, 4)
        : [];
      title = cleanTitle(obj.n || '');
    } else if (Array.isArray(obj.grid) && obj.grid.length >= MIN_ROWS && obj.grid.length <= MAX_ROWS) {
      // Readable JSON format
      rows = obj.grid.length;
      cols = Array.isArray(obj.grid[0]) ? obj.grid[0].length : 0;
      if (cols < MIN_COLS || cols > MAX_COLS) return null;
      for (let r = 0; r < rows; r += 1) {
        if (!Array.isArray(obj.grid[r]) || obj.grid[r].length !== cols) return null;
      }
      grid = obj.grid.map((row) => row.map((v) => (v === 1 || v === 2 || v === 3 || v === 4 ? v : 0)));
      geometry = obj.geometry === 'hex' ? 'hex' : 'square';
      if (!obj.start || !obj.goal) return null;
      start = { r: obj.start.r, c: obj.start.c };
      goal = { r: obj.goal.r, c: obj.goal.c };
      rawCps = Array.isArray(obj.checkpoints) ? obj.checkpoints : [];
      terrainCosts = sanitizeCosts(obj.terrainCosts);
      allowDiagonals = Boolean(obj.allowDiagonals);
      mode = obj.mode === 'single' ? 'single' : 'race';
      selectedAlgo = algoMeta[obj.selectedAlgo] ? obj.selectedAlgo : 'astar';
      raceAlgos = Array.isArray(obj.raceAlgos)
        ? obj.raceAlgos.filter((id) => Boolean(algoMeta[id])).slice(0, 4)
        : [];
      title = cleanTitle(obj.title || '');
    } else {
      return null;
    }

    if (!Number.isInteger(start.r) || !Number.isInteger(start.c) || start.r < 0 || start.r >= rows || start.c < 0 || start.c >= cols) {
      return null;
    }
    if (!Number.isInteger(goal.r) || !Number.isInteger(goal.c) || goal.r < 0 || goal.r >= rows || goal.c < 0 || goal.c >= cols) {
      return null;
    }
    if (start.r === goal.r && start.c === goal.c) return null;

    if (raceAlgos.length < 2) {
      raceAlgos = ['astar', 'bi_astar', 'bfs'];
    }
    // Deduplicate raceAlgos preserving order
    const seenAlgos = new Set();
    raceAlgos = raceAlgos.filter((id) => {
      if (seenAlgos.has(id)) return false;
      seenAlgos.add(id);
      return true;
    }).slice(0, 4);
    if (raceAlgos.length < 2) raceAlgos = ['astar', 'bi_astar', 'bfs'];

    const seenCp = new Set();
    const checkpoints = [];
    for (let i = 0; i < rawCps.length && checkpoints.length < maxCp; i += 1) {
      const cp = rawCps[i];
      if (!cp || !Number.isInteger(cp.r) || !Number.isInteger(cp.c)) continue;
      if (cp.r < 0 || cp.r >= rows || cp.c < 0 || cp.c >= cols) continue;
      if (cp.r === start.r && cp.c === start.c) continue;
      if (cp.r === goal.r && cp.c === goal.c) continue;
      const k = `${cp.r},${cp.c}`;
      if (seenCp.has(k)) continue;
      seenCp.add(k);
      if (grid[cp.r][cp.c] === 1) grid[cp.r][cp.c] = 0;
      checkpoints.push({ r: cp.r, c: cp.c });
    }

    if (grid[start.r][start.c] === 1) grid[start.r][start.c] = 0;
    if (grid[goal.r][goal.c] === 1) grid[goal.r][goal.c] = 0;

    if (window.PATH_ALGO && typeof window.PATH_ALGO.ensureEndpointsClear === 'function') {
      window.PATH_ALGO.ensureEndpointsClear(grid, start, goal, geometry, checkpoints);
    }

    return {
      title,
      geometry,
      rows,
      cols,
      grid,
      start,
      goal,
      checkpoints,
      terrainCosts,
      allowDiagonals: geometry === 'hex' ? false : allowDiagonals,
      mode,
      selectedAlgo,
      raceAlgos,
    };
  }

  function decodeMazePayload(input) {
    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    if (!trimmed) return null;

    if (trimmed.charAt(0) === '{') {
      try {
        return normalizeDecodedObject(JSON.parse(trimmed));
      } catch (_) {
        return null;
      }
    }

    const code = extractHashCode(trimmed);
    if (!code) return null;
    const jsonStr = decodeBase64Url(code);
    if (!jsonStr) return null;
    try {
      return normalizeDecodedObject(JSON.parse(jsonStr));
    } catch (_) {
      return null;
    }
  }

  function buildShareUrl(baseHref, state, title) {
    const cleanBase = String(baseHref || '').split('#')[0];
    const code = encodeMazePayload(state, title);
    return `${cleanBase}#rdev=${code}`;
  }

  function exportMazeJson(state, title) {
    const rows = state.grid.length;
    const cols = state.grid[0].length;
    const payload = {
      format: 'rdev-pathfinding-v1',
      version: '1.3',
      title: cleanTitle(title || state.title || ''),
      geometry: state.geometry === 'hex' ? 'hex' : 'square',
      rows,
      cols,
      start: { r: state.start.r, c: state.start.c },
      goal: { r: state.goal.r, c: state.goal.c },
      checkpoints: Array.isArray(state.checkpoints)
        ? state.checkpoints.slice(0, getMaxCheckpoints()).map((p) => ({ r: p.r, c: p.c }))
        : [],
      terrainCosts: sanitizeCosts(state.terrainCosts),
      allowDiagonals: state.geometry === 'hex' ? false : Boolean(state.allowDiagonals),
      mode: state.mode === 'single' ? 'single' : 'race',
      selectedAlgo: state.selectedAlgo || 'astar',
      raceAlgos: Array.isArray(state.raceAlgos) ? state.raceAlgos.slice(0, 4) : ['astar', 'bi_astar', 'bfs'],
      grid: state.grid.map((row) => row.slice()),
    };
    return JSON.stringify(payload, null, 2);
  }

  // =========================================================================
  // GALERÍA DETERMINISTA DE 8 RETOS
  // =========================================================================
  function makeGrid(rows, cols, fillVal) {
    const g = new Array(rows);
    for (let r = 0; r < rows; r += 1) g[r] = new Array(cols).fill(fillVal || 0);
    return g;
  }

  function fillRect(grid, r1, c1, r2, c2, val) {
    const rows = grid.length;
    const cols = grid[0].length;
    for (let r = Math.max(0, r1); r <= Math.min(rows - 1, r2); r += 1) {
      for (let c = Math.max(0, c1); c <= Math.min(cols - 1, c2); c += 1) {
        grid[r][c] = val;
      }
    }
  }

  function drawBorder(grid) {
    const rows = grid.length;
    const cols = grid[0].length;
    for (let r = 0; r < rows; r += 1) {
      grid[r][0] = 1;
      grid[r][cols - 1] = 1;
    }
    for (let c = 0; c < cols; c += 1) {
      grid[0][c] = 1;
      grid[rows - 1][c] = 1;
    }
  }

  const CHALLENGES = [
    {
      id: 'trampa_en_u',
      title: 'La Trampa en U (Greedy vs A*)',
      difficulty: 'Clásico',
      category: 'Heurística',
      summary: 'Una muralla cóncava en forma de U atrapa a Greedy Best-First mientras A* y Dijkstra encuentran el rodeo limpio.',
      geometry: 'square',
      rows: 19,
      cols: 31,
      checkpointsCount: 0,
      recommendedAlgos: ['astar', 'greedy', 'dijkstra'],
      build() {
        const g = makeGrid(19, 31, 0);
        // Back vertical wall & arms of the U opening toward start (9, 4)
        fillRect(g, 4, 18, 14, 18, 1);
        fillRect(g, 4, 9, 4, 18, 1);
        fillRect(g, 14, 9, 14, 18, 1);
        // Inward lips to accentuate the pocket
        fillRect(g, 5, 9, 6, 9, 1);
        fillRect(g, 12, 9, 13, 9, 1);
        // Small baffle walls near goal side
        fillRect(g, 2, 23, 5, 23, 1);
        fillRect(g, 13, 23, 16, 23, 1);
        return {
          title: 'La Trampa en U',
          geometry: 'square',
          rows: 19,
          cols: 31,
          grid: g,
          start: { r: 9, c: 4 },
          goal: { r: 9, c: 26 },
          checkpoints: [],
          terrainCosts: { 2: 5, 3: 3, 4: 10 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'astar',
          raceAlgos: ['astar', 'greedy', 'dijkstra'],
        };
      },
    },
    {
      id: 'pantano_vs_rodeo',
      title: 'El Pantano Traicionero (BFS vs A*)',
      difficulty: 'Intermedio',
      category: 'Costos',
      summary: 'El camino recto parece más corto, pero cruza un pantano ×18. BFS cae en la trampa; A* y Dijkstra rodean por costo mínimo.',
      geometry: 'square',
      rows: 19,
      cols: 31,
      checkpointsCount: 0,
      recommendedAlgos: ['astar', 'dijkstra', 'bfs'],
      build() {
        const g = makeGrid(19, 31, 0);
        // Heavy swamp right across the direct center line (r=9)
        fillRect(g, 7, 8, 11, 22, 4);
        // Mud buffer edges
        fillRect(g, 6, 9, 6, 21, 2);
        fillRect(g, 12, 9, 12, 21, 2);
        // Subtle sand patch inside upper detour (still far cheaper than swamp; r=5 stays free cost 1)
        fillRect(g, 2, 12, 4, 18, 3);
        fillRect(g, 14, 12, 16, 18, 3);
        // Small side bumpers forcing a clean visual choice
        fillRect(g, 7, 7, 8, 7, 1);
        fillRect(g, 10, 7, 11, 7, 1);
        fillRect(g, 7, 23, 8, 23, 1);
        fillRect(g, 10, 23, 11, 23, 1);
        return {
          title: 'El Pantano Traicionero',
          geometry: 'square',
          rows: 19,
          cols: 31,
          grid: g,
          start: { r: 9, c: 2 },
          goal: { r: 9, c: 28 },
          checkpoints: [],
          terrainCosts: { 2: 6, 3: 3, 4: 18 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'astar',
          raceAlgos: ['astar', 'dijkstra', 'bfs'],
        };
      },
    },
    {
      id: 'espiral_laberinto',
      title: 'La Espiral del Caracol',
      difficulty: 'Intermedio',
      category: 'Bidireccional',
      summary: 'Pasillos concéntricos hacia el corazón del tablero. Ideal para comparar Bi-A* y Bi-BFS frente a DFS.',
      geometry: 'square',
      rows: 19,
      cols: 31,
      checkpointsCount: 0,
      recommendedAlgos: ['bi_astar', 'astar', 'bi_bfs', 'dfs'],
      build() {
        const rows = 19;
        const cols = 31;
        const g = makeGrid(rows, cols, 0);
        drawBorder(g);
        // Deterministic inward clockwise spiral walls
        fillRect(g, 2, 1, 2, 28, 1);
        fillRect(g, 2, 28, 16, 28, 1);
        fillRect(g, 16, 2, 16, 28, 1);
        fillRect(g, 4, 2, 16, 2, 1);

        fillRect(g, 4, 2, 4, 26, 1);
        fillRect(g, 4, 26, 14, 26, 1);
        fillRect(g, 14, 4, 14, 26, 1);
        fillRect(g, 6, 4, 14, 4, 1);

        fillRect(g, 6, 4, 6, 24, 1);
        fillRect(g, 6, 24, 12, 24, 1);
        fillRect(g, 12, 6, 12, 24, 1);
        fillRect(g, 8, 6, 12, 6, 1);

        fillRect(g, 8, 6, 8, 22, 1);
        fillRect(g, 8, 22, 10, 22, 1);
        fillRect(g, 10, 8, 10, 22, 1);

        // Two controlled shortcuts so bidirectional waves meet dramatically
        g[4][15] = 0;
        g[14][15] = 0;
        return {
          title: 'La Espiral del Caracol',
          geometry: 'square',
          rows,
          cols,
          grid: g,
          start: { r: 1, c: 1 },
          goal: { r: 9, c: 15 },
          checkpoints: [],
          terrainCosts: { 2: 5, 3: 3, 4: 10 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'bi_astar',
          raceAlgos: ['bi_astar', 'astar', 'bi_bfs', 'dfs'],
        };
      },
    },
    {
      id: 'puente_hexagonal',
      title: 'Panal de 3 Puentes',
      difficulty: 'Intermedio',
      category: 'Hexagonal',
      summary: 'Malla hexagonal con tres puentes entre murallas: pantano arriba, lodo al centro y paso libre abajo.',
      geometry: 'hex',
      rows: 19,
      cols: 31,
      checkpointsCount: 0,
      recommendedAlgos: ['astar', 'bi_astar', 'bfs'],
      build() {
        const g = makeGrid(19, 31, 0);
        // Two vertical dividers with 3 clean openings
        fillRect(g, 0, 10, 18, 10, 1);
        fillRect(g, 0, 20, 18, 20, 1);
        // Openings at r=2..3 (top), r=9..10 (middle), r=15..16 (bottom)
        [2, 3, 9, 10, 15, 16].forEach((r) => {
          g[r][10] = 0;
          g[r][20] = 0;
        });
        // Terrain cost lanes between the two walls
        fillRect(g, 1, 11, 5, 19, 4); // Top: swamp x14
        fillRect(g, 7, 11, 11, 19, 2); // Middle: mud x5
        fillRect(g, 14, 12, 17, 18, 3); // Bottom: light sand x3, free edges
        g[15][11] = 0; g[15][19] = 0;
        g[16][11] = 0; g[16][19] = 0;
        // Put wall islands to make hex routing look crisp
        fillRect(g, 5, 12, 6, 18, 1);
        fillRect(g, 12, 12, 13, 18, 1);
        return {
          title: 'Panal de 3 Puentes',
          geometry: 'hex',
          rows: 19,
          cols: 31,
          grid: g,
          start: { r: 9, c: 2 },
          goal: { r: 9, c: 28 },
          checkpoints: [],
          terrainCosts: { 2: 5, 3: 3, 4: 14 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'astar',
          raceAlgos: ['astar', 'bi_astar', 'bfs'],
        };
      },
    },
    {
      id: 'ruta_reparto',
      title: 'Ruta de Reparto (4 Checkpoints)',
      difficulty: 'Avanzado',
      category: 'Checkpoints',
      summary: 'Simula un mensajero urbano con 4 paradas obligatorias en orden, rodeando manzanas y zonas de arena.',
      geometry: 'square',
      rows: 19,
      cols: 31,
      checkpointsCount: 4,
      recommendedAlgos: ['astar', 'bi_astar', 'dijkstra'],
      build() {
        const g = makeGrid(19, 31, 0);
        // Urban blocks arranged symmetrically with wide avenues
        fillRect(g, 2, 7, 6, 11, 1);
        fillRect(g, 2, 19, 6, 21, 1);
        fillRect(g, 12, 7, 16, 11, 1);
        fillRect(g, 12, 19, 16, 21, 1);
        fillRect(g, 8, 13, 8, 17, 1);
        fillRect(g, 10, 13, 10, 17, 1);
        // Sand traffic zones & small mud roadblock
        fillRect(g, 1, 13, 5, 17, 3);
        fillRect(g, 13, 13, 17, 17, 3);
        fillRect(g, 8, 3, 10, 6, 2);
        fillRect(g, 8, 23, 10, 26, 2);
        return {
          title: 'Ruta de Reparto',
          geometry: 'square',
          rows: 19,
          cols: 31,
          grid: g,
          start: { r: 9, c: 15 },
          goal: { r: 9, c: 29 },
          checkpoints: [
            { r: 3, c: 4 },
            { r: 3, c: 25 },
            { r: 15, c: 4 },
            { r: 15, c: 25 },
          ],
          terrainCosts: { 2: 5, 3: 3, 4: 10 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'astar',
          raceAlgos: ['astar', 'bi_astar', 'dijkstra'],
        };
      },
    },
    {
      id: 'camaras_diagonales',
      title: 'Cruce de Cámaras (8 Direcciones)',
      difficulty: 'Clásico',
      category: 'Diagonales',
      summary: 'Cámaras escalonadas pensadas para aprovechar movimientos diagonales y comparar heurística octil contra BFS.',
      geometry: 'square',
      rows: 19,
      cols: 31,
      checkpointsCount: 0,
      recommendedAlgos: ['astar', 'dijkstra', 'bfs', 'greedy'],
      build() {
        const g = makeGrid(19, 31, 0);
        // Staggered vertical walls with diagonal-friendly gaps
        fillRect(g, 0, 7, 11, 7, 1);
        fillRect(g, 7, 13, 18, 13, 1);
        fillRect(g, 0, 19, 10, 19, 1);
        fillRect(g, 8, 24, 18, 24, 1);
        // Additional diagonal slits
        g[5][7] = 0; g[6][7] = 0;
        g[11][13] = 0; g[12][13] = 0;
        g[4][19] = 0; g[5][19] = 0;
        g[13][24] = 0; g[14][24] = 0;
        // Mud pools in wide gaps
        fillRect(g, 13, 6, 15, 9, 2);
        fillRect(g, 2, 12, 4, 15, 2);
        fillRect(g, 12, 18, 14, 21, 3);
        return {
          title: 'Cruce de Cámaras',
          geometry: 'square',
          rows: 19,
          cols: 31,
          grid: g,
          start: { r: 2, c: 2 },
          goal: { r: 16, c: 28 },
          checkpoints: [],
          terrainCosts: { 2: 5, 3: 3, 4: 10 },
          allowDiagonals: true,
          mode: 'race',
          selectedAlgo: 'astar',
          raceAlgos: ['astar', 'dijkstra', 'bfs', 'greedy'],
        };
      },
    },
    {
      id: 'fortaleza_hex_cp',
      title: 'Fortaleza Hexagonal (3 Checkpoints)',
      difficulty: 'Experto',
      category: 'Hexagonal',
      summary: 'Doble muralla hexagonal con foso de pantano ×12 y 3 puestos de control obligatorios en un mapa 41×25.',
      geometry: 'hex',
      rows: 25,
      cols: 41,
      checkpointsCount: 3,
      recommendedAlgos: ['bi_astar', 'astar', 'bi_bfs'],
      build() {
        const g = makeGrid(25, 41, 0);
        // Outer fortress walls
        fillRect(g, 3, 9, 3, 31, 1);
        fillRect(g, 21, 9, 21, 31, 1);
        fillRect(g, 3, 9, 21, 9, 1);
        fillRect(g, 3, 31, 21, 31, 1);
        // Outer gates
        fillRect(g, 11, 9, 13, 9, 0);
        fillRect(g, 11, 31, 13, 31, 0);
        fillRect(g, 3, 19, 3, 21, 0);
        fillRect(g, 21, 19, 21, 21, 0);

        // Inner citadel walls
        fillRect(g, 7, 15, 7, 25, 1);
        fillRect(g, 17, 15, 17, 25, 1);
        fillRect(g, 7, 15, 17, 15, 1);
        fillRect(g, 7, 25, 17, 25, 1);
        // Inner gates
        fillRect(g, 11, 15, 13, 15, 0);
        fillRect(g, 11, 25, 13, 25, 0);
        fillRect(g, 7, 19, 7, 21, 0);
        fillRect(g, 17, 19, 17, 21, 0);

        // Swamp moat & mud patches around inner gates
        fillRect(g, 5, 12, 6, 17, 4);
        fillRect(g, 18, 23, 19, 28, 4);
        fillRect(g, 10, 11, 14, 13, 2);
        fillRect(g, 10, 27, 14, 29, 3);
        // Keep checkpoint pads clear
        g[4][20] = 0;
        g[20][20] = 0;
        g[12][28] = 0;
        return {
          title: 'Fortaleza Hexagonal',
          geometry: 'hex',
          rows: 25,
          cols: 41,
          grid: g,
          start: { r: 12, c: 2 },
          goal: { r: 12, c: 38 },
          checkpoints: [
            { r: 4, c: 20 },
            { r: 20, c: 20 },
            { r: 12, c: 28 },
          ],
          terrainCosts: { 2: 6, 3: 3, 4: 12 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'bi_astar',
          raceAlgos: ['bi_astar', 'astar', 'bi_bfs'],
        };
      },
    },
    {
      id: 'autopista_arena',
      title: 'Autopista vs Atajo de Arena',
      difficulty: 'Experto',
      category: 'Costos',
      summary: 'Franjas de Arena (×3), Lodo (×8) y Pantano (×20) cruzadas por estrechas autopistas libres con 2 checkpoints.',
      geometry: 'square',
      rows: 25,
      cols: 41,
      checkpointsCount: 2,
      recommendedAlgos: ['astar', 'dijkstra', 'bfs', 'greedy'],
      build() {
        const g = makeGrid(25, 41, 0);
        // Alternating terrain stripes
        fillRect(g, 1, 7, 23, 12, 3); // Arena x3
        fillRect(g, 1, 15, 23, 24, 4); // Pantano x20
        fillRect(g, 1, 27, 23, 33, 2); // Lodo x8
        // Narrow free highways (cost 1) cutting through the stripes
        fillRect(g, 1, 13, 23, 14, 0);
        fillRect(g, 1, 25, 23, 26, 0);
        fillRect(g, 1, 6, 1, 34, 0);
        fillRect(g, 12, 1, 12, 39, 0);
        fillRect(g, 23, 6, 23, 34, 0);
        // Strategic divider walls forcing decisions
        fillRect(g, 5, 19, 10, 19, 1);
        fillRect(g, 14, 19, 19, 19, 1);
        fillRect(g, 6, 10, 10, 10, 1);
        fillRect(g, 14, 30, 18, 30, 1);
        // Keep checkpoint pads clear
        g[4][20] = 0;
        g[20][20] = 0;
        return {
          title: 'Autopista vs Arena',
          geometry: 'square',
          rows: 25,
          cols: 41,
          grid: g,
          start: { r: 12, c: 1 },
          goal: { r: 12, c: 39 },
          checkpoints: [
            { r: 4, c: 20 },
            { r: 20, c: 20 },
          ],
          terrainCosts: { 2: 8, 3: 3, 4: 20 },
          allowDiagonals: false,
          mode: 'race',
          selectedAlgo: 'astar',
          raceAlgos: ['astar', 'dijkstra', 'bfs', 'greedy'],
        };
      },
    },
  ];

  function getChallengeById(id) {
    return CHALLENGES.find((c) => c.id === id) || null;
  }

  return {
    CHALLENGES,
    getChallengeById,
    rleEncodeGrid,
    rleDecodeGrid,
    encodeMazePayload,
    decodeMazePayload,
    extractHashCode,
    buildShareUrl,
    exportMazeJson,
  };
})();
