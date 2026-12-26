/* The small runner the offline seam tests share (test_*.js, workers/dawn-admin/*.test.mjs; not a test itself).
 *   const { t, finish } = seamTests();
 *   await t("name", fn);                     prints ok / FAIL
 *   await t("name", fn, { known: true });    a bug that is reported but not yet fixed in the product: prints BUG and
 *                                            does not fail the run; once fixed it says so, then drop the flag
 *   finish();                                last line; exits 1 if a test failed */
"use strict";
function seamTests() {
  let failed = 0, knownOpen = 0;
  async function t(name, fn, { known = false } = {}) {
    try {
      await fn();
      console.log(`ok   ${name}${known ? " (known bug now passes - drop the known flag)" : ""}`);
    } catch (e) {
      if (known) knownOpen++; else failed++;
      console.log(`${known ? "BUG " : "FAIL"} ${name}\n     ${e.message}`);
    }
  }
  function finish() {
    if (failed) { console.log(`${failed} failed`); process.exit(1); }
    console.log(knownOpen ? `all passed (${knownOpen} known bug${knownOpen > 1 ? "s" : ""} open)` : "all passed");
  }
  return { t, finish };
}
module.exports = { seamTests };
