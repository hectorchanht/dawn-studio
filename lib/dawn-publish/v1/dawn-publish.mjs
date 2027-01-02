#!/usr/bin/env node
// Dawn Publish v1 — a Dawn site publishes an allowlist, never its whole repo.
//
// Cloudflare Pages with no build step uploads every tracked file, so README.md, .github/, tests and
// tools are served to anyone. A site that adopts this keeps four files:
//   _routes.json              the allowlist: `exclude` = the paths Pages serves directly
//   functions/_middleware.js  the shared default-deny below; every other path answers 404
//   dawn-publish.json         {host, functions, private, public}: `functions` = paths answered by a Pages
//                             Function or a _redirects rule; `private` = more repo-only files; `public` =
//                             files that look repo-only but are published, each with its reason
//                             With "offline": true the site opens without a network: `sync` also writes
//                             sw.js (what to save on the device) and `check` holds it to the published files
//   .github/workflows/dawn-publish.yml   fetches this file and runs `check`, then `live` on main
//
//   node dawn-publish.mjs init  <repo> <host>    first adoption (writes the four files)
//   node dawn-publish.mjs sync  <repo>           regenerate _routes.json (and sw.js) after adding or removing files
//   node dawn-publish.mjs check <repo>           offline gate; also holds the home page's link media card
//   node dawn-publish.mjs live  <repo> [base] [--wait=seconds]   private paths 404, site paths 200
//   node dawn-publish.mjs preview <repo>         in CI: wait for this commit's Pages preview, then `live` on it
//   node dawn-publish.mjs offline <folder> [--also=/a,/b] [--check]   a site deployed from a folder or a build:
//                             write its sw.js (or only hold it to the files); --also = app routes without a file
//   node dawn-publish.mjs fleet                  every product in products.json (shelf-probe, every 6 h)
//   node dawn-publish.mjs selftest
//
// The middleware is frozen for v1: a changed rule goes into v2/, so no adopted repo drifts.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MIDDLEWARE = `// Dawn Publish v1: default-deny publishing. Cloudflare Pages uploads this whole repo, so a path that is
// not on the allowlist answers 404 here. The allowlist is \`exclude\` in _routes.json: Pages serves those
// paths directly, every other path runs this function. New site file: add it there, or run \`sync\`.
// Shared, do not edit: https://dawnstudio.app/lib/dawn-publish/v1/dawn-publish.mjs
import routes from '../_routes.json';
import config from '../dawn-publish.json';

const hit = (rules, path) => rules.some((r) => (r.endsWith('*') ? path.startsWith(r.slice(0, -1)) : path === r));

/** True for a published path, or a spelling Pages redirects to one: /apps.html, /apps/, /index.html, /play. */
export function isPublic(path) {
  const clean = path.replace(/\\.html$/, '').replace(/\\/index$/, '/');
  return [path, clean, clean.replace(/\\/$/, '') || '/', clean + '/'].some((p) => hit(routes.exclude, p));
}

export async function publish({ request, env, next }) {
  const url = new URL(request.url);
  if (isPublic(url.pathname) || hit(config.functions, url.pathname)) return next();
  // The site's own not-found page, whatever file sits at the asked-for path.
  const page = await env.ASSETS.fetch(new URL('/404', url));
  return new Response(request.method === 'HEAD' ? null : page.body, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' },
  });
}
`;
const EXPORT = 'export const onRequest = publish;\n';

export const WORKFLOW = `# Dawn Publish: this site publishes the allowlist in _routes.json, not the whole repo.
# Red = a repo-only file would be served, a site file is not on the allowlist, or the live site differs.
# Fix: node dawn-publish.mjs sync . (https://dawnstudio.app/lib/dawn-publish/v1/dawn-publish.mjs)
name: dawn-publish
on:
  push:
  pull_request:
permissions:
  contents: read
  checks: read
jobs:
  dawn-publish:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - name: Shared tool
        run: curl -fsSL --retry 5 --retry-all-errors -o "$RUNNER_TEMP/dawn-publish.mjs" https://raw.githubusercontent.com/hectorchanht/dawn-studio/main/lib/dawn-publish/v1/dawn-publish.mjs
      - name: No repo-only file is published, no site file is left out
        run: node "$RUNNER_TEMP/dawn-publish.mjs" check .
      - name: Preview - the same on this commit's Pages preview, before it reaches main
        if: github.event_name == 'push' && github.ref != 'refs/heads/main' && github.ref != 'refs/heads/master'
        env:
          GITHUB_TOKEN: \${{ github.token }}
        run: node "$RUNNER_TEMP/dawn-publish.mjs" preview .
      - name: Live - repo-only paths answer 404 and the site still answers
        if: github.event_name == 'push' && (github.ref == 'refs/heads/main' || github.ref == 'refs/heads/master')
        run: node "$RUNNER_TEMP/dawn-publish.mjs" live . --wait=1200
