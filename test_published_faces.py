#!/usr/bin/env python3
"""Seam tests for facts this site publishes in more than one place, kept in step by hand:

- prices: pricing.html (EN + 繁中), pricing.json, pricing.md, llms.txt, both .well-known catalogs
- the progress journal: changelog.html, changelog.md, changelog/feed.xml
- addresses: every own link or image on a page, in sitemap.xml, llms.txt and .well-known resolves
  to a file in this repo; every page is in the sitemap
- apps: the "Apps" list in llms.txt, against products.json

A test marked @known is an open product bug: it prints BUG and does not fail the run.

Run: python3 -m unittest test_published_faces -v
"""
import functools
import glob
import html
import json
import os
import re
import struct
import unittest
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = "https://dawnstudio.app"
CATALOGS = (".well-known/ai-catalog.json", ".well-known/ard.json")
PAGES = sorted(os.path.relpath(p, ROOT) for d in ("", "blog") for p in glob.glob(os.path.join(ROOT, d, "*.html")))


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def amounts(text):
    """Every dollar price in a text, in order: 'US$19.99 / $39.99' -> [19.99, 39.99]."""
    return [float(x) for x in re.findall(r"\$(\d+(?:\.\d+)?)", text)]


def resolves(path):
    """True if Cloudflare Pages would serve this own-site path from a file in the repo."""
    path = re.split(r"[?#]", path)[0].strip("/")
    if path == "" or path == "admin" or path.startswith("admin/"):  # /admin* is the dawn-admin Worker
        return True
    return any(os.path.isfile(os.path.join(ROOT, path + ext)) for ext in ("", ".html", "/index.html"))


def own_paths(text):
    return [p or "/" for p in re.findall(re.escape(SITE) + r"(/[^\s\"'<>)\\]*|(?=[\s\"'<>)]))", text)]


def known(test):
    """An open product bug, reported and not yet fixed (same rule as scripts/seam-test.cjs)."""
    @functools.wraps(test)
    def run(self):
        try:
            test(self)
        except AssertionError as e:
            print("BUG  %s\n     %s" % (test.__name__, str(e).splitlines()[0]))
        else:
            print("%s: known bug now passes - drop @known" % test.__name__)
    return run


class Pricing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(read("pricing.json"))
        cls.paid = {p["name"]: [t["price"] for t in p["tiers"] if t["price"]] for p in cls.data["products"] if "tiers" in p}

    def html_tables(self):
        tables = re.findall(r"<tbody>(.*?)</tbody>", read("pricing.html"), re.S)
        self.assertEqual(len(tables), 2, "expected one EN and one 繁中 table")
        return [[(html.unescape(n), html.unescape(price)) for n, price in
                 re.findall(r'<tr><td>(.*?)</td><td class="price">(.*?)</td>', t)] for t in tables]

    def md_rows(self):
        rows = [[c.strip() for c in l.strip("|").split("|")] for l in read("pricing.md").splitlines() if l.startswith("|")]
        return [(r[0], r[1]) for r in rows[2:]]

    def test_every_face_lists_the_same_products_in_the_same_order(self):
        names = [p["name"] for p in self.data["products"]]
        en, zh = self.html_tables()
        self.assertEqual([n for n, _ in en], names)
        self.assertEqual([n for n, _ in self.md_rows()], names)
        self.assertEqual([n.replace("玉降遊戲", "JadeFall games") for n, _ in zh], names)

    def test_every_face_shows_the_same_prices(self):
        want = [self.paid.get(p["name"], []) for p in self.data["products"]]
        en, zh = self.html_tables()
        for face, rows in (("pricing.html EN", en), ("pricing.html zh", zh), ("pricing.md", self.md_rows())):
            self.assertEqual([amounts(price) for _, price in rows], want, face)

    def test_prices_repeated_for_agents_match(self):
        want = sorted(x for tiers in self.paid.values() for x in tiers)
        line = next(l for l in read("llms.txt").splitlines() if l.startswith("- [Pricing]"))
        self.assertEqual(sorted(amounts(line)), want, "llms.txt")
        for cat in CATALOGS:
            entry = next(e for e in json.loads(read(cat))["entries"] if e["identifier"].endswith(":doc:pricing"))
            self.assertEqual(sorted(amounts(entry["description"])), want, cat)

    def test_updated_date_matches(self):
        self.assertIn("Updated " + self.data["updated"], read("pricing.md"))
        y, m, d = self.data["updated"].split("-")
        month = ("January February March April May June July August September October November December").split()[int(m) - 1]
        self.assertIn("Last updated %d %s %s" % (int(d), month, y), read("pricing.html"))
        self.assertIn("最後更新：%s 年 %d 月 %d 日" % (y, int(m), int(d)), read("pricing.html"))


