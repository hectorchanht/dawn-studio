#!/usr/bin/env python3
"""TOAST ACCENT gate (Hector 2026-11-23 03:05, Dawn-wide: "Toast border be accent color").
Fail if any page's .toast rule stops drawing a visible border in Dawn Studio's accent (--orange),
so a toast always reads as system feedback, not content. Covers every root *.html, so a new page
that adds a toast is held to the same rule. Run before deploy (wired into dawn-gate)."""
import glob, re, sys
bad, seen = [], 0
for f in sorted(glob.glob("*.html")):
    for m in re.finditer(r"(?<![\w-])\.toast\{([^}]*)\}", open(f, encoding="utf-8").read()):
        seen += 1
        if not re.search(r"border:\s*[1-9][\d.]*px\s+solid\s+var\(--orange\)", m.group(1)):
            bad.append(f)
if bad: print("FAIL toast border is not the accent (--orange) in:", sorted(set(bad))); sys.exit(1)
if not seen: print("FAIL no .toast rule found — gateway.html's toast moved? update this gate"); sys.exit(1)
print(f"OK toast accent: {seen} .toast rule(s) draw a solid --orange border")
