#!/usr/bin/env node
/* Fleet-rule seam for Dawn Game Chrome v1 + the Dawn Glyph sprite: a real page rendered by the fleet design lint
 * (agent-board tools/design-lint, rule T21 game chrome, conv-482) — fails (exit 1) if:
 *  - a game page that mounts DawnGameChrome (HUD with sprite glyphs adopted into the header, 4 footer tabs) does not
 *    PASS T21 at 360x740;
 *  - the same page with the footer tabs removed (header only) does not FAIL T21 (the rule must still bite).
 * Each fixture is written to a temp dir with this folder's dawn-game-chrome.js and ../../dawn-glyph/v1/dawn-glyph.js
 * next to it, then `node lint.js check <dir> --no-t1` renders it in Chromium.
 * The lint lives in agent-board (DAWN_DESIGN_LINT, else ~/agent-board/tools/design-lint/lint.js). Not there = a loud
 * SKIP line (exit 0, e.g. the GitHub dawn-gate runner); `--strict` turns that into a failure (no silent pass).
 * Run: node lib/dawn-game-chrome/v1/t21.test.js [--strict]
 */
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), { execFileSync } = require("child_process");
const LINT = process.env.DAWN_DESIGN_LINT || path.join(os.homedir(), "agent-board/tools/design-lint/lint.js");
const CHROME = path.join(__dirname, "dawn-game-chrome.js"), GLYPH = path.join(__dirname, "../../dawn-glyph/v1/dawn-glyph.js");
let fails = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);

function page({ tabs }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>T21 fixture</title>
<style>html,body{margin:0;height:100%;background:#12100d;color:#f2ede3;font:16px system-ui,sans-serif;overflow:hidden}
#wrap{position:relative;width:100vw;height:100vh;padding:var(--dgc-top,0) 0 var(--dgc-bottom,0);box-sizing:border-box}
#stage{display:block;width:100%;height:100%;background:#1c1915}
.hud{display:flex;align-items:center;gap:12px;padding:8px 12px;color:#d9a441}.hud span{display:inline-flex;align-items:center;gap:4px}</style>
<script src="dawn-glyph.js"></script><script src="dawn-game-chrome.js"></script></head>
<body><div id="wrap" data-game-surface>
<div class="hud" id="hud"><span>Lv 3</span><span>${"__JADE__"} 120</span><span>${"__FLAME__"} 7</span></div>
<canvas id="stage" width="360" height="600"></canvas></div>
<script>
DawnGlyph.mountSprite(["jade", "flame"]);
var hud = document.getElementById("hud");
hud.innerHTML = hud.innerHTML.replace("__JADE__", DawnGlyph.use("jade", { size: 20, title: "Jade" })).replace("__FLAME__", DawnGlyph.use("flame", { size: 20, title: "Momentum" }));
${tabs
    ? `DawnGameChrome.mount(document.getElementById("wrap"), { adopt: "#hud", tabs: [{ key: "hunt", label: "Hunt" }, { key: "bag", label: "Bag" }, { key: "shop", label: "Shop" }, { key: "me", label: "Me" }] });`
    : `var h = document.createElement("header"); h.setAttribute("data-game-chrome", "header"); h.style.cssText = "position:absolute;top:0;left:0;right:0;background:#201d18";
h.appendChild(hud); document.getElementById("wrap").appendChild(h);`}
</script></body></html>`;
}

function lintT21(name, html) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dgc-t21-" + name + "-"));
  try {
    fs.writeFileSync(path.join(dir, "index.html"), html);
    fs.copyFileSync(CHROME, path.join(dir, "dawn-game-chrome.js"));
    fs.copyFileSync(GLYPH, path.join(dir, "dawn-glyph.js"));
    let out;
    try { out = execFileSync(process.execPath, [LINT, "check", dir, "--no-t1"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 }); }
    catch (e) { out = (e.stdout || "") + (e.stderr || ""); }
    const m = out.match(/^T21 (PASS|FAIL|NA)\b[^\n]*\n((?:  .*\n?)*)/m);
    return m ? { status: m[1], evidence: m[2].trim() } : { status: "NONE", evidence: out.slice(-600) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

if (!fs.existsSync(LINT)) {
  const msg = `design lint not found at ${LINT} — T21 fixtures NOT rendered; set DAWN_DESIGN_LINT`;
  if (process.argv.includes("--strict")) fail(msg); else console.log("SKIP " + msg);
} else {
  const good = lintT21("chrome", page({ tabs: true }));
  if (good.status !== "PASS") fail(`page with DawnGameChrome: T21 ${good.status} (want PASS)\n  ${good.evidence}`);
  else ok(`page with DawnGameChrome + sprite glyphs in the header: T21 PASS — ${good.evidence.split("\n")[0]}`);
  const bad = lintT21("no-tabs", page({ tabs: false }));
  if (bad.status !== "FAIL") fail(`page without footer tabs: T21 ${bad.status} (want FAIL)\n  ${bad.evidence}`);
  else ok(`page without footer tabs: T21 FAIL — ${bad.evidence.split("\n")[0]}`);
}

if (fails) { console.log(`\n${fails} failure(s)`); process.exit(1); }
console.log("OK dawn-game-chrome v1 T21 fixtures");
