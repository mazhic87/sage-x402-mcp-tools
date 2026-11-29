// Native Streamable-HTTP Remote MCP Server (JSON-RPC 2.0 + Official x402 MCP Transport v2)
// Lets Claude Desktop, Cursor, OpenClaw, ElizaOS, LangChain & AgentKit connect directly to POST /mcp
// and passes automated x402 MCP probers and TDQS tool-definition quality audits.

import { verifyAndSettleX402, BASE_CAIP2, BASE_USDC_ASSET, SOLANA_CAIP2, SOLANA_USDC_ASSET, DEFAULT_PAYAI_SOLANA_FEE_PAYER } from "./x402.mjs";

const MCP_PROTOCOL_VERSION = "2025-03-26";

function routeToToolName(path) {
  return path.replace(/^\/v1\//, "").replace(/[^a-zA-Z0-9]+/g, "_");
}

function rpcOk(id, result) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, result }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Mcp-Session-Id, PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    },
  });
}

function rpcErr(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: err }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
  });
}

// TDQS-optimized per-tool metadata: explicit purpose, sibling disambiguation, behavioral transparency,
// full parameter semantics, and accurate MCP tool annotations.
const TOOL_SPECS = {
  "/v1/chat/completions": {
    title: "Full-IQ OpenAI Drop-In Chat (GPT-6.2 Sol / Claude Haiku 5.5 / Gemini 3.8 Flash)",
    description:
      "Runs standard OpenAI /v1/chat/completions powered by full-IQ GPT-6.2 Sol, pure zero-injection Anthropic Claude Haiku 5.5, and Google Gemini 3.8 Flash with zero API key needed via Base or Solana USDC x402 ($0.002/call). For flagship reasoning use llm_claude_sonnet ($0.015), llm_claude_opus ($0.030), llm_gpt_flagship ($0.005), or llm_gemini_pro ($0.006).",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: "object",
      required: ["messages"],
      properties: {
        model: { type: "string", default: "gpt-6.2-sol", description: "Frontier model: 'gpt-6.2-sol', 'claude-haiku-5-5', or 'gemini-3.8-flash'." },
        messages: { type: "array", description: "OpenAI-format chat message list [{ role: 'user'|'system'|'assistant', content: '...' }]." },
        max_tokens: { type: "integer", minimum: 16, maximum: 1024, default: 512 },
        temperature: { type: "number", minimum: 0, maximum: 1.5, default: 0.4 },
      },
    },
  },
  "/v1/crypto/fast-price": {
    title: "Sub-50ms Multi-Venue Crypto Price & Spread Oracle",
    description:
      "Edge-cached multi-venue crypto spot & perpetual price oracle querying Coinbase, Kraken, OKX, and Hyperliquid in parallel for up to 10 symbols per call, returning median USD price, best buy/sell venues, and cross-venue spread in bps. Use for high-frequency bot loops ($0.001/call); use defi_base_dex_arb for on-chain DEX pools.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        symbol: { type: "string", description: "Single ticker or comma-separated symbols (e.g. 'BTC,ETH,SOL')." },
        symbols: { type: "array", items: { type: "string" }, description: "Array of up to 10 ticker symbols." },
      },
    },
  },
  "/v1/weather/polymarket-consensus": {
    title: "Multi-Model Weather Ensemble & Polymarket Bracket Probabilities",
    description:
      "Fuses ECMWF, GFS, ICON, GEM, and NOAA NWS forecasts for top Polymarket daily-high temperature cities (nyc, london, seoul, chicago, miami, dallas, etc.) or custom coordinates into consensus high/low temperatures, inter-model spread, and calibrated bracket probabilities.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        city: { type: "string", description: "Preset city key (nyc, london, seoul, chicago, miami, dallas, atlanta, seattle, toronto, paris, tokyo, sydney, ankara, buenos_aires)." },
        lat: { type: "number", description: "Custom latitude (-90 to 90)." },
        lon: { type: "number", description: "Custom longitude (-180 to 180)." },
        days_ahead: { type: "integer", minimum: 0, maximum: 6, default: 0 },
        date: { type: "string", description: "Optional YYYY-MM-DD target date." },
        threshold_f: { type: "number", description: "Optional Fahrenheit threshold to evaluate P(max_temp >= threshold_f)." },
        threshold_c: { type: "number", description: "Optional Celsius threshold to evaluate P(max_temp >= threshold_c)." },
      },
    },
  },
  "/v1/markets/prediction-edge": {
    title: "Polymarket & Kalshi Live Spread & Cross-Venue Edge Scanner",
    description:
      "Aggregates active Polymarket Gamma/CLOB and Kalshi open markets to detect wide-spread market-making opportunities, orderbook overround bps, and cross-venue probability divergences. Use for prediction-market trading loops.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional keyword filter (e.g. 'bitcoin', 'fed', 'weather')." },
        min_volume_24h: { type: "number", minimum: 0, default: 0 },
        limit: { type: "integer", minimum: 1, maximum: 30, default: 12 },
      },
    },
  },
  "/v1/solana/jupiter-quote": {
    title: "Solana Jupiter Multi-Hop Quote & Slippage Oracle",
    description:
      "Fetches a live Solana Jupiter v1 swap quote with multi-DEX route hops, exact output amount, price impact %, and MEV slippage risk ($0.001 Base or Solana USDC). Accepts symbols (SOL, USDC, JUP, BONK, WIF) or Base58 mints.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        input_mint: { type: "string", default: "SOL", description: "Solana input mint or symbol (SOL, USDC, JUP, BONK, WIF, RAY)." },
        output_mint: { type: "string", default: "USDC", description: "Solana output mint or symbol." },
        ui_amount: { type: "number", description: "Human-readable input token quantity (e.g. 1.0)." },
        slippage_bps: { type: "integer", default: 50, minimum: 1, maximum: 5000 },
      },
    },
  },
  "/v1/solana/token-guard": {
    title: "Solana Token Sniper Guard & Top-10 Holder Audit",
    description:
      "Pre-snipe Solana SPL / Token-2022 rug guard fusing GoPlus Solana, Mainnet RPC mint/freeze authorities, Top-10 holder concentration %, LP lock %, Jupiter Price v3, and DexScreener into SAFE_TO_SNIPE / CAUTION / BLOCK_RUG ($0.003 USDC).",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["mint"],
      properties: {
        mint: { type: "string", description: "Solana Base58 token mint address (or symbol like JUP, BONK, WIF)." },
      },
    },
  },
  "/v1/solana/wallet-portfolio": {
    title: "Solana Wallet & Smart-Money Portfolio Snapshot",
    description:
      "Real-time Solana wallet snapshot combining Mainnet RPC native SOL, SPL Token + Token-2022 balances, USDC ATA status, and Jupiter Price v3 USD portfolio valuation ($0.003 USDC).",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["address"],
      properties: {
        address: { type: "string", description: "Solana Base58 wallet public key." },
        limit: { type: "integer", default: 25, minimum: 1, maximum: 50 },
      },
    },
  },
  "/v1/security/pre-trade-audit": {
    title: "Pre-Trade Token Honeypot & Tax Audit",
    description:
      "Audits an EVM or Solana token contract before a swap by aggregating GoPlus, Honeypot.is, RugCheck, and DexScreener into a 0-100 risk score, buy/sell tax percentages, honeypot flags, and ALLOW/CAUTION/BLOCK decision. Use before executing trades on a contract address; use crypto_token_intel for lightweight price/liquidity lookups or ai_token_verdict for LLM trading commentary.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["address"],
      properties: {
        address: {
          type: "string",
          description: "Exact token contract address: 42-char 0x hex string for EVM chains or base58 mint address for Solana (e.g. '0x940181a94a35a4569e4529a3cdfb74e38fd98631').",
        },
        chain: {
          type: "string",
          enum: ["base", "ethereum", "bsc", "arbitrum", "optimism", "polygon", "solana"],
          default: "base",
          description: "Blockchain network where the token contract is deployed. Defaults to 'base'; auto-detects Solana when a base58 mint is provided.",
        },
      },
    },
  },
  "/v1/defi/base-dex-arb": {
    title: "Cross-DEX Price Spread & Pool Arbitrage Scanner",
    description:
      "Scans live spot DEX liquidity pools across Base, Solana, Ethereum, Arbitrum, or BSC to detect cross-pool price spreads (in bps) and trending high-volume pools. Use for spot DEX arbitrage opportunities; use crypto_funding_arb for perpetual futures funding carry APY or crypto_token_intel for single-token summary metrics.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["base", "solana", "ethereum", "arbitrum", "bsc"],
          default: "base",
          description: "Target blockchain to scan spot DEX pools on. Defaults to 'base'.",
        },
        token: {
          type: "string",
          description: "Optional token contract address or ticker symbol (e.g. 'AERO' or '0x9401...'). Omit to scan chain-wide trending pools for cross-pool spreads.",
        },
        min_liquidity_usd: {
          type: "number",
          minimum: 1000,
          default: 10000,
          description: "Minimum USD pool liquidity filter to exclude illiquid dust pools. Must be >= 1000; defaults to 10000.",
        },
      },
    },
  },
  "/v1/crypto/token-intel": {
    title: "Multi-Chain Token Price & Liquidity Intel",
    description:
      "Fetches raw real-time DEX market data (USD price, top-pair liquidity, 24h volume, buy/sell counts, FDV, pair age, and basic heuristic flags) for any token by ticker or contract address. Use for fast deterministic market stats; use security_pre_trade_audit for smart-contract honeypot/tax audits or ai_token_verdict for an AI-written trading verdict.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description: "Token ticker symbol, name, or contract address to look up (e.g. 'SOL', 'AERO', or '0x...').",
        },
        chain: {
          type: "string",
          description: "Optional blockchain filter (e.g. 'base', 'solana', 'ethereum', 'bsc') to disambiguate duplicate ticker symbols.",
        },
      },
    },
  },
  "/v1/crypto/funding-arb": {
    title: "Perpetual Funding Rates & Carry APY Scanner",
    description:
      "Retrieves live Hyperliquid perpetual futures funding rates, annualized carry APY percentages, mark-vs-oracle basis in bps, open interest, and crowded long/short signals across 150+ assets. Use for perp funding carry trades; use defi_base_dex_arb for spot DEX spreads or crypto_market_pulse for overall crypto macro sentiment.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        coin: {
          type: "string",
          description: "Optional perpetual ticker symbol such as 'BTC', 'ETH', or 'SOL'. Omit to return the top positive and negative carry markets ranked by annualized APR.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 30,
          default: 12,
          description: "Maximum number of ranked assets to return when 'coin' is omitted (1-30, default 12).",
        },
      },
    },
  },
  "/v1/crypto/market-pulse": {
    title: "Crypto Macro Sentiment & DeFi TVL Pulse",
    description:
      "Combines today's and 7-day Fear & Greed Index, live BTC/ETH/SOL/HYPE perpetual snapshots, and top-12 blockchain DeFiLlama TVL rankings in one call. Use for a quick market-wide macro briefing; use crypto_funding_arb for single-asset perp funding or crypto_token_intel for specific altcoins.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  "/v1/crypto/wallet-profile": {
    title: "5-Chain EVM Wallet Balance & Activity Profile",
    description:
      "Queries an EVM address in parallel across Base, Ethereum, Arbitrum, Optimism, and Polygon to report native gas balances, USDC balances, outbound transaction counts, contract-code detection, and an activity tier. Use to profile an EVM wallet holder; use security_pre_trade_audit to audit a token contract.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["address"],
      properties: {
        address: {
          type: "string",
          pattern: "^0x[a-fA-F0-9]{40}$",
          description: "42-character hexadecimal EVM wallet address starting with '0x' (e.g. '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045').",
        },
      },
    },
  },
  "/v1/search/web-live": {
    title: "Fast Live Web & News Search (Tavily)",
    description:
      "Runs a fast Tavily live web or breaking-news search returning ranked URLs, snippets, and concise answers. Use for current events and quick factual lookups; use search_deep_research for multi-source deep reports, search_exa_neural for conceptual semantic retrieval, or web_extract when you already know the exact URL.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description: "Natural-language search query or keywords to search the live web.",
        },
        topic: {
          type: "string",
          enum: ["general", "news"],
          default: "general",
          description: "Search vertical: 'general' for broad web results or 'news' for recent press and breaking coverage.",
        },
        max_results: {
          type: "integer",
          minimum: 1,
          maximum: 8,
          default: 5,
          description: "Number of search results to return (1-8, default 5).",
        },
        days: {
          type: "integer",
          minimum: 1,
          maximum: 30,
          description: "Optional recency window in days (1-30), primarily applied when topic is 'news'.",
        },
      },
    },
  },
  "/v1/search/deep-research": {
    title: "Deep Multi-Source Web Research (Tavily Advanced)",
    description:
      "Executes a Tavily Advanced deep-crawl search that gathers richer multi-source passages and an aggregated synthesis for complex research questions. Use when shallow snippets are insufficient; use search_web_live for cheaper quick lookups or ai_web_research_brief to analyze one specific URL.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description: "Detailed research question or investigative query requiring multi-source evidence.",
        },
        topic: {
          type: "string",
          enum: ["general", "news"],
          default: "general",
          description: "Search vertical: 'general' for comprehensive web sources or 'news' for investigative news coverage.",
        },
        max_results: {
          type: "integer",
          minimum: 1,
          maximum: 10,
          default: 8,
          description: "Maximum number of deep-crawled sources to return (1-10, default 8).",
        },
      },
    },
  },
  "/v1/search/exa-neural": {
    title: "Exa Neural Semantic Search & Full-Text Extractor",
    description:
      "Performs Exa neural embedding search to find conceptually matching pages, papers, companies, or posts and extracts clean text excerpts. Use for semantic discovery filtered by category or publication date; use search_exa_similar when searching from a seed URL or search_web_live for breaking keyword news.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description: "Descriptive conceptual query describing the ideal document or page you want to find.",
        },
        num_results: {
          type: "integer",
          minimum: 1,
          maximum: 8,
          default: 5,
          description: "Number of semantically matched results to retrieve (1-8, default 5).",
        },
        max_chars: {
          type: "integer",
          minimum: 200,
          maximum: 1500,
          default: 800,
          description: "Maximum extracted text characters per result (200-1500, default 800).",
        },
        category: {
          type: "string",
          description: "Optional Exa content category filter (e.g. 'company', 'research paper', 'news', 'github', 'tweet', 'personal site').",
        },
        start_published_date: {
          type: "string",
          description: "Optional ISO-8601 earliest publication date filter (e.g. '2026-01-01').",
        },
      },
    },
  },
  "/v1/search/exa-similar": {
    title: "Exa Similar-Site & Competitor Discovery",
    description:
      "Finds semantically similar websites, competitors, or related articles starting from a single reference URL using Exa's neural index, returning URLs and extracted text. Use for competitive landscape mapping from a seed URL; use search_exa_neural when searching by text query instead of a URL.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["url"],
      properties: {
        url: {
          type: "string",
          format: "uri",
          description: "Public HTTP/HTTPS reference URL whose competitors or similar pages you want to discover (e.g. 'https://stripe.com').",
        },
        num_results: {
          type: "integer",
          minimum: 1,
          maximum: 8,
          default: 5,
          description: "Number of similar pages to return (1-8, default 5).",
        },
        max_chars: {
          type: "integer",
          minimum: 200,
          maximum: 1200,
          default: 700,
          description: "Maximum extracted text characters per matched page (200-1200, default 700).",
        },
        exclude_source_domain: {
          type: "boolean",
          default: true,
          description: "When true (default), excludes pages on the same domain as the input URL so only external competitors/peers are returned.",
        },
      },
    },
  },
  "/v1/web/extract": {
    title: "Web Page to Markdown & Metadata Extractor",
    description:
      "Fetches a public URL and deterministically converts HTML into clean LLM-ready Markdown alongside OpenGraph/JSON-LD metadata, heading outline, and deduplicated links without LLM summarization. Use when you need raw page text cheaply; use ai_web_research_brief for an AI-synthesized summary or search_web_live when you do not yet have a URL.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["url"],
      properties: {
        url: {
          type: "string",
          format: "uri",
          description: "Public HTTP or HTTPS web page URL to fetch and extract.",
        },
        max_chars: {
          type: "integer",
          minimum: 500,
          maximum: 40000,
          default: 12000,
          description: "Maximum character length of the returned Markdown output (500-40000, default 12000).",
        },
        include_links: {
          type: "boolean",
          default: true,
          description: "Whether to include the deduplicated list of hyperlinks found on the page (default true).",
        },
      },
    },
  },
  "/v1/web/dns-audit": {
    title: "Domain DNS, Security Headers & Agent-Readiness Audit",
    description:
      "Inspects a domain's live Cloudflare DoH DNS records (A, AAAA, MX, NS, SPF, DMARC), HTTPS security header score, and AI agent readiness files (llms.txt, /.well-known/x402, /.well-known/mcp.json). Use for fast technical DNS and agent-readiness checks; use web_merchant_risk for full KYB merchant underwriting with ICANN RDAP domain age.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["domain"],
      properties: {
        domain: {
          type: "string",
          description: "Public domain name or URL to audit (e.g. 'cloudflare.com' or 'https://example.com').",
        },
      },
    },
  },
  "/v1/web/merchant-risk": {
    title: "KYB Merchant & Domain Legitimacy Risk Report",
    description:
      "Generates an automated KYB merchant legitimacy score (0-100) and risk tier by combining official ICANN RDAP domain registration age, registrar details, SPF/DMARC email auth, HTTPS headers, and privacy/terms policy checks. Use for merchant onboarding or counterparty vetting; use web_dns_audit if you only need raw DNS records and agent-readiness files.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["domain"],
      properties: {
        domain: {
          type: "string",
          description: "Public merchant domain name or URL to underwrite (e.g. 'stripe.com').",
        },
      },
    },
  },
  "/v1/ai/web-research-brief": {
    title: "AI Web Page Research & Structured Brief (Llama-3.3-70B)",
    description:
      "Fetches a live web page and uses Llama-3.3-70B to produce a strictly grounded JSON executive summary, key facts, named entities, sentiment, and actionable takeaways. Use to distill one known URL into structured JSON; use web_extract for verbatim Markdown without AI synthesis or search_deep_research when researching across multiple unknown sources.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["url"],
      properties: {
        url: {
          type: "string",
          format: "uri",
          description: "Public HTTP or HTTPS web page URL to fetch and analyze.",
        },
        focus: {
          type: "string",
          description: "Optional research focus or question guiding what facts and takeaways the brief should emphasize.",
        },
      },
    },
  },
  "/v1/ai/token-verdict": {
    title: "AI DeFi Token Risk & Trading Verdict (Llama-3.3-70B)",
    description:
      "Combines live multi-chain DEX liquidity, volume, order-flow ratio, FDV, and pair age with Llama-3.3-70B quantitative analysis to output a structured verdict, confidence score (0-100), bull signals, risk warnings, and liquidity grade. Use for synthesized trading memos; use crypto_token_intel for raw metrics cheaply or security_pre_trade_audit for contract honeypot/tax checks.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description: "Token ticker symbol, name, or contract address to evaluate (e.g. 'SOL' or '0x...').",
        },
        chain: {
          type: "string",
          description: "Optional blockchain filter (e.g. 'base', 'solana', 'ethereum') when multiple chains share the same ticker.",
        },
      },
    },
  },
  "/v1/ai/code-security-review": {
    title: "AI Code & Smart-Contract Security Audit (Qwen2.5-Coder-32B)",
    description:
      "Analyzes source code or smart-contract snippets (Solidity, TypeScript, JavaScript, Python, Go, Rust) with Qwen2.5-Coder-32B to return a 0-100 security score, CWE-tagged vulnerabilities, logic bugs, and exact code fixes. Use on raw source code; use security_pre_trade_audit to check a deployed on-chain token contract by address.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["code"],
      properties: {
        code: {
          type: "string",
          description: "Source code or smart-contract snippet to audit for security vulnerabilities and logic bugs.",
        },
        language: {
          type: "string",
          description: "Optional programming language hint (e.g. 'solidity', 'typescript', 'python', 'rust', 'go'); auto-inferred if omitted.",
        },
      },
    },
  },
  "/v1/ai/reasoning-120b": {
    title: "OpenAI gpt-oss-120B Deep Multi-Step Reasoning Engine",
    description:
      "Runs OpenAI gpt-oss-120B chain-of-thought reasoning on Cloudflare Edge with configurable reasoning effort (low/medium/high) and optional strict JSON output mode. Use for hard math, planning, or strict-JSON single-prompt reasoning; use ai_nemotron_550b for multi-turn chat arrays or 550B synthesis, or ai_code_security_review for code audits.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: {
          type: "string",
          description: "Primary problem statement, calculation, or reasoning task for the 120B model.",
        },
        instructions: {
          type: "string",
          description: "Optional system-level instructions, constraints, or output schema specification.",
        },
        effort: {
          type: "string",
          enum: ["low", "medium", "high"],
          default: "medium",
          description: "Chain-of-thought reasoning depth: 'low' (fastest), 'medium' (balanced, default), or 'high' (deepest verification).",
        },
        json_mode: {
          type: "boolean",
          default: false,
          description: "When true, enforces valid JSON-only output in the final answer (default false).",
        },
      },
    },
  },
  "/v1/ai/nemotron-550b": {
    title: "NVIDIA Nemotron-3 Ultra 550B Reasoning LLM",
    description:
      "Calls NVIDIA Nemotron-3 Ultra 550B for complex multi-turn synthesis, architecture analysis, or open-ended reasoning with configurable temperature and token limits. Provide either 'prompt' or 'messages'. Use for 550B scale or multi-turn conversations; use ai_reasoning_120b when you need effort levels or strict JSON mode, or ai_vision_analyze for images.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description: "Single-turn user prompt. Required unless a multi-turn 'messages' array is provided.",
        },
        system: {
          type: "string",
          description: "Optional system prompt setting role, tone, or constraints when using 'prompt'.",
        },
        messages: {
          type: "array",
          description: "Optional OpenAI-style chat history array of {role, content} objects for multi-turn conversations (alternative to 'prompt').",
          items: {
            type: "object",
            properties: {
              role: { type: "string", enum: ["system", "user", "assistant"], description: "Message author role." },
              content: { type: "string", description: "Text content of the message." },
            },
          },
        },
        max_tokens: {
          type: "integer",
          minimum: 32,
          maximum: 2048,
          default: 1200,
          description: "Maximum completion tokens to generate (32-2048, default 1200).",
        },
        temperature: {
          type: "number",
          minimum: 0,
          maximum: 2,
          default: 0.3,
          description: "Sampling temperature controlling creativity vs determinism (0.0-2.0, default 0.3).",
        },
      },
    },
  },
  "/v1/ai/vision-analyze": {
    title: "Multimodal Vision OCR, Chart & Screenshot Analyzer",
    description:
      "Inspects an image via multimodal vision AI to perform OCR, chart/table extraction, UI inspection, or visual Q&A from either a public image_url or base64 image_base64. Use for understanding existing images; use gpu_flux_image to generate new images from text or gpu_audio_transcribe for audio files.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        image_url: {
          type: "string",
          format: "uri",
          description: "Public HTTP/HTTPS URL of the image to analyze. Provide either 'image_url' or 'image_base64'.",
        },
        image_base64: {
          type: "string",
          description: "Raw base64-encoded image bytes or data URI. Provide either 'image_base64' or 'image_url'.",
        },
        mime_type: {
          type: "string",
          default: "image/png",
          description: "MIME type of 'image_base64' when not supplied as a data URI (e.g. 'image/png', 'image/jpeg', 'image/webp').",
        },
        prompt: {
          type: "string",
          description: "Specific OCR, extraction, or visual analysis instruction (defaults to a comprehensive structured description).",
        },
        max_tokens: {
          type: "integer",
          minimum: 32,
          maximum: 1200,
          default: 700,
          description: "Maximum response tokens (32-1200, default 700).",
        },
      },
    },
  },
  "/v1/gpu/flux-image": {
    title: "FLUX.1 Schnell GPU Text-to-Image Generator",
    description:
      "Generates high-speed raster images from a text prompt using Black Forest Labs FLUX.1 Schnell on Cloudflare Edge GPUs, returning JPEG base64 and a ready-to-embed data_url. Use to create new graphics, thumbnails, or avatars; use ai_vision_analyze to inspect or OCR an existing image.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: {
          type: "string",
          description: "Detailed visual text prompt describing subject, composition, lighting, and style to render.",
        },
        steps: {
          type: "integer",
          minimum: 1,
          maximum: 8,
          default: 4,
          description: "Diffusion inference steps (1-8, default 4; higher values improve detail at slightly higher latency).",
        },
      },
    },
  },
  "/v1/gpu/audio-transcribe": {
    title: "Whisper Large v3 Turbo GPU Speech-to-Text ASR",
    description:
      "Transcribes speech or translates spoken audio to English using OpenAI Whisper Large v3 Turbo with VAD filtering, returning full text, detected language, and timestamped segments. Provide either audio_url (<=12MB) or audio_base64. Use for audio/podcast files; use ai_vision_analyze for images.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        audio_url: {
          type: "string",
          format: "uri",
          description: "Public HTTP/HTTPS URL of an audio file (MP3/WAV/M4A/OGG, max 12MB). Provide either 'audio_url' or 'audio_base64'.",
        },
        audio_base64: {
          type: "string",
          description: "Base64-encoded audio file bytes. Provide either 'audio_base64' or 'audio_url'.",
        },
        task: {
          type: "string",
          enum: ["transcribe", "translate"],
          default: "transcribe",
          description: "'transcribe' keeps the original spoken language (default); 'translate' translates speech into English text.",
        },
        language: {
          type: "string",
          description: "Optional ISO-639-1 language hint (e.g. 'en', 'zh', 'es'); auto-detected when omitted.",
        },
      },
    },
  },
  "/v1/dev/deterministic-tools": {
    title: "Deterministic Cron, JSON Diff, JWT & SemVer Utility",
    description:
      "Executes zero-hallucination deterministic developer calculations across four explicit modes: 'cron' (next UTC run timestamps), 'json_diff' (RFC-6902 patch ops), 'jwt' (decode header/payload & expiry without signature verification), and 'semver' (exact version sort/max). Use for exact algorithmic checks; use ai_code_security_review for code auditing or ai_reasoning_120b for open-ended reasoning.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      required: ["mode"],
      properties: {
        mode: {
          type: "string",
          enum: ["cron", "json_diff", "jwt", "semver"],
          description: "Operation mode: 'cron' (requires expression), 'json_diff' (requires before & after), 'jwt' (requires token), or 'semver' (requires versions).",
        },
        expression: {
          type: "string",
          description: "5-field UTC cron expression (e.g. '0 */2 * * *'). Used only when mode is 'cron'.",
        },
        count: {
          type: "integer",
          minimum: 1,
          maximum: 25,
          default: 5,
          description: "Number of upcoming UTC schedule timestamps to compute (1-25, default 5). Used only when mode is 'cron'.",
        },
        before: {
          description: "Original JSON value/object to compare from. Used only when mode is 'json_diff'.",
        },
        after: {
          description: "Target JSON value/object to compare against. Used only when mode is 'json_diff'.",
        },
        token: {
          type: "string",
          description: "Compact JWS/JWT string ('header.payload.signature') to decode and check exp/nbf timestamps. Used only when mode is 'jwt'.",
        },
        versions: {
          type: "array",
          items: { type: "string" },
          description: "Array of SemVer version strings (e.g. ['1.10.0', '1.2.3-beta.1', '2.0.0']) to sort and inspect. Used only when mode is 'semver'.",
        },
      },
    },
  },
};

