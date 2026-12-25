// Seam test: what the admin pages show. The analytics summary is computed from two other products'
// databases, and the pages print text strangers typed (song titles, buyer emails) next to refund
// buttons - so that text must never run as HTML.
// play_events / like_events / download_events / users are created here with only the columns the
// queries name: their real schema lives in the OpenMusic repo and is NOT checked by this test.
// Run: node workers/dawn-admin/admin-pages.test.mjs   (Node >= 22.13, node:sqlite)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { worker, makeD1 } from './test-harness.mjs';

globalThis.fetch = async (url) => { throw new Error('unexpected network call in test: ' + url); };

const db = (sql) => { const d = makeD1(); d._db.exec(sql); return d; };
const PLAYS = 'CREATE TABLE play_events (song_id, title, artist, source, country, platform, device_type, anon_id, played_at);';
const ACCOUNTS = `CREATE TABLE users (id, email);
  CREATE TABLE like_events (user_id, anon_id, song_id, title, artist, source, action, liked_at);
  CREATE TABLE download_events (user_id, anon_id, song_id, title, artist, source, bytes, downloaded_at);`;
const play = (song, anon, when) => `INSERT INTO play_events VALUES ('${song}', '${song}', 'A', 'yt', 'CA', 'web', 'phone', '${anon}', date('now', '${when}') || 'T10:00:00Z');`;

const SESSION = '__ds_admin=tok';
function env(extra) {
  const DB = makeD1();
  DB._db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)')
    .run(createHash('sha256').update('session:tok').digest('hex'), 'admin@example.test', Date.now() + 1e9, 0);
  return { DB, ...extra };
}
const get = (e, path, cookie = SESSION) => worker.fetch(new Request('https://dawnstudio.app' + path, { headers: cookie ? { cookie } : {} }), e);

// Run a page's own script against canned API replies; returns what it wrote into each element.
async function render(path, replies) {
  const page = await (await get(env(), path)).text();
  const els = {}, seen = [];
  const el = () => ({ innerHTML: '', textContent: '', value: '', className: '', classList: { toggle() {}, add() {}, remove() {} }, querySelectorAll: () => [] });
  const document = { getElementById: (id) => (els[id] ||= el()), querySelectorAll: () => [] };
  const fetch = async (url) => { seen.push(url); return { ok: true, json: async () => replies[url.split('?')[0]] ?? {} }; };
  const ctx = vm.createContext({ document, fetch, location: {}, confirm: () => false, alert() {} });
  for (const m of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], ctx);
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  return { ctx, els, seen, page };
}
const EVIL = `<img src=x onerror="alert('x')">`;
function assertShownAsText(els, ids) {
  for (const [id, e] of Object.entries(els)) assert.ok(!e.innerHTML.includes('<img'), `#${id} would run the text as HTML`);
  for (const id of ids) assert.match(els[id].innerHTML, /&lt;img/, `#${id} should show the text`);
}

let failed = 0;
const t = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
};

await t('analytics: totals count every play, the 30-day numbers only recent ones, users once each', async () => {
  const ANALYTICS_DB = db(PLAYS + play('hit', 'u1', '-1 day') + play('hit', 'u1', '-1 day') + play('hit', 'u2', '-2 days') + play('old', 'u3', '-60 days'));
  const r = await get(env({ ANALYTICS_DB }), '/admin/api/analytics/summary');
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.deepEqual([d.totals, d.totals30], [{ plays: 4, users: 3 }, { plays: 3, users: 2 }]);
  assert.deepEqual(d.days.map((x) => [x.plays, x.users]), [[1, 1], [2, 1]]);
  assert.deepEqual(d.topSongs.map((x) => [x.title, x.plays]), [['hit', 3], ['old', 1]]);
});

