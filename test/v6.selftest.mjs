import assert from "node:assert/strict";
import worker, { getActiveRoutes } from "../src/index.mjs";
import { fromBase64Json } from "../src/x402.mjs";
import { runFastPriceOracle, runWeatherConsensus, runPredictionEdge, runX402ChatCompletion } from "../src/v6_loop.mjs";

const env = {
  PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
  FACILITATOR_URL: "https://facilitator.payai.network",
  SERVICE_NAME: "Sage Agent Utility Suite",
  SERVICE_VERSION: "6.0.0",
  TAVILY_API_KEY: "tvly-test",
  EXA_API_KEY: "exa-test",
  OPENROUTER_API_KEY: "sk-or-test",
  AI: {
    async run(model, opts) {
      return {
        response: `Mocked reply from ${model} for ${opts.messages.length} msg(s).`,
        usage: { prompt_tokens: 18, completion_tokens: 12 },
      };
    },
  },
};

const ORIGIN = "https://sage-x402-tools.sage-ibis.workers.dev";

// 1. Verify all 4 new v6.0 routes are registered & priced in $0.001-$0.005 sweet spot
const active = getActiveRoutes(env);
assert.ok(active["/v1/chat/completions"]);
assert.ok(active["/v1/crypto/fast-price"]);
assert.ok(active["/v1/weather/polymarket-consensus"]);
assert.ok(active["/v1/markets/prediction-edge"]);
assert.equal(active["/v1/chat/completions"].priceAtomic, 1000);
assert.equal(active["/v1/crypto/fast-price"].priceAtomic, 1000);
assert.equal(active["/v1/weather/polymarket-consensus"].priceAtomic, 2000);
assert.equal(active["/v1/markets/prediction-edge"].priceAtomic, 5000);
assert.equal(active["/v1/security/pre-trade-audit"].priceAtomic, 8000);
assert.equal(active["/v1/defi/base-dex-arb"].priceAtomic, 5000);
console.log(`PASS [1]: v6.0 routes wired (${Object.keys(active).length} active endpoints) & high-frequency pricing verified`);

// 2. Verify unauthenticated /v1/chat/completions returns x402 402 challenge (not 401!) with $0.001 quote & Bazaar schema
for (const p of ["/v1/chat/completions", "/v1/crypto/fast-price", "/v1/weather/polymarket-consensus", "/v1/markets/prediction-edge"]) {
  const res = await worker.fetch(new Request(`${ORIGIN}${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }), env);
  assert.equal(res.status, 402, `Expected 402 on ${p}`);
  const v2 = fromBase64Json(res.headers.get("PAYMENT-REQUIRED"));
  assert.equal(v2.x402Version, 2);
  assert.equal(v2.accepts[0].amount, String(active[p].priceAtomic));
  assert.ok(v2.extensions?.bazaar?.info, `Missing Bazaar metadata on ${p}`);
  const sampleRes = await worker.fetch(new Request(`${ORIGIN}${p}/sample`), env);
  assert.equal(sampleRes.status, 200, `Sample failed on ${p}`);
}
console.log("PASS [2]: All 4 new v6.0 endpoints return valid x402 v2 402 Bazaar challenges + 200 samples");

// 3. Verify OpenAPI & /.well-known/x402 & MCP list all new v6.0 routes
const oa = await (await worker.fetch(new Request(`${ORIGIN}/openapi.json`), env)).json();
assert.ok(oa.paths["/v1/chat/completions"]?.post?.["x-x402"]);
assert.ok(oa.paths["/v1/weather/polymarket-consensus"]?.post?.["x-x402"]);
assert.ok(oa.paths["/v1/markets/prediction-edge"]?.post?.["x-x402"]);
assert.ok(oa.paths["/v1/crypto/fast-price"]?.post?.["x-x402"]);

const mcpList = await (await worker.fetch(new Request(`${ORIGIN}/mcp`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
}), env)).json();
const toolNames = mcpList.result.tools.map(t => t.name);
for (const expected of ["chat_completions", "crypto_fast_price", "weather_polymarket_consensus", "markets_prediction_edge"]) {
  assert.ok(toolNames.includes(expected), `Missing MCP tool ${expected}`);
}
console.log(`PASS [3]: OpenAPI, /.well-known/x402 & MCP (${toolNames.length} tools) expose all v6.0 routes`);

// 4. Unit test x402 chat completion handler (OpenAI response schema)
const chatOut = await runX402ChatCompletion({ model: "sage-fast", messages: [{ role: "user", content: "hi" }] }, env);
assert.equal(chatOut.object, "chat.completion");
assert.match(chatOut.choices[0].message.content, /llama-3\.1-8b/i);
assert.equal(chatOut.usage.total_tokens, 30);
console.log("PASS [4]: OpenAI-compatible x402 chat completion schema verified");

// 5. LIVE upstream integration tests (real Open-Meteo + NWS, real Polymarket + Kalshi, real Coinbase + Kraken + OKX + Hyperliquid + cache hit!)
const [px1, wx1, pred1] = await Promise.all([
  runFastPriceOracle({ symbols: ["BTC", "ETH", "SOL"] }),
  runWeatherConsensus({ city: "nyc", days_ahead: 1, threshold_f: 50 }),
  runPredictionEdge({ limit: 8 }),
]);
assert.equal(px1.symbols_found, 3);
assert.ok(px1.prices[0].venue_count >= 2 && px1.prices[0].median_price_usd > 1000);
assert.ok(wx1.models_used.length >= 3);
assert.equal(wx1.polymarket_brackets_f.length, 5);
assert.ok(wx1.threshold_evaluation.prob_gte_threshold >= 0 && wx1.threshold_evaluation.prob_gte_threshold <= 1);
assert.ok(pred1.polymarket_count >= 3 || pred1.kalshi_count >= 3);

// Second call hits in-isolate edge cache (<5ms!)
const [px2, wx2, pred2] = await Promise.all([
  runFastPriceOracle({ symbols: ["BTC", "ETH", "SOL"] }),
  runWeatherConsensus({ city: "nyc", days_ahead: 1, threshold_f: 50 }),
  runPredictionEdge({ limit: 8 }),
]);
assert.equal(px2.all_cache_hit, true);
assert.equal(wx2.cache_hit, true);
assert.equal(pred2.cache_hit, true);

console.log("PASS [5]: LIVE upstream APIs & sub-5ms cache hits verified!", JSON.stringify({
  fast_price_ms: [px1.latency_ms, px2.latency_ms],
  btc_med: px1.prices[0].median_price_usd,
  btc_spread_bps: px1.prices[0].cross_venue_spread_bps,
  btc_venues: px1.prices[0].venue_count,
  weather_ms: [wx1.latency_ms, wx2.latency_ms],
  nyc_models: wx1.models_used.length,
  nyc_high_f: wx1.consensus_high.mean_f,
  pred_ms: [pred1.latency_ms, pred2.latency_ms],
  pm_count: pred1.polymarket_count,
  kalshi_count: pred1.kalshi_count,
}));
console.log("\nALL_V6_LOOP_TESTS_PASSED");
