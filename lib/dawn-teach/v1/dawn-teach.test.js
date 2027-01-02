// Dawn Teach — seam suite. Fails if: a step that waits for its situation shows before it (a fixed tutorial sequence), a step ends without its
// own event, anything is taught twice, or to a player who already did it or already played; a skip is not kept; a lesson has no printed limit,
// more than two open steps or a missing language.
//   node lib/dawn-teach/v1/dawn-teach.test.js
"use strict";
const assert = require("assert");
globalThis.self = globalThis;   // the module reads storage from the page's own global
const T = require("./dawn-teach.js");
const text = { zh: "一", en: "one", ja: "いち", ko: "하나" };
const step = (id, open) => ({ id, open, glyph: "jade", text });
const base = { game: "demo", cap: { glyph: "beast", text: "≤ 2" }, steps: [step("a", true), step("b", true), step("c"), step("d")] };
let store = {}, blocked = false;
Object.defineProperty(globalThis, "localStorage", { value: { getItem: (k) => { if (blocked) throw new Error("blocked"); return k in store ? store[k] : null; }, setItem: (k, v) => { if (blocked) throw new Error("blocked"); store[k] = v; } } });
const fresh = (o = {}) => T.create({ ...base, ...o });
const KEY = "dawn-teach:demo";

let t = fresh();
assert.ok(t.start()); assert.strictEqual(t.step, "a");
t.hit("b"); assert.strictEqual(t.step, "a", "the second open step waits its turn"); assert.strictEqual(store[KEY], "");
t.hit("a"); assert.strictEqual(t.step, "b"); t.hit("b");
assert.ok(!t.on, "c and d wait for their situation"); assert.strictEqual(store[KEY], "a,b");
t.meet("c"); assert.strictEqual(t.step, "c"); t.hit("a"); assert.strictEqual(t.step, "c"); t.hit("c"); assert.ok(!t.on);
t.meet("c"); assert.ok(!t.on, "taught once");
t = fresh(); assert.ok(!t.start(), "a reload does not teach the open steps again"); t.meet("c"); assert.ok(!t.on); t.meet("d"); assert.strictEqual(t.step, "d", "what was never met is still taught after a reload");
t.finish(); assert.ok(!t.on); assert.strictEqual(store[KEY], "all");

store = {}; t = fresh(); t.hit("c"); t.meet("c"); assert.ok(!t.on, "done before it was taught: never taught"); assert.strictEqual(store[KEY], "c");
store = {}; t = fresh(); t.start(); t.skip(); assert.ok(!t.on); t.meet("d"); assert.ok(!t.on); assert.strictEqual(store[KEY], "all"); assert.ok(!fresh().start(), "a skip is kept and covers every step");
store = {}; t = fresh({ known: () => true }); assert.ok(!t.start()); t.meet("c"); assert.ok(!t.on, "a player who already played is not taught"); assert.deepStrictEqual(store, {});
store = {}; fresh({ known: () => false }).start(); t = fresh({ known: () => true }); assert.ok(t.start(), "a record made after the first lesson began does not end the lessons");
store = {}; t = fresh(); t.finish(); assert.deepStrictEqual(store, {}, "finish with nothing on screen keeps nothing");
blocked = true; t = fresh(); assert.ok(t.start()); t.skip(); assert.ok(!t.start(), "blocked storage: still once per page"); blocked = false;

const bad = (o) => assert.throws(() => T.check({ ...base, ...o }), /DawnTeach/);
bad({ cap: null }); bad({ steps: [] }); bad({ steps: [1, 2, 3].map((i) => step("s" + i, true)) }); bad({ steps: [{ ...step("a"), text: { ...text, ko: "" } }] }); bad({ game: "" });
console.log("dawn-teach: OK");
