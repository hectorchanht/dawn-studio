#!/usr/bin/env python3
"""Seam tests for the scripts here that act outside this repo's files, or are needed when all else is lost:

- scripts/cf-free-vercel-hostnames.sh, which deletes live DNS (FreeVercelHostnames)
- workers/dawn-admin/schema.sql, which every admin deploy runs on the live D1 database (AdminSchema)
- seed/shares.py and seed/restore.py, the only way back to the sealed set (KeyCards, SeedRestore)
- lib/dawn-chrome/v1/tools/, which rewrites the pages of other repos (ChromeTools)

The real scripts run unmodified. What they reach for is fake: `curl` and `age` are stand-ins first on PATH,
mirrors are a local HTTP server, Node's fetch answers from this repo. No network, no token, no real key.
Needs bash, jq, git, node and pip (all on ubuntu-latest).

Run: python3 -m unittest test_ops_scripts -v
"""
import glob
import hashlib
import http.server
import itertools
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import threading
import unittest
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(ROOT, "scripts", "cf-free-vercel-hostnames.sh")

FAKE_CURL = r'''#!%s
import json, os, sys
from urllib.parse import urlsplit, parse_qs
path = os.environ["FAKE_DNS"]
with open(path) as f: w = json.load(f)
args = sys.argv[1:]
method = args[args.index("-X") + 1] if "-X" in args else "GET"
url = urlsplit([a for a in args if a.startswith("https://")][0])
q = {k: v[0] for k, v in parse_qs(url.query).items()}
w["log"].append(method + " " + url.path)
parts = url.path.strip("/").split("/")          # client v4 zones [zone dns_records [id]]
out = {"success": True, "result": []}
if len(parts) == 3:
    out["result"] = [{"id": z} for z in w["zones"] if z == q["name"]]
elif method == "DELETE":
    if w.get("refuse_delete"): out = {"success": False, "result": None}
    elif not w.get("ignore_delete"): w["records"] = [r for r in w["records"] if r["id"] != parts[5]]
else:
    out["result"] = [r for r in w["records"] if r["name"] == q["name"]]
with open(path, "w") as f: json.dump(w, f)
print(json.dumps(out))
'''

HOST = "pennyvest.dawnstudio.app"


def temp_dir(case):
    d = tempfile.mkdtemp(prefix="dawn-ops-test-")
    case.addCleanup(shutil.rmtree, d, True)
    return d


def write(path, data, mode=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data if isinstance(data, bytes) else data.encode("utf-8"))
    if mode:
        os.chmod(path, mode)


def read(*parts):
    with open(os.path.join(*parts), encoding="utf-8") as f:
        return f.read()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def rec(id, content, name=HOST, type="CNAME"):
    return {"id": id, "name": name, "type": type, "content": content, "proxied": False, "ttl": 1}


