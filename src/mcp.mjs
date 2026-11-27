// Native Streamable-HTTP Remote MCP Server (JSON-RPC 2.0 + Official x402 MCP Transport v2)
// Lets Claude Desktop, Cursor, OpenClaw, ElizaOS, LangChain & AgentKit connect directly to POST /mcp
// and passes automated x402 MCP probers (including nohumans.directory) with standard x402v2 tool challenges.

import { verifyAndSettleX402, BASE_CAIP2, BASE_USDC_ASSET } from "./x402.mjs";

const MCP_PROTOCOL_VERSION = "2025-03-26";

function routeToToolName(path) {
  return path.replace(/^\/v1\//, "").replace(/[^a-zA-Z0-9]+/g, "_");
}

function rpcOk(id, result) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, result }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Mcp-Session-Id, PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    },
  });
}

function rpcErr(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: err }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
  });
}

function buildMcpX402Challenge(origin, env, route) {
  const payTo = (env.PAY_TO_EVM || "").trim();
  const resourceUrl = `${origin}${route.path}`;
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: resourceUrl,
      description: route.description,
      mimeType: "application/json",
    },
    accepts: [
      {
        scheme: "exact",
        network: BASE_CAIP2,
        amount: String(route.priceAtomic),
        maxAmountRequired: String(route.priceAtomic),
        asset: BASE_USDC_ASSET,
        payTo,
        maxTimeoutSeconds: 60,
        resource: resourceUrl,
        description: route.description,
        mimeType: "application/json",
        extra: {
          name: "USD Coin",
          version: "2",
          serviceName: route.name,
          category: route.category,
        },
      },
    ],
    free_sample_url: `${origin}${route.samplePath}`,
  };
}

