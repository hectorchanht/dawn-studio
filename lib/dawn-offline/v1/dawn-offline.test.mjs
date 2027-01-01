#!/usr/bin/env node
/* Seam tests for Dawn Offline v1: runs the built service worker against a fake network and a fake cache, and fails when
 * a page would not open offline, an old page would be served online, or a visitor would meet a silent failure.
 * Run: node --test lib/dawn-offline/v1/dawn-offline.test.mjs      (a real browser: fleet-check.mjs --local <repo>)
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const SITE = 'https://x.test', LIB = 'https://dawnstudio.app/lib/dawn-lang/v1/dawn-lang.js';

function worker(list, net) {
  const on = {}, store = new Map(), asked = [];
  const href = (r) => new URL(typeof r === 'string' ? r : r.url, SITE).href;
  const cache = {
    put: async (r, res) => { store.set(href(r), { status: res.status, headers: [...res.headers], body: await res.text() }); },
    match: async (r) => { const h = store.get(href(r)); return h && new Response(h.body, { status: h.status, headers: h.headers }); },
    keys: async () => [...store.keys()].map((url) => ({ url })), delete: async (r) => store.delete(href(r)),
  };
  class Req { constructor(r, o = {}) { Object.assign(this, { url: href(r), method: 'GET', mode: 'cors', destination: '', headers: new Headers() }, typeof r === 'object' && { mode: r.mode, destination: r.destination }, o); } clone() { return this; } }
  const ctx = {
    console: { ...console, warn() {} }, URL, Response, Headers, Request: Req, setTimeout, clearTimeout, Promise, Date, Map, Set, JSON,
    location: new URL(SITE + '/sw.js'), registration: { scope: SITE + '/' }, caches: { open: async () => cache, match: cache.match },
    fetch: async (r) => { asked.push(r); const a = ctx.net?.[href(r)]; if (!ctx.net) throw new TypeError('offline'); return typeof a === 'function' ? a() : a === undefined ? new Response('no', { status: 404 }) : new Response(a); },
    addEventListener: (t, f) => { (on[t] ||= []).push(f); }, skipWaiting: async () => {}, clients: { claim: async () => {} },
    FetchEvent: class {}, ExtendableEvent: class {}, DAWN_OFFLINE: list, net,
  };
  ctx.self = ctx; ctx.globalThis = ctx;
  vm.runInNewContext(read('dawn-offline-sw.js'), ctx);
  const fire = async (type, init = {}) => {
    const waits = []; let answer;
    const e = Object.assign(new ctx.FetchEvent(), init, { waitUntil: (p) => waits.push(p), respondWith: (p) => { answer = p; } });
    for (const f of on[type] || []) f(e);
    const res = await answer; for (let i = 0; i < waits.length; i++) await waits[i];
    return res;
  };
  return { ctx, store, asked, fire, start: async () => { await fire('install'); await fire('activate'); },
    open: (p) => fire('fetch', { request: new Req(SITE + p, { mode: 'navigate', destination: 'document' }) }),
    get: (u, o) => fire('fetch', { request: new Req(u, o) }) };
}
const NET = { [SITE + '/']: 'home 1', [SITE + '/about']: 'about 1', [SITE + '/a.js']: 'js 1', [SITE + '/d.json']: '{}', [LIB]: 'lang 1' };
const LIST = ['/', '/about', '/a.js', '/d.json', LIB];
const text = async (r) => (await r).text();

test('the built file is built from this source', () => {
  const hash = createHash('sha256').update(readFileSync(new URL('src/sw.js', import.meta.url))).digest('hex').slice(0, 16);
  assert.ok(read('dawn-offline-sw.js').split('\n')[0].includes(hash), 'src/sw.js changed: run build.mjs (see its header)');
});
test('after one visit every listed page, script and data file opens offline', async () => {
  const w = worker(LIST, { ...NET }); await w.start(); w.ctx.net = null;
  assert.equal(await text(w.open('/')), 'home 1');
  assert.equal(await text(w.open('/about')), 'about 1', 'a page nobody opened yet');
  assert.equal(await text(w.open('/?lang=zh')), 'home 1', 'a query is the same page');
  assert.equal(await text(w.open('/about.html')), 'about 1', 'a spelling the host redirects');
  assert.equal(await text(w.get(SITE + '/a.js', { mode: 'no-cors', destination: 'script' })), 'js 1');
  assert.equal(await text(w.get(SITE + '/d.json')), '{}');
  assert.equal(await text(w.get(LIB, { mode: 'no-cors', destination: 'script' })), 'lang 1');
});
test('online, the network wins: a new version is never hidden by the saved one', async () => {
  const w = worker(LIST, { ...NET }); await w.start(); w.ctx.net[SITE + '/'] = 'home 2';
  assert.equal(await text(w.open('/')), 'home 2'); w.ctx.net = null;
  assert.equal(await text(w.open('/')), 'home 2', 'and the new version is the one saved');
});
test('a page that was not saved says so, in both languages', async () => {
  const w = worker(LIST, { ...NET }); await w.start(); w.ctx.net = null;
  const r = await w.open('/never'), body = await r.text();
  assert.equal(r.status, 503); assert.match(body, /data-dawn-offline="not-saved"/); assert.match(body, /You are offline/); assert.match(body, /目前離線/);
});
test('one missing file does not stop the rest; a missing home page does', async () => {
  const some = { ...NET }; delete some[SITE + '/a.js'];
  const w = worker(LIST, some); await w.start(); w.ctx.net = null;
  assert.equal(await text(w.open('/about')), 'about 1');
  const none = { ...NET }; delete none[SITE + '/'];
  await assert.rejects(worker(LIST, none).start(), /home page could not be saved/);
});
test('an error answer never replaces a good saved copy', async () => {
  const w = worker(LIST, { ...NET }); await w.start(); w.ctx.net[SITE + '/'] = () => new Response('down', { status: 502 });
  assert.equal((await w.open('/')).status, 502); w.ctx.net = null;
  assert.equal(await text(w.open('/')), 'home 1');
});
test('a home page served under the name of a script is not saved as the script', async () => {
  const soft = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
  const w = worker(LIST, { ...NET }); await w.start(); w.ctx.net[SITE + '/a.js'] = soft;
  await w.get(SITE + '/a.js', { mode: 'no-cors', destination: 'script' }); w.ctx.net = null;
  assert.equal(await text(w.get(SITE + '/a.js', { mode: 'no-cors', destination: 'script' })), 'js 1');
  const first = worker(LIST, { ...NET, [SITE + '/a.js']: soft }); await first.start();
  assert.ok(!first.store.has(SITE + '/a.js')); assert.ok(first.store.has(SITE + '/about'));
});
test('the site is saved again after a day, not on every page', async () => {
  const w = worker(LIST, { ...NET }); await w.start(); const n = w.asked.length;
  await w.open('/'); assert.equal(w.asked.length, n + 1);
  w.store.get(SITE + '/__dawn-offline-saved').body = JSON.stringify({ at: 0 }); w.ctx.net[SITE + '/about'] = 'about 2';
  await w.open('/'); w.ctx.net = null;
  assert.equal(await text(w.open('/about')), 'about 2');
});
test('a file the site no longer has is dropped', async () => {
  const w = worker(LIST, { ...NET }); w.store.set(SITE + '/old.js', { status: 200, headers: [], body: 'x' }); await w.start();
  assert.ok(!w.store.has(SITE + '/old.js'));
});
test('posts, other origins and unlisted data calls are left alone', async () => {
  const w = worker(LIST, { ...NET }); await w.start();
  for (const [u, o] of [[SITE + '/', { method: 'POST' }], ['https://else.test/x.js', { destination: 'script' }], [SITE + '/api/me', {}]]) assert.equal(await w.get(u, o), undefined, u);
});
