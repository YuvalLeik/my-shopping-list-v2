// Background worker: the only part that talks to the shopping-list app.
//
// It keeps the list link for the Shufersal tab it was opened in (so the
// banner survives signing in to Shufersal), and fetches the list from the
// app. Only the app's own addresses are ever contacted, whatever a page asks.

const APP_ORIGINS = [
  'https://my-shopping-list-v2.vercel.app',
  'http://localhost:3000',
  'http://localhost:3011',
];
// This project's Vercel preview deployments (per-commit and per-branch URLs).
const PREVIEW_ORIGIN = /^https:\/\/my-shopping-list-v2-[a-z0-9-]+-yuval-leikins-projects\.vercel\.app$/;
const isAppOrigin = (src) => typeof src === 'string' && (APP_ORIGINS.includes(src) || PREVIEW_ORIGIN.test(src));
const LINK_TTL_MS = 10 * 60_000;
const key = (tabId) => `tab:${tabId}`;

async function handle(msg, sender) {
  const tabId = sender.tab?.id;
  if (tabId == null || !sender.url?.startsWith('https://www.shufersal.co.il/')) return { error: 'bad sender' };

  if (msg.type === 'stash') {
    if (!isAppOrigin(msg.src) || typeof msg.token !== 'string' || msg.token.length > 1000) {
      return { error: 'unknown app' };
    }
    await chrome.storage.session.set({ [key(tabId)]: { token: msg.token, src: msg.src, at: Date.now() } });
    return { ok: true };
  }

  if (msg.type === 'clear') {
    await chrome.storage.session.remove(key(tabId));
    return { ok: true };
  }

  if (msg.type === 'fetchList') {
    const stash = (await chrome.storage.session.get(key(tabId)))[key(tabId)];
    if (!stash) return { none: true };
    if (!isAppOrigin(stash.src)) return { error: 'unknown app' };
    if (Date.now() - stash.at > LINK_TTL_MS) {
      await chrome.storage.session.remove(key(tabId));
      return { error: 'expired' };
    }
    try {
      const res = await fetch(`${stash.src}/api/list-export?t=${encodeURIComponent(stash.token)}`, {
        credentials: 'omit',
        cache: 'no-store',
      });
      if (res.status === 401) return { error: 'expired' };
      if (!res.ok) return { error: `app ${res.status}` };
      const data = await res.json();
      return { title: String(data.title ?? ''), items: Array.isArray(data.items) ? data.items : [] };
    } catch {
      return { error: 'network' };
    }
  }

  return { error: 'unknown message' };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply, () => reply({ error: 'failed' }));
  return true; // reply asynchronously
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(key(tabId));
});
