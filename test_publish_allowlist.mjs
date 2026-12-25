#!/usr/bin/env node
// Gate: what dawnstudio.app may publish. Pages uploads the whole repo, so this fails when
//  - a file that is not part of the site would be served,
//  - a new file is neither published (_routes.json exclude) nor listed as private below,
//  - the admin Worker source holds spends rows again.
// Run: node test_publish_allowlist.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
const routes = JSON.parse(read('_routes.json'));

// Loaded as Pages bundles it: an ES module importing the JSON file beside it.
const dir = mkdtempSync(join(tmpdir(), 'publish-allowlist-'));
const src = read('functions/_middleware.js').replace("from '../_routes.json'", "from '../_routes.json' with { type: 'json' }");
mkdirSync(join(dir, 'functions'));
copyFileSync(join(ROOT, '_routes.json'), join(dir, '_routes.json'));
writeFileSync(join(dir, 'functions/m.mjs'), src);
const { isPublic, onRequest } = await import(pathToFileURL(join(dir, 'functions/m.mjs')).href);
rmSync(dir, { recursive: true, force: true });

// In the repo, not on the site. Pages itself never uploads functions/ or _routes.json.
const PRIVATE = [/^workers\//, /^\.github\//, /^\.githooks\//, /^\.gitignore$/, /^scripts\//, /^chrome\//, /^functions\//,
  /^_routes\.json$/, /^[^/]+\.py$/, /^(check|test)[-_][^/]+$/, /^README\.md$/, /^thorn\/(README\.md|check-thorn\.js|thorn-lrc\/.*)$/];
const isPrivate = (f) => PRIVATE.some((r) => r.test(f));

// A spends row in source: an object literal that pairs a vendor with a literal amount.
const seedRows = (text) => (text.match(/\{[^{}]*\bvendor['"]?\s*:\s*['"][^{}]*\bamount['"]?\s*:\s*[-\d.]+[^{}]*\}/g) || []).length
  + (text.match(/\bSPENDS_SEED/g) || []).length
  + (text.match(/INSERT\s+(OR\s+\w+\s+)?INTO\s+spends_\w+[^;`]*VALUES\s*\(\s*'/gi) || []).length;

let failed = 0;
const t = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
};
const ask = async (path, method = 'GET') => {
  const served = [];
  const r = await onRequest({
    request: new Request('https://site.test' + path, { method }),
    env: { ASSETS: { fetch: async (u) => new Response(new URL(u).pathname === '/404' ? 'NOT FOUND PAGE' : 'LEAK') } },
    next: async () => { served.push(path); return new Response('ASSET'); },
  });
  return { status: r.status, body: await r.text(), served: served.length > 0 };
};

await t('every tracked file is either published or private, never both and never unlisted', () => {
  const unlisted = files.filter((f) => !isPublic('/' + f) && !isPrivate(f));
  const leaked = files.filter((f) => isPublic('/' + f) && isPrivate(f));
  assert.deepEqual({ unlisted, leaked }, { unlisted: [], leaked: [] }, 'add a site file to _routes.json exclude, or a repo-only file to PRIVATE');
});
await t('no allowlist entry covers a private folder, and none is dead', () => {
  const has = (r) => (r === '/' ? true : r.endsWith('*') ? files.some((f) => ('/' + f).startsWith(r.slice(0, -1))) : files.some((f) => '/' + f === r || '/' + f === r + '.html'));
  assert.deepEqual(routes.exclude.filter((r) => !has(r)), []);
  assert.deepEqual(routes.include, ['/*'], 'anything narrower lets a path skip the function');
  assert.ok(routes.include.length + routes.exclude.length <= 100, 'Pages allows 100 rules');
});
await t('a private path answers 404 with the site\'s own not-found page, in every spelling', async () => {
  for (const p of ['/workers/dawn-admin/src/index.ts', '/workers/dawn-admin/src/index.ts/', '/workers%2Fdawn-admin%2Fsrc%2Findex.ts', '//workers/dawn-admin/src/index.ts',
    '/blog/../workers/mcp/worker.js', '/.github/workflows/mcp.yml', '/shelf.py', '/test_shelf.py', '/README.md', '/no-such-page'])
    assert.deepEqual(await ask(p), { status: 404, body: 'NOT FOUND PAGE', served: false }, p);
  assert.deepEqual(await ask('/shelf.py', 'HEAD'), { status: 404, body: '', served: false });
});
await t('a site path, and each spelling Pages redirects, still reaches the site', async () => {
  for (const p of ['/', '/index.html', '/apps', '/apps.html', '/apps/', '/blog/openmusic', '/lib/dawn-glyph/v1/dawn-glyph.js', '/products.json', '/.well-known/mcp.json', '/thorn/thorn_lrc.wasm'])
    assert.equal((await ask(p)).served, true, p);
});
await t('no source file holds a spends row', () => {
  const self = 'test_publish_allowlist.mjs';
  const bad = files.filter((f) => /\.(ts|js|mjs|py|sql|json|toml|yml)$/.test(f) && f !== self && !/\.test\.mjs$/.test(f) && seedRows(read(f)));
  assert.deepEqual(bad, []);
});
await t('selftest: the row rule sees each shape a seed can take, and not the live code', () => {
  assert.ok(seedRows("[{ vendor: 'X', amount: 1.5, currency: 'USD' }]"));
  assert.ok(seedRows('[{"vendor":"X","amount":1}]'));
  assert.ok(seedRows("INSERT INTO spends_oneoff (id, vendor) VALUES ('a', 'X')"));
  assert.equal(seedRows("prepare('INSERT INTO spends_oneoff (id, vendor) VALUES (?, ?)')"), 0);
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
