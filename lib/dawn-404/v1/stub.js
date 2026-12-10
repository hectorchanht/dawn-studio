#!/usr/bin/env node
/* Dawn 404 stub maker — the ONLY way a product gets its 404.html (never hand-write or restyle one).
 *   node lib/dawn-404/v1/stub.js <slug> [--name "<Name>"] [--type app|game|site] [--home /play/] > 404.html
 * Name and type default from products.json (type: shelf "game" → game, otherwise app).
 * The stub is plain HTML that Cloudflare Pages serves with HTTP 404 for every unknown path; it loads the shared
 * page (dawn-404.js) by URL and keeps a readable fallback if that script cannot load.
 * stub() is also what fleet-check.js and each product's own test compare against.
 */
"use strict";
const fs = require("fs"), path = require("path");
const LIB = "https://dawnstudio.app/lib/dawn-404/v1/dawn-404.js";

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** The 404.html text for one product. */
function stub(o) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(o.product || "")) throw new Error("bad product slug: " + o.product);
  if (!["app", "game", "site"].includes(o.type)) throw new Error("bad type: " + o.type);
  const name = esc(o.name), home = esc(o.home || "/");
  const homeAttr = o.home && o.home !== "/" ? ` data-home="${home}"` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex">
<title>Page not found · ${name}</title>
</head>
<body>
<!-- Dawn 404 v1 stub: made by dawn-studio lib/dawn-404/v1/stub.js; do not edit, re-run the maker. -->
<main id="dawn-404">
<h1>This page is not here. 找不到這一頁。</h1>
<p><a href="${home}">Back to ${name} · 返回 ${name}</a></p>
<p><a href="https://dawnstudio.app/">Dawn Studio app shelf · Dawn Studio App 一覽</a></p>
</main>
<script src="${LIB}" data-product="${o.product}" data-name="${name}" data-type="${o.type}"${homeAttr}></script>
</body>
</html>
`;
}

/** Defaults for a slug from products.json (null when the slug is not on the shelf). */
function fromShelf(slug, products) {
  const p = (products.products || []).find(x => x.slug === slug);
  if (!p) return null;
  return { product: slug, name: p.name, type: p.shelf === "game" ? "game" : "app" };
}

module.exports = { LIB, stub, fromShelf };

if (require.main === module) {
  const a = process.argv.slice(2), slug = a[0];
  const opt = k => { const i = a.indexOf("--" + k); return i > 0 ? a[i + 1] : undefined; };
  if (!slug) { console.error("usage: stub.js <slug> [--name N] [--type app|game|site] [--home /path/]"); process.exit(2); }
  const products = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "products.json"), "utf8"));
  const o = Object.assign({ product: slug, type: "app" }, fromShelf(slug, products) || {});
  if (opt("name")) o.name = opt("name");
  if (opt("type")) o.type = opt("type");
  if (opt("home")) o.home = opt("home");
  if (!o.name) { console.error(`${slug} is not in products.json: pass --name`); process.exit(2); }
  process.stdout.write(stub(o));
}
