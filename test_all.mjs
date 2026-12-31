#!/usr/bin/env node
// npm test: every offline check that dawn-gate.yml runs, in one command. The workflow is the only list, so
// a check added there runs here too. Usage: node test_all.mjs [--list]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';

// These need this commit's deploy, so they stay in CI.
const DEPLOY_ONLY = /dawn-publish\.mjs preview |check-private-live\.mjs/;
const steps = readFileSync(new URL('./.github/workflows/dawn-gate.yml', import.meta.url), 'utf8')
  .split('\n').map((l) => l.match(/^\s*(?:- )?run:\s*(.*)$/)?.[1]).filter((c) => c !== undefined);
const block = steps.filter((c) => /^[|>]?[+-]?$/.test(c));
const list = steps.filter((c) => !DEPLOY_ONLY.test(c));
if (block.length || list.length < 30) {
  console.error(`test_all: read ${list.length} one-line steps and ${block.length} block steps from dawn-gate.yml; expected 30+ and 0`);
  process.exit(1);
}
if (process.argv.includes('--list')) { console.log(list.join('\n')); process.exit(0); }

const run = (cmd) => new Promise((done) => {
  let out = '';
  const p = spawn('bash', ['-c', cmd], { cwd: import.meta.dirname });
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${cmd}`); if (code !== 0) console.log(out); done(code === 0); });
});
const queue = [...list], results = [];
await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => {
  while (queue.length) results.push(await run(queue.shift()));
}));
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
