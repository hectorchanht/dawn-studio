#!/usr/bin/env node
/* Seam tests for the Dawn Map Lib. What a player learned about a ground in one game must hold in the next.
 * Run: node lib/dawn-map/v1/dawn-map.test.js [--live]   (--live also compares the served copy) */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert/strict"), crypto = require("crypto");
const M = require("./dawn-map.js"), G = require("../../dawn-glyph/v1/dawn-glyph.js");
const LANGS = ["zh", "en", "ja", "ko"], NUM = {};
for (const [id, T] of Object.entries(M.TERRAIN)) if (T.defaults) NUM[id] = T.defaults;
let fails = 0;
async function t(name, fn) { try { await fn(); console.log("ok   " + name); } catch (e) { fails++; console.log("FAIL " + name + "\n     " + e.message); } }
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

(async () => {
  await t("the grounds of Hector's list exist, each with its own glyph and colours", () => {
    for (const id of ["path", "jadesoil", "grass", "forest", "water", "shoal", "swamp", "highland", "rock", "ice", "lava", "jadevein", "seal", "campfire"]) assert.ok(M.TERRAIN[id], id);
    const all = Object.entries(M.TERRAIN);
    assert.equal(new Set(all.map(([, T]) => T.glyph)).size, all.length, "two grounds share a glyph");
    assert.equal(new Set(all.map(([, T]) => T.palette.join())).size, all.length, "two grounds share a palette");
    for (const [id, T] of all) assert.ok(contrast(T.ink || T.palette[1], "#0d1512") >= 3, id + " glyph too dim on a dark panel");
  });
  await t("the meanings are fixed: a game that flips one is refused", () => {
    const sem = Object.fromEntries(Object.entries(M.TERRAIN).filter(([, T]) => Object.keys(T.sem).length).map(([id, T]) => [id, T.sem]));
    assert.deepEqual(sem, { // changing a line here changes every Dawn game: that is a v2
      forest: { targetChanceMul: "lt1", damageTakenAdd: "neg" }, water: { groundSpeedMul: "lt1", aquaticSpeedMul: "gt1" },
      shoal: { groundSpeedMul: "lt1", aquaticSpeedMul: "gt1" }, swamp: { groundSpeedMul: "lt1", dotPerSec: "pos" },
      highland: { rangeAdd: "pos", visionAdd: "pos" }, ice: { groundSpeedMul: "gt1", turnMul: "lt1" },
      lava: { dotPerSec: "pos", fireHealPerSec: "min0" }, jadevein: { towerDmgMul: "gt1", jadePerWave: "pos" },
      campfire: { healPerSec: "pos" }, thorn: { dotPerSec: "pos" }, fogwood: { visionMul: "lt1" } });
    for (const bad of [{ shoal: { groundSpeedMul: 1.1 } }, { ice: { turnMul: 1.2 } }, { lava: { fireHealPerSec: -1 } }, { forest: { damageTakenAdd: 2 } }, { jadevein: { jadePerWave: 0 } }, { campfire: { healPerSec: -1 } }])
      assert.equal(M.checkTuning(bad).length, 1, JSON.stringify(bad));
    assert.deepEqual(M.checkTuning({ lava: { fireHealPerSec: 0 }, forest: { damageTakenAdd: -2 } }), []);
  });
  await t("onUnit applies the meaning: who slows, who swims, who burns, who heals", () => {
    const on = (id, u) => M.onUnit(id, NUM, u);
    assert.deepEqual([on("water").speedMul, on("water", { aquatic: true }).speedMul], [0.7, 1.2]);
    assert.deepEqual([on("lava").hpPerSec, on("lava", { fire: true }).hpPerSec, on("campfire").hpPerSec], [-3, 0, 2]);
    assert.equal(M.onUnit("lava", { lava: { dotPerSec: 3, fireHealPerSec: 4 } }, { fire: true }).hpPerSec, 4);
    assert.equal(on("swamp", { fire: true }).hpPerSec, -2, "fire beasts are only safe on lava");
    assert.equal(on("swamp", { aquatic: true }).speedMul, 0.8, "a swamp slows water beasts too");
    assert.deepEqual(on("ice"), { speedMul: 1.25, turnMul: 0.5, hpPerSec: 0 });
    assert.deepEqual(M.onUnit("water", {}), { speedMul: 1, turnMul: 1, hpPerSec: 0 });
    assert.throws(() => on("void"), /unknown terrain/);
  });
  await t("sealed ground takes no tower until it is unsealed; other ground ignores the key", () => {
    assert.deepEqual([M.canBuild("seal"), M.canBuild("seal", { unsealed: true }), M.canBuild("rock", { unsealed: true }), M.canBuild("highland")], [false, true, false, true]);
  });
  await t("every effect has an icon in Dawn Glyph and words in four languages", () => {
    for (const T of Object.values(M.TERRAIN)) for (const k of Object.keys(T.sem)) { const E = M.EFFECT[k]; assert.ok(E && G.has(E.icon), k); LANGS.forEach(l => assert.ok(E.names[l], k + " " + l)); }
    for (const T of Object.values(M.TEMPLATES)) LANGS.forEach(l => assert.ok(T.names[l]));
  });
  await t("a pill shows glyph + number, and keeps the words for the tap", () => {
    const html = M.pill("water", NUM, { glyph: G, lang: "zh" }), seen = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    assert.equal(seen, "−30% +20%");
    assert.match(html, /aria-label="水域：地面單位速度 −30%、水生單位速度 \+20%"/);
    assert.equal((html.match(/<svg/g) || []).length, 3);
    assert.equal(M.detail("lava", NUM, "en"), "Lava vent: Life −3/s, Fire beast life 0/s");
    assert.equal(M.detail("rock", NUM, "ko"), "바위");
    assert.deepEqual(M.effects("forest", { forest: { damageTakenAdd: -2 } }, "en").map(e => e.text), ["−2"], "only the numbers this game uses");
    assert.throws(() => M.pill("water", NUM), /needs DawnGlyph/);
  });
  await t("a tile is the same in every game for the same seed and cell, and differs between cells", () => {
    assert.equal(M.tileMarks("water", 7, 2, 3), M.tileMarks("water", 7, 2, 3));
    for (const [id] of Object.entries(M.TERRAIN)) {
      assert.ok(new Set(Array.from({ length: 12 }, (_, c) => M.tileMarks(id, 7, c, 0))).size > 6, id + " repeats");
      assert.match(M.tileMarks(id, 7, 0, 0), /^[MLHVhvlqta0-9 .,-]+$/, id);
      assert.ok(M.tileSvg(id).includes(M.TERRAIN[id].palette[0]));
    }
  });
  await t("drawTile paints inside the cell and restores the canvas", () => {
    global.Path2D = class { constructor(d) { this.d = d; } };
    const log = [], ctx = { globalAlpha: 1, save: () => log.push("save"), restore: () => log.push("restore"), translate: (x, y) => log.push([x, y]), scale: s => log.push(s), fillRect() {}, stroke: p => log.push(p.d) };
    M.drawTile(ctx, "ice", 48, 96, 48, { seed: 1, c: 1, r: 2 });
    assert.deepEqual(log, ["save", [48, 96], 2, M.tileMarks("ice", 1, 1, 2), "restore"]);
  });
  await t("plan: board size, ends and plots of every template; plots never sit on the road", () => {
    for (const id of M.templateIds()) for (let s = 1; s <= 60; s++) {
      const p = M.plan(id, 16, 11, M.rng(s)), road = new Set(p.routes.flatMap(r => M.cells(r).map(String)));
      assert.ok(p.entrances.length === 1 && p.exits.length === 1, id);
      assert.ok(p.slots.length >= 30 && p.slots.every(c => !road.has(String(c)) && c[0] >= 0 && c[1] >= 0 && c[0] < 16 && c[1] < 11), id + " " + s);
    }
    assert.equal(M.plan("fork", 16, 11, M.rng(1)).routes.length, 2);
    assert.throws(() => M.plan("nope", 9, 9, M.rng(1)), /unknown template/);
  });
  await t("a route may cross itself only at a right angle, and only as often as its template says", () => {
    const x = M.route("cross", 16, 11, M.rng(3));
    assert.deepEqual(M.validate(x, 16, 11, 22, 1), []);
    assert.equal(M.validate(x, 16, 11, 22).length, 1);
    assert.ok(M.validate([[0, 1], [6, 1], [2, 1]], 16, 11, 0, 9).length, "doubling back is not a crossing");
  });
  await t("level picker: the thumbnail holds the route, the legend one pill per ground", () => {
    const p = M.plan("fork", 16, 11, M.rng(2)), L = { ...p, terrain: { "5,1": "water", "6,1": "water", "1,1": "rock" } };
    assert.deepEqual(M.groundsOf(L), ["water", "rock"]);
    assert.equal((M.legend(L, NUM, { glyph: G }).match(/data-terrain=/g) || []).length, 2);
    const svg = M.preview(L); assert.match(svg, /viewBox="0 0 16 11"/); assert.equal((svg.match(/<circle/g) || []).length, 2);
    assert.equal((svg.match(/#4dc3ff/g) || []).length, 2);
    assert.throws(() => M.preview({ ...p, terrain: { "1,1": "void" } }), /unknown terrain/);
  });
  if (process.argv.includes("--live")) await t("the served copy is this file", async () => {
    const md5 = b => crypto.createHash("md5").update(b).digest("hex"), r = await fetch("https://dawnstudio.app/lib/dawn-map/v1/dawn-map.js?t=" + Date.now());
    assert.equal(md5(Buffer.from(await r.arrayBuffer())), md5(fs.readFileSync(path.join(__dirname, "dawn-map.js"))));
  });
  console.log(fails ? fails + " FAILED" : "dawn-map ok"); process.exit(fails ? 1 : 0);
})();
