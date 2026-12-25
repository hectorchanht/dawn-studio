// Dawn Space shared module — the one seam-test suite that owns its rules.
// `node lib/dawn-space/v1/dawn-space.test.js` (offline) or `node lib/dawn-space/v1/dawn-space.test.js --live` (also: the served copy at
// https://dawnstudio.app/lib/dawn-space/v1/dawn-space.js matches this repo byte for byte, and every product that uses it
// loads that URL and pins this file's MD5). Set DAWN_KIT_BASE to check a preview deployment instead.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DS = require('./dawn-space.js');

let failed = 0, passed = 0;
function ok(cond, name) { if (cond) passed++; else { failed++; console.error('FAIL ' + name); } }
const FILE = path.join(__dirname, 'dawn-space.js');
const SRC = fs.readFileSync(FILE, 'utf8');
const MD5 = crypto.createHash('md5').update(fs.readFileSync(FILE)).digest('hex');

// --- privacy: the module itself -------------------------------------------------------------
const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bDA\.|posthog|navigator\.|document\.cookie|import\s*\(|sessionStorage|indexedDB/i.test(code),
  'privacy: the shared module makes no network call, has no analytics hook, reads no cookie');
ok(!/localStorage/.test(code), 'device-local storage is handed in by the page, never reached for globally');

// --- config guard: a broken product config fails at load, loudly -----------------------------------
const strings = l => Object.fromEntries(DS.STRINGS.concat(DS.NUMBER_STRINGS).map(k => [k, l + ':' + k]));
const base = () => ({
  key: 'fixture-space-v1', file: 'fixture-space.json', href: id => '#d-' + id, checkFirst: true,
  bridges: [{ id: 'sib', url: 'https://sib.dawnstudio.app/#x', anchor: 'x', product: 'Sib', en: 'e', zh: 'z' }],
  strings: { en: strings('en'), zh: strings('zh') }
});
ok(DS.configProblems(base()).length === 0, 'fixture: a good config passes');
const bad = f => { const c = base(); f(c); return DS.configProblems(c).length > 0; };
ok(bad(c => { c.key = 'NoVersion'; }), 'config: storage key without -vN refused');
ok(bad(c => { delete c.strings.zh.forget; }), 'config: a missing 繁中 string refused');
ok(bad(c => { c.bridges[0].url = 'https://evil.example/'; }), 'config: a bridge off dawnstudio.app refused');
ok(bad(c => { c.bridges[0].url = 'https://dawnstudio.app.evil.example/'; }), 'config: a look-alike bridge host refused');
ok(bad(c => { c.numbers = [{ id: 'income', en: 'a', zh: 'b' }]; }), 'config: numbers without currencies refused');
let threw = false; try { DS.checklist(Object.assign(base(), { key: 'x' })); } catch (e) { threw = /DawnSpace config/.test(e.message); }
ok(threw, 'checklist() throws on a bad config instead of rendering a broken Space');

