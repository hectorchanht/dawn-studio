// The live pages of every shelf game, for the fleet checks (dawn-map, dawn-glyph). A page or script that cannot be read throws.
"use strict";
const scriptSrcs = (html) => [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)].map((m) => m[1]);
const games = () => { const all = require("../products.json"); return (Array.isArray(all) ? all : all.products).filter((p) => p.shelf === "game" && p.status !== "gelled"); };
const text = async (u) => { const r = await fetch(u, { headers: { "cache-control": "no-cache" } }); if (!r.ok) throw new Error(`${u} -> HTTP ${r.status}`); return r.text(); };
/** { html, scripts }: the page and the text of its same-origin scripts. */
async function page(url) {
  const html = await text(url), own = scriptSrcs(html).map((s) => new URL(s, url)).filter((u) => u.origin === new URL(url).origin);
  return { html, scripts: await Promise.all(own.map((u) => text(u.href))) };
}
/** Judge every shelf game with verdict(slug, html, scripts) -> { ok, msg }; `listed` = slugs with a written reason. Prints, returns the number of failures. */
async function judge(verdict, listed, skip = () => false) {
  const list = games(), gone = listed.filter((s) => !list.some((g) => g.slug === s)).map((s) => ({ ok: false, msg: `${s}: has a written reason but is not a shelf game` }));
  const got = await Promise.all(list.filter((g) => !skip(g.slug)).map(async (g) => { try { const p = await page(g.url); return verdict(g.slug, p.html, p.scripts); } catch (e) { return { ok: false, msg: `${g.slug}: ${e.message}` }; } }));
  return [...gone, ...got].filter((v) => { console.log((v.ok ? "ok   " : "FAIL ") + v.msg); return !v.ok; }).length;
}
/** Offline half: rows of [should pass, what it shows, html, scripts, reasons]. */
const selftest = (verdict, rows) => rows.filter(([want, what, html, scripts, why]) => { const ok = verdict("g", html, scripts, why || {}).ok === want; console.log((ok ? "ok   " : "FAIL ") + "selftest: " + what); return !ok; }).length;
/** Print the result and leave. */
const finish = (name, fails) => { console.log(fails ? `${fails} FAILED` : `${name} ok`); process.exit(fails ? 1 : 0); };
module.exports = { scriptSrcs, judge, selftest, finish };