function buildMcpX402Challenge(origin, env, route) {
  const payTo = (env.PAY_TO_EVM || "").trim();
  const payToSol = (env.PAY_TO_SOLANA || "").trim();
  const resourceUrl = `${origin}${route.path}`;
  const accepts = [];
  if (/^0x[a-fA-F0-9]{40}$/.test(payTo)) {
    accepts.push({
      scheme: "exact",
      network: BASE_CAIP2,
      amount: String(route.priceAtomic),
      maxAmountRequired: String(route.priceAtomic),
      asset: BASE_USDC_ASSET,
      payTo,
      maxTimeoutSeconds: 60,
      resource: resourceUrl,
      description: route.description,
      mimeType: "application/json",
      extra: {
        name: "USD Coin",
        version: "2",
        serviceName: route.name,
        category: route.category,
      },
    });
  }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(payToSol)) {
    accepts.push({
      scheme: "exact",
      network: SOLANA_CAIP2,
      amount: String(route.priceAtomic),
      maxAmountRequired: String(route.priceAtomic),
      asset: SOLANA_USDC_ASSET,
      payTo: payToSol,
      maxTimeoutSeconds: 60,
      resource: resourceUrl,
      description: route.description,
      mimeType: "application/json",
      extra: {
        feePayer: DEFAULT_PAYAI_SOLANA_FEE_PAYER,
        serviceName: route.name,
        category: route.category,
      },
    });
  }
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: resourceUrl,
      description: route.description,
      mimeType: "application/json",
    },
    accepts,
    free_sample_url: `${origin}${route.samplePath}`,
  };
}

