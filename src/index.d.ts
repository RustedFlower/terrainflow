# Type definitions for terrainflow

export declare const Terrain: {
  readonly PAVED: 0;
  readonly PLAIN: 1;
  readonly GRASS: 2;
  readonly MUD: 3;
  readonly SWAMP: 4;
  readonly ICE: 5;
  readonly SNOW: 6;
  readonly SAND: 7;
  readonly ROCK: 8;
  readonly SHALLOW_WATER: 9;
  readonly WATER: 10;
  readonly DEEP_WATER: 11;
  readonly CLIFF: 12;
};
export type TerrainId = (typeof Terrain)[keyof typeof Terrain];

export declare const MoveType: {
  readonly WHEELED: 0;
  readonly TRACKED: 1;
  readonly LEGGED: 2;
  readonly HOVER: 3;
};
export type MoveTypeValue = (typeof MoveType)[keyof typeof MoveType];

export declare const TERRAIN_COUNT: 13;
export declare const MOVE_COUNT: 4;
export declare const TERRAIN_NAMES: readonly string[];
export declare const MOVE_NAMES: readonly ['wheeled', 'tracked', 'legged', 'hover'];
export declare const SPEED_MULTIPLIERS: readonly (readonly (number | null)[])[];
export declare const COST_SCALE: 1000;
export declare const DIAGONAL_RATIO: 1414;
export declare const IMPASSABLE: 0;
export declare const UNREACHABLE: number;
export declare const MIN_ENTER_COST: Int32Array;

export declare function assertMoveType(moveType: number): void;
export declare function enterCost(moveType: number, terrainId: number): number;
export declare function stepCost(cellCost: number, diagonal: boolean): number;
export declare function pathCost(
  grid: NavGrid,
  moveType: number,
  path: Cell[],
): number;

export declare const DIR_X: Int8Array;
export declare const DIR_Y: Int8Array;
export declare const NO_DIR: 255;
export declare function isDiagonal(dir: number): boolean;
export declare function opposite(dir: number): number;

export interface Cell {
  x: number;
  y: number;
}

export interface PathOptions {
  /** Unit radius in cells; cells need clearance >= radius + 1. Default 0. */
  radius?: number;
}

export declare class FlowField {
  readonly width: number;
  readonly height: number;
  readonly costs: Int32Array;
  readonly dirs: Uint8Array;
  readonly goal: Cell;
  readonly moveType: number;
  readonly radius: number;
  costAt(x: number, y: number): number;
  isReachable(x: number, y: number): boolean;
  next(x: number, y: number): Cell | null;
  pathFrom(x: number, y: number): Cell[] | null;
}

export declare class NavGrid {
  readonly width: number;
  readonly height: number;
  readonly terrain: Uint8Array;
  constructor(width: number, height: number, terrain: ArrayLike<number>);
  static fromRows(rows: number[][]): NavGrid;
  terrainAt(x: number, y: number): number;
  setTerrain(x: number, y: number, terrainId: number): void;
  isPassable(moveType: number, x: number, y: number): boolean;
  enterCostAt(moveType: number, x: number, y: number): number;
  clearanceAt(moveType: number, x: number, y: number): number;
  findPath(
    start: Cell,
    goal: Cell,
    moveType: number,
    options?: PathOptions,
  ): Cell[] | null;
  computeFlowField(
    goal: Cell,
    moveType: number,
    options?: PathOptions,
  ): FlowField;
}

export declare class MinHeap {
  readonly size: number;
  lastF: number;
  constructor(initialCapacity?: number);
  clear(): void;
  push(idx: number, f: number, h: number): void;
  pop(): number;
}
