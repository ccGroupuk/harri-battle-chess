// Guess the Character: the referee. Runs on the server so "who guessed first" is fair
// and the answer never reaches a player's phone before the door opens.
//
// One door = up to 3 rounds. Round 1: only a shadow behind the frosted glass. Round 2: the door
// slides up and shows the feet. Round 3: up again, to the tummy. Then it opens all the way.
// Early guesses are worth more, and being first is worth extra. A wrong guess sits you out
// until the next round, so wild guessing doesn't win.
const { characters } = require('./characters.js');

const CFG = {
  doors: 8,
  stageMs: [10000, 9000, 8000],   // how long each round lasts
  points: [100, 60, 30],          // for a right guess in round 1, 2, 3
  first: [50, 20, 10],            // extra for the 1st, 2nd, 3rd person to get it
  wrongCost: 20,                  // points lost for a wrong guess (never below 0)
  choices: 8,                     // answers to pick from
  alike: 4,                       // how many of them look like the right one
  readyMs: 3500,                  // "get ready" before each door
  revealMs: 6000,
  earlyMs: 900,                   // pause when nobody is left to guess
  maxPlayers: 10,
  maxRooms: 500,
  goneMs: 30000,                  // how long a dropped player keeps their place
};
const ABC = 'abcdefghjkmnpqrstuvwxyz';
const KEY_OK = /^[a-z0-9]{12,32}$/;

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// the right answer, some that look like it, and the rest at random
function makeOptions(answer, choices = 8, nAlike = 4) {
  const others = shuffle(characters.filter(c => c !== answer));
  const alike = others.filter(c => c.like === answer.like).slice(0, nAlike);
  const rest = others.filter(c => !alike.includes(c)).slice(0, choices - 1 - alike.length);
  return shuffle([answer, ...alike, ...rest]).map(c => c.name);
}

