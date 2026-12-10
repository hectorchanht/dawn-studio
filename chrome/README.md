# Unified chrome — single source

Every dawnstudio.app page's header, footer and chrome CSS come from ONE shared
component: `lib/dawn-chrome/v1/dawn-chrome.mjs` (served to the whole fleet at
https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs). This site's props
(brand, nav, footer links, per-page actions) live in `/dawn-chrome.json`.

Pages carry marker regions (`<!--dawn-chrome:header-->` …) whose contents are
generated. Never hand-edit them:

    node lib/dawn-chrome/v1/dawn-chrome.mjs sync .    # after editing props or the component
    node lib/dawn-chrome/v1/dawn-chrome.mjs check .   # CI gate: fails on drift or hand-rolled chrome

`header.html` and `footer.html` in this folder are generated reference renders
of the component (written by `sync`, verified by `check`). `check_chrome.py`
is a thin wrapper around `check`. EXCLUDED: gateway.html (Dawn Free Port is a
separate product surface with its own chrome).
