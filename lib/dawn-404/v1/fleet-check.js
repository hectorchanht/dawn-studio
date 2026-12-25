#!/usr/bin/env node
/* Fleet check for Dawn 404 v1 — every shelf product answers an unknown path with HTTP 404 and the ONE shared page.
 *
 * For each shelf product (products.json, not gelled) it GETs <product url>dawn-404-probe-<n> and classifies:
 *   SHARED — HTTP 404 + the stub that loads https://dawnstudio.app/lib/dawn-404/v1/dawn-404.js for THIS slug: ok.
 *   SOFT   — HTTP 2xx (the SPA fallback serves the home page; a broken link is invisible to users, crawlers and
 *            monitors): fails unless the slug is in fleet.json "pending" with the reason it is still open.
 *   OWN    — HTTP 404 but not the shared page: fails unless listed in fleet.json "own" with its reason.
 *   WRONG  — the shared stub carries another product's slug (a copied 404.html): always fails.
 *   BLOCKED — Cloudflare challenged the prober (403 + cf-mitigated: challenge) on both clients: the product never
 *            answered, so it is neither ok nor broken. Printed and raised as a GitHub warning, never counted as ok.
 *            A 403 without that header is the product's own answer and fails.
 *   STALE  — a "pending" / "own" entry for a product that already serves the shared page: fails (lists only shrink).
 *
 *   node lib/dawn-404/v1/fleet-check.js             live: every shelf product
 *   node lib/dawn-404/v1/fleet-check.js --selftest  offline: proves each state above
 */
"use strict";
const fs = require("fs"), path = require("path");
const { execFile } = require("child_process");
const UA = "dawn-404-probe/1 (+https://dawnstudio.app)";
const ROOT = path.join(__dirname, "..", "..", "..");
const { LIB } = require("./stub.js");
const FLEET = JSON.parse(fs.readFileSync(path.join(__dirname, "fleet.json"), "utf8"));

/** Classify one probe answer. */
function classify(slug, status, html, mitigated) {
  if (status === 403 && mitigated === "challenge") return { state: "BLOCKED", why: "Cloudflare challenged the prober; the product was not reached" };
  const m = new RegExp(`<script src="${LIB.replace(/[.]/g, "\\.")}" data-product="([^"]*)"`).exec(html || "");
  if (status >= 200 && status < 300) return { state: "SOFT", why: `HTTP ${status} for an unknown path` };
  if (status !== 404) return { state: "OTHER", why: `HTTP ${status} for an unknown path` };
  if (!m) return { state: "OWN", why: "HTTP 404 with its own page, not the shared one" };
  if (m[1] !== slug) return { state: "WRONG", why: `shared stub says data-product="${m[1]}"` };
  return { state: "SHARED", why: "HTTP 404 + shared page" };
}

/** ok / message for one product. */
function verdict(slug, c, fleet = FLEET) {
  const pend = fleet.pending[slug], own = fleet.own[slug];
  if (c.state === "SHARED") return (pend || own) ? { ok: false, msg: `${slug}: STALE — serves the shared 404 now; drop it from fleet.json ${pend ? "pending" : "own"}` } : { ok: true, msg: `${slug}: shared 404` };
  if (c.state === "WRONG") return { ok: false, msg: `${slug}: WRONG — ${c.why}; re-make 404.html with stub.js ${slug}` };
  if (c.state === "BLOCKED") return { ok: false, blocked: true, msg: `${slug}: BLOCKED — ${c.why}` };
  if (c.state === "SOFT" && pend) return { ok: true, msg: `${slug}: PENDING (${c.why}) — ${pend}` };
  if (c.state === "OWN" && own) return { ok: true, msg: `${slug}: OWN 404 (listed) — ${own}` };
  return { ok: false, msg: `${slug}: ${c.state} — ${c.why}. Ship 404.html from stub.js ${slug} (or a router rule that 404s unknown routes)` };
}

function products() {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, "products.json"), "utf8"));
  return (Array.isArray(d) ? d : d.products).filter(p => p.status !== "gelled" && p.url && !(p.slug in FLEET.exempt));
}

/** Who answered: tells an edge block (cf-mitigated) or an origin error apart from the product's own page. */
function trace(headers) {
  return ["server", "cf-mitigated", "cf-ray", "location"].map(k => headers.get(k) && `${k}=${headers.get(k)}`).filter(Boolean).join(" ");
}

/** One GET, through fetch; when the edge challenges that client, once more through curl (from GitHub runners the
 *  Workers-hosted products challenge Node's fetch while curl gets the product's own answer, 2026-12-24). */
async function probe(url) {
  const r = await fetch(url, { redirect: "follow", headers: { "cache-control": "no-cache", "user-agent": UA }, signal: AbortSignal.timeout(20000) });
  const a = { status: r.status, html: await r.text(), mitigated: r.headers.get("cf-mitigated"), trace: trace(r.headers) };
  if (a.mitigated !== "challenge") return a;
  const out = await new Promise(done => execFile("curl", ["-sSL", "-m", "20", "-A", UA, "-w", "\n%{http_code} %header{cf-mitigated}", url],
    { maxBuffer: 1 << 25 }, (e, stdout) => done(e ? null : stdout)));
  if (out === null) return a;
  const cut = out.lastIndexOf("\n"), [status, mitigated] = out.slice(cut + 1).split(" ");
  return { status: Number(status), html: out.slice(0, cut), mitigated, trace: "via=curl" };
}

