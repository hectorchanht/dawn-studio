/* Dawn Game Settings v1 — the one ⚙ settings panel for every Dawn game (遊戲畫面第一法, Hector 2026-12-01).
 * Rule: the first screen belongs to play. Everything that is not play (language, sound, redeem code / tester
 * unlock, account, system messages) lives behind ONE 44px ⚙ button in a screen corner, in a bottom sheet.
 * The game keeps its own controls and logic: mount() MOVES the existing DOM nodes into the sheet (listeners and
 * ids survive), it never re-implements them. Extra copies of a moved control (e.g. a second language bar on
 * another screen) are hidden with .dgs-hide so the game's own code still updates them.
 *
 *   <script src="https://dawnstudio.app/lib/dawn-game-settings/v1/dawn-game-settings.js"></script>
 *   <script>DawnGameSettings.mount({ langKey: "mygame-lang", side: "left",
 *     sections: [{ key: "lang", sel: ".langbar" }, { key: "sound", sel: "#muteBtn" }] });</script>
 *
 * Options: sections [{key: lang|sound|redeem|account|other, sel, label?:{zh,en,ja,ko}, force?: css display}]
 *   (#dawnRedeem — the shared DAWN TESTER UNLOCK box — is always adopted unless noRedeem: true);
 *   hide [selectors] — extra non-play chrome to hide outright; side "left"|"right"; top / x — CSS lengths;
 *   reserve [selectors] — HUD containers that give the ⚙ its corner: 60px padding on the ⚙'s side (and, if shorter, grown to the ⚙'s height), so
 *   the corner button never covers HUD text (the ⚙ itself stays fixed and above every screen/overlay);
 *   langKey — the game's localStorage language key (else <html lang>); onOpen / onClose callbacks.
 * Seam suite: node lib/dawn-game-settings/v1/dawn-game-settings.test.js [--live]
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DawnGameSettings = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var MIN_HIT = 44;
  var CSS =
    ".dgs-gear{position:fixed;z-index:2147482000;top:calc(env(safe-area-inset-top,0px) + var(--dgs-top,8px));left:calc(env(safe-area-inset-left,0px) + var(--dgs-x,8px));width:44px;height:44px;margin:0;padding:0;border-radius:50%;border:1px solid rgba(255,240,210,.38);background:rgba(10,12,14,.62);color:#fbefd6;font:22px/1 system-ui,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 2px 8px rgba(0,0,0,.35)}" +
    ".dgs-gear[data-side=right]{left:auto;right:calc(env(safe-area-inset-right,0px) + var(--dgs-x,8px))}" +
    ".dgs-gear:focus-visible,.dgs-close:focus-visible{outline:2px solid #e8c46a;outline-offset:2px}" +
    ".dgs-veil{box-sizing:border-box;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;color:inherit;position:fixed;inset:0;z-index:2147482001;display:none;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55)}" +
    ".dgs-veil.on{display:flex}.dgs-veil::backdrop{background:none}" +
    ".dgs-sheet{width:min(460px,100%);max-height:86vh;overflow:auto;box-sizing:border-box;padding:14px 16px calc(18px + env(safe-area-inset-bottom,0px));border-radius:16px 16px 0 0;background:#17150f;color:#f3ead7;border-top:1px solid rgba(232,196,106,.35);font:14px/1.45 system-ui,-apple-system,'PingFang TC','Noto Sans TC',sans-serif;text-align:left}" +
    ".dgs-head{display:flex;align-items:center;justify-content:space-between;margin:0 0 6px}" +
    ".dgs-head h3{margin:0;font-size:17px;font-weight:700;letter-spacing:.04em;color:inherit}" +
    ".dgs-close{width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,240,210,.25);background:transparent;color:inherit;font-size:20px;cursor:pointer}" +
    ".dgs-sec{margin:14px 0 0}.dgs-sec[hidden]{display:none}" +
    ".dgs-lab{font-size:12px;letter-spacing:.12em;opacity:.7;margin:0 0 8px}" +
    ".dgs-body>*{margin:0!important;max-width:100%;position:static!important;inset:auto!important;transform:none!important;float:none!important}" +
    ".dgs-body .dawn-redeem{justify-content:flex-start}" +
    ".dgs-hide{display:none!important}";
  var T = {
    zh: { t: "設定", close: "關閉", lang: "語言", sound: "聲音", redeem: "兌換碼", account: "帳戶", other: "其他" },
    en: { t: "Settings", close: "Close", lang: "Language", sound: "Sound", redeem: "Redeem code", account: "Account", other: "More" },
    ja: { t: "設定", close: "閉じる", lang: "言語", sound: "サウンド", redeem: "交換コード", account: "アカウント", other: "その他" },
    ko: { t: "설정", close: "닫기", lang: "언어", sound: "사운드", redeem: "교환 코드", account: "계정", other: "기타" }
  };
  function langOf(v) { v = String(v || "").toLowerCase(); if (v.indexOf("en") === 0) return "en"; if (v.indexOf("ja") === 0) return "ja"; if (v.indexOf("ko") === 0) return "ko"; return "zh"; }

  function mount(cfg, doc) {
    cfg = cfg || {}; doc = doc || document;
    var win = doc.defaultView || (typeof window !== "undefined" ? window : {});
    var secs = (cfg.sections || []).concat(cfg.noRedeem ? [] : [{ key: "redeem", sel: "#dawnRedeem" }]);
    var gear, veil, sheet, title, closeB, secEls = [], last = null, timers = [];
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function cur() { var v = ""; try { if (cfg.langKey) v = win.localStorage.getItem(cfg.langKey) || ""; } catch (e) {} return langOf(v || (doc.documentElement.getAttribute("lang") || "")); }
    function build() {
      if (gear) return;
      if (!doc.getElementById("dgsStyle")) { var st = el("style"); st.id = "dgsStyle"; st.textContent = CSS; (doc.head || doc.body).appendChild(st); }
      gear = el("button", "dgs-gear", "⚙"); gear.type = "button"; gear.id = "dgsGear"; gear.setAttribute("aria-haspopup", "dialog");
      if (cfg.side) gear.setAttribute("data-side", cfg.side);
      if (cfg.top) gear.style.setProperty("--dgs-top", cfg.top);
      if (cfg.x) gear.style.setProperty("--dgs-x", cfg.x);
      // A native modal dialog: the browser keeps focus out of the game behind it. The veil is the dialog, so the sheet keeps its box.
      veil = el("dialog", "dgs-veil"); veil.id = "dgsVeil"; veil.setAttribute("aria-labelledby", "dgsTitle");
      sheet = el("div", "dgs-sheet"); sheet.id = "dgsSheet";
      var head = el("div", "dgs-head"); title = el("h3"); title.id = "dgsTitle";
      closeB = el("button", "dgs-close", "✕"); closeB.type = "button"; closeB.id = "dgsClose";
      head.appendChild(title); head.appendChild(closeB); sheet.appendChild(head);
      secs.forEach(function (s) { var w = el("section", "dgs-sec"); w.hidden = true; w.setAttribute("data-key", s.key); var l = el("div", "dgs-lab"), b = el("div", "dgs-body"); w.appendChild(l); w.appendChild(b); sheet.appendChild(w); secEls.push({ s: s, w: w, l: l, b: b }); });
      veil.appendChild(sheet); doc.body.appendChild(gear); doc.body.appendChild(veil);
      gear.addEventListener("click", open); closeB.addEventListener("click", close);
      veil.addEventListener("click", function (e) { if (e.target === veil) close(); });
      veil.addEventListener("close", close); // Escape, or Back on Android
      doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) close(); });
      relabel();
    }
    function relabel() {
      var L = cur(); if (L === last) return; last = L; var t = T[L];
      gear.setAttribute("aria-label", t.t); gear.title = t.t; title.textContent = "⚙ " + t.t; closeB.setAttribute("aria-label", t.close);
      secEls.forEach(function (x) { x.l.textContent = x.s.label ? (x.s.label[L] || x.s.label.zh) : (t[x.s.key] || t.other); });
    }
    function adopt() {
      build();
      secEls.forEach(function (x) {
        var all = doc.querySelectorAll(x.s.sel), got = !!x.b.firstChild;
        for (var i = 0; i < all.length; i++) {
          var e = all[i]; if (x.b.contains(e) || gear === e) continue;
          if (!got) { x.b.appendChild(e); got = true; if (x.s.force) e.style.setProperty("display", x.s.force, "important"); }
          else if (e.classList) e.classList.add("dgs-hide");
        }
        if (got) x.w.hidden = false;
      });
      (cfg.reserve || []).forEach(function (sel) {
        var all = doc.querySelectorAll(sel);
        for (var i = 0; i < all.length; i++) {
          var r = all[i];
          r.style.setProperty(cfg.side === "right" ? "padding-right" : "padding-left", "calc(env(safe-area-inset-" + (cfg.side === "right" ? "right" : "left") + ",0px) + 60px)", "important");
          // a reserved row shorter than the ⚙ grows to hold it, so the next row never slides under the corner
          if (r.getBoundingClientRect && gear.getBoundingClientRect) { var q = r.getBoundingClientRect(), g = gear.getBoundingClientRect(); if (q.top < g.bottom && q.bottom > 0 && q.bottom < g.bottom + 2) { r.style.setProperty("box-sizing", "border-box", "important"); r.style.setProperty("min-height", Math.ceil(g.bottom + 2 - q.top) + "px", "important"); } }
        }
      });
      (cfg.hide || []).forEach(function (sel) { var all = doc.querySelectorAll(sel); for (var i = 0; i < all.length; i++) if (!sheet.contains(all[i])) all[i].classList.add("dgs-hide"); });
    }
    function isOpen() { return veil.classList.contains("on"); }
    function open() { adopt(); relabel(); if (isOpen()) return; veil.classList.add("on"); if (veil.showModal) veil.showModal(); try { closeB.focus(); } catch (e) {} if (cfg.onOpen) try { cfg.onOpen(); } catch (e) {} }
    function close() { if (!isOpen()) return; veil.classList.remove("on"); if (veil.open) veil.close(); try { gear.focus(); } catch (e) {} if (cfg.onClose) try { cfg.onClose(); } catch (e) {} }
    function boot() {
      adopt();
      if (win.setTimeout) [300, 800, 1600, 2600, 4200].forEach(function (ms) { timers.push(win.setTimeout(adopt, ms)); });
      if (win.setInterval) timers.push(win.setInterval(relabel, 800));
    }
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot); else boot();
    var api = { open: open, close: close, adopt: adopt, isOpen: function () { return !!veil && isOpen(); }, lang: cur };
    if (win) win.DawnGameSettingsMounted = api;
    return api;
  }
  return { version: 1, MIN_HIT: MIN_HIT, CSS: CSS, T: T, langOf: langOf, mount: mount };
});
