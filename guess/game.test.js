// Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const { createGuessGame, makeOptions } = require('./game.js');
const { characters } = require('./characters.js');

const wait = ms => new Promise(r => setTimeout(r, ms));
const fast = { doors: 2, stageMs: [80, 80, 80], readyMs: 10, revealMs: 30, earlyMs: 10, goneMs: 60 };
function player(game, key) {
  const ws = { readyState: 1, log: [], send(s) { this.log.push(JSON.parse(s)); } };
  return {
    ws, say: m => game.message(ws, { key, ...m }),
    get st() { return ws.log.filter(m => m.t === 'g:state').pop(); },
    get err() { return ws.log.filter(m => m.t === 'g:err').pop(); },
    guess(pick) { this.say({ t: 'g:guess', pick, num: this.st.num, stage: this.st.stage }); },
    me() { return this.st.players.find(p => p.n === this.st.you.n); }
  };
}
async function until(fn) { for (let i = 0; i < 200; i++) { if (fn()) return; await wait(3); } assert.fail('never happened: ' + fn); }
const answer = (g, p) => g.rooms.get(p.st.code).answer.name;
const wrong = (g, p) => p.st.options.find(o => o !== answer(g, p) && !p.st.you.wrong.includes(o));
function pair(cfg = {}) {
  const g = createGuessGame({ config: { ...fast, ...cfg } }), a = player(g, 'aaaaaaaaaaaa'), b = player(g, 'bbbbbbbbbbbb');
  a.say({ t: 'g:create', name: 'Harri' }); b.say({ t: 'g:join', code: a.st.code, name: 'Dad' });
  return { g, a, b };
}

test('every character has a different name and eight different answers', () => {
  assert.strictEqual(new Set(characters.map(c => c.name)).size, characters.length);
  for (const c of characters) { const o = makeOptions(c); assert.strictEqual(new Set(o).size, 8); assert.ok(o.includes(c.name)); assert.ok(!c.svg.includes('undefined') && !c.svg.includes('NaN')); }
});

test('first to guess gets more than second, and the answer stays secret until the reveal', async () => {
  const { g, a, b } = pair({ stageMs: [2000, 2000, 2000] });
  b.say({ t: 'g:start' }); assert.strictEqual(a.st.phase, 'lobby'); // only the host starts
  a.say({ t: 'g:start' }); await until(() => a.st.phase === 'guess');
  assert.strictEqual(a.st.answer, null);
  const ans = answer(g, a);
  b.guess(ans); a.guess(ans);
  assert.strictEqual(b.me().score, 150); assert.strictEqual(a.me().score, 120);
  a.guess(ans); assert.strictEqual(a.me().score, 120); // no scoring twice
  await until(() => a.st.phase === 'reveal'); assert.strictEqual(a.st.answer, ans);
});

test('a wrong guess sits you out until the next round, then it is worth less', async () => {
  const { g, a, b } = pair({ stageMs: [2000, 2000, 2000] });
  a.say({ t: 'g:start' }); await until(() => a.st.phase === 'guess');
  const ans = answer(g, a), late = { t: 'g:guess', pick: ans, num: 1, stage: 0 };
  a.guess(wrong(g, a)); a.guess(ans);
  assert.strictEqual(a.me().score, 0); assert.ok(a.st.you.out);
  b.guess(wrong(g, b)); await until(() => a.st.stage === 1); // nobody left, so the door moves early
  a.say(late); assert.strictEqual(a.me().score, 0); // a tap meant for the last round is ignored
  a.guess(ans); assert.strictEqual(a.me().score, 110);
});

test('a whole game runs by itself and can be played again from zero', async () => {
  const { a, b } = pair();
  a.say({ t: 'g:start' }); await until(() => a.st.phase === 'end'); assert.strictEqual(b.st.phase, 'end');
  a.say({ t: 'g:start' }); await until(() => b.st.phase === 'guess'); assert.strictEqual(b.st.num, 1);
});

test('dropping out and coming back keeps your score; leaving hands over the host', async () => {
  const { g, a, b } = pair({ stageMs: [2000, 2000, 2000], goneMs: 1000 });
  a.say({ t: 'g:start' }); await until(() => a.st.phase === 'guess');
  a.guess(answer(g, a)); g.close(a.ws);
  assert.ok(b.st.you.host);
  const a2 = player(g, 'aaaaaaaaaaaa'); a2.say({ t: 'g:join', code: b.st.code, name: 'Harri' });
  assert.strictEqual(a2.me().score, 150); assert.strictEqual(a2.st.players.length, 2);
  assert.ok(a2.ws.log.some(m => m.t === 'g:door'));
  a2.say({ t: 'g:leave' }); assert.strictEqual(b.st.players.length, 1);
});

test('empty rooms are cleared away, and bad messages do nothing', async () => {
  const { g, a, b } = pair(); const code = a.st.code;
  g.close(a.ws); g.close(b.ws); await wait(120); assert.strictEqual(g.rooms.size, 0);
  const c = player(g, 'cccccccccccc'); c.say({ t: 'g:join', code }); assert.strictEqual(c.err.why, 'noroom');
  c.say({ t: 'g:guess', pick: {} }); c.say({ t: 'g:start' }); g.message(c.ws, { t: 'g:create', key: 5 }); assert.strictEqual(g.rooms.size, 0);
  assert.strictEqual(g.message(c.ws, { t: 'chat:say' }), false);
});

test('playing alone has no first-place bonus and nobody can walk in', async () => {
  const g = createGuessGame({ config: { ...fast, stageMs: [2000, 2000, 2000] } }), a = player(g, 'aaaaaaaaaaaa'), b = player(g, 'bbbbbbbbbbbb');
  a.say({ t: 'g:create', solo: true, name: 'Harri' }); b.say({ t: 'g:join', code: a.st.code }); assert.strictEqual(b.err.why, 'noroom');
  await until(() => a.st.phase === 'guess'); a.guess(answer(g, a)); assert.strictEqual(a.me().score, 100);
});

test('a wrong guess costs 20 points, but never takes you below 0', async () => {
  const { g, a, b } = pair({ stageMs: [120, 120, 120] });
  a.say({ t: 'g:start' }); await until(() => a.st.phase === 'guess');
  a.guess(wrong(g, a)); assert.strictEqual(a.me().score, 0); // was 0, stays 0
  b.guess(answer(g, b)); assert.strictEqual(b.me().score, 150);
  await until(() => a.st.num === 2 && a.st.phase === 'guess');
  b.guess(wrong(g, b)); assert.strictEqual(b.me().score, 130);
});
