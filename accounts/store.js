// Profiles for Harri's Game Hub: a username and password, nothing else personal.
// The username is only for logging in; other players only ever see the name the player picks.
// Everything lives in one JSON file in DATA_DIR (a Railway volume on the live site).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const USER_OK = /^[a-z0-9_]{3,16}$/;
const CODE_OK = /^[A-HJ-NP-Z2-9]{6}$/;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 864e5;
const KEEP_DAYS = 90;   // "Keep me logged in"
const SHORT_DAYS = 1;   // not ticked: logged out when the browser closes (and after a day at most)
const MAX_FAILS = 8, LOCK_MS = 10 * 60 * 1000;

function createAccounts({ dir, clean, rude = () => false, claimable = () => true, now = Date.now }) {
  const file = path.join(dir, 'accounts.json');
  let data = { users: {}, tokens: {} };
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')) || data; } catch (e) { if (e.code !== 'ENOENT') console.error('accounts: could not read', e.message); }
  data.users = data.users || {}; data.tokens = data.tokens || {};
  const fails = new Map(); // username -> { n, until }
  for (const [t, s] of Object.entries(data.tokens)) if (!s || s.exp < now() || !data.users[s.u]) delete data.tokens[t];

  let timer = null;
  function save() { if (!timer) timer = setTimeout(flush, 250); }
  function flush() {
    clearTimeout(timer); timer = null;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, file);
    } catch (e) { console.error('accounts: could not save', e.message); }
  }

  function hash(pw, salt = crypto.randomBytes(16).toString('hex')) { return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); }
  function matches(pw, stored) {
    const [salt, h] = String(stored || '').split(':');
    if (!salt || !h) return false;
    const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pw, salt, 32);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  function cleanFriends(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : [])
      .filter(f => f && CODE_OK.test(f.code) && !seen.has(f.code) && seen.add(f.code))
      .slice(0, 100).map(f => ({ code: f.code, name: clean(f.name, 20), ok: !!f.ok }));
  }
  function codeOwner(code) { for (const [u, a] of Object.entries(data.users)) if (a.code === code) return u; return null; }
  function newCode() {
    for (;;) {
      let c = ''; const b = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) c += ABC[b[i] % ABC.length];
      if (!codeOwner(c) && claimable(c, null)) return c;
    }
  }
  function profile(u) { const a = data.users[u]; return { username: u, name: a.name, col: a.col, code: a.code, secret: a.secret, friends: a.friends }; }
  function issue(u, keep) {
    const token = crypto.randomBytes(24).toString('hex');
    data.tokens[token] = { u, exp: now() + (keep ? KEEP_DAYS : SHORT_DAYS) * DAY };
    save(); return token;
  }
  function who(token) {
    const s = typeof token === 'string' && data.tokens[token];
    if (!s) return null;
    if (s.exp < now() || !data.users[s.u]) { delete data.tokens[token]; save(); return null; }
    return s.u;
  }

  function signup(m) {
    m = m || {};
    const username = String(m.username || '').trim().toLowerCase();
    if (!USER_OK.test(username)) return { err: 'Usernames are 3 to 16 letters, numbers or _ (no spaces).' };
    if (rude(username)) return { err: 'Pick a different username.' };
    if (data.users[username]) return { err: 'That username is taken. Try another one.' };
    const pw = String(m.password || '');
    if (pw.length < 6) return { err: 'Your password needs at least 6 letters or numbers.' };
    if (pw.length > 100) return { err: 'That password is too long.' };
    if (pw.toLowerCase() === username) return { err: "Your password can't be the same as your username." };
    const name = clean(m.name, 20);
    if (!name) return { err: 'Type the name your friends will see.' };
    // keep the guest's friend code (so friends who already added them still see them) if it's really theirs
    let code = m.code, secret = m.secret;
    const own = CODE_OK.test(code || '') && typeof secret === 'string' && secret.length >= 16 && secret.length <= 64 && !codeOwner(code) && claimable(code, secret);
    if (!own) { code = newCode(); secret = crypto.randomBytes(16).toString('hex'); }
    data.users[username] = { hash: hash(pw), name, col: Math.abs(Number(m.col) | 0) % 8, code, secret, friends: cleanFriends(m.friends), created: now() };
    return { token: issue(username, !!m.keep), profile: profile(username) };
  }

  function login(m) {
    m = m || {};
    const username = String(m.username || '').trim().toLowerCase();
    const pw = String(m.password || '');
    const f = fails.get(username);
    if (f && f.until > now()) return { err: 'Too many wrong tries. Wait 10 minutes and try again.', locked: true };
    const a = USER_OK.test(username) && data.users[username];
    if (!a || pw.length > 100 || !matches(pw, a.hash)) {
      if (a) {
        const n = (f && f.until <= now() && f.n >= MAX_FAILS ? 0 : (f ? f.n : 0)) + 1;
        fails.set(username, { n, until: n >= MAX_FAILS ? now() + LOCK_MS : 0 });
      }
      return { err: "That username and password don't match." };
    }
    fails.delete(username);
    // friends added on this device while a guest come along too
    if (Array.isArray(m.friends) && m.friends.length) {
      const have = new Set(a.friends.map(x => x.code));
      a.friends = cleanFriends(a.friends.concat(m.friends.filter(x => x && !have.has(x.code) && x.code !== a.code)));
      save();
    }
    return { token: issue(username, !!m.keep), profile: profile(username) };
  }

  function me(token) { const u = who(token); return u ? { profile: profile(u) } : { err: 'Logged out', out: true }; }

  function update(token, m) {
    const u = who(token);
    if (!u) return { err: 'Logged out', out: true };
    const a = data.users[u]; m = m || {};
    if (m.name !== undefined) { const n = clean(m.name, 20); if (n) a.name = n; }
    if (m.col !== undefined) a.col = Math.abs(Number(m.col) | 0) % 8;
    if (m.friends !== undefined) a.friends = cleanFriends(m.friends).filter(x => x.code !== a.code);
    save();
    return { ok: true };
  }

  function logout(token) { if (typeof token === 'string' && data.tokens[token]) { delete data.tokens[token]; save(); } return { ok: true }; }

  // friend codes that belong to profiles, so nobody else can take them over
  function codes() { return Object.values(data.users).map(a => [a.code, a.secret]); }

  return { signup, login, me, update, logout, codes, flush, USER_OK };
}

module.exports = { createAccounts };
