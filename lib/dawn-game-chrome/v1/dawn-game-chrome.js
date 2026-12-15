/* Dawn Game Chrome v1 — the one game shell chrome for every Dawn mobile game (Dawn-Design §7, conv-482, 2026-12-15).
 * Rule: every mobile game surface renders a HEADER along the top (resources / identity: score, currency, HP, game mark)
 * and FOOTER TABS along the bottom (primary nav: 2–5 destinations on ONE row). A game never invents its own nav
 * shape (hamburger-only, side drawer, floating radial); a ⚙ (Dawn Game Settings) may stay as a secondary control.
 * The game keeps its own HUD and logic: mount() MOVES the game's HUD nodes into the header slot (listeners and ids
 * survive) and calls the game back when a tab is chosen — the lib owns the chrome, the game owns what a tab shows.
 * GAME FOCUS LOCK: the chrome frames the pinned stage (absolute inside the game host, never scrolls the page) and
 * publishes its sizes as CSS vars on the host (--dgc-top, --dgc-bottom) so the game keeps play clear of it.
 *
 *   <script src="https://dawnstudio.app/lib/dawn-game-chrome/v1/dawn-game-chrome.js"></script>
 *   <script>var CHROME = DawnGameChrome.mount(document.getElementById("wrap"), {
 *     adopt: "#hud", active: "play", lang: function(){ return LANG; },
 *     tabs: [{ key: "play", label: { zh: "遊戲", en: "Play" } }, { key: "records", label: { zh: "紀錄", en: "Records" } }],
 *     onTab: function(key, prev){ ... return false to refuse the switch ... } });</script>
 *
 * Options: tabs [{key, label: string | {zh,en,ja,ko} | function(lang)}] — 2 to 5, else mount() throws;
 *   active — starting tab key (default the first); onTab(key, prev) — called on a tap of another tab, return false to veto;
 *   adopt — selector or [selectors] of the game's HUD nodes moved into the header slot; mark — optional game mark text;
 *   lang — function returning the game's language (zh|en|ja|ko, default <html lang>); navLabel {zh,en,ja,ko}; z — z-index.
 * Theme through CSS vars on the host: --dgc-bg, --dgc-ink, --dgc-dim, --dgc-line, --dgc-on, --dgc-font.
 * API: { header, nav, setActive(key), active(), relabel(), measure(), adopt() }.
 * Seam suite: node lib/dawn-game-chrome/v1/dawn-game-chrome.test.js [--live]
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DawnGameChrome = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var MIN_TABS = 2, MAX_TABS = 5, MIN_HIT = 44;
  var CSS =
    ".dgc-header,.dgc-tabs{position:absolute;left:0;right:0;z-index:var(--dgc-z,11);box-sizing:border-box;margin:0;background:var(--dgc-bg,rgba(14,12,10,.9));color:var(--dgc-ink,#f3ead7);font-family:var(--dgc-font,system-ui,-apple-system,'PingFang TC','Noto Sans TC',sans-serif)}" +
    ".dgc-header{top:0;display:flex;align-items:center;gap:8px;min-height:44px;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px);border-bottom:1px solid var(--dgc-line,rgba(255,240,210,.22));box-shadow:0 2px 10px rgba(0,0,0,.35)}" +
    ".dgc-mark{flex:0 0 auto;padding:0 2px 0 10px;font-weight:800;letter-spacing:.08em;white-space:nowrap}" +
    ".dgc-slot{flex:1 1 auto;min-width:0}" +
    ".dgc-slot>*{position:static!important;inset:auto!important;transform:none!important}" +
    ".dgc-tabs{bottom:0;display:flex;flex-wrap:nowrap;align-items:stretch;padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);border-top:1px solid var(--dgc-line,rgba(255,240,210,.22));box-shadow:0 -2px 10px rgba(0,0,0,.35)}" +
    ".dgc-tab{flex:1 1 0;min-width:0;min-height:52px;margin:0;padding:6px 4px;border:0;border-radius:0;background:transparent;color:var(--dgc-dim,rgba(243,234,215,.62));font:inherit;font-size:14px;font-weight:600;letter-spacing:.08em;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;box-shadow:inset 0 3px 0 transparent;transition:color .15s ease,box-shadow .15s ease}" +
    ".dgc-tab[aria-current=page]{color:var(--dgc-on,#e8c46a);font-weight:800;box-shadow:inset 0 3px 0 var(--dgc-on,#e8c46a)}" +
    ".dgc-tab:focus-visible{outline:2px solid var(--dgc-on,#e8c46a);outline-offset:-3px}" +
    "@media (prefers-reduced-motion:reduce){.dgc-tab{transition:none}}";
  var NAV = { zh: "主選單", en: "Main", ja: "メイン", ko: "메인" };
  function langOf(v) { v = String(v || "").toLowerCase(); if (v.indexOf("en") === 0) return "en"; if (v.indexOf("ja") === 0) return "ja"; if (v.indexOf("ko") === 0) return "ko"; return "zh"; }
  function text(label, L) {
    if (typeof label === "function") return String(label(L));
    if (label && typeof label === "object") return String(label[L] || label.zh || label.en || "");
    return String(label == null ? "" : label);
  }
  function check(cfg) {
    var tabs = (cfg && cfg.tabs) || [];
    if (tabs.length < MIN_TABS || tabs.length > MAX_TABS) throw new Error("DawnGameChrome: footer tabs need " + MIN_TABS + "–" + MAX_TABS + " tabs, got " + tabs.length);
    var seen = {};
    tabs.forEach(function (t) { if (!t || !t.key) throw new Error("DawnGameChrome: every tab needs a key"); if (seen[t.key]) throw new Error("DawnGameChrome: duplicate tab key " + t.key); seen[t.key] = 1; });
    return tabs;
  }

  function mount(host, cfg, doc) {
    cfg = cfg || {}; doc = doc || (host && host.ownerDocument) || document;
    var tabs = check(cfg);
    var win = doc.defaultView || (typeof window !== "undefined" ? window : {});
    host = host || doc.body;
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    if (!doc.getElementById("dgcStyle")) { var st = el("style"); st.id = "dgcStyle"; st.textContent = CSS; (doc.head || doc.body).appendChild(st); }
    var header = el("header", "dgc-header"); header.id = "dgcHeader"; header.setAttribute("data-game-chrome", "header");
    if (cfg.mark) header.appendChild(el("span", "dgc-mark", cfg.mark));
    var slot = el("div", "dgc-slot"); header.appendChild(slot);
    var nav = el("nav", "dgc-tabs"); nav.id = "dgcTabs"; nav.setAttribute("data-game-chrome", "footer");
    if (cfg.z != null) { header.style.setProperty("--dgc-z", String(cfg.z)); nav.style.setProperty("--dgc-z", String(cfg.z)); }
    var btns = {}, cur = null;
    tabs.forEach(function (t) {
      var b = el("button", "dgc-tab"); b.type = "button"; b.setAttribute("data-tab", t.key); b.id = "dgcTab-" + t.key;
      b.addEventListener("click", function () { choose(t.key); });
      btns[t.key] = b; nav.appendChild(b);
    });
    host.appendChild(header); host.appendChild(nav);

    function lang() { try { if (cfg.lang) return langOf(cfg.lang()); } catch (e) {} return langOf(doc.documentElement.getAttribute("lang")); }
    function relabel() {
      var L = lang();
      nav.setAttribute("aria-label", (cfg.navLabel && cfg.navLabel[L]) || NAV[L]);
      tabs.forEach(function (t) { btns[t.key].textContent = text(t.label, L); });
    }
    function setActive(key) {
      if (!btns[key]) return false;
      cur = key;
      tabs.forEach(function (t) { if (t.key === key) btns[t.key].setAttribute("aria-current", "page"); else btns[t.key].removeAttribute("aria-current"); });
      return true;
    }
    function choose(key) {
      if (key === cur) return;
      var prev = cur;
      if (cfg.onTab) { var r; try { r = cfg.onTab(key, prev); } catch (e) { if (win.console) win.console.error(e); r = false; } if (r === false) return; }
      setActive(key);
    }
    function adopt() {
      [].concat(cfg.adopt || []).forEach(function (sel) {
        var all = doc.querySelectorAll(sel);
        for (var i = 0; i < all.length; i++) if (!slot.contains(all[i])) slot.appendChild(all[i]);
      });
    }
    function h(e) { if (e.getBoundingClientRect) { var r = e.getBoundingClientRect(); if (r && r.height) return Math.ceil(r.height); } return e.offsetHeight || 0; }
    function measure() {
      var top = h(header), bot = h(nav);
      host.style.setProperty("--dgc-top", top + "px"); host.style.setProperty("--dgc-bottom", bot + "px");
      return { top: top, bottom: bot };
    }
    adopt(); relabel(); setActive(cfg.active && btns[cfg.active] ? cfg.active : tabs[0].key); measure();
    if (win.ResizeObserver) { try { var ro = new win.ResizeObserver(measure); ro.observe(header); ro.observe(nav); } catch (e) {} }
    if (win.addEventListener) win.addEventListener("resize", measure);
    var api = { header: header, nav: nav, slot: slot, setActive: setActive, active: function () { return cur; }, relabel: relabel, measure: measure, adopt: adopt, choose: choose };
    if (win) win.DawnGameChromeMounted = api;
    return api;
  }
  return { version: 1, MIN_TABS: MIN_TABS, MAX_TABS: MAX_TABS, MIN_HIT: MIN_HIT, CSS: CSS, NAV: NAV, langOf: langOf, text: text, check: check, mount: mount };
});
