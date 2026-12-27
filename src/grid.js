import {
  ENTER_COST,
  IMPASSABLE,
  UNREACHABLE,
  TERRAIN_COUNT,
  MOVE_COUNT,
  DIAGONAL_RATIO,
  MIN_ENTER_COST,
  assertMoveType,
} from './terrain.js';
import { DIR_X, DIR_Y, NO_DIR, opposite } from './directions.js';
import { MinHeap } from './heap.js';
import { FlowField } from './flowfield.js';

/**
 * Lower bound of the remaining cost from (x, y) to (gx, gy), in integer
 * units. Octile distance multiplied by the cheapest enter cost available to
 * the movement type. Floored, so it never overestimates.
 */
function octile(x, y, gx, gy, minEnter) {
  const dx = Math.abs(x - gx);
  const dy = Math.abs(y - gy);
  const diagonal = dx < dy ? dx : dy;
  const straight = dx > dy ? dx - dy : dy - dx;
  return Math.floor(
    ((diagonal * DIAGONAL_RATIO + straight * 1000) * minEnter) / 1000,
  );
}

/**
 * Reads the optional `{ radius }` argument of findPath / computeFlowField.
 * Radius is measured in cells; 0 means a point-like unit.
 */
function readRadius(options) {
  if (options === undefined || options === null) return 0;
  if (typeof options !== 'object') {
    throw new TypeError('options must be an object');
  }
  const radius = options.radius === undefined ? 0 : options.radius;
  if (!Number.isInteger(radius) || radius < 0) {
    throw new RangeError(`radius must be a non-negative integer, got ${radius}`);
  }
  return radius;
}

/**
 * A rectangular grid of terrain cells with deterministic pathfinding.
 *
 * Coordinates are integer cell coordinates with (0, 0) at the top-left and
 * y growing downward. All cost arithmetic is integer; the same grid and the
 * same query produce the same result on every platform and every run.
 */
export class NavGrid {
  /**
   * @param {number} width
   * @param {number} height
   * @param {ArrayLike<number>} terrain flat row-major terrain ids, length width*height
   */
  constructor(width, height, terrain) {
    if (!Number.isInteger(width) || width <= 0) {
      throw new RangeError(`width must be a positive integer, got ${width}`);
    }
    if (!Number.isInteger(height) || height <= 0) {
      throw new RangeError(`height must be a positive integer, got ${height}`);
    }
    const n = width * height;
    if (!terrain || terrain.length !== n) {
      throw new RangeError(
        `terrain must contain width*height (${n}) cells, got ${terrain ? terrain.length : 0}`,
      );
    }
    const cells = Uint8Array.from(terrain);
    for (let i = 0; i < n; i++) {
      if (cells[i] >= TERRAIN_COUNT) {
        throw new RangeError(`Unknown terrain id ${cells[i]} at index ${i}`);
      }
    }

    this.width = width;
    this.height = height;
    this.terrain = cells;

    // Reusable scratch space for A*. A monotonically increasing search id
    // marks cells touched by the current search, so no array needs clearing.
    this._g = new Float64Array(n);
    this._parent = new Int32Array(n);
    this._seen = new Uint32Array(n);
    this._closed = new Uint32Array(n);
    this._searchId = 0;
    this._heap = new MinHeap(1024);

    // Lazily computed clearance table per movement type; setTerrain clears it.
    this._clearance = new Array(MOVE_COUNT).fill(null);
  }

