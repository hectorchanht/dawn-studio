#!/usr/bin/env node
/* Seam tests for the Dawn Glyph Lib sprite (v1.1) — fail (exit 1) if:
 *  - sprite() misses a <symbol id="glyph-<id>"> for any glyph, or renders an unknown id instead of throwing;
 *  - a symbol hard-codes its base colour (base must follow the caller's CSS colour via currentColor);
 *  - use(id) does not reference "#glyph-<id>" (the T23 sprite-reference form) or accepts an unknown id;
 *  - mountSprite() adds a second sprite or duplicates a symbol on a repeat call;
 *  - the Night Hunt (JadeFall series) interface set is incomplete: each of its signs maps to a lib id
 *    (one meaning, one id: leaf -> elem-wood);
 *  - two glyphs share a meaning (en or zh name) — Dawn-Glyph-Dictionary's unique-meaning rule;
 *  - with the dictionary reachable (DAWN_GLYPH_DICT or the canon paths), a lib id is not registered in it.
 *    Unreachable dictionary = a loud SKIP line (exit 0); `--strict` turns it into a failure (no silent pass).
 * Run: node lib/dawn-glyph/v1/dawn-glyph.test.js [--strict]
 */
"use strict";
const path = require("path"), fs = require("fs"), os = require("os");
const G = require(path.join(__dirname, "dawn-glyph.js"));
let fails = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);

// ---- sprite + use
const all = G.ids();
const sp = G.sprite();
if (!/^<svg [^>]*data-dawn-glyph-sprite="1"[^>]*aria-hidden="true"/.test(sp)) fail("sprite root not marked + hidden");
for (const id of all) {
  const m = sp.match(new RegExp('<symbol id="glyph-' + id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '" viewBox="0 0 24 24">(.*?)</symbol>'));
  if (!m) { fail(`sprite has no symbol glyph-${id}`); continue; }
  if (!/currentColor/.test(m[1])) fail(`glyph-${id}: base layer does not follow currentColor`);
  if (/#[0-9a-f]{3,6}"/i.test(m[1])) fail(`glyph-${id}: hard-coded colour in the sprite`);
}
for (const f of [() => G.sprite(["no-such-glyph"]), () => G.use("no-such-glyph"), () => G.symbol("no-such-glyph")]) {
  let threw = false; try { f(); } catch (e) { threw = true; } if (!threw) fail("unknown glyph id rendered instead of throwing");
}
const u = G.use("dash", { size: 20, title: "Dash" });
if (!/<use href="#glyph-dash"\/>/.test(u) || !/data-glyph="dash"/.test(u) || !/role="img" aria-label="Dash"/.test(u) || !/width="20"/.test(u)) fail("use() markup wrong: " + u);
if (!/aria-hidden="true"/.test(G.use("dash"))) fail("decorative use() not aria-hidden");
ok(`sprite: ${all.length} symbols glyph-<id>, currentColor base, unknown id throws, use() references #glyph-<id>`);

// ---- mountSprite on a tiny fake DOM (idempotent: one sprite, no duplicate symbols)
function fakeDoc() {
  const nodes = [];
  const mk = (tag, attrs = {}) => ({ tagName: tag, attrs, children: [], get firstChild() { return this.children[0] || null; },
    appendChild(c) { if (c.parent) c.parent.children = c.parent.children.filter(x => x !== c); c.parent = this; this.children.push(c); return c; },
    insertBefore(c, ref) { if (c.parent) c.parent.children = c.parent.children.filter(x => x !== c); c.parent = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? 0 : i, 0, c); return c; },
    set innerHTML(h) { // parse just what sprite() emits: <svg ...><symbol id="..">..</symbol>...</svg>
      const svg = mk("svg", { "data-dawn-glyph-sprite": /data-dawn-glyph-sprite/.test(h) ? "1" : null });
      for (const m of h.matchAll(/<symbol id="([^"]+)"/g)) svg.appendChild(mk("symbol", { id: m[1] }));
      this.children = []; this.appendChild(svg);
    } });
  const body = mk("body"); body.appendChild(mk("main"));
  const walk = (n, out = []) => { out.push(n); n.children.forEach(c => walk(c, out)); return out; };
  return { body, createElement: t => mk(t), getElementById: id => walk(body).find(n => n.attrs.id === id) || null,
    querySelector: () => walk(body).find(n => n.tagName === "svg" && n.attrs["data-dawn-glyph-sprite"]) || null, walk };
}
{
  const d = fakeDoc();
  const s1 = G.mountSprite(["dash", "aegis"], d);
  const s2 = G.mountSprite(["dash", "aegis", "portal"], d);
  const s3 = G.mountSprite(["portal"], d);
  const sprites = d.walk(d.body).filter(n => n.tagName === "svg");
  const syms = d.walk(d.body).filter(n => n.tagName === "symbol").map(n => n.attrs.id).sort();
  if (sprites.length !== 1 || s1 !== s2 || s2 !== s3) fail(`mountSprite made ${sprites.length} sprites (want 1)`);
  if (syms.join() !== "glyph-aegis,glyph-dash,glyph-portal") fail("mountSprite symbols: " + syms.join());
  if (d.body.children[0] !== s1) fail("sprite is not the first child of body");
  ok("mountSprite: one sprite, repeat calls add only missing symbols");
}

