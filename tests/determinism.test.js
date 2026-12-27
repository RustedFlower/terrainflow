import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NavGrid,
  Terrain,
  MoveType,
  UNREACHABLE,
  TERRAIN_COUNT,
  DIAGONAL_RATIO,
} from '../src/index.js';

function pathCost(grid, move, path) {
  let cost = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const diagonal = a.x !== b.x && a.y !== b.y;
    const enter = grid.enterCostAt(move, b.x, b.y);
    cost += diagonal ? Math.round((enter * DIAGONAL_RATIO) / 1000) : enter;
  }
  return cost;
}

function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const WEIGHTS = [
  [Terrain.PAVED, 4],
  [Terrain.PLAIN, 24],
  [Terrain.GRASS, 24],
  [Terrain.MUD, 12],
  [Terrain.SWAMP, 6],
  [Terrain.ICE, 6],
  [Terrain.SNOW, 8],
  [Terrain.SAND, 8],
  [Terrain.ROCK, 8],
  [Terrain.SHALLOW_WATER, 6],
  [Terrain.WATER, 5],
  [Terrain.DEEP_WATER, 5],
  [Terrain.CLIFF, 6],
];

function randomGrid(width, height, seed) {
  const rng = makeRng(seed);
  const total = WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  const cells = new Uint8Array(width * height);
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
  return new NavGrid(width, height, cells);
}

test('the same map always produces the same path and field', () => {
  const grid = randomGrid(48, 36, 20261227);
  const goal = { x: 40, y: 30 };
  for (const move of [
    MoveType.WHEELED,
    MoveType.TRACKED,
    MoveType.LEGGED,
    MoveType.HOVER,
  ]) {
    const firstField = grid.computeFlowField(goal, move);
    const secondField = grid.computeFlowField(goal, move);
    assert.deepEqual(firstField.costs, secondField.costs);
    assert.deepEqual(firstField.dirs, secondField.dirs);

    for (let y = 0; y < grid.height; y += 3) {
      for (let x = 0; x < grid.width; x += 3) {
        const a = grid.findPath({ x, y }, goal, move);
        const b = grid.findPath({ x, y }, goal, move);
        assert.deepEqual(a, b);
        const fieldCost = firstField.costAt(x, y);
        if (fieldCost < UNREACHABLE) {
          assert.ok(a, `A* should reach where the field reaches (${x},${y})`);
          assert.equal(pathCost(grid, move, a), fieldCost);
        } else {
          assert.equal(a, null);
        }
      }
    }
  }
});

test('every reachable cell agrees between A* and the flow field', () => {
  const grid = randomGrid(36, 28, 7);
  const goal = { x: 33, y: 4 };
  for (const move of [MoveType.WHEELED, MoveType.LEGGED, MoveType.HOVER]) {
    const field = grid.computeFlowField(goal, move);
    let reachable = 0;
    let checked = 0;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const fieldCost = field.costAt(x, y);
        if (fieldCost >= UNREACHABLE) continue;
        reachable++;
        const route = field.pathFrom(x, y);
        assert.ok(route);
        assert.deepEqual(route[0], { x, y });
        assert.deepEqual(route[route.length - 1], goal);
        assert.equal(pathCost(grid, move, route), fieldCost);
        if (checked % 5 === 0) {
          const path = grid.findPath({ x, y }, goal, move);
          assert.ok(path);
          assert.equal(pathCost(grid, move, path), fieldCost);
        }
        checked++;
      }
    }
    assert.ok(reachable > 100, `expected a decent reachable area for ${move}`);
  }
});

test('the RNG harness covers varied terrain', () => {
  const grid = randomGrid(48, 36, 20261227);
  const present = new Set(grid.terrain);
  assert.ok(present.size >= Math.min(10, TERRAIN_COUNT));
});
