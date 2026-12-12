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
  // /traprun -> /traprun/ so relative files load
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
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600' });
    res.end(buf);
  });
}

// ---- rooms: each client joins one named room and shares a presence object ----
const rooms = new Map(); // name -> Map(id -> {ws, presence})
let nextId = 1;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

function broadcast(name) {
  const room = rooms.get(name);
  if (!room) return;
  const peers = [...room.entries()].map(([id, c]) => ({ peer: id, presence: c.presence }));
  const msg = JSON.stringify({ t: 'peers', peers });
  for (const c of room.values()) if (c.ws.readyState === 1) c.ws.send(msg);
}

wss.on('connection', ws => {
  const id = 'p' + (nextId++);
  let roomName = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.send(JSON.stringify({ t: 'hello', id }));

  const leave = () => {
    if (!roomName) return;
    const room = rooms.get(roomName);
    if (room) { room.delete(id); if (!room.size) rooms.delete(roomName); else broadcast(roomName); }
    roomName = null;
  };

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && typeof m.room === 'string' && m.room.length <= 64) {
      leave();
      roomName = m.room;
      if (!rooms.has(roomName)) rooms.set(roomName, new Map());
      rooms.get(roomName).set(id, { ws, presence: {} });
      broadcast(roomName);
    } else if (m.t === 'presence' && roomName && m.patch && typeof m.patch === 'object') {
      const c = rooms.get(roomName)?.get(id);
      if (!c) return;
      for (const [k, v] of Object.entries(m.patch)) { if (v === null) delete c.presence[k]; else c.presence[k] = v; }
      broadcast(roomName);
    } else if (m.t === 'leave') leave();
  });
  ws.on('close', leave);
});

// drop dead connections so players who close their phone leave the room
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 15000);

server.listen(PORT, () => console.log(`Harri's Game Hub on port ${PORT}`));
