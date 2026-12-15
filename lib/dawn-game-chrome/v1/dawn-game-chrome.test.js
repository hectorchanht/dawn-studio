#!/usr/bin/env node
/* Seam tests for Dawn Game Chrome v1 — fail (exit 1) if the Dawn-Design §7 game chrome rule (conv-482) breaks:
 *  - mount() renders ONE header (data-game-chrome=header) along the top and ONE nav of footer tabs
 *    (data-game-chrome=footer) along the bottom, both inside the game host (they frame the pinned stage);
 *  - footer tabs: 2–5 (fewer or more throws), one row (no wrap), each a <button> >= 44px tall, the current one
 *    marked aria-current=page and drawn apart (colour + top indicator), labels follow the game's language;
 *  - a tap on another tab calls onTab(key, prev); returning false vetoes the switch; the current tab is a no-op;
 *  - the game's HUD is MOVED (same node, listeners kept) into the header slot, not copied;
 *  - sizes are published on the host as --dgc-top / --dgc-bottom.
 * Runs on a tiny fake DOM (no deps). `--live` also fetches the served copy and checks it is byte-identical.
 * Run: node lib/dawn-game-chrome/v1/dawn-game-chrome.test.js [--live]
 */
"use strict";
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const FILE = path.join(__dirname, "dawn-game-chrome.js");
const SERVED = "https://dawnstudio.app/lib/dawn-game-chrome/v1/dawn-game-chrome.js";
const L = require(FILE);
let fails = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);

