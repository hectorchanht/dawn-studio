/* Dawn Map Lib v1 — shared terrain + route templates for every Dawn game.
 * Served at https://dawnstudio.app/lib/dawn-map/v1/dawn-map.js ; games load it, never copy it.
 * Pair of the Dawn Glyph Lib: Glyph says which beast, Map says what ground it stands on.
 *
 * Three layers (Hector 2026-11-30):
 *   identity   — TERRAIN: one id per ground type, its glyph id (in Dawn Glyph) and palette.
 *   effect     — semantics are fleet-wide and fixed (water slows ground walkers, highland extends range…);
 *                a game picks the NUMBERS in its own balance table and checkTuning() rejects any tuning
 *                that flips a meaning a player already learned in another Dawn game.
 *   expression — palette + glyph + seeded tile texture per terrain, and the one way to say an effect:
 *                glyph + one number (pills), words only on tap (detail). Games vary size and skin, never
 *                the colour family, the glyph or the wording of a meaning.
 * Drawing needs the Dawn Glyph Lib 1.16+ (window.DawnGlyph, or opts.glyph).
 * Route TEMPLATES are data too: (cols, rows, rng, opts) -> orthogonal waypoints [[c,r],...] from an edge
 * entrance to the exit. A level generator picks template × params; the same templates feed any game.
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib;
  else root.DawnMap = lib;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var VERSION = "1.1.0";

  // sem: the fixed meaning. Each key is a direction ("lt1" = multiplier below 1, "gt1" = above 1, "pos" = positive add,
  // "neg" = negative add, "min0" = zero or more). tile: the texture family tileMarks() draws.
  // ink: glyph colour on a dark panel where palette[1] is too dim to read there (at least 3:1, tested).
  var TERRAIN = {
    path:     { glyph: "terrain-path", walk: true, build: false, palette: ["#4a3a22", "#6d5730"], ink: "#c9a35c", tile: "pebbles", sem: {},
                names: { zh: "路", en: "Path", ja: "道", ko: "길" } },
    jadesoil: { glyph: "terrain-jadesoil", walk: false, build: true, palette: ["#1b2c23", "#182720"], ink: "#7fb69a", tile: "slabs", sem: {},
                names: { zh: "玉土", en: "Jade soil", ja: "玉土", ko: "옥토" } },
    grass:    { glyph: "terrain-grass", walk: true, build: true, palette: ["#24371f", "#6f9a4e"], tile: "blades", sem: {},
                names: { zh: "草原", en: "Grassland", ja: "草原", ko: "초원" } },
    forest:   { glyph: "terrain-forest", walk: true, build: true, palette: ["#173322", "#3f7a4a"], ink: "#6fb07c", tile: "crowns",
                sem: { targetChanceMul: "lt1", damageTakenAdd: "neg" }, defaults: { targetChanceMul: 0.8 },
                names: { zh: "森林", en: "Forest", ja: "森", ko: "숲" } },
    water:    { glyph: "terrain-water", walk: true, build: false, palette: ["#1d4a63", "#4dc3ff"], tile: "ripples",
                sem: { groundSpeedMul: "lt1", aquaticSpeedMul: "gt1" }, defaults: { groundSpeedMul: 0.7, aquaticSpeedMul: 1.2 },
                names: { zh: "水域", en: "Water", ja: "水域", ko: "수역" } },
    shoal:    { glyph: "terrain-shoal", walk: true, build: false, palette: ["#2b5560", "#9fd3cf"], tile: "ripples",
                sem: { groundSpeedMul: "lt1", aquaticSpeedMul: "gt1" }, defaults: { groundSpeedMul: 0.85, aquaticSpeedMul: 1.1 },
                names: { zh: "淺灘", en: "Shoal", ja: "浅瀬", ko: "여울" } },
    swamp:    { glyph: "terrain-swamp", walk: true, build: false, palette: ["#2c3a24", "#6b7f3a"], ink: "#9db35a", tile: "bubbles",
                sem: { groundSpeedMul: "lt1", dotPerSec: "pos" }, defaults: { groundSpeedMul: 0.8, dotPerSec: 2 },
                names: { zh: "沼澤", en: "Swamp", ja: "沼", ko: "늪" } },
    highland: { glyph: "terrain-highland", walk: false, build: true, palette: ["#34452c", "#9fbf7a"], tile: "strata",
                sem: { rangeAdd: "pos", visionAdd: "pos" }, defaults: { rangeAdd: 0.6 },
                names: { zh: "高地", en: "Highland", ja: "高地", ko: "고지" } },
    rock:     { glyph: "terrain-rock", walk: false, build: false, palette: ["#2f302c", "#77756b"], ink: "#a8a598", tile: "cracks", sem: {},
                names: { zh: "岩石", en: "Rock", ja: "岩", ko: "바위" } },
    ice:      { glyph: "terrain-ice", walk: true, build: false, palette: ["#2a4652", "#cdeefa"], tile: "cracks",
                sem: { groundSpeedMul: "gt1", turnMul: "lt1" }, defaults: { groundSpeedMul: 1.25, turnMul: 0.5 },
                names: { zh: "冰面", en: "Ice", ja: "氷原", ko: "빙판" } },
    lava:     { glyph: "terrain-lava", walk: true, build: false, palette: ["#4a1d10", "#ff8a3d"], tile: "cracks",
                sem: { dotPerSec: "pos", fireHealPerSec: "min0" }, defaults: { dotPerSec: 3, fireHealPerSec: 0 },
                names: { zh: "火口", en: "Lava vent", ja: "火口", ko: "화구" } },
    jadevein: { glyph: "terrain-jadevein", walk: false, build: true, palette: ["#1b3a2c", "#3ecf8e"], tile: "veins",
                sem: { towerDmgMul: "gt1", jadePerWave: "pos" }, defaults: { towerDmgMul: 1.15 },
                names: { zh: "玉脈地", en: "Jade vein", ja: "玉脈", ko: "옥맥" } },
    // no tower until the game unseals it: canBuild("seal", { unsealed: true })
    seal:     { glyph: "terrain-seal", walk: false, build: false, sealed: true, palette: ["#2a2233", "#a58bd6"], tile: "slabs", sem: {},
                names: { zh: "封印地", en: "Seal ground", ja: "封印地", ko: "봉인지" } },
    campfire: { glyph: "campfire", walk: true, build: false, palette: ["#3d2a1a", "#ffb45e"], tile: "pebbles",
                sem: { healPerSec: "pos" }, defaults: { healPerSec: 2 },
                names: { zh: "營火地", en: "Campfire ground", ja: "焚き火場", ko: "모닥불 터" } },
    thorn:    { glyph: "terrain-thorn", walk: true, build: false, palette: ["#2b2f1c", "#b8cc7a"], tile: "blades",
                sem: { dotPerSec: "pos" }, defaults: { dotPerSec: 2 },
                names: { zh: "荊棘地", en: "Thorns", ja: "茨", ko: "가시밭" } },
    fogwood:  { glyph: "terrain-fogwood", walk: true, build: true, palette: ["#26302f", "#a9bdb8"], tile: "crowns",
                sem: { visionMul: "lt1" }, defaults: { visionMul: 0.7 },
                names: { zh: "霧林", en: "Fogwood", ja: "霧の森", ko: "안개숲" } },
    vale:     { glyph: "terrain-vale", walk: true, build: false, palette: ["#332c26", "#9a8468"], tile: "strata", sem: {},
                names: { zh: "狹谷", en: "Narrow vale", ja: "峡谷", ko: "협곡" } }
  };
  // How an effect is said: icon + number on the board, label + number on tap. mul = shown as a percentage change.
  var EFFECT = {
    groundSpeedMul:  { icon: "boot", mul: true, names: { zh: "地面單位速度", en: "Ground unit speed", ja: "地上ユニットの速度", ko: "지상 유닛 속도" } },
    aquaticSpeedMul: { icon: "kappa", mul: true, names: { zh: "水生單位速度", en: "Water beast speed", ja: "水棲の速度", ko: "수생 유닛 속도" } },
    turnMul:         { icon: "retry", mul: true, names: { zh: "轉向", en: "Steering", ja: "旋回", ko: "방향 전환" } },
    targetChanceMul: { icon: "aim", mul: true, names: { zh: "內裡單位被鎖定機會", en: "Chance to be targeted inside", ja: "中の敵が狙われる確率", ko: "안에 있을 때 조준될 확률" } },
    damageTakenAdd:  { icon: "aegis", names: { zh: "內裡單位所受傷害", en: "Damage taken inside", ja: "中で受けるダメージ", ko: "안에서 받는 피해" } },
    rangeAdd:        { icon: "distance", names: { zh: "射程", en: "Range", ja: "射程", ko: "사거리" } },
    visionAdd:       { icon: "seek", names: { zh: "視野", en: "Vision", ja: "視界", ko: "시야" } },
    visionMul:       { icon: "seek", mul: true, names: { zh: "視野", en: "Vision", ja: "視界", ko: "시야" } },
    dotPerSec:       { icon: "heart", hurt: true, per: true, names: { zh: "生命", en: "Life", ja: "体力", ko: "체력" } },
    healPerSec:      { icon: "heart", per: true, names: { zh: "生命", en: "Life", ja: "体力", ko: "체력" } },
    fireHealPerSec:  { icon: "elem-fire", per: true, names: { zh: "火屬生命", en: "Fire beast life", ja: "火属性の体力", ko: "불 속성 체력" } },
    towerDmgMul:     { icon: "hammer", mul: true, names: { zh: "塔傷害", en: "Tower damage", ja: "塔のダメージ", ko: "탑 피해" } },
    jadePerWave:     { icon: "jade", names: { zh: "每波產玉", en: "Jade per wave", ja: "ウェーブごとの玉", ko: "웨이브당 옥" } }
  };
  var PER_SEC = { zh: "／秒", en: "/s", ja: "／秒", ko: "/초" };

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
        else if (dir === "neg" && !(v < 0)) errs.push(tid + "." + k + " must stay negative");
        else if (dir === "min0" && !(v >= 0)) errs.push(tid + "." + k + " must not go below 0");
      });
    });
    return errs;
  }

  function need(tid) { var T = TERRAIN[tid]; if (!T) throw new Error("unknown terrain " + tid); return T; }
  function canBuild(tid, o) { var T = need(tid); return T.build || !!(T.sealed && o && o.unsealed); }
  /** What a ground does to one unit, so no game writes the meaning itself. unit: { aquatic, fire }.
   *  hpPerSec is signed: below 0 hurts, above 0 heals. tuning = the game's own numbers, { tid: { key: n } }. */
  function onUnit(tid, tuning, unit) {
    var T = need(tid).sem, v = (tuning && tuning[tid]) || {}, u = unit || {}, hp = 0;
    if (u.fire && T.fireHealPerSec) hp = v.fireHealPerSec || 0; // fire beasts never burn here
    else hp = (v.healPerSec || 0) - (v.dotPerSec || 0);
    return { speedMul: (u.aquatic && T.aquaticSpeedMul ? v.aquaticSpeedMul : v.groundSpeedMul) || 1, turnMul: v.turnMul || 1, hpPerSec: hp };
  }

  /* ---------------- expression ---------------- */
  function lib(o) { var G = (o && o.glyph) || (typeof self !== "undefined" && self.DawnGlyph); if (!G) throw new Error("DawnMap drawing needs DawnGlyph"); return G; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function word(names, lang) { return names[lang] || names.en; }
  function name(tid, lang) { return word(need(tid).names, lang); }
  function signed(x) { var r = Math.round(x * 100) / 100; return (r < 0 ? "\u2212" : r ? "+" : "") + Math.abs(r); }
  /** The effects of one ground with a game's numbers: [{ key, icon, text, label }]. Only numbers the game sends show. */
  function effects(tid, tuning, lang) {
    var sem = need(tid).sem, v = (tuning && tuning[tid]) || {};
    return Object.keys(sem).filter(function (k) { return v[k] != null; }).map(function (k) {
      var E = EFFECT[k], x = E.mul ? (v[k] - 1) * 100 : E.hurt ? -v[k] : v[k];
      var text = E.mul ? signed(Math.round(x)) + "%" : signed(x) + (E.per ? word(PER_SEC, lang) : "");
      return { key: k, icon: E.icon, text: text, label: word(E.names, lang) + " " + text };
    });
  }
  /** Words for the tap detail: "Water: Ground unit speed −30%, Water beast speed +25%". */
  function detail(tid, tuning, lang) {
    var list = effects(tid, tuning, lang).map(function (e) { return e.label; }), cjk = lang === "zh" || lang === "ja";
    return name(tid, lang) + (list.length ? (cjk ? "：" : ": ") + list.join(cjk ? "、" : ", ") : "");
  }
  /** One pill: ground glyph + icon + number per effect. The words sit in aria-label and title. */
  function pill(tid, tuning, o) {
    o = o || {}; var G = lib(o), T = need(tid), size = o.size || 18, say = esc(detail(tid, tuning, o.lang));
    return '<span class="dawn-terrain" data-terrain="' + tid + '" role="img" aria-label="' + say + '" title="' + say + '" style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap">' +
      G.svg(T.glyph, { size: size, color: o.color || T.ink || T.palette[1] }) +
      effects(tid, tuning, o.lang).map(function (e) {
        return '<span style="display:inline-flex;align-items:center;gap:2px">' + G.svg(e.icon, { size: Math.round(size * 0.78), color: "currentColor" }) + "<b>" + esc(e.text) + "</b></span>";
      }).join("") + "</span>";
  }
  function hash(a, b) { var h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; }
  var TEXTURE = {
    blades:  function (f, i) { var x = f(3, 21), y = f(8, 22); return "M" + x + " " + y + " l" + f(-2, 2) + " -" + f(3, 6); },
    crowns:  function (f, i) { var x = f(4, 20), y = f(7, 20); return "M" + (x - 3) + " " + y + " L" + x + " " + (y - 5) + " L" + (x + 3) + " " + y; },
    ripples: function (f, i) { var x = f(1, 12), y = 4 + i * 4; return "M" + x + " " + y + " q2.5 -2 5 0 t5 0"; },
    bubbles: function (f, i) { var r = f(1, 2); return "M" + f(3, 19) + " " + f(4, 20) + " a" + r + " " + r + " 0 1 0 " + 2 * r + " 0 a" + r + " " + r + " 0 1 0 -" + 2 * r + " 0"; },
    strata:  function (f, i) { var y = 4 + i * 4; return "M" + f(1, 6) + " " + y + " L" + f(9, 13) + " " + (y - f(1, 2)) + " L" + f(16, 23) + " " + y; },
    cracks:  function (f, i) { var x = f(3, 20), y = f(3, 18); return "M" + x + " " + y + " l" + f(-3, 3) + " " + f(2, 4) + " l" + f(-3, 3) + " " + f(1, 3); },
    veins:   function (f, i) { var x = f(2, 8), y = 4 + i * 4; return "M" + x + " " + y + " l" + f(3, 5) + " " + f(-2, 2) + " l" + f(4, 6) + " " + f(-2, 2); },
    pebbles: function (f, i) { return "M" + f(3, 20) + " " + f(3, 21) + " h" + f(1, 2); },
    slabs:   function (f, i) { var y = 4 + i * 5; return "M1 " + y + " H23 M" + f(4, 20) + " " + y + " v5"; }
  };
  /** The texture of one cell on a 24x24 grid, as SVG path data. Same ground + seed + cell = the same marks in every game. */
  function tileMarks(tid, seed, c, r) {
    var fam = TEXTURE[need(tid).tile], g = rng(hash(hash(seed || 0, c || 0), r || 0)), out = [];
    function f(a, b) { return Math.round((a + g() * (b - a)) * 10) / 10; }
    for (var i = 0; i < 4; i++) out.push(fam(f, i));
    return out.join(" ");
  }
  function tileSvg(tid, o) {
    o = o || {}; var T = need(tid), size = o.size || 48;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" role="img" aria-label="' + esc(name(tid, o.lang)) + '"><rect width="24" height="24" fill="' + T.palette[0] +
      '"/><path d="' + tileMarks(tid, o.seed, o.c, o.r) + '" fill="none" stroke="' + T.palette[1] + '" stroke-width="1.2" stroke-linecap="round" opacity=".38"/></svg>';
  }
  var P2D = {};
  /** The same tile on a canvas, x / y = its top left corner. Marks are kept per cell, so a redraw every frame is cheap. */
  function drawTile(ctx, tid, x, y, size, o) {
    o = o || {}; var T = need(tid), k = [tid, o.seed || 0, o.c || 0, o.r || 0].join();
    var p = P2D[k] || (P2D[k] = new Path2D(tileMarks(tid, o.seed, o.c, o.r))), s = size / 24;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = T.palette[0]; ctx.fillRect(0, 0, 24.3, 24.3); // a hair over the edge, so no seam shows between cells
    ctx.globalAlpha *= 0.38; ctx.strokeStyle = T.palette[1]; ctx.lineWidth = 1.2; ctx.lineCap = "round"; ctx.stroke(p);
    ctx.restore();
  }
  function routesOf(L) { return L.routes || [L.pts]; }
  /** The grounds a level has, in TERRAIN order. level: { cols, rows, pts | routes, terrain: { "c,r": tid } }. */
  function groundsOf(L) {
    var has = {}; Object.keys(L.terrain || {}).forEach(function (k) { need(L.terrain[k]); has[L.terrain[k]] = 1; });
    return Object.keys(TERRAIN).filter(function (t) { return has[t]; });
  }
  /** Level picker row: every special ground of the level as a pill. */
  function legend(L, tuning, o) { return groundsOf(L).map(function (t) { return pill(t, tuning, o); }).join(""); }
  /** Level picker thumbnail: ground colours, route, entrance (dot) and exit (square). */
  function preview(L, o) {
    o = o || {}; var w = o.width || 160, on = {}, body = "";
    function box(c, r, tid) { return '<rect x="' + c + '" y="' + r + '" width="1.02" height="1.02" fill="' + TERRAIN[tid].palette[tid === "path" || tid === "jadesoil" ? 0 : 1] + '"/>'; }
    var R = routesOf(L);
    R.forEach(function (p) { cells(p).forEach(function (q) { on[q[0] + "," + q[1]] = "path"; }); });
    Object.keys(L.terrain || {}).forEach(function (k) { need(L.terrain[k]); on[k] = L.terrain[k]; });
    Object.keys(on).forEach(function (k) { var q = k.split(","); body += box(+q[0], +q[1], on[k]); });
    R.forEach(function (p) {
      var a = p[0], z = p[p.length - 1];
      body += '<circle cx="' + (a[0] + 0.5) + '" cy="' + (a[1] + 0.5) + '" r=".42" fill="#ff6b57"/><rect x="' + (z[0] + 0.12) + '" y="' + (z[1] + 0.12) + '" width=".76" height=".76" fill="#ffd34d"/>';
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" class="dawn-map-preview" width="' + w + '" height="' + Math.round(w * L.rows / L.cols) + '" viewBox="0 0 ' + L.cols + " " + L.rows + '" aria-hidden="true"><rect width="' + L.cols + '" height="' + L.rows + '" fill="' + TERRAIN.jadesoil.palette[0] + '"/>' + body + "</svg>";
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

  // ring road: laps the board and crosses its own entrance lane once before it leaves at the top
  function loop(cols, rows, rng) {
    var L = ri(rng, 2, 4), T = ri(rng, 2, 3), R = cols - 1 - ri(rng, 1, 2), B = rows - 1 - ri(rng, 1, 2);
    return [[0, T], [R, T], [R, B], [L, B], [L, 0]];
  }
  // crossroads: straight through the middle, round the back, and through the middle again at a right angle
  function crossing(cols, rows, rng) {
    var m = Math.floor(rows / 2), c = Math.floor(cols / 2) + ri(rng, -2, 1), R = cols - 1 - ri(rng, 1, 2), B = rows - 1 - ri(rng, 1, 2);
    return [[0, m], [R, m], [R, B], [c, B], [c, 0]];
  }
  // one entrance, two arms, one exit: the arms part and meet again. Returns both ways through.
  function fork(cols, rows, rng) {
    var m = Math.floor(rows / 2), a = ri(rng, 2, 4), b = cols - 1 - ri(rng, 2, 4), up = ri(rng, 1, 2), dn = rows - 1 - ri(rng, 1, 2);
    return [up, dn].map(function (r) { return [[0, m], [a, m], [a, r], [b, r], [b, m], [cols - 1, m]]; });
  }

  // crossings: how often a route may cross itself. multi: fn returns several routes (plan() gives all, route() the first).
  var TEMPLATES = {
    "serpentine-h": { fn: serpentineH, names: { zh: "蛇行", en: "Serpentine", ja: "蛇行", ko: "지그재그" } },
    "serpentine-v": { fn: transpose(serpentineH), names: { zh: "直蛇行", en: "Tall serpentine", ja: "縦の蛇行", ko: "세로 지그재그" } },
    "double-bend":  { fn: doubleBend, names: { zh: "雙彎", en: "Double bend", ja: "二つ折れ", ko: "이중 굽이" } },
    "stairs":       { fn: stairs, names: { zh: "石階", en: "Stairs", ja: "石段", ko: "돌계단" } },
    "u-turn":       { fn: uTurn, names: { zh: "回頭路", en: "U-turn", ja: "折り返し", ko: "되돌아가는 길" } },
    "spiral":       { fn: spiral, names: { zh: "螺旋", en: "Spiral", ja: "渦巻き", ko: "나선" } },
    "loop":         { fn: loop, crossings: 1, names: { zh: "環路", en: "Ring road", ja: "環状路", ko: "순환로" } },
    "cross":        { fn: crossing, crossings: 1, names: { zh: "十字", en: "Crossroads", ja: "十字路", ko: "십자로" } },
    "fork":         { fn: fork, multi: true, names: { zh: "分岔", en: "Fork", ja: "分かれ道", ko: "갈림길" } }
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
  /** Route health: in bounds, starts on an edge, minimum length, and no cell used twice except `crossings` right-angle
   *  crossings (TEMPLATES[id].crossings). [] = fine. */
  function validate(pts, cols, rows, minLen, crossings) {
    var errs = [], list, left = crossings || 0, at = {};
    function across(a, b) { return list[a - 1] && list[a + 1] && list[b - 1] && list[b + 1] && (list[a - 1][1] === list[a + 1][1]) !== (list[b - 1][1] === list[b + 1][1]) &&
      straight(a) && straight(b); }
    function straight(i) { return list[i - 1][0] === list[i + 1][0] || list[i - 1][1] === list[i + 1][1]; }
    try { list = cells(pts); } catch (e) { return [e.message]; }
    list.forEach(function (p, i) {
      if (p[0] < 0 || p[1] < 0 || p[0] >= cols || p[1] >= rows) errs.push("out of bounds " + p);
      var k = p[0] + "," + p[1]; 
      if (k in at) { if (left > 0 && across(at[k], i)) left--; else errs.push("repeats " + k); }
      at[k] = i;
    });
    var s = list[0];
    if (s && !(s[0] === 0 || s[1] === 0 || s[0] === cols - 1 || s[1] === rows - 1)) errs.push("entrance not on an edge");
    if (minLen && list.length < minLen) errs.push("too short " + list.length + " < " + minLen);
    return errs;
  }
  function route(templateId, cols, rows, rng, opts) {
    var T = TEMPLATES[templateId]; if (!T) throw new Error("unknown template " + templateId);
    var p = T.fn(cols, rows, rng, opts || {}); return T.multi ? p[0] : p;
  }
  /** A whole map from a template: board size, every route, entrances, exits, and the tower plots beside the road. */
  function plan(templateId, cols, rows, rng, opts) {
    var T = TEMPLATES[templateId]; if (!T) throw new Error("unknown template " + templateId);
    var p = T.fn(cols, rows, rng, opts || {}), routes = T.multi ? p : [p], on = {}, slots = {};
    function ends(i) { var s = {}; routes.forEach(function (q) { s[q[i < 0 ? q.length - 1 : 0]] = 1; }); return Object.keys(s).map(function (k) { return k.split(",").map(Number); }); }
    routes.forEach(function (q) { cells(q).forEach(function (c) { on[c] = c; }); });
    Object.keys(on).forEach(function (k) { [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var c = on[k][0] + d[0], r = on[k][1] + d[1]; if (c >= 0 && r >= 0 && c < cols && r < rows && !on[c + "," + r]) slots[c + "," + r] = [c, r];
    }); });
    return { template: templateId, cols: cols, rows: rows, routes: routes, entrances: ends(0), exits: ends(-1), slots: Object.keys(slots).map(function (k) { return slots[k]; }) };
  }
  /** Seeded rng (mulberry32) so every game regenerates the same map from the same seed. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  return { version: VERSION, TERRAIN: TERRAIN, TEMPLATES: TEMPLATES, checkTuning: checkTuning, cells: cells, validate: validate, route: route, rng: rng, plan: plan,
    EFFECT: EFFECT, canBuild: canBuild, onUnit: onUnit, name: name, effects: effects, detail: detail, pill: pill, tileMarks: tileMarks, tileSvg: tileSvg, drawTile: drawTile,
    groundsOf: groundsOf, legend: legend, preview: preview,
    templateIds: function () { return Object.keys(TEMPLATES); } };
});
