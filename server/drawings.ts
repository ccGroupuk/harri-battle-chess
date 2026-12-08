import type { Express, Request } from "express";
import { z } from "zod";
import { pool } from "./db";

// Players' hand-drawn piece art. One row per player:
//   drawings = { "w_king": "data:image/png;base64,...", "b_pawn": ..., ... }
// The table is created here on startup, so no manual migration is needed.

export const DRAWABLE_TYPES = ["king", "queen", "rook", "bishop", "knight", "pawn", "copycat"] as const;
const MAX_IMAGE_CHARS = 95_000; // stays under express.json's 100kb default body limit

let ready: Promise<void> | null = null;
export function ensureDrawingsTable(): Promise<void> {
  if (!ready) {
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS player_drawings (
           player_id integer PRIMARY KEY,
           enabled boolean NOT NULL DEFAULT true,
           drawings jsonb NOT NULL DEFAULT '{}'::jsonb,
           updated_at timestamp DEFAULT now()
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

type DrawingsRow = { enabled: boolean; drawings: Record<string, string> };

async function getForPlayer(playerId: number): Promise<DrawingsRow> {
  await ensureDrawingsTable();
  const { rows } = await pool.query("SELECT enabled, drawings FROM player_drawings WHERE player_id = $1", [playerId]);
  return rows[0] ? { enabled: rows[0].enabled, drawings: rows[0].drawings || {} } : { enabled: true, drawings: {} };
}

function currentUserId(req: Request): number | null {
  const user = (req as any).user;
  return req.isAuthenticated?.() && user?.id ? Number(user.id) : null;
}

const pieceBody = z.object({
  color: z.enum(["w", "b"]),
  type: z.enum(DRAWABLE_TYPES),
  image: z
    .string()
    .max(MAX_IMAGE_CHARS, "Drawing is too detailed to save; try a simpler one")
    .regex(/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/, "Not a valid image")
    .nullable(),
});

export function registerDrawingRoutes(app: Express) {
  ensureDrawingsTable().catch((err) => console.error("Could not create player_drawings table:", err));

  // Your own drawings
  app.get("/api/drawings/me", async (req, res) => {
    const id = currentUserId(req);
    if (!id) return res.status(401).json({ message: "Not logged in" });
    try {
      res.json(await getForPlayer(id));
    } catch {
      res.status(500).json({ message: "Failed to load drawings" });
    }
  });

  // Save or clear one piece
  app.put("/api/drawings/piece", async (req, res) => {
    const id = currentUserId(req);
    if (!id) return res.status(401).json({ message: "Not logged in" });
    const parsed = pieceBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
    const { color, type, image } = parsed.data;
    const key = `${color}_${type}`;
    try {
      await ensureDrawingsTable();
      if (image) {
        await pool.query(
          `INSERT INTO player_drawings (player_id, drawings) VALUES ($1, jsonb_build_object($2::text, $3::text))
           ON CONFLICT (player_id) DO UPDATE
             SET drawings = player_drawings.drawings || jsonb_build_object($2::text, $3::text), updated_at = now()`,
          [id, key, image],
        );
      } else {
        await pool.query(
          `UPDATE player_drawings SET drawings = drawings - $2::text, updated_at = now() WHERE player_id = $1`,
          [id, key],
        );
      }
      res.json(await getForPlayer(id));
    } catch {
      res.status(500).json({ message: "Failed to save drawing" });
    }
  });

  // Turn "use my drawings" on or off
  app.put("/api/drawings/enabled", async (req, res) => {
    const id = currentUserId(req);
    if (!id) return res.status(401).json({ message: "Not logged in" });
    const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "enabled must be true or false" });
    try {
      await ensureDrawingsTable();
      await pool.query(
        `INSERT INTO player_drawings (player_id, enabled) VALUES ($1, $2)
         ON CONFLICT (player_id) DO UPDATE SET enabled = $2, updated_at = now()`,
        [id, parsed.data.enabled],
      );
      res.json(await getForPlayer(id));
    } catch {
      res.status(500).json({ message: "Failed to update setting" });
    }
  });

  // Another player's drawings, by hero name (used to show your online opponent's art)
  app.get("/api/drawings/player/:name", async (req, res) => {
    try {
      await ensureDrawingsTable();
      const { rows } = await pool.query(
        `SELECT d.enabled, d.drawings FROM player_drawings d
           JOIN leaderboard l ON l.id = d.player_id
          WHERE lower(l.name) = lower($1)`,
        [req.params.name],
      );
      const row = rows[0];
      res.json(row && row.enabled ? { enabled: true, drawings: row.drawings || {} } : { enabled: false, drawings: {} });
    } catch {
      res.status(500).json({ message: "Failed to load drawings" });
    }
  });
}
