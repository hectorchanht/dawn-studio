// Seam tests: fail if the MCP handshake, tool schemas, data parsing or manifest break.
// Run: node --test workers/mcp/
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { handle, TOOLS, parseChangelog } from "./worker.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const fetchText = async (p) => readFileSync(root + p.slice(1), "utf8");
const post = (body) => new Request("https://x/", { method: "POST", body: JSON.stringify(body) });
const rpc = async (body) => {
  const r = await handle(post(body), fetchText);
  return { status: r.status, json: r.status === 202 ? null : await r.json() };
};
const call = async (name, args) => (await rpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json.result;

test("initialize negotiates protocol and advertises tools", async () => {
  const { json } = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(json.result.protocolVersion, "2025-06-18");
  assert.equal(json.result.serverInfo.name, "dawn-studio");
  assert.ok(json.result.capabilities.tools);
});
test("unknown protocol: initialize offers the newest, a bad header is refused", async () => {
  const { json } = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } });
  assert.equal(json.result.protocolVersion, "2025-11-25");
  const bad = new Request("https://x/", { method: "POST", headers: { "mcp-protocol-version": "1999-01-01" }, body: "{}" });
  assert.equal((await handle(bad, fetchText)).status, 400);
});
test("batch size is capped", async () => {
  const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
  assert.equal((await rpc(Array(20).fill(ping))).json.length, 20);
  assert.equal((await rpc(Array(21).fill(ping))).status, 400);
});
test("notification gets 202 no body", async () => {
  assert.equal((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
});
test("tools/list returns the three tools with object schemas", async () => {
  const { json } = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(json.result.tools.map((t) => t.name), ["list_products", "get_pricing", "get_changelog"]);
  for (const t of json.result.tools) assert.equal(t.inputSchema.type, "object");
});
test("list_products is the whole registry, priced from pricing.json", async () => {
  const r = await call("list_products", {});
  const got = JSON.parse(r.content[0].text);
  const shelf = JSON.parse(readFileSync(root + "products.json", "utf8")).products.filter((p) => p.status !== "gelled");
  assert.deepEqual(got.map((p) => p.name), shelf.map((p) => p.name));
  for (const p of got) assert.match(p.url, /^https:\/\//);
  const by = (n) => got.find((p) => p.name === n);
  assert.deepEqual([by("OpenMusic").price, by("OpenMusic").model], [0, "free"]);
  assert.equal(by("HuntSteals").tiers.length, 3);
  assert.equal(by("Night Hunt").price, 0, "games take the JadeFall games row");
  assert.equal(by("OpenBlog").price, null, "an unlisted price is never invented");
});
test("every pricing row belongs to a registry product (a renamed product fails here)", () => {
  const read = (f) => JSON.parse(readFileSync(root + f, "utf8")).products;
  const names = new Set(read("products.json").map((p) => p.name.toLowerCase()));
  const orphans = read("pricing.json").map((p) => p.name).filter((n) => n !== "JadeFall games" && !names.has(n.toLowerCase()));
  assert.deepEqual(orphans, []);
});
test("get_pricing filters and reports misses", async () => {
  const hit = JSON.parse((await call("get_pricing", { product: "huntsteals" })).content[0].text);
  assert.equal(hit.products.length, 1);
  assert.equal(hit.products[0].tiers.length, 3);
  assert.equal((await call("get_pricing", { product: "nope" })).isError, true);
});
test("get_changelog parses real changelog.md, respects limit", async () => {
  const r = JSON.parse((await call("get_changelog", { limit: 3 })).content[0].text);
  assert.equal(r.entries.length, 3);
  assert.match(r.entries[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(r.entries[0].title.length > 0 && r.entries[0].summary.length > 0);
  assert.equal((await call("get_changelog", { limit: 0 })).isError, true);
  assert.ok(parseChangelog(readFileSync(root + "changelog.md", "utf8")).length >= 10);
});
test("errors: unknown tool, unknown method, bad json, GET", async () => {
  assert.equal((await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "x" } })).json.error.code, -32602);
  assert.equal((await rpc({ jsonrpc: "2.0", id: 4, method: "nope" })).json.error.code, -32601);
  assert.equal((await handle(new Request("https://x/", { method: "POST", body: "{" }), fetchText)).status, 400);
  assert.equal((await handle(new Request("https://x/"), fetchText)).status, 405);
});
test("upstream failure is a tool error, not a crash", async () => {
  const r = await handle(post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_products" } }), async () => { throw new Error("boom"); });
  assert.equal((await r.json()).result.isError, true);
});
test("manifest mirrors the server's tools; ARD lists the server card", () => {
  const m = JSON.parse(readFileSync(root + ".well-known/mcp.json", "utf8"));
  assert.equal(m.name, "dawn-studio");
  assert.equal(m.url, "https://mcp.dawnstudio.app/");
  assert.equal(m.transport, "streamable-http");
  assert.deepEqual(m.tools, TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })));
  const ard = JSON.parse(readFileSync(root + ".well-known/ard.json", "utf8"));
  const e = ard.entries.find((x) => x.type === "application/mcp-server-card+json");
  assert.equal(e.url, "https://dawnstudio.app/.well-known/mcp.json");
  assert.equal(readFileSync(root + ".well-known/ai-catalog.json", "utf8"), readFileSync(root + ".well-known/ard.json", "utf8"), "ai-catalog.json is the same catalogue as ard.json");
});