// --- the model: plain (no numbers) and with the private-number notebook -----------------------------
const plain = DS.checklist(base());
const nums = DS.checklist(Object.assign(base(), { key: 'fixture2-space-v1', numbers: [{ id: 'income', en: 'Income', zh: '收入' }, { id: 'years', en: 'Years', zh: '年' }], currencies: ['HKD', 'CAD'] }));
const ids = ['alpha', 'beta', 'gamma'];
ok(JSON.stringify(plain.empty()) === '{"v":1,"progress":{}}', 'stored format v1 (plain) unchanged: {v,progress}');
ok(JSON.stringify(nums.empty()) === '{"v":1,"progress":{},"numbers":{},"currency":"HKD"}', 'stored format v1 (numbers) unchanged: {v,progress,numbers,currency}');
let s = plain.empty();
plain.setDone(s, 'alpha', true); plain.setNote(s, 'beta', 'ask'); plain.setDone(s, 'Bad Id', true);
ok(plain.progress(s, ids).done === 1 && plain.progress(s, ids).total === 3 && !('Bad Id' in s.progress), 'progress counts done rows; bad id refused');
plain.setNote(s, 'beta', ''); ok(!('beta' in s.progress), 'empty entry is tidied away');
ok(plain.setNote(plain.empty(), 'x', 'y'.repeat(5000)).progress.x.note.length === DS.NOTE_MAX, 'notes are capped');
let n = nums.empty();
nums.setNumber(n, 'income', '420,000'); nums.setNumber(n, 'years', '15');
ok(n.numbers.income === 420000 && n.numbers.years === 15, 'numbers parse with thousands separators');
nums.setNumber(n, 'income', '-5'); nums.setNumber(n, 'income', 'abc'); ok(n.numbers.income === 420000, 'negative / garbage number refused, old value kept');
nums.setNumber(n, 'bogus', '1'); ok(!('bogus' in n.numbers), 'unknown number field refused');
nums.setNumber(n, 'years', ''); ok(!('years' in n.numbers), 'clearing a number removes it');
nums.setCurrency(n, 'BTC'); ok(n.currency === 'HKD', 'unknown currency refused');
ok(!plain.setNumber && !plain.NUMBERS, 'a plain Space exposes no number API');

// --- export / import: round trip exact, malformed refused whole ---------------------------------------
[[plain, s], [nums, n]].forEach(([sp, st], i) => {
  const rt = sp.parse(sp.serialize(st));
  ok(!rt.error && JSON.stringify(rt.state) === JSON.stringify(st), 'export -> import round-trips exactly (' + i + ')');
});
['nope', '[]', 'null', '{"v":2,"progress":{}}', '{"v":1}', '{"v":1,"progress":[]}', '{"v":1,"progress":{"Bad Id":{}}}',
 '{"v":1,"progress":{"a":{"done":"yes"}}}', '{"v":1,"progress":{"a":{"note":5}}}', '{"v":1,"progress":{"a":{"note":"' + 'x'.repeat(2001) + '"}}}',
 '{"v":1,"progress":{"a":{"done":true},"B":{}}}'
].forEach(b => ok(!!plain.parse(b).error && !plain.parse(b).state, 'malformed import refused whole: ' + b.slice(0, 60)));
['{"v":1,"progress":{}}', '{"v":1,"progress":{},"numbers":{"income":-1}}', '{"v":1,"progress":{},"numbers":{"income":"1"}}',
 '{"v":1,"progress":{},"numbers":{"salary":1}}', '{"v":1,"progress":{},"numbers":{},"currency":"BTC"}'
].forEach(b => ok(!!nums.parse(b).error, 'malformed number import refused whole: ' + b));
ok(!plain.parse('{"v":1,"progress":{"a":{"done":true}},"numbers":{"x":1}}').error, 'a plain Space reads a copy that carries extra fields (forward-compatible)');

// --- orphans kept and counted -----------------------------------------------------------------------
const orph = plain.parse('{"v":1,"progress":{"retired-row":{"done":true,"note":"kept"}}}').state;
ok(orph && plain.progress(orph, ids).orphans === 1 && orph.progress['retired-row'].note === 'kept', 'entries for unpublished rows are kept and counted, not dropped');
ok(plain.parse(plain.serialize(orph)).state.progress['retired-row'].note === 'kept', 'orphans survive export -> import');
ok(DS.orphans(['a', 'b', 'z'], ['a', 'b']) === 1, 'orphans() counts saved ids no longer published');

