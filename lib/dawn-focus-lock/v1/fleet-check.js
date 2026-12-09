#!/usr/bin/env node
/* Fleet check for Dawn Focus Lock v1 — ONE FUNCTION ONE PATH for the GAME FOCUS LOCK.
 *
 * Every Dawn game on the shelf (products.json, shelf "game", not gelled) must mount the ONE shared lock:
 *   <script src="https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js"> + DawnFocusLock.mount(...)
 * Exit 1 when any live game:
 *   COPY    — carries its own lock: a vendored file (vendor/dawn-focus-lock*), the lib loaded from any other URL,
 *             or a private reducer / page pin (DawnGameLock, dgl-locked, scrollLocked, nextScrollLock, an inlined
 *             copy of the lib's CSS). Never allowed, pending or not: a new focus-lock that copies instead of
 *             reusing fails here.
 *   MISSING — mounts no shared lock, and is not listed in fleet.json "pending" (with the reason it is still open).
 *   STALE   — is listed in "pending" but already mounts the shared lock (drop it from the list: the list only shrinks).
 * The page and its same-origin <script src> files are read (bundled games keep the mount in /assets/*.js).
 *
 *   node lib/dawn-focus-lock/v1/fleet-check.js             live: every shelf game
 *   node lib/dawn-focus-lock/v1/fleet-check.js --selftest  offline: proves COPY / MISSING / STALE each fail
 */
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const LIB = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";
const FLEET = JSON.parse(fs.readFileSync(path.join(__dirname, "fleet.json"), "utf8"));

const COPY_MARKERS = [
  [/vendor\/dawn-focus-lock/, "vendored copy vendor/dawn-focus-lock*"],
  [/\bDawnGameLock\b|\bdgl-locked\b/, "private DawnGameLock block"],
  [/\bscrollLocked\b|\bnextScrollLock\b/, "private scroll-lock reducer"],
  [/\.dawn-lock-toggle\{width:44px;height:44px/, "inlined copy of the lib's CSS"],
  [/function next\(locked, ev\)/, "inlined copy of the lib's reducer"],
];

/** Classify one game from its page text + same-origin script texts. */
function classify(html, scripts) {
  const all = [html].concat(scripts || []).join("\n");
  const srcs = [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)].map(m => m[1]);
  const copies = COPY_MARKERS.filter(([re]) => re.test(all)).map(([, why]) => why);
  srcs.filter(s => /dawn-focus-lock/.test(s) && s !== LIB).forEach(s => copies.push("lock lib loaded from " + s));
  if (copies.length) return { state: "COPY", why: [...new Set(copies)].join("; ") };
  if (srcs.includes(LIB) && (/DawnFocusLock\.mount\(/.test(all) || (/\bDawnFocusLock\b/.test(all) && /\.mount\(/.test(all)))) return { state: "SHARED", why: "mounts " + LIB };
  return { state: "NONE", why: srcs.includes(LIB) ? "loads the lib but never mounts it" : "no shared lock on the page" };
}

/** Verdict for one game: ok / fail message. */
function verdict(slug, c) {
  const pend = FLEET.pending[slug];
  if (c.state === "COPY") return { ok: false, msg: `${slug}: COPY — ${c.why}. Mount ${LIB} and delete the copy.` };
  if (c.state === "SHARED") return pend ? { ok: false, msg: `${slug}: STALE pending entry — it mounts the shared lock now; drop it from fleet.json` } : { ok: true, msg: `${slug}: shared lock` };
  return pend ? { ok: true, msg: `${slug}: PENDING (${c.why}) — ${pend}` } : { ok: false, msg: `${slug}: MISSING — ${c.why}` };
}

function games() {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, "products.json"), "utf8"));
  const ps = Array.isArray(d) ? d : d.products;
  return ps.filter(p => p.shelf === "game" && p.status !== "gelled" && !(p.slug in FLEET.exempt));
}