  /**
   * Build a grid from an array of rows (each row an array of terrain ids).
   * @param {number[][]} rows
   */
  static fromRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0 || rows[0].length === 0) {
      throw new RangeError('rows must be a non-empty 2D array');
    }
    const height = rows.length;
    const width = rows[0].length;
    const flat = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const row = rows[y];
      if (row.length !== width) {
        throw new RangeError(`Row ${y} has length ${row.length}, expected ${width}`);
      }
      flat.set(row, y * width);
    }
    return new NavGrid(width, height, flat);
  }

  /** Row-major cell index of (x, y), validating that it is in bounds. */
  _index(x, y) {
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= this.width ||
      y >= this.height
    ) {
      throw new RangeError(`Cell (${x}, ${y}) is out of bounds`);
    }
    return y * this.width + x;
  }

  terrainAt(x, y) {
    return this.terrain[this._index(x, y)];
  }

  /** Replaces the terrain of one cell. Flow fields already computed keep their snapshot. */
  setTerrain(x, y, terrainId) {
    if (
      !Number.isInteger(terrainId) ||
      terrainId < 0 ||
      terrainId >= TERRAIN_COUNT
    ) {
      throw new RangeError(`Unknown terrain id: ${terrainId}`);
    }
    this.terrain[this._index(x, y)] = terrainId;
    this._clearance.fill(null);
  }

  /** True when (x, y) is inside the grid and enterable by `moveType`. */
  isPassable(moveType, x, y) {
    assertMoveType(moveType);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return ENTER_COST[moveType][this.terrain[y * this.width + x]] !== IMPASSABLE;
  }

  /** Cost of entering (x, y) with `moveType`, or 0 when out of bounds / impassable. */
  enterCostAt(moveType, x, y) {
    assertMoveType(moveType);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return ENTER_COST[moveType][this.terrain[y * this.width + x]];
  }

  _getClearance(moveType) {
    let table = this._clearance[moveType];
    if (table === null) {
      table = this._computeClearance(moveType);
      this._clearance[moveType] = table;
    }
    return table;
  }

  /**
   * Chebyshev distance from every cell to the nearest impassable cell or to
   * the outside of the grid. Impassable cells keep 0; passable cells get the
   * number of cells a square footprint can span around them.
   */
  _computeClearance(moveType) {
    const w = this.width;
    const h = this.height;
    const n = w * h;
    const terrain = this.terrain;
    const enter = ENTER_COST[moveType];
    const clearance = new Int32Array(n);
    const queue = new Int32Array(n);
    let head = 0;
    let tail = 0;

    for (let i = 0; i < n; i++) {
      if (enter[terrain[i]] === IMPASSABLE) {
        clearance[i] = 0;
        queue[tail++] = i;
      } else {
        clearance[i] = -1;
      }
    }
    // Border cells are one step away from the outside, which counts as blocked.
    for (let x = 0; x < w; x++) {
      const top = x;
      const bottom = (h - 1) * w + x;
      if (clearance[top] === -1) {
        clearance[top] = 1;
        queue[tail++] = top;
      }
      if (clearance[bottom] === -1) {
        clearance[bottom] = 1;
        queue[tail++] = bottom;
      }
    }
    for (let y = 0; y < h; y++) {
      const left = y * w;
      const right = y * w + (w - 1);
      if (clearance[left] === -1) {
        clearance[left] = 1;
        queue[tail++] = left;
      }
      if (clearance[right] === -1) {
        clearance[right] = 1;
        queue[tail++] = right;
      }
    }

    // Multi-source BFS over the 8-neighbourhood: the first visit is the
    // Chebyshev nearest distance. Queue order is irrelevant to the values.
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const next = clearance[cur] + 1;
      for (let k = 0; k < 8; k++) {
        const nx = cx + DIR_X[k];
        const ny = cy + DIR_Y[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (clearance[ni] === -1) {
          clearance[ni] = next;
          queue[tail++] = ni;
        }
      }
    }
    return clearance;
  }

  /**
   * Clearance budget of a cell: 0 when impassable or out of bounds, otherwise
   * 1 + the largest radius whose entire square footprint (Chebyshev distance)
   * is passable and inside the grid. A unit with `radius` r can occupy cells
   * whose clearance is at least r + 1.
   */
  clearanceAt(moveType, x, y) {
    assertMoveType(moveType);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this._getClearance(moveType)[y * this.width + x];
  }

  _nextSearchId() {
    let id = (this._searchId + 1) >>> 0;
    if (id === 0) {
      this._seen.fill(0);
      this._closed.fill(0);
      id = 1;
    }
    this._searchId = id;
    return id;
  }

  /**
   * Cheapest route from `start` to `goal` for one unit of `moveType`.
   *
   * 8-directional, diagonal steps require both adjacent orthogonal cells to
   * be passable (no corner cutting), cost is the integer enter cost of the
   * destination cell times sqrt(2) for diagonals.
   *
   * With `{ radius: r }` a cell is usable only when its clearance is at least
   * r + 1, so wide units never squeeze through gaps narrower than their
   * square footprint.
   *
   * @param {{x: number, y: number}} start
   * @param {{x: number, y: number}} goal
   * @param {number} moveType a MoveType value
   * @param {{radius?: number}} [options]
   * @returns {{x: number, y: number}[] | null} path including both ends, or null
   */
  findPath(start, goal, moveType, options) {
    assertMoveType(moveType);
    if (!start || !goal) throw new TypeError('start and goal are required');
    const w = this.width;
    const h = this.height;
    const terrain = this.terrain;
    const sx = start.x;
    const sy = start.y;
    const gx = goal.x;
    const gy = goal.y;
    this._index(sx, sy);
    this._index(gx, gy);

    const radius = readRadius(options);
    const clearance = radius > 0 ? this._getClearance(moveType) : null;
    const need = radius + 1;
    if (clearance === null) {
      if (!this.isPassable(moveType, sx, sy)) return null;
      if (!this.isPassable(moveType, gx, gy)) return null;
    } else if (
      clearance[sy * w + sx] < need ||
      clearance[gy * w + gx] < need
    ) {
      return null;
    }
    if (sx === gx && sy === gy) return [{ x: sx, y: sy }];

    const enter = ENTER_COST[moveType];
    const minEnter = MIN_ENTER_COST[moveType];
    const sid = this._nextSearchId();
    const g = this._g;
    const parent = this._parent;
    const seen = this._seen;
    const closed = this._closed;
    const heap = this._heap;
    heap.clear();

    const startI = sy * w + sx;
    const goalI = gy * w + gx;
    seen[startI] = sid;
    g[startI] = 0;
    parent[startI] = -1;
    const h0 = octile(sx, sy, gx, gy, minEnter);
    heap.push(startI, h0, h0);

    while (heap.size > 0) {
      const cur = heap.pop();
      if (closed[cur] === sid) continue;
      closed[cur] = sid;

      if (cur === goalI) {
        const path = [];
        let node = goalI;
        while (node !== -1) {
          const x = node % w;
          path.push({ x, y: (node - x) / w });
          node = parent[node];
        }
        path.reverse();
        return path;
      }

      const cx = cur % w;
      const cy = (cur - cx) / w;
      const gCur = g[cur];
      for (let k = 0; k < 8; k++) {
        const nx = cx + DIR_X[k];
        const ny = cy + DIR_Y[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (closed[ni] === sid) continue;
        const cellCost = enter[terrain[ni]];
        if (cellCost === IMPASSABLE) continue;
        if (clearance !== null && clearance[ni] < need) continue;
        const diagonal = (k & 1) === 1;
        if (diagonal) {
          const sideA = cy * w + nx;
          const sideB = ny * w + cx;
          if (
            enter[terrain[sideA]] === IMPASSABLE ||
            enter[terrain[sideB]] === IMPASSABLE
          ) {
            continue;
          }
          if (
            clearance !== null &&
            (clearance[sideA] < need || clearance[sideB] < need)
          ) {
            continue;
          }
        }
        const step = diagonal
          ? Math.round((cellCost * DIAGONAL_RATIO) / 1000)
          : cellCost;
        const ng = gCur + step;
        if (seen[ni] !== sid || ng < g[ni]) {
          seen[ni] = sid;
          g[ni] = ng;
          parent[ni] = cur;
          const hh = octile(nx, ny, gx, gy, minEnter);
          heap.push(ni, ng + hh, hh);
        }
      }
    }
    return null;
  }

  /**
   * Computes a flow field towards `goal` for `moveType`.
   *
   * One Dijkstra sweep over the whole grid yields the steering direction of
   * every reachable cell, so any number of units sharing the same goal can
   * read from the same field instead of running their own search.
   *
   * With `{ radius: r }` only cells whose clearance is at least r + 1 take
   * part in the sweep; every other cell is left UNREACHABLE in the field.
   *
   * @param {{x: number, y: number}} goal
   * @param {number} moveType a MoveType value
   * @param {{radius?: number}} [options]
   * @returns {FlowField}
   */
  computeFlowField(goal, moveType, options) {
    assertMoveType(moveType);
    if (!goal) throw new TypeError('goal is required');
    const w = this.width;
    const h = this.height;
    const n = w * h;
    const terrain = this.terrain;
    const gx = goal.x;
    const gy = goal.y;
    this._index(gx, gy);

    const radius = readRadius(options);
    const clearance = radius > 0 ? this._getClearance(moveType) : null;
    const need = radius + 1;
    const costs = new Int32Array(n).fill(UNREACHABLE);
    const dirs = new Uint8Array(n).fill(NO_DIR);
    const enter = ENTER_COST[moveType];
    const goalI = gy * w + gx;

    if (
      !this.isPassable(moveType, gx, gy) ||
      (clearance !== null && clearance[goalI] < need)
    ) {
      return new FlowField(w, h, costs, dirs, { x: gx, y: gy }, moveType, radius);
    }

    costs[goalI] = 0;
    const heap = new MinHeap(1024);
    heap.push(goalI, 0, 0);

    while (heap.size > 0) {
      const cur = heap.pop();
      if (heap.lastF !== costs[cur]) continue; // stale entry
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const base = costs[cur];
      // Stepping from a neighbour into `cur` pays `cur`'s enter cost, so the
      // backward sweep uses the cell being popped as the step destination.
      const destCost = enter[terrain[cur]];
      for (let k = 0; k < 8; k++) {
        const nx = cx + DIR_X[k];
        const ny = cy + DIR_Y[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (enter[terrain[ni]] === IMPASSABLE) continue;
        if (clearance !== null && clearance[ni] < need) continue;
        const diagonal = (k & 1) === 1;
        if (diagonal) {
          const sideA = cy * w + nx;
          const sideB = ny * w + cx;
          if (
            enter[terrain[sideA]] === IMPASSABLE ||
            enter[terrain[sideB]] === IMPASSABLE
          ) {
            continue;
          }
          if (
            clearance !== null &&
            (clearance[sideA] < need || clearance[sideB] < need)
          ) {
            continue;
          }
        }
        const step = diagonal
          ? Math.round((destCost * DIAGONAL_RATIO) / 1000)
          : destCost;
        const candidate = base + step;
        if (candidate < costs[ni]) {
          costs[ni] = candidate;
          dirs[ni] = opposite(k);
          heap.push(ni, candidate, 0);
        }
      }
    }

    return new FlowField(w, h, costs, dirs, { x: gx, y: gy }, moveType, radius);
  }
}