// --- storage: device-local, blocked detected, unreadable never overwritten -----------------------------
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; };
const ls = mem(); const st = plain.store(ls);
ok(st.persistent && !st.bad && st.save(s) && JSON.stringify(plain.store(ls).load()) === JSON.stringify(s), 'store saves and reloads under the product key');
ok(Object.keys(ls.m).join() === 'fixture-space-v1', 'only the product key is written (probe cleaned up)');
ls.m['other-product-space-v1'] = 'keep'; st.clear();
ok(!('fixture-space-v1' in ls.m) && ls.m['other-product-space-v1'] === 'keep', "forget erases this product's Space and nothing else");
ls.m['fixture-space-v1'] = '{corrupt';
const cs = plain.store(ls); const loaded = cs.load();
ok(JSON.stringify(loaded) === JSON.stringify(plain.empty()) && cs.bad, 'unreadable stored data loads an empty Space and is flagged bad, never throws');
ok(cs.save(plain.setDone(loaded, 'alpha', true)) === false && ls.m['fixture-space-v1'] === '{corrupt', 'no silent loss: the next tick does not overwrite unreadable stored data');
ok(cs.adopt(plain.empty()) && !cs.bad && ls.m['fixture-space-v1'] === '{"v":1,"progress":{}}', 'loading a copy the reader chose replaces it');
ls.m['fixture-space-v1'] = '{"v":9}'; const cs2 = plain.store(ls); cs2.load(); cs2.clear();
ok(!cs2.bad && !('fixture-space-v1' in ls.m) && cs2.save(s), 'forget clears the bad flag and starts fresh');
const dead = plain.store({ getItem() { throw new Error('x'); }, setItem() { throw new Error('blocked'); }, removeItem() {} });
ok(!dead.persistent && dead.save(s) === false && JSON.stringify(dead.load()) === JSON.stringify(plain.empty()), 'blocked storage is detected, not silently assumed');

// --- render -------------------------------------------------------------------------------------------
const pack = l => ids.map(id => ({ id, title: l + '-T-' + id }));
['en', 'zh'].forEach(l => {
  const h = nums.renderHTML(l, nums.setDone(nums.empty(), 'alpha', true), pack(l), true);
  ok((h.match(/class="sp-row"/g) || []).length === 3, l + ': one row per published item');
  ids.forEach(id => ok(h.includes('href="#d-' + id + '"'), l + ': row links via the product href ' + id));
  ok(h.includes(l + ':privacy') && h.includes(l + ':account') && h.includes(l + '-T-alpha'), l + ': product strings and rows render in that language');
  ok(h.includes('data-num="income"') && h.includes('<select data-sp="currency">'), l + ': private number notebook renders');
  ok(h.includes('href="https://sib.dawnstudio.app/#x"'), l + ': bridges render');
  ok(!/<script|data-cta/i.test(h), l + ': rendered Space has no script and no analytics hook');
  ok(/ checked>/.test(h), l + ': saved state is shown back');
});
const ph = plain.renderHTML('en', plain.empty(), pack('en'), true);
ok(!ph.includes('sp-nums') && ph.includes('<strong id="sp-done">0</strong>'), 'plain Space: no notebook, renders 0 done');
ok(ph.indexOf('class="sp-check"') < ph.indexOf('class="sp-title"'), 'checkFirst puts the tick before the title');
const tf = DS.checklist(Object.assign(base(), { checkFirst: false })).renderHTML('en', plain.empty(), pack('en'), true);
ok(tf.indexOf('class="sp-title"') < tf.indexOf('class="sp-check"'), 'default puts the title before the tick');
ok(plain.renderHTML('en', s, pack('en'), false).includes('en:noStorage') && !ph.includes('sp-warn'), 'the page warns when the browser keeps nothing');
ok(plain.renderHTML('en', s, pack('en'), { persistent: true, bad: true }).includes('en:badStore'), 'the page says when stored data could not be read');
ok(plain.renderHTML('en', orph, pack('en'), true).includes('1 en:orphans'), 'the page counts kept orphans');
const xss = plain.setNote(plain.empty(), 'alpha', '</textarea><img src=x onerror=alert(1)>');
ok(!plain.renderHTML('en', xss, pack('en'), true).includes('<img'), 'notes are escaped');
ok(!plain.renderHTML('en', plain.empty(), [{ id: 'alpha', title: '<b>x</b>' }], true).includes('<b>'), 'row titles are escaped');