`;

// Repo-only by its name. A repo publishes one of these only with a reason in dawn-publish.json "public".
const PRIVATE = [
  /^\.(?!well-known\/)/, /^(tests?|test-fixtures|fixtures|scripts|tools|functions|workers?|docs|db|bin|measure|tuning|logo-candidates|surfaces|social)\//,
  /(^|\/)package(-lock)?\.json$/, /\.(md|py|sh|cjs|jsonl|sql|toml|tsx?)$/i, /(^|\/)(test|check|smoke|build)([-_.][^/]*)?\.m?js$/, /\.test\.\w+$/,
  /^(_headers|_redirects|_routes\.json|dawn-publish\.json|dawn-design-eval\.json)$/,
];
// Pages reads these and never serves them, so they cannot be published even by mistake.
const NEVER = /^(functions\/|_headers$|_redirects$|_routes\.json$)/;
const byName = (f) => PRIVATE.some((r) => r.test(f));
const TEXT = /\.(html|js|mjs|css|webmanifest|json|xml|txt)$/;
const covers = (rule, f) => (rule.endsWith('/') ? f.startsWith(rule) : f === rule);

export function load(dir) {
  const files = execFileSync('git', ['-C', dir, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\0').filter((f) => f && fs.existsSync(path.join(dir, f)));
  const json = (f, d) => (fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) : d);
  const config = { host: '', functions: [], private: [], public: {}, offline: false, ...json('dawn-publish.json', {}) };
  return { dir, files: [...new Set(files)].sort(), routes: json('_routes.json', null), config, read: (f) => fs.readFileSync(path.join(dir, f), 'utf8') };
}
const isPrivate = (repo, f) => NEVER.test(f) || (!Object.keys(repo.config.public).some((r) => covers(r, f))
  && (byName(f) || repo.config.private.some((r) => covers(r, f))));

/** The tracked file a URL path is served from: itself, path.html, or path/index.html. */
function fileAt(set, p) {
  let f; try { f = decodeURIComponent(p).replace(/^\//, ''); } catch { return null; }
  if (f === '' || f.endsWith('/')) f += 'index.html';
  return [f, f + '.html', f + '/index.html'].find((x) => set.has(x)) || null;
}

/** Files that published files point at: links, scripts, images, fetches, URLs on the site's own host. */
export function references(repo, from) {
  const set = new Set(repo.files), out = [];
  for (const f of from) {
    if (!TEXT.test(f)) continue;
    const text = repo.read(f), page = 'https://site.test/' + f;
    const add = (ref, strong) => {
      if (!ref || /^(#|data:|mailto:|tel:|javascript:|blob:)/i.test(ref)) return;
      let u; try { u = new URL(ref, page); } catch { return; }
      if (u.host !== 'site.test' && u.host !== repo.config.host) return;
      const to = fileAt(set, u.pathname);
      if (to && to !== f) out.push({ from: f, to, strong });
    };
    if (f.endsWith('.html')) {
      for (const m of text.matchAll(/\b(?:href|src|poster|data-src|action)\s*=\s*["']([^"'<>]+)["']/g)) add(m[1], true);
      for (const m of text.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/g)) for (const s of m[1].split(',')) add(s.trim().split(/\s+/)[0], true);
    }
    if (/\.(html|css)$/.test(f)) for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) add(m[1], true);
    if (repo.config.host) for (const m of text.matchAll(new RegExp('https://' + repo.config.host.replace(/\./g, '\\.') + '(/[^\\s"\'<>)`\\\\]*)', 'g'))) add(m[1].replace(/[.,;:]+$/, ''), true);
    if (/\.(html|m?js)$/.test(f)) for (const m of text.matchAll(/\b(?:fetch|import|Worker|importScripts|register|URL)\s*\(\s*["'`]([^"'`\s$]+)["'`]/g)) add(m[1], true);
    if (/\.(html|m?js)$/.test(f)) for (const m of text.matchAll(/\bfrom\s*["']([./][^"'\s]+)["']/g)) add(m[1], true);
    if (/\.(html|m?js|webmanifest|json)$/.test(f)) for (const m of text.matchAll(/(require\(\s*)?["'`]((?:\.{0,2}\/)?[\w@./-]+\.\w{2,11})(?:\?[^"'`\s]*)?["'`]/g)) if (!m[1]) add(m[2], false);
  }
  return out;
}

/** The files a repo should publish: everything not repo-only by name or by dawn-publish.json. */
export const siteFiles = (repo) => repo.files.filter((f) => !isPrivate(repo, f));

/** The shortest rule list for a set of site files: `/dir/*` where the whole folder is public. */
export function rulesFor(repo) {
  const site = new Set(siteFiles(repo)), rules = [];
  const walk = (prefix) => {
    const here = repo.files.filter((f) => f.startsWith(prefix));
    if (!here.some((f) => site.has(f))) return;
    if (prefix && here.every((f) => site.has(f))) { rules.push('/' + encodeURI(prefix) + '*'); return; }
    const dirs = new Set();
    for (const f of here) {
      const rest = f.slice(prefix.length), i = rest.indexOf('/');
      if (i >= 0) dirs.add(prefix + rest.slice(0, i + 1));
      else if (site.has(f)) rules.push('/' + encodeURI(rest === 'index.html' ? prefix : f.replace(/\.html$/, '')));
    }
    for (const d of dirs) walk(d);
  };
  walk('');
  return rules.sort();
}

export const OFFLINE_TAG = '<script src="https://dawnstudio.app/lib/dawn-offline/v1/dawn-offline.js" defer></script>';
// Published for crawlers, link previews and tools; no page shows them, so they are not saved on the device.
const NOT_SAVED = /^(sw\.js|404\.html|robots\.txt|sitemap\.xml|llms\.txt|dawn-chrome\.json|platform-stores\.json|og[\w-]*\.png|.*\.md)$/;
const pagesIn = (files) => files.filter((f) => f.endsWith('.html') && f !== '404.html'), pages = (repo) => pagesIn(siteFiles(repo));
/** The site's service worker: every page and file it publishes, and the shared Dawn scripts those load. */
export function offlineSw(repo, files = siteFiles(repo), also = []) {
  const libs = new Set(), own = files.filter((f) => !NOT_SAVED.test(f)).map((f) => '/' + encodeURI(f.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, ''))).concat(also);
  for (const f of pagesIn(files)) for (const m of repo.read(f).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(https:\/\/dawnstudio\.app\/lib\/[^"]+\.(?:m?js|css))"/g)) libs.add(m[1]);
  return `// Dawn Offline: what this site saves on the device. Written by \`dawn-publish.mjs sync\`; do not edit.
self.DAWN_OFFLINE = ${JSON.stringify([...own, ...[...libs].sort()], null, 2)};
importScripts('https://dawnstudio.app/lib/dawn-offline/v1/dawn-offline-sw.js');
`;
}
/** The same for a folder that is deployed as it is: every file in it is published, but the ones Pages reads itself. */
export function offlineFolder(dir, also = []) {
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join('/')).filter((f) => !/(^|\/)\.|^_(headers|redirects|routes\.json|worker\.js)$/.test(f)).sort();
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8'), silent = pagesIn(files).filter((f) => !/<script\b[^>]*\bsrc="[^"]*\/dawn-offline\.js"/.test(read(f)));
  if (!files.includes('index.html')) throw new Error(`${dir} has no index.html`);
  if (silent.length) throw new Error(`does not load Dawn Offline: ${silent.join(', ')}; add ${OFFLINE_TAG}`);
  return offlineSw({ read }, files, also);
}
function offline(dir, rest) {
  const file = path.join(dir, 'sw.js'), sw = offlineFolder(dir, (rest.find((a) => a.startsWith('--also=')) || '--also=').slice(7).split(',').filter(Boolean));
  if (!rest.includes('--check')) fs.writeFileSync(file, sw);
  else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== sw) { console.log(`FAIL ${file} is not the list of files in this folder, so some would not open offline: run \`offline ${dir}\``); return 1; }
  console.log(`dawn-publish offline: OK (${sw.match(/^  "/gm).length} files)`);
  return 0;
}
const routesText = (exclude) => JSON.stringify({ version: 1, include: ['/*'], exclude }, null, 2) + '\n';

/** The repo's own middleware, loaded as Pages bundles it: an ES module importing the two JSON files. */
async function loadGuard(repo) {
  const src = repo.read('functions/_middleware.js');
  const at = src.indexOf(MIDDLEWARE);
  assert.ok(at >= 0, 'functions/_middleware.js does not hold the shared Dawn Publish block');
  const rest = src.slice(0, at) + src.slice(at + MIDDLEWARE.length);
  assert.match(rest, /^export const onRequest = (publish|\[\s*publish\b[^\]]*\]);$/m, 'functions/_middleware.js must export `publish` as onRequest, first in line');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dawn-publish-'));
  try {
    fs.mkdirSync(path.join(tmp, 'functions'));
    fs.writeFileSync(path.join(tmp, '_routes.json'), JSON.stringify(repo.routes));
    fs.writeFileSync(path.join(tmp, 'dawn-publish.json'), JSON.stringify(repo.config));
    fs.writeFileSync(path.join(tmp, 'functions/m.mjs'), MIDDLEWARE.replace(/(from '\.\.\/[\w-]+\.json')/g, "$1 with { type: 'json' }"));
    return await import(pathToFileURL(path.join(tmp, 'functions/m.mjs')).href);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** The link media card of the home page (Dawn rule 2026-11-20; a bare link blocks a launch). What is wrong with it, or nothing.
 *  The nine og tags carry the picture's size and alt text, so a messenger shows the card on the first share. */
const OG = ['site_name', 'type', 'url', 'title', 'description', 'image', 'image:width', 'image:height', 'image:alt'];
export function mediaCard(html) {
  const tags = {}, page = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>/gi, '');
  for (const [tag] of page.matchAll(/<meta\b[^>]*>/gi)) {
    const at = (n) => tag.match(new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find((x) => x != null)?.trim() ?? '';
    const key = (at('property') || at('name')).toLowerCase();
    if (key) (tags[key] ??= []).push(at('content'));
  }
  const bad = OG.map((k) => `og:${k}`).concat('twitter:card').filter((k) => !tags[k]?.[0]).map((k) => `${k} is missing or empty`);
  if (tags.description?.length !== 1 || !tags.description[0]) bad.push(`description must be there once, found ${tags.description?.length ?? 0}`);
  for (const k of ['og:image', 'og:url']) if (tags[k]?.[0] && !/^https:\/\//.test(tags[k][0])) bad.push(`${k} must be a full https address`);
  return bad;
}

export async function check(dir) {
  const errors = [], repo = load(dir);
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  if (!repo.routes) return ['_routes.json is missing'];
  need(repo.files.includes('dawn-publish.json') && repo.config.host, 'dawn-publish.json with a "host" is missing');
  need(repo.files.includes('404.html'), '404.html is missing: the middleware answers with it');
  need(JSON.stringify(repo.routes.include) === '["/*"]', '_routes.json include must be ["/*"]: anything narrower lets a path skip the function');
  need(repo.routes.include.length + repo.routes.exclude.length <= 100, 'Pages allows 100 rules in _routes.json');
  need(repo.routes.exclude.every((r) => r.startsWith('/') && r.length <= 100 && !r.slice(0, -1).includes('*') && r !== '/*'), '_routes.json exclude: each rule is a path or a /folder/*, 100 characters at most');
  for (const [f, why] of Object.entries(repo.config.public)) need(typeof why === 'string' && why.trim(), `dawn-publish.json public "${f}" has no reason`);
  for (const r of [...repo.config.private, ...Object.keys(repo.config.public)]) need(repo.files.some((f) => covers(r, f)), `dawn-publish.json lists "${r}", which is not in the repo`);
  let guard; try { guard = await loadGuard(repo); } catch (e) { errors.push(e.message.split('\n')[0]); return errors; }
  const { isPublic, publish } = guard;

  if (repo.files.includes('index.html')) for (const why of mediaCard(repo.read('index.html'))) errors.push(`index.html link media card: ${why}`);
  const site = siteFiles(repo), url = (f) => '/' + encodeURI(f);
  for (const f of site) need(isPublic(url(f)), `${f} is a site file but is not on the allowlist (it answers 404): run \`sync\`, or list it in dawn-publish.json "private"`);
  for (const f of repo.files) if (isPrivate(repo, f)) need(!isPublic(url(f)), `${f} is repo-only but would be published`);
  const urls = new Set(['/', ...repo.files.map(url), ...repo.files.map((f) => url(f).replace(/(index)?\.html$/, ''))]);
  for (const r of repo.routes.exclude) need(r.endsWith('*') ? [...urls].some((u) => u.startsWith(r.slice(0, -1))) : urls.has(r), `_routes.json rule ${r} matches no file`);
  const redirects = repo.files.includes('_redirects') ? repo.read('_redirects').split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((p) => p.startsWith('/')) : [];
  for (const p of redirects) need(isPublic(p) || repo.config.functions.includes(p), `_redirects rule ${p} would answer 404: list it in dawn-publish.json "functions"`);
  const seen = new Set();
  for (const { from, to, strong } of references(repo, site)) {
    if (site.includes(to) || seen.has(to) || NEVER.test(to) || (!strong && (byName(to) || repo.config.private.some((r) => covers(r, to))))) continue;
    seen.add(to); errors.push(`${from} points at ${to}, which is not published: give it a reason in dawn-publish.json "public", or drop the link`);
  }

  if (repo.config.offline) {
    need(repo.files.includes('sw.js') && repo.read('sw.js') === offlineSw(repo), 'sw.js is not the list of files this site publishes, so some would not open offline: run `sync`');
    for (const f of pages(repo)) need(repo.read(f).includes(OFFLINE_TAG), `${f} does not load Dawn Offline: add ${OFFLINE_TAG}`);
  }

  const ask = async (p, method = 'GET') => {
    let served = false;
    const r = await publish({ request: new Request('https://site.test' + p, { method }), env: { ASSETS: { fetch: async (u) => new Response(new URL(u).pathname === '/404' ? 'PAGE' : 'LEAK') } }, next: async () => { served = true; return new Response('ASSET'); } });
    return { served, status: r.status, body: await r.text() };
  };
  for (const p of ['/README.md', '/README%2Emd', '//README.md', '/.github/workflows/dawn-publish.yml', '/.github%2Fworkflows%2Fdawn-publish.yml', '/dawn-publish.json', '/no-such-page']) {
    const r = await ask(p); need(!r.served && r.status === 404 && r.body === 'PAGE', `${p} must answer the 404 page`);
  }
  for (const p of ['/', '/index.html', ...repo.config.functions.map((f) => f.replace('*', 'x'))]) need((await ask(p)).served, `${p} must reach the site`);
  return errors;
}

const UA = 'dawn-publish-check';
// The edge challenges some clients from CI runners, so a challenged fetch is asked once more through curl.
const curl = (url) => new Promise((done) => execFile('curl', ['-sSL', '-m', '20', '-A', UA, '-w', '\n%{http_code} %header{cf-mitigated}', url], { maxBuffer: 1 << 26 }, (e, out) => {
  if (e) return done(null);
  const cut = out.lastIndexOf('\n'), [status, mitigated] = out.slice(cut + 1).split(' ');
  done({ status: Number(status), body: out.slice(0, cut), blocked: mitigated === 'challenge' });
}));
async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache', 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      const a = { status: r.status, body: await r.text(), blocked: r.headers.get('cf-mitigated') === 'challenge' };
      return a.blocked ? (await curl(url)) || a : a;
    } catch (e) { if (i >= tries) return { status: 0, body: '', error: e.cause?.code || e.message }; }
  }
}
const pool = async (items, n, fn) => { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift()) !== undefined;) await fn(x); })); };
const annotate = (level, title, lines) => { if (lines.length && process.env.GITHUB_ACTIONS) console.log(`::${level} title=${title}::${lines.join('\n').replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`); };

