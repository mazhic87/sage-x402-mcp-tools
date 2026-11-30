// Sage x402 v6.3.0 — Dynamic 4-Tier Context Pricing for Full-Blood Frontier LLM x402 Endpoints
// Supports 12k -> 36k -> 96k -> 180k input tokens & up to 16,384 output tokens automatically.
// Every tier is priced with mathematically airtight anti-bleed margins (>=50%-85% positive gross margin).

import { TOKEN_MODELS, runTokenModelInference } from "./keys.mjs";

export const TIER_LIMITS = [
  { id: "standard", label: "Standard (<=12k)", maxInputTokens: 12000, maxOutputTokens: 2048, defaultMaxTokens: 1024, maxMessages: 24 },
  { id: "extended", label: "Extended (12k-36k)", maxInputTokens: 36000, maxOutputTokens: 4096, defaultMaxTokens: 2048, maxMessages: 40 },
  { id: "deep", label: "Deep (36k-96k)", maxInputTokens: 96000, maxOutputTokens: 8192, defaultMaxTokens: 4096, maxMessages: 64 },
  { id: "ultra", label: "Ultra (96k-180k)", maxInputTokens: 180000, maxOutputTokens: 16384, defaultMaxTokens: 4096, maxMessages: 64 },
];

// Conservative worst-case token estimator (CJK ~1.1 tok/char, ASCII/code ~1 tok/3.4 chars)
export function estimateConservativeTokens(text) {
  const s = String(text || "");
  if (!s) return 0;
  let cjk = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3000 && c <= 0x30ff) || (c >= 0xac00 && c <= 0xd7af)) cjk++;
  }
  const other = s.length - cjk;
  return Math.max(1, Math.ceil(cjk * 1.1 + other / 3.4));
}

export function extractNormalizedMessages(input = {}) {
  const messages = [];
  if (Array.isArray(input?.messages) && input.messages.length > 0) {
    for (const m of input.messages) {
      if (!m || typeof m !== "object" || !m.role) continue;
      const role = ["system", "user", "assistant"].includes(String(m.role).toLowerCase())
        ? String(m.role).toLowerCase()
        : "user";
      const content = typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "");
      messages.push({ role, content });
    }
  } else if (typeof input?.prompt === "string" && input.prompt.trim()) {
    if (typeof input?.system === "string" && input.system.trim()) {
      messages.push({ role: "system", content: input.system.trim() });
    }
    messages.push({ role: "user", content: input.prompt.trim() });
  } else if (typeof input?.question === "string" && input.question.trim()) {
    if (typeof input?.system === "string" && input.system.trim()) {
      messages.push({ role: "system", content: input.system.trim() });
    }
    messages.push({ role: "user", content: input.question.trim() });
  } else if (typeof input?.messages === "string" && input.messages.trim()) {
    messages.push({ role: "user", content: input.messages.trim() });
  }
  return messages;
}

export function estimateInputPayloadTokens(input = {}) {
  const messages = extractNormalizedMessages(input);
  if (messages.length === 0) return { messages, totalChars: 0, estimatedTokens: 0 };
  let totalChars = 0;
  let estimatedTokens = 0;
  for (const m of messages) {
    const content = String(m.content || "");
    totalChars += content.length;
    estimatedTokens += estimateConservativeTokens(content) + 8;
  }
  return { messages, totalChars, estimatedTokens };
}

function makeTierSchedule(prices, overrides = {}) {
  return TIER_LIMITS.map((base, idx) => {
    const priceUsd = prices[idx];
    const priceAtomic = Math.round(Number(priceUsd) * 1_000_000);
    const ov = overrides[base.id] || {};
    return {
      ...base,
      ...ov,
      priceUsd,
      priceAtomic,
    };
  });
}