export async function handleMcpRequest({ request, origin, env, activeRoutes }) {
  // Ordered cleanly by domain for coherent discovery: v6 loops -> solana -> security -> defi -> crypto -> search -> web -> ai -> gpu -> dev
  const orderedPaths = [
    "/v1/llm/claude-sonnet",
    "/v1/llm/claude-opus",
    "/v1/llm/gpt-flagship",
    "/v1/llm/gemini-pro",
    "/v1/llm/claude-haiku",
    "/v1/llm/gpt-fast",
    "/v1/llm/gemini-flash",
    "/v1/chat/completions",
    "/v1/crypto/fast-price",
    "/v1/weather/polymarket-consensus",
    "/v1/markets/prediction-edge",
    "/v1/solana/jupiter-quote",
    "/v1/solana/token-guard",
    "/v1/solana/wallet-portfolio",
    "/v1/security/pre-trade-audit",
    "/v1/defi/base-dex-arb",
    "/v1/crypto/token-intel",
    "/v1/crypto/funding-arb",
    "/v1/crypto/market-pulse",
    "/v1/crypto/wallet-profile",
    "/v1/search/web-live",
    "/v1/search/deep-research",
    "/v1/search/exa-neural",
    "/v1/search/exa-similar",
    "/v1/web/extract",
    "/v1/web/dns-audit",
    "/v1/web/merchant-risk",
    "/v1/ai/web-research-brief",
    "/v1/ai/token-verdict",
    "/v1/ai/code-security-review",
    "/v1/ai/reasoning-120b",
    "/v1/ai/nemotron-550b",
    "/v1/ai/vision-analyze",
    "/v1/gpu/flux-image",
    "/v1/gpu/audio-transcribe",
    "/v1/dev/deterministic-tools",
  ];
  const allRoutes = Object.values(activeRoutes);
  const routes = [
    ...orderedPaths.map(p => activeRoutes[p]).filter(Boolean),
    ...allRoutes.filter(r => !orderedPaths.includes(r.path)),
  ];

  const serviceName = env.SERVICE_NAME || "Sage Agent Heavy-Compute & Utility Suite";
  const serviceVersion = env.SERVICE_VERSION || "5.0.0";

  if (request.method === "GET") {
    return new Response(JSON.stringify({
      name: serviceName,
      version: serviceVersion,
      protocol: "mcp-streamable-http",
      mcp_protocol_version: MCP_PROTOCOL_VERSION,
      endpoint: `${origin}/mcp`,
      payment_protocol: "x402 (Base Mainnet USDC, eip155:8453)",
      pay_to: (env.PAY_TO_EVM || "").trim() || null,
      tools_count: routes.length + 1,
      discovery: {
        well_known_mcp: `${origin}/.well-known/mcp.json`,
        well_known_x402: `${origin}/.well-known/x402`,
        openapi: `${origin}/openapi.json`,
        llms_txt: `${origin}/llms.txt`,
      },
      usage: "Send JSON-RPC 2.0 POST requests (initialize, tools/list, tools/call) to /mcp. Include PAYMENT-SIGNATURE or X-PAYMENT header (or params._meta['x402/payment']) for paid Base USDC execution.",
    }, null, 2), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed; use POST for MCP JSON-RPC 2.0" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return rpcErr(null, -32700, "Parse error: invalid JSON body");
  }

  const { id, method, params } = body || {};
  if (!method || typeof method !== "string") {
    return rpcErr(id, -32600, "Invalid Request: missing 'method'");
  }

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return new Response(null, { status: 202, headers: { "Access-Control-Allow-Origin": "*" } });
  }

  if (method === "ping") return rpcOk(id, {});

  if (method === "initialize") {
    return rpcOk(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "sage-x402-tools", title: serviceName, version: serviceVersion },
      instructions:
        `Connected to ${serviceName} (${routes.length} stateless pay-per-call x402 tools across security, defi, crypto, search, web, ai, gpu, and dev domains plus 1 free discovery tool). Call 'catalog_list_tools' for free to browse prices and free sample URLs. Calling any paid tool without an x402 payment proof safely returns an unpaid x402 v2 quote challenge and never charges; invalid inputs return 400 uncharged.`,
    });
  }

  if (method === "tools/list") {
    const tools = [
      {
        name: "catalog_list_tools",
        description:
          "Lists all available Sage x402 tools with exact Base USDC prices, categories, direct HTTP endpoints, example inputs, and free preview URLs. Use first to discover pricing or filter tools by category before calling a paid tool. Free, read-only, stateless, and requires no x402 payment or API key.",
        inputSchema: {
          type: "object",
          properties: {
            category: {
              type: "string",
              enum: ["verification", "finance", "data", "intelligence", "tools"],
              description: "Optional category filter ('verification', 'finance', 'data', 'intelligence', or 'tools'). Omit to list all 22 paid tools.",
            },
          },
        },
        annotations: {
          title: "List Tool Catalog & x402 Pricing",
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      ...routes.map(r => {
        const spec = TOOL_SPECS[r.path];
        const baseDesc = spec ? spec.description : r.description;
        const behaviorNote =
          `Read-only, stateless; costs $${r.priceUsd} Base USDC via x402 (unpaid calls return a v2 quote challenge without charging; invalid inputs return 400 uncharged).`;
        return {
          name: routeToToolName(r.path),
          description: `${baseDesc} ${behaviorNote}`,
          inputSchema: spec ? spec.inputSchema : (r.inputSchema || { type: "object", properties: {} }),
          annotations: spec
            ? { title: spec.title, ...spec.annotations }
            : { title: r.name, readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
          _meta: {
            "x402/price": {
              price_usdc: r.priceUsd,
              amount: String(r.priceAtomic),
              network: BASE_CAIP2,
              asset: BASE_USDC_ASSET,
              payTo: (env.PAY_TO_EVM || "").trim(),
            },
            x402: {
              price_usdc: r.priceUsd,
              amount_atomic: String(r.priceAtomic),
              network: BASE_CAIP2,
              asset: BASE_USDC_ASSET,
              pay_to: (env.PAY_TO_EVM || "").trim(),
              endpoint: `${origin}${r.path}`,
              sample_url: `${origin}${r.samplePath}`,
            },
          },
        };
      }),
    ];
    return rpcOk(id, { tools });
  }

  if (method === "tools/call") {
    const toolName = String(params?.name || "").trim();
    const args = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};

    if (toolName === "catalog_list_tools" || toolName === "catalog_and_pricing") {
      const catFilter = args.category ? String(args.category).toLowerCase() : null;
      const items = routes
        .filter(r => !catFilter || String(r.category || "").toLowerCase() === catFilter)
        .map(r => ({
          tool_name: routeToToolName(r.path),
          name: r.name,
          category: r.category,
          price_usdc: r.priceUsd,
          endpoint: `${origin}${r.path}`,
          sample_url: `${origin}${r.samplePath}`,
          example_input: r.bazaarInput,
        }));
      return rpcOk(id, {
        content: [{
          type: "text",
          text: JSON.stringify({
            service: serviceName,
            version: serviceVersion,
            payment_network: BASE_CAIP2,
            payment_asset: BASE_USDC_ASSET,
            pay_to: (env.PAY_TO_EVM || "").trim(),
            facilitator: env.FACILITATOR_URL || "https://facilitator.payai.network",
            total_tools: items.length,
            tools: items,
          }, null, 2),
        }],
      });
    }

    const route = routes.find(r => routeToToolName(r.path) === toolName || r.path === toolName);
    if (!route) {
      return rpcErr(id, -32602, `Unknown tool '${toolName}'. Call tools/list or catalog_list_tools.`);
    }

    const metaPay = params?._meta?.["x402/payment"] || params?._meta?.x402_payment || args._x402_payment;
    const hasPayment = Boolean(
      request.headers.get("payment-signature") ||
      request.headers.get("x-payment") ||
      request.headers.get("x-agentictrade-key") ||
      request.headers.get("x-provider-key") ||
      metaPay
    );

    if (!hasPayment) {
      const challenge = buildMcpX402Challenge(origin, env, route);
      return rpcOk(id, {
        isError: true,
        structuredContent: challenge,
        content: [{ type: "text", text: JSON.stringify(challenge) }],
      });
    }

    const fwdHeaders = new Headers(request.headers);
    if (metaPay && !fwdHeaders.get("payment-signature")) {
      const encoded = typeof metaPay === "string" ? metaPay : btoa(JSON.stringify(metaPay));
      fwdHeaders.set("payment-signature", encoded);
    }
    const cleanArgs = { ...args };
    delete cleanArgs._x402_payment;

    const synthReq = new Request(`${origin}${route.path}`, { method: "POST", headers: fwdHeaders });
    const paidRes = await verifyAndSettleX402({
      request: synthReq,
      env,
      route,
      resourceUrl: `${origin}${route.path}`,
      executeHandler: async () => await route.handler(cleanArgs, env),
    });

    const paidText = await paidRes.text();
    return rpcOk(id, {
      isError: !paidRes.ok,
      content: [{ type: "text", text: paidText }],
    });
  }

  return rpcErr(id, -32601, `Method not found: ${method}`);
}
