#!/usr/bin/env python3
"""Drift tests: what this repo says about itself (READMEs, workflow comments, config, llms.txt)
against what the files do. First drift sweep, 2026-12-22.

A test marked @drift is a claim that is wrong today and reported, not fixed. It does not fail the
run. The day the claim is fixed the run goes red with "unexpected success": delete the @drift line,
and the claim is guarded from then on. Never add @drift to a test that used to pass.

Run: python3 -m unittest test_repo_claims -v
"""
import glob
import importlib.util
import json
import os
import re
import subprocess
import tomllib
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
drift = unittest.expectedFailure


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def files(*patterns):
    return sorted(os.path.relpath(p, ROOT) for pat in patterns
                  for p in glob.glob(os.path.join(ROOT, pat), recursive=True))


def workflow(name):
    return read(".github/workflows/%s.yml" % name)


SCRIPT = re.compile(r"\b(?:node|python3) ((?:\.github/|[\w-])[\w./-]*\.(?:js|mjs|py))")


class Readme(unittest.TestCase):
    def test_every_script_the_docs_and_workflows_run_exists(self):
        docs = files("README.md", "lib/README.md", "chrome/README.md", "thorn/README.md", ".github/workflows/*.yml")
        named = {(d, s) for d in docs for s in SCRIPT.findall(read(d))}
        self.assertGreater(len(named), 20, "the script pattern no longer matches the docs")
        self.assertEqual([x for x in sorted(named) if not os.path.isfile(os.path.join(ROOT, x[1]))], [])

    @drift
    def test_readme_gives_one_answer_on_whether_a_push_deploys(self):
        text = read("README.md")
        self.assertFalse("pushing this repo does not deploy" in text and "on every push to `main`" in text)


class Ci(unittest.TestCase):
    @drift
    def test_lib_readme_checks_said_to_run_in_dawn_gate_do(self):
        line = next(l for l in read("lib/README.md").splitlines() if l.startswith("Check: "))
        self.assertIn("all run in the dawn-gate workflow", line)
        self.assertEqual([s for s in SCRIPT.findall(line) if s not in workflow("dawn-gate")], [])

    @drift
    def test_every_test_file_runs_in_a_workflow(self):
        ci = "".join(read(f) for f in files(".github/workflows/*.yml"))
        tests = files("test_*.py", "test_*.js", "lib/**/*.test.js", "workers/**/*.test.mjs")
        self.assertGreater(len(tests), 15)
        runs = lambda t: t in ci or (t.endswith(".py") and re.search(r"unittest[^\n]*\b%s\b" % t[:-3], ci))
        self.assertEqual([t for t in tests if not runs(t)], [])

    @drift
    def test_shelf_probe_runs_again_when_any_script_it_uses_changes(self):
        text = workflow("shelf-probe")
        paths = [p.strip() for p in re.search(r"paths: \[([^\]]+)\]", text).group(1).split(",")]
        covered = lambda s: any(s == p or (p.endswith("/**") and s.startswith(p[:-2])) for p in paths)
        self.assertEqual([s for s in SCRIPT.findall(text) if not covered(s)], [])


class Config(unittest.TestCase):
    @drift
    def test_admin_worker_route_is_a_route_not_a_variable(self):
        # In TOML every key after [vars] belongs to [vars], so wrangler never sees a route placed there.
        cfg = tomllib.loads(read("workers/dawn-admin/wrangler.toml"))
        self.assertNotIn("routes", cfg.get("vars", {}))
        self.assertTrue(cfg.get("routes"))

    def test_the_two_agent_catalogs_stay_identical(self):
        self.assertEqual(read(".well-known/ai-catalog.json"), read(".well-known/ard.json"))

    @drift
    def test_public_markdown_is_approved_at_the_root_only(self):
        # check.py says "changelog.md (repo root)"; it compares the file name only.
        spec = importlib.util.spec_from_file_location("gate", os.path.join(ROOT, ".github/dawn-gate/check.py"))
        gate = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(gate)
        self.assertTrue(gate.md_allowed("changelog.md"))
        self.assertFalse(gate.md_allowed("notes/changelog.md"))


class PublicWords(unittest.TestCase):
    @drift
    def test_privacy_page_names_the_analytics_service_the_pages_send_to(self):
        senders = [p for p in files("*.html", "blog/*.html") if "i.posthog.com" in read(p)]
        words = re.sub(r"<!--.*?-->|<(script|style)\b.*?</\1>", "", read("privacy.html"), flags=re.S)
        self.assertTrue(not senders or "PostHog" in words, "%d pages send to PostHog" % len(senders))

    @drift
    def test_llms_txt_tells_the_realufo_story_with_the_posts_own_number(self):
        post = next(p for p in json.loads(read("blog/posts.json"))["posts"] if p["slug"] == "hackathon")
        days = re.search(r"in (\d+) days", post["title"]["en"]).group(1)
        self.assertEqual(re.search(r"RealUFO was rebuilt in (\d+) days", read("llms.txt")).group(1), days)

    def test_every_game_is_listed_under_focus_lock_consumers_or_pending(self):
        line = next(l for l in read("lib/README.md").splitlines() if l.startswith("Consumers: "))
        games = [p["slug"] for p in json.loads(read("products.json"))["products"] if p["shelf"] == "game"]
        self.assertEqual([g for g in games if g not in line], [])


class Rulings(unittest.TestCase):
    """Hector's rulings about the pages. Never @drift these: a red one is a regression, not a known gap."""

    def test_heatmap_shows_all_years_since_2020(self):
        # Ruling 2026-11-24 (commit d02589b): ALL years (2020 to now), not just last year.
        # The checks live in test_page_scripts.js, which no workflow step runs itself; this puts them in CI.
        out = subprocess.run(["node", os.path.join(ROOT, "test_page_scripts.js")],
                             capture_output=True, text=True, timeout=60)
        lines = out.stdout.splitlines()
        for name in ("ruling 2026-11-24: heatmap offers every year from 2020 to now (live)",
                     "ruling 2026-11-24: heatmap offers every year from 2020 (built-in snapshot)"):
            self.assertIn("ok   " + name, lines, out.stdout + out.stderr)


if __name__ == "__main__":
    unittest.main()
