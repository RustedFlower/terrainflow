# terrainflow

Deterministic flow-field and A* pathfinding for RTS armies on heterogeneous terrain.

- **Terrain-aware.** Four ground movement classes (`wheeled`, `tracked`, `legged`, `hover`) with a per-terrain speed table, so a wheeled unit and a tracked unit are routed differently across the same map.
- **Built for many units.** Compute one flow field per goal and let every unit heading there read its next step from the same typed arrays, instead of running one search per unit.
- **Footprint-aware.** Pass `{ radius }` to route wide units only through cells whose whole square footprint is open.
- **Deterministic by construction.** Integer costs, fixed neighbour order, total tie-breaking. The same grid and the same query produce the same result on every run and platform.
- **Zero dependencies.** Plain ESM, runs in Node and the browser. Tests use the built-in `node:test` runner.

> **Status: 0.1.0, early public release.** The terrain model comes from the design
> documents of *The Rusted Flower*, a pixel-art RTS. APIs may still change; see
> the roadmap at the end.

## Install

```sh
npm install terrainflow
```

Not on npm yet? Use it directly from this repository:

```js
import { NavGrid, Terrain, MoveType } from './src/index.js';
```

## Quick start

```js
import { NavGrid, Terrain, MoveType } from 'terrainflow';

// 5x3 map with a mud belt across the middle row.
const grid = NavGrid.fromRows([
  [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
  [Terrain.PLAIN, Terrain.MUD,   Terrain.MUD,   Terrain.MUD,   Terrain.PLAIN],
  [Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN, Terrain.PLAIN],
]);

// One unit: A* route from (0,1) to (4,1).
const path = grid.findPath({ x: 0, y: 1 }, { x: 4, y: 1 }, MoveType.WHEELED);
// wheeled detours around the mud: 5 cells, cost 4388
// tracked crosses it:            5 cells, cost 4000

// Many units sharing one target: one flow field, any number of readers.
const field = grid.computeFlowField({ x: 4, y: 1 }, MoveType.WHEELED);
field.costAt(0, 1);    // 4388 — exact cheapest cost to the goal
field.next(0, 1);      // { x: 1, y: 0 } — next cell to step to
field.pathFrom(0, 1);  // full route, ending at the goal
```

A small runnable demo prints a route comparison as ASCII art:

```sh
npm run demo
```

```
SBBBBBwwww==
=::,%%tt^^w=
.:,,%~~t^^=w
..,,,~~~t..w
.ss,,,~~t##w
sss..,~~t#.w
s^^..,,~tttw
^^....,~~.=G
```

`w` is part of the wheeled route, `t` part of the tracked route, `B` shared.

## Terrain model

Speed is a multiplier on the unit's base speed. Cost to **enter** a cell is
`round(1000 / speed)` integer units; a diagonal step multiplies by `1414 / 1000`
(≈ √2). `—` means impassable.

| Terrain         | Wheeled    | Tracked    | Legged     | Hover   |
| --------------- | ---------- | ---------- | ---------- | ------- |
| Paved           | 1.7 (588)  | 0.9 (1111) | 1.0 (1000) | 1.0 (1000) |
| Plain           | 1.1 (909)  | 1.0 (1000) | 1.0 (1000) | 1.0 (1000) |
| Grass           | 1.0 (1000) | 1.0 (1000) | 1.0 (1000) | 1.0 (1000) |
| Mud             | 0.5 (2000) | 1.0 (1000) | 0.5 (2000) | 1.0 (1000) |
| Swamp           | 0.2 (5000) | 0.5 (2000) | 0.2 (5000) | 1.0 (1000) |
| Ice             | 1.6 (625)  | 1.0 (1000) | 1.3 (769)  | 1.0 (1000) |
| Snow            | 0.5 (2000) | 0.9 (1111) | 0.7 (1429) | 1.0 (1000) |
| Sand            | 0.8 (1250) | 0.9 (1111) | 0.2 (5000) | 1.0 (1000) |
| Rock            | 0.6 (1667) | 0.7 (1429) | 1.3 (769)  | 1.0 (1000) |
| Shallow water   | 1.0 (1000) | 1.0 (1000) | 1.0 (1000) | 1.0 (1000) |
| Water           | —          | —          | —          | 1.0 (1000) |
| Deep water      | —          | —          | —          | 1.0 (1000) |
| Cliff           | —          | —          | —          | —          |

Rules enforced by the table: hover ignores terrain speed and is the only class
that crosses deep water; every ground class can wade through shallow water;
cliffs block everything. The ice *acceleration* penalty is a movement-layer
concern and is not modelled here.

## API

### `new NavGrid(width, height, terrainFlat)` / `NavGrid.fromRows(rows)`

`terrain` is a flat row-major `Uint8Array` (or array) of `Terrain` values with
length `width * height`. `fromRows` accepts an array of row arrays. The grid
copies the input, so later edits to the source array do not leak into it.

| Method | Returns | Notes |
| ------ | ------- | ----- |
| `terrainAt(x, y)` | terrain id | throws `RangeError` out of bounds |
| `setTerrain(x, y, id)` | — | affects future queries; existing flow fields keep their snapshot |
| `isPassable(moveType, x, y)` | boolean | out of bounds is `false` |
| `enterCostAt(moveType, x, y)` | integer | `0` when impassable or out of bounds |
| `findPath(start, goal, moveType, options?)` | `{x, y}[] \| null` | optimal A* route including both ends; `options.radius` for footprint |
| `computeFlowField(goal, moveType, options?)` | `FlowField` | one Dijkstra sweep for the whole grid; `options.radius` for footprint |
| `clearanceAt(moveType, x, y)` | integer | footprint budget: `0` impassable, `k` supports radius `k - 1` |

