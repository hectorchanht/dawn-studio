#!/usr/bin/env node
/* Fleet check for Dawn Glyph Lib v1 — a game sign comes from the one dictionary (fleet chassis C6).
 * Reads the live page and same-origin scripts of every shelf game. Exit 1 when one:
 *   COPY    — loads the lib from another URL or carries its source;
 *   UNKNOWN — asks for an id the dictionary does not have (svg() draws nothing for it, so the player sees a hole);
 *   PRIVATE — draws its own sign on the 24x24 icon grid, and is not in fleet.json with its reason;
 *   STALE   — is in fleet.json but has no private sign any more.
 * Pictures (sprites, beasts, scenery) are not signs: they do not use the icon grid. The theme switch's sun and moon are shared code.
 *   node lib/dawn-glyph/v1/fleet-check.js             live
 *   node lib/dawn-glyph/v1/fleet-check.js --selftest  offline
 */
"use strict";
const path = require("path");
const { scriptSrcs, games, page } = require("../../fleet-pages.js");
const DG = require("./dawn-glyph.js");
const LIB = "https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js";
const PENDING = require(path.join(__dirname, "fleet.json"));

function verdict(slug, html, scripts, pending) {
  const all = [html, ...(scripts || [])].join("\n").replace(/<!--[\s\S]*?-->/g, "").replace(/(^|\s)\/\*[^\n]*?\*\//g, "$1"), why = pending[slug], no = (msg) => ({ ok: false, msg: `${slug}: ${msg}` });
  const other = scriptSrcs(html).find((s) => /dawn-glyph/.test(s) && s.split("?")[0] !== LIB);
  if (other || /Dawn Glyph Lib v1 — the one icon identity/.test(all)) return no(`COPY — ${other || "the lib's source is inlined"}. Load ${LIB}`);
  const unknown = [...new Set([...all.matchAll(/\bdata-g(?:lyph)?=["']([a-z][a-z0-9-]*)["']/g)].map((m) => m[1]).filter((id) => !DG.has(id)))];
  if (unknown.length) return no(`UNKNOWN sign ${unknown.join(", ")}: register it in the dictionary first`);
  const own = [...all.matchAll(/<svg\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)].map((m) => m[0]).filter((t) => /viewBox=\\?["']0 0 24 24/.test(t) && !/data-glyph=|class=\\?["'](?:moon|sun)\b/.test(t));
  if (!own.length) return why ? no("STALE entry in fleet.json, it has no private sign") : { ok: true, msg: `${slug}: every sign is in the dictionary` };
  return why ? { ok: true, msg: `${slug}: LISTED (${own.length}) — ${why}` } : no(`PRIVATE sign ×${own.length} (${own[0].slice(0, 90)})`);
}

async function live() {
  const list = games(), gone = Object.keys(PENDING).filter((s) => !list.some((g) => g.slug === s));
  gone.forEach((s) => console.log(`FAIL ${s}: in fleet.json but not a shelf game`));
  const got = await Promise.all(list.map(async (g) => { try { const p = await page(g.url); return verdict(g.slug, p.html, p.scripts, PENDING); } catch (e) { return { ok: false, msg: `${g.slug}: ${e.message}` }; } }));
  got.forEach((v) => console.log((v.ok ? "ok   " : "FAIL ") + v.msg));
  return gone.length + got.filter((v) => !v.ok).length;
}

function selftest() {
  const lib = `<script src="${LIB}?v=1.16.0"></script>`, own = '<svg width="20" viewBox="0 0 24 24"><path d="M1 1"/></svg>', rows = [
    [true, "the shared lib with a known id", lib + '<i data-g="jade"></i>'], [false, "an id the dictionary does not have", lib + '<i data-g="my-sword"></i>'],
    [false, "a private sign in the page", lib + own], [false, "a private sign in a bundle", lib, ["el.innerHTML='" + own + "'"]], [false, "a private sign written with escaped quotes", lib, ['x="<svg viewBox=\\"0 0 24 24\\">"']],
    [true, "a picture off the icon grid", lib + '<svg viewBox="0 0 54 58"></svg>'], [true, "the theme switch", lib + '<svg class="moon" viewBox="0 0 24 24"></svg>'], [true, "a commented-out sign", lib + `<!-- ${own} -->\n/* each data-g="my-id" */`],
    [false, "a copied file", '<script src="/vendor/dawn-glyph.js"></script>'], [true, "a listed game", lib + own, [], { g: "todo" }], [false, "a stale entry", lib, [], { g: "todo" }]];
  return rows.filter(([want, m, html, js, pend]) => { const ok = verdict("g", html, js, pend || {}).ok === want; console.log((ok ? "ok   " : "FAIL ") + "selftest: " + m); return !ok; }).length;
}

(async () => {
  const fails = process.argv.includes("--selftest") ? selftest() : await live();
  console.log(fails ? `${fails} FAILED` : "dawn-glyph fleet ok");
  process.exit(fails ? 1 : 0);
})();
