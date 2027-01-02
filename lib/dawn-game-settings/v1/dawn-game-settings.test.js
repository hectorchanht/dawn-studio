#!/usr/bin/env node
/* Seam tests for Dawn Game Settings v1 — fail (exit 1) if the 遊戲畫面第一法 settings rule breaks:
 *  - one ⚙ button, >=44px hit area, fixed to a screen corner (left by default, right on request);
 *  - mount() MOVES the game's own language / sound / redeem nodes into the sheet (same node, listeners kept),
 *    and a second copy of a moved control is hidden, not deleted;
 *  - the shared DAWN TESTER UNLOCK box (#dawnRedeem) is adopted by default, also when it appears late;
 *  - open / close toggle the sheet; labels exist in zh / en / ja / ko and follow the game's language key.
 * Runs on a tiny fake DOM (no deps). `--live` also fetches the served copy and checks it is byte-identical.
 * Run: node lib/dawn-game-settings/v1/dawn-game-settings.test.js [--live]
 */
"use strict";
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const FILE = path.join(__dirname, "dawn-game-settings.js");
const L = require(FILE);
let fails = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);

if (L.MIN_HIT < 44) fail(`hit area ${L.MIN_HIT}px < 44px`);
if (!/\.dgs-gear\{position:fixed;[^}]*width:44px;height:44px/.test(L.CSS)) fail("CSS does not pin a fixed 44x44 gear");
if (!/\.dgs-gear\[data-side=right\]\{left:auto;right:/.test(L.CSS)) fail("CSS has no right-corner variant");
if (!/\.dgs-hide\{display:none!important\}/.test(L.CSS)) fail("CSS has no .dgs-hide");
if (!/\.dgs-body>\*\{[^}]*position:static!important/.test(L.CSS)) fail("adopted nodes keep their own absolute/fixed position inside the sheet");
for (const l of ["zh", "en", "ja", "ko"]) for (const k of ["t", "close", "lang", "sound", "redeem", "account", "other"]) if (!L.T[l] || !L.T[l][k]) fail(`missing string ${l}.${k}`);
if (L.langOf("en-US") !== "en" || L.langOf("ja") !== "ja" || L.langOf("ko") !== "ko" || L.langOf("zh-Hant") !== "zh" || L.langOf("") !== "zh") fail("langOf mapping wrong");
ok("static: 44px fixed gear, right variant, .dgs-hide, 4-language strings, langOf");

// ---- fake DOM (ids, classes, tag names; enough for the selectors games pass)
function El(tag, doc) {
  const e = { tagName: tag.toUpperCase(), ownerDocument: doc, parentElement: null, parentNode: null, children: [], attrs: {}, listeners: {}, id: "", hidden: false, textContent: "", title: "", type: "",
    style: { props: {}, setProperty(k, v, p) { this.props[k] = v + (p ? "!" + p : ""); } },
    get className() { return [...this.classList._s].join(" "); }, set className(v) { this.classList._s = new Set(String(v).split(/\s+/).filter(Boolean)); },
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    get firstChild() { return this.children[0] || null; },
    appendChild(c) { if (c.parentElement) c.parentElement.children = c.parentElement.children.filter(x => x !== c); c.parentElement = c.parentNode = e; e.children.push(c); return c; },
    insertBefore(c, ref) { if (c.parentElement) c.parentElement.children = c.parentElement.children.filter(x => x !== c); c.parentElement = c.parentNode = e; const i = e.children.indexOf(ref); e.children.splice(i < 0 ? e.children.length : i, 0, c); return c; },
    setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    addEventListener(t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); },
    dispatch(t, ev) { ev = Object.assign({ type: t, target: e }, ev); (e.listeners[t] || []).forEach(f => f(ev)); return ev; },
    contains(x) { while (x) { if (x === e) return true; x = x.parentElement; } return false; },
    focus() { doc.activeElement = e; }, click() { return e.dispatch("click", {}); } };
  e.classList = { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } };
  return e;
}
function makeDoc() {
  const doc = { readyState: "complete" }; doc.documentElement = El("html", doc); doc.head = El("head", doc); doc.body = El("body", doc);
  doc.documentElement.appendChild(doc.head); doc.documentElement.appendChild(doc.body);
  doc.createElement = t => El(t, doc);
  const all = () => { const out = []; const walk = n => { out.push(n); n.children.forEach(walk); }; walk(doc.documentElement); return out; };
  const match = (n, sel) => sel.startsWith("#") ? n.id === sel.slice(1) : sel.startsWith(".") ? n.classList.contains(sel.slice(1)) : n.tagName === sel.toUpperCase();
  doc.querySelectorAll = sel => all().filter(n => sel.split(",").some(s => match(n, s.trim())));
  doc.querySelector = sel => doc.querySelectorAll(sel)[0] || null;
  doc.getElementById = id => all().find(n => n.id === id) || null;
  const docL = {}; doc.addEventListener = (t, f) => { (docL[t] = docL[t] || []).push(f); }; doc._key = k => (docL.keydown || []).forEach(f => f({ key: k }));
  const store = {}; doc.defaultView = { localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); } } };
  doc._store = store; return doc;
}
function mk(doc, tag, attrs, parent) { const e = El(tag, doc); Object.assign(e, attrs.id ? { id: attrs.id } : {}); if (attrs.cls) e.className = attrs.cls; (parent || doc.body).appendChild(e); return e; }

