// node extension/shufersal-cart/bookmark.test.cjs
// Runs the built phone script (public/shufersal-fill.js) against a fake
// Shufersal page: link hand-off, sign-in gate, filling, one-use link, errors.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SCRIPT = fs.readFileSync(path.join(__dirname, '../../public/shufersal-fill.js'), 'utf8');
const APP = 'https://my-shopping-list-v2.vercel.app';
const tick = () => new Promise((r) => setTimeout(r, 0));
const waitFor = async (fn, ms = 20000) => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 20));
  }
};

function fakePage({ hash = '', signedIn = true, list, session = {} }) {
  const calls = { add: [], listFetches: 0, alerts: [] };
  const els = {};
  const shadow = {
    _html: '',
    set innerHTML(h) {
      this._html = h;
      for (const k of Object.keys(els)) delete els[k];
      for (const m of h.matchAll(/id="([^"]+)"/g)) {
        els[m[1]] = { textContent: '', addEventListener(_t, fn) { this.fn = fn; }, click() { return this.fn && this.fn(); } };
      }
    },
    get innerHTML() { return this._html; },
    getElementById: (id) => els[id] || null,
  };
  const text = () => shadow._html.replace(/<style>.*?<\/style>/s, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const store = { ...session };
  const ctx = {
    console,
    URL,
    setTimeout,
    alert: (m) => calls.alerts.push(m),
    location: { hostname: 'www.shufersal.co.il', pathname: '/online/he/', search: '', hash },
    history: { replaceState: (_s, _t, url) => { ctx.location.hash = ''; calls.replaced = url; } },
    sessionStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
    document: {
      readyState: 'complete',
      currentScript: { src: `${APP}/shufersal-fill.js?v=1` },
      scripts: [{ textContent: 'ACC.config.CSRFToken = "csrf-123";' }],
      documentElement: { appendChild() {} },
      createElement: () => ({ style: {}, attachShadow: () => shadow, remove() { shadow._html = ''; } }),
    },
    fetch: async (url, init = {}) => {
      if (url.startsWith(APP + '/api/list-export')) {
        calls.listFetches++;
        assert.equal(init.credentials, 'omit');
        if (list === 401) return { ok: false, status: 401 };
        return { ok: true, status: 200, json: async () => list };
      }
      if (url === '/online/he/cart/cartsummary') {
        return { ok: true, url: signedIn ? 'https://www.shufersal.co.il/online/he/cart/cartsummary' : 'https://www.shufersal.co.il/online/he/login' };
      }
      if (url.startsWith('/online/he/search/results')) {
        const q = decodeURIComponent(url.match(/q=([^&]+)/)[1]);
        const results = q === '7290011018832'
          ? [{ code: 'P_7290011018832', name: 'קולה', price: { value: 25 }, sellingMethod: { code: 'BY_UNIT' } }]
          : q === 'עגבניה'
            ? [{ code: 'P_22', name: 'עגבניה', sellingMethod: { code: 'BY_WEIGHT' } }]
            : q === 'חלב'
              ? [{ code: 'P_522319', name: 'חלב 3%', price: { value: 7 }, sellingMethod: { code: 'BY_UNIT' } }]
              : [];
        return { ok: true, json: async () => ({ results }) };
      }
      if (url === '/online/he/cart/add') {
        assert.equal(init.headers.CSRFToken, 'csrf-123');
        const body = JSON.parse(init.body);
        calls.add.push(body);
        return { ok: true, text: async () => `<div data-product-code="${body.productCode}"></div>` };
      }
      throw new Error('unexpected fetch ' + url);
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return { ctx, calls, text, store, run: () => vm.runInContext(SCRIPT, ctx) };
}

const LIST = {
  title: 'רשימה',
  items: [
    { name: 'קולה', quantity: 2, barcode: '7290011018832' },
    { name: 'חלב', quantity: 3, barcode: null },
    { name: 'עגבניה', quantity: 1, barcode: null },
    { name: 'משהו', quantity: 1, barcode: null },
  ],
};

(async () => {
  // 1. Opened from the app: link is taken from the address bar, list shown, fill works, link is single-use.
  {
    const p = fakePage({ hash: '#shoplist=TOKEN123&src=ignored', list: LIST });
    p.run();
    await waitFor(() => p.text().includes('הוסיפו לסל'));
    assert.equal(p.ctx.location.hash, '', 'link removed from address bar');
    assert.ok(p.text().includes('4 פריטים'), p.text());
    await p.ctx.document.createElement().attachShadow().getElementById('go').click();
    await waitFor(() => p.text().includes('נוספו'));
    assert.ok(p.text().includes('נוספו 2 מתוך 4'), p.text());
    assert.ok(p.text().includes('עגבניה — נמכר לפי משקל'), p.text());
    assert.ok(p.text().includes('משהו — לא נמצא'), p.text());
    assert.deepEqual(p.calls.add.map((a) => [a.productCode, a.qty]), [['P_7290011018832', 2], ['P_522319', 3]]);
    assert.equal(p.store['shoplist-link'], undefined, 'link used up');
    assert.equal(p.calls.listFetches, 1);
  }

  // 2. Not signed in: asks to sign in and keeps the link; after sign-in a second tap works.
  {
    const p = fakePage({ hash: '#shoplist=TOK', signedIn: false, list: LIST });
    p.run();
    await waitFor(() => p.text().includes('התחברו'));
    assert.ok(p.store['shoplist-link'], 'link kept for after sign-in');
    assert.equal(p.calls.add.length, 0);
  }
  {
    const saved = JSON.stringify({ token: 'TOK', at: Date.now() });
    const p = fakePage({ session: { 'shoplist-link': saved }, list: LIST });
    p.run();
    await waitFor(() => p.text().includes('הוסיפו לסל'));
  }

  // 3. Tapped without coming from the app.
  {
    const p = fakePage({ list: LIST });
    p.run();
    await waitFor(() => p.text().includes('פתחו את שופרסל מהכפתור'));
    assert.equal(p.calls.listFetches, 0);
  }

  // 4. Link older than 10 minutes, or rejected by the app.
  {
    const old = JSON.stringify({ token: 'TOK', at: Date.now() - 11 * 60_000 });
    const p = fakePage({ session: { 'shoplist-link': old }, list: LIST });
    p.run();
    await waitFor(() => p.text().includes('פג'));
    assert.equal(p.calls.listFetches, 0);
  }
  {
    const p = fakePage({ hash: '#shoplist=BAD', list: 401 });
    p.run();
    await waitFor(() => p.text().includes('פג'));
  }

  // 5. Not on Shufersal Online: refuses.
  {
    const p = fakePage({ hash: '#shoplist=TOK', list: LIST });
    p.ctx.location.hostname = 'evil.example';
    p.run();
    await tick();
    assert.equal(p.calls.alerts.length, 1);
    assert.equal(p.calls.listFetches, 0);
  }

  // 6. Only reads the list from the app it was loaded from, never from the page's "src".
  {
    const p = fakePage({ hash: '#shoplist=TOK&src=https%3A%2F%2Fevil.example', list: LIST });
    p.run();
    await waitFor(() => p.text().includes('הוסיפו לסל'));
    assert.equal(p.calls.listFetches, 1); // the fetch stub only answers APP URLs
  }

  console.log('bookmark: all flows passed');
})().catch((e) => { console.error(e); process.exit(1); });
