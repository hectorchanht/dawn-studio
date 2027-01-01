/* Dawn 404 v1 — the ONE "page not found" page for every Dawn product (shared design layer, never a private copy).
 * Served from https://dawnstudio.app/lib/dawn-404/v1/dawn-404.js. A product ships only a tiny 404.html stub
 * (make it with `node lib/dawn-404/v1/stub.js <slug>`); Cloudflare Pages answers every unknown path with that
 * stub and HTTP 404, and this script draws the page in the Dawn Studio 404 design (copy ported from
 * dawnstudio.app/404.html, EN + 繁中) and sends one `not_found` event through Dawn Analytics.
 *
 * Stub contract: <script src=".../dawn-404.js" data-product="<slug>" data-name="<Name>" data-type="app|game|site"
 *                 [data-home="/play/"]></script> inside <body>, after a plain fallback <main id="dawn-404">.
 * If this file cannot load, the stub's own fallback text and links still show, and the status is still 404.
 *
 * Event: not_found { path, referrer } — path is location.pathname only (no query or hash: they can carry
 * tokens), referrer is origin + path only, '' when absent. The Dawn Analytics module below is the canonical
 * copy (byte-for-byte; check-analytics-inline.py's PINNED_MD5 is checked by dawn-404.test.js).
 */