// ---- behaviour
{
  const doc = makeDoc();
  const title = mk(doc, "div", { id: "title" });
  const lang1 = mk(doc, "div", { cls: "langbar" }, title);
  const b = mk(doc, "button", { cls: "langbtn" }, lang1); let picked = 0; b.addEventListener("click", () => picked++);
  const lang2 = mk(doc, "div", { cls: "langbar" });
  const mute = mk(doc, "button", { id: "muteBtn" });
  const play = mk(doc, "button", { id: "start" });
  const api = L.mount({ langKey: "g-lang", sections: [{ key: "lang", sel: ".langbar" }, { key: "sound", sel: "#muteBtn" }] }, doc);
  const gear = doc.getElementById("dgsGear"), sheet = doc.getElementById("dgsSheet");
  if (!gear || gear.tagName !== "BUTTON" || gear.textContent !== "⚙") fail("no ⚙ button mounted");
  if (doc.querySelectorAll(".dgs-gear").length !== 1) fail("more than one gear");
  if (gear.getAttribute("data-side")) fail("default gear is not the left corner");
  if (doc.getElementById("dgsVeil").tagName !== "DIALOG") fail("the sheet is not in a native dialog: focus can leave it for the game behind");
  if (!sheet.contains(lang1)) fail("first language bar not moved into the sheet");
  if (!lang2.classList.contains("dgs-hide") || lang2.parentElement !== doc.body) fail("second language bar not hidden in place");
  if (!sheet.contains(mute)) fail("sound toggle not moved into the sheet");
  if (sheet.contains(play)) fail("a play control was moved");
  b.click(); if (picked !== 1) fail("moved language button lost its listener");
  ok("mount moves lang + sound nodes (listeners kept), hides the extra copy, leaves play controls");
  // late redeem box (DAWN TESTER UNLOCK mounts on DOMContentLoaded + retries)
  const red = mk(doc, "div", { id: "dawnRedeem", cls: "dawn-redeem" });
  api.adopt(); if (!sheet.contains(red)) fail("late #dawnRedeem not adopted");
  const sec = sheet.children.find(c => c.getAttribute && c.getAttribute("data-key") === "redeem");
  if (!sec || sec.hidden) fail("redeem section not shown once filled");
  ok("late #dawnRedeem adopted into its section");
  if (api.isOpen()) fail("sheet open before the gear is tapped");
  gear.click(); if (!api.isOpen()) fail("gear tap does not open the sheet");
  doc._key("Escape"); if (api.isOpen()) fail("Escape does not close the sheet");
  gear.click(); doc.getElementById("dgsClose").click(); if (api.isOpen()) fail("✕ does not close the sheet");
  ok("gear opens, ✕ / Escape close");
  if (doc.getElementById("dgsTitle").textContent !== "⚙ 設定") fail("zh title wrong: " + doc.getElementById("dgsTitle").textContent);
  doc._store["g-lang"] = "en"; gear.click(); if (doc.getElementById("dgsTitle").textContent !== "⚙ Settings" || gear.getAttribute("aria-label") !== "Settings") fail("labels do not follow the game language key");
  ok("labels follow the game's language key (zh → en)");
}
{
  const doc = makeDoc(); L.mount({ side: "right", noRedeem: true, sections: [] }, doc);
  if (doc.getElementById("dgsGear").getAttribute("data-side") !== "right") fail("side:right not applied");
  if (doc.querySelectorAll(".dgs-sec").length !== 0) fail("noRedeem still adds a redeem section");
  ok("side:right and noRedeem honoured");
}
{
  const doc = makeDoc(); const hud = mk(doc, "div", { id: "hud" }); const hud2 = mk(doc, "div", { id: "hud2" });
  L.mount({ reserve: ["#hud"], noRedeem: true }, doc);
  if (!/60px\)!important$/.test(hud.style.props["padding-left"] || "")) fail("reserve does not pad the HUD on the gear side: " + hud.style.props["padding-left"]);
  if (hud2.style.props["padding-left"]) fail("reserve padded an element it was not given");
  const doc2 = makeDoc(); const h2 = mk(doc2, "div", { id: "hud" }); L.mount({ side: "right", reserve: ["#hud"], noRedeem: true }, doc2);
  if (!h2.style.props["padding-right"] || h2.style.props["padding-left"]) fail("reserve ignores side:right");
  ok("reserve: the HUD gives the corner ⚙ room on its side (left / right)");
}

(async () => {
  if (process.argv.includes("--live")) {
    const want = crypto.createHash("md5").update(fs.readFileSync(FILE)).digest("hex");
    const r = await fetch("https://dawnstudio.app/lib/dawn-game-settings/v1/dawn-game-settings.js");
    const got = crypto.createHash("md5").update(Buffer.from(await r.arrayBuffer())).digest("hex");
    if (r.status !== 200 || got !== want) fail(`live copy ${r.status} md5 ${got} != repo ${want}`); else ok(`live copy byte-identical (md5 ${got})`);
  }
  console.log(fails ? `\n${fails} FAIL` : "\nALL PASS"); process.exit(fails ? 1 : 0);
})();
