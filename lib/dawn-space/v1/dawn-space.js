/* Dawn Space — the one shared module for the static Open* sites' private Space.
 * Served from one origin: https://dawnstudio.app/lib/dawn-space/v1/dawn-space.js (repo: dawn-studio).
 * Its rules are owned by one seam-test suite: lib/dawn-space/v1/dawn-space.test.js (`node lib/dawn-space/v1/dawn-space.test.js`).
 * Each product keeps only a config file (its storage key, rows source, bridges, strings) and pins this
 * file's MD5 in its own test.js, so a change here turns every product's check red until it is re-read.
 *
 * Shared rules (the suite fails if any breaks):
 *  - Device-local: state lives only in this browser's localStorage under the product's own key.
 *    This file makes no network call, has no analytics hook, reads no cookie.
 *  - Export / import is a local JSON file. A malformed import is refused whole, with a reason.
 *  - Forget wipes the product's key on this device, and nothing else.
 *  - Nothing is lost silently: entries for rows no longer published are kept and counted; stored data
 *    that cannot be read is left untouched (never overwritten by the next tick) and the page says so,
 *    until the reader forgets or loads a copy; blocked storage is detected and the page says so.
 *  - One Dawn account (@dawn-studio/auth) sync is named, not built: until it exists a Space is device-local.
 * The "v1/" folder is the contract: the API and the stored format. A change that keeps both
 * lands here in place, once, for every product; a change that breaks either ships in a new v2/ folder.
 * Plain script, no build, no deps. Exposes window.DawnSpace and module.exports.
 */
