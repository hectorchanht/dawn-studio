#!/usr/bin/env python3
"""The Dawn product registry -> every shelf on dawnstudio.app.

products.json (repo root, also served at https://dawnstudio.app/products.json)
is the ONE canon of what Dawn has. Every product list on the site is generated
from it; no page carries a hand-edited product list any more.

    python3 shelf.py build            regenerate every page's data block from products.json
    python3 shelf.py check            offline gate (CI): schema + naming + pages match the registry
    python3 shelf.py probe            live gate: every claim on the shelf is proven against the product's own page
    python3 shelf.py set SLUG k=v ... change one entry, rebuild every page, run the offline gate (one motion)
    python3 shelf.py add k=v ...      add a product (slug derived from domain), rebuild, gate

Status vocabulary (Hector 2026-11-21: live / building / gelled):
  live      shipped and usable at its link
  trial     playable/usable preview (games)
  building  public home is up (goal + roadmap), first release not out yet
  gelled    canonised idea, no public home yet - in the registry, not on the shelf
`probe` fails a live entry whose page says Founding, and a building entry whose page says
a release is live. When such a page is right but the product is not usable by others yet,
give the entry statusWhy="<reason>".
Python 3 standard library only.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.abspath(__file__))
LOGO_ROOT = ROOT
REGISTRY = os.path.join(ROOT, "products.json")
STATUSES = ("live", "trial", "building", "gelled")
SHELVES = ("hub", "open", "studio", "game")
BEGIN = "/* @shelf:begin {name} - GENERATED from products.json by shelf.py; do not hand-edit */"
END = "/* @shelf:end {name} */"

# Names that are not one CamelCase word on purpose (game titles, the hub, a dual name).
NAME_EXCEPTIONS = {"Dawn Studio", "OpenAI / OpenLLM", "Night Hunt", "Night Watcher", "Sun Chaser",
                   "Fire and Hope", "Gods' Gambit", "Night Detective", "STARBREAKER", "Numerology",
                   "Dawn Buddha", "Global News Shorts", "Strange Docs", "Jade Brawl"}


def load():
    with open(REGISTRY, encoding="utf-8") as f:
        return json.load(f)["products"]


def save(products):
    doc = {
        "about": "The Dawn product registry - the one canon of what Dawn has. Every shelf on dawnstudio.app is generated from this file (shelf.py). Status is a claim; shelf.py probe proves it against each product's own page.",
        "statuses": {"live": "shipped and usable", "trial": "playable preview", "building": "public home up (goal + roadmap), first release not out yet", "gelled": "canonised idea, no public home yet"},
        "products": products,
    }
    with open(REGISTRY, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write("\n")


def slug_of(domain):
    return domain.split(".")[0]


# ---------------------------------------------------------------- page blocks
def js_obj(pairs):
    return "{ " + ", ".join(k + ":" + json.dumps(v, ensure_ascii=False) for k, v in pairs) + " }"


def on_site(p):
    return p["status"] != "gelled"


def logo_of(p):
    """The product's real mark, project-logos/<slug>.svg|png, or None. A card never shows a text glyph (Hector 2026-12-23)."""
    for ext in ("svg", "png"):
        rel = "project-logos/%s.%s" % (p["slug"], ext)
        if os.path.isfile(os.path.join(LOGO_ROOT, rel)):
            return rel
    return None


def fleet(products):
    rows = [p for p in products if on_site(p) and p["shelf"] != "game"]
    rows.sort(key=lambda p: 0 if p["status"] == "live" else 1)
    return [js_obj([("name", p["name"]), ("url", p["url"]), ("status", "live" if p["status"] == "live" else "landing")]) for p in rows]


def card_status(p):
    # building = public home up, roadmap public -> the "landing" label on /apps and /open
    return {"live": "live", "trial": "trial", "building": "dev" if p["shelf"] == "game" else "landing"}[p["status"]]