@unittest.skipUnless(shutil.which("jq") and shutil.which("bash"), "needs bash and jq")
class FreeVercelHostnames(unittest.TestCase):
    def setUp(self):
        self.tmp = temp_dir(self)
        write(os.path.join(self.tmp, "curl"), FAKE_CURL % sys.executable, 0o755)
        self.dns = os.path.join(self.tmp, "dns.json")

    def run_script(self, records, *hosts, token="t", **world):
        with open(self.dns, "w") as f:
            json.dump({"zones": ["dawnstudio.app"], "records": records, "log": [], **world}, f)
        env = {k: v for k, v in os.environ.items() if k != "CLOUDFLARE_API_TOKEN"}
        env.update(PATH=self.tmp + os.pathsep + env["PATH"], FAKE_DNS=self.dns)
        if token:
            env["CLOUDFLARE_API_TOKEN"] = token
        r = subprocess.run(["bash", SCRIPT, *hosts], env=env, capture_output=True, text=True, timeout=60)
        with open(self.dns) as f:
            w = json.load(f)
        return r.returncode, r.stdout + r.stderr, [x["id"] for x in w["records"]], w["log"]

    def test_removes_only_vercel_records_of_the_named_host(self):
        code, out, left, _ = self.run_script([
            rec("cname", "cname.vercel-dns.com"), rec("a", "76.76.21.21", type="A"),
            rec("mail", "v=spf1 -all", type="TXT"), rec("pages", "dawn-studio.pages.dev"),
            rec("near-ip", "176.76.21.9", type="A"),
            rec("other", "cname.vercel-dns.com", name="holdr.dawnstudio.app"),
        ], HOST)
        self.assertEqual(code, 0, out)
        self.assertEqual(left, ["mail", "pages", "near-ip", "other"])

    def test_prints_each_record_in_full_before_deleting_it(self):
        _, out, _, _ = self.run_script([rec("cname", "cname.vercel-dns.com")], HOST)
        line = next(l for l in out.splitlines() if "rollback" in l)
        shown = json.loads(line[line.index("{"):])
        self.assertEqual({k: shown[k] for k in ("name", "type", "content", "proxied", "ttl")},
                         {"name": HOST, "type": "CNAME", "content": "cname.vercel-dns.com", "proxied": False, "ttl": 1})

    def test_nothing_to_remove_is_a_clean_no_op(self):
        code, out, left, log = self.run_script([rec("pages", "dawn-studio.pages.dev")], HOST)
        self.assertEqual((code, left), (0, ["pages"]), out)
        self.assertFalse([x for x in log if x.startswith("DELETE")])

    def test_every_host_given_is_processed(self):
        two = "holdr.dawnstudio.app"
        code, out, left, _ = self.run_script(
            [rec("1", "cname.vercel-dns.com"), rec("2", "cname.vercel-dns.com", name=two)], HOST, two)
        self.assertEqual((code, left), (0, []), out)

    def test_zone_the_token_cannot_see_fails(self):
        code, out, _, log = self.run_script([], "x.example.com")
        self.assertEqual(code, 1)
        self.assertIn("zone example.com not visible", out)
        self.assertEqual(len(log), 1)

    def test_a_refused_delete_fails(self):
        code, out, left, _ = self.run_script([rec("cname", "cname.vercel-dns.com")], HOST, refuse_delete=True)
        self.assertNotEqual(code, 0, out)
        self.assertEqual(left, ["cname"])

    def test_a_delete_that_did_not_stick_fails(self):
        code, out, _, _ = self.run_script([rec("cname", "cname.vercel-dns.com")], HOST, ignore_delete=True)
        self.assertEqual(code, 1)
        self.assertIn("still has 1 Vercel record", out)

    def test_no_token_stops_before_any_request(self):
        code, out, _, log = self.run_script([], HOST, token=None)
        self.assertNotEqual(code, 0)
        self.assertIn("CLOUDFLARE_API_TOKEN not set", out)
        self.assertEqual(log, [])


class AdminSchema(unittest.TestCase):
    """dawn-admin-deploy.yml runs schema.sql on the live database at every deploy, so it must never lose a row."""

    def setUp(self):
        with open(os.path.join(ROOT, "workers", "dawn-admin", "schema.sql"), encoding="utf-8") as f:
            self.schema = f.read()
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def tables(self, db):
        return {t: [c[1:] for c in db.execute("PRAGMA table_info(%s)" % t)]
                for (t,) in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}

    def fill(self):
        for table, cols in self.tables(self.db).items():
            names = [c[0] for c in cols]
            self.db.execute("INSERT INTO %s (%s) VALUES (%s)" % (table, ", ".join(names), ", ".join("?" * len(names))), [7] * len(names))

    def rows(self):
        return {t: self.db.execute("SELECT * FROM %s" % t).fetchall() for t in self.tables(self.db)}

    def test_applying_it_again_keeps_every_row(self):
        self.db.executescript(self.schema)
        self.fill()
        before = self.rows()
        self.assertGreaterEqual(len(before), 7)
        self.assertTrue(all(len(r) == 1 for r in before.values()))
        self.db.executescript(self.schema)
        self.assertEqual(self.rows(), before)

    def test_it_applies_over_a_database_older_than_the_sign_in_code(self):
        # magic_tokens before the 6-digit code; the Worker adds the two columns itself on first use.
        self.db.execute("CREATE TABLE magic_tokens (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)")
        self.db.execute("INSERT INTO magic_tokens VALUES ('h', 'a@example.com', 1, NULL)")
        self.db.executescript(self.schema)
        self.assertEqual(self.rows()["magic_tokens"], [("h", "a@example.com", 1, None)])
        fresh = sqlite3.connect(":memory:")
        self.addCleanup(fresh.close)
        fresh.executescript(self.schema)
        with open(os.path.join(ROOT, "workers", "dawn-admin", "src", "index.ts"), encoding="utf-8") as f:
            for alter in re.findall(r"ALTER TABLE magic_tokens ADD COLUMN [^']+", f.read()):
                self.db.execute(alter)
        self.assertEqual(self.tables(self.db)["magic_tokens"], self.tables(fresh)["magic_tokens"])

    def test_the_tables_the_worker_creates_itself_match(self):
        self.db.executescript(self.schema)
        with open(os.path.join(ROOT, "workers", "dawn-admin", "src", "index.ts"), encoding="utf-8") as f:
            own = re.findall(r"`(CREATE TABLE IF NOT EXISTS [^`]+)`", f.read())
        self.assertTrue(own, "the Worker no longer creates tables itself - test needs updating")
        worker = sqlite3.connect(":memory:")
        self.addCleanup(worker.close)
        for sql in own:
            worker.execute(sql)
        want = self.tables(self.db)
        for table, cols in self.tables(worker).items():
            self.assertEqual(cols, want.get(table), table)


