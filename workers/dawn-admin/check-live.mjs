#!/usr/bin/env node
// Live gate of the admin portal. The deploy workflow runs it after a deploy (red = roll back) and
// site-probe.yml runs it every hour. It signs in to nothing and reads no row.
// Run: node workers/dawn-admin/check-live.mjs [base-url] [--wait=seconds]   sign-in page up, every API closed to strangers
//      node workers/dawn-admin/check-live.mjs --schema                      OpenMusic's databases still have what the
//                                                                           analytics page asks for (needs wrangler + token)
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CONFIG = fileURLToPath(new URL('./wrangler.toml', import.meta.url));
const CLOSED = ['/admin/api/me', '/admin/api/keys', '/admin/api/spends', '/admin/api/apps', '/admin/api/gumroad/status',
  '/admin/api/gumroad/sales', '/admin/api/analytics/summary'];

/** Everything wrong with the portal at `base`, as text; [] when it is healthy. */
export async function portalErrors(base) {
  const bad = [];
  const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const check = async (what, path, headers, ok) => {
    try {
      const r = await get(path, headers), body = await r.text();
      if (!ok(r.status, body)) bad.push(`${what}: ${path} answered ${r.status}`);
    } catch (e) { bad.push(`${what}: ${path} ${e.cause?.message || e.message}`); }
  };
  await Promise.all([
    check('sign-in page is down', '/admin/login', {}, (s, b) => s === 200 && /<input[^>]*type="email"/.test(b)),
    ...CLOSED.map((p) => check('not closed to strangers', p, {}, (s) => s === 401)),
    check('a broken cookie must be 401', '/admin/api/spends', { cookie: '__ds_admin=%E0%A4%A' }, (s) => s === 401),
  ]);
  return bad;
}

/** The analytics page's own queries by database, read from the Worker source so a new query is covered at once. */
export function analyticsQueries(src) {
  const body = src.match(/async function handleAnalyticsSummary[\s\S]*?\n}\n/)?.[0] || '';
  const found = [...body.matchAll(/\b(adb|cdb)\.prepare\(\s*`([^`$]+)`\s*\)/g)];
  if (!found.length || found.length !== body.split('.prepare(').length - 1) throw new Error('cannot read every analytics query from src/index.ts');
  const of = (name) => found.filter((m) => m[1] === name).map((m) => m[2].trim());
  return { 'openmusic-analytics': of('adb'), 'openmusic-accounts': of('cdb') };
}

/** Compiles each query without running it: a renamed or dropped table or column is an error, no row is read. */
export const compileOnly = (queries) => queries.map((q) => `EXPLAIN QUERY PLAN ${q};`).join('\n');

function schema() {
  let failed = 0;
  for (const [db, queries] of Object.entries(analyticsQueries(readFileSync(new URL('./src/index.ts', import.meta.url), 'utf8')))) {
    try {
      execFileSync('wrangler', ['d1', 'execute', db, '--remote', '--json', '--config', CONFIG, '--command', compileOnly(queries)], { encoding: 'utf8', stdio: 'pipe' });
      console.log(`ok   ${db}: ${queries.length} analytics queries still compile`);
    } catch (e) { failed++; console.log(`FAIL ${db}: ${String(e.stdout || '') + String(e.stderr || e.message)}`); }
  }
  return failed ? 1 : 0;
}

async function portal(args) {
  const base = (args.find((a) => !a.startsWith('--')) || 'https://dawnstudio.app').replace(/\/$/, '');
  const until = Date.now() + 1000 * Number((args.find((a) => a.startsWith('--wait=')) || '--wait=0').slice(7));
  let bad = await portalErrors(base);
  while (bad.length && Date.now() < until) { await new Promise((r) => setTimeout(r, 5000)); bad = await portalErrors(base); }
  for (const b of bad) console.log('FAIL ' + b);
  if (!bad.length) console.log(`ok   ${base}/admin: sign-in page up, ${CLOSED.length} API routes closed to strangers`);
  return bad.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  process.exit(args.includes('--schema') ? schema() : await portal(args));
}
