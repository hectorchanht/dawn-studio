/* Thorn Studio — loader for thorn_lrc.wasm (crate thorn-lrc, source in /thorn/thorn-lrc).
   One file for the browser page and the Node seam test (check-thorn.js).
   ThornLrc.instantiate(bytes) -> Promise<{ version, parse(text) -> [{startMs, text}], lineAt(ms) -> index|-1 }> */
(function (root) {
  "use strict";
  var EXPECT_VERSION = 0x000100;
  function wrap(ex) {
    if (ex.thorn_version() !== EXPECT_VERSION) throw new Error("thorn-lrc ABI version mismatch: " + ex.thorn_version().toString(16));
    var enc = new TextEncoder(), dec = new TextDecoder();
    return {
      version: "0.1.0",
      parse: function (text) {
        var bytes = enc.encode(String(text));
        var ptr = ex.thorn_alloc(bytes.length);
        new Uint8Array(ex.memory.buffer, ptr, bytes.length).set(bytes);
        var n = ex.thorn_parse(ptr, bytes.length), out = [];
        for (var i = 0; i < n; i++) {
          var p = ex.thorn_text_ptr(i), len = ex.thorn_text_len(i);
          out.push({ startMs: ex.thorn_start_ms(i) >>> 0, text: dec.decode(new Uint8Array(ex.memory.buffer, p, len)) });
        }
        return out;
      },
      lineAt: function (ms) { return ex.thorn_line_at(Math.max(0, Math.min(4294967295, Math.floor(ms))) >>> 0); }
    };
  }
  var ThornLrc = {
    instantiate: function (bytes) {
      return WebAssembly.instantiate(bytes, {}).then(function (r) { return wrap(r.instance.exports); });
    },
    load: function (url) {
      return fetch(url).then(function (res) {
        if (!res.ok) throw new Error("thorn-lrc: " + url + " -> HTTP " + res.status);
        return res.arrayBuffer();
      }).then(ThornLrc.instantiate);
    }
  };
  if (typeof module === "object" && module.exports) module.exports = ThornLrc; else root.ThornLrc = ThornLrc;
})(typeof self !== "undefined" ? self : this);
