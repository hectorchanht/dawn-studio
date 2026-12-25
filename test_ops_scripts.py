#!/usr/bin/env python3
"""Seam tests for scripts/cf-free-vercel-hostnames.sh - the one script here that deletes live DNS.

The real script runs unmodified; `curl` is a fake first on PATH that serves a DNS zone from a JSON
file and logs every request. No network, no token. Needs bash and jq (both on ubuntu-latest).

Run: python3 -m unittest test_ops_scripts -v
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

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


def rec(id, content, name=HOST, type="CNAME"):
    return {"id": id, "name": name, "type": type, "content": content, "proxied": False, "ttl": 1}


@unittest.skipUnless(shutil.which("jq") and shutil.which("bash"), "needs bash and jq")
class FreeVercelHostnames(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="dawn-dns-test-")
        self.addCleanup(shutil.rmtree, self.tmp, True)
        curl = os.path.join(self.tmp, "curl")
        with open(curl, "w") as f:
            f.write(FAKE_CURL % sys.executable)
        os.chmod(curl, 0o755)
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


if __name__ == "__main__":
    unittest.main()
