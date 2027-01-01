#!/usr/bin/env node
/* Dawn Offline fleet check: opens every Open* product on the shelf in a real browser, cuts the network, and opens it again.
 *
 * Red when a product neither opens offline nor says why:
 *   adopted   opens offline: same title and text, every page on its list, no file missing, no script error.
 *             "own": true = it has its own service worker, so only its first page is opened
 *             "share": 0.3 = its lists are live, so offline it may show as little as 30 % of the text (default 90 %)
 *   stated    needs a network by nature; the value is the reason
 *   pending   does not open offline yet; the value says so. One that opens now fails as STALE
 * A product in none of the three is red. BLOCKED: Cloudflare challenged this machine, nothing was checked.
 *
 *   node lib/dawn-offline/v1/fleet-check.mjs [slug ...]        live
 *   node lib/dawn-offline/v1/fleet-check.mjs --local <folder>  a repo or a build, before it ships (with this checkout's lib/)
 *   node lib/dawn-offline/v1/fleet-check.mjs --selftest        the rules, no browser
 * Needs playwright (`npm i --no-save playwright`); PLAYWRIGHT=<folder> points at an installed one. ENGINE=webkit for Safari's.
 */
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
const HERE = import.meta.dirname, ROOT = path.join(HERE, '../../..'), require = createRequire(import.meta.url), args = process.argv.slice(2);
const FLEET = JSON.parse(fs.readFileSync(path.join(HERE, 'fleet.json'), 'utf8'));