async function get(url) {
  const r = await fetch(url, { redirect: "follow", headers: { "cache-control": "no-cache" } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.text();
}

async function live() {
  let fails = 0;
  for (const slug of Object.keys(FLEET.pending)) if (!games().some(g => g.slug === slug)) { fails++; console.log(`FAIL ${slug}: in fleet.json pending but not a shelf game`); }
  for (const g of games()) {
    try {
      const html = await get(g.url);
      const origin = new URL(g.url).origin;
      const own = [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)].map(m => new URL(m[1], g.url)).filter(u => u.origin === origin);
      const scripts = await Promise.all(own.map(u => get(u.href).catch(() => "")));
      const v = verdict(g.slug, classify(html, scripts));
      if (!v.ok) fails++;
      console.log((v.ok ? "ok   " : "FAIL ") + v.msg + `  [${g.url}]`);
    } catch (e) { fails++; console.log(`FAIL ${g.slug}: ${e.message}`); }
  }
  return fails;
}

function selftest() {
  let fails = 0; const expect = (cond, m) => { if (!cond) { fails++; console.log("FAIL selftest: " + m); } else console.log("ok   selftest: " + m); };
  const shared = `<script src="${LIB}"></script><script>var L=DawnFocusLock.mount(document.body,{});</script>`;
  const P = FLEET.pending; const saved = Object.assign({}, P); for (const k of Object.keys(P)) delete P[k];
  try {
    expect(verdict("g", classify(shared)).ok, "a game that mounts the shared lib passes");
    expect(verdict("g", classify(`<script src="/assets/app.js"></script>`, [`import "${LIB}"`])).ok === false, "a bundle that never mounts it fails (MISSING)");
    expect(verdict("g", classify(`<script src="/assets/a.js"></script><script src="${LIB}"></script>`, ["x=DawnFocusLock.mount(el,{})"])).ok, "a mount inside a same-origin bundle counts");
    expect(!verdict("g", classify(shared + `<script>if(!window.DawnFocusLock)document.write('<script src="vendor/dawn-focus-lock.js"><\\/script>')</script>`)).ok, "a vendored fallback copy fails (COPY)");
    expect(!verdict("g", classify(`<script src="https://cdn.example/dawn-focus-lock.js"></script><script>DawnFocusLock.mount(b,{})</script>`)).ok, "the lib loaded from another URL fails (COPY)");
    expect(!verdict("g", classify(`<button id="lockBtn"></button><script>var scrollLocked=false;function nextScrollLock(l,e){}</script>`)).ok, "a private reducer fails (COPY)");
    expect(!verdict("g", classify(shared + "<script>const DawnGameLock={}</script>")).ok, "a private DawnGameLock next to the shared lib still fails (COPY)");
    expect(verdict("g", classify(`<script src="${LIB}"></script><script src="/assets/i.js"></script>`, ['const u=window.DawnFocusLock;a=u.mount(s,{inline:!0})'])).ok, "a minified bundle mount (u=window.DawnFocusLock; u.mount) counts");
    expect(!verdict("g", classify("<canvas></canvas>")).ok, "a game with no lock and no pending entry fails (MISSING)");
    P.g = "open todo";
    expect(verdict("g", classify("<canvas></canvas>")).ok, "a game listed in pending may still lack the lock");
    expect(!verdict("g", classify(shared)).ok, "a pending entry for a game that already mounts it fails (STALE)");
    expect(!verdict("g", classify(`<script>var scrollLocked=1</script>`)).ok, "pending never excuses a copy");
  } finally { delete P.g; Object.assign(P, saved); }
  return fails;
}

(async () => {
  const fails = process.argv.includes("--selftest") ? selftest() : await live();
  console.log(fails ? `${fails} FAILED` : "dawn-focus-lock fleet ok");
  process.exit(fails ? 1 : 0);
})();

module.exports = { classify, verdict, LIB };
