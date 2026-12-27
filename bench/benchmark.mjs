/**
 * Benchmark: 256x256 mixed-terrain map.
 *
 *   1. Single-unit A* queries
 *   2. Flow-field builds (one per goal, shared by every unit heading there)
 *   3. 10,000 units following a flow field for 300 ticks
 *
 * Run: npm run bench
 */
import { performance } from 'node:perf_hooks';
import { NavGrid, Terrain, MoveType, MOVE_NAMES, UNREACHABLE } from '../src/index.js';

const WIDTH = 256;
const HEIGHT = 256;
const MOVE = MoveType.WHEELED;
const GOALS = 64;
const ASTAR_QUERIES = 200;
const UNITS = 10000;
const TICKS = 300;

function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const WEIGHTS = [
  [Terrain.PAVED, 6],
  [Terrain.PLAIN, 26],
  [Terrain.GRASS, 24],
  [Terrain.MUD, 12],
  [Terrain.SWAMP, 5],
  [Terrain.ICE, 5],
  [Terrain.SNOW, 8],
  [Terrain.SAND, 8],
  [Terrain.ROCK, 8],
  [Terrain.SHALLOW_WATER, 6],
  [Terrain.WATER, 4],
  [Terrain.DEEP_WATER, 4],
  [Terrain.CLIFF, 5],
];

function makeMap() {
  const rng = makeRng(0xc0ffee);
  const total = WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  const cells = new Uint8Array(WIDTH * HEIGHT);
  for (let i = 0; i < cells.length; i++) {
    let roll = rng() * total;
    let picked = Terrain.PLAIN;
    for (const [terrain, weight] of WEIGHTS) {
      roll -= weight;
      if (roll < 0) {
        picked = terrain;
        break;
      }
    }
    cells[i] = picked;
  }
  return new NavGrid(WIDTH, HEIGHT, cells);
}

function pickPassable(grid, rng) {
  for (let tries = 0; tries < 10000; tries++) {
    const x = Math.floor(rng() * grid.width);
    const y = Math.floor(rng() * grid.height);
    if (grid.isPassable(MOVE, x, y)) return { x, y };
  }
  throw new Error('map has no passable cells');
}

function fmt(ms) {
  return `${ms.toFixed(1)} ms`;
}

const grid = makeMap();
const rng = makeRng(42);
console.log(
  `terrainflow benchmark — ${WIDTH}x${HEIGHT} map, movement=${MOVE_NAMES[MOVE]}, Node ${process.version}`,
);
console.log('');

// 1. A* queries
let astarTotal = 0;
let astarFound = 0;
for (let i = 0; i < ASTAR_QUERIES; i++) {
  const start = pickPassable(grid, rng);
  const goal = pickPassable(grid, rng);
  const t0 = performance.now();
  const path = grid.findPath(start, goal, MOVE);
  astarTotal += performance.now() - t0;
  if (path) astarFound++;
}
console.log(
  `A*: ${astarFound}/${ASTAR_QUERIES} reachable, total ${fmt(astarTotal)}, avg ${fmt(astarTotal / ASTAR_QUERIES)} per query`,
);

// 2. Flow fields
const goals = [];
for (let i = 0; i < GOALS; i++) goals.push(pickPassable(grid, rng));
let fieldTotal = 0;
let reachableSum = 0;
let lastField = null;
for (let i = 0; i < goals.length; i++) {
  const t0 = performance.now();
  const field = grid.computeFlowField(goals[i], MOVE);
  fieldTotal += performance.now() - t0;
  lastField = field;
  let reachable = 0;
  for (let c = 0; c < field.costs.length; c++) {
    if (field.costs[c] < UNREACHABLE) reachable++;
  }
  reachableSum += reachable;
}
console.log(
  `Flow fields: ${GOALS} fields, total ${fmt(fieldTotal)}, avg ${fmt(fieldTotal / GOALS)} per field, ` +
    `avg reachable cells ${Math.round(reachableSum / GOALS)} / ${WIDTH * HEIGHT}`,
);

// 3. Ten thousand units reading one field
const field = lastField;
const goal = field.goal;
const xs = new Int16Array(UNITS);
const ys = new Int16Array(UNITS);
{
  const unitRng = makeRng(7);
  let placed = 0;
  while (placed < UNITS) {
    const x = Math.floor(unitRng() * WIDTH);
    const y = Math.floor(unitRng() * HEIGHT);
    if (field.isReachable(x, y)) {
      xs[placed] = x;
      ys[placed] = y;
      placed++;
    }
  }
}

const t0 = performance.now();
let moved = 0;
for (let tick = 0; tick < TICKS; tick++) {
  for (let u = 0; u < UNITS; u++) {
    const nx = xs[u];
    const ny = ys[u];
    if (nx === goal.x && ny === goal.y) continue;
    const d = field.dirs[ny * WIDTH + nx];
    if (d === 255) continue;
    xs[u] = nx + (d === 0 || d === 1 || d === 7 ? 1 : d === 3 || d === 4 || d === 5 ? -1 : 0);
    ys[u] = ny + (d === 5 || d === 6 || d === 7 ? 1 : d === 1 || d === 2 || d === 3 ? -1 : 0);
    moved++;
  }
}
const unitTotal = performance.now() - t0;
let arrived = 0;
for (let u = 0; u < UNITS; u++) {
  if (xs[u] === goal.x && ys[u] === goal.y) arrived++;
}
console.log(
  `Army: ${UNITS} units x ${TICKS} ticks = ${moved} unit-steps in ${fmt(unitTotal)} ` +
    `(${((moved / unitTotal) * 1000 / 1e6).toFixed(1)}M unit-steps/s), ${arrived} arrived at goal cell`,
);
