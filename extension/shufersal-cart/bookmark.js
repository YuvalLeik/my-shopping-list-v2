// Phone-bookmark glue (public/shufersal-fill.js is match.js + core.js + this).
// The bookmark ("מלא סל") loads this script from the app into the Shufersal
// Online page the app opened (#shoplist=<10-minute link>). It reads the list
// only from the app it was loaded from, never from an address in the page.
(function () {
  'use strict';

  var KEY = 'shoplist-link';
  var TTL_MS = 10 * 60_000;
  var me = document.currentScript && document.currentScript.src;
  var APP = me ? new URL(me).origin : null;

  if (location.hostname !== 'www.shufersal.co.il' || location.pathname.indexOf('/online/') !== 0) {
    alert('הסימנייה עובדת באתר שופרסל אונליין. פתחו אותו מהכפתור ״לשופרסל״ באפליקציית הרשימה.');
    return;
  }
  if (!APP || window.__shoplistOpen) return;
  window.__shoplistOpen = true;

  // Keep the link for this tab only (survives signing in), and take it out of the address bar.
  var m = location.hash.match(/^#shoplist=([^&]+)/);
  if (m) {
    sessionStorage.setItem(KEY, JSON.stringify({ token: decodeURIComponent(m[1]), at: Date.now() }));
    history.replaceState(null, '', location.pathname + location.search);
  }

  ShufersalFill.start({
    loadList: async function () {
      var s = null;
      try { s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
      if (!s || !s.token) return { error: 'nolink' };
      if (Date.now() - s.at > TTL_MS) { sessionStorage.removeItem(KEY); return { error: 'expired' }; }
      try {
        var r = await fetch(APP + '/api/list-export?t=' + encodeURIComponent(s.token), { credentials: 'omit', cache: 'no-store' });
        if (r.status === 401) return { error: 'expired' };
        if (!r.ok) return { error: 'app' };
        var d = await r.json();
        return { title: String(d.title || ''), items: Array.isArray(d.items) ? d.items : [] };
      } catch (e) {
        return { error: 'network' };
      }
    },
    clear: function () {
      sessionStorage.removeItem(KEY);
      window.__shoplistOpen = false;
    },
    afterLogin: 'אחרי ההתחברות לחצו שוב על הסימנייה ״מלא סל״.',
  });
})();
