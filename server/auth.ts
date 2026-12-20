import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import express, { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { LeaderboardEntry as User } from "@shared/schema";
import connectPg from "connect-pg-simple";
import { pool } from "./db";

const PostgresStore = connectPg(session);
const scryptAsync = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// "Keep me logged in" unticked (e.g. a shared computer): forget you when the browser closes.
function applyRememberChoice(req: any) {
  if (req.body?.remember === false && req.session?.cookie) {
    req.session.cookie.expires = false;
    req.session.cookie.maxAge = null;
  }
}

export function setupAuth(app: Express) {
  const store = new PostgresStore({
    pool,
    createTableIfMissing: true,
  });

  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET || process.env.REPL_ID || "harri-battle-chess-secret",
    resave: false,
    saveUninitialized: false,
    store,
    // Stay logged in: the cookie lasts a year and the year restarts every time
    // you use the game, so you only type your password again on a new device.
    rolling: true,
    cookie: {
      secure: app.get("env") === "production",
      httpOnly: true,
      sameSite: "lax",
      maxAge: ONE_YEAR_MS,
    }
  };

  if (app.get("env") === "production") {
    app.set("trust proxy", 1);
  }

  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        if (!user || !(await comparePasswords(password, user.password))) {
          return done(null, false, { message: "Invalid username or password" });
        }
        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getLeaderboardEntry(id);
      done(null, user);
    } catch (err) {
      done(err);
    }
  });


  // ---------- Log in with Harri's Game Hub account ----------
  // The hub gives the browser a one-time ticket; we ask the hub who it belongs to.
  // The first time, the player links it to their chess account (or makes a new chess player).
  const HUB = process.env.HUB_URL || "https://harris-game-hub.up.railway.app";
  const linksReady = pool.query("CREATE TABLE IF NOT EXISTS hub_links (hub_user text PRIMARY KEY, user_id integer NOT NULL)").catch((e) => console.error("hub_links:", e.message));
  const esc = (v: string) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]);
  const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,#3a2470,#120b26);color:#fff;font:16px/1.45 system-ui,sans-serif;padding:16px}