Movement rules: 8-directional; a diagonal step is allowed only when both
orthogonal neighbours are passable (no slipping past corners); the cost of a
step is the enter cost of its destination cell; the start cell is free and
must be passable, otherwise `findPath` returns `null`.

### Unit radius and clearance

A unit with `radius: 1` occupies a 3×3 square around its cell, so it may only
stand where every cell in that square is passable and inside the grid:

```js
// cell (3, 1) touches a cliff, so clearance is 1 — a point unit can use it,
// a radius-1 unit cannot.
grid.clearanceAt(MoveType.WHEELED, 3, 1); // 1

const wide = grid.findPath(start, goal, MoveType.WHEELED, { radius: 1 });
const field = grid.computeFlowField(goal, MoveType.WHEELED, { radius: 1 });
field.radius; // 1
```

Clearance is computed lazily per movement type and invalidated by
`setTerrain`. In a radius-aware flow field, cells below the required clearance
stay `UNREACHABLE`, and diagonal moves require both orthogonal neighbours to
meet the same clearance.

### `FlowField`

| Member | Description |
| ------ | ----------- |
| `costs` | `Int32Array` — exact cost to the goal per cell, `UNREACHABLE` for none |
| `dirs` | `Uint8Array` — direction index to the next cell, `255` for none |
| `goal`, `moveType`, `radius`, `width`, `height` | metadata |
| `costAt(x, y)` | cost, or `UNREACHABLE` out of bounds |
| `isReachable(x, y)` | boolean |
| `next(x, y)` | `{x, y}` next cell, or `null` at the goal / unreachable cells |
| `pathFrom(x, y)` | full route to the goal, or `null` |

Direction indices are fixed: `0 E, 1 NE, 2 N, 3 NW, 4 W, 5 SW, 6 S, 7 SE`
(y grows downward, so NE is `(1, -1)`).

### Constants and helpers

`Terrain`, `MoveType`, `TERRAIN_NAMES`, `MOVE_NAMES`, `SPEED_MULTIPLIERS`,
`COST_SCALE` (1000), `DIAGONAL_RATIO` (1414), `IMPASSABLE` (0), `UNREACHABLE`,
`MIN_ENTER_COST`, `enterCost(moveType, terrainId)`, `stepCost(cellCost, diagonal)`.

`pathCost(grid, moveType, path)` sums the integer cost of a route (the start
cell is free) and throws `RangeError` when the route jumps, repeats a cell, or
enters terrain the movement class cannot use.

`UNREACHABLE` is `0x3fffffff`, far below `2^31 - 1`, so adding a few cell costs
to it can never wrap around.

## Determinism

Intended for lockstep simulations where every client must agree cell for cell:

- costs are integers; there is no floating-point value in a stored score
  (`g` values are integers held in a `Float64Array`, exact up to 2^53);
- the diagonal factor is the integer `1414 / 1000`, rounded per step;
- neighbours are relaxed in the fixed order E, NE, N, NW, W, SW, S, SE;
- the heap orders entries by `(f, h, cellIndex)` — a total order, so ties never
  depend on insertion timing;
- no randomness, no clock, no locale, no `Map`/`Set` iteration in any search.

Tests assert repeatability on pseudo-random mixed maps and compare A* paths
against flow-field costs cell by cell.

## Performance

One example run, single thread, Node v22.19.0, Windows 11 x64 desktop
(256×256 mixed-terrain map, wheeled movement, 64 goals, no warm-up — treat it
as an order of magnitude, not a guarantee):

| Workload | Result |
| -------- | ------ |
| A* single-unit query | 3.1 ms average (200 queries, 199 reachable) |
| Flow field build | 12.1 ms average (64 fields, ~58.5k reachable cells each) |
| 10,000 units × 300 ticks reading one field | 20.7 ms total, ~57M unit-steps/s |

A flow field costs one 4-byte cost cell plus one direction byte per grid cell
(≈ 1.25 MB for 512×512), which is why thousands of units can share it.

Reproduce with `npm run bench`.

## Testing

```sh
npm test
```

36 tests cover the speed table, enter costs, diagonal rounding, no-corner-cutting,
water/hover/cliff rules, clearance budgets and radius-aware routing, path cost
equality between A* and flow fields, `pathCost` validation, snapshot behaviour,
boundary handling, and cross-run determinism.

## Limitations and roadmap

Being honest about what this is **not** yet:

- **Square footprints only.** Clearance is a Chebyshev (square) radius; circular
  footprints and formation widths are not modelled.
- **No hierarchical search.** A* and Dijkstra are flat over the grid. Maps much
  larger than ~256×256 will want HPA* or a coarse graph.
- **Static terrain.** Dynamic obstacles and per-tick terrain changes need a
  rebuild; incremental updates are not implemented.
- **Routing only.** This is not a steering or local-avoidance system; units
  following the same field can overlap.
- **Ice acceleration** is not modelled (only its speed multiplier).

Planned, roughly in order: incremental field repair, hierarchical pathfinding,
WASM build, deterministic replay fixtures.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
first; keep changes focused, add tests, and run `npm test` before opening a PR.

## License

[MIT](LICENSE)
