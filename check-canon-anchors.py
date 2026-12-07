#!/usr/bin/env python3
"""Canon anchor seam check: every <h2> on canon.html carries a stable id, unique, slug-shaped.

Canon owns its anchor names. Other products (OpenVehicle refs, citations in the wild) link to
https://dawnstudio.app/canon#<id>, so an anchor may never silently vanish or change:
  - every <h2> has an id (a new section must be given one when it is added),
  - ids are unique and lowercase slug-shaped,
  - every id in PUBLISHED stays on the page (renaming a heading keeps its id; removing a
    section or retiring an id is a deliberate edit of PUBLISHED, in the same commit).

  python3 check-canon-anchors.py            check canon.html
  python3 check-canon-anchors.py --selftest prove the check fails on each broken shape
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLISHED = ("premise", "four-operations", "gate-ratchet", "adaptation-layer", "sentence-atom",
             "open-school", "open-skill", "return-flow", "one-attains-the-way", "why-only-stronger",
             "destination", "tonights-crystals")
H2 = re.compile(r"<h2(?P<attrs>[^>]*)>(?P<text>.*?)</h2>", re.S)
ID = re.compile(r"""\bid\s*=\s*["']([^"']*)["']""")
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def problems(html):
    out, seen = [], []
    heads = list(H2.finditer(html))
    if not heads:
        return ["canon.html has no <h2> sections"]
    for m in heads:
        text = re.sub(r"<[^>]+>", "", m.group("text")).strip()
        idm = ID.search(m.group("attrs"))
        if not idm:
            out.append('<h2> "%s" has no id anchor' % text)
            continue
        a = idm.group(1)
        if not SLUG.match(a):
            out.append('<h2> "%s" id "%s" is not a lowercase slug' % (text, a))
        if a in seen:
            out.append('id "%s" is used twice' % a)
        seen.append(a)
    for a in PUBLISHED:
        if a not in seen:
            out.append('published anchor #%s is gone from canon.html (links to it would break)' % a)
    return out


def selftest():
    good = "".join('<h2 id="%s">T%d</h2><p>x</p>' % (a, i) for i, a in enumerate(PUBLISHED))
    assert problems(good) == [], problems(good)
    cases = {
        "missing id": good + "<h2>New</h2>",
        "duplicate id": good + '<h2 id="premise">Again</h2>',
        "bad slug": good + '<h2 id="Bad Id">B</h2>',
        "published id gone": good.replace('id="gate-ratchet"', 'id="gate-and-ratchet"'),
        "no sections": "<p>empty</p>",
    }
    for name, html in cases.items():
        assert problems(html), "selftest: check passed on broken shape: " + name
    print("canon anchors selftest: %d broken shapes all fail" % len(cases))


def main():
    if "--selftest" in sys.argv:
        selftest()
        return
    with open(os.path.join(ROOT, "canon.html"), encoding="utf-8") as f:
        p = problems(f.read())
    if p:
        for x in p:
            print("FAIL canon anchors: " + x)
        sys.exit(1)
    print("canon anchors: %d sections, every <h2> anchored, all published ids present" % len(PUBLISHED))


if __name__ == "__main__":
    main()
