# Dawn Studio

The portfolio site for [dawnstudio.app](https://dawnstudio.app) — Dawn Studio, an independent software studio.

A single self-contained static site: `index.html` plus its icons, PWA and SEO files. No build step.

## Structure

- `index.html` — the whole site (EN / 繁中）
- `privacy.html`, `404.html`
- `sw.js`, `site.webmanifest`, `robots.txt`, `sitemap.xml` — PWA + SEO
- `logo.png`, favicons, `icon-maskable-*`, `android-chrome-*` — brand icons
- `project-logos/` — logos for the apps in the shelf

## Blog - OpenBlog v0

The blog at `/blog` runs on `openblog.py`, the first cut of `@dawn-studio/blog` ([OpenBlog](https://openblog.dawnstudio.app)):

- `blog/posts.json` owns every published post's index entry (title + summary in EN / 粵語 / 普通話（繁）/ 普通話（簡）, date) and its sitemap entry. `blog.html` and `sitemap.xml` carry them only between `@openblog` markers - never hand-edit those blocks.
- Edit: `python3 openblog.py new <slug>` - a draft in `blog/drafts/` (git-ignored, so it can never deploy).
- Review: `python3 openblog.py review <slug>` - the post gate; records the reviewed file's MD5.
- Publish: `python3 openblog.py publish <slug> --approved-by <name>` - only a reviewed, unchanged draft; then commit + push.
- Gates: `python3 openblog.py check` (offline, in CI), `python3 -m unittest test_openblog` (seam tests, in CI), `python3 openblog.py verify` (live, after deploy).

## Deployment

Deployed to Cloudflare Pages (project `dawn-studio`) by direct upload — pushing this repo does not deploy the site. The deployed file set is exactly the files in this repo root (plus `project-logos/`).

## Licence

This software is licensed under the PolyForm Noncommercial License 1.0.0 - see [LICENSE](LICENSE).

Commercial or business use of this software requires the prior written acknowledgement of Dawn Studio.

Deploys: Cloudflare Pages builds and deploys this site automatically from this repo on every push to `main` (git-connected, verified 2026-11-30).
