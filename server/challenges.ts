import type { Express, Request } from "express";
import { z } from "zod";
import { pool } from "./db";
import {
  PUZZLES,
  getPuzzle,
  dailyPuzzleFor,
  verifySolution,
  XP_PER_STAR,
  DAILY_XP,
  DAILY_STREAK_BONUS,
  DAILY_STREAK_BONUS_MAX,
} from "@shared/puzzles";

// Challenge mode: puzzle levels (stars + XP) and a daily puzzle (XP + streak).
// Every solve is replayed here with the game's rules before any XP is given.

let ready: Promise<void> | null = null;
function ensureTables(): Promise<void> {
  if (!ready) {
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS challenge_stars (
           player_id integer NOT NULL,
           puzzle_id text NOT NULL,
           stars integer NOT NULL,
           updated_at timestamp DEFAULT now(),
           PRIMARY KEY (player_id, puzzle_id)
         );
         CREATE TABLE IF NOT EXISTS daily_challenges (
           player_id integer NOT NULL,
           day date NOT NULL,
           puzzle_id text NOT NULL,
           stars integer NOT NULL,
           xp integer NOT NULL,
           solved_at timestamp DEFAULT now(),
           PRIMARY KEY (player_id, day)
         );`,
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

// Today's date in the UK, as YYYY-MM-DD (the daily puzzle changes at UK midnight).
export function ukToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function addDays(day: string, n: number): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Days in a row ending today (or yesterday, if today isn't done yet).
async function streakFor(playerId: number, today: string): Promise<{ streak: number; doneToday: boolean }> {
  const { rows } = await pool.query(
    "SELECT to_char(day, 'YYYY-MM-DD') AS day FROM daily_challenges WHERE player_id = $1 AND day > $2::date - 400 ORDER BY day DESC",
    [playerId, today],
  );
  const days = new Set(rows.map((r) => r.day));
  const doneToday = days.has(today);
  let streak = 0;
  let d = doneToday ? today : addDays(today, -1);
  while (days.has(d)) {
    streak++;
    d = addDays(d, -1);
  }
  return { streak, doneToday };
}

async function giveXp(playerId: number, amount: number, key: string, reason: string): Promise<number> {
  const { rows } = await pool.query("UPDATE leaderboard SET xp = xp + $2 WHERE id = $1 RETURNING xp", [playerId, amount]);
  pool
    .query(
      "INSERT INTO xp_awards (award_key, player_id, amount, reason) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
      [key, playerId, amount, reason],
    )
    .catch(() => undefined);
  return rows[0]?.xp ?? 0;
}

const solveBody = z.object({
  moves: z.array(z.string().max(5)).min(1).max(2),
  stars: z.number().int().min(1).max(3),
});

export function registerChallengeRoutes(app: Express) {
  ensureTables().catch((err) => console.error("Could not create challenge tables:", err));

  // Your stars on every level, plus today's daily puzzle and streak
  app.get("/api/challenges", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Not logged in" });
    try {
      await ensureTables();
      const today = ukToday();
      const { rows } = await pool.query("SELECT puzzle_id, stars FROM challenge_stars WHERE player_id = $1", [me.id]);
      const stars: Record<string, number> = {};
      for (const r of rows) stars[r.puzzle_id] = r.stars;
      const { streak, doneToday } = await streakFor(me.id, today);
      const { rows: todayRow } = await pool.query(
        "SELECT stars FROM daily_challenges WHERE player_id = $1 AND day = $2::date",
        [me.id, today],
      );
      res.json({
        stars,
        daily: {
          day: today,
          puzzleId: dailyPuzzleFor(today).id,
          done: doneToday,
          stars: todayRow[0]?.stars ?? 0,
          streak,
          xpIfSolved: DAILY_XP + Math.min(DAILY_STREAK_BONUS_MAX, DAILY_STREAK_BONUS * (doneToday ? streak - 1 : streak)),
        },
      });
    } catch {
      res.status(500).json({ message: "Couldn't load challenges" });
    }
  });

  // Solve a level: XP for each new star you earn (replaying a level only pays for improvements)
  app.post("/api/challenges/level/:id/solve", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Log in to save your progress" });
    const puzzle = getPuzzle(req.params.id);
    if (!puzzle) return res.status(404).json({ message: "No such level" });
    const parsed = solveBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Bad request" });
    if (!verifySolution(puzzle, parsed.data.moves)) return res.status(400).json({ message: "That isn't a solution" });
    // Must have cleared the level before (levels unlock one by one)
    const index = PUZZLES.findIndex((p) => p.id === puzzle.id);
    try {
      await ensureTables();
      if (index > 0) {
        const { rows: prev } = await pool.query(
          "SELECT 1 FROM challenge_stars WHERE player_id = $1 AND puzzle_id = $2",
          [me.id, PUZZLES[index - 1].id],
        );
        if (!prev.length) return res.status(400).json({ message: "Finish the level before first" });
      }
      const { rows: old } = await pool.query(
        "SELECT stars FROM challenge_stars WHERE player_id = $1 AND puzzle_id = $2",
        [me.id, puzzle.id],
      );
      const before = old[0]?.stars ?? 0;
      const best = Math.max(before, parsed.data.stars);
      await pool.query(
        `INSERT INTO challenge_stars (player_id, puzzle_id, stars) VALUES ($1, $2, $3)
         ON CONFLICT (player_id, puzzle_id) DO UPDATE SET stars = GREATEST(challenge_stars.stars, $3), updated_at = now()`,
        [me.id, puzzle.id, best],
      );
      const newStars = best - before;
      let xp: number | undefined;
      if (newStars > 0) {
        xp = await giveXp(me.id, newStars * XP_PER_STAR, `level:${me.id}:${puzzle.id}:${best}`, `challenge ${puzzle.id} ${best} stars`);
      }
      res.json({ stars: best, earnedXp: newStars * XP_PER_STAR, xp });
    } catch {
      res.status(500).json({ message: "Couldn't save" });
    }
  });

  // Solve today's daily puzzle: once a day, more XP the longer your streak
  app.post("/api/challenges/daily/solve", async (req, res) => {
    const me = currentUser(req);
    if (!me) return res.status(401).json({ message: "Log in to save your progress" });
    const parsed = solveBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Bad request" });
    const today = ukToday();
    const puzzle = dailyPuzzleFor(today);
    if (!verifySolution(puzzle, parsed.data.moves)) return res.status(400).json({ message: "That isn't a solution" });
    try {
      await ensureTables();
      const { streak: before, doneToday } = await streakFor(me.id, today);
      if (doneToday) return res.json({ alreadyDone: true, streak: before, earnedXp: 0 });
      const amount = DAILY_XP + Math.min(DAILY_STREAK_BONUS_MAX, DAILY_STREAK_BONUS * before);
      const ins = await pool.query(
        `INSERT INTO daily_challenges (player_id, day, puzzle_id, stars, xp) VALUES ($1, $2::date, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [me.id, today, puzzle.id, parsed.data.stars, amount],
      );
      if (!ins.rowCount) return res.json({ alreadyDone: true, streak: before, earnedXp: 0 });
      const xp = await giveXp(me.id, amount, `daily:${me.id}:${today}`, `daily challenge ${today}`);
      res.json({ streak: before + 1, earnedXp: amount, xp });
    } catch {
      res.status(500).json({ message: "Couldn't save" });
    }
  });
}
