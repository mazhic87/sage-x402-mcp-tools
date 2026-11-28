// D1-backed API Key Management, Per-Token OpenAI-Compatible Billing (/v1/models, /v1/chat/completions),
// Bearer Key Billing for all 22 utility endpoints, and Automated Base USDC Self-Service Top-Up.

import { BASE_USDC_ASSET, verifyAndSettleX402 } from "./x402.mjs";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
// Reject pre-launch historical txs (cutoff: 2026-11-28T07:00:00Z)
const TOPUP_CUTOFF_UNIX = 1795849200;
const MIN_TOPUP_MICROS = 100_000; // $0.10 USDC minimum top-up
const MAX_TOPUP_MICROS = 100_000_000; // $100.00 USDC cap per single top-up
const MIN_CHAT_BALANCE_MICROS = 100; // $0.0001 minimum balance required to start a chat call

// Per-Token Priced Models (inputMicrosPer1M & outputMicrosPer1M in 1e-6 USD per 1,000,000 tokens)
export const TOKEN_MODELS = [
  {
    id: "sage-llama-3.3-70b",
    aliases: ["llama-3.3-70b", "llama-3.3-70b-instruct"],
    name: "Llama 3.3 70B Fast (Cloudflare Edge)",
    zhName: "Llama 3.3 70B 极速版",
    zhDesc: "日常聊天、文案写作、翻译与总结主力模型，性价比极高",
    enDesc: "Fast general chat, writing, translation, and summarization on Cloudflare Edge.",
    provider: "Meta / Cloudflare Edge",
    backend: "workers_ai_chat",
    upstreamModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    contextWindow: 24000,
    inputUsdPer1M: "0.15",
    outputUsdPer1M: "0.45",
    inputMicrosPer1M: 150_000,
    outputMicrosPer1M: 450_000,
  },
  {
    id: "sage-gpt-oss-120b",
    aliases: ["gpt-oss-120b"],
    name: "GPT-OSS 120B Reasoning",
    zhName: "GPT-OSS 120B 深度推理",
    zhDesc: "120B 参数思维链推理模型，擅长逻辑分析、数学与复杂规划",
    enDesc: "Open-weight 120B reasoning model for logic, math, and complex analysis.",
    provider: "OpenAI OSS / Cloudflare Edge",
    backend: "workers_ai_responses",
    upstreamModel: "@cf/openai/gpt-oss-120b",
    contextWindow: 32000,
    inputUsdPer1M: "0.25",
    outputUsdPer1M: "0.75",
    inputMicrosPer1M: 250_000,
    outputMicrosPer1M: 750_000,
  },
  {
    id: "sage-qwen-coder-32b",
    aliases: ["qwen2.5-coder-32b", "qwen-coder-32b"],
    name: "Qwen 2.5 Coder 32B",
    zhName: "通义千问 Coder 32B 编程",
    zhDesc: "中文极佳，擅长代码编写、Bug 排查与智能合约审计",
    enDesc: "Strong Chinese & coding model for software engineering and smart contracts.",
    provider: "Alibaba Qwen / Cloudflare Edge",
    backend: "workers_ai_chat",
    upstreamModel: "@cf/qwen/qwen2.5-coder-32b-instruct",
    contextWindow: 32000,
    inputUsdPer1M: "0.12",
    outputUsdPer1M: "0.36",
    inputMicrosPer1M: 120_000,
    outputMicrosPer1M: 360_000,
  },
  {
    id: "sage-nemotron-550b",
    aliases: ["nemotron-550b", "nemotron-ultra-550b"],
    name: "NVIDIA Nemotron-3 Ultra 550B",
    zhName: "英伟达 Nemotron 550B 旗舰推理",
    zhDesc: "超大规模 550B 参数旗舰深度推理，适合长文研报与疑难问题",
    enDesc: "Frontier 550B parameter reasoning model routed via OpenRouter.",
    provider: "NVIDIA / OpenRouter",
    backend: "openrouter",
    upstreamModels: [
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "nvidia/nemotron-3.5-lightning:free",
      "openrouter/free",
    ],
    contextWindow: 64000,
    inputUsdPer1M: "0.20",
    outputUsdPer1M: "0.60",
    inputMicrosPer1M: 200_000,
    outputMicrosPer1M: 600_000,
  },
  {
    id: "sage-vision",
    aliases: ["vision-ocr", "sage-vision-ocr"],
    name: "Sage Multimodal Vision & OCR",
    zhName: "多模态看图识字 / OCR",
    zhDesc: "支持图文对话、截图识别、表格与图表数据提取",
    enDesc: "Multimodal vision chat, OCR extraction, and chart analysis.",
    provider: "Multimodal / OpenRouter",
    backend: "openrouter",
    upstreamModels: [
      "particle-ai/particle-1:free",
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
      "openrouter/free",
    ],
    contextWindow: 32000,
    inputUsdPer1M: "0.20",
    outputUsdPer1M: "0.60",
    inputMicrosPer1M: 200_000,
    outputMicrosPer1M: 600_000,
  },
];