export function buildTierResolver(baseRoute, schedule) {
  return function resolveTier(input = {}) {
    const { estimatedTokens, totalChars } = estimateInputPayloadTokens(input);
    const reqMax = Number(input?.max_tokens);
    const explicitOut = Number.isFinite(reqMax) && reqMax > 0 ? Math.round(reqMax) : 0;
    const reqTierId = String(input?.tier || "").trim().toLowerCase();
    const minIdxByName = schedule.findIndex((t) => t.id === reqTierId);

    let chosen = schedule[schedule.length - 1];
    for (let i = Math.max(0, minIdxByName); i < schedule.length; i++) {
      const t = schedule[i];
      if (estimatedTokens <= t.maxInputTokens && (explicitOut === 0 || explicitOut <= t.maxOutputTokens)) {
        chosen = t;
        break;
      }
    }

    return {
      ...baseRoute,
      priceUsd: chosen.priceUsd,
      priceAtomic: chosen.priceAtomic,
      activeTier: chosen,
      tierQuote: {
        tier: chosen.id,
        label: chosen.label,
        price_usdc: chosen.priceUsd,
        input_tokens_est: estimatedTokens,
        input_chars: totalChars,
        max_input_tokens: chosen.maxInputTokens,
        max_output_tokens: chosen.maxOutputTokens,
        tiers: schedule.map((t) => ({
          tier: t.id,
          max_input_tokens: t.maxInputTokens,
          max_output_tokens: t.maxOutputTokens,
          price_usdc: t.priceUsd,
        })),
      },
    };
  };
}

