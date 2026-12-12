import type { Response } from "express";
import { INITIAL_BOARD, isCheckmate, isStalemate } from "../client/src/lib/chess-engine";
import { playMove, legalMoves } from "@shared/puzzles";

// Rebuild the position from the move list with the real chess rules.
function replayMoves(moves: string[]) {
  let pos = {
    board: INITIAL_BOARD.map((r) => r.map((c) => (c ? { ...c } : null))),
    rights: { whiteKingSide: true, whiteQueenSide: true, blackKingSide: true, blackQueenSide: true },
  };
  for (const m of moves) pos = playMove(pos, m);
  return pos;
}

// Is the side to move checkmated or stalemated? (Worked out here, never taken from a player.)
export function onlineGameState(moves: string[]): "checkmate" | "stalemate" | "playing" {
  const pos = replayMoves(moves);
  const toMove = moves.length % 2 === 0 ? "w" : "b";
  if (isCheckmate(pos.board, toMove, pos.rights)) return "checkmate";
  if (isStalemate(pos.board, toMove, pos.rights)) return "stalemate";
  return "playing";
}

export interface OnlinePlayer {
  id: string;
  username: string;
  res: Response;
}

export interface OnlineGame {
  id: string;
  white: { id: string; username: string };
  black: { id: string; username: string };
  moves: string[];
  turn: "w" | "b";
  status: "playing" | "ended";
  result?: { winner?: "w" | "b"; reason: string };
  whiteTime: number;
  blackTime: number;
  lastMoveAt: number;
  listeners: Map<string, Response>;
  drawOffers?: Set<"w" | "b">; // who has pressed Draw since the last move
  friendly?: boolean; // started from a friend challenge (video calls allowed)
}

const waitingQueue: OnlinePlayer[] = [];
const activeGames = new Map<string, OnlineGame>();
const playerToGame = new Map<string, string>();

function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

function sendSSE(res: Response, event: string, data: unknown) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {}
}

function broadcastToGame(game: OnlineGame, event: string, data: unknown) {
  for (const [, res] of game.listeners) {
    sendSSE(res, event, data);
  }
}

function setupGameDisconnectHandler(playerRes: Response, pId: string, gId: string) {
  playerRes.on("close", () => {
    const g = activeGames.get(gId);
    if (g && g.status === "playing") {
      g.listeners.delete(pId);
      const isWhite = g.white.id === pId;
      const winner = isWhite ? "b" : "w";
      endGame(gId, "disconnect", winner);
    }
  });
}

