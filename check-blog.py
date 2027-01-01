#!/usr/bin/env python3
"""BLOG SEAM gate: fail if any blog post would ship broken. Run before deploy.
Every blog/<slug>.html must have: canonical + og:url = https://dawnstudio.app/blog/<slug>,
og:title / og:description / og:image (+ width/height), an og:image file that exists in this repo
(PNG cards must be real 1200x630 PNGs), a link from blog.html and a <loc> in sitemap.xml.
Posts dated on/after 2026-11-22 must also carry the full Twitter large card (link media card rule)."""
import glob, os, re, struct, sys

BASE = "https://dawnstudio.app"
index = open("blog.html", encoding="utf-8").read()
sitemap = open("sitemap.xml", encoding="utf-8").read()
fails = []

def meta(html, attr, name):
    m = re.search(r'<meta %s="%s" content="([^"]*)"' % (attr, re.escape(name)), html)
    return m.group(1) if m else None

for path in sorted(glob.glob("blog/*.html")):
    slug = os.path.basename(path)[:-5]
    url = f"{BASE}/blog/{slug}"
    html = open(path, encoding="utf-8").read()
    bad = lambda msg: fails.append(f"{path}: {msg}")
    if f'<link rel="canonical" href="{url}" />' not in html: bad("canonical missing or wrong")
    if meta(html, "property", "og:url") != url: bad("og:url missing or wrong")
    for p in ("og:title", "og:description", "og:image", "og:image:width", "og:image:height", "og:image:alt"):
        if not meta(html, "property", p): bad(f"{p} missing")
    if not re.search(r"<title>[^<]+</title>", html): bad("<title> missing")
    if not meta(html, "name", "description"): bad("meta description missing")
    img = meta(html, "property", "og:image") or ""
    if img.startswith(BASE + "/"):
        local = img[len(BASE) + 1:]
        if not os.path.isfile(local): bad(f"og:image file {local} not in repo")
        else:
            want_type = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg"}.get(local.rsplit(".", 1)[-1].lower())
            if want_type and meta(html, "property", "og:image:type") != want_type:
                bad(f"og:image:type must be {want_type} for {local}")
            raw = open(local, "rb").read()
            dims = None
            if raw[:8] == b"\x89PNG\r\n\x1a\n":
                dims = struct.unpack(">II", raw[16:24])
                if dims != (1200, 630): bad(f"og:image {local} is not a 1200x630 PNG")
            elif raw[:2] == b"\xff\xd8":
                i = 2
                while i + 9 < len(raw):
                    if raw[i] != 0xFF: break
                    marker, length = raw[i + 1], struct.unpack(">H", raw[i + 2:i + 4])[0]
                    if marker in (0xC0, 0xC1, 0xC2):
                        dims = struct.unpack(">HH", raw[i + 5:i + 9])[::-1]; break
                    i += 2 + length
            if dims and (meta(html, "property", "og:image:width"), meta(html, "property", "og:image:height")) != (str(dims[0]), str(dims[1])):
                bad(f"og:image width/height tags != actual {dims[0]}x{dims[1]} for {local}")
    else:
        bad(f"og:image {img!r} is not on {BASE}")
    if f'href="/blog/{slug}"' not in index: bad("not linked from blog.html")
    if f"<loc>{url}</loc>" not in sitemap: bad("not in sitemap.xml")
    m = re.search(r'<time datetime="(\d{4}-\d{2}-\d{2})"', html)
    if m and m.group(1) >= "2026-11-22":
        if meta(html, "name", "twitter:card") != "summary_large_image": bad("twitter:card summary_large_image missing")
        if meta(html, "name", "twitter:image") != img: bad("twitter:image missing or differs from og:image")
    # Draft leftovers: Markdown bold or a [CORE PHRASE]-style marker that the HTML conversion did not turn into markup.
    # A self-censored "f** you, f**" is text, not a marker.
    shown = re.sub(r"(?s)<!--.*?-->|<(script|style|pre|code)\b.*?</\1\s*>", "", html)
    leak = re.search(r"(?<!\w)\*\*(?=\S)[^*\n<]+(?<=\S)\*\*(?!\w)|\[[A-Z]{2,}(?: [A-Z]+)+\]", shown)
    if leak: bad(f"draft marker left in the text: {leak.group(0)}")
    # Central thought (conv-666): a post carries one highlighted phrase. Per-language counts are judged by agent-board's lint.
    if "<mark" not in shown: bad("no highlighted central-thought phrase")
    # Highlight rule (design lint T18, conv-459): a keyword <mark> keeps the text colour and is marked by an
    # accent underline only — no recolour, no background fill. One rule, identical on every post.
    for rule in re.findall(r"(?:^|[\s}])(?:\.prose\s+)?mark\s*\{([^}]*)\}", html):
        decl = {k.strip(): v.strip() for k, v in (d.split(":", 1) for d in rule.split(";") if ":" in d)}
        if decl.get("color", "inherit") not in ("inherit", "currentColor", "currentcolor"): bad(f"mark sets color: {decl['color']} (highlight keeps the text colour)")
        if decl.get("background", "none") not in ("none", "transparent") or "background-color" in decl: bad("mark sets a background fill (highlight is underline only)")
        if "underline" not in decl.get("text-decoration", "") and "border-bottom" not in decl: bad("mark has no underline")
    if "<mark" in html and not re.search(r"\.prose mark\s*\{[^}]*text-decoration:\s*underline", html): bad("<mark> used but no underline .prose mark rule")

if fails:
    print("FAIL blog seam:"); [print("  " + f) for f in fails]; sys.exit(1)
print(f"OK blog seam: {len(glob.glob('blog/*.html'))} posts — cards, index links, sitemap all present")
