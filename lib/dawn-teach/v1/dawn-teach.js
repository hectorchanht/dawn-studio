/* Dawn Teach v1.1 — the one first-lesson bar (fleet chassis C3; spec: dawn-ai canon/Fleet-Mode-Specs.md; law: 教學觸發法).
 * Teaching is triggered by the play, never by a schedule. Only what the game cannot be played without opens by itself
 * (`open: true`); every other step waits until the player meets the situation, and ends when they really did it.
 * The bar shows the step's sign, the printed pressure limit and a skip button, 44px high; its sentence goes to screen readers.
 *
 *   var TEACH = DawnTeach.create({ game: "starbreaker", host: "#teach", lang: function () { return LANG; },
 *     known: function () { return true for a player with a record; },   // asked once, when nothing is kept: a player from before the lessons
 *     cap: { glyph: "beast", text: "≤ 2" },          // printed limit; the game applies the same number while `on`
 *     steps: [{ id: "move", open: true, glyph: "boot", target: "#stick", text: { zh, en, ja, ko } }, { id: "away", … }] });
 *   TEACH.start()       at the start of a round: the open steps, one after the other
 *   TEACH.meet("away")  the situation is here (first fangs, first flood near): teach it now
 *   TEACH.hit("away")   it was really done. Done before it was ever taught = never taught
 *   TEACH.on            a step is on screen: apply the pressure limit
 *   TEACH.finish()      the situation is over (wave cleared): what is on screen counts as taught
 *
 * Each step is taught once; skip ends them all. Kept in localStorage "dawn-teach:<game>".
 * Seam suite: node lib/dawn-teach/v1/dawn-teach.test.js; the bar itself is tested in each game's repo.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DawnTeach = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var LANGS = ["zh", "en", "ja", "ko"];
  var SKIP = { zh: "跳過教學", en: "Skip the lesson", ja: "チュートリアルをスキップ", ko: "튜토리얼 건너뛰기" };
  var CSS = ".dtc{display:inline-flex;align-items:center;gap:12px;height:44px;box-sizing:border-box;padding:0 0 0 12px;border-radius:10px;box-shadow:inset 0 0 0 1px #e8c46a;background:#17150f;color:#fbefd6;font:700 14px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums}" +
    ".dtc[hidden]{display:none}.dtc svg{display:block}.dtc-cap{display:flex;align-items:center;gap:4px}" +
    ".dtc-skip{width:44px;height:44px;display:grid;place-items:center;padding:0;border:0;background:none;color:inherit;cursor:pointer;pointer-events:auto;touch-action:manipulation}" +
    ".dtc-skip:focus-visible{outline:2px solid #fbefd6;outline-offset:-4px;border-radius:10px}.dtc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}" +
    ".dtc-target{outline:3px solid #ffd34d!important;outline-offset:3px}@media (prefers-reduced-motion:no-preference){.dtc-target{animation:dtcPulse 1.2s ease-in-out infinite}@keyframes dtcPulse{50%{outline-color:transparent}}}";
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function check(cfg) {
    if (!cfg || !/^[a-z0-9-]+$/.test(cfg.game || "")) throw new Error("DawnTeach needs a game slug");
    if (!Array.isArray(cfg.steps) || !cfg.steps.length) throw new Error("DawnTeach needs steps");
    if (cfg.steps.filter(function (s) { return s.open; }).length > 2) throw new Error("DawnTeach: at most two open steps, the rest wait for their event");
    if (!cfg.cap || !cfg.cap.glyph || !cfg.cap.text) throw new Error("DawnTeach: print the pressure limit (cap)");
    cfg.steps.forEach(function (s) {
      if (!s.id || !s.glyph) throw new Error("DawnTeach: a step needs an id and a glyph");
      LANGS.forEach(function (l) { if (!s.text || !s.text[l]) throw new Error("DawnTeach: step " + s.id + " has no text in " + l); });
    });
  }

  function create(cfg) {
    check(cfg);
    var KEY = "dawn-teach:" + cfg.game, doc = root.document, learnt = {}, veteran = false, line = [], box = null, lit = null, heard = "";
    function read() {
      var v = null; try { v = root.localStorage.getItem(KEY); } catch (e) { /* no storage: once per page */ }
      if (v === null) { veteran = !!(cfg.known && cfg.known()); return; }
      cfg.steps.forEach(function (s) { if (v === "all" || v.split(",").indexOf(s.id) >= 0) learnt[s.id] = true; });
    }
    function keep() {
      var ids = cfg.steps.map(function (s) { return s.id; }).filter(function (id) { return learnt[id]; });
      try { root.localStorage.setItem(KEY, ids.length === cfg.steps.length ? "all" : ids.join(",")); } catch (e) { /* kept for this page only */ }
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
      box.innerHTML = '<span data-dtc-sign></span><span class="dtc-cap" aria-hidden="true">' + svg(cfg.cap.glyph, 18) + esc(cfg.cap.text) +
        '</span><span class="dtc-sr" role="status"></span><button type="button" class="dtc-skip" data-dtc-skip>' + (svg("close", 18) || "✕") + "</button>";
      box.querySelector("button").addEventListener("click", function (e) { e.stopPropagation(); me.skip(); });
      ["pointerdown", "touchstart", "mousedown"].forEach(function (t) { box.querySelector("button").addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    }
    function paint() {
      me.on = line.length > 0; me.step = me.on ? line[0].id : null;
      if (!doc) return;
      if (!me.on) { if (box) box.hidden = true; heard = ""; light(null); return; }
      if (!box) build();
      var s = line[0], L = lang(), said = s.text[L];
      box.hidden = false;
      box.querySelector("[data-dtc-sign]").innerHTML = svg(s.glyph, 26);
      box.querySelector("button").setAttribute("aria-label", SKIP[L]);
      if (said !== heard) box.querySelector("[role=status]").textContent = heard = said;
      light(s.target);
    }
    function teach(s) { if (!learnt[s.id] && line.indexOf(s) < 0 && !veteran) { line.push(s); paint(); } }
    var me = {
      on: false, step: null,
      start: function () { if (!veteran) keep(); cfg.steps.forEach(function (s) { if (s.open) teach(s); }); return me.on; },
      meet: function (id) { cfg.steps.forEach(function (s) { if (s.id === id) teach(s); }); },
      hit: function (id) {
        if (veteran || learnt[id] || !cfg.steps.some(function (s) { return s.id === id; })) return;
        if (me.on && line[0].id !== id && line.some(function (s) { return s.id === id; })) return;   // its turn has not come yet
        learnt[id] = true; line = line.filter(function (s) { return s.id !== id; }); keep(); paint();
      },
      skip: function () { cfg.steps.forEach(function (s) { learnt[s.id] = true; }); line = []; keep(); paint(); },
      finish: function () { if (!line.length) return; line.forEach(function (s) { learnt[s.id] = true; }); line = []; keep(); paint(); },
      paint: paint
    };
    read();
    return me;
  }
  return { version: 1, create: create, check: check, SKIP: SKIP };
});
