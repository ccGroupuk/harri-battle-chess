// Three-player chess on the classic six-sided, 96-square board.
//
// The board is three segments, one per player. Each segment is 8 files
// (a-h, index 0-7) by 4 ranks (index 0 = back rank, 3 = next to the centre).
// A player's files a-d border the previous player's files h-e across the
// centre line, and files e-h border the next player's files d-a. Crossing the
// centre flips both the file and the direction of travel, which is what makes
// the board "bend". Diagonals through the very centre fork into two cells.

export type TPColor = 0 | 1 | 2; // 0 = Heroes (you), 1 = X-Men, 2 = Villains
export type TPPieceType = "king" | "queen" | "rook" | "bishop" | "knight" | "pawn";

export interface TPPiece {
  type: TPPieceType;
  color: TPColor;
}

export interface Cell {
  s: number; // segment 0-2
  f: number; // file 0-7
  r: number; // rank 0-3
}

export type TPBoard = (TPPiece | null)[]; // 96 cells, indexed by cellIndex()

export interface TPMove {
  from: number;
  to: number;
  promotion?: TPPieceType;
}

export interface TPState {
  board: TPBoard;
  turn: TPColor;
  alive: [boolean, boolean, boolean];
  winner: TPColor | null;
  drawn: boolean;
  quietMoves: number; // moves since the last capture or pawn move
  moveCount: number;
  lastMove: TPMove | null;
  log: string[];
}

export const TEAM_NAMES: Record<TPColor, string> = {
  0: "Heroes",
  1: "X-Men",
  2: "Villains",
};

export const TP_CHARACTER_NAMES: Record<TPPieceType, [string, string, string]> = {
  king: ["Captain America", "Professor X", "Red Skull"],
  queen: ["Wonder Woman", "Jean Grey", "Hela"],
  rook: ["Spider-Man", "Colossus", "Venom"],
  bishop: ["Dr. Strange", "Storm", "Loki"],
  knight: ["Black Panther", "Wolverine", "Killmonger"],
  pawn: ["Ant-Man", "X-Recruit", "Ultron Drone"],
};

export const PIECE_VALUES: Record<TPPieceType, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 1000,
};

export const FILES = "abcdefgh";

export function cellIndex(c: Cell): number {
  return c.s * 32 + c.r * 8 + c.f;
}

export function cellOf(i: number): Cell {
  return { s: Math.floor(i / 32), f: i % 8, r: Math.floor((i % 32) / 8) };
}

export function cellName(i: number): string {
  const c = cellOf(i);
  return `${TEAM_NAMES[c.s as TPColor][0]}-${FILES[c.f]}${c.r + 1}`;
}

// ---------- geometry ----------

interface Walker {
  c: Cell;
  df: number;
  dr: number;
}

// One orthogonal step along the file axis (axis "f") or rank axis ("r").
// Directions are expressed in the frame of the segment the walker is in.
function stepOrth(w: Walker, axis: "f" | "r"): Walker | null {
  const { c, df, dr } = w;
  if (axis === "f") {
    const nf = c.f + df;
    if (nf < 0 || nf > 7) return null;
    return { c: { ...c, f: nf }, df, dr };
  }
  const nr = c.r + dr;
  if (nr < 0) return null;
  if (nr <= 3) return { c: { ...c, r: nr }, df, dr };
  // Crossing the centre line into a neighbouring segment.
  const t = c.f < 4 ? (c.s + 2) % 3 : (c.s + 1) % 3;
  return { c: { s: t, f: 7 - c.f, r: 3 }, df: -df, dr: -dr };
}

function same(a: Walker, b: Walker): boolean {
  return a.c.s === b.c.s && a.c.f === b.c.f && a.c.r === b.c.r;
}

// A diagonal step. Normally both orders of (file step, rank step) land on the
// same cell; next to the centre they differ, and the diagonal forks.
function stepDiag(w: Walker): Walker[] {
  const a1 = stepOrth(w, "f");
  const a = a1 ? stepOrth(a1, "r") : null;
  const b1 = stepOrth(w, "r");
  const b = b1 ? stepOrth(b1, "f") : null;
  if (a && b) return same(a, b) ? [a] : [a, b];
  if (a) return [a];
  if (b) return [b];
  return [];
}

