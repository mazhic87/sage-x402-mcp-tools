// D1-backed API Key Management, Per-Token OpenAI-Compatible Billing (/v1/models, /v1/chat/completions),
// Bearer Key Billing for all 22 utility endpoints, and Automated Base USDC Self-Service Top-Up.

import { BASE_USDC_ASSET, verifyAndSettleX402 } from "./x402.mjs";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export const TOPUP_CUTOFF_UNIX = 1795849200;
export const MIN_TOPUP_MICROS = 100_000; // $0.10 USDC minimum top-up
export const MAX_TOPUP_MICROS = 100_000_000; // $100.00 USDC cap per single top-up
const MIN_CHAT_BALANCE_MICROS = 100; // $0.0001 minimum balance required to start a chat call

// Per-Token Priced Models (inputMicrosPer1M & outputMicrosPer1M in 1e-6 USD per 1,000,000 tokens)
// Grouped cleanly across 5 Frontier Closed-Source Groups (Claude Max Pure, GPT Value Full-IQ,
// GPT Pro Full-IQ, GPT Official Direct, Google Gemini) + 1 Edge Economy Group.
export const MODEL_GROUPS = [
  {
    id: "claude-ccmax",
    zhLabel: "0注入CCMAX-透传",
    enLabel: "Claude Max Pure",
    zhDesc: "Anthropic 满血零注入透传渠道，代码与长上下文旗舰",
    enDesc: "Zero-injection pure Anthropic Claude passthrough for coding & deep reasoning",
    secretEnv: "HHAPI_KEY_CCMAX",
  },
  {
    id: "gpt-value",
    zhLabel: "GPT福利-不降智",
    enLabel: "GPT Value Full-IQ",
    zhDesc: "超值满血 GPT-6 / 6.2 渠道，比官方便宜 80%+ 且不降智",
    enDesc: "Best-value full-IQ GPT-6 & 6.2 models at >80% off official retail pricing",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
  },
  {
    id: "gpt-stable",
    zhLabel: "GPT不降智",
    enLabel: "GPT Pro Full-IQ",
    zhDesc: "高稳不降智 GPT 专线，含 GPT-5.6 / 6 / 6.2 全系",
    enDesc: "High-stability full-IQ GPT route covering GPT-5.6, 6.1, and 6.2",
    secretEnv: "HHAPI_KEY_GPT_STABLE",
  },
  {
    id: "gpt-official",
    zhLabel: "GPT官key",
    enLabel: "GPT Official Direct",
    zhDesc: "官方直连 Key 渠道，企业级稳态与 Terra/Sol 全型号覆盖",
    enDesc: "Official direct OpenAI key route with enterprise uptime across Sol & Terra",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
  },
  {
    id: "gemini",
    zhLabel: "Gemini",
    enLabel: "Google Gemini",
    zhDesc: "Google Gemini 3.8 Flash 与 Gemini 4 旗舰多模态推理",
    enDesc: "Google Gemini 3.8 Flash and Gemini 4 frontier multimodal reasoning",
    secretEnv: "HHAPI_KEY_GEMINI",
  },
  {
    id: "edge-economy",
    zhLabel: "Edge 经济模型",
    enLabel: "Edge Economy",
    zhDesc: "Cloudflare Edge / 开源超低价模型，适合高频轻量任务",
    enDesc: "Ultra-low-cost open-weight models on Cloudflare Edge & OpenRouter",
    secretEnv: null,
  },
];

function fmtUsdPrice(v) {
  const n = Number(v);
  return n < 0.1 && Math.round(n * 1000) % 10 !== 0 ? n.toFixed(3) : n.toFixed(2);
}

function mkFrontierModel({
  id,
  aliases = [],
  name,
  zhName,
  zhDesc,
  enDesc,
  provider,
  group,
  groupZh,
  groupEn,
  secretEnv,
  upstreamModel,
  contextWindow = 200000,
  inputUsd,
  outputUsd,
  badge = "Frontier",
}) {
  return {
    id,
    aliases,
    name,
    zhName,
    zhDesc,
    enDesc,
    provider,
    group,
    groupZh,
    groupEn,
    tier: "frontier",
    badge,
    backend: "hhapi_relay",
    secretEnv,
    upstreamModel: upstreamModel || id,
    contextWindow,
    inputUsdPer1M: fmtUsdPrice(inputUsd),
    outputUsdPer1M: fmtUsdPrice(outputUsd),
    inputMicrosPer1M: Math.round(Number(inputUsd) * 1_000_000),
    outputMicrosPer1M: Math.round(Number(outputUsd) * 1_000_000),
  };
}

