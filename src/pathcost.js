import { DIAGONAL_RATIO, assertMoveType } from './terrain.js';

/**
 * Sum of integer step costs along a route, in the same units as A* scores and
 * flow-field costs. The start cell is free; every following cell pays its
 * enter cost, multiplied by 1414/1000 (rounded) on diagonal steps.
 *
 * Throws when the route is not a chain of adjacent, passable cells, so a
 * caller cannot silently score a path the grid would never allow.
 *
 * @param {{ enterCostAt(moveType: number, x: number, y: number): number }} grid
 * @param {number} moveType a MoveType value
 * @param {{x: number, y: number}[]} path adjacent cells, including both ends
 * @returns {number}
 */
export function pathCost(grid, moveType, path) {
  if (!grid || typeof grid.enterCostAt !== 'function') {
    throw new TypeError('grid must be a NavGrid');
  }
  assertMoveType(moveType);
  if (!Array.isArray(path) || path.length === 0) {
    throw new TypeError('path must be a non-empty array of cells');
  }

  let total = 0;
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < path.length; i++) {
    const cell = path[i];
    if (!cell) throw new TypeError(`Invalid cell at index ${i}`);
    const enter = grid.enterCostAt(moveType, cell.x, cell.y);
    if (enter === 0) {
      throw new RangeError(
        `Cell (${cell.x}, ${cell.y}) is impassable or out of bounds for move type ${moveType}`,
      );
    }
    if (i > 0) {
      const dx = Math.abs(cell.x - prevX);
      const dy = Math.abs(cell.y - prevY);
      if (dx > 1 || dy > 1 || (dx === 0 && dy === 0)) {
        throw new RangeError(`Path is not a chain of adjacent cells at index ${i}`);
      }
      total +=
        dx === 1 && dy === 1
          ? Math.round((enter * DIAGONAL_RATIO) / 1000)
          : enter;
    }
    prevX = cell.x;
    prevY = cell.y;
  }
  return total;
}
