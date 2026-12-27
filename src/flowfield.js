import { UNREACHABLE } from './terrain.js';
import { DIR_X, DIR_Y, NO_DIR } from './directions.js';

/**
 * A flow field computed towards one goal cell for one movement type.
 *
 * `costAt` is the exact integer cost of the cheapest route from a cell to the
 * goal. Every non-goal cell with a finite cost stores the direction index of
 * the neighbour with the smaller cost, so following `next()` always walks
 * downhill and reaches the goal.
 *
 * Instances are snapshots: changing the grid afterwards does not affect a
 * field that was already computed.
 */
export class FlowField {
  /**
   * @param {number} width
   * @param {number} height
   * @param {Int32Array} costs
   * @param {Uint8Array} dirs
   * @param {{x: number, y: number}} goal
   * @param {number} moveType
   * @param {number} [radius] unit radius the field was built for (0 = point unit)
   */
  constructor(width, height, costs, dirs, goal, moveType, radius = 0) {
    this.width = width;
    this.height = height;
    this.costs = costs;
    this.dirs = dirs;
    this.goal = { x: goal.x, y: goal.y };
    this.moveType = moveType;
    this.radius = radius;
  }

  /** Cost from (x, y) to the goal, or UNREACHABLE. */
  costAt(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return UNREACHABLE;
    }
    return this.costs[y * this.width + x];
  }

  isReachable(x, y) {
    return this.costAt(x, y) < UNREACHABLE;
  }

  /**
   * The next cell to step to when standing on (x, y).
   * Returns null at the goal and on unreachable cells.
   */
  next(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return null;
    const d = this.dirs[y * this.width + x];
    if (d === NO_DIR) return null;
    return { x: x + DIR_X[d], y: y + DIR_Y[d] };
  }

  /**
   * Full route from (x, y) to the goal, including both ends, or null when
   * the cell cannot reach the goal.
   */
  pathFrom(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return null;
    const w = this.width;
    const path = [];
    let cx = x;
    let cy = y;
    const limit = w * this.height;
    for (let steps = 0; steps <= limit; steps++) {
      path.push({ x: cx, y: cy });
      if (this.costs[cy * w + cx] === 0) return path;
      const d = this.dirs[cy * w + cx];
      if (d === NO_DIR) return null;
      cx += DIR_X[d];
      cy += DIR_Y[d];
    }
    return null;
  }
}
