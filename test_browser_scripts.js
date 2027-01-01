#!/usr/bin/env node
/* Seam tests for scripts a visitor's browser runs: sw.js (service worker), blog/lang.js (language switch), the
 * theme, and lib/dawn-map (the boards of every Dawn game). Browser scripts run unmodified in a vm with faked globals.
 * Run: node test_browser_scripts.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
const { seamTests } = require("./scripts/seam-test.cjs");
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
function langPage(saved, { storageThrows = false, noSwitch = false } = {}) {
  const LANGS = ["en", "yue", "cmn", "cmns"], mem = { "dawn-lang": saved };
  const blocks = Object.fromEntries(LANGS.map(l => [l, { hidden: false }]));
  const buttons = Object.fromEntries(LANGS.map(l => [l, { attrs: { "data-lang": l }, getAttribute(n) { return this.attrs[n] ?? null; },
    setAttribute(n, v) { this.attrs[n] = v; }, addEventListener(_, f) { this.click = f; } }]));
  const document = { title: "original",
    documentElement: { lang: noSwitch ? "en" : "", getAttribute: n => ({ "data-title-en": "Title", "data-title-yue": "標題" })[n] ?? null },
    querySelectorAll: s => (s === "[data-lang]" ? (noSwitch ? [] : Object.values(buttons)) : [blocks[s.replace(".i18n-", "")]]) };
  const boom = () => { throw new Error("storage blocked"); };
  const localStorage = storageThrows ? { getItem: boom, setItem: boom }
    : { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  vm.runInNewContext(read("blog/lang.js"), { document, localStorage });
  return { document, buttons, mem, shown: () => LANGS.filter(l => !blocks[l].hidden),
    pressed: () => LANGS.filter(l => buttons[l].attrs["aria-pressed"] === "true") };
}

/* The theme: the head init script of a real page, then lib/dawn-theme/v1/switch.js and one click on the switch. */
async function themePage(saved) {
  const mem = { ...(saved && { "dawn-theme": saved }) }, attrs = {}, meta = {}, on = {}, btn = {};
  const document = { documentElement: { style: {}, setAttribute: (n, v) => { attrs[n] = v; }, getAttribute: n => attrs[n] ?? null },
    querySelector: s => (s.startsWith("meta") ? { setAttribute: (n, v) => { meta[n] = v; } } : null),
    querySelectorAll: s => (s === "[data-theme-switch]" ? [{ addEventListener: (_, f) => { btn.click = f; } }] : []) };
  const localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  vm.runInNewContext(read("games.html").match(/<script data-theme-init>(.*?)<\/script>/s)[1], { document, localStorage });
  const first = { theme: attrs["data-theme"], chrome: meta.content };
  Object.assign(globalThis, { document, window: { localStorage, addEventListener: (k, f) => { on[k] = f; } } });
  Object.defineProperty(globalThis, "localStorage", { value: localStorage, configurable: true, writable: true });
  await import("./lib/dawn-theme/v1/switch.js?" + Math.random());
  return { first, attrs, meta, mem, btn, on };
}

const { t, finish } = seamTests();

(async () => {
  await t("theme: the first visit is dark, a saved choice wins, a broken one falls back to dark", async () => {
    assert.deepEqual((await themePage()).first, { theme: "dark", chrome: "#0d0e10" });
    assert.deepEqual((await themePage("light")).first, { theme: "light", chrome: "#f7f8f5" });
    assert.equal((await themePage("teal")).first.theme, "dark");
  });
  await t("theme: a click switches, saves and recolours the browser bar; another tab follows", async () => {
    const p = await themePage();
    p.btn.click();
    assert.deepEqual([p.attrs["data-theme"], p.mem["dawn-theme"], p.meta.content], ["light", "light", "#f7f8f5"]);
    p.on.storage({ key: "dawn-theme", newValue: "dark" });
    assert.equal(p.attrs["data-theme"], "dark");
  });
  await t("blog: a post in one language keeps its own <html lang> and the visitor's saved choice", async () => {
    const p = langPage("cmn", { noSwitch: true });
    assert.deepEqual([p.document.documentElement.lang, p.document.title, p.mem["dawn-lang"]], ["en", "original", "cmn"]);
  });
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

  /* lib/check-libs.js proves that good routes pass; these prove that bad ones do not. */
  const M = require("./lib/dawn-map/v1/dawn-map.js");
  await t("map: each way a route can be broken is reported", () => {
    const says = (pts, min) => M.validate(pts, 16, 11, min).map(e => e.replace(/[ :]*-?\d.*$/, ""));
    assert.deepEqual(says([[0, 1], [5, 1], [5, 4]]), []);
    assert.deepEqual(says([[0, 1], [5, 4]]), ["diagonal waypoint step"]);
    assert.deepEqual(says([[14, 1], [16, 1]]), ["out of bounds", "entrance not on an edge"]);
    assert.deepEqual(says([[0, 1], [3, 1], [2, 1]]), ["repeats"]);
    assert.deepEqual(says([[0, 1], [5, 1]], 22), ["too short"]);
    assert.throws(() => M.route("no-such", 16, 11, M.rng(1)), /unknown template/);
  });
  await t("map: a level keeps its board - the same seed gives the same route in every game and every release", () => {
    const draw = (id, seed) => JSON.stringify(M.route(id, 16, 11, M.rng(seed)));
    for (const id of M.templateIds()) assert.equal(draw(id, 7), draw(id, 7), id);
    assert.ok(new Set(Array.from({ length: 20 }, (_, i) => draw("double-bend", i))).size > 10, "seeds no longer vary the board");
    /* games rebuild a level from its seed, so these exact numbers must not move */
    const r = M.rng(7);
    assert.deepEqual([r(), r(), r()].map(x => Math.floor(x * 1e6)), [11704, 61958, 976907]);
    assert.equal(draw("double-bend", 7), "[[0,1],[6,1],[6,9],[11,9],[11,3],[15,3]]");
  });
  await t("map: a game cannot flip what a terrain means", () => {
    const ok = tuning => M.checkTuning(tuning).length === 0;
    assert.ok(ok({ water: { groundSpeedMul: 0.5 }, ice: { groundSpeedMul: 1.1 }, lava: { dotPerSec: 9 } }) && ok(undefined));
    for (const bad of [{ water: { groundSpeedMul: 1 } }, { water: { groundSpeedMul: 0 } }, { ice: { groundSpeedMul: 0.9 } },
      { lava: { dotPerSec: -1 } }, { lava: { dotPerSec: NaN } }, { lava: { dotPerSec: "3" } }, { rock: { rangeAdd: 1 } }, { void: {} }])
      assert.ok(!ok(bad), JSON.stringify(bad));
  });

  finish();
})();
