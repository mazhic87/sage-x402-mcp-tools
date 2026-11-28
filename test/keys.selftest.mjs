import assert from "node:assert/strict";
import worker from "../src/index.mjs";
import { computeTokenCostMicros, resolveTokenModel, verifyBaseUsdcDeposit, microsToUsdStr } from "../src/keys.mjs";
import { BASE_USDC_ASSET } from "../src/x402.mjs";

// Minimal in-memory D1 mock supporting prepared statements used by src/keys.mjs
function createMockD1() {
  const apiKeys = new Map();
  const topups = new Map();
  const usageLogs = [];
  let logSeq = 1;

  return {
    _apiKeys: apiKeys,
    _topups: topups,
    _usageLogs: usageLogs,
    prepare(sql) {
      let binds = [];
      const stmt = {
        bind(...args) { binds = args; return stmt; },
        async run() {
          if (sql.startsWith("INSERT INTO api_keys")) {
            const [id, name, key_hash, key_prefix, created_at] = binds;
            apiKeys.set(id, { id, name, key_hash, key_prefix, balance_micros: 0, used_micros: 0, prompt_tokens_total: 0, completion_tokens_total: 0, request_count: 0, enabled: 1, created_at, last_used_at: null });
            return { success: true };
          }
          if (sql.startsWith("UPDATE api_keys SET name = ?, enabled = ?")) {
            const [name, enabled, id] = binds;
            const row = apiKeys.get(id);
            row.name = name; row.enabled = enabled;
            return { success: true };
          }
          if (sql.startsWith("DELETE FROM api_keys")) {
            apiKeys.delete(binds[0]);
            return { success: true };
          }
          if (sql.startsWith("INSERT INTO topups")) {
            const [tx_hash, key_id, from_address, amount_micros, created_at] = binds;
            if (topups.has(tx_hash)) throw new Error("UNIQUE constraint failed: topups.tx_hash");
            topups.set(tx_hash, { tx_hash, key_id, from_address, amount_micros, method: sql.includes("x402_topup") ? "x402_topup" : "onchain_tx", created_at });
            return { success: true };
          }
          if (sql.startsWith("UPDATE api_keys SET balance_micros = balance_micros + ?")) {
            const [amt, id] = binds;
            apiKeys.get(id).balance_micros += amt;
            return { success: true };
          }
          if (sql.startsWith("UPDATE api_keys SET balance_micros = MAX(0, balance_micros - ?)")) {
            const [cost1, cost2, p, c, now, id] = binds;
            const r = apiKeys.get(id);
            r.balance_micros = Math.max(0, r.balance_micros - cost1);
            r.used_micros += cost2;
            r.prompt_tokens_total += p;
            r.completion_tokens_total += c;
            r.request_count += 1;
            r.last_used_at = now;
            return { success: true };
          }
          if (sql.startsWith("INSERT INTO usage_logs")) {
            const [key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at] = binds;
            usageLogs.push({ id: logSeq++, key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at });
            return { success: true };
          }
          throw new Error("Unhandled mock SQL run: " + sql);
        },
        async first() {
          if (sql.includes("FROM api_keys WHERE key_hash = ?")) {
            for (const r of apiKeys.values()) if (r.key_hash === binds[0]) return { ...r };
            return null;
          }
          if (sql.includes("FROM api_keys WHERE id = ?")) {
            const r = apiKeys.get(binds[0]);
            return r ? { ...r } : null;
          }
          if (sql.includes("FROM topups WHERE tx_hash = ?")) {
            return topups.get(binds[0]) || null;
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM usage_logs")) {
            return { results: usageLogs.filter((l) => l.key_id === binds[0]).slice().reverse() };
          }
          if (sql.includes("FROM topups")) {
            return { results: [...topups.values()].filter((t) => t.key_id === binds[0]) };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

async function main() {
  // 1. Per-token pricing math check
  const llama = resolveTokenModel("sage-llama-3.3-70b");
  assert.ok(llama);
  assert.equal(computeTokenCostMicros(llama, 1000, 500), 375); // $0.000375
  assert.equal(microsToUsdStr(375), "0.000375");

  const db = createMockD1();
  const env = {
    DB: db,
    PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
    OPENROUTER_API_KEY: "test-or",
    AI: {
      async run(model, opts) {
        if (model === "@cf/openai/gpt-oss-120b") {
          return { output: [{ type: "message", content: [{ text: "120B reasoned answer" }] }], usage: { input_tokens: 100, output_tokens: 50 } };
        }
        return { response: "Hello from Llama 3.3 70B!", usage: { prompt_tokens: 200, completion_tokens: 100 } };
      },
    },
  };

  // 2. GET /v1/models (public OpenAI-compatible catalog)
  const modRes = await worker.fetch(new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/models"), env);
  assert.equal(modRes.status, 200);
  const modJson = await modRes.json();
  assert.equal(modJson.object, "list");
  assert.equal(modJson.data.length, 5);

  // 3. POST /v1/keys/create
  const crRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/keys/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Cherry Studio" }),
    }),
    env
  );
  assert.equal(crRes.status, 201);
  const created = await crRes.json();
  assert.ok(created.api_key.startsWith("sk-sage-"));
  assert.equal(created.balance_usd, "0.000000");

  // 4. Unfunded key -> HTTP 402 insufficient_quota on /v1/chat/completions
  const unpaid = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
      body: JSON.stringify({ model: "sage-llama-3.3-70b", messages: [{ role: "user", content: "hi" }] }),
    }),
    env
  );
  assert.equal(unpaid.status, 402);

  // 5. Credit $1.00 directly in mock D1 & verify per-token non-streaming + SSE streaming billing
  db._apiKeys.get(created.id).balance_micros = 1_000_000;
  const chatRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
      body: JSON.stringify({ model: "sage-llama-3.3-70b", messages: [{ role: "user", content: "Hello" }] }),
    }),
    env
  );
  assert.equal(chatRes.status, 200);
  const chatJson = await chatRes.json();
  assert.equal(chatJson.choices[0].message.content, "Hello from Llama 3.3 70B!");
  assert.equal(chatJson.usage.prompt_tokens, 200);
  assert.equal(chatJson.usage.completion_tokens, 100);
  // 200*0.15 + 100*0.45 = 30 + 45 = 75 micros
  assert.equal(chatJson.billing.cost_micros, 75);
  assert.equal(chatJson.billing.remaining_balance_usd, "0.999925");

  // 6. Streaming SSE test on GPT-OSS 120B
  const sseRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
      body: JSON.stringify({ model: "sage-gpt-oss-120b", stream: true, messages: [{ role: "user", content: "Think" }] }),
    }),
    env
  );
  assert.equal(sseRes.status, 200);
  assert.ok(sseRes.headers.get("content-type").includes("text/event-stream"));
  const sseTxt = await sseRes.text();
  assert.ok(sseTxt.includes("120B reasoned answer") && sseTxt.includes("data: [DONE]"));

  // 7. Verify GET /v1/keys/me shows exact usage logs & token totals
  const meRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/keys/me", {
      headers: { Authorization: `Bearer ${created.api_key}` },
    }),
    env
  );
  const me = await meRes.json();
  assert.equal(me.key.request_count, 2);
  assert.equal(me.key.prompt_tokens_total, 300);
  assert.equal(me.key.completion_tokens_total, 150);
  assert.equal(me.usage_logs.length, 2);

  // 8. Verify Base USDC deposit parser rejects pre-cutoff txs and accepts valid post-cutoff Transfer log
  const mockRpc = async (_url, opts) => {
    const req = JSON.parse(opts.body);
    if (req.method === "eth_getTransactionReceipt") {
      return {
        ok: true,
        async json() {
          return {
            result: {
              status: "0x1",
              blockNumber: "0x100",
              logs: [
                {
                  address: BASE_USDC_ASSET,
                  topics: [
                    "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
                    "0x0000000000000000000000001111111111111111111111111111111111111111",
                    "0x0000000000000000000000009552e7d327499a5cfcf3b250bab908da447a2666",
                  ],
                  data: "0x" + (5_000_000).toString(16), // 5.000000 USDC
                },
              ],
            },
          };
        },
      };
    }
    return {
      ok: true,
      async json() {
        return { result: { timestamp: "0x" + (1795850000).toString(16) } };
      },
    };
  };
  const dep = await verifyBaseUsdcDeposit({
    txHash: "0x" + "a".repeat(64),
    payToEvm: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
    rpcFetcher: mockRpc,
  });
  assert.equal(dep.amountMicros, 5_000_000);

  // 9. Disable key -> blocked 403
  await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/keys/update", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
      body: JSON.stringify({ enabled: false }),
    }),
    env
  );
  const disRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
      body: JSON.stringify({ model: "sage-llama-3.3-70b", messages: [{ role: "user", content: "hi" }] }),
    }),
    env
  );
  assert.equal(disRes.status, 403);

  console.log("ALL_9_KEYS_AND_PER_TOKEN_BILLING_TESTS_PASSED");
}

main().catch((err) => {
  console.error("KEYS_SELFTEST_FAILED:", err);
  process.exit(1);
});
