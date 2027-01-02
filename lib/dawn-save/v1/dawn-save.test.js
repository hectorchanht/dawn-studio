#!/usr/bin/env node
/* Seam tests for Dawn Save v1 — fail (exit 1) if a player could lose progress:
 *  - save -> reload is equal key by key, in the documented {v, data} envelope;
 *  - an old version migrates and keeps its values; missing / wrong-type fields take defaults; unknown fields survive;
 *  - a save from a newer build is not downgraded;
 *  - a corrupt main copy falls back to the backup; two corrupt copies reset loudly and keep the raw text;
 *  - blocked or full storage never throws, keeps the session in memory and says "unsaved";
 *  - two open tabs never overwrite each other with a stale copy.
 * Each check also runs against a broken copy of the lib (mutations) to prove it bites.
 * `--live` also checks the served copy is byte-identical. Run: node lib/dawn-save/v1/dawn-save.test.js [--live]
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert"), crypto = require("crypto");
const FILE = path.join(__dirname, "dawn-save.js"), SRC = fs.readFileSync(FILE, "utf8");
const load = src => { const m = { exports: {} }; new Function("module", "self", src)(m, {}); return m.exports; };
const mem = (init = {}) => { const s = { ...init }; return { s, getItem: k => (k in s ? s[k] : null), setItem(k, v) { s[k] = String(v); } }; };
const defaults = { hero: "a", best: 0, seen: [], opt: { sound: true, vol: 1 }, any: null };
const V1 = { key: "g", version: 1, defaults };

const CASES = {
  "save -> reload is equal, in the {v, data} envelope"(L) {
    const storage = mem(), a = L.open({ ...V1, storage });
    assert.equal(a.update(d => { d.hero = "b"; d.best = 7; d.seen.push("x"); d.opt.vol = 0.5; }), true);
    assert.deepEqual(L.open({ ...V1, storage }).data(), { hero: "b", best: 7, seen: ["x"], opt: { sound: true, vol: 0.5 }, any: null });
    assert.deepEqual(JSON.parse(storage.s.g), { v: 1, data: a.data() });
    assert.equal(a.status(), "ok");
  },
  "a first visit writes nothing and shares no default object"(L) {
    const storage = mem(), a = L.open({ ...V1, storage });
    assert.deepEqual(storage.s, {});
    a.update(d => { d.seen.push("x"); });
    assert.deepEqual(L.open({ ...V1, storage: mem() }).data().seen, []);
  },
  "an old version migrates and keeps its values"(L) {
    const storage = mem({ g: JSON.stringify({ v: 1, data: { name: "old", best: 9 } }) });
    const cfg = { ...V1, version: 3, storage, migrate: { 1: d => ({ ...d, hero: d.name }), 2: d => ({ ...d, best: d.best * 2 }) } };
    const a = L.open(cfg);
    assert.equal(a.data().hero, "old"); assert.equal(a.data().best, 18);
    a.update(() => {});
    assert.equal(JSON.parse(storage.s.g).v, 3);
    assert.equal(L.open(cfg).data().best, 18, "migrated twice");
    assert.throws(() => L.open({ ...V1, version: 2, storage }), /no migration from version 1/);
  },
  "missing and wrong-type fields take defaults, unknown fields survive"(L) {
    const storage = mem({ g: JSON.stringify({ v: 1, data: { best: "NaN", seen: {}, opt: { vol: 0.2 }, extra: 5 } }) });
    const a = L.open({ ...V1, storage });
    assert.deepEqual([a.data().hero, a.data().best, a.data().opt.sound], ["a", 0, true]);
    a.update(() => {});
    assert.deepEqual(JSON.parse(storage.s.g).data, { hero: "a", best: 0, seen: [], opt: { sound: true, vol: 0.2 }, extra: 5, any: null });
  },
  "a newer build's save is not downgraded"(L) {
    const storage = mem({ g: JSON.stringify({ v: 9, data: { best: 4, future: 1 } }) });
    const a = L.open({ ...V1, storage });
    a.update(d => { d.best = 5; });
    const e = JSON.parse(storage.s.g);
    assert.deepEqual([e.v, e.data.best, e.data.future], [9, 5, 1]);
  },
  "a corrupt main copy falls back to the backup"(L) {
    const storage = mem(), a = L.open({ ...V1, storage });
    a.update(d => { d.best = 1; }); a.update(d => { d.best = 2; });
    for (const bad of ["{broken", "null", "[]", '{"v":1}', '{"v":"1","data":{}}']) {
      storage.s.g = bad; const said = [];
      const b = L.open({ ...V1, storage, onStatus: s => said.push(s) });
      assert.equal(b.data().best, 1, bad); assert.deepEqual(said, ["recovered"]);
    }
    const c = L.open({ ...V1, storage }); c.update(d => { d.best = 3; });
    assert.equal(JSON.parse(storage.s["g.bak"]).data.best, 1, "a corrupt main copy must never overwrite the good backup");
  },
  "two corrupt copies reset out loud and keep the raw text"(L) {
    const storage = mem({ g: "{broken", "g.bak": "zz" }), said = [];
    const a = L.open({ ...V1, storage, onStatus: s => said.push(s) });
    assert.deepEqual(a.data(), defaults); assert.deepEqual(said, ["reset"]); assert.equal(storage.s["g.corrupt"], "{broken");
  },
  "blocked or full storage keeps the session in memory and says so"(L) {
    const blocked = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
    const full = mem(); full.setItem = () => { throw new Error("QuotaExceededError"); };
    for (const storage of [blocked, full]) {
      const said = [], a = L.open({ ...V1, storage, onStatus: s => said.push(s) });
      assert.equal(a.update(d => { d.best = 3; }), false);
      a.update(d => { d.best += 1; });
      assert.equal(a.data().best, 4); assert.equal(a.status(), "unsaved"); assert.deepEqual(said, ["unsaved"]);
    }
    const none = L.open(V1); // no localStorage at all
    none.update(d => { d.best = 1; }); assert.equal(none.data().best, 1); assert.equal(none.status(), "unsaved");
  },
  "two tabs never overwrite each other with a stale copy"(L) {
    const storage = mem(), a = L.open({ ...V1, storage }), b = L.open({ ...V1, storage });
    a.update(d => { d.best = 100; });
    b.update(d => { d.hero = "z"; });
    assert.deepEqual([b.data().best, b.data().hero], [100, "z"]);
    assert.equal(a.reload().hero, "z");
  },
  "a game's own old save becomes the first save, once, and the old key stays"(L) {
    const raw = JSON.stringify({ v: 1, best: 40, hero: 7 }), storage = mem({ old: raw });
    const legacy = get => { const d = JSON.parse(get("old")); return d && { best: d.best, hero: d.hero }; };
    const a = L.open({ ...V1, storage, legacy });
    assert.deepEqual([a.data().best, a.data().hero, a.data().opt.vol, a.status()], [40, "a", 1, "ok"]);
    a.update(d => { d.best = 41; });
    assert.equal(storage.s.old, raw);
    assert.equal(L.open({ ...V1, storage, legacy }).data().best, 41, "the old save came back over the new one");
    assert.equal(L.open({ ...V1, storage: mem(), legacy }).data().best, 0);
    const bad = mem({ old: "{broken" }), said = [], b = L.open({ ...V1, storage: bad, legacy, onStatus: s => said.push(s) });
    assert.deepEqual([b.data(), said, bad.s.old], [defaults, ["reset"], "{broken"]);
  },
  "every trouble has a sentence in four languages"(L) {
    for (const s of ["unsaved", "recovered", "reset"]) for (const l of ["zh", "en", "ja", "ko"]) assert.ok(L.TEXT[s][l], s + "." + l);
  },
  "a throwing change leaves the save alone"(L) {
    const storage = mem(), a = L.open({ ...V1, storage });
    a.update(d => { d.best = 5; });
    assert.throws(() => a.update(d => { d.best = 0; throw new Error("bug"); }));
    assert.equal(a.data().best, 5); assert.equal(JSON.parse(storage.s.g).data.best, 5);
  },
};
function run(src) {
  const failed = []; let L;
  try { L = load(src); } catch (e) { return Object.keys(CASES); }
  for (const [name, fn] of Object.entries(CASES)) { try { fn(L); } catch (e) { failed.push(name + " — " + e.message.split("\n")[0]); } }
  return failed;
}
const MUTANTS = {
  "no backup": ["storage.setItem(bak, old);", ""],
  "a corrupt copy may become the backup": ["if (isObj(parse(old)) && parse(old) !== CORRUPT && parse(old) !== MISSING) storage", "if (old) storage"],
  "stale write": ['status === "unsaved" ? mem : read()', "mem"],
  "silent storage failure": ['catch (x) { say("unsaved"); return false; }', "catch (x) { return false; }"],
  "defaults not filled": ["return { v: v, data: fill(d, cfg.defaults) }", "return { v: v, data: d }"],
  "migration skipped": ["while (v < version)", "while (false)"],
  "old save ignored": ["cfg.legacy ? cfg.legacy(", "false ? cfg.legacy("],
  "unreadable old save without a word": ['catch (e) { say("reset"); return fresh(); }', "catch (e) { return fresh(); }"],
  "reset without a word": ['say("reset");', ""],
};
(async () => {
  let bad = 0;
  const fails = run(SRC);
  for (const n of Object.keys(CASES)) if (!fails.some(f => f.startsWith(n))) console.log("ok   " + n);
  for (const f of fails) { bad++; console.log("FAIL " + f); }
  for (const [n, [from, to]] of Object.entries(MUTANTS)) {
    const m = SRC.replace(from, to);
    if (m === SRC) { bad++; console.log("FAIL mutant not planted (source changed shape): " + n); }
    else if (!run(m).length) { bad++; console.log("FAIL the suite does not catch: " + n); }
  }
  if (process.argv.includes("--live")) {
    const md5 = s => crypto.createHash("md5").update(s).digest("hex");
    const r = await fetch("https://dawnstudio.app/lib/dawn-save/v1/dawn-save.js?t=" + Date.now(), { cache: "no-store" });
    const t = await r.text();
    if (!r.ok || md5(t) !== md5(SRC)) { bad++; console.log(`FAIL live copy: HTTP ${r.status}, md5 ${md5(t)} != ${md5(SRC)}`); } else console.log("ok   live copy md5 " + md5(t));
  }
  console.log(bad ? `dawn-save: ${bad} failure(s)` : `OK dawn-save: ${Object.keys(CASES).length} seams, ${Object.keys(MUTANTS).length} mutants caught`);
  process.exit(bad ? 1 : 0);
})();
