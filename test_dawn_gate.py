#!/usr/bin/env python3
"""Seam tests for the Dawn Gate (.github/dawn-gate/check.py).

Pins both sides of the internal-markdown rule:
- approved public product documents (changelog.md, pricing.md) pass;
- any other non-README markdown still FAILS the gate.
If the allowlist is widened by accident or the ban is dropped, this fails.

Run: python3 test_dawn_gate.py
"""
import contextlib
import importlib.util
import io
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
CHECK = os.path.join(ROOT, "." + "github", "dawn-gate", "check.py")

spec = importlib.util.spec_from_file_location("dawn_gate_check", CHECK)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


def run_gate(root):
    out = io.StringIO()
    old_argv = sys.argv
    sys.argv = ["check.py", root]
    try:
        with contextlib.redirect_stdout(out):
            code = gate.main()
    finally:
        sys.argv = old_argv
    return code, out.getvalue()


def tree(files):
    d = tempfile.TemporaryDirectory()
    for rel in files:
        path = os.path.join(d.name, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.write("x\n")
    return d


class DawnGateMarkdown(unittest.TestCase):
    def test_approved_public_documents_pass(self):
        with tree(["index.html", "README.md", "changelog.md", "pricing.md"]) as d:
            code, out = run_gate(d)
            self.assertEqual(code, 0, out)

    def test_unapproved_markdown_fails(self):
        with tree(["index.html", "pricing.md", "notes.md"]) as d:
            code, out = run_gate(d)
            self.assertEqual(code, 1, out)
            self.assertIn("internal markdown: notes.md", out)
            self.assertNotIn("pricing.md", out)

    def test_unapproved_nested_markdown_fails(self):
        with tree(["docs/PLAN.md"]) as d:
            code, out = run_gate(d)
            self.assertEqual(code, 1, out)
            self.assertIn("internal markdown: docs/PLAN.md", out)

    def test_allowlist_is_exactly_the_approved_documents(self):
        # Widening this list is a deliberate decision: update this test with it.
        self.assertEqual(sorted(gate.EXTRA_ALLOWED_MD), ["changelog.md", "pricing.md"])

    def test_this_repo_is_clean(self):
        if os.path.isdir(os.path.join(ROOT, ".claude")):
            self.skipTest("local checkout carries .claude/ (not in git); CI checks the clean tree")
        code, out = run_gate(ROOT)
        self.assertEqual(code, 0, out)


if __name__ == "__main__":
    unittest.main(verbosity=2)
