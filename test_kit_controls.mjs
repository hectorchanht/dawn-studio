#!/usr/bin/env node
// Browser test of the controls this repo gives to keyboard and screen-reader users, at 320px in both themes:
//  - gateway tabs and homepage years: one Tab stop, arrows / Home / End move, a click still works, the page follows;
//  - the shared settings sheet (lib/dawn-game-settings): focus starts inside, never lands on the page behind it,
//    Escape and the close button close it once and give focus back to the gear;
//  - lib/dawn-components: a segmented control moves with the arrows and wears the app's own accent.
// Run: node test_kit_controls.mjs   (needs playwright with chromium; PLAYWRIGHT=<dir> names a folder that has it)
import assert from 'node:assert/strict';
import { createReadStream, existsSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = import.meta.dirname, BASE = process.env.BASE;
const { chromium } = createRequire(path.join(path.resolve(process.env.PLAYWRIGHT || ROOT), 'x.js'))('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const PAGE = (body) => `<!doctype html><html data-theme="dark"><meta name="viewport" content="width=device-width"><body>${body}</body></html>`;
const FIXTURES = {
  '/_sheet': PAGE(`<button id="behind">Play</button><div class="langbar"><button id="zh">中</button><button id="en">EN</button></div>
    <script src="/lib/dawn-game-settings/v1/dawn-game-settings.js"></script>
    <script>window.closes=0;DawnGameSettings.mount({sections:[{key:"lang",sel:".langbar"}],onClose:()=>closes++})</script>`),
  '/_segmented': PAGE(`<link rel="stylesheet" href="/lib/dawn-components/v2/tokens.css"><link rel="stylesheet" href="/lib/dawn-components/v2/bridge.css"><link rel="stylesheet" href="/lib/dawn-components/v2/components.css">
    <style>:root{--color-primary:rgb(1, 90, 200)}</style>
    <fieldset role="radiogroup" aria-label="Level" class="dc-segmented"><label class="dc-segmented__item"><input type="radio" name="d" value="a" checked>A</label><label class="dc-segmented__item"><input type="radio" name="d" value="b">B</label></fieldset>
    <script type="module">import * as kit from "/lib/dawn-components/v2/components.js"; window.kit = Object.keys(kit)</script>`),
};
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (FIXTURES[p]) return r.setHeader('content-type', 'text/html').end(FIXTURES[p]);
  const f = [p, `${p}.html`, `${p}index.html`].map((x) => path.join(ROOT, x)).find((x) => path.extname(x) && existsSync(x));
  if (!f) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const local = `http://127.0.0.1:${server.address().port}`, site = BASE || local;
const browser = await chromium.launch();
let failed = 0;
const runs = []; // every case has its own browser context, so they run side by side
const t = (...a) => { runs.push(run(...a)); };
async function run(name, url, fn, theme = 'dark') {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(5000); page.on('pageerror', (e) => errors.push(e.message));
  // the years come from the page's own snapshot, so no network decides this test
  await page.route(/github-contributions|cloudflareinsights|posthog|fonts\.g/, (r) => r.abort());
  await page.addInitScript((v) => localStorage.setItem('dawn-theme', v), theme);
  try { await page.goto(url, { waitUntil: 'load' }); await fn(page); assert.deepEqual(errors, []); console.log(`ok   ${name} [${theme}]`); }
  catch (e) { failed++; console.log(`FAIL ${name} [${theme}]\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`); }
  await ctx.close();
}
const press = (page, ...keys) => keys.reduce((p, k) => p.then(() => page.keyboard.press(k)), Promise.resolve());

const tabs = (list, shown) => async (page) => {
  const all = page.locator(`${list} [role=tab]`), on = page.locator(`${list} [role=tab][aria-selected=true]`);
  await page.locator(`${list} [role=tab][tabindex="0"]`).waitFor(); // the kit has taken over
  const n = await all.count(); assert.ok(n > 1);
  assert.equal(await page.locator(`${list} [role=tab][tabindex="0"]`).count(), 1, 'the group is one Tab stop');
  const name = async () => (await on.textContent()).trim();
  const focused = () => page.evaluate(() => document.activeElement.textContent.trim());
  const expect = async (i, why) => {
    const want = (await all.nth(i).textContent()).trim();
    assert.deepEqual([await name(), await focused(), await shown(page)], [want, want, want], why);
  };
  await on.focus(); await press(page, 'Home'); await expect(0, 'Home');
  await press(page, 'ArrowRight'); await expect(1, 'ArrowRight');
  await press(page, 'ArrowLeft', 'ArrowLeft'); await expect(n - 1, 'ArrowLeft wraps to the last');
  await press(page, 'Home', 'End'); await expect(n - 1, 'End');
  await all.nth(0).click(); assert.equal(await shown(page), (await all.nth(0).textContent()).trim(), 'a click');
  for (const box of await all.evaluateAll((e) => e.map((x) => x.getBoundingClientRect().height))) assert.ok(box >= 44, `a tab is ${box}px high`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways');
};
const gatewayShown = (page) => page.evaluate(() => {
  const open = [...document.querySelectorAll('.tab-panel')].filter((p) => p.getClientRects().length);
  return open.length === 1 ? document.getElementById(open[0].getAttribute('aria-labelledby')).textContent.trim() : `${open.length} panels`;
});
const yearShown = (page) => page.locator('#activity-graph .hm-year-label').textContent();

for (const theme of ['dark', 'light']) {
  t('gateway tabs', `${site}/gateway`, tabs('.tab-list', gatewayShown), theme);
  t('homepage years', `${site}/`, tabs('#activity-years', yearShown), theme);
}
t('homepage years: a key changes the address without a history step, Back from a click returns', `${site}/`, async (page) => {
  await page.locator('#activity-years [tabindex="0"]').focus();
  const before = await page.evaluate(() => history.length);
  await press(page, 'Home'); const first = await yearShown(page);
  assert.ok(page.url().includes(`y=${first}`)); assert.equal(await page.evaluate(() => history.length), before);
  await page.locator('#activity-years [role=tab]').nth(2).click(); const third = await yearShown(page);
  assert.notEqual(third, first); await page.goBack(); assert.equal(await yearShown(page), first);
  assert.equal(await page.locator('#activity-years [aria-selected=true]').textContent(), first);
  assert.equal(await page.locator('#activity-years [tabindex="0"]').textContent(), first);
});
t('gateway: a link to #movies opens that tab', `${site}/gateway#movies`, async (page) => {
  await page.locator('.tab-list [tabindex="0"]').waitFor();
  assert.equal(await gatewayShown(page), 'OpenMovies'); assert.equal(await page.locator('.tab-list [tabindex="0"]').textContent(), 'OpenMovies');
  await page.reload(); await page.locator('.tab-list [tabindex="0"]').waitFor(); await page.locator('#tab-all').click();
  await page.locator('#panel-all [data-goto="music"]').first().click(); assert.equal(await gatewayShown(page), 'OpenMusic');
  assert.equal(await page.locator('.tab-list [tabindex="0"]').textContent(), 'OpenMusic');
});
t('without the kit every tab is still a button', `${site}/gateway#blocked`, async (page) => {
  await page.route('**/dawn-tabs/**', (r) => r.abort()); await page.reload({ waitUntil: 'load' });
  assert.equal(await page.locator('.tab-list [role=tab]').evaluateAll((e) => e.filter((x) => x.tabIndex === 0).length), 4);
  await page.locator('#tab-movies').click(); assert.equal(await gatewayShown(page), 'OpenMovies');
});
if (!BASE) {
  const inSheet = (page) => page.evaluate(() => { const a = document.activeElement; return !!a.closest('#dgsSheet') || a === document.body; });
  t('settings sheet', `${local}/_sheet`, async (page) => {
    const gear = page.locator('#dgsGear');
    for (const [how, close] of [['Escape', () => press(page, 'Escape')], ['✕', () => page.click('#dgsClose')], ['outside', () => page.mouse.click(160, 20)]]) {
      const was = await page.evaluate(() => closes);
      await gear.focus(); await press(page, 'Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'dgsClose', 'focus starts inside');
      for (let i = 0; i < 12; i++) { await press(page, 'Tab'); assert.ok(await inSheet(page), `Tab ${i + 1} reached the page behind`); }
      for (let i = 0; i < 12; i++) { await press(page, 'Shift+Tab'); assert.ok(await inSheet(page), `Shift+Tab ${i + 1} reached the page behind`); }
      await close(); await page.waitForTimeout(50);
      assert.ok(!await page.locator('#dgsSheet').isVisible(), `${how} closes`);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'dgsGear', `${how} gives focus back`);
      assert.equal(await page.evaluate(() => closes) - was, 1, `${how} calls onClose once`);
    }
    await gear.click(); const r = await page.locator('#dgsSheet').boundingBox();
    assert.deepEqual([r.x, r.width, Math.round(r.y + r.height)], [0, 320, 640], 'the sheet sits on the bottom edge, full width');
  });
  t('segmented control from lib/dawn-components', `${local}/_segmented`, async (page) => {
    await page.waitForFunction(() => window.kit); assert.ok((await page.evaluate(() => kit)).includes('openDialog'));
    await page.locator('input[value=a]').focus(); await press(page, 'ArrowRight');
    assert.ok(await page.locator('input[value=b]').isChecked());
    assert.equal(await page.locator('label:has(:checked)').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(1, 90, 200)');
  });
}
await Promise.all(runs); await browser.close(); server.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
