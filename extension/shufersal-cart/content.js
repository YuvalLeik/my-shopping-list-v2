// Extension glue on Shufersal Online pages. When the shopping-list app
// opened this tab (#shoplist=<10-minute link>&src=<app>), hands the link to
// the background worker and shows the banner from core.js.
(function () {
  'use strict';

  function send(msg) {
    return new Promise(function (resolve) { chrome.runtime.sendMessage(msg, resolve); });
  }

  var stashError = null;

  function go() {
    ShufersalFill.start({
      loadList: function () {
        // The app link was refused (an address the extension doesn't trust): say so instead of staying silent.
        if (stashError) return Promise.resolve({ error: 'unknownApp' });
        return send({ type: 'fetchList' }).then(function (r) { return !r || r.none ? null : r; });
      },
      clear: function () { send({ type: 'clear' }); },
      afterLogin: 'אחרי ההתחברות החלון הזה יופיע שוב.',
    });
  }

  function start() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true });
    else go();
  }

  // Take the link out of the address bar before Shufersal's scripts run.
  var m = location.hash.match(/^#shoplist=([^&]+)&src=([^&]+)$/);
  if (m) {
    history.replaceState(null, '', location.pathname + location.search);
    chrome.runtime.sendMessage({ type: 'stash', token: decodeURIComponent(m[1]), src: decodeURIComponent(m[2]) }, function (r) {
      if (!r || r.error) stashError = (r && r.error) || 'failed';
      start();
    });
  } else {
    start();
  }
})();
