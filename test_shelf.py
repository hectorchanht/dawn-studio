#!/usr/bin/env python3
"""Seam tests for the shelf registry (shelf.py <-> products.json <-> pages).

Each test proves the gate FAILS when the seam breaks, so a broken shelf can
never pass CI silently. Runs offline, standard library only:

    python3 test_shelf.py
"""
import io
import os
import re
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shelf  # noqa: E402


class ShelfSeams(unittest.TestCase):
    def setUp(self):
        # Work on a throwaway copy of the site so the real pages are never touched.
        self.tmp = tempfile.mkdtemp()
        for page in list(shelf.TARGETS) + ["products.json"]:
            shutil.copy(os.path.join(HERE, page), self.tmp)
        self._root, self._reg = shelf.ROOT, shelf.REGISTRY
        shelf.ROOT, shelf.REGISTRY = self.tmp, os.path.join(self.tmp, "products.json")

    def tearDown(self):
        shelf.ROOT, shelf.REGISTRY = self._root, self._reg
        shutil.rmtree(self.tmp)

    def gate(self, products=None):
        with redirect_stdout(io.StringIO()) as out:
            code = shelf.check(products if products is not None else shelf.load())
        return code, out.getvalue()

    def test_repo_is_in_sync(self):
        code, out = self.gate()
        self.assertEqual(code, 0, out)

    def test_hand_edited_page_fails(self):
        path = os.path.join(self.tmp, "apps.html")
        with open(path, encoding="utf-8") as f:
            src = f.read()
        with open(path, "w", encoding="utf-8") as f:
            f.write(src.replace('status:"live"', 'status:"dev"', 1))
        code, out = self.gate()
        self.assertEqual(code, 1)
        self.assertIn("apps.html: product list drifted", out)

    def test_registry_change_without_build_fails_then_set_fixes(self):
        products = shelf.load()
        with open(os.path.join(self.tmp, "index.html"), encoding="utf-8") as f:
            featured = set(re.findall(r'data-product="([a-z0-9-]+)"', f.read()))
        slug = next(p["slug"] for p in products
                    if p["shelf"] == "open" and p["status"] == "live" and p["slug"] not in featured)
        for p in products:
            if p["slug"] == slug:
                p["status"] = "building"
        self.assertEqual(self.gate(products)[0], 1, "registry edit not reflected on pages must fail")
        # The one-motion path: set rewrites registry + every page, and the gate passes.
        with redirect_stdout(io.StringIO()):
            self.assertEqual(shelf.main(["set", slug, "status=building"]), 0)
        self.assertEqual(self.gate()[0], 0)
        with open(os.path.join(self.tmp, "open.html"), encoding="utf-8") as f:
            line = next(l for l in f if '"https://%s.dawnstudio.app/"' % slug in l)
        self.assertIn('status:"dev"', line)

    def test_bad_status_and_naming_fail(self):
        products = shelf.load()
        products[0] = dict(products[0], status="shipped")
        products[1] = dict(products[1], name="lowercase thing")
        errs = shelf.validate(products)
        self.assertTrue(any("status 'shipped'" in e for e in errs), errs)
        self.assertTrue(any("not CamelCase" in e for e in errs), errs)

    def test_source_must_name_repo_at_commit(self):
        products = shelf.load()
        jf = next(p for p in products if p["slug"] == "jadefall")
        self.assertRegex(jf["source"], r"^hectorchanht/jadefall@84c229f")
        products[0] = dict(products[0], source="the jadefall repo")
        errs = shelf.validate(products)
        self.assertTrue(any("must start owner/repo@" in e for e in errs), errs)

    def test_gelled_stays_off_shelf(self):
        products = shelf.load()
        products[0] = dict(products[0], status="gelled")
        rows = "\n".join(shelf.apps(products, ("open", "studio")) + shelf.fleet(products))
        self.assertNotIn('"%s"' % products[0]["url"], rows)

    def test_featured_hero_must_be_live(self):
        products = shelf.load()
        for p in products:
            if p["slug"] == "openmusic":
                p["status"] = "building"
        self.assertTrue(any("openmusic" in e for e in shelf.featured_errors(products)))

    def test_open_now_counts_come_from_status(self):
        # Building products have a url too, so "open now" must count by status, never by url.
        for page in ("apps.html", "open.html", "games.html", "jadefall.html"):
            with open(os.path.join(HERE, page), encoding="utf-8") as f:
                src = f.read()
            m = re.search(r"var live = \w+\.filter\(function \((\w)\) \{ return ([^;]+); \}\)", src)
            self.assertIsNotNone(m, page + ": live counter not found")
            self.assertEqual(m.group(2), '%s.status !== "dev"' % m.group(1), page)

    def test_probe_reads_founding_pages(self):
        cases = {
            "STATUS — Founding — founded 2026-11-24": True,
            "Founding — initialized, first release in preparation": True,
            "Status Flagship — in founding, curriculum canon in build.": True,
            "狀態 — 創建中": True,
            "STATUS — Hub v1 live · the door is open": False,
        }
        for text, founding in cases.items():
            self.assertEqual(bool(shelf.FOUNDING.search(text)), founding, text)

    # ---- Dawn Games hub (2026-12-07): games inside Dawn apps -------------------------
    def _openmusic(self, products):
        return [p for p in products if p["slug"] == "openmusic"][0]

    def test_song_beat_is_on_the_games_page(self):
        products = shelf.load()
        self.assertTrue(self._openmusic(products).get("games"), "OpenMusic must own Song Beat in products.json")
        with open(os.path.join(HERE, "games.html"), encoding="utf-8") as f:
            src = f.read()
        block = re.search(r"var APP_GAMES = \[(.*?)\];", src, re.S)
        self.assertIsNotNone(block, "games.html lost its APP_GAMES block")
        self.assertIn('en:"Song Beat"', block.group(1))
        self.assertIn('id="grid-appgames"', src)

    def test_song_beat_card_deep_links_into_the_game(self):
        # OpenMusic's `?game=songbeat` deep link (openmusic src/lib/services/game-deep-link.ts,
        # GAME_LINKS) opens Now Playing on Song Beat with focus lock on. Drop the param and the
        # hub card silently falls back to "open the app and find the game yourself".
        products = shelf.load()
        url = self._openmusic(products)["games"][0]["url"]
        self.assertEqual(url, "https://openmusic.dawnstudio.app/?game=songbeat")
        with open(os.path.join(HERE, "games.html"), encoding="utf-8") as f:
            self.assertIn("openmusic.dawnstudio.app/?game=songbeat", f.read())

    def test_app_game_edit_without_build_fails_the_gate(self):
        products = shelf.load()
        self._openmusic(products)["games"][0]["descEn"] = "changed"
        self.assertEqual(self.gate(products)[0], 1)

    def test_app_game_missing_field_fails(self):
        products = shelf.load()
        del self._openmusic(products)["games"][0]["howEn"]
        self.assertTrue(any("games/songbeat: missing howEn" in e for e in shelf.validate(products)))

    def test_app_game_must_open_inside_its_host(self):
        products = shelf.load()
        self._openmusic(products)["games"][0]["url"] = "https://elsewhere.dawnstudio.app/"
        self.assertTrue(any("must open inside its host" in e for e in shelf.validate(products)))

    def test_app_games_are_not_jadefall_lines(self):
        # check-jadefall-series.py demands a JadeFall title of every shelf == "game" row;
        # an in-app game must never become such a row.
        products = shelf.load()
        self.assertFalse(any(p["slug"] == "songbeat" for p in products))
        self.assertEqual(len(shelf.games(products)), sum(1 for p in products if p["shelf"] == "game" and p["status"] != "gelled"))

    def test_games_page_makes_no_forever_promise(self):
        # Monetisation of games is OPEN (dawn-games-hub grilling): the hub must not promise
        # games are free forever until Hector rules.
        with open(os.path.join(HERE, "games.html"), encoding="utf-8") as f:
            low = f.read().lower()
        for phrase in ("free forever", "forever free", "永久免費", "永遠免費"):
            self.assertNotIn(phrase, low)


if __name__ == "__main__":
    unittest.main(verbosity=2)