(function (root) {
  'use strict';

  var NOTE_MAX = 2000;
  var ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function esc(x) { return String(x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Saved ids that are no longer published: kept by the caller, only counted here.
  function orphans(savedIds, publishedIds) { return savedIds.filter(function (id) { return publishedIds.indexOf(id) < 0; }).length; }

  // Rows read from the page itself (the one source): every element matching sel with an id, titled by its heading.
  function rowsFrom(doc, sel, headSel) {
    return Array.prototype.map.call(doc.querySelectorAll(sel), function (a) {
      var h = headSel ? a.querySelector(headSel) : null;
      return { id: a.id, title: (h && h.textContent || a.id).trim() };
    });
  }

  // ---------------------------------------------------------------- storage (fails soft, says so)
  // parse(text) -> { state } | { error }. Unreadable stored data sets bad: it is never overwritten until
  // clear() (forget) or adopt() (a loaded copy the reader chose).
  function openStore(ls, key, parse, empty) {
    var ok = true, bad = false;
    try { var t = key + '-probe'; ls.setItem(t, '1'); ls.removeItem(t); } catch (e) { ok = false; }
    var st = {
      persistent: ok,
      get bad() { return bad; },
      load: function () {
        if (!ok) return empty();
        var raw; try { raw = ls.getItem(key); } catch (e) { return empty(); }
        if (raw == null || raw === '') return empty();
        var r = parse(raw);
        if (r.error) { bad = true; return empty(); }
        return r.state;
      },
      save: function (s) { if (!ok || bad) return false; try { ls.setItem(key, JSON.stringify(s)); return true; } catch (e) { return false; } },
      clear: function () { bad = false; try { ls.removeItem(key); } catch (e) {} },
      adopt: function (s) { bad = false; return st.save(s); }
    };
    return st;
  }

  function download(doc, filename, text) {
    var a = doc.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = filename;
    doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---------------------------------------------------------------- the checklist Space
  // One row per published item: done + note, plus an optional private-number notebook.
  var STRINGS = ['privacy', 'progress', 'of', 'notePh', 'noteLabel', 'done', 'tools', 'exp', 'imp', 'forget', 'forgetConfirm',
    'saved', 'forgotten', 'loaded', 'noStorage', 'badStore', 'badFile', 'orphans', 'bridges', 'account'];
  var NUMBER_STRINGS = ['numbers', 'numbersLead', 'currency'];

  // Optional cfg.rowLink = { href(id), en, zh }: one link on every row to the same item on a sibling Dawn product.
  function dawnUrl(u) { return /^https:\/\/([a-z0-9-]+\.)*dawnstudio\.app\//.test(u); }

  // Throws on a config that would render a broken or silent Space: a product finds out at load, not in use.
  function configProblems(cfg) {
    var p = [];
    if (!isObj(cfg)) return ['config is not an object'];
    if (typeof cfg.key !== 'string' || !/^[a-z0-9-]+-v\d+$/.test(cfg.key)) p.push('key must look like <product>-space-v1');
    if (typeof cfg.file !== 'string' || !/\.json$/.test(cfg.file)) p.push('file must be a .json name');
    if (typeof cfg.href !== 'function') p.push('href(id) must be a function');
    if (!Array.isArray(cfg.bridges)) p.push('bridges must be a list');
    else cfg.bridges.forEach(function (b) {
      if (!b || !ID.test(b.id) || !dawnUrl(b.url) || !b.product || !b.en || !b.zh) p.push('bad bridge ' + (b && b.id));
    });
    var need = STRINGS.concat(cfg.numbers ? NUMBER_STRINGS : []);
    ['en', 'zh'].forEach(function (l) {
      var u = cfg.strings && cfg.strings[l];
      need.forEach(function (k) { if (!u || typeof u[k] !== 'string' || !u[k]) p.push('missing ' + l + ' string ' + k); });
    });
    var rl = cfg.rowLink;
    if (rl !== undefined && !(isObj(rl) && typeof rl.href === 'function' && rl.en && rl.zh && dawnUrl(rl.href('row-id')) && rl.href('row-id').indexOf('row-id') > 0)) p.push('bad rowLink');
    if (cfg.numbers) {
      if (!Array.isArray(cfg.numbers) || !cfg.numbers.every(function (n) { return n && ID.test(n.id) && n.en && n.zh; })) p.push('bad numbers');
      if (!Array.isArray(cfg.currencies) || !cfg.currencies.length) p.push('numbers need currencies');
    }
    return p;
  }

  function checklist(cfg) {
    var problems = configProblems(cfg);
    if (problems.length) throw new Error('DawnSpace config: ' + problems.join('; '));
    var VERSION = 1, KEY = cfg.key, UI = cfg.strings, BRIDGES = cfg.bridges;
    var NUMBERS = cfg.numbers || null, CURRENCIES = cfg.currencies || null;
    function isNum(id) { return !!NUMBERS && NUMBERS.some(function (n) { return n.id === id; }); }

    // ---- model (pure)
    function empty() { var s = { v: VERSION, progress: {} }; if (NUMBERS) { s.numbers = {}; s.currency = CURRENCIES[0]; } return s; }

    // Returns { state } or { error }. Never partially applies: either the whole input is valid or nothing is.
    function parse(input) {
      var o;
      try { o = typeof input === 'string' ? JSON.parse(input) : input; } catch (e) { return { error: 'not JSON' }; }
      if (!isObj(o)) return { error: 'not an object' };
      if (o.v !== VERSION) return { error: 'unknown version ' + o.v };
      if (!isObj(o.progress) || (NUMBERS && !isObj(o.numbers))) return { error: NUMBERS ? 'missing progress or numbers' : 'missing progress' };
      var s = empty(), k;
      for (k in o.progress) {
        if (!has(o.progress, k)) continue;
        var p = o.progress[k];
        if (!ID.test(k) || !isObj(p)) return { error: 'bad entry ' + k };
        if (p.done !== undefined && typeof p.done !== 'boolean') return { error: 'bad done flag on ' + k };
        if (p.note !== undefined && (typeof p.note !== 'string' || p.note.length > NOTE_MAX)) return { error: 'bad note on ' + k };
        s.progress[k] = { done: !!p.done, note: p.note || '' };
      }
      if (NUMBERS) {
        for (k in o.numbers) {
          if (!has(o.numbers, k)) continue;
          if (!isNum(k)) return { error: 'unknown number ' + k };
          var v = o.numbers[k];
          if (typeof v !== 'number' || !isFinite(v) || v < 0) return { error: 'bad number ' + k };
          s.numbers[k] = v;
        }
        if (o.currency !== undefined) {
          if (CURRENCIES.indexOf(o.currency) < 0) return { error: 'unknown currency' };
          s.currency = o.currency;
        }
      }
      return { state: s };
    }
    function serialize(s) { return JSON.stringify(s); }

    function entry(s, id) { return s.progress[id] || (s.progress[id] = { done: false, note: '' }); }
    function tidy(s, id) { var p = s.progress[id]; if (p && !p.done && !p.note) delete s.progress[id]; }
    function setDone(s, id, done) { if (!ID.test(id)) return s; entry(s, id).done = !!done; tidy(s, id); return s; }
    function setNote(s, id, note) { if (!ID.test(id)) return s; entry(s, id).note = String(note || '').slice(0, NOTE_MAX); tidy(s, id); return s; }
    function setNumber(s, id, raw) {
      if (!isNum(id)) return s;
      var str = String(raw == null ? '' : raw).replace(/[,\s]/g, '');
      if (str === '') { delete s.numbers[id]; return s; }
      var v = Number(str);
      if (isFinite(v) && v >= 0) s.numbers[id] = v;
      return s;
    }
    function setCurrency(s, c) { if (CURRENCIES && CURRENCIES.indexOf(c) >= 0) s.currency = c; return s; }

    // ids: the currently published row ids. Orphans are kept, only counted.
    function progress(s, ids) {
      var done = ids.filter(function (id) { return s.progress[id] && s.progress[id].done; }).length;
      return { done: done, total: ids.length, orphans: orphans(Object.keys(s.progress), ids) };
    }

    function store(ls) { return openStore(ls, KEY, parse, empty); }

    // ---- render. pack: { id, title } list of the published rows in the current language.
    // flags: true/false (persistent, the v0 signature) or { persistent, bad }.
    function renderHTML(lang, s, pack, flags) {
      var f = isObj(flags) ? flags : { persistent: flags !== false };
      var l = lang === 'zh' ? 'zh' : 'en', u = UI[l], h = [];
      var pr = progress(s, pack.map(function (d) { return d.id; }));
      h.push('<p class="sp-private">' + esc(u.privacy) + '</p>');
      if (!f.persistent) h.push('<p class="sp-warn" role="status">' + esc(u.noStorage) + '</p>');
      if (f.bad) h.push('<p class="sp-warn sp-bad" role="status">' + esc(u.badStore) + '</p>');
      h.push('<p class="sp-count"><strong id="sp-done">' + pr.done + '</strong> ' + esc(u.of) + ' ' + pr.total + ' ' + esc(u.progress) +
        (pr.orphans ? ' · ' + pr.orphans + ' ' + esc(u.orphans) : '') + '</p>');
      h.push('<ol class="sp-list">');
      pack.forEach(function (d) {
        var p = s.progress[d.id] || { done: false, note: '' };
        var check = '<label class="sp-check"><input type="checkbox" data-sp="done"' + (p.done ? ' checked' : '') + '> <span>' + esc(u.done) + '</span></label>';
        var title = '<a class="sp-title" href="' + esc(cfg.href(d.id)) + '">' + esc(d.title) + '</a>';
        h.push('<li class="sp-row" data-id="' + esc(d.id) + '">' +
          '<div class="sp-head">' + (cfg.checkFirst ? check + title : title + check) + '</div>' +
          (cfg.rowLink ? '<a class="sp-link" href="' + esc(cfg.rowLink.href(d.id)) + '" rel="noopener">' + esc(cfg.rowLink[l]) + '<span class="sr"> — ' + esc(d.title) + '</span></a>' : '') +
          '<label class="sp-note"><span class="sr">' + esc(u.noteLabel) + ' — ' + esc(d.title) + '</span>' +
          '<textarea data-sp="note" rows="2" maxlength="' + NOTE_MAX + '" placeholder="' + esc(u.notePh) + '">' + esc(p.note) + '</textarea></label></li>');
      });
      h.push('</ol>');
      if (NUMBERS) {
        h.push('<h3>' + esc(u.numbers) + '</h3><p class="sp-lead">' + esc(u.numbersLead) + '</p><div class="sp-nums">');
        h.push('<label><span>' + esc(u.currency) + '</span><select data-sp="currency">' + CURRENCIES.map(function (c) {
          return '<option' + (s.currency === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>');
        NUMBERS.forEach(function (n) {
          var v = s.numbers[n.id];
          h.push('<label><span>' + esc(n[l]) + '</span><input type="text" inputmode="decimal" autocomplete="off" data-sp="num" data-num="' + esc(n.id) + '" value="' +
            (v === undefined ? '' : esc(v)) + '"></label>');
        });
        h.push('</div>');
      }
      h.push('<h3>' + esc(u.tools) + '</h3><div class="sp-tools">' +
        '<button type="button" data-sp="export">' + esc(u.exp) + '</button>' +
        '<label class="sp-file"><input type="file" accept="application/json,.json" data-sp="import"><span>' + esc(u.imp) + '</span></label>' +
        '<button type="button" class="sp-danger" data-sp="forget">' + esc(u.forget) + '</button></div>');
      h.push('<p class="sp-status" role="status" aria-live="polite" id="sp-status"></p>');
      h.push('<h3>' + esc(u.bridges) + '</h3><ul class="sp-bridges">' + BRIDGES.map(function (b) {
        return '<li><a href="' + esc(b.url) + '" rel="noopener">' + esc(b.product) + '</a> — ' + esc(b[l]) + '</li>'; }).join('') + '</ul>');
      h.push('<p class="sp-lead">' + esc(u.account) + '</p>');
      return h.join('');
    }

    // ---- browser wiring (thin: every change goes through the pure model)
    var mounted = null;
    function mount(el, lang, pack, ls, doc) {
      var st = mounted ? mounted.st : store(ls);
      var s = mounted ? mounted.s : st.load();
      mounted = { st: st, s: s };
      var u = UI[lang === 'zh' ? 'zh' : 'en'];
      function ids() { return pack.map(function (d) { return d.id; }); }
      function draw() { el.innerHTML = renderHTML(lang, mounted.s, pack, { persistent: st.persistent, bad: st.bad }); }
      function say(msg) { var x = el.querySelector('#sp-status'); if (x) x.textContent = msg; }
      function commit() {
        var saved = st.save(mounted.s);
        var c = el.querySelector('#sp-done');
        if (c) c.textContent = progress(mounted.s, ids()).done;
        say(st.bad ? u.badStore : saved ? u.saved : '');
      }
      draw();
      el.oninput = el.onchange = function (ev) {
        var t = ev.target, kind = t.getAttribute('data-sp'), row = t.closest('[data-id]');
        if (kind === 'done' && ev.type === 'change') { setDone(mounted.s, row.getAttribute('data-id'), t.checked); commit(); }
        else if (kind === 'note' && ev.type === 'input') { setNote(mounted.s, row.getAttribute('data-id'), t.value); commit(); }
        else if (kind === 'num' && ev.type === 'change') { var id = t.getAttribute('data-num'); setNumber(mounted.s, id, t.value); var v = mounted.s.numbers[id]; t.value = v === undefined ? '' : v; commit(); }
        else if (kind === 'currency' && ev.type === 'change') { setCurrency(mounted.s, t.value); commit(); }
        else if (kind === 'import' && ev.type === 'change' && t.files && t.files[0]) {
          t.files[0].text().then(function (txt) {
            var r = parse(txt);
            if (r.error) { say(u.badFile + r.error); return; }
            mounted.s = r.state; st.adopt(mounted.s); draw(); say(u.loaded);
          });
        }
      };
      el.onclick = function (ev) {
        var kind = ev.target.getAttribute && ev.target.getAttribute('data-sp');
        if (kind === 'export') download(doc, cfg.file, serialize(mounted.s));
        else if (kind === 'forget') {
          if (!root || !root.confirm || root.confirm(u.forgetConfirm)) { st.clear(); mounted.s = empty(); draw(); say(u.forgotten); }
        }
      };
    }

    var api = {
      KEY: KEY, VERSION: VERSION, BRIDGES: BRIDGES, UI: UI,
      empty: empty, parse: parse, serialize: serialize, setDone: setDone, setNote: setNote,
      progress: progress, store: store, renderHTML: renderHTML, mount: mount
    };
    if (NUMBERS) { api.NUMBERS = NUMBERS; api.CURRENCIES = CURRENCIES; api.setNumber = setNumber; api.setCurrency = setCurrency; }
    return api;
  }

  var DawnSpace = {
    CONTRACT: 'dawn-space/v1', NOTE_MAX: NOTE_MAX, ID: ID, STRINGS: STRINGS, NUMBER_STRINGS: NUMBER_STRINGS,
    esc: esc, isObj: isObj, orphans: orphans, rowsFrom: rowsFrom, openStore: openStore, download: download,
    configProblems: configProblems, checklist: checklist
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DawnSpace;
  if (root) root.DawnSpace = DawnSpace;
})(typeof window !== 'undefined' ? window : null);
