#!/usr/bin/env python3
"""Examples preview seam (design lint T17, conv-463): every card on examples.html is a preview,
so its long text (the step list) sits behind a closed <details class="how"> with a summary,
and the always-visible body stays short. Fails if a card shows its steps unfolded, if a
<details> ships pre-opened, or if a card loses its job / result / open link.
Run: python3 check-examples-preview.py   (--selftest proves it fails on the old page shape)"""
import re, sys

VISIBLE_WORD_CAP = 70  # ~12 lines at 360px for meta + job + result + link (old cards were 90-110 words with steps)


def words(html):
    return len(re.sub(r"<[^>]+>", " ", html).split())


def check(html):
    errs = []
    cards = re.findall(r'<article class="card">(.*?)</article>', html, re.S)
    if len(cards) < 2:
        errs.append(f"expected the examples card grid, found {len(cards)} card(s)")
    for i, c in enumerate(cards, 1):
        title = (re.search(r"<h2>(.*?)</h2>", c, re.S) or [None, f"card {i}"])[1]
        det = re.search(r'<details class="how"(\s+open)?>\s*<summary>[^<]+</summary>(.*?)</details>', c, re.S)
        if not det:
            errs.append(f'"{title}": steps are not behind <details class="how"><summary> — the preview shows full text')
            continue
        if det.group(1):
            errs.append(f'"{title}": <details> ships open — the preview shows full text')
        if '<ol class="steps">' not in det.group(2):
            errs.append(f'"{title}": the step list is missing from its <details>')
        visible = c.replace(det.group(0), "")
        if '<ol class="steps">' in visible:
            errs.append(f'"{title}": a step list sits outside <details>')
        n = words(re.sub(r"<h2>.*?</h2>", "", visible, flags=re.S))
        if n > VISIBLE_WORD_CAP:
            errs.append(f'"{title}": {n} visible body words (cap {VISIBLE_WORD_CAP}) — clamp it')
        for need, what in (('class="job"', "job line"), ('class="result"', "result"), ('class="open-link"', "open link")):
            if need not in visible:
                errs.append(f'"{title}": lost its {what}')
    return errs, len(cards)


def selftest():
    old = ('<article class="card"><p class="meta">M</p><h2>T</h2><p class="job">J</p><ol class="steps"><li>a</li></ol>'
           '<div class="result"><p>R</p><a class="open-link" href="#">go</a></div></article>') * 2
    good = old.replace('<ol class="steps"><li>a</li></ol>',
                       '<details class="how"><summary>How it works · 3 steps</summary><ol class="steps"><li>a</li></ol></details>')
    opened = good.replace('<details class="how">', '<details class="how" open>')
    assert check(old)[0], "old unfolded shape must fail"
    assert check(opened)[0], "pre-opened details must fail"
    assert not check(good)[0], check(good)[0]
    print("OK selftest: unfolded + pre-opened fail, folded passes")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    errs, n = check(open("examples.html", encoding="utf-8").read())
    if errs:
        print("FAIL examples preview:\n  " + "\n  ".join(errs))
        sys.exit(1)
    print(f"OK examples preview: {n} cards, steps folded behind <details>, visible body ≤{VISIBLE_WORD_CAP} words")