// check-live.mjs decides if a deploy goes out and if the live server is healthy. It runs unmodified here; its fetch
// answers from the real Worker code and this repo's files, with one fault at a time.
const FAKE_NET = `
import { readFileSync } from "node:fs";
import { handle } from ${JSON.stringify(new URL("./worker.js", import.meta.url).href)};
const root = ${JSON.stringify(root)}, fault = process.env.FAULT;
const file = async (p) => readFileSync(root + p.slice(1), "utf8");
globalThis.fetch = async (url, init) => {
  const u = new URL(url);
  if (u.origin === "https://dawnstudio.app") {
    if (fault === "site-down") return new Response("x", { status: 503 });
    let body = await file(u.pathname);
    if (fault === "stale-manifest" && u.pathname.endsWith("mcp.json")) body = body.replace("get_pricing", "get_prices");
    if (fault === "card-gone" && u.pathname.endsWith("ard.json")) body = '{"entries":[]}';
    return new Response(body, { headers: fault === "edge-cached" ? { "cf-cache-status": "HIT" } : {} });
  }
  if (fault === "down") throw new TypeError("fetch failed");
  const req = new Request(url, init), sent = await req.clone().json();
  const res = await handle(req, file);
  if (fault === "product-missing" && sent.params?.name === "list_products") {
    const j = await res.json(), list = JSON.parse(j.result.content[0].text);
    j.result.content[0].text = JSON.stringify(list.slice(1));
    return Response.json(j);
  }
  if (fault === "tool-missing" && sent.method === "tools/list") {
    const j = await res.json(); j.result.tools.pop();
    return Response.json(j);
  }
  return res;
};`;
const gate = (fault, ...args) => new Promise((done) => execFile(process.execPath,
  ["--import", "data:text/javascript," + encodeURIComponent(FAKE_NET), fileURLToPath(new URL("./check-live.mjs", import.meta.url)), ...args],
  { env: { ...process.env, FAULT: fault }, timeout: 30000 },
  (e, out) => done({ code: e ? e.code : 0, failed: out.split("\n").filter((l) => l.startsWith("FAIL ")).map((l) => l.slice(5).split(" -> ")[0]), out })));

test("live gate: a healthy server passes every check", async () => {
  const r = await gate("");
  assert.deepEqual([r.code, r.failed], [0, []], r.out);
  assert.equal(r.out.split("\n").filter((l) => l.startsWith("PASS ")).length, 9);
});
test("live gate: each fault turns it red and names the check", async () => {
  for (const [fault, want] of [
    ["product-missing", ["tools/call list_products"]],
    ["stale-manifest", ["/.well-known/mcp.json"]],
    ["card-gone", ["/.well-known/ard.json"]],
    ["edge-cached", ["tools/call list_products", "/.well-known/mcp.json", "/.well-known/ard.json", "/.well-known/ai-catalog.json"]],
    ["site-down", ["tools/call list_products", "/.well-known/mcp.json", "/.well-known/ard.json", "/.well-known/ai-catalog.json"]],
    ["tool-missing", ["tools/list", "/.well-known/mcp.json"]],
  ]) {
    const r = await gate(fault);
    assert.deepEqual([r.code, r.failed], [1, want], `${fault}: ${r.out}`);
  }
  const down = await gate("down");
  assert.equal(down.code, 1);
  assert.ok(down.failed.includes("initialize"));
});
test("live gate: --endpoint-only leaves the discovery files out, so a new tool can pass before its deploy", async () => {
  assert.equal((await gate("stale-manifest", "http://127.0.0.1:8799/", "--endpoint-only")).code, 0);
});