export const TOKEN_MODELS = [
  // === 1. Claude Max Pure (0注入CCMAX-透传) - Early-Bird Launch Pricing (Plan A: ~30-38% USDC / 24-32% Fiat net margin) ===
  mkFrontierModel({
    id: "claude-sonnet-5-5",
    aliases: ["claude-sonnet", "ccmax/claude-sonnet-5-5"],
    name: "Claude Sonnet 5.5 (Pure CCMAX)",
    zhName: "Claude Sonnet 5.5 满血透传",
    zhDesc: "编程、Agent 与日常工作主力旗舰，0 注入纯透传，早鸟特惠约官价 2.1 折",
    enDesc: "Flagship coding & agent model via zero-injection Anthropic passthrough (~78% off retail, early-bird).",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 0.65,
    outputUsd: 3.25,
    badge: "HOT",
  }),
  mkFrontierModel({
    id: "claude-sonnet-5",
    aliases: ["ccmax/claude-sonnet-5"],
    name: "Claude Sonnet 5 (Pure CCMAX)",
    zhName: "Claude Sonnet 5 满血透传",
    zhDesc: "高稳均衡编程与写作模型，0 注入纯透传",
    enDesc: "Balanced Anthropic Claude Sonnet 5 for engineering and analysis.",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 0.65,
    outputUsd: 3.25,
  }),
  mkFrontierModel({
    id: "claude-haiku-5-5",
    aliases: ["claude-haiku", "ccmax/claude-haiku-5-5"],
    name: "Claude Haiku 5.5 (Pure CCMAX)",
    zhName: "Claude Haiku 5.5 极速版",
    zhDesc: "超高性价比 Anthropic 极速模型，早鸟仅 $0.035/1M、100% 稳态",
    enDesc: "Ultra-fast Anthropic Claude Haiku 5.5 at just $0.035/1M input with 100% uptime.",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 0.035,
    outputUsd: 0.18,
    badge: "FAST",
  }),
  mkFrontierModel({
    id: "claude-opus-5-5",
    aliases: ["claude-opus", "ccmax/claude-opus-5-5"],
    name: "Claude Opus 5.5 (Pure CCMAX)",
    zhName: "Claude Opus 5.5 旗舰推理",
    zhDesc: "复杂系统架构、代码重构与深度研究顶级旗舰（早鸟约官价 0.85 折）",
    enDesc: "Top-tier Anthropic Opus 5.5 for complex architecture & research (~91% off retail).",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 1.28,
    outputUsd: 6.4,
    badge: "PRO",
  }),
  mkFrontierModel({
    id: "claude-opus-5",
    aliases: ["ccmax/claude-opus-5"],
    name: "Claude Opus 5 (Pure CCMAX)",
    zhName: "Claude Opus 5 深度版",
    zhDesc: "原版 Opus 5 满血透传，适合深度分析与创意长文",
    enDesc: "Full-strength Anthropic Opus 5 passthrough for deep analysis & writing.",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 1.6,
    outputUsd: 8.0,
  }),
  mkFrontierModel({
    id: "claude-fable-5-2",
    aliases: ["ccmax/claude-fable-5-2"],
    name: "Claude Fable 5.2 (Pure CCMAX)",
    zhName: "Claude Fable 5.2 超旗舰",
    zhDesc: "超旗舰长思考与顶级文学/代码推演模型",
    enDesc: "Ultra-frontier Claude Fable 5.2 for elite reasoning and creative synthesis.",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 2.55,
    outputUsd: 12.75,
    badge: "ULTRA",
  }),
  mkFrontierModel({
    id: "claude-fable-5-1",
    aliases: ["ccmax/claude-fable-5-1"],
    name: "Claude Fable 5.1 (Pure CCMAX)",
    zhName: "Claude Fable 5.1 至尊版",
    zhDesc: "Anthropic 最高档 Fable 5.1 满血透传",
    enDesc: "Apex Anthropic Claude Fable 5.1 via zero-injection CCMAX passthrough.",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 3.2,
    outputUsd: 16.0,
    badge: "ULTRA",
  }),
  mkFrontierModel({
    id: "claude-fable-5",
    aliases: ["ccmax/claude-fable-5"],
    name: "Claude Fable 5 (Pure CCMAX)",
    zhName: "Claude Fable 5 至尊版",
    zhDesc: "Anthropic Fable 5 原版满血透传，100% 稳态在线",
    enDesc: "Original Claude Fable 5 pure passthrough with 100% route health.",
    provider: "Anthropic",
    group: "claude-ccmax",
    groupZh: "0注入CCMAX-透传",
    groupEn: "Claude Max Pure",
    secretEnv: "HHAPI_KEY_CCMAX",
    inputUsd: 3.2,
    outputUsd: 16.0,
    badge: "ULTRA",
  }),

  // === 2. GPT Value Full-IQ (GPT福利-不降智) - Default Best-Value GPT Routes ===
  mkFrontierModel({
    id: "gpt-6-astra",
    aliases: ["gpt-value/gpt-6-astra"],
    name: "GPT-6 Astra (Value Full-IQ)",
    zhName: "GPT-6 Astra 福利不降智",
    zhDesc: "满血 GPT-6 Astra 旗舰，早鸟仅 $0.13/$0.65 百万 Token 且 99.2% 稳态",
    enDesc: "Full-IQ GPT-6 Astra flagship at just $0.13/$0.65 per 1M tokens (99.2% uptime).",
    provider: "OpenAI",
    group: "gpt-value",
    groupZh: "GPT福利-不降智",
    groupEn: "GPT Value Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    upstreamModel: "gpt-6-astra",
    inputUsd: 0.13,
    outputUsd: 0.65,
    badge: "BEST VALUE",
  }),
  mkFrontierModel({
    id: "gpt-6.2-astra",
    aliases: ["gpt-value/gpt-6.2-astra"],
    name: "GPT-6.2 Astra (Value Full-IQ)",
    zhName: "GPT-6.2 Astra 福利不降智",
    zhDesc: "最新 GPT-6.2 Astra 高智商推理，早鸟仅 $0.11/$0.55 不降智",
    enDesc: "Latest GPT-6.2 Astra frontier reasoning at $0.11/$0.55 per 1M without nerfing.",
    provider: "OpenAI",
    group: "gpt-value",
    groupZh: "GPT福利-不降智",
    groupEn: "GPT Value Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    upstreamModel: "gpt-6.2-astra",
    inputUsd: 0.11,
    outputUsd: 0.55,
    badge: "HOT",
  }),
  mkFrontierModel({
    id: "gpt-6.2-sol",
    aliases: ["gpt-value/gpt-6.2-sol"],
    name: "GPT-6.2 Sol (Value Full-IQ)",
    zhName: "GPT-6.2 Sol 极速福利版",
    zhDesc: "白菜价满血 GPT-6.2 Sol（早鸟 $0.03/$0.15），日常代码与 Agent 批处理神器",
    enDesc: "Ultra-affordable GPT-6.2 Sol ($0.03/$0.15 per 1M) ideal for coding & agent loops.",
    provider: "OpenAI",
    group: "gpt-value",
    groupZh: "GPT福利-不降智",
    groupEn: "GPT Value Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    upstreamModel: "gpt-6.2-sol",
    inputUsd: 0.03,
    outputUsd: 0.15,
    badge: "FAST",
  }),
  mkFrontierModel({
    id: "gpt-6.1-sol",
    aliases: ["gpt-value/gpt-6.1-sol"],
    name: "GPT-6.1 Sol (Value Full-IQ)",
    zhName: "GPT-6.1 Sol 极速福利版",
    zhDesc: "稳定超低价 GPT-6.1 Sol（$0.03/$0.15），99.2% 在线",
    enDesc: "Reliable, ultra-low-cost GPT-6.1 Sol ($0.03/$0.15) with 99.2% uptime.",
    provider: "OpenAI",
    group: "gpt-value",
    groupZh: "GPT福利-不降智",
    groupEn: "GPT Value Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    upstreamModel: "gpt-6.1-sol",
    inputUsd: 0.03,
    outputUsd: 0.15,
  }),

  // === 3. GPT Pro Full-IQ (GPT不降智) ===
  mkFrontierModel({
    id: "gpt-5.6-sol",
    aliases: ["gpt-pro/gpt-5.6-sol"],
    name: "GPT-5.6 Sol (Pro Full-IQ)",
    zhName: "GPT-5.6 Sol 不降智专线",
    zhDesc: "经典 GPT-5.6 Sol 不降智专线",
    enDesc: "Classic GPT-5.6 Sol on dedicated full-IQ route.",
    provider: "OpenAI",
    group: "gpt-stable",
    groupZh: "GPT不降智",
    groupEn: "GPT Pro Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_STABLE",
    upstreamModel: "gpt-5.6-sol",
    inputUsd: 0.11,
    outputUsd: 0.66,
  }),
  mkFrontierModel({
    id: "gpt-pro/gpt-6-astra",
    aliases: ["gpt-stable/gpt-6-astra"],
    name: "GPT-6 Astra (Pro Full-IQ)",
    zhName: "GPT-6 Astra 不降智专线",
    zhDesc: "高稳不降智专线 GPT-6 Astra，高并发生产推荐",
    enDesc: "Dedicated full-IQ GPT-6 Astra route for steady production workloads.",
    provider: "OpenAI",
    group: "gpt-stable",
    groupZh: "GPT不降智",
    groupEn: "GPT Pro Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_STABLE",
    upstreamModel: "gpt-6-astra",
    inputUsd: 0.22,
    outputUsd: 1.1,
    badge: "STABLE",
  }),
  mkFrontierModel({
    id: "gpt-pro/gpt-6.2-astra",
    aliases: ["gpt-stable/gpt-6.2-astra"],
    name: "GPT-6.2 Astra (Pro Full-IQ)",
    zhName: "GPT-6.2 Astra 不降智专线",
    zhDesc: "高稳不降智专线 GPT-6.2 Astra",
    enDesc: "Dedicated full-IQ GPT-6.2 Astra route with high stability.",
    provider: "OpenAI",
    group: "gpt-stable",
    groupZh: "GPT不降智",
    groupEn: "GPT Pro Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_STABLE",
    upstreamModel: "gpt-6.2-astra",
    inputUsd: 0.18,
    outputUsd: 0.9,
    badge: "STABLE",
  }),
  mkFrontierModel({
    id: "gpt-pro/gpt-6.2-sol",
    aliases: ["gpt-stable/gpt-6.2-sol"],
    name: "GPT-6.2 Sol (Pro Full-IQ)",
    zhName: "GPT-6.2 Sol 不降智专线",
    zhDesc: "不降智专线 GPT-6.2 Sol，低延迟高稳定",
    enDesc: "Dedicated full-IQ GPT-6.2 Sol route with consistent throughput.",
    provider: "OpenAI",
    group: "gpt-stable",
    groupZh: "GPT不降智",
    groupEn: "GPT Pro Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_STABLE",
    upstreamModel: "gpt-6.2-sol",
    inputUsd: 0.045,
    outputUsd: 0.22,
  }),
  mkFrontierModel({
    id: "gpt-pro/gpt-6.1-sol",
    aliases: ["gpt-stable/gpt-6.1-sol"],
    name: "GPT-6.1 Sol (Pro Full-IQ)",
    zhName: "GPT-6.1 Sol 不降智专线",
    zhDesc: "不降智专线 GPT-6.1 Sol",
    enDesc: "Dedicated full-IQ GPT-6.1 Sol route.",
    provider: "OpenAI",
    group: "gpt-stable",
    groupZh: "GPT不降智",
    groupEn: "GPT Pro Full-IQ",
    secretEnv: "HHAPI_KEY_GPT_STABLE",
    upstreamModel: "gpt-6.1-sol",
    inputUsd: 0.045,
    outputUsd: 0.22,
  }),

  // === 4. GPT Official Direct (GPT官key) ===
  mkFrontierModel({
    id: "gpt-6-sol",
    aliases: ["gpt-official/gpt-6-sol"],
    name: "GPT-6 Sol (Official Direct)",
    zhName: "GPT-6 Sol 官Key直连",
    zhDesc: "OpenAI 官 Key 直连 GPT-6 Sol，99.78% 极稳超高吐字",
    enDesc: "Official OpenAI key route for GPT-6 Sol with 99.78% uptime & fast TPS.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-6-sol",
    inputUsd: 0.08,
    outputUsd: 0.4,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-6.1-terra",
    aliases: ["gpt-official/gpt-6.1-terra"],
    name: "GPT-6.1 Terra (Official Direct)",
    zhName: "GPT-6.1 Terra 官Key直连",
    zhDesc: "官 Key 直连轻量高速 GPT-6.1 Terra，99.8% 稳态",
    enDesc: "Official key lightweight GPT-6.1 Terra with 99.8% enterprise reliability.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-6.1-terra",
    inputUsd: 0.045,
    outputUsd: 0.22,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-5.6-terra",
    aliases: ["gpt-official/gpt-5.6-terra"],
    name: "GPT-5.6 Terra (Official Direct)",
    zhName: "GPT-5.6 Terra 官Key直连",
    zhDesc: "官 Key 直连 GPT-5.6 Terra",
    enDesc: "Official key GPT-5.6 Terra model.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-5.6-terra",
    inputUsd: 0.08,
    outputUsd: 0.48,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-official/gpt-6-astra",
    aliases: ["gpt-6-astra-official"],
    name: "GPT-6 Astra (Official Direct)",
    zhName: "GPT-6 Astra 官Key直连",
    zhDesc: "企业级 OpenAI 官 Key 直连 GPT-6 Astra，零降智高保真",
    enDesc: "Enterprise official OpenAI key route for GPT-6 Astra.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-6-astra",
    inputUsd: 0.4,
    outputUsd: 2.0,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-official/gpt-6.2-astra",
    aliases: ["gpt-6.2-astra-official"],
    name: "GPT-6.2 Astra (Official Direct)",
    zhName: "GPT-6.2 Astra 官Key直连",
    zhDesc: "企业级官 Key 直连 GPT-6.2 Astra",
    enDesc: "Enterprise official OpenAI key route for GPT-6.2 Astra.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-6.2-astra",
    inputUsd: 0.32,
    outputUsd: 1.6,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-official/gpt-6.1-sol",
    aliases: ["gpt-6.1-sol-official"],
    name: "GPT-6.1 Sol (Official Direct)",
    zhName: "GPT-6.1 Sol 官Key直连",
    zhDesc: "官 Key 直连 GPT-6.1 Sol",
    enDesc: "Official OpenAI key route for GPT-6.1 Sol.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-6.1-sol",
    inputUsd: 0.08,
    outputUsd: 0.4,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-official/gpt-6.2-sol",
    aliases: ["gpt-6.2-sol-official"],
    name: "GPT-6.2 Sol (Official Direct)",
    zhName: "GPT-6.2 Sol 官Key直连",
    zhDesc: "官 Key 直连 GPT-6.2 Sol",
    enDesc: "Official OpenAI key route for GPT-6.2 Sol.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-6.2-sol",
    inputUsd: 0.08,
    outputUsd: 0.4,
    badge: "OFFICIAL",
  }),
  mkFrontierModel({
    id: "gpt-official/gpt-5.6-sol",
    aliases: ["gpt-5.6-sol-official"],
    name: "GPT-5.6 Sol (Official Direct)",
    zhName: "GPT-5.6 Sol 官Key直连",
    zhDesc: "官 Key 直连 GPT-5.6 Sol",
    enDesc: "Official OpenAI key route for GPT-5.6 Sol.",
    provider: "OpenAI",
    group: "gpt-official",
    groupZh: "GPT官key",
    groupEn: "GPT Official Direct",
    secretEnv: "HHAPI_KEY_GPT_OFFICIAL",
    upstreamModel: "gpt-5.6-sol",
    inputUsd: 0.2,
    outputUsd: 1.2,
    badge: "OFFICIAL",
  }),

  // === 5. Google Gemini (Gemini) ===
  mkFrontierModel({
    id: "gemini-4-argon",
    aliases: ["gemini-4", "gemini/gemini-4-argon"],
    name: "Gemini 4 Argon (Google)",
    zhName: "Gemini 4 Argon 旗舰多模态",
    zhDesc: "Google Gemini 4 Argon-High 深度推理与百万上下文，早鸟仅 $0.16/$0.80",
    enDesc: "Google Gemini 4 Argon-High multimodal reasoning at just $0.16/$0.80 per 1M.",
    provider: "Google",
    group: "gemini",
    groupZh: "Gemini",
    groupEn: "Google Gemini",
    secretEnv: "HHAPI_KEY_GEMINI",
    contextWindow: 1000000,
    inputUsd: 0.16,
    outputUsd: 0.8,
    badge: "HOT",
  }),
  mkFrontierModel({
    id: "gemini-3.8-flash",
    aliases: ["gemini-flash", "gemini/gemini-3.8-flash"],
    name: "Gemini 3.8 Flash (Google)",
    zhName: "Gemini 3.8 Flash 极速版",
    zhDesc: "超快高性价比 Google Gemini 3.8 Flash，早鸟仅 $0.06/$0.30 百万 Token",
    enDesc: "Fast, ultra-low-cost Google Gemini 3.8 Flash ($0.06/$0.30) with 1M context.",
    provider: "Google",
    group: "gemini",
    groupZh: "Gemini",
    groupEn: "Google Gemini",
    secretEnv: "HHAPI_KEY_GEMINI",
    contextWindow: 1000000,
    inputUsd: 0.06,
    outputUsd: 0.3,
    badge: "FAST",
  }),
  mkFrontierModel({
    id: "gemini-4-carbon",
    aliases: ["gemini/gemini-4-carbon"],
    name: "Gemini 4 Carbon (Google)",
    zhName: "Gemini 4 Carbon 实验版",
    zhDesc: "Google Gemini 4 Carbon 高性能推理型号",
    enDesc: "Google Gemini 4 Carbon frontier reasoning model.",
    provider: "Google",
    group: "gemini",
    groupZh: "Gemini",
    groupEn: "Google Gemini",
    secretEnv: "HHAPI_KEY_GEMINI",
    contextWindow: 1000000,
    inputUsd: 0.16,
    outputUsd: 0.8,
  }),

  // === 6. Edge Economy (Cloudflare Workers AI / OpenRouter) ===
  {
    id: "sage-llama-3.3-70b",
    aliases: ["llama-3.3-70b", "llama-3.3-70b-instruct"],
    name: "Llama 3.3 70B Fast (Cloudflare Edge)",
    zhName: "Llama 3.3 70B 极速版",
    zhDesc: "日常聊天、文案写作、翻译与总结经济主力模型",
    enDesc: "Fast general chat, writing, translation, and summarization on Cloudflare Edge.",
    provider: "Meta / Cloudflare Edge",
    group: "edge-economy",
    groupZh: "Edge 经济模型",
    groupEn: "Edge Economy",
    tier: "economy",
    badge: "ECONOMY",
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
    zhDesc: "120B 参数开源思维链推理模型，擅长逻辑与数学",
    enDesc: "Open-weight 120B reasoning model for logic, math, and complex analysis.",
    provider: "OpenAI OSS / Cloudflare Edge",
    group: "edge-economy",
    groupZh: "Edge 经济模型",
    groupEn: "Edge Economy",
    tier: "economy",
    badge: "ECONOMY",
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
    zhDesc: "中文极佳，擅长轻量代码编写与脚本生成",
    enDesc: "Strong Chinese & coding model for software engineering and smart contracts.",
    provider: "Alibaba Qwen / Cloudflare Edge",
    group: "edge-economy",
    groupZh: "Edge 经济模型",
    groupEn: "Edge Economy",
    tier: "economy",
    badge: "ECONOMY",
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
    zhName: "英伟达 Nemotron 550B 开源推理",
    zhDesc: "超大规模 550B 参数开源深度推理，适合长文研报",
    enDesc: "Open-weight 550B parameter reasoning model routed via OpenRouter.",
    provider: "NVIDIA / OpenRouter",
    group: "edge-economy",
    groupZh: "Edge 经济模型",
    groupEn: "Edge Economy",
    tier: "economy",
    badge: "ECONOMY",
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
    group: "edge-economy",
    groupZh: "Edge 经济模型",
    groupEn: "Edge Economy",
    tier: "economy",
    badge: "ECONOMY",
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

export function isModelEnabled(m, env = {}) {
  if (m.backend === "hhapi_relay") {
    return Boolean((env?.[m.secretEnv] || "").trim());
  }
  if (m.backend === "openrouter") {
    return Boolean((env?.OPENROUTER_API_KEY || "").trim());
  }
  return true;
}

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
  try {
    const u = new URL(request.url);
    const qk = (u.searchParams.get("api_key") || u.searchParams.get("sageApiKey") || u.searchParams.get("key") || "").trim();
    if (qk.startsWith("sk-sage-")) return qk;
  } catch {}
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
    "SELECT id, name, key_prefix, balance_micros, used_micros, prompt_tokens_total, completion_tokens_total, request_count, enabled, created_at, last_used_at, user_id FROM api_keys WHERE key_hash = ?"
  )
    .bind(hash)
    .first();
  if (!row) return null;
  if (row.user_id) {
    const u = await env.DB.prepare("SELECT id, username, balance_micros, used_micros FROM users WHERE id = ?")
      .bind(row.user_id)
      .first();
    if (u) {
      row.balance_micros = Number(u.balance_micros || 0);
      row.user_username = u.username;
    }
  }
  return row;
}

