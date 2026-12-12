// Adds a small "Home" button that goes back to Harri's Game Hub.
// Per game: <script src="/home.js" data-pos="tl|tr|bl|br" data-push="CSS selector of the top row to move over"></script>
(function () {
  var me = document.currentScript;
  var pos = (me && me.getAttribute('data-pos')) || 'tl';
  var push = me && me.getAttribute('data-push');
  function add() {
    if (document.getElementById('hubHome')) return;
    var st = document.createElement('style');
    st.textContent =
      '#hubHome{position:fixed;z-index:2147483000;display:flex;align-items:center;gap:6px;height:40px;padding:0 12px 0 10px;border-radius:999px;' +
      'background:#ffc935;color:#2a1020;border:3px solid #2a1020;box-shadow:3px 3px 0 #2a1020;font:700 15px/1 Nunito,system-ui,sans-serif;' +
      'text-decoration:none;opacity:.92;-webkit-tap-highlight-color:transparent;user-select:none}' +
      '#hubHome:hover{opacity:1;background:#ffdb6e}#hubHome:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #2a1020}' +
      '#hubHome:focus-visible{outline:3px solid #fff;outline-offset:2px}#hubHome svg{width:20px;height:20px;flex:none}' +
      '#hubHome.tl{top:calc(env(safe-area-inset-top) + 8px);left:calc(env(safe-area-inset-left) + 8px)}' +
      '#hubHome.tr{top:calc(env(safe-area-inset-top) + 8px);right:calc(env(safe-area-inset-right) + 8px)}' +
      '#hubHome.bl{bottom:calc(env(safe-area-inset-bottom) + 8px);left:calc(env(safe-area-inset-left) + 8px)}' +
      '#hubHome.br{bottom:calc(env(safe-area-inset-bottom) + 8px);right:calc(env(safe-area-inset-right) + 8px)}' +
      '@media (max-width:520px){#hubHome span{display:none}#hubHome{width:40px;padding:0;justify-content:center}}' +
      (push ? push + '{padding-left:calc(env(safe-area-inset-left) + 92px)!important}@media (max-width:520px){' + push + '{padding-left:calc(env(safe-area-inset-left) + 56px)!important}}' : '');
    document.head.appendChild(st);
    var a = document.createElement('a');
    a.id = 'hubHome'; a.className = pos; a.href = '/';
    a.setAttribute('aria-label', "Back to Harri's Game Hub");
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M5.5 10v9.5h5v-5.5h3v5.5h5V10" fill="currentColor"/></svg><span>Hub</span>';
    // keep game key presses and taps from reaching the game underneath
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (ev) { a.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    document.body.appendChild(a);
  }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