def apps(products, shelves):
    # no real logo yet -> no card (it stays in the index fleet strip); check prints who is waiting
    rows = [p for p in products if on_site(p) and p["shelf"] in shelves and logo_of(p)]
    rows.sort(key=lambda p: {"live": 0, "trial": 1, "building": 2}[p["status"]])
    extra = lambda p: [(k, p[k]) for k in ("logoBg", "shot") if p.get(k)]
    return [js_obj([("logo", logo_of(p))] + extra(p) + [("en", p["name"]), ("domain", p["domain"]), ("descZh", p["descZh"]),
                    ("descEn", p["descEn"]), ("status", card_status(p)), ("url", p["url"]), ("keys", p["keys"]),
                    ("family", "open" if p["shelf"] == "open" else "studio")]) for p in rows]


def games(products):
    return [js_obj([("logo", logo_of(p)), ("zh", p["zh"]), ("en", p["name"]), ("domain", p["domain"]), ("anchor", p["anchor"]),
                    ("genreZh", p["genreZh"]), ("genreEn", p["genreEn"]), ("descZh", p["descZh"]), ("descEn", p["descEn"]),
                    ("status", card_status(p)), ("url", p["url"]), ("keys", p["keys"])])
            for p in products if on_site(p) and p["shelf"] == "game"]


def lines(products):
    return [js_obj([("verb", p["verb"]), ("zh", p["zh"]), ("en", p["name"]), ("anchor", p["anchor"]), ("domain", p["domain"]),
                    ("status", card_status(p)), ("url", p["url"]), ("roleZh", p["roleZh"]), ("roleEn", p["roleEn"])])
            for p in products if on_site(p) and p["shelf"] == "game"]


def app_games(products):
    """Games that live inside a Dawn app (e.g. Song Beat in OpenMusic). The host product
    owns them in products.json ("games": [...]), so they are never a second registry row
    and never a JadeFall line (check-jadefall-series.py reads shelf == "game" only)."""
    return [js_obj([("logo", logo_of(p)), ("zh", g["zh"]), ("en", g["name"]), ("host", p["name"]), ("hostPage", "/open" if p["shelf"] == "open" else "/apps"),
                    ("genreZh", g["genreZh"]), ("genreEn", g["genreEn"]), ("descZh", g["descZh"]), ("descEn", g["descEn"]),
                    ("howZh", g["howZh"]), ("howEn", g["howEn"]), ("status", card_status(p)), ("url", g["url"]), ("keys", g["keys"])])
            for p in products if on_site(p) for g in p.get("games", [])]


# page -> [(block name, JS variable, generator), ...]
TARGETS = {
    "index.html": [("fleet", "FLEET", fleet)],
    "apps.html": [("apps", "ITEMS", lambda ps: apps(ps, ("open", "studio")))],
    "open.html": [("open", "ITEMS", lambda ps: apps(ps, ("open",)))],
    "games.html": [("games", "ITEMS", games), ("appgames", "APP_GAMES", app_games)],
    "jadefall.html": [("jadefall", "LINES", lines)],
}


LLMS_BEGIN = "<!-- @shelf:begin llms - GENERATED from products.json by shelf.py; do not hand-edit -->"
LLMS_END = "<!-- @shelf:end llms -->"


def llms_text(products):
    """(current, wanted) text of llms.txt: its Apps list names every live app of the registry."""
    with open(os.path.join(ROOT, "llms.txt"), encoding="utf-8") as f:
        src = f.read()
    pat = re.compile(re.escape(LLMS_BEGIN) + r".*?" + re.escape(LLMS_END), re.S)
    if len(pat.findall(src)) != 1:
        raise SystemExit("FAIL llms.txt: expected exactly one @shelf llms block")
    rows = ["- [%s](%s): %s" % (p["name"], p["url"], p["descEn"])
            for p in products if p["status"] == "live" and p["shelf"] in ("open", "studio")]
    return src, pat.sub(lambda m: "\n".join([LLMS_BEGIN] + rows + [LLMS_END]), src)


