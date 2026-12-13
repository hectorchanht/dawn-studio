// Seam test (conv-467, Dawn-App-Playbook §E): the dawn-admin sign-in email carries the
// magic link AND the 6-digit code in the same email, in HTML (code as visible text, link
// as an href) and in the plain-text part.
//
// The Worker has no package.json/bundler, so its sign-in template is an inline port of
// @dawn-studio/auth's buildSignInEmail. This test slices that block out of src/index.ts,
// strips the TypeScript types with Node's built-in stripper and renders it. If the block
// moves or is renamed, the slice fails loudly — never a silent pass.
// Run: node workers/dawn-admin/signin-pair.test.mjs   (Node >= 22.13)
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';

const src = readFileSync(new URL('./src/index.ts', import.meta.url), 'utf8');
const start = src.indexOf('function escapeHtml(');
const end = src.indexOf('function randomCode(');
assert.ok(start > 0 && end > start, 'sign-in template block (escapeHtml … buildSignInEmail) not found in src/index.ts');
const js = stripTypeScriptTypes(src.slice(start, end));
const buildSignInEmail = new Function(`${js}\nreturn buildSignInEmail;`)();

// Same rule as @dawn-studio/auth checkSignInPair (>= 0.2.3); inlined because this Worker
// cannot import the package.
function checkSignInPair(mail, { link, code }) {
  const v = [];
  if (!/^\d{6}$/.test(code)) v.push('pair: code is not 6 digits');
  const visible = mail.html
    .replace(/<head>[\s\S]*?<\/head>/i, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ');
  const hrefs = [...mail.html.matchAll(/href="([^"]*)"/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
  const has = (hay) => new RegExp(`(^|\\D)${code}(\\D|$)`).test(hay);
  if (!has(visible)) v.push('pair: HTML lacks the sign-in code');
  if (!hrefs.includes(link)) v.push('pair: HTML lacks the magic link');
  if (!has(mail.text)) v.push('pair: plain text lacks the sign-in code');
  if (!mail.text.includes(link)) v.push('pair: plain text lacks the magic link');
  return v;
}

const pair = { link: 'https://admin.dawnstudio.app/api/verify?token=deadbeef&x=1', code: '042917' };
const mail = buildSignInEmail({
  appName: 'Dawn Studio Admin',
  domain: 'dawnstudio.app',
  brandColor: '#f59e0b',
  toEmail: 'admin@example.com',
  ...pair,
});

let failed = 0;
const t = (name, fn) => {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
};

t('dawn-admin sign-in email carries link + code in HTML and text', () => {
  assert.deepEqual(checkSignInPair(mail, pair), []);
});
t('the check FAILS a link-only mail (guards the checker itself)', () => {
  const linkOnly = { ...mail, html: mail.html.split(pair.code).join(''), text: mail.text.split(pair.code).join('') };
  assert.ok(checkSignInPair(linkOnly, pair).includes('pair: HTML lacks the sign-in code'));
  assert.ok(checkSignInPair(linkOnly, pair).includes('pair: plain text lacks the sign-in code'));
});
t('the check FAILS a code-only mail (guards the checker itself)', () => {
  const esc = pair.link.replace(/&/g, '&amp;');
  const codeOnly = { ...mail, html: mail.html.split(esc).join('https://dawnstudio.app/'), text: mail.text.split(pair.link).join('') };
  assert.ok(checkSignInPair(codeOnly, pair).includes('pair: HTML lacks the magic link'));
  assert.ok(checkSignInPair(codeOnly, pair).includes('pair: plain text lacks the magic link'));
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
