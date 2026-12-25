// Live health gate: exits 1 if the public MCP endpoint or its discovery files are broken.
// Run: node workers/mcp/check-live.mjs [endpoint] [--endpoint-only] [--wait=SECONDS]
//   endpoint         default https://mcp.dawnstudio.app/
//   --endpoint-only  skip the discovery files (used against a local workerd before a deploy)
//   --wait           keep retrying until everything passes (DNS, certificate and Pages take a while after a push)
const args = process.argv.slice(2);
const EP = args.find((a) => !a.startsWith("--")) || "https://mcp.dawnstudio.app/";
const ENDPOINT_ONLY = args.includes("--endpoint-only");
const WAIT = Number((args.find((a) => a.startsWith("--wait=")) || "--wait=0").slice(7)) * 1000;
const SITE = "https://dawnstudio.app";

const rpc = async (body) => {
  const r = await fetch(EP, { method: "POST", signal: AbortSignal.timeout(15000), headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify(body) });
  return { status: r.status, json: r.status === 202 ? null : await r.json() };
};
const getJson = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (r.status !== 200) throw new Error("HTTP " + r.status);
  // The edge must not hold a copy of these files: a HIT means a deploy can be served stale.
  if (r.headers.get("cf-cache-status") === "HIT") throw new Error("served from the edge cache");
  return r.json();
};

async function run() {
  const results = [];
  const check = async (name, fn) => {
    try { results.push([true, name + " -> " + (await fn())]); }
    catch (e) { results.push([false, name + " -> " + (e.cause?.message || e.message)]); }
  };
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };
  let tools = [];

  await check("initialize", async () => {
    const { json } = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "dawn-health-gate", version: "1" } } });
    need(json.result?.serverInfo?.name === "dawn-studio", "wrong server: " + JSON.stringify(json).slice(0, 200));
    return "dawn-studio, protocol " + json.result.protocolVersion;
  });
  await check("notifications/initialized", async () => {
    const { status } = await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
    need(status === 202, "HTTP " + status);
    return status;
  });
  await check("tools/list", async () => {
    tools = (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json.result.tools;
    const names = tools.map((t) => t.name).sort().join(",");
    need(names === "get_changelog,get_pricing,list_products", names);
    return names;
  });
  const call = async (name, args) => {
    const { result } = (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } })).json;
    need(result && !result.isError, JSON.stringify(result));
    return JSON.parse(result.content[0].text);
  };
  await check("tools/call list_products", async () => {
    const got = await call("list_products", {});
    const want = (await getJson(SITE + "/products.json")).products.filter((p) => p.status !== "gelled").length;
    need(got.length === want && want > 0, got.length + " products, registry has " + want);
    return got.length + " products = registry";
  });
  await check("tools/call get_pricing", async () => {
    const { products } = await call("get_pricing", { product: "HuntSteals" });
    need(products.length === 1 && products[0].tiers.length > 0, "HuntSteals tiers missing");
    return products[0].tiers.map((t) => t.name + " " + t.price).join(", ");
  });
  await check("tools/call get_changelog", async () => {
    const { entries } = await call("get_changelog", { limit: 2 });
    need(entries.length === 2, entries.length + " entries");
    return entries[0].date + " " + entries[0].title;
  });

  if (!ENDPOINT_ONLY) {
    await check("/.well-known/mcp.json", async () => {
      const m = await getJson(SITE + "/.well-known/mcp.json");
      need(m.url === "https://mcp.dawnstudio.app/" && m.transport === "streamable-http", "wrong url or transport");
      need(JSON.stringify(m.tools) === JSON.stringify(tools), "tools differ from the live tools/list");
      return "200, tools = live tools/list";
    });
    for (const f of ["ard.json", "ai-catalog.json"]) {
      await check("/.well-known/" + f, async () => {
        const e = (await getJson(SITE + "/.well-known/" + f)).entries.find((x) => x.type === "application/mcp-server-card+json");
        need(e?.url === SITE + "/.well-known/mcp.json", "no MCP server card entry");
        return "200, server card listed";
      });
    }
  }
  return results;
}

const until = Date.now() + WAIT;
let results;
for (;;) {
  results = await run();
  if (results.every(([ok]) => ok) || Date.now() >= until) break;
  console.log("not ready: " + results.filter(([ok]) => !ok).map(([, m]) => m).join(" | "));
  await new Promise((r) => setTimeout(r, 10000));
}
for (const [ok, m] of results) console.log((ok ? "PASS " : "FAIL ") + m);
process.exit(results.every(([ok]) => ok) ? 0 : 1);
