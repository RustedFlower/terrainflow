import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NavGrid,
  Terrain,
  MoveType,
  DIAGONAL_RATIO,
} from '../src/index.js';

/** Sum of integer step costs along a path (the start cell is free). */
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

/** A 5x3 grid whose middle row is all mud. */
function mudGrid() {
  return NavGrid.fromRows([
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.MUD, Terrain.MUD, Terrain.MUD, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  ]);
}

test('finds a straight route across plain terrain', () => {
  const grid = new NavGrid(8, 4, new Uint8Array(32).fill(Terrain.PLAIN));
  const path = grid.findPath({ x: 1, y: 2 }, { x: 6, y: 2 }, MoveType.WHEELED);
  assert.ok(path);
  assert.equal(path.length, 6);
  assert.deepEqual(path[0], { x: 1, y: 2 });
  assert.deepEqual(path[path.length - 1], { x: 6, y: 2 });
  assert.equal(pathCost(grid, MoveType.WHEELED, path), 5 * 909);
});

test('a single diagonal step costs sqrt(2) times the enter cost', () => {
  const grid = new NavGrid(2, 2, new Uint8Array(4).fill(Terrain.PLAIN));
  const path = grid.findPath({ x: 0, y: 0 }, { x: 1, y: 1 }, MoveType.HOVER);
  assert.deepEqual(path, [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ]);
  assert.equal(pathCost(grid, MoveType.HOVER, path), 1414);
});

test('wheeled units detour around mud while tracked units cross it', () => {
  const grid = mudGrid();

  const wheeled = grid.findPath(
    { x: 0, y: 1 },
    { x: 4, y: 1 },
    MoveType.WHEELED,
  );
  assert.ok(wheeled);
  // Detour with two cheap diagonal cuts: 1285 + 909 + 909 + 1285.
  assert.equal(pathCost(grid, MoveType.WHEELED, wheeled), 4388);
  assert.equal(wheeled.length, 5);
  // the path never enters mud
  for (const cell of wheeled) {
    assert.notEqual(grid.terrainAt(cell.x, cell.y), Terrain.MUD);
  }

  const tracked = grid.findPath(
    { x: 0, y: 1 },
    { x: 4, y: 1 },
    MoveType.TRACKED,
  );
  assert.ok(tracked);
  assert.equal(tracked.length, 5);
  assert.equal(pathCost(grid, MoveType.TRACKED, tracked), 4 * 1000);
});

test('diagonal moves may not cut through blocked corners', () => {
  const grid = NavGrid.fromRows([
    [Terrain.PLAIN, Terrain.CLIFF, Terrain.PLAIN],
    [Terrain.CLIFF, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  ]);
  // (0,0) -> (1,1) would need to squeeze between two cliffs.
  assert.equal(
    grid.findPath({ x: 0, y: 0 }, { x: 2, y: 2 }, MoveType.WHEELED),
    null,
  );
  // the open corner (1,1) -> (2,2) is still allowed
  const inner = grid.findPath({ x: 1, y: 1 }, { x: 2, y: 2 }, MoveType.WHEELED);
  assert.ok(inner);
  assert.equal(inner.length, 2);
});

test('water blocks ground units but not hover units', () => {
  const rows = [
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN],
  ];
  const grid = NavGrid.fromRows(rows);
  for (const move of [MoveType.WHEELED, MoveType.TRACKED, MoveType.LEGGED]) {
    assert.equal(grid.findPath({ x: 0, y: 0 }, { x: 4, y: 0 }, move), null);
  }
  const hover = grid.findPath({ x: 0, y: 0 }, { x: 4, y: 0 }, MoveType.HOVER);
  assert.ok(hover);
  assert.equal(hover.length, 5);
  assert.equal(pathCost(grid, MoveType.HOVER, hover), 4 * 1000);
});

