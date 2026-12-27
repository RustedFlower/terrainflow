import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NavGrid,
  Terrain,
  MoveType,
  UNREACHABLE,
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

test('flow field costs match optimal A* costs on every terrain type', () => {
  const grid = NavGrid.fromRows([
    [Terrain.PAVED, Terrain.MUD, Terrain.PLAIN, Terrain.CLIFF, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.SWAMP, Terrain.GRASS, Terrain.ROCK, Terrain.SAND],
    [Terrain.ICE, Terrain.SNOW, Terrain.WATER, Terrain.GRASS, Terrain.PLAIN],
    [Terrain.SHALLOW_WATER, Terrain.PLAIN, Terrain.DEEP_WATER, Terrain.PLAIN, Terrain.PLAIN],
  ]);
  const goal = { x: 4, y: 3 };
  for (const move of [
    MoveType.WHEELED,
    MoveType.TRACKED,
    MoveType.LEGGED,
    MoveType.HOVER,
  ]) {
    const field = grid.computeFlowField(goal, move);
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const route = field.pathFrom(x, y);
        const path = grid.findPath({ x, y }, goal, move);
        if (path === null) {
          assert.equal(route, null, `${move} at ${x},${y} should be unreachable`);
          assert.equal(field.costAt(x, y), UNREACHABLE);
          continue;
        }
        assert.ok(route, `${move} at ${x},${y} should be reachable`);
        assert.deepEqual(route[0], { x, y });
        assert.deepEqual(route[route.length - 1], goal);
        assert.equal(pathCost(grid, move, route), field.costAt(x, y));
        assert.equal(pathCost(grid, move, path), field.costAt(x, y));
        assert.equal(route.length, path.length);
      }
    }
  }
});

test('following next() strictly decreases cost and ends at the goal', () => {
  const grid = NavGrid.fromRows([
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.MUD, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.SWAMP, Terrain.MUD, Terrain.SAND, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  ]);
  const goal = { x: 4, y: 2 };
  const field = grid.computeFlowField(goal, MoveType.WHEELED);
  const start = { x: 0, y: 0 };
  let cur = start;
  let previousCost = field.costAt(cur.x, cur.y);
  assert.ok(previousCost < UNREACHABLE);
  let guard = 0;
  while (guard++ < 100) {
    const nxt = field.next(cur.x, cur.y);
    if (nxt === null) break;
    const cost = field.costAt(nxt.x, nxt.y);
    assert.ok(cost < previousCost, 'stepping downhill must lower the cost');
    previousCost = cost;
    cur = nxt;
  }
  assert.deepEqual(cur, goal);
  assert.equal(field.next(goal.x, goal.y), null);
});

test('flow fields respect the no-corner-cutting rule', () => {
  const grid = NavGrid.fromRows([
    [Terrain.PLAIN, Terrain.CLIFF, Terrain.PLAIN],
    [Terrain.CLIFF, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  ]);
  const field = grid.computeFlowField({ x: 2, y: 2 }, MoveType.WHEELED);
  assert.equal(field.isReachable(0, 0), false);
  assert.equal(field.pathFrom(0, 0), null);
  assert.equal(field.next(0, 0), null);
  assert.equal(field.costAt(0, 0), UNREACHABLE);
  // the open corner still works: one diagonal step into plain terrain
  assert.equal(field.isReachable(1, 1), true);
  assert.equal(field.costAt(1, 1), 1285);
});

test('a river splits the field for ground units only', () => {
  const rows = [
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN],
    [Terrain.PLAIN, Terrain.PLAIN, Terrain.WATER, Terrain.PLAIN, Terrain.PLAIN],
  ];
  const grid = NavGrid.fromRows(rows);
  const goal = { x: 4, y: 0 };

  const wheeled = grid.computeFlowField(goal, MoveType.WHEELED);
  assert.equal(wheeled.isReachable(0, 0), false);
  assert.equal(wheeled.pathFrom(0, 0), null);

  const hover = grid.computeFlowField(goal, MoveType.HOVER);
  assert.equal(hover.isReachable(0, 0), true);
  assert.equal(hover.costAt(0, 0), 4000);
  const route = hover.pathFrom(0, 0);
  assert.equal(route.length, 5);
});

test('an impassable goal produces an empty field', () => {
  const grid = new NavGrid(3, 3, new Uint8Array(9).fill(Terrain.PLAIN));
  grid.setTerrain(1, 1, Terrain.WATER);
  const field = grid.computeFlowField({ x: 1, y: 1 }, MoveType.WHEELED);
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      assert.equal(field.isReachable(x, y), false);
      assert.equal(field.next(x, y), null);
    }
  }
});

test('a computed field is a snapshot and ignores later terrain edits', () => {
  const grid = new NavGrid(5, 1, new Uint8Array(5).fill(Terrain.PLAIN));
  const field = grid.computeFlowField({ x: 4, y: 0 }, MoveType.WHEELED);
  assert.equal(field.costAt(0, 0), 4 * 909);

  grid.setTerrain(2, 0, Terrain.CLIFF);
  assert.equal(field.costAt(0, 0), 4 * 909, 'old field must not change');
  assert.equal(field.next(0, 0).x, 1);

  const fresh = grid.computeFlowField({ x: 4, y: 0 }, MoveType.WHEELED);
  assert.equal(fresh.isReachable(0, 0), false);
});

test('field queries outside the grid fail soft', () => {
  const grid = new NavGrid(2, 2, new Uint8Array(4).fill(Terrain.PLAIN));
  const field = grid.computeFlowField({ x: 0, y: 0 }, MoveType.WHEELED);
  assert.equal(field.costAt(-1, 0), UNREACHABLE);
  assert.equal(field.costAt(2, 2), UNREACHABLE);
  assert.equal(field.isReachable(5, 5), false);
  assert.equal(field.next(-1, -1), null);
  assert.equal(field.pathFrom(9, 9), null);
});
