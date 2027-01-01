#!/usr/bin/env node
/* Seam tests for Dawn 404 v1 — fail (exit 1) if the shared not-found page breaks:
 *  - copy: EN + 繁中 strings ported from dawnstudio.app/404.html; product name escaped; home + shelf links;
 *  - render(): draws into #dawn-404, sets title + html lang, the EN/繁中 toggle switches and is remembered;
 *  - beacon(): exactly one not_found { path, referrer } through Dawn Analytics, path without query/hash,
 *    referrer reduced to origin + path; no DA = no throw;
 *  - the inlined Dawn Analytics module is the pinned canonical copy (check-analytics-inline.py PINNED_MD5);
 *  - stub(): loads the lib by its one URL, carries slug/name/type, escapes, uses no relative asset URL
 *    (a 404 is served at any depth), rejects a bad slug/type; fromShelf() maps products.json.
 * `--live` also fetches the served copy and checks it is byte-identical.
 * Run: node lib/dawn-404/v1/dawn-404.test.js [--live]
 */
"use strict";
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const FILE = path.join(__dirname, "dawn-404.js");
const L = require(FILE);
const S = require(path.join(__dirname, "stub.js"));
const ROOT = path.join(__dirname, "..", "..", "..");
let fails = 0, seen = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => { console.log((fails > seen ? "FAIL " : "ok   ") + m); seen = fails; };

// ---- copy (content is canon: ported, not rewritten)
const site404 = fs.readFileSync(path.join(ROOT, "404.html"), "utf8");
for (const k of ["h1"]) for (const l of ["en", "zh"]) if (!site404.includes(L.STR[l][k])) fail(`${l}.${k} is not the dawnstudio.app/404.html copy`);
if (!site404.includes("The link may be old, or the page may have moved. Everything Dawn Studio makes lives on the app shelf.")) fail("EN body drifted from dawnstudio.app/404.html");
if (L.STR.en.p !== "The link may be old, or the page may have moved. Everything Dawn Studio makes lives on the app shelf.") fail("EN body is not the canon copy");
if (L.STR.zh.p !== "連結可能已過時，或頁面已經搬走。Dawn Studio 所有作品都在 App 一覽。" || !site404.includes(L.STR.zh.p)) fail("ZH body is not the canon copy");
for (const l of ["en", "zh"]) for (const k of ["title", "h1", "p", "home", "shelf", "lang"]) if (!L.STR[l][k]) fail(`missing string ${l}.${k}`);
const h = L.html({ name: "<b>X&Y</b>", home: "/play/" }, "en");
if (h.includes("<b>X&Y</b>") || !h.includes("&lt;b&gt;X&amp;Y&lt;/b&gt;")) fail("product name not escaped");
if (!/class="button" href="\/play\/"/.test(h)) fail("home button does not go to data-home");
if (!h.includes('href="https://dawnstudio.app/?lang=en"') || !L.html({ name: "N" }, "zh").includes('href="https://dawnstudio.app/?lang=zh"')) fail("the Dawn Studio shelf link is missing or drops the language");
if (!L.html({ name: "N" }, "zh").includes("返回 N")) fail("zh home label wrong");
if (L.langOf(null, "zh-HK") !== "zh" || L.langOf(null, "en-US") !== "en" || L.langOf("en", "zh-TW") !== "en" || L.langOf("bogus", "") !== "en") fail("langOf mapping wrong");
ok("copy: canon EN/繁中, escaped name, home + shelf links, language pick");

