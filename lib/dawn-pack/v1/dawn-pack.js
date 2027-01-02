/* Dawn Pack v1 — the one starter pack card (canon STARTER PACK STANDARD, fleet chassis C7 / ticket W4).
 * One US$0.99 pack per game, bought once, every item and number printed on the card, nothing random, no timer.
 * The card sits in the game's ⚙ sheet, appears once the first lesson is over and disappears when the pack is owned.
 *
 *   <div id="dawnPack"></div>      adopt it in DawnGameSettings: {key:"other", sel:"#dawnPack", label: DawnPack.TITLE}
 *   DawnPack.mount({ host: "#dawnPack", langKey: "mygame-lang",
 *     items: [{ glyph: "jade", n: 250, name: { zh, en, ja, ko } }, …],     // what the card prints = what grant() gives
 *     value: { zh, en, ja, ko },                                           // the value line, from the game's own numbers
 *     ready: function () { return true after the first lesson; },
 *     owned: function () { return the saved flag; },
 *     grant: function (items) { add exactly `items`, set the owned flag, save; } });
 *
 * No payment is wired: without the tester unlock (DAWN222 box) a press charges nothing, gives nothing and says so.
 * With it, the press runs the real path. grant() must leave owned() true, else the card says the purchase failed.
 * Seam suite: node lib/dawn-pack/v1/dawn-pack.test.js [--live]; the card itself is tested in each game's repo.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DawnPack = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var PRICE = "US$0.99", LANGS = ["zh", "en", "ja", "ko"];
  var TITLE = { zh: "新手禮包", en: "Starter pack", ja: "スターターパック", ko: "스타터 팩" };
  var T = {
    zh: { note: "只可買一次 · 內容固定，冇隨機", closed: "付款未開通，冇扣數，亦冇發放。", failed: "存檔失敗，禮包未發放。", granted: "已收到禮包" },
    en: { note: "One per player · fixed contents, nothing random", closed: "Payment is not open yet. Nothing was charged or given.", failed: "Could not save. The pack was not given.", granted: "Pack received" },
    ja: { note: "お一人様一回限り · 内容は固定、ランダムなし", closed: "決済は未対応です。請求も付与もありません。", failed: "保存できず、パックは付与されていません。", granted: "パックを受け取りました" },
    ko: { note: "1인 1회 한정 · 내용 고정, 무작위 없음", closed: "결제가 아직 열리지 않았습니다. 청구도 지급도 없습니다.", failed: "저장하지 못해 팩을 지급하지 않았습니다.", granted: "팩을 받았습니다" }
  };
  var CSS = ".dpk{display:grid;gap:10px}.dpk ul{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}" +
    ".dpk li{display:flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid rgba(232,196,106,.35);border-radius:10px}" +
    ".dpk li b{font-variant-numeric:tabular-nums}.dpk p{margin:0;font-size:12px;line-height:1.5;opacity:.8}" +
    ".dpk button{min-height:44px;padding:0 18px;border-radius:10px;border:1px solid #e8c46a;background:#e8c46a;color:#17150f;font:700 15px/1 system-ui,sans-serif;cursor:pointer}" +
    ".dpk button:focus-visible{outline:2px solid #fbefd6;outline-offset:2px}";
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function langOf(v) { v = String(v || "").toLowerCase(); for (var i = 1; i < 4; i++) if (v.indexOf(LANGS[i]) === 0) return LANGS[i]; return "zh"; }

  function check(cfg) {
    if (!cfg || typeof cfg.owned !== "function" || typeof cfg.grant !== "function" || !Array.isArray(cfg.items) || !cfg.items.length) throw new Error("DawnPack needs items, owned() and grant()");
    cfg.items.concat([{ n: 1, name: cfg.value }]).forEach(function (x) {
      if (!(x.n >= 1) || Math.floor(x.n) !== x.n) throw new Error("DawnPack: an item needs a whole number");
      LANGS.forEach(function (l) { if (!x.name || !x.name[l]) throw new Error("DawnPack: missing text in " + l); });
    });
  }
  /** One press. "owned" and "closed" give nothing; "granted" only when the game's own save says the pack is owned. */
  function press(cfg, unlocked) {
    if (cfg.owned()) return "owned";
    if (!unlocked) return "closed";
    try { cfg.grant(cfg.items); } catch (e) { return "failed"; }
    return cfg.owned() ? "granted" : "failed";
  }
  function html(cfg, lang, glyph) {
    return '<div class="dpk"><ul>' + cfg.items.map(function (x) {
      return "<li>" + (glyph && x.glyph ? glyph(x.glyph) : "") + "<span>" + esc(x.name[lang]) + "</span><b>×" + x.n + "</b></li>";
    }).join("") + "</ul><p>" + esc(cfg.value[lang]) + "</p><p>" + esc(T[lang].note) + '</p><button type="button" data-pack-buy>' + PRICE + '</button><p role="status"></p></div>';
  }
  function mount(cfg) {
    check(cfg);
    var doc = root.document, host = doc.querySelector(cfg.host), drawn = "", said = null;
    if (!host) throw new Error("DawnPack: no host " + cfg.host);
    if (!doc.getElementById("dpkStyle")) { var st = doc.createElement("style"); st.id = "dpkStyle"; st.textContent = CSS; doc.head.appendChild(st); }
    function lang() { var v = ""; try { v = root.localStorage.getItem(cfg.langKey) || ""; } catch (e) {} return langOf(v || doc.documentElement.lang); }
    function glyph(id) { var G = root.DawnGlyph; return G && G.has(id) ? G.svg(id, { size: 20, color: "currentColor" }) : ""; }
    function paint() {
      var L = lang(), show = !cfg.owned() && (!cfg.ready || cfg.ready()), sec = host.closest(".dgs-sec"), want = show + L;
      if (sec) sec.style.display = show || said ? "" : "none";
      if (want === drawn) return;
      drawn = want;
      host.innerHTML = show ? html(cfg, L, glyph) : said ? '<div class="dpk"><p role="status">' + esc(T[L][said]) + "</p></div>" : "";
      if (show) host.querySelector("button").addEventListener("click", function () {
        var r = press(cfg, !!(root.dawnTesterUnlocked && root.dawnTesterUnlocked()));
        if (r === "granted") { said = r; if (cfg.onGranted) cfg.onGranted(); paint(); }
        else if (r === "owned") paint();
        else host.querySelector("[role=status]").textContent = T[lang()][r];
      });
    }
    paint();
    root.setInterval(paint, 800);
    return { paint: paint };
  }
  return { version: 1, PRICE: PRICE, TITLE: TITLE, T: T, check: check, press: press, html: html, mount: mount };
});
