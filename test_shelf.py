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
        for page in list(shelf.TARGETS) + ["products.json", "llms.txt"]:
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
            f.write(src.replace('status:"live"', 'status:"landing"', 1))
        code, out = self.gate()
        self.assertEqual(code, 1)
        self.assertIn("apps.html: product list drifted", out)

    def test_app_missing_from_llms_txt_fails_then_build_restores_it(self):
        path = os.path.join(self.tmp, "llms.txt")
        with open(path, encoding="utf-8") as f:
            src = f.read()
        with open(path, "w", encoding="utf-8") as f:
            f.write(re.sub(r"- \[OpenLaw\].*\n", "", src))
        code, out = self.gate()
        self.assertEqual(code, 1)
        self.assertIn("llms.txt: product list drifted", out)
        self.assertEqual(shelf.build(shelf.load()), ["llms.txt"])
        with open(path, encoding="utf-8") as f:
            self.assertEqual(f.read(), src)

    def test_registry_change_without_build_fails_then_set_fixes(self):
        products = shelf.load()
        with open(os.path.join(self.tmp, "index.html"), encoding="utf-8") as f:
            featured = set(re.findall(r'data-product="([a-z0-9-]+)"', f.read()))
        slug = next(p["slug"] for p in products
                    if p["shelf"] == "open" and p["status"] == "live" and p["slug"] not in featured and shelf.logo_of(p))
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
        self.assertIn('status:"landing"', line)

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
        # Building products have a url too, and a landing is not open, so "open now" counts status === "live" only.
        for page in ("apps.html", "open.html", "games.html", "jadefall.html"):
            with open(os.path.join(HERE, page), encoding="utf-8") as f:
                src = f.read()
            m = re.search(r"var live = \w+\.filter\(function \((\w)\) \{ return ([^;]+); \}\)", src)
            if m:
                self.assertEqual(m.group(2), '%s.status === "live"' % m.group(1), page)
                continue
            # T30: filtered shelves count "open now" inside applyFilter, over the visible cards
            m = re.search(r"if \((\w+(?:\[\w+\])+)\.status !== \"dev\"\) live\+\+", src)
            self.assertIsNotNone(m, page + ": live counter not found")
            self.assertNotIn("url) live++", src, page)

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

    def test_finished_live_init_step_is_not_founding(self):
        self.assertFalse(shelf.FOUNDING.search("ROADMAP v0 live-init + Deed of the Day slice (done) Deed-template canon"))
        self.assertTrue(shelf.FOUNDING.search("ROADMAP v0 live-init + template index slice (this page) First 12 templates"))

    def test_probe_reads_released_pages(self):
        cases = {
            "Status v0 is live: one read API and one MCP server": True,
            "STATUS — v0 live — 2026-12-06": True,
            "STATUS — v1.2 live": True,
            "STATUS — First release — Japanese readings work now": True,
            "Status: Daily loop live 2026-12-31.": True,
            "Status: Halls 1 to 6 are open (2026-12-31), which completes v0.": True,
            "Status: Open to everyone.": True,
            "v1 live — living articles + RSS": True,
            "Three halls live": True,
            "STATUS — Founding — founded 2026-11-24": False,
            "STATUS · Live-initialized 2026-11-25.": False,
            "Status The recordings are not made yet. Watch live matches elsewhere.": False,
            "Status The reader is not live yet": False,
            "Status The reader will be live in May": False,
            "the status above is our own registry entry, read live in your browser": False,
            "Status Turn 1 v1 shipped: the engine ranks our own lookups": False,
        }
        for text, released in cases.items():
            self.assertEqual(bool(shelf.RELEASED.search(text)), released, text)

    def _probe(self, text, **entry):
        page = "<html><body>%s%s</body></html>" % (text, " filler" * 300)
        real, shelf.fetch = shelf.fetch, lambda url: (200, page)
        try:
            return shelf.probe_one(dict({"slug": "x", "url": "https://x.test/"}, **entry))[1]
        finally:
            shelf.fetch = real

    def test_building_entry_whose_page_is_live_fails_the_probe(self):
        said = "Status v0 is live: one read API."
        self.assertEqual(self._probe(said, status="building"), "FAIL")
        self.assertEqual(self._probe(said, status="live"), "OK")
        self.assertEqual(self._probe(said, status="building", statusWhy="only our own blog runs on it"), "NOTE")
        self.assertEqual(self._probe("A new thing.", status="building"), "NOTE")
        self.assertEqual(self._probe("Status — Founding", status="live"), "FAIL")

    def test_status_why_only_explains_a_building_entry(self):
        products = shelf.load()
        p = next(p for p in products if p["status"] == "live")
        p["statusWhy"] = "left behind"
        self.assertTrue(any("statusWhy" in e for e in shelf.validate(products)))
        # Promoting an entry through `set` drops the reason it was held back for.
        held = next(p for p in shelf.load() if p.get("statusWhy"))
        with redirect_stdout(io.StringIO()):
            self.assertEqual(shelf.main(["set", held["slug"], "status=live"]), 0)
        self.assertNotIn("statusWhy", next(p for p in shelf.load() if p["slug"] == held["slug"]))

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

    def test_copy_counts_the_games_the_registry_holds(self):
        # "Thirteen games, twelve live" is typed in page copy; adding a game must fail here until the words follow.
        en = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split()
        zh = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"] + ["十" + c for c in "一二三四五六七八九"] + ["二十"]
        games = [p for p in shelf.load() if p["shelf"] == "game" and p["status"] != "gelled"]
        total, live = len(games), sum(1 for p in games if p["status"] == "live")
        said = {}
        for page in ("games.html", "jadefall.html", "treasures.html", "llms.txt"):
            with open(os.path.join(HERE, page), encoding="utf-8") as f:
                text = f.read()
            for word in re.findall(r"\b(%s) (?:games|lines|doors)\b" % "|".join(en[2:]), text, re.I):
                said.setdefault((page, "total"), set()).add(en.index(word.lower()))
            for word in re.findall(r"\b(%s)(?: JadeFall lines are)? live on their own sites" % "|".join(en[2:]), text, re.I):
                said.setdefault((page, "live"), set()).add(en.index(word.lower()))
            for word in re.findall(r"([一二三四五六七八九十]{2,})(?:款遊戲|隻遊戲|道門|條線(?!喺))", text):
                said.setdefault((page, "total"), set()).add(zh.index(word))
            for word in re.findall(r"([一二三四五六七八九十]{2,})條線喺自己個站上線", text):
                said.setdefault((page, "live"), set()).add(zh.index(word))
        self.assertGreaterEqual(len(said), 6)
        for (page, kind), got in said.items():
            self.assertEqual(got, {total if kind == "total" else live}, "%s: %s count in the copy" % (page, kind))


if __name__ == "__main__":
    unittest.main(verbosity=2)
