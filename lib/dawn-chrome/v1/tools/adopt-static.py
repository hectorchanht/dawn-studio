#!/usr/bin/env python3
"""adopt-static.py <repoDir> [page ...] — first adoption of lib/dawn-chrome v1 on a static Dawn site.

Reads the hand-rolled chrome of the first page and writes dawn-chrome.json (brand, logo,
accent/line tokens, maxWidth/inset, the header's buttons/lang switch as `actions`, product
footer links not already in the fleet band, i18n footer spans as the tagline; per-page
overrides when later pages differ), copies consumer-wrapper.mjs to scripts/dawn-chrome.mjs
(the fetch-and-run runner — the component itself is never copied), runs `adopt`, drops the
now-dead host header/footer CSS (descendant `header X` rules are rewritten to `.dawn-header X`),
and wires `check` into CI (after the first `node test.js`, else a new dawn-chrome.yml).
OVERRIDE='{"header":false,...}' merges props on top (header:false keeps hero <header> CSS).
Always review the diff + a screenshot: it prints WARN when a removed id is still used by JS.
Used for the part-2 fleet rollout (2026-12-10)."""
import json, os, re, shutil, subprocess, sys

repo = sys.argv[1]
pages = sys.argv[2:] or ['index.html']
slug = os.path.basename(os.path.abspath(repo))
src = open(os.path.join(repo, pages[0])).read()
ws = lambda s: re.sub(r'\s+', ' ', s).strip()

# ── brand ────────────────────────────────────────────────────────────────
hdr = re.search(r'<header\b[^>]*>([\s\S]*?)</header>', src)
brand_a = re.search(r'<a\b[^>]*class="brand"[^>]*href="(?!https?:)[^"]*"[^>]*>([\s\S]*?)</a>|<a\b[^>]*href="(?!https?:)[^"]*"[^>]*class="brand"[^>]*>([\s\S]*?)</a>', hdr.group(1)) if hdr else None
if brand_a and not re.search(r'<span\b', brand_a.group(1) or brand_a.group(2) or ''): brand_a = None
KEEP_BRAND_CSS = bool(brand_a)
name = None; logo = None; bhtml = None
if brand_a:
    inner = brand_a.group(1) or brand_a.group(2)
    img = re.search(r'<img\b[^>]*src="([^"]+)"[^>]*>', inner)
    logo = img.group(1) if img else None
    rest = ws(re.sub(r'<img\b[^>]*>', '', inner))
    name = re.sub(r'<[^>]+>', ' ', re.search(r'<span\b[^>]*>([^<]*)</span>', rest).group(1)).strip()
    bhtml = rest if rest != f'<span>{name}</span>' else None
title = re.search(r'<title>([^<]*)</title>', src).group(1)
name = name or re.split(r'\s+[—–|:·-]\s+', title)[0].strip()
if not logo:
    m = re.search(r'<link\b[^>]*rel="(?:icon|apple-touch-icon)"[^>]*href="(/[^"]+\.(?:svg|png))"', src) or re.search(r'<link\b[^>]*href="(/[^"]+\.(?:svg|png))"[^>]*rel="(?:icon|apple-touch-icon)"', src)
    if m: logo = m.group(1)
brand = {'name': name}
if logo: brand['logo'] = logo
brand['href'] = '/'
if bhtml: brand['html'] = bhtml

# ── actions: the lang switch, verbatim ───────────────────────────────────
actions = None
if hdr:
    m = re.search(r'<div\b[^>]*class="lang-switch"[\s\S]*?</div>', hdr.group(1))
    if m: actions = ws(m.group(0)).replace('> <', '><')
    else:
        btns = re.findall(r'<button\b[\s\S]*?</button>', hdr.group(1))
        if btns: actions = ''.join(ws(b) for b in btns)

# ── tokens ───────────────────────────────────────────────────────────────
def var(n):
    m = re.search(r'--' + n + r'\s*:\s*([^;}]+)', src)
    return m.group(1).strip() if m else None
accent = var('accent-soft') or var('accent') or var('gold') or var('amber')
if not accent:
    m = re.search(r'(?:^|[}\s])a\{color:(#[0-9a-fA-F]{3,8})', src); accent = m.group(1) if m else None
cfg = {'$schema-note': 'Props for the ONE shared Dawn chrome (https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs). Edit here, then `node scripts/dawn-chrome.mjs sync`; CI runs `check`.',
       'brand': brand}
if accent and re.fullmatch(r'#[0-9a-fA-F]{3,8}', accent): cfg['accent'] = accent
if var('line'): cfg['line'] = 'var(--line)'
else:
    m = re.search(r'(?:^|[},\s])header(?:\.[\w-]+)?\{[^}]*border-bottom:1px solid (#[0-9a-fA-F]{3,8})', src)
    if m: cfg['line'] = m.group(1)
