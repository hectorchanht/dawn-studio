#!/usr/bin/env python3
"""Seam tests for openblog.py (OpenBlog v0). Each test fails if its seam breaks.
Run: python3 -m unittest test_openblog -v   (standard library only; CI runs it in dawn-gate)."""
import functools, http.server, json, os, re, shutil, tempfile, threading, unittest

import openblog as ob

HERE = os.path.dirname(os.path.abspath(__file__))
LANG_TEXT = {"en": "Hello world", "yue": "你好世界（粵）", "cmn": "你好世界", "cmns": "你好世界简"}


def fill_draft(root, slug):
    """Stand-in for the human/AI writing step: replace every TODO with real text."""
    jp = os.path.join(root, "blog", "drafts", slug + ".json")
    hp = os.path.join(root, "blog", "drafts", slug + ".html")
    e = json.load(open(jp, encoding="utf-8"))
    e["title"] = {l: "%s title" % LANG_TEXT[l] for l in ob.LANGS}
    e["summary"] = {l: "%s summary" % LANG_TEXT[l] for l in ob.LANGS}
    ob.save_json(jp, e)
    html = open(hp, encoding="utf-8").read()
    for l in ob.LANGS:
        html = re.sub(r'(<h1 class="i18n-%s"[^>]*>)TODO' % l, r"\g<1>" + e["title"][l], html)
        html = re.sub(r'(<div class="prose i18n-%s"[^>]*>\s*<p>)TODO' % l, r"\g<1>" + LANG_TEXT[l], html)
    html = html.replace("TODO", "Test post")
    open(hp, "w", encoding="utf-8").write(html)


class Repo(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="openblog-test-")
        for f in ("blog.html", "sitemap.xml", "llms.txt", "og.png", ".gitignore", "dawn-chrome.json"):
            shutil.copy(os.path.join(HERE, f), self.root)
        shutil.copytree(os.path.join(HERE, "blog"), os.path.join(self.root, "blog"),
                        ignore=shutil.ignore_patterns("drafts"))

    def tearDown(self):
        shutil.rmtree(self.root)

    def path(self, *parts):
        return os.path.join(self.root, *parts)

    def errs(self):
        return ob.check(self.root)

    def draft_ready(self, slug="hello-openblog"):
        # far future: the fixture must stay the newest post whatever the real blog publishes
        ob.new(self.root, slug, "2099-01-01", None)
        fill_draft(self.root, slug)
        return slug


class TestRealTree(unittest.TestCase):
    def test_repo_passes_gate(self):
        self.assertEqual(ob.check(HERE), [])

    def test_index_and_sitemap_are_generated_not_hand_edited(self):
        rendered = ob.render(HERE, ob.load_registry(HERE)["posts"])
        for rel, text in rendered.items():
            self.assertEqual(open(os.path.join(HERE, rel), encoding="utf-8").read(), text, rel)


class TestPipeline(Repo):
    def test_edit_review_publish_end_to_end(self):
        slug = self.draft_ready()
        self.assertFalse(os.path.exists(self.path("blog", slug + ".html")), "draft must not be public")
        self.assertEqual(ob.review(self.root, slug)["status"], "review")
        ob.publish(self.root, slug, "Hector", today="2026-12-06")
        self.assertEqual(self.errs(), [])
        html = open(self.path("blog", slug + ".html"), encoding="utf-8").read()
        self.assertNotIn("noindex", html)
        self.assertIn('href="/blog/%s"' % slug, open(self.path("blog.html"), encoding="utf-8").read())
        self.assertIn("<loc>https://dawnstudio.app/blog/%s</loc>" % slug, open(self.path("sitemap.xml"), encoding="utf-8").read())
        self.assertIn("(https://dawnstudio.app/blog/%s)" % slug, open(self.path("llms.txt"), encoding="utf-8").read())
        reg = ob.load_registry(self.root)["posts"]
        self.assertEqual((reg[0]["slug"], reg[0]["approvedBy"], reg[0]["status"]), (slug, "Hector", "published"))
        self.assertFalse(os.path.exists(self.path("blog", "drafts", slug + ".html")))
        # newest post leads the index
        first = re.search(r'<article class="entry">.*?href="/blog/([^"]+)"', open(self.path("blog.html"), encoding="utf-8").read(), re.S)
        self.assertEqual(first.group(1), slug)

    def test_review_rejects_unfinished_draft(self):
        ob.new(self.root, "half-done", "2026-12-06", None)
        with self.assertRaises(ob.Fail) as cm:
            ob.review(self.root, "half-done")
        self.assertIn("TODO", str(cm.exception))

    def test_publish_requires_review(self):
        slug = self.draft_ready()
        with self.assertRaises(ob.Fail):
            ob.publish(self.root, slug, "Hector")

    def test_publish_requires_a_human_approver(self):
        slug = self.draft_ready()
        ob.review(self.root, slug)
        with self.assertRaises(ob.Fail):
            ob.publish(self.root, slug, "  ")

    def test_edit_after_review_needs_new_review(self):
        slug = self.draft_ready()
        ob.review(self.root, slug)
        with open(self.path("blog", "drafts", slug + ".html"), "a", encoding="utf-8") as f:
            f.write("<!-- late edit -->")
        with self.assertRaises(ob.Fail) as cm:
            ob.publish(self.root, slug, "Hector")
        self.assertIn("changed after review", str(cm.exception))

    def test_h1_must_match_index_title(self):
        slug = self.draft_ready()
        jp = self.path("blog", "drafts", slug + ".json")
        e = json.load(open(jp, encoding="utf-8"))
        e["title"]["cmns"] = "另一个标题"
        ob.save_json(jp, e)
        with self.assertRaises(ob.Fail):
            ob.review(self.root, slug)

    def test_duplicate_slug_refused(self):
        with self.assertRaises(ob.Fail):
            ob.new(self.root, "hackathon", "2026-12-06", None)


