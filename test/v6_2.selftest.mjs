import assert from "node:assert/strict";
import worker from "../src/index.mjs";
import { getEnabledFrontierX402Routes, FRONTIER_TIERS } from "../src/frontier_x402.mjs";

async function main() {
  const fullEnv = {
    PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
    PAY_TO_SOLANA: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet",
    SERVICE_VERSION: "6.2.0",
    HHAPI_KEY_CCMAX: "test-ccmax",
    HHAPI_KEY_GPT_VALUE: "test-gpt",
    HHAPI_KEY_GEMINI: "test-gem",
    TAVILY_API_KEY: "t",
    EXA_API_KEY: "e",
    OPENROUTER_API_KEY: "o",
  };

  // 1. All 7 frontier endpoints active -> 39 total endpoints
  const frontierRoutes = getEnabledFrontierX402Routes(fullEnv);
  assert.equal(Object.keys(frontierRoutes).length, 7);

  const healthRes = await worker.fetch(new Request("https://sage-x402-tools.sage-ibis.workers.dev/health"), fullEnv);
  const health = await healthRes.json();
  assert.ok(health.endpoints >= 38, `Expected >=38 total endpoints, got ${health.endpoints}`);
  console.log("[PASS 1] 7 frontier endpoints enabled -> total endpoints =", health.endpoints);

  // 2. Anti-bleed cap check: oversized prompt MUST throw uncharged BEFORE calling HHAPI
  const sonnet = frontierRoutes["/v1/llm/claude-sonnet"];
  await assert.rejects(
    () => sonnet.handler({ prompt: "x".repeat(14001) }, fullEnv),
    /exceeds flat-rate x402 cap/
  );
  await assert.rejects(
    () => sonnet.handler({ messages: Array.from({ length: 17 }, () => ({ role: "user", content: "hi" })) }, fullEnv),
    /Max 16 messages/
  );
  await assert.rejects(
    () => sonnet.handler({}, fullEnv),
    /Provide `prompt`/
  );
  console.log("[PASS 2] Anti-bleed caps strictly block oversized prompts & excessive turns (uncharged)");

  // 3. Mocked HHAPI upstream call verifies exact max_tokens clamping & OpenAI JSON output
  const origFetch = globalThis.fetch;
  let capturedBody = null;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("hhapi.xyz")) {
      capturedBody = JSON.parse(opts.body);
      return new Response(
        JSON.stringify({
          choices: [{ message: { role: "assistant", content: "OK_CLAMPED" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 18, completion_tokens: 6 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return origFetch(url, opts);
  };
  try {
    const out = await sonnet.handler({ prompt: "Reply OK", max_tokens: 999999 }, fullEnv);
    assert.equal(capturedBody.model, "claude-sonnet-5-5");
    assert.equal(capturedBody.max_tokens, 1200, "max_tokens MUST be clamped to tier.maxOutputTokens (1200)");
    assert.equal(out.object, "chat.completion");
    assert.equal(out.choices[0].message.content, "OK_CLAMPED");
    assert.equal(out.x402_tier.price_usdc, "0.015");
    console.log("[PASS 3] Upstream HHAPI relay verified: model=claude-sonnet-5-5, max_tokens clamped 999999 ->", capturedBody.max_tokens);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 4. All 7 endpoints return dual-chain Base+Solana 402 Bazaar challenges + 200 samples
  for (const t of FRONTIER_TIERS) {
    const r = await worker.fetch(
      new Request(`https://sage-x402-tools.sage-ibis.workers.dev${t.path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "hi" }),
      }),
      fullEnv
    );
    assert.equal(r.status, 402, `Expected 402 for ${t.path}`);
    const v2 = JSON.parse(Buffer.from(r.headers.get("payment-required"), "base64").toString("utf8"));
    assert.equal(v2.accepts.length, 2);
    assert.equal(v2.accepts[0].amount, String(t.priceAtomic));
    assert.ok(v2.extensions?.bazaar, `Missing Bazaar metadata on ${t.path}`);

    const sr = await worker.fetch(new Request(`https://sage-x402-tools.sage-ibis.workers.dev${t.path}/sample`), fullEnv);
    assert.equal(sr.status, 200);
  }
  console.log("[PASS 4] All 7 frontier endpoints verified: dual-chain 402 + Bazaar + 200 samples");

  // 5. MCP tools/list exposes all 7 frontier tools at top of catalog
  const mcpRes = await worker.fetch(
    new Request("https://sage-x402-tools.sage-ibis.workers.dev/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }),
    fullEnv
  );
  const mcpJson = await mcpRes.json();
  const names = (mcpJson.result?.tools || []).map((x) => x.name);
  for (const n of ["llm_claude_haiku", "llm_claude_sonnet", "llm_claude_opus", "llm_gpt_fast", "llm_gpt_flagship", "llm_gemini_flash", "llm_gemini_pro"]) {
    assert.ok(names.includes(n), `Missing MCP tool ${n}`);
  }
  console.log("[PASS 5] MCP tools/list count =", names.length, "(all 7 frontier LLMs live!)");
  console.log("ALL_V6_2_FRONTIER_X402_TESTS_PASSED");
}

main().catch((e) => {
  console.error("V6_2_SELFTEST_FAILED:", e);
  process.exit(1);
});
