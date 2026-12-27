import test from 'node:test';
import assert from 'node:assert/strict';
import { NavGrid, Terrain, MoveType, pathCost } from '../src/index.js';

test('pathCost sums integer enter costs and diagonal steps', () => {
  const grid = NavGrid.fromRows([
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  ]);
  assert.equal(pathCost(grid, MoveType.WHEELED, [{ x: 0, y: 0 }]), 0);
  assert.equal(
    pathCost(grid, MoveType.WHEELED, [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]),
    2 * 909,
  );
  assert.equal(
    pathCost(grid, MoveType.WHEELED, [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]),
    1285,
  );
});

test('pathCost matches A* and flow-field costs on a mixed map', () => {
  const grid = NavGrid.fromRows([
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.MUD, Terrain.MUD, Terrain.MUD, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  ]);
  const start = { x: 0, y: 1 };
  const goal = { x: 4, y: 1 };
  const path = grid.findPath(start, goal, MoveType.WHEELED);
  assert.ok(path);
  assert.equal(pathCost(grid, MoveType.WHEELED, path), 4388);
  const field = grid.computeFlowField(goal, MoveType.WHEELED);
  assert.equal(pathCost(grid, MoveType.WHEELED, path), field.costAt(start.x, start.y));
});

test('pathCost rejects malformed or impassable routes', () => {
  const grid = new NavGrid(
    3,
    1,
    new Uint8Array([Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER]),
  );
  assert.throws(() => pathCost(grid, MoveType.WHEELED, []), TypeError);
  assert.throws(() => pathCost(grid, MoveType.WHEELED, null), TypeError);
  // jumping over a cell
  assert.throws(
    () =>
      pathCost(grid, MoveType.WHEELED, [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ]),
    RangeError,
  );
  // standing still
  assert.throws(
    () =>
      pathCost(grid, MoveType.WHEELED, [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ]),
    RangeError,
  );
  // wheeled unit entering water
  assert.throws(
    () =>
      pathCost(grid, MoveType.WHEELED, [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ]),
    RangeError,
  );
  // unknown move type
  assert.throws(() => pathCost(grid, 42, [{ x: 0, y: 0 }]), RangeError);
  // not a grid
  assert.throws(() => pathCost({}, MoveType.WHEELED, [{ x: 0, y: 0 }]), TypeError);
});