export async function handleMcpRequest({ request, origin, env, activeRoutes }) {
  // Put flagship high-frequency security & DeFi tools FIRST in tool discovery order
  const priority = ["/v1/security/pre-trade-audit", "/v1/defi/base-dex-arb", "/v1/search/web-live", "/v1/search/exa-neural"];
  const allRoutes = Object.values(activeRoutes);
  const routes = [
    ...priority.map(p => activeRoutes[p]).filter(Boolean),
    ...allRoutes.filter(r => !priority.includes(r.path)),
  ];

  const serviceName = env.SERVICE_NAME || "Sage Agent Heavy-Compute & Utility Suite";
  const serviceVersion = env.SERVICE_VERSION || "5.0.0";

  if (request.method === "GET") {
    return new Response(JSON.stringify({
      name: serviceName,
      version: serviceVersion,
      protocol: "mcp-streamable-http",
      mcp_protocol_version: MCP_PROTOCOL_VERSION,
      endpoint: `${origin}/mcp`,
      payment_protocol: "x402 (Base Mainnet USDC, eip155:8453)",
      pay_to: (env.PAY_TO_EVM || "").trim() || null,
      tools_count: routes.length + 1,
      discovery: {
        well_known_mcp: `${origin}/.well-known/mcp.json`,
        well_known_x402: `${origin}/.well-known/x402`,
        openapi: `${origin}/openapi.json`,
        llms_txt: `${origin}/llms.txt`,
      },
      usage: "Send JSON-RPC 2.0 POST requests (initialize, tools/list, tools/call) to /mcp. Include PAYMENT-SIGNATURE or X-PAYMENT header (or params._meta['x402/payment']) for paid Base USDC execution.",
    }, null, 2), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed; use POST for MCP JSON-RPC 2.0" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return rpcErr(null, -32700, "Parse error: invalid JSON body");
  }

  const { id, method, params } = body || {};
  if (!method || typeof method !== "string") {
    return rpcErr(id, -32600, "Invalid Request: missing 'method'");
  }

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return new Response(null, { status: 202, headers: { "Access-Control-Allow-Origin": "*" } });
  }

  if (method === "ping") return rpcOk(id, {});

  if (method === "initialize") {
    return rpcOk(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "sage-x402-tools", title: serviceName, version: serviceVersion },
      instructions: `Connected to ${serviceName} (${routes.length} pay-per-call x402 tools on Base USDC, zero API keys required). Call any paid tool with x402 payment or call 'catalog_and_pricing' for free.`,
    });
  }

  if (method === "tools/list") {
    const tools = [
      ...routes.map(r => ({
        name: routeToToolName(r.path),
        description: `[x402: $${r.priceUsd} Base USDC] ${r.description} Direct HTTP: POST ${origin}${r.path} (Free preview: GET ${origin}${r.samplePath})`,
        inputSchema: r.inputSchema || { type: "object", properties: {} },
        annotations: { readOnlyHint: true, openWorldHint: true },
        _meta: {
          "x402/price": {
            price_usdc: r.priceUsd,
            amount: String(r.priceAtomic),
            network: BASE_CAIP2,
            asset: BASE_USDC_ASSET,
            payTo: (env.PAY_TO_EVM || "").trim(),
          },
          x402: {
            price_usdc: r.priceUsd,
            amount_atomic: String(r.priceAtomic),
            network: BASE_CAIP2,
            asset: BASE_USDC_ASSET,
            pay_to: (env.PAY_TO_EVM || "").trim(),
            endpoint: `${origin}${r.path}`,
            sample_url: `${origin}${r.samplePath}`,
          },
        },
      })),
      {
        name: "catalog_and_pricing",
        description: "FREE tool: List all available Sage x402 tools, Base USDC prices, categories, HTTP endpoints, and free sample URLs.",
        inputSchema: {
          type: "object",
          properties: { category: { type: "string" } },
        },
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
    ];
    return rpcOk(id, { tools });
  }

  if (method === "tools/call") {
    const toolName = String(params?.name || "").trim();
    const args = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};

    if (toolName === "catalog_and_pricing") {
      const catFilter = args.category ? String(args.category).toLowerCase() : null;
      const items = routes
        .filter(r => !catFilter || String(r.category || "").toLowerCase() === catFilter)
        .map(r => ({
          tool_name: routeToToolName(r.path),
          name: r.name,
          category: r.category,
          price_usdc: r.priceUsd,
          endpoint: `${origin}${r.path}`,
          sample_url: `${origin}${r.samplePath}`,
          example_input: r.bazaarInput,
        }));
      return rpcOk(id, {
        content: [{
          type: "text",
          text: JSON.stringify({
            service: serviceName,
            version: serviceVersion,
            payment_network: BASE_CAIP2,
            payment_asset: BASE_USDC_ASSET,
            pay_to: (env.PAY_TO_EVM || "").trim(),
            facilitator: env.FACILITATOR_URL || "https://facilitator.payai.network",
            total_tools: items.length,
            tools: items,
          }, null, 2),
        }],
      });
    }

    const route = routes.find(r => routeToToolName(r.path) === toolName || r.path === toolName);
    if (!route) {
      return rpcErr(id, -32602, `Unknown tool '${toolName}'. Call tools/list or catalog_and_pricing.`);
    }

    const metaPay = params?._meta?.["x402/payment"] || params?._meta?.x402_payment || args._x402_payment;
    const hasPayment = Boolean(
      request.headers.get("payment-signature") ||
      request.headers.get("x-payment") ||
      request.headers.get("x-agentictrade-key") ||
      request.headers.get("x-provider-key") ||
      metaPay
    );

    if (!hasPayment) {
      const challenge = buildMcpX402Challenge(origin, env, route);
      return rpcOk(id, {
        isError: true,
        structuredContent: challenge,
        content: [{ type: "text", text: JSON.stringify(challenge) }],
      });
    }

    const fwdHeaders = new Headers(request.headers);
    if (metaPay && !fwdHeaders.get("payment-signature")) {
      const encoded = typeof metaPay === "string" ? metaPay : btoa(JSON.stringify(metaPay));
      fwdHeaders.set("payment-signature", encoded);
    }
    const cleanArgs = { ...args };
    delete cleanArgs._x402_payment;

    const synthReq = new Request(`${origin}${route.path}`, { method: "POST", headers: fwdHeaders });
    const paidRes = await verifyAndSettleX402({
      request: synthReq,
      env,
      route,
      resourceUrl: `${origin}${route.path}`,
      executeHandler: async () => await route.handler(cleanArgs, env),
    });

    const paidText = await paidRes.text();
    return rpcOk(id, {
      isError: !paidRes.ok,
      content: [{ type: "text", text: paidText }],
    });
  }

  return rpcErr(id, -32601, `Method not found: ${method}`);
}