export function resolveTokenModel(requestedModel) {
  const clean = String(requestedModel || "").trim().toLowerCase();
  if (!clean) return TOKEN_MODELS[0];
  return (
    TOKEN_MODELS.find(
      (m) => m.id.toLowerCase() === clean || (m.aliases || []).some((a) => a.toLowerCase() === clean)
    ) || null
  );
}

export function microsToUsdStr(micros) {
  const n = Number(micros || 0);
  if (!Number.isFinite(n)) return "0.000000";
  return (n / 1_000_000).toFixed(6);
}

export function estimateTokensFromText(text) {
  const s = String(text || "");
  if (!s) return 1;
  // CJK characters average ~1.5 chars/token, ASCII ~4 chars/token -> weighted approximation
  let cjk = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0x4e00 && code <= 0x9fff) cjk++;
  }
  const other = s.length - cjk;
  return Math.max(1, Math.ceil(cjk * 0.8 + other / 3.8));
}

export function computeTokenCostMicros(modelCfg, promptTokens, completionTokens) {
  const p = Math.max(0, Math.round(Number(promptTokens) || 0));
  const c = Math.max(0, Math.round(Number(completionTokens) || 0));
  const raw = (p * modelCfg.inputMicrosPer1M + c * modelCfg.outputMicrosPer1M) / 1_000_000;
  return Math.max(1, Math.ceil(raw));
}

export async function sha256Hex(str) {
  const data = new TextEncoder().encode(String(str));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(byteLen) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function extractBearerKey(request) {
  const auth = request.headers.get("authorization") || "";
  if (/^Bearer\s+/i.test(auth)) {
    const tok = auth.replace(/^Bearer\s+/i, "").trim();
    if (tok.startsWith("sk-sage-")) return tok;
  }
  const xk = (request.headers.get("x-api-key") || "").trim();
  if (xk.startsWith("sk-sage-")) return xk;
  return null;
}

function keyJson(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
      ...extraHeaders,
    },
  });
}

function openaiErr(message, type = "invalid_request_error", code = null, status = 400) {
  return keyJson({ error: { message, type, code } }, status);
}

export async function lookupApiKey(env, rawKey) {
  if (!env?.DB) throw new Error("D1 database binding (DB) is not configured");
  if (!rawKey || !rawKey.startsWith("sk-sage-")) return null;
  const hash = await sha256Hex(rawKey);
  const row = await env.DB.prepare(
    "SELECT id, name, key_prefix, balance_micros, used_micros, prompt_tokens_total, completion_tokens_total, request_count, enabled, created_at, last_used_at FROM api_keys WHERE key_hash = ?"
  )
    .bind(hash)
    .first();
  return row || null;
}

