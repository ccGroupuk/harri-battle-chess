import type { Express, Request } from "express";
import { z } from "zod";
import { pool } from "./db";
import { createPrivateGame } from "./online-matchmaking";
import { takeUnseenSales } from "./packs";

// Friends: add by username (they must accept), see XP/wins/online, challenge
// to an online match, and gift XP.

const ONLINE_WINDOW_MS = 45_000; // "online" = seen in the last 45 seconds
const CHALLENGE_TTL_MS = 90_000; // an unanswered challenge expires after 90 seconds
const MAX_GIFT = 10_000;

let ready: Promise<void> | null = null;
function ensureTables(): Promise<void> {
  if (!ready) {
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS friendships (
           requester_id integer NOT NULL,
           addressee_id integer NOT NULL,
           status text NOT NULL DEFAULT 'pending',
           created_at timestamp DEFAULT now(),
           PRIMARY KEY (requester_id, addressee_id)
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

type Me = { id: number; name: string };
function currentUser(req: Request): Me | null {
  const user = (req as any).user;
  return req.isAuthenticated?.() && user?.id ? { id: Number(user.id), name: String(user.name ?? "") } : null;
}

// ---- presence (in memory) ----
const lastSeen = new Map<number, number>();
const isOnline = (id: number) => Date.now() - (lastSeen.get(id) ?? 0) < ONLINE_WINDOW_MS;

// ---- challenges (in memory; they only matter for a minute or two) ----
interface Challenge {
  id: string;
  from: Me;
  to: Me;
  createdAt: number;
  status: "pending" | "accepted" | "declined" | "cancelled";
  gameId?: string;
  fromPid?: string;
  fromNotified?: boolean;
}
const challenges = new Map<string, Challenge>();
const newId = () => Math.random().toString(36).slice(2, 10);

function sweepChallenges() {
  const now = Date.now();
  challenges.forEach((c, id) => {
    if (now - c.createdAt > CHALLENGE_TTL_MS * 2) challenges.delete(id);
  });
}

async function areFriends(a: number, b: number): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM friendships WHERE status = 'accepted'
       AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`,
    [a, b],
  );
  return rows.length > 0;
}

export function registerFriendRoutes(app: Express) {
  ensureTables().catch((err) => console.error("Could not create friendships table:", err));

  // Friends list, requests in both directions
  app.get("/api/friends", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    lastSeen.set(me.id, Date.now());
    try {
      await ensureTables();
      const { rows } = await pool.query(
        `SELECT f.requester_id, f.addressee_id, f.status, l.id, l.name, l.xp, l.wins, l.losses, l.photo_url AS "photoUrl"
           FROM friendships f
           JOIN leaderboard l ON l.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
          WHERE f.requester_id = $1 OR f.addressee_id = $1
          ORDER BY l.name`,
        [me.id],
      );
      const pick = (r: any) => ({ id: r.id, name: r.name, xp: r.xp, wins: r.wins, losses: r.losses, photoUrl: r.photoUrl, online: isOnline(r.id) });
      res.json({
        friends: rows.filter((r) => r.status === "accepted").map(pick),
        incoming: rows.filter((r) => r.status === "pending" && r.addressee_id === me.id).map(pick),
        outgoing: rows.filter((r) => r.status === "pending" && r.requester_id === me.id).map(pick),
      });
    } catch {
      res.status(500).json({ message: "Couldn't load friends" });
    }
  });

  // Send a friend request by username
  app.post("/api/friends/request", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const parsed = z.object({ username: z.string().trim().min(1).max(60) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Type a username" });
    try {
      await ensureTables();
      const { rows: found } = await pool.query(
        "SELECT id, name FROM leaderboard WHERE lower(name) = lower($1) AND password <> ''",
        [parsed.data.username],
      );
      const them = found[0];
      if (!them) return res.status(404).json({ message: `No player called "${parsed.data.username}"` });
      if (them.id === me.id) return res.status(400).json({ message: "That's you!" });
      const { rows: existing } = await pool.query(
        `SELECT requester_id, status FROM friendships
          WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)`,
        [me.id, them.id],
      );
      const ex = existing[0];
      if (ex?.status === "accepted") return res.status(400).json({ message: `You're already friends with ${them.name}` });
      if (ex && ex.requester_id === me.id) return res.status(400).json({ message: `Request already sent to ${them.name}` });
      if (ex && ex.requester_id === them.id) {
        // They already asked you, so this accepts it.
        await pool.query(
          "UPDATE friendships SET status = 'accepted' WHERE requester_id = $1 AND addressee_id = $2",
          [them.id, me.id],
        );
        return res.json({ status: "accepted", name: them.name });
      }
      await pool.query("INSERT INTO friendships (requester_id, addressee_id) VALUES ($1, $2)", [me.id, them.id]);
      res.status(201).json({ status: "pending", name: them.name });
    } catch {
      res.status(500).json({ message: "Couldn't send request" });
    }
  });

  app.post("/api/friends/:id/accept", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    try {
      await ensureTables();
      const { rowCount } = await pool.query(
        "UPDATE friendships SET status = 'accepted' WHERE requester_id = $1 AND addressee_id = $2 AND status = 'pending'",
        [Number(req.params.id), me.id],
      );
      if (!rowCount) return res.status(404).json({ message: "No request from that player" });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ message: "Couldn't accept" });
    }
  });

  // Decline a request, cancel your own request, or remove a friend
  app.delete("/api/friends/:id", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    try {
      await ensureTables();
      await pool.query(
        `DELETE FROM friendships
          WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)`,
        [me.id, Number(req.params.id)],
      );
      res.json({ ok: true });
    } catch {
      res.status(500).json({ message: "Couldn't remove" });
    }
  });

  // Gift some of your XP to a friend
  app.post("/api/friends/:id/gift-xp", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const parsed = z
      .object({ amount: z.number().int().min(1, "Gift at least 1 XP").max(MAX_GIFT, `At most ${MAX_GIFT.toLocaleString()} XP at a time`) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
    const friendId = Number(req.params.id);
    const { amount } = parsed.data;
    await ensureTables().catch(() => undefined);
    if (!(await areFriends(me.id, friendId).catch(() => false))) {
      return res.status(403).json({ message: "You can only gift XP to friends" });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: paid } = await client.query(
        "UPDATE leaderboard SET xp = xp - $2 WHERE id = $1 AND xp >= $2 RETURNING xp",
        [me.id, amount],
      );
      if (!paid.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "You don't have that much XP" });
      }
      const { rows: got } = await client.query("UPDATE leaderboard SET xp = xp + $2 WHERE id = $1 RETURNING name", [friendId, amount]);
      await client.query("COMMIT");
      // Keep a record of the gift (best effort, outside the transfer itself).
      pool
        .query(
          `INSERT INTO xp_awards (award_key, player_id, amount, reason) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
          [`gift:${Date.now()}:${newId()}`, friendId, amount, `gift from ${me.name}`],
        )
        .catch(() => undefined);
      res.json({ ok: true, xp: paid[0].xp, to: got[0]?.name, amount });
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      res.status(500).json({ message: "Couldn't send the gift" });
    } finally {
      client.release();
    }
  });

  // ---- Challenges ----

  app.post("/api/friends/:id/challenge", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const friendId = Number(req.params.id);
    try {
      await ensureTables();
      if (!(await areFriends(me.id, friendId))) return res.status(403).json({ message: "You can only challenge friends" });
      const { rows } = await pool.query("SELECT id, name FROM leaderboard WHERE id = $1", [friendId]);
      if (!rows[0]) return res.status(404).json({ message: "Player not found" });
      sweepChallenges();
      // Replace any earlier pending challenge between the two of you.
      challenges.forEach((c) => {
        if (c.status === "pending" && c.from.id === me.id && c.to.id === friendId) c.status = "cancelled";
      });
      const ch: Challenge = { id: newId(), from: me, to: { id: rows[0].id, name: rows[0].name }, createdAt: Date.now(), status: "pending" };
      challenges.set(ch.id, ch);
      res.status(201).json({ id: ch.id, to: ch.to.name, online: isOnline(friendId) });
    } catch {
      res.status(500).json({ message: "Couldn't send challenge" });
    }
  });

  app.post("/api/challenges/:id/accept", (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const ch = challenges.get(req.params.id);
    if (!ch || ch.to.id !== me.id) return res.status(404).json({ message: "Challenge not found" });
    if (ch.status !== "pending" || Date.now() - ch.createdAt > CHALLENGE_TTL_MS) {
      return res.status(400).json({ message: "That challenge has expired" });
    }
    const challengerWhite = Math.random() < 0.5;
    const white = challengerWhite ? ch.from : ch.to;
    const black = challengerWhite ? ch.to : ch.from;
    const g = createPrivateGame({ username: white.name }, { username: black.name });
    ch.status = "accepted";
    ch.gameId = g.gameId;
    ch.fromPid = challengerWhite ? g.whitePid : g.blackPid;
    res.json({ gameId: g.gameId, pid: challengerWhite ? g.blackPid : g.whitePid, opponent: ch.from.name });
  });

  app.post("/api/challenges/:id/decline", (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const ch = challenges.get(req.params.id);
    if (!ch || (ch.to.id !== me.id && ch.from.id !== me.id)) return res.status(404).json({ message: "Challenge not found" });
    if (ch.status === "pending") ch.status = ch.from.id === me.id ? "cancelled" : "declined";
    res.json({ ok: true });
  });

  // Polled every few seconds by every open page: marks you online and
  // delivers challenges (and replies to yours).
  app.get("/api/friends/inbox", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    lastSeen.set(me.id, Date.now());
    sweepChallenges();
    const now = Date.now();
    const incoming: { id: string; from: string; expiresIn: number }[] = [];
    const replies: { id: string; to: string; status: string; gameId?: string; pid?: string }[] = [];
    challenges.forEach((c) => {
      if (c.to.id === me.id && c.status === "pending" && now - c.createdAt < CHALLENGE_TTL_MS) {
        incoming.push({ id: c.id, from: c.from.name, expiresIn: CHALLENGE_TTL_MS - (now - c.createdAt) });
      }
      if (c.from.id === me.id && !c.fromNotified) {
        if (c.status === "accepted") {
          replies.push({ id: c.id, to: c.to.name, status: "accepted", gameId: c.gameId, pid: c.fromPid });
          c.fromNotified = true;
        } else if (c.status === "declined") {
          replies.push({ id: c.id, to: c.to.name, status: "declined" });
          c.fromNotified = true;
        } else if (c.status === "pending" && now - c.createdAt >= CHALLENGE_TTL_MS) {
          replies.push({ id: c.id, to: c.to.name, status: "expired" });
          c.fromNotified = true;
        }
      }
    });
    // Someone bought one of your Artist Market packs
    const sales = await takeUnseenSales(me.id).catch(() => []);
    res.json({ incoming, replies, sales });
  });
}
