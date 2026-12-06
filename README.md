# Rubik's Cube Solver — Track A

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/Abkhas/rubiks-cube-entry/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/Abkhas/rubiks-cube-entry/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

Six-view secure-first two-phase solver for `rubiks-cube-solver-01-run-20261206`.

Per cube, in each of six orientations (a different face on top): secure a solution of
at most 22 moves, then improve it with a fixed node budget (8M nodes/view), keeping
the shortest solution over all views. Budgets are node counts, never the wall clock,
so two runs write the same bytes.

Built on make.fun's two-phase 1.0.0 (`cube.mjs`, `twophase.mjs`; MIT, see NOTICE).
Practice score: **692,572** (10/10 answered, lengths 19, 20, 19, 20, 19, 19, 21, 18, 19, 18).

Run: `MAKEFUN_INPUT_DIR=<input> MAKEFUN_OUTPUT_DIR=<output> node main.ts`
