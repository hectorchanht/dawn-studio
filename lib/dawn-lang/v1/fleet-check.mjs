#!/usr/bin/env node
/* Dawn Lang fleet check — opens every shelf product in a real browser and fails when one drops the visitor's language.
 *
 * For each adopted product, in a clean profile each time:
 *   hop     <url>?lang=zh shows Chinese, <url>?lang=en shows English   (not for an "only" product)
 *   reload  the same page without ?lang= still shows it
 *   onward  every link to another Dawn page carries the visitor's language
 *   lib     dawn-lang.js runs on the page
 *   copy    a bundled app's own copy of dawn-lang.js ("copy" in fleet.json) is byte-identical
 * BLOCKED: Cloudflare challenged this machine (403 + cf-mitigated), which GitHub's runners often get; not a failure.
 * A product that is neither adopted nor pending fails; a pending one that passes fails as STALE.
 *
 *   node lib/dawn-lang/v1/fleet-check.mjs [slug ...] [--at slug=http://localhost:8080/]   live, or one product elsewhere
 *   node lib/dawn-lang/v1/fleet-check.mjs --selftest                                      offline, no browser
 * Needs playwright (`npm i --no-save playwright`); PLAYWRIGHT=<folder> points at an installed one.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const HERE = import.meta.dirname, ROOT = path.join(HERE, "../../.."), require = createRequire(import.meta.url);
const Lang = require("./dawn-lang.js");
const FLEET = JSON.parse(fs.readFileSync(path.join(HERE, "fleet.json"), "utf8"));

/** What went wrong on one visit; [] when the language survived. */
export function faults(seen, want, only) {
  const out = [];
  if (!seen.lib) out.push("dawn-lang.js is not running on the page");
  if (!only) {
    if (Lang.norm(seen.hop) !== want) out.push(`?lang=${want} shows "${seen.hop}"`);
    if (Lang.norm(seen.reload) !== want) out.push(`a reload after ?lang=${want} shows "${seen.reload}"`);
  }
  for (const h of seen.links) if (Lang.norm(new URL(h).searchParams.get("lang")) !== want) out.push(`link drops ${want}: ${h}`);
  return out;
}
/** Cloudflare asked the prober to prove it is no bot (403 + cf-mitigated): the product never saw the visit. */
export const challenged = (status, headers) => status === 403 && headers?.["cf-mitigated"] === "challenge";
class Blocked extends Error {}
export function verdict(slug, bad, fleet = FLEET) {
  const why = fleet.pending[slug];
  if (why) return bad.length ? { ok: true, msg: `${slug}: PENDING — ${why}` } : { ok: false, msg: `${slug}: STALE — it passes now; move it from pending to adopted` };
  if (!fleet.adopted[slug]) return { ok: false, msg: `${slug}: not listed in fleet.json; adopt dawn-lang.js` };
  return bad.length ? { ok: false, msg: `${slug}: ${bad.slice(0, 4).join("; ")}${bad.length > 4 ? ` (+${bad.length - 4})` : ""}` } : { ok: true, msg: `${slug}: language kept` };
}

function selftest() {
  const good = { lib: true, hop: "zh-Hant", reload: "zh-HK", links: ["https://b.dawnstudio.app/?lang=zh"] }, f = { pending: { p: "why" }, adopted: { a: {} } };
  const cases = [
    ["kept", faults(good, "zh").length === 0], ["lost on the hop", faults({ ...good, hop: "en" }, "zh").length === 1],
    ["lost on reload", faults({ ...good, reload: "en" }, "zh").length === 1], ["lost on a link", faults({ ...good, links: ["https://b.dawnstudio.app/"] }, "zh").length === 1],
    ["one-language app still has to carry it", faults({ lib: true, hop: "en", reload: "en", links: ["https://b.dawnstudio.app/"] }, "zh", "en").length === 1],
    ["a page without the lib cannot pass", faults({ ...good, lib: false, links: [] }, "zh", "en").length === 1],
    ["a challenge is not a lost language", challenged(403, { "cf-mitigated": "challenge" })], ["a plain 403 is a fault", !challenged(403, {})],
    ["adopted ok", verdict("a", [], f).ok], ["adopted broken", !verdict("a", ["x"], f).ok], ["pending", verdict("p", ["x"], f).ok],
    ["stale pending", !verdict("p", [], f).ok], ["unlisted", !verdict("n", [], f).ok],
  ];
  for (const [n, ok] of cases) console.log(`${ok ? "ok  " : "FAIL"} ${n}`);
  process.exit(cases.every(c => c[1]) ? 0 : 1);
}
if (process.argv.includes("--selftest")) selftest();