export async function chargeKeyAndLog(env, { keyId, endpoint, model, promptTokens = 0, completionTokens = 0, costMicros, latencyMs = 0, status = 200 }) {
  const now = new Date().toISOString();
  const p = Math.max(0, Math.round(Number(promptTokens) || 0));
  const c = Math.max(0, Math.round(Number(completionTokens) || 0));
  const cost = Math.max(0, Math.round(Number(costMicros) || 0));

  await env.DB.prepare(
    "UPDATE api_keys SET balance_micros = MAX(0, balance_micros - ?), used_micros = used_micros + ?, prompt_tokens_total = prompt_tokens_total + ?, completion_tokens_total = completion_tokens_total + ?, request_count = request_count + 1, last_used_at = ? WHERE id = ?"
  )
    .bind(cost, cost, p, c, now, keyId)
    .run();

  await env.DB.prepare(
    "INSERT INTO usage_logs (key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(keyId, endpoint, model, p, c, p + c, cost, Math.round(latencyMs), status, now)
    .run();

  const updated = await env.DB.prepare("SELECT balance_micros, used_micros FROM api_keys WHERE id = ?").bind(keyId).first();
  return updated || { balance_micros: 0, used_micros: cost };
}

// --- 1. Public OpenAI-Compatible Model List: GET /v1/models ---
export function handleListModels(env = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const hasOr = Boolean((env.OPENROUTER_API_KEY || "").trim());
  const data = TOKEN_MODELS.filter((m) => m.backend !== "openrouter" || hasOr).map((m) => ({
    id: m.id,
    object: "model",
    created: nowSec,
    owned_by: m.provider,
    name: m.name,
    zh_name: m.zhName,
    zh_description: m.zhDesc,
    en_description: m.enDesc,
    context_window: m.contextWindow,
    billing_type: "per_token",
    pricing: {
      currency: "USD",
      input_per_1m_tokens: m.inputUsdPer1M,
      output_per_1m_tokens: m.outputUsdPer1M,
      input_micros_per_1m: m.inputMicrosPer1M,
      output_micros_per_1m: m.outputMicrosPer1M,
    },
  }));
  return keyJson({ object: "list", data });
}

// --- 2. Key Management Endpoints: /v1/keys/* ---
export async function handleKeyRoutes({ request, env, path, origin }) {
  if (!env?.DB) return openaiErr("Key database unavailable", "server_error", "db_unavailable", 503);

  // POST /v1/keys/create { name }
  if (path === "/v1/keys/create" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const name = String(body?.name || "Default Key").trim().slice(0, 48) || "Default Key";
    const id = "key_" + randomHex(8);
    const rawKey = "sk-sage-" + randomHex(20);
    const keyHash = await sha256Hex(rawKey);
    const keyPrefix = rawKey.slice(0, 12) + "****" + rawKey.slice(-4);
    const now = new Date().toISOString();

    await env.DB.prepare(
      "INSERT INTO api_keys (id, name, key_hash, key_prefix, balance_micros, used_micros, prompt_tokens_total, completion_tokens_total, request_count, enabled, created_at) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 1, ?)"
    )
      .bind(id, name, keyHash, keyPrefix, now)
      .run();

    return keyJson({
      ok: true,
      id,
      name,
      api_key: rawKey,
      key_prefix: keyPrefix,
      balance_micros: 0,
      balance_usd: "0.000000",
      used_usd: "0.000000",
      enabled: true,
      base_url: `${origin}/v1`,
      created_at: now,
    }, 201);
  }

  // All remaining /v1/keys/* endpoints authenticate via Bearer sk-sage-...
  const rawKey = extractBearerKey(request);
  if (!rawKey) return openaiErr("Missing Authorization: Bearer sk-sage-... header", "authentication_error", "missing_api_key", 401);
  const keyRow = await lookupApiKey(env, rawKey);
  if (!keyRow) return openaiErr("Invalid or deleted API key", "authentication_error", "invalid_api_key", 401);

  // GET /v1/keys/me
  if (path === "/v1/keys/me" && request.method === "GET") {
    const logs = await env.DB.prepare(
      "SELECT id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at FROM usage_logs WHERE key_id = ? ORDER BY id DESC LIMIT 30"
    )
      .bind(keyRow.id)
      .all();
    const topups = await env.DB.prepare(
      "SELECT tx_hash, from_address, amount_micros, method, created_at FROM topups WHERE key_id = ? ORDER BY created_at DESC LIMIT 20"
    )
      .bind(keyRow.id)
      .all();

    return keyJson({
      ok: true,
      key: {
        id: keyRow.id,
        name: keyRow.name,
        key_prefix: keyRow.key_prefix,
        enabled: keyRow.enabled === 1,
        balance_micros: keyRow.balance_micros,
        balance_usd: microsToUsdStr(keyRow.balance_micros),
        used_micros: keyRow.used_micros,
        used_usd: microsToUsdStr(keyRow.used_micros),
        prompt_tokens_total: keyRow.prompt_tokens_total,
        completion_tokens_total: keyRow.completion_tokens_total,
        total_tokens: keyRow.prompt_tokens_total + keyRow.completion_tokens_total,
        request_count: keyRow.request_count,
        created_at: keyRow.created_at,
        last_used_at: keyRow.last_used_at,
      },
      usage_logs: (logs?.results || []).map((l) => ({ ...l, cost_usd: microsToUsdStr(l.cost_micros) })),
      topups: (topups?.results || []).map((t) => ({ ...t, amount_usd: microsToUsdStr(t.amount_micros) })),
    });
  }

  // POST /v1/keys/update { name?, enabled? }
  if (path === "/v1/keys/update" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const nextName = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 48) : keyRow.name;
    const nextEnabled = typeof body.enabled === "boolean" ? (body.enabled ? 1 : 0) : keyRow.enabled;
    await env.DB.prepare("UPDATE api_keys SET name = ?, enabled = ? WHERE id = ?").bind(nextName, nextEnabled, keyRow.id).run();
    return keyJson({ ok: true, id: keyRow.id, name: nextName, enabled: nextEnabled === 1 });
  }

  // POST /v1/keys/delete
  if (path === "/v1/keys/delete" && request.method === "POST") {
    await env.DB.prepare("DELETE FROM api_keys WHERE id = ?").bind(keyRow.id).run();
    return keyJson({ ok: true, deleted: true, id: keyRow.id });
  }

  // POST /v1/keys/topup-tx { tx_hash } — Verify real on-chain Base Mainnet USDC transfer to PAY_TO_EVM
  if (path === "/v1/keys/topup-tx" && request.method === "POST") {
    return handleTopupTx({ request, env, keyRow });
  }

  // POST /v1/keys/topup-x402 { amount_usd } — 0-Gas Browser Wallet x402 Base USDC top-up
  if (path === "/v1/keys/topup-x402" && request.method === "POST") {
    return handleTopupX402({ request, env, keyRow, origin });
  }

  return openaiErr("Unknown key endpoint", "invalid_request_error", "not_found", 404);
}

