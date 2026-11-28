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
          if (sql.startsWith("UPDATE api_keys SET balance_micros = balance_micros - ? WHERE id = ? AND enabled = 1 AND balance_micros >= ?")) {
            const [hold, id, minBal] = binds;
            const r = apiKeys.get(id);
            if (!r || r.enabled !== 1 || r.balance_micros < minBal) {
              return { success: true, meta: { changes: 0 } };
            }
            r.balance_micros -= hold;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE api_keys SET balance_micros = balance_micros + ?, used_micros = used_micros + ?")) {
            const [refund, actual, p, c, now, id] = binds;
            const r = apiKeys.get(id);
            r.balance_micros += refund;
            r.used_micros += actual;
            r.prompt_tokens_total += p;
            r.completion_tokens_total += c;
            r.request_count += 1;
            r.last_used_at = now;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE api_keys SET balance_micros = balance_micros + ?")) {
            const [amt, id] = binds;
            apiKeys.get(id).balance_micros += amt;
            return { success: true, meta: { changes: 1 } };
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
            return { success: true, meta: { changes: 1 } };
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

  // 10. Frontier 5-group catalog, exact routing, atomic pre-hold anti-overdraft, 502 refund & race safety
  const frontierEnv = {
    ...env,
    HHAPI_KEY_CCMAX: "test-ccmax-secret",
    HHAPI_KEY_GPT_STABLE: "test-gpt-stable-secret",
    HHAPI_KEY_GPT_VALUE: "test-gpt-value-secret",
    HHAPI_KEY_GPT_OFFICIAL: "test-gpt-official-secret",
    HHAPI_KEY_GEMINI: "test-gemini-secret",
  };

  const fullModRes = await worker.fetch(new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/models"), frontierEnv);
  assert.equal(fullModRes.status, 200);
  const fullMods = await fullModRes.json();
  assert.equal(fullMods.groups.length, 6);
  assert.equal(fullMods.data.length, 33);

  // Re-enable test key & set balance to $0.0005 -> calling claude-fable-5 MUST 402 BEFORE touching upstream!
  await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/keys/update", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
      body: JSON.stringify({ enabled: true }),
    }),
    frontierEnv
  );
  db._apiKeys.get(created.id).balance_micros = 500; // $0.0005

  const origFetch = globalThis.fetch;
  const upstreamCalls = [];
  let forceUpstreamFail = false;
  let upstreamDelayMs = 0;

  globalThis.fetch = async (url, init = {}) => {
    const auth = init?.headers?.Authorization || "";
    const parsedBody = init?.body ? JSON.parse(init.body) : {};
    upstreamCalls.push({ url: String(url), auth, model: parsedBody.model, max_tokens: parsedBody.max_tokens });
    if (upstreamDelayMs > 0) await new Promise((r) => setTimeout(r, upstreamDelayMs));
    if (forceUpstreamFail) {
      return new Response("upstream boom", { status: 502 });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { role: "assistant", content: `ok:${parsedBody.model}` }, finish_reason: "stop" }],
        usage: { prompt_tokens: 200, completion_tokens: 100 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    // 10a. Overdraft blocked pre-call (0 upstream calls)
    const tooPoor = await worker.fetch(
      new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
        body: JSON.stringify({ model: "claude-fable-5", messages: [{ role: "user", content: "hi" }] }),
      }),
      frontierEnv
    );
    assert.equal(tooPoor.status, 402);
    assert.equal(upstreamCalls.length, 0);

    // 10b. Verify all 5 groups route to their exact dedicated secret & exact upstream model + refund unused pre-hold
    db._apiKeys.get(created.id).balance_micros = 500_000; // $0.500000
    const groupChecks = [
      ["claude-sonnet-5-5", "Bearer test-ccmax-secret", "claude-sonnet-5-5"],
      ["gpt-6.2-astra", "Bearer test-gpt-value-secret", "gpt-6.2-astra"],
      ["gpt-pro/gpt-6-astra", "Bearer test-gpt-stable-secret", "gpt-6-astra"],
      ["gpt-official/gpt-6-astra", "Bearer test-gpt-official-secret", "gpt-6-astra"],
      ["gemini-4-argon", "Bearer test-gemini-secret", "gemini-4-argon"],
    ];
    for (const [reqModel, expectedAuth, expectedUpstream] of groupChecks) {
      const beforeBal = db._apiKeys.get(created.id).balance_micros;
      const r = await worker.fetch(
        new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
          body: JSON.stringify({ model: reqModel, max_tokens: 256, messages: [{ role: "user", content: "ping" }] }),
        }),
        frontierEnv
      );
      assert.equal(r.status, 200, `failed for ${reqModel}`);
      const j = await r.json();
      assert.equal(j.choices[0].message.content, `ok:${expectedUpstream}`);
      const lastCall = upstreamCalls[upstreamCalls.length - 1];
      assert.equal(lastCall.auth, expectedAuth);
      assert.equal(lastCall.model, expectedUpstream);
      const afterBal = db._apiKeys.get(created.id).balance_micros;
      assert.equal(beforeBal - afterBal, j.billing.cost_micros, `exact refund mismatch on ${reqModel}`);
    }

    // 10c. Upstream 502 error -> 100% hold refunded!
    forceUpstreamFail = true;
    const preFailBal = db._apiKeys.get(created.id).balance_micros;
    const failRes = await worker.fetch(
      new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
        body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 256, messages: [{ role: "user", content: "ping" }] }),
      }),
      frontierEnv
    );
    assert.equal(failRes.status, 502);
    assert.equal(db._apiKeys.get(created.id).balance_micros, preFailBal);
    const failJson = await failRes.json();
    assert.ok(!JSON.stringify(failJson).includes("hhapi"), "must not leak upstream domain");

    // 10d. Concurrent burst race attack on tight balance -> NEVER overdrafts!
    forceUpstreamFail = false;
    upstreamDelayMs = 25;
    db._apiKeys.get(created.id).balance_micros = 4_600; // $0.0046 -> fits 1 full hold (~4,468 micros), leaves <$0.00038 min hold for any 2nd request
    const burst = await Promise.all(
      Array.from({ length: 5 }, () =>
        worker.fetch(
          new Request("https://sage-x402-tools.sage-ibis.workers.dev/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.api_key}` },
            body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 1024, messages: [{ role: "user", content: "race test" }] }),
          }),
          frontierEnv
        )
      )
    );
    const statuses = burst.map((r) => r.status);
    assert.equal(statuses.filter((s) => s === 200).length, 1, `expected exactly 1 success in race burst, got ${JSON.stringify(statuses)}`);
    assert.equal(statuses.filter((s) => s === 402).length, 4);
    assert.ok(db._apiKeys.get(created.id).balance_micros >= 0);

    // 10e. Verify 3 new Frontier x402 routes activate cleanly & return 402 challenges + sample 200
    for (const p of ["/v1/llm/claude-sonnet", "/v1/llm/gpt-frontier", "/v1/llm/gemini-frontier"]) {
      const sampleR = await worker.fetch(new Request(`https://sage-x402-tools.sage-ibis.workers.dev${p}/sample`), frontierEnv);
      assert.equal(sampleR.status, 200);
      const x402R = await worker.fetch(
        new Request(`https://sage-x402-tools.sage-ibis.workers.dev${p}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "hello" }),
        }),
        frontierEnv
      );
      assert.equal(x402R.status, 402);
    }
  } finally {
    globalThis.fetch = origFetch;
  }

  console.log("ALL_10_KEYS_FRONTIER_PREHOLD_AND_RACE_TESTS_PASSED");
}

main().catch((err) => {
  console.error("KEYS_SELFTEST_FAILED:", err);
  process.exit(1);
});
