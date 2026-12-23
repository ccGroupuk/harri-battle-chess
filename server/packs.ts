import type { Express, Request } from "express";
import { z } from "zod";
import { pool } from "./db";
import { ensureDrawingsTable } from "./drawings";

// Artist Market: players publish a drawn Heroes or Villains set as a "pack",
// an admin approves it, then others can buy it with XP (paid to the artist)
// and switch it on for their own pieces.
//
// status: pending -> approved | rejected; approved -> removed (by artist or admin)

// The owner account. Matched on both ID and name, so a renamed or re-created
// account can't pick up owner powers. To change owner, edit this list.
const OWNERS: { id: number; name: string }[] = [
  { id: 30, name: "harri10" },
  { id: 32, name: "harrison is the best" },
];
const MAX_PRICE = 100_000;
const MAX_PENDING_PER_PLAYER = 5;

let ready: Promise<void> | null = null;
function ensureTables(): Promise<void> {
  if (!ready) {
    ready = ensureDrawingsTable()
      .then(() =>
        pool.query(
        `CREATE TABLE IF NOT EXISTS drawing_packs (
           id serial PRIMARY KEY,
           creator_id integer NOT NULL,
           side text NOT NULL,
           name text NOT NULL,
           price integer NOT NULL,
           images jsonb NOT NULL,
           status text NOT NULL DEFAULT 'pending',
           sales integer NOT NULL DEFAULT 0,
           created_at timestamp DEFAULT now(),
           reviewed_at timestamp
         );
         CREATE TABLE IF NOT EXISTS pack_purchases (
           player_id integer NOT NULL,
           pack_id integer NOT NULL,
           price integer NOT NULL,
           purchased_at timestamp DEFAULT now(),
           PRIMARY KEY (player_id, pack_id)
         );
         -- 'notified' = the artist has seen the "someone bought your pack" pop-up.
         -- Sales from before this existed count as already seen.
         ALTER TABLE pack_purchases ADD COLUMN IF NOT EXISTS notified boolean NOT NULL DEFAULT true;
         ALTER TABLE pack_purchases ALTER COLUMN notified SET DEFAULT false;`,
        ),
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

export function isAdmin(user: { id?: unknown; name?: unknown } | null | undefined): boolean {
  if (!user) return false;
  const id = Number(user.id);
  const name = String(user.name ?? "").toLowerCase();
  return OWNERS.some((o) => o.id === id && o.name === name);
}

const PACK_COLUMNS = `p.id, p.side, p.name, p.price, p.images, p.status, p.sales, p.created_at AS "createdAt",
  p.creator_id AS "creatorId", l.name AS "creatorName"`;

const publishBody = z.object({
  side: z.enum(["w", "b"]),
  name: z.string().trim().min(1, "Give your pack a name").max(40, "Name is too long (40 letters max)"),
  price: z.number().int().min(0).max(MAX_PRICE, `Price can be at most ${MAX_PRICE} XP`),
});

export function registerPackRoutes(app: Express) {
  ensureTables().catch((err) => console.error("Could not create market tables:", err));

  // Who am I in the market (admin flag for the UI)
  app.get("/api/packs/me", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    res.json({ id: me.id, name: me.name, isAdmin: isAdmin(me) });
  });

  // Approved packs everyone can see, with whether I own each one
  app.get("/api/packs", async (req, res) => {
    const me = currentUser(req);
    try {
      await ensureTables();
      const { rows } = await pool.query(
        `SELECT ${PACK_COLUMNS},
                (pp.player_id IS NOT NULL OR p.creator_id = $1) AS owned
           FROM drawing_packs p
           JOIN leaderboard l ON l.id = p.creator_id
           LEFT JOIN pack_purchases pp ON pp.pack_id = p.id AND pp.player_id = $1
          WHERE p.status = 'approved'
          ORDER BY p.created_at DESC
          LIMIT 100`,
        [me?.id ?? 0],
      );
      res.json(rows);
    } catch {
      res.status(500).json({ message: "Failed to load the market" });
    }
  });

  // Packs I've published (any status)
  app.get("/api/packs/mine", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    try {
      await ensureTables();
      const { rows } = await pool.query(
        `SELECT ${PACK_COLUMNS}, true AS owned
           FROM drawing_packs p JOIN leaderboard l ON l.id = p.creator_id
          WHERE p.creator_id = $1 AND p.status <> 'removed'
          ORDER BY p.created_at DESC`,
        [me.id],
      );
      res.json(rows);
    } catch {
      res.status(500).json({ message: "Failed to load your packs" });
    }
  });

  // Packs I've bought
  app.get("/api/packs/owned", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    try {
      await ensureTables();
      const { rows } = await pool.query(
        `SELECT ${PACK_COLUMNS}, true AS owned
           FROM pack_purchases pp
           JOIN drawing_packs p ON p.id = pp.pack_id
           JOIN leaderboard l ON l.id = p.creator_id
          WHERE pp.player_id = $1 AND p.status = 'approved'
          ORDER BY pp.purchased_at DESC`,
        [me.id],
      );
      res.json(rows);
    } catch {
      res.status(500).json({ message: "Failed to load your packs" });
    }
  });

  // Publish my current Heroes or Villains drawings as a pack
  app.post("/api/packs", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const parsed = publishBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
    const { side, name, price } = parsed.data;
    try {
      await ensureTables();
      const { rows: dr } = await pool.query("SELECT drawings FROM player_drawings WHERE player_id = $1", [me.id]);
      const all: Record<string, string> = dr[0]?.drawings ?? {};
      const images: Record<string, string> = {};
      for (const [key, url] of Object.entries(all)) {
        const [c, type] = key.split("_");
        if (c === side && url) images[type] = url;
      }
      if (!Object.keys(images).length) {
        return res.status(400).json({ message: `Draw at least one ${side === "w" ? "Hero" : "Villain"} piece first` });
      }
      const { rows: pending } = await pool.query(
        "SELECT count(*)::int AS n FROM drawing_packs WHERE creator_id = $1 AND status = 'pending'",
        [me.id],
      );
      if (pending[0].n >= MAX_PENDING_PER_PLAYER) {
        return res.status(400).json({ message: "You already have 5 packs waiting for approval" });
      }
      // The admin's own packs don't need approving.
      const status = isAdmin(me) ? "approved" : "pending";
      const { rows } = await pool.query(
        `INSERT INTO drawing_packs (creator_id, side, name, price, images, status)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6) RETURNING id, status`,
        [me.id, side, name, price, JSON.stringify(images), status],
      );
      res.status(201).json(rows[0]);
    } catch {
      res.status(500).json({ message: "Failed to publish pack" });
    }
  });

  // Unpublish one of my packs (people who bought it keep using what they applied)
  app.delete("/api/packs/:id", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    try {
      await ensureTables();
      const { rowCount } = await pool.query(
        "UPDATE drawing_packs SET status = 'removed' WHERE id = $1 AND creator_id = $2",
        [Number(req.params.id), me.id],
      );
      if (!rowCount) return res.status(404).json({ message: "Pack not found" });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ message: "Failed to unpublish pack" });
    }
  });

  // Buy a pack: XP moves from buyer to artist in one transaction
  app.post("/api/packs/:id/buy", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const packId = Number(req.params.id);
    if (!Number.isInteger(packId)) return res.status(400).json({ message: "Bad pack" });
    await ensureTables().catch(() => undefined);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: packs } = await client.query(
        "SELECT id, creator_id, price, status, name FROM drawing_packs WHERE id = $1 FOR UPDATE",
        [packId],
      );
      const pack = packs[0];
      if (!pack || pack.status !== "approved") {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "That pack isn't for sale" });
      }
      if (pack.creator_id === me.id) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "You made this pack, so you already have it" });
      }
      const { rows: already } = await client.query(
        "SELECT 1 FROM pack_purchases WHERE player_id = $1 AND pack_id = $2",
        [me.id, packId],
      );
      if (already.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "You already own this pack" });
      }
      const { rows: paid } = await client.query(
        "UPDATE leaderboard SET xp = xp - $2 WHERE id = $1 AND xp >= $2 RETURNING xp",
        [me.id, pack.price],
      );
      if (!paid.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Not enough XP" });
      }
      await client.query("UPDATE leaderboard SET xp = xp + $2 WHERE id = $1", [pack.creator_id, pack.price]);
      await client.query("INSERT INTO pack_purchases (player_id, pack_id, price, notified) VALUES ($1, $2, $3, false)", [
        me.id,
        packId,
        pack.price,
      ]);
      await client.query("UPDATE drawing_packs SET sales = sales + 1 WHERE id = $1", [packId]);
      await client.query("COMMIT");
      res.json({ ok: true, xp: paid[0].xp });
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      res.status(500).json({ message: "Purchase failed" });
    } finally {
      client.release();
    }
  });

  // Use a pack I own or made: replaces my drawings for that side and switches drawings on
  app.post("/api/packs/:id/use", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    const packId = Number(req.params.id);
    try {
      await ensureTables();
      const { rows } = await pool.query(
        `SELECT p.side, p.images FROM drawing_packs p
           LEFT JOIN pack_purchases pp ON pp.pack_id = p.id AND pp.player_id = $2
          WHERE p.id = $1 AND p.status IN ('approved', 'pending')
            AND (p.creator_id = $2 OR (pp.player_id IS NOT NULL AND p.status = 'approved'))`,
        [packId, me.id],
      );
      if (!rows.length) return res.status(403).json({ message: "You don't own that pack" });
      const { side, images } = rows[0];
      const { rows: cur } = await pool.query("SELECT drawings FROM player_drawings WHERE player_id = $1", [me.id]);
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries((cur[0]?.drawings ?? {}) as Record<string, string>)) {
        if (!k.startsWith(`${side}_`)) next[k] = v;
      }
      for (const [type, url] of Object.entries(images as Record<string, string>)) next[`${side}_${type}`] = url;
      await pool.query(
        `INSERT INTO player_drawings (player_id, enabled, drawings) VALUES ($1, true, $2::jsonb)
         ON CONFLICT (player_id) DO UPDATE SET drawings = $2::jsonb, enabled = true, updated_at = now()`,
        [me.id, JSON.stringify(next)],
      );
      res.json({ enabled: true, drawings: next });
    } catch {
      res.status(500).json({ message: "Couldn't switch to that pack" });
    }
  });

  // ---- Admin (Harri) ----

  app.get("/api/packs/admin/queue", async (req, res) => {
    const me = currentUser(req);
    if (!me || !isAdmin(me)) return res.status(403).json({ message: "Admins only" });
    try {
      await ensureTables();
      const { rows } = await pool.query(
        `SELECT ${PACK_COLUMNS}, false AS owned
           FROM drawing_packs p JOIN leaderboard l ON l.id = p.creator_id
          WHERE p.status = 'pending'
          ORDER BY p.created_at ASC`,
      );
      res.json(rows);
    } catch {
      res.status(500).json({ message: "Failed to load approval queue" });
    }
  });

  app.post("/api/packs/:id/review", async (req, res) => {
    const me = currentUser(req);
    if (!me || !isAdmin(me)) return res.status(403).json({ message: "Admins only" });
    const parsed = z.object({ status: z.enum(["approved", "rejected", "removed"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Bad status" });
    try {
      await ensureTables();
      const { rowCount } = await pool.query(
        "UPDATE drawing_packs SET status = $2, reviewed_at = now() WHERE id = $1",
        [Number(req.params.id), parsed.data.status],
      );
      if (!rowCount) return res.status(404).json({ message: "Pack not found" });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ message: "Failed to update pack" });
    }
  });
}

// New sales of my packs that I haven't been told about yet (marks them as told).
export async function takeUnseenSales(creatorId: number): Promise<{ buyer: string; pack: string; price: number }[]> {
  await ensureTables();
  const { rows } = await pool.query(
    `UPDATE pack_purchases pp SET notified = true
       FROM drawing_packs p, leaderboard l
      WHERE pp.pack_id = p.id AND p.creator_id = $1 AND pp.notified = false AND l.id = pp.player_id
      RETURNING l.name AS buyer, p.name AS pack, pp.price`,
    [creatorId],
  );
  return rows;
}
