// Seam test: what a signed-in admin can do with money and keys, through the Worker's fetch().
// auth-flow.test.mjs covers who gets in; this covers the Gumroad token / sales / refund proxy,
// license-key revoke and delete, and the spends ledger. No network: Gumroad is a fake fetch
// that records every request.
// Run: node workers/dawn-admin/money-routes.test.mjs   (Node >= 22.13, node:sqlite)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { worker, makeD1 } from './test-harness.mjs';

const GUM = 'https://api.gumroad.com/v2';
let gumCalls = [];
let gumReply = () => ({ status: 200, body: { success: true } });
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).startsWith(GUM)) throw new Error('unexpected network call in test: ' + url);
  const c = { path: String(url).slice(GUM.length), method: init.method || 'GET', auth: new Headers(init.headers).get('authorization') };
  gumCalls.push(c);
  const r = gumReply(c);
  return new Response(JSON.stringify(r.body), { status: r.status });
};

// Signed-in env: the session row is written directly, the sign-in itself is auth-flow's job.
function signedIn() {
  gumCalls = [];
  gumReply = () => ({ status: 200, body: { success: true } });
  const DB = makeD1();
  const hash = createHash('sha256').update('session:tok').digest('hex');
  DB._db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(hash, 'admin@example.test', Date.now() + 1e9, Date.now());
  const call = async (method, path, body) => {
    const r = await worker.fetch(new Request('https://admin.example.test' + path, {
      method, headers: { cookie: '__ds_admin=tok' },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }), { DB });
    return { status: r.status, body: await r.json() };
  };
  const token = () => DB._db.prepare("SELECT value FROM settings WHERE key = 'gumroad_token'").get()?.value;
  const connect = () => DB._db.prepare("INSERT INTO settings VALUES ('gumroad_token', 'gum-secret', 0)").run();
  return { call, token, connect };
}

let failed = 0;
let knownOpen = 0;
// known: a bug reported but not yet fixed in src/index.ts. Prints BUG without failing the run.
const t = async (name, fn, { known = false } = {}) => {
  try {
    await fn();
    console.log(known ? `ok   ${name} (known bug now passes - drop the known flag)` : `ok   ${name}`);
  } catch (e) {
    if (known) { knownOpen++; console.log(`BUG  ${name}\n     ${e.message}`); return; }
    failed++; console.log(`FAIL ${name}\n     ${e.message}`);
  }
};

// ---------------- Gumroad token ----------------
await t('token: stored only after Gumroad accepts it, and never sent back to the browser', async () => {
  const { call, token } = signedIn();
  gumReply = () => ({ status: 401, body: { success: false } });
  assert.equal((await call('POST', '/api/gumroad/token', { token: 'bad' })).status, 400);
  assert.equal(token(), undefined);
  gumReply = () => ({ status: 200, body: { success: true, products: [] } });
  const ok = await call('POST', '/api/gumroad/token', { token: '  good-secret ' });
  assert.equal(ok.status, 200);
  assert.equal(token(), 'good-secret');
  assert.equal(gumCalls.at(-1).auth, 'Bearer good-secret');
  const status = await call('GET', '/api/gumroad/status');
  assert.deepEqual(status.body, { connected: true });
  assert.ok(!JSON.stringify([ok.body, status.body]).includes('good-secret'));
});

await t('token: a rejected replacement keeps the working token; disconnect removes it', async () => {
  const { call, token, connect } = signedIn();
  connect();
  gumReply = () => ({ status: 200, body: { success: false } }); // Gumroad can say no with HTTP 200
  assert.equal((await call('POST', '/api/gumroad/token', { token: 'bad' })).status, 400);
  assert.equal(token(), 'gum-secret');
  assert.equal((await call('DELETE', '/api/gumroad/token')).status, 200);
  assert.equal(token(), undefined);
  assert.deepEqual((await call('GET', '/api/gumroad/status')).body, { connected: false });
});