const FRONTIER_TIERS = [
  {
    path: "/v1/llm/claude-sonnet",
    modelId: "claude-sonnet-5-5",
    secretEnv: "HHAPI_KEY_CCMAX",
    name: "Pure Anthropic Claude Sonnet 5.5 Flagship (Zero-Injection · 4 Tiers)",
    description:
      "Pay-per-call zero-injection Anthropic Claude Sonnet 5.5 via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.015, <=36k $0.045, <=96k $0.115, <=180k $0.225 (up to 16,384 output tokens).",
    schedule: makeTierSchedule(["0.015", "0.045", "0.115", "0.225"], {
      standard: { maxOutputTokens: 1500, defaultMaxTokens: 900 },
    }),
    tags: ["llm", "claude", "claude-sonnet", "anthropic", "coding", "agent", "flagship", "tiered", "x402"],
  },
  {
    path: "/v1/llm/claude-opus",
    modelId: "claude-opus-5-5",
    secretEnv: "HHAPI_KEY_CCMAX",
    name: "Pure Anthropic Claude Opus 5.5 Apex (Zero-Injection · 4 Tiers)",
    description:
      "Pay-per-call zero-injection Anthropic Claude Opus 5.5 apex architecture & deep research via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.030, <=36k $0.090, <=96k $0.225, <=180k $0.430.",
    schedule: makeTierSchedule(["0.030", "0.090", "0.225", "0.430"], {
      standard: { maxOutputTokens: 1500, defaultMaxTokens: 1000 },
    }),
    tags: ["llm", "claude", "claude-opus", "anthropic", "apex", "reasoning", "architecture", "tiered", "x402"],
  },
  {
    path: "/v1/llm/gpt-flagship",
    modelId: "gpt-6.2-astra",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    fallbackSecretEnv: "HHAPI_KEY_GPT_STABLE",
    name: "Full-IQ OpenAI GPT-6.2 Astra Flagship (4 Tiers)",
    description:
      "Pay-per-call full-IQ OpenAI GPT-6.2 Astra via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.005, <=36k $0.010, <=96k $0.024, <=180k $0.048 (up to 16,384 output tokens).",
    schedule: makeTierSchedule(["0.005", "0.010", "0.024", "0.048"]),
    tags: ["llm", "gpt", "gpt-6.2", "flagship", "openai", "reasoning", "coding", "tiered", "x402"],
  },
  {
    path: "/v1/llm/gpt-frontier",
    modelId: "gpt-6.2-astra",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    fallbackSecretEnv: "HHAPI_KEY_GPT_STABLE",
    name: "OpenAI GPT-6.2 Astra Frontier LLM (Full-IQ · 4 Tiers)",
    description:
      "Pay-per-call full-IQ OpenAI GPT-6.2 Astra frontier reasoning via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.005, <=36k $0.010, <=96k $0.024, <=180k $0.048.",
    schedule: makeTierSchedule(["0.005", "0.010", "0.024", "0.048"]),
    tags: ["openai", "gpt-6", "gpt-6.2-astra", "llm", "frontier-ai", "reasoning", "tiered", "x402"],
  },
  {
    path: "/v1/llm/gemini-pro",
    modelId: "gemini-4-argon",
    secretEnv: "HHAPI_KEY_GEMINI",
    name: "Google Gemini 4 Argon Frontier Reasoning (4 Tiers)",
    description:
      "Pay-per-call Google Gemini 4 Argon flagship reasoning via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.006, <=36k $0.014, <=96k $0.034, <=180k $0.068 (up to 16,384 output tokens).",
    schedule: makeTierSchedule(["0.006", "0.014", "0.034", "0.068"]),
    tags: ["llm", "gemini", "gemini-4", "google", "frontier", "reasoning", "tiered", "x402"],
  },
  {
    path: "/v1/llm/gemini-frontier",
    modelId: "gemini-4-argon",
    secretEnv: "HHAPI_KEY_GEMINI",
    name: "Google Gemini 4 Argon Frontier LLM (4 Tiers)",
    description:
      "Pay-per-call Google Gemini 4 Argon frontier reasoning via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.005, <=36k $0.014, <=96k $0.034, <=180k $0.068.",
    schedule: makeTierSchedule(["0.005", "0.014", "0.034", "0.068"]),
    tags: ["google", "gemini", "gemini-4-argon", "llm", "frontier-ai", "multimodal", "tiered", "x402"],
  },
  {
    path: "/v1/llm/claude-haiku",
    modelId: "claude-haiku-5-5",
    secretEnv: "HHAPI_KEY_CCMAX",
    name: "Pure Anthropic Claude Haiku 5.5 Fast (4 Tiers)",
    description:
      "Pay-per-call zero-injection Anthropic Claude Haiku 5.5 via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.002, <=36k $0.004, <=96k $0.009, <=180k $0.018 (up to 16,384 output tokens).",
    schedule: makeTierSchedule(["0.002", "0.004", "0.009", "0.018"]),
    tags: ["llm", "claude", "claude-haiku", "anthropic", "fast", "chat", "tiered", "x402"],
  },
  {
    path: "/v1/llm/gpt-fast",
    modelId: "gpt-6.2-sol",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    fallbackSecretEnv: "HHAPI_KEY_GPT_STABLE",
    name: "Full-IQ OpenAI GPT-6.2 Sol Fast (4 Tiers)",
    description:
      "Pay-per-call full-IQ GPT-6.2 Sol via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.002, <=36k $0.004, <=96k $0.008, <=180k $0.015 (up to 16,384 output tokens).",
    schedule: makeTierSchedule(["0.002", "0.004", "0.008", "0.015"]),
    tags: ["llm", "gpt", "gpt-6.2", "openai", "chat", "coding", "fast", "tiered", "x402"],
  },
  {
    path: "/v1/llm/gemini-flash",
    modelId: "gemini-3.8-flash",
    secretEnv: "HHAPI_KEY_GEMINI",
    name: "Google Gemini 3.8 Flash Fast (4 Tiers)",
    description:
      "Pay-per-call Google Gemini 3.8 Flash via Base or Solana USDC x402 with automatic 4-tier context scaling: <=12k tokens $0.003, <=36k $0.006, <=96k $0.014, <=180k $0.026 (up to 16,384 output tokens).",
    schedule: makeTierSchedule(["0.003", "0.006", "0.014", "0.026"]),
    tags: ["llm", "gemini", "gemini-flash", "google", "fast", "chat", "tiered", "x402"],
  },
];

export const X402_CHAT_SCHEDULE = makeTierSchedule(["0.002", "0.004", "0.008", "0.015"]);

