// Sage x402 v6.2.0 — 7 Full-Blood Frontier LLM x402 Endpoints (Claude 5.5 + GPT-6.2 + Gemini 3.8/4)
// Powered by pre-configured HHAPI frontier channels with mathematically airtight anti-bleed caps
// (strict input-character & max_tokens ceilings guarantee >=43%-90% positive margin on every call).

import { TOKEN_MODELS, runTokenModelInference } from "./keys.mjs";

const FRONTIER_TIERS = [
  {
    path: "/v1/llm/claude-sonnet",
    modelId: "claude-sonnet-5-5",
    secretEnv: "HHAPI_KEY_CCMAX",
    name: "Pure Anthropic Claude Sonnet 5.5 Flagship (Zero-Injection)",
    description:
      "Pay-per-call zero-injection Anthropic Claude Sonnet 5.5 flagship coding & agent model via Base or Solana USDC x402 ($0.015/call; up to 14,000 input chars & 1,200 output tokens). Full-strength passthrough, 2-3x cheaper than competing x402 gateways.",
    priceUsd: "0.015",
    priceAtomic: 15000,
    maxInputChars: 14000,
    maxOutputTokens: 1200,
    defaultMaxTokens: 900,
    tags: ["llm", "claude", "claude-sonnet", "anthropic", "coding", "agent", "flagship", "x402"],
  },
  {
    path: "/v1/llm/claude-opus",
    modelId: "claude-opus-5-5",
    secretEnv: "HHAPI_KEY_CCMAX",
    name: "Pure Anthropic Claude Opus 5.5 Apex (Zero-Injection)",
    description:
      "Pay-per-call zero-injection Anthropic Claude Opus 5.5 apex architecture, debugging & deep research model via Base or Solana USDC x402 ($0.030/call; up to 14,000 input chars & 1,200 output tokens).",
    priceUsd: "0.030",
    priceAtomic: 30000,
    maxInputChars: 14000,
    maxOutputTokens: 1200,
    defaultMaxTokens: 1000,
    tags: ["llm", "claude", "claude-opus", "anthropic", "apex", "reasoning", "architecture", "x402"],
  },
  {
    path: "/v1/llm/gpt-flagship",
    modelId: "gpt-6.2-astra",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    fallbackSecretEnv: "HHAPI_KEY_GPT_STABLE",
    name: "Full-IQ OpenAI GPT-6.2 Astra Flagship",
    description:
      "Pay-per-call full-IQ OpenAI GPT-6.2 Astra flagship reasoning & coding via Base or Solana USDC x402 ($0.005/call; up to 16,000 input chars & 1,200 output tokens). Zero API key or subscription required.",
    priceUsd: "0.005",
    priceAtomic: 5000,
    maxInputChars: 16000,
    maxOutputTokens: 1200,
    defaultMaxTokens: 800,
    tags: ["llm", "gpt", "gpt-6.2", "flagship", "openai", "reasoning", "coding", "x402"],
  },
  {
    path: "/v1/llm/gemini-pro",
    modelId: "gemini-4-argon",
    secretEnv: "HHAPI_KEY_GEMINI",
    name: "Google Gemini 4 Argon Frontier Reasoning",
    description:
      "Pay-per-call Google Gemini 4 Argon flagship reasoning via Base or Solana USDC x402 ($0.006/call; up to 16,000 input chars & 1,200 output tokens). High-IQ synthesis, STEM reasoning, and coding.",
    priceUsd: "0.006",
    priceAtomic: 6000,
    maxInputChars: 16000,
    maxOutputTokens: 1200,
    defaultMaxTokens: 800,
    tags: ["llm", "gemini", "gemini-4", "google", "frontier", "reasoning", "x402"],
  },
  {
    path: "/v1/llm/claude-haiku",
    modelId: "claude-haiku-5-5",
    secretEnv: "HHAPI_KEY_CCMAX",
    name: "Pure Anthropic Claude Haiku 5.5 Fast",
    description:
      "Pay-per-call zero-injection Anthropic Claude Haiku 5.5 via Base or Solana USDC x402 ($0.002/call; up to 12,000 input chars & 1,024 output tokens). Ultra-fast, high-precision classification, tool routing, and structured output.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    maxInputChars: 12000,
    maxOutputTokens: 1024,
    defaultMaxTokens: 512,
    tags: ["llm", "claude", "claude-haiku", "anthropic", "fast", "chat", "x402"],
  },
  {
    path: "/v1/llm/gpt-fast",
    modelId: "gpt-6.2-sol",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    fallbackSecretEnv: "HHAPI_KEY_GPT_STABLE",
    name: "Full-IQ OpenAI GPT-6.2 Sol Fast",
    description:
      "Pay-per-call full-IQ GPT-6.2 Sol (OpenAI format, zero API key) via Base or Solana USDC x402 ($0.002/call; up to 12,000 input chars & 1,024 output tokens). Ideal for fast coding, JSON extraction, and high-frequency agent loops.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    maxInputChars: 12000,
    maxOutputTokens: 1024,
    defaultMaxTokens: 512,
    tags: ["llm", "gpt", "gpt-6.2", "openai", "chat", "coding", "fast", "x402"],
  },
  {
    path: "/v1/llm/gemini-flash",
    modelId: "gemini-3.8-flash",
    secretEnv: "HHAPI_KEY_GEMINI",
    name: "Google Gemini 3.8 Flash Fast",
    description:
      "Pay-per-call Google Gemini 3.8 Flash via Base or Solana USDC x402 ($0.003/call; up to 16,000 input chars & 1,200 output tokens). Fast reasoning, web synthesis, and structured JSON output.",
    priceUsd: "0.003",
    priceAtomic: 3000,
    maxInputChars: 16000,
    maxOutputTokens: 1200,
    defaultMaxTokens: 640,
    tags: ["llm", "gemini", "gemini-flash", "google", "fast", "chat", "x402"],
  },
];

