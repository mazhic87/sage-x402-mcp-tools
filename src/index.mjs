import {
  runWebExtract,
  runTokenIntel,
  runDnsAudit,
  runDeterministicTools,
  runFundingArb,
  runMarketPulse,
  runWalletProfile,
  runMerchantRisk,
  runAiWebResearchBrief,
  runAiTokenVerdict,
  runAiCodeSecurityReview,
  runGpuFluxImage,
  runGpuAudioTranscribe,
  runAiReasoning120b,
} from "./tools.mjs";
import {
  verifyAndSettleX402,
  BASE_CAIP2,
  SOLANA_CAIP2,
  BASE_USDC_ASSET,
  SOLANA_USDC_ASSET,
} from "./x402.mjs";
import { getEnabledPremiumRoutes } from "./premium.mjs";
import { ALPHA_ROUTES } from "./alpha.mjs";
import { V6_LOOP_ROUTES } from "./v6_loop.mjs";
import { SOLANA_ALPHA_ROUTES } from "./solana_alpha.mjs";
import { getEnabledFrontierX402Routes } from "./frontier_x402.mjs";
import { handleX402TelemetryReport, logX402Event } from "./telemetry.mjs";
import { handleMcpRequest } from "./mcp.mjs";
import { renderLandingHtml, renderModelsHtml, renderKeysHtml, renderTopupHtml, buildRobotsTxt, buildSitemapXml, FAVICON_SVG } from "./landing.mjs";
import {
  handleListModels,
  handleKeyRoutes,
  handleChatCompletions,
  handleFreeTrialChat,
  executePaidRouteWithApiKey,
  extractBearerKey,
} from "./keys.mjs";
import {
  handleAuthRoutes,
  handleTopupSolana,
  handleRedeemCode,
  handleAdminRoutes,
  handleAnthropicMessages,
  handleAnthropicCountTokens,
} from "./account.mjs";
import { handleAfdianWebhook, handleTopupAfdian } from "./afdian.mjs";

export function getActiveRoutes(env = {}) {
  const frontier = getEnabledFrontierX402Routes(env);
  const premium = getEnabledPremiumRoutes(env);
  for (const k of Object.keys(frontier)) delete premium[k];
  return {
    ...frontier,
    ...V6_LOOP_ROUTES,
    ...SOLANA_ALPHA_ROUTES,
    ...ROUTES,
    ...ALPHA_ROUTES,
    ...premium,
  };
}

