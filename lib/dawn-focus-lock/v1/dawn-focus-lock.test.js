#!/usr/bin/env node
/* Seam tests for Dawn Focus Lock v1 — fail (exit 1) if the GAME FOCUS LOCK rule breaks:
 *  - round start locks, round end unlocks, toggle flips (pure reducer);
 *  - the toggle is >=44px with a >=22px icon, and its icon/aria-pressed swap on every tap;
 *  - locking pins html/body (overflow hidden, overscroll none) and cancels touchmove/wheel on the surface;
 *    unlocking restores the page's own inline styles verbatim;
 *  - destroy removes the button and every guard.
 * Runs on a tiny fake DOM (no deps). `--live` also fetches the served copy and checks it is byte-identical.
 * Run: node lib/dawn-focus-lock/v1/dawn-focus-lock.test.js [--live]
 */
"use strict";
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const FILE = path.join(__dirname, "dawn-focus-lock.js");
const L = require(FILE);
let fails = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);

// ---- reducer
const R = [[false, "roundStart", true], [true, "roundStart", true], [true, "roundEnd", false], [false, "roundEnd", false], [false, "toggle", true], [true, "toggle", false], [true, "bogus", true]];
for (const [a, ev, want] of R) if (L.next(a, ev) !== want) fail(`next(${a}, ${ev}) = ${L.next(a, ev)}, want ${want}`);
ok("reducer: roundStart locks, roundEnd unlocks, toggle flips");
if (L.MIN_HIT < 44) fail(`hit area ${L.MIN_HIT}px < 44px`);
if (L.ICON < 22) fail(`icon ${L.ICON}px < 22px`);
if (!/width:44px;height:44px/.test(L.CSS)) fail("CSS does not size the toggle 44x44");
if (L.icon("locked") === L.icon("unlocked")) fail("locked and unlocked icons are identical");
if (!/width="22"/.test(L.icon("locked"))) fail("icon not rendered at 22px");
ok(`size: ${L.MIN_HIT}px hit, ${L.ICON}px icon, distinct locked/unlocked glyphs`);

// ---- fake DOM
function El(tag, doc) {
  const e = { tagName: tag.toUpperCase(), ownerDocument: doc, parentElement: null, parentNode: null, children: [], style: {}, attrs: {}, listeners: {}, className: "", innerHTML: "", textContent: "", id: "",
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    appendChild(c) { c.parentElement = c.parentNode = e; e.children.push(c); return c; },
    removeChild(c) { e.children = e.children.filter(x => x !== c); c.parentElement = c.parentNode = null; return c; },
    setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    addEventListener(t, f, o) { (e.listeners[t] = e.listeners[t] || []).push({ f, o }); },
    removeEventListener(t, f) { e.listeners[t] = (e.listeners[t] || []).filter(l => l.f !== f); },
    dispatch(t, ev) { ev = Object.assign({ type: t, cancelable: true, defaultPrevented: false, target: e, preventDefault() { this.defaultPrevented = true; } }, ev); (e.listeners[t] || []).forEach(l => l.f(ev)); return ev; },
    contains(x) { while (x) { if (x === e) return true; x = x.parentElement; } return false; },
    click() { return e.dispatch("click", {}); } };
  return e;
}
function makeDoc() {
  const doc = {}; doc.documentElement = El("html", doc); doc.head = El("head", doc); doc.body = El("body", doc);
  doc.documentElement.appendChild(doc.head); doc.documentElement.appendChild(doc.body);
  doc.createElement = t => El(t, doc);
  doc.getElementById = id => { const walk = n => n.id === id ? n : n.children.reduce((a, c) => a || walk(c), null); return walk(doc.documentElement); };
  const docL = {}; doc.addEventListener = (t, f) => { (docL[t] = docL[t] || []).push(f); }; doc.removeEventListener = (t, f) => { docL[t] = (docL[t] || []).filter(x => x !== f); };
  doc._docL = docL; doc.defaultView = { scrollX: 0, scrollY: 0, addEventListener() {}, removeEventListener() {}, scrollTo(x, y) { this.scrollX = x; this.scrollY = y; } };
  return doc;
}
global.getComputedStyle = () => ({ overflowY: "visible" });

