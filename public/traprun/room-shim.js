// Gives Traprun online rooms when it runs outside Claude, using this site's /ws server.
(function () {
  if (window.claude && typeof window.claude.use === 'function') return;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';

  function join(name) {
    return new Promise((resolve, reject) => {
      let ws, id = null, peers = [], mine = {}, done = false, left = false, tries = 0;
      const subs = new Set();
      const view = () => peers.map(p => ({ peer: p.peer, presence: p.presence || {}, sameTab: p.peer === id, kind: 'viewer', guest: false }));
      const tell = () => { const v = view(); subs.forEach(f => { try { f(v); } catch (e) {} }); };
      const sendRaw = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
      const rm = {
        peers: view,
        presence(patch) {
          if (left) return Promise.resolve();
          for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; }
          sendRaw({ t: 'presence', patch });
          return Promise.resolve();
        },
        onPeers(fn) { subs.add(fn); return () => subs.delete(fn); },
        leave() { left = true; sendRaw({ t: 'leave' }); try { ws.close(); } catch (e) {} return Promise.resolve(); }
      };
      function open() {
        ws = new WebSocket(url);
        ws.onmessage = e => {
          let m; try { m = JSON.parse(e.data); } catch (_) { return; }
          if (m.t === 'hello') {
            id = m.id; tries = 0;
            sendRaw({ t: 'join', room: name });
            if (Object.keys(mine).length) sendRaw({ t: 'presence', patch: mine });
          } else if (m.t === 'peers') {
            peers = Array.isArray(m.peers) ? m.peers : [];
            if (!done) { done = true; resolve(rm); }
            tell();
          }
        };
        ws.onclose = () => {
          if (!done) { done = true; return reject(new Error('Could not connect')); }
          if (left) return;
          peers = peers.filter(p => p.peer === id); tell();
          if (tries++ < 8) setTimeout(open, Math.min(500 * tries, 4000));
        };
      }
      open();
    });
  }

  const room = { join };
  window.claude = { use: n => Promise.resolve(n === 'room' ? room : null) };
})();
