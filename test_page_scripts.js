#!/usr/bin/env node
/* Seam tests for page scripts a visitor relies on that had none: the address checker on /gateway,
 * the GitHub heatmap on the homepage, the category filter on /changelog. Each page's own inline
 * script runs unmodified in a vm with a small fake DOM. No network.
 * Run: node test_page_scripts.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const settle = () => new Promise(r => setImmediate(r));
function inlineScript(file, marker) {
  const s = [...read(file).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(x => x.includes(marker));
  if (!s) throw new Error(`${file}: no inline script containing "${marker}" - test needs updating`);
  return s;
}

function el(attrs = {}) {
  const cls = new Set(), on = {};
  const e = { attrs, value: "", textContent: "", innerHTML: "", hidden: false, children: [],
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c),
      toggle: (c, v) => { (v === undefined ? !cls.has(c) : v) ? cls.add(c) : cls.delete(c); } },
    getAttribute: k => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = String(v); },
    addEventListener: (t, f) => { on[t] = f; }, fire: (t, ev = {}) => on[t](ev),
    querySelector: () => null, scrollIntoView() {}, focus() {} };
  Object.defineProperty(e, "className", { get: () => [...cls].join(" "), set: v => { cls.clear(); v.split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); } });
  return e;
}

/* A browser tab: address bar, history, storage, elements created on first lookup. */
function tab(url, { lists = {}, store = {} } = {}) {
  const byId = {}, winOn = {}, loc = new URL(url);
  const history = { pushed: 0,
    replaceState: (_s, _t, u) => { loc.href = new URL(u, loc).href; },
    pushState: (_s, _t, u) => { history.pushed++; loc.href = new URL(u, loc).href; } };
  const document = { documentElement: { lang: "en" }, title: "", getElementById: id => (byId[id] ||= el()),
    querySelector: () => el(), querySelectorAll: s => lists[s] || [] };
  const localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const window = { location: loc, addEventListener: (t, f) => { winOn[t] = f; } };
  return { byId, loc, history, store, document, back: u => { loc.href = u; winOn.popstate(); },
    ctx: { window, document, history, localStorage, location: loc, navigator: { language: "en" }, URL, URLSearchParams, setTimeout, clearTimeout } };
}

/* ---- /gateway ---- */
function checker() {
  const p = tab("https://dawnstudio.app/gateway");
  vm.runInNewContext(inlineScript("gateway.html", "var OFFICIAL"), p.ctx);
  return address => {
    p.byId.domainInput = Object.assign(p.byId.domainInput || el(), { value: address });
    p.byId.checkForm.fire("submit", { preventDefault() {} });
    const box = p.byId.checkResult;
    return ["ok", "bad", "warn"].filter(c => box.classList.contains(c)).join("+");
  };
}

/* ---- homepage heatmap ---- */
const DAY = 86400000, iso = t => new Date(t).toISOString().slice(0, 10), YEAR = new Date().getUTCFullYear();
/* API answer with one contribution day per [date, count]. */
const api = (...days) => ({ total: {}, contributions: days.map(([date, count]) => ({ date, count, level: count ? 1 : 0 })) });
/* The real API's year filter: no ?y= is every year, ?y=last the past 365 days, ?y=2024 that year. */
const YEARS = Array.from({ length: YEAR - 2019 }, (_, i) => 2020 + i);
const apiByYear = asked => {
  const want = new URL(asked).searchParams.getAll("y"), since = iso(Date.now() - 365 * DAY);
  return api(...YEARS.map(y => [`${y}-01-01`, 1]).filter(([d]) => !want.length || want.includes("all") ||
    want.includes(d.slice(0, 4)) || (want.includes("last") && d >= since)));
};
const TWO_YEARS = api([`${YEAR - 1}-01-05`, 3], [`${YEAR}-01-01`, 4]);
async function heatmap({ url = "https://dawnstudio.app/", reply, store = {} }) {
  const p = tab(url, { store });
  p.ctx.fetch = async asked => {
    if (typeof reply === "function") return { ok: true, status: 200, json: async () => reply(String(asked)) };
    if (reply === undefined) throw new TypeError("offline");
    return { ok: true, status: 200, json: async () => reply, ...(reply.status ? { ok: false, status: reply.status } : {}) };
  };
  vm.runInNewContext(inlineScript("index.html", "dawn-gh-heatmap-all"), p.ctx);
  await settle(); await settle();
  const text = id => p.byId[id].innerHTML.replace(/<[^>]+>/g, "") || p.byId[id].textContent;
  return { ...p, total: () => text("activity-total"), note: () => p.byId["activity-note"].textContent,
    shown: () => +/hm-year-label">(\d+)/.exec(p.byId["activity-graph"].innerHTML)[1],
    cells: () => (p.byId["activity-graph"].innerHTML.match(/hm-cell/g) || []).length,
    pills: () => [...p.byId["activity-years"].innerHTML.matchAll(/data-year="(\d+)" aria-selected="(\w+)"/g)].map(m => [+m[1], m[2] === "true"]),
    pick: y => p.byId["activity-years"].fire("click", { target: { closest: () => el({ "data-year": String(y) }) } }) };
}