class SeedCase(unittest.TestCase):
    """seed/ as `restore.py public` leaves it on a bare machine, with a made-up age key cut into 2-of-3 cards."""

    def setUp(self):
        self.tmp = temp_dir(self)
        self.out = os.path.join(self.tmp, "dawn")
        shutil.copytree(os.path.join(ROOT, "seed"), self.out, ignore=shutil.ignore_patterns("__pycache__"))
        lib = os.path.join(self.tmp, "lib")
        for wheel in glob.glob(os.path.join(self.out, "vendor", "*.whl")):
            with zipfile.ZipFile(wheel) as z:
                z.extractall(lib)
        self.lib = {**os.environ, "PYTHONPATH": lib, "PYTHONDONTWRITEBYTECODE": "1"}
        self.key = subprocess.run(
            [sys.executable, "-c", "import shares; print(shares.key_text(bytes(range(32))))"],
            cwd=self.out, env=self.lib, capture_output=True, text=True, check=True).stdout
        self.keyfile = os.path.join(self.tmp, "age.key")
        write(self.keyfile, "# created: 2026-12-31\n" + self.key)
        self.cards = os.path.join(self.tmp, "cards")

    def shares(self, *args, stdin=""):
        r = subprocess.run([sys.executable, os.path.join(self.out, "shares.py"), *args], input=stdin,
                           env=self.lib, capture_output=True, text=True, timeout=60)
        return r.returncode, r.stdout + r.stderr

    def split(self, *extra, need=2, of=3):
        return self.shares("split", "--key", self.keyfile, "--need", str(need), "--of", str(of), "--out", self.cards, *extra)

    def card_texts(self):
        code, out = self.split()
        self.assertEqual(code, 0, out)
        return [read(self.cards, "card-%d.txt" % n) for n in (1, 2, 3)]

    def combine(self, text):
        """-> (exit code, output, the key written or None)"""
        path = os.path.join(temp_dir(self), "rebuilt.key")
        code, out = self.shares("combine", "--out", path, stdin=text)
        return code, out, read(path) if os.path.exists(path) else None


