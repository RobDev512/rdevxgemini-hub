/**
 * =========================================================================
 * CARRERA DE ALGORITMOS EN LABERINTOS · MOTOR PURO (window.PATH_ALGO)
 * - Celdas: 0 = libre (costo 1), 1 = muro, 2 = lodo / terreno pesado (costo 5)
 * - Algoritmos: A*, Dijkstra, BFS, Greedy Best-First y DFS
 * - Generadores: Backtracker, Prim, División Recursiva y Terreno con Lodo ×5
 * =========================================================================
 */
window.PATH_ALGO = (function () {
  'use strict';

  const ALGO_ORDER = ['astar', 'dijkstra', 'bfs', 'greedy', 'dfs'];

  const ALGO_META = {
    astar: {
      id: 'astar',
      name: 'A* (Estrella)',
      short: 'A*',
      color: '#22d3ee',
      visitedColor: 'rgba(34, 211, 238, 0.28)',
      frontierColor: 'rgba(103, 232, 249, 0.72)',
      weighted: true,
      optimal: true,
      desc: 'Combina costo real + heurística hacia la meta. Rápido y óptimo incluso con lodo ×5.',
    },
    dijkstra: {
      id: 'dijkstra',
      name: 'Dijkstra',
      short: 'Dijkstra',
      color: '#818cf8',
      visitedColor: 'rgba(129, 140, 248, 0.28)',
      frontierColor: 'rgba(165, 180, 252, 0.72)',
      weighted: true,
      optimal: true,
      desc: 'Expande por menor costo acumulado. Garantiza el camino óptimo, aunque visita más nodos.',
    },
    bfs: {
      id: 'bfs',
      name: 'BFS (Amplitud)',
      short: 'BFS',
      color: '#34d399',
      visitedColor: 'rgba(52, 211, 153, 0.26)',
      frontierColor: 'rgba(110, 231, 183, 0.72)',
      weighted: false,
      optimal: true,
      desc: 'Explora por capas. Óptimo sin pesos, pero ignora el costo ×5 del lodo.',
    },
    greedy: {
      id: 'greedy',
      name: 'Greedy Best-First',
      short: 'Greedy',
      color: '#f472b6',
      visitedColor: 'rgba(244, 114, 182, 0.26)',
      frontierColor: 'rgba(249, 168, 212, 0.72)',
      weighted: false,
      optimal: false,
      desc: 'Solo persigue la cercanía a la meta. Velocísimo en abierto, no garantiza el óptimo.',
    },
    dfs: {
      id: 'dfs',
      name: 'DFS (Profundidad)',
      short: 'DFS',
      color: '#c084fc',
      visitedColor: 'rgba(192, 132, 252, 0.26)',
      frontierColor: 'rgba(216, 180, 254, 0.72)',
      weighted: false,
      optimal: false,
      desc: 'Avanza al fondo de cada rama como serpiente. Suele trazar rutas largas y curiosas.',
    },
  };

  class MinHeap {
    constructor(compare) {
      this.items = [];
      this.compare = compare;
    }
    get size() {
      return this.items.length;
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

  function ensureEndpointsClear(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;
    const clearCell = (r, c) => {
      if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c] === 1) {
        grid[r][c] = 0;
      }
    };
    const clearPoint = (pt) => {
      if (pt.r >= 0 && pt.r < rows && pt.c >= 0 && pt.c < cols) {
        grid[pt.r][pt.c] = 0;
      }
      const neighbors = [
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
    // Create central mud bands and scattered walls so weighted vs unweighted shines clearly
    const midC = Math.floor(cols / 2);
    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        const distCenter = Math.abs(c - midC);
        if (distCenter <= Math.max(2, Math.floor(cols * 0.14)) && r >= 2 && r <= rows - 3) {
          if (Math.random() < 0.72) grid[r][c] = 2;
        } else if (Math.random() < 0.22) {
          grid[r][c] = 1;
        } else if (Math.random() < 0.16) {
          grid[r][c] = 2;
        }
      }
    }
    // Add a couple of mud patches near random centers
    for (let p = 0; p < 4; p += 1) {
      const cr = 2 + Math.floor(Math.random() * (rows - 4));
      const cc = 3 + Math.floor(Math.random() * (cols - 6));
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === 0 && dr * dr + dc * dc <= 5) {
            grid[nr][nc] = 2;
          }
        }
      }
    }
    return grid;
  }

  function generateMaze(type, rows, cols, start, goal) {
    let grid;
    if (type === 'prim') grid = generatePrim(rows, cols);
    else if (type === 'division') grid = generateDivision(rows, cols);
    else if (type === 'weighted') grid = generateWeighted(rows, cols);
    else grid = generateBacktracker(rows, cols);
    ensureEndpointsClear(grid, start, goal);
    return grid;
  }

  function heuristic(r1, c1, r2, c2, allowDiagonals) {
    const dr = Math.abs(r1 - r2);
    const dc = Math.abs(c1 - c2);
    if (allowDiagonals) {
      // Octile distance
      return (dr + dc) + (Math.SQRT2 - 2) * Math.min(dr, dc);
    }
    return dr + dc;
  }

  function getNeighbors(r, c, rows, cols, grid, allowDiagonals) {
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
      // Avoid squeezing diagonally through two adjacent walls
      if (allowDiagonals && dirs[i][0] !== 0 && dirs[i][1] !== 0) {
        if (grid[r][nc] === 1 && grid[nr][c] === 1) continue;
      }
      out.push([nr, nc, dirs[i][2]]);
    }
    return out;
  }

  function computeTrace(algoId, grid, start, goal, allowDiagonals) {
    const t0 = performance.now();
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

    const cellWeight = (r, c) => (grid[r][c] === 2 ? 5 : 1);

    if (algoId === 'bfs') {
      const queue = [startK];
      let head = 0;
      visited[startK] = 1;
      events.push({ type: 'frontier', r: start.r, c: start.c });

      while (head < queue.length) {
        const curK = queue[head++];
        const r = Math.floor(curK / cols);
        const c = curK % cols;
        events.push({ type: 'visit', r, c });
        visitedCount += 1;
        if (curK === goalK) {
          found = true;
          break;
        }
        const nbrs = getNeighbors(r, c, rows, cols, grid, allowDiagonals);
        for (let i = 0; i < nbrs.length; i += 1) {
          const [nr, nc] = nbrs[i];
          const nk = key(nr, nc);
          if (visited[nk]) continue;
          visited[nk] = 1;
          cameFrom[nk] = curK;
          queue.push(nk);
          events.push({ type: 'frontier', r: nr, c: nc });
        }
      }
    } else if (algoId === 'dfs') {
      const stack = [startK];
      const seen = new Uint8Array(total);
      seen[startK] = 1;
      events.push({ type: 'frontier', r: start.r, c: start.c });

      while (stack.length) {
        const curK = stack.pop();
        if (visited[curK]) continue;
        visited[curK] = 1;
        const r = Math.floor(curK / cols);
        const c = curK % cols;
        events.push({ type: 'visit', r, c });
        visitedCount += 1;
        if (curK === goalK) {
          found = true;
          break;
        }
        const nbrs = getNeighbors(r, c, rows, cols, grid, allowDiagonals);
        // Push in reverse so top/right feels natural
        for (let i = nbrs.length - 1; i >= 0; i -= 1) {
          const [nr, nc] = nbrs[i];
          const nk = key(nr, nc);
          if (visited[nk]) continue;
          if (!seen[nk]) {
            seen[nk] = 1;
            cameFrom[nk] = curK;
          }
          stack.push(nk);
          events.push({ type: 'frontier', r: nr, c: nc });
        }
      }
    } else {
      // Weighted / heuristic priority queue: astar, dijkstra, greedy
      let seq = 0;
      const heap = new MinHeap((a, b) => (a.f !== b.f ? a.f - b.f : a.h !== b.h ? a.h - b.h : a.seq - b.seq));
      const h0 = heuristic(start.r, start.c, goal.r, goal.c, allowDiagonals);
      gScore[startK] = 0;
      heap.push({
        k: startK,
        r: start.r,
        c: start.c,
        g: 0,
        h: h0,
        f: algoId === 'dijkstra' ? 0 : h0,
        seq: seq++,
      });
      events.push({ type: 'frontier', r: start.r, c: start.c });

      while (heap.size) {
        const cur = heap.pop();
        if (visited[cur.k]) continue;
        visited[cur.k] = 1;
        events.push({ type: 'visit', r: cur.r, c: cur.c });
        visitedCount += 1;
        if (cur.k === goalK) {
          found = true;
          break;
        }
        const nbrs = getNeighbors(cur.r, cur.c, rows, cols, grid, allowDiagonals);
        for (let i = 0; i < nbrs.length; i += 1) {
          const [nr, nc, stepDist] = nbrs[i];
          const nk = key(nr, nc);
          if (visited[nk]) continue;
          const tentativeG = cur.g + stepDist * cellWeight(nr, nc);
          if (algoId === 'greedy') {
            if (cameFrom[nk] === -1 && nk !== startK) {
              cameFrom[nk] = cur.k;
              const h = heuristic(nr, nc, goal.r, goal.c, allowDiagonals);
              heap.push({ k: nk, r: nr, c: nc, g: tentativeG, h, f: h, seq: seq++ });
              events.push({ type: 'frontier', r: nr, c: nc });
            }
          } else if (tentativeG < gScore[nk]) {
            gScore[nk] = tentativeG;
            cameFrom[nk] = cur.k;
            const h = algoId === 'astar' ? heuristic(nr, nc, goal.r, goal.c, allowDiagonals) : 0;
            const f = tentativeG + h;
            heap.push({ k: nk, r: nr, c: nc, g: tentativeG, h, f, seq: seq++ });
            events.push({ type: 'frontier', r: nr, c: nc });
          }
        }
      }
    }

    const path = [];
    let pathCost = 0;
    if (found) {
      let cur = goalK;
      while (cur !== -1) {
        const r = Math.floor(cur / cols);
        const c = cur % cols;
        path.push({ r, c });
        if (cur === startK) break;
        cur = cameFrom[cur];
      }
      path.reverse();
      for (let i = 1; i < path.length; i += 1) {
        const prev = path[i - 1];
        const curr = path[i];
        const diag = prev.r !== curr.r && prev.c !== curr.c;
        const dist = diag ? Math.SQRT2 : 1;
        pathCost += dist * cellWeight(curr.r, curr.c);
      }
    }

    return {
      algoId,
      events,
      path,
      found,
      visitedCount,
      pathLength: path.length > 0 ? path.length - 1 : 0,
      pathCost: Math.round(pathCost * 10) / 10,
      computeMs: Math.round((performance.now() - t0) * 100) / 100,
    };
  }

  return {
    ALGO_ORDER,
    ALGO_META,
    createEmptyGrid,
    generateMaze,
    computeTrace,
    ensureEndpointsClear,
    shuffle,
  };
})();
