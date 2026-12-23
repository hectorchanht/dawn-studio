#!/usr/bin/env python3
"""Gate: product/game shelf cards must show the real logo image, never a text character.

Born 2026-12-23: /games shelf showed single char 獵 as Night Hunt logo because
ITEMS data carried glyph:"獵" and cardHTML rendered it as text; the real
玉火銅環 mark existed but was never wired. Hector ruling: real project logos
before card titles (/project-logos/), no text in the mark (dawn-logo skill).
"""
import os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PAGES = ["games.html", "apps.html", "open.html"]
fails = []

for page in PAGES:
    s = open(os.path.join(ROOT, page), encoding="utf-8").read()
    if 'glyph:"' in s or "it.glyph" in s:
        fails.append(f"{page}: text-glyph card icon present (glyph field/render)")
    logos = re.findall(r'logo:"([^"]+)"', s)
    if not logos:
        fails.append(f"{page}: no logo fields found")
    for logo in logos:
        path = os.path.join(ROOT, logo)
        if not os.path.isfile(path) or os.path.getsize(path) == 0:
            fails.append(f"{page}: logo file missing/empty: {logo}")
            continue
        head = open(path, "rb").read(8)
        if not (head.startswith(b"\x89PNG") or head.startswith(b"\xff\xd8") or b"<svg" in open(path,'rb').read(200)):
            fails.append(f"{page}: logo is not a PNG/JPEG/SVG image: {logo}")
    if "<img src='\" + esc(it.logo)" not in s:
        fails.append(f"{page}: cardHTML does not render <img> from it.logo")

if fails:
    print("FAIL card-logos gate:")
    for f in fails:
        print(" -", f)
    sys.exit(1)
print("PASS card-logos gate: all shelf cards use real logo images")
