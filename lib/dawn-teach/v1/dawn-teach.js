/* Dawn Teach v1 — the one first-lesson strip (fleet chassis C3, spec: dawn-ai canon/Fleet-Mode-Specs.md).
 * A new player learns by doing: each step ends on a real event in the play, never on a "next" button. The strip shows the
 * step's sign, a dot per step, the printed pressure limit and a skip button; the step's sentence goes to screen readers.
 *
 *   var TEACH = DawnTeach.create({ game: "starbreaker", host: "#teach", lang: function () { return LANG; },
 *     known: function () { return true for a player who has already finished a round; },   // never shown to them
 *     cap: { glyph: "beast", text: "≤ 2" },          // printed limit; the game applies the same number while `on`
 *     steps: [{ id: "move", glyph: "act-move", target: "#stick", text: { zh, en, ja, ko } }, …] });
 *   TEACH.start()      at the start of a round       TEACH.hit("move")   when it really happened
 *   TEACH.on           apply the pressure limit      TEACH.finish()      the lesson's own end (time, distance, wave)
 *
 * Steps are taken in order; a hit for a later step is ignored. Done, skipped or finished is kept in
 * localStorage "dawn-teach:<game>", so a reload never shows it again. A page closed mid-lesson starts the lesson again.
 * Seam suite: node lib/dawn-teach/v1/dawn-teach.test.js; the strip itself is tested in each game's repo.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DawnTeach = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var LANGS = ["zh", "en", "ja", "ko"];
  var SKIP = { zh: "跳過教學", en: "Skip the lesson", ja: "チュートリアルをスキップ", ko: "튜토리얼 건너뛰기" };
  var CSS = ".dtc{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 0 0 12px;border:1px solid #e8c46a;border-radius:10px;background:#17150f;color:#fbefd6;font:700 14px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums}" +
    ".dtc[hidden]{display:none}.dtc svg{display:block}.dtc-dots{display:flex;gap:5px}.dtc-dots i{width:8px;height:8px;border:2px solid #e8c46a;border-radius:50%}.dtc-dots i.done{background:#e8c46a}" +
    ".dtc-cap{display:flex;align-items:center;gap:4px}.dtc-skip{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:inherit;cursor:pointer;pointer-events:auto;touch-action:manipulation}" +
    ".dtc-skip:focus-visible{outline:2px solid #fbefd6;outline-offset:-4px;border-radius:10px}.dtc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}" +
    ".dtc-target{outline:3px solid #ffd34d!important;outline-offset:3px}@media (prefers-reduced-motion:no-preference){.dtc-target{animation:dtcPulse 1.2s ease-in-out infinite}@keyframes dtcPulse{50%{outline-color:transparent}}}";
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function check(cfg) {
    if (!cfg || !/^[a-z0-9-]+$/.test(cfg.game || "")) throw new Error("DawnTeach needs a game slug");
    if (!Array.isArray(cfg.steps) || !cfg.steps.length || cfg.steps.length > 3) throw new Error("DawnTeach: one to three steps");
    if (!cfg.cap || !cfg.cap.glyph || !cfg.cap.text) throw new Error("DawnTeach: print the pressure limit (cap)");
    cfg.steps.forEach(function (s) {
      if (!s.id || !s.glyph) throw new Error("DawnTeach: a step needs an id and a glyph");
      LANGS.forEach(function (l) { if (!s.text || !s.text[l]) throw new Error("DawnTeach: step " + s.id + " has no text in " + l); });
    });
  }

  function create(cfg) {
    check(cfg);
    var KEY = "dawn-teach:" + cfg.game, doc = root.document, at = 0, box = null, lit = null, heard = "", over = false;
    function seen() {
      if (over) return true;
      try { if (root.localStorage.getItem(KEY)) return true; } catch (e) { /* no storage: the lesson still runs once per page */ }
      return !!(cfg.known && cfg.known());
    }
    function lang() { var l = cfg.lang ? cfg.lang() : "zh"; return LANGS.indexOf(l) < 0 ? "zh" : l; }
    function svg(id, size) { var G = root.DawnGlyph; return G && G.has(id) ? G.svg(id, { size: size, color: "currentColor" }) : ""; }
    function light(sel) {
      if (lit) lit.classList.remove("dtc-target");
      lit = sel && doc ? doc.querySelector(sel) : null;
      if (lit) lit.classList.add("dtc-target");
    }
    function build() {
      var host = doc.querySelector(cfg.host);
      if (!host) throw new Error("DawnTeach: no host " + cfg.host);
      if (!doc.getElementById("dtcStyle")) { var st = doc.createElement("style"); st.id = "dtcStyle"; st.textContent = CSS; doc.head.appendChild(st); }
      box = doc.createElement("div"); box.className = "dtc"; host.appendChild(box);
      box.innerHTML = '<span data-dtc-sign></span><span class="dtc-dots" aria-hidden="true"></span><span class="dtc-cap" aria-hidden="true">' + svg(cfg.cap.glyph, 18) + esc(cfg.cap.text) +
        '</span><span class="dtc-sr" role="status"></span><button type="button" class="dtc-skip" data-dtc-skip>' + (svg("close", 18) || "✕") + "</button>";
      box.querySelector("button").addEventListener("click", function (e) { e.stopPropagation(); end("skipped"); });
      ["pointerdown", "touchstart", "mousedown"].forEach(function (t) { box.querySelector("button").addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    }
    function paint() {
      if (!doc) return;
      if (!me.on) { if (box) box.hidden = true; light(null); return; }
      if (!box) build();
      var s = cfg.steps[at], L = lang(), said = s.text[L];
      box.hidden = false;
      box.querySelector("[data-dtc-sign]").innerHTML = svg(s.glyph, 26);
      box.querySelector(".dtc-dots").innerHTML = cfg.steps.map(function (x, i) { return '<i class="' + (i < at ? "done" : "") + '"></i>'; }).join("");
      box.querySelector("button").setAttribute("aria-label", SKIP[L]);
      if (said !== heard) box.querySelector("[role=status]").textContent = heard = said;
      light(s.target);
    }
    function end(how) {
      if (!me.on) return;
      me.on = false; me.step = null; over = true;
      try { root.localStorage.setItem(KEY, how); } catch (e) { /* kept for this page only */ }
      paint();
      if (cfg.onEnd) cfg.onEnd(how);
    }
    var me = {
      on: false, step: null,
      start: function () { if (me.on || seen()) return me.on; at = 0; me.on = true; me.step = cfg.steps[0].id; paint(); return true; },
      hit: function (id) { if (!me.on || id !== me.step) return; at++; if (at === cfg.steps.length) return end("done"); me.step = cfg.steps[at].id; paint(); },
      skip: function () { end("skipped"); },
      finish: function () { end("finished"); },
      paint: paint
    };
    return me;
  }
  return { version: 1, create: create, check: check, SKIP: SKIP };
});