const doc = makeDoc(); doc.body.style.overflow = "auto"; doc.body.style.overscrollBehavior = "auto";
const host = El("div", doc); doc.body.appendChild(host);
const board = El("canvas", doc); host.appendChild(board);
const seen = [];
const lock = L.mount(host, { label: on => on ? "Unlock" : "Lock", onChange: (on, ev) => seen.push(on + ":" + ev) });
const b = lock.el;
if (!host.children.includes(b)) fail("toggle not mounted on the surface");
if (!/dfl-abs/.test(b.className) || !/dfl-right/.test(b.className)) fail("default toggle is not absolute in the top-right corner");
if (lock.locked() || b.getAttribute("aria-pressed") !== "false" || !/data-state="unlocked"/.test(b.innerHTML)) fail("initial state not unlocked / icon wrong");
if (!doc.getElementById("dawn-focus-lock-css")) fail("CSS not injected");
b.click();
if (!lock.locked() || b.getAttribute("aria-pressed") !== "true" || !/data-state="locked"/.test(b.innerHTML)) fail("tap did not lock / swap icon to locked");
b.click();
if (lock.locked() || !/data-state="unlocked"/.test(b.innerHTML)) fail("second tap did not unlock / swap icon back");
ok("toggle: one tap flips state, icon and aria-pressed follow it one-to-one");

lock.roundStart();
if (!lock.locked() || b.getAttribute("data-state") !== "locked") fail("roundStart did not lock and show locked");
const html = doc.documentElement;
if (html.style.overflow !== "hidden" || doc.body.style.overflow !== "hidden" || doc.body.style.overscrollBehavior !== "none" || !html.classList.contains("dawn-focus-locked")) fail("locked page is not pinned (overflow/overscroll)");
const tm = board.dispatch("touchmove", {}); host.dispatch("touchmove", { target: board });
const wh = host.dispatch("wheel", { target: board });
if (!wh.defaultPrevented) fail("wheel on the surface not cancelled while locked");
let docTouch = { cancelable: true, defaultPrevented: false, target: board, touches: [{}], preventDefault() { this.defaultPrevented = true; } };
(doc._docL.touchmove || []).forEach(f => f(docTouch));
if (!docTouch.defaultPrevented) fail("touchmove starting on the surface not cancelled while locked");
let pinch = { cancelable: true, defaultPrevented: false, target: doc.body, touches: [{}, {}], preventDefault() { this.defaultPrevented = true; } };
(doc._docL.touchmove || []).forEach(f => f(pinch));
if (!pinch.defaultPrevented) fail("pinch (2 touches) not cancelled while locked");
ok("locked: page pinned, touchmove / wheel / pinch cancelled");

lock.toggle(); // manual unlock mid-round is respected
if (lock.locked()) fail("manual unlock mid-round ignored");
if (doc.body.style.overflow !== "auto" || doc.body.style.overscrollBehavior !== "auto" || html.classList.contains("dawn-focus-locked")) fail("unlock did not restore the page's own inline styles");
let free = { cancelable: true, defaultPrevented: false, target: board, touches: [{}], preventDefault() { this.defaultPrevented = true; } };
(doc._docL.touchmove || []).forEach(f => f(free));
if (free.defaultPrevented) fail("touchmove still cancelled after unlock");
lock.roundStart(); lock.roundEnd();
if (lock.locked() || b.getAttribute("data-state") !== "unlocked") fail("roundEnd did not unlock");
ok("unlock (manual or round end) restores the page verbatim");
if (seen.join(",") !== "true:toggle,false:toggle,true:roundStart,false:toggle,true:roundStart,false:roundEnd") fail("onChange events wrong: " + seen.join(","));

const inl = L.mount(host, { inline: true, locked: true });
if (/dfl-abs/.test(inl.el.className)) fail("inline toggle still absolute");
if (!inl.locked() || inl.el.getAttribute("aria-pressed") !== "true") fail("initial locked option ignored");
inl.destroy(); lock.destroy();
if (host.children.includes(b) || host.children.includes(inl.el)) fail("destroy left a button behind");
if ((doc._docL.touchmove || []).length) fail("destroy left a touchmove guard on the document");
if (html.classList.contains("dawn-focus-locked")) fail("destroy left the page pinned");
ok("inline mount, initial lock, destroy cleans up");

(async () => {
  if (process.argv.includes("--live")) {
    const url = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) fail(`live ${url} -> HTTP ${res.status}`);
    else {
      const live = Buffer.from(await res.arrayBuffer()), local = fs.readFileSync(FILE);
      const md5 = x => crypto.createHash("md5").update(x).digest("hex");
      (md5(live) === md5(local) ? ok : fail)(`live copy MD5 ${md5(live)} vs repo ${md5(local)}`);
    }
  }
  if (fails) { console.log(`dawn-focus-lock: ${fails} failure(s)`); process.exit(1); }
  console.log("dawn-focus-lock ok");
})();
