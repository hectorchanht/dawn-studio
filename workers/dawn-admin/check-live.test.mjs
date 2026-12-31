// Seam test of the admin live gate: it must go red when the portal is down or open, and when OpenMusic
// changes a table the analytics page reads. A gate that stays green then would hide the break.
// Run: node workers/dawn-admin/check-live.test.mjs   (Node >= 22.13, node:sqlite)
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import seam from '../../scripts/seam-test.cjs';
import { analyticsQueries, compileOnly, portalErrors } from './check-live.mjs';
import { makeD1, src, worker } from './test-harness.mjs';

const { t, finish } = seam.seamTests();

// The real Worker behind a local port; `patch` changes one reply.
async function errorsWith(patch) {
  const env = { DB: makeD1() };
  const server = createServer(async (req, res) => {
    const r = patch(req) || await worker.fetch(new Request('https://dawnstudio.app' + req.url, { headers: req.headers.cookie ? { cookie: req.headers.cookie } : {} }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try { return await portalErrors(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); server.close(); }
}
const on = (path, reply) => (req) => (req.url === path ? reply() : null);

await t('the real Worker passes', async () => assert.deepEqual(await errorsWith(() => null), []));
await t('a route open to strangers fails, whichever it is', async () => {
  for (const p of ['/admin/api/gumroad/sales', '/admin/api/analytics/summary', '/admin/api/keys']) {
    const bad = await errorsWith(on(p, () => new Response('{}')));
    assert.ok(bad.length === 1 && bad[0].includes(p), `${p}: ${bad}`);
  }
});
await t('a sign-in page that errors, or answers 200 with something else, fails', async () => {
  assert.equal((await errorsWith(on('/admin/login', () => new Response('x', { status: 500 })))).length, 1);
  assert.equal((await errorsWith(on('/admin/login', () => new Response('<h1>Dawn Studio</h1>')))).length, 1);
});
await t('a broken cookie that crashes the Worker fails', async () => {
  const bad = await errorsWith((req) => (req.headers.cookie ? new Response('x', { status: 500 }) : null));
  assert.deepEqual(bad, ['a broken cookie must be 401: /admin/api/spends answered 500']);
});
await t('an unreachable site fails', async () => assert.ok((await portalErrors('http://127.0.0.1:1')).length > 1));

// Columns as OpenMusic has them; the live check asks the real databases.
const TABLES = {
  'openmusic-analytics': 'CREATE TABLE play_events (song_id, title, artist, source, country, platform, device_type, anon_id, played_at);',
  'openmusic-accounts': `CREATE TABLE users (id, email);
    CREATE TABLE like_events (user_id, anon_id, song_id, title, artist, source, action, liked_at);
    CREATE TABLE download_events (user_id, anon_id, song_id, title, artist, source, bytes, downloaded_at);`,
};
const compile = (tables, queries) => { const db = new DatabaseSync(':memory:'); db.exec(tables); for (const q of queries) db.prepare(compileOnly([q])).all(); };

await t('every analytics query is read from the source and compiles on the known tables', () => {
  const q = analyticsQueries(src);
  assert.ok(q['openmusic-analytics'].length >= 8 && q['openmusic-accounts'].length >= 8);
  for (const db in TABLES) compile(TABLES[db], q[db]);
});
await t('a column or table renamed in OpenMusic fails', () => {
  const q = analyticsQueries(src);
  for (const [db, word] of [['openmusic-analytics', 'device_type'], ['openmusic-analytics', 'play_events'], ['openmusic-accounts', 'bytes'], ['openmusic-accounts', 'email']]) {
    assert.throws(() => compile(TABLES[db].replaceAll(word, word + '_v2'), q[db]), /no such/, word);
  }
});
await t('a query the reader cannot see stops the check instead of being skipped', () => {
  assert.throws(() => analyticsQueries(src.replace('async function handleAnalyticsSummary(env: Env): Promise<Response> {', "$&\n  env.DB.prepare('SELECT 1');")), /every analytics query/);
});

finish();
