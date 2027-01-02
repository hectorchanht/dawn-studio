// Dawn Tester core. Fails if: the code stops matching in any case or spacing, or anything else matches; the plain code is written
// in the file; a claim overwrites a real standing, a second claim is not recognised, a revoke ends something else than a tester
// grant; a tester is labelled as a customer; v1 changes (it is frozen: HuntSteals and MoneyRate hold byte-identical copies).
//   node --test lib/dawn-tester/v1/dawn-tester.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as T from './dawn-tester.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const CODE = ['DAWN', '222'].join('');
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

test('the code matches in any case and spacing; nothing else does', () => {
  for (const c of [CODE, CODE.toLowerCase(), `  ${CODE}\n`]) assert.ok(T.isCode(sha(T.normalise(c))), c);
  for (const c of ['', 'DAWN22', 'DAWN2222', 'DAWN 222', null, undefined, 222, {}]) assert.ok(!T.isCode(sha(T.normalise(c))), String(c));
  for (const h of ['', null, undefined, T.CODE_SHA256.slice(1), T.CODE_SHA256.toUpperCase()]) assert.ok(!T.isCode(h), String(h));
  assert.ok(!T.sameHash('', '') && !T.sameHash(undefined, undefined), 'two empty hashes never match');
});
test('the plain code is not written in the shared file', () => assert.ok(!read('./dawn-tester.mjs').toUpperCase().includes(CODE)));
test('claim: granted again is "already", a real standing is refused, only an empty one is granted', () => {
  const table = [[false, false, 'grant'], [false, true, 'refuse'], [true, false, 'already'], [true, true, 'already']];
  for (const [granted, standing, want] of table) assert.equal(T.claim({ granted, standing }), want);
});
test('revoke ends a tester grant only', () => { assert.equal(T.revoke({ granted: true }), 'revoke'); assert.equal(T.revoke({ granted: false }), 'refuse'); });
test('a tester never carries a customer label or note', () => {
  assert.equal(T.tierLabel('paid', true), 'tester'); assert.equal(T.tierLabel('paid', false), 'paid'); assert.equal(T.tierLabel('free', false), 'free');
  assert.ok(T.isGrantNote('TESTER GRANT — x')); for (const n of ['Tester grant revoked (tester unlock)', 'paid', '', null, undefined]) assert.ok(!T.isGrantNote(n), String(n));
});
test('v1 is frozen: a changed rule goes into v2/', () => {
  for (const line of read('./SHA256SUMS').trim().split('\n')) { const [h, f] = line.split(/\s+/); assert.equal(sha(read('./' + f)), h, f); }
});