export async function reserveKeyBalance(env, keyOrId, holdMicros) {
  const hold = Math.max(1, Math.round(Number(holdMicros) || 0));
  const userId = typeof keyOrId === "object" ? keyOrId?.user_id || null : null;
  const keyId = typeof keyOrId === "object" ? keyOrId?.id : keyOrId;
  if (userId) {
    const res = await env.DB.prepare(
      "UPDATE users SET balance_micros = balance_micros - ? WHERE id = ? AND balance_micros >= ?"
    )
      .bind(hold, userId, hold)
      .run();
    const changes = Number(res?.meta?.changes ?? (res?.success ? 1 : 0));
    return changes > 0;
  }
  const res = await env.DB.prepare(
    "UPDATE api_keys SET balance_micros = balance_micros - ? WHERE id = ? AND enabled = 1 AND balance_micros >= ?"
  )
    .bind(hold, keyId, hold)
    .run();
  const changes = Number(res?.meta?.changes ?? (res?.success ? 1 : 0));
  return changes > 0;
}

export async function refundKeyHold(env, keyOrId, holdMicros) {
  const hold = Math.max(0, Math.round(Number(holdMicros) || 0));
  if (hold <= 0) return;
  const userId = typeof keyOrId === "object" ? keyOrId?.user_id || null : null;
  const keyId = typeof keyOrId === "object" ? keyOrId?.id : keyOrId;
  if (userId) {
    await env.DB.prepare("UPDATE users SET balance_micros = balance_micros + ? WHERE id = ?")
      .bind(hold, userId)
      .run();
    return;
  }
  await env.DB.prepare("UPDATE api_keys SET balance_micros = balance_micros + ? WHERE id = ?")
    .bind(hold, keyId)
    .run();
}