await t('analytics: likes, unlikes and downloads are counted apart, and named by signed-in email', async () => {
  const ACCOUNTS_DB = db(ACCOUNTS + `INSERT INTO users VALUES ('1', 'fan@example.test');
    INSERT INTO like_events VALUES ('1','a','s','S','A','yt','like',date('now')), (NULL,'b','s','S','A','yt','like',date('now')), ('1','a','s','S','A','yt','unlike',date('now'));
    INSERT INTO download_events VALUES ('1','a','s','S','A','yt',100,date('now')), ('1','a','s','S','A','yt',50,date('now'));`);
  const { likes } = await (await get(env({ ANALYTICS_DB: db(PLAYS), ACCOUNTS_DB }), '/admin/api/analytics/summary')).json();
  assert.deepEqual([likes.likeTotals.likes, likes.likeTotals.unlikes, likes.dlTotals.downloads, likes.dlTotals.bytes], [2, 1, 2, 150]);
  assert.deepEqual(likes.topLikeUsers, [{ email: 'fan@example.test', likes: 1 }]);
  assert.deepEqual(likes.topDlUsers, [{ email: 'fan@example.test', downloads: 2, bytes: 150 }]);
});

await t('analytics: without the accounts database the plays still show', async () => {
  const d = await (await get(env({ ANALYTICS_DB: db(PLAYS + play('s', 'u', '-1 day')) }), '/admin/api/analytics/summary')).json();
  assert.deepEqual([d.totals.plays, d.likes], [1, null]);
});

await t('analytics: a missing or changed database is reported as an error, not as zero plays', async () => {
  for (const e of [env(), env({ ANALYTICS_DB: makeD1() })]) {
    const r = await get(e, '/admin/api/analytics/summary');
    assert.equal(r.status, 500);
    assert.ok((await r.json()).error);
  }
});

await t('/admin prefix: signed out goes to /admin/login; signed-in pages call the API under /admin', async () => {
  for (const p of ['/admin', '/admin/analytics', '/admin/spends']) {
    const out = await get(env(), p, null);
    assert.deepEqual([out.status, out.headers.get('location')], [302, '/admin/login'], p);
    const { seen } = await render(p, {});
    assert.ok(seen.length && seen.every((u) => u.startsWith('/admin/api/')), `${p} called ${seen}`);
  }
  assert.equal((await get(env(), '/admin/login', null)).status, 200);
});

await t('analytics page: song titles, countries and emails are shown as text, never run', async () => {
  const row = { title: EVIL, artist: EVIL, source: EVIL, country: EVIL, platform: EVIL, device_type: EVIL, email: EVIL, day: '2026-01-01', plays: 1, users: 1, likes: 1, downloads: 1, bytes: 1 };
  const { els } = await render('/admin/analytics', { '/admin/api/analytics/summary': {
    totals: row, totals30: row, days: [row], topSongs: [row], bySource: [row], byCountry: [row], byPlatform: [row], byDevice: [row],
    likes: { likeDays: [row], dlDays: [row], likeTotals: row, dlTotals: row, topLiked: [row], topDownloaded: [row], topLikeUsers: [row], topDlUsers: [row] } } });
  assertShownAsText(els, ['topsongs', 'bysource', 'bycountry', 'byplatform', 'bydevice', 'topliked', 'topdl', 'topusers', 'topdlusers']);
});

await t('dashboard: buyer emails, sale ids, product names and key notes are shown as text, never run', async () => {
  const { els, ctx } = await render('/admin', {
    '/admin/api/apps': { apps: [{ id: 'a', name: 'A', desc: 'd' }], gumroad: { connected: true, apps: [{ id: 'a', product: { name: EVIL } }] } },
    '/admin/api/keys': { keys: [{ id: 'k1', key: 'DS-1', label: EVIL, app: EVIL, notes: EVIL, status: 'active' }] },
    '/admin/api/gumroad/status': { connected: true },
    '/admin/api/gumroad/products': { products: [{ id: 'p"1', name: EVIL, permalink: EVIL }] },
    '/admin/api/gumroad/sales': { sales: [{ id: EVIL, email: EVIL, price_cents: 500, created_at: EVIL }] },
  });
  await ctx.loadSales('p1');
  assertShownAsText(els, ['apps', 'keys', 'gprods', 'gsales']);
});

await t('spends page: a vendor name and note are shown as text, never run', async () => {
  const row = { id: 'r1', vendor: EVIL, amount: 1, currency: EVIL, cadence: EVIL, status: 'active', category: EVIL, last_charged: EVIL, next_renewal: EVIL, notes: EVIL, spent_on: EVIL, subject: EVIL };
  const { els } = await render('/admin/spends', { '/admin/api/spends': { recurring: [row], oneoff: [row] } });
  assertShownAsText(els, ['summary', 'rec', 'one']);
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
