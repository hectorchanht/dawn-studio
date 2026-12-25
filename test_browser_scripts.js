#!/usr/bin/env node
/* Seam tests for the two scripts every visitor runs that had none: sw.js (service worker) and
 * blog/lang.js (language switch). Each runs unmodified in a vm with faked browser globals.
 * Run: node test_browser_scripts.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const ORIGIN = "https://dawnstudio.app";
const settle = () => new Promise(r => setTimeout(r, 5));

/* A page under the service worker: net maps path -> body string | {status, body} | undefined (offline). */
function swWorld() {
  const store = new Map([["dawnstudio-v2", new Map()]]), on = {}, w = { net: {}, store, claimed: false };
  const key = r => (typeof r === "string" ? ORIGIN + r : r.url);
  const caches = {
    keys: async () => [...store.keys()],
    delete: async k => store.delete(k),
    open: async k => { if (!store.has(k)) store.set(k, new Map()); return { put: async (r, res) => { store.get(k).set(key(r), res); } }; },
    match: async r => { for (const c of store.values()) { const hit = c.get(key(r)); if (hit) return hit.clone(); } },
  };
  const fetch = async r => {
    const a = w.net[new URL(r.url).pathname];
    if (a === undefined) throw new TypeError("offline");
    return new Response(a.body ?? a, { status: a.status ?? 200 });
  };
  const self = { addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {}, location: { origin: ORIGIN },
    clients: { claim: async () => { w.claimed = true; } } };
  vm.runInNewContext(read("sw.js"), { self, caches, fetch, URL, Promise });
  w.activate = async () => { let p; on.activate({ waitUntil: x => { p = x; } }); await p; };
  /* returns undefined when the worker leaves the request to the browser */
  w.get = async (p, { mode = "cors", method = "GET" } = {}) => {
    let out;
    on.fetch({ request: { url: new URL(p, ORIGIN).href, method, mode }, respondWith: x => { out = x; } });
    const res = await out;
    await settle();
    return res && { status: res.status, body: await res.text() };
  };
  return w;
}

