// Harri's Game Hub: serves the games and runs the online rooms Traprun uses.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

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

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

wss.on('connection', ws => {
  let roomName = null, id = null;
  ws.seen = Date.now();

  ws.on('message', raw => {
    ws.seen = Date.now();
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'ping') { if (ws.readyState === 1) ws.send('{"t":"pong"}'); return; }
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
      broadcast(roomName);
    } else if (m.t === 'leave') {
      if (roomName) drop(roomName, id, ws);
      roomName = null;
    }
  });

  ws.on('close', () => {
    if (chatters.delete(ws)) chatCount();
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

server.listen(PORT, () => console.log(`Harri's Game Hub on port ${PORT}`));