// --- 3. On-Chain Base USDC txHash Verification Top-Up (Replay-Proof!) ---
async function baseRpcCall(method, params, rpcFetcher = fetch) {
  const endpoints = ["https://mainnet.base.org", "https://base.llamarpc.com"];
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const r = await rpcFetcher(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) { lastErr = new Error(`Base RPC HTTP ${r.status}`); continue; }
      const j = await r.json();
      if (j.error) { lastErr = new Error(j.error.message || "RPC error"); continue; }
      return j.result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Base Mainnet RPC unavailable");
}

export async function verifyBaseUsdcDeposit({ txHash, payToEvm, rpcFetcher = fetch }) {
  const cleanHash = String(txHash || "").trim().toLowerCase();
  if (!/^0x[a-f0-9]{64}$/.test(cleanHash)) {
    throw new Error("Invalid Base transaction hash (must be 66-char 0x... hex)");
  }
  const targetTo = String(payToEvm || "").trim().toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(targetTo)) {
    throw new Error("Server PAY_TO_EVM wallet is not configured");
  }

  const receipt = await baseRpcCall("eth_getTransactionReceipt", [cleanHash], rpcFetcher);
  if (!receipt) throw new Error("Transaction not found or not yet confirmed on Base Mainnet");
  if (String(receipt.status || "").toLowerCase() !== "0x1") {
    throw new Error("Transaction failed/reverted on Base Mainnet");
  }

  const block = await baseRpcCall("eth_getBlockByNumber", [receipt.blockNumber, false], rpcFetcher);
  const blockTs = block?.timestamp ? Number(BigInt(block.timestamp)) : 0;
  if (!blockTs || blockTs < TOPUP_CUTOFF_UNIX) {
    throw new Error("Transaction predates key top-up launch window and cannot be claimed");
  }

  const usdcAddr = BASE_USDC_ASSET.toLowerCase();
  let totalMicros = 0n;
  let sender = null;
  for (const log of receipt.logs || []) {
    if (String(log.address || "").toLowerCase() !== usdcAddr) continue;
    const topics = log.topics || [];
    if (topics.length < 3 || String(topics[0]).toLowerCase() !== TRANSFER_TOPIC) continue;
    const toAddr = "0x" + String(topics[2]).slice(-40).toLowerCase();
    if (toAddr !== targetTo) continue;
    const fromAddr = "0x" + String(topics[1]).slice(-40).toLowerCase();
    const val = BigInt(log.data || "0x0");
    if (val > 0n) {
      totalMicros += val;
      if (!sender) sender = fromAddr;
    }
  }

  if (totalMicros <= 0n) {
    throw new Error(`No Base USDC transfer to ${payToEvm} found in this transaction`);
  }
  const amountMicros = Number(totalMicros);
  if (!Number.isSafeInteger(amountMicros) || amountMicros < MIN_TOPUP_MICROS) {
    throw new Error("Minimum top-up is $0.10 Base USDC");
  }
  return { txHash: cleanHash, fromAddress: sender, amountMicros, blockTimestamp: blockTs };
}

