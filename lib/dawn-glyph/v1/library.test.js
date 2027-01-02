#!/usr/bin/env node
/* Seam tests for the shared monster register (looks, aliases, materials) and the number baseline (dawn-scale.js).
 * `--live` also checks that the served copies are the files in this folder. Run: node lib/dawn-glyph/v1/library.test.js */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), test = require("node:test");
const G = require("./dawn-glyph.js"), S = require("./dawn-scale.js");

test("one beast, one id: an older game id resolves to it and is no id of its own", () => {
  for (const [a, id] of Object.entries(G.ALIASES)) { assert(G.has(id), id); assert(!G.has(a), a + " is a twin of " + id); assert.equal(G.resolve(a), id); }
  assert.equal(G.resolve("neko"), "neko"); assert.equal(G.resolve("no-such-beast"), null);
});
test("the register says who draws what: only listed beasts carry a game's look", () => {
  assert.equal(G.variant("oni", "nightwatcher").id, "board-walker");
  assert.equal(G.variant("kirin", "nightwatcher").id, "flat", "Night Watcher has no kirin");
  assert.equal(G.variant("oni", "beastbrawl").id, "formation-piece");
  assert.equal(G.variant("qiongqi", "goldenseam").art, "lib", "a lib look comes before the game's own picture");
  for (const l of G.LOOKS) { assert(["lib", "own"].includes(l.art), l.id); assert(l.note && l.px[0] <= l.px[1], l.id); assert.equal(new Set(l.beasts).size, l.beasts.length, l.id + " lists a beast twice"); }
});
test("a material changes the surface, never the shape", () => {
  const flat = G.svg("oni", { size: 96, color: "#aa3322" }), base = G.get("oni").layers[0].d;
  for (const m of Object.keys(G.MATERIALS)) {
    const a = G.svg("oni", { size: 96, color: "#aa3322", material: m }), b = G.svg("oni", { size: 96, color: "#aa3322", material: m });
    assert(a.includes("<mask") && a.includes(base), m + ": the surface is cut by the identity's own base shape");
    assert(!/<filter/.test(a), m + ": no SVG filter");
    assert.notEqual(a.match(/id="(dgm\d+)g"/)[1], b.match(/id="(dgm\d+)g"/)[1], "two drawings on one page share an id");
    assert.equal(G.svg("oni", { size: 24, color: "#aa3322", material: m }), G.svg("oni", { size: 24, color: "#aa3322" }), "small sizes stay flat");
  }
  assert(!flat.includes("<mask"));
  assert.throws(() => G.svg("oni", { size: 96, material: "plastic" })); assert.throws(() => G.svg("oni", { size: 96, material: "jade", color: "currentColor" }));
});
test("number baseline: every declared game keeps the rules", () => assert.deepEqual(S.check(), []));
test("number baseline: inflation is refused", () => {
  const g = (k, d, growth) => S.check({ x: { kinds: { [k]: d }, growth } });
  assert.equal(g("hit", { x: 1000, why: "big numbers feel good" }).length, 1, "10 in one game, 10000 in another");
  assert.equal(g("hit", { x: 2 }).length, 1, "no reason");
  assert.equal(g("mana", { x: 1, why: "w" }).length, 1, "a private kind");
  assert.equal(g("foeHealth", { x: 1, why: "w", live: [[35, 1, ""], [350, 2, ""]] }).length, 2, "the next tier is 10 times the last, and off the curve");
  assert.equal(g("hit", { x: 1, why: "w" }, [["wave", 1.9, "n"]]).length, 1, "growth per wave");
  assert.equal(S.check({ x: {} }).length, 1, "nothing declared");
  assert.deepEqual(Object.keys(S.WIDE).sort(), ["jadefall", "orbfall"], "the list of games outside the reach only shrinks");
});
test("number baseline: one change in KINDS moves every game", () => {
  const b = S.KINDS.hit.base, before = S.forGame("starbreaker", "hit"); S.KINDS.hit.base = b * 2;
  try { assert.equal(S.forGame("starbreaker", "hit"), before * 2); } finally { S.KINDS.hit.base = b; }
  assert.throws(() => S.forGame("sunchaser", "hit"), /not declared/);
});
if (process.argv.includes("--live")) test("the served copies are these files", async () => {
  for (const f of ["dawn-glyph.js", "dawn-scale.js"]) {
    const r = await fetch(`https://dawnstudio.app/lib/dawn-glyph/v1/${f}?t=${Date.now()}`);
    assert.equal(r.status, 200, f); assert(await r.text() === fs.readFileSync(path.join(__dirname, f), "utf8"), f + ": the served copy differs");
  }
});
