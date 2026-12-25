#!/usr/bin/env node
// Live gate: repo-only files answer 404 on the site, and the site itself still answers.
// Run: node check-private-live.mjs [base-url] [--wait=seconds]
import { readFileSync } from 'node:fs';
const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'https://dawnstudio.app').replace(/\/$/, '');
const until = Date.now() + 1000 * Number((args.find((a) => a.startsWith('--wait=')) || '--wait=0').slice(7));
const PRIVATE = ['/workers/dawn-admin/src/index.ts', '/workers%2Fdawn-admin%2Fsrc%2Findex.ts', '//workers/dawn-admin/src/index.ts', '/blog/..%2Fworkers/dawn-admin/src/index.ts',
  '/workers/dawn-admin/schema.sql', '/workers/mcp/worker.js', '/.github/workflows/dawn-gate.yml', '/.githooks/pre-push', '/scripts/cf-free-vercel-hostnames.sh',
  '/shelf.py', '/openblog.py', '/test_shelf.py', '/check-shelf-counts.js', '/README.md', '/functions/_middleware.js', '/_routes.json', '/no-such-page'];
const { exclude } = JSON.parse(readFileSync(new URL('./_routes.json', import.meta.url), 'utf8'));
const PUBLIC = [...exclude.filter((p) => !p.endsWith('*') && p !== '/404'), '/apps.html', '/lib/dawn-glyph/v1/dawn-glyph.js', '/lib/dawn-chrome/v1/dawn-chrome.mjs',
  '/blog/openmusic', '/blog/lang.js', '/changelog/feed.xml', '/.well-known/mcp.json', '/project-logos/openmusic.svg', '/appshots/openmusic.webp'];
const get = async (p) => { const r = await fetch(base + p, { headers: { 'cache-control': 'no-cache' } }); return { status: r.status, body: await r.text() }; };

async function run() {
  const bad = [];
  const check = async (p, ok, want) => { try { const r = await get(p); if (!ok(r)) bad.push(`${p}: ${r.status}, want ${want}`); } catch (e) { bad.push(`${p}: ${e.message}`); } };
  await Promise.all(PRIVATE.map((p) => check(p, (r) => r.status === 404 && r.body.includes('</html>'), 'the 404 page')));
  await Promise.all(PUBLIC.map((p) => check(p, (r) => r.status === 200, 200)));
  return bad;
}
let bad = await run();
while (bad.length && Date.now() < until) { await new Promise((r) => setTimeout(r, 10000)); bad = await run(); }
for (const b of bad) console.log('FAIL ' + b);
if (bad.length) process.exit(1);
console.log(`ok   ${base}: ${PRIVATE.length} private paths 404, ${PUBLIC.length} site paths 200`);
