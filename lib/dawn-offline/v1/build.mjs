#!/usr/bin/env node
// Builds dawn-offline-sw.js from src/sw.js with Workbox (Google, MIT). Run after any edit to src/sw.js:
//   d=$(mktemp -d) && npm i --prefix $d esbuild@0.28.2 workbox-strategies@7.4.1 workbox-routing@7.4.1 && node lib/dawn-offline/v1/build.mjs $d
// The first line of the built file holds the hash of the source; dawn-offline.test.mjs is red when they differ.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
const here = import.meta.dirname, deps = path.resolve(process.argv[2] || '.');
const src = path.join(here, 'src/sw.js'), hash = createHash('sha256').update(readFileSync(src)).digest('hex').slice(0, 16);
await createRequire(path.join(deps, 'x.js'))('esbuild').build({
  entryPoints: [src], outfile: path.join(here, 'dawn-offline-sw.js'), bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'utf8',
  nodePaths: [path.join(deps, 'node_modules')], define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none',
  banner: { js: `/* Dawn Offline v1, built from src/sw.js ${hash} by build.mjs; do not edit. Contains Workbox 7.4.1, (c) Google LLC, MIT. */` },
});
