/* Dawn Map Lib v1 — shared terrain + route templates for every Dawn game.
 * Served at https://dawnstudio.app/lib/dawn-map/v1/dawn-map.js ; games load it, never copy it.
 * Pair of the Dawn Glyph Lib: Glyph says which beast, Map says what ground it stands on.
 *
 * Three layers (Hector 2026-11-30):
 *   identity   — TERRAIN: one id per ground type, its glyph id (in Dawn Glyph) and palette.
 *   effect     — semantics are fleet-wide and fixed (water slows ground walkers, highland extends range…);
 *                a game picks the NUMBERS in its own balance table and checkTuning() rejects any tuning
 *                that flips a meaning a player already learned in another Dawn game.
 *   expression — palette + glyph per terrain; games vary texture, never the colour family.
 * Route TEMPLATES are data too: (cols, rows, rng, opts) -> orthogonal waypoints [[c,r],...] from an edge
 * entrance to the exit. A level generator picks template × params; the same templates feed any game.
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib;
  else root.DawnMap = lib;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var VERSION = "1.0.0";

  // sem: the fixed meaning. Each key is a direction ("lt1" = multiplier below 1, "gt1" = above 1, "pos" = positive add).
  var TERRAIN = {
    path:     { glyph: null, walk: true, build: false, palette: ["#4a3a22", "#6d5730"], sem: {},
                names: { zh: "路", en: "Path", ja: "道", ko: "길" } },
    jadesoil: { glyph: null, walk: false, build: true, palette: ["#1b2c23", "#182720"], sem: {},
                names: { zh: "玉土", en: "Jade soil", ja: "玉土", ko: "옥토" } },
    water:    { glyph: "terrain-water", walk: true, build: false, palette: ["#1d4a63", "#4dc3ff"],
                sem: { groundSpeedMul: "lt1", aquaticSpeedMul: "gt1" }, defaults: { groundSpeedMul: 0.7, aquaticSpeedMul: 1.2 },
                names: { zh: "水域", en: "Water", ja: "水域", ko: "수역" } },
    highland: { glyph: "terrain-highland", walk: false, build: true, palette: ["#34452c", "#9fbf7a"],
                sem: { rangeAdd: "pos" }, defaults: { rangeAdd: 0.6 },
                names: { zh: "高地", en: "Highland", ja: "高地", ko: "고지" } },
    rock:     { glyph: "terrain-rock", walk: false, build: false, palette: ["#2f302c", "#77756b"], sem: {},
                names: { zh: "岩石", en: "Rock", ja: "岩", ko: "바위" } },
    swamp:    { glyph: null, walk: true, build: false, palette: ["#2c3a24", "#6b7f3a"],
                sem: { groundSpeedMul: "lt1", dotPerSec: "pos" }, defaults: { groundSpeedMul: 0.8, dotPerSec: 2 },
                names: { zh: "沼澤", en: "Swamp", ja: "沼", ko: "늪" } },
    forest:   { glyph: null, walk: true, build: true, palette: ["#173322", "#3f7a4a"],
                sem: { targetChanceMul: "lt1" }, defaults: { targetChanceMul: 0.8 },
                names: { zh: "森林", en: "Forest", ja: "森", ko: "숲" } },
    ice:      { glyph: null, walk: true, build: false, palette: ["#2a4652", "#cdeefa"],
                sem: { groundSpeedMul: "gt1" }, defaults: { groundSpeedMul: 1.25 },
                names: { zh: "冰面", en: "Ice", ja: "氷原", ko: "빙판" } },
    lava:     { glyph: null, walk: true, build: false, palette: ["#4a1d10", "#ff8a3d"],
                sem: { dotPerSec: "pos" }, defaults: { dotPerSec: 3 },
                names: { zh: "火口", en: "Lava vent", ja: "火口", ko: "화구" } },
    jadevein: { glyph: null, walk: false, build: true, palette: ["#1b3a2c", "#3ecf8e"],
                sem: { towerDmgMul: "gt1" }, defaults: { towerDmgMul: 1.15 },
                names: { zh: "玉脈地", en: "Jade vein", ja: "玉脈", ko: "옥맥" } },
    seal:     { glyph: null, walk: false, build: false, palette: ["#2a2233", "#a58bd6"], sem: {},
                names: { zh: "封印地", en: "Seal ground", ja: "封印地", ko: "봉인지" } }
  };

  /** A game's terrain numbers must keep every fleet meaning. Returns [] when fine, else error strings. */
  function checkTuning(tuning) {
    var errs = [];
    Object.keys(tuning || {}).forEach(function (tid) {
      var T = TERRAIN[tid]; if (!T) { errs.push("unknown terrain " + tid); return; }
      Object.keys(tuning[tid]).forEach(function (k) {
        var dir = T.sem[k], v = tuning[tid][k];
        if (!dir) { errs.push(tid + "." + k + " has no fleet meaning"); return; }
        if (typeof v !== "number" || !isFinite(v)) errs.push(tid + "." + k + " not a number");
        else if (dir === "lt1" && !(v < 1 && v > 0)) errs.push(tid + "." + k + " must stay below 1 (fleet meaning: slows)");
        else if (dir === "gt1" && !(v > 1)) errs.push(tid + "." + k + " must stay above 1");
        else if (dir === "pos" && !(v > 0)) errs.push(tid + "." + k + " must stay positive");
      });
    });
    return errs;
  }

  /* ---------------- route templates ---------------- */
  function ri(rng, a, b) { return a + Math.floor(rng() * (b - a + 1)); }
  // horizontal lanes joined at alternating ends; lanes keep >= 2 free rows between them for towers
  function serpentineH(cols, rows, rng, o) {
    var gap = (o && o.gap) || 3, top = ri(rng, 1, 2), lanes = [];
    for (var r = top; r <= rows - 2; r += gap) lanes.push(r);
    var want = Math.max(2, Math.min(lanes.length, (o && o.lanes) || lanes.length));
    lanes = lanes.slice(0, want);
    var L = ri(rng, 1, 2), R = cols - 1 - ri(rng, 1, 2), pts = [[0, lanes[0]]];
    lanes.forEach(function (lr, i) {
      var goRight = i % 2 === 0;
      pts.push([goRight ? R : L, lr]);
      if (i < lanes.length - 1) pts.push([goRight ? R : L, lanes[i + 1]]);
    });
    var last = pts[pts.length - 1];
    pts.push([lanes.length % 2 ? cols - 1 : 0, last[1]]);
    return pts;
  }
  function transpose(fn) { return function (cols, rows, rng, o) { return fn(rows, cols, rng, o).map(function (p) { return [p[1], p[0]]; }); }; }
  // S curve: in from the left, two long vertical runs, out on the right
  function doubleBend(cols, rows, rng) {
    var r1 = ri(rng, 1, 2), r2 = rows - 1 - ri(rng, 1, 2), c1 = ri(rng, 3, Math.floor(cols / 2) - 2), c2 = ri(rng, Math.floor(cols / 2) + 1, cols - 4);
    var r3 = ri(rng, 1, Math.floor(rows / 2));
    return [[0, r1], [c1, r1], [c1, r2], [c2, r2], [c2, r3], [cols - 1, r3]];
  }
  // a rectangle spiral that ends at the board centre (the gate sits in the middle)
  function spiral(cols, rows) {
    var T = 1, B = rows - 2, L = 1, R = cols - 2, x = R, y = T, dir = 0, pts = [[0, T], [R, T]];
    T += 2;
    for (var guard = 0; guard < 40; guard++) {
      if (dir === 0) { if (B - y < 2) break; y = B; B -= 2; }
      else if (dir === 1) { if (x - L < 2) break; x = L; L += 2; }
      else if (dir === 2) { if (y - T < 2) break; y = T; T += 2; }
      else { if (R - 2 - x < 2) break; R -= 2; x = R; }
      pts.push([x, y]); dir = (dir + 1) % 4;
    }
    return pts;
  }
  // staircase down the board, steps of random width
  function stairs(cols, rows, rng) {
    var c = 0, r = ri(rng, 1, 2), pts = [[0, r]];
    while (true) {
      var dc = ri(rng, 2, 3), dr = 2;
      if (c + dc >= cols - 1 || r + dr > rows - 2) break;
      c += dc; pts.push([c, r]); r += dr; pts.push([c, r]);
    }
    pts.push([cols - 1, r]);
    return pts;
  }
  // U turn: in on the left top, sweep right, drop, come back, leave on the left bottom
  function uTurn(cols, rows, rng) {
    var r1 = ri(rng, 1, 3), r2 = rows - 1 - ri(rng, 1, 3), R = cols - 1 - ri(rng, 1, 3), mid = Math.floor((r1 + r2) / 2), c2 = ri(rng, 4, Math.floor(cols / 2));
    return [[0, r1], [R, r1], [R, mid], [c2, mid], [c2, r2], [0, r2]];
  }

  var TEMPLATES = {
    "serpentine-h": { fn: serpentineH, names: { zh: "蛇行", en: "Serpentine" } },
    "serpentine-v": { fn: transpose(serpentineH), names: { zh: "直蛇行", en: "Tall serpentine" } },
    "double-bend":  { fn: doubleBend, names: { zh: "雙彎", en: "Double bend" } },
    "stairs":       { fn: stairs, names: { zh: "石階", en: "Stairs" } },
    "u-turn":       { fn: uTurn, names: { zh: "回頭路", en: "U-turn" } },
    "spiral":       { fn: spiral, names: { zh: "螺旋", en: "Spiral" } }
  };

  /** Expand waypoints into the ordered list of path cells. Throws on a diagonal step. */
  function cells(pts) {
    var out = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      if (a[0] !== b[0] && a[1] !== b[1]) throw new Error("diagonal waypoint step " + a + " -> " + b);
      var c = a[0], r = a[1];
      if (i === 0) out.push([c, r]);
      while (c !== b[0] || r !== b[1]) { c += Math.sign(b[0] - a[0]); r += Math.sign(b[1] - a[1]); out.push([c, r]); }
    }
    return out;
  }
  /** Route health: in bounds, no repeated cell, starts on an edge, minimum length. [] = fine. */
  function validate(pts, cols, rows, minLen) {
    var errs = [], list;
    try { list = cells(pts); } catch (e) { return [e.message]; }
    var seen = {};
    list.forEach(function (p) {
      if (p[0] < 0 || p[1] < 0 || p[0] >= cols || p[1] >= rows) errs.push("out of bounds " + p);
      var k = p[0] + "," + p[1]; if (seen[k]) errs.push("repeats " + k); seen[k] = 1;
    });
    var s = list[0];
    if (s && !(s[0] === 0 || s[1] === 0 || s[0] === cols - 1 || s[1] === rows - 1)) errs.push("entrance not on an edge");
    if (minLen && list.length < minLen) errs.push("too short " + list.length + " < " + minLen);
    return errs;
  }
  function route(templateId, cols, rows, rng, opts) {
    var T = TEMPLATES[templateId]; if (!T) throw new Error("unknown template " + templateId);
    return T.fn(cols, rows, rng, opts || {});
  }
  /** Seeded rng (mulberry32) so every game regenerates the same map from the same seed. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  return { version: VERSION, TERRAIN: TERRAIN, TEMPLATES: TEMPLATES, checkTuning: checkTuning, cells: cells, validate: validate, route: route, rng: rng,
    templateIds: function () { return Object.keys(TEMPLATES); } };
});