async function handleTopupTx({ request, env, keyRow }) {
  let body = {};
  try { body = await request.json(); } catch {}
  const cleanHash = String(body?.tx_hash || body?.txHash || "").trim().toLowerCase();
  if (!/^0x[a-f0-9]{64}$/.test(cleanHash)) {
    return openaiErr("Provide a valid 66-char Base Mainnet tx_hash (0x...)", "invalid_request_error", "invalid_tx_hash", 400);
  }

  const existing = await env.DB.prepare("SELECT tx_hash, key_id FROM topups WHERE tx_hash = ?").bind(cleanHash).first();
  if (existing) {
    return openaiErr("This Base transaction hash has already been credited", "invalid_request_error", "tx_already_credited", 409);
  }

  let deposit;
  try {
    deposit = await verifyBaseUsdcDeposit({ txHash: cleanHash, payToEvm: env.PAY_TO_EVM });
  } catch (e) {
    return openaiErr(e.message || "Deposit verification failed", "invalid_request_error", "deposit_verify_failed", 400);
  }

  const now = new Date().toISOString();
  try {
    // PRIMARY KEY on tx_hash guarantees atomic anti-replay even under concurrent requests
    await env.DB.prepare(
      "INSERT INTO topups (tx_hash, key_id, from_address, amount_micros, method, created_at) VALUES (?, ?, ?, ?, 'onchain_tx', ?)"
    )
      .bind(deposit.txHash, keyRow.id, deposit.fromAddress, deposit.amountMicros, now)
      .run();
  } catch {
    return openaiErr("This Base transaction hash has already been credited", "invalid_request_error", "tx_already_credited", 409);
  }

  await env.DB.prepare("UPDATE api_keys SET balance_micros = balance_micros + ? WHERE id = ?")
    .bind(deposit.amountMicros, keyRow.id)
    .run();
  const updated = await env.DB.prepare("SELECT balance_micros FROM api_keys WHERE id = ?").bind(keyRow.id).first();

  return keyJson({
    ok: true,
    credited_usd: microsToUsdStr(deposit.amountMicros),
    credited_micros: deposit.amountMicros,
    new_balance_usd: microsToUsdStr(updated?.balance_micros ?? keyRow.balance_micros + deposit.amountMicros),
    tx_hash: deposit.txHash,
    from_address: deposit.fromAddress,
  });
}

