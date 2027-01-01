#!/usr/bin/env python3
"""OpenBlog v0 - the first cut of @dawn-studio/blog, dogfooded on dawnstudio.app/blog.

The manual trilingual blog ritual, productised as one pipeline:

    edit     python3 openblog.py new <slug> [--date YYYY-MM-DD] [--from <published-slug>] [--lang en]
             -> blog/drafts/<slug>.html (shared post chrome, 4-language skeleton; with --lang, one
                language only: no translation has to exist before a post can be published)
                + blog/drafts/<slug>.json (index title/summary per language)
    review   python3 openblog.py review <slug>
             -> runs the post gate; on pass records status=review + the reviewed file's MD5
    publish  python3 openblog.py publish <slug> --approved-by <name>
             -> only a reviewed, unchanged draft; moves it to blog/<slug>.html, adds it to
                blog/posts.json, regenerates the index + sitemap + llms.txt blocks
    build    python3 openblog.py build        regenerate the generated blocks from posts.json
    check    python3 openblog.py check        offline gate (CI): blocks fresh + every post passes
    verify   python3 openblog.py verify       live gate: every published post, card image,
                                              index link and sitemap entry is really served

One owner per fact: blog/posts.json owns the index entries and the sitemap's post entries
(blog.html / sitemap.xml / llms.txt carry them only between @openblog markers); each post file owns its
own body and card. Drafts never enter the deployed tree: blog/drafts/ is git-ignored, and
Cloudflare Pages deploys from git, so an unreviewed post cannot go live.
Languages: en / yue (粵語 Traditional) / cmn (普通話 Traditional) / cmns (普通話 Simplified,
generated with @dawn-studio/zh-convert then proofread - stored text, see blog/lang.js).
Standard library only.
"""
import argparse, datetime, glob, hashlib, json, os, re, shutil, struct, sys, urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE = "https://dawnstudio.app"
LANGS = ("en", "yue", "cmn", "cmns")
HTML_LANG = {"en": "en", "yue": "zh-Hant", "cmn": "zh-Hant", "cmns": "zh-Hans"}  # same map as blog/lang.js
STATUSES = ("draft", "review", "published")
INDEX_BEGIN = "<!-- @openblog:begin index - GENERATED from blog/posts.json by openblog.py; do not hand-edit -->"
INDEX_END = "<!-- @openblog:end index -->"
MAP_BEGIN = "<!-- @openblog:begin sitemap - GENERATED from blog/posts.json by openblog.py; do not hand-edit -->"
MAP_END = "<!-- @openblog:end sitemap -->"
LLMS_BEGIN = "<!-- @openblog:begin llms - GENERATED from blog/posts.json by openblog.py; do not hand-edit -->"
LLMS_END = "<!-- @openblog:end llms -->"
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
TODO = "TODO"


class Fail(Exception):
    pass


def p(root, *parts):
    return os.path.join(root, *parts)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def md5(path):
    with open(path, "rb") as f:
        return hashlib.md5(f.read()).hexdigest()


def load_registry(root):
    return json.loads(read(p(root, "blog", "posts.json")))