/* ---- /changelog ---- */
function journal(query = "") {
  const chips = ["all", "games", "apps", "infra"].map(f => el({ "data-filter": f }));
  const p = tab("https://dawnstudio.app/changelog" + query, { lists: { ".chip-btn": chips } });
  const grid = p.byId.grid = el(); let markup = "";
  Object.defineProperty(grid, "innerHTML", { get: () => markup, set: h => {
    markup = h; grid.children = [...h.matchAll(/<article class='card' data-cat='(\w+)'/g)].map(m => el({ "data-cat": m[1] })); } });
  vm.runInNewContext(inlineScript("changelog.html", "var ENTRIES"), p.ctx);
  const cats = () => grid.children.filter(c => !c.classList.contains("hidden")).map(c => c.getAttribute("data-cat"));
  return { ...p, cats, all: () => grid.children.length, pick: f => chips.find(c => c.attrs["data-filter"] === f).fire("click"),
    pressed: () => chips.filter(c => c.attrs["aria-pressed"] === "true").map(c => c.attrs["data-filter"]) };
}

let failed = 0, knownOpen = 0;
/* known: a bug reported but not yet fixed in the page. Prints BUG without failing the run. */
async function t(name, fn, { known = false } = {}) {
  try { await fn(); console.log(`ok   ${name}${known ? " (known bug now passes - drop the known flag)" : ""}`); }
  catch (e) {
    if (known) { knownOpen++; console.log(`BUG  ${name}\n     ${e.message}`); }
    else { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
  }
}

(async () => {
  await t("gateway: an official address passes however it is pasted", () => {
    const check = checker();
    for (const a of ["openmusic.lol", "https://openmusic.lol/", " HTTPS://WWW.OpenMusic.LOL/song/1?x=2 ", "openmovies.dawnstudio.app", "dawnstudio.app"])
      assert.equal(check(a), "ok", a);
  });
  await t("gateway: an address that borrows a Dawn app name is called not official", () => {
    const check = checker();
    for (const a of ["openmusic.com", "open-music.app", "openmusic.lol.evil.com", "https://openmusic.lol@evil.com/", "evil-openmovies.net", "openmovies.dawnstudio.app.co"])
      assert.equal(check(a), "bad", a);
  });
  await t("gateway: an unrelated address or an empty box is a warning, never a pass", () => {
    const check = checker();
    for (const a of ["example.com", "", "   "]) assert.equal(check(a), "warn", JSON.stringify(a));
  });
  await t("gateway: each verdict replaces the one before", () => {
    const check = checker();
    assert.deepEqual([check("openmusic.lol"), check("openmusic.com"), check("example.com")], ["ok", "bad", "warn"]);
  });
  await t("gateway: the site's own registry address for a listed app is never called not official", () => {
    const check = checker();
    const own = JSON.parse(read("products.json")).products.filter(p => ["OpenMusic", "OpenMovies"].includes(p.name)).map(p => p.url);
    assert.equal(own.length, 2);
    for (const a of own) assert.equal(check(a), "ok", `${a} (from products.json)`);
  }, { known: true }); // OFFICIAL has openmusic.lol only; products.json and every shelf link to openmusic.dawnstudio.app
  await t("gateway: a word that is not an address is never called official", () => {
    const check = checker();
    for (const a of ["constructor", "__proto__"]) assert.notEqual(check(a), "ok", a);
  }, { known: true }); // OFFICIAL[v] also finds names every JS object inherits

  await t("heatmap: live data shows the latest year, unlabelled, and is kept for later", async () => {
    const h = await heatmap({ reply: TWO_YEARS });
    assert.deepEqual([h.total(), h.note(), h.shown(), h.pills()], [`7 contributions since ${YEAR - 1}`, "", YEAR, [[YEAR - 1, false], [YEAR, true]]]);
    assert.deepEqual(JSON.parse(h.store["dawn-gh-heatmap-all"]).payload, TWO_YEARS);
  });
  await t("heatmap: ?y= opens that year; a year with no data opens the latest", async () => {
    assert.equal((await heatmap({ url: `https://dawnstudio.app/?y=${YEAR - 1}`, reply: TWO_YEARS })).shown(), YEAR - 1);
    assert.equal((await heatmap({ url: "https://dawnstudio.app/?y=1999", reply: TWO_YEARS })).shown(), YEAR);
  });
  await t("heatmap: picking a year updates the address, and Back returns to the year before", async () => {
    const h = await heatmap({ reply: TWO_YEARS }), before = h.loc.href;
    h.pick(YEAR - 1);
    assert.deepEqual([h.shown(), h.loc.search, h.history.pushed], [YEAR - 1, `?y=${YEAR - 1}`, 1]);
    h.back(before);
    assert.equal(h.shown(), YEAR);
  });
  await t("heatmap: days still to come are not drawn", async () => {
    const now = Date.now();
    const h = await heatmap({ reply: api([iso(now), 2], [iso(now + 2 * DAY), 0], [iso(now + 3 * DAY), 0]) });
    assert.equal(h.cells(), 1);
  });
  await t("heatmap: API down - the last good data shows, labelled as a snapshot of its date", async () => {
    const store = { "dawn-gh-heatmap-all": JSON.stringify({ t: Date.UTC(2026, 10, 30), payload: TWO_YEARS }) };
    const h = await heatmap({ store });
    assert.equal(h.total(), `7 contributions since ${YEAR - 1}`);
    assert.match(h.note(), /snapshot from Nov 30, 2026/);
  });
  await t("heatmap: API down on a first visit - the built-in snapshot shows, labelled", async () => {
    const h = await heatmap({});
    assert.match(h.total(), /^[\d,]+ contributions since 2020$/);
    assert.match(h.note(), /snapshot from/);
  });
  await t("heatmap: an error or junk answer is a snapshot, never live, and never replaces good data", async () => {
    for (const reply of [{ status: 500 }, {}, { total: {}, contributions: [{ date: "soon", count: 1 }] }, { total: {}, contributions: [] }]) {
      const h = await heatmap({ reply, store: { "dawn-gh-heatmap-all": JSON.stringify({ t: 1, payload: TWO_YEARS }) } });
      assert.match(h.note(), /snapshot/, JSON.stringify(reply));
      assert.deepEqual(JSON.parse(h.store["dawn-gh-heatmap-all"]).payload, TWO_YEARS);
    }
  });

  /* Hector's ruling 2026-11-24 (d02589b): the heatmap covers ALL years, 2020 to now, not just the last
   * year. Since 2026-11-30 (8fbf9e2) one year is drawn at a time, so "all" means every year has a pill
   * and opens. test_repo_claims.py runs these two in CI by name: do not rename, weaken or mark known. */
  const everyYearOpens = (h, years) => {
    assert.ok(read("index.html").includes('id="activity-years"'), "the page has no year selector");
    assert.deepEqual(h.pills().map(([y]) => y), years);
    for (const y of years) { h.pick(y); assert.equal(h.shown(), y); assert.ok(h.cells() > 0, `${y} draws no days`); }
  };
  await t("ruling 2026-11-24: heatmap offers every year from 2020 to now (live)", async () => {
    const h = await heatmap({ reply: apiByYear });
    assert.equal(h.total(), `${YEARS.length} contributions since 2020`);
    everyYearOpens(h, YEARS);
  });
  await t("ruling 2026-11-24: heatmap offers every year from 2020 (built-in snapshot)", async () => {
    const h = await heatmap({}), taken = +/snapshot from \w+ \d+, (\d{4})/.exec(h.note())[1];
    assert.ok(taken >= 2026);
    everyYearOpens(h, YEARS.filter(y => y <= taken));
  });

  await t("changelog: a category shows only its entries, updates count and address; All restores", () => {
    const j = journal(), n = j.all();
    assert.ok(n > 0 && j.cats().length === n);
    j.pick("apps");
    const shown = j.cats();
    assert.ok(shown.length > 0 && shown.length < n && shown.every(c => c === "apps"));
    assert.deepEqual([j.pressed(), j.loc.search], [["apps"], "?cat=apps"]);
    assert.match(j.byId.counts.innerHTML, new RegExp(`<b>${shown.length}</b> shown`));
    j.pick("all");
    assert.deepEqual([j.cats().length, j.loc.search], [n, ""]);
  });
  await t("changelog: a ?cat= link opens filtered; an unknown category shows everything", () => {
    const j = journal("?cat=games");
    assert.ok(j.cats().length && j.cats().every(c => c === "games"));
    assert.deepEqual(j.pressed(), ["games"]);
    const k = journal("?cat=nope");
    assert.equal(k.cats().length, k.all());
  });

  if (failed) { console.log(`${failed} failed`); process.exit(1); }
  console.log(knownOpen ? `all passed (${knownOpen} known bugs open)` : "all passed");
})();
