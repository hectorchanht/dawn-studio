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
module.exports = { scriptSrcs, games, page };
