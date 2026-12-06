// Track A: six-view secure-first two-phase solver for rubiks-cube-solver-01-run-20261206.
//
// Per cube, in each of six orientations (a different face on top): first SECURE a
// solution of at most 22 moves (solve with first: true), then IMPROVE it with a fixed
// node budget, searching for a strictly shorter solution and keeping the secured one
// when the budget finds nothing. The shortest solution over all six views wins; the
// result is move-cancelled. Budgets are node counts, never the wall clock, so two runs
// write the same bytes.
//
// The solver is make.fun's two-phase 1.0.0 (twophase.mjs, cube.mjs; MIT, NOTICE), and
// the six views are whole-cube rotations built from 3D facelet geometry: a rotation
// permutes the 54 facelets, and relabelling the colours by the same face map puts the
// centres back, so the rotated string names the conjugate cube, a legal cube the
// solver can take. A move found in the rotated frame turns back through the inverse
// face map, same power, and solves the original cube (verified on all 10 practice
// cubes x 6 views before this entry was written).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fixed node budget for the improve step, per view. Secure-first costs extra, on
// top: the worst practice cube needs ~2.6M nodes to secure its first <=22 solution
// in one view.
const IMPROVE_NODES = 8000000;

// ---------------------------------------------------------------- whole-cube rotations

const FACES = 'URFDLB';

// Each facelet's position (x toward R, y toward U, z toward F) and outward normal,
// from the Kociemba facelet order (U rows run B->F, D rows F->B, side faces U->D).
function posNrm(face, r, c) {
  switch (face) {
    case 0: return [[c - 1, 1, r - 1], [0, 1, 0]];
    case 1: return [[1, 1 - r, 1 - c], [1, 0, 0]];
    case 2: return [[c - 1, 1 - r, 1], [0, 0, 1]];
    case 3: return [[c - 1, -1, 1 - r], [0, -1, 0]];
    case 4: return [[-1, 1 - r, c - 1], [-1, 0, 0]];
    case 5: return [[1 - c, 1 - r, -1], [0, 0, -1]];
  }
}
const KEY = new Map();
for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const [p, n] = posNrm(f, r, c);
  KEY.set(p.join(',') + '|' + n.join(','), f * 9 + r * 3 + c);
}
const FACE_NRM = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const FACE_OF_NRM = new Map(FACE_NRM.map((n, i) => [n.join(','), i]));
const mul = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];

function makeRot(M) {
  const perm = new Array(54);
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const [p, n] = posNrm(f, r, c);
    perm[KEY.get(mul(M, p).join(',') + '|' + mul(M, n).join(','))] = f * 9 + r * 3 + c;
  }
  const faceMap = FACE_NRM.map((n) => FACE_OF_NRM.get(mul(M, n).join(',')));
  const invFace = new Array(6);
  faceMap.forEach((g, f) => { invFace[g] = f; });
  return {
    applyStr(s) { const o = new Array(54); for (let j = 0; j < 54; j++) o[j] = FACES[faceMap[FACES.indexOf(s[perm[j]])]]; return o.join(''); },
    back(moves) { return moves.map((m) => invFace[(m / 3) | 0] * 3 + (m % 3)); },
  };
}
// The six views: identity and the quarter/half turns about x and z, putting each of
// U, B, D, F, R, L on top in turn.
const ROTS = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, -1]],
  [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
].map(makeRot);

// ---------------------------------------------------------------- move clean-up

// Cancels adjacent turns of the same face (U U' -> nothing, U U -> U2, ...). The
// solver never emits them, and the inverse face map keeps faces distinct, so this is
// a safety net only.
function cancelMoves(moves) {
  const out = [];
  for (const m of moves) {
    const f = (m / 3) | 0;
    const amt = m % 3 === 0 ? 1 : m % 3 === 1 ? 2 : 3;
    const top = out[out.length - 1];
    if (top !== undefined && ((top / 3) | 0) === f) {
      const tamt = top % 3 === 0 ? 1 : top % 3 === 1 ? 2 : 3;
      const sum = (tamt + amt) % 4;
      out.pop();
      if (sum === 1) out.push(f * 3);
      else if (sum === 2) out.push(f * 3 + 1);
      else if (sum === 3) out.push(f * 3 + 2);
    } else out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------- the solve

function solveCube(cube) {
  const facelets = cube.toFacelets();
  let best = null;
  let bestLen = Infinity;
  for (const rot of ROTS) {
    const rc = Cube.fromFacelets(rot.applyStr(facelets));
    if (rc === null) continue;
    const secured = solve(rc, { maxLength: 22, first: true });
    if (secured.moves === null) continue;
    let cur = secured.moves;
    const improved = solve(rc, { maxLength: cur.length - 1, nodes: IMPROVE_NODES });
    if (improved.moves !== null) cur = improved.moves;
    const back = cancelMoves(rot.back(cur));
    if (back.length < bestLen) {
      best = back;
      bestLen = back.length;
    }
  }
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