(function (root) {
  "use strict";

  var STR = {
    en: { title: "Page not found", h1: "This page is not here.",
          p: "The link may be old, or the page may have moved. Everything Dawn Studio makes lives on the app shelf.",
          home: "Back to {name}", shelf: "Dawn Studio app shelf", lang: "Language" },
    zh: { title: "找不到頁面", h1: "找不到這一頁。",
          p: "連結可能已過時，或頁面已經搬走。Dawn Studio 所有作品都在 App 一覽。",
          home: "返回 {name}", shelf: "Dawn Studio App 一覽", lang: "語言" }
  };
  var SHELF = "https://dawnstudio.app/";
  var LOGO = "https://dawnstudio.app/logo.png";

  var CSS =
    ":root{color-scheme:light dark;--bg:#f7f8f5;--ink:#111214;--muted:#555b62;--line:#c9cdd0;--theme:#E8590C;--ease:cubic-bezier(0.22,1,0.36,1)}" +
    "@media (prefers-color-scheme:dark){:root{--bg:#0d0e10;--ink:#f4f5ef;--muted:#b5bac0;--line:#383c40}}" +
    "*{box-sizing:border-box}" +
    "body{margin:0;background:var(--bg);color:var(--ink);font-family:\"Manrope\",\"Noto Sans TC\",system-ui,sans-serif;font-size:16px;line-height:1.55}" +
    "#dawn-404{width:min(100% - 32px,720px);margin-inline:auto;padding-block:64px 80px;text-align:left}" +
    "#dawn-404 img{width:64px;height:64px;border-radius:12px}" +
    "#dawn-404 h1{font-size:3rem;line-height:1;letter-spacing:-.04em;margin:24px 0 16px;text-wrap:balance}" +
    "#dawn-404 p{color:var(--muted);margin:0 0 32px;max-width:480px;text-wrap:pretty}" +
    "#dawn-404 .d404-actions{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center}" +
    "#dawn-404 .button{display:inline-flex;align-items:center;min-height:48px;padding:8px 12px;border:1px solid var(--ink);border-radius:6px;background:var(--ink);color:var(--bg);text-decoration:none;font-weight:600;transition:background-color .3s var(--ease),color .3s var(--ease),transform .5s var(--ease)}" +
    "#dawn-404 .button:hover{transform:translateY(-2px)}#dawn-404 .button:active{transform:scale(.98)}" +
    "#dawn-404 .d404-shelf{font-weight:600;color:var(--muted);text-decoration:none;min-height:48px;display:inline-flex;align-items:center}" +
    "#dawn-404 .d404-shelf:hover{color:var(--theme)}" +
    "#dawn-404 .lang-switch{display:inline-flex;float:right;padding:3px;border:1px solid var(--line);border-radius:999px}" +
    "#dawn-404 .lang-switch button{min-width:48px;min-height:34px;padding:5px 12px;border:0;border-radius:999px;background:transparent;color:var(--muted);font:inherit;cursor:pointer}" +
    "#dawn-404 .lang-switch button[aria-pressed=\"true\"]{background:var(--ink);color:var(--bg)}" +
    "::selection{background:color-mix(in srgb,var(--theme) 28%,transparent);color:var(--ink)}" +
    ":focus-visible{outline:2px solid var(--theme);outline-offset:3px;border-radius:4px}" +
    "@media (prefers-reduced-motion:reduce){#dawn-404 .button{transition:none}#dawn-404 .button:hover{transform:none}}";

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function langOf(saved, nav) {
    if (saved === "en" || saved === "zh") return saved;
    return /^zh/i.test(nav || "") ? "zh" : "en";
  }
  function fill(s, name) { return s.replace("{name}", name); }

  /** The page body for one product and language (HTML string). */
  function html(o, lang) {
    var t = STR[lang] || STR.en, name = esc(o.name), home = esc(o.home || "/");
    return '<div class="lang-switch" role="group" aria-label="' + t.lang + '">' +
      '<button type="button" data-lang="en" aria-pressed="' + (lang === "en") + '">EN</button>' +
      '<button type="button" data-lang="zh" aria-pressed="' + (lang === "zh") + '">繁中</button></div>' +
      '<img src="' + LOGO + '" alt="Dawn Studio logo" width="64" height="64">' +
      '<h1>' + t.h1 + '</h1><p>' + t.p + '</p>' +
      '<div class="d404-actions"><a class="button" href="' + home + '">' + fill(t.home, name) + '</a>' +
      '<a class="d404-shelf" href="' + SHELF + '?lang=' + (lang === "zh" ? "zh" : "en") + '">' + t.shelf + '</a></div>';
  }

  /** Props for the not_found event: path only, referrer reduced to origin + path. */
  function beaconProps(loc, referrer) {
    var ref = "";
    if (referrer) { try { var u = new URL(referrer); ref = u.origin + u.pathname; } catch (e) { ref = ""; } }
    return { path: (loc && loc.pathname) || "/", referrer: ref };
  }

  /** Draw the page into doc for the product o = {product, name, type, home}; returns the language used. */
  function render(doc, o, store) {
    var saved = null;
    /* language follows the visitor (Dawn-Lang-Flow): ?lang= first, then the saved choice */
    try { saved = new URLSearchParams(root.location.search).get("lang"); } catch (e) {}
    if (saved === "en" || saved === "zh") { try { store && store.setItem("dawn-lang", saved); } catch (e) {} }
    else { saved = null; try { saved = store && store.getItem("dawn-lang"); } catch (e) {} }
    var lang = langOf(saved, root.navigator && root.navigator.language);
    var style = doc.createElement("style");
    style.textContent = CSS;
    doc.head.appendChild(style);
    var main = doc.getElementById("dawn-404");
    if (!main) { main = doc.createElement("main"); main.id = "dawn-404"; doc.body.appendChild(main); }
    function apply(l) {
      lang = l;
      main.innerHTML = html(o, l);
      doc.documentElement.lang = l === "zh" ? "zh-Hant" : "en";
      doc.title = STR[l].title + " · " + o.name;
    }
    main.addEventListener("click", function (ev) {
      var want = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-lang");
      if (want !== "en" && want !== "zh") return;
      try { store && store.setItem("dawn-lang", want); } catch (e) {}
      apply(want);
    });
    apply(lang);
    return lang;
  }

  /** Send not_found once through Dawn Analytics (no-op when DA is absent, opted out or blocked). */
  function beacon(DA, o, loc, referrer) {
    if (!DA || !o.product) return false;
    DA.init({ game: o.product, type: o.type || "app", version: "dawn-404-v1" });
    DA.track("not_found", beaconProps(loc, referrer));
    DA.flush();
    return true;
  }

  var API = { STR: STR, CSS: CSS, SHELF: SHELF, html: html, langOf: langOf, beaconProps: beaconProps, render: render, beacon: beacon };
  if (typeof module !== "undefined" && module.exports) { module.exports = API; return; }

  // ---- browser: the stub's <script> carries the product.
  var me = root.document && root.document.currentScript;
  var o = {
    product: me ? me.getAttribute("data-product") || "" : "",
    name: me ? me.getAttribute("data-name") || "Dawn Studio" : "Dawn Studio",
    type: me ? me.getAttribute("data-type") || "app" : "app",
    home: me ? me.getAttribute("data-home") || "/" : "/"
  };
  var store = null;
  try { store = root.localStorage; } catch (e) {}

/* Dawn Game Analytics — shared fleet module (SINGLE SOURCE, do not fork per game).
 * Canonical source: github.com/hectorchanht/dawn-analytics browser/dawn-analytics.js
 * (inline THIS file byte-for-byte; `node scripts/check-inline.mjs <file>` proves a copy is current).
 * Standard: ~/workspace/dawn-game-analytics-standard.md (v1.1)
 * Design: hand-rolled PostHog capture-API client. No autocapture, no session
 * recording, no person profiles, no cookies. Anonymous UUID only.
 * Pseudonymous guardrails (Hector 2026-11-20 ruling, v1.2.0), pinned by
 * test/browser-guardrails.test.ts in the canonical repo:
 *   - the ID is a random UUID, never bound to an account: there is no
 *     identify, every event sets $process_person_profile:false, and caller
 *     props starting with '$' are dropped (no $set / $identify smuggling);
 *   - no IP stored: every event carries $ip:'0.0.0.0' + $geoip_disable:true,
 *     so PostHog ingestion never writes the request IP into the event;
 *   - resettable: DA.resetId() swaps in a fresh random ID (a new person);
 *   - opt-out (DA.setOptOut) and Do-Not-Track stop collection entirely.
 * Client error capture (v1.3.0, on by default, opt out per product with
 * DA.init({ errors: false })): uncaught errors and unhandled promise
 * rejections each become ONE `error` event — error_kind, message, source
 * file, line, col, page path. No stack; quoted text, e-mail addresses, long
 * numbers and URL queries are stripped from the message; paths carry no
 * query or fragment. At most 5 per page load, the same error once. Pinned by
 * test/browser-errors.test.ts. Listeners are added, never assigned, so a
 * product's own window.onerror keeps working.
 * If PH_KEY is empty the module is a silent no-op (games must never break
 * because analytics is unconfigured or blocked).
 *
 * Usage per product (inline this file, then):
 *   DA.init({ game: 'nighthunt', version: 'nighthunt-v6-...' });
 *   DA.track('milestone', { milestone_id: 'first_kill' });
 * The `game` property is the fleet-wide PRODUCT SLUG carrier (historical name,
 * kept so games/apps/sites share one field — do not rename). Apps and sites
 * pass type: DA.init({ game: 'openmusic', type: 'app', version: '...' });
 * type is 'game' (default) | 'app' | 'site', emitted as `product_type`.
 * Settings opt-out toggle must call DA.setOptOut(true/false).
 */
(function () {
  'use strict';

  /* ===== CONFIG — the ONLY lines that change per rollout ===== */
  var PH_KEY = 'phc_Dn2EebGR8eVrLKfQwArtfwxE4cUKQq2NPhwMRph4LqUf'; // PostHog project API key (public client key, phc_...). Empty = inert. Filled 2026-11-30 (Default project 657661, US cloud).
  var PH_HOST = 'https://us.i.posthog.com'; // Confirm region at key pickup: US cloud = us.i.posthog.com, EU cloud = eu.i.posthog.com.
  /* ============================================================ */

  var LS_ANON = 'dawn-anon-id';
  var LS_OFF = 'dawn-analytics-off';
  var LS_LAST = 'dawn-last-visit';

  var state = {
    inited: false,
    enabled: false,
    game: '',
    type: 'game',
    version: '',
    sessionId: '',
    startedAt: 0,
    anonId: '',
    isReturning: false,
    queue: [],
    timer: null,
    errorsSent: 0,
    errorSeen: {}
  };

  var MAX_ERRORS = 5; // error events per page load

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0, v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function optedOut() {
    if (lsGet(LS_OFF) === '1') return true;
    try { if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return true; } catch (e) {}
    return false;
  }

  function platform() {
    var w = window.innerWidth || 0;
    if (w <= 640) return 'mobile';
    if (w <= 1024) return 'tablet';
    return 'desktop';
  }

  function bucket(sec) {
    if (sec < 60) return '<60';
    if (sec < 300) return '60-300';
    if (sec < 900) return '300-900';
    return '>900';
  }

  function baseProps() {
    return {
      game: state.game,
      product_type: state.type,
      game_version: state.version,
      lang: (document.documentElement && document.documentElement.lang) || '',
      session_id: state.sessionId,
      is_returning: state.isReturning,
      platform: platform(),
      $lib: 'dawn-analytics',
      $lib_version: '1.3.0',
      // Guardrails — see header. A non-empty $ip is kept by PostHog ingestion
      // instead of the request IP (null/'' would be overwritten).
      $ip: '0.0.0.0',
      $geoip_disable: true,
      $process_person_profile: false
    };
  }

  // Caller props may never set PostHog reserved ($-prefixed) keys: that is how
  // an IP, a person property or an identify could be smuggled in.
  function mergeProps(p, props) {
    if (props) for (var k in props) {
      if (Object.prototype.hasOwnProperty.call(props, k) && k.charAt(0) !== '$') p[k] = props[k];
    }
    return p;
  }

  function send(events) {
    if (!events.length) return;
    var payload = JSON.stringify({
      api_key: PH_KEY,
      batch: events.map(function (e) {
        return {
          event: e.event,
          distinct_id: state.anonId,
          properties: e.properties,
          timestamp: e.timestamp
        };
      })
    });
    var url = PH_HOST + '/batch/';
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon(url, blob)) return;
      }
    } catch (e) {}
    try {
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  function flush() {
    if (!state.enabled || !state.queue.length) return;
    var evts = state.queue.slice();
    state.queue.length = 0;
    send(evts);
  }

  function track(event, props) {
    if (!state.inited) return;
    if (optedOut()) { state.enabled = false; return; }
    if (!state.enabled) return;
    var p = mergeProps(baseProps(), props);
    state.queue.push({ event: event, properties: p, timestamp: new Date().toISOString() });
    if (state.queue.length >= 10) flush();
  }

  // ---- client error capture (v1.3.0) ----
  // No PII: what a user typed reaches error messages through quoted
  // snippets (JSON.parse, validation), so every quoted run goes; so do
  // e-mail addresses, numbers of 5+ digits (amounts, ids) and URL queries.
  function scrub(msg) {
    return String(msg)
      .replace(/^Uncaught (\(in promise\) )?/, '')
      .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, '"..."')
      .replace(/[^\s@"'`]+@[^\s@"'`]+\.[a-z]{2,}/gi, '[email]')
      .replace(/(https?:\/\/[^\s?#"'`]*)[?#][^\s"'`]*/gi, '$1')
      .replace(/\d{5,}/g, '#')
      .slice(0, 200);
  }

  // Same-origin file → its path; another origin → origin + path. Never a
  // query or fragment (tokens live there).
  function where(url) {
    if (!url) return '';
    try {
      var u = new URL(String(url), location.href);
      return u.origin === location.origin ? u.pathname : u.origin + u.pathname;
    } catch (e) { return ''; }
  }

  function describeReason(r) {
    if (r instanceof Error || (r && typeof r === 'object' && 'message' in r && 'name' in r)) {
      return (r.name ? r.name + ': ' : '') + r.message;
    }
    if (typeof r === 'string') return r;
    return 'non-error rejection';
  }

  function captureError(kind, message, source, line, col) {
    if (state.errorsSent >= MAX_ERRORS) return;
    var msg = scrub(message);
    var src = where(source);
    var key = kind + '|' + msg + '|' + src + '|' + line;
    if (state.errorSeen[key]) return;
    state.errorSeen[key] = 1;
    state.errorsSent++;
    track('error', {
      error_kind: kind,
      message: msg,
      source: src,
      line: typeof line === 'number' ? line : 0,
      col: typeof col === 'number' ? col : 0,
      page_path: location.pathname
    });
    flush(); // now: the page may be about to die
  }

  function onError(e) {
    try {
      // Script errors are ErrorEvents; a bare Event (a resource that failed
      // to load, a synthetic dispatch) is not a client JS error.
      if (!e || typeof e.message !== 'string' || !e.message && !e.error) return;
      var m = e.error ? describeReason(e.error) : e.message;
      captureError('error', m, e.filename, e.lineno, e.colno);
    } catch (x) {}
  }

  function onRejection(e) {
    try {
      var m;
      try { m = describeReason(e && e.reason); } catch (x) { m = 'unreadable rejection'; }
      captureError('rejection', m, '', 0, 0);
    } catch (x) {}
  }

  function init(opts) {
    if (state.inited) return;
    state.inited = true;
    opts = opts || {};
    state.game = opts.game || '';
    state.type = opts.type || 'game';
    state.version = opts.version || '';
    if (!PH_KEY) return; // inert until key is configured
    if (optedOut()) return;

    var prev = lsGet(LS_ANON);
    state.isReturning = !!prev;
    state.anonId = prev || uuid();
    if (!prev) lsSet(LS_ANON, state.anonId);

    var last = parseInt(lsGet(LS_LAST) || '0', 10);
    var now = Date.now();
    lsSet(LS_LAST, String(now));

    state.sessionId = uuid();
    state.startedAt = now;
    state.enabled = true;

    track('session_start', {});
    if (state.isReturning && last) {
      var days = Math.floor((now - last) / 86400000);
      track('return_visit', { days_since_last: days });
    }

    state.timer = setInterval(flush, 5000);

    if (opts.errors !== false) {
      window.addEventListener('error', onError);
      window.addEventListener('unhandledrejection', onRejection);
    }

    function endSession() {
      if (!state.enabled) return;
      var dur = Math.round((Date.now() - state.startedAt) / 1000);
      var p = baseProps();
      p.duration_bucket = bucket(dur);
      state.queue.push({ event: 'session_end', properties: p, timestamp: new Date().toISOString() });
      // v1.2.0: flush BEFORE disabling — v1.1.0 disabled first, so flush()
      // returned early and session_end (plus anything queued) was never sent.
      flush();
      state.enabled = false;
    }
    window.addEventListener('pagehide', endSession);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  function setOptOut(off) {
    if (off) {
      track('analytics_optout', {}); // last event before shutdown, if enabled
      flush();
      state.enabled = false;
      lsSet(LS_OFF, '1');
      lsDel(LS_ANON);
      if (state.timer) clearInterval(state.timer);
    } else {
      lsDel(LS_OFF);
      // Takes effect next session start (init already ran); flag for games to re-init on reload.
    }
  }

  // "Reset my anonymous ID": everything after this counts as a NEW person.
  // Pending events still go out under the old ID first; the old ID is then
  // never sent again (it was never linked to anything, so nothing to unlink).
  // Returns the new ID, or '' when collection is off.
  function resetId() {
    flush();
    if (!state.enabled) { lsDel(LS_ANON); return ''; }
    state.anonId = uuid();
    lsSet(LS_ANON, state.anonId);
    state.isReturning = false;
    state.sessionId = uuid();
    state.startedAt = Date.now();
    return state.anonId;
  }

  window.DA = {
    init: init,
    track: track,
    setOptOut: setOptOut,
    resetId: resetId,
    flush: flush,
    _state: state // exposed for probes/tests only
  };
})();

  root.Dawn404 = API;
  function go() { render(root.document, o, store); beacon(root.DA, o, root.location, root.document.referrer); }
  if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", go); else go();
})(typeof window !== "undefined" ? window : globalThis);
