// Harri's Game Hub: serves the games and runs the online rooms Traprun uses.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { createGuessGame } = require('./guess/game.js');
const { createAccounts } = require('./accounts/store.js');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webp': 'image/webp'
};

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/health') { res.writeHead(200); return res.end('ok'); }
  if (p.startsWith('/api/')) return api(p, req, res);
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) {
      if (!p.endsWith('/')) { res.writeHead(301, { Location: p + '/' }); return res.end(); }
      return send(path.join(file, 'index.html'), res);
    }
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    send(file, res);
  });
});

function send(file, res) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

// ---- profiles: /api/signup, /api/login, /api/me, /api/save, /api/logout ----
const tries = new Map(); // ip -> { n, from } for log in / sign up, so nobody can guess passwords quickly
function tooMany(ip, max) {
  const now = Date.now(), t = tries.get(ip);
  if (!t || now - t.from > 10 * 60 * 1000) { tries.set(ip, { n: 1, from: now }); return false; }
  return ++t.n > max;
}
setInterval(() => { const now = Date.now(); for (const [ip, t] of tries) if (now - t.from > 10 * 60 * 1000) tries.delete(ip); }, 60000);

function api(p, req, res) {
  const out = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (req.method === 'GET' && p === '/api/me') { const r = accounts.me(token); return out(r.out ? 401 : 200, r); }
  if (req.method !== 'POST') return out(405, { err: 'POST only' });
  let body = '', big = false;
  req.on('data', c => { body += c; if (body.length > 32 * 1024) { big = true; req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    let m; try { m = JSON.parse(body || '{}'); } catch { return out(400, { err: 'Bad request' }); }
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (p === '/api/signup' || p === '/api/login') {
      if (tooMany(ip, 30)) return out(429, { err: 'Too many tries. Wait a few minutes.' });
      const r = p === '/api/signup' ? accounts.signup(m) : accounts.login(m);
      if (r.err) return out(r.locked ? 429 : 400, r);
      secrets.set(r.profile.code, r.profile.secret);
      return out(200, r);
    }
    if (p === '/api/save') { const r = accounts.update(token, m); return out(r.out ? 401 : 200, r); }
    if (p === '/api/logout') return out(200, accounts.logout(token));
    out(404, { err: 'Not found' });
  });
}

// ---- rooms ----
// Each player picks its own id and keeps it when it reconnects, so a dropped
// connection doesn't turn them into a "new" player mid-game.
// room name -> Map(id -> { ws, presence })
const rooms = new Map();
const GONE_AFTER = 40000; // no message for this long = player has left
const ID_OK = /^[a-z0-9]{6,24}$/;

function broadcast(name) {
  const room = rooms.get(name);
  if (!room) return;
  const peers = [...room.entries()].map(([id, c]) => ({ peer: id, presence: c.presence }));
  const msg = JSON.stringify({ t: 'peers', peers });
  for (const c of room.values()) if (c.ws.readyState === 1) c.ws.send(msg);
}

// just one player changed: send only theirs
function broadcastOne(name, id) {
  const room = rooms.get(name), c = room && room.get(id);
  if (!c) return;
  const msg = JSON.stringify({ t: 'peer', peer: id, presence: c.presence });
  for (const o of room.values()) if (o.ws.readyState === 1) o.ws.send(msg);
}

function drop(name, id, ws) {
  const room = rooms.get(name);
  if (!room) return;
  const c = room.get(id);
  if (!c || (ws && c.ws !== ws)) return; // a newer connection already took over this id
  room.delete(id);
  if (!room.size) rooms.delete(name); else broadcast(name);
}

// ---- side chat: one shared chat for everyone on the site ----
const chatters = new Set();
const history = [];               // last 60 messages, kept in memory only
const BAD = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|dick\w*|bastard\w*|wank\w*|twat\w*|slag\w*|piss\w*|arse\w*|asshole\w*|nigg\w*|fag\w*|retard\w*)\b/gi;
const clean = (t, n) => String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).replace(BAD, w => '*'.repeat(w.length));
function chatCount() {
  const msg = JSON.stringify({ t: 'chat:count', c: chatters.size });
  for (const ws of chatters) if (ws.readyState === 1) ws.send(msg);
}

