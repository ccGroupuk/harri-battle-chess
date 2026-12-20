// Online rooms for the "+1 every second" simulators: see your friends' avatars, names and stats in your world.
// Each game calls SIMNET.init({...}) from inside its own script with the pieces this needs.
(function () {
  var NET = { rm: null, code: '', av: {}, pub: 0, o: null, auto: false, tagT: 0 };
  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rc() { var a = 'abcdefghjkmnpqrstuvwxyz', s = ''; for (var i = 0; i < 4; i++) s += a[Math.random() * a.length | 0]; return s; }
  function fmt(n) { n = +n || 0; var u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'], i = 0; while (Math.abs(n) >= 1000 && i < u.length - 1) { n /= 1000; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : Math.floor(n)) + u[i]; }
  function colOf(id) { var h = 0; String(id).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return 'hsl(' + (h % 360) + ',75%,55%)'; }
  function myName() { var v = ($('snName') && $('snName').value.trim()) || ''; if (!v && window.hubParty && window.hubParty.name) v = window.hubParty.name; if (!v) { try { var bq = JSON.parse(localStorage.getItem('blockquest-v1') || '{}'); if (bq.name && bq.name !== 'Player') v = bq.name; } catch (e) {} } return (v || 'Player').slice(0, 14); }
  function ppl() { return NET.rm ? NET.rm.peers().filter(function (q) { return q.presence && q.presence.n; }) : []; }

  function ui() {
    var css = document.createElement('style');
    css.textContent = '#snBox{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:50;font:800 14px Nunito,system-ui,sans-serif;color:#2a1020;display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:96vw}' +
      '#snBox button,#snBox input{min-height:40px;border-radius:999px;border:3px solid #2a1020;font:800 15px Nunito,system-ui,sans-serif;padding:4px 14px;background:#ffc935;color:#2a1020}' +
      '#snBox input{background:#fff4e0;width:96px;text-align:center}#snBox #snCode{width:84px;text-transform:uppercase;letter-spacing:2px}' +
      '#snBox .snIn{background:#fff4e0;border:3px solid #2a1020;border-radius:16px;padding:6px 12px;display:grid;gap:2px;box-shadow:4px 4px 0 #2a1020}' +
      '#snBox .snIn span{border-left:6px solid var(--c);padding-left:6px;font-weight:700}#snBox[hidden]{display:none}#snMsg{color:#fff;text-shadow:0 1px 2px #000}';
    document.head.appendChild(css);
    var d = document.createElement('div'); d.id = 'snBox';
    d.innerHTML = '<span id="snOut"><input id="snName" maxlength="14" placeholder="Your name" aria-label="Your name"> <button id="snMake">Play with friends</button> <input id="snCode" maxlength="4" placeholder="CODE" aria-label="Room code"> <button id="snJoin">Join</button> <span id="snMsg"></span></span>' +
      '<span id="snIn" hidden><span class="snIn" id="snList"></span> <button id="snLeave">Leave room</button></span>';
    document.body.appendChild(d);
    try { $('snName').value = localStorage.getItem('simnet.name') || ''; } catch (e) {}
    if (!$('snName').value) $('snName').value = myName() === 'Player' ? '' : myName();
    $('snMake').onclick = function () { join(rc()); };
    $('snJoin').onclick = function () { join($('snCode').value); };
    $('snCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') join($('snCode').value); e.stopPropagation(); });
    $('snName').addEventListener('keydown', function (e) { e.stopPropagation(); });
    $('snLeave').onclick = leave;
  }
  function view() {
    var inR = !!NET.rm; $('snOut').hidden = inR; $('snIn').hidden = !inR;
    if (!inR) return;
    var o = NET.o, rows = ppl().map(function (q) { return { n: q.sameTab ? 'You' : q.presence.n, v: q.sameTab ? o.stat() : q.presence.v, c: colOf(q.peer) }; });
    rows.sort(function (a, b) { return (b.v || 0) - (a.v || 0); });
    $('snList').innerHTML = '<b>Room ' + NET.code.toUpperCase() + (rows.length < 2 ? ' · tell a friend the code' : '') + '</b>' +
      rows.map(function (r) { return '<span style="--c:' + r.c + '">' + esc(r.n) + ' · ' + fmt(r.v) + ' ' + o.statName + '</span>'; }).join('');
  }
  function join(code) {
    if (NET.rm) return;
    code = String(code || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 4);
    if (code.length !== 4) { $('snMsg').textContent = 'Type the 4-letter code'; return; }
    try { localStorage.setItem('simnet.name', $('snName').value.trim()); } catch (e) {}
    $('snMsg').textContent = 'Connecting…';
    window.claude.use('room').then(function (lobby) { if (!lobby) throw 0; return lobby.join(NET.o.pre + code); }).then(function (r) {
      NET.rm = r; NET.code = code; $('snMsg').textContent = '';
      r.presence({ n: myName(), c: NET.o.col() });
      r.onPeers(view);
      NET.o.play(); view();
    }).catch(function () { $('snMsg').textContent = "Couldn't connect. Try again."; });
  }
  function leave() {
    if (!NET.rm) return; try { NET.rm.leave(); } catch (e) {}
    NET.rm = null; for (var k in NET.av) { if (NET.o.onAvGone) NET.o.onAvGone(NET.av[k]); NET.o.scene.remove(NET.av[k].g); } NET.av = {}; view();
  }
  function makeAv(name, col) {
    if (NET.o.makeAv) {
      var T0 = NET.o.THREE, g0 = NET.o.makeAv(col), cv0 = document.createElement('canvas'); cv0.width = 384; cv0.height = 96;
      var tex0 = new T0.CanvasTexture(cv0), sp0 = new T0.Sprite(new T0.SpriteMaterial({ map: tex0, transparent: true, depthTest: false }));
      var ts = NET.o.tagScale || 1; sp0.scale.set(4.2 * ts, 1.05 * ts, 1); sp0.position.y = NET.o.tagY || 4.1; sp0.renderOrder = 5; g0.add(sp0);
      return { g: g0, legs: null, arms: null, w: 0, cv: cv0, tex: tex0, label: '' };
    }
    var T = NET.o.THREE, g = new T.Group(), L = function (c) { return new T.MeshLambertMaterial({ color: c }); };
    var sk = L(0xf5cd30), sh = L(col), pa = L(0x2b2b55);
    function lim(w, h, d, m, x, y) { var q = new T.Group(); q.position.set(x, y, 0); var b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.y = -h / 2; q.add(b); g.add(q); return q; }
    var legs = [lim(.5, 1.1, .55, pa, -.27, 1.1), lim(.5, 1.1, .55, pa, .27, 1.1)], arms = [lim(.48, 1.1, .55, sk, -.8, 2.2), lim(.48, 1.1, .55, sk, .8, 2.2)];
    var t = new T.Mesh(new T.BoxGeometry(1.1, 1.1, .56), sh); t.position.y = 1.65; g.add(t);
    var hd = new T.Mesh(new T.BoxGeometry(.9, .8, .8), sk); hd.position.y = 2.6; g.add(hd);
    var eye = new T.MeshBasicMaterial({ color: 0x2a1020 });
    [-.18, .18].forEach(function (x) { var e = new T.Mesh(new T.BoxGeometry(.1, .18, .02), eye); e.position.set(x, 2.68, .41); g.add(e); });
    var cv = document.createElement('canvas'); cv.width = 384; cv.height = 96;
    var tex = new T.CanvasTexture(cv), sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(4.2, 1.05, 1); sp.position.y = 4.1; sp.renderOrder = 5; g.add(sp);
    return { g: g, legs: legs, arms: arms, w: 0, cv: cv, tex: tex, label: '' };
  }
  function label(a, name, v) {
    var txt = name + '|' + fmt(v); if (txt === a.label) return; a.label = txt;
    var x = a.cv.getContext('2d'); x.clearRect(0, 0, 384, 96); x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = '#2a1020';
    x.font = '40px "Lilita One", Impact, sans-serif'; x.strokeText(name, 192, 42); x.fillStyle = '#fff'; x.fillText(name, 192, 42);
    x.font = '30px "Lilita One", Impact, sans-serif'; var s = fmt(v) + ' ' + NET.o.statName; x.strokeText(s, 192, 84); x.fillStyle = '#ffc935'; x.fillText(s, 192, 84);
    a.tex.needsUpdate = true;
  }
  var last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!NET.rm) return;
    var o = NET.o, me = o.av();
    if (now - NET.pub > 110) {
      NET.pub = now;
      NET.rm.presence({ s: [+me.position.x.toFixed(2), +me.position.y.toFixed(2), +me.position.z.toFixed(2), +me.rotation.y.toFixed(2)], v: Math.floor(o.stat()), c: o.col(), x: o.extra ? o.extra() : null });
    }
    if (now - NET.tagT > 1000) { NET.tagT = now; view(); }
    var live = {};
    ppl().forEach(function (q) {
      if (q.sameTab) return; var pr = q.presence, s = pr.s; if (!s) return; live[q.peer] = 1;
      var a = NET.av[q.peer];
      if (!a) { a = NET.av[q.peer] = makeAv(pr.n, pr.c || 0x3d8bff); o.scene.add(a.g); a.x = s[0]; a.y = s[1]; a.z = s[2]; a.r = s[3]; }
      var k = Math.min(1, dt * 12), mv = Math.hypot(s[0] - a.x, s[2] - a.z);
      a.x += (s[0] - a.x) * k; a.y += (s[1] - a.y) * k; a.z += (s[2] - a.z) * k;
      var dr = s[3] - a.r; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); a.r += dr * k; a.w += mv * 1.6;
      var sw = Math.sin(a.w) * Math.min(1, mv * 4) * .9;
      if (a.arms) { a.arms[0].rotation.x = sw; a.arms[1].rotation.x = -sw; a.legs[0].rotation.x = -sw; a.legs[1].rotation.x = sw; }
      a.g.position.set(a.x, a.y, a.z); a.g.rotation.y = a.r; label(a, pr.n || 'Friend', pr.v); if (o.onAv) o.onAv(a, pr.x, dt);
    });
    for (var id in NET.av) if (!live[id]) { if (o.onAvGone) o.onAvGone(NET.av[id]); o.scene.remove(NET.av[id].g); delete NET.av[id]; }
  }
  window.SIMNET = {
    init: function (o) {
      NET.o = o; ui(); view(); requestAnimationFrame(tick);
      var qj = (new URLSearchParams(location.search).get('join') || '').toLowerCase();
      if (qj.indexOf(o.pre) === 0 && /^[a-z]{4}$/.test(qj.slice(o.pre.length))) setTimeout(function () { join(qj.slice(o.pre.length)); }, 300);
      addEventListener('hubparty', function (e) {
        var P = e.detail; if (!P || P.size < 2) return;
        if (!$('snName').value && P.name) $('snName').value = P.name;
        if (P.isHost && !NET.auto && !NET.rm && !qj) { NET.auto = true; join(rc()); }
      });
    }
  };
})();