/* blog/lang.js on a tiny DOM: one block and one button per language. */
function langPage(saved, { storageThrows = false } = {}) {
  const LANGS = ["en", "yue", "cmn", "cmns"], mem = { "dawn-lang": saved };
  const blocks = Object.fromEntries(LANGS.map(l => [l, { hidden: false }]));
  const buttons = Object.fromEntries(LANGS.map(l => [l, { attrs: { "data-lang": l }, getAttribute(n) { return this.attrs[n] ?? null; },
    setAttribute(n, v) { this.attrs[n] = v; }, addEventListener(_, f) { this.click = f; } }]));
  const document = { title: "original",
    documentElement: { lang: "", getAttribute: n => ({ "data-title-en": "Title", "data-title-yue": "標題" })[n] ?? null },
    querySelectorAll: s => (s === "[data-lang]" ? Object.values(buttons) : [blocks[s.replace(".i18n-", "")]]) };
  const boom = () => { throw new Error("storage blocked"); };
  const localStorage = storageThrows ? { getItem: boom, setItem: boom }
    : { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  vm.runInNewContext(read("blog/lang.js"), { document, localStorage });
  return { document, buttons, mem, shown: () => LANGS.filter(l => !blocks[l].hidden),
    pressed: () => LANGS.filter(l => buttons[l].attrs["aria-pressed"] === "true") };
}

let failed = 0, knownOpen = 0;
/* known: a bug reported but not yet fixed in the product file. Prints BUG without failing the run. */
async function t(name, fn, { known = false } = {}) {
  try { await fn(); console.log(`ok   ${name}${known ? " (known bug now passes - drop the known flag)" : ""}`); }
  catch (e) {
    if (known) { knownOpen++; console.log(`BUG  ${name}\n     ${e.message}`); }
    else { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
  }
}

(async () => {
  await t("sw: a page visit shows the new deploy, never the cached copy", async () => {
    const w = swWorld();
    w.net["/apps"] = "v1"; await w.get("/apps", { mode: "navigate" });
    w.net["/apps"] = "v2";
    assert.equal((await w.get("/apps", { mode: "navigate" })).body, "v2");
  });
  await t("sw: offline, a visited page opens from cache and an unvisited one falls back to home", async () => {
    const w = swWorld();
    w.net = { "/": "home", "/apps": "apps" };
    await w.get("/", { mode: "navigate" }); await w.get("/apps", { mode: "navigate" });
    w.net = {};
    assert.equal((await w.get("/apps", { mode: "navigate" })).body, "apps");
    assert.equal((await w.get("/games", { mode: "navigate" })).body, "home");
  });
  await t("sw: an error page is shown but never cached", async () => {
    const w = swWorld();
    w.net["/apps"] = "good"; await w.get("/apps", { mode: "navigate" });
    w.net["/apps"] = { status: 500, body: "broken" };
    assert.equal((await w.get("/apps", { mode: "navigate" })).status, 500);
    w.net = {};
    assert.equal((await w.get("/apps", { mode: "navigate" })).body, "good");
  });
  await t("sw: an asset is served from cache at once and refreshed for the next view", async () => {
    const w = swWorld();
    w.net["/logo.svg"] = "old"; await w.get("/logo.svg");
    w.net["/logo.svg"] = "new";
    assert.equal((await w.get("/logo.svg")).body, "old");
    assert.equal((await w.get("/logo.svg")).body, "new");
  });
  await t("sw: writes and other origins are left to the browser", async () => {
    const w = swWorld();
    assert.equal(await w.get("/x", { method: "POST" }), undefined);
    assert.equal(await w.get("https://example.com/a.js"), undefined);
  });
  await t("sw: activating drops caches from older versions and takes over open pages", async () => {
    const w = swWorld();
    w.store.set("dawnstudio-v1", new Map());
    await w.activate();
    assert.deepEqual([...w.store.keys()], ["dawnstudio-v2"]);
    assert.ok(w.claimed);
  });
  /* dawnstudio.app/admin* is a private Worker on the same origin, so it is inside this worker's scope. */
  await t("sw: /admin API reads always come from the server and are never stored", async () => {
    const w = swWorld();
    w.net["/admin/api/keys"] = "active"; await w.get("/admin/api/keys");
    w.net["/admin/api/keys"] = "revoked";
    const second = await w.get("/admin/api/keys");
    const stored = [...w.store.get("dawnstudio-v2").keys()].filter(k => k.includes("/admin"));
    assert.ok(second === undefined || second.body === "revoked", `reload after a change still shows "${second && second.body}"`);
    assert.deepEqual(stored, []);
    w.net["/admin"] = "signed in"; await w.get("/admin", { mode: "navigate" });
    w.net = { "/administrators": "site page" };
    assert.equal(await w.get("/admin", { mode: "navigate" }), undefined);
    assert.equal((await w.get("/administrators")).body, "site page");
  });

  await t("lang: English by default; only one language block shows", () => {
    const p = langPage(undefined);
    assert.deepEqual([p.shown(), p.pressed(), p.document.documentElement.lang, p.document.title], [["en"], ["en"], "en", "Title"]);
  });
  await t("lang: the homepage's saved \"zh\" opens as 粵語 and is saved back as \"zh\"", () => {
    const p = langPage("zh");
    assert.deepEqual([p.shown(), p.document.documentElement.lang, p.document.title, p.mem["dawn-lang"]], [["yue"], "zh-Hant", "標題", "zh"]);
  });
  await t("lang: clicking switches block, button, <html lang> and the saved choice", () => {
    const p = langPage("en");
    p.buttons.cmns.click();
    assert.deepEqual([p.shown(), p.pressed(), p.document.documentElement.lang, p.mem["dawn-lang"]], [["cmns"], ["cmns"], "zh-Hans", "cmns"]);
  });
  await t("lang: an unknown saved value or blocked storage still shows English", () => {
    assert.deepEqual(langPage("klingon").shown(), ["en"]);
    assert.deepEqual(langPage("en", { storageThrows: true }).shown(), ["en"]);
  });

  if (failed) { console.log(`${failed} failed`); process.exit(1); }
  console.log(knownOpen ? `all passed (${knownOpen} known bug open)` : "all passed");
})();
