import assert from "node:assert/strict";
import worker, { getActiveRoutes } from "../src/index.mjs";
import { runPreTradeAudit, runDexArbScanner } from "../src/alpha.mjs";

const env = {
  PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
  FACILITATOR_URL: "https://facilitator.payai.network",
  SERVICE_VERSION: "5.0.0",
  TAVILY_API_KEY: "tvly-test",
  EXA_API_KEY: "exa-test",
  OPENROUTER_API_KEY: "sk-or-test",
};

// 1. Active routes count: 4 v6_loop + 14 base + 2 alpha + 6 free/credit premium = 26
const routes = getActiveRoutes(env);
assert.equal(Object.keys(routes).length, 26);
assert.ok(routes["/v1/security/pre-trade-audit"]);
assert.ok(routes["/v1/defi/base-dex-arb"]);
console.log("PASS [1]: 26 active routes wired (including v6 loop + Pre-Trade Audit + Cross-DEX Arb)");

// 2. Native Streamable-HTTP MCP JSON-RPC 2.0 tests (GET /mcp, initialize, tools/list, tools/call free catalog + unpaid x402 preview)
const mcpGet = await (await worker.fetch(new Request("https://example.workers.dev/mcp"), env)).json();
assert.equal(mcpGet.tools_count, 27);

const mcpInit = await (await worker.fetch(new Request("https://example.workers.dev/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
}), env)).json();
assert.equal(mcpInit.result.serverInfo.version, "5.0.0");

const mcpList = await (await worker.fetch(new Request("https://example.workers.dev/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
}), env)).json();
assert.equal(mcpList.result.tools.length, 27);
assert.ok(mcpList.result.tools.some(t => t.name === "security_pre_trade_audit"));
assert.ok(mcpList.result.tools.some(t => t.name === "defi_base_dex_arb"));

const mcpCatalog = await (await worker.fetch(new Request("https://example.workers.dev/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "catalog_and_pricing", arguments: { category: "verification" } } }),
}), env)).json();
const catData = JSON.parse(mcpCatalog.result.content[0].text);
assert.ok(catData.tools.some(t => t.tool_name === "security_pre_trade_audit"));

const mcpUnpaid = await (await worker.fetch(new Request("https://example.workers.dev/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "security_pre_trade_audit", arguments: { address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631" } } }),
}), env)).json();
const unpaidObj = JSON.parse(mcpUnpaid.result.content[0].text);
assert.equal(unpaidObj.x402Version, 2);
assert.equal(unpaidObj.accepts[0].amount, "8000");
console.log("PASS [2]: Native MCP server (GET, initialize, tools/list 23 tools, catalog, x402 preview) passed");

// 3. Live real-data tests on Base AERO, Solana BONK, and Base Cross-DEX Arb + Trending Radar
const [auditBase, auditSol, arbToken, arbTrend] = await Promise.all([
  runPreTradeAudit({ address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631", chain: "base" }),
  runPreTradeAudit({ address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" }),
  runDexArbScanner({ chain: "base", token: "0x940181a94a35a4569e4529a3cdfb74e38fd98631", min_liquidity_usd: 25000 }),
  runDexArbScanner({ chain: "base", min_liquidity_usd: 25000 }),
]);
assert.equal(auditBase.symbol, "AERO");
assert.equal(auditBase.security.is_honeypot, false);
assert.ok(auditBase.sources_queried.goplus && auditBase.sources_queried.honeypot_is && auditBase.sources_queried.dexscreener);
assert.equal(auditSol.chain, "solana");
assert.ok(auditSol.sources_queried.rugcheck && auditSol.sources_queried.dexscreener);
assert.ok(arbToken.pools_analyzed >= 2);
assert.ok(arbTrend.pools_returned >= 5);
console.log("PASS [3]: Live 4-source Pre-Trade Audit (Base AERO + Solana BONK) & Cross-DEX Arb + Trending passed!", JSON.stringify({
  aero: { decision: auditBase.decision, score: auditBase.risk_score_0_100, buy_tax: auditBase.taxes.buy_tax_pct, sell_tax: auditBase.taxes.sell_tax_pct, ms: auditBase.latency_ms },
  bonk: { decision: auditSol.decision, score: auditSol.risk_score_0_100, ms: auditSol.latency_ms },
  arb_aero: { pools: arbToken.pools_analyzed, spread_bps: arbToken.gross_spread_bps, signal: arbToken.arb_signal, ms: arbToken.latency_ms },
  trend_base: { pools: arbTrend.pools_returned, cross_spreads: arbTrend.detected_trending_cross_pool_spreads.length, ms: arbTrend.latency_ms },
}));

console.log("\nALL_V5_ALPHA_AND_MCP_TESTS_PASSED");
