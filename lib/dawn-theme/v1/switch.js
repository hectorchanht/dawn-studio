/* Light / dark switch of dawnstudio.app: @dawn-studio/theme 0.2.0 (dawn-theme.js, vendored unchanged) bound to the
   [data-theme-switch] button in the page header. The first visit is dark; a saved choice wins.
   The inline <script data-theme-init> in every <head> is themeInitScript(THEME); check-theme.py fails when a page differs. */
import { applyTheme, nextTheme, parseTheme, readTheme } from "./dawn-theme.js";

export const THEME = { colors: { dark: "#0d0e10", light: "#f7f8f5" } }; // = --bg of each theme

if (typeof document !== "undefined") {
  for (const b of document.querySelectorAll("[data-theme-switch]"))
    b.addEventListener("click", () => applyTheme(nextTheme(readTheme()), THEME));
  // another open tab changed the choice
  window.addEventListener("storage", (e) => {
    if (e.key === "dawn-theme") applyTheme(parseTheme(e.newValue), THEME);
  });
}
