# Contributing to terrainflow

Thanks for taking the time to help. This project is small on purpose: zero
runtime dependencies, plain ESM, no build step.

## Getting started

Requires Node.js 18 or newer.

```sh
node --test              # run the test suite
npm run demo             # print the ASCII route demo
npm run bench            # run the benchmark (takes a few seconds)
```

## Ground rules

- **Keep search arithmetic integer.** Any new cost, multiplier, or heuristic
  must stay exact in integers (or be documented as a deliberately floored
  lower bound). Floating-point scores break the determinism contract.
- **Keep neighbour order and tie-breaking fixed.** If you add or reorder
  directions, update `docs/DESIGN.md`, the tests, and the direction legend in
  the README together.
- **No runtime dependencies.** Dev-time tooling is fine when it is optional.
- **Add a test for every behaviour change.** Bug fixes should come with a
  regression test that fails before the fix.
- **Do not mix refactors with behaviour changes.** Separate pull requests are
  easier to review and revert.

## Pull request checklist

- [ ] `node --test` passes locally.
- [ ] New public API is documented in `README.md` and typed in `src/index.d.ts`.
- [ ] `CHANGELOG.md` has an entry under `Unreleased` for user-visible changes.
- [ ] Benchmarks were re-run if the change touches a hot loop.

## Reporting issues

Please include:

- the smallest grid (rows of terrain ids) and the query that shows the problem;
- expected result and actual result;
- Node version and, if relevant, the runtime (browser, bundler, engine).

## Code style

Two-space indentation, single quotes, semicolons, trailing commas in multiline
literals. No linter is enforced yet; match the surrounding code.

## License

By contributing you agree that your contributions are licensed under the MIT
License.