/** Paths to ask a live site for. Every exact rule, three files of each folder rule, up to 25 private files. */
export function livePaths(repo) {
  const site = siteFiles(repo), pick = (a, n) => a.filter((_, i) => i % Math.ceil(a.length / n || 1) === 0);
  const pub = repo.routes.exclude.flatMap((r) => (r === '/404' ? [] : r.endsWith('*') ? pick(site.filter((f) => ('/' + encodeURI(f)).startsWith(r.slice(0, -1))), 3).map((f) => '/' + encodeURI(f)) : [r]));
  const priv = repo.files.filter((f) => isPrivate(repo, f)), first = priv.filter((f) => f === 'README.md' || f.startsWith('.github/workflows/'));
  return { pub: [...new Set(pub)], priv: [...new Set([...first, ...pick(priv, 20)])].map((f) => '/' + encodeURI(f)).concat('/no-such-page-dawn-publish') };
}
async function live(dir, base, wait) {
  const repo = load(dir), { pub, priv } = livePaths(repo), until = Date.now() + wait * 1000;
  base = (base || 'https://' + repo.config.host).replace(/\/$/, '');
  for (;;) {
    const bad = [], blocked = [];
    await pool([...pub.map((p) => [p, 200]), ...priv.map((p) => [p, 404])], 12, async ([p, want]) => {
      const r = await get(base + p);
      if (r.blocked) blocked.push(p); else if (r.status !== want) bad.push(`${p}: ${r.status || r.error}, want ${want}`);
    });
    if (!bad.length || Date.now() > until) {
      for (const b of bad) console.log('FAIL ' + b);
      if (blocked.length) console.log(`BLOCKED ${blocked.length} paths challenged at the edge (not proven)`);
      annotate('error', 'dawn-publish live', bad); annotate('warning', 'dawn-publish blocked', blocked);
      console.log(`dawn-publish live: ${bad.length ? 'FAIL' : blocked.length ? 'NOT PROVEN' : 'OK'} ${base}: ${priv.length} private paths, ${pub.length} site paths`);
      return bad.length ? 1 : 0;
    }
    await new Promise((r) => setTimeout(r, 20000));
  }
}

