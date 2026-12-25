// Shared by the dawn-admin seam tests (not a test itself). No network, no Cloudflare:
// src/index.ts is type-stripped with Node's built-in stripper and imported; D1 is faked by an
// in-memory node:sqlite database loaded from schema.sql. Node >= 22.13.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

export const src = readFileSync(new URL('./src/index.ts', import.meta.url), 'utf8');
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

const dir = mkdtempSync(join(tmpdir(), 'dawn-admin-test-'));
const modPath = join(dir, 'index.mjs');
writeFileSync(modPath, stripTypeScriptTypes(src));
export const worker = (await import(pathToFileURL(modPath).href)).default;
rmSync(dir, { recursive: true, force: true });

// D1 fake over node:sqlite (prepare/bind/first/all/run)
export function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
  });
  return { prepare: (sql) => stmt(sql), _db: db };
}