def generated(products):
    """Every file with a generated product list: (name, current text, wanted text)."""
    return [(page,) + page_text(page, products) for page in TARGETS] + [("llms.txt",) + llms_text(products)]


def render_block(name, var, rows, indent):
    inner = indent + "  "
    return (BEGIN.format(name=name) + "\n" + indent + "var " + var + " = [\n" +
            ",\n".join(inner + r for r in rows) + "\n" + indent + "];\n" + indent + END.format(name=name))


BLOCK_RE = r"(?P<indent>[ \t]*)/\* @shelf:begin {name} .*?\*/.*?/\* @shelf:end {name} \*/"
LEGACY_RE = r"(?P<indent>[ \t]*)var {var} = \[\n.*?\n[ \t]*\];"


def page_text(page, products):
    path = os.path.join(ROOT, page)
    with open(path, encoding="utf-8") as f:
        src = f.read()
    out = src
    for name, var, gen in TARGETS[page]:
        pat = re.compile(BLOCK_RE.format(name=name), re.S)
        m = pat.search(out) or re.compile(LEGACY_RE.format(var=var), re.S).search(out)
        if not m:
            raise SystemExit("FAIL %s: no @shelf block or var %s found" % (page, var))
        block = m.group("indent") + render_block(name, var, gen(products), m.group("indent"))
        out = out[:m.start()] + block + out[m.end():]
    return src, out


def build(products):
    changed = []
    for page, old, new in generated(products):
        if old != new:
            with open(os.path.join(ROOT, page), "w", encoding="utf-8") as f:
                f.write(new)
            changed.append(page)
    return changed


# ---------------------------------------------------------------- offline gate
def validate(products):
    errs = []
    seen = set()
    need_all = ("slug", "name", "domain", "url", "shelf", "status")
    need_card = ("glyph", "descEn", "descZh", "keys")
    need_game = ("zh", "anchor", "genreEn", "genreZh", "verb", "roleEn", "roleZh")
    for i, p in enumerate(products):
        tag = p.get("slug") or "#%d" % i
        for k in need_all:
            if not p.get(k):
                errs.append("%s: missing %s" % (tag, k))
        if errs and errs[-1].startswith(tag + ": missing"):
            continue
        if p["slug"] in seen:
            errs.append("%s: duplicate slug" % tag)
        seen.add(p["slug"])
        if p["slug"] != slug_of(p["domain"]):
            errs.append("%s: slug must be the domain's first label (%s)" % (tag, slug_of(p["domain"])))
        if p["status"] not in STATUSES:
            errs.append("%s: status %r not in %s" % (tag, p["status"], STATUSES))
        if "statusWhy" in p and (p["status"] != "building" or not p["statusWhy"]):
            errs.append("%s: statusWhy says why an entry is still building; drop it on any other status" % tag)
        if p["shelf"] not in SHELVES:
            errs.append("%s: shelf %r not in %s" % (tag, p["shelf"], SHELVES))
        if p["domain"] != p["domain"].lower():
            errs.append("%s: domain must be lowercase (naming rule)" % tag)
        host = re.sub(r"^https://", "", p["url"]).split("/")[0]
        if not p["url"].startswith("https://") or host != p["domain"]:
            errs.append("%s: url %s must be https on its own domain %s" % (tag, p["url"], p["domain"]))
        if p["name"] not in NAME_EXCEPTIONS and not re.fullmatch(r"(?:[A-Z][a-z0-9]*|[A-Z]{2,}[a-z0-9]*)+", p["name"]):
            errs.append("%s: name %r is not CamelCase (naming rule)" % (tag, p["name"]))
        if p["status"] != "gelled" and p["shelf"] != "hub":
            for k in need_card:
                if not p.get(k):
                    errs.append("%s: missing %s (every shelf language must be filled)" % (tag, k))
        if p["status"] != "gelled" and (p["shelf"] == "game" or p.get("games")) and not logo_of(p):
            errs.append("%s: no project-logos/%s.png|svg - a games card needs the real mark" % (tag, p["slug"]))
        if p["shelf"] == "game":
            for k in need_game:
                if not p.get(k):
                    errs.append("%s: missing %s" % (tag, k))
        # Optional "games": game modes that live inside this product (one owner: the host).
        need_app_game = ("slug", "name", "zh", "glyph", "genreEn", "genreZh", "descEn", "descZh", "howEn", "howZh", "url", "keys")
        for g in p.get("games", []) or []:
            gtag = "%s/games/%s" % (tag, g.get("slug") or "?")
            for k in need_app_game:
                if not g.get(k):
                    errs.append("%s: missing %s" % (gtag, k))
            if g.get("url") and slug_of(re.sub(r"^https?://", "", g["url"])) != slug_of(p["domain"]):
                errs.append("%s: url %r must open inside its host %s" % (gtag, g["url"], p["domain"]))
            if p["shelf"] == "game":
                errs.append("%s: a JadeFall line cannot host games; give the game its own row" % gtag)
        # Optional "source": the repo@commit that serves this domain, when it is not
        # the obvious one (e.g. jadefall = a frozen deploy of a repo that moved on).
        if "source" in p and not re.match(r"[\w.-]+/[\w.-]+@[0-9a-f]{7,40}\b", p["source"] or ""):
            errs.append("%s: source %r must start owner/repo@<commit sha>" % (tag, p.get("source")))
        if p.get("descZh") and not re.search(r"[一-鿿]", p["descZh"]):
            errs.append("%s: descZh has no Chinese text" % tag)
    return errs