mw = re.search(r'header\.utility\{[^}]*max-width:([^;}]+)', src) or re.search(r'(?:^|[},\s])header(?:\.[\w-]+)?(?:,\s*footer(?:\.[\w-]+)?)?\{[^}]*max-width:([^;}]+)', src) or re.search(r'\.wrap\{[^}]*max-width:([^;}]+)', src)
if mw:
    val = mw.group(1).strip()
    rule = src[src.rfind('{', 0, mw.end()):src.find('}', mw.end())]
    pad = re.search(r'padding:([^;}]+)', rule)
    if pad and re.search(r'\*\s*\{[^}]*box-sizing:\s*border-box', src) and val.endswith('px'):
        parts = pad.group(1).split()
        h = parts[1] if len(parts) > 1 else parts[0]
        if h.endswith('px'): val = f'{int(float(val[:-2]) - 2 * float(h[:-2]))}px'
    cfg['maxWidth'] = val
def in_wrap(tag):
    i = src.find('<' + tag); b = src.find('<body')
    if i < 0 or b < 0: return None
    seg = src[b:i]
    return bool(re.search(r'<(div|main)\b[^>]*class="[^"]*\bwrap\b', seg)) and seg.count('<div') > seg.count('</div')
hw, fw = in_wrap('header'), in_wrap('footer')
if hw or fw:
    if hw is not None and fw is not None and hw != fw: print('WARN: header and footer differ in wrap nesting — inset follows the header')
    cfg['inset'] = '0'
cfg['header'] = {'actions': actions} if actions else {}

# ── footer links not already in the shared fleet band ────────────────────
FLEET = {'https://dawnstudio.app/', 'https://dawnstudio.app', 'https://dawnstudio.app/apps', 'https://dawnstudio.app/games',
         'https://dawnstudio.app/open', 'https://dawnstudio.app/blog', 'https://dawnstudio.app/changelog',
         'https://dawnstudio.app/privacy', 'https://dawnstudio.app/privacy.html'}
ftr = re.search(r'<footer\b[\s\S]*?</footer>', src)
links = []
if ftr:
    for href, lab in re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)</a>', ftr.group(0)):
        lab = ws(re.sub(r'<[^>]+>', '', lab))
        if href in FLEET or href.startswith('#') or re.match(rf'https://{slug}\.dawnstudio\.app/?$', href) or not lab: continue
        links.append({'href': href, 'label': lab})
cfg['footer'] = {'links': links} if links else {}
if ftr:
    i18n = re.findall(r'<span\b[^>]*\bdata-(?:lang|en|zh)\b[^>]*>[\s\S]*?</span>', ftr.group(0))
    if i18n:
        groups, cur = [], []
        for sp in i18n:
            cur.append(ws(sp))
            if re.search(r'data-(?:lang="zh"|zh)\b', sp): groups.append(''.join(cur)); cur = []
        if cur: groups.append(''.join(cur))
        cfg['footer']['tagline'] = f'<strong>{name}</strong> · ' + ' · '.join(groups)
def page_bits(html):
    h = re.search(r'<header\b[^>]*>([\s\S]*?)</header>', html)
    if not h: return None, None
    ba = re.search(r'<a\b[^>]*class="brand"[^>]*>([\s\S]*?)</a>', h.group(1))
    bh = ws(re.sub(r'<img\b[^>]*>', '', ba.group(1))) if ba else None
    m = re.search(r'<div\b[^>]*class="lang-switch"[\s\S]*?</div>', h.group(1))
    return bh, (ws(m.group(0)).replace('> <', '><') if m else None)
base_bits = page_bits(src)
plist = []
for pg in pages:
    bits = page_bits(open(os.path.join(repo, pg)).read())
    ov = {}
    if bits[0] and bits[0] != base_bits[0]: ov['brand'] = {'html': bits[0]}
    if bits[1] and bits[1] != base_bits[1]: ov['header'] = {'actions': bits[1]}
    plist.append({'path': pg, 'override': ov} if ov else pg)
cfg['pages'] = plist
OV = json.loads(os.environ.get('OVERRIDE') or '{}')
for k, v in OV.items():
    if v is None: cfg.pop(k, None)
    elif isinstance(v, dict) and isinstance(cfg.get(k), dict): cfg[k] = {**cfg[k], **v}
    else: cfg[k] = v
old_ids = set(re.findall(r'\bid="([^"]+)"', (hdr.group(0) if hdr else '') + (ftr.group(0) if ftr else '')))
json.dump(cfg, open(os.path.join(repo, 'dawn-chrome.json'), 'w'), ensure_ascii=False, indent=2)
open(os.path.join(repo, 'dawn-chrome.json'), 'a').write('\n')

