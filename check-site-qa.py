#!/usr/bin/env python3
"""Gate: dawnstudio.app proactive-QA classes (2026-12-23 audit).

Pins, so none can silently return:
- pricing.html 320px: <=480px price cells wrap (was 484px overflow)
- gateway checker: every *.dawnstudio.app official (openmusic.dawnstudio.app
  was flagged not-official); toast honest on copy failure + aria-live
- status truth: index fleet vs apps/open agree per product; counts use
  status==="live" (Orbfall trial / landing never counted live); copy never
  claims every line live where a status says landing/trial
- privacy discloses PostHog + a real opt-out toggle wired to DA.setOptOut
- every page: favicon set + manifest + theme-color; canon/privacy canonical;
  sitemap lists /privacy
- changelog pills wrap/clamp at narrow width (320px clip)
- no Calgary in public copy; Pennyvest/ZhConvert naming consistent
- llms.txt lists Gateway/Canon/OpenTeacher/OpenMovies/HuntSteals, 6 days
"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
fails = []
def read(p): return open(os.path.join(ROOT, p), encoding="utf-8").read()
def need(cond, msg):
    if not cond: fails.append(msg)

pricing = read("pricing.html")
need(re.search(r"@media \(max-width: 480px\) \{.*?td\.price \{ white-space: normal", pricing, re.S)
     and "min-width: 0" in pricing,
     "pricing.html: <=480px td.price must wrap (320px overflow)")

gw = read("gateway.html")
need('".dawnstudio.app"' in gw and "officialName" in gw,
     "gateway.html: checker must treat *.dawnstudio.app as official")
# every domain the site itself links as a product must pass the checker rule
domains = set()
for page in ("index.html", "apps.html", "open.html", "games.html"):
    domains |= set(re.findall(r'https://([a-z0-9-]+\.dawnstudio\.app)/', read(page)))
need(len(domains) >= 20, f"gateway test: expected >=20 site domains, found {len(domains)}")
for d in sorted(domains):
    need(d.endswith(".dawnstudio.app"), f"gateway checker would flag site domain {d}")
need("openmusic.dawnstudio.app" in domains, "gateway test: openmusic.dawnstudio.app not in site domains")
need('aria-live="polite"' in gw and "Copy failed" in gw and ".catch(failed)" in gw,
     "gateway.html: toast needs aria-live + honest copy-failure path")
need(".catch(done)" not in gw, "gateway.html: copy failure must not report Copied")

# status truth: index FLEET vs apps/open ITEMS
fleet = dict(re.findall(r'\{ name:\s*"([^"]+)", url:\s*"[^"]+", status:\s*"(\w+)" \}', read("index.html")))
need(len(fleet) > 20, "index.html: FLEET not readable - the status-truth check would be blind")
for page in ("apps.html", "open.html", "games.html"):
    s = read(page)
    need('i.status === "live"' in s, f"{page}: live count must use status===live, not !!url")
    need("!!i.url" not in s, f"{page}: !!url live count returned")
    for name, status in re.findall(r'en:"([^"]+)"[^}]*status:"(\w+)"', s):
        if name in fleet:
            need(fleet[name] == status,
                 f"status conflict {name}: index fleet={fleet[name]} vs {page}={status}")
    if page != "games.html":
        need('landing: "Landing' in s and ".status.landing" in s,
             f"{page}: landing status label/style missing")
games = read("games.html")
need('en:"Orbfall"' in games and re.search(r'en:"Orbfall"[^}]*status:"trial"', games),
     "games.html: Orbfall must stay trial until evidence says live")
for page, banned in [("games.html", "Every JadeFall line is live"),
                     ("apps.html", "each live on its own site"),
                     ("open.html", "Fifteen doors, all open"),
                     ("llms.txt", "each live on its own site")]:
    need(banned not in read(page), f"{page}: copy overclaims all-live: {banned!r}")

privacy = read("privacy.html")
need("PostHog" in privacy and "us.i.posthog.com" in privacy,
     "privacy.html: must disclose PostHog")
need('id="analytics-optout"' in privacy and "DA.setOptOut" in privacy,
     "privacy.html: real opt-out toggle wired to DA.setOptOut missing")
need("23 December 2026" in privacy, "privacy.html: last-updated date not bumped")
need('<link rel="canonical" href="https://dawnstudio.app/privacy" />' in privacy,
     "privacy.html: canonical must be /privacy")
need('<link rel="canonical" href="https://dawnstudio.app/canon" />' in read("canon.html"),
     "canon.html: canonical missing")
need("<loc>https://dawnstudio.app/privacy</loc>" in read("sitemap.xml"),
     "sitemap.xml: /privacy missing")

for p in sorted(glob.glob(ROOT + "/*.html") + glob.glob(ROOT + "/blog/*.html")):
    rel = os.path.relpath(p, ROOT)
    head = open(p, encoding="utf-8").read().split("</head>")[0]
    for token in ("favicon.ico", "favicon-16x16.png", "favicon-32x32.png",
                  "apple-touch-icon.png", "site.webmanifest", "theme-color"):
        need(token in head, f"{rel}: head missing {token}")

ch = read("changelog.html")
need(".meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;" in ch,
     "changelog.html: .meta must wrap (320px pill clip)")
need("max-width: 46%" not in ch, "changelog.html: pill.tag 46% clip returned")

public = ""
for p in sorted(glob.glob(ROOT + "/**/*.html", recursive=True) + glob.glob(ROOT + "/*.txt")
                + glob.glob(ROOT + "/*.json") + glob.glob(ROOT + "/*.md")):
    if "/chrome/" in p: continue
    public += open(p, encoding="utf-8").read()
need("Calgary" not in public, "public copy mentions Calgary (standing rule)")
need("PennyVest" not in public and "ZHConvert" not in public,
     "naming: Pennyvest / ZhConvert spelling inconsistent")

llms = read("llms.txt")
for token in ("dawnstudio.app/gateway", "dawnstudio.app/canon", "openteacher.dawnstudio.app",
              "openmovies.dawnstudio.app", "huntsteals.dawnstudio.app", "rebuilt in 6 days"):
    need(token in llms, f"llms.txt: missing {token}")
need("rebuilt in 7 days" not in llms, "llms.txt: 7 days returned (truth: 6)")

# Cloudflare's edge adds the Web Analytics beacon itself (curl does not see it: it is added for browsers only).
# A hand-written tag wins over the edge one, posts to cloudflareinsights.com and is refused there by CORS,
# so the page reports nothing (found on index.html, 2027-01-01).
for page in sorted(glob.glob(os.path.join(ROOT, "**", "*.html"), recursive=True)):
    rel = os.path.relpath(page, ROOT)
    need("static.cloudflareinsights.com" not in read(rel), f"{rel}: remove the hand-written Cloudflare beacon tag, the edge adds it")

if fails:
    print("FAIL site-qa gate:")
    for f in fails: print(" -", f)
    sys.exit(1)
print(f"PASS site-qa gate: pricing/gateway({len(domains)} domains)/status/privacy/head/llms/naming pinned")
