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
  if (req.method === 'GET' && p === '/api/findroom') {
    // Which game has a room with this 4-letter code? (rooms are named page:/<game>:<xx>-<code>)
    let code = ''; try { code = new URL(req.url, 'http://x').searchParams.get('c') || ''; } catch {}
    code = code.toLowerCase().replace(/[^a-z]/g, '');
    if (code.length !== 4) return out(400, { err: 'bad code' });
    for (const [name, room] of rooms) {
      const m = /^page:\/([a-z0-9-]+):([a-z]{2}-[a-z]{4})$/.exec(name);
      if (m && m[2].slice(3) === code && room.size) return out(200, { game: m[1], join: m[2] });
    }
    return out(404, { err: 'not found' });
  }
  if (req.method === 'GET' && p === '/api/me') { const r = accounts.me(token); return out(r.out ? 401 : 200, r); }
  // One-time tickets so another site (Harri Battle Chess) can log you in with your hub account.
  if (req.method === 'POST' && p === '/api/ticket') {
    const r = accounts.me(token);
    if (r.out) return out(401, r);
    const t = require('crypto').randomBytes(24).toString('hex');
    tickets.set(t, { username: r.profile.username, name: r.profile.name, exp: Date.now() + 120000 });
    for (const [k, v] of tickets) if (v.exp < Date.now()) tickets.delete(k);
    return out(200, { ticket: t });
  }
  if (req.method === 'GET' && p === '/api/redeem') {
    let t = ''; try { t = new URL(req.url, 'http://x').searchParams.get('t') || ''; } catch {}
    const v = tickets.get(t); tickets.delete(t);
    if (!v || v.exp < Date.now()) return out(404, { err: 'expired' });
    return out(200, { username: v.username, name: v.name });
  }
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
function broadcastOne(name, id, patch) {
  const room = rooms.get(name), c = room && room.get(id);
  if (!c) return;
  const msg = JSON.stringify({ t: 'peer', peer: id, patch });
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
const WHERE_OK = /^(hub|traprun|voice-changer|zoomies|guess-character|block-quest|blockfall|sky-glider|wet-floor|hot-ball|plus-speed|plus-strength|plus-flight|egg-heist|rope-swinger)$/;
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
const tickets = new Map(); // one-time hub login tickets: ticket -> { username, name, exp }
const accounts = createAccounts({
  dir: process.env.DATA_DIR || path.join(__dirname, 'data'),
  clean,
  rude: t => { BAD.lastIndex = 0; return BAD.test(t.replace(/_/g, ' ')); },
  claimable: (code, secret) => !secrets.has(code) || secrets.get(code) === secret
});
for (const [code, secret] of accounts.codes()) secrets.set(code, secret); // profile codes stay theirs
function fclean(m) {
  return { name: clean(m.name, 20) || 'Someone', where: WHERE_OK.test(m.where) ? m.where : 'hub', room: /^[a-z0-9-]{3,16}$/.test(m.room || '') ? m.room : null };
}

// ---- Guess the Character: rooms and scores live in guess/game.js ----
const guessGame = createGuessGame({ clean });

// ---- parties: friends who move between games together, with voice chat ----
// The host leads: when the host opens a game, everyone else is sent there.
// If everyone in the party (host too) votes for the same game, the whole party goes there.
const parties = new Map();   // id -> { id, host, members: Map(code -> { name, seen }), invited: Set, votes: Map(code -> game), at: {where, room} }
const partyOf = new Map();   // code -> party id
const PARTY_MAX = 8;
// Parties are saved to a file so they survive the server restarting (every update restarts it).
const PARTY_FILE = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'parties.json');
let partySaved = '';
try {
  const now = Date.now();
  for (const p of JSON.parse(fs.readFileSync(PARTY_FILE, 'utf8')) || []) {
    const P = { id: p.id, host: p.host, members: new Map(p.members.map(([c, x]) => [c, { name: x.name, seen: now }])), invited: new Set(p.invited || []), votes: new Map(), at: p.at ? Object.assign({}, p.at, { t: now }) : null };
    if (!P.members.size) continue;
    parties.set(P.id, P); for (const c of P.members.keys()) partyOf.set(c, P.id);
  }
  if (parties.size) console.log('parties: restored', parties.size);
} catch (e) { if (e.code !== 'ENOENT') console.error('parties: could not read', e.message); }
setInterval(() => {
  const txt = JSON.stringify([...parties.values()].map(P => ({ id: P.id, host: P.host, members: [...P.members], invited: [...P.invited].slice(-20), at: P.at })));
  if (txt === partySaved) return;
  partySaved = txt;
  fs.mkdir(path.dirname(PARTY_FILE), { recursive: true }, () => fs.writeFile(PARTY_FILE + '.tmp', txt, e => { if (!e) fs.rename(PARTY_FILE + '.tmp', PARTY_FILE, () => {}); }));
}, 3000).unref();
function newPartyId() { let s = ''; while (s.length < 10) s += Math.random().toString(36).slice(2); return s.slice(0, 10); }
function partyState(P) {
  return {
    t: 'p:state', id: P.id, host: P.host,
    members: [...P.members.entries()].map(([code, m]) => {
      const u = users.get(code);
      return { code, name: (u && u.name) || m.name, on: !!u, where: u ? u.where : null, room: u ? u.room : null, vote: P.votes.get(code) || null };
    })
  };
}
function partyTell(P, obj, except) { const msg = obj || partyState(P); for (const code of P.members.keys()) if (code !== except) fsend(code, msg); }
function partyLeave(code) {
  const id = partyOf.get(code), P = id && parties.get(id);
  partyOf.delete(code);
  if (!P) return;
  P.members.delete(code); P.votes.delete(code);
  partyTell(P, { t: 'p:sig', from: code, data: { type: 'bye' } });
  if (!P.members.size) { parties.delete(id); return; }
  if (P.host === code) P.host = [...P.members.keys()][0];
  partyTell(P);
}
function partyGo(P, where, room, why, except) {
  P.votes.clear();
  partyTell(P, { t: 'p:go', where, room: room || null, why }, except);
  partyTell(P);
}
// the host moved: bring everyone along (not to the hub, so they aren't pulled back while the host picks)
function partyMoved(code) {
  const id = partyOf.get(code), P = id && parties.get(id), u = users.get(code);
  if (!P || !u) return;
  if (P.members.has(code)) P.members.get(code).name = u.name;
  if (P.host !== code) { partyTell(P); return; }
  const at = { where: u.where, room: u.room || null, t: Date.now() };
  const moved = !P.at || P.at.where !== at.where || P.at.room !== at.room;
  P.at = at;
  if (moved && at.where !== 'hub') partyGo(P, at.where, at.room, 'host', code); else partyTell(P);
}
function partyCheckVotes(P) {
  const all = [...P.members.keys()];
  if (all.length < 2) return;
  const first = P.votes.get(all[0]);
  if (!first || !all.every(c => P.votes.get(c) === first)) return;
  const host = users.get(P.host);
  if (host && host.where === first) { P.votes.clear(); return; }
  partyGo(P, first, null, 'vote');
}
function partyMsg(ws, m) {
  const me = ws.fcode, u = users.get(me);
  if (!me || !u || u.ws !== ws) return;
  const id = partyOf.get(me), P = id && parties.get(id);
  if (m.t === 'p:hello') {               // a page loaded: tell them about their party, if it still exists
    if (P && m.id === P.id) {
      P.members.get(me).seen = Date.now(); ws.send(JSON.stringify(partyState(P))); partyMoved(me);
      // a member whose page was still loading when the host moved: catch them up
      const a = P.at;
      const hostOn = users.get(P.host);
      if (P.host !== me && a && a.where !== 'hub' && hostOn && hostOn.where === a.where && (u.where !== a.where || (a.room && u.room !== a.room)))
        ws.send(JSON.stringify({ t: 'p:go', where: a.where, room: a.room, why: 'host' }));
    }
    else if (m.id) ws.send('{"t":"p:gone"}');
    return;
  }
  if (m.t === 'p:invite' && CODE_OK.test(m.to || '') && mutual(me, m.to)) {
    let Q = P;
    if (!Q) { Q = { id: newPartyId(), host: me, members: new Map([[me, { name: u.name, seen: Date.now() }]]), invited: new Set(), votes: new Map(), at: { where: u.where, room: u.room } }; parties.set(Q.id, Q); partyOf.set(me, Q.id); }
    if (Q.members.size >= PARTY_MAX || Q.members.has(m.to)) { partyTell(Q); return; }
    Q.invited.add(m.to);
    fsend(m.to, { t: 'p:invite', id: Q.id, from: { code: me, name: u.name } });
    partyTell(Q); return;
  }
  if (m.t === 'p:join') {
    const Q = parties.get(m.id);
    if (!Q || !Q.invited.has(me) || Q.members.size >= PARTY_MAX) { ws.send('{"t":"p:gone"}'); return; }
    if (P && P !== Q) partyLeave(me);
    Q.invited.delete(me); Q.members.set(me, { name: u.name, seen: Date.now() }); partyOf.set(me, Q.id);
    partyTell(Q);
    const h = users.get(Q.host);   // go straight to where the host is
    if (h && h.where !== 'hub' && Q.host !== me) ws.send(JSON.stringify({ t: 'p:go', where: h.where, room: h.room || null, why: 'join' }));
    return;
  }
  if (!P) return;
  if (m.t === 'p:leave') { partyLeave(me); ws.send('{"t":"p:gone"}'); return; }
  if (m.t === 'p:vote') {
    if (m.game === null) P.votes.delete(me);
    else if (WHERE_OK.test(m.game || '') && m.game !== 'hub') P.votes.set(me, m.game);
    partyTell(P); partyCheckVotes(P); return;
  }
  if (m.t === 'p:sig' && CODE_OK.test(m.to || '') && P.members.has(m.to) && m.data && typeof m.data === 'object') {
    fsend(m.to, { t: 'p:sig', from: me, data: m.data }); return;
  }
}
// members who have been away for 3 minutes leave the party
setInterval(() => {
  const now = Date.now();
  for (const P of [...parties.values()]) for (const [code, m] of [...P.members]) {
    if (users.has(code)) m.seen = now; else if (now - (m.seen || 0) > 180000) partyLeave(code);
  }
}, 30000);

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2 * 1024 * 1024 });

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
      tellWatchers(m.code); partyMoved(m.code); return;
    }
    if (m.t && m.t.startsWith('p:')) { partyMsg(ws, m); return; }
    if (m.t && m.t.startsWith('f:') && !(ws.fcode && users.get(ws.fcode) && users.get(ws.fcode).ws === ws)) return;
    if (m.t === 'f:update') {
      Object.assign(users.get(ws.fcode), fclean(m)); tellWatchers(ws.fcode); partyMoved(ws.fcode); return;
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
      broadcastOne(roomName, id, m.patch);
    } else if (m.t === 'leave') {
      if (roomName) drop(roomName, id, ws);
      roomName = null;
    }
  });

  ws.on('close', () => {
    guessGame.close(ws);
    if (chatters.delete(ws)) chatCount();
    if (ws.fcode && users.get(ws.fcode) && users.get(ws.fcode).ws === ws) {
      users.delete(ws.fcode); tellWatchers(ws.fcode);
      const P = parties.get(partyOf.get(ws.fcode)); if (P) { P.members.get(ws.fcode).seen = Date.now(); partyTell(P); }
    }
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