def featured_errors(products):
    """The curated hero shelf on index.html must only feature live registry products."""
    by_slug = {p["slug"]: p for p in products}
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        src = f.read()
    errs = []
    for slug in re.findall(r'<article class="project" data-product="([a-z0-9-]+)"', src):
        p = by_slug.get(slug)
        if not p:
            errs.append("index.html features %r but it is not in products.json" % slug)
        elif p["status"] != "live":
            errs.append("index.html features %r but its registry status is %s" % (slug, p["status"]))
    return errs


def check(products):
    errs = validate(products)
    if not errs:
        for page, old, new in generated(products):
            if old != new:
                errs.append("%s: product list drifted from products.json - run: python3 shelf.py build" % page)
        errs += featured_errors(products)
    if errs:
        print("FAIL shelf registry:")
        for e in errs:
            print("  - " + e)
        return 1
    live = sum(1 for p in products if p["status"] == "live")
    print("OK shelf registry: %d products (%d live), every page generated from products.json" % (len(products), live))
    bare = [p["slug"] for p in products if on_site(p) and p["shelf"] in ("open", "studio") and not logo_of(p)]
    if bare:
        print("NOTE %d products have no card until project-logos/<slug>.png exists: %s" % (len(bare), ", ".join(bare)))
    return 0


# ---------------------------------------------------------------- live gate
# A product's own page declares it is not released yet. Two house templates:
# the founding page ("STATUS - Founding ... / 狀態 - 創建中") and the live-init
# page ("Live-initialized 2026-11-25 ... full product build continues").
FOUNDING = re.compile(r"(STATUS|Status)\s*[—:·-]+\s*[^.]{0,60}?\b(Founding|Founded)\b"
                      r"|\bFounding\s*[—:·-]+\s*initiali[sz]ed"
                      r"|\bin founding\b"
                      r"|first release in (preparation|build)"
                      r"|狀態\s*[—:：·-]+\s*創建中"
                      r"|Live-initialized \d{4}-\d{2}-\d{2}"
                      r"|\bv0 live-init\b(?![^.()]{0,60}\(done\))")