// --- rowLink (optional): one link per row to the same item on a sibling product ---------------------------
ok(!ph.includes('sp-link') && !tf.includes('sp-link'), 'a product without rowLink renders no row link');
const rowLink = { href: id => 'https://sib.dawnstudio.app/#path=fix&lesson=' + id, en: 'Go <there>', zh: '前往' };
ok(bad(c => { c.rowLink = {}; }) && bad(c => { c.rowLink = null; }) && bad(c => { c.rowLink = Object.assign({}, rowLink, { zh: '' }); }), 'config: a rowLink without href, EN or 繁中 refused');
ok(bad(c => { c.rowLink = Object.assign({}, rowLink, { href: id => 'https://evil.example/' + id }); }), 'config: a rowLink off dawnstudio.app refused');
ok(bad(c => { c.rowLink = Object.assign({}, rowLink, { href: () => 'https://sib.dawnstudio.app/' }); }), 'config: a rowLink that drops the row id refused');
const linked = DS.checklist(Object.assign(base(), { rowLink }));
const lh = linked.renderHTML('en', linked.empty(), pack('en'), true);
ids.forEach(id => ok(lh.includes('<a class="sp-link" href="https://sib.dawnstudio.app/#path=fix&amp;lesson=' + id + '"'), 'rowLink: row ' + id + ' links to its own item'));
ok(lh.includes('Go &lt;there&gt;<span class="sr"> — en-T-alpha</span>') && linked.renderHTML('zh', linked.empty(), pack('zh'), true).includes('>前往<'), 'rowLink: text is escaped, names its row, and follows the language');
ok(lh.replace(/<a class="sp-link".*?<\/a>/g, '') === ph, 'rowLink adds the links and changes nothing else');

// --- rowsFrom: the page is the one source ---------------------------------------------------------------
const fakeDoc = { querySelectorAll: () => ids.map(id => ({ id, querySelector: () => ({ textContent: ' H ' + id + ' ' }) })) };
ok(JSON.stringify(DS.rowsFrom(fakeDoc, 'article.lesson[id]', 'h3')) === JSON.stringify(ids.map(id => ({ id, title: 'H ' + id }))), 'rowsFrom reads rows from the page, in order');

// --- live --------------------------------------------------------------------------------------------
// Products that load the shared copy: each must reference the served URL and pin this MD5.
const PRODUCTS = ['https://openinsurance.dawnstudio.app/', 'https://opendefi.dawnstudio.app/', 'https://openhealth.dawnstudio.app/', 'https://openbible.dawnstudio.app/'];
async function live() {
  const md5 = b => crypto.createHash('md5').update(b).digest('hex');
  const kitBase = (process.env.DAWN_KIT_BASE || 'https://dawnstudio.app').replace(/\/$/, '');
  const r = await fetch(kitBase + '/lib/dawn-space/v1/dawn-space.js?v=' + Date.now(), { cache: 'no-store' });
  const body = Buffer.from(await r.arrayBuffer());
  ok(r.status === 200, 'live lib dawn-space.js 200: ' + r.status);
  ok(md5(body) === MD5, 'live lib dawn-space.js md5 ' + md5(body) + ' == repo ' + MD5);
  ok(/javascript/.test(r.headers.get('content-type') || ''), 'live lib served as JavaScript: ' + r.headers.get('content-type'));
  if (process.env.DAWN_KIT_BASE) return; // a preview: products still point at production
  for (const p of PRODUCTS) {
    const page = await (await fetch(p + '?v=' + Date.now(), { cache: 'no-store' })).text();
    ok(page.includes('<script src="https://dawnstudio.app/lib/dawn-space/v1/dawn-space.js"></script>'), 'live ' + p + ' loads the shared copy');
    const t = await (await fetch(p + 'test.js?v=' + Date.now(), { cache: 'no-store' })).text().catch(() => '');
    if (t) ok(t.includes(MD5), 'live ' + p + 'test.js pins the shared MD5 ' + MD5);
  }
}

(process.argv.includes('--live') ? live() : Promise.resolve()).catch(e => ok(false, 'live: ' + e.message)).then(() => {
  console.log('lib/dawn-space/v1/dawn-space.js md5 ' + MD5);
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
});