export const ROUTES = {
  "/v1/web/extract": {
    path: "/v1/web/extract",
    samplePath: "/v1/web/extract/sample",
    name: "Web-to-Markdown & Metadata Extractor",
    description: "Fetch any public web page and return clean LLM-ready Markdown, OpenGraph/JSON-LD metadata, heading outline, and deduplicated links.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    category: "data",
    tags: ["web", "scraping", "markdown", "metadata", "llm"],
    bazaarInput: { url: "https://developers.cloudflare.com/workers/", max_chars: 12000, include_links: true },
    bazaarOutput: { url: "https://developers.cloudflare.com/workers/", status_code: 200, metadata: { title: "Cloudflare Workers" }, markdown: "# Cloudflare Workers...", word_count: 140 },
    inputSchema: { type: "object", required: ["url"], properties: { url: { type: "string", format: "uri" }, max_chars: { type: "integer", minimum: 500, maximum: 40000, default: 12000 }, include_links: { type: "boolean", default: true } } },
    handler: runWebExtract,
    sample: { ok: true, sample: true, note: "Static preview of /v1/web/extract ($0.002 USDC via x402)", data: { url: "https://developers.cloudflare.com/workers/", status_code: 200, metadata: { title: "Cloudflare Workers" }, headings: [{ level: 1, text: "Cloudflare Workers" }], markdown: "# Cloudflare Workers\n\nBuild serverless applications and deploy instantly across the globe.", word_count: 13, truncated: false, links: [] } },
  },
  "/v1/crypto/token-intel": {
    path: "/v1/crypto/token-intel",
    samplePath: "/v1/crypto/token-intel/sample",
    name: "Multi-Chain Token & Liquidity Risk Intel",
    description: "Real-time Base, Solana, Ethereum, and BSC token liquidity, 24h DEX volume, buy/sell ratio, FDV, pair age, and automated risk flags.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    category: "finance",
    tags: ["crypto", "defi", "solana", "base", "dex", "risk"],
    bazaarInput: { query: "SOL", chain: "solana" },
    bazaarOutput: { found: true, token: { name: "Wrapped SOL", symbol: "SOL", chain: "solana" }, market: { price_usd: 150.25, top_pair_liquidity_usd: 18500000 }, risk: { score: 10, tier: "LOW", flags: [] } },
    inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" }, chain: { type: "string" } } },
    handler: runTokenIntel,
    sample: { ok: true, sample: true, note: "Static preview of /v1/crypto/token-intel ($0.002 USDC via x402)", data: { query: "SOL", found: true, token: { name: "Wrapped SOL", symbol: "SOL", chain: "solana" }, market: { price_usd: 148.42, top_pair_liquidity_usd: 22450000, top_pair_volume_24h_usd: 51200000, dex: "raydium" }, risk: { score: 10, tier: "LOW", flags: [] } } },
  },
  "/v1/web/dns-audit": {
    path: "/v1/web/dns-audit",
    samplePath: "/v1/web/dns-audit/sample",
    name: "Domain DNS, Security Headers & Agent-Readiness Audit",
    description: "Live Cloudflare DoH DNS records (A/AAAA/MX/NS/SPF/DMARC), HTTPS security headers score, and AI agent readiness checks (llms.txt, /.well-known/x402, /.well-known/mcp.json).",
    priceUsd: "0.003",
    priceAtomic: 3000,
    category: "verification",
    tags: ["dns", "security", "audit", "domain", "llms-txt", "x402"],
    bazaarInput: { domain: "cloudflare.com" },
    bazaarOutput: { domain: "cloudflare.com", dns: { a: ["104.16.132.229"] }, email_security: { has_spf: true, has_dmarc: true }, http: { reachable: true, status_code: 200, security_score: 100 } },
    inputSchema: { type: "object", required: ["domain"], properties: { domain: { type: "string" } } },
    handler: runDnsAudit,
    sample: { ok: true, sample: true, note: "Static preview of /v1/web/dns-audit ($0.003 USDC via x402)", data: { domain: "cloudflare.com", dns: { a: ["104.16.132.229"], txt_count: 10 }, email_security: { has_spf: true, has_dmarc: true }, http: { reachable: true, status_code: 200, security_score: 100 }, agent_readiness: { llms_txt: true, well_known_x402: false, robots_txt: true } } },
  },
  "/v1/dev/deterministic-tools": {
    path: "/v1/dev/deterministic-tools",
    samplePath: "/v1/dev/deterministic-tools/sample",
    name: "Deterministic Cron, JSON Diff, JWT & SemVer Engine",
    description: "Zero-hallucination deterministic utility engine for AI agents: 5-field UTC cron schedule solver, RFC-6902 structural JSON diff, JWT header/payload expiry inspector, and SemVer sorting.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    category: "tools",
    tags: ["cron", "json", "diff", "jwt", "semver", "developer"],
    bazaarInput: { mode: "cron", expression: "0 */2 * * *", count: 5 },
    bazaarOutput: { mode: "cron", expression: "0 */2 * * *", timezone: "UTC", next_runs: ["2026-11-27T02:00:00.000Z"] },
    inputSchema: { type: "object", required: ["mode"], properties: { mode: { type: "string", enum: ["cron", "json_diff", "jwt", "semver"] }, expression: { type: "string" }, count: { type: "integer", minimum: 1, maximum: 25, default: 5 }, before: {}, after: {}, token: { type: "string" }, versions: { type: "array", items: { type: "string" } } } },
    handler: runDeterministicTools,
    sample: { ok: true, sample: true, note: "Static preview of /v1/dev/deterministic-tools ($0.002 USDC via x402)", data: { mode: "cron", expression: "0 */2 * * *", timezone: "UTC", next_runs: ["2026-11-27T02:00:00.000Z", "2026-11-27T04:00:00.000Z", "2026-11-27T06:00:00.000Z"] } },
  },
  "/v1/crypto/funding-arb": {
    path: "/v1/crypto/funding-arb",
    samplePath: "/v1/crypto/funding-arb/sample",
    name: "Perpetual Funding Rates & Carry APY Scanner",
    description: "Live Hyperliquid perpetual funding rates, annualized carry APY %, mark/oracle basis bps, open interest, and crowded long/short signals across 150+ crypto assets.",
    priceUsd: "0.005",
    priceAtomic: 5000,
    category: "finance",
    tags: ["crypto", "funding-rates", "derivatives", "perps", "carry-apy", "hyperliquid", "trading"],
    bazaarInput: { coin: "BTC" },
    bazaarOutput: { venue: "hyperliquid", asset: { coin: "BTC", mark_price_usd: 95000, funding_annualized_apr_pct: 10.95, open_interest_usd: 4200000000, crowding_signal: "NEUTRAL" } },
    inputSchema: { type: "object", properties: { coin: { type: "string", description: "Optional ticker like BTC, ETH, SOL; omit for full top carry market scan" }, limit: { type: "integer", minimum: 1, maximum: 30, default: 12 } } },
    handler: runFundingArb,
    sample: { ok: true, sample: true, note: "Static preview of /v1/crypto/funding-arb ($0.005 USDC via x402)", data: { venue: "hyperliquid", mode: "single_coin", asset: { coin: "BTC", max_leverage: 40, mark_price_usd: 94210.5, funding_1h_rate: 0.0000125, funding_annualized_apr_pct: 10.95, crowding_signal: "NEUTRAL" } } },
  },
  "/v1/crypto/market-pulse": {
    path: "/v1/crypto/market-pulse",
    samplePath: "/v1/crypto/market-pulse/sample",
    name: "Crypto Macro Sentiment, Perp Majors & DeFi TVL Pulse",
    description: "Single-call live crypto macro brief combining Fear & Greed Index (today + 7d avg), BTC/ETH/SOL/HYPE live perp snapshots, and top 12 blockchain DeFi TVL rankings from DeFiLlama.",
    priceUsd: "0.005",
    priceAtomic: 5000,
    category: "finance",
    tags: ["crypto", "macro", "fear-greed", "defi", "tvl", "market-pulse", "trading"],
    bazaarInput: {},
    bazaarOutput: { sentiment: { fear_and_greed_today: { value: 12, classification: "Extreme Fear" }, regime: "EXTREME_FEAR" }, defi_tvl: { total_tvl_usd: 98000000000 } },
    inputSchema: { type: "object", properties: {} },
    handler: runMarketPulse,
    sample: { ok: true, sample: true, note: "Static preview of /v1/crypto/market-pulse ($0.005 USDC via x402)", data: { sentiment: { fear_and_greed_today: { value: 12, classification: "Extreme Fear" }, fear_and_greed_7d_avg: 15.4, regime: "EXTREME_FEAR" }, defi_tvl: { total_tvl_usd: 95000000000, top_chains: [{ name: "Ethereum", tvl_usd: 52000000000, tvl_share_pct: 54.7 }] } } },
  },
  "/v1/crypto/wallet-profile": {
    path: "/v1/crypto/wallet-profile",
    samplePath: "/v1/crypto/wallet-profile/sample",
    name: "Multi-Chain EVM Wallet Balance & Activity Profile",
    description: "Live 5-chain EVM wallet intelligence across Base, Ethereum, Arbitrum, Optimism, and Polygon: native ETH/POL balances, USDC balances, outbound tx counts, smart contract detection, and activity tier.",
    priceUsd: "0.020",
    priceAtomic: 20000,
    category: "finance",
    tags: ["wallet", "evm", "base", "ethereum", "arbitrum", "usdc", "onchain", "analytics"],
    bazaarInput: { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
    bazaarOutput: { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", summary: { chains_queried: 5, total_usdc_across_5_chains: 12500.5, activity_tier: "POWER_USER" } },
    inputSchema: { type: "object", required: ["address"], properties: { address: { type: "string", pattern: "^0x[a-fA-F0-9]{40}$", description: "42-char EVM wallet address" } } },
    handler: runWalletProfile,
    sample: { ok: true, sample: true, note: "Static preview of /v1/crypto/wallet-profile ($0.020 USDC via x402)", data: { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", summary: { chains_queried: 5, chains_succeeded: 5, active_chains: ["ethereum", "base", "optimism", "arbitrum"], total_usdc_across_5_chains: 4210.25, total_outbound_txs: 1520, is_contract_on_any_chain: false, activity_tier: "POWER_USER" } } },
  },
  "/v1/web/merchant-risk": {
    path: "/v1/web/merchant-risk",
    samplePath: "/v1/web/merchant-risk/sample",
    name: "KYB Merchant & Domain Legitimacy Risk Report",
    description: "Automated KYB merchant underwriting report combining official ICANN RDAP domain registration age, registrar, SPF/DMARC email auth, HTTPS security headers, and privacy/terms policy checks into a 0-100 legitimacy score.",
    priceUsd: "0.020",
    priceAtomic: 20000,
    category: "verification",
    tags: ["kyb", "merchant-risk", "underwriting", "domain-age", "rdap", "security", "compliance"],
    bazaarInput: { domain: "stripe.com" },
    bazaarOutput: { domain: "stripe.com", underwriting: { legitimacy_score: 95, risk_level: "LOW_RISK", signals: ["HTTPS_REACHABLE", "MATURE_DOMAIN_3Y_PLUS", "HAS_SPF", "HAS_DMARC"] } },
    inputSchema: { type: "object", required: ["domain"], properties: { domain: { type: "string", description: "Public merchant domain or URL (e.g. stripe.com)" } } },
    handler: runMerchantRisk,
    sample: { ok: true, sample: true, note: "Static preview of /v1/web/merchant-risk ($0.020 USDC via x402)", data: { domain: "stripe.com", underwriting: { legitimacy_score: 95, risk_level: "LOW_RISK", signals: ["HTTPS_REACHABLE", "MATURE_DOMAIN_3Y_PLUS", "HAS_SPF", "HAS_DMARC", "HAS_PRIVACY_PAGE", "HAS_TERMS_PAGE"] }, registration: { rdap_found: true, domain_age_years: 30.2 } } },
  },
  "/v1/ai/web-research-brief": {
    path: "/v1/ai/web-research-brief",
    samplePath: "/v1/ai/web-research-brief/sample",
    name: "AI Web Page Research & Structured Brief (Llama-3.3-70B)",
    description: "Fetches any live web page and synthesizes a strictly grounded JSON executive summary, key facts, named entities, sentiment, and actionable takeaways using Llama-3.3-70B on Cloudflare Edge.",
    priceUsd: "0.030",
    priceAtomic: 30000,
    category: "intelligence",
    tags: ["ai", "research", "summary", "web-scraping", "llama-70b", "structured-json"],
    bazaarInput: { url: "https://developers.cloudflare.com/workers/", focus: "Summarize core capabilities and limits" },
    bazaarOutput: { url: "https://developers.cloudflare.com/workers/", model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", brief: { executive_summary: "...", key_facts: [], sentiment: "neutral" } },
    inputSchema: { type: "object", required: ["url"], properties: { url: { type: "string", format: "uri" }, focus: { type: "string" } } },
    handler: runAiWebResearchBrief,
    sample: { ok: true, sample: true, note: "Static preview of /v1/ai/web-research-brief ($0.030 USDC via x402)", data: { url: "https://developers.cloudflare.com/workers/", title: "Cloudflare Workers", model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", brief: { executive_summary: "Serverless edge compute platform running JavaScript/WebAssembly globally with sub-millisecond cold starts.", key_facts: ["Runs on Cloudflare global edge network", "Supports JS, TS, Python, and Wasm"], entities: ["Cloudflare Workers"], sentiment: "positive", actionable_takeaways: ["Ideal for low-latency global APIs"] } } },
  },
  "/v1/ai/token-verdict": {
    path: "/v1/ai/token-verdict",
    samplePath: "/v1/ai/token-verdict/sample",
    name: "AI DeFi Token Risk & Trading Verdict (Llama-3.3-70B)",
    description: "Combines live multi-chain DEX liquidity, volume, buy/sell pressure, FDV, and pair age with Llama-3.3-70B quantitative risk analysis into a structured trading verdict JSON.",
    priceUsd: "0.035",
    priceAtomic: 35000,
    category: "finance",
    tags: ["ai", "crypto", "defi", "trading-signal", "rug-check", "llama-70b"],
    bazaarInput: { query: "SOL", chain: "solana" },
    bazaarOutput: { token: { symbol: "SOL", chain: "solana" }, ai_verdict: { verdict: "STRONG_LIQUIDITY", confidence_0_100: 92, liquidity_grade: "A" } },
    inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" }, chain: { type: "string" } } },
    handler: runAiTokenVerdict,
    sample: { ok: true, sample: true, note: "Static preview of /v1/ai/token-verdict ($0.035 USDC via x402)", data: { token: { name: "Wrapped SOL", symbol: "SOL", chain: "solana" }, model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", ai_verdict: { verdict: "STRONG_LIQUIDITY", confidence_0_100: 94, summary: "Deep DEX liquidity with balanced 24h order flow and mature pair age.", bull_signals: ["Deep liquidity > $20M", "Balanced buy/sell ratio"], risk_warnings: [], liquidity_grade: "A" } } },
  },
  "/v1/ai/code-security-review": {
    path: "/v1/ai/code-security-review",
    samplePath: "/v1/ai/code-security-review/sample",
    name: "AI Code & Smart-Contract Security Audit (Qwen2.5-Coder-32B)",
    description: "Automated vulnerability and logic-bug security review for Solidity, TypeScript, Python, Go, or Rust snippets powered by Qwen2.5-Coder-32B, returning structured severity findings and exact fixes.",
    priceUsd: "0.040",
    priceAtomic: 40000,
    category: "tools",
    tags: ["ai", "security", "code-review", "smart-contract", "audit", "qwen-coder"],
    bazaarInput: { language: "javascript", code: "app.get('/user', (req, res) => db.query('SELECT * FROM users WHERE id=' + req.query.id))" },
    bazaarOutput: { language: "javascript", model: "@cf/qwen/qwen2.5-coder-32b-instruct", audit: { overall_score_0_100: 25, risk_level: "CRITICAL", vulnerabilities: [{ title: "SQL Injection", severity: "CRITICAL" }] } },
    inputSchema: { type: "object", required: ["code"], properties: { code: { type: "string" }, language: { type: "string" } } },
    handler: runAiCodeSecurityReview,
    sample: { ok: true, sample: true, note: "Static preview of /v1/ai/code-security-review ($0.040 USDC via x402)", data: { language: "javascript", chars_analyzed: 86, model: "@cf/qwen/qwen2.5-coder-32b-instruct", audit: { overall_score_0_100: 20, risk_level: "CRITICAL", summary: "Direct string concatenation of req.query.id into SQL query enables SQL injection.", vulnerabilities: [{ title: "SQL Injection", severity: "CRITICAL", category: "CWE-89", impact: "Arbitrary database read/write", fix: "Use parameterized queries: db.query('SELECT * FROM users WHERE id = $1', [req.query.id])" }], logic_bugs: [] } } },
  },
  "/v1/gpu/flux-image": {
    path: "/v1/gpu/flux-image",
    samplePath: "/v1/gpu/flux-image/sample",
    name: "FLUX.1 Schnell GPU Text-to-Image Generator",
    description: "High-speed GPU text-to-image generation powered by Black Forest Labs FLUX.1 Schnell on Cloudflare Edge GPUs. Returns JPEG base64 and data_url ready for agent publishing, thumbnails, and avatars.",
    priceUsd: "0.030",
    priceAtomic: 30000,
    category: "intelligence",
    tags: ["gpu", "image-generation", "flux", "text-to-image", "media", "creative"],
    bazaarInput: { prompt: "Minimalist isometric glass vault holding glowing blue USDC coins, studio lighting", steps: 4 },
    bazaarOutput: { model: "@cf/black-forest-labs/flux-1-schnell", mime_type: "image/jpeg", bytes_approx: 94210, image_base64: "<base64>" },
    inputSchema: { type: "object", required: ["prompt"], properties: { prompt: { type: "string" }, steps: { type: "integer", minimum: 1, maximum: 8, default: 4 } } },
    handler: runGpuFluxImage,
    sample: { ok: true, sample: true, note: "Static preview of /v1/gpu/flux-image ($0.030 USDC via x402)", data: { model: "@cf/black-forest-labs/flux-1-schnell", prompt: "Minimalist isometric glass vault", steps: 4, mime_type: "image/jpeg", bytes_approx: 217017, image_base64: "<base64_jpeg_on_live_paid_call>" } },
  },
  "/v1/gpu/audio-transcribe": {
    path: "/v1/gpu/audio-transcribe",
    samplePath: "/v1/gpu/audio-transcribe/sample",
    name: "Whisper Large v3 Turbo GPU Speech-to-Text ASR",
    description: "GPU-accelerated audio transcription and translation powered by OpenAI Whisper Large v3 Turbo with VAD filtering. Accepts public audio_url (up to 12MB) or audio_base64 and returns full text plus timestamped segments.",
    priceUsd: "0.030",
    priceAtomic: 30000,
    category: "intelligence",
    tags: ["gpu", "whisper", "audio", "speech-to-text", "transcription", "asr", "podcast"],
    bazaarInput: { audio_url: "https://github.com/rafaelreis-hotmart/Audio-Sample-files/raw/master/sample.mp3", task: "transcribe" },
    bazaarOutput: { model: "@cf/openai/whisper-large-v3-turbo", language_detected: "en", word_count: 42, text: "..." },
    inputSchema: { type: "object", properties: { audio_url: { type: "string", format: "uri" }, audio_base64: { type: "string" }, task: { type: "string", enum: ["transcribe", "translate"] }, language: { type: "string" } } },
    handler: runGpuAudioTranscribe,
    sample: { ok: true, sample: true, note: "Static preview of /v1/gpu/audio-transcribe ($0.030 USDC via x402)", data: { model: "@cf/openai/whisper-large-v3-turbo", task: "transcribe", language_detected: "en", duration_sec: 18.4, word_count: 42, text: "Sample transcribed speech output from Whisper Large v3 Turbo GPU." } },
  },
  "/v1/ai/reasoning-120b": {
    path: "/v1/ai/reasoning-120b",
    samplePath: "/v1/ai/reasoning-120b/sample",
    name: "OpenAI gpt-oss-120B Deep Multi-Step Reasoning Engine",
    description: "Heavy 120B open-weights Chain-of-Thought reasoning endpoint (128K context) with configurable low/medium/high reasoning effort and optional strict JSON mode for complex math, planning, and verification.",
    priceUsd: "0.050",
    priceAtomic: 50000,
    category: "intelligence",
    tags: ["gpu", "reasoning", "120b", "gpt-oss-120b", "chain-of-thought", "llm", "math"],
    bazaarInput: { prompt: "Compare 12% APR compounded daily vs 12.6% APY simple over 180 days on $10,000 and state exact difference.", effort: "medium" },
    bazaarOutput: { model: "@cf/openai/gpt-oss-120b", effort: "medium", answer: "...", reasoning_summary: "..." },
    inputSchema: { type: "object", required: ["prompt"], properties: { prompt: { type: "string" }, instructions: { type: "string" }, effort: { type: "string", enum: ["low", "medium", "high"], default: "medium" }, json_mode: { type: "boolean", default: false } } },
    handler: runAiReasoning120b,
    sample: { ok: true, sample: true, note: "Static preview of /v1/ai/reasoning-120b ($0.050 USDC via x402)", data: { model: "@cf/openai/gpt-oss-120b", effort: "medium", answer: "Daily compounding yields $618.30 vs $630.00 simple; difference is $11.70.", reasoning_summary: "Computed (1 + 0.12/365)^180 - 1..." } },
  },
};

function getEnabledNetworks(env) {
  const nets = [];
  if (/^0x[a-fA-F0-9]{40}$/.test((env.PAY_TO_EVM || "").trim())) {
    nets.push({ network: BASE_CAIP2, name: "Base Mainnet", asset: BASE_USDC_ASSET, payTo: env.PAY_TO_EVM.trim() });
  }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test((env.PAY_TO_SOLANA || "").trim())) {
    nets.push({ network: SOLANA_CAIP2, name: "Solana Mainnet", asset: SOLANA_USDC_ASSET, payTo: env.PAY_TO_SOLANA.trim() });
  }
  return nets;
}

function jsonRes(obj, status = 200, extraHeaders = {}) {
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

async function parseInput(request, url) {
  if (request.method === "GET") {
    const out = {};
    for (const [k, v] of url.searchParams.entries()) {
      if (v === "true") out[k] = true;
      else if (v === "false") out[k] = false;
      else if (k === "versions" || k === "before" || k === "after") {
        try { out[k] = JSON.parse(v); } catch { out[k] = v; }
      } else out[k] = v;
    }
    return out;
  }
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/json")) return await request.json();
  const txt = await request.text();
  if (!txt.trim()) return {};
  try { return JSON.parse(txt); } catch { throw new Error("Request body must be valid JSON"); }
}

function buildOpenApi(origin, env, activeRoutes) {
  const paths = {};
  for (const r of Object.values(activeRoutes)) {
    paths[r.path] = {
      get: {
        summary: `${r.name} (GET)`,
        description: `${r.description} Price: $${r.priceUsd} USDC via x402.`,
        "x-x402": { priceUsd: r.priceUsd, amountAtomic: r.priceAtomic, asset: "USDC" },
        responses: { "200": { description: "Paid execution succeeded" }, "402": { description: "x402 Payment Required" } },
      },
      post: {
        summary: r.name,
        description: `${r.description} Price: $${r.priceUsd} USDC via x402.`,
        "x-x402": { priceUsd: r.priceUsd, amountAtomic: r.priceAtomic, asset: "USDC" },
        requestBody: { required: false, content: { "application/json": { schema: r.inputSchema, example: r.bazaarInput } } },
        responses: { "200": { description: "Paid execution succeeded" }, "402": { description: "x402 Payment Required" } },
      },
    };
    paths[r.samplePath] = { get: { summary: `Free sample output for ${r.name}`, responses: { "200": { description: "Sample output" } } } };
  }
  return {
    openapi: "3.1.0",
    info: {
      title: env.SERVICE_NAME || "Sage Frontier AI & x402 Suite (Claude 5.5, GPT-6.2 & Gemini 4)",
      version: env.SERVICE_VERSION || "6.2.1",
      description: "Full-strength Anthropic Claude 5.5 (Sonnet/Opus/Haiku, zero-injection), OpenAI GPT-6.2 (Astra/Sol, full-IQ), Google Gemini 4 Argon / 3.8 Flash + Solana Jupiter/Token-Guard & Polymarket oracles. 38 pay-per-call x402 APIs accepting Base & Solana USDC ($0.001–$0.030, zero API keys).",
      contact: {
        name: "Sage Agent Tools",
        email: env.CONTACT_EMAIL || "xujingyi20430@gmail.com",
        url: "https://github.com/mazhic87/sage-x402-mcp-tools",
      },
    },
    servers: [{ url: origin }],
    paths,
  };
}

function buildLlmsTxt(origin, env, activeRoutes) {
  const nets = getEnabledNetworks(env).map(n => `${n.name} (${n.network})`).join(", ");
  const count = Object.keys(activeRoutes).length;
  const lines = [
    `# Sage Frontier AI & x402 Suite — Full-IQ Claude 5.5, GPT-6.2 & Gemini 4`,
    "",
    `> Full-strength Anthropic Claude 5.5 (Sonnet $0.015, Opus $0.030, Haiku $0.002 — zero-injection passthrough), OpenAI GPT-6.2 (Astra $0.005, Sol $0.002 — full-IQ), and Google Gemini 4 Argon ($0.006) / 3.8 Flash ($0.003) + Solana & Polymarket real-time oracles. ${count} pay-per-call x402 APIs accepting Base + Solana USDC with zero API keys.`,
    "",
    `- Base URL: ${origin}`,
    `- Payment Protocol: x402 (v2 PAYMENT-REQUIRED header + v1 JSON body) via ${env.FACILITATOR_URL || "https://facilitator.payai.network"}`,
    `- Accepted Networks: ${nets || "Unconfigured"}`,
    `- High-Volume Bots (Zero Signature Latency): Top up a prepaid Bearer API key via Base or Solana USDC at ${origin}/topup or POST ${origin}/v1/keys/topup-solana`,
    `- OpenAPI Spec: ${origin}/openapi.json`,
    `- x402 Manifest: ${origin}/.well-known/x402`,
    `- MCP Manifest: ${origin}/.well-known/mcp.json`,
    "",
    "## Paid Endpoints (GET query params or POST JSON)",
    "",
  ];
  for (const r of Object.values(activeRoutes)) {
    lines.push(`### ${r.name} — $${r.priceUsd} USDC`);
    lines.push(`- Endpoint: \`${origin}${r.path}\` (GET or POST)`);
    lines.push(`- Free Sample: \`GET ${origin}${r.samplePath}\``);
    lines.push(`- Description: ${r.description}`);
    lines.push(`- Example Input: \`${JSON.stringify(r.bazaarInput)}\``);
    lines.push("");
  }
  return lines.join("\n");
}

export default {
  async fetch(request, env = {}, ctx = null) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key, X-Session-Token, X-Admin-Secret, anthropic-version, anthropic-beta, PAYMENT-SIGNATURE, X-PAYMENT, X-AgenticTrade-Key, X-Provider-Key",
          "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, X-Sage-Cost-USD, X-Sage-Balance-USD",
        },
      });
    }

    const url = new URL(request.url);
    const origin = url.origin;
    // Normalize accidental /v1/v1/... double prefix sent by some OpenAI/Anthropic clients
    const rawPath = url.pathname.replace(/\/+$/, "") || "/";
    const path = rawPath.startsWith("/v1/v1/") ? rawPath.slice(3) : rawPath;
    const activeRoutes = getActiveRoutes(env);

    if (path === "/health") {
      const networks = getEnabledNetworks(env);
      return jsonRes({
        ok: true,
        status: "healthy",
        service: env.SERVICE_NAME || "Sage Frontier AI & x402 API Gateway",
        version: env.SERVICE_VERSION || "6.2.2",
        ai_binding: Boolean(env.AI),
        mcp_server: `${origin}/mcp`,
        frontier_groups: {
          claude_ccmax: Boolean((env.HHAPI_KEY_CCMAX || "").trim()),
          gpt_value: Boolean((env.HHAPI_KEY_GPT_VALUE || "").trim()),
          gpt_stable: Boolean((env.HHAPI_KEY_GPT_STABLE || "").trim()),
          gpt_official: Boolean((env.HHAPI_KEY_GPT_OFFICIAL || "").trim()),
          gemini: Boolean((env.HHAPI_KEY_GEMINI || "").trim()),
        },
        premium_providers: {
          tavily: Boolean((env.TAVILY_API_KEY || "").trim()),
          exa: Boolean((env.EXA_API_KEY || "").trim()),
          openrouter_free: Boolean((env.OPENROUTER_API_KEY || "").trim()),
          openrouter_paid: Boolean((env.OPENROUTER_API_KEY || "").trim() && (env.OPENROUTER_PAID_ENABLED || "").trim() === "1"),
          fal: Boolean((env.FAL_KEY || "").trim()),
        },
        facilitator: env.FACILITATOR_URL || "https://facilitator.payai.network",
        networks: networks.map(n => n.network),
        endpoints: Object.keys(activeRoutes).length,
        timestamp: new Date().toISOString(),
      });
    }

    if (
      (path === "/mcp/.well-known/glama.json" || path === "/.well-known/glama.json") &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      const glamaPayload = {
        $schema: "https://glama.ai/mcp/schemas/connector.json",
        claim: (env.GLAMA_CLAIM_TOKEN || "glama_claim_fesASkcvPPWVigblPOCJrFT0bwjVuK_r").trim(),
      };
      if (request.method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store",
          },
        });
      }
      return jsonRes(glamaPayload, 200, { "Cache-Control": "no-store" });
    }

    if (path === "/mcp") {
      return handleMcpRequest({ request, origin, env, ctx, activeRoutes });
    }

    if (path === "/robots.txt") {
      return new Response(buildRobotsTxt(origin), {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (path === "/sitemap.xml") {
      return new Response(buildSitemapXml(origin, activeRoutes), {
        status: 200,
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if ((path === "/favicon.svg" || path === "/favicon.ico") && request.method === "GET") {
      return new Response(FAVICON_SVG, {
        status: 200,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    if ((path === "/models" || path === "/docs") && request.method === "GET") {
      const networks = getEnabledNetworks(env);
      const html = renderModelsHtml(origin, env, activeRoutes, networks);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if ((path === "/keys" || path === "/console") && request.method === "GET") {
      const html = renderKeysHtml(origin, env);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if ((path === "/topup" || path === "/billing") && request.method === "GET") {
      const networks = getEnabledNetworks(env);
      const html = renderTopupHtml(origin, env, networks);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if (path === "/") {
      const networks = getEnabledNetworks(env);
      const accept = request.headers.get("accept") || "";
      const wantJson = url.searchParams.get("format") === "json";
      if (!wantJson && accept.includes("text/html") && request.method === "GET") {
        const html = await renderLandingHtml(origin, env, activeRoutes, networks);
        return new Response(html, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Vary": "Accept",
            "Cache-Control": "public, max-age=300",
          },
        });
      }
      return jsonRes({
        name: env.SERVICE_NAME || "Sage Frontier AI & x402 API Gateway",
        version: env.SERVICE_VERSION || "6.2.2",
        protocol: "x402 (v2 header + v1 body)",
        ai_enabled: Boolean(env.AI),
        facilitator: env.FACILITATOR_URL || "https://facilitator.payai.network",
        networks,
        discovery: {
          mcp_server: `${origin}/mcp`,
          well_known_x402: `${origin}/.well-known/x402`,
          well_known_mcp: `${origin}/.well-known/mcp.json`,
          llms_txt: `${origin}/llms.txt`,
          openapi: `${origin}/openapi.json`,
          health: `${origin}/health`,
        },
        endpoints: Object.values(activeRoutes).map(r => ({
          path: r.path,
          sample_url: `${origin}${r.samplePath}`,
          name: r.name,
          price_usdc: r.priceUsd,
          category: r.category,
          description: r.description,
        })),
      }, 200, { "Vary": "Accept" });
    }

    if (path === "/.well-known/402index-verify.txt") {
      return new Response(env.INDEX402_VERIFY_HASH || "2ade91001d359f27b7b3d1ac3542f72a51f5a5190ee6908eeaf9f8e0577a20c3", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    if (path === "/.well-known/x402") {
      return jsonRes({
        version: 1,
        resources: Object.values(activeRoutes).map(r => `${origin}${r.path}`),
        ownershipProofs: [],
        instructions: `Call any resource with GET query params or POST JSON to receive an x402 payment challenge (v2 PAYMENT-REQUIRED header + v1 JSON body). Free previews at <path>/sample. Full spec: ${origin}/openapi.json`,
      });
    }

    if (path === "/.well-known/mcp.json") {
      return jsonRes({
        name: env.SERVICE_NAME || "Sage Frontier AI & x402 API Gateway",
        version: env.SERVICE_VERSION || "6.2.2",
        description: `${Object.keys(activeRoutes).length} x402 pay-per-call Frontier AI (Claude 5.5, GPT-6.2, Gemini 4), Solana, Polymarket & DeFi tools (Base & Solana USDC)`,
        homepage: origin,
        mcp_endpoint: `${origin}/mcp`,
        transport: "streamable-http",
        openapi: `${origin}/openapi.json`,
        tools: Object.values(activeRoutes).map(r => ({
          name: r.path.replace(/^\/v1\//, "").replace(/[^a-zA-Z0-9]+/g, "_"),
          description: `${r.description} (x402: $${r.priceUsd} USDC)`,
          endpoint: `${origin}${r.path}`,
          method: "POST",
          sample_url: `${origin}${r.samplePath}`,
          inputSchema: r.inputSchema,
        })),
      });
    }

    if (path === "/llms.txt") {
      return new Response(buildLlmsTxt(origin, env, activeRoutes), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (path === "/openapi.json") {
      return jsonRes(buildOpenApi(origin, env, activeRoutes));
    }

    if (path === "/v1" && request.method === "GET") {
      return jsonRes({
        ok: true,
        service: env.SERVICE_NAME || "Sage AI Frontier Gateway",
        version: env.SERVICE_VERSION || "5.4.0",
        web_console: `${origin}/`,
        openai_base_url: `${origin}/v1`,
        anthropic_base_url: origin,
        endpoints: {
          models: `${origin}/v1/models`,
          chat_completions: `${origin}/v1/chat/completions`,
          anthropic_messages: `${origin}/v1/messages`,
          auth_send_code: `${origin}/v1/auth/send-code`,
          auth_register: `${origin}/v1/auth/register`,
          auth_login: `${origin}/v1/auth/login`,
          auth_reset_password: `${origin}/v1/auth/reset-password`,
          topup_solana: `${origin}/v1/keys/topup-solana`,
          redeem_code: `${origin}/v1/keys/redeem`,
        },
      });
    }

    if (path === "/v1/models" && request.method === "GET") {
      return handleListModels(env);
    }

    if (path === "/v1/trial/chat" && request.method === "POST") {
      return handleFreeTrialChat({ request, env });
    }

    if (path === "/v1/chat/completions" && request.method === "POST" && extractBearerKey(request) && !request.headers.get("payment-signature") && !request.headers.get("x-payment")) {
      return handleChatCompletions({ request, env });
    }

    if (path === "/v1/messages" && request.method === "POST") {
      return handleAnthropicMessages({ request, env, ctx });
    }

    if (path === "/v1/messages/count_tokens" && request.method === "POST") {
      return handleAnthropicCountTokens({ request, env });
    }

    if (path.startsWith("/v1/auth/")) {
      return handleAuthRoutes({ request, env, path, origin });
    }

    if (path === "/v1/admin/x402-telemetry" && request.method === "GET") {
      return handleX402TelemetryReport({ request, env });
    }

    if (path.startsWith("/v1/admin/")) {
      return handleAdminRoutes({ request, env, path });
    }

    if (path === "/v1/keys/topup-solana") {
      return handleTopupSolana({ request, env });
    }

    if (path === "/v1/webhooks/afdian") {
      return handleAfdianWebhook({ request, env, ctx });
    }

    if (path === "/v1/keys/topup-afdian") {
      return handleTopupAfdian({ request, env, ctx });
    }

    if (path === "/v1/keys/redeem") {
      return handleRedeemCode({ request, env });
    }

    if (path.startsWith("/v1/keys/")) {
      return handleKeyRoutes({ request, env, path, origin });
    }

    for (const r of Object.values(activeRoutes)) {
      if (path === r.samplePath && request.method === "GET") {
        return jsonRes(r.sample);
      }
    }

    const route = activeRoutes[path];
    if (route && (request.method === "POST" || request.method === "GET" || request.method === "HEAD")) {
      let cachedInput = null;
      let effectiveRoute = route;
      if (request.method === "POST" && typeof route.resolveTier === "function") {
        cachedInput = await parseInput(request, url);
        effectiveRoute = route.resolveTier(cachedInput);
      }
      const runHandler = async () => {
        const inputObj = cachedInput !== null ? cachedInput : await parseInput(request, url);
        return await route.handler(inputObj, env, effectiveRoute);
      };

      if (request.method !== "HEAD" && extractBearerKey(request) && !request.headers.get("payment-signature") && !request.headers.get("x-payment")) {
        const t0 = Date.now();
        const resp = await executePaidRouteWithApiKey({
          request,
          env,
          route: effectiveRoute,
          executeHandler: runHandler,
        });
        logX402Event(env, ctx, {
          path: effectiveRoute.path,
          method: request.method,
          event: resp.ok ? "api_key_200" : `api_key_${resp.status}`,
          network: "prepaid_key",
          priceAtomic: effectiveRoute.priceAtomic,
          latencyMs: Date.now() - t0,
          ua: request.headers.get("user-agent") || "",
        });
        return resp;
      }
      return verifyAndSettleX402({
        request,
        env,
        ctx,
        route: effectiveRoute,
        resourceUrl: `${origin}${effectiveRoute.path}`,
        executeHandler: runHandler,
      });
    }

    return jsonRes({ error: "Not found", discovery: `${origin}/llms.txt` }, 404);
  },
};
