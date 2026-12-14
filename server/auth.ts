import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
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