// ---- render on a tiny fake DOM
function El(tag) {
  const e = { tagName: tag.toUpperCase(), id: "", children: [], innerHTML: "", textContent: "", attrs: {}, listeners: {},
    appendChild(c) { e.children.push(c); return c; }, getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    addEventListener(t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); } };
  return e;
}
function makeDoc(withMain) {
  const doc = { title: "", documentElement: { lang: "en" }, head: El("head"), body: El("body") };
  const main = El("main"); main.id = "dawn-404";
  if (withMain) doc.body.appendChild(main);
  doc.createElement = t => El(t);
  doc.getElementById = id => doc.body.children.find(c => c.id === id) || null;
  return doc;
}
{
  const store = { m: {}, getItem(k) { return this.m[k] || null; }, setItem(k, v) { this.m[k] = String(v); } };
  const doc = makeDoc(true);
  const lang = L.render(doc, { product: "openbible", name: "OpenBible", type: "site" }, store);
  const main = doc.getElementById("dawn-404");
  if (lang !== "en" || doc.title !== "Page not found · OpenBible" || doc.documentElement.lang !== "en") fail(`render title/lang wrong: ${doc.title} ${doc.documentElement.lang}`);
  if (!main.innerHTML.includes("<h1>This page is not here.</h1>") || !main.innerHTML.includes("Back to OpenBible")) fail("render did not draw the page into #dawn-404");
  if (!doc.head.children.some(s => s.tagName === "STYLE" && s.textContent === L.CSS)) fail("render did not add the shared CSS");
  const click = attr => main.listeners.click.forEach(f => f({ target: { getAttribute: k => (k === "data-lang" ? attr : null) } }));
  click("zh");
  if (!main.innerHTML.includes("<h1>找不到這一頁。</h1>") || doc.title !== "找不到頁面 · OpenBible" || doc.documentElement.lang !== "zh-Hant") fail("繁中 toggle did not switch");
  if (store.m["dawn-lang"] !== "zh") fail("language choice not remembered under dawn-lang");
  click(null); click("xx");
  if (!main.innerHTML.includes("找不到這一頁")) fail("a click that is not a language button changed the page");
  const doc2 = makeDoc(false);
  L.render(doc2, { product: "x", name: "X" }, { getItem() { return "zh"; }, setItem() {} });
  if (!doc2.body.children.some(c => c.id === "dawn-404" && c.innerHTML.includes("找不到這一頁"))) fail("render without a stub <main> did not create one / ignored saved dawn-lang");
  globalThis.location = { search: "?lang=zh" };
  const doc3 = makeDoc(true), st3 = { m: { "dawn-lang": "en" }, getItem(k) { return this.m[k] || null; }, setItem(k, v) { this.m[k] = v; } };
  if (L.render(doc3, { product: "x", name: "X" }, st3) !== "zh" || st3.m["dawn-lang"] !== "zh") fail("?lang=zh did not beat the saved choice, or was not kept");
  delete globalThis.location;
  ok("render: draws page + CSS, title/lang, toggle switches and is remembered, creates <main> when missing");
}

// ---- beacon
{
  const calls = [];
  const DA = { init: o => calls.push(["init", o]), track: (e, p) => calls.push(["track", e, p]), flush: () => calls.push(["flush"]) };
  const sent = L.beacon(DA, { product: "openbible", type: "site" }, { pathname: "/old/page", search: "?token=abc", hash: "#x" }, "https://www.google.com/search?q=secret");
  const t = calls.filter(c => c[0] === "track");
  if (!sent || t.length !== 1 || t[0][1] !== "not_found") fail("beacon did not send exactly one not_found");
  else {
    if (JSON.stringify(t[0][2]) !== JSON.stringify({ path: "/old/page", referrer: "https://www.google.com/search" })) fail("not_found props wrong (query/hash leaked?): " + JSON.stringify(t[0][2]));
  }
  if (JSON.stringify(calls[0]) !== JSON.stringify(["init", { game: "openbible", type: "site", version: "dawn-404-v1" }])) fail("DA.init not called with the product slug/type");
  if (calls[calls.length - 1][0] !== "flush") fail("beacon does not flush (a bounce would lose the event)");
  if (JSON.stringify(L.beaconProps({ pathname: "/a" }, "")) !== JSON.stringify({ path: "/a", referrer: "" })) fail("empty referrer not ''");
  if (L.beaconProps({ pathname: "/a" }, "not a url").referrer !== "") fail("bad referrer not ''");
  if (L.beacon(undefined, { product: "x" }, { pathname: "/" }, "") !== false) fail("no DA must be a silent no-op");
  if (L.beacon(DA, { product: "" }, { pathname: "/" }, "") !== false) fail("a stub without data-product must not send");
  ok("beacon: one not_found {path, referrer}, no query/hash, flushed; silent without DA or product");
}