/** What a visitor without a network would miss; [] when nothing. */
export function faults(on, off, share = 0.9) {
  if (off.error) return [`${off.page}: ${off.error}`];
  const out = [];
  if (off.notSaved) out.push(`${off.page}: not saved on the device`);
  else if (on && off.title !== on.title) out.push(`${off.page}: the title is "${off.title}", online it is "${on.title}"`);
  else if (on && off.text < on.text * share) out.push(`${off.page}: ${off.text} characters of text, ${on.text} online`);
  for (const f of off.failed) out.push(`${off.page}: ${f} is missing offline`);
  for (const e of off.errors) out.push(`${off.page}: script error: ${e}`);
  return out;
}
export function verdict(slug, bad, fleet = FLEET) {
  if (fleet.stated[slug]) return { ok: true, msg: `${slug}: needs a network: ${fleet.stated[slug]}` };
  if (fleet.pending[slug]) return bad.length ? { ok: true, msg: `${slug}: PENDING: ${fleet.pending[slug]}` } : { ok: false, msg: `${slug}: STALE: it opens offline now; move it from pending to adopted` };
  if (!fleet.adopted[slug]) return { ok: false, msg: `${slug}: not in fleet.json and ${bad.length ? 'does not open' : 'opens'} offline; adopt dawn-offline or state the reason` };
  return bad.length ? { ok: false, msg: `${slug}: ${bad.slice(0, 4).join('; ')}${bad.length > 4 ? ` (+${bad.length - 4})` : ''}` } : { ok: true, msg: `${slug}: opens offline` };
}
if (args.includes('--selftest')) {
  const on = { title: 'T', text: 100 }, off = { page: '/', title: 'T', text: 100, failed: [], errors: [] }, f = { adopted: { a: {} }, stated: { s: 'live rates' }, pending: { p: 'not yet' } };
  const cases = [
    ['opens the same', !faults(on, off).length], ['no connection page', faults(on, { page: '/', error: 'net::ERR_INTERNET_DISCONNECTED' }).length === 1],
    ['another title', faults(on, { ...off, title: 'x' }).length === 1], ['an empty shell', faults(on, { ...off, text: 10 }).length === 1],
    ['live shelves missing in an app of its own', !faults(on, { ...off, text: 60 }, 0.5).length], ['a missing script', faults(on, { ...off, failed: ['/a.js'] }).length === 1], ['a script error', faults(on, { ...off, errors: ['x'] }).length === 1],
    ['a page that was not saved', faults(null, { ...off, notSaved: true }).length === 1], ['adopted', verdict('a', [], f).ok], ['adopted but broken', !verdict('a', ['x'], f).ok],
    ['a stated reason', verdict('s', ['x'], f).ok], ['pending', verdict('p', ['x'], f).ok], ['stale pending', !verdict('p', [], f).ok], ['unlisted', !verdict('n', [], f).ok],
  ];
  for (const [n, ok] of cases) console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`);
  process.exit(cases.every((c) => c[1]) ? 0 : 1);
}

const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon' };
/** A site folder as Pages serves it (no 404.html: every unknown path is the home page), with this checkout's lib/ in place of https://dawnstudio.app/lib/. */
function serve(dir) {
  const app = !fs.existsSync(path.join(dir, '404.html')), server = http.createServer((q, a) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), lib = p.startsWith('/lib/'), root = lib ? ROOT : dir;
    const file = [p, p + '.html', path.join(p, 'index.html'), ...(app && !lib ? ['index.html'] : [])].map((f) => path.join(root, f)).find((f) => f.startsWith(path.resolve(root) + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile());
    if (!file) { a.writeHead(404); return a.end('not found'); }
    const ext = path.extname(file).slice(1); let body = fs.readFileSync(file);
    if (/^(html|m?js|css)$/.test(ext)) body = body.toString().replaceAll('https://dawnstudio.app/lib/', `http://localhost:${server.address().port}/lib/`);
    a.writeHead(200, { 'content-type': (TYPES[ext] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }); a.end(body);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const pw = require(process.env.PLAYWRIGHT || 'playwright'), browser = await pw[process.env.ENGINE || 'chromium'].launch();
class Blocked extends Error {}
const within = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };

async function visit(url, { own, share = own ? 0.5 : 0.9 }, cut) {
  const ctx = await browser.newContext(), page = await ctx.newPage(), home = new URL(url);
  /* the check is not a visitor: no analytics */
  await ctx.route(/posthog|\/ingest\/|google-analytics|googletagmanager|cloudflareinsights/, (r) => r.abort());
  let seen;
  page.on('requestfailed', (r) => { const u = new URL(r.url()); if (r.resourceType() !== 'document' && !/^\/(api|ingest|cdn-cgi)\//.test(u.pathname) && (u.origin === home.origin || u.href.includes('/lib/dawn-'))) seen?.failed.push(u.pathname); });
  page.on('pageerror', (e) => seen?.errors.push(e.message.split('\n')[0]));
  const look = async (u) => {
    seen = { page: new URL(u).pathname, failed: [], errors: [] };
    try {
      await page.goto(u, { waitUntil: 'load', timeout: 30000 }); await page.waitForTimeout(700);
      return Object.assign(seen, await page.evaluate(() => ({ title: document.title, text: document.body.innerText.trim().length, notSaved: !!document.querySelector('[data-dawn-offline="not-saved"]') })));
    } catch (e) { return { ...seen, error: e.message.split('\n')[0].replace(/^page\.goto: /, '').replace(/ at http.*/, '') }; }
  };
  try {
    const res = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    if (res?.status() === 403 && res.headers()['cf-mitigated'] === 'challenge') throw new Blocked();
    /* dawn-offline leaves a stamp when everything is saved; any other service worker gets 30 s to take over (OpenMusic saves 427 files first) */
    const saved = own ? (await page.waitForTimeout(3000), await page.evaluate(async () => { for (let i = 0; i < 108 && (await navigator.serviceWorker.getRegistrations()).length && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 250)); }).catch(() => {}), null)
      : await page.evaluate(async () => { for (let i = 0; i < 60; i++) { const s = await caches.match('/__dawn-offline-saved'); if (s && navigator.serviceWorker.controller) return s.json(); await new Promise((r) => setTimeout(r, 250)); } return null; }).catch(() => null);
    const on = await look(url), listed = own || !saved ? [] : await page.evaluate(async () => { const c = await caches.open('dawn-offline-v1'), out = []; for (const r of await c.keys()) if (/text\/html/.test((await c.match(r)).headers.get('content-type'))) out.push(r.url); return out; });
    await cut(ctx);
    const bad = []; if (!own && !saved) bad.push('no Dawn Offline service worker finished saving the site in 15 s'); for (const m of saved?.missed || []) bad.push(`could not be saved: ${m}`);
    /* prove the network is really gone for the service worker too, or every pass below is worthless */
    for (const sw of ctx.serviceWorkers()) if (await sw.evaluate(() => fetch('/robots.txt?cut=' + Math.random(), { cache: 'no-store' }).then(() => true, () => false))) throw new Error('the network was not cut for the service worker: nothing proven');
    /* an app with its own service worker also shows live shelves, which are rightly absent offline */
    bad.push(...faults(on, await look(url), share));
    for (const u of listed) if (new URL(u).pathname !== home.pathname) bad.push(...faults(null, await look(u)));
    return { bad, pages: 1 + listed.filter((u) => new URL(u).pathname !== home.pathname).length };
  } finally { ctx.close().catch(() => {}); }
}

const failed = [];
if (args[0] === '--local') {
  const server = await serve(path.resolve(args[1]));
  const { bad, pages } = await within(180000, visit(`http://localhost:${server.address().port}/`, {}, async (ctx) => { await ctx.setOffline(true); server.closeAllConnections(); await new Promise((r) => server.close(r)); }));
  for (const b of bad) console.log('FAIL ' + b);
  if (bad.length) failed.push(...bad); else console.log(`ok   ${args[1]}: ${pages} page(s) open offline`);
} else {
  const shelf = JSON.parse(fs.readFileSync(path.join(ROOT, 'products.json'), 'utf8')).products.filter((p) => p.slug.startsWith('open') && p.status !== 'gelled' && p.url);
  for (const s of Object.keys({ ...FLEET.adopted, ...FLEET.stated, ...FLEET.pending })) if (!shelf.some((p) => p.slug === s)) { failed.push(`${s}: in fleet.json but not an Open product on the shelf`); console.log('FAIL ' + failed.at(-1)); }
  const queue = shelf.filter((p) => !args.length || args.includes(p.slug));
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let p; (p = queue.shift());) {
      let bad, pages = 0;
      for (let tries = 1; ; tries++) {
        try { ({ bad, pages } = await within(120000, visit(p.url, FLEET.adopted[p.slug] || { own: true }, (ctx) => ctx.setOffline(true)))); } catch (e) {
          if (e instanceof Blocked) { bad = null; break; }
          bad = [`did not load: ${String(e.message).split('\n')[0]}`];
        }
        if (!bad.length || tries === 2 || !FLEET.adopted[p.slug]) break; /* one slow network is not a broken site */
      }
      if (!bad) { const m = `BLOCKED ${p.slug}: Cloudflare challenged this machine, so nothing was checked; run it from another one`; console.log(`${m}\n::warning title=dawn-offline fleet-check::${m}`); continue; }
      const v = verdict(p.slug, bad); console.log((v.ok ? 'ok   ' : 'FAIL ') + v.msg + (v.ok && pages > 1 ? ` (${pages} pages)` : '')); if (!v.ok) failed.push(v.msg);
    }
  }));
  if (failed.length) console.log(`::error title=dawn-offline fleet-check::${failed.join('%0A')}`);
}
await within(10000, browser.close()).catch(() => {});
process.exit(failed.length ? 1 : 0);
