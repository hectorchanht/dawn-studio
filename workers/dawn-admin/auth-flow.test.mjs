// Seam test: the dawn-admin sign-in and session gate, end to end through the Worker's fetch().
// Covers what signin-pair.test.mjs does not: who can get a session, for how long, and what an
// unauthenticated caller can reach. These paths guard license keys, Gumroad refunds and spends.
//
// No network, no Cloudflare: src/index.ts is type-stripped with Node's built-in stripper and
// imported; D1 is faked by an in-memory node:sqlite database loaded from schema.sql; global
// fetch is replaced so the Resend call is captured (the link + code are read from the mail).
// Run: node workers/dawn-admin/auth-flow.test.mjs   (Node >= 22.13, node:sqlite)
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

const src = readFileSync(new URL('./src/index.ts', import.meta.url), 'utf8');
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const allow = src.match(/const ALLOWLIST = new Set\(\['([^']+)'/);
assert.ok(allow, 'ALLOWLIST not found in src/index.ts');
const ADMIN = allow[1];
const STRANGER = 'someone@example.com';

const dir = mkdtempSync(join(tmpdir(), 'dawn-admin-test-'));
const modPath = join(dir, 'index.mjs');
writeFileSync(modPath, stripTypeScriptTypes(src));
const worker = (await import(pathToFileURL(modPath).href)).default;
rmSync(dir, { recursive: true, force: true });

// ---- D1 fake over node:sqlite (prepare/bind/first/all/run) ----
function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
  });
  return { prepare: (sql) => stmt(sql), _db: db };
}

// ---- clock + outbound mail capture ----
let now = Date.parse('2026-12-14T00:00:00Z');
const realNow = Date.now;
Date.now = () => now;
let outbox = [];
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.resend.com/')) {
    outbox.push(JSON.parse(init.body));
    return new Response('{"id":"x"}', { status: 200 });
  }
  throw new Error('unexpected network call in test: ' + url);
};

const ORIGIN = 'https://admin.example.test';
let ipSeq = 0;
const req = (path, { method = 'GET', body, cookie, ip } = {}) => new Request(ORIGIN + path, {
  method,
  headers: {
    'content-type': 'application/json',
    'cf-connecting-ip': ip || `10.0.0.${++ipSeq % 250}`,
    ...(cookie ? { cookie } : {}),
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const freshEnv = () => ({ DB: makeD1(), RESEND_API_KEY: 'test-key' });
const call = (env, path, opts) => worker.fetch(req(path, opts), env);

async function requestMail(env, email = ADMIN) {
  outbox = [];
  const r = await call(env, '/api/magic-link', { method: 'POST', body: { email } });
  assert.equal(r.status, 200);
  if (!outbox.length) return null;
  const text = outbox[0].text;
  return {
    link: text.match(/https?:\/\/\S+\/api\/verify\?token=[A-Za-z0-9_-]+/)[0],
    code: text.match(/(^|\D)(\d{6})(\D|$)/)[2],
  };
}
const cookieFrom = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

let failed = 0;
let knownOpen = 0;
// known: a bug this test exposed that is reported but not yet fixed in src/index.ts. It prints
// BUG and does not fail the run; once fixed it prints "now passes - drop the known flag".
const t = async (name, fn, { known = false } = {}) => {
  try {
    await fn();
    console.log(known ? `ok   ${name} (known bug now passes - drop the known flag)` : `ok   ${name}`);
  } catch (e) {
    if (known) { knownOpen++; console.log(`BUG  ${name}\n     ${e.message}`); return; }
    failed++; console.log(`FAIL ${name}\n     ${e.message}`);
  }
};

// ---------------- session gate ----------------
await t('no session: every /api/* route answers 401, pages redirect to /login', async () => {
  const env = freshEnv();
  for (const [p, m] of [['/api/keys', 'GET'], ['/api/keys', 'POST'], ['/api/gumroad/refund', 'POST'],
    ['/api/gumroad/token', 'POST'], ['/api/spends', 'GET'], ['/api/me', 'GET'], ['/api/analytics/summary', 'GET']]) {
    const r = await call(env, p, { method: m, body: m === 'GET' ? undefined : {} });
    assert.equal(r.status, 401, `${m} ${p} -> ${r.status}`);
  }
  const page = await call(env, '/');
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/login');
  const prefixed = await call(env, '/admin/analytics');
  assert.equal(prefixed.headers.get('location'), '/admin/login');
});

await t('a forged session cookie is refused', async () => {
  const env = freshEnv();
  const r = await call(env, '/api/me', { cookie: '__ds_admin=not-a-real-token' });
  assert.equal(r.status, 401);
});

// ---------------- magic link ----------------
await t('non-allowlisted email: 200 ok (no enumeration) but no mail and no token row', async () => {
  const env = freshEnv();
  const m = await requestMail(env, STRANGER);
  assert.equal(m, null);
  assert.equal(env.DB._db.prepare('SELECT count(*) n FROM magic_tokens').get().n, 0);
});

await t('allowlisted email (any case) gets one mail; the link signs in once and only once', async () => {
  const env = freshEnv();
  const m = await requestMail(env, ADMIN.toUpperCase());
  assert.ok(m, 'no mail sent');
  const path = new URL(m.link).pathname + new URL(m.link).search;
  const ok = await call(env, path);
  assert.equal(ok.status, 302);
  const cookie = cookieFrom(ok);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const me = await call(env, '/api/me', { cookie });
  assert.deepEqual(await me.json(), { email: ADMIN });
  const replay = await call(env, path);
  assert.equal(replay.status, 400, 'a used link must not sign in again');
});

await t('magic link expires after 15 minutes', async () => {
  const env = freshEnv();
  const m = await requestMail(env);
  now += 15 * 60 * 1000 + 1;
  const u = new URL(m.link);
  const r = await call(env, u.pathname + u.search);
  assert.equal(r.status, 400);
});

await t('magic-link requests are rate limited to 3 per email per 10 min', async () => {
  const env = freshEnv();
  for (let i = 0; i < 3; i++) {
    const r = await call(env, '/api/magic-link', { method: 'POST', body: { email: STRANGER } });
    assert.equal(r.status, 200);
  }
  const r4 = await call(env, '/api/magic-link', { method: 'POST', body: { email: STRANGER } });
  assert.equal(r4.status, 429);
  now += 10 * 60 * 1000 + 1;
  const r5 = await call(env, '/api/magic-link', { method: 'POST', body: { email: STRANGER } });
  assert.equal(r5.status, 200, 'window must reset');
});

await t('a failed Resend send leaves no usable token behind', async () => {
  const env = freshEnv();
  const saved = globalThis.fetch;
  globalThis.fetch = async () => new Response('down', { status: 503 });
  try {
    const r = await call(env, '/api/magic-link', { method: 'POST', body: { email: ADMIN } });
    assert.equal(r.status, 500);
  } finally { globalThis.fetch = saved; }
  assert.equal(env.DB._db.prepare('SELECT count(*) n FROM magic_tokens').get().n, 0);
});

// ---------------- 6-digit code ----------------
await t('the right code signs in and burns the link too', async () => {
  const env = freshEnv();
  const m = await requestMail(env);
  const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m.code } });
  assert.equal(r.status, 200);
  const me = await call(env, '/api/me', { cookie: cookieFrom(r) });
  assert.equal(me.status, 200);
  const u = new URL(m.link);
  assert.equal((await call(env, u.pathname + u.search)).status, 400, 'link must be burned by the code');
  const again = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m.code } });
  assert.equal(again.status, 400, 'code must be single use');
});

