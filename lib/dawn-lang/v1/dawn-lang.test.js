#!/usr/bin/env node
/* Seam tests for Dawn Lang v1 — fail (exit 1) if the visitor's language is dropped anywhere:
 *  codes, read order, the app's own key, a toggle (saved + every Dawn link + the address bar), links drawn later,
 *  a one-language app, 简体 -> 繁中 fallback, blocked storage, links that must stay untouched, and products.json hosts.
 * `--live` also checks that the served copy is byte-identical.
 * Run: node lib/dawn-lang/v1/dawn-lang.test.js [--live]
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const FILE = path.join(__dirname, "dawn-lang.js"), SRC = fs.readFileSync(FILE, "utf8");
const ROOT = path.join(__dirname, "..", "..", "..");

/** A page: html lang, links, storage, address bar. `app` runs after the lib, like the app's own script. */
function page({ url = "https://a.dawnstudio.app/", store = {}, attrs = { "data-langs": "en,zh" }, html = "en", hrefs = [], blocked = false, app, button } = {}) {
  const observers = [], adds = [], listeners = {};
  const A = h => { const a = { h, getAttribute: () => a.h, setAttribute: (k, v) => { a.h = v; }, closest: () => a }; return a; };
  const links = hrefs.map(A);
  const root = { _lang: html };
  Object.defineProperty(root, "lang", { get() { return root._lang; }, set(v) { root._lang = v; observers.forEach(f => f()); } });
  const ctx = { URL, URLSearchParams, console, location: new URL(url),
    history: { state: { k: 1 }, replaceState(s, t, u) { ctx.location = new URL(u); ctx.kept = s; } },
    MutationObserver: class { constructor(f) { this.f = f; } observe(_, o) { (o.childList ? adds : observers).push(this.f); } },
    document: { documentElement: root, readyState: "loading", querySelectorAll: () => links, querySelector: q => button && button(q, root),
      addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
      currentScript: attrs && { src: "https://dawnstudio.app/lib/dawn-lang/v1/dawn-lang.js", hasAttribute: k => k in attrs, getAttribute: k => (k in attrs ? attrs[k] : null) } } };
  const no = () => { throw new Error("SecurityError"); };
  ctx.localStorage = blocked ? { getItem: no, setItem: no } : { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  ctx.globalThis = ctx;
  vm.runInNewContext(SRC, ctx);
  const p = { D: ctx.DawnLang, store, links, root, ctx, fire: (t, a) => (listeners[t] || []).forEach(f => f({ target: a })), add: n => adds.forEach(f => f([{ addedNodes: [n] }])), rewrite: n => adds.forEach(f => f([{ type: "attributes", target: n }])), late: h => { const a = A(h); links.push(a); return a; } };
  if (app) app(p);
  p.fire("DOMContentLoaded");
  return p;
}
const boots = (fallback = "en", langs = ["en", "zh"]) => p => { p.root.lang = (p.D.pick(langs) || fallback) === "zh" ? "zh-Hant" : p.D.pick(langs) || fallback; };
const OTHER = "https://b.dawnstudio.app/x?life=laozi#top";
const T = {
  "codes: every Dawn spelling maps to one wire code"() {
    const { D } = page();
    for (const c of ["zh", "zh-Hant", "zh-HK", "zh_TW", "yue", "cmn"]) assert.equal(D.norm(c), "zh", c);
    for (const c of ["zhs", "cmns", "zh-Hans", "zh-CN"]) assert.equal(D.norm(c), "zh-Hans", c);
    assert.deepEqual(["en-US", "ja", "pt-BR"].map(D.norm), ["en", "ja", "pt"]);
    for (const c of ["", null, undefined, "<script>", "e", "../x"]) assert.equal(D.norm(c), null, String(c));
  },
  "load: ?lang= beats storage beats the app default, and is remembered"() {
    assert.equal(page({ url: "https://a.dawnstudio.app/?lang=zh", store: { "dawn-lang": "en" }, app: boots() }).root.lang, "zh-Hant");
    const s = {}; page({ url: "https://a.dawnstudio.app/?lang=zh", store: s, app: boots() }); assert.equal(s["dawn-lang"], "zh");
    assert.equal(page({ store: s, app: boots() }).root.lang, "zh-Hant", "reload without the param");
    assert.equal(page({ app: boots() }).root.lang, "en");
  },
  "load: a language the app does not have is never stored, yet its links still carry it"() {
    const s = { "dawn-lang": "en" }, p = page({ url: "https://a.dawnstudio.app/?lang=ja", store: s, hrefs: [OTHER], app: boots() });
    assert.equal(s["dawn-lang"], "en"); assert.equal(p.root.lang, "en"); assert.match(p.links[0].h, /lang=ja/);
  },
  "load: junk in ?lang= is ignored"() {
    const s = {}, p = page({ url: "https://a.dawnstudio.app/?lang=%3Cscript%3E", store: s, hrefs: [OTHER], app: boots() });
    assert.equal(s["dawn-lang"], undefined); assert.match(p.links[0].h, /lang=en/);
  },
  "own key: filled in the app's own code before the app reads it"() {
    const s = { "x-lang": "en" };
    page({ url: "https://a.dawnstudio.app/?lang=zh", store: s, attrs: { "data-langs": "en,zh-HK", "data-key": "x-lang" } });
    assert.equal(s["x-lang"], "zh-HK");
    const j = {}; page({ url: "https://a.dawnstudio.app/?lang=zh", store: j, attrs: { "data-langs": "en,zh-TW", "data-key": "language", "data-json": "" } });
    assert.equal(j.language, '"zh-TW"');
    const t = { "x-lang": "zh" }; page({ store: t, attrs: { "data-langs": "en,zh", "data-key": "x-lang" } });
    assert.equal(t["x-lang"], "zh", "no wish on record: the app's own choice stays");
  },
  "toggle: saved, every Dawn link rewritten, other params and hash kept"() {
    const p = page({ hrefs: [OTHER, "https://openmusic.lol/"], app: boots() });
    assert.equal(p.links[0].h, "https://b.dawnstudio.app/x?life=laozi&lang=en#top");
    p.root.lang = "zh-Hant";
    assert.equal(p.store["dawn-lang"], "zh");
    assert.deepEqual(p.links.map(a => a.h), ["https://b.dawnstudio.app/x?life=laozi&lang=zh#top", "https://openmusic.lol/?lang=zh"]);
  },
  "toggle after arriving by ?lang=: a reload keeps the new choice"() {
    const p = page({ url: "https://a.dawnstudio.app/p?lang=zh&q=1", hrefs: [OTHER], app: boots() });
    p.root.lang = "en";
    assert.equal(p.ctx.location.search, "?lang=en&q=1"); assert.deepEqual(p.ctx.kept, { k: 1 });
    assert.equal(p.store["dawn-lang"], "en"); assert.match(p.links[0].h, /lang=en/);
    assert.equal(page({ url: p.ctx.location.href, store: p.store, app: boots() }).root.lang, "en");
  },
  "a page that keeps no choice: its own button is pressed once, only when the page shows another language"() {
    const asked = [], button = (q, root) => ({ click() { asked.push(q); root.lang = "zh-Hant"; } });
    const attrs = { "data-langs": "en,zh", "data-click": "#b-{lang}" }, s = { "dawn-lang": "zh" };
    const p = page({ store: s, attrs, button, hrefs: [OTHER] });
    assert.deepEqual(asked, ["#b-zh"]); assert.equal(p.root.lang, "zh-Hant"); assert.match(p.links[0].h, /lang=zh/); assert.equal(s["dawn-lang"], "zh");
    page({ store: { "dawn-lang": "en" }, attrs, button }); page({ attrs, button }); assert.equal(asked.length, 1);
    page({ store: s, attrs, button: () => null });
  },
  "links drawn later are fixed when they are added, and before the browser follows them"() {
    const p = page({ url: "https://a.dawnstudio.app/?lang=zh", app: boots() }), a = p.late(OTHER);
    p.fire("pointerdown", a); assert.match(a.h, /lang=zh/);
    const b = p.late(OTHER), c = p.late(OTHER);
    p.add({ nodeType: 3 }); p.add(Object.assign(b, { nodeType: 1, matches: () => true, querySelectorAll: () => [c] }));
    assert.match(b.h, /lang=zh/); assert.match(c.h, /lang=zh/);
    b.h = OTHER; p.rewrite(b); assert.match(b.h, /lang=zh/, "an href the app rewrites in place");
  },
  "one-language app: the saved choice stays and its links carry it"() {
    const s = { "dawn-lang": "zh" }, p = page({ store: s, attrs: { "data-langs": "en" }, hrefs: [OTHER] });
    assert.equal(s["dawn-lang"], "zh"); assert.match(p.links[0].h, /lang=zh/);
  },
  "简体 falls back to 繁中 without being flattened"() {
    const s = { "dawn-lang": "cmns" }, p = page({ store: s, hrefs: [OTHER], app: boots() });
    assert.equal(p.root.lang, "zh-Hant"); assert.equal(s["dawn-lang"], "cmns"); assert.match(p.links[0].h, /lang=zh-Hans/);
  },
  "blocked storage: no throw, the link still carries the language"() {
    const p = page({ url: "https://a.dawnstudio.app/?lang=zh", blocked: true, hrefs: [OTHER], app: boots() });
    assert.equal(p.root.lang, "zh-Hant"); assert.match(p.links[0].h, /lang=zh/);
  },
  "left alone: same site, outside links, files, APIs, mail"() {
    const same = ["/about", "#x", "https://a.dawnstudio.app/y", "https://example.com/", "https://notdawnstudio.app/", "https://dawnstudio.app.evil.com/",
      "https://dawnstudio.app/logo.png", "https://dawnstudio.app/lib/x", "https://mcp.dawnstudio.app/", "mailto:a@dawnstudio.app", "javascript:void(0)"];
    const p = page({ hrefs: same.slice(), app: boots() }); p.root.lang = "zh-Hant";
    assert.deepEqual(p.links.map(a => a.h), same);
  },
  "every products.json address is known as Dawn"() {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, "products.json"), "utf8")), { D } = page();
    for (const x of d.products || d) if (x.url) assert.ok(D.isDawn(new URL(x.url).hostname), `${x.slug}: add ${x.url} to DOMAINS`);
  },
};
(async () => {
  let bad = 0;
  for (const [n, f] of Object.entries(T)) { try { f(); console.log("ok   " + n); } catch (e) { bad++; console.log(`FAIL ${n}\n     ${e.message}`); } }
  if (process.argv.includes("--live")) {
    const t = await (await fetch("https://dawnstudio.app/lib/dawn-lang/v1/dawn-lang.js", { cache: "no-store" })).text();
    if (t === SRC) console.log("ok   live copy is byte-identical"); else { bad++; console.log("FAIL live copy differs"); }
  }
  process.exit(bad ? 1 : 0);
})();
