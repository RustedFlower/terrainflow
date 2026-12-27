# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] — 2026-12-27

### Added

- Repository, homepage and issue tracker links in `package.json`.
- Dependabot configuration for GitHub Actions (`.github/dependabot.yml`).
- `pathCost(grid, moveType, path)` helper that sums the integer cost of a route
  and rejects non-adjacent, repeated or impassable cells.
- Clearance-aware routing: `NavGrid.clearanceAt(moveType, x, y)` and an optional
  `{ radius }` argument on `findPath` and `computeFlowField`, so units wider
  than one cell only use routes whose square footprint fits. Flow fields expose
  the `radius` they were built for. Closes #2.

### Changed

- CI now uses `actions/checkout@v7` and `actions/setup-node@v7`, which run on
  the current runner Node version.
- Test suite expanded to 36 tests (adds `pathCost` and clearance coverage).

## [0.1.0] — 2026-12-27

First public release.

### Added

- `NavGrid` with integer-cost, 8-directional, no-corner-cutting A* pathfinding
  (`findPath`) and single-sweep Dijkstra flow fields (`computeFlowField`).
- Flow-field query API: `costAt`, `isReachable`, `next`, `pathFrom`, plus the
  raw `costs` and `dirs` typed arrays for bulk readers.
- Terrain model with 13 terrain types and four movement classes
  (`wheeled`, `tracked`, `legged`, `hover`), including the per-terrain speed
  table and impassability rules (water, deep water, cliffs).
- Deterministic ordering contract: integer costs, fixed neighbour order,
  total heap ordering by `(f, h, cellIndex)`.
- Zero-dependency test suite (28 tests) using `node:test`.
- Benchmarks (`bench/benchmark.mjs`) and an ASCII route demo
  (`examples/ascii.mjs`).
- TypeScript declarations in `src/index.d.ts`.
