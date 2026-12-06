# Dawn Studio

The portfolio site for [dawnstudio.app](https://dawnstudio.app) — Dawn Studio, an independent software studio.

A single self-contained static site: `index.html` plus its icons, PWA and SEO files. No build step.

## Structure

- `index.html` — the whole site (EN / 繁中）
- `privacy.html`, `404.html`
- `sw.js`, `site.webmanifest`, `robots.txt`, `sitemap.xml` — PWA + SEO
- `logo.png`, favicons, `icon-maskable-*`, `android-chrome-*` — brand icons
- `project-logos/` — logos for the apps in the shelf

## Product registry (the shelf)

`products.json` is the one canon of what Dawn has (served at `/products.json`). Every product list on the site — the homepage fleet, `apps`, `open`, `games`, `jadefall` — is a `@shelf` block generated from it by `shelf.py`; never hand-edit those blocks.

- `python3 shelf.py set <slug> status=live` — change a product; registry and every page update in one motion, then the gate runs
- `python3 shelf.py add domain=x.dawnstudio.app name=X shelf=open status=building ...` — add a product
- `python3 shelf.py check` + `python3 test_shelf.py` — offline gate, run in CI (`dawn-gate` / `shelf registry` job)
- `python3 shelf.py probe` — proves every status against the product's own live page; runs every 6 h in CI (`shelf-probe`) and goes red when the shelf would lie

Statuses: `live` shipped and usable · `trial` playable preview · `building` public home up, first release not out · `gelled` canonised idea, kept off the shelf.

## Deployment

Deployed to Cloudflare Pages (project `dawn-studio`) by direct upload — pushing this repo does not deploy the site. The deployed file set is exactly the files in this repo root (plus `project-logos/`).

## Licence

This software is licensed under the PolyForm Noncommercial License 1.0.0 - see [LICENSE](LICENSE).

Commercial or business use of this software requires the prior written acknowledgement of Dawn Studio.

Deploys: Cloudflare Pages builds and deploys this site automatically from this repo on every push to `main` (git-connected, verified 2026-11-30).
