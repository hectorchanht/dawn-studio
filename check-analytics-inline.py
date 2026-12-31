#!/usr/bin/env python3
"""Every page that inlines the Dawn Analytics module carries the CURRENT
canonical copy (github.com/hectorchanht/dawn-analytics browser/dawn-analytics.js).

The module is inlined per page, so a page can silently keep an old copy (old
guardrails: IP stored, session_end never sent). This gate fails on any page
whose module block differs from the pinned canonical MD5, and on a page that has no
module or never starts it (its visits would be missing with nobody told).

Refresh after a module release:
  node <dawn-analytics>/scripts/check-inline.mjs --write $(git ls-files '*.html' 'lib/dawn-404/*/dawn-404.js')
then update PINNED_MD5 below to the md5 that command prints.
"""
import hashlib
import re
import subprocess
import sys

PINNED_MD5 = "c0c2b2e5f584631c3879eff2564a98f0"  # v1.3.0, dawn-analytics 131f875
START = "/* Dawn Game Analytics — shared fleet module"
START_CALL = re.compile(r"^  DA\.init\(\{[^\n]*\}\);\n  DA\.track\('pageview'", re.M)
END = re.compile(r"^\}\)\(\);?[ \t]*$", re.M)


def module_block(text):
    i = text.find(START)
    if i < 0:
        return None
    m = END.search(text, i)
    return text[i:m.end()] if m else ""


def main():
    files = subprocess.run(["git", "ls-files", "*.html", "lib/dawn-404/*/dawn-404.js"], capture_output=True, text=True, check=True).stdout.split()
    bad, missing, seen = [], [], 0
    for f in files:
        if f.startswith("chrome/"):  # header/footer fragments, not pages
            continue
        text = open(f, encoding="utf-8").read()
        block = module_block(text)
        if block is None:
            missing.append(f"{f}: no Dawn Analytics module - copy the block from apps.html")
            continue
        if f.endswith(".html") and not START_CALL.search(text):
            missing.append(f"{f}: carries the module but never calls DA.init + DA.track('pageview')")
        seen += 1
        md5 = hashlib.md5(block.encode("utf-8")).hexdigest()
        if md5 != PINNED_MD5:
            v = re.search(r"\$lib_version:\s*'([^']+)'", block or "")
            bad.append(f"{f}: md5 {md5} ($lib_version {v.group(1) if v else '?'})")
    if bad:
        print(f"FAIL analytics inline: {len(bad)} page(s) carry a stale/edited Dawn Analytics module "
              f"(want md5 {PINNED_MD5}):")
        print("\n".join("  " + b for b in bad))
    if missing:
        print(f"FAIL analytics inline: {len(missing)} page(s) send no pageview:")
        print("\n".join("  " + m for m in missing))
    if bad or missing or not seen:
        return 1
    print(f"ok analytics inline: {seen} pages carry the canonical module ({PINNED_MD5})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
