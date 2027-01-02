#!/usr/bin/env node
/* Seam check for the shared Dawn libs (lib/dawn-glyph, lib/dawn-map). Fails (exit 1) if:
 *  - a glyph lacks names in all four languages, a silhouette, a core description or variants[];
 *  - a glyph is an emoji or a single CJK character instead of an SVG path (Hector's "single-glyph = junk" law);
 *  - a glyph path has characters that are not SVG path data;
 *  - a monster has no form, temperament, tier, element, source or no look in any game;
 *  - a terrain names a glyph that Dawn Glyph does not have;
 *  - a route template yields an invalid route for any of 500 seeds on the board sizes games use;
 *  - checkTuning accepts a tuning that flips a fleet meaning.
 * Run: node lib/check-libs.js
 */
"use strict";
const path = require("path");
const G = require(path.join(__dirname, "dawn-glyph/v1/dawn-glyph.js"));
const M = require(path.join(__dirname, "dawn-map/v1/dawn-map.js"));
let fails = 0;
const fail = m => { fails++; console.log("FAIL " + m); };

for (const id of G.ids()) {
  const g = G.get(id);
  for (const l of ["zh", "en", "ja", "ko"]) if (!g.names || !g.names[l]) fail(`${id}: missing name.${l}`);
  if (!g.core) fail(`${id}: missing core silhouette description`);
  if (!Array.isArray(g.layers) || !g.layers.some(L => L.role === "base")) fail(`${id}: no base silhouette layer`);
  if (!Array.isArray(g.variants) || !g.variants.length) fail(`${id}: no variants[]`);
  for (const L of g.layers || []) {
    if (!/^[MmLlHhVvCcSsQqTtAaZz0-9 .,\-]+$/.test(L.d)) fail(`${id}: layer path is not SVG path data`);
    if (L.d.replace(/[^0-9]/g, "").length < 6) fail(`${id}: layer path too small to be a pictogram`);
  }
  const svg = G.svg(id, { title: "x" });
  if (!svg.startsWith("<svg") || !svg.includes("<path")) fail(`${id}: svg() did not render`);
}
for (const m of ["neko", "kappa", "tengu", "oni", "tamamo", "orochi", "qiongqi", "bifang", "xuangui", "taotie", "dijiang"])
  if (!G.has(m) || G.get(m).kind !== "monster") fail(`roster: monster ${m} missing`);
for (const id of G.ids("monster")) { // identity of a monster: form, temperament, tier, element, source, and a look in at least one game
  const g = G.get(id);
  if (!G.FORMS[g.form]) fail(`${id}: no form (TRAITS)`);
  if (!G.TEMPERS[g.temper]) fail(`${id}: no temperament (TRAITS)`);
  if (!(g.tier >= 1 && g.tier <= 5)) fail(`${id}: tier must be 1 to 5`);
  if (!G.ELEMENT_COLOR[g.element]) fail(`${id}: unknown element ${g.element}`);
  if (!g.source) fail(`${id}: no source`);
  if (g.variants.length < 2) fail(`${id}: no game draws it — add a row to LOOKS when a game ships it, and the beast with it`);
}
for (const [tid, T] of Object.entries(M.TERRAIN)) {
  for (const l of ["zh", "en", "ja", "ko"]) if (!T.names[l]) fail(`terrain ${tid}: missing name.${l}`);
  if (!T.glyph) fail(`terrain ${tid}: no glyph, a player cannot recognise it`);
  else if (!G.has(T.glyph)) fail(`terrain ${tid}: glyph ${T.glyph} not in Dawn Glyph`);
  if (T.defaults && M.checkTuning({ [tid]: T.defaults }).length) fail(`terrain ${tid}: its own defaults break its meaning`);
}
if (!M.checkTuning({ water: { groundSpeedMul: 1.3 } }).length) fail("checkTuning accepted water that speeds ground walkers");
if (!M.checkTuning({ highland: { rangeAdd: -1 } }).length) fail("checkTuning accepted highland that shortens range");
for (const id of M.templateIds()) for (let seed = 1; seed <= 500; seed++) for (const [c, r] of [[16, 11], [17, 12], [18, 12]]) {
  const e = M.plan(id, c, r, M.rng(seed)).routes.flatMap(p => M.validate(p, c, r, 22, M.TEMPLATES[id].crossings));
  if (e.length) { fail(`template ${id} ${c}x${r} seed ${seed}: ${e[0]}`); break; }
}
if (fails) { console.log(`check-libs: ${fails} failure(s)`); process.exit(1); }
console.log(`OK dawn libs: ${G.ids().length} glyphs, ${Object.keys(M.TERRAIN).length} terrains, ${M.templateIds().length} templates x 500 seeds`);