/** The preview URL in the summary of the "Cloudflare Pages" check of a commit. */
export const previewUrl = (summary) => (/Preview URL:[\s\S]*?href='(https:\/\/[\w.-]+\.pages\.dev)'/.exec(summary || '') || [])[1] || null;
async function preview(dir) {
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_TOKEN: token } = process.env, t0 = Date.now(), minutes = () => (Date.now() - t0) / 60000;
  for (;;) {
    const r = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' } }).catch(() => null);
    const cf = r?.ok ? (await r.json()).check_runs.find((c) => c.name.startsWith('Cloudflare Pages')) : null;
    if (cf?.status === 'completed') {
      const url = previewUrl(cf.output.summary);
      if (cf.conclusion !== 'success' || !url) { console.log(`FAIL the Pages build of this commit: ${cf.conclusion}`); return 1; }
      return live(dir, url, 90);
    }
    if (minutes() > (cf ? 20 : 6)) { const why = cf ? 'the Pages build is still running after 20 minutes' : 'no Cloudflare Pages build for this commit after 6 minutes'; console.log('FAIL ' + why); annotate('error', 'dawn-publish preview', [why]); return 1; }
    await new Promise((x) => setTimeout(x, 15000));
  }
}

const PROBES = ['README.md', '.github/workflows/dawn-publish.yml', '.github/workflows/dawn-gate.yml', '.github/workflows/dawn-chrome.yml', '.github/workflows/test.yml', '.github/workflows/smoke.yml', '.gitignore', 'package.json'];
/** A repo file served as itself. The home page served for an unknown path (soft 200) is the dawn-404 check's job. */
export const leaks = (r) => r.status === 200 && r.body.trim() !== '' && !/^\s*(<!--[\s\S]*?-->\s*)*<(!doctype|html)/i.test(r.body);
async function fleet() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const pending = JSON.parse(fs.readFileSync(path.join(here, 'fleet.json'), 'utf8')).pending;
  const products = JSON.parse(fs.readFileSync(path.join(here, '../../../products.json'), 'utf8')).products.filter((p) => p.url && p.status !== 'gelled');
  const bad = [], blocked = [];
  for (const s of Object.keys(pending)) if (!products.some((p) => p.slug === s)) bad.push(`${s}: in fleet.json pending but not on the shelf`);
  await pool(products, 8, async (p) => {
    const served = [], silent = [];
    for (const f of PROBES) {
      const r = await get(new URL('/' + f, p.url).href);
      if (r.blocked) blocked.push(`${p.slug}/${f}`); else if (r.status === 0 || r.status >= 500) silent.push(`${f} (${r.status || r.error})`); else if (leaks(r)) served.push(f);
    }
    if (served.length && !pending[p.slug]) bad.push(`${p.slug}: ${new URL(p.url).host} serves ${served.join(', ')}. Adopt lib/dawn-publish (node dawn-publish.mjs init)`);
    else if (!served.length && !silent.length && pending[p.slug]) bad.push(`${p.slug}: no longer serves repo files, drop it from fleet.json pending`);
    else if (silent.length) bad.push(`${p.slug}: no answer for ${silent.join(', ')}`);
    else console.log(`ok   ${p.slug}${served.length ? ` pending: ${pending[p.slug]}` : ''}`);
  });
  for (const b of bad) console.log('FAIL ' + b);
  annotate('error', 'dawn-publish fleet', bad); annotate('warning', 'dawn-publish blocked', blocked);
  console.log(`dawn-publish fleet: ${bad.length ? 'FAIL' : 'OK'} ${products.length} products, ${blocked.length} answers blocked at the edge (not proven)`);
  return bad.length ? 1 : 0;
}

