/* Dawn Scale v1 — the one number baseline of every Dawn game (Hector 2026-11-30: numbers must not inflate).
 * Served at https://dawnstudio.app/lib/dawn-glyph/v1/dawn-scale.js
 *
 * KINDS: one shared size per kind of number, and how much one tier may add. The sizes are the medians of the live games on
 * 2027-01-01, rounded, not a guess (Orbfall counts with JadeFall, whose numbers it shares). To move the whole fleet, change KINDS here.
 * GAMES: a game's own multiplier `x` on that baseline, with the reason. A game never keeps a private scale: a new or changed
 * number is declared here first. `live` points at the real numbers in the published game: [value, tier, pattern with one group].
 * Rules (check): every kind has a reason; x stays within REACH either way, unless the pair is listed in WIDE; a live number stays
 * within SPREAD of baseline * x; growth per step stays under its cap. fleet-check.js reads the live games every 6 hours and
 * fails when a number left its declared value by more than DRIFT.
 *   DawnScale.value("foeHealth", 3)                  -> 89.6  (the fleet's size for a tier 3 foe)
 *   DawnScale.forGame("nighthunt", "foeHealth", 3)   -> 45    (the same beast in Night Hunt's numbers)
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib;
  else root.DawnScale = lib;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var VERSION = "1.0.1", REACH = 10, SPREAD = 2, DRIFT = 0.25;
  var KINDS = {
    heroHealth: { base: 100, step: 1.6, zh: "己方血量", en: "Hero health", note: "one fighter at level 1" },
    foeHealth:  { base: 35,  step: 1.6, zh: "敵方血量", en: "Foe health", note: "one ordinary tier 1 foe" },
    bossHealth: { base: 250, step: 1.6, zh: "首領血量", en: "Boss health", note: "the first boss a player meets" },
    hit:        { base: 10,  step: 1.6, zh: "一擊傷害", en: "Basic hit", note: "the plain attack at level 1, before multipliers" },
    price:      { base: 40,  step: 1.6, zh: "價錢", en: "Price", note: "the first common thing to buy with the play currency" },
    load:       { base: 16,  step: 1.25, zh: "負重", en: "Load", note: "carrying capacity at level 1; one item weighs 1 to 3" }
  };
  /* The most one step may multiply by. */
  var GROWTH = { tier: 2.5, wave: 1.25, upgradeCost: 2 };
  /* Pairs allowed outside REACH. The list only shrinks: a new game may not join it. */
  var WIDE = { jadefall: ["heroHealth", "foeHealth", "bossHealth", "hit"], orbfall: ["heroHealth", "foeHealth", "bossHealth", "hit"] };
  var PAD = "orb-combo game: one turn multiplies the hit by up to 10 combos and players own saved pets with these numbers";
  var PET = [[1250, 1, "ember-drake\",name:\"[^\"]+\",element:\"fire\",(?:emoji:\"[^\"]*\",)?rarity:6,hp:([\\de.]+)"]], PET_HIT = [[820, 1, "ember-drake\",name:\"[^\"]+\",element:\"fire\",(?:emoji:\"[^\"]*\",)?rarity:6,hp:[\\de.]+,atk:([\\de.]+)"]];
  var DRAGON = [[13000, 1, "\"深淵魔龍\",\"dark\",\"[^\"]*\",([\\de.]+),"]];

  var GAMES = {
    nightwatcher: { kinds: {
      foeHealth: { x: 1, why: "the baseline itself", live: [[34, 1, "neko:\\s*\\{ hp: (\\d+)"], [70, 2, "qiongqi:\\s*\\{ hp: (\\d+)"]] },
      bossHealth: { x: 6, why: "a whole field of towers shoots one boss", live: [[1500, 1, "orochi:\\s*\\{ hp: (\\d+)"]] },
      hit: { x: 1.4, why: "a tower shoots every 0.55 s and has no skills", live: [[14, 1, "glyph: \"tower-arrow\"[^}]*?dmg: (\\d+)"]] },
      price: { x: 1.25, why: "close to the baseline", live: [[50, 1, "glyph: \"tower-arrow\"[^}]*?cost: (\\d+)"]] } },
      growth: [["upgradeCost", 1.56, "each tower level: 0.9 then 1.4 times the base price"]] },
    nighthunt: { kinds: {
      heroHealth: { x: 0.6, why: "hordes: many small hits, health comes back from pouches", live: [[60, 1, "yuling:\\{ name:[^}]*?hp:(\\d+)"]] },
      foeHealth: { x: 0.5, why: "hordes: dozens of foes at once", live: [[16, 1, "qiongqi:\\s+\\{ name:[^}]*?base:\\{ hp:(\\d+)"]] },
      bossHealth: { x: 2.6, why: "by wave 5 the player fires several weapons together", live: [[650, 1, "luwu:\\s+\\{ name:[^}]*?base:\\{ hp:(\\d+)"]] },
      hit: { x: 0.7, why: "the starting weapon fires three times a second", live: [[7, 1, "jadeshot:\\{ name:[^}]*?dmg:(\\d+)|jadeshot: \\{ name:[^}]*?dmg:(\\d+)"]] },
      price: { x: 1, why: "the baseline itself", live: [[40, 1, "jadeshot: \\{ name:[^}]*?price:(\\d+)"]] },
      load: { x: 1, why: "the baseline itself (only game with a load limit)" } },
      growth: [["wave", 1.17, "foe health per wave"]] },
    jadefall: { kinds: {
      heroHealth: { x: 12, why: PAD, live: PET }, hit: { x: 82, why: PAD, live: PET_HIT }, bossHealth: { x: 52, why: PAD, live: DRAGON },
      foeHealth: { x: 26, why: PAD, live: [[900, 1, "\\{1:\\{hp:(\\d+)"], [1500, 2, "\\{1:\\{[^}]*\\},2:\\{hp:([\\de.]+)"], [2400, 3, ",3:\\{hp:([\\de.]+),atk:470"]] } },
      growth: [["tier", 1.67, "chapter foes: 900, 1500, 2400, 3600, 5200"]] },
    orbfall: { kinds: {
      heroHealth: { x: 12, why: PAD, live: PET }, hit: { x: 82, why: PAD, live: PET_HIT }, bossHealth: { x: 52, why: PAD, live: DRAGON },
      foeHealth: { x: 45, why: PAD, live: [[1600, 1, "\"水史萊姆\",\"water\",\"[^\"]*\",([\\de.]+),"]] } }, growth: [] },
    jadebrawl: { kinds: {
      heroHealth: { x: 1, why: "the baseline itself", live: [[100, 1, "hunter:\\s+\\{ name:[^}]*?hp: (\\d+)"]] },
      foeHealth: { x: 1.2, why: "a grunt should take one full light combo", live: [[42, 1, "\"foe\\.grunt\\.hp\":(\\d+)"]] },
      bossHealth: { x: 1, why: "the baseline itself", live: [[250, 1, "\"foe\\.boss\\.hp\":(\\d+)"]] },
      hit: { x: 0.6, why: "first hit of a three-hit chain", live: [[6, 1, "\\{ dmg: (\\d+), range: 58"]] } }, growth: [] },
    beastbrawl: { kinds: {
      heroHealth: { x: 7.2, why: "auto-battler: health is shown as the life stat times 10 and both sides use the same beasts", times: 10, live: [[720, 1, "id:'kappa'[\\s\\S]*?stats:\\[\\d+,\\d+,\\d+,(\\d+)"]] },
      price: { x: 0.3, why: "a full shop of five is bought every round", live: [[12, 1, "id:'kappa'[\\s\\S]*?cost:(\\d+)"]] } }, growth: [] },
    godsgambit: { kinds: {
      heroHealth: { x: 0.3, why: "tactics: every exchange is counted by hand, so numbers stay under 50", live: [[28, 1, "key:\"tokiren\"[^}]*?hp:(\\d+)"]] },
      foeHealth: { x: 0.6, why: "tactics: falls in two or three exchanges", live: [[20, 1, "nkey:\"bakeneko\"[^}]*?hp:(\\d+)"]] },
      bossHealth: { x: 0.2, why: "tactics: the boss is the largest number on the board", live: [[48, 1, "nkey:\"tamamo\"[^}]*?hp:(\\d+)"]] },
      hit: { x: 0.9, why: "close to the baseline", live: [[9, 1, "key:\"tokiren\"[^}]*?atk:(\\d+)"]] } }, growth: [] },
    pactbound: { kinds: {
      heroHealth: { x: 0.42, why: "card game: every number is read on a card", live: [[42, 1, "normal:\\{hp:1,atk:1,pMax:(\\d+)"]] },
      foeHealth: { x: 0.7, why: "card game: four cards of damage", live: [[24, 1, "sub:\"KAPPA KEEPER\"[^\\[]*?hp:(\\d+)"]] },
      bossHealth: { x: 0.16, why: "card game: the last keeper is 40, about the player's own health", live: [[40, 1, "sub:\"TAMAMO PACTLORD\"[^\\[]*?hp:(\\d+)"]] },
      hit: { x: 0.6, why: "one energy of a three energy turn", live: [[6, 1, "kappa_shot:\\{mon:[^}]*?dmg:(\\d+)"]] },
      price: { x: 2.5, why: "a pack is five cards", live: [[100, 1, "packGold:(\\d+)"]] } }, growth: [] },
    starbreaker: { kinds: {
      heroHealth: { x: 1, why: "the baseline itself", live: [[100, 1, "[^\\w]hp:(100)\\b"]] },
      foeHealth: { x: 1, why: "the baseline itself: the first beast falls to one blow", live: [[34, 1, "BAKENEKO'[^\\n]*?hp:(\\d+)"]] },
      hit: { x: 3.4, why: "one blow per beast is the whole game", live: [[34, 1, "BASE_DMG = (\\d+)"]] } },
      growth: [["wave", 1.18, "foe health per wave, added not compounded"]] },
    goldenseam: { kinds: {
      bossHealth: { x: 0.9, why: "close to the baseline", live: [[230, 1, "normal:\\{hp:(\\d+)"]] },
      hit: { x: 1.4, why: "one light blow per turn", live: [[14, 1, "LIGHT_DMG=(\\d+)"]] } }, growth: [] },
    fireandhope: { kinds: {
      price: { x: 0.5, why: "the first hut is the first lesson", live: [[20, 1, "cost:\\{wood:(\\d+)\\},\\s+grow:1\\.55"]] } },
      growth: [["upgradeCost", 1.8, "the steepest building, the jadework"]] },
    sunchaser: { none: "a run is measured in metres and a stamina bar of 100; no fight and no in-game price" },
    emberhaven: { none: "no fight; things cost two or three ingredients" },
    nightdetective: { none: "no fight and no currency" }
  };

  function kind(k) { var K = KINDS[k]; if (!K) throw new Error("DawnScale: unknown kind of number \"" + k + "\""); return K; }
  /** The fleet's size for this kind of number at a tier (1 = first). */
  function value(k, tier) { return Math.round(kind(k).base * Math.pow(kind(k).step, (tier || 1) - 1) * 10) / 10; }
  /** The same in one game's numbers. Throws when the game has not declared this kind: declare it here first. */
  function forGame(game, k, tier) {
    kind(k); var g = GAMES[game], d = g && g.kinds && g.kinds[k];
    if (!d) throw new Error("DawnScale: " + game + " has not declared " + k);
    return Math.round(kind(k).base * Math.pow(kind(k).step, (tier || 1) - 1) * d.x);
  }
  /** Problems of a declaration table (default: GAMES), [] when it keeps the rules. */
  function check(games) {
    games = games || GAMES; var bad = [];
    Object.keys(games).forEach(function (game) {
      var g = games[game];
      if (!g.kinds) { if (!g.none) bad.push(game + ": declares no numbers and gives no reason"); return; }
      Object.keys(g.kinds).forEach(function (k) {
        var d = g.kinds[k], at = game + "." + k + ": ";
        if (!KINDS[k]) { bad.push(at + "not a shared kind of number"); return; }
        if (!(d.x > 0) || !d.why) { bad.push(at + "needs a multiplier and a reason"); return; }
        if ((d.x > REACH || d.x < 1 / REACH) && (WIDE[game] || []).indexOf(k) < 0) bad.push(at + "x" + d.x + " is more than " + REACH + " times away from the fleet");
        var last = null;
        (d.live || []).forEach(function (a) {
          var r = a[0] / (KINDS[k].base * Math.pow(KINDS[k].step, a[1] - 1) * d.x);
          if (r > SPREAD || r < 1 / SPREAD) bad.push(at + a[0] + " at tier " + a[1] + " does not fit baseline x" + d.x);
          if (last && a[1] === last[1] + 1 && a[0] / last[0] > GROWTH.tier) bad.push(at + "tier " + a[1] + " is " + Math.round(a[0] / last[0] * 10) / 10 + " times the tier below (most " + GROWTH.tier + ")");
          last = a;
        });
      });
      (g.growth || []).forEach(function (r) {
        if (!GROWTH[r[0]]) bad.push(game + ": unknown growth " + r[0]);
        else if (r[1] > GROWTH[r[0]]) bad.push(game + ": " + r[0] + " grows x" + r[1] + " a step (most " + GROWTH[r[0]] + ")");
      });
    });
    return bad;
  }
  /** Compare a game's published text with its declaration. -> [{kind, want, got, ok}] ; got null = the number was not found. */
  function readLive(game, text, games) {
    var g = (games || GAMES)[game], out = [];
    Object.keys((g && g.kinds) || {}).forEach(function (k) {
      var d = g.kinds[k];
      (d.live || []).forEach(function (a) {
        var m = new RegExp(a[2]).exec(text), got = m ? Number(m.slice(1).filter(function (v) { return v !== undefined; })[0]) * (d.times || 1) : null;
        out.push({ kind: k, want: a[0], got: got, ok: got !== null && Math.abs(got - a[0]) <= a[0] * DRIFT });
      });
    });
    return out;
  }
  return { version: VERSION, KINDS: KINDS, GROWTH: GROWTH, GAMES: GAMES, WIDE: WIDE, REACH: REACH, SPREAD: SPREAD, DRIFT: DRIFT,
    value: value, forGame: forGame, check: check, readLive: readLive };
});
