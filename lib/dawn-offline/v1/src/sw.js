/* Dawn Offline v1, the service worker of every static Dawn site. Source; the sites load the built ../dawn-offline-sw.js.
 *
 * A site's own /sw.js (written by `dawn-publish.mjs sync`) sets self.DAWN_OFFLINE = [every path it publishes, plus the
 * shared https://dawnstudio.app/lib/ scripts its pages load] and imports this file.
 *
 *   online   network first, so a visitor never gets an older page than without this file; each answer is saved.
 *            No answer in 5 s and a saved copy exists: the saved copy.
 *   first visit   the whole list is saved, so pages nobody opened yet also open offline. Saved again once a day.
 *   offline  the saved copy. A page that was never saved says so; it does not fail without a word.
 *   never touched: other origins, anything but GET, and fetch() calls to paths that are not on the list.
 */
import { NetworkFirst } from 'workbox-strategies';
import { registerRoute } from 'workbox-routing';

const CACHE = 'dawn-offline-v1', DAY = 864e5, LIB = 'https://dawnstudio.app/lib/';
const ORIGIN = self.location.origin, STAMP = ORIGIN + '/__dawn-offline-saved';
const LIST = self.DAWN_OFFLINE.map((p) => new URL(p, ORIGIN).href), listed = new Set(LIST);
const bare = (url) => url.origin + url.pathname; // ?lang=zh is the same page
const isLib = (url) => url.href.startsWith(LIB);
/** Worth keeping: a plain 200. Not a redirect (it cannot be replayed to a navigation), not opaque (it cannot be checked), and
 *  not a page under the name of a script: some hosts answer a file that is not there yet with their home page. */
const good = (r, href) => r.status === 200 && !r.redirected && !(/text\/html/.test(r.headers.get('content-type')) && /\.(?!html$)\w+$/.test(new URL(href).pathname));

const files = new NetworkFirst({
  cacheName: CACHE, networkTimeoutSeconds: 5, matchOptions: { ignoreVary: true },
  plugins: [{
    cacheKeyWillBeUsed: async ({ request }) => (request.mode === 'navigate' ? bare(new URL(request.url)) : request),
    cacheWillUpdate: async ({ request, response }) => (good(response, request.url) ? response : null),
  }],
});

/** Save the whole list. One missing file must not stop the rest; only the home page is required. */
async function save() {
  const cache = await caches.open(CACHE), missed = [];
  await Promise.all(LIST.map(async (href) => {
    try {
      const r = await fetch(new Request(href, { cache: 'no-cache', mode: 'cors', credentials: 'same-origin' }));
      if (!good(r, href)) throw new Error(`HTTP ${r.status}, ${r.redirected ? 'redirected' : r.headers.get('content-type')}`);
      await cache.put(href, r);
    } catch (e) { missed.push(href); console.warn(`dawn-offline: not saved: ${href} (${e.message})`); }
  }));
  if (missed.includes(ORIGIN + '/') && !(await cache.match(ORIGIN + '/'))) throw new Error('dawn-offline: the home page could not be saved');
  await cache.put(STAMP, new Response(JSON.stringify({ at: Date.now(), files: LIST.length, missed })));
}
async function saveDaily() {
  const stamp = await caches.match(STAMP, { cacheName: CACHE });
  if (!stamp || Date.now() - (await stamp.json()).at > DAY) await save();
}

/** The list is the whole site: drop what an older version left behind. */
async function tidy() {
  const cache = await caches.open(CACHE);
  for (const { url } of await cache.keys()) if (!listed.has(url) && url !== STAMP) await cache.delete(url);
}

self.addEventListener('install', (e) => e.waitUntil(save().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(tidy().then(() => self.clients.claim())));

/** /angels.html and /angels/ are spellings of /angels that the host redirects when there is a network. */
async function saved(url) {
  const at = bare(url), plain = at.replace(/(\/index)?\.html$/, '').replace(/\/$/, '');
  for (const key of [at, plain, plain + '/']) { const hit = await caches.match(key, { cacheName: CACHE, ignoreVary: true }); if (hit) return hit; }
}
const NOT_SAVED = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>You are offline · 目前離線</title>
<style>:root{color-scheme:dark light}body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;box-sizing:border-box;font:1.05rem/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC",sans-serif}main{max-width:32em}h1{font-size:1.5rem;line-height:1.3}a{display:inline-flex;align-items:center;min-height:44px;color:inherit}</style></head>
<body data-dawn-offline="not-saved"><main><h1>You are offline · 目前離線</h1><p>This page is not saved on this device, so it needs a connection.</p><p lang="zh-Hant">此頁未存於這部裝置，須連線才可開啟。</p><a href="/">Open the saved home page · 開啟已儲存的首頁</a></main></body></html>`;

registerRoute(({ request, url }) => request.mode === 'navigate' && url.origin === ORIGIN, async ({ event, request, url }) => {
  try {
    const page = await files.handle({ event, request });
    event.waitUntil(saveDaily().catch(() => {}));
    return page;
  } catch {
    return (await saved(url)) || new Response(NOT_SAVED, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
});
registerRoute(({ request, url, sameOrigin }) => sameOrigin && request.mode !== 'navigate' && (listed.has(url.href) || request.destination !== ''), files);
// A <script src> to another origin asks without CORS; ask with it, or the saved copy is opaque.
registerRoute(({ url }) => isLib(url), ({ event, request }) => files.handle({ event, request: request.mode === 'no-cors' ? new Request(request.url, { mode: 'cors', credentials: 'omit' }) : request }));