class TestSingleLanguage(Repo):
    """A post Hector wrote in one language ships without an invented translation."""
    SLUG = "one-language"

    def draft(self, lang="en"):
        ob.new(self.root, self.SLUG, "2099-01-01", None, lang)
        fill_draft(self.root, self.SLUG)
        f = self.path("blog", "drafts", self.SLUG + ".html")
        html = open(f, encoding="utf-8").read().replace("<h1>Test post</h1>", "<h1>%s title</h1>" % LANG_TEXT[lang])
        open(f, "w", encoding="utf-8").write(html)

    def page(self):
        return open(self.path("blog", self.SLUG + ".html"), encoding="utf-8").read()

    def test_english_only_from_new_to_publish(self):
        self.draft()
        ob.review(self.root, self.SLUG)
        ob.publish(self.root, self.SLUG, "Hector", today="2099-01-01")
        self.assertEqual(self.errs(), [])
        html = self.page()
        self.assertIn('<html data-theme="dark" lang="en"', html)
        self.assertIn('data-langs="en"', html)
        self.assertNotIn("data-lang=", html)
        cfg = json.load(open(self.path("dawn-chrome.json"), encoding="utf-8"))
        self.assertIn("blog/%s.html" % self.SLUG, cfg["exclude"])
        self.assertIn("blog/%s.html" % self.SLUG, [x["path"] for x in cfg["pages"] if isinstance(x, dict)])
        card = open(self.path("blog.html"), encoding="utf-8").read().split("</article>")[0]
        self.assertIn("睇文（英文）→", card)

    def test_next_four_language_draft_does_not_copy_a_single_language_page(self):
        self.draft()
        ob.review(self.root, self.SLUG)
        ob.publish(self.root, self.SLUG, "Hector", today="2099-01-01")
        ob.new(self.root, "next-post", "2099-01-02", None)
        html = open(self.path("blog", "drafts", "next-post.html"), encoding="utf-8").read()
        for l in ob.LANGS:
            self.assertIn('data-lang="%s"' % l, html)
        self.assertIn('data-langs="en,yue,cmn,cmns"', html)

    def test_dead_switch_and_wrong_html_lang_are_caught(self):
        f = self.path("blog", "the-two-minute-window.html")
        s = open(f, encoding="utf-8").read()
        open(f, "w", encoding="utf-8").write(s.replace(' lang="en"', ' lang="zh-Hant"', 1).replace(
            "<article>", '<button type="button" data-lang="yue">粵語</button><article>', 1))
        errs = " ".join(self.errs())
        self.assertIn("<html lang> is not en", errs)
        self.assertIn("switch nothing", errs)

    def test_h1_must_match_index_title(self):
        self.draft()
        f = self.path("blog", "drafts", self.SLUG + ".html")
        s = open(f, encoding="utf-8").read()
        open(f, "w", encoding="utf-8").write(s.replace("<h1>", "<h1>Other ", 1))
        with self.assertRaises(ob.Fail):
            ob.review(self.root, self.SLUG)