function sync(dir) {
  let repo = load(dir);
  if (repo.config.offline) { fs.writeFileSync(path.join(dir, 'sw.js'), offlineSw(repo)); repo = load(dir); }
  fs.writeFileSync(path.join(dir, '_routes.json'), routesText(rulesFor(repo)));
}
function init(dir, host) {
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
  let repo = load(dir);
  if (!repo.files.includes('404.html')) throw new Error('no 404.html: make it with lib/dawn-404/v1/stub.js first');
  repo.config.host = host || repo.config.host;
  // A file that only looks repo-only, but a page links to it: keep it published, and say who links it.
  for (let more = true; more;) {
    more = false;
    for (const { from, to, strong } of references(repo, siteFiles(repo))) if (strong && isPrivate(repo, to) && !NEVER.test(to)) { repo.config.public[to] = `linked from ${from}`; more = true; }
  }
  const { functions, private: priv, public: pub, offline } = repo.config;
  put('dawn-publish.json', JSON.stringify({ host: repo.config.host, functions, private: priv, public: pub, ...(offline && { offline }) }, null, 2) + '\n');
  if (!repo.files.includes('functions/_middleware.js')) put('functions/_middleware.js', MIDDLEWARE + '\n' + EXPORT);
  put('.github/workflows/dawn-publish.yml', WORKFLOW);
  sync(dir);
}

