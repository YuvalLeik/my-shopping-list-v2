// Shared by the Chrome extension (content.js) and the phone bookmark
// (public/shufersal-fill.js, built by scripts/build-shufersal-fill.mjs).
//
// On a Shufersal Online page: shows a banner and, on the user's click,
// searches and adds each list item to the cart in this tab's own session.
// It only ever calls Shufersal's search and add-to-cart — never checkout,
// payment or account pages. Needs match.js (ShufersalMatch) loaded first.
var ShufersalFill = (function () {
  'use strict';

  var BASE = '/online/he';
  var STEP_DELAY_MS = 300;
  var CART_URL = 'https://www.shufersal.co.il/online/he/cart/cartsummary';

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---------- Shufersal calls (same requests the site's own buttons make) ----------

  function csrfToken() {
    for (var i = 0; i < document.scripts.length; i++) {
      var t = document.scripts[i].textContent || '';
      var mm = t.match(/ACC\.config\.CSRFToken\s*=\s*"([^"]+)"/);
      if (mm) return mm[1];
    }
    return null;
  }

  async function signedIn() {
    var r = await fetch(BASE + '/cart/cartsummary', { credentials: 'include' });
    return r.ok && r.url.indexOf('/login') === -1;
  }

  async function search(q) {
    var r = await fetch(BASE + '/search/results?q=' + encodeURIComponent(q) + '&limit=10', {
      credentials: 'include',
      headers: { accept: 'application/json' },
    });
    if (!r.ok) return [];
    var j = await r.json();
    return Array.isArray(j.results) ? j.results : [];
  }

  /** True only when the cart Shufersal sends back lists the product (it answers 200 even when it refuses). */
  async function addToCart(code, qty, sellingMethod, csrf) {
    var r = await fetch(BASE + '/cart/add', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', CSRFToken: csrf, 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        productCodePost: code, productCode: code, sellingMethod: sellingMethod,
        qty: qty, frontQuantity: qty, comment: '', affiliateCode: '',
      }),
    });
    if (!r.ok) return false;
    var html = await r.text();
    return html.indexOf('"' + code + '"') !== -1;
  }

  async function fill(items, onProgress) {
    var csrf = csrfToken();
    if (!csrf) throw new Error('csrf');
    var lines = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      onProgress(i, items.length, item.name);
      var line = { name: item.name, quantity: item.quantity };
      try {
        var byBarcode = item.barcode ? await search(item.barcode) : [];
        var exact = ShufersalMatch.exactMatch(item, byBarcode);
        var byName = exact && ShufersalMatch.countable(exact) ? [] : await search(item.name);
        var d = ShufersalMatch.chooseProduct(item, byBarcode, byName);
        if (d.kind === 'skip') {
          line.status = 'not_found';
          line.note = d.note;
        } else {
          var ok = await addToCart(d.product.code, d.qty, d.sellingMethod, csrf);
          line.quantity = d.qty;
          line.status = ok ? (d.byBarcode ? 'added' : 'guessed') : 'failed';
          line.productName = d.product.name + (d.product.unitDescription ? ' (' + d.product.unitDescription + ')' : '');
          line.price = d.product.price && d.product.price.value != null ? d.product.price.value : null;
          if (!ok) line.note = 'שופרסל לא אישרה את ההוספה';
        }
      } catch (e) {
        line.status = 'failed';
        line.note = 'שגיאה בחיפוש';
      }
      lines.push(line);
      await sleep(STEP_DELAY_MS);
    }
    return lines;
  }

  // ---------- Banner (in a shadow root, so Shufersal's styles can't touch it) ----------

  var host, root;
  function banner() {
    if (root) return root;
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;display:flex;justify-content:flex-end;pointer-events:none;';
    root = host.attachShadow({ mode: 'closed' });
    document.documentElement.appendChild(host);
    return root;
  }

  var CSS =
    '.box{pointer-events:auto;direction:rtl;font:14px/1.45 Arial,sans-serif;width:100%;max-width:360px;max-height:70vh;overflow:auto;' +
    'background:#fff;color:#1e293b;border:2px solid #dc2626;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.25);padding:14px;box-sizing:border-box}' +
    'h3{margin:0 0 6px;font-size:16px}p{margin:4px 0}ul{margin:4px 0;padding-inline-start:18px;font-size:13px}' +
    '.row{display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap}' +
    'button,a.btn{font:inherit;border:0;border-radius:999px;padding:9px 16px;cursor:pointer;text-decoration:none}' +
    '.go{background:#dc2626;color:#fff;font-weight:bold}.ghost{background:#f1f5f9;color:#334155}' +
    '.muted{color:#64748b;font-size:12px}.warn{color:#b45309;font-weight:bold;font-size:13px}.err{color:#b91c1c}';

  function render(html) {
    var r = banner();
    r.innerHTML = '<style>' + CSS + '</style><div class="box">' + html + '</div>';
    return r;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function on(r, id, fn) {
    var el = r.getElementById(id);
    if (el) el.addEventListener('click', fn);
  }

  var TITLE = '<h3>רשימת קניות ← שופרסל</h3>';
  var ERRORS = {
    expired: 'הקישור לרשימה פג (תקף 10 דקות). לחצו שוב על ״לשופרסל״ באפליקציה.',
    unknownApp: 'התוסף לא מזהה את כתובת האפליקציה שממנה נפתח הדף. פתחו את הרשימה בכתובת הרגילה ולחצו שוב על ״לשופרסל״.',
    nolink: 'פתחו את שופרסל מהכפתור ״לשופרסל״ באפליקציית הרשימה, ואז הפעילו שוב.',
  };

  /**
   * opts.loadList(): Promise<{title, items} | {error} | null>   (null: nothing to do)
   * opts.clear(): forget the list link (one use)
   * opts.afterLogin: what to tell the user to do after signing in
   */
  async function start(opts) {
    var running = false;
    function close() {
      opts.clear();
      if (host) host.remove();
      host = root = null;
    }

    var list = await opts.loadList();
    if (!list) return;
    if (list.error) {
      var r0 = render(TITLE + '<p class="err">' + (ERRORS[list.error] || 'לא הצלחנו לקרוא את הרשימה מהאפליקציה.') +
        '</p><div class="row"><button class="ghost" id="x">סגירה</button></div>');
      on(r0, 'x', close);
      return;
    }
    if (!list.items || list.items.length === 0) {
      var r1 = render(TITLE + '<p>אין פריטים שנשארו לקנות ברשימה.</p><div class="row"><button class="ghost" id="x">סגירה</button></div>');
      on(r1, 'x', close);
      return;
    }

    if (!(await signedIn())) {
      var r2 = render(TITLE + '<p>כדי למלא את הסל, התחברו קודם לחשבון שופרסל שלכם.</p>' +
        '<p class="muted">' + esc(opts.afterLogin) + '</p>' +
        '<div class="row"><a class="btn go" href="' + BASE + '/login">להתחברות</a><button class="ghost" id="x">ביטול</button></div>');
      on(r2, 'x', function () { if (host) host.remove(); host = root = null; }); // keep the link for after sign-in
      return;
    }

    var r3 = render(TITLE +
      '<p>' + list.items.length + ' פריטים מהרשימה' + (list.title ? ' ״' + esc(list.title) + '״' : '') + '.</p>' +
      '<p class="muted">יתווספו לסל שלכם, בנוסף למה שכבר נמצא בו. משלוח ותשלום — אתם בוחרים, כרגיל (גם באפליקציה של שופרסל).</p>' +
      '<div class="row"><button class="go" id="go">הוסיפו לסל</button><button class="ghost" id="x">ביטול</button></div>');
    on(r3, 'x', close);
    on(r3, 'go', function () {
      if (running) return;
      running = true;
      run(list.items, opts, close);
    });
  }

  async function run(items, opts, close) {
    opts.clear(); // one use per link: a refresh or second tap can't add everything twice
    var r = render('<h3>ממלא את הסל…</h3><p id="p"></p><p class="muted">לא לסגור את הדף עד הסוף.</p>');
    var lines;
    try {
      lines = await fill(items, function (i, n, name) {
        var p = r.getElementById('p');
        if (p) p.textContent = (i + 1) + ' מתוך ' + n + ': ' + name;
      });
    } catch (e) {
      var re = render('<h3>לא הצלחנו למלא את הסל</h3><p class="err">רעננו את העמוד ולחצו שוב על ״לשופרסל״ באפליקציה.</p><div class="row"><button class="ghost" id="x">סגירה</button></div>');
      on(re, 'x', close);
      return;
    }

    var added = lines.filter(function (l) { return l.status === 'added' || l.status === 'guessed'; });
    var guessed = lines.filter(function (l) { return l.status === 'guessed'; });
    var missing = lines.filter(function (l) { return l.status === 'not_found' || l.status === 'failed'; });
    var total = ShufersalMatch.estimatedTotal(lines);

    var html = '<h3>נוספו ' + added.length + ' מתוך ' + lines.length + ' פריטים' + (total ? ' · כ-₪' + Math.round(total) : '') + '</h3>';
    if (missing.length) {
      html += '<p class="warn">לא נוספו — להוסיף ידנית:</p><ul>' +
        missing.map(function (l) { return '<li>' + esc(l.name) + (l.note ? ' — ' + esc(l.note) : '') + '</li>'; }).join('') + '</ul>';
    }
    if (guessed.length) {
      html += '<p class="muted">נבחרו לפי שם — כדאי להציץ:</p><ul>' +
        guessed.map(function (l) { return '<li>' + esc(l.name) + ' ← ' + esc(l.productName) + '</li>'; }).join('') + '</ul>';
    }
    html += '<div class="row"><a class="btn go" href="' + CART_URL + '">לסל ולבחירת משלוח</a><button class="ghost" id="x">סגירה</button></div>';
    var rd = render(html);
    on(rd, 'x', close);
  }

  return { start: start };
})();
