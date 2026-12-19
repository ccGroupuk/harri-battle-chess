// Gives Traprun online rooms when it runs outside Claude, using this site's /ws server.
(function () {
  if (window.claude && typeof window.claude.use === 'function') return;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  const newId = () => { let s = ''; while (s.length < 12) s += Math.random().toString(36).slice(2); return s.slice(0, 12); };

  function join(name) {
    return new Promise((resolve, reject) => {
      const id = newId();
      const tellRoom = r => { try { window.dispatchEvent(new CustomEvent('hubroom', { detail: r })); } catch (e) {} };
      tellRoom(String(name).replace(/^pp-/, ''));
      let ws, peers = [], mine = {}, done = false, left = false, tries = 0, ping = null;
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
        leave() { left = true; tellRoom(null); clearInterval(ping); sendRaw({ t: 'leave' }); try { ws.close(); } catch (e) {} return Promise.resolve(); }
      };
      function open() {
        ws = new WebSocket(url);
        ws.onopen = () => {
          tries = 0;
          sendRaw({ t: 'join', room: name, id, presence: mine });
          clearInterval(ping); ping = setInterval(() => sendRaw({ t: 'ping' }), 10000);
        };
        ws.onmessage = e => {
          let m; try { m = JSON.parse(e.data); } catch (_) { return; }
          if (m.t === 'peers') {
            peers = Array.isArray(m.peers) ? m.peers : [];
            if (!done) { done = true; resolve(rm); }
            tell();
          } else if (m.t === 'peer') {
            const merge = pr => { pr = pr || {}; if (m.patch) { for (const k in m.patch) { if (m.patch[k] === null) delete pr[k]; else pr[k] = m.patch[k]; } return pr; } return m.presence || {}; };
            const p = peers.find(x => x.peer === m.peer);
            if (p) p.presence = merge(p.presence); else peers.push({ peer: m.peer, presence: merge({}) });
            tell();
          }
        };
        ws.onclose = () => {
          clearInterval(ping);
          if (left) return;
          if (!done && tries >= 3) { done = true; return reject(new Error('Could not connect')); }
          // keep our place: reconnect with the same id
          setTimeout(open, Math.min(400 * ++tries, 3000));
        };
      }
      // reconnect straight away when a phone comes back from sleep
      document.addEventListener('visibilitychange', () => { if (!left && document.visibilityState === 'visible' && ws && ws.readyState > 1) open(); });
      open();
    });
  }

  const room = { join };
  window.claude = { use: n => Promise.resolve(n === 'room' ? room : null) };
})();