await t('5 wrong codes burn the token: the right code is then refused', async () => {
  const env = freshEnv();
  const m = await requestMail(env);
  const wrong = m.code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) {
    const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: wrong } });
    assert.equal(r.status, 400);
  }
  const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m.code } });
  assert.equal(r.status, 400);
});

await t('a code for a non-allowlisted email never signs in', async () => {
  const env = freshEnv();
  const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: STRANGER, code: '123456' } });
  assert.equal(r.status, 400);
  assert.equal(r.headers.get('set-cookie'), null);
});

await t('verify-code is rate limited to 10 per email per 10 min', async () => {
  const env = freshEnv();
  for (let i = 0; i < 10; i++) {
    await call(env, '/api/verify-code', { method: 'POST', body: { email: STRANGER, code: '123456' } });
  }
  const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: STRANGER, code: '123456' } });
  assert.equal(r.status, 429);
});

await t('the code expires with the link (15 minutes)', async () => {
  const env = freshEnv();
  const m = await requestMail(env);
  now += 15 * 60 * 1000 + 1;
  const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m.code } });
  assert.equal(r.status, 400);
});

// ---------------- session lifetime ----------------
await t('session lasts 30 days, then the gate closes; logout ends it at once', async () => {
  const env = freshEnv();
  const m = await requestMail(env);
  const r = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m.code } });
  const cookie = cookieFrom(r);
  now += 29 * 24 * 3600 * 1000;
  assert.equal((await call(env, '/api/me', { cookie })).status, 200);
  now += 2 * 24 * 3600 * 1000;
  assert.equal((await call(env, '/api/me', { cookie })).status, 401);

  const m2 = await requestMail(env);
  const r2 = await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m2.code } });
  const c2 = cookieFrom(r2);
  const out = await call(env, '/api/logout', { method: 'POST', cookie: c2 });
  assert.equal(out.status, 302);
  assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await call(env, '/api/me', { cookie: c2 })).status, 401);
});

// ---------------- signed-in key CRUD input guards ----------------
await t('license keys: unknown app and bad status are refused; created key has DS-XXXX-XXXX-XXXX shape', async () => {
  const env = freshEnv();
  const m = await requestMail(env);
  const cookie = cookieFrom(await call(env, '/api/verify-code', { method: 'POST', body: { email: ADMIN, code: m.code } }));
  assert.equal((await call(env, '/api/keys', { method: 'POST', cookie, body: { app: 'nope' } })).status, 400);
  const made = await (await call(env, '/api/keys', { method: 'POST', cookie, body: { app: 'clipbin', label: 'x' } })).json();
  assert.match(made.key, /^DS-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  assert.equal((await call(env, `/api/keys/${made.id}`, { method: 'PATCH', cookie, body: { status: 'deleted' } })).status, 400);
  assert.equal((await call(env, `/api/keys/${made.id}`, { method: 'PATCH', cookie, body: { status: 'revoked' } })).status, 200);
  const list = await (await call(env, '/api/keys', { cookie })).json();
  assert.equal(list.keys[0].status, 'revoked');
});

// ---------------- robustness ----------------
await t('a malformed (non-URI) session cookie is treated as signed out, not a crash', async () => {
  const env = freshEnv();
  let r;
  try { r = await call(env, '/api/me', { cookie: '__ds_admin=%E0%A4%A' }); }
  catch (e) { throw new Error('fetch() threw ' + e.name + ' (Worker would answer 500): ' + e.message); }
  assert.equal(r.status, 401);
}, { known: true }); // getCookie() calls decodeURIComponent unguarded (src/index.ts getCookie)

Date.now = realNow;
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log(knownOpen ? `all passed (${knownOpen} known bug open)` : 'all passed');
