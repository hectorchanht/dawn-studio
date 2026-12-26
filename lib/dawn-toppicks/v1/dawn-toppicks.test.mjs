// Seam suite for lib/dawn-toppicks. Run: node --test lib/dawn-toppicks/v1/dawn-toppicks.test.mjs (Node 24+)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Bundlers resolve "./core" to core.ts; plain Node needs the extension.
registerHooks({ resolve: (s, c, next) => next(/^\.\/\w+$/.test(s) ? s + '.ts' : s, c) });
const { cacheApiStore, FAIL_TTL, topPick } = await import('./core.ts');
const { fetchSpaceflightNews, mergeNews, snapiUrl } = await import('./spaceflightNews.ts');
const { fetchPixabayImages, PIXABAY_TTL } = await import('./pixabay.ts');

const reply = (body, status = 200) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const hang = () => new Promise(() => {});
const boom = async () => { throw new TypeError('offline'); };
const article = (o = {}) => ({ id: 1, title: 'Falcon 9 launches', url: 'https://news.example/a', news_site: 'Example', summary: 's', image_url: 'https://news.example/a.jpg', published_at: '2026-12-26T10:00:00Z', ...o });
const hit = (o = {}) => ({ id: 7, pageURL: 'https://pixabay.com/photos/x-7/', previewURL: 'https://cdn.pixabay.com/p.jpg', webformatURL: 'https://pixabay.com/get/w.jpg', webformatWidth: 640, webformatHeight: 400, user: 'ann', tags: 'rocket', ...o });

// A Cache like Cloudflare's: the key is the URL without its fragment, and max-age is honoured.
function edgeCache() {
  const m = new Map(), key = (r) => r.url.split('#')[0];
  const c = {
    clock: 0, puts: [],
    async match(r) { const e = m.get(key(r)); return e && e.until > c.clock ? new Response(e.body) : undefined; },
    async put(r, res) {
      const ttl = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control'))[1]);
      c.puts.push({ url: r.url, ttl }); m.set(key(r), { body: await res.text(), until: c.clock + ttl });
    },
  };
  return c;
}
const pick = (cache, load) => topPick({ source: 's', key: 'https://x.example/__toppicks/a/v1', ttl: 1800, staleTtl: 604800, load, store: cacheApiStore(cache), now: () => new Date('2026-12-26T00:00:00Z') });
const good = (v) => async () => ({ ok: true, items: [v] });
const bad = (reason) => async () => ({ ok: false, reason });

test('ladder: fresh, cached, refetched after the TTL, then last-good, then fallback', async () => {
  const c = edgeCache();
  assert.deepEqual(await pick(c, good(1)), { source: 's', status: 'fresh', items: [1], fetchedAt: '2026-12-26T00:00:00.000Z' });
  assert.deepEqual(c.puts.map((p) => p.ttl).sort((a, b) => a - b), [1800, 604800]);
  c.clock = 1799;
  assert.deepEqual((await pick(c, good(2))).items, [1], 'served from cache');
  c.clock = 1800;
  assert.deepEqual((await pick(c, good(2))).items, [2], 'the week-long copy must not stand in for the fresh one');
  c.clock = 3600;
  const stale = await pick(c, bad('timeout'));
  assert.deepEqual([stale.status, stale.reason, stale.items], ['stale', 'timeout', [2]]);
  c.clock += FAIL_TTL;
  assert.equal((await pick(c, bad('http'))).status, 'stale', 'a second failure still finds the last-good copy');
  c.clock = 1800 + 604800;
  const none = await pick(c, bad('rate-limited'));
  assert.deepEqual([none.status, none.reason, none.items, none.fetchedAt], ['fallback', 'rate-limited', [], null]);
});

test('a failure is remembered for FAIL_TTL, not for good', async () => {
  const c = edgeCache(); let calls = 0;
  const load = async () => { calls++; return { ok: false, reason: 'http' }; };
  await pick(c, load); await pick(c, load);
  assert.equal(calls, 1);
  c.clock = FAIL_TTL;
  await pick(c, load);
  assert.equal(calls, 2);
});

test('a loader that throws and a cache that throws still answer', async () => {
  assert.equal((await pick(edgeCache(), boom)).reason, 'network');
  const broken = { match: boom, put: boom };
  assert.equal((await pick(broken, good(1))).status, 'fresh');
});

for (const [name, call, ok] of [
  ['spaceflight', (fetchImpl) => fetchSpaceflightNews({}, { fetchImpl, timeoutMs: 20 }), { results: [article()] }],
  ['pixabay', (fetchImpl) => fetchPixabayImages('KEY', { q: 'rocket' }, { fetchImpl, timeoutMs: 20 }), { hits: [hit()] }],
]) {
  test(`${name}: success and every failure reason`, async () => {
    const empty = Object.fromEntries(Object.keys(ok).map((k) => [k, []]));
    assert.equal((await call(reply(ok))).items.length, 1);
    for (const [impl, reason] of [[hang, 'timeout'], [reply('', 429), 'rate-limited'], [reply('', 500), 'http'], [boom, 'network'], [reply('<html>'), 'bad-response'], [reply({}), 'bad-response'], [reply(empty), 'empty']]) {
      assert.deepEqual(await call(impl), { ok: false, reason });
    }
  });
}

test('spaceflight: unsafe or broken articles are dropped, the word filter is local', async () => {
  const results = [article({ url: 'javascript:alert(1)' }), article({ title: ' ' }), article({ published_at: 'x' }), article({ id: 2, title: 'Aaron speaks' }), article({ id: 3, title: 'AARO speaks' })];
  const got = await fetchSpaceflightNews({ titleAny: ['AARO'], match: /\bAARO\b/ }, { fetchImpl: reply({ results }) });
  assert.deepEqual(got.items.map((i) => i.id), ['snapi:3']);
  assert.match(snapiUrl({ limit: 6 }), /\?limit=6&ordering=-published_at$/);
  assert.deepEqual(mergeNews(got.items, [...got.items, { ...got.items[0], id: 'n', url: 'https://b.example' }], 5).length, 2);
});

test('pixabay: no key means no call; 24h term; credit fields kept', async () => {
  let called = false;
  assert.deepEqual(await fetchPixabayImages(undefined, { q: 'rocket' }, { fetchImpl: async () => { called = true; } }), { ok: false, reason: 'no-key' });
  assert.equal(called, false);
  assert.equal(PIXABAY_TTL, 86400);
  const { items } = await fetchPixabayImages('KEY', { q: 'rocket' }, { fetchImpl: reply({ hits: [hit(), hit({ pageURL: 'http://x' })] }) });
  assert.deepEqual([items.length, items[0].user, items[0].pageUrl], [1, 'ann', 'https://pixabay.com/photos/x-7/']);
});
