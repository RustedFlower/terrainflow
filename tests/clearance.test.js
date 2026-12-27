import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NavGrid,
  Terrain,
  MoveType,
  UNREACHABLE,
  pathCost,
} from '../src/index.js';

function plainGrid(size) {
  return new NavGrid(size, size, new Uint8Array(size * size).fill(Terrain.PLAIN));
}

test('clearanceAt reports the square footprint budget', () => {
  const grid = plainGrid(7);
  grid.setTerrain(3, 2, Terrain.CLIFF);

  assert.equal(grid.clearanceAt(MoveType.WHEELED, 0, 0), 1); // border
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 1, 1), 2); // room for radius 1
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 2, 2), 1); // diagonal to cliff
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 3, 1), 1); // next to cliff
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 3, 2), 0); // impassable
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 5, 1), 2);
  assert.equal(grid.clearanceAt(MoveType.WHEELED, -1, 0), 0); // out of bounds
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 7, 0), 0);

  // Water is impassable for wheeled units but not for hover units.
  const water = plainGrid(7);
  water.setTerrain(3, 3, Terrain.WATER);
  assert.equal(water.clearanceAt(MoveType.WHEELED, 3, 3), 0);
  assert.equal(water.clearanceAt(MoveType.WHEELED, 2, 3), 1);
  assert.equal(water.clearanceAt(MoveType.HOVER, 3, 3), 4);
});

test('findPath with a radius avoids gaps narrower than the footprint', () => {
  const grid = plainGrid(7);
  grid.setTerrain(3, 2, Terrain.CLIFF);
  const start = { x: 1, y: 1 };
  const goal = { x: 5, y: 1 };

  const thin = grid.findPath(start, goal, MoveType.WHEELED);
  assert.ok(thin);
  assert.equal(pathCost(grid, MoveType.WHEELED, thin), 4 * 909);

  const wide = grid.findPath(start, goal, MoveType.WHEELED, { radius: 1 });
  assert.ok(wide);
  assert.ok(pathCost(grid, MoveType.WHEELED, wide) > 4 * 909);
  for (const cell of wide) {
    assert.ok(grid.clearanceAt(MoveType.WHEELED, cell.x, cell.y) >= 2);
  }

  // Cells with clearance 1 are illegal for radius 1, even as start or goal.
  assert.equal(
    grid.findPath(start, { x: 3, y: 1 }, MoveType.WHEELED, { radius: 1 }),
    null,
  );
  assert.equal(
    grid.findPath({ x: 3, y: 1 }, goal, MoveType.WHEELED, { radius: 1 }),
    null,
  );
});

test('flow fields honour radius and report it', () => {
  const grid = plainGrid(7);
  grid.setTerrain(3, 2, Terrain.CLIFF);
  const start = { x: 1, y: 1 };
  const goal = { x: 5, y: 1 };

  const field = grid.computeFlowField(goal, MoveType.WHEELED, { radius: 1 });
  assert.equal(field.radius, 1);
  const wide = grid.findPath(start, goal, MoveType.WHEELED, { radius: 1 });
  assert.ok(wide);
  assert.equal(field.costAt(start.x, start.y), pathCost(grid, MoveType.WHEELED, wide));
  assert.equal(field.isReachable(3, 1), false);
  assert.equal(field.next(3, 1), null);
  assert.equal(field.costAt(3, 1), UNREACHABLE);

  const route = field.pathFrom(start.x, start.y);
  assert.ok(route);
  assert.deepEqual(route[route.length - 1], goal);
  for (const cell of route) {
    assert.ok(grid.clearanceAt(MoveType.WHEELED, cell.x, cell.y) >= 2);
  }
  assert.equal(
    pathCost(grid, MoveType.WHEELED, route),
    field.costAt(start.x, start.y),
  );

  // Point units still use the narrow gap.
  const thinField = grid.computeFlowField(goal, MoveType.WHEELED);
  assert.equal(thinField.radius, 0);
  assert.equal(thinField.isReachable(3, 1), true);

  // A goal that is too tight yields an empty field.
  const empty = grid.computeFlowField({ x: 3, y: 1 }, MoveType.WHEELED, { radius: 1 });
  assert.equal(empty.radius, 1);
  assert.equal(empty.isReachable(start.x, start.y), false);
});

test('large radii are honoured on open ground', () => {
  const open = plainGrid(9);
  assert.equal(open.clearanceAt(MoveType.WHEELED, 4, 4), 5);
  assert.deepEqual(
    open.findPath({ x: 4, y: 4 }, { x: 4, y: 4 }, MoveType.WHEELED, { radius: 4 }),
    [{ x: 4, y: 4 }],
  );
  assert.equal(
    open.findPath({ x: 4, y: 4 }, { x: 4, y: 4 }, MoveType.WHEELED, { radius: 5 }),
    null,
  );
  assert.equal(
    open.findPath({ x: 3, y: 4 }, { x: 4, y: 4 }, MoveType.WHEELED, { radius: 4 }),
    null,
  );

  const roomy = open.computeFlowField({ x: 4, y: 4 }, MoveType.WHEELED, { radius: 4 });
  assert.equal(roomy.isReachable(4, 4), true);
  assert.equal(roomy.isReachable(3, 4), false);
  assert.equal(roomy.isReachable(1, 4), false);
  assert.equal(roomy.next(4, 4), null);
});

test('clearance cache is invalidated and options are validated', () => {
  const grid = plainGrid(5);
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 2, 2), 3);
  grid.setTerrain(2, 2, Terrain.CLIFF);
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 2, 2), 0);
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 1, 1), 1);
  grid.setTerrain(2, 2, Terrain.PLAIN);
  assert.equal(grid.clearanceAt(MoveType.WHEELED, 2, 2), 3);

  assert.throws(
    () => grid.findPath({ x: 0, y: 0 }, { x: 1, y: 0 }, MoveType.WHEELED, { radius: -1 }),
    RangeError,
  );
  assert.throws(
    () => grid.findPath({ x: 0, y: 0 }, { x: 1, y: 0 }, MoveType.WHEELED, { radius: 1.5 }),
    RangeError,
  );
  assert.throws(
    () => grid.findPath({ x: 0, y: 0 }, { x: 1, y: 0 }, MoveType.WHEELED, 1),
    TypeError,
  );
  assert.throws(
    () => grid.computeFlowField({ x: 0, y: 0 }, MoveType.WHEELED, { radius: -2 }),
    RangeError,
  );

  // radius 0 is the documented default
  assert.deepEqual(
    grid.findPath({ x: 0, y: 0 }, { x: 1, y: 0 }, MoveType.WHEELED),
    grid.findPath({ x: 0, y: 0 }, { x: 1, y: 0 }, MoveType.WHEELED, { radius: 0 }),
  );
});
