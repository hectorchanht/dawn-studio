#!/usr/bin/env python3
"""Theme gate (Dawn-Design §5, conv-742): every page ships light and dark, opens dark, keeps a saved choice, and
uses the Dawn orange as its only UI accent. Fails when:
 - a page does not start dark, lacks the head init script or the switch, or its init script is not themeInitScript(THEME);
 - a page styles itself from prefers-color-scheme (it would ignore the saved choice) or misses a theme block;
 - the light background is pure white, or the two themes' text tokens fall under 4.5:1 on --bg or --surface;
 - teal is painted anywhere but the small identity dot.
Run: python3 check-theme.py [--selftest]"""
import re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TEXT = ("--ink", "--muted", "--theme-text", "--orange-text")
STATUS = ("--green", "--amber")  # text colours on every page except the homepage, where they are visuals only


def init_script():
    js = ('import {themeInitScript as t} from "./lib/dawn-theme/v1/dawn-theme.js";'
          'import {THEME} from "./lib/dawn-theme/v1/switch.js";process.stdout.write(t(THEME))')
    return subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def lum(h):
    h = h.lstrip("#")
    h = "".join(c * 2 for c in h) if len(h) == 3 else h
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    v = [c / 12.92 if c <= .03928 else ((c + .055) / 1.055) ** 2.4 for c in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]


def ratio(a, b):
    a, b = sorted((lum(a), lum(b)), reverse=True)
    return (a + .05) / (b + .05)


def tokens(html, selector):
    m = re.search(selector + r"\s*\{([^}]*)\}", html)
    return dict(re.findall(r"(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\b", m.group(1))) if m else {}


def check(name, html, init):
    bad = []
    if not re.search(r'<html[^>]*data-theme="dark"', html): bad.append("does not open dark")
    m = re.search(r"<script data-theme-init>(.*?)</script>", html, re.S)
    if not m or m.group(1) != init: bad.append("head init script missing or not themeInitScript(THEME)")
    if "/lib/dawn-theme/v1/switch.js" not in html or "<button" not in html or "data-theme-switch" not in html: bad.append("no theme switch")
    if "prefers-color-scheme" in html: bad.append("prefers-color-scheme ignores the saved choice")
    light = tokens(html, ":root")
    dark = {**light, **tokens(html, r'\[data-theme="dark"\]')}
    if not light.get("--bg") or dark.get("--bg") == light.get("--bg"): return bad + ["needs a light and a dark --bg"]
    for theme, t in (("light", light), ("dark", dark)):
        for s in ("--bg", "--surface"):
            if s not in t: continue
            if theme == "light" and lum(t[s]) == 1: bad.append(f"light {s} is pure white")
            for k in TEXT + (() if name == "index.html" else STATUS):
                if name == "gateway.html" and k == "--amber": continue  # a dot there, never text
                if k in t and ratio(t[k], t[s]) < 4.5: bad.append(f"{theme} {k} on {s} is {ratio(t[k], t[s]):.2f}:1")
    for sel, body in re.findall(r"([^{}]+)\{([^{}]*)\}", html):
        if re.search(r"(?<!-)\b(?:color|background)[\w-]*:[^;]*var\(--teal\)", body) and not re.search(r"\.dot\s*$", sel): bad.append(f"teal painted by {sel.strip()[-60:]}")
    return bad


def selftest(init):
    page = (ROOT / "games.html").read_text(encoding="utf-8")
    breaks = {
        "opens light": page.replace('data-theme="dark"', 'data-theme="light"', 1),
        "init edited": page.replace("dawn-theme\"", "other\"", 1),
        "no switch": page.replace("data-theme-switch", "data-x"),
        "follows the OS": page.replace("<style>", "<style>@media (prefers-color-scheme: dark) { a { color: red; } }", 1),
        "white background": page.replace("--bg: #f7f8f5", "--bg: #ffffff", 1),
        "low contrast": page.replace("--theme-text: #B34700", "--theme-text: #E8590C", 1),
        "teal accent": page.replace("<style>", "<style>.genre { color: var(--teal); }", 1),
    }
    missed = [k for k, h in breaks.items() if h == page or not check("games.html", h, init)]
    if missed: sys.exit("selftest: not caught: " + ", ".join(missed))
    print(f"selftest OK: {len(breaks)} breaks caught")


def main():
    init = init_script()
    if "--selftest" in sys.argv: selftest(init)
    files = [f for f in sorted(ROOT.glob("*.html")) + sorted(ROOT.glob("blog/*.html"))]
    fails = [f"{f.relative_to(ROOT)}: {b}" for f in files for b in check(f.name, f.read_text(encoding="utf-8"), init)]
    if fails: sys.exit("\n".join(["FAIL theme gate"] + fails))
    print(f"OK theme gate: {len(files)} pages")


if __name__ == "__main__":
    main()