const args = process.argv.slice(2), at = {}, pickd = [];
for (let i = 0; i < args.length; i++) if (args[i] === "--at") { const [s, ...u] = args[++i].split("="); at[s] = u.join("="); pickd.push(s); } else pickd.push(args[i]);
const shelf = JSON.parse(fs.readFileSync(path.join(ROOT, "products.json"), "utf8"));
const urls = Object.fromEntries((shelf.products || shelf).filter(p => p.status !== "gelled" && p.url).map(p => [p.slug, p.url]));
Object.assign(urls, FLEET.extra, at);
const slugs = pickd.length ? pickd : Object.keys(urls);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const browser = await chromium.launch();

async function visit(url, want) {
  const ctx = await browser.newContext({ locale: want === "zh" ? "en-US" : "zh-HK" }), page = await ctx.newPage();
  /* the check is not a visitor: no analytics */
  await ctx.route(/posthog|\/ingest\/|google-analytics|googletagmanager/, r => r.abort());
  const go = async u => { const res = await page.goto(u, { waitUntil: "commit", timeout: 45000 }); if (challenged(res?.status(), res?.headers())) throw new Blocked(); await page.waitForLoadState("load", { timeout: 45000 }); await page.waitForTimeout(1500); return page.evaluate(() => document.documentElement.lang); };
  try {
    const u = new URL(url); u.searchParams.set("lang", want);
    const hop = await go(u.href), here = new URL(page.url()).origin;
    const all = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map(a => a.href));
    const reload = await go(url);
    const links = [...new Set(all)].filter(h => { try { return new URL(h).origin !== here && Lang.href(Object.assign(new URL(h), { search: "" }).href, want, here) !== Object.assign(new URL(h), { search: "" }).href; } catch { return false; } });
    return { hop, reload, links, lib: await page.evaluate(() => typeof DawnLang === "object") };
  } finally { ctx.close().catch(() => {}); /* not awaited: a page that keeps reloading can hold it open */ }
}
const failed = [];
/** Playwright gives page.evaluate no time limit; one stuck page must not hold the whole check. */
const within = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };
async function one(slug) {
  const only = FLEET.adopted[slug]?.only ?? process.env.ONLY?.split(",").includes(slug); let bad = [];
  try { for (const want of ["zh", "en"]) bad.push(...faults(await within(120000, visit(urls[slug], want)), want, only));
    const copy = !(slug in at) && FLEET.adopted[slug]?.copy;
    if (copy && await (await fetch(copy, { cache: "no-store" })).text() !== fs.readFileSync(path.join(HERE, "dawn-lang.js"), "utf8")) bad.push(`${copy} is not the current dawn-lang.js`); }
  catch (e) { if (e instanceof Blocked) { const m = `BLOCKED ${slug}: Cloudflare challenged this machine, so nothing was checked; run it from another one`; return console.log(`${m}\n::warning title=dawn-lang fleet-check::${m}`); }
    bad = [`did not load: ${String(e.message).split("\n")[0]}`]; }
  const v = slug in at ? verdict(slug, bad, { pending: {}, adopted: { [slug]: {} } }) : verdict(slug, bad); // --at asks about that build, not the roster
  console.log((v.ok ? "ok   " : "FAIL ") + v.msg); if (!v.ok) failed.push(v.msg);
}
const queue = slugs.slice();
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await one(queue.shift()); }));
await within(10000, browser.close()).catch(() => {});
if (failed.length) console.log(`::error title=dawn-lang fleet-check::${failed.join("%0A")}`);
process.exit(failed.length ? 1 : 0);