# A product's own page states that a release is out: a STATUS line that says so, or the
# house banners ("v1 live", "Three halls live"). "shipped" alone is not enough: an
# internal engine ships too.
RELEASED = re.compile(r"\bstatus\b(?:(?!\b(?:not|will)\b)(?:\.(?=\d)|[^.;])){0,90}?"
                      r"\b(?:(?<!read )live\b(?!-)|first release\s*—|open to everyone\b|are open\b)"
                      r"|\bv\d+(?:\.\d+)* (?:is )?live\b(?!-)"
                      r"|\bhalls? live\b(?!-)", re.I)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (dawn-shelf-probe)"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, r.read(800000).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except Exception as e:  # DNS, TLS, timeout
        return 0, str(e)


def text_of(html):
    html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))


def probe_one(p):
    code, body = fetch(p["url"])
    if code != 200:
        return p, "FAIL", "HTTP %s at %s" % (code or "unreachable", p["url"])
    if len(body) < 1500 or "<html" not in body.lower():
        return p, "FAIL", "not a real page (%d bytes)" % len(body)
    text = text_of(body)
    founding = bool(FOUNDING.search(text))
    if p["status"] == "live" and founding:
        return p, "FAIL", "claims live but its own page declares Founding (status: building)"
    if p["status"] == "building" and p.get("statusWhy"):
        return p, "NOTE", "held at building: " + p["statusWhy"]
    released = None if founding else RELEASED.search(text)
    if p["status"] == "building" and released:
        return p, "FAIL", "claims building but its own page says %r - set status=live, or statusWhy=<why it is not usable yet>" % released.group(0)
    if p["status"] == "building" and not founding:
        return p, "NOTE", "claims building; its page no longer declares Founding - promote to live if it shipped"
    return p, "OK", "200" + (" founding page" if founding else "")


def probe(products, as_json=False):
    rows = [p for p in products if on_site(p)]
    with ThreadPoolExecutor(12) as ex:
        results = list(ex.map(probe_one, rows))
    fails = [r for r in results if r[1] == "FAIL"]
    if as_json:
        print(json.dumps([{"slug": p["slug"], "status": p["status"], "verdict": v, "detail": d} for p, v, d in results], ensure_ascii=False, indent=1))
    else:
        for p, v, d in results:
            if v != "OK":
                print("%-4s %-18s %-8s %s" % (v, p["slug"], p["status"], d))
        print("%s shelf probe: %d claims checked, %d broken, %d notes" % ("FAIL" if fails else "OK", len(results), len(fails), sum(1 for r in results if r[1] == "NOTE")))
    return 1 if fails else 0


# ---------------------------------------------------------------- one motion
def parse_kv(args):
    out = {}
    for a in args:
        if "=" not in a:
            raise SystemExit("expected key=value, got %r" % a)
        k, v = a.split("=", 1)
        out[k] = v
    return out


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    cmd = argv[0]
    products = load()
    if cmd == "build":
        errs = validate(products)
        if errs:
            print("FAIL shelf registry:\n  - " + "\n  - ".join(errs))
            return 1
        changed = build(products)
        print("built: " + (", ".join(changed) if changed else "no changes"))
        return check(products)
    if cmd == "check":
        return check(products)
    if cmd == "probe":
        return probe(products, "--json" in argv)
    if cmd in ("set", "add"):
        if cmd == "set":
            slug, kv = argv[1], parse_kv(argv[2:])
            hits = [p for p in products if p["slug"] == slug]
            if not hits:
                raise SystemExit("no product %r in products.json" % slug)
            hits[0].update(kv)
            if kv.get("status", "building") != "building":
                hits[0].pop("statusWhy", None)
        else:
            kv = parse_kv(argv[1:])
            kv.setdefault("slug", slug_of(kv.get("domain", "")))
            kv.setdefault("url", "https://%s/" % kv.get("domain", ""))
            products.append(kv)
        errs = validate(products)
        if errs:
            print("FAIL shelf registry (nothing written):\n  - " + "\n  - ".join(errs))
            return 1
        save(products)
        build(products)
        return check(products)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