// ---- static
if (L.MIN_TABS !== 2 || L.MAX_TABS !== 5) fail(`tab bounds ${L.MIN_TABS}–${L.MAX_TABS}, want 2–5`);
if (!/\.dgc-header\{top:0;/.test(L.CSS)) fail("header not pinned to the top edge");
if (!/\.dgc-tabs\{bottom:0;display:flex;flex-wrap:nowrap/.test(L.CSS)) fail("footer tabs not one non-wrapping row on the bottom edge");
if (!/\.dgc-header,\.dgc-tabs\{position:absolute;left:0;right:0/.test(L.CSS)) fail("chrome is not full-width absolute inside the host (would scroll or shift the pinned stage)");
const minH = (L.CSS.match(/\.dgc-tab\{[^}]*min-height:(\d+)px/) || [])[1];
if (!(+minH >= 44)) fail(`tab hit height ${minH}px < 44px`);
if (!/\.dgc-tab\[aria-current=page\]\{color:[^;]+;[^}]*box-shadow:inset 0 3px 0/.test(L.CSS)) fail("current tab not set apart by colour + indicator");
if (!/\.dgc-slot>\*\{position:static!important/.test(L.CSS)) fail("adopted HUD keeps its own absolute position inside the header");
if (!/safe-area-inset-top/.test(L.CSS) || !/safe-area-inset-bottom/.test(L.CSS)) fail("chrome ignores the notch / home indicator safe areas");
if (!/prefers-reduced-motion/.test(L.CSS)) fail("no reduced-motion rule");
for (const l of ["zh", "en", "ja", "ko"]) if (!L.NAV[l]) fail(`missing nav label ${l}`);
if (L.text({ zh: "紀錄", en: "Records" }, "en") !== "Records" || L.text({ zh: "紀錄" }, "ko") !== "紀錄" || L.text(l => l + "!", "ja") !== "ja!" || L.text("Run", "zh") !== "Run") fail("label resolution wrong");
for (const n of [0, 1, 6]) { let threw = false; try { L.check({ tabs: Array.from({ length: n }, (_, i) => ({ key: "t" + i })) }); } catch (e) { threw = true; } if (!threw) fail(`${n} tabs accepted (want 2–5)`); }
{ let threw = false; try { L.check({ tabs: [{ key: "a" }, { key: "a" }] }); } catch (e) { threw = true; } if (!threw) fail("duplicate tab keys accepted"); }
ok("static: top header + one-row bottom tabs, 2–5 tabs enforced, 44px hit, current tab set apart, safe areas, labels");

// ---- fake DOM
function El(tag, doc) {
  const e = { tagName: tag.toUpperCase(), ownerDocument: doc, parentElement: null, children: [], attrs: {}, listeners: {}, id: "", textContent: "", type: "", className: "",
    style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
    appendChild(c) { if (c.parentElement) c.parentElement.children = c.parentElement.children.filter(x => x !== c); c.parentElement = e; e.children.push(c); return c; },
    setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; }, removeAttribute(k) { delete e.attrs[k]; },
    addEventListener(t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); },
    click() { (e.listeners.click || []).forEach(f => f({ type: "click", target: e })); },
    contains(x) { while (x) { if (x === e) return true; x = x.parentElement; } return false; },
    getBoundingClientRect() { return { height: e.tagName === "HEADER" ? 58 : e.tagName === "NAV" ? 61 : 0 }; } };
  return e;
}
function makeDoc(lang) {
  const doc = {}; doc.documentElement = El("html", doc); doc.head = El("head", doc); doc.body = El("body", doc);
  doc.documentElement.appendChild(doc.head); doc.documentElement.appendChild(doc.body); if (lang) doc.documentElement.setAttribute("lang", lang);
  doc.createElement = t => El(t, doc);
  const all = () => { const out = []; const walk = n => { out.push(n); n.children.forEach(walk); }; walk(doc.documentElement); return out; };
  doc.querySelectorAll = sel => all().filter(n => sel.startsWith("#") ? n.id === sel.slice(1) : n.tagName === sel.toUpperCase());
  doc.getElementById = id => all().find(n => n.id === id) || null;
  doc.defaultView = {};
  return doc;
}

{
  const doc = makeDoc("zh-Hant");
  const wrap = El("div", doc); wrap.id = "wrap"; doc.body.appendChild(wrap);
  const hud = El("div", doc); hud.id = "hud"; wrap.appendChild(hud); let hudClicks = 0; hud.addEventListener("click", () => hudClicks++);
  let lang = "zh"; const calls = []; let veto = false;
  const api = L.mount(wrap, { adopt: "#hud", active: "run", lang: () => lang,
    tabs: [{ key: "run", label: { zh: "逐日", en: "Run" } }, { key: "records", label: { zh: "紀錄", en: "Records" } }, { key: "settings", label: { zh: "設定", en: "Settings" } }],
    onTab: (k, p) => { calls.push(k + "<" + p); return veto ? false : undefined; } }, doc);
  const header = doc.getElementById("dgcHeader"), nav = doc.getElementById("dgcTabs");
  if (!header || header.tagName !== "HEADER" || header.getAttribute("data-game-chrome") !== "header") fail("no header[data-game-chrome=header]");
  if (!nav || nav.tagName !== "NAV" || nav.getAttribute("data-game-chrome") !== "footer") fail("no nav[data-game-chrome=footer]");
  if (header && header.parentElement !== wrap) fail("header not inside the game host");
  if (nav && nav.parentElement !== wrap) fail("tabs not inside the game host");
  if (doc.querySelectorAll("header").length !== 1 || doc.querySelectorAll("nav").length !== 1) fail("more than one header / nav");
  const tabs = nav ? nav.children : [];
  if (tabs.length !== 3 || tabs.some(b => b.tagName !== "BUTTON" || b.type !== "button")) fail("tabs are not 3 <button type=button>");
  if (tabs.map(b => b.textContent).join("|") !== "逐日|紀錄|設定") fail("zh labels wrong: " + tabs.map(b => b.textContent).join("|"));
  if (nav.getAttribute("aria-label") !== L.NAV.zh) fail("nav has no landmark label");
  if (api.active() !== "run" || doc.getElementById("dgcTab-run").getAttribute("aria-current") !== "page") fail("starting tab not current");
  if (tabs.filter(b => b.getAttribute("aria-current") === "page").length !== 1) fail("not exactly one current tab");
  if (hud.parentElement !== api.slot || !header.contains(hud)) fail("HUD not moved into the header slot");
  hud.click(); if (hudClicks !== 1) fail("moved HUD lost its listener");
  if (wrap.style.props["--dgc-top"] !== "58px" || wrap.style.props["--dgc-bottom"] !== "61px") fail("sizes not published: " + JSON.stringify(wrap.style.props));
  doc.getElementById("dgcTab-records").click();
  if (calls.join() !== "records<run" || api.active() !== "records") fail("tap did not switch via onTab: " + calls.join());
  if (doc.getElementById("dgcTab-run").getAttribute("aria-current") !== null) fail("old tab still current");
  doc.getElementById("dgcTab-records").click();
  if (calls.length !== 1) fail("tap on the current tab fired onTab again");
  veto = true; doc.getElementById("dgcTab-settings").click();
  if (api.active() !== "records") fail("onTab returning false did not veto the switch");
  veto = false;
  api.setActive("run"); if (api.active() !== "run" || calls.length !== 2) fail("setActive should not fire onTab");
  lang = "en"; api.relabel();
  if (tabs.map(b => b.textContent).join("|") !== "Run|Records|Settings") fail("labels did not follow the game language");
  if (nav.getAttribute("aria-label") !== L.NAV.en) fail("nav label did not follow the language");
  api.adopt(); if (api.slot.children.length !== 1) fail("re-adopt duplicated the HUD");
  ok("behaviour: header + footer tabs in the host, HUD moved not copied, onTab / veto / no-op, sizes published, relabel");
}

(async () => {
  if (process.argv.includes("--live")) {
    const md5 = b => crypto.createHash("md5").update(b).digest("hex");
    const local = fs.readFileSync(FILE);
    const res = await fetch(SERVED, { cache: "no-store" });
    const body = Buffer.from(await res.arrayBuffer());
    if (res.status !== 200 || md5(body) !== md5(local)) fail(`served copy ${res.status} ${md5(body)} != repo ${md5(local)}`);
    else ok(`live: ${SERVED} MD5 ${md5(local)} == repo`);
  }
  if (fails) { console.log(`dawn-game-chrome: ${fails} failure(s)`); process.exit(1); }
  console.log("OK dawn-game-chrome v1");
})();
