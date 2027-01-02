#!/usr/bin/env node
// Silhouette gate (Supercell quality gate S1): at 48px, filled solid black with colour and inner detail gone, no two
// figures of one game may share an outline. Overlap = shared area / combined area (IoU); 1 = the same shape.
// The whole monster register is also held to it at 16, 24 and 48px, and each beast must keep its own large outline when small
// (KEEP: overlap with its 96px outline): a shape that needs fine lines to be itself fails at 16px.
// A machine proxy only: it catches twins, it does not prove that a person can name the figure.
//   node lib/dawn-glyph/v1/silhouette.test.js [path/to/dawn-glyph.js]   (CHROME_BIN overrides the browser)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const { spawnSync } = require("child_process");
// MAX_ANY: beasts of different games, which a player never sees side by side, may come a little closer.
const MAX = 0.8, MAX_ANY = 0.85, KEEP = 0.7, SIZES = [16, 24, 48];
const G = require(path.resolve(process.argv[2] || path.join(__dirname, "dawn-glyph.js")));
const ROSTERS = {
  "orbfall and jadefall founders": G.LOOKS.find((l) => l.id === "battle-figure").beasts.concat(["kaiming", "jiuweihu", "xingtian", "yingzhao", "kun"]),
  beastbrawl: ["kappa", "neko", "tengu", "oni", "luwu", "hakutaku", "qiongqi", "genbu", "houou", "tamamo", "kirin", "seiryu"],
  nightwatcher: ["neko", "kappa", "tengu", "oni", "tamamo", "qiongqi", "xuangui", "bifang", "dijiang", "taotie", "orochi"],
  "nightwatcher towers": ["tower-arrow", "tower-flame", "tower-frost"],
  godsgambit: ["hero-tokiren", "hero-seifuu", "hero-retsuyo", "hero-banseki", "oni", "kappa", "neko", "tengu", "ishioni", "tamamo"],
  // every ground of the Dawn Map Lib, so a new terrain is covered the day it is added
  terrain: Object.values(require("../../dawn-map/v1/dawn-map.js").TERRAIN).map((t) => t.glyph),
};
const lib = path.resolve(process.argv[2] || path.join(__dirname, "dawn-glyph.js"));
const chrome = [process.env.CHROME_BIN, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!chrome) { console.error("FAIL no Chrome found: set CHROME_BIN"); process.exit(1); }

const inPage = (rosters, monsters, sizes) => {
  const DG = window.DawnGlyph;
  const shape = (id, N = 48) => {
    const c = document.createElement("canvas"); c.width = c.height = N;
    const x = c.getContext("2d"); DG.draw(x, id, N / 2, N / 2, N - (N < 48 ? 0 : 4), { color: "#000" });
    const px = x.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N), todo = [];
    for (let i = 0; i < N; i++) todo.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
    while (todo.length) { // what the outside reaches is background; eyes and mouths fill up
      const k = todo.pop(); if (out[k] || px[k * 4 + 3] > 100) continue; out[k] = 1;
      const X = k % N, Y = (k / N) | 0;
      if (X) todo.push(k - 1); if (X < N - 1) todo.push(k + 1); if (Y) todo.push(k - N); if (Y < N - 1) todo.push(k + N);
    }
    return out.map((v) => 1 - v);
  };
  const res = {}, kept = [];
  for (const n of sizes) for (const id of monsters) { // small outline against the large one, each scaled to a 96 grid
    const small = shape(id, n), big = shape(id, 96); let a = 0, o = 0;
    for (let i = 0; i < 96 * 96; i++) {
      const X = i % 96, Y = (i / 96) | 0, u = (X - 2) * 96 / 92, v = (Y - 2) * 96 / 92; // the 96px drawing has a 2px margin
      const gx = n < 48 ? u * n / 96 : 2 + u * (n - 4) / 96, gy = n < 48 ? v * n / 96 : 2 + v * (n - 4) / 96;
      const q = gx >= 0 && gy >= 0 && gx < n && gy < n ? small[(gy | 0) * n + (gx | 0)] : 0; a += q & big[i]; o += q | big[i];
    }
    kept.push([a / o, id, n]);
  }
  const jobs = Object.entries(rosters).map(([game, ids]) => [game, ids, 48]).concat(sizes.map((n) => ["every monster at " + n + "px", monsters, n]));
  for (const [game, ids, N] of jobs) {
    const s = ids.map((id) => shape(id, N)), pairs = [], empty = ids.filter((_, i) => !s[i].some(Boolean));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      let a = 0, o = 0; for (let k = 0; k < N * N; k++) { a += s[i][k] & s[j][k]; o += s[i][k] | s[j][k]; }
      pairs.push([o ? a / o : 1, ids[i], ids[j]]);
    }
    res[game] = { empty, pairs: pairs.sort((p, q) => q[0] - p[0]) };
  }
  document.body.textContent = "RESULT" + JSON.stringify({ res, kept }) + "END";
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dawn-sil-"));
let html;
try {
  const page = path.join(dir, "p.html");
  fs.writeFileSync(page, `<!doctype html><body><script src="${pathToFileURL(lib)}"></script><script>(${inPage})(${JSON.stringify(ROSTERS)},${JSON.stringify(G.ids("monster"))},${JSON.stringify(SIZES)})</script>`);
  html = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", `--user-data-dir=${dir}/u`, "--dump-dom", pathToFileURL(page).href], { encoding: "utf8", timeout: 45000 }).stdout || "";
} finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
const m = html.match(/RESULT(.*)END/s);
if (!m) { console.error("FAIL the page drew nothing"); process.exit(1); }
let bad = 0;
const { res, kept } = JSON.parse(m[1].replace(/&amp;/g, "&"));
for (const n of SIZES) {
  const k = kept.filter((r) => r[2] === n).sort((a, b) => a[0] - b[0]), lost = k.filter((r) => !(r[0] >= KEEP));
  if (lost.length) { bad++; console.error(`FAIL at ${n}px these lose their outline: ${lost.map((r) => `${r[1]} ${r[0].toFixed(2)}`).join(", ")} (want ${KEEP})`); }
  else console.log(`ok ${k.length} monsters keep their outline at ${n}px, weakest ${k[0][1]} ${k[0][0].toFixed(2)} (want ${KEEP})`);
}
for (const [game, r] of Object.entries(res)) {
  const max = game.startsWith("every monster") ? MAX_ANY : MAX, twins = r.pairs.filter((p) => p[0] >= max), [top] = r.pairs;
  if (r.empty.length || twins.length) { bad++; console.error(`FAIL ${game}: ${twins.map((p) => `${p[1]} = ${p[2]} (${p[0].toFixed(2)})`).join(", ")} ${r.empty.length ? "blank: " + r.empty : ""}`); }
  else console.log(`ok ${game}: ${r.pairs.length} pairs, closest ${top[1]} / ${top[2]} ${top[0].toFixed(2)} (limit ${max})`);
}
process.exit(bad ? 1 : 0);
