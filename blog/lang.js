/* Dawn Studio blog language switch — four stops, all first class:
   EN / 粵語（繁） / 普通話（繁） / 普通話（簡）.
   Shares the homepage's localStorage key ("dawn-lang") so a visitor's
   choice carries across the whole site; the 粵語 stop persists as the
   legacy value "zh" (the homepage's 繁中) and maps back to "yue" here.
   EN is the default and the original text. ?lang= wins over the saved choice (lib/dawn-lang).
   The 粵語 blocks are written Cantonese (Traditional). The 普通話 blocks
   are authored written Mandarin in Taiwanese 國語 register (Traditional);
   the 普通話（簡） blocks were generated from them at build time with
   @dawn-studio/zh-convert v0.5.1 (Dawn's own Traditional→Simplified
   converter, ~/workspace/dawn-zh-convert) and proofread (驗+改) before
   shipping — they are stored text, not a runtime conversion. */
(function () {
  var LANGS = ["en", "yue", "cmn", "cmns"];
  var HTML_LANG = { en: "en", yue: "zh-Hant", cmn: "zh-Hant", cmns: "zh-Hans" };
  function apply(lang) {
    LANGS.forEach(function (l) {
      document.querySelectorAll(".i18n-" + l).forEach(function (el) { el.hidden = l !== lang; });
    });
    document.querySelectorAll("[data-lang]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === lang ? "true" : "false");
    });
    var t = document.documentElement.getAttribute("data-title-" + lang);
    if (t) document.title = t;
    document.documentElement.lang = HTML_LANG[lang] || "en";
    try { localStorage.setItem("dawn-lang", lang === "yue" ? "zh" : lang); } catch (e) {}
  }
  /* A post written in one language has no switch: it keeps its own <html lang> and the visitor's saved choice. */
  if (!document.querySelectorAll("[data-lang]").length) return;
  var saved = "en";
  try { saved = (typeof DawnLang === "object" ? DawnLang.pick(LANGS) : localStorage.getItem("dawn-lang")) || "en"; } catch (e) {}
  if (saved === "zh") saved = "yue";
  if (LANGS.indexOf(saved) < 0) saved = "en";
  document.querySelectorAll("[data-lang]").forEach(function (b) {
    b.addEventListener("click", function () { apply(b.getAttribute("data-lang")); });
  });
  apply(saved);
})();
