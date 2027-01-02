#!/usr/bin/env node
/* Fleet check for the Dawn Glyph Lib and Dawn Scale — the live games against what the lib says about them. Exit 1 when:
 *   NEW     — a shelf game has no row in dawn-scale.js GAMES (numbers declared, or `none` with its reason);
 *   DRIFT   — a live number left its declared value by more than DRIFT, or can no longer be found;
 *   LOOK    — a game in the LOOKS register does not load the one lib (art "lib"), or no longer names one of its beasts;
 *   EMOJI   — a beast's data row carries an emoji that the page draws (`emoji:` on a registered beast in a game with a lib look).
 *   node lib/dawn-glyph/v1/fleet-check.js             live: every shelf game
 *   node lib/dawn-glyph/v1/fleet-check.js --dir DIR   the same on saved pages (DIR/<slug>)
 *   node lib/dawn-glyph/v1/fleet-check.js --selftest  offline: each of the four fails when it should
 */
"use strict";
const fs = require("fs"), path = require("path");
const G = require("./dawn-glyph.js"), S = require("./dawn-scale.js");
const LIB = "https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js";
const srcs = html => [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)].map(m => m[1]);
/** Names a page may use for a beast: the lib id, its registered Chinese name and its older game ids, as a quoted string or an object key. */
const names = id => [id, G.get(id).names.zh, ...Object.keys(G.ALIASES).filter(a => G.ALIASES[a] === id)];
const mentions = (text, id) => names(id).some(n => new RegExp(`["'\`]${n}["'\`]|[{,\\s]${n}\\s*:`).test(text));

function verdict(slug, text, games = S.GAMES, looks = G.LOOKS) {
  const bad = [], mine = looks.filter(l => l.game === slug);
  if (!games[slug]) bad.push("NEW: no row in dawn-scale.js GAMES");
  const nums = S.readLive(slug, text, games);
  for (const n of nums) if (!n.ok) bad.push(`DRIFT: ${n.kind} declared ${n.want}, live ${n.got === null ? "not found" : n.got}`);
  for (const l of mine) {
    if (l.art === "lib" && !srcs(text).some(s => s.split("?")[0] === LIB)) bad.push(`LOOK ${l.id}: the page does not load ${LIB}`);
    const gone = l.beasts.filter(id => !mentions(text, id));
    if (gone.length) bad.push(`LOOK ${l.id}: not in the game any more: ${gone.join(", ")}`);
    const emoji = l.art === "lib" ? l.beasts.filter(id => names(id).some(n => new RegExp(`\\bid:\\s*["'\`]${n}["'\`][^}]{0,200}\\bemoji:\\s*["'\`]`).test(text))) : [];
    if (emoji.length) bad.push(`EMOJI ${l.id}: ${emoji.join(", ")}`);
  }
  return { bad, nums: nums.length, looks: mine.length };
}
const shelfGames = () => { const d = require("../../../products.json"); return (Array.isArray(d) ? d : d.products).filter(p => p.shelf === "game" && p.status !== "gelled"); };

async function text(url) {
  const r = await fetch(url, { headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return { body: await r.text(), url: r.url };
}
/** The published game: the page (the /play/ page when the front page is only a landing) and its own scripts. */
async function page(g) {
  let front = await text(g.url);
  const play = front.body.match(/href=["'](\.?\/?play\/?)["']/);
  if (play) front = await text(new URL("play/", front.url.replace(/[^/]*$/, "")).href);
  const own = srcs(front.body).map(s => new URL(s, front.url)).filter(u => u.origin === new URL(front.url).origin);
  return [front.body, ...await Promise.all(own.map(u => text(u.href).then(t => t.body)))].join("\n");
}

async function run(dir) {
  const rows = await Promise.all(shelfGames().map(async g => {
    try { return [g.slug, verdict(g.slug, dir ? fs.readFileSync(path.join(dir, g.slug), "utf8") : await page(g))]; } catch (e) { return [g.slug, { bad: [e.message], nums: 0, looks: 0 }]; }
  }));
  for (const [slug, v] of rows) console.log(v.bad.length ? v.bad.map(b => `FAIL ${slug}: ${b}`).join("\n") : `ok   ${slug}: ${v.nums} numbers as declared, ${v.looks} look(s)`);
  return rows.filter(r => r[1].bad.length).length;
}

function selftest() {
  let fails = 0; const want = (c, m) => { console.log((c ? "ok   " : "FAIL ") + "selftest: " + m); if (!c) fails++; };
  const games = { g: { kinds: { hit: { x: 1, why: "w", live: [[10, 1, "hit:(\\d+)"]] } } } }, looks = [{ id: "l", game: "g", art: "lib", beasts: ["neko", "kirin"] }];
  const good = `<script src="${LIB}?v=1"></script> hit:10 "bakeneko" {qilin: 1}`, first = (slug, t) => (verdict(slug, t, games, looks).bad[0] || "").split(/[ :]/)[0];
  want(!verdict("g", good, games, looks).bad.length, "a game that keeps its declaration passes, older ids included");
  want(first("h", good) === "NEW", "a game with no declaration fails");
  want(first("g", good.replace("hit:10", "hit:1000")) === "DRIFT", "10 that became 1000 fails");
  want(first("g", good.replace("hit:10", "")) === "DRIFT", "a number that cannot be found fails");
  want(first("g", good.replace(LIB, "/vendor/dawn-glyph.js")) === "LOOK", "a private copy of the lib fails");
  want(first("g", good.replace("qilin", "x")) === "LOOK", "a beast that left the game fails");
  want(first("g", good + ' {id:"neko",name:"x",emoji:"🐱"}') === "EMOJI", "a beast that is an emoji again fails");
  want(shelfGames().every(g => S.GAMES[g.slug]), "every shelf game is declared");
  return fails;
}
(async () => {
  const d = process.argv.indexOf("--dir"), fails = process.argv.includes("--selftest") ? selftest() : await run(d > 0 && process.argv[d + 1]);
  console.log(fails ? `dawn-glyph fleet-check: ${fails} failure(s)` : "OK dawn-glyph fleet-check"); process.exit(fails ? 1 : 0);
})();
