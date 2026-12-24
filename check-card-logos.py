#!/usr/bin/env python3
"""Gate: product/game shelf cards must show the real logo image, never a text character.

Born 2026-12-23: /games shelf showed single char 獵 as Night Hunt logo because
ITEMS data carried glyph:"獵" and cardHTML rendered it as text; the real
玉火銅環 mark existed but was never wired. Hector ruling: real project logos
before card titles (/project-logos/), no text in the mark (dawn-logo skill).
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PAGES = ["games.html", "apps.html", "open.html", "index.html"]
fails = []

for page in PAGES:
    s = open(os.path.join(ROOT, page), encoding="utf-8").read()
    if 'glyph:"' in s or "it.glyph" in s:
        fails.append(f"{page}: text-glyph card icon present (glyph field/render)")
    logos = re.findall(r'logo:\s*"([^"]+)"', s)
    for logo in logos:
        if os.path.basename(logo) == "logo.png":
            fails.append(f"{page}: studio logo.png used as a product logo: {logo}")
    seen_hash = {}
    for logo in logos:
        p = os.path.join(ROOT, logo.lstrip("/"))
        if os.path.isfile(p):
            h = hashlib.md5(open(p, "rb").read()).hexdigest()
            if h in seen_hash and seen_hash[h] != logo:
                fails.append(f"{page}: duplicate logo image for distinct products: {seen_hash[h]} == {logo}")
            seen_hash[h] = logo
    if not logos:
        fails.append(f"{page}: no logo fields found")
    for logo in logos:
        path = os.path.join(ROOT, logo.lstrip("/"))
        if not os.path.isfile(path) or os.path.getsize(path) == 0:
            fails.append(f"{page}: logo file missing/empty: {logo}")
            continue
        head = open(path, "rb").read(8)
        if not (head.startswith(b"\x89PNG") or head.startswith(b"\xff\xd8") or b"<svg" in open(path,'rb').read(200)):
            fails.append(f"{page}: logo is not a PNG/JPEG/SVG image: {logo}")
    if page != "index.html" and "<img src='\" + esc(it.logo)" not in s:
        fails.append(f"{page}: cardHTML does not render <img> from it.logo")

if fails:
    print("FAIL card-logos gate:")
    for f in fails:
        print(" -", f)
    sys.exit(1)
print("PASS card-logos gate: all shelf cards use real logo images")
