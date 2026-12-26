#!/usr/bin/env node
// Gate: what dawnstudio.app may publish. Pages uploads the whole repo, so this fails when
//  - the shared Dawn Publish check fails: a repo-only file would be served, or a site file is not on the
//    allowlist (_routes.json exclude), or functions/_middleware.js is not the shared copy,
//  - the admin Worker source holds spends rows again.
// Run: node test_publish_allowlist.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, load, siteFiles } from './lib/dawn-publish/v1/dawn-publish.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');

// A spends row in source: an object literal that pairs a vendor with a literal amount.
const seedRows = (text) => (text.match(/\{[^{}]*\bvendor['"]?\s*:\s*['"][^{}]*\bamount['"]?\s*:\s*[-\d.]+[^{}]*\}/g) || []).length
  + (text.match(/\bSPENDS_SEED/g) || []).length
  + (text.match(/INSERT\s+(OR\s+\w+\s+)?INTO\s+spends_\w+[^;`]*VALUES\s*\(\s*'/gi) || []).length;

let failed = 0;
const t = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
};

await t('the shared Dawn Publish check passes', async () => assert.deepEqual(await check(ROOT), []));
await t('Workers, workflows, scripts and tests of this repo are repo-only', () => {
  const site = siteFiles(load(ROOT));
  assert.deepEqual(site.filter((f) => /^(workers|\.github|\.githooks|scripts|chrome|thorn\/thorn-lrc)\/|^[^/]+\.py$|^(test|check)[-_]/.test(f)), []);
  assert.ok(site.includes('lib/dawn-glyph/v1/dawn-glyph.js') && site.includes('products.json') && site.includes('blog/openmusic.html'));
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