// --- 4. Instant 0-Gas Browser Wallet x402 Top-Up ---
async function handleTopupX402({ request, env, keyRow, origin }) {
  let body = {};
  try { body = await request.json(); } catch {}
  const amountUsdNum = Number(body?.amount_usd ?? body?.amount ?? 1);
  if (!Number.isFinite(amountUsdNum) || amountUsdNum < 0.1 || amountUsdNum > 100) {
    return openaiErr("amount_usd must be between 0.10 and 100.00 USDC", "invalid_request_error", "invalid_amount", 400);
  }
  const amountMicros = Math.round(amountUsdNum * 1_000_000);
  if (amountMicros < MIN_TOPUP_MICROS || amountMicros > MAX_TOPUP_MICROS) {
    return openaiErr("amount_usd out of allowed range ($0.10 - $100.00)", "invalid_request_error", "invalid_amount", 400);
  }
  const priceUsd = (amountMicros / 1_000_000).toFixed(2);

  const dynamicRoute = {
    path: "/v1/keys/topup-x402",
    name: `Sage API Key Top-Up ($${priceUsd} Base USDC)`,
    description: `Instant 0-gas Base USDC balance credit ($${priceUsd}) for API key ${keyRow.key_prefix}.`,
    priceUsd,
    priceAtomic: amountMicros,
    tags: ["topup", "api-key", "x402"],
    bazaarInput: { amount_usd: 1 },
    bazaarOutput: { ok: true, credited_usd: "1.000000" },
    inputSchema: { type: "object", properties: { amount_usd: { type: "number", minimum: 0.1, maximum: 100 } } },
  };

  // NOTE: Do NOT credit inside executeHandler! Only credit AFTER verifyAndSettleX402 confirms HTTP 200 settlement.
  const settleRes = await verifyAndSettleX402({
    request,
    env,
    route: dynamicRoute,
    resourceUrl: `${origin}/v1/keys/topup-x402`,
    executeHandler: async () => ({ pending_credit_micros: amountMicros, key_id: keyRow.id }),
  });

  if (settleRes.status !== 200) {
    return settleRes;
  }

  const settledJson = await settleRes.json().catch(() => ({}));
  const txId = String(settledJson?.payment?.transaction || ("x402_" + randomHex(16))).toLowerCase();
  const now = new Date().toISOString();

  await env.DB.prepare(
    "INSERT INTO topups (tx_hash, key_id, from_address, amount_micros, method, created_at) VALUES (?, ?, ?, ?, 'x402_topup', ?)"
  )
    .bind(txId, keyRow.id, null, amountMicros, now)
    .run();

  await env.DB.prepare("UPDATE api_keys SET balance_micros = balance_micros + ? WHERE id = ?")
    .bind(amountMicros, keyRow.id)
    .run();
  const updated = await env.DB.prepare("SELECT balance_micros FROM api_keys WHERE id = ?").bind(keyRow.id).first();

  return keyJson({
    ok: true,
    credited_usd: microsToUsdStr(amountMicros),
    credited_micros: amountMicros,
    new_balance_usd: microsToUsdStr(updated?.balance_micros ?? keyRow.balance_micros + amountMicros),
    transaction: txId,
    network: settledJson?.payment?.network || "eip155:8453",
  });
}

// --- 5. OpenAI-Compatible Per-Token Chat Completions: POST /v1/chat/completions ---
function extractTextFromWorkersAi(aiRes) {
  if (!aiRes) return "";
  if (Array.isArray(aiRes.output)) {
    const msg = aiRes.output.find((o) => o.type === "message") || aiRes.output[aiRes.output.length - 1];
    const txt = (msg?.content || []).map((c) => c.text || "").join("").trim();
    if (txt) return txt;
  }
  const choice = aiRes?.choices?.[0]?.message?.content;
  if (typeof choice === "string" && choice.trim()) return choice.trim();
  if (typeof aiRes.response === "string") return aiRes.response.trim();
  return "";
}

function flattenMessageContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => (typeof p === "string" ? p : p?.text || (p?.type === "image_url" ? "[image]" : "")))
      .join("\n");
  }
  return String(content || "");
}

