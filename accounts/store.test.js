const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createAccounts } = require('./store.js');

const clean = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
function fresh(opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-acc-'));
  return { dir, acc: createAccounts(Object.assign({ dir, clean }, opts)) };
}
const GUEST = { code: 'ABCDEF', secret: 'x'.repeat(20), friends: [{ code: 'QWERTY', name: 'Ben', ok: true }] };

test('make a profile keeps the guest friend code and friends', () => {
  const { acc } = fresh();
  const r = acc.signup(Object.assign({ username: 'Harri_9', password: 'secret1', name: 'Harri', keep: true }, GUEST));
  assert.ifError(r.err);
  assert.equal(r.profile.username, 'harri_9');
  assert.equal(r.profile.code, 'ABCDEF');
  assert.deepEqual(r.profile.friends, [{ code: 'QWERTY', name: 'Ben', ok: true }]);
  assert.equal(acc.me(r.token).profile.name, 'Harri');
});

test('usernames are unique and passwords checked', () => {
  const { acc } = fresh();
  acc.signup({ username: 'sam', password: 'pass123', name: 'Sam' });
  assert.match(acc.signup({ username: 'SAM', password: 'pass123', name: 'Sam' }).err, /taken/);
  assert.match(acc.signup({ username: 'jo', password: 'pass123', name: 'Jo' }).err, /3 to 16/);
  assert.match(acc.signup({ username: 'joe', password: '123', name: 'Jo' }).err, /6/);
  assert.match(acc.login({ username: 'sam', password: 'wrong!!' }).err, /match/);
  assert.ok(acc.login({ username: 'Sam', password: 'pass123' }).token);
});

test('a code someone else owns is not taken over', () => {
  const { acc } = fresh({ claimable: (c, s) => c !== 'ABCDEF' });
  const r = acc.signup(Object.assign({ username: 'mia', password: 'pass123', name: 'Mia' }, GUEST));
  assert.notEqual(r.profile.code, 'ABCDEF');
  assert.notEqual(r.profile.secret, GUEST.secret);
});

test('too many wrong passwords locks the username for a while', () => {
  let t = 1e12;
  const { acc } = fresh({ now: () => t });
  acc.signup({ username: 'leo', password: 'pass123', name: 'Leo' });
  for (let i = 0; i < 8; i++) acc.login({ username: 'leo', password: 'nope123' });
  assert.ok(acc.login({ username: 'leo', password: 'pass123' }).locked);
  t += 11 * 60 * 1000;
  assert.ok(acc.login({ username: 'leo', password: 'pass123' }).token);
});

test('logging out and expiry end the session', () => {
  let t = 1e12;
  const { acc } = fresh({ now: () => t });
  const keep = acc.signup({ username: 'ava', password: 'pass123', name: 'Ava', keep: true }).token;
  const short = acc.login({ username: 'ava', password: 'pass123', keep: false }).token;
  t += 2 * 864e5;
  assert.ok(acc.me(short).out);
  assert.ok(acc.me(keep).profile);
  acc.logout(keep);
  assert.ok(acc.me(keep).out);
});

test('profiles survive a restart', () => {
  const { dir, acc } = fresh();
  const r = acc.signup({ username: 'zac', password: 'pass123', name: 'Zac', keep: true });
  acc.update(r.token, { friends: [{ code: 'PLMKJH', name: 'Eli', ok: false }] });
  acc.flush();
  const again = createAccounts({ dir, clean });
  assert.equal(again.me(r.token).profile.friends[0].code, 'PLMKJH');
  assert.ok(again.login({ username: 'zac', password: 'pass123' }).token);
});

test('logging in brings this device\'s guest friends along', () => {
  const { acc } = fresh();
  acc.signup({ username: 'kai', password: 'pass123', name: 'Kai' });
  const r = acc.login({ username: 'kai', password: 'pass123', friends: GUEST.friends });
  assert.equal(r.profile.friends.length, 1);
});
