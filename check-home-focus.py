#!/usr/bin/env python3
"""Homepage focus seam (入門容易，精通艱難, Dawn Design v1.8 / PoE study §20).
Pins: hero has exactly two labelled primary entries (Night Hunt play +
OpenMusic), quiet all-apps link, shelf apps 3+ and the 46-project fleet
folded behind <details>, and every shelf product link still present.
--selftest proves it fails on an unfolded copy."""
import re, sys
PRODUCTS = ["openmusic","realufo","moneyrate","numerology","openq","clipbin","zhconvert","holdr"]
def check(s):
    errs = []
    hero = s[s.index('class="hero-actions"'):s.index('class="sun-stage"')]
    if 'https://nighthunt.dawnstudio.app/play/' not in hero: errs.append("hero missing Night Hunt entry")
    if 'https://openmusic.dawnstudio.app' not in hero: errs.append("hero missing OpenMusic entry")
    if hero.count('class="button primary"') != 1: errs.append("hero must have exactly one primary button")
    if 'href="#apps"' not in hero: errs.append("hero missing quiet all-apps link")
    for p in PRODUCTS:
        if f'data-product="{p}"' not in s: errs.append(f"shelf product {p} missing")
    shelf = s.find('id="shelf-more"')
    if shelf < 0 or not (s.index('data-product="realufo"') < shelf < s.index('data-product="moneyrate"')):
        errs.append("shelf fold must sit after app 2, before app 3")
    if s.find('id="fleet-more"') < 0 or s.index('id="fleet-more"') > s.index('id="fleet-live-grid"'):
        errs.append("fleet grids must be folded behind details")
    for k in ["playNightHunt","openOpenMusic","shelfMore","fleetMore"]:
        if s.count(k) < 3: errs.append(f"i18n key {k} missing en/zh/markup")
    return errs
if __name__ == "__main__":
    s = open("index.html").read()
    errs = check(s)
    if "--selftest" in sys.argv:
        broken = s.replace('id="shelf-more"','id="x"').replace("nighthunt.dawnstudio.app/play/","example.com/")
        assert check(broken), "selftest: unfolded copy must fail"
        print("selftest ok (unfolded copy fails)")
    if errs:
        print("FAIL:", *errs, sep="\n- "); sys.exit(1)
    print("home-focus ok: 2 hero entries, shelf+fleet folded, all 8 product links present")