// ---- Night Hunt (JadeFall series) interface roster: prototype ICON_PATHS id -> lib id
const NIGHTHUNT = { leaf: "elem-wood", drop: "elem-water", hex: "elem-metal", mount: "elem-earth", moon: "night", herb: "res-herb", spark: "act-skill", book: "album" };
for (const id of ("gem flame loot chest dash burst aegis pouch stance portal campfire zone tstop geass slow speed chevup pouchbig bomb flaskfire flaskwater flaskmetal frostbomb tonic talisman sword mist pill unlock " +
  "reroll stun thorn range weight spear dart chain wheel drum lantern target orbit pulse ground arrow skull nodes lock retry check info warn poise-break crit sun beast star wave heart boot bow hammer bell dagger axe pin staff fan camp person menu expand play settings map").split(" ")) NIGHTHUNT[id] = id;
for (const [nh, id] of Object.entries(NIGHTHUNT)) if (!G.has(id) || G.get(id).kind !== "ui") fail(`Night Hunt "${nh}" -> "${id}" not an interface glyph in the lib`);
ok(`Night Hunt roster: ${Object.keys(NIGHTHUNT).length} signs resolve`);

// ---- jadebrawl status roster + logic glyph (dictionary §七/§九)
for (const id of ["state-pending", "state-ready", "fill-empty", "fill-partial", "fill-full", "hp-ok", "hp-low", "hp-ko", "act-fight", "act-enter"])
  if (!G.has(id) || G.get(id).kind !== "ui") fail(`status "${id}" not an interface glyph in the lib`);
if (!G.has("trace-s") || G.get("trace-s").kind !== "logic" || !G.get("trace-s").logic) fail("trace-s must be a logic glyph carrying its logic role");
ok("jadebrawl status roster: 10 ids resolve; trace-s carries its logic role");

// ---- jadebrawl icon law (conv-1771): a removed id would put words back on that game's HUD and board
const ICON_LAW = ["bow", "axe", "staff", "dagger", "gun", "act-jump", "act-skill", "act-ult", "person", "team", "foe", "stage", "abyss", "dungeon", "royale", "board", "info", "retry", "fog"];
for (const id of ICON_LAW) if (!G.has(id) || G.get(id).kind !== "ui") fail(`icon law "${id}" not an interface glyph in the lib`);
ok(`jadebrawl icon law: ${ICON_LAW.length} ids resolve`);

