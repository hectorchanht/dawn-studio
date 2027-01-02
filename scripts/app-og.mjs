// Makes the 1200x630 social card of a Dawn app from the app's own mark (favicon.svg):
//   node scripts/app-og.mjs <favicon.svg> <name> <tagline> <out.png>
// The card's ground is the mark's own field colour, so the mark sits on it without a box. Needs Chrome (CHROME=path).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const [file, name, tagline, out] = process.argv.slice(2)
if (!out) { console.error('usage: app-og.mjs <favicon.svg> <name> <tagline> <out.png>'); process.exit(2) }
const svg = readFileSync(file, 'utf8'), field = /<rect width="64" height="64" fill="(#[0-9a-f]{6})"/.exec(svg)
if (!field) throw new Error(file + ': no full-size field rect, is this a generated mark?')
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const dir = mkdtempSync(join(tmpdir(), 'app-og-'))
try {
  writeFileSync(join(dir, 'card.html'), `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:${field[1]};color:#f5f2ee;font-family:"Avenir Next",system-ui,sans-serif}
body{display:grid;grid-template-columns:400px 1fr;gap:56px;align-items:center;box-sizing:border-box;padding:0 72px 0 64px}
svg{width:400px;height:400px;display:block}h1{margin:0;font-size:${Math.min(92, Math.round(1000 / name.length))}px;line-height:1;font-weight:700;letter-spacing:-.02em}
p{margin:26px 0 0;font-size:38px;line-height:1.3;color:#d5cfc7;text-wrap:balance}small{display:block;margin-top:44px;font-size:26px;color:#a8a29b}
</style>${svg}<div><h1>${esc(name)}</h1><p>${esc(tagline)}</p><small>Dawn Studio</small></div>`)
  execFileSync(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=1', '--window-size=1200,630', `--user-data-dir=${join(dir, 'profile')}`, `--screenshot=${resolve(out)}`, 'file://' + join(dir, 'card.html')], { stdio: 'ignore', timeout: 30000 })
} finally { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) }
