/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS v1.5 · MOTOR PURO (window.PATH_ALGO)
 * - Celdas: 0 = libre (costo 1), 1 = muro, 2 = lodo, 3 = arena, 4 = pantano
 * - Inspector paso a paso: eventos con g(n), h(n), f(n) y nodo padre (p)
 * - Métricas avanzadas: tiempo real (ms), memoria de cola (pico) y ramificación (b / b*)
 * - Costos configurables por terreno (rango 2..25) y checkpoints encadenados (hasta 6)
 * - Geometrías: 'square' (4 u 8 direcciones) y 'hex' (malla hexagonal odd-r, 6 vecinos)
 * - Algoritmos: A*, Bi-A*, Dijkstra, BFS, Bi-BFS, Greedy Best-First y DFS
 * - Generadores: Backtracker, Prim, División Recursiva y Terreno con Lodo ×5
 * =========================================================================
 */
window.PATH_ALGO = (function () {
  'use strict';

  const ALGO_ORDER = ['astar', 'bi_astar', 'dijkstra', 'bfs', 'bi_bfs', 'greedy', 'dfs'];

  const DEFAULT_TERRAIN_COSTS = { 2: 5, 3: 3, 4: 10 };
  const TERRAIN_META = {
    3: { id: 3, name: 'Arena', defaultCost: 3, min: 2, max: 25 },
    2: { id: 2, name: 'Lodo', defaultCost: 5, min: 2, max: 25 },
    4: { id: 4, name: 'Pantano', defaultCost: 10, min: 2, max: 25 },
  };
  const MAX_CHECKPOINTS = 6;

  function sanitizeTerrainCosts(raw) {
    const out = {
      2: DEFAULT_TERRAIN_COSTS[2],
      3: DEFAULT_TERRAIN_COSTS[3],
      4: DEFAULT_TERRAIN_COSTS[4],
    };
    if (!raw || typeof raw !== 'object') return out;
    [2, 3, 4].forEach((k) => {
      const n = parseInt(raw[k], 10);
      if (Number.isFinite(n)) out[k] = Math.max(2, Math.min(25, n));
    });
    return out;
  }

  function getCellWeight(cellVal, terrainCosts) {
    if (cellVal === 2 || cellVal === 3 || cellVal === 4) {
      const costs = terrainCosts || DEFAULT_TERRAIN_COSTS;
      const v = parseInt(costs[cellVal], 10);
      return Number.isFinite(v) ? Math.max(2, Math.min(25, v)) : DEFAULT_TERRAIN_COSTS[cellVal];
    }
    return 1;
  }

  const HEX_NEIGHBORS_EVEN = [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
  const HEX_NEIGHBORS_ODD = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]];

  const ALGO_META = {
    astar: {
      id: 'astar',
      name: 'A* (Estrella)',
      short: 'A*',
      color: '#22d3ee',
      visitedColor: 'rgba(34, 211, 238, 0.28)',
      frontierColor: 'rgba(103, 232, 249, 0.72)',
      bidirectional: false,
      weighted: true,
      optimal: true,
      structKind: 'heap',
      structName: 'Cola de prioridad (Min-Heap)',
      formula: 'f(n) = g(n) + h(n)',
      desc: 'Combina costo real + heurística hacia la meta. Rápido y óptimo incluso con lodo ×5.',
    },
    bi_astar: {
      id: 'bi_astar',
      name: 'A* Bidireccional',
      short: 'Bi-A*',
      color: '#38bdf8',
      visitedColor: 'rgba(56, 189, 248, 0.28)',
      frontierColor: 'rgba(125, 211, 252, 0.78)',
      reverseVisitedColor: 'rgba(244, 63, 94, 0.28)',
      reverseFrontierColor: 'rgba(251, 113, 133, 0.78)',
      bidirectional: true,
      weighted: true,
      optimal: true,
      structKind: 'bi_heap',
      structName: 'Doble Min-Heap (Inicio ↔ Meta)',
      formula: 'f(n) = g(n) + h(n)',
      desc: 'Lanza dos frentes A* simultáneos desde Inicio y Meta hasta encontrarse en el centro.',
    },
    dijkstra: {
      id: 'dijkstra',
      name: 'Dijkstra',
      short: 'Dijkstra',
      color: '#818cf8',
      visitedColor: 'rgba(129, 140, 248, 0.28)',
      frontierColor: 'rgba(165, 180, 252, 0.72)',
      bidirectional: false,
      weighted: true,
      optimal: true,
      structKind: 'heap',
      structName: 'Cola de prioridad (Min-Heap)',
      formula: 'f(n) = g(n)',
      desc: 'Expande por menor costo acumulado. Garantiza el camino óptimo, aunque visita más nodos.',
    },
    bfs: {
      id: 'bfs',
      name: 'BFS (Amplitud)',
      short: 'BFS',
      color: '#34d399',
      visitedColor: 'rgba(52, 211, 153, 0.26)',
      frontierColor: 'rgba(110, 231, 183, 0.72)',
      bidirectional: false,
      weighted: false,
      optimal: true,
      structKind: 'queue',
      structName: 'Cola FIFO (Amplitud)',
      formula: 'Profundidad = g(n)',
      desc: 'Explora por capas. Óptimo sin pesos, pero ignora el costo ×5 del lodo.',
    },
    bi_bfs: {
      id: 'bi_bfs',
      name: 'BFS Bidireccional',
      short: 'Bi-BFS',
      color: '#10b981',
      visitedColor: 'rgba(16, 185, 129, 0.26)',
      frontierColor: 'rgba(110, 231, 183, 0.76)',
      reverseVisitedColor: 'rgba(232, 121, 249, 0.26)',
      reverseFrontierColor: 'rgba(240, 171, 252, 0.76)',
      bidirectional: true,
      weighted: false,
      optimal: true,
      structKind: 'bi_queue',
      structName: 'Doble Cola FIFO',
      formula: 'Profundidad = g(n)',
      desc: 'Expande dos ondas por capas desde ambos extremos; reduce drásticamente los nodos visitados sin pesos.',
    },
    greedy: {
      id: 'greedy',
      name: 'Greedy Best-First',
      short: 'Greedy',
      color: '#f472b6',
      visitedColor: 'rgba(244, 114, 182, 0.26)',
      frontierColor: 'rgba(249, 168, 212, 0.72)',
      bidirectional: false,
      weighted: false,
      optimal: false,
      structKind: 'heap',
      structName: 'Cola de prioridad (Heurística)',
      formula: 'f(n) = h(n)',
      desc: 'Solo persigue la cercanía a la meta. Velocísimo en abierto, no garantiza el óptimo.',
    },
    dfs: {
      id: 'dfs',
      name: 'DFS (Profundidad)',
      short: 'DFS',
      color: '#c084fc',
      visitedColor: 'rgba(192, 132, 252, 0.26)',
      frontierColor: 'rgba(216, 180, 254, 0.72)',
      bidirectional: false,
      weighted: false,
      optimal: false,
      structKind: 'stack',
      structName: 'Pila LIFO (Profundidad)',
      formula: 'Profundidad = g(n)',
      desc: 'Avanza al fondo de cada rama como serpiente. Suele trazar rutas largas y curiosas.',
    },
  };

  function r2(v) {
    return v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100;
  }

  function nowMs() {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
  }

  function computeEffectiveBranching(visitedCount, pathLength) {
    if (!Number.isFinite(visitedCount) || !Number.isFinite(pathLength) || pathLength <= 0 || visitedCount <= 0) {
      return null;
    }
    if (visitedCount <= pathLength) {
      return 1;
    }
    const evalGeom = (b, d) => {
      if (Math.abs(b - 1) < 1e-12) return d;
      const p = Math.pow(b, d);
      if (!Number.isFinite(p)) return Infinity;
      return (b * (p - 1)) / (b - 1);
    };
    let lo = 1.0;
    let hi = Math.max(1.0001, Math.pow(visitedCount + 1, 1 / pathLength) * 1.15);
    while (hi < 1e6 && evalGeom(hi, pathLength) < visitedCount) {
      hi *= 2;
    }
    let mid = lo;
    for (let i = 0; i < 36; i += 1) {
      mid = (lo + hi) * 0.5;
      const val = evalGeom(mid, pathLength);
      if (val >= visitedCount) hi = mid;
      else lo = mid;
    }
    return Math.round(mid * 100) / 100;
  }

  function downsampleSeries(arr, maxPoints) {
    if (!Array.isArray(arr) || !arr.length) return [];
    const limit = Math.max(2, maxPoints || 48);
    if (arr.length <= limit) return arr.slice();
    const out = new Array(limit);
    out[0] = arr[0];
    const span = (arr.length - 1) / (limit - 1);
    for (let i = 1; i < limit - 1; i += 1) {
      const start = Math.floor((i - 0.5) * span);
      const end = Math.min(arr.length - 1, Math.ceil((i + 0.5) * span));
      let peak = arr[Math.max(0, start)];
      for (let j = Math.max(0, start); j <= end; j += 1) {
        if (arr[j] > peak) peak = arr[j];
      }
      out[i] = peak;
    }
    out[limit - 1] = arr[arr.length - 1];
    return out;
  }

  class MinHeap {
    constructor(compare) {
      this.items = [];
      this.compare = compare;
    }
    get size() {
      return this.items.length;
    }
    peek() {
      return this.items.length ? this.items[0] : undefined;
    }
    push(val) {
      this.items.push(val);
      this._up(this.items.length - 1);
    }
    pop() {
      if (!this.items.length) return undefined;
      const top = this.items[0];
      const last = this.items.pop();
      if (this.items.length) {
        this.items[0] = last;
        this._down(0);
      }
      return top;
    }
    _up(i) {
      const { items, compare } = this;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (compare(items[i], items[p]) >= 0) break;
        const tmp = items[i];
        items[i] = items[p];
        items[p] = tmp;
        i = p;
      }
    }
    _down(i) {
      const { items, compare } = this;
      const n = items.length;
      while (true) {
        let smallest = i;
        const l = (i << 1) + 1;
        const r = l + 1;
        if (l < n && compare(items[l], items[smallest]) < 0) smallest = l;
        if (r < n && compare(items[r], items[smallest]) < 0) smallest = r;
        if (smallest === i) break;
        const tmp = items[i];
        items[i] = items[smallest];
        items[smallest] = tmp;
        i = smallest;
      }
    }
  }

  function createEmptyGrid(rows, cols) {
    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) {
      grid[r] = new Array(cols).fill(0);
    }
    return grid;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function hexDistance(r1, c1, r2, c2) {
    const x1 = c1 - ((r1 - (r1 & 1)) >> 1);
    const z1 = r1;
    const y1 = -x1 - z1;
    const x2 = c2 - ((r2 - (r2 & 1)) >> 1);
    const z2 = r2;
    const y2 = -x2 - z2;
    return (Math.abs(x1 - x2) + Math.abs(y1 - y2) + Math.abs(z1 - z2)) / 2;
  }

  function getHexCoords(r, c, rows, cols) {
    const dirs = (r & 1) === 1 ? HEX_NEIGHBORS_ODD : HEX_NEIGHBORS_EVEN;
    const out = [];
    for (let i = 0; i < dirs.length; i += 1) {
      const nr = r + dirs[i][0];
      const nc = c + dirs[i][1];
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        out.push([nr, nc]);
      }
    }
    return out;
  }

  function ensureEndpointsClear(grid, start, goal, geometry, checkpoints) {
    const rows = grid.length;
    const cols = grid[0].length;
    const isHex = geometry === 'hex';
    const clearCell = (r, c) => {
      if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c] === 1) {
        grid[r][c] = 0;
      }
    };
    const clearPoint = (pt) => {
      if (!pt) return;
      if (pt.r >= 0 && pt.r < rows && pt.c >= 0 && pt.c < cols) {
        grid[pt.r][pt.c] = 0;
      }
      const neighbors = isHex
        ? getHexCoords(pt.r, pt.c, rows, cols)
        : [
            [pt.r - 1, pt.c],
            [pt.r + 1, pt.c],
            [pt.r, pt.c - 1],
            [pt.r, pt.c + 1],
          ];
      let openCount = 0;
      neighbors.forEach(([nr, nc]) => {
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] !== 1) openCount += 1;
      });
      if (openCount === 0) {
        neighbors.slice(0, 2).forEach(([nr, nc]) => clearCell(nr, nc));
      }
    };
    clearPoint(start);
    if (Array.isArray(checkpoints)) {
      checkpoints.forEach(clearPoint);
    }
    clearPoint(goal);
  }

  function addBraids(grid, probability) {
    const rows = grid.length;
    const cols = grid[0].length;
    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        if (grid[r][c] !== 1) continue;
        const vert = grid[r - 1][c] !== 1 && grid[r + 1][c] !== 1;
        const horiz = grid[r][c - 1] !== 1 && grid[r][c + 1] !== 1;
        if ((vert || horiz) && Math.random() < probability) {
          grid[r][c] = 0;
        }
      }
    }
  }

  function addHexBraids(grid, probability) {
    const rows = grid.length;
    const cols = grid[0].length;
    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        if (grid[r][c] !== 1) continue;
        const nbrs = getHexCoords(r, c, rows, cols);
        let open = 0;
        for (let i = 0; i < nbrs.length; i += 1) {
          if (grid[nbrs[i][0]][nbrs[i][1]] !== 1) open += 1;
        }
        if (open >= 2 && open <= 4 && Math.random() < probability) {
          grid[r][c] = 0;
        }
      }
    }
  }

  function countOpenHexNeighbors(grid, r, c) {
    const nbrs = getHexCoords(r, c, grid.length, grid[0].length);
    let open = 0;
    for (let i = 0; i < nbrs.length; i += 1) {
      if (grid[nbrs[i][0]][nbrs[i][1]] !== 1) open += 1;
    }
    return open;
  }

  function generateHexBacktracker(rows, cols) {
    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) grid[r] = new Array(cols).fill(1);
    const sr = Math.min(1, rows - 1);
    const sc = Math.min(1, cols - 1);
    grid[sr][sc] = 0;
    const stack = [[sr, sc]];

    while (stack.length) {
      const [r, c] = stack[stack.length - 1];
      const nbrs = shuffle(getHexCoords(r, c, rows, cols));
      let carved = false;
      for (let i = 0; i < nbrs.length; i += 1) {
        const [nr, nc] = nbrs[i];
        if (nr <= 0 || nr >= rows - 1 || nc <= 0 || nc >= cols - 1) continue;
        if (grid[nr][nc] !== 1) continue;
        if (countOpenHexNeighbors(grid, nr, nc) <= 1) {
          grid[nr][nc] = 0;
          stack.push([nr, nc]);
          carved = true;
          break;
        }
      }
      if (!carved) stack.pop();
    }
    addHexBraids(grid, 0.09);
    return grid;
  }

  function generateHexPrim(rows, cols) {
    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) grid[r] = new Array(cols).fill(1);
    const sr = Math.min(1, rows - 1);
    const sc = Math.min(1, cols - 1);
    grid[sr][sc] = 0;
    const frontier = [];

    const pushNbrs = (r, c) => {
      const nbrs = getHexCoords(r, c, rows, cols);
      for (let i = 0; i < nbrs.length; i += 1) {
        const [nr, nc] = nbrs[i];
        if (nr <= 0 || nr >= rows - 1 || nc <= 0 || nc >= cols - 1) continue;
        if (grid[nr][nc] === 1) frontier.push([nr, nc]);
      }
    };
    pushNbrs(sr, sc);

    while (frontier.length) {
      const idx = Math.floor(Math.random() * frontier.length);
      const [nr, nc] = frontier.splice(idx, 1)[0];
      if (grid[nr][nc] !== 1) continue;
      if (countOpenHexNeighbors(grid, nr, nc) <= 1) {
        grid[nr][nc] = 0;
        pushNbrs(nr, nc);
      }
    }
    addHexBraids(grid, 0.09);
    return grid;
  }

  function generateHexDivision(rows, cols) {
    const grid = createEmptyGrid(rows, cols);
    for (let r = 0; r < rows; r += 1) {
      grid[r][0] = 1;
      grid[r][cols - 1] = 1;
    }
    for (let c = 0; c < cols; c += 1) {
      grid[0][c] = 1;
      grid[rows - 1][c] = 1;
    }
    const bandCount = Math.max(4, Math.min(10, Math.floor(cols / 9)));
    for (let b = 1; b <= bandCount; b += 1) {
      const col = Math.floor((cols * b) / (bandCount + 1));
      if (col <= 1 || col >= cols - 2) continue;
      const doorA = 1 + Math.floor(Math.random() * Math.max(1, Math.floor((rows - 2) / 2)));
      const doorB = Math.min(rows - 2, doorA + 2 + Math.floor(Math.random() * Math.max(1, Math.floor((rows - 2) / 2))));
      for (let r = 1; r < rows - 1; r += 1) {
        if (r === doorA || r === doorB) continue;
        grid[r][col] = 1;
      }
    }
    const rowBand = Math.floor(rows / 2);
    if (rowBand > 2 && rowBand < rows - 3) {
      for (let c = 1; c < cols - 1; c += 1) {
        if (c % 5 === 2 || c % 5 === 3) continue;
        grid[rowBand][c] = 1;
      }
    }
    return grid;
  }

  function generateHexWeighted(rows, cols) {
    const grid = createEmptyGrid(rows, cols);
    const midC = Math.floor(cols / 2);
    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        const distCenter = Math.abs(c - midC);
        if (distCenter <= Math.max(2, Math.floor(cols * 0.14)) && r >= 2 && r <= rows - 3) {
          const rnd = Math.random();
          if (rnd < 0.25) grid[r][c] = 4; // pantano
          else if (rnd < 0.72) grid[r][c] = 2; // lodo
        } else if (Math.random() < 0.19) {
          grid[r][c] = 1;
        } else {
          const rnd = Math.random();
          if (rnd < 0.12) grid[r][c] = 3; // arena
          else if (rnd < 0.2) grid[r][c] = 2;
        }
      }
    }
    for (let p = 0; p < 4; p += 1) {
      const cr = 2 + Math.floor(Math.random() * Math.max(1, rows - 4));
      const cc = 3 + Math.floor(Math.random() * Math.max(1, cols - 6));
      const patchVal = p === 0 ? 4 : (p % 2 === 0 ? 3 : 2);
      if (cr >= 0 && cr < rows && cc >= 0 && cc < cols && grid[cr][cc] === 0) {
        grid[cr][cc] = patchVal;
      }
      const nbrs = getHexCoords(cr, cc, rows, cols);
      nbrs.forEach(([nr, nc]) => {
        if (grid[nr][nc] === 0) grid[nr][nc] = patchVal;
      });
    }
    return grid;
  }

  function generateBacktracker(rows, cols) {
    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) grid[r] = new Array(cols).fill(1);
    const startR = 1;
    const startC = 1;
    grid[startR][startC] = 0;
    const stack = [[startR, startC]];
    const dirs = [[-2, 0], [2, 0], [0, -2], [0, 2]];

    while (stack.length) {
      const [r, c] = stack[stack.length - 1];
      const candidates = [];
      for (let i = 0; i < dirs.length; i += 1) {
        const nr = r + dirs[i][0];
        const nc = c + dirs[i][1];
        if (nr >= 1 && nr < rows - 1 && nc >= 1 && nc < cols - 1 && grid[nr][nc] === 1) {
          candidates.push([nr, nc, r + (dirs[i][0] >> 1), c + (dirs[i][1] >> 1)]);
        }
      }
      if (!candidates.length) {
        stack.pop();
        continue;
      }
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      grid[pick[2]][pick[3]] = 0;
      grid[pick[0]][pick[1]] = 0;
      stack.push([pick[0], pick[1]]);
    }
    addBraids(grid, 0.14);
    return grid;
  }

  function generatePrim(rows, cols) {
    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) grid[r] = new Array(cols).fill(1);
    const frontier = [];
    const sr = 1;
    const sc = 1;
    grid[sr][sc] = 0;

    const addWalls = (r, c) => {
      [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 1 && nr < rows - 1 && nc >= 1 && nc < cols - 1 && grid[nr][nc] === 1) {
          frontier.push([nr, nc, r + (dr >> 1), c + (dc >> 1)]);
        }
      });
    };
    addWalls(sr, sc);

    while (frontier.length) {
      const idx = Math.floor(Math.random() * frontier.length);
      const [nr, nc, wr, wc] = frontier.splice(idx, 1)[0];
      if (grid[nr][nc] === 1) {
        grid[wr][wc] = 0;
        grid[nr][nc] = 0;
        addWalls(nr, nc);
      }
    }
    addBraids(grid, 0.12);
    return grid;
  }

  function generateDivision(rows, cols) {
    const grid = createEmptyGrid(rows, cols);
    for (let r = 0; r < rows; r += 1) {
      grid[r][0] = 1;
      grid[r][cols - 1] = 1;
    }
    for (let c = 0; c < cols; c += 1) {
      grid[0][c] = 1;
      grid[rows - 1][c] = 1;
    }

    const divide = (rMin, rMax, cMin, cMax) => {
      const h = rMax - rMin + 1;
      const w = cMax - cMin + 1;
      if (h < 3 || w < 3) return;
      const horizontal = h > w ? true : (w > h ? false : Math.random() < 0.5);

      if (horizontal) {
        const possibleRows = [];
        for (let r = rMin + 1; r <= rMax - 1; r += 2) possibleRows.push(r);
        if (!possibleRows.length) return;
        const wallR = possibleRows[Math.floor(Math.random() * possibleRows.length)];
        const possibleDoors = [];
        for (let c = cMin; c <= cMax; c += 2) possibleDoors.push(c);
        const doorC = possibleDoors[Math.floor(Math.random() * possibleDoors.length)];
        for (let c = cMin; c <= cMax; c += 1) {
          if (c !== doorC) grid[wallR][c] = 1;
        }
        divide(rMin, wallR - 1, cMin, cMax);
        divide(wallR + 1, rMax, cMin, cMax);
      } else {
        const possibleCols = [];
        for (let c = cMin + 1; c <= cMax - 1; c += 2) possibleCols.push(c);
        if (!possibleCols.length) return;
        const wallC = possibleCols[Math.floor(Math.random() * possibleCols.length)];
        const possibleDoors = [];
        for (let r = rMin; r <= rMax; r += 2) possibleDoors.push(r);
        const doorR = possibleDoors[Math.floor(Math.random() * possibleDoors.length)];
        for (let r = rMin; r <= rMax; r += 1) {
          if (r !== doorR) grid[r][wallC] = 1;
        }
        divide(rMin, rMax, cMin, wallC - 1);
        divide(rMin, rMax, wallC + 1, cMax);
      }
    };

    divide(1, rows - 2, 1, cols - 2);
    addBraids(grid, 0.08);
    return grid;
  }

  function generateWeighted(rows, cols) {
    const grid = createEmptyGrid(rows, cols);
    const midC = Math.floor(cols / 2);
    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        const distCenter = Math.abs(c - midC);
        if (distCenter <= Math.max(2, Math.floor(cols * 0.14)) && r >= 2 && r <= rows - 3) {
          const rnd = Math.random();
          if (rnd < 0.24) grid[r][c] = 4; // pantano
          else if (rnd < 0.72) grid[r][c] = 2; // lodo
        } else if (Math.random() < 0.2) {
          grid[r][c] = 1;
        } else {
          const rnd = Math.random();
          if (rnd < 0.12) grid[r][c] = 3; // arena
          else if (rnd < 0.2) grid[r][c] = 2;
        }
      }
    }
    for (let p = 0; p < 4; p += 1) {
      const cr = 2 + Math.floor(Math.random() * Math.max(1, rows - 4));
      const cc = 3 + Math.floor(Math.random() * Math.max(1, cols - 6));
      const patchVal = p === 0 ? 4 : (p % 2 === 0 ? 3 : 2);
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === 0 && dr * dr + dc * dc <= 5) {
            grid[nr][nc] = patchVal;
          }
        }
      }
    }
    return grid;
  }

  function generateMaze(type, rows, cols, start, goal, geometry) {
    const geom = geometry === 'hex' ? 'hex' : 'square';
    let grid;
    if (geom === 'hex') {
      if (type === 'prim') grid = generateHexPrim(rows, cols);
      else if (type === 'division') grid = generateHexDivision(rows, cols);
      else if (type === 'weighted') grid = generateHexWeighted(rows, cols);
      else grid = generateHexBacktracker(rows, cols);
    } else {
      if (type === 'prim') grid = generatePrim(rows, cols);
      else if (type === 'division') grid = generateDivision(rows, cols);
      else if (type === 'weighted') grid = generateWeighted(rows, cols);
      else grid = generateBacktracker(rows, cols);
    }
    ensureEndpointsClear(grid, start, goal, geom);
    return grid;
  }

  function heuristic(r1, c1, r2, c2, allowDiagonals, geometry) {
    if (geometry === 'hex') {
      return hexDistance(r1, c1, r2, c2);
    }
    const dr = Math.abs(r1 - r2);
    const dc = Math.abs(c1 - c2);
    if (allowDiagonals) {
      return (dr + dc) + (Math.SQRT2 - 2) * Math.min(dr, dc);
    }
    return dr + dc;
  }

  function getNeighbors(r, c, rows, cols, grid, allowDiagonals, geometry) {
    if (geometry === 'hex') {
      const dirs = (r & 1) === 1 ? HEX_NEIGHBORS_ODD : HEX_NEIGHBORS_EVEN;
      const out = [];
      for (let i = 0; i < dirs.length; i += 1) {
        const nr = r + dirs[i][0];
        const nc = c + dirs[i][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (grid[nr][nc] === 1) continue;
        out.push([nr, nc, 1]);
      }
      return out;
    }

    const dirs = [
      [-1, 0, 1],
      [0, 1, 1],
      [1, 0, 1],
      [0, -1, 1],
    ];
    if (allowDiagonals) {
      dirs.push(
        [-1, 1, Math.SQRT2],
        [1, 1, Math.SQRT2],
        [1, -1, Math.SQRT2],
        [-1, -1, Math.SQRT2]
      );
    }
    const out = [];
    for (let i = 0; i < dirs.length; i += 1) {
      const nr = r + dirs[i][0];
      const nc = c + dirs[i][1];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (grid[nr][nc] === 1) continue;
      if (allowDiagonals && dirs[i][0] !== 0 && dirs[i][1] !== 0) {
        if (grid[r][nc] === 1 && grid[nr][c] === 1) continue;
      }
      out.push([nr, nc, dirs[i][2]]);
    }
    return out;
  }

  function stitchBidirectionalPath(meetKey, startK, goalK, cameF, cameB, cols) {
    const first = [];
    let cur = meetKey;
    while (cur !== -1) {
      first.push({ r: Math.floor(cur / cols), c: cur % cols });
      if (cur === startK) break;
      cur = cameF[cur];
    }
    first.reverse();

    const second = [];
    let nxt = cameB[meetKey];
    while (nxt !== -1) {
      second.push({ r: Math.floor(nxt / cols), c: nxt % cols });
      if (nxt === goalK) break;
      nxt = cameB[nxt];
    }
    return first.concat(second);
  }

  function computeSingleSegment(algoId, grid, start, goal, useDiag, geom, terrainCosts) {
    const rows = grid.length;
    const cols = grid[0].length;
    const total = rows * cols;
    const key = (r, c) => r * cols + c;
    const startK = key(start.r, start.c);
    const goalK = key(goal.r, goal.c);

    const cameFrom = new Int32Array(total).fill(-1);
    const visited = new Uint8Array(total);
    const gScore = new Float64Array(total).fill(Infinity);
    const events = [];
    let visitedCount = 0;
    let found = false;
    let meetingPoint = null;
    let path = [];
    let maxFrontier = 0;
    let generatedCount = 0;
    const frontierTrace = [];

    const cellWeight = (r, c) => getCellWeight(grid[r][c], terrainCosts);

    if (startK === goalK) {
      found = true;
      path = [{ r: start.r, c: start.c }];
      maxFrontier = 1;
      events.push({ type: 'visit', r: start.r, c: start.c, side: 'f', q: 1, g: 0, h: 0, f: 0, p: -1 });
      frontierTrace.push(1);
      visitedCount = 1;
    } else if (algoId === 'bi_bfs') {
      const qF = [startK];
      const qB = [goalK];
      let headF = 0;
      let headB = 0;
      const seenF = new Uint8Array(total);
      const seenB = new Uint8Array(total);
      const cameF = new Int32Array(total).fill(-1);
      const cameB = new Int32Array(total).fill(-1);
      const depthF = new Int32Array(total);
      const depthB = new Int32Array(total);
      seenF[startK] = 1;
      seenB[goalK] = 1;
      let meetKey = -1;

      events.push({ type: 'frontier', r: start.r, c: start.c, side: 'f', g: 0, h: null, f: 0, p: -1 });
      events.push({ type: 'frontier', r: goal.r, c: goal.c, side: 'b', g: 0, h: null, f: 0, p: -1 });
      maxFrontier = 2;

      while (headF < qF.length && headB < qB.length && meetKey === -1) {
        const expandForward = (qF.length - headF) <= (qB.length - headB);
        if (expandForward) {
          const levelEnd = qF.length;
          while (headF < levelEnd && meetKey === -1) {
            const curK = qF[headF++];
            const r = Math.floor(curK / cols);
            const c = curK % cols;
            const qNow = (qF.length - headF) + (qB.length - headB);
            if (qNow > maxFrontier) maxFrontier = qNow;
            events.push({ type: 'visit', r, c, side: 'f', q: qNow, g: depthF[curK], h: null, f: depthF[curK], p: cameF[curK] });
            frontierTrace.push(qNow);
            visitedCount += 1;
            const nbrs = getNeighbors(r, c, rows, cols, grid, useDiag, geom);
            for (let i = 0; i < nbrs.length; i += 1) {
              const [nr, nc] = nbrs[i];
              const nk = key(nr, nc);
              if (seenF[nk]) continue;
              seenF[nk] = 1;
              cameF[nk] = curK;
              depthF[nk] = depthF[curK] + 1;
              if (seenB[nk]) {
                meetKey = nk;
                break;
              }
              qF.push(nk);
              generatedCount += 1;
              const qAfter = (qF.length - headF) + (qB.length - headB);
              if (qAfter > maxFrontier) maxFrontier = qAfter;
              events.push({ type: 'frontier', r: nr, c: nc, side: 'f', g: depthF[nk], h: null, f: depthF[nk], p: curK });
            }
          }
        } else {
          const levelEnd = qB.length;
          while (headB < levelEnd && meetKey === -1) {
            const curK = qB[headB++];
            const r = Math.floor(curK / cols);
            const c = curK % cols;
            const qNow = (qF.length - headF) + (qB.length - headB);
            if (qNow > maxFrontier) maxFrontier = qNow;
            events.push({ type: 'visit', r, c, side: 'b', q: qNow, g: depthB[curK], h: null, f: depthB[curK], p: cameB[curK] });
            frontierTrace.push(qNow);
            visitedCount += 1;
            const nbrs = getNeighbors(r, c, rows, cols, grid, useDiag, geom);
            for (let i = 0; i < nbrs.length; i += 1) {
              const [nr, nc] = nbrs[i];
              const nk = key(nr, nc);
              if (seenB[nk]) continue;
              seenB[nk] = 1;
              cameB[nk] = curK;
              depthB[nk] = depthB[curK] + 1;
              if (seenF[nk]) {
                meetKey = nk;
                break;
              }
              qB.push(nk);
              generatedCount += 1;
              const qAfter = (qF.length - headF) + (qB.length - headB);
              if (qAfter > maxFrontier) maxFrontier = qAfter;
              events.push({ type: 'frontier', r: nr, c: nc, side: 'b', g: depthB[nk], h: null, f: depthB[nk], p: curK });
            }
          }
        }
      }

      if (meetKey !== -1) {
        found = true;
        meetingPoint = { r: Math.floor(meetKey / cols), c: meetKey % cols };
        path = stitchBidirectionalPath(meetKey, startK, goalK, cameF, cameB, cols);
      }
    } else if (algoId === 'bi_astar') {
      let seq = 0;
      const cmp = (a, b) => (a.f !== b.f ? a.f - b.f : a.h !== b.h ? a.h - b.h : a.seq - b.seq);
      const heapF = new MinHeap(cmp);
      const heapB = new MinHeap(cmp);
      const gF = new Float64Array(total).fill(Infinity);
      const gB = new Float64Array(total).fill(Infinity);
      const closedF = new Uint8Array(total);
      const closedB = new Uint8Array(total);
      const cameF = new Int32Array(total).fill(-1);
      const cameB = new Int32Array(total).fill(-1);

      const hStart = heuristic(start.r, start.c, goal.r, goal.c, useDiag, geom);
      gF[startK] = 0;
      gB[goalK] = 0;
      heapF.push({ k: startK, r: start.r, c: start.c, g: 0, h: hStart, f: hStart, seq: seq++ });
      heapB.push({ k: goalK, r: goal.r, c: goal.c, g: 0, h: hStart, f: hStart, seq: seq++ });
      events.push({ type: 'frontier', r: start.r, c: start.c, side: 'f', g: 0, h: r2(hStart), f: r2(hStart), p: -1 });
      events.push({ type: 'frontier', r: goal.r, c: goal.c, side: 'b', g: 0, h: r2(hStart), f: r2(hStart), p: -1 });
      maxFrontier = 2;

      let bestMu = Infinity;
      let meetKey = -1;

      while (heapF.size > 0 && heapB.size > 0) {
        const topF = heapF.peek();
        const topB = heapB.peek();
        if (meetKey !== -1 && Math.min(topF.f, topB.f) >= bestMu) {
          break;
        }

        const expandForward = topF.f <= topB.f;
        if (expandForward) {
          const cur = heapF.pop();
          if (closedF[cur.k]) continue;
          closedF[cur.k] = 1;
          const qNow = heapF.size + heapB.size;
          if (qNow > maxFrontier) maxFrontier = qNow;
          events.push({ type: 'visit', r: cur.r, c: cur.c, side: 'f', q: qNow, g: r2(cur.g), h: r2(cur.h), f: r2(cur.f), p: cur.k === startK ? -1 : cameF[cur.k] });
          frontierTrace.push(qNow);
          visitedCount += 1;

          if (gB[cur.k] < Infinity && cur.g + gB[cur.k] < bestMu) {
            bestMu = cur.g + gB[cur.k];
            meetKey = cur.k;
          }

          const nbrs = getNeighbors(cur.r, cur.c, rows, cols, grid, useDiag, geom);
          for (let i = 0; i < nbrs.length; i += 1) {
            const [nr, nc, stepDist] = nbrs[i];
            const nk = key(nr, nc);
            if (closedF[nk]) continue;
            // Forward edge cur -> nk enters nk
            const tentativeG = cur.g + stepDist * cellWeight(nr, nc);
            if (tentativeG < gF[nk]) {
              gF[nk] = tentativeG;
              cameF[nk] = cur.k;
              const h = heuristic(nr, nc, goal.r, goal.c, useDiag, geom);
              heapF.push({ k: nk, r: nr, c: nc, g: tentativeG, h, f: tentativeG + h, seq: seq++ });
              generatedCount += 1;
              const qAfter = heapF.size + heapB.size;
              if (qAfter > maxFrontier) maxFrontier = qAfter;
              events.push({ type: 'frontier', r: nr, c: nc, side: 'f', g: r2(tentativeG), h: r2(h), f: r2(tentativeG + h), p: cur.k });
              if (gB[nk] < Infinity && tentativeG + gB[nk] < bestMu) {
                bestMu = tentativeG + gB[nk];
                meetKey = nk;
              }
            }
          }
        } else {
          const cur = heapB.pop();
          if (closedB[cur.k]) continue;
          closedB[cur.k] = 1;
          const qNow = heapF.size + heapB.size;
          if (qNow > maxFrontier) maxFrontier = qNow;
          events.push({ type: 'visit', r: cur.r, c: cur.c, side: 'b', q: qNow, g: r2(cur.g), h: r2(cur.h), f: r2(cur.f), p: cur.k === goalK ? -1 : cameB[cur.k] });
          frontierTrace.push(qNow);
          visitedCount += 1;

          if (gF[cur.k] < Infinity && gF[cur.k] + cur.g < bestMu) {
            bestMu = gF[cur.k] + cur.g;
            meetKey = cur.k;
          }

          const nbrs = getNeighbors(cur.r, cur.c, rows, cols, grid, useDiag, geom);
          for (let i = 0; i < nbrs.length; i += 1) {
            const [nr, nc, stepDist] = nbrs[i];
            const nk = key(nr, nc);
            if (closedB[nk]) continue;
            // Backward step cur -> nk corresponds to forward edge nk -> cur (enters cur)
            const tentativeG = cur.g + stepDist * cellWeight(cur.r, cur.c);
            if (tentativeG < gB[nk]) {
              gB[nk] = tentativeG;
              cameB[nk] = cur.k;
              const h = heuristic(nr, nc, start.r, start.c, useDiag, geom);
              heapB.push({ k: nk, r: nr, c: nc, g: tentativeG, h, f: tentativeG + h, seq: seq++ });
              generatedCount += 1;
              const qAfter = heapF.size + heapB.size;
              if (qAfter > maxFrontier) maxFrontier = qAfter;
              events.push({ type: 'frontier', r: nr, c: nc, side: 'b', g: r2(tentativeG), h: r2(h), f: r2(tentativeG + h), p: cur.k });
              if (gF[nk] < Infinity && gF[nk] + tentativeG < bestMu) {
                bestMu = gF[nk] + tentativeG;
                meetKey = nk;
              }
            }
          }
        }
      }

      if (meetKey !== -1) {
        found = true;
        meetingPoint = { r: Math.floor(meetKey / cols), c: meetKey % cols };
        path = stitchBidirectionalPath(meetKey, startK, goalK, cameF, cameB, cols);
      }
    } else if (algoId === 'bfs') {
      const queue = [startK];
      let head = 0;
      const depth = new Int32Array(total);
      visited[startK] = 1;
      events.push({ type: 'frontier', r: start.r, c: start.c, side: 'f', g: 0, h: null, f: 0, p: -1 });
      maxFrontier = 1;

      while (head < queue.length) {
        const curK = queue[head++];
        const r = Math.floor(curK / cols);
        const c = curK % cols;
        const qNow = queue.length - head;
        if (qNow > maxFrontier) maxFrontier = qNow;
        events.push({ type: 'visit', r, c, side: 'f', q: qNow, g: depth[curK], h: null, f: depth[curK], p: cameFrom[curK] });
        frontierTrace.push(qNow);
        visitedCount += 1;
        if (curK === goalK) {
          found = true;
          break;
        }
        const nbrs = getNeighbors(r, c, rows, cols, grid, useDiag, geom);
        for (let i = 0; i < nbrs.length; i += 1) {
          const [nr, nc] = nbrs[i];
          const nk = key(nr, nc);
          if (visited[nk]) continue;
          visited[nk] = 1;
          cameFrom[nk] = curK;
          depth[nk] = depth[curK] + 1;
          queue.push(nk);
          generatedCount += 1;
          const qAfter = queue.length - head;
          if (qAfter > maxFrontier) maxFrontier = qAfter;
          events.push({ type: 'frontier', r: nr, c: nc, side: 'f', g: depth[nk], h: null, f: depth[nk], p: curK });
        }
      }
    } else if (algoId === 'dfs') {
      const stack = [startK];
      const seen = new Uint8Array(total);
      const depth = new Int32Array(total);
      seen[startK] = 1;
      events.push({ type: 'frontier', r: start.r, c: start.c, side: 'f', g: 0, h: null, f: 0, p: -1 });
      maxFrontier = 1;

      while (stack.length) {
        const curK = stack.pop();
        if (visited[curK]) continue;
        visited[curK] = 1;
        const r = Math.floor(curK / cols);
        const c = curK % cols;
        const qNow = stack.length;
        if (qNow > maxFrontier) maxFrontier = qNow;
        events.push({ type: 'visit', r, c, side: 'f', q: qNow, g: depth[curK], h: null, f: depth[curK], p: cameFrom[curK] });
        frontierTrace.push(qNow);
        visitedCount += 1;
        if (curK === goalK) {
          found = true;
          break;
        }
        const nbrs = getNeighbors(r, c, rows, cols, grid, useDiag, geom);
        for (let i = nbrs.length - 1; i >= 0; i -= 1) {
          const [nr, nc] = nbrs[i];
          const nk = key(nr, nc);
          if (visited[nk]) continue;
          if (!seen[nk]) {
            seen[nk] = 1;
            cameFrom[nk] = curK;
            depth[nk] = depth[curK] + 1;
          }
          stack.push(nk);
          generatedCount += 1;
          if (stack.length > maxFrontier) maxFrontier = stack.length;
          events.push({ type: 'frontier', r: nr, c: nc, side: 'f', g: depth[nk], h: null, f: depth[nk], p: cameFrom[nk] });
        }
      }
    } else {
      // Weighted / heuristic priority queue: astar, dijkstra, greedy
      let seq = 0;
      const heap = new MinHeap((a, b) => (a.f !== b.f ? a.f - b.f : a.h !== b.h ? a.h - b.h : a.seq - b.seq));
      const h0 = heuristic(start.r, start.c, goal.r, goal.c, useDiag, geom);
      const h0Emit = algoId === 'dijkstra' ? 0 : h0;
      const f0Emit = algoId === 'dijkstra' ? 0 : (algoId === 'greedy' ? h0 : h0);
      gScore[startK] = 0;
      heap.push({
        k: startK,
        r: start.r,
        c: start.c,
        g: 0,
        h: h0Emit,
        f: f0Emit,
        seq: seq++,
      });
      events.push({ type: 'frontier', r: start.r, c: start.c, side: 'f', g: 0, h: r2(h0Emit), f: r2(f0Emit), p: -1 });
      maxFrontier = 1;

      while (heap.size) {
        const cur = heap.pop();
        if (visited[cur.k]) continue;
        visited[cur.k] = 1;
        const qNow = heap.size;
        if (qNow > maxFrontier) maxFrontier = qNow;
        events.push({ type: 'visit', r: cur.r, c: cur.c, side: 'f', q: qNow, g: r2(cur.g), h: r2(cur.h), f: r2(cur.f), p: cur.k === startK ? -1 : cameFrom[cur.k] });
        frontierTrace.push(qNow);
        visitedCount += 1;
        if (cur.k === goalK) {
          found = true;
          break;
        }
        const nbrs = getNeighbors(cur.r, cur.c, rows, cols, grid, useDiag, geom);
        for (let i = 0; i < nbrs.length; i += 1) {
          const [nr, nc, stepDist] = nbrs[i];
          const nk = key(nr, nc);
          if (visited[nk]) continue;
          const tentativeG = cur.g + stepDist * cellWeight(nr, nc);
          if (algoId === 'greedy') {
            if (cameFrom[nk] === -1 && nk !== startK) {
              cameFrom[nk] = cur.k;
              const h = heuristic(nr, nc, goal.r, goal.c, useDiag, geom);
              heap.push({ k: nk, r: nr, c: nc, g: tentativeG, h, f: h, seq: seq++ });
              generatedCount += 1;
              if (heap.size > maxFrontier) maxFrontier = heap.size;
              events.push({ type: 'frontier', r: nr, c: nc, side: 'f', g: r2(tentativeG), h: r2(h), f: r2(h), p: cur.k });
            }
          } else if (tentativeG < gScore[nk]) {
            gScore[nk] = tentativeG;
            cameFrom[nk] = cur.k;
            const h = algoId === 'astar' ? heuristic(nr, nc, goal.r, goal.c, useDiag, geom) : 0;
            const f = tentativeG + h;
            heap.push({ k: nk, r: nr, c: nc, g: tentativeG, h, f, seq: seq++ });
            generatedCount += 1;
            if (heap.size > maxFrontier) maxFrontier = heap.size;
            events.push({ type: 'frontier', r: nr, c: nc, side: 'f', g: r2(tentativeG), h: r2(h), f: r2(f), p: cur.k });
          }
        }
      }
    }

    if (found && path.length === 0) {
      let cur = goalK;
      while (cur !== -1) {
        const r = Math.floor(cur / cols);
        const c = cur % cols;
        path.push({ r, c });
        if (cur === startK) break;
        cur = cameFrom[cur];
      }
      path.reverse();
    }

    let pathCost = 0;
    if (found) {
      for (let i = 1; i < path.length; i += 1) {
        const prev = path[i - 1];
        const curr = path[i];
        const diag = prev.r !== curr.r && prev.c !== curr.c;
        const dist = geom === 'hex' ? 1 : (diag ? Math.SQRT2 : 1);
        pathCost += dist * cellWeight(curr.r, curr.c);
      }
    }

    return {
      events,
      path,
      found,
      meetingPoint,
      visitedCount,
      pathCost,
      maxFrontier,
      generatedCount,
      frontierTrace,
    };
  }

  function computeTrace(algoId, grid, start, goal, allowDiagonals, geometry, options) {
    const t0 = nowMs();
    const geom = geometry === 'hex' ? 'hex' : 'square';
    const useDiag = geom === 'hex' ? false : Boolean(allowDiagonals);
    const rows = grid.length;
    const cols = grid[0].length;
    const opts = options && typeof options === 'object' ? options : {};
    const terrainCosts = sanitizeTerrainCosts(opts.terrainCosts);

    const rawCps = Array.isArray(opts.checkpoints) ? opts.checkpoints : [];
    const validCps = [];
    for (let i = 0; i < rawCps.length && validCps.length < MAX_CHECKPOINTS; i += 1) {
      const cp = rawCps[i];
      if (!cp || !Number.isInteger(cp.r) || !Number.isInteger(cp.c)) continue;
      if (cp.r < 0 || cp.r >= rows || cp.c < 0 || cp.c >= cols) continue;
      if (grid[cp.r][cp.c] === 1) continue;
      validCps.push({ r: cp.r, c: cp.c });
    }

    const waypoints = [start];
    validCps.forEach((cp) => {
      const prev = waypoints[waypoints.length - 1];
      if (prev.r !== cp.r || prev.c !== cp.c) waypoints.push(cp);
    });
    const lastWp = waypoints[waypoints.length - 1];
    if (lastWp.r !== goal.r || lastWp.c !== goal.c) waypoints.push(goal);

    const allEvents = [];
    const fullPath = [];
    const segmentPaths = [];
    const meetingPoints = [];
    const allFrontierTrace = [];
    let totalVisited = 0;
    let totalGenerated = 0;
    let maxFrontier = 0;
    let totalCost = 0;
    let found = true;
    let failedSegment = -1;

    for (let s = 0; s < waypoints.length - 1; s += 1) {
      if (s > 0) {
        allEvents.push({
          type: 'segment_start',
          segment: s,
          prevPath: segmentPaths[s - 1] || [],
        });
      }
      const leg = computeSingleSegment(algoId, grid, waypoints[s], waypoints[s + 1], useDiag, geom, terrainCosts);
      for (let i = 0; i < leg.events.length; i += 1) allEvents.push(leg.events[i]);
      if (Array.isArray(leg.frontierTrace)) {
        for (let i = 0; i < leg.frontierTrace.length; i += 1) allFrontierTrace.push(leg.frontierTrace[i]);
      }
      totalVisited += leg.visitedCount;
      totalGenerated += leg.generatedCount || 0;
      if ((leg.maxFrontier || 0) > maxFrontier) maxFrontier = leg.maxFrontier || 0;
      if (leg.meetingPoint) meetingPoints.push(leg.meetingPoint);
      if (!leg.found) {
        found = false;
        failedSegment = s;
        break;
      }
      segmentPaths.push(leg.path);
      totalCost += leg.pathCost;
      for (let i = (s === 0 ? 0 : 1); i < leg.path.length; i += 1) {
        fullPath.push(leg.path[i]);
      }
    }

    const computeMs = Math.round((nowMs() - t0) * 1000) / 1000;
    const pathLength = found && fullPath.length > 0 ? fullPath.length - 1 : 0;
    const branchingFactor = totalVisited > 0 ? Math.round((totalGenerated / totalVisited) * 100) / 100 : 0;
    const effectiveBranching = found && pathLength > 0 ? computeEffectiveBranching(totalVisited, pathLength) : null;
    const efficiencyPct = found && pathLength > 0 && totalVisited > 0
      ? Math.min(100, Math.round((pathLength / totalVisited) * 1000) / 10)
      : 0;
    const frontierSamples = downsampleSeries(allFrontierTrace, 48);

    return {
      algoId,
      geometry: geom,
      events: allEvents,
      path: found ? fullPath : [],
      segmentPaths,
      found,
      failedSegment,
      meetingPoint: meetingPoints.length ? meetingPoints[meetingPoints.length - 1] : null,
      meetingPoints,
      visitedCount: totalVisited,
      pathLength,
      pathCost: found ? Math.round(totalCost * 10) / 10 : 0,
      checkpointsCount: validCps.length,
      computeMs,
      maxFrontier,
      generatedCount: totalGenerated,
      branchingFactor,
      effectiveBranching,
      efficiencyPct,
      frontierSamples,
    };
  }

  return {
    ALGO_ORDER,
    ALGO_META,
    DEFAULT_TERRAIN_COSTS,
    TERRAIN_META,
    MAX_CHECKPOINTS,
    HEX_NEIGHBORS_EVEN,
    HEX_NEIGHBORS_ODD,
    sanitizeTerrainCosts,
    getCellWeight,
    hexDistance,
    getHexCoords,
    getNeighbors,
    createEmptyGrid,
    generateMaze,
    computeTrace,
    computeEffectiveBranching,
    ensureEndpointsClear,
    shuffle,
  };
})();