class Journal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.entries = json.loads(re.search(r"var ENTRIES = (\[.*?\n\]);", read("changelog.html"), re.S).group(1))
        cls.items = ET.fromstring(read("changelog/feed.xml")).findall("./channel/item")

    def test_markdown_carries_every_entry(self):
        heads = re.findall(r"^## (\d{4}-\d{2}-\d{2}) — (.+)$", read("changelog.md"), re.M)
        self.assertEqual(heads, [(e["d"], e["tEn"]) for e in self.entries])
        for e in self.entries:
            self.assertIn(e["xEn"], read("changelog.md"), e["slug"])

    def test_feed_carries_every_entry(self):
        self.assertEqual(len(self.items), len(self.entries))
        for e, i in zip(self.entries, self.items):
            self.assertTrue(i.findtext("title").endswith(e["tEn"]), e["slug"])
            self.assertEqual(i.findtext("description"), e["xEn"], e["slug"])
            self.assertEqual(parsedate_to_datetime(i.findtext("pubDate")).date().isoformat(), e["d"], e["slug"])

    def test_feed_guids_are_unique(self):
        guids = [i.findtext("guid") for i in self.items]
        self.assertTrue(all(guids))
        self.assertEqual(len(guids), len(set(guids)))

    def test_newest_first_and_complete_in_both_languages(self):
        days = [e["d"] for e in self.entries]
        self.assertEqual(days, sorted(days, reverse=True))
        for e in self.entries:
            self.assertIn(e["cat"], ("games", "apps", "infra"), e["slug"])
            for k in ("tEn", "tZh", "xEn", "xZh", "lEn", "lZh", "img", "url"):
                self.assertTrue(e.get(k), "%s: %s is empty" % (e["slug"], k))


class Addresses(unittest.TestCase):
    def test_no_page_links_or_images_point_at_a_missing_file(self):
        dead = []
        for page in PAGES:
            text = read(page)
            local = re.findall(r"""(?:href|src)\s*=\s*\\?["'](/(?!/)[^"'\\]*)""", text)
            dead += ["%s -> %s" % (page, p) for p in local + own_paths(text) if not resolves(p)]
        self.assertEqual(sorted(set(dead)), [])

    def test_sitemap_llms_and_catalogs_point_at_real_files(self):
        for rel in ("sitemap.xml", "llms.txt", *CATALOGS):
            paths = own_paths(read(rel))
            self.assertTrue(paths, rel)
            self.assertEqual([p for p in paths if not resolves(p)], [], rel)

    def test_every_page_is_in_the_sitemap(self):
        listed = {p[:-5] if p.endswith(".html") else p for p in own_paths(read("sitemap.xml"))}
        pages = {"/" if p == "index.html" else "/" + p[:-5] for p in PAGES} - {"/404"}
        self.assertEqual(pages - listed, set())

    def test_sitemap_lists_each_address_once_in_the_form_that_does_not_redirect(self):
        # Pages answers /privacy.html and /blog/ with a 308, and a sitemap must not point at a redirect.
        paths = own_paths(read("sitemap.xml"))
        self.assertEqual([p for p in paths if p.endswith((".html", "/")) and p != "/"], [])
        self.assertEqual(len(paths), len(set(paths)))

    def test_llms_txt_names_every_page_of_the_sitemap(self):
        self.assertEqual(sorted(set(own_paths(read("sitemap.xml"))) - set(own_paths(read("llms.txt")))), [])

    def test_robots_names_the_sitemap_and_blocks_nothing(self):
        lines = [l.strip() for l in read("robots.txt").splitlines()]
        self.assertIn("Sitemap: %s/sitemap.xml" % SITE, lines)
        self.assertIn("User-agent: *", lines)
        self.assertEqual([l for l in lines if re.match(r"disallow:\s*\S", l, re.I)], [])

    def test_both_well_known_catalogs_are_the_same(self):
        self.assertEqual(*(json.loads(read(c)) for c in CATALOGS))

    def test_app_icons_exist(self):
        for icon in json.loads(read("site.webmanifest"))["icons"]:
            self.assertTrue(resolves(icon["src"]), icon["src"])
            with open(os.path.join(ROOT, icon["src"].lstrip("/")), "rb") as f:
                head = f.read(24)
            self.assertEqual(head[:8], b"\x89PNG\r\n\x1a\n", icon["src"])
            self.assertEqual("%dx%d" % struct.unpack(">II", head[16:24]), icon["sizes"], icon["src"])


class AgentAppList(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        section = re.search(r"^## Apps\n(.*?)(?=^## |\Z)", read("llms.txt"), re.M | re.S).group(1)
        cls.listed = re.findall(r"^- \[(.+?)\]\((.+?)\)", section, re.M)
        cls.products = {p["name"]: p for p in json.loads(read("products.json"))["products"]}

    def test_every_listed_app_is_live_at_the_registry_address(self):
        self.assertGreater(len(self.listed), 5)
        for name, url in self.listed:
            p = self.products.get(name, {})
            self.assertEqual((url.rstrip("/"), "live"), (p.get("url", "").rstrip("/"), p.get("status")), name)

    def test_no_app_is_listed_twice(self):
        names = [n for n, _ in self.listed]
        self.assertEqual(sorted({n for n in names if names.count(n) > 1}), [])

    def test_every_live_app_is_listed(self):
        live = {n for n, p in self.products.items() if p["status"] == "live" and p["shelf"] in ("open", "studio")}
        self.assertEqual(sorted(live - {n for n, _ in self.listed}), [])


if __name__ == "__main__":
    unittest.main()