export function joinQueue(playerId: string, username: string, res: Response): boolean {
  const existing = waitingQueue.findIndex((p) => p.id === playerId);
  if (existing !== -1) {
    try { waitingQueue[existing].res.end(); } catch {}
    waitingQueue.splice(existing, 1);
  }

  const existingGameId = playerToGame.get(playerId);
  if (existingGameId) {
    const game = activeGames.get(existingGameId);
    if (game && game.status === "playing") {
      return false;
    }
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  sendSSE(res, "waiting", { message: "Waiting for opponent..." });

  const player: OnlinePlayer = { id: playerId, username, res };

  if (waitingQueue.length > 0) {
    const opponent = waitingQueue.shift()!;

    const coinFlip = Math.random() < 0.5;
    const whitePlayer = coinFlip ? player : opponent;
    const blackPlayer = coinFlip ? opponent : player;

    const gameId = generateId();
    const now = Date.now();

    const game: OnlineGame = {
      id: gameId,
      white: { id: whitePlayer.id, username: whitePlayer.username },
      black: { id: blackPlayer.id, username: blackPlayer.username },
      moves: [],
      turn: "w",
      status: "playing",
      whiteTime: 300000,
      blackTime: 300000,
      lastMoveAt: now,
      listeners: new Map(),
    };

    game.listeners.set(whitePlayer.id, whitePlayer.res);
    game.listeners.set(blackPlayer.id, blackPlayer.res);

    activeGames.set(gameId, game);
    playerToGame.set(whitePlayer.id, gameId);
    playerToGame.set(blackPlayer.id, gameId);

    const matchData = {
      gameId,
      white: { username: whitePlayer.username },
      black: { username: blackPlayer.username },
      whiteTime: game.whiteTime,
      blackTime: game.blackTime,
    };

    sendSSE(whitePlayer.res, "matched", { ...matchData, myColor: "w" });
    sendSSE(blackPlayer.res, "matched", { ...matchData, myColor: "b" });

    setupGameDisconnectHandler(whitePlayer.res, whitePlayer.id, gameId);
    setupGameDisconnectHandler(blackPlayer.res, blackPlayer.id, gameId);
  } else {
    waitingQueue.push(player);

    res.on("close", () => {
      const idx = waitingQueue.findIndex((p) => p.id === playerId);
      if (idx !== -1) {
        waitingQueue.splice(idx, 1);
      }
    });
  }

  return true;
}

export function cancelQueue(playerId: string): boolean {
  const idx = waitingQueue.findIndex((p) => p.id === playerId);
  if (idx !== -1) {
    const player = waitingQueue[idx];
    sendSSE(player.res, "cancelled", { message: "Search cancelled" });
    try { player.res.end(); } catch {}
    waitingQueue.splice(idx, 1);
    return true;
  }
  return false;
}

export function makeGameMove(
  gameId: string,
  playerId: string,
  uci: string
): { success: boolean; error?: string } {
  const game = activeGames.get(gameId);
  if (!game) return { success: false, error: "Game not found" };
  if (game.status !== "playing") return { success: false, error: "Game is over" };

  const isWhite = game.white.id === playerId;
  const isBlack = game.black.id === playerId;
  if (!isWhite && !isBlack) return { success: false, error: "Not in this game" };

  const playerColor = isWhite ? "w" : "b";
  if (game.turn !== playerColor) return { success: false, error: "Not your turn" };

  // The move must be legal in the current position.
  if (typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return { success: false, error: "Bad move" };
  const legal = legalMoves(replayMoves(game.moves), playerColor);
  if (!legal.some((m) => m.slice(0, 4) === uci.slice(0, 4))) return { success: false, error: "Illegal move" };

  const now = Date.now();
  const elapsed = now - game.lastMoveAt;
  if (game.turn === "w") {
    game.whiteTime = Math.max(0, game.whiteTime - elapsed);
  } else {
    game.blackTime = Math.max(0, game.blackTime - elapsed);
  }

  game.moves.push(uci);
  game.turn = game.turn === "w" ? "b" : "w";
  game.drawOffers?.clear(); // making a move cancels any draw offer
  game.lastMoveAt = now;

  broadcastToGame(game, "move", {
    uci,
    moves: game.moves.join(" "),
    turn: game.turn,
    whiteTime: game.whiteTime,
    blackTime: game.blackTime,
  });

  // End the game on checkmate or stalemate.
  const state = onlineGameState(game.moves);
  if (state === "checkmate") endGame(gameId, "checkmate", playerColor);
  else if (state === "stalemate") endGame(gameId, "stalemate");

  return { success: true };
}

export function endGame(
  gameId: string,
  reason: string,
  winner?: "w" | "b"
): boolean {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "playing") return false;

  game.status = "ended";
  game.result = { winner, reason };

  broadcastToGame(game, "gameOver", {
    reason,
    winner,
    moves: game.moves.join(" "),
  });

  for (const [, res] of game.listeners) {
    try { res.end(); } catch {}
  }
  game.listeners.clear();

  setTimeout(() => {
    activeGames.delete(gameId);
    if (game.white.id) playerToGame.delete(game.white.id);
    if (game.black.id) playerToGame.delete(game.black.id);
  }, 60000);

  return true;
}

export function resignGame(gameId: string, playerId: string): boolean {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "playing") return false;

  const isWhite = game.white.id === playerId;
  const winner = isWhite ? "b" : "w";
  return endGame(gameId, "resign", winner);
}

// Old "report" routes: now only accepted when the position really is checkmate/stalemate.
export function reportCheckmate(gameId: string, _winner?: "w" | "b"): boolean {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "playing") return false;
  if (onlineGameState(game.moves) !== "checkmate") return false;
  const loser = game.moves.length % 2 === 0 ? "w" : "b";
  return endGame(gameId, "checkmate", loser === "w" ? "b" : "w");
}

export function reportDraw(gameId: string, _reason?: string): boolean {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "playing") return false;
  if (onlineGameState(game.moves) !== "stalemate") return false;
  return endGame(gameId, "stalemate");
}

