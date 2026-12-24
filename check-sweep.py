#!/usr/bin/env python3
"""Gate: dawnstudio.app standard sweep pins (2026-12-23).

Born from the all-surfaces sweep: pricing table overflowed 320px (484px),
nav/footer tap targets were 25px, sticky toolbars used glass blur (Dawn
Design: NO GLASS), 15 pages lacked prefers-reduced-motion, footer hid
/pricing, canon/privacy lacked canonical. Fail if any class returns.
"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
pages = sorted(p for p in glob.glob(ROOT + "/**/*.html", recursive=True)
               if "/chrome/" not in p)
fails = []
for p in pages:
    rel = os.path.relpath(p, ROOT)
    s = open(p, encoding="utf-8").read()
    if "backdrop-filter" in s:
        fails.append(f"{rel}: glass backdrop-filter (Dawn Design NO GLASS)")
    if "prefers-reduced-motion" not in s:
        fails.append(f"{rel}: no prefers-reduced-motion block")
    if ".topnav a {" in s and "padding-block: 10px" not in s:
        fails.append(f"{rel}: topnav tap target padding missing (<44px)")
    if rel not in ("404.html", "gateway.html") and 'href="/pricing">Pricing</a>' not in s:
        fails.append(f"{rel}: footer missing Pricing link")
    if rel not in ("404.html",) and 'rel="canonical"' not in s:
        fails.append(f"{rel}: no canonical link")
    for t in ("og:title", "og:description", "og:image", "og:url", "twitter:card"):
        if t not in s:
            fails.append(f"{rel}: missing {t}")
    if re.search(r'href="#"', s):
        fails.append(f"{rel}: dead href=#")

pricing = open(os.path.join(ROOT, "pricing.html"), encoding="utf-8").read()
if pricing.count('class="table-scroll"') < 2:
    fails.append("pricing.html: tables must sit in .table-scroll (320px overflow)")

index = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
if 'logo: "/logo.png"' in index:
    fails.append("index.html: product detail uses Dawn parent mark instead of real logo")

if fails:
    print("FAIL sweep gate:")
    for f in fails:
        print(" -", f)
    sys.exit(1)
print(f"PASS sweep gate: {len(pages)} pages, no glass/reduced-motion/tap/canonical/OG regressions")
