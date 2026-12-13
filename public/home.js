// Harri's Game Hub bar: a "Hub" button back to the hub, and a side Chat everyone on the site shares.
// <script src="/home.js" data-pos="tl|tr|bl|br" data-push="top row selector to move over" data-hub="0 to hide the Hub button"></script>
(function () {
  var me = document.currentScript;
  var pos = (me && me.getAttribute('data-pos')) || 'tl';
  var push = me && me.getAttribute('data-push');
  var showHub = !(me && me.getAttribute('data-hub') === '0');
  var COLS = ['#ff5a36', '#3d8bff', '#2fa85a', '#b26bff', '#ff4f8b', '#e08a00', '#139a98', '#8a5a3b'];
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  function add() {
    if (document.getElementById('hubBar')) return;
    var st = document.createElement('style');
    var pad = showHub ? 206 : 112, padM = showHub ? 104 : 56;
    st.textContent =
      '#hubBar{position:fixed;z-index:2147483000;display:flex;gap:8px;font:700 15px/1 Nunito,system-ui,sans-serif}' +
      '#hubBar.tl{top:calc(env(safe-area-inset-top) + 8px);left:calc(env(safe-area-inset-left) + 8px)}' +
      '#hubBar.tr{top:calc(env(safe-area-inset-top) + 8px);right:calc(env(safe-area-inset-right) + 8px)}' +
      '#hubBar.bl{bottom:calc(env(safe-area-inset-bottom) + 12px);left:calc(env(safe-area-inset-left) + 12px)}' +
      '#hubBar.br{bottom:calc(env(safe-area-inset-bottom) + 12px);right:calc(env(safe-area-inset-right) + 12px)}' +
      '.hbB{position:relative;display:flex;align-items:center;gap:6px;height:40px;padding:0 12px 0 10px;border-radius:999px;background:#ffc935;color:#2a1020;' +
      'border:3px solid #2a1020;box-shadow:3px 3px 0 #2a1020;font:inherit;text-decoration:none;cursor:pointer;opacity:.94;-webkit-tap-highlight-color:transparent;user-select:none}' +
      '.hbB:hover{opacity:1;background:#ffdb6e}.hbB:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #2a1020}' +
      '.hbB:focus-visible,#hbPanel :focus-visible{outline:3px solid #3d8bff;outline-offset:2px}.hbB svg{width:20px;height:20px;flex:none}' +
      '#hbChat{background:#7fd3ff}#hbChat:hover{background:#a6e1ff}' +
      '#hbDot{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#ff3b5c;color:#fff;border:2px solid #2a1020;font-size:12px;font-style:normal;line-height:16px;text-align:center;display:none}' +
      '@media (max-width:520px){.hbB span{display:none}.hbB{width:40px;padding:0;justify-content:center}}' +
      (push ? push + '{padding-left:calc(env(safe-area-inset-left) + ' + pad + 'px)!important}@media (max-width:520px){' + push + '{padding-left:calc(env(safe-area-inset-left) + ' + padM + 'px)!important}}' : '') +
      '#hbPanel{position:fixed;z-index:2147483001;top:0;right:0;bottom:0;width:min(360px,100vw);display:flex;flex-direction:column;background:#fff8ec;color:#2a1020;' +
      'border-left:4px solid #2a1020;box-shadow:-8px 0 0 rgba(42,16,32,.25);transform:translateX(105%);visibility:hidden;transition:transform .22s ease,visibility 0s .22s;font:600 15px/1.4 Nunito,system-ui,sans-serif;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) 0;box-sizing:border-box}' +
      '#hbPanel.open{transform:none;visibility:visible;transition:transform .22s ease}' +
      '#hbHead{display:flex;align-items:center;gap:10px;padding:12px 12px 10px 16px;margin:0;max-width:none;background:#7fd3ff;border-bottom:3px solid #2a1020;flex:none}' +
      '#hbTitle{margin:0;font:400 24px/1 "Lilita One",Impact,sans-serif;flex:1;color:#2a1020;text-shadow:none}' +
      '#hbCount{font-size:13px;font-weight:800;opacity:.8}' +
      '#hbX{width:40px;height:40px;border-radius:50%;border:3px solid #2a1020;background:#fff;font:800 20px/1 system-ui;cursor:pointer;color:#2a1020;padding:0}' +
      '#hbList{flex:1;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}' +
      '.hbM{background:#fff;border:2px solid #2a1020;border-radius:14px;padding:6px 10px;max-width:92%;align-self:flex-start;overflow-wrap:anywhere}' +
      '.hbM.mine{align-self:flex-end;background:#fff1b8}.hbM b{display:block;font-size:13px}.hbM i{font-style:normal;font-size:11px;opacity:.6;margin-left:6px;font-weight:700;color:#2a1020}' +
      '.hbSys{align-self:center;font-size:13px;opacity:.7;text-align:center;margin:0}' +
      '#hbForm{display:flex;gap:8px;padding:10px 12px 12px;border-top:3px solid #2a1020;background:#fff;margin:0}' +
      '#hbForm input{flex:1;min-width:0;height:44px;border:3px solid #2a1020;border-radius:12px;padding:0 12px;font:600 16px Nunito,system-ui,sans-serif;color:#2a1020;background:#fff;box-sizing:border-box}' +
      '#hbForm button{height:44px;padding:0 16px;border-radius:12px;border:3px solid #2a1020;background:#ffc935;font:800 16px Nunito,system-ui,sans-serif;color:#2a1020;cursor:pointer}' +
      '#hbName{padding:8px 12px;background:#fff1b8;border-top:3px solid #2a1020;font-size:13px;display:flex;align-items:center;gap:8px;min-height:36px}' +
      '#hbName button{border:0;background:none;text-decoration:underline;font:800 13px Nunito,system-ui;color:#2a1020;cursor:pointer;padding:6px}' +
      '@media (max-width:520px){#hbPanel{width:100vw;border-left:0}}@media (prefers-reduced-motion:reduce){#hbPanel,#hbPanel.open{transition:none}}';
    document.head.appendChild(st);

    var bar = document.createElement('div');
    bar.id = 'hubBar'; bar.className = pos;
    bar.innerHTML =
      (showHub ? '<a class="hbB" id="hbHome" href="/" aria-label="Back to Harri\'s Game Hub"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 10v9.5h5v-5.5h3v5.5h5V10" fill="currentColor"/></svg><span>Hub</span></a>' : '') +
      '<button class="hbB" id="hbChat" type="button" aria-label="Open chat" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 17h-9l-5 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 5z" fill="currentColor"/></svg><span>Chat</span><em id="hbDot"></em></button>';
    var panel = document.createElement('aside');
    panel.id = 'hbPanel'; panel.setAttribute('aria-label', 'Chat'); panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML =
      '<div id="hbHead"><div id="hbTitle" role="heading" aria-level="2">Chat</div><span id="hbCount"></span><button id="hbX" type="button" aria-label="Close chat">×</button></div>' +
      '<div id="hbList" aria-live="polite"><p class="hbSys">Chat with everyone on Harri\'s Game Hub. Be kind!</p></div>' +
      '<div id="hbName"></div>' +
      '<form id="hbForm" autocomplete="off"><input id="hbIn" maxlength="240" placeholder="Type a message…" aria-label="Message"><button type="submit">Send</button></form>';
    // keep taps and key presses in the bar and chat away from the game underneath
    [bar, panel].forEach(function (el) {
      ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'wheel'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    });
    document.body.appendChild(bar); document.body.appendChild(panel);

    var $ = function (id) { return document.getElementById(id); };
    var list = $('hbList'), input = $('hbIn'), dot = $('hbDot'), nameBox = $('hbName');
    var name = store('hubChatName') || '', col = +(store('hubChatCol') || Math.floor(Math.random() * 8)) % 8, unread = 0, open = false, ws = null, ping = null, tries = 0;
    store('hubChatCol', String(col));
    var myMsgs = new Set();

    function showName() {
      nameBox.textContent = '';
      if (name) {
        var s = document.createElement('span'); s.textContent = 'You are '; var b = document.createElement('b'); b.textContent = name; b.style.color = COLS[col]; s.appendChild(b);
        var ch = document.createElement('button'); ch.type = 'button'; ch.textContent = 'Change name'; ch.onclick = askName;
        nameBox.appendChild(s); nameBox.appendChild(ch);
        input.placeholder = 'Type a message…';
      } else {
        nameBox.textContent = 'First, type your name below and press Send.';
        input.placeholder = 'Your name';
      }
    }
    function askName() { name = ''; showName(); input.value = ''; input.focus(); }
    function hhmm(ts) { var d = new Date(ts); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
    function addMsg(m) {
      var div = document.createElement('div'); div.className = 'hbM' + (m.n === name && myMsgs.has(m.m) ? ' mine' : '');
      var b = document.createElement('b'); b.textContent = m.n; b.style.color = COLS[(m.c | 0) % 8];
      var t = document.createElement('i'); t.textContent = hhmm(m.ts); b.appendChild(t);
      var p = document.createElement('div'); p.textContent = m.m;
      div.appendChild(b); div.appendChild(p);
      var atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      list.appendChild(div);
      while (list.children.length > 120) list.removeChild(list.children[1]);
      if (atBottom || div.classList.contains('mine')) list.scrollTop = list.scrollHeight;
    }
    function sys(t) { var p = document.createElement('p'); p.className = 'hbSys'; p.textContent = t; list.appendChild(p); list.scrollTop = list.scrollHeight; }
    function setUnread(n) { unread = n; dot.textContent = n > 9 ? '9+' : String(n); dot.style.display = n ? 'block' : 'none'; }

    function connect() {
      var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
      try { ws = new WebSocket(url); } catch (e) { return; }
      ws.onopen = function () { tries = 0; ws.send('{"t":"chat:join"}'); clearInterval(ping); ping = setInterval(function () { if (ws.readyState === 1) ws.send('{"t":"ping"}'); }, 10000); };
      ws.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.t === 'chat:history') {
          Array.prototype.slice.call(list.querySelectorAll('.hbM')).forEach(function (n) { n.remove(); });
          (m.msgs || []).forEach(addMsg);
        } else if (m.t === 'chat:msg') {
          addMsg(m.msg);
          if (!open && !(m.msg.n === name && myMsgs.has(m.msg.m))) setUnread(unread + 1);
        } else if (m.t === 'chat:count') {
          $('hbCount').textContent = m.c + ' here';
        }
      };
      ws.onclose = function () { clearInterval(ping); if (tries++ < 20) setTimeout(connect, Math.min(1000 * tries, 8000)); };
    }

    function toggle(v) {
      open = v === undefined ? !open : v;
      panel.classList.toggle('open', open); panel.setAttribute('aria-hidden', open ? 'false' : 'true');
      $('hbChat').setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { setUnread(0); list.scrollTop = list.scrollHeight; setTimeout(function () { input.focus(); }, 230); }
      else if (document.activeElement && panel.contains(document.activeElement)) document.activeElement.blur();
    }
    $('hbChat').addEventListener('click', function () { toggle(); });
    $('hbX').addEventListener('click', function () { toggle(false); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
    $('hbForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value.replace(/\s+/g, ' ').trim();
      if (!v) return;
      if (!name) { name = v.slice(0, 20); store('hubChatName', name); input.value = ''; showName(); return; }
      if (!ws || ws.readyState !== 1) { sys('Not connected yet, trying again…'); return; }
      myMsgs.add(v.slice(0, 240)); if (myMsgs.size > 50) myMsgs.delete(myMsgs.values().next().value);
      ws.send(JSON.stringify({ t: 'chat:say', n: name, m: v.slice(0, 240), c: col }));
      input.value = '';
    });
    showName(); connect();
  }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