def save_json(path, data):
    write(path, json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def body_langs(entry):
    """The languages the post's body is written in. The index card is always four-stop."""
    return list((entry or {}).get("languages", LANGS))


# ---------------------------------------------------------------- generated blocks
def date_labels(d):
    y, m, day = (int(x) for x in d.split("-"))
    zh = "%d 年 %d 月 %d 日" % (y, m, day)
    return {"en": "%s %d, %d" % (MONTHS[m - 1], day, y), "yue": zh, "cmn": zh, "cmns": zh}


def ordered(posts):
    live = [x for x in posts if x["status"] == "published"]
    return sorted(live, key=lambda x: x["date"], reverse=True)  # stable: registry order breaks ties


def index_entry(post):
    s, dl, t, sm = post["slug"], date_labels(post["date"]), post["title"], post["summary"]
    zh_orig = post.get("origLang", "en") != "en"
    hl = ' hreflang="zh-Hant"' if zh_orig else ""
    href = 'href="/blog/%s"' % s
    time = "".join('<span class="i18n-%s"%s>%s</span>' % (l, "" if l == "en" else " hidden", dl[l]) for l in LANGS)
    read_en = "Read (繁中) →" if zh_orig else "Read →"
    en_only = body_langs(post) == ["en"]  # say so on the card before a Chinese reader opens it
    read_zh = ("睇文（英文）→", "閱讀（英文）→", "阅读（英文）→") if en_only else ("睇文 →", "閱讀 →", "阅读 →")
    return "\n".join([
        '    <article class="entry">',
        '      <time datetime="%s">%s</time>' % (post["date"], time),
        '      <h2 class="i18n-en"><a %s%s>%s</a></h2>' % (href, hl, t["en"]),
        '      ' + "".join('<h2 class="i18n-%s" hidden><a %s>%s</a></h2>' % (l, href, t[l]) for l in LANGS[1:]),
        '      <p class="i18n-en">%s</p>' % sm["en"],
        '      ' + "".join('<p class="i18n-%s" hidden>%s</p>' % (l, sm[l]) for l in LANGS[1:]),
        '      <a class="open-link i18n-en" %s%s>%s</a>' % (href, hl, read_en),
        '      <a class="open-link i18n-yue" %s hidden>%s</a>' % (href, read_zh[0])
        + '<a class="open-link i18n-cmn" %s%s hidden>%s</a>' % (href, hl, read_zh[1])
        + '<a class="open-link i18n-cmns" %s%s hidden>%s</a>' % (href, hl, read_zh[2]),
        '    </article>',
    ])


def sitemap_entry(post):
    return "\n".join([
        "  <url>",
        "    <loc>%s/blog/%s</loc>" % (BASE, post["slug"]),
        "    <lastmod>%s</lastmod>" % post.get("lastmod", post["date"]),
        "    <changefreq>monthly</changefreq>",
        "    <priority>0.6</priority>",
        "  </url>",
    ])


def llms_entry(post):
    return "- [%s](%s/blog/%s): %s" % (post["title"]["en"], BASE, post["slug"], post["summary"]["en"])


def splice(src, begin, end, body, indent, name):
    pat = re.compile(r"[ \t]*" + re.escape(begin) + r".*?" + re.escape(end), re.S)
    if len(pat.findall(src)) != 1:
        raise Fail("%s: expected exactly one @openblog %s block" % (name, begin.split()[2]))
    block = indent + begin + "\n" + body + ("\n" if body else "") + indent + end
    return pat.sub(lambda m: block, src)


def render(root, posts):
    """Return {relative path: new text} for every file with a generated block."""
    live = ordered(posts)
    index = read(p(root, "blog.html"))
    smap = read(p(root, "sitemap.xml"))
    llms = read(p(root, "llms.txt"))
    return {
        "blog.html": splice(index, INDEX_BEGIN, INDEX_END, "\n".join(index_entry(x) for x in live), "    ", "blog.html"),
        "sitemap.xml": splice(smap, MAP_BEGIN, MAP_END, "\n".join(sitemap_entry(x) for x in live), "  ", "sitemap.xml"),
        "llms.txt": splice(llms, LLMS_BEGIN, LLMS_END, "\n".join(llms_entry(x) for x in live), "", "llms.txt"),
    }


def build(root):
    changed = []
    for rel, text in render(root, load_registry(root)["posts"]).items():
        if read(p(root, rel)) != text:
            write(p(root, rel), text)
            changed.append(rel)
    return changed


# ---------------------------------------------------------------- post gate
def meta(html, attr, name):
    m = re.search(r'<meta %s="%s" content="([^"]*)"' % (attr, re.escape(name)), html)
    return m.group(1) if m else None


def image_size(path):
    raw = open(path, "rb").read()
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png", struct.unpack(">II", raw[16:24])
    if raw[:2] == b"\xff\xd8":
        i = 2
        while i < len(raw) - 9:
            if raw[i] != 0xFF:
                i += 1
                continue
            marker = raw[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", raw[i + 5:i + 9])
                return "image/jpeg", (w, h)
            i += 2 + struct.unpack(">H", raw[i + 2:i + 4])[0]
        return "image/jpeg", None
    return None, None


def check_post(root, path, entry, slug, draft=False):
    """Every problem with one post file, as strings. Shared by review (drafts) and check (published)."""
    errs = []
    bad = errs.append
    html = read(path)
    url = "%s/blog/%s" % (BASE, slug)
    if '<link rel="canonical" href="%s" />' % url not in html:
        bad("canonical missing or not %s" % url)
    if meta(html, "property", "og:url") != url:
        bad("og:url missing or wrong")
    for k in ("og:title", "og:description", "og:image", "og:image:width", "og:image:height", "og:image:alt"):
        if not meta(html, "property", k):
            bad(k + " missing")
    if not meta(html, "name", "description"):
        bad("meta description missing")
    if meta(html, "name", "twitter:card") != "summary_large_image":
        bad("twitter:card summary_large_image missing")
    img = meta(html, "property", "og:image") or ""
    if meta(html, "name", "twitter:image") != img:
        bad("twitter:image missing or differs from og:image")
    if img.startswith(BASE + "/"):
        local = p(root, img[len(BASE) + 1:])
        if not os.path.isfile(local):
            bad("og:image file %s not in repo" % img[len(BASE) + 1:])
        else:
            kind, size = image_size(local)
            declared_type = meta(html, "property", "og:image:type")
            if declared_type and kind and declared_type != kind:
                bad("og:image:type says %s but the file is %s" % (declared_type, kind))
            declared = (meta(html, "property", "og:image:width"), meta(html, "property", "og:image:height"))
            if size and declared != (str(size[0]), str(size[1])):
                bad("og:image declared %sx%s but the file is %dx%d" % (declared + size))
    else:
        bad("og:image %r is not on %s" % (img, BASE))
    m = re.search(r'<time datetime="(\d{4}-\d{2}-\d{2})"', html)
    if not m:
        bad("no <time datetime> in the post")
    elif entry and m.group(1) != entry["date"]:
        bad("post date %s differs from registry date %s" % (m.group(1), entry["date"]))
    langs = body_langs(entry)
    if len(langs) == 1:  # a single-language post (e.g. written in 粵語 only) has one plain prose block
        if not re.search(r'class="prose"', html):
            bad("single-language post (%s) has no prose block" % langs[0])
        if not re.search(r'<html[^>]* lang="%s"' % HTML_LANG[langs[0]], html):
            bad("single-language post (%s): <html lang> is not %s" % (langs[0], HTML_LANG[langs[0]]))
        if re.search(r'<button[^>]* data-lang=', html):
            bad("single-language post (%s) shows a language switch that can switch nothing" % langs[0])
    else:
        for l in langs:
            if not re.search(r'class="prose i18n-%s"' % l, html):
                bad("no prose block for language %s" % l)
    if '<script src="/blog/lang.js"></script>' not in html:
        bad("language switch script /blog/lang.js not loaded")
    if draft:
        if TODO in html:
            bad("draft still contains %s placeholders" % TODO)
        for l in langs:
            h1 = re.search((r'<h1>(.*?)</h1>' if len(langs) == 1 else r'<h1 class="i18n-%s"[^>]*>(.*?)</h1>' % l), html)
            if not h1 or h1.group(1) != entry["title"][l]:
                bad("h1 (%s) differs from the registry title" % l)
    return errs


def check_entry(entry):
    errs = []
    for k in ("slug", "date", "status", "title", "summary"):
        if not entry.get(k):
            errs.append("missing %s" % k)
    if errs:
        return errs
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", entry["slug"]):
        errs.append("slug must be lower-kebab-case")
    if entry["status"] not in STATUSES:
        errs.append("status must be one of %s" % ", ".join(STATUSES))
    try:
        datetime.date.fromisoformat(entry["date"])
    except ValueError:
        errs.append("date must be YYYY-MM-DD")
    langs = entry.get("languages", list(LANGS))
    if not langs or any(l not in LANGS for l in langs):
        errs.append("languages must be a non-empty subset of %s" % ", ".join(LANGS))
    for field in ("title", "summary"):  # the index is always four-stop, whatever the body's languages
        for l in LANGS:
            v = entry[field].get(l, "")
            if not v or TODO in v:
                errs.append("%s.%s missing or still %s" % (field, l, TODO))
    return errs


def check(root):
    errs = []
    posts = load_registry(root)["posts"]
    seen = set()
    for e in posts:
        tag = e.get("slug", "?")
        errs += ["posts.json %s: %s" % (tag, x) for x in check_entry(e)]
        if tag in seen:
            errs.append("posts.json %s: duplicate slug" % tag)
        seen.add(tag)
        if e.get("status") != "published":
            errs.append("posts.json %s: only published posts live in posts.json (drafts stay in blog/drafts/)" % tag)
        path = p(root, "blog", tag + ".html")
        if not os.path.isfile(path):
            errs.append("posts.json %s: blog/%s.html does not exist" % (tag, tag))
        else:
            errs += ["blog/%s.html: %s" % (tag, x) for x in check_post(root, path, e, tag)]
    for path in sorted(glob.glob(p(root, "blog", "*.html"))):
        slug = os.path.basename(path)[:-5]
        if slug not in seen:
            errs.append("blog/%s.html: not in blog/posts.json (publish through openblog.py)" % slug)
    try:
        for rel, text in render(root, posts).items():
            if read(p(root, rel)) != text:
                errs.append("%s: generated block is stale - run python3 openblog.py build" % rel)
    except Fail as e:
        errs.append(str(e))
    smap = read(p(root, "sitemap.xml"))
    for e in posts:
        n = smap.count("<loc>%s/blog/%s</loc>" % (BASE, e.get("slug")))
        if n > 1:
            errs.append("sitemap.xml: %s is listed %d times - a hand-added entry outside the @openblog block" % (e["slug"], n))
    tracked = os.path.join(root, ".gitignore")
    if not os.path.isfile(tracked) or "blog/drafts/" not in read(tracked).split():
        errs.append(".gitignore: blog/drafts/ must be ignored so drafts never deploy")
    return errs


# ---------------------------------------------------------------- edit / review / publish
def drafts_dir(root):
    return p(root, "blog", "drafts")


def register_chrome(root, slug):
    """dawn-chrome.json: a single-language post carries the shared chrome without the language switch."""
    path = p(root, "dawn-chrome.json")
    cfg, page = json.loads(read(path)), "blog/%s.html" % slug
    if page not in cfg["exclude"]:
        cfg["exclude"].append(page)
        like = next(i for i, x in enumerate(cfg["pages"]) if isinstance(x, dict) and x["path"] == "blog/*.html")
        cfg["pages"].insert(like + 1, {"path": page, "override": {"gap": cfg["pages"][like]["override"]["gap"]}})
        save_json(path, cfg)


def new(root, slug, date, source, lang=None):
    reg = load_registry(root)
    if any(x["slug"] == slug for x in reg["posts"]) or os.path.exists(p(drafts_dir(root), slug + ".html")):
        raise Fail("%s already exists" % slug)
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
        raise Fail("slug must be lower-kebab-case")
    langs = [lang] if lang else list(LANGS)
    # the newest post of the same kind: a single-language page has no language switch to copy
    same = [x["slug"] for x in ordered(reg["posts"]) if (len(body_langs(x)) == 1) == bool(lang)]
    if source and source not in same:
        raise Fail("--from %s is not a published %s post" % (source, "single-language" if lang else "four-language"))
    src_slug = source or same[0]
    html = read(p(root, "blog", src_slug + ".html"))
    url = "%s/blog/%s" % (BASE, slug)
    dl = date_labels(date)
    # html tag: per-language document titles
    html = re.sub(r"<html[^>]*>", '<html data-theme="dark" lang="%s"%s>' % (HTML_LANG[langs[0]], "".join(
        ' data-title-%s="%s — Dawn Studio"' % (l, TODO) for l in langs)), html, count=1)
    html = re.sub(r'data-langs="[^"]*"', 'data-langs="%s"' % ",".join(langs), html, count=1)
    # card: everything from <title> to the favicon link is the post's own head
    card = "\n".join([
        "  <title>%s — Dawn Studio</title>" % TODO,
        '  <meta name="description" content="%s" />' % TODO,
        '  <link rel="canonical" href="%s" />' % url,
        '  <meta property="og:type" content="article" />',
        '  <meta property="og:site_name" content="Dawn Studio" />',
        '  <meta property="og:title" content="%s" />' % TODO,
        '  <meta property="og:description" content="%s" />' % TODO,
        '  <meta property="og:url" content="%s" />' % url,
        '  <meta property="og:image" content="%s/og.png" />' % BASE,
        '  <meta property="og:image:type" content="image/png" />',
        '  <meta property="og:image:width" content="1200" />',
        '  <meta property="og:image:height" content="630" />',
        '  <meta property="og:image:alt" content="%s · Dawn Studio" />' % TODO,
        '  <meta property="article:published_time" content="%s" />' % date,
        '  <meta name="twitter:card" content="summary_large_image" />',
        '  <meta name="twitter:title" content="%s" />' % TODO,
        '  <meta name="twitter:description" content="%s" />' % TODO,
        '  <meta name="twitter:image" content="%s/og.png" />' % BASE,
        '  <meta name="robots" content="noindex" />',
    ])
    html = re.sub(r"[ \t]*<title>.*?(?=\n[ \t]*<link rel=\"icon\")", lambda m: card, html, count=1, flags=re.S)
    time = "".join('<span class="i18n-%s"%s>%s</span>' % (l, "" if l == "en" else " hidden", dl[l]) for l in LANGS)
    article = "\n".join(
        ["    <article>", '      <p class="kicker"><time datetime="%s">%s</time></p>' % (date, time)]
        + ['      <h1 class="i18n-%s"%s>%s</h1>' % (l, "" if l == "en" else " hidden", TODO) for l in LANGS]
        + ['      <div class="prose i18n-%s"%s>\n        <p>%s</p>\n      </div>' % (l, "" if l == "en" else " hidden", TODO) for l in LANGS]
        + ["    </article>"])
    if lang:
        article = "\n".join(["    <article>", '      <p class="kicker"><time datetime="%s">%s</time></p>' % (date, dl[lang]),
                             "      <h1>%s</h1>" % TODO, '      <div class="prose">', "        <p>%s</p>" % TODO, "      </div>", "    </article>"])
    html = re.sub(r"[ \t]*<article>.*?</article>", lambda m: article, html, count=1, flags=re.S)
    os.makedirs(drafts_dir(root), exist_ok=True)
    write(p(drafts_dir(root), slug + ".html"), html)
    entry = {"slug": slug, "date": date, "lastmod": date, "status": "draft", "origLang": lang or "en",
             "title": {l: TODO for l in LANGS}, "summary": {l: TODO for l in LANGS}}
    if lang:
        entry["languages"] = langs
    save_json(p(drafts_dir(root), slug + ".json"), entry)
    return entry


def load_draft(root, slug):
    jp, hp = p(drafts_dir(root), slug + ".json"), p(drafts_dir(root), slug + ".html")
    if not (os.path.isfile(jp) and os.path.isfile(hp)):
        raise Fail("no draft %s in blog/drafts/ (start one with: openblog.py new %s)" % (slug, slug))
    return json.loads(read(jp)), jp, hp


def review(root, slug):
    entry, jp, hp = load_draft(root, slug)
    errs = check_entry(dict(entry, status="published")) + check_post(root, hp, entry, slug, draft=True)
    if errs:
        entry["status"] = "draft"
        entry.pop("reviewedMd5", None)
        save_json(jp, entry)
        raise Fail("review failed for %s:\n  " % slug + "\n  ".join(errs))
    entry["status"] = "review"
    entry["reviewedMd5"] = md5(hp)
    save_json(jp, entry)
    return entry


def publish(root, slug, approved_by, today=None):
    entry, jp, hp = load_draft(root, slug)
    if not approved_by or not approved_by.strip():
        raise Fail("publish needs --approved-by: a human approves every post")
    if entry.get("status") != "review":
        raise Fail("%s is %s, not review - run openblog.py review %s first" % (slug, entry.get("status"), slug))
    if entry.get("reviewedMd5") != md5(hp):
        raise Fail("%s changed after review - run openblog.py review %s again" % (slug, slug))
    target = p(root, "blog", slug + ".html")
    if os.path.exists(target):
        raise Fail("blog/%s.html already exists" % slug)
    html = read(hp).replace('  <meta name="robots" content="noindex" />\n', "")
    write(target, html)
    reg = load_registry(root)
    pub = {k: v for k, v in entry.items() if k != "reviewedMd5"}
    pub.update(status="published", approvedBy=approved_by.strip(),
               publishedAt=today or datetime.date.today().isoformat())
    reg["posts"].insert(0, pub)
    save_json(p(root, "blog", "posts.json"), reg)
    os.remove(hp)
    os.remove(jp)
    if len(body_langs(pub)) == 1:
        register_chrome(root, slug)
    build(root)
    errs = check(root)
    if errs:
        raise Fail("published but the gate fails:\n  " + "\n  ".join(errs))
    return pub


# ---------------------------------------------------------------- live gate
def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "openblog-verify/0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.status, r.read().decode("utf-8", "replace")


def verify(root, base):
    errs = []
    posts = ordered(load_registry(root)["posts"])
    try:
        _, index = fetch(base + "/blog")
        _, smap = fetch(base + "/sitemap.xml")
    except Exception as e:  # noqa: BLE001 - report, never crash silently
        return ["index/sitemap unreachable: %s" % e]
    for x in posts:
        url = "%s/blog/%s" % (base, x["slug"])
        try:
            status, html = fetch(url)
        except Exception as e:  # noqa: BLE001
            errs.append("%s: %s" % (url, e))
            continue
        if '<link rel="canonical" href="%s/blog/%s" />' % (BASE, x["slug"]) not in html:
            errs.append("%s: canonical missing in the served page" % url)
        img = meta(html, "property", "og:image")
        try:
            if not img or fetch(img.replace(BASE, base))[0] != 200:
                errs.append("%s: og:image not served" % url)
        except Exception as e:  # noqa: BLE001
            errs.append("%s: og:image %s: %s" % (url, img, e))
        if 'href="/blog/%s"' % x["slug"] not in index:
            errs.append("%s/blog: no link to %s" % (base, x["slug"]))
        if "<loc>%s/blog/%s</loc>" % (BASE, x["slug"]) not in smap:
            errs.append("%s/sitemap.xml: no entry for %s" % (base, x["slug"]))
    if "noindex" in index:
        errs.append("%s/blog: served index carries noindex" % base)
    return errs


# ---------------------------------------------------------------- cli
def main(argv=None):
    ap = argparse.ArgumentParser(description="OpenBlog v0 - edit, review, publish, verify the Dawn blog")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("new"); a.add_argument("slug"); a.add_argument("--date", default=datetime.date.today().isoformat()); a.add_argument("--from", dest="source"); a.add_argument("--lang", choices=LANGS)
    a = sub.add_parser("review"); a.add_argument("slug")
    a = sub.add_parser("publish"); a.add_argument("slug"); a.add_argument("--approved-by", required=True)
    sub.add_parser("build"); sub.add_parser("check")
    a = sub.add_parser("verify"); a.add_argument("--base", default=BASE)
    a = sub.add_parser("status")
    args = ap.parse_args(argv)
    try:
        if args.cmd == "new":
            new(ROOT, args.slug, args.date, args.source, args.lang)
            print("draft blog/drafts/%s.html + .json created - write it, then: openblog.py review %s" % (args.slug, args.slug))
        elif args.cmd == "review":
            review(ROOT, args.slug)
            print("OK review %s - preview: python3 -m http.server, open /blog/drafts/%s.html; then publish" % (args.slug, args.slug))
        elif args.cmd == "publish":
            publish(ROOT, args.slug, args.approved_by)
            print("OK published blog/%s.html - commit + push (Pages deploys main), then: openblog.py verify" % args.slug)
        elif args.cmd == "build":
            changed = build(ROOT)
            print("OK build: " + (", ".join(changed) if changed else "nothing to change"))
        elif args.cmd == "check":
            errs = check(ROOT)
            if errs:
                print("FAIL openblog gate:"); [print("  " + e) for e in errs]; return 1
            print("OK openblog gate: %d published posts, index + sitemap + llms.txt generated from blog/posts.json" % len(load_registry(ROOT)["posts"]))
        elif args.cmd == "verify":
            errs = verify(ROOT, args.base.rstrip("/"))
            if errs:
                print("FAIL openblog live:"); [print("  " + e) for e in errs]; return 1
            print("OK openblog live: %d posts served with cards, index links and sitemap entries at %s" % (len(load_registry(ROOT)["posts"]), args.base))
        elif args.cmd == "status":
            for x in ordered(load_registry(ROOT)["posts"]):
                print("published  %s  %s" % (x["date"], x["slug"]))
            for jp in sorted(glob.glob(p(drafts_dir(ROOT), "*.json"))):
                d = json.loads(read(jp))
                print("%-9s  %s  %s" % (d["status"], d["date"], d["slug"]))
    except Fail as e:
        print("FAIL " + str(e))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
