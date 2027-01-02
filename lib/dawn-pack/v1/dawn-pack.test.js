#!/usr/bin/env node
/* Seam tests for Dawn Pack v1 — fail (exit 1) if money and goods could come apart:
 *  - without the tester unlock a press gives nothing (no payment is wired);
 *  - a pack is given once, and "granted" is said only when the game's save says it is owned;
 *  - the card prints every item with its number, the price and the one-time rule, in four languages.
 * Each rule also runs against a broken copy of the lib. `--live` checks the served copy.
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), crypto = require("crypto");
const SRC = fs.readFileSync(path.join(__dirname, "dawn-pack.js"), "utf8");
const load = src => { const m = { exports: {} }; new Function("module", "self", src)(m, {}); return m.exports; };
const four = s => ({ zh: s + "中", en: s + "en", ja: s + "ja", ko: s + "ko" });
const game = (over = {}) => { const g = { jade: 0, has: false, calls: 0 }; return [g, { items: [{ glyph: "jade", n: 250, name: four("玉") }, { n: 3, name: four("<b>") }], value: four("v"), owned: () => g.has,
  grant: items => { g.calls++; g.jade += items[0].n; g.has = true; }, ...over }]; };

const CASES = {
  "no unlock: nothing given, nothing marked"(L) { const [g, c] = game(); assert.equal(L.press(c, false), "closed"); assert.deepEqual(g, { jade: 0, has: false, calls: 0 }); },
  "unlocked: given once, never twice"(L) {
    const [g, c] = game(); assert.equal(L.press(c, true), "granted"); assert.equal(L.press(c, true), "owned");
    assert.deepEqual(g, { jade: 250, has: true, calls: 1 });
  },
  "a purchase the save did not keep is a failure"(L) {
    assert.equal(L.press(game({ grant() {} })[1], true), "failed");
    assert.equal(L.press(game({ grant() { throw new Error("full"); } })[1], true), "failed");
  },
  "the card prints what is given"(L) {
    const c = game()[1];
    for (const l of ["zh", "en", "ja", "ko"]) {
      const h = L.html(c, l);
      for (const x of c.items) assert.ok(h.includes("×" + x.n));
      assert.ok(h.includes("US$0.99") && h.includes(L.T[l].note) && h.includes("&lt;b&gt;") && !h.includes("<span><b>"), l);
      for (const k of ["closed", "failed", "granted"]) assert.ok(L.T[l][k]);
      assert.ok(L.TITLE[l]);
    }
  },
  "a config with a missing text or a broken number is refused"(L) {
    L.check(game()[1]);
    for (const bad of [{ items: [] }, { owned: null }, { value: { zh: "x" } }, { items: [{ n: 0, name: four("a") }] }, { items: [{ n: 1, name: { zh: "a" } }] }]) assert.throws(() => L.check(game(bad)[1]), JSON.stringify(bad));
  },
};
const MUTANTS = {
  "free for everyone": ['if (!unlocked) return "closed";', ""],
  "sold twice": ['if (cfg.owned()) return "owned";', ""],
  "says granted without a save": ['cfg.owned() ? "granted" : "failed"', '"granted"'],
  "numbers left off the card": ["×\" + x.n", "\""],
  "texts not escaped": ["esc(x.name[lang])", "x.name[lang]"],
};
const run = src => { let L; try { L = load(src); } catch (e) { return ["load: " + e.message]; } return Object.entries(CASES).flatMap(([n, f]) => { try { f(L); return []; } catch (e) { return [n + " — " + e.message.split("\n")[0]]; } }); };
(async () => {
  const bad = run(SRC);
  for (const [n, [a, b]] of Object.entries(MUTANTS)) {
    const m = SRC.replace(a, b);
    if (m === SRC) bad.push("mutant not planted: " + n); else if (!run(m).length) bad.push("the suite does not catch: " + n);
  }
  if (process.argv.includes("--live")) {
    const md5 = s => crypto.createHash("md5").update(s).digest("hex");
    const r = await fetch("https://dawnstudio.app/lib/dawn-pack/v1/dawn-pack.js?t=" + Date.now(), { cache: "no-store" }), t = await r.text();
    if (!r.ok || md5(t) !== md5(SRC)) bad.push(`live copy: HTTP ${r.status}, md5 ${md5(t)} != ${md5(SRC)}`);
  }
  for (const b of bad) console.log("FAIL " + b);
  console.log(bad.length ? `dawn-pack: ${bad.length} failure(s)` : `OK dawn-pack: ${Object.keys(CASES).length} seams, ${Object.keys(MUTANTS).length} mutants caught`);
  process.exit(bad.length ? 1 : 0);
})();