// ---------------- refund ----------------
await t('refund: exactly one PUT, for exactly the sale asked for', async () => {
  const { call, connect } = signedIn();
  connect();
  assert.equal((await call('POST', '/api/gumroad/refund', { sale_id: ' S1== ' })).status, 200);
  assert.deepEqual(gumCalls, [{ path: '/sales/S1%3D%3D/refund', method: 'PUT', auth: 'Bearer gum-secret' }]);
});

await t('refund: a sale_id cannot escape into another Gumroad path', async () => {
  const { call, connect } = signedIn();
  connect();
  await call('POST', '/api/gumroad/refund', { sale_id: 'a/../../products/p1?x=' });
  assert.equal(gumCalls.length, 1);
  assert.match(gumCalls[0].path, /^\/sales\/[^/?]+\/refund$/);
});

await t('refund: blank id, broken JSON and no Gumroad token never reach Gumroad', async () => {
  const { call, connect } = signedIn();
  assert.equal((await call('POST', '/api/gumroad/refund', { sale_id: 'S1' })).status, 409);
  connect();
  assert.equal((await call('POST', '/api/gumroad/refund', { sale_id: '  ' })).status, 400);
  assert.equal((await call('POST', '/api/gumroad/refund', '{nope')).status, 400);
  assert.equal((await call('GET', '/api/gumroad/refund')).status, 404);
  assert.equal(gumCalls.length, 0);
});

await t('refund: a refusal is reported as a failure, even when Gumroad answers HTTP 200', async () => {
  const { call, connect } = signedIn();
  connect();
  gumReply = () => ({ status: 200, body: { success: false, message: 'Already refunded' } });
  const r = await call('POST', '/api/gumroad/refund', { sale_id: 'S1' });
  assert.equal(r.status, 502);
  assert.equal(r.body.error, 'Already refunded');
});

// ---------------- sales ----------------
await t('sales: product filter and page key are passed on, encoded', async () => {
  const { call, connect } = signedIn();
  connect();
  await call('GET', '/api/gumroad/sales?product_id=p%261&page_key=k%3D2');
  const q = new URL('https://x' + gumCalls[0].path);
  assert.equal(q.pathname, '/sales');
  assert.equal(q.searchParams.get('product_id'), 'p&1');
  assert.equal(q.searchParams.get('page_key'), 'k=2');
});

await t('apps: each product is matched to its own app; a Gumroad outage still lists the apps', async () => {
  const { call, connect } = signedIn();
  connect();
  gumReply = () => ({ status: 200, body: { success: true, products: [{ id: 'p9', name: 'Clip tip', permalink: 'clipbin-tip', price_cents: 500 }] } });
  const ok = (await call('GET', '/api/apps')).body;
  assert.deepEqual(ok.gumroad.apps.filter((a) => a.product).map((a) => [a.id, a.product.id]), [['clipbin', 'p9']]);
  gumReply = () => ({ status: 500, body: {} });
  const down = await call('GET', '/api/apps');
  assert.equal(down.status, 200);
  assert.equal(down.body.gumroad.connected, false);
  assert.equal(down.body.apps.length, ok.apps.length);
});

// ---------------- license keys ----------------
await t('keys: revoke and delete touch only the key named; revoke keeps its label and notes', async () => {
  const { call } = signedIn();
  const a = (await call('POST', '/api/keys', { app: 'clipbin', label: 'A', notes: 'n' })).body;
  const b = (await call('POST', '/api/keys', { app: 'holdr', label: 'B' })).body;
  await call('PATCH', `/api/keys/${a.id}`, { status: 'revoked' });
  const by = Object.fromEntries((await call('GET', '/api/keys')).body.keys.map((k) => [k.id, k]));
  assert.deepEqual([by[a.id].status, by[a.id].label, by[a.id].notes], ['revoked', 'A', 'n']);
  assert.equal(by[b.id].status, 'active');
  await call('DELETE', `/api/keys/${a.id}`);
  assert.deepEqual((await call('GET', '/api/keys')).body.keys.map((k) => k.id), [b.id]);
});

// ---------------- spends ----------------
await t('spends: an empty ledger stays empty - the source carries no rows of its own', async () => {
  const { call } = signedIn();
  assert.deepEqual((await call('GET', '/api/spends')).body, { recurring: [], oneoff: [] });
});

