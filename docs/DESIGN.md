# Design notes

This document explains the cost model, the two search algorithms, and the
determinism contract. It is meant for contributors and for anyone deciding
whether the library fits their game.

## 1. Cost model

Every cell has an **enter cost** for each movement class:

```
enter(move, terrain) = round(1000 / speed(move, terrain))   // speed > 0
enter(move, terrain) = 0                                    // impassable
```

`1000` is `COST_SCALE`. It is arbitrary; it simply gives three decimal digits
of speed resolution while keeping every cost an integer. A speed-1 straight
step therefore costs 1000 units.

A diagonal step multiplies the destination's enter cost by `1414 / 1000` and
rounds:

```
stepCost = round(cellCost * 1414 / 1000)
```

`1414` is the integer approximation of 1000·√2. Using an integer ratio rather
than `Math.SQRT2` keeps the arithmetic identical everywhere.

Two consequences worth knowing:

- **Terrain cost is paid on entry, not on exit.** This lets the start cell be
  free, which is what most RTS movement code expects.
- **The graph is directed in general.** Moving from plain into swamp costs
  5000; moving back from swamp into plain costs 1000. Both searches must use
  the same convention (see §3, where the flow-field sweep gets this right by
  paying the cost of the cell being popped, not the neighbour being relaxed).

## 2. A* for a single unit

- 8-directional neighbours, relaxed in the order E, NE, N, NW, W, SW, S, SE.
- A diagonal step is rejected unless both orthogonal neighbours are passable
  (no cutting through blocked corners).
- Heuristic: octile distance × the cheapest enter cost available to the
  movement class, floored:

```
h(x, y) = floor((diag * 1414 + straight * 1000) * minEnter / 1000)
```

  Since `1414 / 1000 < √2`, and every step costs at least `minEnter` (or its
  rounded diagonal), the heuristic never overestimates.
- The open set is a binary heap over typed arrays. Entries are ordered by
  `(f, h, cellIndex)`, which makes the pop order total and deterministic.
- Scratch arrays (`g`, `parent`, `seen`, `closed`) live on the grid and are
  reused across queries. A monotonically increasing search id marks cells
  touched by the current query, so no array is cleared between calls.

## 3. Flow fields for a group

Flow field = one Dijkstra sweep from the goal over the whole grid, stored as:

- `costs: Int32Array` — cheapest cost from each cell to the goal;
- `dirs: Uint8Array` — index of the neighbour that steps downhill.

Because the edge cost depends on the *destination* cell, a backward sweep from
the goal must add the enter cost of the cell being popped (`cur`), not the
neighbour being relaxed (`ni`):

```
costs[ni] = costs[cur] + stepCost(enter(move, terrain[cur]), diagonal)
```

This was an actual bug caught by the test that compares A* path costs against
flow-field costs on every cell of a mixed map; the test still guards it.

Diagonal expansion applies the same no-corner-cutting rule as A*. The goal
cell has cost 0 and no direction, so `next()` returns `null` there.

Memory per field: 4 bytes (cost) + 1 byte (direction) per cell. A 512×512 map
costs about 1.25 MB, shared by every unit heading to that goal.

Iteration order and tie-breaking are the same as A*: fixed direction order,
heap ordered by `(cost, 0, cellIndex)`. When several neighbours give the same
cost, the first one relaxed (in fixed direction order) keeps the slot, so the
direction field is reproducible.

## 4. Clearance (unit radius)

A unit with `radius` r may only stand on a cell whose entire (2r+1)×(2r+1)
square is passable and inside the grid. Instead of testing that footprint per
query, each movement type gets a lazily built clearance table:

- impassable cells have clearance 0;
- a passable cell's clearance is the Chebyshev distance to the nearest
  impassable cell or to the outside of the grid, so `clearance >= r + 1` is
  exactly the footprint condition;
- the table is a multi-source BFS from impassable cells (distance 0) and
  border cells (distance 1), O(width × height), cached per movement type and
  cleared by `setTerrain`.

`findPath(..., { radius })` and `computeFlowField(..., { radius })` expand only
into cells meeting `clearance >= radius + 1`; diagonal moves additionally
require both orthogonal neighbours to meet it. Cells that do not meet the
threshold are left `UNREACHABLE` in the field, and a field records the `radius`
it was built for. Radius 0 takes the original code path and never builds the
clearance table.

## 5. Determinism contract

Given the same `terrain` array, the same `moveType`, and the same query, the
output does not depend on:

- the platform or JS engine (all arithmetic is integer-exact);
- the order of previous queries (scratch arrays are versioned by search id);
- insertion timing or hash iteration (no hashing or iteration over unordered
  collections occurs in a search).

Out of scope: parallelism, incremental updates after `setTerrain`, and
floating-point unit positions. The engine on top of this library is
responsible for its own fixed-point movement integration.

## 6. Known limits

- Flat grid search; no HPA*/contraction hierarchies yet.
- Clearance uses square (Chebyshev) footprints; circular footprints are not
  modelled.
- Static terrain only within a computed field.
- No steering or local avoidance: a unit that reads `next()` is expected to
  move cell to cell.

## 7. Future work

1. Incremental repair of a field after small terrain edits.
2. Hierarchical abstraction for very large maps.
3. WASM build for engines that want a typed ABI.
4. Replay fixtures to lock the determinism contract across releases.
