/* Dawn Glyph Lib v1 — the one icon identity for every Dawn game.
 * Served at https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js ; games load it, never copy it.
 *
 * Two layers (Hector 2026-11-30):
 *   identity  — one stable id per thing: names (zh/en/ja/ko), kind, element, tier, source,
 *               and one SVG silhouette on a 24x24 grid that reads at 16px, in black and white.
 *   expression — variants[] per id, from the LOOKS register: how each game renders the same identity
 *               (board walker, medallion, full-texture card). A look may change colour, halo, scale or
 *               material, never the silhouette core. New looks are registered here first.
 * Every monster also has a form and a temperament (TRAITS); ALIASES maps the ids older games use.
 * Shared number baseline: dawn-scale.js beside this file.
 * Rules: no emoji, no single CJK character as a glyph. Add a new monster here first, then use it.
 * Ids follow @dawn-studio/games-monsters (MONSTER_CORE) where that roster already names the beast.
 *
 * Layers inside a glyph: role "base" (filled with the caller's colour), "ink" (dark detail),
 * "accent" (light detail). stroke:n draws the path as a line of width n instead of filling it.
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib;
  else root.DawnGlyph = lib;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var VERSION = "1.18.0";

  function n(v) { return Math.round(v * 100) / 100; }
  // Yamata no Orochi: eight heads on eight necks rising from one coil — computed, so the count is exact.
  var orochiNecks = [], orochiHeads = [], orochiEyes = [];
  for (var i = 0; i < 8; i++) {
    var a = Math.PI * (0.96 - i * 0.92 / 7), hx = 12 + Math.cos(a) * 9.6, hy = 15.5 - Math.sin(a) * 11;
    var mx = 12 + Math.cos(a) * 4.2 + (i % 2 ? 1.2 : -1.2), my = 15.5 - Math.sin(a) * 6;
    orochiNecks.push("M" + n(12 + Math.cos(a) * 2) + " " + n(16 - Math.sin(a) * 1.5) + " Q" + n(mx) + " " + n(my) + " " + n(hx) + " " + n(hy));
    orochiHeads.push("M" + n(hx - 1.9) + " " + n(hy) + " a1.9 1.5 0 1 0 3.8 0 a1.9 1.5 0 1 0 -3.8 0");
    orochiEyes.push("M" + n(hx - 0.5) + " " + n(hy - 0.2) + " a0.5 0.5 0 1 0 1 0 a0.5 0.5 0 1 0 -1 0");
  }
  // 帝江 Dijiang: six legs under a faceless sack.
  var dijiangLegs = [];
  for (var j = 0; j < 6; j++) { var lx = 7.6 + j * 1.76; dijiangLegs.push("M" + n(lx) + " 15.4 L" + n(lx + (j - 2.5) * 0.45) + " 21"); }

  // 陸吾 Luwu: nine tails fanned behind the tiger face.
  var luwuTails = [];
  for (var k = 0; k < 9; k++) { var b = Math.PI * (1.1 - k * 1.2 / 8); luwuTails.push("M" + n(12 + Math.cos(b) * 6) + " " + n(13 - Math.sin(b) * 6) + " L" + n(12 + Math.cos(b) * 10.4) + " " + n(13 - Math.sin(b) * 10.4)); }

  // 開明獸 Kaiming: nine heads in all — eight small ones on an arch over the tiger face.
  var kaimingHeads = [], kaimingEyes = [];
  for (var q = 0; q < 8; q++) {
    var c = Math.PI * (1.02 - q * 1.04 / 7), kx = 12 + Math.cos(c) * 9.6, ky = 12.4 - Math.sin(c) * 9.4;
    kaimingHeads.push("M" + n(kx - 1.9) + " " + n(ky) + " a1.9 2 0 1 0 3.8 0 a1.9 2 0 1 0 -3.8 0 Z");
    kaimingEyes.push("M" + n(kx - 0.5) + " " + n(ky) + " a0.5 0.5 0 1 0 1 0 a0.5 0.5 0 1 0 -1 0 Z");
  }
  // 九尾狐 Jiuweihu: nine separate tails behind a whole fox.
  var jiuweiTails = [];
  for (var t = 0; t < 9; t++) {
    var e = Math.PI * (0.66 - t * 0.76 / 8), tx = Math.cos(e) * 11, ty = -Math.sin(e) * 18, sx = -ty * 0.16, sy = tx * 0.16;
    jiuweiTails.push("M12.4 20 Q" + n(12.4 + tx * 0.72 + sx) + " " + n(20 + ty * 0.72 + sy) + " " + n(12.4 + tx) + " " + n(20 + ty) + " Q" + n(12.4 + tx * 0.72 - sx) + " " + n(20 + ty * 0.72 - sy) + " 12.4 20 Z");
  }

  var G = {
    /* ---------------- monsters ---------------- */
    neko: { kind: "monster", element: "wood", tier: 1, source: "yokai",
      names: { zh: "化貓", en: "Bakeneko", ja: "化け猫", ko: "바케네코" },
      core: "cat head with pointed ears + forked twin tail",
      layers: [
        { role: "base", d: "M4.6 10.4 L5.4 3.2 L9.6 7.2 H14.4 L18.6 3.2 L19.4 10.4 C20.2 15.6 16.6 19.6 12 19.6 C7.4 19.6 3.8 15.6 4.6 10.4 Z" },
        { role: "base", stroke: 1.7, d: "M17.6 18.2 C21.4 18.4 22.6 14.6 21.4 11.2 M18.6 19.4 C21.8 21.6 23.4 19.8 23.2 17.6" },
        { role: "ink", d: "M7.4 12.2 Q9.1 10.4 10.8 12.5 Q9 13.6 7.4 12.2 Z M16.6 12.2 Q14.9 10.4 13.2 12.5 Q15 13.6 16.6 12.2 Z M11 14.8 H13 L12 16 Z" },
        { role: "accent", d: "M6.4 5.6 L6.8 8.6 L8.4 7.6 Z M17.6 5.6 L17.2 8.6 L15.6 7.6 Z" }
      ] },
    kappa: { kind: "monster", element: "water", tier: 1, source: "yokai",
      names: { zh: "河童", en: "Kappa", ja: "河童", ko: "캇파" },
      core: "round head, water-dish crown, fringe, beak",
      layers: [
        { role: "base", d: "M3.8 11.4 L5.4 8 L7 9.6 L8.6 6.6 L10.2 8.6 L12 5.8 L13.8 8.6 L15.4 6.6 L17 9.6 L18.6 8 L20.2 11.4 C21 17.2 17 21.2 12 21.2 C7 21.2 3 17.2 3.8 11.4 Z" },
        { role: "accent", d: "M7.2 5.6 a4.8 1.9 0 1 0 9.6 0 a4.8 1.9 0 1 0 -9.6 0 Z" },
        { role: "ink", d: "M8.8 12.4 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 Z M12.6 12.4 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 Z M8.6 16 Q12 14.2 15.4 16 Q12 19.4 8.6 16 Z" }
      ] },
    tengu: { kind: "monster", element: "metal", tier: 1, source: "yokai",
      names: { zh: "天狗", en: "Tengu", ja: "天狗", ko: "텐구" },
      core: "mask face with one long nose thrust up-right, tokin cap",
      layers: [
        { role: "base", d: "M4.8 12.4 C4.8 7 7.8 4.2 11.4 4.2 C15.2 4.2 17.6 6.8 17.9 10.4 L22.6 6.6 L23.6 8 L18.2 13.8 C17.4 18.4 14.8 20.8 11.4 20.8 C7.8 20.8 4.8 17.8 4.8 12.4 Z" },
        { role: "accent", d: "M9.6 4.4 H13.2 L12.7 2.2 H10.1 Z" },
        { role: "ink", d: "M6.8 9.6 L10.6 10.6 L10.3 11.6 L6.8 10.7 Z M15.6 9.8 L12.6 10.6 L12.9 11.6 L15.6 10.9 Z M7.8 12.6 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 Z M12.6 12.6 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 Z M8.6 17 Q11.4 18.6 14.2 17 L14 17.9 Q11.4 19.4 8.8 17.9 Z" }
      ] },
    oni: { kind: "monster", element: "fire", tier: 2, source: "yokai",
      names: { zh: "鬼", en: "Oni", ja: "鬼", ko: "오니" },
      core: "two long horns sweeping out and up, pointed jaw, fanged mouth",
      layers: [
        { role: "base", d: "M6 14.6 C6 12.6 6.3 11.4 7 10.3 C3.6 8.6 2.6 4.8 4.4 0.6 C5.2 4.2 7 6.6 10.2 8 C11.4 7.7 12.6 7.7 13.8 8 C17 6.6 18.8 4.2 19.6 0.6 C21.4 4.8 20.4 8.6 17 10.3 C17.7 11.4 18 12.6 18 14.6 C18 18 16 20 14 21.2 L12 23 L10 21.2 C8 20 6 18 6 14.6 Z" },
        { role: "ink", d: "M7.6 12 L10.9 13.3 L10.4 14.5 L8 13.7 Z M16.4 12 L13.1 13.3 L13.6 14.5 L16 13.7 Z M8.6 16.6 H15.4 V18.8 H8.6 Z" },
        { role: "accent", d: "M9.3 16.6 L10.1 19 L10.9 16.6 Z M13.1 16.6 L13.9 19 L14.7 16.6 Z" }
      ] },
    tamamo: { kind: "monster", element: "fire", tier: 3, source: "yokai",
      names: { zh: "玉藻前", en: "Tamamo-no-Mae", ja: "玉藻前", ko: "타마모노마에" },
      core: "white fox face over a fan of nine tails",
      layers: [
        { role: "base", d: "M12 13.4 C6 13.4 1.2 9.4 1.2 4.4 C3.6 6.8 5.8 7.8 7.8 8.4 C6.4 5.8 6.4 3 7.8 0.8 C8.9 3.8 10.4 5.8 12 6.8 C13.6 5.8 15.1 3.8 16.2 0.8 C17.6 3 17.6 5.8 16.2 8.4 C18.2 7.8 20.4 6.8 22.8 4.4 C22.8 9.4 18 13.4 12 13.4 Z" },
        { role: "accent", d: "M6.2 11.6 L7.2 7.6 L10 10.8 H14 L16.8 7.6 L17.8 11.6 C18.4 14.8 15.4 18.4 12 22.6 C8.6 18.4 5.6 14.8 6.2 11.6 Z" },
        { role: "ink", d: "M8.4 13 Q9.8 12 11 13.6 Q9.6 14.2 8.4 13 Z M15.6 13 Q14.2 12 13 13.6 Q14.4 14.2 15.6 13 Z M11.2 19.4 H12.8 L12 20.6 Z" }
      ] },
    orochi: { kind: "monster", element: "earth", tier: 5, source: "yokai", boss: true,
      names: { zh: "八岐大蛇", en: "Yamata no Orochi", ja: "八岐大蛇", ko: "야마타노오로치" },
      core: "eight serpent heads on eight necks rising from one coil",
      layers: [
        { role: "base", d: "M2.6 22.6 C2.6 17.6 6.6 15 12 15 C17.4 15 21.4 17.6 21.4 22.6 Z" },
        
        { role: "base", d: orochiHeads.join(" ") },
        { role: "base", stroke: 1.2, d: orochiNecks.join(" ") },
        { role: "ink", d: orochiEyes.join(" ") },
        { role: "ink", stroke: 0.9, d: "M6 20.2 Q9 18.6 12 20.2 Q15 18.6 18 20.2" }
      ] },
    qiongqi: { kind: "monster", element: "wood", tier: 2, source: "shanhaijing",
      names: { zh: "窮奇", en: "Qiongqi", ja: "窮奇", ko: "궁기" },
      core: "tiger head between two spread wings",
      layers: [
        { role: "base", d: "M8.4 11.8 C7 9.6 4.6 7.4 0.8 6.2 C2.6 8 3 9.6 2.4 11.4 C4.8 10.8 6.8 11.6 8 13.2 Z M15.6 11.8 C17 9.6 19.4 7.4 23.2 6.2 C21.4 8 21 9.6 21.6 11.4 C19.2 10.8 17.2 11.6 16 13.2 Z" },
        { role: "base", d: "M6.6 13 C6.6 9.6 8.4 8 9 7.9 C9 6.4 10.6 6 11 7.2 H13 C13.4 6 15 6.4 15 7.9 C15.6 8 17.4 9.6 17.4 13 C17.4 17.6 15 20.6 12 20.6 C9 20.6 6.6 17.6 6.6 13 Z" },
        { role: "ink", d: "M11.3 8.6 H12.7 V10.6 H11.3 Z M8.6 12.4 Q9.8 11.4 10.9 12.8 Q9.7 13.4 8.6 12.4 Z M15.4 12.4 Q14.2 11.4 13.1 12.8 Q14.3 13.4 15.4 12.4 Z M7.4 15.4 L9.4 15.9 L9.3 16.5 L7.4 16.2 Z M16.6 15.4 L14.6 15.9 L14.7 16.5 L16.6 16.2 Z M11 16.4 H13 L12 17.6 Z" }
      ] },
    bifang: { kind: "monster", element: "fire", tier: 2, source: "shanhaijing",
      names: { zh: "畢方", en: "Bifang", ja: "畢方", ko: "필방" },
      core: "one-legged crane with a flame crest",
      layers: [
        { role: "base", d: "M14 3.2 C16 3.2 17 4.6 16.7 6 L21.2 6.9 L16.4 7.7 C16 9 15.2 10 14.6 11 C18 11.6 20.2 14 19.2 17.2 C17.2 17.6 14.2 17.2 12.7 15.8 L12.7 21 L14.8 22.2 H10 L11.5 21 L11.5 15.6 C8 15.1 5 12.2 3.8 8.8 C7 10.4 9.6 10.8 12.6 10.6 C13 9 13 7.6 12.6 6.2 C12.4 4.6 12.8 3.2 14 3.2 Z" },
        { role: "accent", d: "M13 3.4 C11.8 1.8 13.1 0.6 14.1 0.4 C13.8 1.5 15.2 1.8 14.8 3.3 Z" },
        { role: "ink", d: "M14.2 4.9 a0.75 0.75 0 1 0 1.5 0 a0.75 0.75 0 1 0 -1.5 0 Z" }
      ] },
    xuangui: { kind: "monster", element: "earth", tier: 2, source: "shanhaijing",
      names: { zh: "旋龜", en: "Xuangui", ja: "旋亀", ko: "선귀" },
      core: "domed shell turtle, short legs, raised head",
      layers: [
        { role: "base", d: "M2.6 15.4 C2.6 9.4 6.8 6.2 11.8 6.2 C16.8 6.2 20.2 9.6 20.8 13 L22.4 12.2 C23.6 12.6 23.7 14.6 22.4 15 L21 15.6 V16.4 H19 L18.4 18.6 H16 L16.4 16.4 H8.6 L9 18.6 H6.6 L6 16.4 H2.6 Z" },
        { role: "ink", stroke: 1, d: "M8.6 9.2 L11.8 8.2 L15 9.2 V12.4 L11.8 13.4 L8.6 12.4 Z M8.6 12.4 L5.2 14.2 M15 12.4 L18.4 14.2 M11.8 13.4 V16 M11.8 8.2 V6.6" },
        { role: "accent", d: "M21.4 13.2 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z" }
      ] },
    taotie: { kind: "monster", element: "earth", tier: 3, source: "shanhaijing",
      names: { zh: "饕餮", en: "Taotie", ja: "饕餮", ko: "도철" },
      core: "symmetric bronze mask: curled horns, bulging eyes, wide toothed maw",
      layers: [
        { role: "base", d: "M1.8 5 C4 2.8 7 3.4 8.6 6 C9.6 5.4 14.4 5.4 15.4 6 C17 3.4 20 2.8 22.2 5 C21 7 19.2 7.6 18 7.6 C19.6 9.6 20 12 19.6 14 L21.2 17.2 L18 17.2 C16.6 20.2 14.2 21.8 12 21.8 C9.8 21.8 7.4 20.2 6 17.2 L2.8 17.2 L4.4 14 C4 12 4.4 9.6 6 7.6 C4.8 7.6 3 7 1.8 5 Z" },
        { role: "ink", d: "M6.8 11 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 Z M12.8 11 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 Z M7 14.8 H17 L15.4 18.6 H8.6 Z" },
        { role: "accent", d: "M8.2 11 a0.9 0.9 0 1 0 1.8 0 a0.9 0.9 0 1 0 -1.8 0 Z M14 11 a0.9 0.9 0 1 0 1.8 0 a0.9 0.9 0 1 0 -1.8 0 Z M8 14.8 L9 16.5 L10 14.8 L11 16.5 L12 14.8 L13 16.5 L14 14.8 L15 16.5 L16 14.8 Z" }
      ] },
    dijiang: { kind: "monster", element: "wood", tier: 1, source: "shanhaijing",
      names: { zh: "帝江", en: "Dijiang", ja: "帝江", ko: "제강" },
      core: "faceless round sack with four wings and six legs",
      layers: [
        { role: "base", d: "M6 11 a6 4.8 0 1 0 12 0 a6 4.8 0 1 0 -12 0 Z" },
        { role: "base", d: "M6.6 9.4 C3.2 5.4 1 6 0.8 8 C2.6 8 3.6 9 6.2 11.2 Z M6.4 12 C3 11.4 1.4 13.4 1.6 14.6 C3.6 13.8 5 13.8 7 13.4 Z M17.4 9.4 C20.8 5.4 23 6 23.2 8 C21.4 8 20.4 9 17.8 11.2 Z M17.6 12 C21 11.4 22.6 13.4 22.4 14.6 C20.4 13.8 19 13.8 17 13.4 Z" },
        { role: "base", stroke: 1.3, d: dijiangLegs.join(" ") },
        { role: "accent", d: "M9 9.2 Q12 7.2 15 9.2 Q12 8.4 9 9.2 Z" }
      ] },

    /* beastbrawl roster (conv-1771): the six beasts that game drew as one CJK character */
    luwu: { kind: "monster", element: "earth", tier: 2, source: "shanhaijing",
      names: { zh: "陸吾", en: "Luwu", ja: "陸吾", ko: "육오" },
      core: "striped tiger face under a fan of nine tails",
      layers: [
        { role: "base", stroke: 2.3, d: luwuTails.join(" ") },
        { role: "base", d: "M5 13 C5 8.8 8 6.4 12 6.4 C16 6.4 19 8.8 19 13 C19 18.4 16 22 12 22 C8 22 5 18.4 5 13 Z" },
        { role: "ink", d: "M7.4 13.2 Q9 11.6 10.6 13.6 Q9 14.6 7.4 13.2 Z M16.6 13.2 Q15 11.6 13.4 13.6 Q15 14.6 16.6 13.2 Z M10.6 16.4 H13.4 L12 18 Z" },
        { role: "ink", stroke: 1, d: "M10 8.6 H14 M10.4 10.6 H13.6 M12 8.4 V11.4 M5.8 16.4 L8 16.8 M18.2 16.4 L16 16.8 M12 18 V19.4 M9.8 19.6 Q12 20.6 14.2 19.6" }
      ] },
    hakutaku: { kind: "monster", element: "wood", tier: 2, source: "yokai",
      names: { zh: "白澤", en: "Hakutaku", ja: "白澤", ko: "백택" },
      core: "horned ox-goat face with a third eye and a pointed beard",
      layers: [
        { role: "base", d: "M7 8.4 C8.2 6.8 10 6 12 6 C14 6 15.8 6.8 17 8.4 L21 9 L17.4 12 C17.2 15.2 15.6 17.2 14.6 18.2 L12 23.2 L9.4 18.2 C8.4 17.2 6.8 15.2 6.6 12 L3 9 Z" },
        { role: "base", stroke: 2.1, d: "M8.8 6.8 C6.2 6 4.4 4 5.2 1.4 M15.2 6.8 C17.8 6 19.6 4 18.8 1.4" },
        { role: "ink", d: "M12 7.4 Q13.6 9.2 12 11 Q10.4 9.2 12 7.4 Z M8.2 12.2 Q9.6 11 10.8 12.8 Q9.4 13.6 8.2 12.2 Z M15.8 12.2 Q14.4 11 13.2 12.8 Q14.6 13.6 15.8 12.2 Z M10.6 16.6 H13.4 L12 18 Z" }
      ] },
    genbu: { kind: "monster", element: "water", tier: 3, source: "four-symbols",
      names: { zh: "玄武", en: "Genbu", ja: "玄武", ko: "현무" },
      core: "tortoise with a serpent rising over its shell",
      layers: [
        { role: "base", d: "M3.4 17.4 C3.4 12.4 7 9.8 11.4 9.8 C15.8 9.8 19.2 12.4 19.4 17.4 Z M5 18 H8.6 V21.4 H5 Z M14.2 18 H17.8 V21.4 H14.2 Z M19.8 13.8 C21.8 12.8 23.4 13.8 23.4 15.4 C23.4 17 21.8 17.6 19.8 17 Z" },
        { role: "base", stroke: 2, d: "M3 17 C0.4 12.4 1.8 7 6.2 6.6 C10.8 6.2 10.6 3 14.4 3 C16 3 17.2 3.4 18.4 4.2" },
        { role: "base", d: "M17.4 1.6 L22.8 4.6 L17.8 7 Z" },
        { role: "ink", stroke: 1, d: "M9 12.4 H13.8 L15.2 15 L13.8 17 H9 L7.6 15 Z M9 12.4 L7.8 11 M13.8 12.4 L15 11 M7.6 15 H4.4 M15.2 15 H18.4" },
        { role: "ink", d: "M21 14.8 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z M18.8 4.2 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z" }
      ] },
    houou: { kind: "monster", element: "fire", tier: 3, source: "myth",
      names: { zh: "鳳凰", en: "Houou", ja: "鳳凰", ko: "봉황" },
      core: "crested phoenix, wings raised, three tail plumes",
      layers: [
        { role: "base", d: "M12 5.4 C13.8 5.4 14.8 6.8 14.4 8.6 L23 3.4 C23.2 10 19.4 14.4 14.2 15.2 L13.2 17 H10.8 L9.8 15.2 C4.6 14.4 0.8 10 1 3.4 L9.6 8.6 C9.2 6.8 10.2 5.4 12 5.4 Z" },
        { role: "base", stroke: 1.4, d: "M12 5.6 V1.4 M11.4 5.4 L9 2.2 M12.6 5.4 L15 2.2" },
        { role: "base", stroke: 2, d: "M12 16.4 V22.6 M11 16.4 C10.4 19.4 8.4 21 6 21.6 M13 16.4 C13.6 19.4 15.6 21 18 21.6" },
        { role: "ink", d: "M10.2 7.6 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z M12.4 7.6 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z M11.2 8.8 H12.8 L12 10.6 Z" },
        { role: "ink", stroke: 0.9, d: "M4 7.6 L9.4 11.4 M20 7.6 L14.6 11.4 M6.4 11.6 L10 13.2 M17.6 11.6 L14 13.2" }
      ] },
    kirin: { kind: "monster", element: "wood", tier: 4, source: "myth",
      names: { zh: "麒麟", en: "Kirin", ja: "麒麟", ko: "기린" },
      core: "deer-dragon head in profile, one branched horn, flame mane",
      layers: [
        { role: "base", d: "M6.6 22.4 C5 16.4 5.8 10.8 9.6 8.6 C11.8 7.4 14.4 7.6 16 8.8 L22 13.6 C23 14.6 22.4 16.6 21 16.8 L16.6 17.4 C15.2 17.8 14.4 19.2 14.6 22.4 Z" },
        { role: "base", d: "M8.6 8.8 L3.6 5.6 L5.8 10.4 L1.6 9.8 L4.8 14 L1 15 L5 17.6 L2 20.4 L7 21 Z" },
        { role: "base", stroke: 2, d: "M12.4 8 C12.4 5.4 14.2 3.2 17.4 1.8 M13.2 5.2 C11.8 4.6 11 3.2 10.8 1.4" },
        { role: "ink", d: "M13 11.6 Q14.8 10.2 16.2 12.2 Q14.4 13.2 13 11.6 Z M19.4 14 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z" },
        { role: "ink", stroke: 0.9, d: "M16.6 15.8 H20.8 M9.2 12.6 Q10.6 14 9.4 15.8 M9.6 16.8 Q11 18.2 9.8 20" }
      ] },
    seiryu: { kind: "monster", element: "wood", tier: 4, source: "four-symbols",
      names: { zh: "青龍", en: "Seiryu", ja: "青龍", ko: "청룡" },
      core: "dragon face, two forked antlers, long whiskers",
      layers: [
        { role: "base", d: "M8 8.4 C9 7 10.4 6.4 12 6.4 C13.6 6.4 15 7 16 8.4 L20 7.8 L17.2 12.2 C17.2 14 16.6 15.2 15.6 16 L16.2 19.6 C15 21.6 13.6 22.4 12 22.4 C10.4 22.4 9 21.6 7.8 19.6 L8.4 16 C7.4 15.2 6.8 14 6.8 12.2 L4 7.8 Z" },
        { role: "base", stroke: 1.9, d: "M9.6 7 L6.8 1.4 M8.2 4.2 L4.2 4 M14.4 7 L17.2 1.4 M15.8 4.2 L19.8 4" },
        { role: "base", stroke: 1.4, d: "M8.2 18 C5 17 2.8 18.4 1.8 22 M15.8 18 C19 17 21.2 18.4 22.2 22" },
        { role: "ink", d: "M7.8 10.4 L11 12 L10.4 13.4 L8 12.4 Z M16.2 10.4 L13 12 L13.6 13.4 L16 12.4 Z M9.8 18 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z M12.6 18 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z" }
      ] },

    /* ---------------- towers (Night Watcher first; any Dawn TD may use them) ---------------- */
    "tower-arrow": { kind: "tower", element: "metal",
      names: { zh: "玉箭塔", en: "Jade Arrow", ja: "玉矢塔", ko: "옥화살탑" },
      core: "drawn bow with an arrow loosed up-right",
      layers: [
        { role: "base", stroke: 2.2, d: "M3.6 9.2 Q5 19 14.8 20.4" },
        { role: "ink", stroke: 0.9, d: "M3.6 9.2 L14.8 20.4" },
        { role: "accent", stroke: 1.9, d: "M6.6 17.4 L17.4 6.6" },
        { role: "base", d: "M21.8 2.2 L14.2 4.4 L19.6 9.8 Z" }
      ] },
    "tower-flame": { kind: "tower", element: "fire",
      names: { zh: "焰燈塔", en: "Flame Lamp", ja: "炎灯塔", ko: "염등탑" },
      core: "stone lantern with a flame inside",
      layers: [
        { role: "base", stroke: 1.3, d: "M10.4 4 C10.4 1.9 13.6 1.9 13.6 4" },
        { role: "base", d: "M6.6 6.4 H17.4 L15.6 3.8 H8.4 Z M7.4 7.2 H16.6 C17.6 10.2 17.6 15 16.6 18 H7.4 C6.4 15 6.4 10.2 7.4 7.2 Z M8.4 19 H15.6 L16.8 21.4 H7.2 Z" },
        { role: "ink", d: "M8.6 8.4 H15.4 C16 10.8 16 14.4 15.4 16.8 H8.6 C8 14.4 8 10.8 8.6 8.4 Z" },
        { role: "accent", d: "M12 8.8 C14.4 11 15 13 14.1 15 C13.5 16.3 10.5 16.3 9.9 15 C9 13 10 11.6 11 10.6 C11 11.6 11.4 12.4 12 12.6 C12.5 11.3 12.3 10 12 8.8 Z" }
      ] },
    "tower-frost": { kind: "tower", element: "water",
      names: { zh: "寒泉塔", en: "Frost Spring", ja: "寒泉塔", ko: "한천탑" },
      core: "spring water drop over a ripple",
      layers: [
        { role: "base", d: "M12 2.2 C15.6 6.8 18.2 10.4 18.2 13.6 C18.2 17.2 15.4 19.2 12 19.2 C8.6 19.2 5.8 17.2 5.8 13.6 C5.8 10.4 8.4 6.8 12 2.2 Z" },
        { role: "base", stroke: 1.5, d: "M2.6 21.4 Q12 18.6 21.4 21.4" },
        { role: "accent", stroke: 1.4, d: "M9 13.4 C9 11.6 10 10 11.2 8.8" }
      ] },

    /* ---------------- terrain (identity for Dawn Map Lib terrains) ---------------- */
    "terrain-water": { kind: "terrain", names: { zh: "水域", en: "Water", ja: "水域", ko: "수역" }, core: "three stacked wave lines",
      layers: [{ role: "base", stroke: 1.8, d: "M2.5 7.5 Q5 5.5 7.5 7.5 T12.5 7.5 T17.5 7.5 T22 7.5 M2.5 12.5 Q5 10.5 7.5 12.5 T12.5 12.5 T17.5 12.5 T22 12.5 M2.5 17.5 Q5 15.5 7.5 17.5 T12.5 17.5 T17.5 17.5 T22 17.5" }] },
    "terrain-highland": { kind: "terrain", names: { zh: "高地", en: "Highland", ja: "高地", ko: "고지" }, core: "twin mountain peaks",
      layers: [
        { role: "base", d: "M1.6 20 L8.6 7 L12 12.4 L15.4 4.6 L22.4 20 Z" },
        { role: "accent", d: "M15.4 4.6 L17.6 9.4 L16 8.6 L14.6 9.8 L13.6 8.6 Z" }
      ] },
    "terrain-rock": { kind: "terrain", names: { zh: "岩石", en: "Rock", ja: "岩", ko: "바위" }, core: "cracked boulder",
      layers: [
        { role: "base", d: "M3 19 L4.6 11 L9 6 L15.4 5.4 L20 10 L21.4 19 Z" },
        { role: "ink", stroke: 1.1, d: "M9 6 L11 11 L9.4 14.6 M15.4 5.4 L14 10.4 L17 13.4" }
      ] },

    /* ---------------- interface ---------------- */
    jade: { kind: "ui", names: { zh: "玉", en: "Jade", ja: "玉", ko: "옥" }, core: "bi disc with centre hole",
      layers: [
        { role: "base", d: "M3.4 12 a8.6 8.6 0 1 0 17.2 0 a8.6 8.6 0 1 0 -17.2 0 Z M8.8 12 a3.2 3.2 0 1 1 6.4 0 a3.2 3.2 0 1 1 -6.4 0 Z" },
        { role: "accent", stroke: 1.3, d: "M6.6 9.4 Q8 6.4 11.4 5.8" }
      ] },
    gate: { kind: "ui", names: { zh: "營火門", en: "Gate", ja: "焚き火門", ko: "모닥불 문" }, core: "torii gate: two beams on two posts",
      layers: [
        { role: "base", d: "M2.4 5 Q12 3 21.6 5 V7.4 Q12 5.4 2.4 7.4 Z M5 9.6 H19 V11.4 H5 Z M6.4 6.6 H8.6 V21.4 H6.4 Z M15.4 6.6 H17.6 V21.4 H15.4 Z" }
      ] },
    wave: { kind: "ui", names: { zh: "波", en: "Wave", ja: "波", ko: "웨이브" }, core: "curling wave crest",
      layers: [
        { role: "base", d: "M1.8 15.6 C4.6 9.2 9.8 7.8 12.4 10.8 C10.4 10.8 9.2 13 10.6 14.6 C12.6 16.6 16.2 14.2 17.2 11.6 C19 13.6 21 14.2 22.2 13.6 V19.6 H1.8 Z" }
      ] },
    beast: { kind: "ui", names: { zh: "獸", en: "Beasts", ja: "獣", ko: "짐승" }, core: "paw print",
      layers: [
        { role: "base", d: "M7.4 16.4 C7.4 12.8 9.8 11.4 12 11.4 C14.2 11.4 16.6 12.8 16.6 16.4 C16.6 19 14.6 20 12 19 C9.4 20 7.4 19 7.4 16.4 Z M4 10.6 a2 2.5 -20 1 0 4 0 a2 2.5 -20 1 0 -4 0 Z M8.2 6.4 a2 2.6 0 1 0 4 0 a2 2.6 0 1 0 -4 0 Z M11.8 6.4 a2 2.6 0 1 0 4 0 a2 2.6 0 1 0 -4 0 Z M16 10.6 a2 2.5 20 1 0 4 0 a2 2.5 20 1 0 -4 0 Z" }
      ] },
    star: { kind: "ui", names: { zh: "星", en: "Star", ja: "星", ko: "별" }, core: "five-point star",
      layers: [{ role: "base", d: "M12 2 L14.9 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.1 8.6 Z" }] },
    lock: { kind: "ui", names: { zh: "未解鎖", en: "Locked", ja: "未解放", ko: "잠김" }, core: "padlock",
      layers: [
        { role: "base", stroke: 2, d: "M8 11 V7.6 C8 5.2 9.8 3.6 12 3.6 C14.2 3.6 16 5.2 16 7.6 V11" },
        { role: "base", d: "M5.6 10.6 H18.4 V20.6 H5.6 Z" },
        { role: "ink", d: "M11 14 H13 V17.4 H11 Z" }
      ] },
    menu: { kind: "ui", names: { zh: "選單", en: "Menu", ja: "メニュー", ko: "메뉴" }, core: "three bars",
      layers: [{ role: "base", d: "M4 6 H20 V8.2 H4 Z M4 10.9 H20 V13.1 H4 Z M4 15.8 H20 V18 H4 Z" }] },
    map: { kind: "ui", names: { zh: "地圖", en: "Map", ja: "地図", ko: "지도" }, core: "folded map with a route",
      layers: [
        { role: "base", d: "M2.6 5.4 L8.4 3.4 L15.6 5.6 L21.4 3.6 V18.6 L15.6 20.6 L8.4 18.4 L2.6 20.4 Z" },
        { role: "ink", stroke: 1.2, d: "M5.4 16.4 C7.6 12.4 10.6 15.2 12 11.6 C13.2 8.6 16 9.4 18.4 7" }
      ] },
    undo: { kind: "ui", names: { zh: "撤回", en: "Undo", ja: "取り消し", ko: "되돌리기" }, core: "curved back arrow",
      layers: [
        { role: "base", stroke: 2.2, d: "M8 8.6 H14.6 C18 8.6 20.4 11 20.4 14.2 C20.4 17.4 18 19.6 14.6 19.6 H7" },
        { role: "base", d: "M3 8.6 L9.4 3.6 V13.6 Z" }
      ] },
    play: { kind: "ui", names: { zh: "開始", en: "Play", ja: "開始", ko: "시작" }, core: "right-pointing triangle",
      layers: [{ role: "base", d: "M7 4 L20 12 L7 20 Z" }] },

    /* ---------------- interface: JadeFall series (Night Hunt) — 24x24 line pictograms, stroke 2, from the
       prototype engine ICON_PATHS (nighthunt next/legacy/engine.7049d5f2d2c4.js:2207). Night Hunt's "gem" (玉
       currency) is the fleet's `jade` above — one meaning, one id. ---------------- */
    flame: { kind: "ui", source: "jadefall", names: { zh: "獸勢", en: "Momentum", ja: "獣勢", ko: "기세" }, core: "tall flame with an inner tongue",
      layers: [{ role: "base", stroke: 2, d: "M12 2.8 c0.9 3.9 -4.2 6 -4.2 10.2 a4.2 4.2 0 0 0 8.4 0 C16.2 8.8 12.9 6.7 12 2.8 Z M12 21.2 a2.4 2.4 0 0 1 -2.4 -2.4 c0 -1.8 1.6 -2.6 2.4 -4.2 c0.8 1.6 2.4 2.4 2.4 4.2 a2.4 2.4 0 0 1 -2.4 2.4 Z" }] },
    loot: { kind: "ui", source: "jadefall", names: { zh: "名器", en: "Loot", ja: "名器", ko: "명기" }, core: "upright blade with crossguard and pommel",
      layers: [{ role: "base", stroke: 2, d: "M10 6 l2 -3.5 L14 6 v7.5 h-4 Z M6.5 15.5 h11 M12 15.5 V19 M10.9 20.6 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0" }] },
    chest: { kind: "ui", source: "jadefall", names: { zh: "典禮寶箱", en: "Ceremony chest", ja: "儀式の宝箱", ko: "의식 상자" }, core: "domed chest with a centre clasp",
      layers: [{ role: "base", stroke: 2, d: "M3.5 20.5 v-9 a8.5 6.5 0 0 1 17 0 v9 Z M3.5 12.5 h17 M12 6 v14.5 M11.2 11 h1.6 a1 1 0 0 1 1 1 v2.6 a1 1 0 0 1 -1 1 h-1.6 a1 1 0 0 1 -1 -1 V12 a1 1 0 0 1 1 -1 Z" }] },
    dash: { kind: "ui", source: "jadefall", names: { zh: "疾風衝刺", en: "Dash", ja: "疾風ダッシュ", ko: "질풍 돌진" }, core: "three wind streaks, two curling back",
      layers: [{ role: "base", stroke: 2, d: "M3 8 h9.5 a2.8 2.8 0 1 0 -2.8 -2.8 M2 12.5 h14.5 a2.8 2.8 0 1 1 -2.8 2.8 M3 17 h6" }] },
    burst: { kind: "ui", source: "jadefall", names: { zh: "玉爆", en: "Jade burst", ja: "玉爆", ko: "옥폭" }, core: "small core with eight rays",
      layers: [{ role: "base", stroke: 2, d: "M9.8 12 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 M12 3 v3.5 M12 17.5 V21 M3 12 h3.5 M17.5 12 H21 M5.6 5.6 l2.5 2.5 M15.9 15.9 l2.5 2.5 M18.4 5.6 l-2.5 2.5 M8.1 15.9 l-2.5 2.5" }] },
    aegis: { kind: "ui", source: "jadefall", names: { zh: "玉盾", en: "Jade aegis", ja: "玉盾", ko: "옥방패" }, core: "shield with a check mark",
      layers: [{ role: "base", stroke: 2, d: "M12 3 l7 2.8 v5.4 c0 4.8 -3 7.9 -7 9.8 c-4 -1.9 -7 -5 -7 -9.8 V5.8 Z M9 11.5 l2.2 2.2 l4.3 -4.2" }] },
    pouch: { kind: "ui", source: "jadefall", names: { zh: "血包", en: "Heal pouch", ja: "回復袋", ko: "회복 주머니" }, core: "bag with a handle and a plus",
      layers: [{ role: "base", stroke: 2, d: "M6 7 h12 a2 2 0 0 1 2 2 v9 a2 2 0 0 1 -2 2 H6 a2 2 0 0 1 -2 -2 V9 a2 2 0 0 1 2 -2 Z M9 7 V5 a3 3 0 0 1 6 0 v2 M12 10.5 v6 M9 13.5 h6" }] },
    stance: { kind: "ui", source: "jadefall", names: { zh: "架式", en: "Stance", ja: "構え", ko: "자세" }, core: "yin-yang circle",
      layers: [
        { role: "base", stroke: 2, d: "M3.5 12 a8.5 8.5 0 1 0 17 0 a8.5 8.5 0 1 0 -17 0 M12 3.5 a8.5 8.5 0 0 1 0 17 a4.25 4.25 0 0 1 0 -8.5 a4.25 4.25 0 0 0 0 -8.5 M10.9 16.2 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0" },
        { role: "base", d: "M10.9 7.8 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" }
      ] },
    portal: { kind: "ui", source: "jadefall", names: { zh: "傳送石", en: "Portal stone", ja: "転送石", ko: "전송석" }, core: "tall oval ring inside an oval ring",
      layers: [{ role: "base", stroke: 2, d: "M4 12 a8 10 0 1 0 16 0 a8 10 0 1 0 -16 0 M8.8 12 a3.2 5.5 0 1 0 6.4 0 a3.2 5.5 0 1 0 -6.4 0" }] },
    campfire: { kind: "ui", source: "jadefall", names: { zh: "營火", en: "Campfire", ja: "焚き火", ko: "모닥불" }, core: "flame over two crossed logs",
      layers: [{ role: "base", stroke: 2, d: "M12 2.5 c0.8 3.4 -3.6 5.3 -3.6 8.8 a3.6 3.6 0 0 0 7.2 0 c0 -3.5 -2.8 -5.4 -3.6 -8.8 Z M4.5 20.2 l15 -2.4 M19.5 20.2 l-15 -2.4" }] },
    zone: { kind: "ui", source: "jadefall", names: { zh: "玉降", en: "Jade zone", ja: "玉降", ko: "옥강" }, core: "falling diamond over three impact lines",
      layers: [{ role: "base", stroke: 2, d: "M12 2.5 l4.2 5.8 L12 14 L7.8 8.3 Z M5 17.5 l-1.2 2.5 M19 17.5 l1.2 2.5 M12 17.5 V21" }] },
    tstop: { kind: "ui", source: "jadefall", names: { zh: "時停", en: "Time stop", ja: "時止め", ko: "시간 정지" }, core: "hourglass",
      layers: [{ role: "base", stroke: 2, d: "M6 3 h12 M6 21 h12 M7 3 v2.5 L12 11 l5 -5.5 V3 M7 21 v-2.5 L12 13 l5 5.5 V21" }] },
    geass: { kind: "ui", source: "jadefall", names: { zh: "令咒", en: "Command seal", ja: "令呪", ko: "영주" }, core: "scroll with a seal mark",
      layers: [{ role: "base", stroke: 2, d: "M8 3 h8 a3 3 0 0 1 3 3 v12 a3 3 0 0 1 -3 3 H8 M8 3 a3 3 0 0 0 -3 3 v12 a3 3 0 0 0 3 3 M9.4 12 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0" }] },
    slow: { kind: "ui", source: "jadefall", names: { zh: "凝時", en: "Slow time", ja: "凝時", ko: "시간 감속" }, core: "snowflake: six spokes with end caps",
      layers: [{ role: "base", stroke: 2, d: "M12 2.5 v19 M4 7 l16 10 M20 7 L4 17 M9.8 4.6 L12 2.5 l2.2 2.1 M9.8 19.4 L12 21.5 l2.2 -2.1" }] },
    speed: { kind: "ui", source: "jadefall", names: { zh: "加速", en: "Speed up", ja: "加速", ko: "가속" }, core: "double chevron pointing right",
      layers: [{ role: "base", stroke: 2, d: "M3.5 5.5 L11 12 l-7.5 6.5 M11.5 5.5 L19 12 l-7.5 6.5" }] },

    /* ---------------- status / fill / action (jadebrawl seed, dictionary §七) ---------------- */
    "state-pending": { kind: "ui", source: "jadebrawl", names: { zh: "待發", en: "Pending", ja: "待機", ko: "대기" }, core: "hollow diamond",
      layers: [{ role: "base", stroke: 2, d: "M12 3.5 L20.5 12 L12 20.5 L3.5 12 Z" }] },
    "state-ready": { kind: "ui", source: "jadebrawl", names: { zh: "就緒", en: "Ready", ja: "準備完了", ko: "준비" }, core: "filled diamond",
      layers: [{ role: "base", d: "M12 3.5 L20.5 12 L12 20.5 L3.5 12 Z" }] },
    "fill-empty": { kind: "ui", source: "jadebrawl", names: { zh: "空", en: "Empty", ja: "空", ko: "빔" }, core: "hollow circle",
      layers: [{ role: "base", stroke: 2, d: "M3.5 12 a8.5 8.5 0 1 0 17 0 a8.5 8.5 0 1 0 -17 0" }] },
    "fill-partial": { kind: "ui", source: "jadebrawl", names: { zh: "半滿", en: "Partial", ja: "半分", ko: "반" }, core: "half-filled circle",
      layers: [{ role: "base", stroke: 2, d: "M3.5 12 a8.5 8.5 0 1 0 17 0 a8.5 8.5 0 1 0 -17 0" },
               { role: "base", d: "M12 3.5 a8.5 8.5 0 0 1 0 17 Z" }] },
    "fill-full": { kind: "ui", source: "jadebrawl", names: { zh: "滿", en: "Full", ja: "満", ko: "가득" }, core: "filled circle",
      layers: [{ role: "base", d: "M3.5 12 a8.5 8.5 0 1 0 17 0 a8.5 8.5 0 1 0 -17 0 Z" }] },
    "hp-ok": { kind: "ui", source: "jadebrawl", names: { zh: "血足", en: "HP ok", ja: "HP正常", ko: "체력 양호" }, core: "filled heart",
      layers: [{ role: "base", d: "M12 20.5 S3.8 15.4 3.8 9.6 A4.6 4.6 0 0 1 12 6.4 a4.6 4.6 0 0 1 8.2 3.2 c0 5.8 -8.2 10.9 -8.2 10.9 Z" }] },
    "hp-low": { kind: "ui", source: "jadebrawl", names: { zh: "血危", en: "HP low", ja: "HP低下", ko: "체력 위험" }, core: "exclamation mark",
      layers: [{ role: "base", d: "M10.6 3 h2.8 l-.7 11 h-1.4 Z" },
               { role: "base", d: "M10.4 17.6 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z" }] },
    "hp-ko": { kind: "ui", source: "jadebrawl", names: { zh: "倒下", en: "Knocked out", ja: "戦闘不能", ko: "기절" }, core: "cross mark",
      layers: [{ role: "base", stroke: 2.4, d: "M5.5 5.5 L18.5 18.5 M18.5 5.5 L5.5 18.5" }] },
    "act-fight": { kind: "ui", source: "jadebrawl", names: { zh: "攻", en: "Fight", ja: "戦う", ko: "전투" }, core: "crossed blades",
      layers: [{ role: "base", stroke: 2, d: "M4.5 4.5 L15.5 15.5 M15.5 4.5 L4.5 15.5 M3.5 17.5 l3 3 M20.5 17.5 l-3 3" }] },
    "act-enter": { kind: "ui", source: "jadebrawl", names: { zh: "入", en: "Enter", ja: "入る", ko: "입장" }, core: "arrow into a door frame",
      layers: [{ role: "base", stroke: 2, d: "M14 3.5 h6.5 v17 H14 M3.5 12 H16 M11 6.5 L16.5 12 L11 17.5" }] },

    /* ---------------- fighter weapons, combat actions, modes and HUD signs (jadebrawl icon law, conv-1771) ---------------- */
    bow: { kind: "ui", source: "jadebrawl", names: { zh: "弓", en: "Bow", ja: "弓", ko: "활" }, core: "bow with a nocked arrow pointing up-right",
      layers: [{ role: "base", stroke: 2.2, d: "M5.6 4.4 C14.6 4 20 9.4 19.6 18.4" }, { role: "base", stroke: 1.2, d: "M5.6 4.4 L19.6 18.4" }, { role: "base", stroke: 2, d: "M3 21 L20.6 3.4 M15.4 3 H21 V8.6" }] },
    axe: { kind: "ui", source: "jadebrawl", names: { zh: "斧", en: "Axe", ja: "斧", ko: "도끼" }, core: "battle axe, one broad blade",
      layers: [{ role: "base", stroke: 2.2, d: "M5.5 21 L15.5 4" }, { role: "base", d: "M10.6 1.8 C17.4 0.6 23 5.4 22 13.6 C18.8 10.6 14 10.6 8.6 14.4 C11.8 9.8 12.4 5.6 10.6 1.8 Z" }] },
    staff: { kind: "ui", source: "jadebrawl", names: { zh: "杖", en: "Staff", ja: "杖", ko: "지팡이" }, core: "slanted staff with a round head",
      layers: [{ role: "base", stroke: 2.4, d: "M4.5 21.5 L13.6 10.6" }, { role: "base", d: "M11.6 7.4 a4.8 4.8 0 1 0 9.6 0 a4.8 4.8 0 1 0 -9.6 0 Z M14.6 7.4 a1.8 1.8 0 1 1 3.6 0 a1.8 1.8 0 1 1 -3.6 0 Z" }] },
    dagger: { kind: "ui", source: "jadebrawl", names: { zh: "匕首", en: "Dagger", ja: "短剣", ko: "단검" }, core: "short double-edged blade with a crossguard, point up-right",
      layers: [{ role: "base", d: "M21.8 2.2 L19.4 10.6 L12.6 15.6 L8.4 11.4 L13.4 4.6 Z" }, { role: "base", stroke: 2.2, d: "M5.8 10.6 L13.4 18.2 M9 15 L4 20" }] },
    gun: { kind: "ui", source: "jadebrawl", names: { zh: "銃", en: "Gun", ja: "銃", ko: "총" }, core: "pistol in profile",
      layers: [{ role: "base", d: "M2.6 6 H21.4 V11 H14.6 C14.6 13.4 13 14.6 10.6 14.6 L9.2 20 H4.2 L6 11.6 H2.6 Z" }, { role: "ink", d: "M10.4 11 H13 C13 12.4 12.2 13 10.9 13 Z" }] },
    "act-jump": { kind: "ui", source: "jadebrawl", names: { zh: "跳", en: "Jump", ja: "ジャンプ", ko: "점프" }, core: "arrow leaping off a ground line",
      layers: [{ role: "base", stroke: 2.2, d: "M12 16.5 V4 M6.5 9.5 L12 4 L17.5 9.5 M5 20.8 H19" }] },
    "act-skill": { kind: "ui", source: "jadebrawl", names: { zh: "技", en: "Skill", ja: "技", ko: "기술" }, core: "large four-point spark with a small one beside it",
      layers: [{ role: "base", d: "M10 3 L12.4 10.6 L20 13 L12.4 15.4 L10 23 L7.6 15.4 L0 13 L7.6 10.6 Z M19 0.8 L20.2 4.3 L23.7 5.5 L20.2 6.7 L19 10.2 L17.8 6.7 L14.3 5.5 L17.8 4.3 Z" }] },
    "act-ult": { kind: "ui", source: "jadebrawl", names: { zh: "絕", en: "Ultimate", ja: "絶技", ko: "필살" }, core: "eight-ray starburst",
      layers: [{ role: "base", d: "M12 1 L14 7.2 L19.8 4.2 L16.8 10 L23 12 L16.8 14 L19.8 19.8 L14 16.8 L12 23 L10 16.8 L4.2 19.8 L7.2 14 L1 12 L7.2 10 L4.2 4.2 L10 7.2 Z" }] },
    person: { kind: "ui", source: "jadebrawl", names: { zh: "人", en: "Fighter", ja: "闘士", ko: "투사" }, core: "head and shoulders",
      layers: [{ role: "base", d: "M8 7 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z M4 21 C4 15.6 7.4 12.8 12 12.8 C16.6 12.8 20 15.6 20 21 Z" }] },
    team: { kind: "ui", source: "jadebrawl", names: { zh: "隊", en: "Team", ja: "チーム", ko: "팀" }, core: "two people side by side",
      layers: [{ role: "base", d: "M4.6 8 a3.4 3.4 0 1 0 6.8 0 a3.4 3.4 0 1 0 -6.8 0 Z M1.4 20 C1.4 15.4 4.2 13 8 13 C11.8 13 14.6 15.4 14.6 20 Z" }, { role: "base", d: "M13.6 7 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 Z M16.4 20 H22.6 C22.6 14.8 20 11.8 16.4 11.8 C15.6 11.8 14.9 11.9 14.2 12.2 C15.7 13.8 16.4 16.6 16.4 20 Z" }] },
    foe: { kind: "ui", source: "jadebrawl", names: { zh: "敵", en: "Foe", ja: "敵", ko: "적" }, core: "round face with slanted brows and a frown",
      layers: [{ role: "base", d: "M2.4 12 a9.6 9.6 0 1 0 19.2 0 a9.6 9.6 0 1 0 -19.2 0 Z" }, { role: "ink", stroke: 1.9, d: "M6.2 7.8 L10.4 10 M17.8 7.8 L13.6 10 M7.8 17.4 Q12 13.8 16.2 17.4" }, { role: "ink", d: "M7.4 11.6 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 Z M14 11.6 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 Z" }] },
    stage: { kind: "ui", source: "jadebrawl", names: { zh: "過關", en: "Stages", ja: "ステージ", ko: "스테이지" }, core: "flag on a pole",
      layers: [{ role: "base", stroke: 2.2, d: "M5.5 21.5 V3" }, { role: "base", d: "M6.6 3.4 H20.4 L16.6 8 L20.4 12.6 H6.6 Z" }] },
    abyss: { kind: "ui", source: "jadebrawl", names: { zh: "深淵", en: "Abyss", ja: "深淵", ko: "심연" }, core: "arrow falling between two ledges",
      layers: [{ role: "base", stroke: 2.2, d: "M1.8 6 H7.4 V11 M22.2 6 H16.6 V11 M12 3 V20 M7 15 L12 20 L17 15" }] },
    dungeon: { kind: "ui", source: "jadebrawl", names: { zh: "副本", en: "Dungeon", ja: "ダンジョン", ko: "던전" }, core: "arched cave mouth with a barred door",
      layers: [{ role: "base", stroke: 2, d: "M3.5 21 V11.5 a8.5 8.5 0 0 1 17 0 V21 Z M8.6 21 V12 M12 21 V9.6 M15.4 21 V12" }] },
    royale: { kind: "ui", source: "jadebrawl", names: { zh: "亂鬥", en: "Royale", ja: "乱闘", ko: "난투" }, core: "three-point crown",
      layers: [{ role: "base", d: "M2.4 6.6 L7.4 11.4 L12 3.6 L16.6 11.4 L21.6 6.6 L19.6 20 H4.4 Z" }] },
    board: { kind: "ui", source: "jadebrawl", names: { zh: "告示", en: "Notice board", ja: "掲示", ko: "게시판" }, core: "board on two legs with pinned notes",
      layers: [{ role: "base", stroke: 2, d: "M3 4 H21 V15.4 H3 Z M7 15.4 V21.4 M17 15.4 V21.4" }, { role: "base", d: "M6 6.8 H10.4 V12.4 H6 Z M13 6.8 H18 V10 H13 Z" }] },
    info: { kind: "ui", source: "jadebrawl", names: { zh: "說明", en: "Details", ja: "詳細", ko: "설명" }, core: "circled i",
      layers: [{ role: "base", stroke: 2, d: "M3 12 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0 M12 11.2 V17" }, { role: "base", d: "M10.6 7.4 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 Z" }] },
    retry: { kind: "ui", source: "jadebrawl", names: { zh: "再戰", en: "Retry", ja: "再戦", ko: "재도전" }, core: "circular arrow",
      layers: [{ role: "base", stroke: 2.2, d: "M19.6 8.4 A8.4 8.4 0 1 0 20.4 12.6" }, { role: "base", d: "M21.8 2.8 V10 H14.6 Z" }] },
    fog: { kind: "ui", source: "jadebrawl", names: { zh: "夜霧", en: "Night fog", ja: "夜霧", ko: "밤안개" }, core: "cloud over two mist lines",
      layers: [{ role: "base", d: "M6.6 13.4 a3.8 3.8 0 0 1 0 -7.6 a5.4 5.4 0 0 1 10.2 -0.6 a4.2 4.2 0 0 1 0.8 8.2 Z" }, { role: "base", stroke: 2, d: "M4 17 H17 M8 21 H20" }] },
    pause: { kind: "ui", source: "nightwatcher", names: { zh: "暫停", en: "Pause", ja: "一時停止", ko: "일시정지" }, core: "two upright bars",
      layers: [{ role: "base", d: "M5.6 4 H10 V20 H5.6 Z M14 4 H18.4 V20 H14 Z" }] },
    language: { kind: "ui", source: "nightwatcher", names: { zh: "語言", en: "Language", ja: "言語", ko: "언어" }, core: "globe with a meridian and two parallels",
      layers: [{ role: "base", stroke: 1.9, d: "M2.8 12 a9.2 9.2 0 1 0 18.4 0 a9.2 9.2 0 1 0 -18.4 0 M12 2.8 C6.6 8 6.6 16 12 21.2 C17.4 16 17.4 8 12 2.8 M4 8.6 H20 M4 15.4 H20" }] },
    redeem: { kind: "ui", source: "nightwatcher", names: { zh: "兌換碼", en: "Redeem code", ja: "交換コード", ko: "교환 코드" }, core: "ticket with notched sides and a perforated stub",
      layers: [{ role: "base", stroke: 2, d: "M2.6 5.6 H21.4 V9.4 a2.6 2.6 0 0 0 0 5.2 V18.4 H2.6 V14.6 a2.6 2.6 0 0 0 0 -5.2 Z M14.8 8.4 V10.4 M14.8 13.6 V15.6" }] },
    check: { kind: "ui", source: "nightwatcher", names: { zh: "確認", en: "Confirm", ja: "確定", ko: "확인" }, core: "tick",
      layers: [{ role: "base", stroke: 2.8, d: "M3.6 12.8 L9.4 18.6 L20.6 5.8" }] },
    close: { kind: "ui", source: "nightwatcher", names: { zh: "關閉", en: "Close", ja: "閉じる", ko: "닫기" }, core: "diagonal cross",
      layers: [{ role: "base", stroke: 2.6, d: "M5 5 L19 19 M19 5 L5 19" }] },
    data: { kind: "ui", source: "nightwatcher", names: { zh: "遊玩數據", en: "Play data", ja: "プレイデータ", ko: "플레이 데이터" }, core: "three rising bars on a baseline",
      layers: [{ role: "base", d: "M4 12.6 H7.8 V19 H4 Z M10.1 8.4 H13.9 V19 H10.1 Z M16.2 3.6 H20 V19 H16.2 Z" }, { role: "base", stroke: 1.8, d: "M2.4 21.4 H21.6" }] },
    sun: { kind: "ui", source: "sunchaser", names: { zh: "太陽", en: "Sun", ja: "太陽", ko: "태양" }, core: "disc with eight short separate rays",
      layers: [{ role: "base", d: "M12 7.2 a4.8 4.8 0 1 0 0.01 0 Z" }, { role: "base", stroke: 2.2, d: "M12 1.8 V3.8 M12 20.2 V22.2 M1.8 12 H3.8 M20.2 12 H22.2 M4.8 4.8 L6.2 6.2 M17.8 17.8 L19.2 19.2 M19.2 4.8 L17.8 6.2 M6.2 17.8 L4.8 19.2" }] },
    // not a lightning bolt: that silhouette is the thunder element (Dawn-Glyph-Dictionary, one shape one meaning)
    stamina: { kind: "ui", source: "sunchaser", names: { zh: "體力", en: "Stamina", ja: "体力", ko: "체력" }, core: "upright energy cell with two charge bars",
      layers: [{ role: "base", d: "M9 1.8 H15 V4 H9 Z M5.6 4.6 H18.4 V22.2 H5.6 Z M7.8 6.8 V20 H16.2 V6.8 Z M9.2 14.6 H14.8 V18.6 H9.2 Z M9.2 9.8 H14.8 V13.2 H9.2 Z" }] },
    "stamina-up": { kind: "ui", source: "sunchaser", names: { zh: "體力回復", en: "Stamina refill", ja: "体力回復", ko: "체력 회복" }, core: "upright energy cell with a plus",
      layers: [{ role: "base", d: "M9 1.8 H15 V4 H9 Z M5.6 4.6 H18.4 V22.2 H5.6 Z M7.8 6.8 V20 H16.2 V6.8 Z" }, { role: "base", stroke: 2.2, d: "M12 10.4 V16.4 M9.6 13.4 H14.4" }] },
    flood: { kind: "ui", source: "sunchaser", names: { zh: "洪水", en: "Flood", ja: "洪水", ko: "홍수" }, core: "roof sinking under two wave lines",
      layers: [{ role: "base", d: "M12 2 L3.4 9.6 H6 V13.6 H18 V9.6 H20.6 Z" }, { role: "base", stroke: 2.2, d: "M2 17.2 C4 15.2 6 15.2 8 17.2 C10 19.2 12 19.2 14 17.2 C16 15.2 18 15.2 22 17.6 M2 21.6 C4 19.8 6 19.8 8 21.6 C10 23 12 23 14 21.6 C16 19.8 18 19.8 22 21.8" }] },
    boot: { kind: "ui", source: "sunchaser", names: { zh: "移速", en: "Move speed", ja: "移動速度", ko: "이동 속도" }, core: "ankle boot with a heel",
      layers: [{ role: "base", d: "M6 2.4 H14 V11 L19.6 13.4 C21.4 14.2 22 15.6 22 17.4 H6 Z M6 19 H22 V21.6 H13.4 L12.4 20.6 L11.4 21.6 H6 Z" }] },
    skin: { kind: "ui", source: "sunchaser", names: { zh: "外觀", en: "Skin", ja: "外見", ko: "외형" }, core: "short robe with wide sleeves",
      layers: [{ role: "base", d: "M8 2.6 L12 7.2 L16 2.6 L22.4 6.6 L19.8 12 L17.4 10.8 V21.4 H6.6 V10.8 L4.2 12 L1.6 6.6 Z" }] },
    distance: { kind: "ui", source: "sunchaser", names: { zh: "距離", en: "Distance", ja: "距離", ko: "거리" }, core: "double-headed arrow between two posts",
      layers: [{ role: "base", stroke: 2.2, d: "M2.6 5 V19 M21.4 5 V19 M6.4 12 H17.6 M9.4 8.6 L6 12 L9.4 15.4 M14.6 8.6 L18 12 L14.6 15.4" }] },
    trophy: { kind: "ui", source: "sunchaser", names: { zh: "最佳紀錄", en: "Best record", ja: "自己ベスト", ko: "최고 기록" }, core: "two-handled cup on a foot",
      layers: [{ role: "base", d: "M6.6 2.6 H17.4 V9 a5.4 5.4 0 0 1 -10.8 0 Z M10.8 13.6 H13.2 V18 H10.8 Z M7 18 H17 V21.4 H7 Z" }, { role: "base", stroke: 1.9, d: "M6.6 4.8 H2.8 C2.8 8.6 4.2 10.4 7.2 10.8 M17.4 4.8 H21.2 C21.2 8.6 19.8 10.4 16.8 10.8" }] },
    settings: { kind: "ui", source: "sunchaser", names: { zh: "設定", en: "Settings", ja: "設定", ko: "설정" }, core: "gear with eight teeth and an open hub",
      layers: [{ role: "base", d: "M10.08 4.85 L10.19 1.76 L13.81 1.76 L13.92 4.85 L15.70 5.59 L17.97 3.48 L20.52 6.03 L18.41 8.30 L19.15 10.08 L22.24 10.19 L22.24 13.81 L19.15 13.92 L18.41 15.70 L20.52 17.97 L17.97 20.52 L15.70 18.41 L13.92 19.15 L13.81 22.24 L10.19 22.24 L10.08 19.15 L8.30 18.41 L6.03 20.52 L3.48 17.97 L5.59 15.70 L4.85 13.92 L1.76 13.81 L1.76 10.19 L4.85 10.08 L5.59 8.30 L3.48 6.03 L6.03 3.48 L8.30 5.59 Z M12 8.6 a3.4 3.4 0 1 0 0.01 0 Z" }] },
    "sound-on": { kind: "ui", source: "sunchaser", names: { zh: "聲音開", en: "Sound on", ja: "サウンドオン", ko: "소리 켬" }, core: "speaker with two sound waves",
      layers: [{ role: "base", d: "M2.4 8.8 H6.6 L12 4 V20 L6.6 15.2 H2.4 Z" }, { role: "base", stroke: 2, d: "M15.2 8.8 a4.6 4.6 0 0 1 0 6.4 M18 5.8 a8.8 8.8 0 0 1 0 12.4" }] },
    "sound-off": { kind: "ui", source: "sunchaser", names: { zh: "聲音關", en: "Sound off", ja: "サウンドオフ", ko: "소리 끔" }, core: "speaker with a cross",
      layers: [{ role: "base", d: "M2.4 8.8 H6.6 L12 4 V20 L6.6 15.2 H2.4 Z" }, { role: "base", stroke: 2.2, d: "M15.4 9 L21.4 15 M21.4 9 L15.4 15" }] },
    home: { kind: "ui", source: "sunchaser", names: { zh: "返主頁", en: "Home", ja: "ホーム", ko: "홈" }, core: "house with a door",
      layers: [{ role: "base", d: "M12 2.4 L1.8 11.4 H4.8 V21.4 H10 V14.6 H14 V21.4 H19.2 V11.4 H22.2 Z" }] },
    gift: { kind: "ui", source: "sunchaser", names: { zh: "禮包", en: "Gift pack", ja: "ギフトパック", ko: "선물 팩" }, core: "ribboned box with a bow",
      layers: [{ role: "base", d: "M2.6 7.8 H11 V12 H2.6 Z M13 7.8 H21.4 V12 H13 Z M4 13.6 H11 V21.6 H4 Z M13 13.6 H20 V21.6 H13 Z" }, { role: "base", stroke: 2, d: "M12 7 C8 7 5.6 5 7 3.2 C8.6 1.4 11.4 3.6 12 7 C12.6 3.6 15.4 1.4 17 3.2 C18.4 5 16 7 12 7" }] },

    /* element signs (dictionary §二 + 2026-12-24 PAD batch: ingot, leaf, drop, flame, mountain) — a corner badge in any Dawn game */
    "elem-metal": { kind: "ui", element: "metal", source: "beastbrawl", names: { zh: "金", en: "Metal element", ja: "金", ko: "금" }, core: "gold ingot (yuanbao)",
      layers: [{ role: "base", d: "M1.4 8.8 C4 10.4 6 11 7.8 11 C7.8 7.6 9.6 5.4 12 5.4 C14.4 5.4 16.2 7.6 16.2 11 C18 11 20 10.4 22.6 8.8 C22.2 14.6 19.8 18.8 17.6 19.4 H6.4 C4.2 18.8 1.8 14.6 1.4 8.8 Z" }, { role: "ink", stroke: 1.4, d: "M6.6 13 Q12 15.4 17.4 13" }] },
    "elem-wood": { kind: "ui", element: "wood", source: "beastbrawl", names: { zh: "木", en: "Wood element", ja: "木", ko: "목" }, core: "single leaf with its midrib",
      layers: [{ role: "base", d: "M21 3 C10 2.6 3.4 7.8 3.6 15.2 C3.6 17 4 18.6 4.8 20 C13.8 21.6 21.4 15.4 21 3 Z" }, { role: "ink", stroke: 1.5, d: "M3 21.6 C7 15.4 11 11.4 16 8.2" }] },
    "elem-water": { kind: "ui", element: "water", source: "beastbrawl", names: { zh: "水", en: "Water element", ja: "水", ko: "수" }, core: "water drop",
      layers: [{ role: "base", d: "M12 1.6 C15.4 7 19.4 10.8 19.4 15 A7.4 7.4 0 0 1 4.6 15 C4.6 10.8 8.6 7 12 1.6 Z" }, { role: "ink", stroke: 1.5, d: "M8 15.2 A4 4 0 0 0 11.4 19" }] },
    "elem-fire": { kind: "ui", element: "fire", source: "beastbrawl", names: { zh: "火", en: "Fire element", ja: "火", ko: "화" }, core: "three-tongued flame with a hollow heart",
      layers: [{ role: "base", d: "M12 22.4 C6.8 22.4 3.4 19 3.4 14.6 C3.4 11.2 5.4 9.4 6.4 6.4 C7.8 7.4 8.6 8.8 8.8 10.2 C10.8 8.2 11.6 5.2 10.6 1.4 C15 3.4 17.6 6.8 17.4 10.4 C18.2 9.6 18.6 8.8 18.8 7.6 C20.2 9.8 20.8 12.2 20.6 14.6 C20.4 19 17.2 22.4 12 22.4 Z" }, { role: "ink", d: "M12 20.4 C9.8 20.4 8.4 18.8 8.4 16.8 C8.4 14.8 10.6 13.6 11.6 11.4 C13.8 13 15.6 14.8 15.6 16.8 C15.6 18.8 14.2 20.4 12 20.4 Z" }] },
    "elem-earth": { kind: "ui", element: "earth", source: "beastbrawl", names: { zh: "土", en: "Earth element", ja: "土", ko: "토" }, core: "single peak with a jagged snow line",
      layers: [{ role: "base", d: "M12 2.8 L23 20.8 H1 Z" }, { role: "ink", stroke: 1.6, d: "M7.4 11.4 L10 13.8 L12 11.4 L14 13.8 L16.6 11.4" }] },
    /* fusion element signs (first consumer Night Hunt, ELEM_ICON): one stroke silhouette each, readable at 11px */
    "elem-blaze": { kind: "ui", source: "nighthunt", names: { zh: "燎", en: "Blaze element", ja: "燎", ko: "요" }, core: "torch: a two-tongued flame on a wooden cup (wood + fire)",
      layers: [{ role: "base", stroke: 2, d: "M12.5 2c.3 3 5 4.5 5 8.5a5.5 5.5 0 0 1-11 0c0-2 .8-3.5 2-5 .5 1.5 1 2.2 2 2.5 0-2.5.5-4.5 2-6z M8.5 16l2 5.5h3l2-5.5" }] },
    "elem-molten": { kind: "ui", source: "nighthunt", names: { zh: "熔", en: "Molten element", ja: "熔", ko: "용" }, core: "metal slab melting into three drips (fire + earth)",
      layers: [{ role: "base", stroke: 2, d: "M3.5 4h17v6.5a2 2 0 0 1-4 0 2 2 0 0 0-4 0V18a2 2 0 0 1-4 0v-5a2.5 2.5 0 0 0-5 0z" }] },
    "elem-magnet": { kind: "ui", source: "nighthunt", names: { zh: "磁", en: "Magnet element", ja: "磁", ko: "자" }, core: "horseshoe magnet with banded poles (earth + metal)",
      layers: [{ role: "base", stroke: 2, d: "M4.5 3.5V12a7.5 7.5 0 0 0 15 0V3.5H15V12a3 3 0 0 1-6 0V3.5z M4.5 8H9M15 8h4.5" }] },
    "elem-thunder": { kind: "ui", source: "nighthunt", names: { zh: "雷", en: "Thunder element", ja: "雷", ko: "뇌" }, core: "lightning bolt (metal + water)",
      layers: [{ role: "base", stroke: 2, d: "M13.5 2.5L5 13.5h6L9.5 21.5 19 10h-6.5z" }] },
    "elem-miasma": { kind: "ui", source: "nighthunt", names: { zh: "霧瘴", en: "Miasma element", ja: "霧瘴", ko: "장기" }, core: "three vapour curls rising off a marsh line (water + wood)",
      layers: [{ role: "base", stroke: 2, d: "M6 16.5c-2.5-3 2.5-4.5 0-7.5S7.5 5 6 3M12 16.5c-2.5-3 2.5-4.5 0-7.5s1.5-4 0-6M18 16.5c-2.5-3 2.5-4.5 0-7.5s1.5-4 0-6 M3 20.5h18" }] },
    /* Night Hunt menu + battle signs (design lint T23): the four it used with no registered id */
    "camp": { kind: "ui", source: "nighthunt", names: { zh: "營地", en: "Camp", ja: "野営地", ko: "야영지" }, core: "ridge tent with an open door flap",
      layers: [{ role: "base", stroke: 2, d: "M12 3.5L22 20H2z M12 11l4.5 9h-9z" }] },
    "warn": { kind: "ui", source: "nighthunt", names: { zh: "預警", en: "Danger ahead", ja: "警告", ko: "경고" }, core: "triangle with an exclamation mark",
      layers: [{ role: "base", stroke: 2, d: "M12 3.5L21.5 20h-19z M12 9.5v5 M12 17.2v0.1" }] },
    "poise-break": { kind: "ui", source: "nighthunt", names: { zh: "破勢", en: "Poise broken", ja: "体勢崩し", ko: "자세 붕괴" }, core: "hollow burst star with uneven points",
      layers: [{ role: "base", stroke: 2, d: "M12 2.5l2 5 5-2-2 5 4.5 1.5-4.5 2 2 5-5-2-2 4.5-2-4.5-5 2 2-5-4.5-2L7 10.5l-2-5 5 2z" }] },
    "expand": { kind: "ui", source: "nighthunt", names: { zh: "展開", en: "Show more", ja: "展開", ko: "펼치기" }, core: "single chevron pointing down",
      layers: [{ role: "base", stroke: 2, d: "M5 9l7 7 7-7" }] },
    /* beastbrawl board signs (conv-1771) */
    "tribe-yokai": { kind: "ui", source: "beastbrawl", names: { zh: "妖族", en: "Yokai", ja: "妖族", ko: "요족" }, core: "ghost flame with two eyes and a curling tail",
      layers: [{ role: "base", d: "M10.8 22.4 A7.4 7.4 0 0 1 3.4 15 C3.4 10.2 8 9.4 10.6 7 C12.4 5.4 12.4 3.4 11 1.4 C17 2.4 20 6.4 19 11 C18.4 13.6 18.2 14 18.2 15 A7.4 7.4 0 0 1 10.8 22.4 Z" }, { role: "ink", d: "M6.8 15 a1.5 1.9 0 1 0 3 0 a1.5 1.9 0 1 0 -3 0 Z M12 15 a1.5 1.9 0 1 0 3 0 a1.5 1.9 0 1 0 -3 0 Z" }] },
    victory: { kind: "ui", source: "beastbrawl", names: { zh: "勝", en: "Wins", ja: "勝利", ko: "승리" }, core: "laurel wreath around a star",
      layers: [{ role: "base", stroke: 1.5, d: "M10.4 21.4 C3 19.6 1.6 11 5.6 3.6 M13.6 21.4 C21 19.6 22.4 11 18.4 3.6" }, { role: "base", d: "M6.8 19.6 Q4 18.6 2.6 21.2 Q5.4 22.2 6.8 19.6 Z M4.4 16 Q2.7 14 0.4 15.4 Q2.1 17.4 4.4 16 Z M3.7 11.8 Q3.2 9.2 0.5 9.2 Q1 11.8 3.7 11.8 Z M4.4 7.6 Q5.2 4.8 2.6 3.6 Q1.8 6.4 4.4 7.6 Z M17.2 19.6 Q18.6 22.2 21.4 21.2 Q20 18.6 17.2 19.6 Z M19.6 16 Q21.9 17.4 23.6 15.4 Q21.3 14 19.6 16 Z M20.3 11.8 Q23 11.8 23.5 9.2 Q20.8 9.2 20.3 11.8 Z M19.6 7.6 Q22.2 6.4 21.4 3.6 Q18.8 4.8 19.6 7.6 Z M12 7 L13.6 10.4 L17.2 10.8 L14.6 13.4 L15.2 17 L12 15.2 L8.8 17 L9.4 13.4 L6.8 10.8 L10.4 10.4 Z" }] },
    crit: { kind: "ui", source: "beastbrawl", names: { zh: "暴擊", en: "Critical hit", ja: "会心", ko: "치명타" }, core: "jagged impact star with an exclamation cut into it",
      layers: [{ role: "base", d: "M12 1 L14.6 6.8 L21 4 L18.2 10.2 L23.4 13.4 L17.2 14.8 L18 21.4 L12.6 17.6 L7.8 22.8 L7.2 16.2 L0.8 15.2 L5.6 11.2 L2.4 5.4 L8.8 7 Z" }, { role: "ink", d: "M10.9 7.4 H13.3 L12.8 12.8 H11.4 Z M11.1 14 H13.1 V16 H11.1 Z" }] },
    coin: { kind: "ui", source: "pactbound", names: { zh: "契金", en: "Pact gold", ja: "契金", ko: "계금" }, core: "round coin with a square hole and a raised rim",
      layers: [{ role: "base", d: "M2.6 12 a9.4 9.4 0 1 0 18.8 0 a9.4 9.4 0 1 0 -18.8 0 Z M8.6 8.6 V15.4 H15.4 V8.6 Z" }, { role: "ink", stroke: 1.1, d: "M4.9 12 a7.1 7.1 0 1 0 14.2 0 a7.1 7.1 0 1 0 -14.2 0" }] },
    shop: { kind: "ui", source: "pactbound", names: { zh: "商店", en: "Shop", ja: "ショップ", ko: "상점" }, core: "market stall under a scalloped awning",
      layers: [{ role: "base", d: "M4.4 2.8 H19.6 L22.4 9 a2.6 2.6 0 0 1 -5.2 0 a2.6 2.6 0 0 1 -5.2 0 a2.6 2.6 0 0 1 -5.2 0 a2.6 2.6 0 0 1 -5.2 0 Z M3.6 13.2 H5.8 V19.2 H18.2 V13.2 H20.4 V21.4 H3.6 Z" }] },
    deck: { kind: "ui", source: "pactbound", names: { zh: "牌組", en: "Deck", ja: "デッキ", ko: "덱" }, core: "two stacked cards, a round seal on the front one",
      layers: [{ role: "base", stroke: 2, d: "M8.4 4.4 L10 2.6 H19.4 V16.2 L17.6 17.8" }, { role: "base", d: "M4.4 6.8 H15.2 V21.6 H4.4 Z M7.2 14.2 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 Z" }] },
    pack: { kind: "ui", source: "pactbound", names: { zh: "卡包", en: "Card pack", ja: "カードパック", ko: "카드 팩" }, core: "sealed pouch with crimped ends and a star",
      layers: [{ role: "base", d: "M4.6 2.4 L6.45 4 L8.3 2.4 L10.15 4 L12 2.4 L13.85 4 L15.7 2.4 L17.55 4 L19.4 2.4 V21.6 L17.55 20 L15.7 21.6 L13.85 20 L12 21.6 L10.15 20 L8.3 21.6 L6.45 20 L4.6 21.6 Z M12 7.4 L10.7 10.5 L7.4 10.8 L9.9 13 L9.1 16.2 L12 14.5 L14.9 16.2 L14.1 13 L16.6 10.8 L13.3 10.5 Z" }] },
    album: { kind: "ui", source: "pactbound", names: { zh: "圖鑑", en: "Collection", ja: "図鑑", ko: "도감" }, core: "open book",
      layers: [{ role: "base", d: "M11 5.8 C8.6 4 5.4 3.6 2.2 4.2 V18.6 C5.4 18 8.6 18.4 11 20.2 Z M13 5.8 C15.4 4 18.6 3.6 21.8 4.2 V18.6 C18.6 18 15.4 18.4 13 20.2 Z" }] },
    heart: { kind: "ui", source: "pactbound", names: { zh: "生命", en: "Life", ja: "体力値", ko: "생명" }, core: "heart outline with a bright lobe (the amount; hp-ok is the state)",
      layers: [{ role: "base", stroke: 2.4, d: "M12 20.4 C5 15.6 2.6 12.2 2.6 8.8 a4.8 4.8 0 0 1 9.4 -1.4 a4.8 4.8 0 0 1 9.4 1.4 C21.4 12.2 19 15.6 12 20.4 Z" }] },

    /* settlement signs (conv-1771, first consumer Fire and Hope): resources, tools, buildings, ages */
    "res-wood": { kind: "ui", source: "fireandhope", names: { zh: "木材", en: "Timber", ja: "木材", ko: "목재" }, core: "three stacked log ends with a growth ring",
      layers: [{ role: "base", d: "M7 6.8 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z M1.4 16.4 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z M12.6 16.4 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z" }, { role: "ink", stroke: 1.2, d: "M9.8 6.8 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 Z M4.2 16.4 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 Z M15.4 16.4 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 Z" }] },
    "res-grain": { kind: "ui", source: "fireandhope", names: { zh: "穀物", en: "Grain", ja: "穀物", ko: "곡식" }, core: "ear of grain, five kernels on a stem",
      layers: [{ role: "base", stroke: 2, d: "M12 22.4 V10" }, { role: "base", d: "M12 1.2 C14.4 3.6 14.4 6.4 12 8.8 C9.6 6.4 9.6 3.6 12 1.2 Z M13 13.4 C13 9.8 15.4 7.4 19.6 7.2 C19.8 11 17.4 13.4 13 13.4 Z M11 13.4 C11 9.8 8.6 7.4 4.4 7.2 C4.2 11 6.6 13.4 11 13.4 Z M13 20 C13 16.4 15.4 14 19.6 13.8 C19.8 17.6 17.4 20 13 20 Z M11 20 C11 16.4 8.6 14 4.4 13.8 C4.2 17.6 6.6 20 11 20 Z" }] },
    "res-stone": { kind: "ui", source: "fireandhope", names: { zh: "石材", en: "Stone", ja: "石材", ko: "석재" }, core: "three rough stone blocks, one on two",
      layers: [{ role: "base", d: "M7.2 4 L16.2 3.2 L18.4 11 H5.6 Z M2.4 12.8 H11.1 V21 H1 Z M12.9 12.8 H21.4 L23 21 H12.9 Z" }] },
    recruit: { kind: "ui", source: "fireandhope", names: { zh: "招人", en: "Recruit", ja: "迎える", ko: "모집" }, core: "head and shoulders with a plus",
      layers: [{ role: "base", d: "M5 7.4 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z M1 21.4 C1 16 4.4 13.2 9 13.2 C13.6 13.2 17 16 17 21.4 Z" }, { role: "base", stroke: 2.4, d: "M19 4.4 V12 M15.2 8.2 H22.8" }] },
    assign: { kind: "ui", source: "fireandhope", names: { zh: "分工", en: "Assign", ja: "配置", ko: "배치" }, core: "one head above three posts",
      layers: [{ role: "base", d: "M8.4 5 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0 Z M1.4 16 H7 V21.8 H1.4 Z M9.2 16 H14.8 V21.8 H9.2 Z M17 16 H22.6 V21.8 H17 Z" }, { role: "base", stroke: 1.8, d: "M12 8.6 V15.4 M4.2 15.4 V12.2 H19.8 V15.4" }] },
    build: { kind: "ui", source: "fireandhope", names: { zh: "起樓", en: "Build", ja: "建てる", ko: "건설" }, core: "small house with a plus beside the roof",
      layers: [{ role: "base", d: "M9.4 5.6 L1 13 H3.6 V21.8 H7.8 V16.4 H11 V21.8 H15.2 V13 H17.8 Z" }, { role: "base", stroke: 2.4, d: "M19 2.4 V10 M15.2 6.2 H22.8" }] },
    hut: { kind: "ui", source: "fireandhope", names: { zh: "草棚", en: "Hut", ja: "小屋", ko: "오두막" }, core: "round thatched hut with an arched door",
      layers: [{ role: "base", d: "M12 2.4 C7 2.6 3 7.4 1.2 13 H22.8 C21 7.4 17 2.6 12 2.4 Z M3.6 14.6 H20.4 V21.8 H14.8 V18.6 a2.8 2.8 0 0 0 -5.6 0 V21.8 H3.6 Z" }] },
    lumberyard: { kind: "ui", source: "fireandhope", names: { zh: "伐木棚", en: "Lumber yard", ja: "伐木場", ko: "벌목장" }, core: "hand saw",
      layers: [{ role: "base", d: "M1 7.4 H15.4 V13 L13.6 16.2 L11.8 13 L10 16.2 L8.2 13 L6.4 16.2 L4.6 13 L2.8 16.2 L1 13 Z M16.6 5.4 H23 V18 H16.6 Z M18.8 8.6 V14.8 H20.8 V8.6 Z" }] },
    field: { kind: "ui", source: "fireandhope", names: { zh: "田圃", en: "Field", ja: "畑", ko: "밭" }, core: "sprout over two furrows",
      layers: [{ role: "base", stroke: 2.2, d: "M12 16 V9.6 M4.4 17.6 H19.6 M1.8 21.8 H22.2" }, { role: "base", d: "M11.4 11.6 C11.4 6.4 8 3.6 2.8 3.4 C2.8 8.8 6 11.6 11.4 11.6 Z M12.6 9.6 C12.6 5 15.6 2.2 20.8 2 C20.8 7 17.8 9.6 12.6 9.6 Z" }] },
    quarry: { kind: "ui", source: "fireandhope", names: { zh: "採石場", en: "Quarry", ja: "採石場", ko: "채석장" }, core: "stepped rock face with a cut block",
      layers: [{ role: "base", d: "M1.4 21.8 V17.6 H8 V12.4 H14 V3.4 H22.6 V21.8 Z M1.4 9.4 H7 V15 H1.4 Z" }, { role: "ink", stroke: 1.2, d: "M14 12.4 H22.6 M8 17.6 H22.6 M17.6 12.4 V17.6" }] },
    storehouse: { kind: "ui", source: "fireandhope", names: { zh: "倉庫", en: "Storehouse", ja: "倉庫", ko: "창고" }, core: "gabled store with two shelves of crates",
      layers: [{ role: "base", d: "M12 1.8 L1.2 8 V21.8 H4.8 V11.4 H19.2 V21.8 H22.8 V8 Z M6.8 13.2 H17.2 V16.6 H6.8 Z M6.8 18.4 H11.2 V21.8 H6.8 Z M12.8 18.4 H17.2 V21.8 H12.8 Z" }] },
    jadeworks: { kind: "ui", source: "fireandhope", names: { zh: "玉工坊", en: "Jade workshop", ja: "玉工房", ko: "옥공방" }, core: "jade ring on a workbench",
      layers: [{ role: "base", d: "M6.2 7.4 a5.8 5.8 0 1 0 11.6 0 a5.8 5.8 0 1 0 -11.6 0 Z M9.8 7.4 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 Z M2 14.4 H22 V17.2 H19.4 V22 H16.4 V17.2 H7.6 V22 H4.6 V17.2 H2 Z" }] },
    pickaxe: { kind: "ui", source: "fireandhope", names: { zh: "採石", en: "Pickaxe", ja: "採石", ko: "채석" }, core: "pickaxe, curved head with two points",
      layers: [{ role: "base", stroke: 2.4, d: "M4 21.6 L14.8 7.4" }, { role: "base", d: "M5 2.6 C13 0.8 22.4 7.6 22.6 17 C20 11.8 12.4 5.4 5 5.2 Z" }] },
    hoe: { kind: "ui", source: "fireandhope", names: { zh: "耕作", en: "Hoe", ja: "耕作", ko: "경작" }, core: "hoe, square blade on a long handle",
      layers: [{ role: "base", stroke: 2.2, d: "M3.6 21.6 L15 5" }, { role: "base", d: "M13.2 1.8 L22.4 7.8 L17.4 15.2 L13.8 12.8 L16.6 8.4 L11.6 5 Z" }] },
    seek: { kind: "ui", source: "fireandhope", names: { zh: "尋玉", en: "Seek", ja: "玉探し", ko: "탐사" }, core: "magnifying glass",
      layers: [{ role: "base", stroke: 2.6, d: "M3 9.8 a6.8 6.8 0 1 0 13.6 0 a6.8 6.8 0 1 0 -13.6 0" }, { role: "base", stroke: 3.2, d: "M15.4 15.4 L21.2 21.2" }] },
    generation: { kind: "ui", source: "fireandhope", names: { zh: "世代", en: "Generation", ja: "世代", ko: "세대" }, core: "lit candle on a dish",
      layers: [{ role: "base", d: "M12 0.8 C14.8 4 15.6 6 14.6 7.8 C13.6 9.4 10.4 9.4 9.4 7.8 C8.4 6 9.8 4 12 0.8 Z M8.4 10.8 H15.6 V18.4 H8.4 Z M3.6 19.6 H20.4 L18.6 22.6 H5.4 Z" }] },
    kindling: { kind: "ui", source: "fireandhope", names: { zh: "薪火", en: "Kindling", ja: "薪火", ko: "불씨" }, core: "bundle of twigs with a tie",
      layers: [{ role: "base", stroke: 2.6, d: "M5.4 3 L9.6 21 M12 2 V21.6 M18.6 3 L14.4 21" }, { role: "base", d: "M5 10.2 H19 V14.2 H5 Z" }] },
    time: { kind: "ui", source: "fireandhope", names: { zh: "時", en: "Time", ja: "時", ko: "시간" }, core: "solid hourglass, sand in the lower bulb",
      layers: [{ role: "base", d: "M4.6 1.6 H19.4 V4.2 H4.6 Z M4.6 19.8 H19.4 V22.4 H4.6 Z M6.4 5.4 H17.6 C17.6 9 14.4 10.4 13.6 12 C14.4 13.6 17.6 15 17.6 18.6 H6.4 C6.4 15 9.6 13.6 10.4 12 C9.6 10.4 6.4 9 6.4 5.4 Z M8.8 7 C9.4 8.6 11 9.4 12 10.8 C13 9.4 14.6 8.6 15.2 7 Z" }] },
    capacity: { kind: "ui", source: "fireandhope", names: { zh: "上限", en: "Storage cap", ja: "上限", ko: "상한" }, core: "arrow lifting a ceiling line off a floor",
      layers: [{ role: "base", d: "M2.4 1.6 H21.6 V4.4 H2.4 Z M12 5.8 L18 12.4 H13.8 V18 H10.2 V12.4 H6 Z M2.4 19.6 H21.6 V22.4 H2.4 Z" }] },
    skip: { kind: "ui", source: "fireandhope", names: { zh: "跳過", en: "Skip", ja: "スキップ", ko: "건너뛰기" }, core: "two right triangles against a bar",
      layers: [{ role: "base", d: "M1.8 4.2 L10.4 12 L1.8 19.8 Z M10.4 4.2 L19 12 L10.4 19.8 Z M19.6 4.2 H22.4 V19.8 H19.6 Z" }] },
    "age-knot": { kind: "ui", source: "fireandhope", names: { zh: "結繩紀", en: "Cord-Knot Age", ja: "結縄の時代", ko: "매듭 시대" }, core: "three knotted cords hanging from one rope",
      layers: [{ role: "base", stroke: 2.4, d: "M1.8 3.6 H22.2" }, { role: "base", stroke: 1.8, d: "M5.6 4 V18.6 M12 4 V22 M18.4 4 V16" }, { role: "base", d: "M2.9 10.4 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z M2.9 17.4 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z M9.3 13.6 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z M15.7 8.6 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z M15.7 15.6 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z" }] },
    "age-clay": { kind: "ui", source: "fireandhope", names: { zh: "陶土紀", en: "Clay Age", ja: "陶土の時代", ko: "토기 시대" }, core: "round pot with a zigzag band",
      layers: [{ role: "base", d: "M7.6 2 H16.4 V4.8 H15.2 C15.2 7 20.6 8.6 20.6 14 C20.6 19 17.4 22 14.8 22 H9.2 C6.6 22 3.4 19 3.4 14 C3.4 8.6 8.8 7 8.8 4.8 H7.6 Z" }, { role: "ink", stroke: 1.5, d: "M4.6 14.6 L7.4 11.8 L10.2 14.6 L12 12.8 L13.8 14.6 L16.6 11.8 L19.4 14.6" }] },
    "age-bronze": { kind: "ui", source: "fireandhope", names: { zh: "青銅紀", en: "Bronze Age", ja: "青銅の時代", ko: "청동 시대" }, core: "three-legged ding cauldron with two ears",
      layers: [{ role: "base", d: "M4.6 1.8 H8.2 V6.4 H4.6 Z M15.8 1.8 H19.4 V6.4 H15.8 Z M1.8 6.4 H22.2 V9 H21 C21 14 17.8 16.4 12 16.4 C6.2 16.4 3 14 3 9 H1.8 Z M5 15.4 L8.4 16.8 L7.6 22.4 H5 Z M19 15.4 L15.6 16.8 L16.4 22.4 H19 Z M10.7 17.2 H13.3 V22.4 H10.7 Z" }] },
    "age-jade": { kind: "ui", source: "fireandhope", names: { zh: "玉琢紀", en: "Jade-Cut Age", ja: "玉琢の時代", ko: "옥 시대" }, core: "cong tube: square body, round collars",
      layers: [{ role: "base", d: "M7 1.6 H17 V4.8 H7 Z M4 5.4 H20 V18.6 H4 Z M7 19.2 H17 V22.4 H7 Z" }, { role: "ink", stroke: 1.3, d: "M4 9.8 H20 M4 14.2 H20 M12 5.4 V18.6" }] },

    /* detective signs (conv-1771, first consumer Night Detective): the verbs of a case and the traces it leaves */
    ask: { kind: "ui", source: "nightdetective", names: { zh: "查問", en: "Question", ja: "聞き込み", ko: "심문" }, core: "speech bubble with a question mark",
      layers: [{ role: "base", d: "M4.6 2.2 H19.4 C21.4 2.2 22.8 3.6 22.8 5.6 V13.6 C22.8 15.6 21.4 17 19.4 17 H11.6 L6 22.4 V17 H4.6 C2.6 17 1.2 15.6 1.2 13.6 V5.6 C1.2 3.6 2.6 2.2 4.6 2.2 Z" }, { role: "ink", stroke: 2, d: "M9.2 7.4 C9.4 5.6 10.6 4.8 12.1 4.8 C13.8 4.8 15 5.8 15 7.3 C15 9.2 12.1 9.3 12.1 11.4" }, { role: "ink", d: "M10.9 14 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0 Z" }] },
    pin: { kind: "ui", source: "nightdetective", names: { zh: "釘", en: "Pin", ja: "留める", ko: "고정" }, core: "push pin, head up-right, point down-left",
      layers: [{ role: "base", d: "M14 1.6 L22.4 10 L20.4 11.4 L18.8 10.8 L14.8 14.8 L15 18.6 L13.2 20.4 L3.6 10.8 L5.4 9 L9.2 9.2 L13.2 5.2 L12.6 3.6 Z" }, { role: "base", stroke: 2.2, d: "M8.4 15.6 L2 22" }] },
    accuse: { kind: "ui", source: "nightdetective", names: { zh: "指認", en: "Accuse", ja: "指認", ko: "지목" }, core: "pointing hand, one finger out to the right",
      layers: [{ role: "base", d: "M1.2 7.6 H5.2 V19.4 H1.2 Z M6.6 8.4 L11 5.2 C12.4 4.4 13.8 6 12.8 7.2 L11.8 8.4 H21 C23.4 8.4 23.4 12 21 12 H15.8 C17.2 12.4 17.2 14.6 15.8 14.9 C16.8 15.6 16.4 17.4 15 17.5 C15.6 18.6 14.8 19.8 13.6 19.8 H9.4 L6.6 18.6 Z" }, { role: "ink", stroke: 1, d: "M12.4 12 H15.6 M12.4 14.9 H15.2 M12.4 17.5 H14.6" }] },
    clue: { kind: "ui", source: "nightdetective", names: { zh: "線索", en: "Clue", ja: "手がかり", ko: "단서" }, core: "fingerprint: nested arches",
      layers: [{ role: "base", stroke: 2.1, d: "M4.2 16.6 C3.4 7.6 6.8 2.4 12 2.4 C17.2 2.4 20.6 7 20.2 13.6 M7.6 19.6 C6.6 11.4 8.2 6.6 12 6.6 C15.8 6.6 17 10.8 16.6 18.4 M11.4 21.6 C10.6 16 10.4 11 12 11 C13.6 11 13.4 15.4 13 19.4" }] },
    ear: { kind: "ui", source: "nightdetective", names: { zh: "所聞", en: "Heard", ja: "聞いた音", ko: "들은 소리" }, core: "ear with one inner fold",
      layers: [{ role: "base", stroke: 2.5, d: "M6 9.4 C6 4.8 8.8 1.8 12.8 1.8 C16.8 1.8 19.4 4.8 19.4 8.8 C19.4 13.4 15.4 14.2 15 18 C14.7 20.8 12.8 22.4 10.6 22.2 C8.4 22 7.2 20.4 7.2 18.4" }, { role: "base", stroke: 1.8, d: "M9.8 9.6 C9.8 7 11 5.6 12.8 5.6 C14.6 5.6 15.6 7 15.6 8.8 C15.6 11.2 12.4 11.6 12 14.6" }] },
    bell: { kind: "ui", source: "nightdetective", names: { zh: "鈴", en: "Bell", ja: "鈴", ko: "방울" }, core: "round jingle bell with a slit",
      layers: [{ role: "base", d: "M4 13.4 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 Z" }, { role: "base", stroke: 2, d: "M9.8 4.6 a2.2 2.2 0 1 1 4.4 0" }, { role: "ink", stroke: 1.5, d: "M4.6 11.8 H19.4 M12 15 V20.4" }, { role: "ink", d: "M10.4 15 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 Z" }] },
    feather: { kind: "ui", source: "nightdetective", names: { zh: "羽", en: "Feather", ja: "羽", ko: "깃털" }, core: "slanted feather with a bare quill",
      layers: [{ role: "base", d: "M21.8 2 C13.6 1.8 6.8 5.8 5.4 12 L4.8 16.4 L7.6 19 L12 18.4 C18.2 17 22 10.4 21.8 2 Z" }, { role: "base", stroke: 2, d: "M6.6 17.2 L2 22" }, { role: "ink", stroke: 1.1, d: "M6.6 17.2 L17.6 6.2 M10.4 13.4 V9.6 M10.4 13.4 H14.6 M13.6 10.2 V7 M13.6 10.2 H17" }] },
    fan: { kind: "ui", source: "nightdetective", names: { zh: "羽扇", en: "Fan", ja: "羽扇", ko: "부채" }, core: "folding fan spread open on its pivot",
      layers: [{ role: "base", d: "M12 21 L1 9.4 C6.8 2.2 17.2 2.2 23 9.4 Z" }, { role: "ink", stroke: 1.1, d: "M12 20 L5.4 7 M12 20 L9.6 4.8 M12 20 L14.4 4.8 M12 20 L18.6 7" }, { role: "base", d: "M10.2 21 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z" }] },
    hand: { kind: "ui", source: "nightdetective", names: { zh: "手印", en: "Handprint", ja: "手形", ko: "손자국" }, core: "open palm print, five fingers apart",
      layers: [{ role: "base", d: "M7.6 13.4 C9.6 11.6 15 11.6 17 13.4 C18.6 17.4 16.4 22 12.2 22 C8.2 22 6.2 17.6 7.6 13.4 Z" }, { role: "base", stroke: 2.7, d: "M8.4 10.2 L7 4.6 M11.2 9.4 V2.6 M14.4 9.4 L15.4 3 M17.4 11 L19.6 6.4 M5.8 15.6 L2.6 12" }] },
    claw: { kind: "ui", source: "nightdetective", names: { zh: "爪痕", en: "Claw marks", ja: "爪痕", ko: "발톱 자국" }, core: "three slanted claw slashes",
      layers: [{ role: "base", d: "M8.6 1.6 C8.4 8 6.4 14.8 1.8 20.4 C3.4 14 5 7.4 8.6 1.6 Z M15.6 1.8 C15.4 9.4 13 16.8 7.6 22.6 C9.4 15.6 11.4 8.2 15.6 1.8 Z M22.4 3.6 C22 10.6 19.8 17 14.8 22 C16.4 15.8 18.4 9.2 22.4 3.6 Z" }] },
    well: { kind: "ui", source: "nightdetective", names: { zh: "井", en: "Well", ja: "井戸", ko: "우물" }, core: "roofed stone well with a hanging bucket",
      layers: [{ role: "base", d: "M12 1.2 L22 7.4 H2 Z M4.4 7.4 H6.6 V14 H4.4 Z M17.4 7.4 H19.6 V14 H17.4 Z M2.6 14.4 H21.4 V22.4 H2.6 Z M9.6 10.2 H14.4 L13.8 13.6 H10.2 Z" }, { role: "base", stroke: 1.2, d: "M12 7 V10.6" }, { role: "ink", stroke: 1, d: "M2.6 18.4 H21.4 M9 14.4 V18.4 M15.4 14.4 V18.4 M6 18.4 V22.4 M12 18.4 V22.4 M18 18.4 V22.4" }] },

    /* camp signs (conv-1771, first consumer Emberhaven): ingredients, dishes, camp actions, day phases */
    berry: { kind: "ui", source: "emberhaven", names: { zh: "莓", en: "Berry", ja: "ベリー", ko: "베리" }, core: "strawberry with a leafy crown and seeds",
      layers: [{ role: "base", d: "M12 22.6 C7 19.8 3.2 14.8 3.2 11 C3.2 8.6 5.2 7.4 8 7.4 H16 C18.8 7.4 20.8 8.6 20.8 11 C20.8 14.8 17 19.8 12 22.6 Z M12 0.8 L13.8 3.4 L18.4 2.6 L16.8 6 H7.2 L5.6 2.6 L10.2 3.4 Z" }, { role: "ink", stroke: 1.7, d: "M8 10.6 V11.8 M12 10.6 V11.8 M16 10.6 V11.8 M10 14.6 V15.8 M14 14.6 V15.8 M12 18.4 V19.4" }] },
    mushroom: { kind: "ui", source: "emberhaven", names: { zh: "菌", en: "Mushroom", ja: "キノコ", ko: "버섯" }, core: "domed cap with three spots on a short stem",
      layers: [{ role: "base", d: "M1.6 12.8 C1.6 6.2 6.2 1.8 12 1.8 C17.8 1.8 22.4 6.2 22.4 12.8 Z M8.8 14.2 H15.2 L16.4 20.2 a1.8 1.8 0 0 1 -1.8 2.2 H9.4 a1.8 1.8 0 0 1 -1.8 -2.2 Z" }, { role: "ink", d: "M10.2 5.6 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z M5 9.8 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 Z M15.8 9.8 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 Z" }] },
    fish: { kind: "ui", source: "emberhaven", names: { zh: "魚", en: "Fish", ja: "魚", ko: "생선" }, core: "one fish facing left with a forked tail",
      layers: [{ role: "base", d: "M1 12 C4.6 5.6 12.4 4.6 17 10.6 L23 5.8 V18.2 L17 13.4 C12.4 19.4 4.6 18.4 1 12 Z" }, { role: "ink", d: "M5.2 10.8 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 Z" }, { role: "ink", stroke: 1.3, d: "M10.6 8.4 C12 10.6 12 13.4 10.6 15.6" }] },
    "res-herb": { kind: "ui", source: "emberhaven", names: { zh: "香草", en: "Herb", ja: "ハーブ", ko: "허브" }, core: "sprig with three broad leaves",
      layers: [{ role: "base", stroke: 2, d: "M12 22.6 V10" }, { role: "base", d: "M12 1 C16 4.4 16 8.4 12 11.4 C8 8.4 8 4.4 12 1 Z M11.2 18.6 C5.4 18.8 1.8 15 1.6 9 C7.6 9 11.4 12.6 11.2 18.6 Z M12.8 18.6 C18.6 18.8 22.2 15 22.4 9 C16.4 9 12.6 12.6 12.8 18.6 Z" }] },
    "dish-tea": { kind: "ui", source: "emberhaven", names: { zh: "莓果香草茶", en: "Berry-herb tea", ja: "ベリーとハーブのお茶", ko: "베리 허브차" }, core: "steaming cup with a handle on a saucer",
      layers: [{ role: "base", d: "M2.6 8.6 H17.4 V13.4 C17.4 17 14.6 19 10 19 C5.4 19 2.6 17 2.6 13.4 Z M1.4 20.2 H18.6 V22.6 H1.4 Z" }, { role: "base", stroke: 1.9, d: "M17.6 10.2 H19 a2.7 2.7 0 0 1 0 5.4 H17 M7 6 C5.6 4.6 8.4 3.2 7 1.6 M12.6 6 C11.2 4.6 14 3.2 12.6 1.6" }] },
    "dish-grillfish": { kind: "ui", source: "emberhaven", names: { zh: "香草烤魚", en: "Herb-grilled fish", ja: "ハーブ焼き魚", ko: "허브 구이 생선" }, core: "fish with grill marks lying on a grate",
      layers: [{ role: "base", d: "M1.6 8.6 C4.8 3 12.2 2.2 16.6 7.4 L22.4 3.2 V14 L16.6 9.8 C12.2 15 4.8 14.2 1.6 8.6 Z" }, { role: "ink", stroke: 1.4, d: "M8 5.6 L6.8 11.4 M11 5.4 L9.8 11.8 M13.8 6.6 L12.8 11" }, { role: "base", stroke: 2.2, d: "M1.6 17 H22.4 M5 17 V22 M9.7 17 V20 M14.3 17 V20 M19 17 V22" }] },
    "dish-soup": { kind: "ui", source: "emberhaven", names: { zh: "菌菇濃湯", en: "Mushroom soup", ja: "キノコのスープ", ko: "버섯 수프" }, core: "deep bowl with a mushroom cap above the rim",
      layers: [{ role: "base", d: "M1.4 11.6 H22.6 C22.6 17 19.2 20 15.8 20.6 V22.6 H8.2 V20.6 C4.8 20 1.4 17 1.4 11.6 Z M6.2 9.8 C6.2 5 8.8 2 12 2 C15.2 2 17.8 5 17.8 9.8 Z" }, { role: "ink", d: "M10.6 5.8 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 Z" }] },
    "dish-berries": { kind: "ui", source: "emberhaven", names: { zh: "鮮莓玉盤", en: "Fresh berry plate", ja: "フレッシュベリーの盛り合わせ", ko: "신선한 베리 한 접시" }, core: "three round berries piled on a plate",
      layers: [{ role: "base", d: "M1 16.8 H23 C22.2 20 19 22 15.4 22 H8.6 C5 22 1.8 20 1 16.8 Z M3.6 11.6 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z M12.4 11.6 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z M8.4 5 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0 Z" }] },
    "dish-feast": { kind: "ui", source: "emberhaven", names: { zh: "營火大盛", en: "Campfire feast", ja: "焚き火の大盛り", ko: "모닥불 한상" }, core: "two-handled pot with a fish tail and a mushroom sticking out",
      layers: [{ role: "base", d: "M3.4 12 H20.6 V18 a4 4 0 0 1 -4 4 H7.4 a4 4 0 0 1 -4 -4 Z M0.8 13.2 H2.4 V16.6 H0.8 Z M21.6 13.2 H23.2 V16.6 H21.6 Z M5.6 10.8 L6.2 7 L2.4 1.6 L7.6 3.4 L12.8 1.6 L9 7 L9.6 10.8 Z M12.6 7 C12.6 4 14.6 2.6 17 2.6 C19.4 2.6 21.4 4 21.4 7 Z M15.4 8 H18.6 V10.8 H15.4 Z" }] },
    cook: { kind: "ui", source: "emberhaven", names: { zh: "煮食", en: "Cook", ja: "料理", ko: "요리" }, core: "lidded pot over three flames",
      layers: [{ role: "base", d: "M10.6 0.8 H13.4 V2.6 C16.4 2.8 18.6 3.8 19.2 5.6 H4.8 C5.4 3.8 7.6 2.8 10.6 2.6 Z M4.2 6.8 H19.8 V12 a3 3 0 0 1 -3 3 H7.2 a3 3 0 0 1 -3 -3 Z M0.8 7.8 H3 V10.8 H0.8 Z M21 7.8 H23.2 V10.8 H21 Z M12 16 C14.4 18.6 14.8 20 14.4 21.2 C13.8 23.2 10.2 23.2 9.6 21.2 C9.2 20 9.6 18.6 12 16 Z M5.4 17.2 C7.2 19.2 7.6 20.4 7.2 21.4 C6.8 23 4 23 3.6 21.4 C3.2 20.4 3.6 19.2 5.4 17.2 Z M18.6 17.2 C20.4 19.2 20.8 20.4 20.4 21.4 C20 23 17.2 23 16.8 21.4 C16.4 20.4 16.8 19.2 18.6 17.2 Z" }] },
    serve: { kind: "ui", source: "emberhaven", names: { zh: "端上", en: "Serve", ja: "出す", ko: "내기" }, core: "domed cloche with a knob on a tray",
      layers: [{ role: "base", d: "M2.8 16.4 C2.8 10.2 6.8 6.4 12 6.4 C17.2 6.4 21.2 10.2 21.2 16.4 Z M10 3.8 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z M1 18 H23 V21 H1 Z" }] },
    decorate: { kind: "ui", source: "emberhaven", names: { zh: "佈置", en: "Decorate", ja: "飾る", ko: "꾸미기" }, core: "string of three pennants hanging between two posts",
      layers: [{ role: "base", stroke: 2, d: "M1.6 3 V22 M22.4 3 V22 M1.6 5 Q12 9 22.4 5" }, { role: "base", d: "M3.6 6.8 L8.6 8 L5.6 15.4 Z M9.4 8.2 H14.6 L12 17 Z M15.4 8 L20.4 6.8 L18.4 15.4 Z" }] },
    warmth: { kind: "ui", source: "emberhaven", names: { zh: "暖意", en: "Warmth", ja: "温もり", ko: "따뜻함" }, core: "three heat waves rising from a bar",
      layers: [{ role: "base", stroke: 2.6, d: "M5.8 16.4 C2.6 12.6 9 8.4 5.8 3 M12 16.4 C8.8 12.6 15.2 8.4 12 3 M18.2 16.4 C15 12.6 21.4 8.4 18.2 3" }, { role: "base", d: "M2.4 19.4 H21.6 V22.4 H2.4 Z" }] },
    sleep: { kind: "ui", source: "emberhaven", names: { zh: "瞓覺", en: "Sleep", ja: "寝る", ko: "자기" }, core: "bed seen from the side, head on a pillow",
      layers: [{ role: "base", d: "M1 4.6 H3.8 V14 H23 V20.6 H20.2 V17.6 H3.8 V20.6 H1 Z M5 10 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z M11.6 7.4 H18.6 A4.4 4.4 0 0 1 23 11.8 V12.7 H11.6 Z" }] },
    chat: { kind: "ui", source: "emberhaven", names: { zh: "傾偈", en: "Chat", ja: "おしゃべり", ko: "이야기" }, core: "speech bubble with three dots",
      layers: [{ role: "base", d: "M4 2.8 H20 a2.8 2.8 0 0 1 2.8 2.8 V13.4 a2.8 2.8 0 0 1 -2.8 2.8 H12.4 L6.4 22 V16.2 H4 a2.8 2.8 0 0 1 -2.8 -2.8 V5.6 a2.8 2.8 0 0 1 2.8 -2.8 Z" }, { role: "ink", d: "M5.7 9.5 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z M10.5 9.5 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z M15.3 9.5 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z" }] },
    dawn: { kind: "ui", source: "emberhaven", names: { zh: "朝", en: "Dawn", ja: "朝", ko: "아침" }, core: "half sun on the horizon under an up arrow",
      layers: [{ role: "base", d: "M12 0.8 L16.4 5.8 H13.4 V9 H10.6 V5.8 H7.6 Z M5.8 17.4 a6.2 6.2 0 0 1 12.4 0 Z M1 19.4 H23 V22 H1 Z" }, { role: "base", stroke: 2, d: "M2 14.4 L3.4 15.2 M22 14.4 L20.6 15.2 M4.6 9.6 L5.8 10.8 M19.4 9.6 L18.2 10.8" }] },
    dusk: { kind: "ui", source: "emberhaven", names: { zh: "昏", en: "Dusk", ja: "夕", ko: "황혼" }, core: "half sun on the horizon under a down arrow",
      layers: [{ role: "base", d: "M12 9 L16.4 4 H13.4 V0.8 H10.6 V4 H7.6 Z M5.8 17.4 a6.2 6.2 0 0 1 12.4 0 Z M1 19.4 H23 V22 H1 Z" }, { role: "base", stroke: 2, d: "M2 14.4 L3.4 15.2 M22 14.4 L20.6 15.2 M4.6 9.6 L5.8 10.8 M19.4 9.6 L18.2 10.8" }] },
    night: { kind: "ui", source: "emberhaven", names: { zh: "夜", en: "Night", ja: "夜", ko: "밤" }, core: "crescent moon with one star",
      layers: [{ role: "base", d: "M12.6 1.8 A10.4 10.4 0 1 0 22.2 15.4 A8.8 8.8 0 0 1 12.6 1.8 Z M18.6 3 L19.7 5.7 L22.4 6.8 L19.7 7.9 L18.6 10.6 L17.5 7.9 L14.8 6.8 L17.5 5.7 Z" }] },

    /* tactics signs (conv-1771, first consumer Gods' Gambit): four heroes, the stone oni, forest, battle signs */
    "hero-tokiren": { kind: "ui", element: "water", source: "godsgambit", names: { zh: "東雲時蓮", en: "Tokiren", ja: "東雲時蓮", ko: "토키렌" }, core: "open lotus, five petals over a water line",
      layers: [{ role: "base", d: "M12 1.8 C15.8 5.4 16.4 11 12 16.2 C7.6 11 8.2 5.4 12 1.8 Z M5.2 5.4 C8 6.4 8.2 11.6 10 16.6 C5.6 15.2 3.6 10.4 5.2 5.4 Z M18.8 5.4 C20.4 10.4 18.4 15.2 14 16.6 C15.8 11.6 16 6.4 18.8 5.4 Z M0.8 10.6 C4 10.8 5.8 14.8 9 17.6 C4.6 18.6 1.4 15.6 0.8 10.6 Z M23.2 10.6 C22.6 15.6 19.4 18.6 15 17.6 C18.2 14.8 20 10.8 23.2 10.6 Z" }, { role: "base", stroke: 2, d: "M4 21.4 Q8 19.2 12 21.4 T20 21.4" }] },
    "hero-seifuu": { kind: "ui", element: "wood", source: "godsgambit", names: { zh: "青鋒", en: "Seifuu", ja: "青鋒", ko: "청봉" }, core: "two crossed curved sabres",
      layers: [{ role: "base", d: "M21.8 1.4 C22 8 17.4 14 9.4 18.2 L7 15.8 C13.6 11.6 18.4 7 21.8 1.4 Z M2.2 1.4 C5.6 7 10.4 11.6 17 15.8 L14.6 18.2 C6.6 14 2 8 2.2 1.4 Z" }, { role: "base", stroke: 2.2, d: "M5 13.8 L10.6 19.6 M19 13.8 L13.4 19.6 M7 17.6 L3.4 21.4 M17 17.6 L20.6 21.4" }] },
    "hero-retsuyo": { kind: "ui", element: "fire", source: "godsgambit", names: { zh: "烈陽", en: "Retsuyou", ja: "烈陽", ko: "열양" }, core: "solid sun wrapped in one swirl of flame tongues",
      layers: [{ role: "base", d: "M12 0.8 C13.4 2.6 14.8 3.4 17 3.2 C16.8 5 17.8 6 20.4 6.4 C19.6 8.4 20.4 10 23.2 11.4 C21.2 12.8 20.6 14.4 21.4 17 C19 17 17.8 18 17.4 20.8 C15 20 13.6 20.8 12.2 23.2 C10.8 21.2 9.2 20.6 6.8 21 C6.8 18.8 5.8 17.8 3 17.4 C3.8 15.2 3.2 13.8 0.8 12.4 C2.8 11 3.4 9.4 2.8 7 C5.2 7 6.2 6 6.6 3.4 C9 4 10.4 3.2 12 0.8 Z" }, { role: "ink", d: "M5.8 12 a6.2 6.2 0 1 0 12.4 0 a6.2 6.2 0 1 0 -12.4 0 Z" }, { role: "accent", d: "M7.8 12 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z" }] },
    "hero-banseki": { kind: "ui", element: "earth", source: "godsgambit", names: { zh: "磐石", en: "Banseki", ja: "磐石", ko: "반석" }, core: "three balanced stones, widest at the foot",
      layers: [{ role: "base", d: "M8.4 4.4 C8.4 2.6 10 1.6 12.2 1.6 C14.6 1.6 15.8 2.8 15.8 4.4 C15.8 6 14.4 7 12 7 C9.6 7 8.4 6 8.4 4.4 Z M4.8 11.4 C4.8 9.2 7.6 8.2 11.6 8.2 C16.2 8.2 18.8 9.2 18.8 11.4 C18.8 13.4 16 14.4 11.8 14.4 C7.6 14.4 4.8 13.4 4.8 11.4 Z M1.2 19 C1.2 16.8 5 15.6 12 15.6 C19.2 15.6 22.8 16.8 22.8 19 C22.8 21.4 19.2 22.6 12 22.6 C4.8 22.6 1.2 21.4 1.2 19 Z" }] },
    ishioni: { kind: "monster", element: "earth", tier: 2, source: "yokai", names: { zh: "石鬼", en: "Stone Oni", ja: "石鬼", ko: "석귀" }, core: "square cracked stone head, two stub horns, flat jaw",
      layers: [{ role: "base", d: "M4 1.4 L8 5 H16 L20 1.4 L20.6 8 L22 12 L20 22 H4 L2 12 L3.4 8 Z" }, { role: "ink", d: "M5.6 10.4 H10.4 V13.2 H6.6 Z M18.4 10.4 H13.6 V13.2 H17.4 Z M7 16.4 H17 V19 H7 Z" }, { role: "ink", stroke: 1.2, d: "M12 5 L10.8 7.4 L12.8 9 M20.6 15 L18.4 16" }] },
    "terrain-path": { kind: "terrain", source: "dawn-map", names: { zh: "路徑", en: "Path", ja: "道", ko: "길" }, core: "winding road with a dashed middle",
      layers: [{ role: "base", stroke: 2, d: "M6.5 22 C7 16.5 2.6 15 4.6 10 C6 6.4 9 6 9 2 M17.5 22 C18 17.5 13.8 15.5 15.8 11 C17 8.2 15.6 5 15 2" }, { role: "base", stroke: 1.8, d: "M12 20.5 V17.8 M10 13.8 V11.2 M12 7.2 V4.6" }] },
    "terrain-jadesoil": { kind: "terrain", source: "dawn-map", names: { zh: "玉土", en: "Jade soil", ja: "玉土", ko: "옥토" }, core: "levelled plot: a slab lying on a second slab",
      layers: [{ role: "base", d: "M12 3.4 L22.4 9.6 L12 15.8 L1.6 9.6 Z" }, { role: "base", d: "M1.6 13 L12 19.2 L22.4 13 V15.4 L12 21.6 L1.6 15.4 Z" }] },
    "terrain-grass": { kind: "terrain", source: "dawn-map", names: { zh: "草原", en: "Grassland", ja: "草原", ko: "초원" }, core: "one tall blade between two bent blades",
      layers: [{ role: "base", d: "M10.4 21.6 C10.2 14 10.8 7.6 13.2 2.4 C14.4 9 14.4 15.4 14 21.6 Z M8.8 21.6 C8 15.8 5.6 11.4 1.8 8.6 C4 13 5 17 5.2 21.6 Z M15.6 21.6 C15.8 16.6 18 12.4 22.2 10 C20.4 14 19.6 17.6 19.4 21.6 Z" }] },
    "terrain-shoal": { kind: "terrain", source: "dawn-map", names: { zh: "淺灘", en: "Shoal", ja: "浅瀬", ko: "여울" }, core: "one wave line over three pebbles",
      layers: [{ role: "base", stroke: 2, d: "M2 7.4 Q4.5 5 7 7.4 T12 7.4 T17 7.4 T22 7.4" }, { role: "base", d: "M2.4 17.6 a3.7 2.7 0 1 0 7.4 0 a3.7 2.7 0 1 0 -7.4 0 Z M10.6 13.6 a2.7 2 0 1 0 5.4 0 a2.7 2 0 1 0 -5.4 0 Z M14 19 a3.9 2.6 0 1 0 7.8 0 a3.9 2.6 0 1 0 -7.8 0 Z" }] },
    "terrain-swamp": { kind: "terrain", source: "dawn-map", names: { zh: "沼澤", en: "Swamp", ja: "沼", ko: "늪" }, core: "two cattails standing in flat water with a bubble",
      layers: [{ role: "base", stroke: 1.8, d: "M8 19.6 V5 M14.4 19.6 V8 M8 15.4 Q5 14.4 3.6 11 M1.8 20.6 H22.2" }, { role: "base", stroke: 4, d: "M8 4.6 V9.4 M14.4 8.2 V12" }, { role: "base", stroke: 1.6, d: "M17.6 15.6 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0" }] },
    "terrain-ice": { kind: "terrain", source: "dawn-map", names: { zh: "冰面", en: "Ice", ja: "氷原", ko: "빙판" }, core: "three sharp ice shards",
      layers: [{ role: "base", d: "M12 1.6 L15.6 8 L14.8 21.6 H9.2 L8.4 8 Z M4.6 9 L7.2 13 L7.6 21.6 H3 L2 13.4 Z M19.4 6.6 L22 11.6 L21 21.6 H16.4 L16.8 11.6 Z" }, { role: "ink", stroke: 1.1, d: "M12 4.4 V19 M12 9 L14 8.4" }] },
    "terrain-lava": { kind: "terrain", source: "dawn-map", names: { zh: "火口", en: "Lava vent", ja: "火口", ko: "화구" }, core: "open cone throwing three sparks",
      layers: [{ role: "base", d: "M1.6 21.6 L7.8 10.4 H16.2 L22.4 21.6 Z" }, { role: "base", stroke: 2.2, d: "M12 7.6 V2.4 M7.6 7.4 L5.2 3.6 M16.4 7.4 L18.8 3.6" }, { role: "ink", stroke: 1.8, d: "M12 11 V14 L9.6 16.4 V20 M12 14 L15 17.6" }] },
    "terrain-jadevein": { kind: "terrain", source: "dawn-map", names: { zh: "玉脈地", en: "Jade vein", ja: "玉脈", ko: "옥맥" }, core: "stone hexagon with a diamond opening",
      layers: [{ role: "base", d: "M7 2.8 H17 L22.4 12 L17 21.2 H7 L1.6 12 Z M12 6.6 L7.8 12 L12 17.4 L16.2 12 Z" }, { role: "accent", stroke: 1.4, d: "M12 9.6 V14.4" }] },
    "terrain-seal": { kind: "terrain", source: "dawn-map", names: { zh: "封印地", en: "Seal ground", ja: "封印地", ko: "봉인지" }, core: "paper charm standing in a ring on the ground",
      layers: [{ role: "base", d: "M8.4 1.6 H15.6 V16.6 H8.4 Z" }, { role: "base", stroke: 2, d: "M8 14.4 C4.4 15 2.4 16.2 2.4 17.8 C2.4 20.2 6.6 21.8 12 21.8 C17.4 21.8 21.6 20.2 21.6 17.8 C21.6 16.2 19.6 15 16 14.4" }, { role: "ink", stroke: 1.3, d: "M10.2 5 H13.8 M12 5 V13.4 M10.2 9.2 H13.8" }] },
    "terrain-thorn": { kind: "terrain", source: "dawn-map", names: { zh: "荊棘地", en: "Thorns", ja: "茨", ko: "가시밭" }, core: "bent bramble stem with four spikes",
      layers: [{ role: "base", stroke: 2.2, d: "M1.8 18.6 C7 9.6 12.4 20.4 22 6.6" }, { role: "base", stroke: 1.9, d: "M5.6 14.6 L3.4 8.6 M10.6 14.6 L12.2 7.8 M14.6 14 L17.8 20 M19 10.4 L14.8 4" }] },
    "terrain-fogwood": { kind: "terrain", source: "dawn-map", names: { zh: "霧林", en: "Fogwood", ja: "霧の森", ko: "안개숲" }, core: "pine top rising out of three mist lines",
      layers: [{ role: "base", d: "M12 1.4 L16.2 7 H14.4 L18.6 12.6 H5.4 L9.6 7 H7.8 Z" }, { role: "base", stroke: 2, d: "M2 15.4 H17 M7 18.8 H22 M3.4 22 H14" }] },
    "terrain-vale": { kind: "terrain", source: "dawn-map", names: { zh: "狹谷", en: "Narrow vale", ja: "峡谷", ko: "협곡" }, core: "two cliffs with a thin gap",
      layers: [{ role: "base", d: "M1.4 2.6 H7.4 L9.8 8 L8 13.6 L10 21.6 H1.4 Z M22.6 2.6 H16.6 L14.2 8 L16 13.6 L14 21.6 H22.6 Z" }] },
    "terrain-forest": { kind: "terrain", source: "godsgambit", names: { zh: "林地", en: "Forest", ja: "林", ko: "숲" }, core: "one tall pine and one low pine",
      layers: [{ role: "base", d: "M8.8 1.2 L13 7.4 H11.2 L14.8 12.6 H12.6 L16.4 18.4 H10.2 V22.6 H7.4 V18.4 H1.2 L5 12.6 H2.8 L6.4 7.4 H4.6 Z M18 9.4 L21.2 14 H19.8 L23 18.8 H19.2 V22.6 H16.8 V19.8 H18.6 L15.2 14.6 Z" }] },
    aim: { kind: "ui", source: "godsgambit", names: { zh: "狙擊", en: "Aim", ja: "狙い", ko: "조준" }, core: "crosshair ring with four ticks and a centre dot",
      layers: [{ role: "base", stroke: 2.4, d: "M4.8 12 a7.2 7.2 0 1 0 14.4 0 a7.2 7.2 0 1 0 -14.4 0 M12 1.6 V7 M12 17 V22.4 M1.6 12 H7 M17 12 H22.4" }, { role: "base", d: "M10 12 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" }] },
    counter: { kind: "ui", source: "godsgambit", names: { zh: "反擊", en: "Counter", ja: "反撃", ko: "반격" }, core: "arrow thrown back off a wall",
      layers: [{ role: "base", stroke: 2.6, d: "M3 4.6 L17 10.4 L6.4 17.6" }, { role: "base", d: "M3 20 L5.4 12.8 L10 19.4 Z M19.4 2 H22.4 V22 H19.4 Z" }] },
    rooted: { kind: "ui", source: "godsgambit", names: { zh: "纏繞", en: "Entangled", ja: "纏繞", ko: "휘감김" }, core: "vine winding up a stake with two leaves",
      layers: [{ role: "base", stroke: 2.4, d: "M12 1.8 V22.2" }, { role: "base", stroke: 2.2, d: "M5.6 20.4 C16 20.4 20.6 16.8 17 14.4 C13.4 12 7 13.4 6.4 10.6 C5.8 7.8 11 7 15.4 6.8" }, { role: "base", d: "M15 7.6 C15.4 3.8 18.6 2 22.6 2.4 C22.4 6.4 19.4 8.8 15 7.6 Z M8 12.6 C4.6 13.4 1.8 11.4 1.4 7.6 C5 7 8 9 8 12.6 Z" }] },

    /* armour, beast part and move signs (conv-1771, first consumer Goldenseam) */
    plate: { kind: "ui", source: "goldenseam", names: { zh: "甲片", en: "Armour plate", ja: "甲片", ko: "갑편" }, core: "square jade tile sewn through four corner holes",
      layers: [{ role: "base", d: "M5.4 2 H18.6 L22 5.4 V18.6 L18.6 22 H5.4 L2 18.6 V5.4 Z" }, { role: "ink", d: "M5 6.8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z M15.4 6.8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z M5 17.2 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z M15.4 17.2 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z" }] },
    thread: { kind: "ui", source: "goldenseam", names: { zh: "金縷", en: "Gold thread", ja: "金糸", ko: "금사" }, core: "spool of thread with a loose end",
      layers: [{ role: "base", d: "M4 1.8 H17 V5.4 H4 Z M4 18.6 H17 V22.2 H4 Z M5.6 6.4 H15.4 V17.6 H5.6 Z" }, { role: "base", stroke: 1.9, d: "M15.4 15.4 C20.6 14.6 19 9 21.8 7.4" }, { role: "ink", stroke: 1.2, d: "M5.8 10.4 L15.2 8 M5.8 13.6 L15.2 11.2 M5.8 16.6 L15.2 14.4" }] },
    hide: { kind: "ui", source: "goldenseam", names: { zh: "獸甲", en: "Beast hide", ja: "獣甲", ko: "짐승 갑" }, core: "stretched pelt with four legs and scale marks",
      layers: [{ role: "base", d: "M9.2 1.8 L12 3.8 L14.8 1.8 L16.2 5.4 L22.4 4 L20.6 9.2 L18 10.8 V14.8 L21.4 18.4 L17.8 22.2 L14.4 19 L12 22.4 L9.6 19 L6.2 22.2 L2.6 18.4 L6 14.8 V10.8 L3.4 9.2 L1.6 4 L7.8 5.4 Z" }, { role: "ink", stroke: 1.5, d: "M9 9 L12 11.2 L15 9 M9 13 L12 15.2 L15 13" }] },
    needle: { kind: "ui", source: "goldenseam", names: { zh: "縫", en: "Sew", ja: "縫う", ko: "꿰매기" }, core: "slanted needle with an eye, thread curling from it",
      layers: [{ role: "base", d: "M2.6 21.4 L14.2 8.6 L16.4 10.8 Z" }, { role: "base", stroke: 2, d: "M14.8 9.2 C13.4 5.6 18.2 1.2 21.4 2.6 C22.8 5.8 18.4 10.6 14.8 9.2 Z" }, { role: "base", stroke: 1.5, d: "M18.6 5.4 C11 1 4 3.4 4 8 C4 12 8.4 11 7.4 14.4" }] },
    repair: { kind: "ui", source: "goldenseam", names: { zh: "縫補", en: "Mend", ja: "繕い", ko: "꿰매 고치기" }, core: "broken tile, its two halves pulled together by stitches",
      layers: [{ role: "base", d: "M2.4 3 H11 L8.6 9 L11.4 14 L9 21 H2.4 Z M14.4 3 H21.6 V21 H12.6 L15 14 L12.2 9 Z" }, { role: "accent", stroke: 1.7, d: "M6 6.8 L16.8 7.6 M6.4 12 L18 12 M6 17.4 L16.8 16.6" }] },
    hammer: { kind: "ui", source: "goldenseam", names: { zh: "鎚", en: "Hammer", ja: "鎚", ko: "망치" }, core: "heavy two-faced hammer on a slanted handle",
      layers: [{ role: "base", stroke: 3, d: "M3.6 21.2 L13.4 10" }, { role: "base", d: "M7.6 7.2 L13.4 1.4 L22.6 10.6 L16.8 16.4 Z" }, { role: "ink", stroke: 1.3, d: "M10.4 4.6 L19.6 13.8" }] },
    slash: { kind: "ui", source: "goldenseam", names: { zh: "連斬", en: "Twin slash", ja: "連斬", ko: "연참" }, core: "two parallel crescent cuts",
      layers: [{ role: "base", d: "M1.6 17 C8.6 15.6 14.6 9.8 17.6 1.4 C18.6 11 11.4 20 1.6 17 Z M8.4 22.2 C15 20.4 20 15 22.6 7.4 C23.6 16.4 17 24 8.4 22.2 Z" }] },
    helm: { kind: "ui", source: "goldenseam", names: { zh: "兜", en: "Helm", ja: "兜", ko: "투구" }, core: "crested war helmet with flared neck guards",
      layers: [{ role: "base", d: "M4.4 14.4 C4.4 8.8 7.4 6 12 6 C16.6 6 19.6 8.8 19.6 14.4 L23 20.4 L17.2 19.4 L16 15.4 H8 L6.8 19.4 L1 20.4 Z" }, { role: "base", stroke: 2, d: "M12 6.8 C8 6 5.8 4.4 5.4 1.6 M12 6.8 C16 6 18.2 4.4 18.6 1.6" }, { role: "ink", stroke: 1.2, d: "M12 7.6 V14.6 M5.4 12.2 H18.6" }] },
    cuirass: { kind: "ui", source: "goldenseam", names: { zh: "胸甲", en: "Cuirass", ja: "胸甲", ko: "흉갑" }, core: "breastplate with shoulder straps and banded waist",
      layers: [{ role: "base", d: "M6 2 L9 3.4 C9.6 6.6 14.4 6.6 15 3.4 L18 2 L22 6.4 L19 10.6 V20 C16 22.6 8 22.6 5 20 V10.6 L2 6.4 Z" }, { role: "ink", stroke: 1.4, d: "M5.4 13 H18.6 M5.4 17.2 H18.6 M12 8 V13" }] },
    "arm-l": { kind: "ui", source: "goldenseam", names: { zh: "左腕", en: "Left gauntlet", ja: "左腕", ko: "왼팔" }, core: "armoured forearm and fist, thumb on the left",
      layers: [{ role: "base", d: "M8.2 2 H17 L18 13 H9.4 Z M9 14.2 H18.4 C20 16.6 19.4 22 16.4 22 H11.4 C8.6 22 7.8 17.6 9 14.2 Z M8.6 14.4 L5.4 12.2 C3.6 13.2 4.2 17.6 8.2 18.8 Z" }, { role: "ink", stroke: 1.2, d: "M8.8 5.8 H17.2 M9.2 9.4 H17.6 M11 17.8 H17.4" }] },
    "arm-r": { kind: "ui", source: "goldenseam", names: { zh: "右腕", en: "Right gauntlet", ja: "右腕", ko: "오른팔" }, core: "armoured forearm and fist, thumb on the right",
      layers: [{ role: "base", d: "M15.8 2 H7 L6 13 H14.6 Z M15 14.2 H5.6 C4 16.6 4.6 22 7.6 22 H12.6 C15.4 22 16.2 17.6 15 14.2 Z M15.4 14.4 L18.6 12.2 C20.4 13.2 19.8 17.6 15.8 18.8 Z" }, { role: "ink", stroke: 1.2, d: "M15.2 5.8 H6.8 M14.8 9.4 H6.4 M13 17.8 H6.6" }] },
    core: { kind: "ui", source: "goldenseam", names: { zh: "核心", en: "Armour core", ja: "核", ko: "코어" }, core: "glowing orb held in a six-sided socket",
      layers: [{ role: "base", stroke: 2.2, d: "M12 1.8 L20.8 6.9 V17.1 L12 22.2 L3.2 17.1 V6.9 Z" }, { role: "base", d: "M7.2 12 a4.8 4.8 0 1 0 9.6 0 a4.8 4.8 0 1 0 -9.6 0 Z" }, { role: "accent", d: "M9.4 11.4 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z" }] },
    horn: { kind: "ui", source: "goldenseam", names: { zh: "獨角", en: "Horn", ja: "独角", ko: "독각" }, core: "one curved ridged horn, point up-right",
      layers: [{ role: "base", d: "M2.6 21.6 C2.8 12.6 8.6 4.6 21.6 1.4 C17.6 7.6 17.8 15 15.4 21.6 Z" }, { role: "ink", stroke: 1.4, d: "M4.4 16.8 Q10.6 14.4 16.4 17.6 M7 11.4 Q12.2 9.8 17.2 12.4 M11.4 6.8 Q14.6 6.2 18 7.8" }] },
    spine: { kind: "ui", source: "goldenseam", names: { zh: "鐵脊甲", en: "Spine plates", ja: "鉄脊甲", ko: "철척갑" }, core: "three upright back plates on a ridge, the middle one tallest",
      layers: [{ role: "base", d: "M1.4 21.8 C5 17.4 19 17.4 22.6 21.8 Z M2.4 17.8 L4 8.4 L8.6 16 Z M8.8 15.6 L12 1.8 L15.2 15.6 Z M15.4 16 L20 8.4 L21.6 17.8 Z" }] },
    talon: { kind: "ui", source: "goldenseam", names: { zh: "前爪", en: "Foreclaw", ja: "前爪", ko: "앞발톱" }, core: "three long hooked talons, each with its knuckle",
      layers: [{ role: "base", d: "M1.4 7.4 C1.4 2 7.6 2 7.6 7.4 C8 13.4 6.4 18.4 1 22 C3.2 17.4 1.8 12.4 1.4 7.4 Z M9 6.2 C9 0.8 15.2 0.8 15.2 6.2 C15.6 12.2 14 17.2 8.6 20.8 C10.8 16.2 9.4 11.2 9 6.2 Z M16.6 7.4 C16.6 2 22.8 2 22.8 7.4 C23.2 13.4 21.6 18.4 16.2 22 C18.4 17.4 17 12.4 16.6 7.4 Z" }, { role: "ink", stroke: 1.4, d: "M1.8 8.6 H7.4 M9.4 7.4 H15 M17 8.6 H22.6" }] },
    bite: { kind: "ui", source: "goldenseam", names: { zh: "撕咬", en: "Bite", ja: "噛みつき", ko: "물기" }, core: "upper and lower fangs about to close",
      layers: [{ role: "base", d: "M1.4 2.4 H22.6 V7 L19.4 12.4 L16.6 7.8 L14.4 10.4 L12 7.8 L9.6 10.4 L7.4 7.8 L4.6 12.4 L1.4 7 Z M1.4 21.6 H22.6 V18 L18.6 17.4 L16.4 12.6 L14 17.4 L12 14.6 L10 17.4 L7.6 12.6 L5.4 17.4 L1.4 18 Z" }] },
    tackle: { kind: "ui", source: "goldenseam", names: { zh: "衝撞", en: "Tackle", ja: "体当たり", ko: "돌진" }, core: "heavy ball rushing right, three speed lines behind, impact ticks ahead",
      layers: [{ role: "base", d: "M7.4 12 a5.8 5.8 0 1 0 11.6 0 a5.8 5.8 0 1 0 -11.6 0 Z" }, { role: "base", stroke: 2.1, d: "M1.4 12 H5 M2.4 6.6 H7.4 M2.4 17.4 H7.4 M20.2 5.4 L22.4 3 M21.4 12 H23 M20.2 18.6 L22.4 21" }] },
    "ring-gen": { kind: "ui", source: "goldenseam", names: { zh: "相生環", en: "Generation ring", ja: "相生環", ko: "상생 고리" }, core: "five beads threaded on one ring",
      layers: [{ role: "base", stroke: 1.5, d: "M4.2 12.6 a7.8 7.8 0 1 0 15.6 0 a7.8 7.8 0 1 0 -15.6 0" }, { role: "base", d: "M9.1 4.8 a2.9 2.9 0 1 0 5.8 0 a2.9 2.9 0 1 0 -5.8 0 Z M16.52 10.19 a2.9 2.9 0 1 0 5.8 0 a2.9 2.9 0 1 0 -5.8 0 Z M13.68 18.91 a2.9 2.9 0 1 0 5.8 0 a2.9 2.9 0 1 0 -5.8 0 Z M4.52 18.91 a2.9 2.9 0 1 0 5.8 0 a2.9 2.9 0 1 0 -5.8 0 Z M1.68 10.19 a2.9 2.9 0 1 0 5.8 0 a2.9 2.9 0 1 0 -5.8 0 Z" }] },
    /* ---------------- Orbfall's pets and dungeon foes, JadeFall's 山海經 founders (v1.17) ----------------
     * Names are the ones those games already show; until v1.17 Orbfall drew all of these as system emoji. */
    "ember-drake": { kind: "monster", element: "fire", tier: 4, source: "original", names: { zh: "熾焰龍", en: "Ember Drake", ja: "熾炎竜", ko: "작열룡" }, core: "two-legged dragon in profile, one wing raised, flame-tipped tail",
      layers: [{ role: "base", d: "M9.4 12.6 L5.6 1.6 C10.6 2.6 14.4 5.6 15.2 9.6 C16.4 8.8 16.8 7.6 16.6 6 L18 3.2 L19 5 L23.4 7.8 L22.4 9.6 L19.6 9.8 C19.8 14 17.6 17.2 14.2 18.2 L15.4 22.4 H11.6 L10.8 18.6 C7.8 18.8 6.2 18 5 16.6 C4.2 17.6 3.8 18.8 4 20.2 L0.8 17.8 L2.2 13 C4.6 15 7 14.8 9.4 12.6 Z" }, { role: "ink", d: "M18.4 6.6 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z" }, { role: "ink", stroke: 1, d: "M7.4 4 L11.6 11.6 M10.4 5 L13.2 10.6" }] },
    "magma-golem": { kind: "monster", element: "fire", tier: 4, source: "original", names: { zh: "熔岩魔像", en: "Magma Golem", ja: "溶岩ゴーレム", ko: "용암 골렘" }, core: "blocky stone giant, fists to the ground, glowing cracks",
      layers: [{ role: "base", d: "M9 2.4 H15 L16 6 H20.4 L23 10 L22.6 20 L18.6 21 L17.6 16.4 L16.6 14.6 V18 L17 22.6 H13 L12 18.6 L11 22.6 H7 L7.4 18 V14.6 L6.4 16.4 L5.4 21 L1.4 20 L1 10 L3.6 6 H8 Z" }, { role: "ink", d: "M9.6 4.4 H11.4 V5.8 H9.6 Z M12.6 4.4 H14.4 V5.8 H12.6 Z" }, { role: "accent", stroke: 1.2, d: "M8.6 8.6 L11 10.6 L10 13 L12.6 15.6 M15.6 8.8 L14 11.2 M3.4 12 L5 14.4 M20.6 11.6 L19.4 14.6" }] },
    "cinder-fox": { kind: "monster", element: "fire", tier: 3, source: "original", names: { zh: "燼狐", en: "Cinder Fox", ja: "燼狐", ko: "잿불여우" }, core: "sitting fox in profile with one great flame for a tail",
      layers: [{ role: "base", d: "M1 9.8 L5.6 6.6 L5.4 2.2 L8.4 4.4 L10.8 2.4 L11 8 C12.8 10.4 13.4 13 13.2 15.4 C14.6 16.6 15 18.6 14.8 21.8 H5.2 L6.4 18.8 C5.2 16 5.4 13.4 6 11.4 C4.2 11.6 2.2 11.2 1 9.8 Z" }, { role: "base", d: "M14 21.8 C20.4 22.6 24 17.8 22.6 12.4 C21.8 13.8 21 14.4 20.2 14.4 C21.6 10.2 20 5.8 16.6 3 C17.2 6.8 14.6 8.8 14.4 12.2 C14.4 14.4 15.4 15.4 15.2 17 C15 18.8 14.6 20.4 14 21.8 Z" }, { role: "ink", d: "M6.6 7 a0.9 0.9 0 1 0 1.8 0 a0.9 0.9 0 1 0 -1.8 0 Z M1 9.8 L2.8 8.6 L3 10.6 Z" }, { role: "accent", d: "M17.2 19.4 C20 18.6 20.8 16.4 20.2 14.8 C18.8 16.2 17.6 16.2 17.2 19.4 Z" }] },
    "tide-serpent": { kind: "monster", element: "water", tier: 4, source: "original", names: { zh: "潮汐海蛇", en: "Tide Serpent", ja: "潮汐の海蛇", ko: "조수 바다뱀" }, core: "sea serpent: finned head and two humps above a wave line",
      layers: [{ role: "base", d: "M1 7.4 L6 3.2 L6.4 0.8 L9 3 C11.4 5.2 11.2 9 9.6 12 L9.2 17.4 H4.8 C5 14.2 6 11.8 6.2 9.4 L1.4 9.6 Z M10.6 17.4 C10.6 12.8 12 10.8 14 10.8 C16 10.8 17.4 12.8 17.4 17.4 H15 C15 15 14.8 14 14 14 C13.2 14 13 15 13 17.4 Z M18.4 17.4 C18.4 14.4 19.4 13 20.8 11.6 L20.4 8.8 L23.4 11.4 C23 14.6 21.6 15 21.2 17.4 Z" }, { role: "base", stroke: 2, d: "M1.4 20.4 Q4 18.4 6.6 20.4 Q9.2 22.4 11.8 20.4 Q14.4 18.4 17 20.4 Q19.6 22.4 22.4 20.4" }, { role: "ink", d: "M5.4 5.8 a0.9 0.9 0 1 0 1.8 0 a0.9 0.9 0 1 0 -1.8 0 Z" }] },
    "frost-sprite": { kind: "monster", element: "water", tier: 2, source: "original", names: { zh: "霜精靈", en: "Frost Sprite", ja: "霜の精霊", ko: "서리 정령" }, core: "small figure between four ice-shard wings",
      layers: [{ role: "base", d: "M10.4 10.4 L7.4 1.4 L1.6 2.6 L2.6 8.4 Z M13.6 10.4 L16.6 1.4 L22.4 2.6 L21.4 8.4 Z M10.2 12.6 L2 13.4 L4.4 19.6 L10 15.4 Z M13.8 12.6 L22 13.4 L19.6 19.6 L14 15.4 Z" }, { role: "base", d: "M9.2 7.6 a2.8 2.8 0 1 0 5.6 0 a2.8 2.8 0 1 0 -5.6 0 Z M9.6 11 H14.4 L15 17 L12 23.2 L9 17 Z" }, { role: "ink", d: "M10.4 7.4 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z M12.4 7.4 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z" }, { role: "ink", stroke: 0.8, d: "M4 4.4 L9 9.2 M20 4.4 L15 9.2 M4.8 16.8 L9 14 M19.2 16.8 L15 14" }] },
    "reef-turtle": { kind: "monster", element: "water", tier: 3, source: "original", names: { zh: "礁岩龜", en: "Reef Turtle", ja: "岩礁亀", ko: "암초거북" }, core: "turtle from above: round shell, four long flippers",
      layers: [{ role: "base", d: "M5.4 13 a6.6 7 0 1 0 13.2 0 a6.6 7 0 1 0 -13.2 0 Z M9.8 6.8 C9 3.2 10.4 1 12 1 C13.6 1 15 3.2 14.2 6.8 Z M7.4 9.4 C5.4 5.8 2.8 4.8 0.8 6 C1 9.4 3.4 11.6 6.4 12 Z M16.6 9.4 C18.6 5.8 21.2 4.8 23.2 6 C23 9.4 20.6 11.6 17.6 12 Z M7.4 17.4 L3 22 L8.4 21.4 L9.8 19 Z M16.6 17.4 L21 22 L15.6 21.4 L14.2 19 Z" }, { role: "ink", stroke: 1, d: "M12 8.4 L15.2 10.4 V14.6 L12 17 L8.8 14.6 V10.4 Z M12 8.4 V6.6 M15.2 10.4 L17.4 9.6 M15.2 14.6 L17.6 16 M12 17 V19.6 M8.8 14.6 L6.4 16 M8.8 10.4 L6.6 9.6" }, { role: "ink", d: "M10.4 3.6 a0.5 0.5 0 1 0 1 0 a0.5 0.5 0 1 0 -1 0 Z M12.6 3.6 a0.5 0.5 0 1 0 1 0 a0.5 0.5 0 1 0 -1 0 Z" }] },
    "forest-guardian": { kind: "monster", element: "wood", tier: 4, source: "original", names: { zh: "森之守護者", en: "Forest Guardian", ja: "森の守護者", ko: "숲의 수호자" }, core: "great round-crowned tree with a calm face and root feet",
      layers: [{ role: "base", d: "M8.4 13.4 C4.6 14.4 1.4 12.2 1.8 9 C0.8 6 3 3.6 5.8 3.8 C7 1.4 10 0.6 12 1.8 C14 0.6 17 1.4 18.2 3.8 C21 3.6 23.2 6 22.2 9 C22.6 12.2 19.4 14.4 15.6 13.4 L16 18.4 L20 22.6 H14.6 L12 20.8 L9.4 22.6 H4 L8 18.4 Z" }, { role: "ink", d: "M8 8.2 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z M13.8 8.2 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" }, { role: "ink", stroke: 1.1, d: "M9.6 11.4 Q12 13 14.4 11.4 M12 15 V18" }] },
    "vine-dryad": { kind: "monster", element: "wood", tier: 2, source: "original", names: { zh: "藤蔓樹妖", en: "Vine Dryad", ja: "蔓のドリアード", ko: "덩굴 드리아드" }, core: "face under a three-leaf crown, two vines curling outward",
      layers: [{ role: "base", d: "M12 8.6 C9.6 6.2 9.8 3 12 0.6 C14.2 3 14.4 6.2 12 8.6 Z M10.6 8.8 C7.4 8.8 5 6.8 4.6 3.6 C7.8 3.6 10.2 5.6 10.6 8.8 Z M13.4 8.8 C16.6 8.8 19 6.8 19.4 3.6 C16.2 3.6 13.8 5.6 13.4 8.8 Z M7.2 12.4 C7.2 9.6 9.4 8.2 12 8.2 C14.6 8.2 16.8 9.6 16.8 12.4 C16.8 16.4 14.6 19 12 20.4 C9.4 19 7.2 16.4 7.2 12.4 Z" }, { role: "base", stroke: 1.8, d: "M8.4 17.4 C5.4 19.6 2 18.4 2 15.4 C2 13 4.8 12.6 5 14.6 M15.6 17.4 C18.6 19.6 22 18.4 22 15.4 C22 13 19.2 12.6 19 14.6 M12 20 V23" }, { role: "ink", d: "M9 12.6 Q10.2 11.4 11.2 12.9 Q10 13.6 9 12.6 Z M15 12.6 Q13.8 11.4 12.8 12.9 Q14 13.6 15 12.6 Z M10.8 16 H13.2 L12 17.2 Z" }] },
    "dawn-knight": { kind: "monster", element: "light", tier: 4, source: "original", names: { zh: "黎明騎士", en: "Dawn Knight", ja: "黎明の騎士", ko: "여명의 기사" }, core: "closed helm with a tall plume and a cross visor",
      layers: [{ role: "base", d: "M6.2 11 C6.2 7.4 8.6 5.2 12 5.2 C15.4 5.2 17.8 7.4 17.8 11 L17.4 17 L12 21 L6.6 17 Z M4 18.4 L6.6 18 L12 22 L17.4 18 L20 18.4 L21 22.8 H3 Z" }, { role: "base", d: "M11 5.8 C10.4 2.8 12.6 0.8 16 0.8 C20.2 0.8 22.6 4 21.8 9 C20.6 6.4 18.8 5 16.6 5 C14.8 5 13.4 5.2 12.6 6 Z" }, { role: "ink", d: "M7.8 10.6 H16.2 V12.4 H13 V18 L12 18.8 L11 18 V12.4 H7.8 Z" }] },
    "sun-phoenix": { kind: "monster", element: "light", tier: 4, source: "original", names: { zh: "日輪鳳凰", en: "Sun Phoenix", ja: "日輪の鳳凰", ko: "일륜 봉황" }, core: "phoenix seen from the front, wings cupped up around a sun disc",
      layers: [{ role: "base", d: "M8.2 5 a3.8 3.8 0 1 0 7.6 0 a3.8 3.8 0 1 0 -7.6 0 Z" }, { role: "base", d: "M12 10 C13.2 10 14 10.8 14.2 11.8 C18.6 10.8 21.6 7.4 22.4 1.6 C24 9 21 15 14.6 16.8 L16.4 19.8 L20.4 21 L16 22 L13.4 19.8 L12 23.4 L10.6 19.8 L8 22 L3.6 21 L7.6 19.8 L9.4 16.8 C3 15 0 9 1.6 1.6 C2.4 7.4 5.4 10.8 9.8 11.8 C10 10.8 10.8 10 12 10 Z" }, { role: "ink", d: "M10.5 12.2 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z M12.3 12.2 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z M11.4 13.4 H12.6 L12 14.8 Z" }, { role: "accent", d: "M10.4 5 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 Z" }] },
    "night-reaper": { kind: "monster", element: "dark", tier: 4, source: "original", names: { zh: "夜幕收割者", en: "Night Reaper", ja: "夜の刈り手", ko: "밤의 수확자" }, core: "hooded cloak with an empty face and a scythe over it",
      layers: [{ role: "base", d: "M9.4 4.4 C12.6 4.4 14.8 7 14.8 10.4 L17 22.8 L13.6 21 L11.4 23 L9 21 L6.4 23 L4.6 21 L1.8 22.8 L4 10.4 C4 7 6.2 4.4 9.4 4.4 Z" }, { role: "base", stroke: 1.5, d: "M18.4 3 L20.4 22.4" }, { role: "base", d: "M19.6 4.8 C15.8 1.6 11 0.8 6.4 2.4 C11.6 -0.4 18.6 -0.2 22.6 3.2 L22.2 5.2 Z" }, { role: "ink", d: "M6.4 10 C6.4 7.8 7.6 6.6 9.4 6.6 C11.2 6.6 12.4 7.8 12.4 10 C12.4 12.2 11 13.8 9.4 14.4 C7.8 13.8 6.4 12.2 6.4 10 Z" }, { role: "accent", d: "M7.4 10 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z M9.8 10 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z" }] },
    "void-imp": { kind: "monster", element: "dark", tier: 2, source: "original", names: { zh: "虛空小鬼", en: "Void Imp", ja: "虚空の小鬼", ko: "공허 임프" }, core: "round imp with stub horns, little bat wings and a barbed tail",
      layers: [{ role: "base", d: "M7 10.6 C7 7.4 9 5.8 12 5.8 C15 5.8 17 7.4 17 10.6 C17 14.6 15 17 12 17 C9 17 7 14.6 7 10.6 Z M8.2 7.8 L6.4 2.6 L10.8 6 Z M15.8 7.8 L17.6 2.6 L13.2 6 Z M7.2 12 L1 7.6 L1.6 12 L0.8 15 L3.6 14.4 L5 16.6 L7.8 14.6 Z M16.8 12 L23 7.6 L22.4 12 L23.2 15 L20.4 14.4 L19 16.6 L16.2 14.6 Z" }, { role: "base", stroke: 1.5, d: "M12 16.6 C12 20 14 21.4 17 20.6" }, { role: "base", d: "M16.4 18.4 L20.6 19.6 L17.6 23 Z" }, { role: "ink", d: "M8.6 9.8 L11.2 11 L10.4 12.2 L8.8 11.4 Z M15.4 9.8 L12.8 11 L13.6 12.2 L15.2 11.4 Z M9.4 13.4 Q12 16.6 14.6 13.4 Q12 14.4 9.4 13.4 Z" }] },
    "astra-wyrm": { kind: "monster", element: "light", tier: 5, source: "original", names: { zh: "星界巨龍", en: "Astra Wyrm", ja: "星界の巨竜", ko: "성계 거룡" }, core: "long dragon in an S-curve with a star held at its crest",
      layers: [{ role: "base", stroke: 3.6, d: "M14.6 7.4 C8 5.2 3.4 8.4 5 12 C6.6 15.4 18.4 12.6 19 17 C19.4 20.6 11.6 21.6 4.4 20.4" }, { role: "base", d: "M12.6 4.6 L13.4 1 L16 3.8 L23.2 7.2 L22.4 10 L17.4 11 L12.8 9.8 Z M5.4 18.4 L1 17.4 L2.6 20.4 L0.8 23 L5.6 22.4 Z" }, { role: "base", d: "M5.2 0.4 L6.2 2.8 L8.6 3.4 L6.2 4.2 L5.2 6.6 L4.2 4.2 L1.8 3.4 L4.2 2.8 Z" }, { role: "ink", d: "M16.6 6.6 a0.9 0.9 0 1 0 1.8 0 a0.9 0.9 0 1 0 -1.8 0 Z" }, { role: "ink", stroke: 0.9, d: "M18.6 9 L22.4 8.6 M8.4 12.6 L8.8 14.4 M13.6 12.8 L14 14.6 M11.4 19.4 V21.4 M15.6 18.6 L16.4 20.4" }] },
    "abyss-leviathan": { kind: "monster", element: "water", tier: 5, source: "original", names: { zh: "深淵利維坦", en: "Abyss Leviathan", ja: "深淵のリヴァイアサン", ko: "심연의 리바이어던" }, core: "whale with a huge open toothed jaw and a raised fluke",
      layers: [{ role: "base", d: "M1 8.4 C4 4.4 9 3.6 13 5.6 C16.4 7.4 18.4 9 19.8 8 L17 2.6 L20.6 4 L23.4 1.6 C23.8 7 23 12 20 15.6 C17 19.2 12.6 21 8 20.4 C5 20 2.6 18.6 1.6 16.4 L9.6 13.4 Z M11.4 18.8 L10 23 L15 19 Z" }, { role: "ink", d: "M9.4 8.4 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" }, { role: "accent", d: "M3 9.6 L4 12.4 L5.2 10.8 L6 13 L7.4 12 L7.4 13.4 L8.8 13 Z M3.6 15.6 L4.6 13.6 L5.8 14.8 L6.6 12.8 L7.6 14 Z" }, { role: "ink", stroke: 0.9, d: "M7 17.6 Q12 18.6 16 15.4" }] },
    "void-empress": { kind: "monster", element: "dark", tier: 5, source: "original", names: { zh: "虛空女皇", en: "Void Empress", ja: "虚空の女帝", ko: "공허의 여제" }, core: "crowned woman inside a great upturned crescent",
      layers: [{ role: "base", d: "M3.4 2 C-0.4 8.6 1.2 17.4 7.4 21 C10.4 22.8 13.6 22.8 16.6 21 C22.8 17.4 24.4 8.6 20.6 2 C21.4 9.4 19.4 14.6 15.4 17.4 C13.4 18.8 10.6 18.8 8.6 17.4 C4.6 14.6 2.6 9.4 3.4 2 Z" }, { role: "base", d: "M8 9.4 L7.4 3.6 L9.8 5.6 L12 1.6 L14.2 5.6 L16.6 3.6 L16 9.4 C16 12.8 14.4 15.2 12 16.4 C9.6 15.2 8 12.8 8 9.4 Z" }, { role: "ink", d: "M8.8 9.4 Q10.2 8.4 11.3 10 Q9.9 10.6 8.8 9.4 Z M15.2 9.4 Q13.8 8.4 12.7 10 Q14.1 10.6 15.2 9.4 Z M11 13 H13 L12 14.2 Z M8 6.8 H16 V7.6 H8 Z" }] },
    "ember-newt": { kind: "monster", element: "fire", tier: 1, source: "original", names: { zh: "熾焰蠑螈", en: "Ember Newt", ja: "熾炎のイモリ", ko: "작열 도롱뇽" }, core: "salamander from above, body bent like an S, four splayed legs",
      layers: [{ role: "base", d: "M15 6.4 C14 3.8 15.4 1.2 18 1.2 C20.6 1.2 22.2 3.6 21 6.2 C20 8 18 9.4 17 11.4 C16 13.8 17 15.4 15 17.4 C12.4 20 8 19 5.4 20.4 C3.8 21.2 2.8 22.2 2 23.4 C1 19.4 3.6 16.4 7 15.6 C9.6 15 11 14.6 11.6 12.4 C12.2 10 14.4 8.6 15 6.4 Z" }, { role: "base", stroke: 1.7, d: "M13.4 9.6 L9.4 8 L8.6 5 M9.4 8 L6.6 8.8 M17.4 10.4 L20.6 12.4 L23 11.4 M20.6 12.4 L21 15 M9.6 15.4 L7 12.4 L4 12.8 M14.4 17.4 L16.4 20.4 L19.6 20.4 M16.4 20.4 L15.4 23" }, { role: "ink", d: "M16 3.8 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z M18.8 4 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z" }, { role: "accent", d: "M16.6 7.4 L17.8 8 L16 10.2 Z M13.6 13 L15 13.4 L13.4 15.6 Z M8.6 17 L10.4 16.6 L9.4 18 Z" }] },
    "brook-nymph": { kind: "monster", element: "water", tier: 1, source: "original", names: { zh: "溪澗水妖", en: "Brook Nymph", ja: "渓流のニンフ", ko: "시냇물 님프" }, core: "long-haired figure rising from a ring of water",
      layers: [{ role: "base", d: "M12 1.4 C15.4 1.4 17.4 3.8 17.4 7 C17.4 10.4 18.8 12 20.4 13.2 C18.6 14.2 16.8 14 15.4 13.2 L16 18.4 H8 L8.6 13.2 C7.2 14 5.4 14.2 3.6 13.2 C5.2 12 6.6 10.4 6.6 7 C6.6 3.8 8.6 1.4 12 1.4 Z" }, { role: "base", d: "M1 19.4 a11 3.8 0 1 0 22 0 a11 3.8 0 1 0 -22 0 Z" }, { role: "ink", d: "M9 7.2 Q10.2 6.2 11.2 7.6 Q10 8.2 9 7.2 Z M15 7.2 Q13.8 6.2 12.8 7.6 Q14 8.2 15 7.2 Z M11.2 10 H12.8 L12 11 Z" }, { role: "ink", stroke: 1, d: "M4 19.6 Q8 21.8 12 20.2 Q16 18.8 20 20.4" }] },
    "gale-roc": { kind: "monster", element: "wood", tier: 4, source: "original", names: { zh: "烈風大鵬", en: "Gale Roc", ja: "烈風の大鵬", ko: "질풍 대붕" }, core: "giant raptor from below, straight wide wings with cut feathers, fan tail",
      layers: [{ role: "base", d: "M12 2.6 C13.6 2.6 14.6 4 14.4 6 L23.4 5 L22.6 8.4 L21 8.2 L20.6 11 L18.8 10.4 L18.2 12.8 L16.4 11.8 L14.4 13.6 L14 16 L17.4 21 L14.4 20.4 L12 22.6 L9.6 20.4 L6.6 21 L10 16 L9.6 13.6 L7.6 11.8 L5.8 12.8 L5.2 10.4 L3.4 11 L3 8.2 L1.4 8.4 L0.6 5 L9.6 6 C9.4 4 10.4 2.6 12 2.6 Z" }, { role: "ink", d: "M10.6 4.8 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z M12.2 4.8 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z M11.2 6 H12.8 L12 7.8 Z" }, { role: "ink", stroke: 0.9, d: "M4 7.2 L9.6 9 M20 7.2 L14.4 9 M12 16.6 V20.4 M10.6 17.4 L9.4 19.4 M13.4 17.4 L14.6 19.4" }] },
    "abyss-knight": { kind: "monster", element: "dark", tier: 4, source: "original", names: { zh: "深淵騎士", en: "Abyss Knight", ja: "深淵の騎士", ko: "심연의 기사" }, core: "armoured warhorse head in profile with a spiked mane and a brow spike",
      layers: [{ role: "base", d: "M10.4 4.8 L9.6 0.6 L13 3.4 L16.6 1.4 L16.4 4.8 L20.4 5 L18.8 8 L22.4 9.6 L19.6 11.8 L22.8 14.4 L19.4 15.6 L21 22.8 H8.4 C8.6 19.4 10.6 17.4 12 15.4 C10 15.2 8.8 15.6 7.6 16.8 L4.6 17.2 L2.6 14.6 L6.4 8.4 Z" }, { role: "base", d: "M7.6 8 L1.2 3 L9.4 5.2 Z" }, { role: "ink", d: "M8.8 8.4 L11.8 7.6 L11 9.8 Z M4.6 14 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z" }, { role: "ink", stroke: 1, d: "M12.4 5.4 L13.6 11 L8 13.4 M13.6 11 L16.6 14.4 M11.4 20 H18.4" }] },
    "chrono-wyrm": { kind: "monster", element: "light", tier: 5, source: "original", names: { zh: "時流巨龍", en: "Chrono Wyrm", ja: "時流の巨竜", ko: "시류 거룡" }, core: "spiked dragon bent into a ring, biting its tail, an hourglass inside",
      layers: [{ role: "base", stroke: 2.6, d: "M14.6 7 A7.2 7.2 0 1 1 7.4 8.2" }, { role: "base", d: "M8.4 10.2 L3.6 7.6 L4 4.6 L1.6 1.6 L6 2.8 L7.4 0.6 L9.4 3.2 L16.6 5 L15.6 7.6 L10.6 7.6 Z M17.6 7.2 L21.6 4.8 L20 9.6 Z M19.6 12 L23.8 13 L19.8 15.8 Z M18.6 17.6 L20.8 21.4 L15.6 20 Z M13.6 20.6 L11.4 23.8 L9.6 20.4 Z M7.4 19.4 L3 21 L4.8 16.6 Z M4.4 14.8 L0.4 13 L4.6 11.2 Z" }, { role: "base", d: "M9 9.6 H15 V10.8 L12.8 13.4 L15 16 V17.2 H9 V16 L11.2 13.4 L9 10.8 Z" }, { role: "ink", d: "M6.4 5 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z M10.4 16.2 H13.6 L12 14.4 Z" }] },
    "scarlet-empress": { kind: "monster", element: "fire", tier: 5, source: "original", names: { zh: "緋紅女皇", en: "Scarlet Empress", ja: "緋紅の女帝", ko: "진홍의 여제" }, core: "woman's bust: wide flame collar, two hair loops, tall flame headdress",
      layers: [{ role: "base", d: "M12 0.6 C13.6 2.4 14.4 4 14 5.8 C15.6 6.4 16.4 8 16.2 10 C16 12.6 14.8 14.4 13.4 15.2 L14 16.6 L22.8 13 C22 15 22.4 16.4 23.2 17.6 C21.6 18 20.6 19.2 20.6 22.8 H3.4 C3.4 19.2 2.4 18 0.8 17.6 C1.6 16.4 2 15 1.2 13 L10 16.6 L10.6 15.2 C9.2 14.4 8 12.6 7.8 10 C7.6 8 8.4 6.4 10 5.8 C9.6 4 10.4 2.4 12 0.6 Z" }, { role: "base", stroke: 1.7, d: "M8.6 7 C6.4 3.8 2.8 4.6 3.2 7.4 C3.6 9.8 6.6 9.8 8.2 8.8 M15.4 7 C17.6 3.8 21.2 4.6 20.8 7.4 C20.4 9.8 17.4 9.8 15.8 8.8" }, { role: "ink", d: "M9 9.6 Q10.2 8.6 11.2 10 Q10 10.6 9 9.6 Z M15 9.6 Q13.8 8.6 12.8 10 Q14 10.6 15 9.6 Z M11.2 12.6 H12.8 L12 13.6 Z" }, { role: "accent", d: "M12 2.8 L12.9 4.8 L12 6 L11.1 4.8 Z M10.6 18.2 H13.4 L12 21.4 Z" }] },

    "water-slime": { kind: "monster", element: "water", tier: 1, source: "original", names: { zh: "水史萊姆", en: "Water Slime", ja: "ウォータースライム", ko: "물 슬라임" }, core: "low dome of jelly with a puddled hem and two big eyes",
      layers: [{ role: "base", d: "M12 6 C16.8 6 19.6 9.6 20 14.6 C21.8 15.4 23 16.8 22.8 18.6 C22.6 20.6 20 20.2 18.6 20.4 C17 20.6 16.4 22 14.4 21.4 C12.8 21 11.6 21 10.2 21.6 C8.2 22.4 7.4 20.6 5.6 20.4 C4 20.2 1.4 20.6 1.2 18.6 C1 16.8 2.2 15.4 4 14.6 C4.4 9.6 7.2 6 12 6 Z" }, { role: "ink", d: "M7.6 13.8 a1.5 1.8 0 1 0 3 0 a1.5 1.8 0 1 0 -3 0 Z M13.4 13.8 a1.5 1.8 0 1 0 3 0 a1.5 1.8 0 1 0 -3 0 Z" }, { role: "ink", stroke: 1, d: "M10.4 17.4 Q12 18.6 13.6 17.4" }, { role: "accent", d: "M6.8 11 C7.2 9.2 8.4 8 10 7.6 C9.2 9 8.4 10 6.8 11 Z" }] },
    "moss-goblin": { kind: "monster", element: "wood", tier: 1, source: "original", names: { zh: "苔蘚哥布林", en: "Moss Goblin", ja: "苔ゴブリン", ko: "이끼 고블린" }, core: "wide head with very long side ears and a hooked nose",
      layers: [{ role: "base", d: "M7.2 9 C8 6.4 9.6 5.2 12 5.2 C14.4 5.2 16 6.4 16.8 9 L23.6 6.4 C23 11 20.4 13.6 17 14 C16.4 17.6 14.6 20 12 20.6 C9.4 20 7.6 17.6 7 14 C3.6 13.6 1 11 0.4 6.4 Z" }, { role: "base", stroke: 1.5, d: "M9.4 5.8 L8.4 2.8 M12 5.2 V2 M14.6 5.8 L15.6 2.8" }, { role: "ink", d: "M7.8 10 L11 11 L10.4 12.2 L8 11.6 Z M16.2 10 L13 11 L13.6 12.2 L16 11.6 Z M11.3 11.6 H12.7 L13.2 15 L12 16 L10.8 15 Z M9 16.6 H15 L14 18.2 H10 Z" }, { role: "accent", d: "M9.8 16.6 L10.4 17.8 L11 16.6 Z M13 16.6 L13.6 17.8 L14.2 16.6 Z" }] },
    "blaze-imp": { kind: "monster", element: "fire", tier: 1, source: "original", names: { zh: "熾焰小鬼", en: "Blaze Imp", ja: "熾炎の小鬼", ko: "작열 임프" }, core: "stocky imp whose whole head is a flame, arms raised",
      layers: [{ role: "base", d: "M12 0.6 C12.6 3 15 3.8 16.2 6.2 C16.6 5.4 16.6 4.6 16.4 3.8 C18.6 5.8 19 8.6 17.8 11 C17 12.6 15.8 13.4 14.6 13.8 L18.4 14.4 L20 10.6 L22.6 11.6 L20.4 17 L15.8 17 L16.8 23 H13.2 L12 19.6 L10.8 23 H7.2 L8.2 17 L3.6 17 L1.4 11.6 L4 10.6 L5.6 14.4 L9.4 13.8 C8.2 13.4 7 12.6 6.2 11 C5 8.6 5.6 6.4 7.4 4.8 C7.6 6 8 6.6 8.8 7 C8.8 4.4 11.2 3.4 12 0.6 Z" }, { role: "ink", d: "M8.6 9 L11.2 9.8 L10.6 11 L8.8 10.4 Z M15.4 9 L12.8 9.8 L13.4 11 L15.2 10.4 Z M10.2 12 H13.8 L12 13.2 Z" }] },
    "gloom-bat": { kind: "monster", element: "dark", tier: 1, source: "original", names: { zh: "幽暗蝙蝠", en: "Gloom Bat", ja: "幽闇の蝙蝠", ko: "어둠 박쥐" }, core: "bat with arched scalloped wings and tall ears",
      layers: [{ role: "base", d: "M9.6 8.6 L9 4 L11.2 6.4 H12.8 L15 4 L14.4 8.6 C16.4 6.2 19.4 5.4 22.6 7 C23.8 10.4 23.6 14.6 22 18.4 C21 15.8 19.4 15 17.8 16.6 C16.8 14.8 15.2 15 14.4 16.8 L12 20 L9.6 16.8 C8.8 15 7.2 14.8 6.2 16.6 C4.6 15 3 15.8 2 18.4 C0.4 14.6 0.2 10.4 1.4 7 C4.6 5.4 7.6 6.2 9.6 8.6 Z" }, { role: "ink", d: "M10 9.6 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z M12.4 9.6 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z" }, { role: "ink", stroke: 0.9, d: "M9 10.4 L2.8 8.4 M8.8 11.6 L6 15.4 M15 10.4 L21.2 8.4 M15.2 11.6 L18 15.4" }, { role: "accent", d: "M11 12 L11.5 13.6 L12 12 Z M12 12 L12.5 13.6 L13 12 Z" }] },
    "frost-wolf": { kind: "monster", element: "water", tier: 2, source: "original", names: { zh: "霜狼", en: "Frost Wolf", ja: "霜の狼", ko: "서리늑대" }, core: "wolf face, tall ears, ice spikes for cheek fur, long muzzle",
      layers: [{ role: "base", d: "M4.6 0.8 L9 5.6 H15 L19.4 0.8 L19.8 7.6 L23.4 9.4 L20.2 11.4 L22.4 15 L18.8 15 L19 18.8 L15.4 17.8 L14.4 21.4 L12 23.2 L9.6 21.4 L8.6 17.8 L5 18.8 L5.2 15 L1.6 15 L3.8 11.4 L0.6 9.4 L4.2 7.6 Z" }, { role: "ink", d: "M7.2 10 L10.6 11.6 L9.8 13 L7.6 12 Z M16.8 10 L13.4 11.6 L14.2 13 L16.4 12 Z M10.2 18.4 H13.8 L12 20.6 Z" }, { role: "accent", d: "M6 4 L8 6.6 L6 8 Z M18 4 L16 6.6 L18 8 Z" }] },
    "thorn-treant": { kind: "monster", element: "wood", tier: 3, source: "original", names: { zh: "荊棘樹人", en: "Thorn Treant", ja: "茨の樹人", ko: "가시 나무인간" }, core: "leafless trunk giant: forked thorny branches for arms, hollow face",
      layers: [{ role: "base", d: "M9 8 L9.6 4.6 L12 7 L14.4 3.6 L15 8 L16 14 L15.6 18.4 L19 22.8 H14.4 L12 20.6 L9.6 22.8 H5 L8.4 18.4 L8 14 Z" }, { role: "base", stroke: 2, d: "M8.8 13 L4 10.6 L1.6 5.4 M4 10.6 L1 12.4 M4 10.6 L5.4 5 M15.2 13 L20 10.6 L22.4 5.4 M20 10.6 L23 12.4 M20 10.6 L18.6 5" }, { role: "ink", d: "M9.6 10.4 L11.4 11.2 L11 12.8 L9.6 12 Z M14.4 10.4 L12.6 11.2 L13 12.8 L14.4 12 Z M10.6 14.6 H13.4 L13 17.2 H11 Z" }] },
    "dawn-paladin": { kind: "monster", element: "light", tier: 3, source: "original", names: { zh: "黎明聖騎士", en: "Dawn Paladin", ja: "黎明の聖騎士", ko: "여명의 성기사" }, core: "helmet behind a great kite shield marked with a rising sun, mace raised",
      layers: [{ role: "base", d: "M4.4 8.6 H17 V14.4 C17 18.6 14.4 21.4 10.7 23.2 C7 21.4 4.4 18.6 4.4 14.4 Z M6.8 7.6 C6.8 4 8.2 2 10.7 2 C13.2 2 14.6 4 14.6 7.6 Z" }, { role: "base", stroke: 1.8, d: "M19.8 20.4 V8" }, { role: "base", d: "M17.2 4.6 L19.8 1.6 L22.4 4.6 L22 8 H17.6 Z" }, { role: "ink", d: "M8 4.8 H13.4 V6 H8 Z" }, { role: "ink", stroke: 1.1, d: "M7 16 H14.4 M8.4 16 A2.3 2.3 0 0 1 13 16 M10.7 12.2 V10.6 M7.4 13.2 L6.4 12 M14 13.2 L15 12" }] },
    "void-demon": { kind: "monster", element: "dark", tier: 3, source: "original", names: { zh: "虛空惡魔", en: "Void Demon", ja: "虚空の悪魔", ko: "공허의 악마" }, core: "one huge floating eye trailing five tentacles",
      layers: [{ role: "base", d: "M3.4 9.6 a8.6 8.2 0 1 0 17.2 0 a8.6 8.2 0 1 0 -17.2 0 Z" }, { role: "base", stroke: 1.9, d: "M6.4 15.6 C6.6 18.6 3.6 18.6 3.4 21.6 M9.2 17 C9.6 19.4 7.6 20.6 8.2 23 M12 17.4 V22.8 M14.8 17 C14.4 19.4 16.4 20.6 15.8 23 M17.6 15.6 C17.4 18.6 20.4 18.6 20.6 21.6" }, { role: "accent", d: "M5.4 9.6 Q12 3.4 18.6 9.6 Q12 15.8 5.4 9.6 Z" }, { role: "ink", d: "M9.4 9.6 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 Z" }] },
    "rift-golem": { kind: "monster", element: "dark", tier: 4, source: "original", names: { zh: "裂空魔像", en: "Rift Golem", ja: "裂空ゴーレム", ko: "균열 골렘" }, core: "tall slab idol split by a crack of light, two loose stone hands floating beside it",
      layers: [{ role: "base", d: "M7.4 2.4 L10.6 0.8 L10 5 L11.8 8 L9.8 12 L11.6 16 L10 23.2 H6.6 L6 14 Z M12.4 1 L16.8 2.6 L18 14 L17.4 23.2 H12 L13.6 16 L11.8 12 L13.8 8 L12 5 Z M0.8 11 L3.8 9.6 L4.6 14 L3.6 18 L0.6 16.6 Z M23.2 11 L20.2 9.6 L19.4 14 L20.4 18 L23.4 16.6 Z" }, { role: "ink", d: "M7.4 7 L9.6 7.8 L9 9.6 L7.2 9 Z M16.8 7 L14.9 7.8 L15.2 9.6 L17 9 Z" }, { role: "ink", stroke: 1, d: "M7.4 13.4 L9 13 M15 13 L16.8 13.4" }] },
    "abyss-dragon": { kind: "monster", element: "dark", tier: 5, source: "original", boss: true, names: { zh: "深淵魔龍", en: "Abyss Dragon", ja: "深淵の魔竜", ko: "심연의 마룡" }, core: "horned dragon head between two torn wings that fill the frame",
      layers: [{ role: "base", d: "M9 9.4 C6.6 5 3.6 2.4 0.6 1.4 C1.4 5 0.6 9 0.8 13.6 L3.4 11.8 L4 16.8 L6.6 14 L8 18 L9.4 14 Z M15 9.4 C17.4 5 20.4 2.4 23.4 1.4 C22.6 5 23.4 9 23.2 13.6 L20.6 11.8 L20 16.8 L17.4 14 L16 18 L14.6 14 Z" }, { role: "base", d: "M8.6 10.6 L7.2 3.4 L10.8 7.4 H13.2 L16.8 3.4 L15.4 10.6 L15 14.4 L13.8 20.4 L12 22.8 L10.2 20.4 L9 14.4 Z" }, { role: "ink", d: "M9.4 11 L11.4 12.4 L10.8 13.4 L9.4 12.6 Z M14.6 11 L12.6 12.4 L13.2 13.4 L14.6 12.6 Z M10.8 18.6 a0.5 0.5 0 1 0 1 0 a0.5 0.5 0 1 0 -1 0 Z M12.2 18.6 a0.5 0.5 0 1 0 1 0 a0.5 0.5 0 1 0 -1 0 Z" }, { role: "ink", stroke: 0.9, d: "M2.4 4.6 L7.8 12 M21.6 4.6 L16.2 12" }] },

    kaiming: { kind: "monster", element: "metal", tier: 4, source: "shanhaijing", names: { zh: "開明獸", en: "Kaiming", ja: "開明獣", ko: "개명수" }, core: "one broad tiger face under an arch of eight small human heads",
      layers: [{ role: "base", d: kaimingHeads.join(" ") }, { role: "base", d: "M5.6 15 L5.8 10.4 L8.6 11.4 C10.6 10.4 13.4 10.4 15.4 11.4 L18.2 10.4 L18.4 15 C18.4 19.8 15.6 22.8 12 22.8 C8.4 22.8 5.6 19.8 5.6 15 Z" }, { role: "ink", d: kaimingEyes.join(" ") + " M8 15 Q9.4 13.8 10.8 15.6 Q9.2 16.4 8 15 Z M16 15 Q14.6 13.8 13.2 15.6 Q14.8 16.4 16 15 Z M10.8 18 H13.2 L12 19.4 Z" }, { role: "ink", stroke: 0.9, d: "M10.4 12.6 H13.6 M6.4 17.6 L8.2 18 M17.6 17.6 L15.8 18" }] },
    jiuweihu: { kind: "monster", element: "fire", tier: 3, source: "shanhaijing", names: { zh: "九尾狐", en: "Nine-tailed Fox", ja: "九尾の狐", ko: "구미호" }, core: "whole fox sitting in profile, nine separate tails fanned behind",
      layers: [{ role: "base", d: jiuweiTails.join(" ") }, { role: "base", d: "M0.8 12 L4.6 9.6 L4.6 5.8 L7 7.6 L9.2 6 L9.6 10.6 C11.4 12.4 12.8 14.4 13 17 C13.2 19 13 21 12.6 22.8 H4.4 L5.6 20.2 C4.8 17.8 4.8 15.6 5.4 13.6 C3.6 13.8 2 13.4 0.8 12 Z" }, { role: "ink", d: "M5.4 10 a0.8 0.8 0 1 0 1.6 0 a0.8 0.8 0 1 0 -1.6 0 Z" }, { role: "ink", stroke: 0.9, d: "M8.6 16.6 C10.4 17.6 10.8 19.6 10.2 21.6" }] },
    xingtian: { kind: "monster", element: "earth", tier: 4, source: "shanhaijing", names: { zh: "刑天", en: "Xingtian", ja: "刑天", ko: "형천" }, core: "headless giant, eyes on the chest and mouth at the navel, great axe and round shield",
      layers: [{ role: "base", d: "M6.4 9.4 H16.4 L17 13 L15.6 17.4 L16.6 23 H12.8 L11.4 19.8 L10 23 H6.2 L7.2 17.4 L5.8 13 Z" }, { role: "base", stroke: 2.2, d: "M7 10.6 L4 13.4 M16 10.6 L19.6 11.4" }, { role: "base", stroke: 1.6, d: "M19.8 1.6 V20" }, { role: "base", d: "M19.8 3.4 C17.8 3.2 16.4 2.2 15.4 0.6 C13.8 3.6 13.8 5.8 15.4 8.6 C16.4 7 17.8 6.2 19.8 6 Z M19.8 3.4 L23.4 1.6 V7.8 L19.8 6 Z M0.4 14.6 a3.1 4 0 1 0 6.2 0 a3.1 4 0 1 0 -6.2 0 Z" }, { role: "ink", d: "M7.6 11.8 Q9.2 10.6 10.6 12.4 Q9 13.4 7.6 11.8 Z M15.2 11.8 Q13.6 10.6 12.2 12.4 Q13.8 13.4 15.2 11.8 Z M8.8 15 H14 L13 17.2 H9.8 Z" }, { role: "accent", d: "M9.8 15 L10.4 16.2 L11 15 Z M11.8 15 L12.4 16.2 L13 15 Z" }] },
    yingzhao: { kind: "monster", element: "wood", tier: 3, source: "shanhaijing", names: { zh: "英招", en: "Yingzhao", ja: "英招", ko: "영초" }, core: "striped horse body with a human head and one raised bird wing",
      layers: [{ role: "base", d: "M2.6 5.4 a2.9 3.1 0 1 0 5.8 0 a2.9 3.1 0 1 0 -5.8 0 Z M4.6 8 L8 7.4 C8.6 9.6 9.6 10.6 11.6 10.8 H17.4 C19.6 10.8 20.6 12.4 20.4 14.6 L21 22.8 H18.4 L17.2 17.4 H10.4 L9.8 22.8 H7.2 L6.6 16 C5.2 13.6 4.6 11 4.6 8 Z" }, { role: "base", d: "M10.2 11.4 C10 6.6 13.6 2.6 20.8 1.2 C20.4 3 19.6 4 18.8 4.6 C20 4.6 20.8 4.4 21.6 4 C20.8 6.2 19.4 7.2 18 7.6 C18.8 7.8 19.6 7.8 20.2 7.6 C18.8 10.4 15.6 11.6 10.2 11.4 Z" }, { role: "base", stroke: 1.7, d: "M20.2 12.6 C22 13.4 22.8 15.4 22.4 18" }, { role: "ink", d: "M3.6 5.2 a0.6 0.6 0 1 0 1.2 0 a0.6 0.6 0 1 0 -1.2 0 Z" }, { role: "ink", stroke: 0.9, d: "M12 13 V15.8 M14.4 13 V15.8 M16.8 13 V15.8 M12.6 9 L17 5" }] },
    kun: { kind: "monster", element: "water", tier: 5, source: "original", names: { zh: "鯤", en: "Kun", ja: "鯤", ko: "곤" }, core: "giant fish from above with fins already opening into wings",
      layers: [{ role: "base", d: "M12 1 C15 3 16 6 16 9 L23.4 12.4 C21.6 15.6 18.4 16 15.2 14.4 C14.8 16.4 14 17.8 13.2 19 L17.6 23 L12 21.8 L6.4 23 L10.8 19 C10 17.8 9.2 16.4 8.8 14.4 C5.6 16 2.4 15.6 0.6 12.4 L8 9 C8 6 9 3 12 1 Z" }, { role: "ink", d: "M9.4 6.4 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z M13.2 6.4 a0.7 0.7 0 1 0 1.4 0 a0.7 0.7 0 1 0 -1.4 0 Z" }, { role: "ink", stroke: 0.9, d: "M12 9.4 V18 M3.4 12.8 L8.6 11.4 M20.6 12.8 L15.4 11.4 M10.2 10.8 Q12 12 13.8 10.8 M10.4 13.6 Q12 14.8 13.6 13.6" }] },

    /* Night Hunt's own line signs (2027-01-02): weapons, flasks, warnings. Where the dictionary had the meaning already, the game uses that id
     * (leaf -> elem-wood, drop -> elem-water, hex -> elem-metal, mount -> elem-earth, moon -> night, herb -> res-herb, spark -> act-skill, book -> album). */
    chevup: { kind: "ui", source: "nighthunt", names: { zh: "升級", en: "Level up", ja: "レベルアップ", ko: "레벨 업" }, core: "two stacked chevrons pointing up",
      layers: [{ role: "base", stroke: 2, d: "M5 15l7-7 7 7 M5 20l7-7 7 7" }] },
    pouchbig: { kind: "ui", source: "nighthunt", names: { zh: "大血包", en: "Large heal pouch", ja: "大きな回復袋", ko: "큰 회복 주머니" }, core: "satchel with a plus on its face",
      layers: [{ role: "base", stroke: 2, d: "M5 6 H19 A2 2 0 0 1 21 8 V18 A2 2 0 0 1 19 20 H5 A2 2 0 0 1 3 18 V8 A2 2 0 0 1 5 6 Z M9 6V5a3 3 0 0 1 6 0v1 M12 10v7M8.5 13.5h7" }] },
    bomb: { kind: "ui", source: "nighthunt", names: { zh: "震天雷", en: "Bomb", ja: "爆弾", ko: "폭탄" }, core: "round bomb with a lit fuse",
      layers: [{ role: "base", stroke: 2, d: "M4.5 14.5 A6.5 6.5 0 1 0 17.5 14.5 A6.5 6.5 0 1 0 4.5 14.5 Z M14.5 9L17 5.5 M19.5 2.8l-.8 2M21 5.6l-2.2.7M20.6 9.4l-2.4-.6" }] },
    flaskfire: { kind: "ui", source: "nighthunt", names: { zh: "火瓶", en: "Fire flask", ja: "火の瓶", ko: "불 플라스크" }, core: "conical flask with a flame inside",
      layers: [{ role: "base", stroke: 2, d: "M10 3h4M10.5 3v4.8L5.8 17a2.4 2.4 0 0 0 2.1 3.5h8.2a2.4 2.4 0 0 0 2.1-3.5L13.5 7.8V3 M12 11.5c.9 1.6-1.3 2.2-1.3 3.7a1.9 1.9 0 0 0 3.8 0c0-1.5-1.9-2.1-2.5-3.7z" }] },
    flaskwater: { kind: "ui", source: "nighthunt", names: { zh: "水瓶", en: "Water flask", ja: "水の瓶", ko: "물 플라스크" }, core: "conical flask with a drop inside",
      layers: [{ role: "base", stroke: 2, d: "M10 3h4M10.5 3v4.8L5.8 17a2.4 2.4 0 0 0 2.1 3.5h8.2a2.4 2.4 0 0 0 2.1-3.5L13.5 7.8V3 M12 11c1.1 1.5 1.9 2.5 1.9 3.6a1.9 1.9 0 1 1-3.8 0c0-1.1.8-2.1 1.9-3.6z" }] },
    flaskmetal: { kind: "ui", source: "nighthunt", names: { zh: "金瓶", en: "Metal flask", ja: "金の瓶", ko: "쇠 플라스크" }, core: "conical flask with a jagged shard inside",
      layers: [{ role: "base", stroke: 2, d: "M10 3h4M10.5 3v4.8L5.8 17a2.4 2.4 0 0 0 2.1 3.5h8.2a2.4 2.4 0 0 0 2.1-3.5L13.5 7.8V3 M9.5 11l2.8 2.8-2 2.4 2.8 2.3" }] },
    frostbomb: { kind: "ui", source: "nighthunt", names: { zh: "霜爆", en: "Frost bomb", ja: "霜爆弾", ko: "서리 폭탄" }, core: "ball with a six-armed frost crystal inside",
      layers: [{ role: "base", stroke: 2, d: "M4.5 12 A7.5 7.5 0 1 0 19.5 12 A7.5 7.5 0 1 0 4.5 12 Z M12 7v10M7.7 9.5l8.6 5M15.3 9.5l-8.6 5" }] },
    tonic: { kind: "ui", source: "nighthunt", names: { zh: "疾風釀", en: "Tonic", ja: "強壮薬", ko: "강장제" }, core: "tall bottle with two speed lines",
      layers: [{ role: "base", stroke: 2, d: "M10 2.8h4M10 2.8v4L7.8 10v9.2A1.8 1.8 0 0 0 9.6 21h4.8a1.8 1.8 0 0 0 1.8-1.8V10L14 6.8v-4 M2.5 9.5H6M2 13.5h3.8" }] },
    talisman: { kind: "ui", source: "nighthunt", names: { zh: "符", en: "Talisman", ja: "護符", ko: "부적" }, core: "upright paper slip with a crossed seal",
      layers: [{ role: "base", stroke: 2, d: "M8 3 H16 A1 1 0 0 1 17 4 V20 A1 1 0 0 1 16 21 H8 A1 1 0 0 1 7 20 V4 A1 1 0 0 1 8 3 Z M12 7.5v7M9.2 11h5.6M10 8.6l4 4.6M14 8.6l-4 4.6" }] },
    sword: { kind: "ui", source: "nighthunt", names: { zh: "劍", en: "Sword", ja: "剣", ko: "검" }, core: "upright sword, point up, with a crossguard and pommel",
      layers: [{ role: "base", stroke: 2, d: "M10 6l2-3.5L14 6v7.5h-4z M6.5 15.5h11M12 15.5V19 M10.9 20.6 A1.1 1.1 0 1 0 13.1 20.6 A1.1 1.1 0 1 0 10.9 20.6 Z" }] },
    mist: { kind: "ui", source: "nighthunt", names: { zh: "毒霧", en: "Poison mist", ja: "毒霧", ko: "독안개" }, core: "cloud with three falling dots",
      layers: [{ role: "base", stroke: 2, d: "M7 15a4.2 4.2 0 1 1 .6-8.35A5.4 5.4 0 0 1 18 8.6 3.6 3.6 0 0 1 17.4 15z" }, { role: "base", d: "M7.4 19.5 A0.6 0.6 0 1 0 8.6 19.5 A0.6 0.6 0 1 0 7.4 19.5 Z M11.4 20.6 A0.6 0.6 0 1 0 12.6 20.6 A0.6 0.6 0 1 0 11.4 20.6 Z M15.4 19.5 A0.6 0.6 0 1 0 16.6 19.5 A0.6 0.6 0 1 0 15.4 19.5 Z" }] },
    pill: { kind: "ui", source: "nighthunt", names: { zh: "還魂丹", en: "Revive pill", ja: "復活の丹", ko: "부활 환약" }, core: "small round pill in a broken ring",
      layers: [{ role: "base", stroke: 2, d: "M8.6 12 A3.4 3.4 0 1 0 15.4 12 A3.4 3.4 0 1 0 8.6 12 Z M19.64 14.36 A8 8 0 0 1 14.14 19.71 M9.64 19.64 A8 8 0 0 1 4.29 14.14 M4.36 9.64 A8 8 0 0 1 9.86 4.29 M14.36 4.36 A8 8 0 0 1 19.71 9.86" }] },
    gem: { kind: "ui", source: "nighthunt", names: { zh: "玉碎", en: "Jade shard", ja: "玉のかけら", ko: "옥 조각" }, core: "broken jade shard with two fracture lines, never a cut diamond",
      layers: [{ role: "base", stroke: 2, d: "M13.5 2.5L18.5 9.5 16.5 19.5 9 21.5 5.5 13z M13.5 2.5L11.5 13.5 16.5 19.5M5.5 13l6 .5" }] },
    unlock: { kind: "ui", source: "nighthunt", names: { zh: "已解鎖", en: "Unlocked", ja: "解放済み", ko: "잠금 해제" }, core: "padlock with its shackle swung open",
      layers: [{ role: "base", stroke: 2, d: "M6.5 10.5 H17.5 A1.5 1.5 0 0 1 19 12 V19 A1.5 1.5 0 0 1 17.5 20.5 H6.5 A1.5 1.5 0 0 1 5 19 V12 A1.5 1.5 0 0 1 6.5 10.5 Z M8 10.5V6.5a4 4 0 0 1 7.6-1.7M12 14.5v2.5" }] },
    reroll: { kind: "ui", source: "nighthunt", names: { zh: "重擲", en: "Reroll", ja: "引き直し", ko: "다시 뽑기" }, core: "two arrows passing in opposite directions",
      layers: [{ role: "base", stroke: 2, d: "M4 9.5h13M13.5 5.5l4 4-4 4 M20 15.5H7M10.5 11.5l-4 4 4 4" }] },
    stun: { kind: "ui", source: "nighthunt", names: { zh: "暈眩", en: "Stunned", ja: "気絶", ko: "기절" }, core: "dizzy spiral with four short marks round it",
      layers: [{ role: "base", stroke: 2, d: "M12 12a2.4 2.4 0 1 1 2.4 2.4A5 5 0 1 1 17 8.6 M4 4.5l1.8 1.8M20 4l-1.8 1.8M4.5 20l1.8-1.8M20 20.5l-1.8-1.8" }] },
    thorn: { kind: "ui", source: "nighthunt", names: { zh: "反傷", en: "Reflect damage", ja: "棘の反射", ko: "가시 반사" }, core: "small ball with eight long spikes",
      layers: [{ role: "base", stroke: 2, d: "M8 12 A4 4 0 1 0 16 12 A4 4 0 1 0 8 12 Z M12 8V2.500M12 16v5.500M8 12H2.500M16 12h5.500M9.200 9.200L5.300 5.300M14.800 14.800l3.900 3.900M14.800 9.200l3.900-3.900M9.200 14.800l-3.900 3.900" }] },
    range: { kind: "ui", source: "nighthunt", names: { zh: "範圍", en: "Range", ja: "射程", ko: "사거리" }, core: "arc swept from a point to an arrowhead",
      layers: [{ role: "base", stroke: 2, d: "M4 20a11 11 0 0 1 16-13 M20 3v4h-4" }, { role: "base", d: "M2.6 20 A1.4 1.4 0 1 0 5.4 20 A1.4 1.4 0 1 0 2.6 20 Z" }] },
    weight: { kind: "ui", source: "nighthunt", names: { zh: "負重", en: "Weight", ja: "重量", ko: "무게" }, core: "weight block with a ring handle",
      layers: [{ role: "base", stroke: 2, d: "M8.5 7.5a3.5 3.5 0 0 1 7 0 M6 7.5 H18 A2 2 0 0 1 20 9.5 V18 A2 2 0 0 1 18 20 H6 A2 2 0 0 1 4 18 V9.5 A2 2 0 0 1 6 7.5 Z M4 12h16" }] },
    spear: { kind: "ui", source: "nighthunt", names: { zh: "槍", en: "Spear", ja: "槍", ko: "창" }, core: "long vertical shaft with a leaf point",
      layers: [{ role: "base", stroke: 2, d: "M12 2.5l2.2 4.5H9.8z M12 7v14.5" }] },
    dart: { kind: "ui", source: "nighthunt", names: { zh: "鏢", en: "Dart", ja: "手裏剣", ko: "표창" }, core: "fletched dart flying up-right",
      layers: [{ role: "base", stroke: 2, d: "M4 20L16.5 7.5 M13 4l7 7-4.5 1L14 8z M4 20l1-5 4 4z" }] },
    chain: { kind: "ui", source: "nighthunt", names: { zh: "鏈", en: "Chain", ja: "鎖", ko: "사슬" }, core: "two links joined on the diagonal",
      layers: [{ role: "base", stroke: 2, d: "M9.5 14.5l-2.3 2.3a3.4 3.4 0 0 1-4.8-4.8l2.3-2.3 M14.5 9.5l2.3-2.3a3.4 3.4 0 0 1 4.8 4.8l-2.3 2.3 M8.5 15.5l7-7" }] },
    wheel: { kind: "ui", source: "nighthunt", names: { zh: "輪", en: "Wheel blade", ja: "輪刃", ko: "륜" }, core: "wheel with a hub and four spokes",
      layers: [{ role: "base", stroke: 2, d: "M3.5 12 A8.5 8.5 0 1 0 20.5 12 A8.5 8.5 0 1 0 3.5 12 Z M9.6 12 A2.4 2.4 0 1 0 14.4 12 A2.4 2.4 0 1 0 9.6 12 Z M12 3.5v6M12 14.5v6M3.5 12h6M14.5 12h6" }] },
    drum: { kind: "ui", source: "nighthunt", names: { zh: "鼓", en: "Drum", ja: "太鼓", ko: "북" }, core: "drum with two sticks over the skin",
      layers: [{ role: "base", stroke: 2, d: "M4.5 6 A7.5 2.8 0 1 0 19.5 6 A7.5 2.8 0 1 0 4.5 6 Z M4.5 6v11c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8V6 M15 2.8l4.5 4M9 2.8L4.5 6.8" }] },
    lantern: { kind: "ui", source: "nighthunt", names: { zh: "燈", en: "Lantern", ja: "提灯", ko: "등불" }, core: "hanging lantern with a small flame",
      layers: [{ role: "base", stroke: 2, d: "M9 3.5h6M12 3.5V6 M7.5 6h9l1.5 4-1.5 8h-9L6 10z M12 10.5a2 2 0 0 1 0 4" }] },
    target: { kind: "ui", source: "nighthunt", names: { zh: "鎖定", en: "Target", ja: "標的", ko: "표적" }, core: "bullseye, two rings and a dot",
      layers: [{ role: "base", stroke: 2, d: "M3.5 12 A8.5 8.5 0 1 0 20.5 12 A8.5 8.5 0 1 0 3.5 12 Z M7.2 12 A4.8 4.8 0 1 0 16.8 12 A4.8 4.8 0 1 0 7.2 12 Z" }, { role: "base", d: "M10.7 12 A1.3 1.3 0 1 0 13.3 12 A1.3 1.3 0 1 0 10.7 12 Z" }] },
    orbit: { kind: "ui", source: "nighthunt", names: { zh: "環繞", en: "Orbit", ja: "周回", ko: "궤도" }, core: "body with a tilted orbit round it",
      layers: [{ role: "base", stroke: 2, d: "M9 12 A3 3 0 1 0 15 12 A3 3 0 1 0 9 12 Z M3.32 15.86 A9.5 4.2 -24 1 0 20.68 8.14 A9.5 4.2 -24 1 0 3.32 15.86 Z" }] },
    pulse: { kind: "ui", source: "nighthunt", names: { zh: "脈衝", en: "Pulse", ja: "波動", ko: "파동" }, core: "flat line with one sharp beat",
      layers: [{ role: "base", stroke: 2, d: "M3 12h4.5l2-6 3.5 11 2.2-5H21" }] },
    ground: { kind: "ui", source: "nighthunt", names: { zh: "地效", en: "Ground effect", ja: "地面効果", ko: "지면 효과" }, core: "dome on the ground with an arrow bursting up",
      layers: [{ role: "base", stroke: 2, d: "M3 19.5h18 M6 19.5a6 6 0 0 1 12 0 M12 8V4M9 5.5L12 3l3 2.5" }] },
    arrow: { kind: "ui", source: "nighthunt", names: { zh: "投射", en: "Projectile", ja: "射出", ko: "투사체" }, core: "straight arrow pointing up-right",
      layers: [{ role: "base", stroke: 2, d: "M4 20L19 5 M10 5h9v9" }] },
    skull: { kind: "ui", source: "nighthunt", names: { zh: "死亡", en: "Death", ja: "死", ko: "죽음" }, core: "skull with two eye sockets and teeth",
      layers: [{ role: "base", stroke: 2, d: "M5 10 A7 7 0 1 0 19 10 A7 7 0 1 0 5 10 Z M9 20v-3.5M12 20.5V17M15 20v-3.5" }, { role: "base", d: "M8 10.5 A1.2 1.2 0 1 0 10.4 10.5 A1.2 1.2 0 1 0 8 10.5 Z M13.6 10.5 A1.2 1.2 0 1 0 16 10.5 A1.2 1.2 0 1 0 13.6 10.5 Z" }] },
    nodes: { kind: "ui", source: "nighthunt", names: { zh: "合併", en: "Combine", ja: "合成", ko: "합치기" }, core: "three linked circles in a triangle",
      layers: [{ role: "base", stroke: 2, d: "M9.6 5 A2.4 2.4 0 1 0 14.4 5 A2.4 2.4 0 1 0 9.6 5 Z M2.6 18 A2.4 2.4 0 1 0 7.4 18 A2.4 2.4 0 1 0 2.6 18 Z M16.6 18 A2.4 2.4 0 1 0 21.4 18 A2.4 2.4 0 1 0 16.6 18 Z M10.8 7L6.2 15.8M13.2 7l4.6 8.8M7.4 18h9.2" }] },

    /* ---------------- logic glyphs (shape is the rule; dictionary §九) ---------------- */
    "trace-s": { kind: "logic", source: "jadefall", names: { zh: "描跡S", en: "Trace S", ja: "Sをなぞる", ko: "S 그리기" }, core: "S trace polyline",
      logic: "trace-judge standard: the drawn stroke is scored against this exact polyline (judgeTrace); pass = the skill fires",
      layers: [{ role: "base", stroke: 2, d: "M17.3 2.4 L12.5 1 L7.2 2.4 L5.8 6.2 L7.2 10.1 L10.8 12.5 L15.1 14.4 L17.5 17.3 L16.3 20.9 L11.5 23 L6.2 21.6 L4.8 19.2" }] }
  };

  /* Identity traits of every monster: [form, temperament]. The same in every game. */
  var FORMS = {
    beast: { zh: "獸", en: "Beast", ja: "獣", ko: "짐승" }, bird: { zh: "羽族", en: "Bird", ja: "鳥", ko: "새" },
    serpent: { zh: "蛇形", en: "Serpent", ja: "蛇", ko: "뱀" }, dragon: { zh: "龍族", en: "Dragon", ja: "竜", ko: "용" },
    shell: { zh: "甲族", en: "Shelled", ja: "甲羅", ko: "갑각" }, fish: { zh: "鱗族", en: "Fish", ja: "魚", ko: "물고기" },
    humanoid: { zh: "人形", en: "Humanoid", ja: "人型", ko: "인간형" }, spirit: { zh: "靈體", en: "Spirit", ja: "霊体", ko: "영체" },
    plant: { zh: "草木", en: "Plant", ja: "草木", ko: "초목" }, construct: { zh: "造物", en: "Construct", ja: "造物", ko: "피조물" }
  };
  var TEMPERS = {
    fierce: { zh: "兇猛", en: "Fierce", ja: "獰猛", ko: "사나움" }, greedy: { zh: "貪食", en: "Greedy", ja: "貪欲", ko: "탐욕" },
    sly: { zh: "狡黠", en: "Sly", ja: "狡猾", ko: "교활" }, steadfast: { zh: "沉穩", en: "Steadfast", ja: "沈着", ko: "침착" },
    playful: { zh: "頑皮", en: "Playful", ja: "悪戯好き", ko: "장난꾸러기" }, gentle: { zh: "溫和", en: "Gentle", ja: "温和", ko: "온화" },
    proud: { zh: "孤高", en: "Proud", ja: "孤高", ko: "고고함" }, eerie: { zh: "詭異", en: "Eerie", ja: "不気味", ko: "기괴함" }
  };
  var TRAITS = {
    neko: ["beast", "playful"], kappa: ["humanoid", "playful"], tengu: ["humanoid", "proud"], oni: ["humanoid", "fierce"], tamamo: ["beast", "sly"],
    orochi: ["serpent", "greedy"], qiongqi: ["beast", "fierce"], bifang: ["bird", "proud"], xuangui: ["shell", "gentle"], taotie: ["beast", "greedy"],
    dijiang: ["spirit", "playful"], luwu: ["beast", "steadfast"], hakutaku: ["beast", "gentle"], genbu: ["shell", "steadfast"], houou: ["bird", "gentle"],
    kirin: ["beast", "gentle"], seiryu: ["dragon", "proud"], ishioni: ["construct", "steadfast"],
    "ember-drake": ["dragon", "fierce"], "magma-golem": ["construct", "steadfast"], "cinder-fox": ["beast", "sly"], "tide-serpent": ["serpent", "proud"],
    "frost-sprite": ["spirit", "gentle"], "reef-turtle": ["shell", "steadfast"], "forest-guardian": ["plant", "steadfast"], "vine-dryad": ["plant", "gentle"],
    "dawn-knight": ["humanoid", "proud"], "sun-phoenix": ["bird", "proud"], "night-reaper": ["spirit", "eerie"], "void-imp": ["spirit", "playful"],
    "astra-wyrm": ["dragon", "proud"], "abyss-leviathan": ["fish", "greedy"], "void-empress": ["humanoid", "eerie"], "ember-newt": ["beast", "playful"],
    "brook-nymph": ["spirit", "gentle"], "gale-roc": ["bird", "fierce"], "abyss-knight": ["beast", "fierce"], "chrono-wyrm": ["dragon", "eerie"],
    "scarlet-empress": ["humanoid", "proud"], "water-slime": ["spirit", "playful"], "moss-goblin": ["humanoid", "greedy"], "blaze-imp": ["spirit", "fierce"],
    "gloom-bat": ["beast", "sly"], "frost-wolf": ["beast", "fierce"], "thorn-treant": ["plant", "fierce"], "dawn-paladin": ["humanoid", "steadfast"],
    "void-demon": ["spirit", "eerie"], "abyss-dragon": ["dragon", "fierce"], "rift-golem": ["construct", "eerie"],
    kaiming: ["beast", "steadfast"], jiuweihu: ["beast", "sly"], xingtian: ["humanoid", "fierce"], yingzhao: ["beast", "proud"], kun: ["fish", "gentle"]
  };
  /* Other ids games use for a beast that is already here: one beast, one id. resolve("qilin") -> "kirin". */
  var ALIASES = { bakeneko: "neko", yamata: "orochi", fenghuang: "houou", baize: "hakutaku", qilin: "kirin", qinglong: "seiryu", xuanwu: "genbu", jiuwei: "jiuweihu" };

  /* Expression layer, the register of looks: one row = one way one game draws a list of beasts.
   *   art "lib" = the game draws this lib's shape with `render`; "own" = the game keeps its own picture of the same identity
   *   (pixel sprite, portrait), which must keep the `core` marks. `px` = smallest and largest size on screen.
   * A new look is added here before it ships; fleet-check.js compares the rows with the live games. */
  var ORBFALL_CAST = ["ember-drake", "magma-golem", "cinder-fox", "tide-serpent", "frost-sprite", "reef-turtle", "forest-guardian", "vine-dryad", "dawn-knight", "sun-phoenix",
    "night-reaper", "void-imp", "astra-wyrm", "abyss-leviathan", "void-empress", "ember-newt", "brook-nymph", "gale-roc", "abyss-knight", "chrono-wyrm", "scarlet-empress",
    "water-slime", "moss-goblin", "blaze-imp", "gloom-bat", "frost-wolf", "thorn-treant", "dawn-paladin", "void-demon", "abyss-dragon", "rift-golem"];
  var YOKAI5 = ["neko", "kappa", "tengu", "oni", "tamamo"];
  var LOOKS = [
    { id: "board-walker", game: "nightwatcher", art: "lib", px: [22, 72], render: { halo: 2, bob: true }, note: "walks the tower-defence board at cell size with a dark halo and an hp bar",
      beasts: YOKAI5.concat(["orochi", "qiongqi", "bifang", "xuangui", "taotie", "dijiang"]) },
    { id: "formation-piece", game: "beastbrawl", art: "lib", px: [20, 50], render: {}, note: "piece on the formation grid and in the shop, in its element colour",
      beasts: YOKAI5.concat(["luwu", "hakutaku", "qiongqi", "genbu", "houou", "kirin", "seiryu"]) },
    { id: "tactics-unit", game: "godsgambit", art: "lib", px: [30, 44], render: {}, note: "unit token on the 8x6 board, in the page's ink", beasts: YOKAI5.concat(["ishioni"]) },
    { id: "plate-badge", game: "goldenseam", art: "lib", px: [13, 34], render: {}, note: "origin mark in the corner of an armour plate; the boss sign on the nameplate", beasts: YOKAI5.concat(["qiongqi"]) },
    { id: "legend-sign", game: "starbreaker", art: "lib", px: [18, 18], render: {}, note: "row sign in the beast guide", beasts: YOKAI5 },
    { id: "space-beast", game: "starbreaker", art: "own", px: [40, 240], render: {}, note: "canvas figure flying at the player", beasts: YOKAI5 },
    { id: "duel-body", game: "goldenseam", art: "own", px: [200, 320], render: {}, note: "pixel body of the Ironspine Qiongqi with breakable horn, spine and claw", beasts: ["qiongqi"] },
    { id: "pact-sprite", game: "pactbound", art: "own", px: [28, 112], render: {}, note: "16x16 pixel sprite on cards and keepers", beasts: YOKAI5 },
    { id: "pact-card", game: "pactbound", art: "lib", px: [34, 76], render: {}, note: "the legendary card beast, drawn from this lib", beasts: ["orochi"] },
    { id: "camp-guest", game: "emberhaven", art: "own", px: [54, 76], render: {}, note: "friendly guest by the fire", beasts: YOKAI5 },
    { id: "suspect-portrait", game: "nightdetective", art: "own", px: [44, 230], render: {}, note: "portrait with expressions in the case file", beasts: YOKAI5 },
    { id: "hunt-pixel", game: "nighthunt", art: "own", px: [24, 76], render: {}, note: "12x12 pixel sprite with a walk cycle (MONSTER_CORE gait)",
      beasts: YOKAI5.concat(["orochi", "qiongqi", "bifang", "xuangui", "taotie", "dijiang", "luwu", "houou", "hakutaku", "kirin", "seiryu", "genbu", "kaiming", "jiuweihu", "xingtian", "yingzhao", "kun"]) },
    { id: "codex-pixel", game: "jadefall", art: "own", px: [34, 176], render: {}, note: "84x84 pixel skin in battle, team and codex",
      beasts: ORBFALL_CAST.concat(["dijiang", "taotie", "qiongqi", "luwu", "bifang", "xuangui", "houou", "kirin", "orochi", "kaiming", "jiuweihu", "xingtian", "yingzhao", "kun"]) },
    { id: "battle-pixel", game: "orbfall", art: "own", px: [34, 176], render: {}, note: "the same build as JadeFall under its series name: its 84x84 pixel skins", beasts: ORBFALL_CAST }
  ];
  Object.keys(G).forEach(function (id) {
    var g = G[id];
    g.id = id;
    g.variants = [{ id: "flat", games: ["*"], art: "lib", render: {}, note: "identity silhouette, caller colour" }];
    if (TRAITS[id]) { g.form = TRAITS[id][0]; g.temper = TRAITS[id][1]; }
    if (g.kind === "tower") g.variants.push({ id: "board-tower", games: ["nightwatcher"], art: "lib", render: { halo: 2 }, note: "sits on a tower plinth" });
  });
  LOOKS.forEach(function (L) {
    L.beasts.forEach(function (id) {
      if (!G[id]) throw new Error("DawnGlyph: look " + L.id + " names unknown beast " + id);
      G[id].variants.push({ id: L.id, games: [L.game], art: L.art, px: L.px, render: L.render, note: L.note });
    });
  });

  var ELEMENT_COLOR = { metal: "#ffd34d", wood: "#7ee06b", water: "#4dc3ff", fire: "#ff8a3d", earth: "#d8b36a", light: "#f5dc7a", dark: "#b18cff" };
  var INK = "#0d1512", ACCENT = "#f4efe0";

  function get(id) { return G[id] || null; }
  function has(id) { return !!G[id]; }
  function ids(kind) { return Object.keys(G).filter(function (k) { return !kind || G[k].kind === kind; }); }
  function name(id, lang) { var g = G[id]; if (!g) return id; return g.names[lang] || g.names.en; }
  function colorOf(id) { var g = G[id]; return (g && ELEMENT_COLOR[g.element]) || "#c9a35c"; }
  /** The lib id behind a game's own id ("bakeneko" -> "neko"), or null when the beast is not registered. */
  function resolve(id) { return G[id] ? id : ALIASES[id] || null; }
  /** How this game draws the beast (a lib look first), else the flat identity look. */
  function variant(id, game) {
    var g = G[id]; if (!g) return null;
    for (var i = 0; i < g.variants.length; i++) if (g.variants[i].games.indexOf(game) >= 0) return g.variants[i];
    return g.variants[0];
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  /* Materials (JadeFall art bible): a surface laid over the shape, one light from the top left, no SVG filter.
   * For large art only (codex, detail sheet); below 40px svg() draws the flat shape. hi / lo = how far the lit and the shaded
   * end move to white / black; marks = surface lines. */
  var MATERIALS = {
    jade: { hi: 0.62, lo: 0.42, sheen: 0.5, marks: "M-2 9 C4 6 7 12 12 9 S20 5 26 8 M-2 17 C5 14 9 20 14 16 S22 15 26 17" },
    bronze: { hi: 0.4, lo: 0.58, sheen: 0.28, marks: "M0 6 H24 M0 12 H24 M0 18 H24 M6 0 V24 M12 0 V24 M18 0 V24" },
    basalt: { hi: 0.22, lo: 0.68, sheen: 0.16, marks: "M3 4 L7 7 L5 11 M14 3 L17 8 L22 7 M9 13 L13 17 L10 22 M17 14 L21 18" }
  };
  var artNo = 0;
  function mix(hex, to, k) {
    var h = String(hex).replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&");
    if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error("DawnGlyph: a material needs a #rrggbb colour, got " + hex);
    return "#" + [0, 2, 4].map(function (i) { var v = parseInt(h.substr(i, 2), 16); return ("0" + Math.round(v + (to - v) * k).toString(16)).slice(-2); }).join("");
  }
  function shape(L, c) {
    return L.stroke ? '<path d="' + L.d + '" fill="none" stroke="' + c + '" stroke-width="' + L.stroke + '" stroke-linecap="round" stroke-linejoin="round"/>'
      : '<path d="' + L.d + '" fill="' + c + '" fill-rule="evenodd"/>';
  }
  /** Base layers as one surface of `material`, lit from the top left; the silhouette stays the identity's own. */
  function surface(g, material, col) {
    var M = MATERIALS[material]; if (!M) throw new Error("DawnGlyph: unknown material " + material);
    var k = "dgm" + (++artNo), bases = g.layers.filter(function (L) { return L.role === "base"; });
    var cut = bases.map(function (L) { return shape(L, "#fff"); }).join("");
    return '<defs><linearGradient id="' + k + 'g" gradientUnits="userSpaceOnUse" x1="3" y1="1" x2="21" y2="23"><stop offset="0" stop-color="' + mix(col, 255, M.hi) + '"/><stop offset=".45" stop-color="' + mix(col, 0, 0.06) +
      '"/><stop offset="1" stop-color="' + mix(col, 0, M.lo) + '"/></linearGradient><mask id="' + k + 'm" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">' + cut + "</mask></defs>" +
      '<g mask="url(#' + k + 'm)"><rect width="24" height="24" fill="url(#' + k + 'g)"/><path d="' + M.marks + '" fill="none" stroke="' + mix(col, 255, 0.5) + '" stroke-opacity="' + M.sheen + '" stroke-width=".5"/></g>';
  }
  /** Inline SVG markup. opts: size (px), color, ink, accent, title (adds role=img + aria-label), cls,
   *  material ("jade" | "bronze" | "basalt", from 40px up; color must then be #rrggbb) */
  function svg(id, opts) {
    var g = G[id]; opts = opts || {}; if (!g) return "";
    var col = opts.color || colorOf(id), ink = opts.ink || INK, acc = opts.accent || ACCENT, size = opts.size || 24;
    var art = opts.material && size >= 40;
    var body = (art ? surface(g, opts.material, col) : "") + g.layers.map(function (L) {
      if (art && L.role === "base") return "";
      return shape(L, L.role === "ink" ? ink : L.role === "accent" ? acc : col);
    }).join("");
    var a11y = opts.title ? ' role="img" aria-label="' + esc(opts.title) + '"' : ' aria-hidden="true"';
    return '<svg class="dg ' + (opts.cls || "") + '" data-glyph="' + id + '" viewBox="0 0 24 24" width="' + size + '" height="' + size + '"' + a11y + ' focusable="false">' + body + "</svg>";
  }

  var p2d = {};
  function paths(id) {
    if (p2d[id]) return p2d[id];
    if (typeof Path2D === "undefined") return null;
    p2d[id] = G[id].layers.map(function (L) { return { p: new Path2D(L.d), role: L.role, stroke: L.stroke || 0 }; });
    return p2d[id];
  }
  /** Canvas render centred on (x,y), size = drawn edge in canvas px.
   *  opts: color, ink, accent, halo (px of dark outline for contrast on busy boards), alpha */
  function draw(ctx, id, x, y, size, opts) {
    var g = G[id]; if (!g) return false; opts = opts || {};
    var P = paths(id); if (!P) return false;
    var s = size / 24, col = opts.color || colorOf(id), ink = opts.ink || INK, acc = opts.accent || ACCENT;
    ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(s, s);
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (opts.halo) {
      ctx.strokeStyle = opts.haloColor || INK;
      P.forEach(function (L) { if (L.role === "base") { ctx.lineWidth = (L.stroke || 0) + opts.halo * 2 / s; ctx.stroke(L.p); } });
    }
    P.forEach(function (L) {
      var c = L.role === "ink" ? ink : L.role === "accent" ? acc : col;
      if (L.stroke) { ctx.strokeStyle = c; ctx.lineWidth = L.stroke; ctx.stroke(L.p); }
      else { ctx.fillStyle = c; ctx.fill(L.p, "evenodd"); }
    });
    ctx.restore();
    return true;
  }

  /* ---------------- sprite (v1.1): one <symbol id="glyph-<id>"> per glyph; consumers write
   *   <svg><use href="#glyph-<id>"/></svg>   (or DawnGlyph.use(id)) — never their own <symbol>.
   * base paints currentColor (the caller's CSS colour); ink / accent read --glyph-ink / --glyph-accent. */
  var SPRITE_ATTR = "data-dawn-glyph-sprite";
  function symbol(id) {
    var g = G[id]; if (!g) throw new Error("DawnGlyph: unknown glyph \"" + id + "\" — add it to the Dawn Glyph Lib first");
    var body = g.layers.map(function (L) {
      var c = L.role === "ink" ? "var(--glyph-ink, " + INK + ")" : L.role === "accent" ? "var(--glyph-accent, " + ACCENT + ")" : "currentColor";
      return shape(L, c);
    }).join("");
    return '<symbol id="glyph-' + id + '" viewBox="0 0 24 24">' + body + "</symbol>";
  }
  /** Sprite markup for `list` (default: every glyph). An unknown id throws — no silent blank icon. */
  function sprite(list) {
    list = list || ids();
    return '<svg xmlns="http://www.w3.org/2000/svg" ' + SPRITE_ATTR + '="1" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">' +
      list.map(symbol).join("") + "</svg>";
  }
  /** Put the sprite in the page once (first child of body); later calls add only symbols not yet present. Returns the sprite <svg>. */
  function mountSprite(list, doc) {
    doc = doc || document; list = list || ids();
    var host = doc.querySelector("svg[" + SPRITE_ATTR + "]");
    var missing = list.filter(function (id) { return !doc.getElementById("glyph-" + id); });
    if (!missing.length) return host;
    var tmp = doc.createElement("div"); tmp.innerHTML = sprite(missing);
    var fresh = tmp.firstChild;
    if (!host) { doc.body.insertBefore(fresh, doc.body.firstChild); return fresh; }
    while (fresh.firstChild) host.appendChild(fresh.firstChild);
    return host;
  }
  /** A sprite reference. opts: size (px), title (role=img + aria-label, else aria-hidden), cls */
  function use(id, opts) {
    if (!G[id]) throw new Error("DawnGlyph: unknown glyph \"" + id + "\"");
    opts = opts || {}; var size = opts.size || 24;
    var a11y = opts.title ? ' role="img" aria-label="' + esc(opts.title) + '"' : ' aria-hidden="true"';
    return '<svg class="dg ' + (opts.cls || "") + '" data-glyph="' + id + '" viewBox="0 0 24 24" width="' + size + '" height="' + size + '"' + a11y + ' focusable="false"><use href="#glyph-' + id + '"/></svg>';
  }

  return { version: VERSION, ids: ids, get: get, has: has, name: name, colorOf: colorOf, variant: variant, svg: svg, draw: draw,
    symbol: symbol, sprite: sprite, mountSprite: mountSprite, use: use, resolve: resolve,
    ELEMENT_COLOR: ELEMENT_COLOR, FORMS: FORMS, TEMPERS: TEMPERS, ALIASES: ALIASES, LOOKS: LOOKS, MATERIALS: MATERIALS };
});
