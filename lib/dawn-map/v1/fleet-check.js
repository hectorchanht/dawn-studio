#!/usr/bin/env node
/* Fleet check for Dawn Map Lib v1 — a ground means the same thing in every Dawn game.
 * Reads the live page and same-origin scripts of every shelf game. Exit 1 when one:
 *   COPY    — loads the lib from another URL or carries its source;
 *   PRIVATE — names grounds (a terrain-* glyph, a TERRAINS / BIOMES table) without loading the shared lib,
 *             and is not in fleet.json "pending" with its reason;
 *   STALE   — is in "pending" but already loads the lib.
 * A game with no ground at all passes.
 *   node lib/dawn-map/v1/fleet-check.js             live
 *   node lib/dawn-map/v1/fleet-check.js --selftest  offline
 */
"use strict";
const path = require("path");
const LIB = "https://dawnstudio.app/lib/dawn-map/v1/dawn-map.js";
const FLEET = require(path.join(__dirname, "fleet.json"));
const scriptSrcs = html => [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)].map(m => m[1]);

function verdict(slug, html, scripts, pending) {
  const all = [html, ...(scripts || [])].join("\n"), srcs = scriptSrcs(html), why = pending[slug];
  const other = srcs.find(s => /dawn-map/.test(s) && s.split("?")[0] !== LIB);
  if (other || /Dawn Map Lib v1 — shared terrain/.test(all)) return { ok: false, msg: `${slug}: COPY — ${other || "the lib's source is inlined"}. Load ${LIB}` };
  if (srcs.some(s => s.split("?")[0] === LIB)) return why ? { ok: false, msg: `${slug}: STALE pending entry, it loads the lib now` } : { ok: true, msg: `${slug}: shared lib` };
  const own = all.match(/["'`]terrain-[a-z]+|\b(?:TERRAINS|BIOMES)\s*=/);
  if (!own) return why ? { ok: false, msg: `${slug}: STALE pending entry, it has no ground rules` } : { ok: true, msg: `${slug}: no ground` };
  return why ? { ok: true, msg: `${slug}: PENDING — ${why}` } : { ok: false, msg: `${slug}: PRIVATE ground rules (${own[0]}) without ${LIB}` };
}

async function live() {
  const all = require("../../../products.json"), list = (Array.isArray(all) ? all : all.products).filter(p => p.shelf === "game" && p.status !== "gelled");
  const text = async u => { const r = await fetch(u, { headers: { "cache-control": "no-cache" } }); if (!r.ok) throw new Error(`${u} -> HTTP ${r.status}`); return r.text(); };
  const gone = Object.keys(FLEET.pending).filter(s => !list.some(g => g.slug === s));
  gone.forEach(s => console.log(`FAIL ${s}: in fleet.json pending but not a shelf game`));
  let fails = gone.length;
  for (const g of list.filter(p => !(p.slug in FLEET.exempt))) {
    let v;
    try { // a script that cannot be read is a failure: its ground rules would go unseen
      const html = await text(g.url), own = scriptSrcs(html).map(s => new URL(s, g.url)).filter(u => u.origin === new URL(g.url).origin);
      v = verdict(g.slug, html, await Promise.all(own.map(u => text(u.href))), FLEET.pending);
    } catch (e) { v = { ok: false, msg: `${g.slug}: ${e.message}` }; }
    if (!v.ok) fails++;
    console.log((v.ok ? "ok   " : "FAIL ") + v.msg);
  }
  return fails;
}

function selftest() {
  const tag = u => `<script src="${u}"></script>`, rows = [
    [true, "the shared lib", tag(LIB + "?v=1.1.0")], [true, "no ground", "<canvas></canvas>"],
    [false, "a copied file", tag("/vendor/dawn-map.js")], [false, "an inlined copy", "/* Dawn Map Lib v1 — shared terrain + route templates */"],
    [false, "a private biome table in a bundle", tag("/a.js"), ["const BIOMES = [{id:'swamp'}]"]], [false, "a terrain glyph without the lib", "G('terrain-rock')"],
    [true, "a pending game", "const TERRAINS={}", [], { g: "todo" }], [false, "a stale pending entry", tag(LIB), [], { g: "todo" }]];
  return rows.filter(([want, m, html, js, pend]) => { const ok = verdict("g", html, js, pend || {}).ok === want; console.log((ok ? "ok   " : "FAIL ") + "selftest: " + m); return !ok; }).length;
}

(async () => {
  const fails = process.argv.includes("--selftest") ? selftest() : await live();
  console.log(fails ? `${fails} FAILED` : "dawn-map fleet ok");
  process.exit(fails ? 1 : 0);
})();