function createGuessGame({ clean = (t, n) => String(t || '').trim().slice(0, n), config = {} } = {}) {
  const cfg = { ...CFG, ...config };
  const rooms = new Map(); // code -> room

  const send = (p, o) => { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(o)); };
  const list = r => [...r.players.values()];
  const online = r => list(r).filter(p => p.ws);

  function newCode() {
    for (let i = 0; i < 200; i++) {
      let s = ''; while (s.length < 4) s += ABC[Math.floor(Math.random() * ABC.length)];
      if (!rooms.has(s)) return s;
    }
    return null;
  }

  function stateFor(r, me) {
    return {
      t: 'g:state', code: r.code, solo: r.solo, phase: r.phase, num: r.num, total: cfg.doors, stage: r.stage,
      left: r.endsAt ? Math.max(0, r.endsAt - Date.now()) : 0, length: r.length || 0,
      points: cfg.points[r.stage] || 0, first: r.solo || r.rightCount ? 0 : cfg.first[0],
      options: r.phase === 'guess' || r.phase === 'reveal' ? r.options : [],
      answer: r.phase === 'reveal' ? r.answer.name : null,
      you: { n: me.n, host: r.host === me.n, wrong: me.wrong, right: me.right, out: me.out },
      players: list(r).map(p => ({ n: p.n, name: p.name, score: p.score, on: !!p.ws, host: r.host === p.n, right: !!p.right, out: p.out, gain: p.gain, place: p.place }))
    };
  }
  const tell = r => { for (const p of r.players.values()) send(p, stateFor(r, p)); };
  const sendDoor = (r, p) => { if (r.answer && (r.phase === 'guess' || r.phase === 'reveal')) send(p, { t: 'g:door', num: r.num, svg: r.answer.svg }); };

  function wait(r, ms, fn) {
    clearTimeout(r.timer);
    r.length = ms; r.endsAt = Date.now() + ms;
    r.timer = setTimeout(() => { if (rooms.get(r.code) === r) fn(); }, ms);
  }

  function start(r) {
    for (const p of r.players.values()) if (!p.ws) r.players.delete(p.n); else { p.score = 0; p.gain = 0; }
    // play through everyone before anybody comes round again
    const fresh = shuffle(characters.filter(c => !r.seen.has(c.name)));
    if (fresh.length < cfg.doors) { const keep = new Set(fresh); r.seen = new Set(); fresh.push(...shuffle(characters.filter(c => !keep.has(c)))); }
    r.queue = fresh.slice(0, cfg.doors);
    r.num = 0;
    ready(r);
  }
  function ready(r) {
    r.num++; r.phase = 'ready'; r.stage = 0; r.rightCount = 0;
    for (const p of r.players.values()) { p.wrong = []; p.right = null; p.out = false; p.gain = 0; p.place = 0; }
    r.answer = r.queue[r.num - 1]; r.seen.add(r.answer.name); r.options = makeOptions(r.answer, cfg.choices, cfg.alike);
    wait(r, cfg.readyMs, () => { r.phase = 'guess'; for (const p of r.players.values()) sendDoor(r, p); stage(r, 0); });
    tell(r);
  }
  function stage(r, s) {
    r.stage = s; r.closing = false;
    for (const p of r.players.values()) p.out = false;
    wait(r, cfg.stageMs[s], () => next(r));
    tell(r);
  }
  function next(r) {
    const someoneLeft = list(r).some(p => p.ws && !p.right);
    if (r.stage < 2 && someoneLeft) stage(r, r.stage + 1); else reveal(r);
  }
  function reveal(r) {
    r.phase = 'reveal';
    wait(r, cfg.revealMs, () => { if (r.num >= cfg.doors) end(r); else ready(r); });
    tell(r);
  }
  function end(r) {
    clearTimeout(r.timer); r.endsAt = 0; r.length = 0; r.phase = 'end';
    tell(r);
  }
  // nobody left who can still guess this round? don't make them sit and wait
  function maybeHurry(r) {
    if (r.phase !== 'guess' || r.closing) return;
    const on = online(r);
    if (on.length && on.every(p => p.right || p.out)) { r.closing = true; wait(r, cfg.earlyMs, () => next(r)); }
  }

  function guess(r, p, m) {
    // num and stage must match, so a late tap can't count against the next round
    if (r.phase !== 'guess' || r.closing || p.right || p.out || m.num !== r.num || m.stage !== r.stage) return;
    const pick = m.pick;
    if (!r.options.includes(pick) || p.wrong.includes(pick)) return;
    if (pick === r.answer.name) {
      r.rightCount++;
      p.right = pick; p.place = r.rightCount;
      p.gain = cfg.points[r.stage] + (r.solo ? 0 : cfg.first[r.rightCount - 1] || 0);
      p.score += p.gain;
    } else { p.wrong.push(pick); p.out = true; p.score = Math.max(0, p.score - cfg.wrongCost); }
    maybeHurry(r);
    tell(r);
  }

  function seat(r, ws, m) {
    const p = { n: ++r.lastN, key: m.key, ws, name: clean(m.name, 14) || 'Player ' + r.lastN, score: 0, gain: 0, wrong: [], right: null, out: false, place: 0 };
    r.players.set(p.n, p);
    ws.guess = { code: r.code, n: p.n };
    return p;
  }

  function leave(ws, quit) {
    const g = ws.guess; if (!g) return;
    ws.guess = null;
    const r = rooms.get(g.code); if (!r) return;
    const p = r.players.get(g.n); if (!p || p.ws !== ws) return; // they already came back on a new connection
    p.ws = null;
    if (quit || r.phase === 'lobby') r.players.delete(p.n);
    else setTimeout(() => { if (!p.ws && r.players.delete(p.n) && rooms.get(r.code) === r) tell(r); }, cfg.goneMs).unref?.();
    const on = online(r);
    if (!on.length) {
      // keep the room a little while in case it was just the wifi
      clearTimeout(r.empty);
      r.empty = setTimeout(() => { if (!online(r).length) { clearTimeout(r.timer); rooms.delete(r.code); } }, quit ? 0 : cfg.goneMs);
      r.empty.unref?.();
      return;
    }
    if (r.host === p.n) r.host = on[0].n;
    maybeHurry(r);
    tell(r);
  }

  // returns true when the message was for this game
  function message(ws, m) {
    if (typeof m.t !== 'string' || !m.t.startsWith('g:')) return false;
    if (m.t === 'g:create' || m.t === 'g:join') {
      if (typeof m.key !== 'string' || !KEY_OK.test(m.key)) return true;
      if (m.t === 'g:create') {
        leave(ws, true);
        const code = rooms.size < cfg.maxRooms ? newCode() : null;
        if (!code) { ws.send('{"t":"g:err","why":"busy"}'); return true; }
        const r = { code, solo: !!m.solo, players: new Map(), lastN: 0, phase: 'lobby', stage: 0, num: 0, options: [], answer: null, seen: new Set(), rightCount: 0 };
        rooms.set(code, r);
        r.host = seat(r, ws, m).n;
        if (r.solo) start(r); else tell(r);
        return true;
      }
      const r = rooms.get(String(m.code || '').toLowerCase());
      const known = r && list(r).find(p => p.key === m.key);
      if (!r || (r.solo && !known)) { ws.send('{"t":"g:err","why":"noroom"}'); return true; }
      if (ws.guess && ws.guess.code !== r.code) leave(ws, true);
      if (known) {
        const old = known.ws; known.ws = ws; ws.guess = { code: r.code, n: known.n };
        if (old && old !== ws) { old.guess = null; try { old.send('{"t":"g:err","why":"elsewhere"}'); } catch {} }
      } else {
        if (r.players.size >= cfg.maxPlayers) { ws.send('{"t":"g:err","why":"full"}'); return true; }
        seat(r, ws, m);
      }
      clearTimeout(r.empty);
      if (!r.players.get(r.host)?.ws) r.host = ws.guess.n;
      sendDoor(r, r.players.get(ws.guess.n));
      tell(r);
      return true;
    }
    const r = ws.guess && rooms.get(ws.guess.code), p = r && r.players.get(ws.guess.n);
    if (!p) return true;
    if (m.t === 'g:guess') guess(r, p, m);
    else if (m.t === 'g:start' && r.host === p.n && (r.phase === 'lobby' || r.phase === 'end')) start(r);
    else if (m.t === 'g:leave') leave(ws, true);
    return true;
  }

  return { message, close: ws => leave(ws, false), rooms };
}

module.exports = { createGuessGame, makeOptions, CFG };