function makeFrontierHandler(tierDef) {
  const defaultTier = tierDef.schedule[0];
  return async (input = {}, env = {}, resolvedRoute = null) => {
    const baseModelCfg = TOKEN_MODELS.find((m) => m.id === tierDef.modelId);
    if (!baseModelCfg) throw new Error(`Model config not found for ${tierDef.modelId}`);

    let secretEnv = tierDef.secretEnv;
    if (!(env?.[secretEnv] || "").trim() && tierDef.fallbackSecretEnv && (env?.[tierDef.fallbackSecretEnv] || "").trim()) {
      secretEnv = tierDef.fallbackSecretEnv;
    }
    if (!(env?.[secretEnv] || "").trim()) {
      throw new Error(`Frontier route ${tierDef.modelId} temporarily unavailable (uncharged)`);
    }

    const activeTier = resolvedRoute?.activeTier || defaultTier;
    const { messages, totalChars, estimatedTokens } = estimateInputPayloadTokens(input);
    if (messages.length === 0) {
      throw new Error("Provide `prompt` (string) or non-empty `messages` array ([{ role: 'user', content: '...' }])");
    }
    if (totalChars === 0) {
      throw new Error("Message content cannot be empty");
    }
    if (messages.length > activeTier.maxMessages) {
      throw new Error(
        `Max ${activeTier.maxMessages} messages for tier '${activeTier.id}' (uncharged). Pass tier:'deep'/'ultra' or use a per-token prepaid API key at /keys.`
      );
    }
    if (estimatedTokens > activeTier.maxInputTokens) {
      const maxSupported = tierDef.schedule[tierDef.schedule.length - 1].maxInputTokens;
      throw new Error(
        estimatedTokens > maxSupported
          ? `Estimated input (~${estimatedTokens.toLocaleString()} tokens) exceeds max x402 Ultra tier (${maxSupported.toLocaleString()} tokens, uncharged). Use a per-token prepaid API key at /keys.`
          : `Estimated input (~${estimatedTokens.toLocaleString()} tokens) exceeds paid tier '${activeTier.id}' cap (${activeTier.maxInputTokens.toLocaleString()} tokens, uncharged). Retry to auto-quote the matching tier.`
      );
    }

    const reqMax = Number(input.max_tokens);
    const maxTokens =
      Number.isFinite(reqMax) && reqMax > 0
        ? Math.min(Math.max(Math.round(reqMax), 16), activeTier.maxOutputTokens)
        : activeTier.defaultMaxTokens;

    const opts = { max_tokens: maxTokens };
    if (input.temperature !== undefined && input.temperature !== null && Number.isFinite(Number(input.temperature))) {
      opts.temperature = Number(input.temperature);
    }
    if (input.response_format !== undefined) opts.response_format = input.response_format;
    if (input.stop !== undefined) opts.stop = input.stop;

    const effectiveCfg = secretEnv === baseModelCfg.secretEnv ? baseModelCfg : { ...baseModelCfg, secretEnv };
    const result = await runTokenModelInference(effectiveCfg, messages, opts, env);

    const msgObj = { role: "assistant", content: result.text || "" };
    if (result.reasoningContent) msgObj.reasoning_content = result.reasoningContent;
    if (result.toolCalls) msgObj.tool_calls = result.toolCalls;

    return {
      id: `chatcmpl-sage-${Date.now().toString(36)}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: tierDef.modelId,
      choices: [
        {
          index: 0,
          message: msgObj,
          finish_reason: result.finishReason || "stop",
        },
      ],
      usage: {
        prompt_tokens: result.promptTokens,
        completion_tokens: result.completionTokens,
        total_tokens: (result.promptTokens || 0) + (result.completionTokens || 0),
      },
      x402_tier: {
        endpoint: tierDef.path,
        tier: activeTier.id,
        price_usdc: activeTier.priceUsd,
        input_tokens_est: estimatedTokens,
        max_input_tokens: activeTier.maxInputTokens,
        max_output_tokens: activeTier.maxOutputTokens,
      },
    };
  };
}

export function getEnabledFrontierX402Routes(env = {}) {
  const routes = {};
  for (const tierDef of FRONTIER_TIERS) {
    const hasPrimary = Boolean((env?.[tierDef.secretEnv] || "").trim());
    const hasFallback = Boolean(tierDef.fallbackSecretEnv && (env?.[tierDef.fallbackSecretEnv] || "").trim());
    if (!hasPrimary && !hasFallback) continue;

    const baseTier = tierDef.schedule[0];
    const maxTier = tierDef.schedule[tierDef.schedule.length - 1];
    const routeObj = {
      path: tierDef.path,
      samplePath: `${tierDef.path}/sample`,
      name: tierDef.name,
      description: tierDef.description,
      priceUsd: baseTier.priceUsd,
      priceAtomic: baseTier.priceAtomic,
      tierSchedule: tierDef.schedule.map((t) => ({
        tier: t.id,
        max_input_tokens: t.maxInputTokens,
        max_output_tokens: t.maxOutputTokens,
        price_usdc: t.priceUsd,
      })),
      category: "ai",
      tags: tierDef.tags,
      bazaarInput: {
        prompt: "Explain EIP-3009 gasless USDC transfers on Base in 2 concise bullet points.",
        max_tokens: 256,
      },
      bazaarOutput: {
        object: "chat.completion",
        model: tierDef.modelId,
        choices: [{ index: 0, message: { role: "assistant", content: "..." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 24, completion_tokens: 68, total_tokens: 92 },
      },
      inputSchema: {
        type: "object",
        properties: {
          prompt: { type: "string", description: `Prompt text (auto-tiered up to ${maxTier.maxInputTokens.toLocaleString()} tokens)` },
          system: { type: "string", description: "Optional system prompt" },
          messages: {
            type: "array",
            description: `OpenAI chat messages array [{ role, content }] (auto-tiered up to ${maxTier.maxInputTokens.toLocaleString()} tokens)`,
          },
          max_tokens: {
            type: "integer",
            minimum: 16,
            maximum: maxTier.maxOutputTokens,
            default: baseTier.defaultMaxTokens,
            description: `Output token cap (auto-upgrades tier when > ${baseTier.maxOutputTokens}, up to ${maxTier.maxOutputTokens})`,
          },
          tier: {
            type: "string",
            enum: ["standard", "extended", "deep", "ultra"],
            description: "Optional explicit context/output tier override (auto-detected from prompt length & max_tokens if omitted)",
          },
          temperature: { type: "number", minimum: 0, maximum: 1.5 },
        },
      },
      handler: makeFrontierHandler(tierDef),
      sample: {
        ok: true,
        sample: true,
        note: `Static preview of ${tierDef.path} (${tierDef.modelId}, auto-tiered $${baseTier.priceUsd}-$${maxTier.priceUsd} USDC via x402)`,
        tiers: tierDef.schedule.map((t) => ({
          tier: t.id,
          max_input_tokens: t.maxInputTokens,
          max_output_tokens: t.maxOutputTokens,
          price_usdc: t.priceUsd,
        })),
        data: {
          id: "chatcmpl-sage-sample",
          object: "chat.completion",
          model: tierDef.modelId,
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content:
                  "- EIP-3009 (`transferWithAuthorization`) lets a wallet authorize an exact USDC transfer off-chain via typed signature.\n- A facilitator submits the on-chain tx so the caller needs zero ETH for gas.",
              },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 22, completion_tokens: 46, total_tokens: 68 },
          x402_tier: {
            endpoint: tierDef.path,
            tier: baseTier.id,
            price_usdc: baseTier.priceUsd,
            max_input_tokens: baseTier.maxInputTokens,
            max_output_tokens: baseTier.maxOutputTokens,
          },
        },
      },
    };
    routeObj.resolveTier = buildTierResolver(routeObj, tierDef.schedule);
    routes[tierDef.path] = routeObj;
  }
  return routes;
}

export { FRONTIER_TIERS };
