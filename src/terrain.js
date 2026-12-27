/**
 * Terrain and movement-type vocabulary shared by the whole package.
 *
 * The speed multipliers follow the design table of The Rusted Flower, a
 * pixel-art RTS: four ground movement classes, twelve terrain types, hover
 * unaffected by terrain and able to cross water, cliffs impassable to all.
 */

export const Terrain = Object.freeze({
  PAVED: 0,
  PLAIN: 1,
  GRASS: 2,
  MUD: 3,
  SWAMP: 4,
  ICE: 5,
  SNOW: 6,
  SAND: 7,
  ROCK: 8,
  SHALLOW_WATER: 9,
  WATER: 10,
  DEEP_WATER: 11,
  CLIFF: 12,
});

export const MoveType = Object.freeze({
  WHEELED: 0,
  TRACKED: 1,
  LEGGED: 2,
  HOVER: 3,
});

export const TERRAIN_COUNT = 13;
export const MOVE_COUNT = 4;

export const TERRAIN_NAMES = Object.freeze([
  'paved',
  'plain',
  'grass',
  'mud',
  'swamp',
  'ice',
  'snow',
  'sand',
  'rock',
  'shallow_water',
  'water',
  'deep_water',
  'cliff',
]);

export const MOVE_NAMES = Object.freeze(['wheeled', 'tracked', 'legged', 'hover']);

/**
 * Speed multiplier indexed as [terrain][move].
 * `null` means the terrain is impassable for that movement class.
 *
 * Hover is 1 on every terrain it can enter, per the design rules.
 * Shallow water is passable to all ground units and carries no penalty.
 */
export const SPEED_MULTIPLIERS = Object.freeze([
  Object.freeze([1.7, 0.9, 1.0, 1.0]), // PAVED
  Object.freeze([1.1, 1.0, 1.0, 1.0]), // PLAIN
  Object.freeze([1.0, 1.0, 1.0, 1.0]), // GRASS
  Object.freeze([0.5, 1.0, 0.5, 1.0]), // MUD
  Object.freeze([0.2, 0.5, 0.2, 1.0]), // SWAMP
  Object.freeze([1.6, 1.0, 1.3, 1.0]), // ICE
  Object.freeze([0.5, 0.9, 0.7, 1.0]), // SNOW
  Object.freeze([0.8, 0.9, 0.2, 1.0]), // SAND
  Object.freeze([0.6, 0.7, 1.3, 1.0]), // ROCK
  Object.freeze([1.0, 1.0, 1.0, 1.0]), // SHALLOW_WATER
  Object.freeze([null, null, null, 1.0]), // WATER
  Object.freeze([null, null, null, 1.0]), // DEEP_WATER
  Object.freeze([null, null, null, null]), // CLIFF
]);

/** Cost of a speed-1 straight step. All costs are integers of this unit. */
export const COST_SCALE = 1000;

/** 1000 * sqrt(2), rounded — the diagonal multiplier, kept integer. */
export const DIAGONAL_RATIO = 1414;

/** Entering a cell with cost 0 is not allowed. */
export const IMPASSABLE = 0;

/** Sentinel cost for "no route exists". Kept far below 2^31 so sums stay safe. */
export const UNREACHABLE = 0x3fffffff;

function buildEnterCosts() {
  const table = [];
  for (let m = 0; m < MOVE_COUNT; m++) {
    const row = new Int32Array(TERRAIN_COUNT);
    for (let t = 0; t < TERRAIN_COUNT; t++) {
      const speed = SPEED_MULTIPLIERS[t][m];
      row[t] = speed === null ? IMPASSABLE : Math.round(COST_SCALE / speed);
    }
    table.push(row);
  }
  return table;
}

/** ENTER_COST[move][terrain] -> integer cost, or 0 when impassable. */
export const ENTER_COST = Object.freeze(buildEnterCosts());

/** Cheapest possible cost of entering any passable cell, per movement type. */
export const MIN_ENTER_COST = (() => {
  const out = new Int32Array(MOVE_COUNT);
  for (let m = 0; m < MOVE_COUNT; m++) {
    let min = UNREACHABLE;
    for (let t = 0; t < TERRAIN_COUNT; t++) {
      const c = ENTER_COST[m][t];
      if (c !== IMPASSABLE && c < min) min = c;
    }
    out[m] = min;
  }
  return out;
})();

export function assertMoveType(moveType) {
  if (!Number.isInteger(moveType) || moveType < 0 || moveType >= MOVE_COUNT) {
    throw new RangeError(`Unknown move type: ${moveType}`);
  }
}

/**
 * Integer cost of entering `terrainId` with `moveType`.
 * Returns IMPASSABLE (0) when the terrain cannot be entered.
 */
export function enterCost(moveType, terrainId) {
  assertMoveType(moveType);
  if (
    !Number.isInteger(terrainId) ||
    terrainId < 0 ||
    terrainId >= TERRAIN_COUNT
  ) {
    throw new RangeError(`Unknown terrain id: ${terrainId}`);
  }
  return ENTER_COST[moveType][terrainId];
}

/**
 * Cost of a single step into a cell whose enter cost is `cellCost`.
 * Diagonal steps cost sqrt(2) times as much, rounded to an integer.
 */
export function stepCost(cellCost, diagonal) {
  return diagonal
    ? Math.round((cellCost * DIAGONAL_RATIO) / COST_SCALE)
    : cellCost;
}
