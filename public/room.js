// Online rooms for games that were made for Claude's "room" feature, running on this site's /ws server.
// claude.use('room') gives a lobby room shared by everyone on the same page, and lobby.join(code) gives a private room.
(function () {
  if (window.claude && typeof window.claude.use === 'function') return;
  var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  var page = location.pathname.replace(/\/+$/, '') || '/';
  function newId() { var s = ''; while (s.length < 12) s += Math.random().toString(36).slice(2); return s.slice(0, 12); }

  function makeRoom(name) {
    var id = newId(), ws = null, peers = [], mine = {}, left = false, tries = 0, ping = null, ready = false;
    var subs = [], lostSubs = [], connSubs = [], resolveReady, rejectReady;
    var readyP = new Promise(function (res, rej) { resolveReady = res; rejectReady = rej; });
    function view() { return peers.map(function (p) { return { peer: p.peer, presence: p.presence || {}, sameTab: p.peer === id, kind: 'viewer', guest: false }; }); }
    function tell() { var v = view(); subs.forEach(function (f) { try { f(v); } catch (e) {} }); }
    function sendRaw(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
    var room = {
      peers: view,
      presence: function (patch) {
        if (left) return Promise.resolve();
        patch = patch || {};
        for (var k in patch) { if (patch[k] === null || patch[k] === undefined) delete mine[k]; else mine[k] = patch[k]; }
        sendRaw({ t: 'presence', patch: patch });
        return Promise.resolve();
      },
      onPeers: function (fn, lost) {
        subs.push(fn); if (lost) lostSubs.push(lost);
        if (ready) { try { fn(view()); } catch (e) {} }
        return function () { subs = subs.filter(function (f) { return f !== fn; }); lostSubs = lostSubs.filter(function (f) { return f !== lost; }); };
      },
      onConnection: function (fn) { connSubs.push(fn); return function () { connSubs = connSubs.filter(function (f) { return f !== fn; }); }; },
      leave: function () { left = true; clearInterval(ping); sendRaw({ t: 'leave' }); try { ws.close(); } catch (e) {} return Promise.resolve(); }
    };
    function open() {
      ws = new WebSocket(url);
      ws.onopen = function () {
        tries = 0;
        sendRaw({ t: 'join', room: name, id: id, presence: mine });
        clearInterval(ping); ping = setInterval(function () { sendRaw({ t: 'ping' }); }, 10000);
      };
      ws.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.t === 'peer') {
          var found = false;
          var merge = function (pr) { pr = pr || {}; if (m.patch) { for (var k in m.patch) { if (m.patch[k] === null) delete pr[k]; else pr[k] = m.patch[k]; } return pr; } return m.presence || {}; };
          peers.forEach(function (p) { if (p.peer === m.peer) { p.presence = merge(p.presence); found = true; } });
          if (!found) peers.push({ peer: m.peer, presence: merge({}) });
          if (ready) tell();
          return;
        }
        if (m.t !== 'peers') return;
        peers = Array.isArray(m.peers) ? m.peers : [];
        if (!ready) { ready = true; resolveReady(room); }
        connSubs.forEach(function (f) { try { f('open'); } catch (e) {} });
        tell();
      };
      ws.onclose = function () {
        clearInterval(ping);
        if (left) return;
        if (!ready && tries >= 3) { return rejectReady(new Error('Could not connect')); }
        if (tries >= 12) { lostSubs.forEach(function (f) { try { f(); } catch (e) {} }); return; }
        connSubs.forEach(function (f) { try { f('reconnecting'); } catch (e) {} });
        setTimeout(open, Math.min(400 * ++tries, 4000)); // come back with the same id, so we keep our place
      };
    }
    document.addEventListener('visibilitychange', function () { if (!left && document.visibilityState === 'visible' && ws && ws.readyState > 1) { tries = 0; open(); } });
    open();
    room.ready = readyP;
    return room;
  }

  var lobbyP = null;
  function getLobby() {
    if (lobbyP) return lobbyP;
    var lobby = makeRoom('page:' + page + ':lobby');
    lobby.join = function (code) {
      var r = makeRoom('page:' + page + ':' + String(code).slice(0, 40));
      var tell = function (c) { try { window.dispatchEvent(new CustomEvent('hubroom', { detail: c })); } catch (e) {} };
      var leave = r.leave; r.leave = function () { tell(null); return leave(); };
      return r.ready.then(function (x) { tell(String(code).toLowerCase()); return x; });
    };
    lobbyP = lobby.ready.then(function () { return lobby; }, function () { lobbyP = null; return null; });
    return lobbyP;
  }
  window.claude = { use: function (n) { return n === 'room' ? getLobby() : Promise.resolve(null); } };
})();