// ---- nightwatcher menu signs (conv-1771): a removed id would leave a blank button in that game
const MENU_SIGNS = ["pause", "language", "redeem", "check", "close", "data"];
for (const id of MENU_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`menu sign "${id}" not an interface glyph in the lib`);
ok(`nightwatcher menu signs: ${MENU_SIGNS.length} ids resolve`);

// ---- sunchaser HUD + menu signs (conv-1771): a removed id would put words back on that game's surfaces
const SUN_SIGNS = ["sun", "stamina", "stamina-up", "flood", "boot", "skin", "distance", "trophy", "settings", "sound-on", "sound-off", "home", "gift"];
for (const id of SUN_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`sun chaser sign "${id}" not an interface glyph in the lib`);
ok(`sunchaser signs: ${SUN_SIGNS.length} ids resolve`);

// ---- beastbrawl icon law (conv-1771): that game's 12 beasts, element badges and board signs; a removed id puts a CJK character or a word back
const BEASTS = ["kappa", "neko", "tengu", "oni", "luwu", "hakutaku", "qiongqi", "genbu", "houou", "tamamo", "kirin", "seiryu"];
for (const id of BEASTS) if (!G.has(id) || G.get(id).kind !== "monster") fail(`beastbrawl beast "${id}" not a monster glyph in the lib`);
const BOARD_SIGNS = ["elem-metal", "elem-wood", "elem-water", "elem-fire", "elem-earth", "tribe-yokai", "victory", "crit"];
for (const id of BOARD_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`beastbrawl sign "${id}" not an interface glyph in the lib`);
for (const e of ["metal", "wood", "water", "fire", "earth"]) if (G.has("elem-" + e) && G.colorOf("elem-" + e) !== G.ELEMENT_COLOR[e]) fail(`elem-${e} does not carry its element colour`);
ok(`beastbrawl: ${BEASTS.length} beasts and ${BOARD_SIGNS.length} signs resolve`);

// ---- pactbound card-game signs (conv-1771): a removed id would leave a blank button or price in that game
const CARD_SIGNS = ["coin", "shop", "deck", "pack", "album", "heart"];
for (const id of CARD_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`card sign "${id}" not an interface glyph in the lib`);
ok(`pactbound card signs: ${CARD_SIGNS.length} ids resolve`);

// ---- fireandhope settlement signs (conv-1771): a removed id falls back to an emoji on that game's cards
const VILLAGE_SIGNS = ["res-wood", "res-grain", "res-stone", "recruit", "assign", "build", "hut", "lumberyard", "field", "quarry", "storehouse", "jadeworks", "pickaxe", "hoe", "seek", "generation", "kindling", "time", "capacity", "skip", "age-knot", "age-clay", "age-bronze", "age-jade"];
for (const id of VILLAGE_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`settlement sign "${id}" not an interface glyph in the lib`);
ok(`fireandhope settlement signs: ${VILLAGE_SIGNS.length} ids resolve`);

// ---- emberhaven camp signs (conv-1771): a removed id puts the word back on that game's camp
const CAMP_SIGNS = ["berry", "mushroom", "fish", "res-herb", "dish-tea", "dish-grillfish", "dish-soup", "dish-berries", "dish-feast", "cook", "serve", "decorate", "warmth", "sleep", "chat", "dawn", "dusk", "night"];
for (const id of CAMP_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`camp sign "${id}" not an interface glyph in the lib`);
ok(`emberhaven camp signs: ${CAMP_SIGNS.length} ids resolve`);

// ---- godsgambit tactics signs (conv-1771): a removed id falls back to a word on that game's board
const TACTICS_SIGNS = ["hero-tokiren", "hero-seifuu", "hero-retsuyo", "hero-banseki", "ishioni", "terrain-forest", "aim", "counter", "rooted"];
for (const id of TACTICS_SIGNS) if (!G.has(id)) fail(`tactics sign "${id}" not in the lib`);
ok(`godsgambit tactics signs: ${TACTICS_SIGNS.length} ids resolve`);

