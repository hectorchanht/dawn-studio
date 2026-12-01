#!/usr/bin/env node
// Thorn Studio seam check — fails if the shipped wasm, the loader, or the page drift apart.
// Usage: node thorn/check-thorn.js [path-to-wasm]   (default: the committed thorn/thorn_lrc.wasm)
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const wasmPath = process.argv[2] || path.join(__dirname, "thorn_lrc.wasm");
const ThornLrc = require("./thorn-lrc.js");
const page = fs.readFileSync(path.join(root, "thorn.html"), "utf8");
assert.ok(page.includes('src="/thorn/thorn-lrc.js"'), "thorn.html must load /thorn/thorn-lrc.js");
assert.ok(page.includes('"/thorn/thorn_lrc.wasm"'), "thorn.html must load /thorn/thorn_lrc.wasm");
const sample = page.match(/<textarea id="lrc"[^>]*>([\s\S]*?)<\/textarea>/);
assert.ok(sample, "thorn.html must ship a sample LRC in #lrc");
ThornLrc.instantiate(fs.readFileSync(wasmPath)).then((t) => {
  const lines = t.parse("[ti:x]\n[00:12.00][01:30.50]Chorus 副歌\n[00:05.10] Verse\n[offset:0]\n");
  assert.deepStrictEqual(lines, [
    { startMs: 5100, text: "Verse" }, { startMs: 12000, text: "Chorus 副歌" }, { startMs: 90500, text: "Chorus 副歌" }]);
  assert.strictEqual(t.lineAt(0), -1);
  assert.strictEqual(t.lineAt(12000), 1);
  assert.strictEqual(t.lineAt(1e12), 2);
  const demo = t.parse(sample[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
  assert.ok(demo.length >= 4, "the page's sample LRC must parse into at least 4 lines, got " + demo.length);
  for (let i = 1; i < demo.length; i++) assert.ok(demo[i].startMs >= demo[i - 1].startMs, "sample lines sorted");
  console.log("thorn OK — " + path.basename(wasmPath) + ": " + demo.length + " sample lines");
}).catch((e) => { console.error("THORN FAIL:", e.message); process.exit(1); });
