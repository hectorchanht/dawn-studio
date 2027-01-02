/* Dawn Save v1 — the one device save for every Dawn game (fleet chassis C1, spec: fleet-chassis-extraction W1).
 * A game never writes its own localStorage scheme: it declares a key, a schema version, its defaults and its
 * migrations, and reads/writes through this file. Pattern sources: Orbfall save.ts (versioned envelope, additive
 * migration) + Night Hunt (main + backup key).
 *
 *   <script src="https://dawnstudio.app/lib/dawn-save/v1/dawn-save.js"></script>
 *   var SAVE = DawnSave.open({ key: "mygame.save", version: 1, defaults: { hero: "a", best: 0, seen: [] },
 *                              migrate: { 1: function (d) { ...v1 -> v2...; return d; } }, onStatus: fn });
 *   SAVE.data().best;                         // the current save, defaults filled in
 *   SAVE.update(function (d) { d.best = Math.max(d.best, score); });   // the only way to write
 *
 * A game that already saved under its own key passes `legacy`: function (get) { var d = JSON.parse(get("old-key"));
 *   return d && { best: d.best }; }. It is asked only while <key> and <key>.bak hold nothing; what it returns is the
 *   first save. The old key is read, never changed. A legacy that throws (old text unreadable) says "reset".
 *
 * Stored shape: <key> = {"v": <schema version>, "data": {...}}, and <key>.bak = the last good main copy.
 *  - update() re-reads storage first, so two open tabs never overwrite each other's progress with a stale copy;
 *  - a missing field takes its default, a field of the wrong type takes its default, an unknown field survives
 *    (a default of null accepts any type);
 *  - migrate[n] turns version n data into version n + 1; a save from a NEWER build is read as-is and keeps its number;
 *  - a corrupt main copy falls back to the backup; if both are corrupt the raw text is kept in <key>.corrupt.
 * Nothing here throws at the game. Trouble is said out loud instead: status() / onStatus(status) is one of
 *   "ok" · "recovered" (backup used) · "reset" (both copies unreadable, defaults used) · "unsaved" (storage blocked or
 *   full: progress lives in memory only — the game must tell the player).
 * DawnSave.TEXT[status][zh|en|ja|ko] is the sentence to show for the last three.
 * Seam suite: node lib/dawn-save/v1/dawn-save.test.js [--live]
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DawnSave = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var TEXT = {
    unsaved: { zh: "呢部機儲唔到進度，閂咗頁就冇。", en: "This device cannot keep your progress. It is lost when you close the page.", ja: "この端末では進行を保存できません。ページを閉じると消えます。", ko: "이 기기에는 진행을 저장할 수 없습니다. 페이지를 닫으면 사라집니다." },
    recovered: { zh: "存檔壞咗，已用備份還原。", en: "Your save was damaged. The backup was used.", ja: "セーブが壊れていたため、バックアップから復元しました。", ko: "저장이 손상되어 백업으로 복원했습니다." },
    reset: { zh: "存檔讀唔到，由頭開始；原檔有保留。", en: "Your save could not be read, so this is a new start. The old file is kept.", ja: "セーブを読めないため最初から始めます。元のデータは残しています。", ko: "저장을 읽을 수 없어 처음부터 시작합니다. 원본은 남겨 두었습니다." }
  };
  var MISSING = {}, CORRUPT = {};
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function sameKind(v, d) {
    if (d === null) return v !== undefined;
    if (Array.isArray(d)) return Array.isArray(v);
    if (typeof d === "number") return typeof v === "number" && isFinite(v);
    if (isObj(d)) return isObj(v);
    return typeof v === typeof d;
  }
  /** Defaults filled into data: additive, unknown fields kept, wrong types replaced. */
  function fill(data, defaults) {
    var out = isObj(data) ? data : {};
    Object.keys(defaults).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(out, k) || !sameKind(out[k], defaults[k])) out[k] = clone(defaults[k]);
      else if (isObj(defaults[k])) out[k] = fill(out[k], defaults[k]);
    });
    return out;
  }
  function parse(raw) {
    if (raw === null || raw === undefined) return MISSING;
    try {
      var e = JSON.parse(raw);
      return isObj(e) && typeof e.v === "number" && e.v >= 1 && Math.floor(e.v) === e.v && isObj(e.data) ? e : CORRUPT;
    } catch (x) { return CORRUPT; }
  }

  function open(cfg) {
    if (!cfg || !cfg.key || !isObj(cfg.defaults) || !(cfg.version >= 1)) throw new Error("DawnSave.open needs key, version >= 1 and defaults");
    var key = cfg.key, bak = key + ".bak", version = cfg.version, migrate = cfg.migrate || {};
    for (var n = 1; n < version; n++) if (typeof migrate[n] !== "function") throw new Error("DawnSave: no migration from version " + n);
    var storage = cfg.storage || null, status = "ok", mem = null;
    if (!storage) { try { storage = root.localStorage || null; } catch (e) { storage = null; } }

    function say(s) { if (s === status) return; status = s; if (cfg.onStatus) { try { cfg.onStatus(s); } catch (e) {} } }
    function upgrade(e) { // -> { v, data } at this build's version, or CORRUPT when a migration fails
      try {
        var v = e.v, d = clone(e.data);
        while (v < version) { d = migrate[v](d); if (!isObj(d)) return CORRUPT; v++; }
        return { v: v, data: fill(d, cfg.defaults) };
      } catch (x) { return CORRUPT; }
    }
    function fresh() { return { v: version, data: fill({}, cfg.defaults) }; }
    function read() {
      var a, b, raw;
      try { raw = storage.getItem(key); a = parse(raw); } catch (e) { say("unsaved"); return mem || fresh(); }
      if (a !== MISSING && a !== CORRUPT) { a = upgrade(a); if (a !== CORRUPT) return a; }
      try { b = parse(storage.getItem(bak)); } catch (e) { b = MISSING; }
      if (b !== MISSING && b !== CORRUPT) { b = upgrade(b); if (b !== CORRUPT) { say("recovered"); return b; } }
      if (a === MISSING && b === MISSING) {
        try { var old = cfg.legacy ? cfg.legacy(function (k) { return storage.getItem(k); }) : null; }
        catch (e) { say("reset"); return fresh(); }
        return isObj(old) ? { v: version, data: fill(clone(old), cfg.defaults) } : fresh();
      }
      try { storage.setItem(key + ".corrupt", String(raw)); } catch (e) {} // evidence, never thrown away silently
      say("reset");
      return fresh();
    }
    function write(e) {
      mem = e;
      try {
        var old = storage.getItem(key);
        if (isObj(parse(old)) && parse(old) !== CORRUPT && parse(old) !== MISSING) storage.setItem(bak, old); // backup first: one good copy always stands
        storage.setItem(key, JSON.stringify(e));
        if (status === "unsaved") say("ok");
        return true;
      } catch (x) { say("unsaved"); return false; }
    }
    mem = read();
    return {
      key: key,
      /** The current save. Read it, never write into it: update() is the only writer. */
      data: function () { return mem.data; },
      /** fn(draft) changes the latest stored save; a throwing fn changes nothing. Returns true when it reached storage. */
      update: function (fn) {
        // after a failed write memory is ahead of storage, so memory is the latest copy
        var cur = status === "unsaved" ? mem : read();
        var draft = { v: cur.v, data: clone(cur.data) };
        fn(draft.data);
        draft.data = fill(draft.data, cfg.defaults);
        return write(draft);
      },
      /** Re-read storage (another tab may have written). */
      reload: function () { if (status !== "unsaved") mem = read(); return mem.data; },
      status: function () { return status; }
    };
  }
  return { version: 1, open: open, TEXT: TEXT };
});