test('every ground unit can wade through shallow water', () => {
  const grid = NavGrid.fromRows([
    [
      Terrain.PLAIN,
      Terrain.PLAIN,
      Terrain.SHALLOW_WATER,
      Terrain.PLAIN,
      Terrain.PLAIN,
    ],
    [
      Terrain.PLAIN,
      Terrain.PLAIN,
      Terrain.SHALLOW_WATER,
      Terrain.PLAIN,
      Terrain.PLAIN,
    ],
    [
      Terrain.PLAIN,
      Terrain.PLAIN,
      Terrain.SHALLOW_WATER,
      Terrain.PLAIN,
      Terrain.PLAIN,
    ],
  ]);
  for (const move of [
    MoveType.WHEELED,
    MoveType.TRACKED,
    MoveType.LEGGED,
    MoveType.HOVER,
  ]) {
    const path = grid.findPath({ x: 0, y: 0 }, { x: 4, y: 0 }, move);
    assert.ok(path, `move ${move} should cross shallow water`);
    assert.equal(path.length, 5);
  }
});

test('cliffs block every movement type', () => {
  const rows = [
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.CLIFF, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.CLIFF, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.CLIFF, Terrain.PLAIN, Terrain.PLAIN],
  ];
  const grid = NavGrid.fromRows(rows);
  for (const move of [
    MoveType.WHEELED,
    MoveType.TRACKED,
    MoveType.LEGGED,
    MoveType.HOVER,
  ]) {
    assert.equal(grid.findPath({ x: 0, y: 0 }, { x: 4, y: 0 }, move), null);
  }
});

test('a unit cannot start from a cell it cannot occupy', () => {
  const grid = new NavGrid(
    3,
    1,
    new Uint8Array([Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN]),
  );
  assert.equal(
    grid.findPath({ x: 0, y: 0 }, { x: 2, y: 0 }, MoveType.WHEELED),
    null,
  );
  const hover = grid.findPath({ x: 0, y: 0 }, { x: 2, y: 0 }, MoveType.HOVER);
  assert.ok(hover);
  assert.equal(hover.length, 3);
});

test('an impassable goal yields null and the start cell is free', () => {
  const grid = new NavGrid(3, 3, new Uint8Array(9).fill(Terrain.PLAIN));
  grid.setTerrain(2, 2, Terrain.WATER);
  assert.equal(
    grid.findPath({ x: 0, y: 0 }, { x: 2, y: 2 }, MoveType.WHEELED),
    null,
  );
  assert.deepEqual(
    grid.findPath({ x: 1, y: 1 }, { x: 1, y: 1 }, MoveType.WHEELED),
    [{ x: 1, y: 1 }],
  );
});

test('a path never visits the same cell twice and only moves to neighbours', () => {
  const grid = mudGrid();
  const path = grid.findPath(
    { x: 0, y: 1 },
    { x: 4, y: 1 },
    MoveType.WHEELED,
  );
  const seen = new Set();
  for (let i = 0; i < path.length; i++) {
    const key = `${path[i].x},${path[i].y}`;
    assert.ok(!seen.has(key));
    seen.add(key);
    if (i === 0) continue;
    const dx = Math.abs(path[i].x - path[i - 1].x);
    const dy = Math.abs(path[i].y - path[i - 1].y);
    assert.ok(dx <= 1 && dy <= 1 && dx + dy > 0);
  }
});

test('out-of-bounds cells and malformed grids are rejected', () => {
  const grid = new NavGrid(2, 2, new Uint8Array(4).fill(Terrain.PLAIN));
  assert.throws(
    () => grid.findPath({ x: 0, y: 0 }, { x: 5, y: 0 }, MoveType.WHEELED),
    RangeError,
  );
  assert.throws(() => grid.terrainAt(-1, 0), RangeError);
  assert.throws(() => new NavGrid(2, 2, new Uint8Array(3)), RangeError);
  assert.throws(() => NavGrid.fromRows([[1, 2], [3]]), RangeError);
  assert.throws(
    () => new NavGrid(1, 1, new Uint8Array([250])),
    RangeError,
  );
  assert.throws(
    () => grid.findPath({ x: 0, y: 0 }, { x: 1, y: 1 }, 42),
    RangeError,
  );
});