const ORTHO: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAG: [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function orthAxis(df: number): "f" | "r" {
  return df !== 0 ? "f" : "r";
}

// Cells reached by sliding (or one step if !slide). Stops at the first piece.
function rays(board: TPBoard, from: number, dirs: [number, number][], diagonal: boolean, slide: boolean): number[] {
  const out = new Set<number>();
  const start = cellOf(from);
  for (const [df, dr] of dirs) {
    let frontier: Walker[] = [{ c: start, df, dr }];
    const seen = new Set<string>();
    while (frontier.length) {
      const next: Walker[] = [];
      for (const w of frontier) {
        const steps = diagonal ? stepDiag(w) : [stepOrth(w, orthAxis(df))].filter((x): x is Walker => !!x);
        for (const n of steps) {
          const idx = cellIndex(n.c);
          const key = `${idx}:${n.df}:${n.dr}`;
          if (idx === from || seen.has(key)) continue;
          seen.add(key);
          out.add(idx);
          if (slide && !board[idx]) next.push(n);
        }
      }
      frontier = next;
    }
  }
  return Array.from(out);
}

function knightTargets(from: number): number[] {
  const start = cellOf(from);
  const out = new Set<number>();
  const near = new Set<number>(kingTargets(from));
  for (const [df, dr] of DIAG) {
    // Two along one axis, one along the other, in every order.
    const plans: ("f" | "r")[][] = [
      ["f", "f", "r"],
      ["f", "r", "f"],
      ["r", "f", "f"],
      ["r", "r", "f"],
      ["r", "f", "r"],
      ["f", "r", "r"],
    ];
    for (const plan of plans) {
      let w: Walker | null = { c: start, df, dr };
      for (const ax of plan) {
        if (!w) break;
        w = stepOrth(w, ax);
      }
      if (w) {
        const idx = cellIndex(w.c);
        if (idx !== from && !near.has(idx)) out.add(idx);
      }
    }
  }
  return Array.from(out);
}

function kingTargets(from: number): number[] {
  const start = cellOf(from);
  const out = new Set<number>();
  for (const [df, dr] of ORTHO) {
    const n = stepOrth({ c: start, df, dr }, orthAxis(df));
    if (n) out.add(cellIndex(n.c));
  }
  for (const [df, dr] of DIAG) {
    for (const n of stepDiag({ c: start, df, dr })) out.add(cellIndex(n.c));
  }
  out.delete(from);
  return Array.from(out);
}

// Pawns head for the centre while at home, then away from it in enemy land.
function pawnForward(piece: TPPiece, at: Cell): number {
  return at.s === piece.color ? 1 : -1;
}

function pawnAttacks(board: TPBoard, from: number, piece: TPPiece): number[] {
  const at = cellOf(from);
  const dr = pawnForward(piece, at);
  const out = new Set<number>();
  for (const df of [1, -1]) {
    for (const n of stepDiag({ c: at, df, dr })) out.add(cellIndex(n.c));
  }
  return Array.from(out);
}

function pawnPushes(board: TPBoard, from: number, piece: TPPiece): number[] {
  const at = cellOf(from);
  const dr = pawnForward(piece, at);
  const out: number[] = [];
  const one = stepOrth({ c: at, df: 0, dr }, "r");
  if (!one || board[cellIndex(one.c)]) return out;
  out.push(cellIndex(one.c));
  if (at.s === piece.color && at.r === 1) {
    const two = stepOrth(one, "r");
    if (two && !board[cellIndex(two.c)]) out.push(cellIndex(two.c));
  }
  return out;
}

// Squares this piece attacks (ignores whose turn it is).
function attacksFrom(board: TPBoard, from: number): number[] {
  const p = board[from];
  if (!p) return [];
  switch (p.type) {
    case "pawn":
      return pawnAttacks(board, from, p);
    case "knight":
      return knightTargets(from);
    case "king":
      return kingTargets(from);
    case "rook":
      return rays(board, from, ORTHO, false, true);
    case "bishop":
      return rays(board, from, DIAG, true, true);
    case "queen":
      return [...rays(board, from, ORTHO, false, true), ...rays(board, from, DIAG, true, true)];
  }
}

export function isAttackedBy(board: TPBoard, target: number, attacker: TPColor): boolean {
  for (let i = 0; i < 96; i++) {
    const p = board[i];
    if (p && p.color === attacker && attacksFrom(board, i).includes(target)) return true;
  }
  return false;
}

export function findKing(board: TPBoard, color: TPColor): number {
  return board.findIndex((p) => p?.type === "king" && p.color === color);
}

export function inCheck(state: TPState, color: TPColor, board: TPBoard = state.board): boolean {
  const k = findKing(board, color);
  if (k < 0) return false;
  return ([0, 1, 2] as TPColor[]).some((c) => c !== color && state.alive[c] && isAttackedBy(board, k, c));
}

function isPromotionSquare(piece: TPPiece, to: number): boolean {
  const c = cellOf(to);
  return piece.type === "pawn" && c.s !== piece.color && c.r === 0;
}

function pseudoMoves(board: TPBoard, from: number): number[] {
  const p = board[from];
  if (!p) return [];
  let targets: number[];
  if (p.type === "pawn") {
    const caps = pawnAttacks(board, from, p).filter((t) => board[t] && board[t]!.color !== p.color);
    targets = [...pawnPushes(board, from, p), ...caps];
  } else {
    targets = attacksFrom(board, from).filter((t) => !board[t] || board[t]!.color !== p.color);
  }
  return targets;
}

export function applyMoveToBoard(board: TPBoard, m: TPMove): TPBoard {
  const next = board.slice();
  const p = next[m.from]!;
  next[m.to] = m.promotion ? { type: m.promotion, color: p.color } : p;
  next[m.from] = null;
  return next;
}

export function legalMovesFrom(state: TPState, from: number): TPMove[] {
  const p = state.board[from];
  if (!p || p.color !== state.turn || state.winner !== null || state.drawn) return [];
  const out: TPMove[] = [];
  for (const to of pseudoMoves(state.board, from)) {
    const m: TPMove = { from, to, promotion: isPromotionSquare(p, to) ? "queen" : undefined };
    const target = state.board[to];
    // Taking a king is always allowed: it knocks that player out.
    if (target?.type === "king") {
      out.push(m);
      continue;
    }
    if (!inCheck(state, p.color, applyMoveToBoard(state.board, m))) out.push(m);
  }
  return out;
}

export function allLegalMoves(state: TPState): TPMove[] {
  const out: TPMove[] = [];
  for (let i = 0; i < 96; i++) {
    if (state.board[i]?.color === state.turn) out.push(...legalMovesFrom(state, i));
  }
  return out;
}

function nextAlive(alive: boolean[], from: TPColor): TPColor {
  for (let k = 1; k <= 3; k++) {
    const c = ((from + k) % 3) as TPColor;
    if (alive[c]) return c;
  }
  return from;
}

function eliminate(state: TPState, color: TPColor, reason: string) {
  state.alive[color] = false;
  state.board = state.board.map((p) => (p && p.color === color ? null : p));
  state.log.push(`${TEAM_NAMES[color]} are knocked out (${reason}).`);
}

function checkWinner(state: TPState) {
  const left = ([0, 1, 2] as TPColor[]).filter((c) => state.alive[c]);
  if (left.length === 1) {
    state.winner = left[0];
    state.log.push(`${TEAM_NAMES[left[0]]} win!`);
  }
}

// Moves to the next player, knocking out anyone who is checkmated or stuck.
function advanceTurn(state: TPState) {
  for (let guard = 0; guard < 3 && state.winner === null; guard++) {
    state.turn = nextAlive(state.alive, state.turn);
    if (allLegalMoves(state).length > 0) return;
    eliminate(state, state.turn, inCheck(state, state.turn) ? "checkmate" : "no legal moves");
    checkWinner(state);
  }
}

export function makeMove(prev: TPState, m: TPMove): TPState {
  const state: TPState = {
    ...prev,
    board: prev.board.slice(),
    alive: [...prev.alive] as [boolean, boolean, boolean],
    log: [...prev.log],
  };
  const mover = state.board[m.from]!;
  const captured = state.board[m.to];
  state.board = applyMoveToBoard(state.board, m);
  state.lastMove = m;
  state.moveCount++;
  state.quietMoves = captured || mover.type === "pawn" ? 0 : state.quietMoves + 1;
  const who = TP_CHARACTER_NAMES[mover.type][mover.color];
  state.log.push(
    `${TEAM_NAMES[mover.color]}: ${who} ${cellName(m.from)} → ${cellName(m.to)}` +
      (captured ? ` takes ${TP_CHARACTER_NAMES[captured.type][captured.color]}` : "") +
      (m.promotion ? " (promoted)" : ""),
  );
  if (captured?.type === "king") {
    eliminate(state, captured.color, "king captured");
    checkWinner(state);
  }
  if (state.winner === null && state.quietMoves >= DRAW_AFTER_QUIET_MOVES) {
    state.drawn = true;
    state.log.push("Draw: 150 moves with no capture or pawn move.");
  }
  if (state.winner === null && !state.drawn) advanceTurn(state);
  return state;
}

export const DRAW_AFTER_QUIET_MOVES = 150;

// A player gives up: their pieces leave the board and play moves on.
export function giveUp(prev: TPState, color: TPColor): TPState {
  if (!prev.alive[color] || prev.winner !== null || prev.drawn) return prev;
  const state: TPState = {
    ...prev,
    board: prev.board.slice(),
    alive: [...prev.alive] as [boolean, boolean, boolean],
    log: [...prev.log],
  };
  eliminate(state, color, "gave up");
  checkWinner(state);
  if (state.winner === null && state.turn === color) advanceTurn(state);
  return state;
}

const BACK: TPPieceType[] = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"];

export function initialState(): TPState {
  const board: TPBoard = Array(96).fill(null);
  for (let s = 0; s < 3; s++) {
    for (let f = 0; f < 8; f++) {
      board[cellIndex({ s, f, r: 0 })] = { type: BACK[f], color: s as TPColor };
      board[cellIndex({ s, f, r: 1 })] = { type: "pawn", color: s as TPColor };
    }
  }
  return {
    board,
    turn: 0,
    alive: [true, true, true],
    winner: null,
    drawn: false,
    quietMoves: 0,
    moveCount: 0,
    lastMove: null,
    log: ["Battle begins! Heroes move first, then X-Men, then Villains."],
  };
}

// ---------- AI ----------

// Greedy AI: values captures and knock-outs, avoids hanging pieces, and
// prefers the weaker opponent less (so the AIs don't just gang up on you).
export function chooseAIMove(state: TPState, rng: () => number = Math.random): TPMove | null {
  const moves = allLegalMoves(state);
  if (!moves.length) return null;
  const me = state.turn;
  let best: TPMove | null = null;
  let bestScore = -Infinity;
  for (const m of moves) {
    const mover = state.board[m.from]!;
    const target = state.board[m.to];
    let score = rng() * 0.6;
    if (target) score += PIECE_VALUES[target.type] * 10;
    if (m.promotion) score += 80;
    const after = applyMoveToBoard(state.board, m);
    const opponents = ([0, 1, 2] as TPColor[]).filter((c) => c !== me && state.alive[c]);
    if (mover.type !== "king" && opponents.some((c) => isAttackedBy(after, m.to, c))) {
      score -= PIECE_VALUES[mover.type] * 9;
    }
    // Giving check is mildly attractive.
    for (const c of opponents) {
      const k = findKing(after, c);
      if (k >= 0 && isAttackedBy(after, k, me)) score += 3;
    }
    // Move pawns and pieces forward early on.
    if (mover.type === "pawn") score += 0.5;
    if (state.moveCount < 12 && (mover.type === "knight" || mover.type === "bishop") && cellOf(m.from).r === 0) score += 1.5;
    if (mover.type === "king" && !target) score -= 1;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// ---------- drawing ----------

export interface Pt {
  x: number;
  y: number;
}

// Hexagon corners, with your (Heroes) back rank along the bottom edge.
export function hexGeometry(size: number) {
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.47;
  const V: Pt[] = [];
  for (let k = 0; k < 6; k++) {
    const a = ((120 - 60 * k) * Math.PI) / 180;
    V.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
  }
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const M: Pt[] = V.map((v, k) => mid(v, V[(k + 1) % 6]));
  const O: Pt = { x: cx, y: cy };
  return { V, M, O };
}

function bilerp(p00: Pt, p10: Pt, p01: Pt, p11: Pt, u: number, v: number): Pt {
  const a = { x: p00.x + (p10.x - p00.x) * u, y: p00.y + (p10.y - p00.y) * u };
  const b = { x: p01.x + (p11.x - p01.x) * u, y: p01.y + (p11.y - p01.y) * u };
  return { x: a.x + (b.x - a.x) * v, y: a.y + (b.y - a.y) * v };
}

// Corner points of one cell, for an SVG polygon.
export function cellPolygon(i: number, size: number): Pt[] {
  const { V, M, O } = hexGeometry(size);
  const { s, f, r } = cellOf(i);
  let p00: Pt, p10: Pt, p01: Pt, p11: Pt;
  let u0: number;
  if (f < 4) {
    // files a-d: back edge V[2s] -> M[2s], inner edge M[2s-1] -> O
    p00 = V[2 * s];
    p10 = M[2 * s];
    p01 = M[(2 * s + 5) % 6];
    p11 = O;
    u0 = f / 4;
  } else {
    // files e-h: back edge M[2s] -> V[2s+1], inner edge O -> M[2s+1]
    p00 = M[2 * s];
    p10 = V[2 * s + 1];
    p01 = O;
    p11 = M[2 * s + 1];
    u0 = (f - 4) / 4;
  }
  const u1 = u0 + 0.25;
  const v0 = r / 4;
  const v1 = v0 + 0.25;
  return [
    bilerp(p00, p10, p01, p11, u0, v0),
    bilerp(p00, p10, p01, p11, u1, v0),
    bilerp(p00, p10, p01, p11, u1, v1),
    bilerp(p00, p10, p01, p11, u0, v1),
  ];
}

export function cellCentre(i: number, size: number): Pt {
  const pts = cellPolygon(i, size);
  return {
    x: pts.reduce((a, p) => a + p.x, 0) / 4,
    y: pts.reduce((a, p) => a + p.y, 0) / 4,
  };
}

export function isLightCell(i: number): boolean {
  const { f, r } = cellOf(i);
  return (f + r) % 2 === 1;
}
