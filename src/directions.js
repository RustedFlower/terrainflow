/**
 * Eight-neighbour direction tables.
 *
 * Index layout is fixed and part of the deterministic contract:
 *   0 E, 1 NE, 2 N, 3 NW, 4 W, 5 SW, 6 S, 7 SE
 * Even indices are straight moves, odd indices are diagonal moves.
 * Screen-style coordinates: y grows downward, so NE is (1, -1).
 */

export const NO_DIR = 255;

export const DIR_X = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
export const DIR_Y = new Int8Array([0, -1, -1, -1, 0, 1, 1, 1]);

export function isDiagonal(dir) {
  return (dir & 1) === 1;
}

export function opposite(dir) {
  return (dir + 4) & 7;
}
