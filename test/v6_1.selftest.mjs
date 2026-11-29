import assert from "node:assert/strict";
import worker from "../src/index.mjs";
import { runSolanaJupiterQuote, runSolanaTokenGuard, runSolanaWalletPortfolio } from "../src/solana_alpha.mjs";

// Minimal in-memory D1 mock for testing telemetry logging & reporting
function createMockD1() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      let args = [];
      return {
        bind(...b) { args = b; return this; },
        async run() {
          if (/^INSERT INTO x402_telemetry/i.test(sql.trim())) {
            rows.push({
              id: rows.length + 1,
              created_at: args[0], path: args[1], method: args[2], event: args[3],
              network: args[4], price_atomic: args[5], latency_ms: args[6], reason: args[7], ua_prefix: args[8],
            });
          }
          return { success: true };
        },
        async all() {
          if (sql.includes("GROUP BY event")) {
            const map = new Map();
            for (const r of rows) {
              const e = map.get(r.event) || { event: r.event, count: 0, revenue_atomic: 0 };
              e.count++;
              if (r.event === "paid_200") e.revenue_atomic += r.price_atomic || 0;
              map.set(r.event, e);
            }
            return { results: [...map.values()] };
          }
          if (sql.includes("GROUP BY path")) {
            const map = new Map();
            for (const r of rows) {
              const e = map.get(r.path) || { path: r.path, total: 0, quotes: 0, paid: 0, errors: 0, avg_ms: 1, revenue_atomic: 0 };
              e.total++;
              if (r.event === "402_quote") e.quotes++;
              if (r.event === "paid_200") { e.paid++; e.revenue_atomic += r.price_atomic || 0; }
              map.set(r.path, e);
            }
            return { results: [...map.values()] };
          }
          if (sql.includes("GROUP BY network")) {
            return { results: [{ network: "none", total: rows.length, paid: 0, revenue_atomic: 0 }] };
          }
          return { results: rows.slice().reverse().slice(0, 30) };
        },
      };
    },
  };
}

async function main() {
  // 1. Live Jupiter Quote (1 SOL -> USDC) + edge cache hit
  const q1 = await runSolanaJupiterQuote({ input_mint: "SOL", output_mint: "USDC", ui_amount: 1 });
  assert.ok(q1.output.amount_ui > 10, `Unexpected SOL/USDC quote: ${q1.output.amount_ui}`);
  assert.equal(q1.cache_hit, false);
  const q2 = await runSolanaJupiterQuote({ input_mint: "SOL", output_mint: "USDC", ui_amount: 1 });
  assert.equal(q2.cache_hit, true);
  console.log("[PASS 1] Jupiter Quote: 1 SOL =", q1.output.amount_ui, "USDC | impact=", q1.price_impact_pct, "% | hops=", q1.hop_count);

  // 2. Live Solana Token Guard (BONK)
  const g1 = await runSolanaTokenGuard({ mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" });
  assert.equal(g1.authorities.mint_authority_active, false);
  assert.equal(g1.authorities.freeze_authority_active, false);
  assert.ok(g1.sources_consulted.goplus_solana || g1.sources_consulted.solana_rpc);
  console.log("[PASS 2] Solana Token Guard (BONK): decision=", g1.decision, "| score=", g1.risk_score_0_100, "| top10%=", g1.holder_concentration.top10_pct);

  // 3. Live Solana Wallet Portfolio (user Phantom Solana address)
  const w1 = await runSolanaWalletPortfolio({ address: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet" });
  assert.equal(w1.usdc_ata_initialized, true);
  assert.ok(w1.usdc_balance >= 0.5, `Expected >=0.5 Solana USDC, got ${w1.usdc_balance}`);
  console.log("[PASS 3] Solana Wallet Portfolio: USDC=", w1.usdc_balance, "| ATA=", w1.usdc_ata_initialized, "| totalUSD=", w1.total_portfolio_usd);

  // 4. Full Worker integration: Dual-chain 402 + D1 Telemetry + OpenAPI contact + MCP 30 tools
  const db = createMockD1();
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p) };
  const env = {
    PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
    PAY_TO_SOLANA: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet",
    SERVICE_VERSION: "6.1.0",
    ADMIN_SECRET: "test-admin-sec",
    DB: db,
  };

  // OpenAPI contact email check
  const oaRes = await worker.fetch(new Request("https://sage-x402-tools.sage-ibis.workers.dev/openapi.json"), env, ctx);
  const oa = await oaRes.json();
  assert.equal(oa.info.contact.email, "xujingyi20430@gmail.com");

  // 402 dual-chain quote on new Solana route triggers D1 telemetry
  const jup402 = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/solana/jupiter-quote", {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "selftest-bot/1.0" },
      body: JSON.stringify({ input_mint: "SOL", output_mint: "USDC", ui_amount: 1 }),
    }),
    env,
    ctx
  );
  assert.equal(jup402.status, 402);
  const v2 = JSON.parse(Buffer.from(jup402.headers.get("payment-required"), "base64").toString("utf8"));
  assert.equal(v2.accepts.length, 2, "Expected Base + Solana dual-chain accepts");
  assert.equal(v2.accepts[0].amount, "1000");
  assert.equal(v2.accepts[1].network, "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp");

  await Promise.all(pending);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].event, "402_quote");
  assert.equal(db.rows[0].path, "/v1/solana/jupiter-quote");

  // Admin telemetry report check (401 without secret, 200 with secret)
  const unauth = await worker.fetch(new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/admin/x402-telemetry"), env, ctx);
  assert.equal(unauth.status, 401);

  const rep = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/admin/x402-telemetry?hours=24", {
      headers: { "X-Admin-Secret": "test-admin-sec" },
    }),
    env,
    ctx
  );
  assert.equal(rep.status, 200);
  const repJson = await rep.json();
  assert.equal(repJson.ok, true);
  assert.equal(repJson.recent_events.length, 1);
  console.log("[PASS 4] Dual-chain 402 + D1 Telemetry + OpenAPI contact verified!");

  // MCP tools/list includes all 3 new Solana tools
  const mcpRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }),
    env,
    ctx
  );
  const mcpJson = await mcpRes.json();
  const names = (mcpJson.result?.tools || []).map(t => t.name);
  for (const n of ["solana_jupiter_quote", "solana_token_guard", "solana_wallet_portfolio"]) {
    assert.ok(names.includes(n), `Missing MCP tool ${n}`);
  }
  console.log("[PASS 5] MCP tools/list count =", names.length, "(includes all 3 Solana tools!)");
  console.log("ALL_V6_1_TESTS_PASSED");
}

main().catch(e => {
  console.error("V6_1_SELFTEST_FAILED:", e);
  process.exit(1);
});
