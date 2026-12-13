#!/usr/bin/env python3
"""JadeFall series-name probe (Hector 2026-11-30 系列總名定案).

JadeFall is the series name of every Dawn game. Each game's landing must carry
the series name first, game name after:  "JadeFall 系列 — 守夜 Night Watcher"
(the flagship reads "JadeFall 系列旗艦 — 連珠 Orbfall").

Seams checked per game, against the LIVE page (names come from products.json,
the one owner of each game's zh/en name):
  <title>, og:title, twitter:title in index.html, and "name" in manifest.webmanifest.

  python3 check-jadefall-series.py                 # live custom domains
  python3 check-jadefall-series.py --host 'https://jadefall-series-name.{slug}.pages.dev'
  python3 check-jadefall-series.py --selftest      # offline: proves the check fails when the label breaks
Exit 1 on any miss.
"""
import json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
FLAGSHIP = "orbfall"


def label(p):
    head = "JadeFall 系列旗艦" if p["slug"] == FLAGSHIP else "JadeFall 系列"
    return "%s — %s %s" % (head, p["zh"], p["name"])


def games():
    data = json.load(open(os.path.join(ROOT, "products.json"), encoding="utf-8"))
    ps = data if isinstance(data, list) else data.get("products", data)
    return [p for p in ps if p.get("shelf") == "game" and p.get("status") != "gelled"]


def unescape(s):
    return s.replace("&#39;", "'").replace("&apos;", "'").replace("&amp;", "&").replace("&quot;", '"')


def problems(want, html, manifest_text):
    errs = []
    found = {
        "title": re.search(r"<title>([^<]*)</title>", html),
        "og:title": re.search(r'<meta\s+property="og:title"\s+content="([^"]*)"', html),
        "twitter:title": re.search(r'<meta\s+name="twitter:title"\s+content="([^"]*)"', html),
    }
    for k, m in found.items():
        got = unescape(m.group(1)) if m else None
        if got != want:
            errs.append("%s is %r, want %r" % (k, got, want))
    try:
        name = json.loads(manifest_text).get("name")
    except ValueError:
        name = "<manifest not JSON>"
    if name != want:
        errs.append("manifest name is %r, want %r" % (name, want))
    return errs


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "dawn-series-probe/1"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8", "replace")


def selftest():
    p = {"slug": "nightwatcher", "zh": "守夜", "name": "Night Watcher"}
    want = label(p)
    good = ('<title>%s</title><meta property="og:title" content="%s" />'
            '<meta name="twitter:title" content="%s" />') % (want, want, want)
    man = json.dumps({"name": want})
    assert problems(want, good, man) == [], problems(want, good, man)
    assert problems(want, good.replace("JadeFall 系列 — ", "", 1), man), "old title must fail"
    assert problems(want, good, json.dumps({"name": "玉降・守夜 Night Watcher"})), "old manifest must fail"
    assert label({"slug": "orbfall", "zh": "連珠", "name": "Orbfall"}).startswith("JadeFall 系列旗艦 — ")
    gg = label({"slug": "godsgambit", "zh": "天弈", "name": "Gods' Gambit"})
    assert problems(gg, good.replace(want, gg.replace("'", "&#39;")), json.dumps({"name": gg})) == []
    # Night Hunt wave-export regression (WAVE-120 433376c, 2026-12-06): the VM's
    # old dist mirror put back the pre-series head + manifest. Exact live bytes.
    nh = label({"slug": "nighthunt", "zh": "夜獵", "name": "Night Hunt"})
    assert nh == "JadeFall 系列 — 夜獵 Night Hunt", nh
    nh_good = good.replace(want, nh)
    assert problems(nh, nh_good, json.dumps({"name": nh})) == []
    old_nh = ('<title>玉降・夜獵 Night Hunt — JadeFall Arena | Dawn Studio</title>'
              '<meta property="og:title" content="玉降・夜獵 Night Hunt — JadeFall Arena">'
              '<meta name="twitter:title" content="玉降・夜獵 Night Hunt — JadeFall Arena">')
    errs = problems(nh, old_nh, json.dumps({"name": "玉降・夜獵 Night Hunt"}))
    assert len(errs) == 4, errs  # title, og, twitter and manifest each named
    assert problems(nh, nh_good, json.dumps({"name": "玉降・夜獵 Night Hunt"})), "wave manifest alone must fail"
    print("OK selftest: series check passes good labels, fails old ones")


def main(argv):
    if "--selftest" in argv:
        selftest()
        return 0
    host = argv[argv.index("--host") + 1] if "--host" in argv else "https://{domain}"
    over = dict(a.split("=", 1) for i, a in enumerate(argv) if i and argv[i - 1] == "--url")
    bad = 0
    for p in games():
        base = over.get(p["slug"]) or host.format(slug=p["slug"], domain=p["domain"])
        base = base.rstrip("/")
        want = label(p)
        try:
            errs = problems(want, fetch(base + "/"), fetch(base + "/manifest.webmanifest"))
        except Exception as e:  # dead page is a failure, never a skip
            errs = ["fetch failed: %s" % e]
        print(("FAIL " if errs else "ok   ") + p["slug"] + " " + base + ("" if not errs else "\n     " + "\n     ".join(errs)))
        bad += bool(errs)
    print("series probe: %d/%d games carry the JadeFall series label" % (len(games()) - bad, len(games())))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
