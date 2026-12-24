#!/usr/bin/env node
// Shelf counts seam (design lint T30 "live numbers", conv-567).
// The header counts on /apps, /open and /games ("56 apps · 19 open now") must follow the filter:
// a typed search that hides cards must change the header ("3 / 56 apps"), never leave the load-time number.
// Runs each page's own inline script in a small DOM stub, types a query, and reads #counts before and after.
// --selftest: also proves the check FAILS on a copy whose header is written once at load (the old bug).
'use strict'
const fs = require('fs'), path = require('path'), vm = require('vm')
const ROOT = __dirname
const PAGES = [
  { file: 'apps.html', noun: 'apps', min: 23 }, // 20 + ClipBin/Holdr/Pennyvest (GOAT shelf completeness 2026-12-23); named pin in check-card-logos.py
  { file: 'open.html', noun: 'products' },
  { file: 'games.html', noun: 'games' },
]

function el(id) {
  const attrs = {}, cls = new Set(), listeners = {}
  const e = {
    id, value: '', placeholder: '', textContent: '', _html: '', children: [],
    classList: { toggle(c, on) { (on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c) }, contains: c => cls.has(c) },
    getAttribute: k => (k in attrs ? attrs[k] : null), setAttribute(k, v) { attrs[k] = String(v) },
    addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f) },
    fire(t) { (listeners[t] || []).forEach(f => f({ target: e })) },
  }
  Object.defineProperty(e, 'innerHTML', {
    get() { return e._html },
    set(h) { // a grid: one child per <article>, carrying its data-* attributes
      e._html = h
      e.children = (h.match(/<article\b[^>]*>/g) || []).map(tag => {
        const c = el('card'); for (const m of tag.matchAll(/(data-[\w-]+)='([^']*)'/g)) c.setAttribute(m[1], m[2].replace(/&amp;/g, '&')); return c
      })
    },
  })
  return e
}

function run(file, src) {
  const html = src || fs.readFileSync(path.join(ROOT, file), 'utf8')
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
  const code = scripts.find(s => /function applyFilter\b/.test(s))
  if (!code) throw new Error(`${file}: no inline script with applyFilter`)
  const byId = {}
  const document = {
    documentElement: {}, getElementById: id => (byId[id] = byId[id] || el(id)),
    querySelectorAll: () => [],
  }
  const ctx = { document, navigator: { language: 'en' }, localStorage: { getItem: () => null, setItem() {} }, console }
  vm.runInNewContext(code, ctx, { filename: file })
  const text = () => (byId.counts ? byId.counts.innerHTML : '').replace(/<[^>]+>/g, '')
  const cards = () => Object.keys(byId).filter(k => /^grid-/.test(k)).flatMap(k => byId[k].children)
  const shown = () => cards().filter(c => !c.classList.contains('hidden')).length
  return { byId, text, cards, shown }
}

function checkPage(p, src) {
  const errs = []
  const pg = run(p.file, src)
  const total = pg.cards().length
  const before = pg.text()
  if (!total) return [`${p.file}: no cards rendered`]
  if (p.min && total < p.min) errs.push(`${p.file}: ${total} cards < shelf minimum ${p.min} — a product fell off the shelf`)
  if (!new RegExp(`\\b${total} ${p.noun}\\b`).test(before)) errs.push(`${p.file}: header 「${before}」 does not say ${total} ${p.noun} at load`)
  // a query that keeps some cards and hides others: the first card's first key word
  const q = pg.cards()[0].getAttribute('data-keys').split(/\s+/).find(w => w.length >= 3 && pg.cards().some(c => !c.getAttribute('data-keys').includes(w)))
  pg.byId.q.value = q; pg.byId.q.fire('input')
  const n = pg.shown(), after = pg.text()
  if (!(n > 0 && n < total)) errs.push(`${p.file}: query "${q}" did not narrow the list (${n}/${total})`)
  else if (!new RegExp(`\\b${n} / ${total} ${p.noun}\\b`).test(after)) errs.push(`${p.file}: list went ${total} → ${n} after "${q}" but header says 「${after}」 — compute it in applyFilter`)
  pg.byId.q.value = 'zzqx-nothing'; pg.byId.q.fire('input')
  if (!new RegExp(`\\b0 / ${total} ${p.noun}\\b`).test(pg.text())) errs.push(`${p.file}: empty result but header says 「${pg.text()}」`)
  pg.byId.q.value = ''; pg.byId.q.fire('input')
  if (pg.text() !== before) errs.push(`${p.file}: clearing the search did not restore 「${before}」 (got 「${pg.text()}」)`)
  return errs
}

function main() {
  let errs = []
  for (const p of PAGES) errs = errs.concat(checkPage(p))
  if (process.argv.includes('--selftest')) {
    // broken copy: header written once at load, filter path never touches it — must FAIL
    const src = fs.readFileSync(path.join(ROOT, 'apps.html'), 'utf8')
      .replace(/\n\s*\/\/ T30 live numbers[^\n]*\n[^\n]*getElementById\("counts"\)[^\n]*/, '')
      .replace('function render() {', 'function render() {\n      document.getElementById("counts").innerHTML = COPY[lang].counts(ITEMS.length, ITEMS.length, 0);')
    const broken = checkPage(PAGES[0], src)
    if (!broken.length) errs.push('selftest: a header written once at load was NOT caught — the check is blind')
    else console.log('selftest OK: snapshot header caught →', broken[0])
  }
  if (errs.length) { console.error('FAIL shelf counts (T30):\n  ' + errs.join('\n  ')); process.exit(1) }
  console.log(`OK shelf counts (T30): ${PAGES.map(p => p.file).join(', ')} — header follows the filter`)
}
main()