/** One GitHub annotation naming every failure. Job logs need repo admin; annotations are readable by anyone
 *  (GET /repos/<repo>/check-runs/<job id>/annotations). GitHub keeps 10 per step, so all failures go in one. */
function annotation(lines, level = "error") {
  const esc = s => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return `::${level} title=dawn-404 fleet-check::${esc(lines.join("\n"))}`;
}

async function live() {
  const failed = [], blocked = [];
  const fail = m => { failed.push(m); console.log("FAIL " + m); };
  const all = products(), slugs = new Set(all.map(p => p.slug));
  for (const k of ["pending", "own"]) for (const s of Object.keys(FLEET[k])) if (!slugs.has(s)) fail(`${s}: in fleet.json ${k} but not a live shelf product`);
  const n = Date.now().toString(36), queue = [...all];
  const worker = async () => {
    for (let p; (p = queue.shift());) {
      const url = p.url.replace(/\/?$/, "/") + "dawn-404-probe-" + n;
      try {
        const a = await probe(url);
        const v = verdict(p.slug, classify(p.slug, a.status, a.html, a.mitigated));
        const line = `${v.msg}  [${url}]`;
        if (v.ok) console.log("ok   " + line);
        else if (v.blocked) { blocked.push(line); console.log("BLOCKED " + line); }
        else fail(`${line} ${a.trace}`);
      } catch (e) { fail(`${p.slug}: ${e.message}${e.cause ? ` (${e.cause.code || e.cause.message})` : ""}  [${url}]`); }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`${all.length} products probed, ${blocked.length} blocked at the edge (not proven)`);
  if (blocked.length && process.env.GITHUB_ACTIONS) console.log(annotation(blocked, "warning"));
  if (failed.length && process.env.GITHUB_ACTIONS) console.log(annotation(failed));
  return failed.length;
}

async function selftest() {
  let fails = 0; const expect = (cond, m) => { if (!cond) { fails++; console.log("FAIL selftest: " + m); } else console.log("ok   selftest: " + m); };
  const { stub } = require("./stub.js");
  const page = stub({ product: "g", name: "G", type: "app" });
  const F = { pending: {}, own: {}, exempt: {} };
  expect(verdict("g", classify("g", 404, page), F).ok, "404 + the shared stub for this slug passes");
  expect(!verdict("g", classify("g", 200, "<html>home</html>"), F).ok, "a soft-200 home shell fails");
  expect(!verdict("g", classify("g", 404, "<h1>Not found</h1>"), F).ok, "a private 404 page fails when not listed in own");
  expect(!verdict("g", classify("g", 404, stub({ product: "other", name: "O", type: "app" })), F).ok, "another product's copied stub fails (WRONG)");
  expect(!verdict("g", classify("g", 500, page), F).ok, "a 500 for an unknown path fails");
  F.pending.g = "rollout open";
  expect(verdict("g", classify("g", 200, "home"), F).ok, "pending excuses soft-200 while open");
  expect(!verdict("g", classify("g", 404, page), F).ok, "a pending entry for a product already shared fails (STALE)");
  expect(!verdict("g", classify("g", 404, "<h1>own</h1>"), F).ok, "pending does not excuse a private 404 page");
  delete F.pending.g; F.own.g = "framework 404";
  expect(verdict("g", classify("g", 404, "<h1>own</h1>"), F).ok, "a listed own 404 passes");
  expect(!verdict("g", classify("g", 200, "home"), F).ok, "own does not excuse soft-200");
  expect(!verdict("g", classify("g", 404, page), F).ok, "an own entry for a product already shared fails (STALE)");
  F.own = {};
  const block = verdict("g", classify("g", 403, "Just a moment...", "challenge"), F);
  expect(!block.ok && block.blocked, "an edge challenge is BLOCKED: not ok, not the product's failure");
  const own403 = verdict("g", classify("g", 403, "no", null), F);
  expect(!own403.ok && !own403.blocked, "a 403 the product itself sends fails");
  const soft = verdict("g", classify("g", 200, "home", "challenge"), F);
  expect(!soft.ok && !soft.blocked, "a soft-200 is never excused as BLOCKED");
  // The real probe() against a local edge: fetch is challenged, curl is let through on /open only.
  let hits = 0;
  const srv = require("http").createServer((q, res) => {
    hits++;
    if (q.url === "/open" && hits % 2 === 0) { res.writeHead(200); return res.end("home\nshell"); }
    res.writeHead(403, { "cf-mitigated": "challenge" }); res.end("Just a moment...");
  });
  await new Promise(done => srv.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${srv.address().port}`;
  const open = await probe(at + "/open"), shut = await probe(at + "/shut");
  srv.close(); srv.closeAllConnections();
  expect(hits === 4 && classify("g", open.status, open.html, open.mitigated).state === "SOFT" && open.html === "home\nshell", "a challenged fetch is asked again with curl, and the soft-200 behind it still fails");
  expect(classify("g", shut.status, shut.html, shut.mitigated).state === "BLOCKED", "challenged on both clients is BLOCKED");
  const a = annotation(["g: HTTP 403 100%", "h: HTTP 500"]);
  expect(!a.includes("\n") && a.includes("HTTP 403 100%25%0Ah: HTTP 500"), "one annotation line names every failure");
  return fails;
}

module.exports = { classify, verdict };

if (require.main === module) (async () => {
  const fails = process.argv.includes("--selftest") ? await selftest() : await live();
  console.log(fails ? `${fails} FAILED` : "dawn-404 fleet ok");
  process.exit(fails ? 1 : 0);
})();
