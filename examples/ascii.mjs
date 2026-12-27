/**
 * Small ASCII demo: route a wheeled and a tracked unit across a mixed map.
 * Run: npm run demo
 */
import { NavGrid, Terrain, MoveType, enterCost, TERRAIN_NAMES } from '../src/index.js';

const t = Terrain;
const rows = [
  [t.PAVED, t.PAVED, t.PLAIN, t.GRASS, t.GRASS, t.MUD, t.MUD, t.PLAIN, t.PLAIN, t.PAVED, t.PAVED, t.PAVED],
  [t.PAVED, t.MUD, t.MUD, t.GRASS, t.SWAMP, t.SWAMP, t.MUD, t.PLAIN, t.ROCK, t.ROCK, t.PAVED, t.PAVED],
  [t.PLAIN, t.MUD, t.GRASS, t.GRASS, t.SWAMP, t.WATER, t.WATER, t.SHALLOW_WATER, t.ROCK, t.ROCK, t.PAVED, t.PAVED],
  [t.PLAIN, t.PLAIN, t.GRASS, t.GRASS, t.GRASS, t.WATER, t.WATER, t.SHALLOW_WATER, t.PLAIN, t.PLAIN, t.PLAIN, t.PLAIN],
  [t.PLAIN, t.SAND, t.SAND, t.GRASS, t.GRASS, t.GRASS, t.WATER, t.SHALLOW_WATER, t.PLAIN, t.CLIFF, t.CLIFF, t.PLAIN],
  [t.SAND, t.SAND, t.SAND, t.PLAIN, t.PLAIN, t.GRASS, t.WATER, t.WATER, t.PLAIN, t.CLIFF, t.PLAIN, t.PLAIN],
  [t.SAND, t.ROCK, t.ROCK, t.PLAIN, t.PLAIN, t.GRASS, t.GRASS, t.WATER, t.PLAIN, t.PLAIN, t.PLAIN, t.PAVED],
  [t.ROCK, t.ROCK, t.PLAIN, t.PLAIN, t.PLAIN, t.PLAIN, t.GRASS, t.WATER, t.WATER, t.PLAIN, t.PAVED, t.PAVED],
];

const SYMBOL = {
  [t.PAVED]: '=',
  [t.PLAIN]: '.',
  [t.GRASS]: ',',
  [t.MUD]: ':',
  [t.SWAMP]: '%',
  [t.ICE]: '_',
  [t.SNOW]: '*',
  [t.SAND]: 's',
  [t.ROCK]: '^',
  [t.SHALLOW_WATER]: '~',
  [t.WATER]: '~',
  [t.DEEP_WATER]: '~',
  [t.CLIFF]: '#',
};

function costOf(grid, move, path) {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const diagonal = a.x !== b.x && a.y !== b.y;
    const enter = grid.enterCostAt(move, b.x, b.y);
    total += diagonal ? Math.round((enter * 1414) / 1000) : enter;
  }
  return total;
}

const grid = NavGrid.fromRows(rows);
const start = { x: 0, y: 0 };
const goal = { x: 11, y: 7 };
const routes = {
  wheeled: grid.findPath(start, goal, MoveType.WHEELED),
  tracked: grid.findPath(start, goal, MoveType.TRACKED),
  hover: grid.findPath(start, goal, MoveType.HOVER),
};

for (const [name, path] of Object.entries(routes)) {
  console.log(
    `${name.padEnd(7)}: ${path ? `${path.length} cells, cost ${costOf(grid, MoveType[name.toUpperCase()], path)}` : 'no route'}`,
  );
}
console.log('');

const wheeledSet = new Set(routes.wheeled.map((c) => `${c.x},${c.y}`));
const trackedSet = new Set(routes.tracked.map((c) => `${c.x},${c.y}`));
for (let y = 0; y < grid.height; y++) {
  let line = '';
  for (let x = 0; x < grid.width; x++) {
    const key = `${x},${y}`;
    if (x === start.x && y === start.y) line += 'S';
    else if (x === goal.x && y === goal.y) line += 'G';
    else if (wheeledSet.has(key) && trackedSet.has(key)) line += 'B';
    else if (wheeledSet.has(key)) line += 'w';
    else if (trackedSet.has(key)) line += 't';
    else line += SYMBOL[grid.terrainAt(x, y)];
  }
  console.log(line);
}
console.log('');
console.log('Legend: .=plain ,=grass :=mud %=swamp s=sand ^=rock ~=water #=cliff');
console.log('        S=start G=goal w=wheeled-only route t=tracked-only route B=shared');
console.log(`Wheeled enter costs: plain ${enterCost(MoveType.WHEELED, t.PLAIN)}, mud ${enterCost(MoveType.WHEELED, t.MUD)}, water ${enterCost(MoveType.WHEELED, t.WATER) || 'impassable'}`);
