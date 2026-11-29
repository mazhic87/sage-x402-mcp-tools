import assert from "node:assert/strict";
import worker, { getActiveRoutes } from "../src/index.mjs";
import { runClaudeSonnet, runTavilyBasic, runExaNeural, runExaSimilar, runVisionAnalyze, runFalFluxPro } from "../src/premium.mjs";

const baseEnv = {
  PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
  FACILITATOR_URL: "https://facilitator.payai.network",
  SERVICE_VERSION: "4.2.0",
};

// 1. Without premium secrets, 4 v6_loop + 14 base + 2 alpha = 20 routes active
assert.equal(Object.keys(getActiveRoutes(baseEnv)).length, 20);
const h0 = await (await worker.fetch(new Request("https://example.workers.dev/health"), baseEnv)).json();
assert.equal(h0.endpoints, 20);
assert.equal(h0.premium_providers.tavily, false);
assert.equal(h0.premium_providers.exa, false);
assert.equal(h0.premium_providers.openrouter_free, false);
assert.equal(h0.premium_providers.openrouter_paid, false);
console.log("PASS [1]: 0 secrets -> 20 v6+base+alpha routes only");

// 2. With Tavily + Exa + $0 OpenRouter key (NO OPENROUTER_PAID_ENABLED), exactly 26 routes active; paid Claude/GPT stay 404!
const freeHeavyEnv = { ...baseEnv, TAVILY_API_KEY: "tvly-test", EXA_API_KEY: "exa-test", OPENROUTER_API_KEY: "sk-or-test" };
const r22 = getActiveRoutes(freeHeavyEnv);
assert.equal(Object.keys(r22).length, 26);
assert.ok(r22["/v1/search/web-live"]);
assert.ok(r22["/v1/search/exa-neural"]);
assert.ok(r22["/v1/search/exa-similar"]);
assert.ok(r22["/v1/ai/nemotron-550b"]);
assert.ok(r22["/v1/ai/vision-analyze"]);
assert.equal(r22["/v1/llm/claude-sonnet"], undefined);
assert.equal(r22["/v1/llm/gpt5-pro"], undefined);
const paidDormant = await worker.fetch(new Request("https://example.workers.dev/v1/llm/claude-sonnet", { method: "POST" }), freeHeavyEnv);
assert.equal(paidDormant.status, 404);
console.log("PASS [2]: $0 OpenRouter + Tavily + Exa -> 26 routes active, paid Claude/GPT strictly isolated (404)");

// 3. Adding OPENROUTER_PAID_ENABLED="1" + FAL_KEY unlocks all 30 routes
const fullEnv = { ...freeHeavyEnv, OPENROUTER_PAID_ENABLED: "1", FAL_KEY: "fal-test" };
assert.equal(Object.keys(getActiveRoutes(fullEnv)).length, 30);
console.log("PASS [3]: Full paid + Fal secrets unlock all 30 routes");

// 4. Strict input validation caps reject bad/oversized inputs BEFORE hitting upstream
await assert.rejects(() => runTavilyBasic({ query: "x".repeat(401) }, fullEnv), /400 char/);
await assert.rejects(() => runExaNeural({ query: "x".repeat(501) }, fullEnv), /500 char/);
await assert.rejects(() => runExaSimilar({ url: "ftp://bad.example" }, fullEnv), /valid public/);
await assert.rejects(() => runVisionAnalyze({ prompt: "hi" }, fullEnv), /image_url/);
await assert.rejects(() => runClaudeSonnet({ prompt: "x".repeat(17000) }, fullEnv), /hard cap/);
await assert.rejects(() => runFalFluxPro({ prompt: "x".repeat(1300) }, fullEnv), /1200 char/);
console.log("PASS [4]: All hard input caps reject invalid/oversized requests before upstream calls");

console.log("\nALL_4_V42_PREMIUM_TESTS_PASSED");