async function runTokenModelInference(modelCfg, messages, opts, env) {
  const maxTokens = Math.min(Math.max(Math.round(Number(opts.max_tokens) || 1024), 16), 4096);
  const temperature = Number.isFinite(Number(opts.temperature)) ? Math.min(Math.max(Number(opts.temperature), 0), 1.5) : 0.6;
  const promptCharText = messages.map((m) => flattenMessageContent(m.content)).join("\n");

  if (modelCfg.backend === "workers_ai_responses") {
    if (!env?.AI || typeof env.AI.run !== "function") throw new Error("Workers AI binding unavailable");
    const sysParts = messages.filter((m) => m.role === "system").map((m) => flattenMessageContent(m.content));
    const convParts = messages.filter((m) => m.role !== "system").map((m) => `${m.role}: ${flattenMessageContent(m.content)}`);
    const aiRes = await env.AI.run(modelCfg.upstreamModel, {
      instructions: sysParts.join("\n") || "You are a helpful, accurate AI assistant.",
      input: convParts.join("\n"),
      reasoning: { effort: "low" },
    });
    const text = extractTextFromWorkersAi(aiRes);
    const pt = Number(aiRes?.usage?.input_tokens ?? aiRes?.usage?.prompt_tokens) || estimateTokensFromText(promptCharText);
    const ct = Number(aiRes?.usage?.output_tokens ?? aiRes?.usage?.completion_tokens) || estimateTokensFromText(text);
    return { text, promptTokens: pt, completionTokens: ct };
  }

  if (modelCfg.backend === "workers_ai_chat") {
    if (!env?.AI || typeof env.AI.run !== "function") throw new Error("Workers AI binding unavailable");
    const normMsgs = messages.map((m) => ({ role: m.role, content: flattenMessageContent(m.content) }));
    const aiRes = await env.AI.run(modelCfg.upstreamModel, {
      messages: normMsgs,
      max_tokens: maxTokens,
      temperature,
    });
    const text = extractTextFromWorkersAi(aiRes);
    const pt = Number(aiRes?.usage?.prompt_tokens) || estimateTokensFromText(promptCharText);
    const ct = Number(aiRes?.usage?.completion_tokens) || estimateTokensFromText(text);
    return { text, promptTokens: pt, completionTokens: ct };
  }

  // OpenRouter backend (Nemotron 550B / Vision)
  const orKey = (env.OPENROUTER_API_KEY || "").trim();
  if (!orKey) throw new Error("OPENROUTER_API_KEY is not configured");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${orKey}`,
      "HTTP-Referer": "https://sage-x402-tools.sage-ibis.workers.dev",
      "X-Title": "Sage AI Per-Token Gateway",
    },
    body: JSON.stringify({
      models: modelCfg.upstreamModels,
      route: "fallback",
      messages,
      max_tokens: maxTokens,
      temperature,
    }),
    signal: AbortSignal.timeout(28000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 220);
    throw new Error(`Upstream HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  const msg = j?.choices?.[0]?.message || {};
  const text = String(msg.content || msg.reasoning || "").trim();
  const pt = Number(j?.usage?.prompt_tokens) || estimateTokensFromText(promptCharText);
  const ct = Number(j?.usage?.completion_tokens) || estimateTokensFromText(text);
  return { text, promptTokens: pt, completionTokens: ct };
}

