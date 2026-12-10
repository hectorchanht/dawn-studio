#!/usr/bin/env python3
"""Fail if any dawnstudio.app page's chrome drifts from the shared Dawn chrome.

The one source is lib/dawn-chrome/v1/dawn-chrome.mjs (props: dawn-chrome.json).
This wrapper keeps the old entry point working; the check itself lives there.
"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parent.parent
sys.exit(subprocess.call(["node", str(root / "lib/dawn-chrome/v1/dawn-chrome.mjs"), "check", str(root)]))