// ---- nightdetective case signs (conv-1771): a removed id falls back to words on that game's board
const CASE_SIGNS = ["ask", "pin", "accuse", "clue", "ear", "bell", "feather", "fan", "hand", "claw", "well"];
for (const id of CASE_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`case sign "${id}" not an interface glyph in the lib`);
ok(`nightdetective case signs: ${CASE_SIGNS.length} ids resolve`);

// ---- goldenseam armour, beast part and move signs (conv-1771): a removed id puts the word back on that game's bench and duel
const ARMOUR_SIGNS = ["plate", "thread", "hide", "needle", "repair", "hammer", "slash", "helm", "cuirass", "arm-l", "arm-r", "core", "horn", "spine", "talon", "bite", "tackle", "ring-gen"];
for (const id of ARMOUR_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`armour sign "${id}" not an interface glyph in the lib`);
ok(`goldenseam armour signs: ${ARMOUR_SIGNS.length} ids resolve`);

// ---- nighthunt fusion element signs: a removed id puts the jade-shard fallback back on that game's cards and lesson
const FUSION_SIGNS = ["elem-blaze", "elem-molten", "elem-magnet", "elem-thunder", "elem-miasma"];
for (const id of FUSION_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`fusion sign "${id}" not an interface glyph in the lib`);
ok(`nighthunt fusion signs: ${FUSION_SIGNS.length} ids resolve`);

// ---- nighthunt menu + battle signs: a removed id puts the jade-shard fallback back on that game's camp tab and warnings
const HUNT_SIGNS = ["camp", "warn", "poise-break", "expand"];
for (const id of HUNT_SIGNS) if (!G.has(id) || G.get(id).kind !== "ui") fail(`night hunt sign "${id}" not an interface glyph in the lib`);
ok(`nighthunt menu + battle signs: ${HUNT_SIGNS.length} ids resolve`);

// ---- unique meaning (same rule Dawn-Glyph-Dictionary enforces)
for (const lang of ["en", "zh"]) {
  const seen = new Map();
  for (const id of all) { const k = G.name(id, lang).toLowerCase(); if (seen.has(k)) fail(`"${id}" and "${seen.get(k)}" share the ${lang} meaning "${k}"`); else seen.set(k, id); }
}
ok("unique meaning: no two glyphs share an en or zh name");

// ---- registration in Dawn-Glyph-Dictionary.md (read in place from its one owner, never copied here)
const expand = p => p.replace(/^~(?=$|\/)/, os.homedir());
const CANDIDATES = [process.env.DAWN_GLYPH_DICT, "~/workspace/dawn-anatomy/Dawn-Glyph-Dictionary.md",
  "~/dawn-vault/Dawn Knowledge Base/dawn-anatomy/Dawn-Glyph-Dictionary.md", "~/dawn-vault/📜 Canon/Dawn-Glyph-Dictionary.md"].filter(Boolean).map(expand);
const dict = CANDIDATES.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } });
if (!dict) {
  const msg = `dictionary unreachable (tried ${CANDIDATES.join(" | ")}) — registration of ${all.length} ids NOT proven; set DAWN_GLYPH_DICT`;
  if (process.argv.includes("--strict")) fail(msg); else console.log("SKIP " + msg);
} else {
  const text = fs.readFileSync(dict, "utf8"), reg = new Set();
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*\|\s*`?([a-z0-9][a-z0-9._:/-]*)`?\s*\|/i) || line.match(/^\s*[-*]\s+`([^`]+)`/) || line.match(/^#{2,4}\s+`([^`]+)`/);
    if (m) reg.add(m[1]);
  }
  const missing = all.filter(id => !reg.has(id));
  if (missing.length) fail(`${missing.length} lib id(s) not registered in ${dict}: ${missing.join(", ")}`);
  else ok(`every lib id registered in ${dict}`);
}

if (fails) { console.log(`\n${fails} failure(s)`); process.exit(1); }
console.log("OK dawn-glyph v" + G.version + " sprite");