class TestPublishedText(unittest.TestCase):
    """Posts whose page was replaced by hand once: the highlighted core phrase must survive a rebuild."""
    def test_core_phrases_stay_highlighted(self):
        for slug, phrase in (("the-revenge-of-the-nam-yeung", "希望我依個諗樣都可以早日成功。"),
                             ("the-two-minute-window", "The deal was never about the price. It was about a two-minute window.")):
            html = open(os.path.join(HERE, "blog", slug + ".html"), encoding="utf-8").read()
            self.assertRegex(html, r'<p class="core-phrase"[^>]*><mark>%s</mark></p>' % re.escape(phrase))


class TestGate(Repo):
    def test_hand_edited_index_is_caught(self):
        s = open(self.path("blog.html"), encoding="utf-8").read().replace("Never cap the sessions</a>", "Never cap</a>", 1)
        open(self.path("blog.html"), "w", encoding="utf-8").write(s)
        self.assertTrue(any("blog.html: generated block is stale" in e for e in self.errs()))

    def test_missing_markers_are_caught(self):
        s = open(self.path("sitemap.xml"), encoding="utf-8").read().replace(ob.MAP_END, "")
        open(self.path("sitemap.xml"), "w", encoding="utf-8").write(s)
        self.assertTrue(any("sitemap.xml" in e for e in self.errs()))

    def test_hand_added_sitemap_entry_is_caught(self):
        s = open(self.path("sitemap.xml"), encoding="utf-8").read()
        extra = "<url><loc>%s/blog/hackathon</loc></url></urlset>" % ob.BASE
        open(self.path("sitemap.xml"), "w", encoding="utf-8").write(s.replace("</urlset>", extra))
        self.assertTrue(any("hackathon is listed 2 times" in e for e in self.errs()))

    def test_post_outside_registry_is_caught(self):
        shutil.copy(self.path("blog", "hackathon.html"), self.path("blog", "sneaky.html"))
        self.assertTrue(any("sneaky.html: not in blog/posts.json" in e for e in self.errs()))

    def test_registry_post_without_file_is_caught(self):
        os.remove(self.path("blog", "hackathon.html"))
        self.assertTrue(any("blog/hackathon.html does not exist" in e for e in self.errs()))

    def test_date_drift_between_index_and_post_is_caught(self):
        reg = ob.load_registry(self.root)
        next(x for x in reg["posts"] if x["slug"] == "hackathon")["date"] = "2026-10-05"
        ob.save_json(self.path("blog", "posts.json"), reg)
        ob.build(self.root)
        self.assertTrue(any("differs from registry date" in e for e in self.errs()))

    def test_wrong_card_image_type_is_caught(self):
        f = self.path("blog", "never-cap-the-sessions.html")
        s = open(f, encoding="utf-8").read().replace('og:image:type" content="image/jpeg"', 'og:image:type" content="image/png"')
        open(f, "w", encoding="utf-8").write(s)
        self.assertTrue(any("og:image:type says image/png" in e for e in self.errs()))

    def test_drafts_must_stay_git_ignored(self):
        s = open(self.path(".gitignore"), encoding="utf-8").read().replace("blog/drafts/", "")
        open(self.path(".gitignore"), "w", encoding="utf-8").write(s)
        self.assertTrue(any("blog/drafts/ must be ignored" in e for e in self.errs()))

    def test_draft_status_in_public_registry_is_caught(self):
        reg = ob.load_registry(self.root)
        reg["posts"][0]["status"] = "draft"
        ob.save_json(self.path("blog", "posts.json"), reg)
        self.assertTrue(any("only published posts" in e for e in self.errs()))


class CleanUrls(http.server.SimpleHTTPRequestHandler):
    """Serve like Cloudflare Pages: /blog/x -> blog/x.html."""
    def translate_path(self, path):
        local = super().translate_path(path)
        if not path.endswith("/") and os.path.isfile(local + ".html"):
            return local + ".html"
        return local

    def log_message(self, *a):
        pass


class TestLiveGate(Repo):
    def serve(self):
        handler = functools.partial(CleanUrls, directory=self.root)
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.shutdown)
        return "http://127.0.0.1:%d" % srv.server_address[1]

    def test_verify_passes_on_a_served_copy(self):
        self.assertEqual(ob.verify(self.root, self.serve()), [])

    def test_verify_catches_a_post_that_is_not_served(self):
        base = self.serve()
        os.remove(self.path("blog", "openmusic.html"))
        self.assertTrue(any("openmusic" in e for e in ob.verify(self.root, base)))


if __name__ == "__main__":
    unittest.main()
