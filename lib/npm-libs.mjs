#!/usr/bin/env node
// The Dawn npm packages that pages without a bundler load by URL, written here unchanged. npm is the source:
// never edit these files, change the package, publish it, raise the version below.
//   node lib/npm-libs.mjs write   fetch each pinned version from npm, check its integrity, write its files + npm-libs.json
//   node lib/npm-libs.mjs check   offline: every file is the one that was written (dawn-gate)
//   node lib/npm-libs.mjs npm     the files are what npm serves for the pinned version; names a newer release (shelf-probe)
// A new major version of a package gets a new folder (v3/), so no page changes under its visitors.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HERE = import.meta.dirname, LOCK = path.join(HERE, 'npm-libs.json');
const LIBS = [
  { dir: 'dawn-components/v2', name: '@dawn-studio/components', version: '2.0.0', files: ['tokens.css', 'bridge.css', 'components.css', 'components.js', 'vendor.js', 'core', 'LICENSE'] },
  { dir: 'dawn-tabs/v1', name: '@dawn-studio/tab-design', version: '1.2.0', files: ['tabs.js', 'tabs.css'] },
];
const walk = (d, at = '') => readdirSync(path.join(d, at)).sort().flatMap((f) => (statSync(path.join(d, at, f)).isDirectory() ? walk(d, path.join(at, f)) : [path.join(at, f)]));
const hashes = (d) => (existsSync(d) ? Object.fromEntries(walk(d).map((f) => [f, createHash('sha256').update(readFileSync(path.join(d, f))).digest('hex')])) : {});

/** Download one pinned package into `tmp`; returns { integrity, latest, folder with only the served files }. */
async function fetchLib(lib, tmp) {
  const meta = await (await fetch(`https://registry.npmjs.org/${lib.name}`)).json(), dist = meta.versions[lib.version].dist;
  const tgz = Buffer.from(await (await fetch(dist.tarball)).arrayBuffer());
  if (`sha512-${createHash('sha512').update(tgz).digest('base64')}` !== dist.integrity) throw new Error(`${lib.name}: the download does not match npm's integrity`);
  const box = path.join(tmp, lib.dir), out = path.join(box, 'out');
  mkdirSync(out, { recursive: true }); writeFileSync(path.join(box, 'p.tgz'), tgz);
  execFileSync('tar', ['xzf', 'p.tgz'], { cwd: box });
  for (const f of lib.files) cpSync(path.join(box, 'package', f), path.join(out, f), { recursive: true });
  return { integrity: dist.integrity, latest: meta['dist-tags'].latest, out };
}
const differ = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((f) => a[f] !== b[f]);

const mode = process.argv[2], bad = [], lock = {};
const pinned = mode === 'write' ? {} : JSON.parse(readFileSync(LOCK, 'utf8'));
const tmp = mkdtempSync(path.join(tmpdir(), 'npm-libs-'));
try {
  if (!['write', 'check', 'npm'].includes(mode)) throw new Error('usage: npm-libs.mjs write|check|npm');
  for (const lib of LIBS) {
    const dir = path.join(HERE, lib.dir), have = hashes(dir), pin = pinned[lib.dir];
    if (mode !== 'write' && (pin?.name !== lib.name || pin.version !== lib.version)) { bad.push(`${lib.dir}: npm-libs.json is not for ${lib.name}@${lib.version}; run write`); continue; }
    if (mode === 'check') { bad.push(...differ(have, pin.files).map((f) => `${lib.dir}/${f} is not the file from npm`)); continue; }
    const got = await fetchLib(lib, tmp), want = hashes(got.out);
    if (mode === 'npm') {
      bad.push(...differ(have, want).map((f) => `${lib.dir}/${f} differs from npm ${lib.name}@${lib.version}`));
      if (got.latest !== lib.version) console.log(`note: ${lib.name} ${got.latest} is out, lib/${lib.dir} has ${lib.version}`);
      continue;
    }
    rmSync(dir, { recursive: true, force: true }); cpSync(got.out, dir, { recursive: true });
    lock[lib.dir] = { name: lib.name, version: lib.version, integrity: got.integrity, files: want };
  }
  if (mode === 'write') writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n');
} finally { rmSync(tmp, { recursive: true, force: true }); }
if (bad.length) { console.log(bad.map((b) => `FAIL ${b}`).join('\n')); process.exit(1); }
console.log(`ok   npm libs: ${LIBS.map((l) => `${l.name}@${l.version}`).join(', ')} (${mode})`);