.box{max-width:440px;width:100%;background:#1f1540;border:3px solid #ffc935;border-radius:18px;padding:22px}h1{margin:0 0 8px;font-size:24px;color:#ffc935}
input{width:100%;box-sizing:border-box;min-height:44px;border-radius:10px;border:2px solid #6b5bb0;background:#120b26;color:#fff;font:inherit;padding:0 12px;margin:4px 0 10px}
button{min-height:46px;width:100%;border-radius:999px;border:3px solid #2a1230;background:#ffc935;color:#2a1230;font:700 17px system-ui,sans-serif;cursor:pointer;margin-top:4px}
.alt{background:#fff4e0}hr{border:0;border-top:2px dashed #4b3d85;margin:18px 0}.err{color:#ff9aa8;font-weight:700}small{color:#c8bfee}</style></head><body><div class="box">${body}</div></body></html>`;
  const loginAs = (req: any, res: any, userId: number) => {
    storage.getLeaderboardEntry(userId).then((u: any) => {
      if (!u) return res.redirect("/");
      req.session.hubPending = null;
      req.login(u, (err: any) => (err ? res.redirect("/") : res.redirect("/")));
    }, () => res.redirect("/"));
  };
  const linkPage = (req: any, res: any, err = "") => {
    const h = req.session.hubPending;
    if (!h) return res.redirect("/");
    res.type("html").send(page("Link your hub account", `<h1>Hi ${esc(h.name)}!</h1>
<p>Link your Game Hub account to chess. You only do this once. After that, being logged in to the hub logs you in here too.</p>
${err ? `<p class="err">${esc(err)}</p>` : ""}
<form method="post" action="/hub-link/existing"><b>I already play chess here</b><br><small>Log in to your chess account once to link it.</small>
<input name="username" placeholder="Chess username" autocomplete="username" required><input name="password" type="password" placeholder="Chess password" autocomplete="current-password" required>
<button>Link my chess account</button></form><hr>
<form method="post" action="/hub-link/new"><b>I'm new to chess</b><br><small>Make a new chess player called ${esc(h.name)}.</small><button class="alt">Make my chess player</button></form>`));
  };
  app.get("/hub-login", async (req: any, res) => {
    const t = String(req.query.t || "");
    if (!/^[a-f0-9]{48}$/.test(t)) return res.redirect("/");
    try {
      const r = await fetch(`${HUB}/api/redeem?t=${t}`);
      if (!r.ok) return res.redirect("/");
      const h: any = await r.json();
      if (!h || !h.username) return res.redirect("/");
      await linksReady;
      const q = await pool.query("SELECT user_id FROM hub_links WHERE hub_user=$1", [h.username]);
      if (q.rows[0]) return loginAs(req, res, q.rows[0].user_id);
      req.session.hubPending = { hubUser: h.username, name: String(h.name || h.username).slice(0, 20) };
      req.session.save(() => res.redirect("/hub-link"));
    } catch (e) { console.error("hub-login:", (e as any).message); res.redirect("/"); }
  });
  app.get("/hub-link", (req, res) => linkPage(req, res));
  app.post("/hub-link/existing", express.urlencoded({ extended: false }), async (req: any, res) => {
    const h = req.session.hubPending;
    if (!h) return res.redirect("/");
    const now = Date.now();
    req.session.hubTries = (req.session.hubTries || []).filter((x: number) => now - x < 600000);
    if (req.session.hubTries.length >= 8) return linkPage(req, res, "Too many tries. Wait 10 minutes and try again.");
    const user: any = await storage.getUserByUsername(String(req.body.username || "").trim());
    if (!user || !(await comparePasswords(String(req.body.password || ""), user.password))) {
      req.session.hubTries.push(now);
      return linkPage(req, res, "That chess username or password isn't right.");
    }
    await linksReady;
    await pool.query("INSERT INTO hub_links (hub_user, user_id) VALUES ($1,$2) ON CONFLICT (hub_user) DO UPDATE SET user_id=$2", [h.hubUser, user.id]);
    loginAs(req, res, user.id);
  });
  app.post("/hub-link/new", async (req: any, res) => {
    const h = req.session.hubPending;
    if (!h) return res.redirect("/");
    let base = String(h.name).replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 16) || "Player";
    if (/^har+i$/i.test(base)) base = base + " Jr";
    let name = base, n = 1;
    while (await storage.getUserByUsername(name)) name = `${base}${++n}`;
    const user: any = await storage.createUser({ name, password: await hashPassword(randomBytes(24).toString("hex")), wins: 0, losses: 0, xp: 0 } as any);
    await linksReady;
    await pool.query("INSERT INTO hub_links (hub_user, user_id) VALUES ($1,$2) ON CONFLICT (hub_user) DO UPDATE SET user_id=$2", [h.hubUser, user.id]);
    loginAs(req, res, user.id);
  });

  app.post("/api/register", async (req, res, next) => {
    try {
      const existingUser = await storage.getUserByUsername(req.body.username);
      if (existingUser) {
        return res.status(400).send("Username already exists");
      }

      if (req.body.username.toLowerCase() === "harri" || req.body.username.toLowerCase() === "hari") {
        return res.status(400).send("Cannot register as the champion!");
      }

      const hashedPassword = await hashPassword(req.body.password);
      const user = await storage.createUser({
        name: req.body.username,
        password: hashedPassword,
        wins: 0,
        losses: 0,
        xp: 0,
      });

      req.login(user, (err) => {
        if (err) return next(err);
        const { password: _p, ...safeUser } = user as any;
        res.status(201).json(safeUser);
      });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/login", passport.authenticate("local"), (req, res) => {
    applyRememberChoice(req);
    const { password: _p, ...safeUser } = req.user as any;
    res.status(200).json(safeUser);
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      res.sendStatus(200);
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const { password: _p, ...safeUser } = req.user as any;
    res.json(safeUser);
  });
}