class KeyCards(SeedCase):
    """seed/shares.py: lose this round trip and the sealed set never opens again."""

    def test_any_two_of_three_cards_rebuild_the_key_in_any_order(self):
        for pair in itertools.permutations(self.card_texts(), 2):
            self.assertEqual(self.combine("\n".join(pair))[2], self.key)

    def test_one_card_opens_nothing_even_when_typed_twice(self):
        first = self.card_texts()[0]
        for text in (first, first + first):
            code, out, key = self.combine(text)
            self.assertEqual((code, key), (1, None), out)
            self.assertIn("1 card(s) given, 2 needed", out)

    def test_cards_typed_by_hand_still_read(self):
        words = [" ".join(l for l in c.splitlines()[5:] if l).upper().split() for c in self.card_texts()[:2]]
        self.assertEqual([len(w) for w in words], [33, 33])
        typed = "\n".join("%d. %s" % (i, w) for card in words for i, w in enumerate(card, 1))
        self.assertEqual(self.combine(typed)[2], self.key)

    def test_a_wrong_or_missing_word_is_refused_and_writes_no_key(self):
        a, b, _ = self.card_texts()
        rows = b.splitlines()
        word = rows[5].split()[0]
        other = "academic" if word != "academic" else "acid"
        for name, row, says in (("misspelt", rows[5].replace(word, "zzzz", 1), "missing or misspelt"),
                                ("missing", rows[5].split(" ", 1)[1], "missing or misspelt"),
                                ("another word of the list", rows[5].replace(word, other, 1), "do not fit together")):
            code, out, key = self.combine("\n".join([a, *rows[:5], row, *rows[6:]]))
            self.assertEqual((code, key), (1, None), name + ": " + out)
            self.assertIn(says, out, name)

    def test_cards_of_two_different_cuts_do_not_mix(self):
        old = self.card_texts()[0]
        shutil.rmtree(self.cards)
        code, out, key = self.combine(old + self.card_texts()[1])
        self.assertEqual((code, key), (1, None), out)
        self.assertIn("do not fit together", out)

    def test_a_cut_that_lets_one_card_open_it_or_can_never_open_is_refused(self):
        for need, of in ((1, 3), (4, 3), (2, 17)):
            code, out = self.split(need=need, of=of)
            self.assertEqual(code, 1, (need, of))
            self.assertIn("one card alone must never open anything", out)
        self.assertFalse(os.path.exists(self.cards))

    def test_a_damaged_key_is_refused_before_cards_exist(self):
        last = self.key.strip()[-1]
        write(self.keyfile, self.key.strip()[:-1] + ("Q" if last != "Q" else "P"))
        code, out = self.split()
        self.assertEqual(code, 1)
        self.assertIn("not a valid age key", out)
        self.assertFalse(os.path.exists(self.cards))

    def test_card_files_are_private_named_and_never_overwritten(self):
        self.assertEqual(self.split("--names", "bank box,friend")[0], 1)  # two names, three cards
        self.assertEqual(self.split("--names", "bank box,home safe,friend")[0], 0)
        first = os.path.join(self.cards, "card-1.txt")
        before = read(first)
        self.assertIn("Holder: bank box", before)
        self.assertNotIn("AGE-SECRET-KEY", before)
        self.assertEqual(os.stat(first).st_mode & 0o777, 0o600)
        self.assertNotEqual(self.split()[0], 0)
        self.assertEqual(read(first), before)


