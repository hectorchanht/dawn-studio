# Dawn Studio

**[繁體中文](README.md) | [English](README.en.md)**

The portfolio site for [dawnstudio.app](https://dawnstudio.app) — Dawn Studio, an independent software studio.

A single self-contained static site: `index.html` plus its icons, PWA and SEO files. No build step.

## Structure

- `index.html` — the whole site (EN / 繁中）
- `privacy.html`, `404.html`
- `sw.js`, `site.webmanifest`, `robots.txt`, `sitemap.xml` — PWA + SEO
- `logo.png`, favicons, `icon-maskable-*`, `android-chrome-*` — brand icons
- `project-logos/` — logos for the apps in the shelf

## Product registry (the shelf)

`products.json` is the one canon of what Dawn has (served at `/products.json`). Every product list on the site — the homepage fleet, `apps`, `open`, `games`, `jadefall`, `llms.txt` — is a `@shelf` block generated from it by `shelf.py`; never hand-edit those blocks.

- `python3 shelf.py set <slug> status=live` — change a product; registry and every page update in one motion, then the gate runs
- `python3 shelf.py add domain=x.dawnstudio.app name=X shelf=open status=building ...` — add a product
- `python3 shelf.py check` + `python3 test_shelf.py` — offline gate, run in CI (`dawn-gate` / `shelf registry` job)
- `python3 shelf.py probe` — proves every status against the product's own live page; runs every 6 h in CI (`shelf-probe`) and goes red when the shelf would lie
- The probe also goes red when a product's own page says a release is live while the registry still says `building`: set `status=live`, or `statusWhy="<reason>"` if others cannot use it yet

Statuses: `live` shipped and usable · `trial` playable preview · `building` public home up, first release not out · `gelled` canonised idea, kept off the shelf.

## Blog - OpenBlog v0

The blog at `/blog` runs on `openblog.py`, the first cut of `@dawn-studio/blog` ([OpenBlog](https://openblog.dawnstudio.app)):

- `blog/posts.json` owns every published post's index entry (title + summary in EN / 粵語 / 普通話（繁）/ 普通話（簡）, date) and its sitemap entry. `blog.html`, `sitemap.xml` and `llms.txt` carry them only between `@openblog` markers - never hand-edit those blocks.
- Edit: `python3 openblog.py new <slug>` - a draft in `blog/drafts/` (git-ignored, so it can never deploy).
- Review: `python3 openblog.py review <slug>` - the post gate; records the reviewed file's MD5.
- Publish: `python3 openblog.py publish <slug> --approved-by <name>` - only a reviewed, unchanged draft; then commit + push.
- Gates: `python3 openblog.py check` (offline, in CI), `python3 -m unittest test_openblog` (seam tests, in CI), `python3 openblog.py verify` (live, after deploy).

## MCP server

`workers/mcp/` is the public read-only MCP server at `https://mcp.dawnstudio.app/` (streamable-http, no auth): `list_products`, `get_pricing`, `get_changelog`. It reads `products.json`, `pricing.json` and `changelog.md` from the live site on each call, so changing those files needs no Worker deploy. `.well-known/mcp.json` describes it; `ard.json` / `ai-catalog.json` list it.

- `node --test workers/mcp/worker.test.mjs` - seam tests, in CI; the manifest must equal the server's tools
- Push to `main` deploys it (`.github/workflows/mcp.yml`): seam tests, a real workerd smoke, deploy, live gate
- `node workers/mcp/check-live.mjs` - live gate; also runs every 6 h

## Deployment

Cloudflare Pages builds and deploys this site from this repo on every push to `main`.

Pages uploads the whole repo, so publishing is default-deny: `exclude` in `_routes.json` is the list of published paths, and `functions/_middleware.js` answers 404 for everything else (Workers, workflows, scripts, tests). A new site file outside the listed folders needs a line there.

- `node test_publish_allowlist.mjs` - gate, in CI: no repo-only file published, no unlisted file, no spends row in the source
- `node check-private-live.mjs` - live gate, after each push to `main`

The admin Worker (`workers/dawn-admin/`) deploys by its own workflow when its folder changes: seam tests, deploy, live check, and a roll back to the version from before if the live check is red. Its data lives only in D1.

`.github/workflows/site-probe.yml` watches the live site every hour:

- `node check-private-live.mjs` - every page answers, repo-only files are 404
- `node workers/dawn-admin/check-live.mjs` - the admin portal is up and closed to strangers; `--schema` also proves its analytics queries still compile on OpenMusic's databases

## Licence

This software is licensed under the PolyForm Noncommercial License 1.0.0 - see [LICENSE](LICENSE).

Commercial or business use of this software requires the prior written acknowledgement of Dawn Studio.
