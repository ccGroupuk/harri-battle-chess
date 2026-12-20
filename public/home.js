// Harri's Game Hub bar: "Hub" (back to the hub), a side Chat everyone shares, and Friends (add, see where they are, join, invite).
// <script src="/home.js" data-pos="tl|tr|bl|br" data-push="top row selector to move over" data-hub="0 to hide the Hub button"></script>
(function () {
  var me = document.currentScript;
  var pos = (me && me.getAttribute('data-pos')) || 'tl';
  var push = me && me.getAttribute('data-push');
  var showHub = !(me && me.getAttribute('data-hub') === '0');
  var base = ((me && me.getAttribute('data-base')) || '').replace(/\/$/, '');
  var mini = !!(me && me.getAttribute('data-mini') === '1'); // just the Hub button (for games on other sites)
  var showFriends = !(me && me.getAttribute('data-friends') === '0') && !base; // friend lists belong to the hub site
  var COLS = ['#ff5a36', '#3d8bff', '#2fa85a', '#b26bff', '#ff4f8b', '#e08a00', '#139a98', '#8a5a3b'];
  var GAMES = { hub: 'the hub', 'block-quest': 'Block Quest', 'guess-character': 'Guess the Character', traprun: 'Traprun', 'voice-changer': 'Voice Changer', zoomies: 'Zoomies', blockfall: 'Blockfall 3D', 'sky-glider': 'Sky Glider', 'wet-floor': 'Wet Floor', 'hot-ball': 'Hot Ball', 'plus-speed': '+1 Speed', 'plus-strength': '+1 Strength', 'plus-flight': '+1 Flight', 'egg-heist': 'Muscle Egg Heist', 'rope-swinger': 'Rope Swinger' };
  var ROOMS = { traprun: 1, 'guess-character': 1, 'wet-floor': 1, 'hot-ball': 1, zoomies: 1, 'voice-changer': 1, 'sky-glider': 1, blockfall: 1, 'block-quest': 1, 'plus-speed': 1, 'plus-strength': 1, 'plus-flight': 1, 'egg-heist': 1, 'rope-swinger': 1 }; // games with a 4-letter room friends can join
  var ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function rnd(n, set) { var s = '', a = new Uint32Array(n); try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.random() * 1e9; } for (var j = 0; j < n; j++) s += set[a[j] % set.length]; return s; }
  var WHERE = (location.pathname.split('/')[1] || 'hub'); if (!GAMES[WHERE]) WHERE = 'hub';

  function add() {
    if (document.getElementById('hubBar')) return;
    var st = document.createElement('style');
    var pad = mini ? 92 : (showHub ? 176 : 92) + (showFriends ? 86 : 0), padM = mini ? 56 : (showHub ? 104 : 56) + (showFriends ? 48 : 0);
    st.textContent =
      '#hubBar{position:fixed;z-index:2147483000;display:flex;gap:8px;font:700 15px/1 Nunito,system-ui,sans-serif}' +
      '#hubBar.tl{top:calc(env(safe-area-inset-top) + 8px);left:calc(env(safe-area-inset-left) + 8px)}' +
      '#hubBar.tr{top:calc(env(safe-area-inset-top) + 8px);right:calc(env(safe-area-inset-right) + 8px)}' +
      '#hubBar.bl{bottom:calc(env(safe-area-inset-bottom) + 12px);left:calc(env(safe-area-inset-left) + 12px)}' +
      '#hubBar.br{bottom:calc(env(safe-area-inset-bottom) + 12px);right:calc(env(safe-area-inset-right) + 12px)}' +
      '#hubBar .hbB{position:relative;margin:0;min-height:0;min-width:0;line-height:1;letter-spacing:0;text-transform:none;display:flex;align-items:center;gap:6px;height:40px;padding:0 12px 0 10px;border-radius:999px;background:#ffc935;color:#2a1020;' +
      'border:3px solid #2a1020;box-shadow:3px 3px 0 #2a1020;font:inherit;text-decoration:none;cursor:pointer;opacity:.94;-webkit-tap-highlight-color:transparent;user-select:none;box-sizing:border-box}' +
      '#hubBar .hbB:hover{opacity:1;filter:brightness(1.06)}#hubBar .hbB:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #2a1020}' +
      '.hbB:focus-visible,.hbP :focus-visible,#hbToasts :focus-visible{outline:3px solid #3d8bff;outline-offset:2px}#hubBar .hbB svg{width:20px;height:20px;flex:none}' +
      '#hubBar #hbChat{background:#7fd3ff}#hubBar #hbFr{background:#8ee39b;width:40px;padding:0;justify-content:center}' +
      '.hbDot{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#ff3b5c;color:#fff;border:2px solid #2a1020;font-size:12px;font-style:normal;line-height:16px;text-align:center;display:none;box-sizing:border-box}' +
      '@media (max-width:520px){#hubBar .hbB span{display:none}#hubBar .hbB{width:40px;padding:0;justify-content:center}}' +
      (push ? push + '{padding-left:calc(env(safe-area-inset-left) + ' + pad + 'px)!important}@media (max-width:520px){' + push + '{padding-left:calc(env(safe-area-inset-left) + ' + padM + 'px)!important}}' : '') +
      (push ? push.split(',').map(function (x) { return 'html.hbMicOn ' + x.trim(); }).join(',') + '{padding-left:calc(env(safe-area-inset-left) + ' + (pad + 48) + 'px)!important}@media (max-width:520px){' + push.split(',').map(function (x) { return 'html.hbMicOn ' + x.trim(); }).join(',') + '{padding-left:calc(env(safe-area-inset-left) + ' + (padM + 48) + 'px)!important}}' : '') +
      '.hbP{position:fixed;z-index:2147483001;top:0;right:0;bottom:0;width:min(360px,100vw);display:flex;flex-direction:column;background:#fff8ec;color:#2a1020;' +
      'border-left:4px solid #2a1020;box-shadow:-8px 0 0 rgba(42,16,32,.25);transform:translateX(105%);visibility:hidden;transition:transform .22s ease,visibility 0s .22s;font:600 15px/1.4 Nunito,system-ui,sans-serif;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) 0;box-sizing:border-box;text-align:left}' +
      '.hbP.open{transform:none;visibility:visible;transition:transform .22s ease}' +
      '.hbHead{display:flex;align-items:center;gap:10px;padding:12px 12px 10px 16px;margin:0;max-width:none;background:#7fd3ff;border-bottom:3px solid #2a1020;flex:none}' +
      '#hbFP .hbHead{background:#8ee39b}' +
      '.hbTitle{margin:0;font:400 24px/1 "Lilita One",Impact,sans-serif;flex:1;color:#2a1020;text-shadow:none}' +
      '#hbCount{font-size:13px;font-weight:800;opacity:.8}' +
      '.hbX{width:40px;height:40px;border-radius:50%;border:3px solid #2a1020;background:#fff;font:800 20px/1 system-ui;cursor:pointer;color:#2a1020;padding:0}' +
      '#hbList,#hbFBody{flex:1;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}' +
      '.hbM{background:#fff;border:2px solid #2a1020;border-radius:14px;padding:6px 10px;max-width:92%;align-self:flex-start;overflow-wrap:anywhere}' +
      '.hbM.mine{align-self:flex-end;background:#fff1b8}.hbM b{display:block;font-size:13px}.hbM i{font-style:normal;font-size:11px;opacity:.6;margin-left:6px;font-weight:700;color:#2a1020}' +
      '.hbSys{align-self:center;font-size:13px;opacity:.75;text-align:center;margin:0}' +
      '#hbForm,.hbRow{display:flex;gap:8px;margin:0}#hbForm{padding:10px 12px 12px;border-top:3px solid #2a1020;background:#fff}' +
      '.hbP input{margin:0;flex:1;min-width:0;height:44px;border:3px solid #2a1020;border-radius:12px;padding:0 12px;font:600 16px Nunito,system-ui,sans-serif;color:#2a1020;background:#fff;box-sizing:border-box}' +
      '.hbP .hbBtn,#hbToasts .hbBtn{margin:0;min-height:0;line-height:1;text-transform:none;letter-spacing:0;box-shadow:none;height:44px;padding:0 14px;border-radius:12px;border:3px solid #2a1020;background:#ffc935;font:800 15px Nunito,system-ui,sans-serif;color:#2a1020;cursor:pointer;white-space:nowrap}' +
      '.hbP .hbBtn.sm,#hbToasts .hbBtn.sm{height:36px;padding:0 10px;font-size:14px;border-radius:10px}.hbP .hbBtn.g,#hbToasts .hbBtn.g{background:#8ee39b}.hbP .hbBtn.b{background:#7fd3ff}.hbP .hbBtn.w,#hbToasts .hbBtn.w{background:#fff}' +
      '#hbName{padding:8px 12px;background:#fff1b8;border-top:3px solid #2a1020;font-size:13px;display:flex;align-items:center;gap:8px;min-height:36px}' +
      '.hbLink{border:0;background:none;text-decoration:underline;font:800 13px Nunito,system-ui;color:#2a1020;cursor:pointer;padding:6px}' +
      '.hbSec{font:800 13px Nunito,system-ui;margin:6px 0 0;opacity:.8}' +
      '.hbCode{display:flex;align-items:center;gap:10px;background:#fff;border:3px solid #2a1020;border-radius:14px;padding:10px 12px}' +
      '.hbCode b{font:400 28px/1 "Lilita One",Impact,sans-serif;letter-spacing:3px;flex:1}' +
      '.hbF{display:flex;align-items:center;gap:10px;background:#fff;border:2px solid #2a1020;border-radius:14px;padding:8px 10px}' +
      '.hbF .on{width:12px;height:12px;border-radius:50%;background:#c9c1b8;border:2px solid #2a1020;flex:none}.hbF .on.y{background:#3ccf6e}' +
      '.hbF .who{flex:1;min-width:0}.hbF .who b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hbF .who small{font-size:12px;opacity:.75;display:block}' +
      '.hbF .rm{border:0;background:none;font:800 18px system-ui;color:#2a1020;opacity:.5;cursor:pointer;width:32px;height:36px}' +
      '.hbNote{font-size:13px;margin:0;padding:6px 2px}' +
      '#hbAcct,#hbFList{display:flex;flex-direction:column;gap:8px}#hbAcct{padding-bottom:6px;border-bottom:2px dashed rgba(42,16,32,.3)}' +
      '.hbAc{background:#fff;border:3px solid #2a1020;border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}' +
      '.hbAc .hbRow{flex-wrap:wrap}.hbAc label{font:800 13px Nunito,system-ui;display:flex;flex-direction:column;gap:4px}' +
      '.hbAc label.tick{flex-direction:row;align-items:center;gap:8px;font-size:14px;cursor:pointer}.hbAc label.tick input{flex:none;width:22px;height:22px;margin:0;accent-color:#2fa85a}' +
      '.hbAc .err{color:#c0182f;font:800 13px Nunito,system-ui;margin:0}.hbAc button[type=submit]{flex:1}' +
      '#hbMic{background:#ffb3c7;width:40px;padding:0;justify-content:center}#hbMic.off{background:#ddd}#hbMic.off svg{opacity:.55}' +
      '.hbParty{background:#eaf9ec;border:3px solid #2a1020;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px}' +
      '.hbParty select{flex:1;min-width:0;height:40px;border:3px solid #2a1020;border-radius:10px;font:700 15px Nunito,system-ui;color:#2a1020;background:#fff;padding:0 8px}' +
      '#hbToasts{position:fixed;z-index:2147483002;left:50%;top:calc(env(safe-area-inset-top) + 60px);transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;width:min(380px,calc(100vw - 20px));pointer-events:none}' +
      '.hbT{pointer-events:auto;background:#fff8ec;color:#2a1020;border:3px solid #2a1020;border-radius:16px;box-shadow:4px 4px 0 #2a1020;padding:12px 14px;font:700 15px/1.35 Nunito,system-ui,sans-serif}' +
      '.hbT .hbRow{margin-top:10px;justify-content:flex-end}' +
      '@media (max-width:520px){.hbP{width:100vw;border-left:0}}@media (prefers-reduced-motion:reduce){.hbP,.hbP.open{transition:none}}';
    document.head.appendChild(st);

    var bar = document.createElement('div');
    bar.id = 'hubBar'; bar.className = pos;
    var lift = +((me && me.getAttribute('data-lift')) || 0); if (lift && pos.charAt(0) === 'b') bar.style.bottom = 'calc(env(safe-area-inset-bottom) + ' + (12 + lift) + 'px)';
    bar.innerHTML =
      (showHub ? '<a class="hbB" id="hbHome" href="' + base + '/" aria-label="Back to Harri\'s Game Hub"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 10v9.5h5v-5.5h3v5.5h5V10" fill="currentColor"/></svg><span>Hub</span></a>' : '') +
      '<button class="hbB" id="hbChat" type="button" aria-label="Open chat" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 17h-9l-5 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 5z" fill="currentColor"/></svg><span>Chat</span><em class="hbDot" id="hbDot"></em></button>' +
      (showFriends ? '' : '<!--') + '<button class="hbB" id="hbFr" type="button" aria-label="Friends" title="Friends" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.6" fill="currentColor"/><path d="M2.5 20c0-3.6 2.9-6.2 6.5-6.2s6.5 2.6 6.5 6.2z" fill="currentColor"/><circle cx="17" cy="9" r="2.8" fill="currentColor"/><path d="M15.8 14c3.4-.4 6.2 1.9 6.2 5.3h-4.6" fill="currentColor"/></svg><em class="hbDot" id="hbFDot"></em></button>' + (showFriends ? '' : '-->');

    if (mini) {
      bar.innerHTML = '<a class="hbB" id="hbHome" href="' + base + '/" aria-label="Back to Harri\'s Game Hub"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 10v9.5h5v-5.5h3v5.5h5V10" fill="currentColor"/></svg><span>Hub</span></a>';
      ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach(function (ev) { bar.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
      document.body.appendChild(bar); return;
    }
    var chat = document.createElement('aside');
    chat.id = 'hbPanel'; chat.className = 'hbP'; chat.setAttribute('aria-label', 'Chat'); chat.setAttribute('aria-hidden', 'true');
    chat.innerHTML =
      '<div class="hbHead"><div class="hbTitle" role="heading" aria-level="2">Chat</div><span id="hbCount"></span><button class="hbX" id="hbX" type="button" aria-label="Close chat">×</button></div>' +
      '<div id="hbList" aria-live="polite"><p class="hbSys">Chat with everyone on Harri\'s Game Hub. Be kind!</p></div>' +
      '<div id="hbName"></div>' +
      '<form id="hbForm" autocomplete="off"><input id="hbIn" maxlength="240" placeholder="Type a message…" aria-label="Message"><button class="hbBtn" type="submit">Send</button></form>';

    var fp = document.createElement('aside');
    fp.id = 'hbFP'; fp.className = 'hbP'; fp.setAttribute('aria-label', 'Friends'); fp.setAttribute('aria-hidden', 'true');
    fp.innerHTML =
      '<div class="hbHead"><div class="hbTitle" role="heading" aria-level="2">Friends</div><button class="hbX" id="hbFX" type="button" aria-label="Close friends">×</button></div>' +
      '<div id="hbFBody"><div id="hbAcct"></div><div id="hbFList"></div></div>';

    var toasts = document.createElement('div'); toasts.id = 'hbToasts'; toasts.setAttribute('aria-live', 'assertive');

    [bar, chat, fp, toasts].forEach(function (el) {
      ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'wheel'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    });
    document.body.appendChild(bar); document.body.appendChild(chat); document.body.appendChild(fp); document.body.appendChild(toasts);

    var $ = function (id) { return document.getElementById(id); };
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function btn(text, cls, fn) { var b = el('button', 'hbBtn ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; }

    // ---------- shared state ----------
    var name = store('hubChatName') || '', col = +(store('hubChatCol') || Math.floor(Math.random() * 8)) % 8;
    store('hubChatCol', String(col));
    var myCode = store('hubFriendCode'), secret = store('hubFriendSecret');
    if (!myCode || !/^[A-HJ-NP-Z2-9]{6}$/.test(myCode)) { myCode = rnd(6, ABC); store('hubFriendCode', myCode); }
    if (!secret || secret.length < 16) { secret = rnd(32, ABC.toLowerCase() + ABC); store('hubFriendSecret', secret); }
    var friends = []; try { friends = JSON.parse(store('hubFriends') || '[]').filter(function (f) { return f && /^[A-HJ-NP-Z2-9]{6}$/.test(f.code); }); } catch (e) { friends = []; }
    var requests = [];           // {code,name}
    var status = {};             // code -> {on,name,where,room}
    var myRoom = null, ws = null, ping = null, tries = 0, unread = 0, open = null, codeTaken = false;
    function saveFriends() { store('hubFriends', JSON.stringify(friends)); if (typeof sync === 'function') sync(); }
    function findF(code) { for (var i = 0; i < friends.length; i++) if (friends[i].code === code) return friends[i]; return null; }
    function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

    // ---------- profile (optional; guests can play without one) ----------
    var token = null; try { token = localStorage.getItem('hubToken') || sessionStorage.getItem('hubToken'); } catch (e) {}
    var account = null, acctView = null, syncT = null;
    function call(path, body) {
      var o = { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' } };
      if (token) o.headers.Authorization = 'Bearer ' + token;
      if (body) o.body = JSON.stringify(body);
      return fetch(path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
    }
    function keepToken(t, keep) {
      token = t;
      try { localStorage.removeItem('hubToken'); sessionStorage.removeItem('hubToken'); if (t) (keep ? localStorage : sessionStorage).setItem('hubToken', t); } catch (e) {}
    }
    function sync() {
      if (!account || !token) return;
      clearTimeout(syncT);
      syncT = setTimeout(function () { call('/api/save', { name: name, col: col, friends: friends }).then(function (r) { if (r.status === 401) loggedOut(); }, function () {}); }, 400);
    }
    function useProfile(p) {
      var newCode = p.code !== myCode;
      account = p.username; name = p.name || name; col = (p.col | 0) % 8; myCode = p.code; secret = p.secret;
      friends = (p.friends || []).slice(); status = {};
      store('hubChatName', name); store('hubChatCol', String(col)); store('hubFriendCode', myCode); store('hubFriendSecret', secret); store('hubFriends', JSON.stringify(friends));
      codeTaken = false; showName(); renderA(); renderF(); shareProfile();
      if (newCode) reconnect(); else hello();
    }
    function loggedOut() { // back to a fresh guest, so the next person on this device doesn't get your friends
      keepToken(null); account = null; acctView = null; name = ''; friends = []; status = {}; requests = [];
      myCode = rnd(6, ABC); secret = rnd(32, ABC.toLowerCase() + ABC);
      store('hubChatName', ''); store('hubFriendCode', myCode); store('hubFriendSecret', secret); store('hubFriends', '[]');
      codeTaken = false; showName(); setFDot(); renderA(); renderF(); reconnect(); shareProfile();
    }
    function hello() { if (!showFriends) return; setTimeout(function () { if (partyId) send({ t: 'p:hello', id: partyId }); }, 0); send({ t: 'f:hello', code: myCode, secret: secret, name: name || 'Someone', where: WHERE, room: myRoom, watch: friends.map(function (f) { return f.code; }) }); }
    function update() { if (!showFriends) return; send({ t: 'f:update', name: name || 'Someone', where: WHERE, room: myRoom }); }
    function watch() { if (!showFriends) return; send({ t: 'f:watch', watch: friends.map(function (f) { return f.code; }) }); }
    function setName(n) { name = n.slice(0, 20); store('hubChatName', name); showName(); if (account) shareProfile(); update(); renderF(); renderA(); sync(); }
    window.addEventListener('hubroom', function (e) { myRoom = e.detail || null; update(); renderF(); });

    // ---------- panels ----------
    function setOpen(which) {
      open = open === which ? null : which;
      [['chat', chat, 'hbChat'], ['friends', fp, 'hbFr']].forEach(function (x) {
        var on = open === x[0]; x[1].classList.toggle('open', on); x[1].setAttribute('aria-hidden', on ? 'false' : 'true'); if ($(x[2])) $(x[2]).setAttribute('aria-expanded', on ? 'true' : 'false');
        if (!on && document.activeElement && x[1].contains(document.activeElement)) document.activeElement.blur();
      });
      if (open === 'chat') { setUnread(0); list.scrollTop = list.scrollHeight; setTimeout(function () { input.focus(); }, 230); }
      if (open === 'friends') renderF();
    }
    $('hbChat').addEventListener('click', function () { setOpen('chat'); });
    if (showFriends) $('hbFr').addEventListener('click', function () { setOpen('friends'); });
    $('hbX').addEventListener('click', function () { setOpen(null); open = null; setOpen(null); });
    $('hbFX').addEventListener('click', function () { open = 'friends'; setOpen('friends'); });
    [chat, fp].forEach(function (p) { p.addEventListener('keydown', function (e) { if (e.key === 'Escape') { open = null; setOpen(null); } }); });

    // ---------- chat ----------
    var list = $('hbList'), input = $('hbIn'), dot = $('hbDot'), nameBox = $('hbName'), myMsgs = new Set();
    // Logged in to the hub = logged in to every game: put your profile name into each game's name box.
    var NAME_BOXES = '#nameIn,#nName,#snName,#nm,#nick,#uname,#nmIn';
    function fillNames(root) {
      if (!account || !name) return;
      var list = (root || document).querySelectorAll ? (root || document).querySelectorAll(NAME_BOXES) : [];
      Array.prototype.forEach.call(list, function (i) {
        if (i.closest && i.closest('#hbPanel,#hbFP,#hbToasts')) return;
        var n = name.slice(0, +i.getAttribute('maxlength') || 20);
        if (i.value === n) return;
        i.value = n; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    function shareProfile() {
      window.hubProfile = account ? { username: account, name: name, col: col, code: myCode } : null;
      try { window.dispatchEvent(new CustomEvent('hubprofile', { detail: window.hubProfile })); } catch (e) {}
      fillNames();
    }
    if (!base && window.MutationObserver) new MutationObserver(function (ms) {
      if (!account) return;
      ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) fillNames(n.parentNode || n); }); });
    }).observe(document.documentElement, { childList: true, subtree: true });
    // Chess lives on its own site: hand it a one-time ticket so it logs you in too.
    if (!base) document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="harri-battle-chess-production.up.railway.app"]');
      if (!a || !account || !token || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      var href = a.href.replace(/\/+$/, ''), tab = a.target === '_blank' ? window.open('', '_blank') : null;
      call('/api/ticket', {}).then(function (r) {
        var url = r.ticket ? href + '/hub-login?t=' + r.ticket : a.href;
        if (tab) tab.location = url; else location.href = url;
      }, function () { if (tab) tab.location = a.href; else location.href = a.href; });
    }, true);
    function showName() {
      nameBox.textContent = '';
      if (name) {
        var s = el('span', '', 'You are '); var b = el('b', '', name); b.style.color = COLS[col]; s.appendChild(b);
        var ch = el('button', 'hbLink', 'Change name'); ch.type = 'button'; ch.onclick = function () { name = ''; showName(); input.value = ''; input.focus(); };
        nameBox.appendChild(s); nameBox.appendChild(ch); input.placeholder = 'Type a message…';
      } else { nameBox.textContent = 'First, type your name below and press Send.'; input.placeholder = 'Your name'; }
    }
    function hhmm(ts) { var d = new Date(ts); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
    function addMsg(m) {
      var div = el('div', 'hbM' + (m.n === name && myMsgs.has(m.m) ? ' mine' : ''));
      var b = el('b', '', m.n); b.style.color = COLS[(m.c | 0) % 8]; b.appendChild(el('i', '', hhmm(m.ts)));
      div.appendChild(b); div.appendChild(el('div', '', m.m));
      var atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      list.appendChild(div);
      while (list.children.length > 120) list.removeChild(list.children[1]);
      if (atBottom || div.classList.contains('mine')) list.scrollTop = list.scrollHeight;
    }
    function sys(t) { list.appendChild(el('p', 'hbSys', t)); list.scrollTop = list.scrollHeight; }
    function setUnread(n) { unread = n; dot.textContent = n > 9 ? '9+' : String(n); dot.style.display = n ? 'block' : 'none'; }
    $('hbForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value.replace(/\s+/g, ' ').trim(); if (!v) return;
      if (!name) { setName(v); input.value = ''; return; }
      if (!ws || ws.readyState !== 1) { sys('Not connected yet, trying again…'); return; }
      myMsgs.add(v.slice(0, 240)); if (myMsgs.size > 50) myMsgs.delete(myMsgs.values().next().value);
      send({ t: 'chat:say', n: name, m: v.slice(0, 240), c: col }); input.value = '';
    });

    // ---------- friends ----------
    var fbody = $('hbFList'), abody = $('hbAcct'), fdot = $('hbFDot');
    function field(label, nm, type, auto, val) {
      var l = el('label', '', label); var i = el('input'); i.name = nm; i.type = type; i.autocomplete = auto; i.required = true;
      i.autocapitalize = 'none'; i.spellcheck = false; if (val) i.value = val; if (type === 'password') i.minLength = 6; i.maxLength = nm === 'username' ? 16 : (nm === 'name' ? 20 : 100);
      l.appendChild(i); return l;
    }
    function renderA() {
      if (!abody) return;
      abody.textContent = '';
      var box = el('div', 'hbAc');
      if (account) {
        var who = el('div', ''); who.appendChild(document.createTextNode('Logged in as ')); var b = el('b', '', name); b.style.color = COLS[col]; who.appendChild(b);
        box.appendChild(who); box.appendChild(el('p', 'hbNote', 'Your username is ' + account + '. Your friends are saved, so you can log in on any phone or computer.'));
        var r = el('div', 'hbRow'); r.appendChild(btn('Log out', 'sm w', function () { call('/api/logout', {}).catch(function () {}); loggedOut(); }));
        box.appendChild(r); abody.appendChild(box); return;
      }
      if (!acctView) {
        box.appendChild(el('div', '', "You're playing as a guest."));
        box.appendChild(el('p', 'hbNote', 'Make a profile to keep your name and friends on any phone or computer.'));
        var r2 = el('div', 'hbRow');
        r2.appendChild(btn('Make a profile', 'sm g', function () { acctView = 'signup'; renderA(); }));
        r2.appendChild(btn('Log in', 'sm b', function () { acctView = 'login'; renderA(); }));
        box.appendChild(r2); abody.appendChild(box); return;
      }
      var up = acctView === 'signup';
      var f = el('form', 'hbAc'); f.method = 'post'; f.action = '#';
      f.appendChild(el('div', 'hbTitle', up ? 'Make a profile' : 'Log in'));
      if (up) f.appendChild(el('p', 'hbNote', "No email needed. Don't use your full real name. Your username is just for logging in; friends only see your name."));
      f.appendChild(field('Username', 'username', 'text', 'username'));
      if (up) f.appendChild(field('Name your friends see', 'name', 'text', 'nickname', name));
      f.appendChild(field('Password', 'password', 'password', up ? 'new-password' : 'current-password'));
      var tick = el('label', 'tick'); var cb = el('input'); cb.type = 'checkbox'; cb.name = 'keep'; cb.checked = true; tick.appendChild(cb); tick.appendChild(document.createTextNode('Keep me logged in'));
      f.appendChild(tick);
      var err = el('p', 'err', ''); f.appendChild(err);
      var row = el('div', 'hbRow'); var go = el('button', 'hbBtn g', up ? 'Make my profile' : 'Log in'); go.type = 'submit'; row.appendChild(go);
      row.appendChild(btn('Back', 'w', function () { acctView = null; renderA(); })); f.appendChild(row);
      f.appendChild(btn(up ? 'I already have a profile' : 'Make a new profile instead', 'sm w', function () { acctView = up ? 'login' : 'signup'; renderA(); }));
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = { username: f.elements.username.value.trim(), password: f.elements.password.value, keep: cb.checked };
        if (up) { v.name = f.elements.name.value.trim(); v.code = myCode; v.secret = secret; v.col = col; v.friends = friends; } else v.friends = friends;
        go.disabled = true; err.textContent = '';
        call(up ? '/api/signup' : '/api/login', v).then(function (r) {
          go.disabled = false;
          if (!r.token) { err.textContent = r.err || 'Something went wrong. Try again.'; return; }
          // let the phone or browser offer to remember the password
          try { if (window.PasswordCredential) navigator.credentials.store(new PasswordCredential({ id: v.username.toLowerCase(), password: v.password, name: r.profile.name })).catch(function () {}); } catch (_) {}
          keepToken(r.token, v.keep); acctView = null; useProfile(r.profile);
        }, function () { go.disabled = false; err.textContent = "Couldn't reach the hub. Check the internet and try again."; });
      });
      abody.appendChild(f);
      setTimeout(function () { try { f.elements.username.focus(); } catch (_) {} }, 50);
    }
    function placeText(s) {
      if (!s || !s.on) return 'Offline';
      if (ROOMS[s.where] && s.room) return 'In ' + GAMES[s.where] + ' room ' + s.room.toUpperCase();
      return s.where === 'hub' ? 'On the hub' : 'Playing ' + (GAMES[s.where] || 'a game');
    }
    function setFDot() { if (!fdot) return; var n = requests.length; fdot.textContent = String(n); fdot.style.display = n ? 'block' : 'none'; }
    function joinUrl(s) { if (ROOMS[s.where] && s.room) return '/' + s.where + '/?join=' + s.room; return s.where === 'hub' ? '/' : '/' + s.where + '/'; }
    function addFriend(code, nm, ok) {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return 'Friend codes are 6 letters and numbers.';
      if (code === myCode) return "That's your own code!";
      var f = findF(code);
      if (f) { if (ok && !f.ok) { f.ok = true; saveFriends(); } return f.ok ? 'Already your friend.' : 'Request already sent.'; }
      friends.push({ code: code, name: nm || '', ok: !!ok }); saveFriends(); watch();
      return '';
    }
    function renderF() {
      if (!fbody) return;
      fbody.textContent = '';
      if (!name) {
        fbody.appendChild(el('p', 'hbNote', 'Pick a name so your friends know who you are.'));
        var nf = el('form', 'hbRow'); var ni = el('input'); ni.placeholder = 'Your name'; ni.maxLength = 20; ni.setAttribute('aria-label', 'Your name');
        nf.appendChild(ni); var nb = el('button', 'hbBtn', 'Save'); nb.type = 'submit'; nf.appendChild(nb);
        nf.addEventListener('submit', function (e) { e.preventDefault(); var v = ni.value.trim(); if (v) setName(v); });
        fbody.appendChild(nf); return;
      }
      renderParty();
      fbody.appendChild(el('p', 'hbSec', 'Your friend code'));
      var cb = el('div', 'hbCode'); cb.appendChild(el('b', '', myCode));
      cb.appendChild(btn('Copy', 'sm w', function (e) {
        var b = e.currentTarget;
        try { navigator.clipboard.writeText(myCode).then(function () { b.textContent = 'Copied!'; }, function () { b.textContent = 'Copy it by hand'; }); } catch (_) { b.textContent = 'Copy it by hand'; }
      }));
      fbody.appendChild(cb);
      fbody.appendChild(el('p', 'hbNote', 'Give this code to a friend so they can add you. You are ' + name + '.'));
      if (codeTaken) fbody.appendChild(el('p', 'hbNote', 'Your friends list is open on another tab or device, so updates go there.'));

      fbody.appendChild(el('p', 'hbSec', 'Add a friend'));
      var af = el('form', 'hbRow'); var ai = el('input'); ai.placeholder = 'Their code'; ai.maxLength = 6; ai.setAttribute('aria-label', "Friend's code"); ai.style.textTransform = 'uppercase'; ai.style.letterSpacing = '2px';
      af.appendChild(ai); var ab = el('button', 'hbBtn g', 'Add'); ab.type = 'submit'; af.appendChild(ab);
      var amsg = el('p', 'hbNote', '');
      af.addEventListener('submit', function (e) {
        e.preventDefault(); var code = ai.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        var err = addFriend(code, '', false);
        if (err) { amsg.textContent = err; return; }
        send({ t: 'f:req', to: code }); ai.value = ''; renderF();
        var m = fbody.querySelector('.hbAddMsg'); if (m) m.textContent = 'Friend request sent! They need to accept it.';
      });
      fbody.appendChild(af); amsg.className = 'hbNote hbAddMsg'; fbody.appendChild(amsg);

      if (requests.length) {
        fbody.appendChild(el('p', 'hbSec', 'Friend requests'));
        requests.forEach(function (r) {
          var row = el('div', 'hbF'); var w = el('div', 'who'); w.appendChild(el('b', '', r.name)); w.appendChild(el('small', '', 'wants to be your friend')); row.appendChild(w);
          row.appendChild(btn('Accept', 'sm g', function () { acceptReq(r); }));
          row.appendChild(btn('No', 'sm w', function () { requests = requests.filter(function (x) { return x.code !== r.code; }); setFDot(); renderF(); }));
          fbody.appendChild(row);
        });
      }

      fbody.appendChild(el('p', 'hbSec', 'Your friends'));
      if (!friends.length) fbody.appendChild(el('p', 'hbNote', 'No friends added yet.'));
      friends.slice().sort(function (a, b) { return ((status[b.code] || {}).on ? 1 : 0) - ((status[a.code] || {}).on ? 1 : 0); }).forEach(function (f) {
        var s = status[f.code] || {}; if (s.on && s.name && s.name !== f.name) { f.name = s.name; saveFriends(); }
        var row = el('div', 'hbF'); var d = el('span', 'on' + (s.on ? ' y' : '')); row.appendChild(d);
        var w = el('div', 'who'); w.appendChild(el('b', '', f.name || f.code));
        w.appendChild(el('small', '', f.ok ? placeText(s) : 'Waiting for them to accept')); row.appendChild(w);
        if (f.ok && s.on) {
          var here = s.where === WHERE && (!ROOMS[s.where] || !s.room || s.room === myRoom);
          if (!here) row.appendChild(btn('Join', 'sm g', function () { location.href = joinUrl(s); }));
          row.appendChild(btn('Invite', 'sm b', function (e) { invite(f, e.currentTarget); }));
          if (!inParty(f.code)) row.appendChild(btn('Party', 'sm', function (e) { send({ t: 'p:invite', to: f.code }); e.currentTarget.textContent = 'Invited!'; e.currentTarget.disabled = true; }));
        }
        var rm = el('button', 'rm', '×'); rm.type = 'button'; rm.setAttribute('aria-label', 'Remove ' + (f.name || f.code));
        rm.addEventListener('click', function () { if (rm.dataset.sure) { friends = friends.filter(function (x) { return x.code !== f.code; }); saveFriends(); watch(); renderF(); } else { rm.dataset.sure = '1'; rm.textContent = 'Sure?'; rm.style.width = 'auto'; rm.style.fontSize = '13px'; } });
        row.appendChild(rm);
        fbody.appendChild(row);
      });
    }
    function acceptReq(r) {
      requests = requests.filter(function (x) { return x.code !== r.code; });
      addFriend(r.code, r.name, true); var f = findF(r.code); if (f) { f.ok = true; f.name = r.name; saveFriends(); }
      send({ t: 'f:accept', to: r.code }); watch(); setFDot(); renderF();
    }
    function invite(f, b) {
      if (ROOMS[WHERE] && !myRoom) { b.textContent = 'Make a room first'; return; }
      send({ t: 'f:invite', to: f.code }); b.textContent = 'Invited!'; b.disabled = true;
    }
    function toast(text, buttons, ms) {
      var t = el('div', 'hbT'); t.appendChild(el('div', '', text));
      var row = el('div', 'hbRow');
      buttons.forEach(function (x) { row.appendChild(btn(x[0], 'sm ' + (x[1] || ''), function () { t.remove(); if (x[2]) x[2](); })); });
      t.appendChild(row); toasts.appendChild(t);
      while (toasts.children.length > 3) toasts.removeChild(toasts.firstChild);
      if (ms) setTimeout(function () { t.remove(); }, ms);
    }

    // ---------- party: go to games together, with voice chat ----------
    var party = null, partyId = store('hubParty') || '', going = false;
    var voiceOn = store('hubVoice') === '1', muted = store('hubMute') === '1', mic = null, pcs = {}, iceWait = {}, audios = {}, needTap = false;
    function inParty(code) { return !!(party && party.members.some(function (x) { return x.code === code; })); }
    function tellGame() {
      var info = party ? { id: party.id, isHost: party.host === myCode, size: party.members.length, name: name } : null;
      window.hubParty = info;
      try { window.dispatchEvent(new CustomEvent('hubparty', { detail: info })); } catch (e) {}
    }
    function setParty(p) {
      var was = party; party = p; partyId = p ? p.id : ''; store('hubParty', partyId); setTimeout(tellGame, 0);
      if (!p) { stopVoice(true); if (was) toast('You left the party.', [['OK', 'w']], 4000); }
      else {
        if (!was) { sayHi(); if (voiceOn) startVoice(true); }
        Object.keys(pcs).forEach(function (c) { if (!inParty(c)) closePc(c); });
        syncPeers();
      }
      setMicBtn(); renderF();
    }
    function hostName() { var h = party && party.members.filter(function (x) { return x.code === party.host; })[0]; return h ? h.name : 'the host'; }
    function partyGo(m) {
      var s = { where: m.where, room: m.room };
      if (going || (m.where === WHERE && (!ROOMS[m.where] || !m.room || m.room === myRoom))) return;
      // already on this game: give it a moment, it may be joining that room right now
      if (m.where === WHERE && !m.wait) { m.wait = 1; setTimeout(function () { partyGo(m); }, 4000); return; }
      going = true;
      var why = m.why === 'vote' ? 'The party voted for ' + GAMES[m.where] + '!' : 'Following ' + hostName() + ' to ' + GAMES[m.where] + '…';
      toast(why, [], 0);
      setTimeout(function () { location.href = joinUrl(s); }, 1500);
    }
    function renderParty() {
      var box = el('div', 'hbParty');
      if (!party) {
        box.appendChild(el('b', '', 'Party'));
        box.appendChild(el('p', 'hbNote', 'Tap Party next to an online friend to invite them. In a party you go to games together and can talk to each other.'));
        fbody.appendChild(box); return;
      }
      var amHost = party.host === myCode;
      box.appendChild(el('b', '', amHost ? 'Your party (you are the host)' : hostName() + '\'s party'));
      party.members.forEach(function (x) {
        var row = el('div', 'hbF'); row.appendChild(el('span', 'on' + (x.on ? ' y' : '')));
        var w = el('div', 'who'); w.appendChild(el('b', '', (x.code === myCode ? 'You' : x.name) + (x.code === party.host ? ' ★ host' : '')));
        w.appendChild(el('small', '', (x.on ? placeText({ on: true, where: x.where, room: x.room }) : 'Away') + (x.vote ? ' · votes ' + GAMES[x.vote] : ''))); row.appendChild(w);
        box.appendChild(row);
      });
      var vr = el('div', 'hbRow');
      if (!voiceOn) vr.appendChild(btn('Join voice', 'sm g', function () { startVoice(false); }));
      else { vr.appendChild(btn(muted ? 'Unmute' : 'Mute', 'sm b', toggleMute)); vr.appendChild(btn('Leave voice', 'sm w', function () { stopVoice(false); })); }
      if (needTap) vr.appendChild(btn('Tap to hear', 'sm', playAll));
      box.appendChild(vr);
      {
        var mine = (party.members.filter(function (x) { return x.code === myCode; })[0] || {}).vote;
        var vf = el('form', 'hbRow'); var sel = el('select'); sel.setAttribute('aria-label', 'Vote for a game');
        Object.keys(GAMES).forEach(function (g) { if (g === 'hub') return; var o = el('option', '', GAMES[g]); o.value = g; if (g === mine) o.selected = true; sel.appendChild(o); });
        vf.appendChild(sel); var vb = el('button', 'hbBtn sm', mine ? 'Change vote' : 'Vote'); vb.type = 'submit'; vf.appendChild(vb);
        vf.addEventListener('submit', function (e) { e.preventDefault(); send({ t: 'p:vote', game: sel.value }); });
        box.appendChild(vf);
        if (mine) box.appendChild(btn('Cancel my vote', 'sm w', function () { send({ t: 'p:vote', game: null }); }));
      }
      box.appendChild(el('p', 'hbNote', 'Everyone goes where the host goes. If everyone (the host too) votes for the same game, the whole party goes there.'));
      box.appendChild(btn('Leave party', 'sm w', function () { send({ t: 'p:leave' }); }));
      fbody.appendChild(box);
    }

    // voice: a direct audio link to each other party member
    function setMicBtn() {
      var b = $('hbMic');
      document.documentElement.classList.toggle('hbMicOn', !!(party && voiceOn));
      if (!party || !voiceOn) { if (b) b.remove(); return; }
      if (!b) {
        b = document.createElement('button'); b.id = 'hbMic'; b.type = 'button'; b.className = 'hbB';
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
        b.addEventListener('click', function () { if (needTap) playAll(); toggleMute(); });
        bar.appendChild(b);
      }
      b.classList.toggle('off', muted);
      b.setAttribute('aria-label', muted ? 'Unmute your microphone' : 'Mute your microphone');
      b.title = muted ? 'Muted: tap to talk' : 'Party voice is on: tap to mute';
    }
    function toggleMute() {
      muted = !muted; store('hubMute', muted ? '1' : '0');
      if (mic) mic.getAudioTracks().forEach(function (t) { t.enabled = !muted; });
      setMicBtn(); renderF();
    }
    function startVoice(quiet) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { if (!quiet) toast("This browser can't do voice chat.", [['OK', 'w']], 5000); return; }
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (st) {
        mic = st; voiceOn = true; store('hubVoice', '1');
        mic.getAudioTracks().forEach(function (t) { t.enabled = !muted; });
        Object.keys(pcs).forEach(function (c) { try { pcs[c].tr.sender.replaceTrack(mic.getAudioTracks()[0]); } catch (e) {} });
        syncPeers(); setMicBtn(); renderF();
      }, function () {
        voiceOn = false; store('hubVoice', '0'); setMicBtn(); renderF();
        if (!quiet) toast('Voice chat needs your microphone. Allow it in your browser and try again.', [['OK', 'w']], 7000);
      });
    }
    function stopVoice(all) {
      if (mic) mic.getTracks().forEach(function (t) { t.stop(); }); mic = null;
      if (!all) { voiceOn = false; store('hubVoice', '0'); Object.keys(pcs).forEach(function (c) { try { pcs[c].tr.sender.replaceTrack(null); } catch (e) {} }); }
      if (all) Object.keys(pcs).forEach(closePc);
      setMicBtn(); renderF();
    }
    function closePc(c) { var x = pcs[c]; if (x) { try { x.pc.close(); } catch (e) {} } delete pcs[c]; delete iceWait[c]; if (audios[c]) { audios[c].remove(); delete audios[c]; } }
    function sayHi() { if (party) party.members.forEach(function (x) { if (x.code !== myCode && x.on) send({ t: 'p:sig', to: x.code, data: { type: 'hi' } }); }); }
    function makePc(c) {
      closePc(c);
      var pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] });
      var tr = pc.addTransceiver('audio', { direction: 'sendrecv' });
      if (mic) tr.sender.replaceTrack(mic.getAudioTracks()[0]).catch(function () {});
      pc.onicecandidate = function (e) { if (e.candidate) send({ t: 'p:sig', to: c, data: { type: 'ice', c: e.candidate.toJSON() } }); };
      pc.ontrack = function (e) {
        var a = audios[c]; if (!a) { a = document.createElement('audio'); a.autoplay = true; a.setAttribute('playsinline', ''); a.style.display = 'none'; document.body.appendChild(a); audios[c] = a; }
        a.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]);
        a.play().catch(function () { if (!needTap) { needTap = true; renderF(); toast('Your party is talking. Tap to hear them.', [['Tap to hear', 'g', playAll]], 0); } });
      };
      pcs[c] = { pc: pc, tr: tr };
      return pcs[c];
    }
    function playAll() { needTap = false; Object.keys(audios).forEach(function (c) { audios[c].play().catch(function () {}); }); renderF(); }
    // the member with the smaller code starts each link
    function syncPeers() {
      if (!party || !window.RTCPeerConnection) return;
      party.members.forEach(function (x) {
        if (x.code === myCode || !x.on || pcs[x.code] || myCode > x.code) return;
        var p = makePc(x.code).pc;
        p.createOffer().then(function (o) { return p.setLocalDescription(o); }).then(function () { send({ t: 'p:sig', to: x.code, data: { type: 'offer', sdp: p.localDescription.toJSON ? p.localDescription.toJSON() : p.localDescription } }); }).catch(function () {});
      });
    }
    function onSig(from, d) {
      if (!party || !inParty(from) || !window.RTCPeerConnection) return;
      if (d.type === 'hi' || d.type === 'bye') { closePc(from); if (d.type === 'hi') syncPeers(); return; }
      if (d.type === 'offer') {
        var p = makePc(from).pc;
        p.setRemoteDescription(d.sdp).then(function () { (iceWait[from] || []).forEach(function (c) { p.addIceCandidate(c).catch(function () {}); }); iceWait[from] = []; return p.createAnswer(); })
          .then(function (a) { return p.setLocalDescription(a); }).then(function () { send({ t: 'p:sig', to: from, data: { type: 'answer', sdp: p.localDescription.toJSON ? p.localDescription.toJSON() : p.localDescription } }); }).catch(function () {});
      } else if (d.type === 'answer' && pcs[from]) {
        var q = pcs[from].pc;
        q.setRemoteDescription(d.sdp).then(function () { (iceWait[from] || []).forEach(function (c) { q.addIceCandidate(c).catch(function () {}); }); iceWait[from] = []; }).catch(function () {});
      } else if (d.type === 'ice') {
        var x = pcs[from];
        if (x && x.pc.remoteDescription) x.pc.addIceCandidate(d.c).catch(function () {});
        else (iceWait[from] = iceWait[from] || []).push(d.c);
      }
    }

    // ---------- connection ----------
    function connect() {
      var url = base ? base.replace(/^http/, 'ws') + '/ws' : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
      try { ws = new WebSocket(url); } catch (e) { return; }
      ws.onopen = function () { tries = 0; send({ t: 'chat:join' }); hello(); clearInterval(ping); ping = setInterval(function () { send({ t: 'ping' }); }, 10000); };
      ws.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.t === 'chat:history') { Array.prototype.slice.call(list.querySelectorAll('.hbM')).forEach(function (n) { n.remove(); }); (m.msgs || []).forEach(addMsg); }
        else if (m.t === 'chat:msg') { addMsg(m.msg); if (open !== 'chat' && !(m.msg.n === name && myMsgs.has(m.msg.m))) setUnread(unread + 1); }
        else if (m.t === 'chat:count') { $('hbCount').textContent = m.c + ' here'; }
        else if (m.t === 'f:status') {
          status[m.code] = m; var f = findF(m.code);
          if (f && m.on && !f.ok) { f.ok = true; saveFriends(); } // they added us back
          if (open === 'friends') renderF();
        }
        else if (m.t === 'f:req') {
          var f2 = findF(m.from.code);
          if (f2) { if (!f2.ok) { f2.ok = true; f2.name = m.from.name; saveFriends(); send({ t: 'f:accept', to: m.from.code }); watch(); } renderF(); return; }
          if (!requests.some(function (r) { return r.code === m.from.code; })) requests.push(m.from);
          setFDot(); renderF();
          toast(m.from.name + ' wants to be your friend.', [['Accept', 'g', function () { acceptReq(m.from); }], ['Later', 'w']]);
        }
        else if (m.t === 'f:accepted') {
          var f3 = findF(m.from.code);
          if (f3) { f3.ok = true; f3.name = m.from.name; saveFriends(); renderF(); toast(m.from.name + ' accepted your friend request!', [['OK', 'w']], 6000); }
        }
        else if (m.t === 'f:invite') {
          var s = { where: m.where, room: m.room };
          var what = (ROOMS[m.where] && m.room) ? GAMES[m.where] + ' room ' + m.room.toUpperCase() : (m.where === 'hub' ? 'the hub' : GAMES[m.where] || 'a game');
          toast(m.from.name + ' invites you to ' + what + '!', [['Join', 'g', function () { location.href = joinUrl(s); }], ['No thanks', 'w']], 30000);
        }
        else if (m.t === 'f:err') { codeTaken = true; renderF(); }
        else if (m.t === 'p:state') { setParty(m); }
        else if (m.t === 'p:gone') { setParty(null); }
        else if (m.t === 'p:invite') {
          toast(m.from.name + ' invites you to a party! You\'ll go to games together and can talk.', [['Join party', 'g', function () { send({ t: 'p:join', id: m.id }); }], ['No thanks', 'w']], 45000);
        }
        else if (m.t === 'p:go') { partyGo(m); }
        else if (m.t === 'p:sig') { onSig(m.from, m.data || {}); }
      };
      ws.onclose = function () { clearInterval(ping); tries++; setTimeout(connect, Math.min(1000 * tries, 8000)); };
    }
    function reconnect() { if (ws) { ws.onclose = null; try { ws.close(); } catch (e) {} } clearInterval(ping); tries = 0; connect(); }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState !== 'visible') return; if (ws && ws.readyState === 1) hello(); else if (!ws || ws.readyState > 1) { tries = 0; connect(); } });
    window.addEventListener('pageshow', function (e) { if (e.persisted) reconnect(); });
    window.addEventListener('online', function () { if (!ws || ws.readyState > 1) reconnect(); });
    showName(); renderA(); renderF(); setFDot(); connect();
    if (token && showFriends) call('/api/me').then(function (r) { if (r.profile) useProfile(r.profile); else if (r.status === 401) { keepToken(null); renderA(); } }, function () {});
  }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