export function getGame(gameId: string): OnlineGame | undefined {
  return activeGames.get(gameId);
}

export function reconnectToGame(gameId: string, playerId: string, res: Response): boolean {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "playing") return false;

  const isPlayer = game.white.id === playerId || game.black.id === playerId;
  if (!isPlayer) return false;

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  game.listeners.set(playerId, res);
  if (game.moves.length === 0) game.lastMoveAt = Date.now(); // don't run White's clock before the game really starts

  const myColor = game.white.id === playerId ? "w" : "b";
  sendSSE(res, "reconnected", {
    gameId: game.id,
    myColor,
    white: { username: game.white.username },
    black: { username: game.black.username },
    moves: game.moves.join(" "),
    turn: game.turn,
    whiteTime: game.whiteTime,
    blackTime: game.blackTime,
    friendly: !!game.friendly,
  });

  setupGameDisconnectHandler(res, playerId, gameId);

  return true;
}

// Finished-game lookup for XP rewards (results are kept for 60 seconds after the end).
export function getOnlineGameResult(
  gameId: string,
): { white: string; black: string; status: "playing" | "ended"; winner?: "w" | "b" } | null {
  const game = activeGames.get(gameId);
  if (!game) return null;
  return {
    white: game.white.username,
    black: game.black.username,
    status: game.status,
    winner: game.result?.winner,
  };
}

// A draw needs both players. Pressing Draw again takes your offer back.
export function offerDraw(
  gameId: string,
  playerId: string,
): { success: boolean; error?: string; drawn?: boolean } {
  const game = activeGames.get(gameId);
  if (!game) return { success: false, error: "Game not found" };
  if (game.status !== "playing") return { success: false, error: "Game is over" };
  const color = game.white.id === playerId ? "w" : game.black.id === playerId ? "b" : null;
  if (!color) return { success: false, error: "Not in this game" };
  if (!game.drawOffers) game.drawOffers = new Set();
  if (game.drawOffers.has(color)) game.drawOffers.delete(color);
  else game.drawOffers.add(color);
  if (game.drawOffers.has("w") && game.drawOffers.has("b")) {
    endGame(gameId, "agreed");
    return { success: true, drawn: true };
  }
  broadcastToGame(game, "drawOffer", { offers: Array.from(game.drawOffers) });
  return { success: true, drawn: false };
}

// A private match between two friends (from a challenge). Both players then
// connect with /api/online/reconnect/:gameId/:playerId using the ids returned.
export function createPrivateGame(
  white: { username: string },
  black: { username: string },
): { gameId: string; whitePid: string; blackPid: string } {
  const gameId = generateId();
  const whitePid = "f" + generateId();
  const blackPid = "f" + generateId();
  const now = Date.now();
  const game: OnlineGame = {
    id: gameId,
    white: { id: whitePid, username: white.username },
    black: { id: blackPid, username: black.username },
    moves: [],
    turn: "w",
    status: "playing",
    whiteTime: 300000,
    blackTime: 300000,
    lastMoveAt: now,
    listeners: new Map(),
    friendly: true,
  };
  activeGames.set(gameId, game);
  playerToGame.set(whitePid, gameId);
  playerToGame.set(blackPid, gameId);
  // If both players haven't turned up within a minute, call the game off.
  setTimeout(() => {
    const g = activeGames.get(gameId);
    if (g && g.status === "playing" && g.moves.length === 0 && g.listeners.size < 2) {
      endGame(gameId, "aborted");
    }
  }, 60000);
  return { gameId, whitePid, blackPid };
}

// Video calls (friend matches only): pass call-setup messages to the other
// player. The video and sound go directly between the two players' devices.
export function relayCallSignal(gameId: string, playerId: string, data: unknown): { success: boolean; error?: string } {
  const game = activeGames.get(gameId);
  if (!game) return { success: false, error: "Game not found" };
  if (!game.friendly) return { success: false, error: "Video calls are only for matches with friends" };
  const other = game.white.id === playerId ? game.black.id : game.black.id === playerId ? game.white.id : null;
  if (!other) return { success: false, error: "Not in this game" };
  const res = game.listeners.get(other);
  if (res) sendSSE(res, "rtc", data);
  return { success: true };
}