os.makedirs(os.path.join(repo, 'scripts'), exist_ok=True)
shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'consumer-wrapper.mjs'), os.path.join(repo, 'scripts', 'dawn-chrome.mjs'))
r = subprocess.run(['node', 'scripts/dawn-chrome.mjs', 'adopt'], cwd=repo, capture_output=True, text=True)
print(r.stdout + r.stderr)
if r.returncode: sys.exit('adopt failed')

# ── drop dead host chrome CSS (header.utility / .brand / footer rules) ──
DEAD = re.compile(r'^(header|footer)(\.[\w-]+)*(:[\w-]+)?$|^\.brand(\s+img)?$|^(header|footer)(\.[\w-]+)*\s+\.wrap$')
NOHEAD = cfg.get('header') is False
def rewrite(p):
    if NOHEAD and re.match(r'^header\b', p): return p
    p = re.sub(r'^header(\.[\w-]+)*(?=\s)', '.dawn-header', p)
    if re.match(r'^footer\b', p): return None  # footer content is fully replaced
    if re.match(r'^\.brand\b', p): return re.sub(r'^\.brand\b', '.dawn-header__brand', p) if KEEP_BRAND_CSS else None
    if re.search(r'\.dawn-header \.brand\b', p) and not KEEP_BRAND_CSS: return None
    return p
def rules(css):
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: out.append((None, css[i:])); break
        sel = css[i:j]; depth = 0; k = j
        while k < n:
            if css[k] == '{': depth += 1
            elif css[k] == '}':
                depth -= 1
                if depth == 0: break
            k += 1
        out.append((sel, css[j + 1:k])); i = k + 1
    return out
def prune(css):
    res = []
    for sel, body in rules(css):
        if sel is None: res.append(body); continue
        s = sel.strip()
        if s.startswith('@media') or s.startswith('@supports'):
            inner = prune(body)
            if inner.strip(): res.append(f'{sel}{{{inner}}}')
            continue
        if s.startswith('@'): res.append(f'{sel}{{{body}}}'); continue
        parts = [p.strip() for p in s.split(',')]
        keep = [x for x in (rewrite(p) for p in parts if not (DEAD.match(p) and not (NOHEAD and p.startswith('header')))) if x]
        if not keep: continue
        lead = sel[:len(sel) - len(sel.lstrip())]
        res.append(f'{lead}{",".join(keep) if keep != parts else s}{{{body}}}')
    return ''.join(res)
for pg in pages:
    p = os.path.join(repo, pg); h = open(p).read()
    def fix(m):
        if 'data-dawn-chrome' in m.group(0): return m.group(0)
        return m.group(1) + prune(m.group(2)) + m.group(3)
    h2 = re.sub(r'(<style\b[^>]*>)([\s\S]*?)(</style>)', fix, h)
    if 'class="brand"' in re.sub(r'<!--dawn-chrome:(\w+)-->[\s\S]*?<!--/dawn-chrome:\1-->', '', h2):
        print('WARN: class="brand" still used outside the regions — kept .brand CSS'); h2 = h
    open(p, 'w').write(h2)

# ── CI ───────────────────────────────────────────────────────────────────
wf = os.path.join(repo, '.github', 'workflows', 'test.yml')
if os.path.exists(wf):
    w = open(wf).read()
    if 'dawn-chrome.mjs check' not in w:
        m = re.search(r'^( *)- run: node test\.js[^\n]*\n', w, re.M)
        step = '{0}- name: Dawn Chrome check (shared header/footer, fetched from dawnstudio.app)\n{0}  run: node scripts/dawn-chrome.mjs check\n'
        if m: w = w[:m.end()] + step.format(m.group(1)) + w[m.end():]
        else: w = w.rstrip('\n') + '\n' + step.format('      '); print('WARN: CI step appended at end — check job placement')
        open(wf, 'w').write(w)
else:
    os.makedirs(os.path.dirname(wf), exist_ok=True)
    wf = os.path.join(repo, '.github', 'workflows', 'dawn-chrome.yml')
    open(wf, 'w').write('''name: dawn-chrome
# The ONE shared Dawn header/footer: fails when this repo's chrome drifts from
# https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs (fetched, never vendored).
on: [push, pull_request]
jobs:
  chrome:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Dawn Chrome check (shared header/footer, fetched from dawnstudio.app)
        run: node scripts/dawn-chrome.mjs check
''')
    print('NOTE: created .github/workflows/dawn-chrome.yml')
for pg in pages:
    h = open(os.path.join(repo, pg)).read()
    for i in sorted(old_ids):
        if f'id="{i}"' not in h and re.search("['\"#]" + re.escape(i) + "['\")\\]]", h): print(f'WARN: id {i} removed but still referenced in {pg}')

r = subprocess.run(['node', 'scripts/dawn-chrome.mjs', 'check'], cwd=repo, capture_output=True, text=True)
print(r.stdout.strip()); print(json.dumps(cfg, ensure_ascii=False)[:900])
sys.exit(r.returncode)
