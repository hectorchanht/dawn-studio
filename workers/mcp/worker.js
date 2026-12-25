// Dawn Studio public MCP server - read-only, no auth, no user data.
// Transport: MCP streamable-http, stateless (every POST gets one JSON reply).
// One owner per fact: tools read the site's own published files
// (products.json, pricing.json, changelog.md) at request time; nothing is copied here.
const SITE = "https://dawnstudio.app";
const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]; // newest first
const MAX_BATCH = 20;
const SERVER = { name: "dawn-studio", title: "Dawn Studio", version: "1.0.0" };

export const TOOLS = [
  {
    name: "list_products",
    description: "List every Dawn Studio product on the public shelf with name, URL, status (live / trial / building), price and pricing model. price is null when the pricing table does not list the product.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_pricing",
    description: "Get the Dawn Studio pricing table (currency, products, membership tiers). Optionally filter by product name.",
    inputSchema: {
      type: "object",
      properties: { product: { type: "string", description: "Product name, case-insensitive substring (e.g. 'huntsteals')." } },
      additionalProperties: false,
    },
  },
  {
    name: "get_changelog",
    description: "Get the latest N entries of the Dawn Studio progress journal (changelog), newest first.",
    inputSchema: {
      type: "object",
      properties: { limit: { type: "integer", minimum: 1, maximum: 50, default: 5, description: "How many entries (1-50, default 5)." } },
      additionalProperties: false,
    },
  },
];

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id",
};

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS, ...extra } });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const textResult = (text, isError = false) => ({ content: [{ type: "text", text }], isError });

async function pricing(fetchText) {
  return JSON.parse(await fetchText("/pricing.json"));
}

// The pricing table prices all games as one row; the registry lists each game.
const GAMES_ROW = "JadeFall games";
export function joinProducts(registry, table) {
  const byName = new Map(table.products.map((x) => [x.name.toLowerCase(), x]));
  return registry.products.filter((p) => p.status !== "gelled").map((p) => {
    const row = byName.get(p.name.toLowerCase()) || (p.shelf === "game" ? byName.get(GAMES_ROW.toLowerCase()) : undefined);
    return {
      name: p.name, url: p.url, status: p.status, description: p.descEn,
      price: row ? row.price : null, currency: row ? table.currency : null, model: row ? row.model : null,
      ...(row && row.tiers ? { tiers: row.tiers } : {}),
    };
  });
}

export function parseChangelog(md) {
  return md.split(/^## /m).slice(1).map((p) => {
    const [head, ...rest] = p.split("\n");
    const m = head.match(/^(\d{4}-\d{2}-\d{2})\s+[—-]\s+(.*)$/);
    const body = rest.join("\n");
    const link = body.match(/\[([^\]]+)\]\((https?:[^)]+)\)\s*$/m);
    const prose = body.split("\n").map((s) => s.trim()).filter((s) => s && !s.startsWith("![") && !s.startsWith("[")).join(" ");
    return { date: m ? m[1] : null, title: m ? m[2].trim() : head.trim(), summary: prose, link: link ? { label: link[1], url: link[2] } : null };
  }).filter((e) => e.date);
}

export async function callTool(name, args, fetchText) {
  args = args && typeof args === "object" ? args : {};
  if (name === "list_products") {
    const [registry, table] = await Promise.all([fetchText("/products.json").then(JSON.parse), pricing(fetchText)]);
    return textResult(JSON.stringify(joinProducts(registry, table), null, 2));
  }
  if (name === "get_pricing") {
    if (args.product !== undefined && typeof args.product !== "string") return textResult("product must be a string", true);
    const p = await pricing(fetchText);
    if (args.product) {
      const q = args.product.toLowerCase();
      const hit = p.products.filter((x) => x.name.toLowerCase().includes(q));
      if (!hit.length) return textResult(`No product matches "${args.product}". Call get_pricing without a filter for the whole table.`, true);
      return textResult(JSON.stringify({ ...p, products: hit }, null, 2));
    }
    return textResult(JSON.stringify(p, null, 2));
  }
  if (name === "get_changelog") {
    const limit = args.limit === undefined ? 5 : args.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) return textResult("limit must be an integer 1-50", true);
    const entries = parseChangelog(await fetchText("/changelog.md")).slice(0, limit);
    return textResult(JSON.stringify({ source: SITE + "/changelog.md", entries }, null, 2));
  }
  return null;
}

async function dispatch(msg, fetchText) {
  const { id, method, params } = msg;
  switch (method) {
    case "initialize": {
      const want = params && params.protocolVersion;
      return { jsonrpc: "2.0", id, result: {
        protocolVersion: SUPPORTED.includes(want) ? want : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: "Read-only public data about Dawn Studio products, pricing and changelog. No authentication.",
      } };
    }
    case "ping": return { jsonrpc: "2.0", id, result: {} };
    case "tools/list": return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    case "tools/call": {
      if (!params || typeof params.name !== "string") return rpcError(id, -32602, "params.name required");
      let r;
      try { r = await callTool(params.name, params.arguments, fetchText); }
      catch (e) { return { jsonrpc: "2.0", id, result: textResult("Upstream data unavailable: " + e.message, true) }; }
      if (r === null) return rpcError(id, -32602, "Unknown tool: " + params.name);
      return { jsonrpc: "2.0", id, result: r };
    }
    default:
      if (id === undefined) return null; // unknown notification: ignore
      return rpcError(id, -32601, "Method not found: " + method);
  }
}

export async function handle(request, fetchText) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return json(rpcError(null, -32000, "Use POST (stateless streamable-http server)"), 405, { allow: "POST, OPTIONS" });
  const version = request.headers.get("mcp-protocol-version");
  if (version && !SUPPORTED.includes(version)) return json(rpcError(null, -32600, "Unsupported MCP-Protocol-Version: " + version), 400);
  let body;
  try { body = await request.json(); } catch { return json(rpcError(null, -32700, "Parse error"), 400); }
  const batch = Array.isArray(body);
  if (batch && (!body.length || body.length > MAX_BATCH)) return json(rpcError(null, -32600, `Batch must hold 1-${MAX_BATCH} messages`), 400);
  const out = [];
  for (const m of batch ? body : [body]) {
    if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") { out.push(rpcError(m && m.id, -32600, "Invalid Request")); continue; }
    const r = await dispatch(m, fetchText);
    if (r) out.push(r);
  }
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return json(batch ? out : out[0]);
}

export default {
  async fetch(request) {
    const fetchText = async (path) => {
      const r = await fetch(SITE + path, { cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 300, "300-599": 0 } } });
      if (!r.ok) throw new Error(path + " -> HTTP " + r.status);
      return r.text();
    };
    return handle(request, fetchText);
  },
};