export async function settleReservedKeyAndLog(
  env,
  { keyId, userId = null, endpoint, model, holdMicros, actualMicros, promptTokens = 0, completionTokens = 0, latencyMs = 0, status = 200 }
) {
  const now = new Date().toISOString();
  const p = Math.max(0, Math.round(Number(promptTokens) || 0));
  const c = Math.max(0, Math.round(Number(completionTokens) || 0));
  const hold = Math.max(0, Math.round(Number(holdMicros) || 0));
  const actual = Math.max(1, Math.round(Number(actualMicros) || 0));
  const refund = hold - actual;

  if (userId) {
    if (refund >= 0) {
      await env.DB.prepare(
        "UPDATE users SET balance_micros = balance_micros + ?, used_micros = used_micros + ? WHERE id = ?"
      )
        .bind(refund, actual, userId)
        .run();
    } else {
      await env.DB.prepare(
        "UPDATE users SET balance_micros = MAX(0, balance_micros - ?), used_micros = used_micros + ? WHERE id = ?"
      )
        .bind(-refund, actual, userId)
        .run();
    }
    await env.DB.prepare(
      "UPDATE api_keys SET used_micros = used_micros + ?, prompt_tokens_total = prompt_tokens_total + ?, completion_tokens_total = completion_tokens_total + ?, request_count = request_count + 1, last_used_at = ? WHERE id = ?"
    )
      .bind(actual, p, c, now, keyId)
      .run();
  } else if (refund >= 0) {
    await env.DB.prepare(
      "UPDATE api_keys SET balance_micros = balance_micros + ?, used_micros = used_micros + ?, prompt_tokens_total = prompt_tokens_total + ?, completion_tokens_total = completion_tokens_total + ?, request_count = request_count + 1, last_used_at = ? WHERE id = ?"
    )
      .bind(refund, actual, p, c, now, keyId)
      .run();
  } else {
    const extra = -refund;
    await env.DB.prepare(
      "UPDATE api_keys SET balance_micros = MAX(0, balance_micros - ?), used_micros = used_micros + ?, prompt_tokens_total = prompt_tokens_total + ?, completion_tokens_total = completion_tokens_total + ?, request_count = request_count + 1, last_used_at = ? WHERE id = ?"
    )
      .bind(extra, actual, p, c, now, keyId)
      .run();
  }

  await env.DB.prepare(
    "INSERT INTO usage_logs (key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(keyId, endpoint, model, p, c, p + c, actual, Math.round(latencyMs), status, now)
    .run();

  const updated = userId
    ? await env.DB.prepare("SELECT balance_micros, used_micros FROM users WHERE id = ?").bind(userId).first()
    : await env.DB.prepare("SELECT balance_micros, used_micros FROM api_keys WHERE id = ?").bind(keyId).first();
  return updated || { balance_micros: 0, used_micros: actual };
}

export async function chargeKeyAndLog(env, { keyId, userId = null, endpoint, model, promptTokens = 0, completionTokens = 0, costMicros, latencyMs = 0, status = 200 }) {
  const now = new Date().toISOString();
  const p = Math.max(0, Math.round(Number(promptTokens) || 0));
  const c = Math.max(0, Math.round(Number(completionTokens) || 0));
  const cost = Math.max(0, Math.round(Number(costMicros) || 0));

  if (userId) {
    await env.DB.prepare(
      "UPDATE users SET balance_micros = MAX(0, balance_micros - ?), used_micros = used_micros + ? WHERE id = ?"
    )
      .bind(cost, cost, userId)
      .run();
    await env.DB.prepare(
      "UPDATE api_keys SET used_micros = used_micros + ?, prompt_tokens_total = prompt_tokens_total + ?, completion_tokens_total = completion_tokens_total + ?, request_count = request_count + 1, last_used_at = ? WHERE id = ?"
    )
      .bind(cost, p, c, now, keyId)
      .run();
  } else {
    await env.DB.prepare(
      "UPDATE api_keys SET balance_micros = MAX(0, balance_micros - ?), used_micros = used_micros + ?, prompt_tokens_total = prompt_tokens_total + ?, completion_tokens_total = completion_tokens_total + ?, request_count = request_count + 1, last_used_at = ? WHERE id = ?"
    )
      .bind(cost, cost, p, c, now, keyId)
      .run();
  }

  await env.DB.prepare(
    "INSERT INTO usage_logs (key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(keyId, endpoint, model, p, c, p + c, cost, Math.round(latencyMs), status, now)
    .run();

  const updated = userId
    ? await env.DB.prepare("SELECT balance_micros, used_micros FROM users WHERE id = ?").bind(userId).first()
    : await env.DB.prepare("SELECT balance_micros, used_micros FROM api_keys WHERE id = ?").bind(keyId).first();
  return updated || { balance_micros: 0, used_micros: cost };
}

// --- 1. Public OpenAI-Compatible Model List: GET /v1/models ---
export function handleListModels(env = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const enabledModels = TOKEN_MODELS.filter((m) => isModelEnabled(m, env));
  const activeGroupIds = new Set(enabledModels.map((m) => m.group));
  const groups = MODEL_GROUPS.filter((g) => activeGroupIds.has(g.id)).map((g) => ({
    id: g.id,
    zh_label: g.zhLabel,
    en_label: g.enLabel,
    zh_description: g.zhDesc,
    en_description: g.enDesc,
    count: enabledModels.filter((m) => m.group === g.id).length,
  }));
  const data = enabledModels.map((m) => ({
    id: m.id,
    object: "model",
    created: nowSec,
    owned_by: m.provider,
    name: m.name,
    zh_name: m.zhName,
    zh_description: m.zhDesc,
    en_description: m.enDesc,
    group: m.group,
    group_zh: m.groupZh,
    group_en: m.groupEn,
    tier: m.tier || "economy",
    badge: m.badge || null,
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
  return keyJson({ object: "list", groups, data });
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

  if (keyRow.user_id) {
    await env.DB.prepare("UPDATE users SET balance_micros = balance_micros + ? WHERE id = ?")
      .bind(deposit.amountMicros, keyRow.user_id)
      .run();
    const updated = await env.DB.prepare("SELECT balance_micros FROM users WHERE id = ?").bind(keyRow.user_id).first();
    return keyJson({
      ok: true,
      credited_usd: microsToUsdStr(deposit.amountMicros),
      credited_micros: deposit.amountMicros,
      new_balance_usd: microsToUsdStr(updated?.balance_micros ?? keyRow.balance_micros + deposit.amountMicros),
      tx_hash: deposit.txHash,
      from_address: deposit.fromAddress,
    });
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

  if (keyRow.user_id) {
    await env.DB.prepare("UPDATE users SET balance_micros = balance_micros + ? WHERE id = ?")
      .bind(amountMicros, keyRow.user_id)
      .run();
    const updated = await env.DB.prepare("SELECT balance_micros FROM users WHERE id = ?").bind(keyRow.user_id).first();
    return keyJson({
      ok: true,
      credited_usd: microsToUsdStr(amountMicros),
      credited_micros: amountMicros,
      new_balance_usd: microsToUsdStr(updated?.balance_micros ?? keyRow.balance_micros + amountMicros),
      transaction: txId,
      network: settledJson?.payment?.network || "eip155:8453",
    });
  }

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

function countMessageImages(messages) {
  let imgs = 0;
  for (const m of messages) {
    if (Array.isArray(m?.content)) {
      for (const p of m.content) {
        if (p?.type === "image_url" || p?.type === "input_image") imgs += 1;
      }
    }
  }
  return imgs;
}

function estimateWorstCaseInputTokens(messages) {
  const promptText = messages.map((m) => flattenMessageContent(m?.content)).join("\n");
  const textTokens = estimateTokensFromText(promptText);
  const imageTokens = countMessageImages(messages) * 1500;
  return Math.ceil(textTokens * 1.35) + imageTokens + 128;
}

async function callGeminiNativeV1Beta(baseV1Url, upstreamKey, modelCfg, messages, maxTokens, opts) {
  const rootBase = baseV1Url.replace(/\/v1\/?$/, "");
  const sysParts = [];
  const contents = [];
  for (const m of messages) {
    const txt = flattenMessageContent(m?.content);
    if (m?.role === "system") {
      if (txt) sysParts.push({ text: txt });
    } else {
      contents.push({
        role: m?.role === "assistant" ? "model" : "user",
        parts: [{ text: txt || " " }],
      });
    }
  }
  const body = {
    contents: contents.length ? contents : [{ role: "user", parts: [{ text: "Hello" }] }],
    generationConfig: { maxOutputTokens: maxTokens },
  };
  if (sysParts.length) body.systemInstruction = { parts: sysParts };
  if (Number.isFinite(Number(opts.temperature))) body.generationConfig.temperature = Number(opts.temperature);

  const r = await fetch(`${rootBase}/v1beta/models/${encodeURIComponent(modelCfg.upstreamModel)}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${upstreamKey}`,
      "x-goog-api-key": upstreamKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(55000),
  });
  if (!r.ok) {
    throw new Error(`Upstream model unavailable (HTTP ${r.status}, uncharged)`);
  }
  const j = await r.json();
  const cand = j?.candidates?.[0] || {};
  const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
  const text = parts.filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("").trim()
    || parts.map((p) => p.text || "").join("").trim();
  const reasoningContent = parts.filter((p) => p.thought && typeof p.text === "string").map((p) => p.text).join("").trim() || null;
  const promptCharText = messages.map((m) => flattenMessageContent(m.content)).join("\n");
  const rawPt = Number(j?.usageMetadata?.promptTokenCount);
  const rawCt = Number(j?.usageMetadata?.candidatesTokenCount) + Number(j?.usageMetadata?.thoughtsTokenCount || 0);
  const pt = Number.isFinite(rawPt) && rawPt > 0 ? rawPt : estimateTokensFromText(promptCharText);
  const ct = Number.isFinite(rawCt) && rawCt > 0 ? rawCt : estimateTokensFromText(text);
  return { text, reasoningContent, toolCalls: null, finishReason: "stop", promptTokens: pt, completionTokens: ct };
}

export async function runTokenModelInference(modelCfg, messages, opts, env) {
  const maxTokens = Math.min(Math.max(Math.round(Number(opts.max_tokens) || 1024), 16), 8192);
  const hasExplicitTemp = opts.temperature !== undefined && opts.temperature !== null && Number.isFinite(Number(opts.temperature));
  const temperature = hasExplicitTemp ? Math.min(Math.max(Number(opts.temperature), 0), 1.5) : 0.6;
  const promptCharText = messages.map((m) => flattenMessageContent(m.content)).join("\n");

  if (modelCfg.backend === "hhapi_relay") {
    const upstreamKey = (env?.[modelCfg.secretEnv] || "").trim();
    if (!upstreamKey) throw new Error("Selected model group is temporarily unavailable");

    const primaryBase = String(env.HHAPI_BASE_URL || "https://hhapi.xyz/v1").replace(/\/+$/, "");
    const fallbackBase = String(env.HHAPI_FALLBACK_URL || "https://api.hhapi.xyz/v1").replace(/\/+$/, "");
    const bases = primaryBase === fallbackBase ? [primaryBase] : [primaryBase, fallbackBase];

    const payload = {
      model: modelCfg.upstreamModel,
      messages,
      max_tokens: maxTokens,
      stream: false,
    };
    // Claude 5/5.5 CCMAX rejects non-default temperature; only forward temperature when explicitly set on non-ccmax routes
    if (hasExplicitTemp && modelCfg.group !== "claude-ccmax") payload.temperature = temperature;
    if (Number.isFinite(Number(opts.top_p)) && modelCfg.group !== "claude-ccmax") payload.top_p = Number(opts.top_p);
    if (opts.stop !== undefined) payload.stop = opts.stop;
    if (Array.isArray(opts.tools) && opts.tools.length > 0) payload.tools = opts.tools;
    if (opts.tool_choice !== undefined) payload.tool_choice = opts.tool_choice;
    if (opts.response_format !== undefined) payload.response_format = opts.response_format;
    if (typeof opts.reasoning_effort === "string") payload.reasoning_effort = opts.reasoning_effort;

    let lastStatus = 0;
    for (let i = 0; i < bases.length; i++) {
      try {
        const r = await fetch(`${bases[i]}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${upstreamKey}`,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(55000),
        });
        lastStatus = r.status;
        if (!r.ok) {
          const errBody = await r.text().catch(() => "");
          // Gemini native channel fallback when OpenAI adapter requires `contents`
          if (r.status === 400 && modelCfg.group === "gemini" && /contents is required/i.test(errBody)) {
            return await callGeminiNativeV1Beta(bases[i], upstreamKey, modelCfg, messages, maxTokens, opts);
          }
          // Retry once without temperature/top_p if model rejects non-default sampling params
          if (r.status === 400 && /temperature|top_p/i.test(errBody) && (payload.temperature !== undefined || payload.top_p !== undefined)) {
            delete payload.temperature;
            delete payload.top_p;
            const retryR = await fetch(`${bases[i]}/chat/completions`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${upstreamKey}` },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(55000),
            });
            if (retryR.ok) {
              const rj = await retryR.json();
              const rc = rj?.choices?.[0] || {};
              const rm = rc.message || {};
              const rText = typeof rm.content === "string" ? rm.content : flattenMessageContent(rm.content);
              const rPt = Number(rj?.usage?.prompt_tokens ?? rj?.usage?.input_tokens) || estimateTokensFromText(promptCharText);
              const rCt = Number(rj?.usage?.completion_tokens ?? rj?.usage?.output_tokens) || estimateTokensFromText(rText);
              return { text: rText, reasoningContent: rm.reasoning_content || null, toolCalls: rm.tool_calls || null, finishReason: rc.finish_reason || "stop", promptTokens: rPt, completionTokens: rCt };
            }
          }
          const retryable = r.status === 502 || r.status === 503 || r.status === 504 || (r.status >= 520 && r.status <= 526);
          if (retryable && i === 0 && bases.length > 1) continue;
          throw new Error(`Upstream model unavailable (HTTP ${r.status}, uncharged)`);
        }
        const j = await r.json();
        const choice = j?.choices?.[0] || {};
        const msg = choice.message || {};
        const text = typeof msg.content === "string" ? msg.content : flattenMessageContent(msg.content);
        const reasoningContent = typeof msg.reasoning_content === "string" ? msg.reasoning_content : (typeof msg.reasoning === "string" ? msg.reasoning : null);
        const toolCalls = Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0 ? msg.tool_calls : null;
        const finishReason = choice.finish_reason || (toolCalls ? "tool_calls" : "stop");

        const rawPt = Number(j?.usage?.prompt_tokens ?? j?.usage?.input_tokens);
        const rawCt = Number(j?.usage?.completion_tokens ?? j?.usage?.output_tokens);
        const reasoningTok = Number(j?.usage?.completion_tokens_details?.reasoning_tokens || 0);
        const fallbackOutText = [text, reasoningContent || "", toolCalls ? JSON.stringify(toolCalls) : ""].join("\n");
        const pt = Number.isFinite(rawPt) && rawPt > 0 ? rawPt : estimateTokensFromText(promptCharText);
        const ctBase = Number.isFinite(rawCt) && rawCt > 0 ? rawCt : estimateTokensFromText(fallbackOutText);
        const ct = Math.max(ctBase, Number.isFinite(reasoningTok) ? reasoningTok : 0);

        return { text, reasoningContent, toolCalls, finishReason, promptTokens: pt, completionTokens: ct };
      } catch (e) {
        if (i === 0 && bases.length > 1 && lastStatus === 0) continue;
        throw new Error(e?.message?.includes("uncharged") ? e.message : "Upstream model temporarily unavailable (uncharged)");
      }
    }
    throw new Error("Upstream model temporarily unavailable (uncharged)");
  }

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
    return { text, promptTokens: pt, completionTokens: ct, finishReason: "stop" };
  }

  if (modelCfg.backend === "workers_ai_chat") {
    if (!env?.AI || typeof env.AI.run !== "function") throw new Error("Workers AI binding unavailable");
    const normMsgs = messages.map((m) => ({ role: m.role, content: flattenMessageContent(m.content) }));
    const aiRes = await env.AI.run(modelCfg.upstreamModel, {
      messages: normMsgs,
      max_tokens: Math.min(maxTokens, 4096),
      temperature,
    });
    const text = extractTextFromWorkersAi(aiRes);
    const pt = Number(aiRes?.usage?.prompt_tokens) || estimateTokensFromText(promptCharText);
    const ct = Number(aiRes?.usage?.completion_tokens) || estimateTokensFromText(text);
    return { text, promptTokens: pt, completionTokens: ct, finishReason: "stop" };
  }

  // OpenRouter backend (Nemotron 550B / Vision)
  const orKey = (env.OPENROUTER_API_KEY || "").trim();
  if (!orKey) throw new Error("OPENROUTER_API_KEY is not configured");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${orKey}`,
      "HTTP-Referer": "https://sagex402.xyz",
      "X-Title": "Sage AI Per-Token Gateway",
    },
    body: JSON.stringify({
      models: modelCfg.upstreamModels,
      route: "fallback",
      messages,
      max_tokens: Math.min(maxTokens, 4096),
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
  return { text, promptTokens: pt, completionTokens: ct, finishReason: "stop" };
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

  const defaultModel = (env?.HHAPI_KEY_GPT_VALUE || "").trim()
    ? "gpt-6.2-astra"
    : (env?.HHAPI_KEY_CCMAX || "").trim()
      ? "claude-sonnet-5-5"
      : "sage-llama-3.3-70b";
  const modelCfg = resolveTokenModel(body?.model || defaultModel);
  if (!modelCfg) {
    return openaiErr(
      `Unknown model '${body?.model}'. Call GET /v1/models to list available per-token models.`,
      "invalid_request_error",
      "model_not_found",
      400
    );
  }
  if (!isModelEnabled(modelCfg, env)) {
    return openaiErr(
      `Model '${modelCfg.id}' is not enabled on this gateway right now.`,
      "api_error",
      "model_unavailable",
      503
    );
  }

  const maxMsgs = modelCfg.backend === "hhapi_relay" ? 128 : 32;
  const maxChars = modelCfg.backend === "hhapi_relay" ? 600000 : 96000;
  const messages = Array.isArray(body?.messages) ? body.messages.slice(-maxMsgs) : [];
  if (messages.length === 0) {
    return openaiErr("Provide non-empty 'messages' array", "invalid_request_error", "missing_messages", 400);
  }
  const totalInputChars = messages.reduce((sum, m) => sum + flattenMessageContent(m?.content).length, 0);
  if (totalInputChars > maxChars) {
    return openaiErr(`Total input exceeds ${maxChars.toLocaleString()} char safety cap`, "invalid_request_error", "context_length_exceeded", 400);
  }

  // Atomic Pre-Hold (prevents concurrent overdraft & guarantees positive margin on paid frontier models)
  const isPaidRelay = modelCfg.backend === "hhapi_relay";
  const requestedMaxTokens = Number.isFinite(Number(body?.max_tokens))
    ? Math.min(Math.max(Math.round(Number(body.max_tokens)), 16), 16384)
    : isPaidRelay
      ? 2048
      : 1024;

  let effectiveMaxTokens = requestedMaxTokens;
  let holdMicros = 0;

  if (isPaidRelay) {
    const worstInputTokens = estimateWorstCaseInputTokens(messages);
    const inputHoldMicros = Math.ceil((worstInputTokens * modelCfg.inputMicrosPer1M) / 1_000_000);
    const remainingForOutput = keyRow.balance_micros - inputHoldMicros;
    const minRequiredMicros = computeTokenCostMicros(modelCfg, worstInputTokens, 64);

    if (remainingForOutput <= 0 || keyRow.balance_micros < minRequiredMicros) {
      return openaiErr(
        `Insufficient balance ($${microsToUsdStr(keyRow.balance_micros)}) for ${modelCfg.id}. Need at least $${microsToUsdStr(minRequiredMicros)} to cover prompt + output reserve. Top up Base USDC in Wallet & Billing.`,
        "insufficient_quota",
        "insufficient_quota",
        402
      );
    }

    const affordableOutTokens = Math.floor((remainingForOutput * 1_000_000) / Math.max(1, modelCfg.outputMicrosPer1M));
    if (affordableOutTokens < 64) {
      return openaiErr(
        `Insufficient balance ($${microsToUsdStr(keyRow.balance_micros)}) for ${modelCfg.id} output reserve. Top up Base USDC in Wallet & Billing.`,
        "insufficient_quota",
        "insufficient_quota",
        402
      );
    }
    effectiveMaxTokens = Math.min(requestedMaxTokens, affordableOutTokens);
    holdMicros = Math.min(
      keyRow.balance_micros,
      computeTokenCostMicros(modelCfg, worstInputTokens, effectiveMaxTokens)
    );

    const reserved = await reserveKeyBalance(env, keyRow, holdMicros);
    if (!reserved) {
      return openaiErr(
        `Insufficient available balance for ${modelCfg.id} (concurrent request hold active). Top up Base USDC or retry once in-flight requests finish.`,
        "insufficient_quota",
        "insufficient_quota",
        402
      );
    }
  }

  const t0 = Date.now();
  let result;
  try {
    result = await runTokenModelInference(modelCfg, messages, { ...body, max_tokens: effectiveMaxTokens }, env);
  } catch (e) {
    if (isPaidRelay && holdMicros > 0) {
      await refundKeyHold(env, keyRow, holdMicros).catch(() => {});
    }
    return openaiErr(e.message || "Model inference failed (uncharged)", "api_error", "upstream_error", 502);
  }
  const latencyMs = Date.now() - t0;

  const costMicros = computeTokenCostMicros(modelCfg, result.promptTokens, result.completionTokens);
  const updated = isPaidRelay
    ? await settleReservedKeyAndLog(env, {
        keyId: keyRow.id,
        userId: keyRow.user_id || null,
        endpoint: "/v1/chat/completions",
        model: modelCfg.id,
        holdMicros,
        actualMicros: costMicros,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        latencyMs,
        status: 200,
      })
    : await chargeKeyAndLog(env, {
        keyId: keyRow.id,
        userId: keyRow.user_id || null,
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
    group: modelCfg.group,
    ...(isPaidRelay ? { reserved_micros: holdMicros, max_tokens_applied: effectiveMaxTokens } : {}),
  };

  // OpenAI SSE Streaming Compatibility (for Cherry Studio / ChatBox / NextChat / Cursor / Cline)
  if (body?.stream === true) {
    const chunks = [];
    const text = result.text || "";
    const step = 48;
    if (result.reasoningContent) {
      for (let i = 0; i < result.reasoningContent.length; i += step) {
        chunks.push(
          "data: " +
            JSON.stringify({
              id: completionId,
              object: "chat.completion.chunk",
              created,
              model: modelCfg.id,
              choices: [
                {
                  index: 0,
                  delta:
                    i === 0
                      ? { role: "assistant", reasoning_content: result.reasoningContent.slice(i, i + step) }
                      : { reasoning_content: result.reasoningContent.slice(i, i + step) },
                  finish_reason: null,
                },
              ],
            }) +
            "\n\n"
        );
      }
    }
    for (let i = 0; i < text.length; i += step) {
      chunks.push(
        "data: " +
          JSON.stringify({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelCfg.id,
            choices: [
              {
                index: 0,
                delta:
                  i === 0 && !result.reasoningContent
                    ? { role: "assistant", content: text.slice(i, i + step) }
                    : { content: text.slice(i, i + step) },
                finish_reason: null,
              },
            ],
          }) +
          "\n\n"
      );
    }
    if (result.toolCalls) {
      chunks.push(
        "data: " +
          JSON.stringify({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: modelCfg.id,
            choices: [{ index: 0, delta: { tool_calls: result.toolCalls }, finish_reason: null }],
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
          choices: [{ index: 0, delta: {}, finish_reason: result.finishReason || "stop" }],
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

  const responseMessage = { role: "assistant", content: result.text };
  if (result.reasoningContent) responseMessage.reasoning_content = result.reasoningContent;
  if (result.toolCalls) responseMessage.tool_calls = result.toolCalls;

  return keyJson({
    id: completionId,
    object: "chat.completion",
    created,
    model: modelCfg.id,
    choices: [
      {
        index: 0,
        message: responseMessage,
        finish_reason: result.finishReason || "stop",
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
      `Insufficient key balance ($${microsToUsdStr(keyRow.balance_micros)} < $${route.priceUsd}). Top up Base or Solana USDC at https://sagex402.xyz/topup`,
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
    userId: keyRow.user_id || null,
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

// --- 7. Free Anti-Abuse Live Model Verification (POST /v1/trial/chat, 2/IP/day, 200 global/day) ---
const ALLOWED_TRIAL_MODELS = new Set([
  "claude-sonnet-5-5",
  "gpt-6.2-sol",
  "claude-haiku-5-5",
  "gemini-3.8-flash",
]);
const TRIAL_IP_DAILY_LIMIT = 2;
const TRIAL_GLOBAL_DAILY_LIMIT = 200;

export async function handleFreeTrialChat({ request, env }) {
  if (request.method !== "POST") {
    return openaiErr("Use POST /v1/trial/chat", "invalid_request_error", "method_not_allowed", 405);
  }
  if (!env?.DB) {
    return openaiErr("Database unavailable", "server_error", "db_unavailable", 503);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return openaiErr("Invalid JSON body", "invalid_request_error", "invalid_json", 400);
  }

  const reqModel = String(body?.model || "claude-sonnet-5-5").trim();
  if (!ALLOWED_TRIAL_MODELS.has(reqModel)) {
    return openaiErr(
      `Model not enabled for free check. Choose one of: ${[...ALLOWED_TRIAL_MODELS].join(", ")}`,
      "invalid_request_error",
      "unsupported_trial_model",
      400
    );
  }

  const modelCfg = resolveTokenModel(reqModel);
  if (!modelCfg || !isModelEnabled(modelCfg, env)) {
    return openaiErr("Selected model is temporarily unavailable", "server_error", "model_unavailable", 503);
  }

  const rawPrompt = String(body?.prompt || "").trim();
  const prompt = (rawPrompt || "Reply in one concise sentence confirming you are online, plus a 1-line Python quicksort.").slice(0, 240);

  const clientIp = (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  ).trim();
  const day = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const ipHash = await sha256Hex(`trial:${day}:${clientIp}`);

  try {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO trial_usage (ip_hash, day, count, updated_at) VALUES (?, ?, 0, ?)"
    ).bind(ipHash, day, now).run();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO trial_usage (ip_hash, day, count, updated_at) VALUES ('__global__', ?, 0, ?)"
    ).bind(day, now).run();
  } catch {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS trial_usage (ip_hash TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, PRIMARY KEY (ip_hash, day))"
    ).run();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO trial_usage (ip_hash, day, count, updated_at) VALUES (?, ?, 0, ?)"
    ).bind(ipHash, day, now).run();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO trial_usage (ip_hash, day, count, updated_at) VALUES ('__global__', ?, 0, ?)"
    ).bind(day, now).run();
  }

  const ipUpd = await env.DB.prepare(
    "UPDATE trial_usage SET count = count + 1, updated_at = ? WHERE ip_hash = ? AND day = ? AND count < ?"
  ).bind(now, ipHash, day, TRIAL_IP_DAILY_LIMIT).run();
  const ipChanges = Number(ipUpd?.meta?.changes ?? (ipUpd?.success ? 1 : 0));
  if (ipChanges !== 1) {
    return keyJson({
      ok: false,
      error: {
        code: "trial_limit_reached",
        message: "Daily free verification limit reached (2/day per IP). Top up from ¥1 at /topup or redeem a voucher code!",
      },
      remaining_today: 0,
      daily_limit: TRIAL_IP_DAILY_LIMIT,
    }, 429);
  }

  const glUpd = await env.DB.prepare(
    "UPDATE trial_usage SET count = count + 1, updated_at = ? WHERE ip_hash = '__global__' AND day = ? AND count < ?"
  ).bind(now, day, TRIAL_GLOBAL_DAILY_LIMIT).run();
  const glChanges = Number(glUpd?.meta?.changes ?? (glUpd?.success ? 1 : 0));
  if (glChanges !== 1) {
    await env.DB.prepare("UPDATE trial_usage SET count = MAX(0, count - 1) WHERE ip_hash = ? AND day = ?").bind(ipHash, day).run();
    return keyJson({
      ok: false,
      error: {
        code: "global_trial_limit_reached",
        message: "Today's free verification pool is full. Top up from ¥1 at /topup or redeem an early-bird voucher code!",
      },
      remaining_today: 0,
      daily_limit: TRIAL_IP_DAILY_LIMIT,
    }, 429);
  }

  const t0 = Date.now();
  try {
    const res = await runTokenModelInference(
      modelCfg,
      [{ role: "user", content: prompt }],
      { max_tokens: 120 },
      env
    );
    const curRow = await env.DB.prepare("SELECT count FROM trial_usage WHERE ip_hash = ? AND day = ?").bind(ipHash, day).first();
    const used = Number(curRow?.count || 1);
    return keyJson({
      ok: true,
      model: modelCfg.id,
      reply: res.text || "",
      latency_ms: Date.now() - t0,
      prompt_tokens: res.promptTokens || 0,
      completion_tokens: res.completionTokens || 0,
      remaining_today: Math.max(0, TRIAL_IP_DAILY_LIMIT - used),
      daily_limit: TRIAL_IP_DAILY_LIMIT,
    });
  } catch (e) {
    await env.DB.prepare("UPDATE trial_usage SET count = MAX(0, count - 1) WHERE ip_hash = ? AND day = ?").bind(ipHash, day).run();
    await env.DB.prepare("UPDATE trial_usage SET count = MAX(0, count - 1) WHERE ip_hash = '__global__' AND day = ?").bind(day).run();
    return openaiErr(e?.message || "Upstream check temporarily unavailable", "server_error", "trial_upstream_error", 502);
  }
}
