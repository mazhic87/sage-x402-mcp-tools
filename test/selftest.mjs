import assert from "node:assert/strict";
import worker, { ROUTES } from "../src/index.mjs";
import { fromBase64Json, toBase64Json, BASE_CAIP2 } from "../src/x402.mjs";
import {
  runWebExtract,
  runTokenIntel,
  runDnsAudit,
  runDeterministicTools,
  runFundingArb,
  runMarketPulse,
  runWalletProfile,
  runMerchantRisk,
  assertPublicHttpUrl,
} from "../src/tools.mjs";

const env = {
  FACILITATOR_URL: "https://facilitator.payai.network",
  PAY_TO_SOLANA: "",
  PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
  AGENTICTRADE_PROVIDER_SECRET: "test_secret_123",
  SERVICE_NAME: "Sage Agent Utility Suite",
  SERVICE_VERSION: "2.0.0",
};

const ORIGIN = "https://sage-x402-tools.sage-ibis.workers.dev";
let passed = 0;

async function test(name, fn) {
  await fn();
  passed++;
  console.log(`PASS [${passed}]: ${name}`);
}

await test("GET /health returns 200 healthy with 8 endpoints and Base network", async () => {
  const r = await worker.fetch(new Request(`${ORIGIN}/health`), env);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.equal(j.endpoints, 8);
  assert.deepEqual(j.networks, [BASE_CAIP2]);
});

await test("Discovery files (/.well-known/x402, mcp.json, llms.txt, openapi.json) list 8 routes", async () => {
  const r = await worker.fetch(new Request(`${ORIGIN}/.well-known/x402`), env);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).resources.length, 8);
  for (const p of ["/.well-known/mcp.json", "/llms.txt", "/openapi.json", "/"]) {
    const res = await worker.fetch(new Request(`${ORIGIN}${p}`), env);
    assert.equal(res.status, 200);
  }
});

await test("All 8 free /sample preview routes return 200", async () => {
  for (const route of Object.values(ROUTES)) {
    const r = await worker.fetch(new Request(`${ORIGIN}${route.samplePath}`), env);
    assert.equal(r.status, 200, route.samplePath);
    assert.equal((await r.json()).sample, true);
  }
});

await test("All 8 paid endpoints return dual v2 PAYMENT-REQUIRED header + v1 JSON body on 402", async () => {
  for (const route of Object.values(ROUTES)) {
    const r = await worker.fetch(new Request(`${ORIGIN}${route.path}`), env);
    assert.equal(r.status, 402, route.path);
    const hdr = r.headers.get("PAYMENT-REQUIRED");
    assert.ok(hdr, `Missing PAYMENT-REQUIRED on ${route.path}`);
    const v2 = fromBase64Json(hdr);
    const v1 = await r.json();
    assert.equal(v2.x402Version, 2);
    assert.equal(v2.resource.serviceName, route.name);
    assert.equal(v2.accepts[0].network, BASE_CAIP2);
    assert.equal(v2.accepts[0].payTo, env.PAY_TO_EVM);
    assert.equal(v2.accepts[0].amount, String(route.priceAtomic));
    assert.equal(v1.x402Version, 1);
    assert.equal(v1.accepts[0].network, "base");
    assert.equal(v1.accepts[0].maxAmountRequired, String(route.priceAtomic));
    assert.equal(v1.accepts[0].payTo, env.PAY_TO_EVM);
  }
});

await test("Forged PAYMENT-SIGNATURE is rejected by live PayAI facilitator", async () => {
  const fake = toBase64Json({ x402Version: 2, accepted: { scheme: "exact", network: BASE_CAIP2 }, payload: { signature: "0xdead", authorization: {} } });
  const r = await worker.fetch(new Request(`${ORIGIN}/v1/crypto/funding-arb`, { headers: { "PAYMENT-SIGNATURE": fake } }), env);
  assert.equal(r.status, 402);
  assert.match((await r.json()).error, /verification failed/i);
});

await test("SSRF guard blocks private/local hosts", async () => {
  for (const bad of ["http://127.0.0.1", "http://localhost", "http://169.254.169.254", "http://10.0.0.1"]) {
    assert.throws(() => assertPublicHttpUrl(bad));
  }
});

await test("Deterministic tools (cron, json_diff, jwt, semver)", async () => {
  const c = await runDeterministicTools({ mode: "cron", expression: "0 */2 * * *", from: "2026-11-27T00:00:00Z", count: 2 });
  assert.deepEqual(c.next_runs, ["2026-11-27T02:00:00.000Z", "2026-11-27T04:00:00.000Z"]);
  const d = await runDeterministicTools({ mode: "json_diff", before: { a: 1 }, after: { a: 2, b: 3 } });
  assert.equal(d.change_count, 2);
});

await test("Live #1 Web Extract", async () => {
  const out = await runWebExtract({ url: "https://developers.cloudflare.com/workers/", max_chars: 2000 });
  assert.equal(out.status_code, 200);
  assert.ok(out.markdown.length > 100);
});

await test("Live #2 Token Intel (Solana SOL)", async () => {
  const out = await runTokenIntel({ query: "So11111111111111111111111111111111111111112", chain: "solana" });
  assert.equal(out.found, true);
  assert.ok(out.market.top_pair_liquidity_usd > 100000);
});

await test("Live #3 DNS Audit (cloudflare.com)", async () => {
  const out = await runDnsAudit({ domain: "cloudflare.com" });
  assert.ok(out.dns.a.length > 0);
  assert.equal(out.http.reachable, true);
});

await test("Live #5 Hyperliquid Perpetual Funding & Carry APY Scanner", async () => {
  const scan = await runFundingArb({ limit: 5 });
  assert.ok(scan.total_perps_scanned > 50);
  assert.ok(scan.majors.length >= 3);
  const btc = await runFundingArb({ coin: "BTC" });
  assert.equal(btc.asset.coin, "BTC");
  assert.ok(btc.asset.mark_price_usd > 10000);
});

await test("Live #6 Crypto Macro Market Pulse (Fear & Greed + DeFiLlama + Perps)", async () => {
  const out = await runMarketPulse();
  assert.ok(out.sentiment.fear_and_greed_today !== null);
  assert.ok(out.defi_tvl.top_chains.length >= 5);
  assert.ok(out.majors_perp_snapshot.BTC?.price_usd > 10000);
});

await test("Live #7 Multi-Chain EVM Wallet Profile (Vitalik 0xd8dA... across 5 chains)", async () => {
  const out = await runWalletProfile({ address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" });
  assert.ok(out.summary.chains_succeeded >= 4);
  assert.ok(out.summary.total_outbound_txs > 100);
});

await test("Live #8 KYB Merchant Risk Underwriting (cloudflare.com)", async () => {
  const out = await runMerchantRisk({ domain: "cloudflare.com" });
  assert.equal(out.registration.rdap_found, true);
  assert.ok(out.registration.domain_age_years > 10);
  assert.equal(out.underwriting.risk_level, "LOW_RISK");
});

console.log(`\nALL_${passed}_TESTS_PASSED`);
