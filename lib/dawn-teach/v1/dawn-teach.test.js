// Dawn Teach — seam suite. Fails if: a step ends without its own event, or a later step's event is taken early; the lesson shows again after
// it was done, skipped or finished; a player who already played is taught; a lesson has no printed limit, over three steps or a missing language.
//   node lib/dawn-teach/v1/dawn-teach.test.js
"use strict";
const assert = require("assert");
globalThis.self = globalThis;   // the module reads storage from the page's own global
const T = require("./dawn-teach.js");
const text = { zh: "一", en: "one", ja: "いち", ko: "하나" };
const base = { game: "demo", cap: { glyph: "beast", text: "≤ 2" }, steps: ["a", "b", "c"].map((id) => ({ id, glyph: "jade", text })) };
let store = {}, blocked = false;
Object.defineProperty(globalThis, "localStorage", { value: { getItem: (k) => { if (blocked) throw new Error("blocked"); return k in store ? store[k] : null; }, setItem: (k, v) => { if (blocked) throw new Error("blocked"); store[k] = v; } } });
const fresh = (o = {}) => T.create({ ...base, ...o });

let t = fresh();
assert.strictEqual(t.start(), true); assert.strictEqual(t.step, "a");
t.hit("b"); t.hit("c"); assert.strictEqual(t.step, "a", "a later step's event is ignored");
t.hit("a"); assert.strictEqual(t.step, "b"); assert.ok(t.on); assert.deepStrictEqual(store, {}, "nothing is kept mid-lesson");
t.hit("b"); t.hit("c"); assert.ok(!t.on && t.step === null); assert.strictEqual(store["dawn-teach:demo"], "done");
assert.strictEqual(fresh().start(), false, "a reload does not teach again");

for (const [end, kept] of [["skip", "skipped"], ["finish", "finished"]]) {
  store = {}; const ended = []; t = fresh({ onEnd: (h) => ended.push(h) }); t.start(); t[end](); t[end]();
  assert.ok(!t.on); assert.strictEqual(store["dawn-teach:demo"], kept); assert.deepStrictEqual(ended, [kept], "told once"); assert.strictEqual(fresh().start(), false, end + " is kept");
}
store = {}; assert.strictEqual(fresh({ known: () => true }).start(), false, "a player who already played is not taught"); assert.deepStrictEqual(store, {});
blocked = true; t = fresh(); assert.ok(t.start()); t.skip(); assert.strictEqual(t.start(), false, "blocked storage: still once per page"); blocked = false;

const bad = (o) => assert.throws(() => T.check({ ...base, ...o }), /DawnTeach/);
bad({ cap: null }); bad({ steps: [] }); bad({ steps: [1, 2, 3, 4].map((id) => ({ id, glyph: "jade", text })) }); bad({ steps: [{ id: "a", glyph: "jade", text: { ...text, ko: "" } }] }); bad({ game: "" });
console.log("dawn-teach: OK");