// ---- friends: who's online and where; lists live on each player's device ----
// A player only sees a friend's status when BOTH have added each other.
const users = new Map();    // code -> { ws, name, where, room, watch:Set }
const secrets = new Map();  // code -> secret, so nobody else can use your code
const pending = new Map();  // code -> [{t, from:{code,name}, ...}] waiting until they come online
const CODE_OK = /^[A-HJ-NP-Z2-9]{6}$/;
const WHERE_OK = /^(hub|traprun|voice-changer|zoomies|guess-character)$/;
function fsend(code, obj) {
  const u = users.get(code);
  if (u && u.ws.readyState === 1) { u.ws.send(JSON.stringify(obj)); return true; }
  return false;
}
function mutual(a, b) { const A = users.get(a), B = users.get(b); return !!(A && B && A.watch.has(b) && B.watch.has(a)); }
function statusFor(code, viewer) {
  const t = users.get(code);
  if (t && t.watch.has(viewer)) return { t: 'f:status', code, on: true, name: t.name, where: t.where, room: t.room };
  return { t: 'f:status', code, on: false };
}
function tellWatchers(code) { for (const [vc, v] of users) if (vc !== code && v.watch.has(code)) fsend(vc, statusFor(code, vc)); }
function queue(code, obj) {
  if (fsend(code, obj)) return;
  const q = pending.get(code) || [];
  if (q.some(x => x.t === obj.t && x.from.code === obj.from.code)) return;
  q.push(obj); if (q.length > 20) q.shift(); pending.set(code, q);
}
const accounts = createAccounts({
  dir: process.env.DATA_DIR || path.join(__dirname, 'data'),
  clean,
  rude: t => { BAD.lastIndex = 0; return BAD.test(t.replace(/_/g, ' ')); },
  claimable: (code, secret) => !secrets.has(code) || secrets.get(code) === secret
});
for (const [code, secret] of accounts.codes()) secrets.set(code, secret); // profile codes stay theirs
function fclean(m) {
  return { name: clean(m.name, 20) || 'Someone', where: WHERE_OK.test(m.where) ? m.where : 'hub', room: /^[a-z]{4}$/.test(m.room || '') ? m.room : null };
}

// ---- Guess the Character: rooms and scores live in guess/game.js ----
const guessGame = createGuessGame({ clean });

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });

wss.on('connection', ws => {
  let roomName = null, id = null;
  ws.seen = Date.now();

  ws.on('message', raw => {
    ws.seen = Date.now();
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') { if (ws.readyState === 1) ws.send('{"t":"pong"}'); return; }
    if (guessGame.message(ws, m)) return;
    if (m.t === 'f:hello' && CODE_OK.test(m.code || '') && typeof m.secret === 'string' && m.secret.length >= 16 && m.secret.length <= 64) {
      const known = secrets.get(m.code);
      if (known && known !== m.secret) { ws.send('{"t":"f:err","why":"code"}'); return; }
      secrets.set(m.code, m.secret);
      const old = users.get(m.code);
      if (old && old.ws !== ws) { try { old.ws.send('{"t":"f:err","why":"elsewhere"}'); } catch {} }
      ws.fcode = m.code;
      const watch = new Set((Array.isArray(m.watch) ? m.watch : []).filter(c => CODE_OK.test(c) && c !== m.code).slice(0, 100));
      users.set(m.code, Object.assign({ ws, watch }, fclean(m)));
      for (const c of watch) ws.send(JSON.stringify(statusFor(c, m.code)));
      for (const x of (pending.get(m.code) || [])) ws.send(JSON.stringify(x));
      pending.delete(m.code);
      tellWatchers(m.code); return;
    }
    if (m.t && m.t.startsWith('f:') && !(ws.fcode && users.get(ws.fcode) && users.get(ws.fcode).ws === ws)) return;
    if (m.t === 'f:update') {
      Object.assign(users.get(ws.fcode), fclean(m)); tellWatchers(ws.fcode); return;
    }
    if (m.t === 'f:watch') {
      const u = users.get(ws.fcode), before = u.watch;
      u.watch = new Set((Array.isArray(m.watch) ? m.watch : []).filter(c => CODE_OK.test(c) && c !== ws.fcode).slice(0, 100));
      for (const c of u.watch) ws.send(JSON.stringify(statusFor(c, ws.fcode)));
      for (const c of new Set([...before, ...u.watch])) if (users.has(c)) fsend(c, statusFor(ws.fcode, c));
      return;
    }
    if ((m.t === 'f:req' || m.t === 'f:accept') && CODE_OK.test(m.to || '') && m.to !== ws.fcode) {
      const now = Date.now();
      if (now - (ws.lastReq || 0) < 1500) return;
      ws.lastReq = now;
      const me = users.get(ws.fcode);
      queue(m.to, { t: m.t === 'f:req' ? 'f:req' : 'f:accepted', from: { code: ws.fcode, name: me.name } });
      return;
    }
    if (m.t === 'f:invite' && CODE_OK.test(m.to || '') && mutual(ws.fcode, m.to)) {
      const me = users.get(ws.fcode);
      fsend(m.to, { t: 'f:invite', from: { code: ws.fcode, name: me.name }, where: me.where, room: me.room });
      return;
    }
    if (m.t === 'chat:join') {
      chatters.add(ws);
      ws.send(JSON.stringify({ t: 'chat:history', msgs: history }));
      chatCount(); return;
    }
    if (m.t === 'chat:say' && chatters.has(ws)) {
      const now = Date.now();
      if (now - (ws.lastSay || 0) < 800) return; // slow down spam
      ws.lastSay = now;
      const n = clean(m.n, 20) || 'Someone', text = clean(m.m, 240);
      if (!text) return;
      const msg = { n, m: text, ts: now, c: Math.abs(Number(m.c) | 0) % 8 };
      history.push(msg); if (history.length > 60) history.shift();
      const out = JSON.stringify({ t: 'chat:msg', msg });
      for (const c of chatters) if (c.readyState === 1) c.send(out);
      return;
    }
    if (m.t === 'join' && typeof m.room === 'string' && m.room.length <= 64 && typeof m.id === 'string' && ID_OK.test(m.id)) {
      if (roomName) drop(roomName, id, ws);
      roomName = m.room; id = m.id;
      if (!rooms.has(roomName)) rooms.set(roomName, new Map());
      const room = rooms.get(roomName);
      const old = room.get(id);
      if (old && old.ws !== ws) { try { old.ws.close(); } catch {} }
      const presence = (m.presence && typeof m.presence === 'object') ? m.presence : (old ? old.presence : {});
      room.set(id, { ws, presence });
      broadcast(roomName);
    } else if (m.t === 'presence' && roomName && m.patch && typeof m.patch === 'object') {
      const c = rooms.get(roomName)?.get(id);
      if (!c || c.ws !== ws) return;
      for (const [k, v] of Object.entries(m.patch)) { if (v === null) delete c.presence[k]; else c.presence[k] = v; }
      broadcastOne(roomName, id);
    } else if (m.t === 'leave') {
      if (roomName) drop(roomName, id, ws);
      roomName = null;
    }
  });

  ws.on('close', () => {
    guessGame.close(ws);
    if (chatters.delete(ws)) chatCount();
    if (ws.fcode && users.get(ws.fcode) && users.get(ws.fcode).ws === ws) { users.delete(ws.fcode); tellWatchers(ws.fcode); }
    if (!roomName) return;
    const name = roomName, me = id;
    // give a dropped player a few seconds to reconnect before telling the others
    setTimeout(() => drop(name, me, ws), 8000);
  });
});

// players' games send a ping every 10s; anyone silent for 40s has really gone
setInterval(() => {
  const now = Date.now();
  for (const ws of wss.clients) if (now - ws.seen > GONE_AFTER) ws.terminate();
}, 10000);

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { accounts.flush(); process.exit(0); });

server.listen(PORT, () => console.log(`Harri's Game Hub on port ${PORT}`));
