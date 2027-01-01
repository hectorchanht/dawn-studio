#!/usr/bin/env node
// Gate: the Dawn Seed (/seed, /seed/*) still leads back. Source: agent-board tools/permanence/seed, copied here whole.
// Fails when a file no longer has the SHA-256 the Seed gives it, a file is missing or extra, the page shows another
// Seed than seed/seed.txt, or the Seed outgrows one QR code. Run: node test_seed.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIR = join(ROOT, 'seed');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [relative(DIR, join(d, f))]));
const problems = (seed, page, hashes) => {
  const named = Object.fromEntries([...seed.matchAll(/^file ([0-9a-f]{64}) (\S+)$/gm)].map((m) => [m[2], m[1]]));
  const shown = (page.match(/<pre id="seed"[^>]*>([\s\S]*?)<\/pre>/) || [, ''])[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return [
    ...Object.keys(hashes).filter((f) => named[f] !== hashes[f]).map((f) => `${f}: not the bytes the Seed names`),
    ...Object.keys(named).filter((f) => !hashes[f]).map((f) => `${f}: named, not here`),
    ...(shown.trim() === seed.trim() ? [] : ['seed.html shows another Seed than seed/seed.txt']),
    ...(Buffer.byteLength(seed) <= 2953 ? [] : ['seed.txt no longer fits one QR code']),
  ];
};
const seed = readFileSync(join(DIR, 'seed.txt'), 'utf8');
const page = readFileSync(join(ROOT, 'seed.html'), 'utf8');
const hashes = Object.fromEntries(walk(DIR).filter((f) => f !== 'seed.txt').map((f) => [f, createHash('sha256').update(readFileSync(join(DIR, f))).digest('hex')]));
assert.deepEqual(problems(seed, page, hashes), []);
// selftest: each break is seen
assert.equal(problems(seed, page, { ...hashes, 'restore.py': 'x' }).length, 1);
assert.equal(problems(seed, page.replace('dawnstudio.app/seed/', 'evil.example/'), hashes).length, 1);
assert.ok(problems(seed + 'x'.repeat(3000), page, hashes).length >= 1);
console.log(`ok the Seed: ${Object.keys(hashes).length} files match, page and file agree`);
