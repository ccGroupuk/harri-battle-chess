// Challenge puzzles: rules for checking a solution, shared by the page and the
// server (the server replays your moves before giving XP).
//
// You always play White (the Heroes). Goals:
//   mate1  - checkmate in 1 move
//   mate2  - checkmate in 2 moves (the Villains reply in between)
//   queen2 - win the Villains' Queen within 2 moves (the Villains reply in between)
// Any winning line counts, not just the one in the hint.

import {
  getValidMoves,
  applyMove,
  isCheckmate,
  parseFEN,
  moveToUCI,
  parseUCIMove,
  type BoardState,
  type CastlingRights,
  type PieceType,
} from "../client/src/lib/chess-engine";
import { PUZZLES } from "./puzzle-data";

export type PuzzleGoal = "mate1" | "mate2" | "queen2";

export interface Puzzle {
  id: string;
  title: string;
  goal: PuzzleGoal;
  fen: string;
  hint: string; // a gentle nudge, e.g. which piece to use
}

export const GOAL_TEXT: Record<PuzzleGoal, string> = {
  mate1: "Checkmate in 1 move",
  mate2: "Checkmate in 2 moves",
  queen2: "Win the Villains' Queen",
};

export const PLAYER_MOVES: Record<PuzzleGoal, number> = { mate1: 1, mate2: 2, queen2: 2 };

export const XP_PER_STAR = 30;
export const DAILY_XP = 100;
export const DAILY_STREAK_BONUS = 20; // per day of streak
export const DAILY_STREAK_BONUS_MAX = 200;

export { PUZZLES };

export function getPuzzle(id: string): Puzzle | undefined {
  return PUZZLES.find((p) => p.id === id);
}

// The same puzzle for everyone on a given day (YYYY-MM-DD).
export function dailyPuzzleFor(day: string): Puzzle {
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return PUZZLES[h % PUZZLES.length];
}

type Pos = { board: BoardState; rights: CastlingRights };

export function startPosition(p: Puzzle): Pos {
  const { board, castlingRights } = parseFEN(p.fen);
  return { board, rights: castlingRights };
}

function cloneRights(r: CastlingRights): CastlingRights {
  return { ...r };
}

function updateRights(r: CastlingRights, board: BoardState, fr: number, fc: number): CastlingRights {
  const n = cloneRights(r);
  const p = board[fr][fc];
  if (p?.type === "king") {
    if (p.color === "w") n.whiteKingSide = n.whiteQueenSide = false;
    else n.blackKingSide = n.blackQueenSide = false;
  }
  if (fr === 7 && fc === 0) n.whiteQueenSide = false;
  if (fr === 7 && fc === 7) n.whiteKingSide = false;
  if (fr === 0 && fc === 0) n.blackQueenSide = false;
  if (fr === 0 && fc === 7) n.blackKingSide = false;
  return n;
}

// All legal moves for a side, as UCI strings (pawns reaching the end promote to a Queen).
export function legalMoves(pos: Pos, color: "w" | "b"): string[] {
  const out: string[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = pos.board[r][c];
      if (!p || p.color !== color) continue;
      for (const [tr, tc] of getValidMoves(pos.board, r, c, pos.rights)) {
        const promo = p.type === "pawn" && (tr === 0 || tr === 7) ? ("queen" as PieceType) : undefined;
        out.push(moveToUCI(r, c, tr, tc, promo));
      }
    }
  }
  return out.sort();
}

export function playMove(pos: Pos, uci: string): Pos {
  const { from, to, promotion } = parseUCIMove(uci);
  const board = applyMove(pos.board, from[0], from[1], to[0], to[1]);
  const moved = board[to[0]][to[1]];
  if (moved?.type === "pawn" && (to[0] === 0 || to[0] === 7)) {
    board[to[0]][to[1]] = { type: promotion ?? "queen", color: moved.color };
  }
  return { board, rights: updateRights(pos.rights, pos.board, from[0], from[1]) };
}

function sameMove(a: string, b: string) {
  // treat a promotion without a piece letter as a Queen
  const norm = (m: string) => (m.length === 4 ? m : m.slice(0, 4) + (m[4] === "q" ? "" : m[4]));
  return norm(a) === norm(b);
}

function isLegal(pos: Pos, color: "w" | "b", uci: string) {
  return legalMoves(pos, color).some((m) => sameMove(m, uci));
}

function hasQueen(pos: Pos, color: "w" | "b") {
  return pos.board.some((row) => row.some((p) => p?.type === "queen" && p.color === color));
}

function goalReached(goal: PuzzleGoal, pos: Pos): boolean {
  if (goal === "queen2") return !hasQueen(pos, "b");
  return isCheckmate(pos.board, "b", pos.rights);
}

// Can White reach the goal in one move from here?
function oneMoveWins(goal: PuzzleGoal, pos: Pos): boolean {
  return legalMoves(pos, "w").some((m) => goalReached(goal, playMove(pos, m)));
}

// The Villains' reply after your first move: the toughest defence, picked
// the same way every time (fewest winning answers for White, then alphabetical).
export function villainReply(goal: PuzzleGoal, pos: Pos): string | null {
  const replies = legalMoves(pos, "b");
  if (!replies.length) return null;
  let best = replies[0];
  let bestScore = Infinity;
  for (const r of replies) {
    const after = playMove(pos, r);
    const score = legalMoves(after, "w").filter((m) => goalReached(goal, playMove(after, m))).length;
    if (score < bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
}

export type StepResult =
  | { kind: "illegal" }
  | { kind: "wrong" } // legal, but doesn't lead to a win
  | { kind: "continue"; pos: Pos; reply: string } // good move; Villains replied
  | { kind: "solved"; pos: Pos };

// Check one of your moves during a puzzle. `moveNumber` is 1 or 2.
export function checkStep(p: Puzzle, pos: Pos, uci: string, moveNumber: number): StepResult {
  if (!isLegal(pos, "w", uci)) return { kind: "illegal" };
  const after = playMove(pos, uci);
  if (goalReached(p.goal, after)) return { kind: "solved", pos: after };
  if (moveNumber >= PLAYER_MOVES[p.goal]) return { kind: "wrong" };
  // Not won yet: it's only right if EVERY Villain reply still lets you win next move.
  const replies = legalMoves(after, "b");
  if (!replies.length) return { kind: "wrong" }; // stalemate
  for (const r of replies) {
    if (!oneMoveWins(p.goal, playMove(after, r))) return { kind: "wrong" };
  }
  const reply = villainReply(p.goal, after)!;
  return { kind: "continue", pos: playMove(after, reply), reply };
}

// Replays a full solution (your moves only). Used by the server before giving XP.
export function verifySolution(p: Puzzle, moves: string[]): boolean {
  if (!Array.isArray(moves) || moves.length < 1 || moves.length > PLAYER_MOVES[p.goal]) return false;
  let pos = startPosition(p);
  for (let i = 0; i < moves.length; i++) {
    if (typeof moves[i] !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moves[i])) return false;
    const res = checkStep(p, pos, moves[i], i + 1);
    if (res.kind === "solved") return i === moves.length - 1;
    if (res.kind !== "continue") return false;
    pos = res.pos;
  }
  return false;
}

// Stars for a solve: 3 = no mistakes and no hint, 2 = up to 2 mistakes or a hint, 1 = otherwise.
export function starsFor(mistakes: number, usedHint: boolean): 1 | 2 | 3 {
  if (mistakes === 0 && !usedHint) return 3;
  if (mistakes <= 2) return 2;
  return 1;
}