export async function handleChatCompletions({ request, env }) {
  if (!env?.DB) return openaiErr("Database unavailable", "server_error", "db_unavailable", 503);

  const rawKey = extractBearerKey(request);
  if (!rawKey) {
    return openaiErr(
      "Missing API key. Create a key in the API Keys page and pass Authorization: Bearer sk-sage-...",
      "authentication_error",
      "missing_api_key",
      401
    );
  }
  const keyRow = await lookupApiKey(env, rawKey);
  if (!keyRow) return openaiErr("Invalid API key", "authentication_error", "invalid_api_key", 401);
  if (keyRow.enabled !== 1) return openaiErr("This API key is currently disabled", "authentication_error", "key_disabled", 403);
  if (keyRow.balance_micros < MIN_CHAT_BALANCE_MICROS) {
    return openaiErr(
      `Insufficient balance ($${microsToUsdStr(keyRow.balance_micros)}). Top up Base USDC in Wallet & Billing to use per-token models.`,
      "insufficient_quota",
      "insufficient_quota",
      402
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return openaiErr("Request body must be valid JSON", "invalid_request_error", "invalid_json", 400);
  }

  const modelCfg = resolveTokenModel(body?.model || "sage-llama-3.3-70b");
  if (!modelCfg) {
    return openaiErr(
      `Unknown model '${body?.model}'. Call GET /v1/models to list available per-token models.`,
      "invalid_request_error",
      "model_not_found",
      400
    );
  }

  const messages = Array.isArray(body?.messages) ? body.messages.slice(-20) : [];
  if (messages.length === 0) {
    return openaiErr("Provide non-empty 'messages' array", "invalid_request_error", "missing_messages", 400);
  }
  const totalInputChars = messages.reduce((sum, m) => sum + flattenMessageContent(m?.content).length, 0);
  if (totalInputChars > 48000) {
    return openaiErr("Total input exceeds 48,000 char safety cap", "invalid_request_error", "context_length_exceeded", 400);
  }

  const t0 = Date.now();
  let result;
  try {
    result = await runTokenModelInference(modelCfg, messages, body, env);
  } catch (e) {
    return openaiErr(e.message || "Model inference failed (uncharged)", "api_error", "upstream_error", 502);
  }
  const latencyMs = Date.now() - t0;

  const costMicros = computeTokenCostMicros(modelCfg, result.promptTokens, result.completionTokens);
  const updated = await chargeKeyAndLog(env, {
    keyId: keyRow.id,
    endpoint: "/v1/chat/completions",
    model: modelCfg.id,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
    costMicros,
    latencyMs,
    status: 200,
  });

  const completionId = "chatcmpl-" + randomHex(12);
  const created = Math.floor(Date.now() / 1000);
  const usage = {
    prompt_tokens: result.promptTokens,
    completion_tokens: result.completionTokens,
    total_tokens: result.promptTokens + result.completionTokens,
  };
  const billing = {
    cost_micros: costMicros,
    cost_usd: microsToUsdStr(costMicros),
    remaining_balance_usd: microsToUsdStr(updated.balance_micros),
    input_usd_per_1m: modelCfg.inputUsdPer1M,
    output_usd_per_1m: modelCfg.outputUsdPer1M,
  };

  // OpenAI SSE Streaming Compatibility (for Cherry Studio / ChatBox / NextChat / Cursor)
  if (body?.stream === true) {
    const chunks = [];
    const text = result.text || "";
    const step = 48;
    for (let i = 0; i < text.length; i += step) {
      chunks.push(
        "data: " +
          JSON.stringify({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelCfg.id,
            choices: [{ index: 0, delta: i === 0 ? { role: "assistant", content: text.slice(i, i + step) } : { content: text.slice(i, i + step) }, finish_reason: null }],
          }) +
          "\n\n"
      );
    }
    chunks.push(
      "data: " +
        JSON.stringify({
          id: completionId,
          object: "chat.completion.chunk",
          created,
          model: modelCfg.id,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          usage,
          billing,
        }) +
        "\n\ndata: [DONE]\n\n"
    );
    return new Response(chunks.join(""), {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  return keyJson({
    id: completionId,
    object: "chat.completion",
    created,
    model: modelCfg.id,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: result.text },
        finish_reason: "stop",
      },
    ],
    usage,
    billing,
  });
}

// --- 6. Bearer API Key Settlement for ALL 22 Existing Paid /v1/* Utility Routes ---
export async function executePaidRouteWithApiKey({ request, env, route, executeHandler }) {
  const rawKey = extractBearerKey(request);
  if (!rawKey) return null; // Not a Bearer key call -> fall through to x402!
  if (!env?.DB) return openaiErr("Database unavailable", "server_error", "db_unavailable", 503);

  const keyRow = await lookupApiKey(env, rawKey);
  if (!keyRow) return openaiErr("Invalid API key", "authentication_error", "invalid_api_key", 401);
  if (keyRow.enabled !== 1) return openaiErr("API key is disabled", "authentication_error", "key_disabled", 403);

  const costMicros = Number(route.priceAtomic || 0);
  if (keyRow.balance_micros < costMicros) {
    return openaiErr(
      `Insufficient key balance ($${microsToUsdStr(keyRow.balance_micros)} < $${route.priceUsd}). Top up Base USDC in Wallet & Billing.`,
      "insufficient_quota",
      "insufficient_quota",
      402
    );
  }

  const t0 = Date.now();
  let data;
  try {
    data = await executeHandler();
  } catch (e) {
    return keyJson({ ok: false, error: e.message || "Execution failed", charged: false }, 400);
  }

  const updated = await chargeKeyAndLog(env, {
    keyId: keyRow.id,
    endpoint: route.path,
    model: route.path,
    promptTokens: 0,
    completionTokens: 0,
    costMicros,
    latencyMs: Date.now() - t0,
    status: 200,
  });

  return keyJson({
    ok: true,
    data,
    billing: {
      method: "api_key",
      cost_micros: costMicros,
      cost_usd: microsToUsdStr(costMicros),
      remaining_balance_usd: microsToUsdStr(updated.balance_micros),
    },
  });
}
