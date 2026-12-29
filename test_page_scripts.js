#!/usr/bin/env node
/* Seam tests for page scripts a visitor relies on that had none: the address checker on /gateway,
 * the GitHub heatmap on the homepage, the category filter on /changelog; plus page CSS seams. Each page's own inline
 * script runs unmodified in a vm with a small fake DOM. No network.
 * Also the language switch of every EN / 繁中 page, and the homepage's product routes and fleet strip, over
 * elements read from the page's real markup.
 * Run: node test_page_scripts.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
const { seamTests } = require("./scripts/seam-test.cjs");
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

/* ---- EN / 繁中 switch, homepage routes and fleet strip: the elements are read from the page's own markup ---- */
const BLOCK_PAGES = ["404.html", "pricing.html", "privacy.html"]; // one [data-lang-block] per language
const COPY_PAGES = ["index.html", "apps.html", "open.html", "games.html", "jadefall.html", "treasures.html", "thorn.html"]; // [data-i18n] + a COPY table
const text = s => s.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&middot;/g, "·").replace(/&mdash;/g, "—").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
function node(attrs = {}, own = "") {
  const n = el(attrs), on = {};
  let html = own;
  n.addEventListener = (t, f) => { (on[t] ||= []).push(f); };
  n.fire = (t, ev = {}) => (on[t] || []).forEach(f => f({ type: t, target: n, ...ev }));
  Object.assign(n, { hidden: "hidden" in attrs, focused: 0, style: { setProperty() {} }, focus: () => { n.focused++; },
    appendChild: c => { n.children.push(c); return c; }, closest: () => null, cloneNode: () => n, querySelector: () => node() });
  Object.defineProperty(n, "innerHTML", { get: () => html, set: h => { html = String(h); n.children = []; } });
  Object.defineProperty(n, "textContent", { get: () => text(html) + n.children.map(c => c.textContent).join(""), set: v => { html = String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;"); n.children = []; } });
  return n;
}
function openPage(file, { browser = "en-CA", saved, hash = "" } = {}) {
  const src = read(file), store = saved === undefined ? {} : { "dawn-lang": saved };
  const p = tab(`https://dawnstudio.app/${file}${hash}`, { store });
  const nodes = [], timers = [];
  const markup = src.replace(/<script\b[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of markup.matchAll(/<([a-z][\w-]*)\b([^>]*?)\/?>/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] ?? ""]));
    if (!("id" in attrs || Object.keys(attrs).some(k => /^data-(lang|i18n|product)/.test(k)))) continue;
    const from = m.index + m[0].length, end = markup.indexOf(`</${m[1]}>`, from);
    const n = node(attrs, end < 0 ? "" : markup.slice(from, end));
    n.tag = m[1]; n.className = attrs.class || "";
    nodes.push(n); if (attrs.id) p.byId[attrs.id] = n;
  }
  const all = s => { const m = /^(?:\.([\w-]+))?\[([\w-]+)\]$/.exec(s); return m ? nodes.filter(n => m[2] in n.attrs && (!m[1] || n.classList.contains(m[1]))) : []; };
  Object.assign(p.document, { querySelectorAll: all, querySelector: () => null, body: node(),
    getElementById: id => p.byId[id] || null, createElement: () => node(), createTextNode: v => { const n = node(); n.textContent = v; return n; } });
  Object.assign(p.ctx, { navigator: { language: browser }, performance, requestAnimationFrame() {}, setTimeout: f => { timers.push(f); } });
  const winOn = {};
  Object.assign(p.ctx.window, { ThornLrc: { load: () => new Promise(() => {}) }, scrollTo() {}, requestAnimationFrame() {}, addEventListener: (t, f) => { winOn[t] = f; } });
  vm.createContext(p.ctx);
  vm.runInContext(inlineScript(file, "function setLanguage"), p.ctx, { filename: file });
  if (file === "index.html") vm.runInContext(inlineScript(file, "var FLEET"), p.ctx, { filename: file });
  const buttons = all("[data-lang]");
  return { ...p, all,
    lang: () => p.document.documentElement.lang,
    pressed: () => buttons.filter(b => b.attrs["aria-pressed"] === "true").map(b => b.attrs["data-lang"]),
    blocks: () => all("[data-lang-block]").filter(b => !b.hidden).map(b => b.attrs["data-lang-block"]),
    words: () => all("[data-i18n]").map(n => [n.attrs["data-i18n"], n.textContent.trim()]),
    pick: l => { buttons.find(b => b.attrs["data-lang"] === l).fire("click"); while (timers.length) timers.shift()(); },
    go: h => { p.loc.hash = h; winOn.hashchange({ type: "hashchange" }); } };
}
/* Words that are the same in both languages on purpose, by data-i18n key. */
const SAME_IN_BOTH = /^(ufoTag2|pageTitle)$/;
const PRODUCTS = JSON.parse(read("products.json")).products;

const { t, finish } = seamTests();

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
  });
  await t("gateway: a word that is not an address is never called official", () => {
    const check = checker();
    for (const a of ["constructor", "__proto__"]) assert.notEqual(check(a), "ok", a);
  });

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
   * and opens. The dawn-gate coverage job runs this file; test_repo_claims.py fails if either test is
   * renamed or marked known. */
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

  await t("buttons: every page takes its look from /buttons.css and keeps no copy", () => {
    const own = /^\s*(\.button|\.btn|\.btn-[\w-]+|\.chip-btn|\.copy-btn|\.lang-switch button|\.ctrl button)\b[^{]*\{[^}]*(background|border|border-radius)\s*:/m;
    const pages = ["", "blog/"].flatMap(d => fs.readdirSync(path.join(__dirname, d)).filter(f => f.endsWith(".html")).map(f => d + f));
    const linked = pages.filter(f => fs.readFileSync(path.join(__dirname, f), "utf8").includes('href="/buttons.css"'));
    assert.ok(linked.length >= 21, `only ${linked.length} pages link it`);
    for (const f of pages) for (const m of fs.readFileSync(path.join(__dirname, f), "utf8").matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) assert.ok(!own.test(m[1]), `${f} paints its own button`);
  });

  /* conv-684: a flex item is never narrower than its longest word unless told so; the status pill then left the 320px card.
   * The rendered check is agent-board tools/design-lint/overflow.js (T40). */
  await t("jadefall: a long line title shrinks and breaks, so the status pill stays in the card", () => {
    const rule = read("jadefall.html").match(/^\s*\.line h3 \{([^}]*)\}/m);
    assert.ok(rule, "no .line h3 rule - test needs updating");
    assert.match(rule[1], /min-width:\s*0\b/);
    assert.match(rule[1], /overflow-wrap:\s*anywhere/);
  });

  for (const file of [...BLOCK_PAGES, ...COPY_PAGES]) {
    await t(`language: /${file} follows the browser, and a saved choice beats the browser`, () => {
      const cases = [[{ browser: "en-CA" }, "en"], [{ browser: "zh-HK" }, "zh"], [{ browser: "fr" }, "en"],
        [{ browser: "zh-HK", saved: "en" }, "en"], [{ browser: "en-CA", saved: "zh" }, "zh"]];
      for (const [opts, want] of cases) {
        const p = openPage(file, opts), why = JSON.stringify(opts);
        assert.deepEqual([p.lang(), p.pressed()], [want === "zh" ? "zh-Hant" : "en", [want]], why);
        if (BLOCK_PAGES.includes(file)) assert.deepEqual(p.blocks(), [want], why);
      }
    });
    await t(`language: /${file} switches to 繁中 and back, and keeps the choice`, () => {
      const p = openPage(file), english = p.words();
      p.pick("zh");
      assert.deepEqual([p.lang(), p.pressed(), p.store["dawn-lang"]], ["zh-Hant", ["zh"], "zh"]);
      if (BLOCK_PAGES.includes(file)) assert.deepEqual(p.blocks(), ["zh"]);
      else {
        assert.ok(english.length > 5, "no [data-i18n] words found - test needs updating");
        assert.deepEqual(p.words().filter(([k, w], i) => w === english[i][1] && !/[\u4e00-\u9fff]/.test(w) && !SAME_IN_BOTH.test(k)), [], "still English in 繁中");
      }
      p.pick("en");
      assert.deepEqual([p.lang(), p.pressed(), p.store["dawn-lang"]], ["en", ["en"], "en"]);
      const back = ws => ws.filter(([k]) => k !== "openNumerology").map(([k, w]) => [k, w.replace(/^← /, "")]); // its own test below; the arrow is screen-reader text
      assert.deepEqual(back(p.words()), back(english), "English did not come back as the page first showed it");
    });
  }
  await t("language: home back in English has no Chinese button label", () => {
    const p = openPage("index.html");
    p.pick("zh"); p.pick("en");
    assert.deepEqual(p.words().filter(([k, w]) => /^open/.test(k) && /[\u4e00-\u9fff]/.test(w)), []);
  }, { known: true }); // copy.en.openNumerology is "Open 洛書命理"; the markup says "Open Numerology"

  /* blog/lang.js shares the key "dawn-lang" and saves "cmn" / "cmns" for its two 普通話 stops. */
  for (const file of [...BLOCK_PAGES, ...COPY_PAGES])
    await t(`language: /${file} still shows its text after a visitor picked 普通話 on the blog`, () => {
      for (const saved of ["cmn", "cmns"]) {
        const p = openPage(file, { saved });
        if (BLOCK_PAGES.includes(file)) assert.equal(p.blocks().length, 1, `saved "${saved}": ${p.blocks().length} language blocks visible - the page is blank`);
        else assert.ok(p.words().length > 5 && p.words().every(([, w]) => w), `saved "${saved}": empty words`);
      }
    }, { known: [...BLOCK_PAGES, "thorn.html"].includes(file) });

  await t("home: every card on the shelf opens its own product page, in both languages", () => {
    const cards = openPage("index.html").all(".project[data-product]").map(c => c.attrs["data-product"]);
    assert.ok(cards.length >= 8, `${cards.length} cards`);
    for (const slug of cards) for (const saved of ["en", "zh"]) {
      const p = openPage("index.html", { hash: "#" + slug, saved });
      assert.equal(p.byId["product-page"].hidden, false, `#${slug} does not open`);
      assert.ok(p.document.title.endsWith(" · Dawn Studio"), slug);
      assert.match(p.byId["product-open"].href, /^https:\/\//, slug);
      for (const id of ["product-title", "product-kicker", "product-pitch", "product-detail"]) assert.ok(p.byId[id].textContent && p.byId[id].textContent !== "undefined", `${slug} ${saved}: ${id} is empty`);
      if (saved === "zh") assert.match(p.byId["product-pitch"].textContent, /[\u4e00-\u9fff]/, slug);
    }
  });
  await t("home: moving between a product and the shelf updates page, title and focus; an unknown name shows the shelf", () => {
    const p = openPage("index.html"), page = p.byId["product-page"];
    assert.deepEqual([page.hidden, p.document.title], [true, "Dawn Studio"]);
    p.go("#OpenQ");
    assert.deepEqual([page.hidden, p.document.title, p.byId["product-title"].focused], [false, "OpenQ · Dawn Studio", 1]);
    p.pick("zh");
    assert.match(p.byId["product-pitch"].textContent, /[\u4e00-\u9fff]/);
    for (const h of ["#apps", "#no-such-product"]) { p.go("#openq"); p.go(h); assert.deepEqual([page.hidden, p.document.title], [true, "Dawn Studio"], h); }
  });
  await t("home: a hash that names a built-in object property shows the shelf", () => {
    assert.equal(openPage("index.html", { hash: "#constructor" }).byId["product-page"].hidden, true);
  }, { known: true }); // products["constructor"] is Object's own constructor, so route() takes it for a product and throws
  await t("home: the fleet strip shows every registry product once, with the registry's own counts, in both languages", () => {
    const want = PRODUCTS.filter(p => p.status !== "gelled" && p.shelf !== "game"), live = want.filter(p => p.status === "live");
    const p = openPage("index.html"), id = p.byId, urls = g => id[g].children.map(c => c.href).sort();
    for (const [lang, line] of [["en", `${want.length} projects · ${live.length} live · ${want.length - live.length} initialized`],
      ["zh", `${want.length} 個項目 · ${live.length} 個已上線 · ${want.length - live.length} 個已初始化`]]) {
      p.pick(lang);
      assert.equal(id["fleet-counts"].textContent, line);
      assert.deepEqual([id["fleet-live-count"].textContent, id["fleet-landing-count"].textContent], [String(live.length), String(want.length - live.length)]);
      assert.deepEqual(urls("fleet-live-grid"), live.map(x => x.url).sort());
      assert.deepEqual(urls("fleet-landing-grid"), want.filter(x => x.status !== "live").map(x => x.url).sort());
    }
  });
  const said = (p, key) => +/\d+/.exec(p.words().find(([k]) => k === key)[1])[0];
  await t("home: \"Show all N apps\" says how many cards the shelf has", () => {
    for (const saved of ["en", "zh"]) { const p = openPage("index.html", { saved }); assert.equal(said(p, "shelfMore"), p.all(".project[data-product]").length); }
  });
  await t("home: \"Show all N projects\" says how many projects the fleet strip has", () => {
    for (const saved of ["en", "zh"]) { const p = openPage("index.html", { saved }); assert.equal(said(p, "fleetMore"), PRODUCTS.filter(x => x.status !== "gelled" && x.shelf !== "game").length); }
  }, { known: true }); // the number is typed into the copy table; the strip under it is generated

  finish();
})();