class Mirror(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = self.server.files.get(self.path)
        self.send_response(404 if body is None else 200)
        self.end_headers()
        self.wfile.write(body or b"")

    def log_message(self, *a):
        pass


# Opens the "sealed" parts only with the right key; otherwise leaves with an error as age does.
FAKE_AGE = r"""#!%s
import os, sys
a = sys.argv
with open(a[a.index("-i") + 1]) as f: key = f.read()
data = sys.stdin.buffer.read()
if key != os.environ["RIGHT_KEY"]: sys.exit("age: no identity matched any of the recipients")
with open(a[a.index("-o") + 1], "wb") as f: f.write(data)
"""


@unittest.skipUnless(shutil.which("git"), "needs git")
class SeedRestore(SeedCase):
    """seed/restore.py: wrong bytes are never kept, and the key never stays on the disk."""

    def restore(self, *args, **env):
        r = subprocess.run([sys.executable, os.path.join(self.out, "restore.py"), *args], capture_output=True, text=True,
                           timeout=120, env={**os.environ, "no_proxy": "127.0.0.1", "PYTHONDONTWRITEBYTECODE": "1", **env})
        return r.returncode, r.stdout + r.stderr

    def public(self, files, seed_files, *args):
        """`files` is what the mirrors hold, by URL path; mirrors are /a/, /b/ and by-hash /h/."""
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Mirror)
        srv.files = files
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        base = "http://127.0.0.1:%d/" % srv.server_port
        seed, out = os.path.join(self.tmp, "seed.txt"), os.path.join(temp_dir(self), "got")
        write(seed, "words for people\n" + "".join("file %s %s\n" % (sha(d), n) for n, d in seed_files.items())
              + "mirror path %sa/\nmirror path %sb/\nmirror by-hash %sh/\n" % (base, base, base))
        code, text = self.restore("public", "--seed", seed, "--out", out, *args)
        return code, text, {os.path.relpath(p, out): read(p).encode() for p in glob.glob(out + "/**", recursive=True) if os.path.isfile(p)}

    def test_public_passes_over_wrong_bytes_to_a_mirror_that_has_the_file(self):
        want = {"canon.txt": b"canon", "vendor/x.whl": b"wheel"}
        code, out, got = self.public({"/a/canon.txt": b"tampered", "/b/canon.txt": b"canon",
                                      "/h/%s/raw/" % sha(b"wheel"): b"wheel"}, want)
        self.assertEqual((code, got), (0, want), out)
        self.assertIn("WRONG BYTES", out)

    def test_public_says_which_file_is_lost_and_keeps_no_wrong_copy(self):
        code, out, got = self.public({"/a/canon.txt": b"tampered", "/a/ok.txt": b"ok"}, {"canon.txt": b"canon", "ok.txt": b"ok"})
        self.assertEqual((code, got), (1, {"ok.txt": b"ok"}), out)
        self.assertIn("LOST         canon.txt", out)

    def test_public_every_asks_all_mirrors(self):
        files = {"/a/f": b"x", "/b/f": b"x"}
        self.assertEqual(self.public(files, {"f": b"x"})[1].count("/b/"), 0)
        code, out, _ = self.public(files, {"f": b"x"}, "--every")
        self.assertEqual((code, out.count("/a/"), out.count("/b/"), out.count("/h/")), (0, 1, 1, 1), out)

    def test_a_file_that_is_no_seed_is_refused(self):
        write(os.path.join(self.tmp, "other.txt"), "hello\n")
        code, out = self.restore("public", "--seed", os.path.join(self.tmp, "other.txt"), "--out", os.path.join(self.tmp, "none"))
        self.assertEqual(code, 1)
        self.assertIn("not a Dawn Seed", out)

    # private: a store with one sealed set in two parts, holding a one-commit canon bundle
    def store(self, newest="2026-12-31"):
        src, inner = os.path.join(self.tmp, "src"), os.path.join(self.tmp, "set", "restore-set")
        write(os.path.join(src, "canon.md"), "the canon")
        write(os.path.join(inner, "RESTORE.md"), "read me")
        git = ["git", "-C", src, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
        for args in (["init", "-q", "-b", "main"], ["add", "."], ["commit", "-q", "--no-verify", "-m", "canon"],
                     ["bundle", "create", "-q", os.path.join(inner, "dawn-ai.bundle"), "main"]):
            subprocess.run(git + args, check=True, capture_output=True)
        names = ["RESTORE.md", "dawn-ai.bundle"]
        listing = ""
        for n in names:
            with open(os.path.join(inner, n), "rb") as f:
                listing += "%s  %s\n" % (sha(f.read()), n)
        write(os.path.join(inner, "INVENTORY.sha256"), listing)
        tar = os.path.join(self.tmp, "set.tar.gz")
        with tarfile.open(tar, "w:gz") as t:
            t.add(inner, "restore-set")
        with open(tar, "rb") as f:
            data = f.read()
        store = os.path.join(self.tmp, "store")
        parts = {"restore-set.tar.gz.age.part-aa": data[:100], "restore-set.tar.gz.age.part-ab": data[100:]}
        for n, d in parts.items():
            write(os.path.join(store, "sealed", newest, n), d)
        write(os.path.join(store, "sealed", newest, "SHA256SUMS"), "".join("%s  %s\n" % (sha(d), n) for n, d in parts.items()))
        write(os.path.join(store, "sealed", "2026-01-01", "SHA256SUMS"), "0  an-older-set-that-must-not-be-read\n")
        return store

    def private(self, store, cards, right_key=None):
        fake = os.path.join(self.tmp, "bin")
        write(os.path.join(fake, "age"), FAKE_AGE % sys.executable, 0o755)
        write(os.path.join(self.tmp, "cards.txt"), cards)
        return self.restore("private", "--store", store, "--cards", os.path.join(self.tmp, "cards.txt"), "--out", self.out,
                            PATH=fake + os.pathsep + os.environ["PATH"], RIGHT_KEY=right_key or self.key)

    def assertNothingLeft(self):
        """No key, no opened set, no half-made restore."""
        self.assertFalse(os.path.exists(os.path.join(self.out, "restore-set")))
        self.assertEqual(glob.glob(os.path.join(self.out, ".open-*")), [])

    def test_private_opens_the_newest_set_with_two_cards_and_leaves_no_key(self):
        store, cards = self.store(), self.card_texts()
        code, out = self.private(store, cards[1] + cards[2])
        self.assertEqual(code, 0, out)
        self.assertEqual(read(self.out, "restore-set", "RESTORE.md"), "read me")
        self.assertEqual(read(self.out, "dawn-ai", "canon.md"), "the canon")
        self.assertEqual(glob.glob(os.path.join(self.out, ".open-*")), [])
        # a second run must not write over what was restored
        code, out = self.private(store, cards[0] + cards[1])
        self.assertEqual(code, 1)
        self.assertIn("already exists", out)

    def test_private_stops_on_a_damaged_part_before_asking_for_the_key(self):
        store = self.store()
        write(os.path.join(store, "sealed", "2026-12-31", "restore-set.tar.gz.age.part-ab"), "rot")
        code, out = self.private(store, "no cards at all")
        self.assertEqual(code, 1)
        self.assertIn("part-ab: wrong bytes", out)
        self.assertNothingLeft()

    def test_private_with_too_few_cards_or_the_key_of_another_set_opens_nothing(self):
        store, cards = self.store(), self.card_texts()
        code, out = self.private(store, cards[0])
        self.assertEqual(code, 1)
        self.assertIn("did not rebuild a key", out)
        self.assertNothingLeft()
        code, out = self.private(store, cards[0] + cards[1], right_key="another key")
        self.assertEqual(code, 1)
        self.assertIn("does not open this set", out)
        self.assertNothingLeft()


TOOLS = os.path.join(ROOT, "lib", "dawn-chrome", "v1", "tools")
SITE_PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>OpenTea - tea for all</title>
<link rel="icon" href="/logo.svg">
<style>
:root{--accent:#ffb000;--line:#333}
header{padding:10px}
header .tool{color:red}
.brand{font-weight:700}
footer a{color:gray}
.card{padding:4px}
@media (max-width:600px){footer{padding:4px}.card{padding:2px}}
</style></head>
<body>
<header><a class="brand" href="/"><img src="/logo.svg" alt=""><span>OpenTea</span></a><div class="lang-switch"><button id="en">EN</button></div></header>
<main><p class="card">hello</p></main>
<footer><a href="https://dawnstudio.app/apps">Apps</a> <a href="/brew.html">How to brew</a> <span id="year">2026</span></footer>
<script>document.getElementById('year').textContent='2027';</script>
</body></html>
"""
# Stands in for dawnstudio.app: answers with $COMPONENT, or HTTP 503 when it is empty.
FAKE_FETCH = """import { readFileSync } from 'node:fs';
globalThis.fetch = async () => process.env.COMPONENT
  ? new Response(readFileSync(process.env.COMPONENT)) : new Response('down', { status: 503 });
"""


@unittest.skipUnless(shutil.which("node"), "needs node")
class ChromeTools(unittest.TestCase):
    """The adoption script and the two checks that other Dawn repos run in their own CI."""

    def setUp(self):
        self.tmp = temp_dir(self)
        self.repo = os.path.join(self.tmp, "opentea")
        write(os.path.join(self.repo, "index.html"), SITE_PAGE)
        write(os.path.join(self.repo, ".github", "workflows", "test.yml"), "steps:\n  - run: node test.js\n  - run: echo after\n")
        self.component = os.path.join(ROOT, "lib", "dawn-chrome", "v1", "dawn-chrome.mjs")
        self.fetch = os.path.join(self.tmp, "fetch.mjs")
        write(self.fetch, FAKE_FETCH)

    def run_tool(self, *cmd, component=None):
        env = {**os.environ, "NODE_OPTIONS": "--import=file://" + self.fetch, "COMPONENT": self.component if component is None else component}
        r = subprocess.run(cmd, cwd=self.repo, env=env, capture_output=True, text=True, timeout=60)
        return r.returncode, r.stdout + r.stderr

    def adopt(self):
        code, out = self.run_tool(sys.executable, os.path.join(TOOLS, "adopt-static.py"), self.repo)
        self.assertEqual(code, 0, out)
        return out

    def check(self, **kw):
        return self.run_tool("node", "scripts/dawn-chrome.mjs", "check", **kw)

    def test_adopting_keeps_the_page_and_drops_only_the_old_chrome(self):
        out = self.adopt()
        page = read(self.repo, "index.html")
        for kept in ('<p class="card">hello</p>', ".card{padding:4px}", "@media (max-width:600px){.card{padding:2px}}",
                     ".dawn-header .tool{color:red}", '<button id="en">EN</button>', 'href="/brew.html"'):
            self.assertIn(kept, page)
        for gone in ("\nheader{", ".brand{", "\nfooter a{"):
            self.assertNotIn(gone, page)
        self.assertEqual((page.count("<header"), page.count("<footer")), (1, 1))
        self.assertIn("WARN: id year removed but still referenced in index.html", out)
        config = json.loads(read(self.repo, "dawn-chrome.json"))
        self.assertEqual((config["brand"]["name"], config["accent"]), ("OpenTea", "#ffb000"))
        self.assertEqual(config["footer"]["links"], [{"href": "/brew.html", "label": "How to brew"}])

    def test_adopting_twice_changes_nothing_more(self):
        self.adopt()
        files = ("index.html", "dawn-chrome.json", ".github/workflows/test.yml")
        before = [read(self.repo, f) for f in files]
        self.adopt()
        self.assertEqual([read(self.repo, f) for f in files], before)
        self.assertEqual(before[2].count("dawn-chrome.mjs check"), 1)
        self.assertLess(before[2].index("dawn-chrome.mjs check"), before[2].index("echo after"))

    def test_the_check_it_installs_sees_an_edit_by_hand(self):
        self.adopt()
        self.assertEqual(self.check()[0], 0)
        page = read(self.repo, "index.html")
        write(os.path.join(self.repo, "index.html"), page.replace("How to brew", "Brew it"))
        code, out = self.check()
        self.assertEqual(code, 1)
        self.assertIn("DRIFT", out)

    def test_the_check_never_passes_when_the_component_is_down_or_did_not_run(self):
        self.adopt()
        code, out = self.check(component="")
        self.assertEqual(code, 1)
        self.assertIn("HTTP 503", out)
        empty = os.path.join(self.tmp, "empty.mjs")
        write(empty, "// an HTML error page or an empty file would also exit 0\n")
        code, out = self.check(component=empty)
        self.assertEqual(code, 1)
        self.assertIn("component did not run", out)

    def test_the_built_app_check_wants_the_style_in_the_shell_and_the_footer_in_the_bundle(self):
        make = ("import fs from 'node:fs'; const c = await import('file://' + process.env.COMPONENT);"
                "const cfg = { brand: { name: 'OpenTea', href: '/' } };"
                "console.log(JSON.stringify(['<!--dawn-chrome:style-->' + c.renderStyle(cfg) + '<!--/dawn-chrome:style-->', c.renderFooter(cfg)]));")
        code, out = self.run_tool("node", "--input-type=module", "-e", make)
        self.assertEqual(code, 0, out)
        style, footer = json.loads(out)
        spa = ("node", os.path.join(TOOLS, "dawn-chrome-spa-check.mjs"), "dist")

        def build(shell_style, bundle):
            write(os.path.join(self.repo, "dist", "index.html"), "<head>%s</head><script type=\"module\" src=\"/a.js\"></script>" % shell_style)
            write(os.path.join(self.repo, "dist", "a.js"), bundle)
            return self.run_tool(*spa)
        code, out = build(style, footer)
        self.assertEqual(code, 0, out)
        self.assertEqual(build("", footer)[0], 1)
        self.assertEqual(build(style, "console.log(1)")[0], 1)


if __name__ == "__main__":
    unittest.main()
