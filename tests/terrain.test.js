import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Terrain,
  MoveType,
  TERRAIN_COUNT,
  MOVE_COUNT,
  SPEED_MULTIPLIERS,
  enterCost,
  stepCost,
  IMPASSABLE,
  UNREACHABLE,
  MIN_ENTER_COST,
} from '../src/index.js';

test('speed table covers every terrain and movement type', () => {
  assert.equal(SPEED_MULTIPLIERS.length, TERRAIN_COUNT);
  for (const row of SPEED_MULTIPLIERS) {
    assert.equal(row.length, MOVE_COUNT);
  }
});

test('speed multipliers match the design table', () => {
  const speed = (terrain, move) => SPEED_MULTIPLIERS[terrain][move];
  // paved
  assert.equal(speed(Terrain.PAVED, MoveType.WHEELED), 1.7);
  assert.equal(speed(Terrain.PAVED, MoveType.TRACKED), 0.9);
  // mud
  assert.equal(speed(Terrain.MUD, MoveType.WHEELED), 0.5);
  assert.equal(speed(Terrain.MUD, MoveType.TRACKED), 1.0);
  assert.equal(speed(Terrain.MUD, MoveType.LEGGED), 0.5);
  // swamp
  assert.equal(speed(Terrain.SWAMP, MoveType.WHEELED), 0.2);
  assert.equal(speed(Terrain.SWAMP, MoveType.TRACKED), 0.5);
  assert.equal(speed(Terrain.SWAMP, MoveType.LEGGED), 0.2);
  // ice
  assert.equal(speed(Terrain.ICE, MoveType.WHEELED), 1.6);
  assert.equal(speed(Terrain.ICE, MoveType.LEGGED), 1.3);
  // snow
  assert.equal(speed(Terrain.SNOW, MoveType.WHEELED), 0.5);
  assert.equal(speed(Terrain.SNOW, MoveType.TRACKED), 0.9);
  assert.equal(speed(Terrain.SNOW, MoveType.LEGGED), 0.7);
  // sand
  assert.equal(speed(Terrain.SAND, MoveType.WHEELED), 0.8);
  assert.equal(speed(Terrain.SAND, MoveType.LEGGED), 0.2);
  // rock
  assert.equal(speed(Terrain.ROCK, MoveType.WHEELED), 0.6);
  assert.equal(speed(Terrain.ROCK, MoveType.TRACKED), 0.7);
  assert.equal(speed(Terrain.ROCK, MoveType.LEGGED), 1.3);
  // hover is unaffected by terrain
  for (let t = Terrain.PAVED; t <= Terrain.DEEP_WATER; t++) {
    assert.equal(speed(t, MoveType.HOVER), 1.0);
  }
});

test('enter costs are integers derived from the speed table', () => {
  assert.equal(enterCost(MoveType.WHEELED, Terrain.PAVED), 588);
  assert.equal(enterCost(MoveType.WHEELED, Terrain.PLAIN), 909);
  assert.equal(enterCost(MoveType.WHEELED, Terrain.MUD), 2000);
  assert.equal(enterCost(MoveType.WHEELED, Terrain.SWAMP), 5000);
  assert.equal(enterCost(MoveType.WHEELED, Terrain.ICE), 625);
  assert.equal(enterCost(MoveType.TRACKED, Terrain.PAVED), 1111);
  assert.equal(enterCost(MoveType.TRACKED, Terrain.GRASS), 1000);
  assert.equal(enterCost(MoveType.LEGGED, Terrain.ROCK), 769);
  assert.equal(enterCost(MoveType.LEGGED, Terrain.SAND), 5000);
  assert.equal(enterCost(MoveType.HOVER, Terrain.DEEP_WATER), 1000);
});

test('impassable combinations return zero', () => {
  for (const move of [MoveType.WHEELED, MoveType.TRACKED, MoveType.LEGGED]) {
    assert.equal(enterCost(move, Terrain.WATER), IMPASSABLE);
    assert.equal(enterCost(move, Terrain.DEEP_WATER), IMPASSABLE);
    assert.equal(enterCost(move, Terrain.CLIFF), IMPASSABLE);
    // shallow water is passable to every ground class
    assert.equal(enterCost(move, Terrain.SHALLOW_WATER), 1000);
  }
  for (let t = 0; t < TERRAIN_COUNT; t++) {
    assert.equal(enterCost(MoveType.HOVER, Terrain.CLIFF), IMPASSABLE);
  }
  assert.equal(enterCost(MoveType.HOVER, Terrain.WATER), 1000);
});

test('diagonal steps cost sqrt(2) times the cell cost, rounded', () => {
  assert.equal(stepCost(1000, true), 1414);
  assert.equal(stepCost(1000, false), 1000);
  assert.equal(stepCost(588, true), 831);
  assert.equal(stepCost(588, false), 588);
});

test('minimum enter cost per movement type', () => {
  assert.equal(MIN_ENTER_COST[MoveType.WHEELED], 588); // paved
  assert.equal(MIN_ENTER_COST[MoveType.TRACKED], 1000); // grass
  assert.equal(MIN_ENTER_COST[MoveType.LEGGED], 769); // ice / rock
  assert.equal(MIN_ENTER_COST[MoveType.HOVER], 1000);
  assert.ok(MIN_ENTER_COST[MoveType.WHEELED] < UNREACHABLE);
});

test('unknown move types and terrain ids are rejected', () => {
  assert.throws(() => enterCost(9, Terrain.PLAIN), RangeError);
  assert.throws(() => enterCost(MoveType.WHEELED, 99), RangeError);
  assert.throws(() => enterCost(MoveType.WHEELED, 1.5), RangeError);
});