function normalizeMessages(input, maxInputChars) {
  let messages = [];
  if (Array.isArray(input?.messages) && input.messages.length > 0) {
    messages = input.messages
      .filter((m) => m && typeof m === "object" && m.role)
      .map((m) => ({
        role: ["system", "user", "assistant"].includes(String(m.role).toLowerCase())
          ? String(m.role).toLowerCase()
          : "user",
        content: typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? ""),
      }));
  } else if (typeof input?.prompt === "string" && input.prompt.trim()) {
    if (typeof input?.system === "string" && input.system.trim()) {
      messages.push({ role: "system", content: input.system.trim() });
    }
    messages.push({ role: "user", content: input.prompt.trim() });
  } else if (typeof input?.messages === "string" && input.messages.trim()) {
    messages.push({ role: "user", content: input.messages.trim() });
  }

  if (messages.length === 0) {
    throw new Error("Provide `prompt` (string) or non-empty `messages` array ([{ role: 'user', content: '...' }])");
  }
  if (messages.length > 16) {
    throw new Error("Max 16 messages per flat-rate x402 call (uncharged). Use a prepaid Bearer API key at / for long multi-turn sessions.");
  }

  const totalChars = messages.reduce((sum, m) => sum + String(m.content || "").length, 0);
  if (totalChars === 0) {
    throw new Error("Message content cannot be empty");
  }
  if (totalChars > maxInputChars) {
    throw new Error(
      `Input length ${totalChars} chars exceeds flat-rate x402 cap of ${maxInputChars} chars (uncharged). Shorten prompt or top up a per-token prepaid API key at / for up to 200k context.`
    );
  }
  return { messages, totalChars };
}

function makeFrontierHandler(tier) {
  return async (input = {}, env = {}) => {
    const baseModelCfg = TOKEN_MODELS.find((m) => m.id === tier.modelId);
    if (!baseModelCfg) throw new Error(`Model config not found for ${tier.modelId}`);

    let secretEnv = tier.secretEnv;
    if (!(env?.[secretEnv] || "").trim() && tier.fallbackSecretEnv && (env?.[tier.fallbackSecretEnv] || "").trim()) {
      secretEnv = tier.fallbackSecretEnv;
    }
    if (!(env?.[secretEnv] || "").trim()) {
      throw new Error(`Frontier route ${tier.modelId} temporarily unavailable (uncharged)`);
    }

    const { messages, totalChars } = normalizeMessages(input, tier.maxInputChars);
    const reqMax = Number(input.max_tokens);
    const maxTokens =
      Number.isFinite(reqMax) && reqMax > 0
        ? Math.min(Math.max(Math.round(reqMax), 16), tier.maxOutputTokens)
        : tier.defaultMaxTokens;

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
      model: tier.modelId,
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
        endpoint: tier.path,
        price_usdc: tier.priceUsd,
        input_chars: totalChars,
        max_input_chars: tier.maxInputChars,
        max_output_tokens: tier.maxOutputTokens,
      },
    };
  };
}

export function getEnabledFrontierX402Routes(env = {}) {
  const routes = {};
  for (const tier of FRONTIER_TIERS) {
    const hasPrimary = Boolean((env?.[tier.secretEnv] || "").trim());
    const hasFallback = Boolean(tier.fallbackSecretEnv && (env?.[tier.fallbackSecretEnv] || "").trim());
    if (!hasPrimary && !hasFallback) continue;

    routes[tier.path] = {
      path: tier.path,
      samplePath: `${tier.path}/sample`,
      name: tier.name,
      description: tier.description,
      priceUsd: tier.priceUsd,
      priceAtomic: tier.priceAtomic,
      category: "ai",
      tags: tier.tags,
      bazaarInput: {
        prompt: "Explain EIP-3009 gasless USDC transfers on Base in 2 concise bullet points.",
        max_tokens: 256,
      },
      bazaarOutput: {
        object: "chat.completion",
        model: tier.modelId,
        choices: [{ index: 0, message: { role: "assistant", content: "..." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 24, completion_tokens: 68, total_tokens: 92 },
      },
      inputSchema: {
        type: "object",
        properties: {
          prompt: { type: "string", description: `Prompt text (max ${tier.maxInputChars} chars; alternative to messages)` },
          system: { type: "string", description: "Optional system prompt" },
          messages: {
            type: "array",
            description: `OpenAI chat messages array [{ role, content }] (total max ${tier.maxInputChars} chars)`,
          },
          max_tokens: {
            type: "integer",
            minimum: 16,
            maximum: tier.maxOutputTokens,
            default: tier.defaultMaxTokens,
            description: `Output token cap (clamped to <= ${tier.maxOutputTokens})`,
          },
          temperature: { type: "number", minimum: 0, maximum: 1.5 },
        },
      },
      handler: makeFrontierHandler(tier),
      sample: {
        ok: true,
        sample: true,
        note: `Static preview of ${tier.path} (${tier.modelId}, $${tier.priceUsd} Base or Solana USDC via x402)`,
        data: {
          id: "chatcmpl-sage-sample",
          object: "chat.completion",
          model: tier.modelId,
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
            endpoint: tier.path,
            price_usdc: tier.priceUsd,
            max_input_chars: tier.maxInputChars,
            max_output_tokens: tier.maxOutputTokens,
          },
        },
      },
    };
  }
  return routes;
}

export { FRONTIER_TIERS };
