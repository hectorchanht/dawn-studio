#!/usr/bin/env python3
"""Seam tests for the deploy gates that had no selftest: check-blog.py, check-media-card.py,
check-toast-accent.py, check-analytics-inline.py.

A gate that silently passes is worse than no gate. Each test copies the repo into a temp
folder, proves the gate passes on the copy, then breaks one thing the gate promises to catch
and asserts the gate now fails (exit 1) and names the break. The real tree is never touched.

Run: python3 -m unittest test_gates -v
"""
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib

ROOT = os.path.dirname(os.path.abspath(__file__))
SKIP = shutil.ignore_patterns(".git", ".claude", ".codegraph", "node_modules", "target", "__pycache__")


def tiny_png(w, h):
    """A valid PNG header of the given size (only the IHDR is read by the gates)."""
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IEND", b"")


class GateCase(unittest.TestCase):
    gate = None  # script name at repo root

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="dawn-gate-test-")
        self.dir = os.path.join(self.tmp, "repo")
        shutil.copytree(ROOT, self.dir, ignore=SKIP)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def path(self, rel):
        return os.path.join(self.dir, rel)

    def read(self, rel):
        with open(self.path(rel), encoding="utf-8") as f:
            return f.read()

    def write(self, rel, text):
        with open(self.path(rel), "w", encoding="utf-8") as f:
            f.write(text)

    def edit(self, rel, old, new):
        text = self.read(rel)
        self.assertIn(old, text, "fixture anchor %r not in %s - test needs updating" % (old, rel))
        self.write(rel, text.replace(old, new, 1))

    def run_gate(self):
        r = subprocess.run([sys.executable, self.gate], cwd=self.dir, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def assertPasses(self):
        code, out = self.run_gate()
        self.assertEqual(code, 0, "%s should pass on an untouched copy:\n%s" % (self.gate, out))

    def assertFailsWith(self, *needles):
        code, out = self.run_gate()
        self.assertEqual(code, 1, "%s should FAIL but exited %s:\n%s" % (self.gate, code, out))
        for n in needles:
            self.assertIn(n, out)


def first_post(case, dated_after=None):
    """Return (rel path, slug) of a blog post, optionally one dated on/after a date."""
    for name in sorted(os.listdir(case.path("blog"))):
        if not name.endswith(".html"):
            continue
        rel = "blog/" + name
        m = re.search(r'<time datetime="(\d{4}-\d{2}-\d{2})"', case.read(rel))
        if dated_after is None or (m and m.group(1) >= dated_after):
            return rel, name[:-5]
    raise unittest.SkipTest("no blog post dated on/after %s" % dated_after)


class BlogSeamGate(GateCase):
    gate = "check-blog.py"

    def test_untouched_copy_passes(self):
        self.assertPasses()

    def test_wrong_canonical_fails(self):
        rel, slug = first_post(self)
        self.edit(rel, '<link rel="canonical" href="https://dawnstudio.app/blog/%s" />' % slug,
                  '<link rel="canonical" href="https://dawnstudio.app/blog/%s-old" />' % slug)
        self.assertFailsWith(rel, "canonical missing or wrong")

    def test_post_missing_from_sitemap_fails(self):
        rel, slug = first_post(self)
        self.edit("sitemap.xml", "<loc>https://dawnstudio.app/blog/%s</loc>" % slug, "<loc>https://dawnstudio.app/</loc>")
        self.assertFailsWith(rel, "not in sitemap.xml")

    def test_post_unlinked_from_blog_index_fails(self):
        rel, slug = first_post(self)
        self.write("blog.html", self.read("blog.html").replace('href="/blog/%s"' % slug, 'href="/blog/"'))
        self.assertFailsWith(rel, "not linked from blog.html")

    def test_missing_og_image_file_fails(self):
        rel, _ = first_post(self)
        img = re.search(r'<meta property="og:image" content="https://dawnstudio.app/([^"]+)"', self.read(rel)).group(1)
        os.remove(self.path(img))
        self.assertFailsWith(rel, "not in repo")

    def test_og_png_wrong_size_fails(self):
        for name in sorted(os.listdir(self.path("blog"))):
            if not name.endswith(".html"):
                continue
            rel = "blog/" + name
            m = re.search(r'<meta property="og:image" content="https://dawnstudio.app/([^"]+\.png)"', self.read(rel))
            if m:
                with open(self.path(m.group(1)), "wb") as f:
                    f.write(tiny_png(600, 315))
                self.assertFailsWith("is not a 1200x630 PNG")
                return
        self.skipTest("no blog post uses a PNG card")

    def test_new_post_without_twitter_card_fails(self):
        rel, _ = first_post(self, dated_after="2026-11-22")
        text = re.sub(r'<meta name="twitter:card" content="[^"]*"\s*/?>', "", self.read(rel))
        self.write(rel, text)
        self.assertFailsWith(rel, "twitter:card summary_large_image missing")

    def test_leaked_draft_marker_fails(self):
        rel, _ = first_post(self)
        text = self.read(rel)
        self.write(rel, text.replace("</article>", "<p>**[CORE PHRASE]**\nA line.</p></article>", 1))
        self.assertFailsWith(rel, "draft marker left in the text")

    def test_post_without_highlight_fails(self):
        rel, _ = first_post(self)
        self.write(rel, re.sub(r"</?mark[^>]*>", "", self.read(rel)))
        self.assertFailsWith(rel, "no highlighted central-thought phrase")


class MediaCardGate(GateCase):
    gate = "check-media-card.py"

    def test_untouched_copy_passes(self):
        self.assertPasses()

    def test_missing_twitter_card_fails(self):
        self.edit("index.html", 'name="twitter:card" content="summary_large_image"', 'name="twitter:card" content="summary"')
        self.assertFailsWith("FAIL missing tags", "twitter:card")

    def test_og_png_wrong_size_fails(self):
        with open(self.path("og.png"), "wb") as f:
            f.write(tiny_png(1200, 600))
        self.assertFailsWith("og.png is 1200x600")

    def test_og_png_not_a_png_fails(self):
        with open(self.path("og.png"), "wb") as f:
            f.write(b"<html>not an image</html>" + b"\0" * 32)
        self.assertFailsWith("need 1200x630 PNG")


class ToastAccentGate(GateCase):
    gate = "check-toast-accent.py"

    def toast_page(self):
        for name in sorted(os.listdir(self.dir)):
            if name.endswith(".html") and re.search(r"(?<![\w-])\.toast\{", self.read(name)):
                return name
        self.fail("no root page has a .toast rule")

    def test_untouched_copy_passes(self):
        self.assertPasses()

    def test_toast_border_not_accent_fails(self):
        page = self.toast_page()
        text = re.sub(r"(\.toast\{[^}]*?)var\(--orange\)", r"\1#888", self.read(page), count=1)
        self.write(page, text)
        self.assertFailsWith("FAIL toast border", page)

    def test_toast_border_zero_width_fails(self):
        page = self.toast_page()
        text = re.sub(r"(\.toast\{[^}]*?border:\s*)[1-9][\d.]*px", r"\g<1>0px", self.read(page), count=1)
        self.write(page, text)
        self.assertFailsWith("FAIL toast border", page)


class AnalyticsInlineGate(GateCase):
    gate = "check-analytics-inline.py"
    START = "/* Dawn Game Analytics — shared fleet module"

    def setUp(self):
        super().setUp()
        # the gate lists pages with `git ls-files`, so the copy needs an index
        subprocess.run(["git", "init", "-q"], cwd=self.dir, check=True)
        subprocess.run(["git", "add", "-A"], cwd=self.dir, check=True)

    def test_untouched_copy_passes(self):
        self.assertPasses()

    def test_edited_module_copy_fails(self):
        for name in sorted(os.listdir(self.dir)):
            if name.endswith(".html") and self.START in self.read(name):
                text = self.read(name)
                i = text.index(self.START)
                self.write(name, text[:i] + text[i:].replace("session_end", "session_stop", 1))
                self.assertFailsWith("FAIL analytics inline", name)
                return
        self.skipTest("no root page inlines the analytics module")

    def test_page_without_analytics_fails(self):
        text = self.read("games.html")
        self.write("games.html", text[:text.index("<!-- Dawn Analytics")] + "</body>\n</html>\n")
        self.assertFailsWith("send no pageview", "games.html")

    def test_page_that_never_starts_analytics_fails(self):
        self.edit("treasures.html", "  DA.track('pageview'", "  void ('pageview'")
        self.assertFailsWith("send no pageview", "treasures.html")


if __name__ == "__main__":
    unittest.main()