await t('spends: rows already in the database are listed, unchanged on every load', async () => {
  const { call } = signedIn();
  await call('POST', '/api/spends/recurring', { vendor: 'R', amount: 3 });
  await call('POST', '/api/spends/oneoff', { vendor: 'O', amount: 4 });
  const one = (await call('GET', '/api/spends')).body;
  assert.deepEqual([one.recurring.map((r) => r.vendor), one.oneoff.map((r) => r.vendor)], [['R'], ['O']]);
  assert.deepEqual((await call('GET', '/api/spends')).body, one);
});

await t('spends: 0 stays 0, blank means unknown, and a missing vendor is refused', async () => {
  const { call } = signedIn();
  const zero = (await call('POST', '/api/spends/recurring', { vendor: 'Z', amount: 0 })).body.id;
  const blank = (await call('POST', '/api/spends/recurring', { vendor: 'B', amount: '' })).body.id;
  assert.equal((await call('POST', '/api/spends/oneoff', { vendor: ' ' })).status, 400);
  const rows = (await call('GET', '/api/spends')).body.recurring;
  assert.equal(rows.find((r) => r.id === zero).amount, 0);
  assert.equal(rows.find((r) => r.id === blank).amount, null);
});

await t('spends: a status-only edit keeps the amount; delete stays inside its own table', async () => {
  const { call } = signedIn();
  const id = (await call('POST', '/api/spends/recurring', { vendor: 'V', amount: 12.5 })).body.id;
  await call('PATCH', `/api/spends/recurring/${id}`, { status: 'cancelled' });
  const find = async () => (await call('GET', '/api/spends')).body.recurring.find((r) => r.id === id);
  assert.deepEqual([(await find()).status, (await find()).amount], ['cancelled', 12.5]);
  await call('DELETE', `/api/spends/oneoff/${id}`);
  assert.ok(await find());
  await call('DELETE', `/api/spends/recurring/${id}`);
  assert.equal(await find(), undefined);
});

await t('spends: an amount that is not a number is refused, not saved as "unknown"', async () => {
  const { call } = signedIn();
  const id = (await call('POST', '/api/spends/recurring', { vendor: 'V', amount: 12.5 })).body.id;
  const r = await call('PATCH', `/api/spends/recurring/${id}`, { amount: '12,50' });
  const row = (await call('GET', '/api/spends')).body.recurring.find((x) => x.id === id);
  assert.equal(row.amount, 12.5, `PATCH answered ${r.status} and the stored amount became ${row.amount}`);
  assert.equal(r.status, 400);
  for (const kind of ['recurring', 'oneoff'])
    assert.equal((await call('POST', `/api/spends/${kind}`, { vendor: 'V', amount: 'abc' })).status, 400, kind);
});

await t('spends: deleting the last row leaves the list empty', async () => {
  const { call } = signedIn();
  await call('POST', '/api/spends/oneoff', { vendor: 'V', amount: 5 });
  for (const r of (await call('GET', '/api/spends')).body.oneoff) await call('DELETE', `/api/spends/oneoff/${r.id}`);
  const left = (await call('GET', '/api/spends')).body.oneoff.length;
  assert.equal(left, 0, `${left} deleted rows came back`);
});

await t('spends: a one-off amount edit is saved, or refused - not answered ok and dropped', async () => {
  const { call } = signedIn();
  const id = (await call('POST', '/api/spends/oneoff', { vendor: 'V', amount: 5 })).body.id;
  const r = await call('PATCH', `/api/spends/oneoff/${id}`, { amount: 9 });
  const row = (await call('GET', '/api/spends')).body.oneoff.find((x) => x.id === id);
  assert.ok(r.status >= 400 || row.amount === 9, `PATCH answered ${r.status} but the amount is still ${row.amount}`);
  await call('PATCH', `/api/spends/oneoff/${id}`, { vendor: 'W' });
  const after = (await call('GET', '/api/spends')).body.oneoff.find((x) => x.id === id);
  assert.deepEqual([after.vendor, after.amount], ['W', 9]);
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log(knownOpen ? `all passed (${knownOpen} known bugs open)` : 'all passed');
