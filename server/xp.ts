import type { Express, Request } from "express";
import { z } from "zod";
import { pool } from "./db";
import { storage } from "./storage";
import { getOnlineGameResult } from "./online-matchmaking";
import { isAdminName } from "./packs";

// Game rewards, worked out on the server so nobody can award themselves XP.
export const XP_REWARDS = { win: 300, draw: 150, loss: 0 } as const;
type Result = keyof typeof XP_REWARDS;

const THREE_PLAYER_COOLDOWN_SECONDS = 90;
const MAX_ADMIN_GIFT = 1_000_000;

let ready: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  if (!ready) {
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS xp_awards (
           award_key text PRIMARY KEY,
           player_id integer NOT NULL,
           amount integer NOT NULL,
           reason text NOT NULL,
           created_at timestamp DEFAULT now()
         )`,
      )
      .then(() => undefined)
      .catch((err) => {
        ready = null;
        throw err;
      });
  }
  return ready as Promise<void>;
}

function currentUser(req: Request): { id: number; name: string } | null {
  const user = (req as any).user;
  return req.isAuthenticated?.() && user?.id ? { id: Number(user.id), name: String(user.name ?? "") } : null;
}

// Records the award once per key and adds the XP. Returns null if already claimed.
async function award(key: string, playerId: number, amount: number, reason: string): Promise<number | null> {
  await ensureTable();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query(
      `INSERT INTO xp_awards (award_key, player_id, amount, reason) VALUES ($1, $2, $3, $4)
       ON CONFLICT (award_key) DO NOTHING`,
      [key, playerId, amount, reason],
    );
    if (!ins.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }
    const { rows } = await client.query(
      "UPDATE leaderboard SET xp = GREATEST(xp + $2, 0) WHERE id = $1 RETURNING xp",
      [playerId, amount],
    );
    await client.query("COMMIT");
    return rows[0]?.xp ?? null;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function currentXp(playerId: number): Promise<number> {
  const { rows } = await pool.query("SELECT xp FROM leaderboard WHERE id = $1", [playerId]);
  return rows[0]?.xp ?? 0;
}

async function claim(res: any, me: { id: number }, key: string, result: Result, reason: string) {
  const amount = XP_REWARDS[result];
  if (amount === 0) {
    return res.json({ result, amount: 0, alreadyClaimed: false, xp: await currentXp(me.id) });
  }
  const xp = await award(key, me.id, amount, reason);
  if (xp === null) return res.json({ result, amount: 0, alreadyClaimed: true, xp: await currentXp(me.id) });
  res.json({ result, amount, alreadyClaimed: false, xp });
}

export function registerXpRoutes(app: Express) {
  ensureTable().catch((err) => console.error("Could not create xp_awards table:", err));

  app.get("/api/xp/rules", (_req, res) => res.json(XP_REWARDS));

  // Normal games (AI, Harri Smash, local). You play White.
  app.post("/api/games/:id/claim-xp", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Log in to earn XP" });
    try {
      const game = await storage.getGame(Number(req.params.id));
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (!game.isGameOver) return res.status(400).json({ message: "Game isn't finished" });
      const result: Result = game.winner === "w" ? "win" : game.winner === "b" ? "loss" : "draw";
      // One reward per game, however many times it is undone and finished again.
      await claim(res, me, `game:${game.id}`, result, `${game.gameMode} ${result}`);
    } catch {
      res.status(500).json({ message: "Couldn't award XP" });
    }
  });

  // Online matches: the server knows who played which colour and the result.
  app.post("/api/online/claim-xp", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Log in to earn XP" });
    const gameId = String(req.body?.gameId ?? "");
    try {
      const g = getOnlineGameResult(gameId);
      if (!g || g.status !== "ended") return res.status(400).json({ message: "Match not finished" });
      const name = me.name.toLowerCase();
      const myColor = g.white.toLowerCase() === name ? "w" : g.black.toLowerCase() === name ? "b" : null;
      if (!myColor) return res.status(403).json({ message: "You weren't in that match" });
      const result: Result = !g.winner ? "draw" : g.winner === myColor ? "win" : "loss";
      await claim(res, me, `online:${gameId}:${me.id}`, result, `online ${result}`);
    } catch {
      res.status(500).json({ message: "Couldn't award XP" });
    }
  });

  // 3-player battles run in the browser, so the server can't check the result.
  // Limit it to one reward per battle and one per 90 seconds.
  app.post("/api/three-player/claim-xp", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Log in to earn XP" });
    const parsed = z
      .object({ battleId: z.string().min(8).max(64), result: z.enum(["win", "draw", "loss"]) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Bad request" });
    const { battleId, result } = parsed.data;
    try {
      await ensureTable();
      if (XP_REWARDS[result] > 0) {
        const { rows } = await pool.query(
          `SELECT 1 FROM xp_awards WHERE player_id = $1 AND award_key LIKE 'tp:%'
             AND created_at > now() - ($2 || ' seconds')::interval`,
          [me.id, String(THREE_PLAYER_COOLDOWN_SECONDS)],
        );
        if (rows.length) return res.status(429).json({ message: "Too soon for another 3-player reward" });
      }
      await claim(res, me, `tp:${me.id}:${battleId}`, result, `3-player ${result}`);
    } catch {
      res.status(500).json({ message: "Couldn't award XP" });
    }
  });

  // ---- Owner (Harri) gives XP ----
  app.post("/api/admin/give-xp", async (req, res) => {
    const me = currentUser(req);
    if (!me || !isAdminName(me.name)) return res.status(403).json({ message: "Only the owner can give XP" });
    const parsed = z
      .object({
        playerId: z.number().int().positive(),
        amount: z
          .number()
          .int()
          .refine((n) => n !== 0, "Amount can't be 0")
          .refine((n) => Math.abs(n) <= MAX_ADMIN_GIFT, `At most ${MAX_ADMIN_GIFT.toLocaleString()} XP at a time`),
        note: z.string().max(100).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
    const { playerId, amount, note } = parsed.data;
    try {
      const target = await storage.getLeaderboardEntry(playerId);
      if (!target) return res.status(404).json({ message: "Player not found" });
      const key = `admin:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;
      const xp = await award(key, playerId, amount, `gift from ${me.name}${note ? `: ${note}` : ""}`);
      res.json({ playerId, name: target.name, amount, xp });
    } catch {
      res.status(500).json({ message: "Couldn't give XP" });
    }
  });
}