// ---- inlined analytics module = pinned canonical
{
  const src = fs.readFileSync(FILE, "utf8");
  const START = "/* Dawn Game Analytics — shared fleet module";
  const i = src.indexOf(START), m = i < 0 ? null : /^\}\)\(\);?[ \t]*$/m.exec(src.slice(i));
  const pin = /PINNED_MD5 = "([0-9a-f]{32})"/.exec(fs.readFileSync(path.join(ROOT, "check-analytics-inline.py"), "utf8"));
  if (!m || !pin) fail("analytics module or pin not found");
  else {
    const md5 = crypto.createHash("md5").update(src.slice(i, i + m.index + m[0].length)).digest("hex");
    if (md5 !== pin[1]) fail(`inlined Dawn Analytics is stale: md5 ${md5}, pinned ${pin[1]}`);
  }
  if ((src.match(/Dawn Game Analytics — shared fleet module/g) || []).length !== 1) fail("analytics module inlined more than once");
  ok("analytics: inlined module is the pinned canonical copy");
}

// ---- stub
{
  const s = S.stub({ product: "openbible", name: "Open<Bible>", type: "site" });
  if (!s.includes(`<script src="${S.LIB}" data-product="openbible" data-name="Open&lt;Bible&gt;" data-type="site"></script>`)) fail("stub script tag wrong");
  if (S.LIB !== "https://dawnstudio.app/lib/dawn-404/v1/dawn-404.js") fail("stub lib URL moved");
  if ((s.match(/<script/g) || []).length !== 1) fail("stub must load only the shared lib");
  const rel = [...s.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(x => x[1]).filter(u => !/^https:\/\//.test(u) && u !== "/");
  if (rel.length) fail("stub uses relative URLs (break at depth): " + rel.join(", "));
  if (!s.includes('<meta name="robots" content="noindex">') || !s.includes('<main id="dawn-404">')) fail("stub lacks noindex or the fallback <main>");
  const p = S.stub({ product: "nighthunt", name: "NightHunt", type: "game", home: "/play/" });
  if (!p.includes('data-home="/play/"') || !p.includes('<a href="/play/">')) fail("stub ignores home");
  for (const bad of [{ product: "../x", name: "x", type: "app" }, { product: "ok", name: "x", type: "web" }]) {
    let threw = false; try { S.stub(bad); } catch (e) { threw = true; }
    if (!threw) fail("stub accepted " + JSON.stringify(bad));
  }
  const prods = { products: [{ slug: "orbfall", name: "Orbfall", shelf: "game" }, { slug: "openbible", name: "OpenBible", shelf: "open" }] };
  if (JSON.stringify(S.fromShelf("orbfall", prods)) !== JSON.stringify({ product: "orbfall", name: "Orbfall", type: "game" })) fail("fromShelf game mapping");
  if (S.fromShelf("openbible", prods).type !== "app" || S.fromShelf("nope", prods) !== null) fail("fromShelf app/missing mapping");
  ok("stub: one shared script, slug/name/type, escaped, absolute URLs only, home, rejects bad input, shelf defaults");
}

(async () => {
  if (process.argv.includes("--live")) {
    const res = await fetch(S.LIB, { headers: { "cache-control": "no-cache" } });
    const live = Buffer.from(await res.arrayBuffer());
    const local = fs.readFileSync(FILE);
    if (!res.ok || !live.equals(local)) fail(`served ${S.LIB} (HTTP ${res.status}) differs from this file`);
    else ok("live: served copy is byte-identical");
  }
  console.log(fails ? `dawn-404: ${fails} FAIL` : "dawn-404: all seams ok");
  process.exit(fails ? 1 : 0);
})();