async function selftest() {
  let failed = 0;
  const t = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); } };
  const CARD = ['site_name', 'type', 'title', 'description', 'image:width', 'image:height', 'image:alt'].map((k) => `<meta property="og:${k}" content="x">`)
    .concat(['url', 'image'].map((k) => `<meta property="og:${k}" content="https://x.dawnstudio.app/">`), '<meta name="twitter:card" content="summary_large_image">', '<meta name="description" content="x">');
  const repo = async (files, edit) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dawn-publish-self-'));
    const w = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
    execFileSync('git', ['init', '-q', dir]);
    for (const [f, s] of Object.entries({ 'index.html': CARD.join('') + '<a href="/about">a</a><script src="app.js"></script>', '404.html': 'x', 'about.html': 'x', 'app.js': '1', 'img/a.png': '1', 'play/index.html': 'x', 'README.md': 'r', 'test.js': '1', 'tests/a.mjs': '1', '.github/workflows/test.yml': 'x', ...files })) w(f, s);
    init(dir, 'x.dawnstudio.app');
    edit?.(dir, w);
    const errors = await check(dir), rules = load(dir).routes.exclude;
    fs.rmSync(dir, { recursive: true, force: true });
    return { errors, rules };
  };
  const json = (dir, f, fn) => { const p = path.join(dir, f), j = JSON.parse(fs.readFileSync(p, 'utf8')); fn(j); fs.writeFileSync(p, JSON.stringify(j)); };
  const red = async (re, files, edit) => { const { errors } = await repo(files, edit); assert.ok(errors.some((e) => re.test(e)), `expected ${re}, got ${JSON.stringify(errors)}`); };
  await t('a fresh adoption passes and publishes only site files', async () => {
    const r = await repo({});
    assert.deepEqual(r, { errors: [], rules: ['/', '/404', '/about', '/app.js', '/img/*', '/play/*'] });
  });
  await t('a repo-only file on the allowlist is red', () => red(/README\.md is repo-only but would be published/, {}, (d) => json(d, '_routes.json', (j) => j.exclude.push('/README.md'))));
  await t('a folder rule that starts to hold a test is red', () => red(/play\/x\.test\.js is repo-only/, {}, (d, w) => w('play/x.test.js', '1')));
  await t('a new site file that is not on the allowlist is red', () => red(/new\.js is a site file but is not on the allowlist/, {}, (d, w) => w('new.js', '1')));
  await t('a home page that loses any one tag of its link media card is red', async () => {
    assert.deepEqual(mediaCard(CARD.join('')), []);
    for (const gone of CARD) assert.equal(mediaCard(CARD.filter((x) => x !== gone).join('')).length, 1, gone);
    await red(/media card: og:image:alt is missing/, {}, (d, w) => w('index.html', CARD.filter((x) => !x.includes('image:alt')).join('')));
  });
  await t('a card in a comment or a script, a second description and a relative picture are red', () => {
    assert.equal(mediaCard(`<!--${CARD.join('')}--><script>${CARD.join('')}</script>`).length, 11);
    assert.match(mediaCard(CARD.join('') + CARD.at(-1)).join(), /found 2/);
    assert.match(mediaCard(CARD.join('').replace('og:image" content="https://x.dawnstudio.app/', 'og:image" content="/og.png')).join(), /full https/);
  });
  await t('a dead rule is red', () => red(/\/gone matches no file/, {}, (d) => json(d, '_routes.json', (j) => j.exclude.push('/gone'))));
  await t('a page that links to an unpublished file is red', () => red(/index\.html points at GUIDE\.md/, {}, (d, w) => { w('GUIDE.md', 'g'); w('index.html', CARD.join('') + '<a href="/GUIDE.md">g</a>'); }));
  await t('a fetched registry file is seen by init, with its reason', async () => {
    const r = await repo({ 'tuning/P.json': '{}', 'play/index.html': "<script>fetch('../tuning/P.json')</script>" });
    assert.deepEqual(r.errors, []); assert.ok(r.rules.includes('/tuning/*'));
  });
  await t('an edited or unwired middleware is red', async () => {
    await red(/does not hold the shared/, {}, (d, w) => w('functions/_middleware.js', MIDDLEWARE.replace('status: 404', 'status: 200') + EXPORT));
    await red(/first in line/, {}, (d, w) => w('functions/_middleware.js', MIDDLEWARE + 'export const onRequest = [other, publish];\n'));
  });
  await t('a site function stays reachable, behind publish', async () => {
    const wire = (d, w) => { json(d, 'dawn-publish.json', (j) => j.functions.push('/api/*')); w('functions/_middleware.js', "import RL from '../rl.js';\n" + MIDDLEWARE + 'export const onRequest = [publish, RL];\n'); };
    assert.deepEqual((await repo({}, wire)).errors, []);
  });
  await t('a redirect source that the guard would swallow is red', async () => {
    await red(/_redirects rule \/old\.js would answer 404/, { _redirects: '# note\n/old.js /app.js 301\n' });
    assert.deepEqual((await repo({ _redirects: '/old.js /app.js 301\n' }, (d) => json(d, 'dawn-publish.json', (j) => j.functions.push('/old.js')))).errors, []);
  });
  await t('a built folder lists its files, its clean page paths and its app routes; a page without the script and a stale list are red', async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dawn-publish-offline-')), w = (f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); };
    try {
      for (const f of ['index.html', 'settings.html', '404.html']) w(f, f === '404.html' ? 'x' : OFFLINE_TAG);
      w('_next/static/a [b].js', '1'); w('_redirects', '/a /b 302'); w('og.png', '1'); w('tests/app.js', '1');
      assert.equal(offline(d, ['--also=/my']), 0);
      assert.deepEqual(JSON.parse(/= (\[[\s\S]*?\]);/.exec(fs.readFileSync(path.join(d, 'sw.js'), 'utf8'))[1]), ['/_next/static/a%20%5Bb%5D.js', '/', '/settings', '/tests/app.js', '/my', 'https://dawnstudio.app/lib/dawn-offline/v1/dawn-offline.js']);
      assert.equal(offline(d, ['--also=/my', '--check']), 0);
      w('new.js', '1'); assert.equal(offline(d, ['--also=/my', '--check']), 1);
      w('new.html', 'x'); assert.throws(() => offlineFolder(d), /new\.html/);
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });
  const adopt = (d, w) => { for (const f of ['index.html', 'about.html', 'play/index.html']) w(f, CARD.join('') + '<script src="https://dawnstudio.app/lib/dawn-lang/v1/dawn-lang.js" data-x></script>' + OFFLINE_TAG); json(d, 'dawn-publish.json', (j) => { j.offline = true; }); sync(d); };
  await t('an offline site lists every page, file and shared script, and publishes its sw.js', async () => {
    let sw; const r = await repo({ 'og.png': '1' }, (d, w) => { adopt(d, w); sw = fs.readFileSync(path.join(d, 'sw.js'), 'utf8'); });
    assert.deepEqual(r.errors, []); assert.ok(r.rules.includes('/sw.js'));
    assert.deepEqual(JSON.parse(/= (\[[\s\S]*?\]);/.exec(sw)[1]), ['/about', '/app.js', '/img/a.png', '/', '/play/', 'https://dawnstudio.app/lib/dawn-lang/v1/dawn-lang.js', 'https://dawnstudio.app/lib/dawn-offline/v1/dawn-offline.js']);
  });
  await t('a new page that an offline site does not save is red', () => red(/sw\.js is not the list/, {}, (d, w) => { adopt(d, w); w('new.html', OFFLINE_TAG); }));
  await t('a page without the offline script is red', () => red(/about\.html does not load Dawn Offline/, {}, (d, w) => { adopt(d, w); w('about.html', 'x'); }));
  await t('init keeps the offline setting', () => repo({}, (d, w) => { adopt(d, w); init(d); assert.equal(load(d).config.offline, true); }));
  await t('a narrower include is red', () => red(/include must be/, {}, (d) => json(d, '_routes.json', (j) => { j.include = ['/api/*']; })));
  await t('the preview address is read from the Pages check summary', () => {
    assert.equal(previewUrl("<strong>Preview URL:</strong></td><td>\n<a href='https://93.x-1.pages.dev'>u</a><strong>Branch Preview URL:</strong><a href='https://b.x-1.pages.dev'>"), 'https://93.x-1.pages.dev');
    assert.equal(previewUrl('Build failed'), null);
  });
  await t('a leak is a repo file served as itself, not a home page or a 404', () => {
    assert.ok(leaks({ status: 200, body: '# Title' })); assert.ok(leaks({ status: 200, body: 'name: test' }));
    assert.ok(!leaks({ status: 200, body: '\n<!DOCTYPE html><p>' })); assert.ok(!leaks({ status: 200, body: '<!-- a --> <html>' })); assert.ok(!leaks({ status: 404, body: 'name: x' }));
  });
  console.log(failed ? `dawn-publish selftest: ${failed} failed` : 'dawn-publish selftest: OK');
  return failed ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2), args = rest.filter((a) => !a.startsWith('--'));
  const wait = Number((rest.find((a) => a.startsWith('--wait=')) || '--wait=0').slice(7));
  if (cmd === 'init') init(args[0], args[1]);
  else if (cmd === 'sync') sync(args[0]);
  else if (cmd === 'check') {
    const errors = await check(args[0]);
    for (const e of errors) console.log('FAIL ' + e);
    annotate('error', 'dawn-publish check', errors);
    console.log(errors.length ? `dawn-publish: ${errors.length} failed` : 'dawn-publish: OK');
    process.exitCode = errors.length ? 1 : 0;
  } else if (cmd === 'live') process.exitCode = await live(args[0], args[1], wait);
  else if (cmd === 'preview') process.exitCode = await preview(args[0]);
  else if (cmd === 'offline') process.exitCode = offline(args[0], rest);
  else if (cmd === 'fleet') process.exitCode = await fleet();
  else if (cmd === 'selftest') process.exitCode = await selftest();
  else { console.log('usage: dawn-publish.mjs init|sync|check|live|preview|offline|fleet|selftest (see the header)'); process.exitCode = 2; }
}
