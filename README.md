# Sage Agent x402 & Remote MCP Suite (`v6.0.0`)

[![Glama MCP Verified](https://glama.ai/mcp/connectors/dev.workers.sage-ibis.sage-x402-tools/sage-x402-tools/badge.svg)](https://glama.ai/mcp/connectors/dev.workers.sage-ibis.sage-x402-tools/sage-x402-tools)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-Edge_Live-F38020?logo=cloudflareworkers&logoColor=white)](https://sage-x402-tools.sage-ibis.workers.dev/health)
[![Protocol: x402 Base USDC](https://img.shields.io/badge/x402-Base_USDC-0052FF)](https://sage-x402-tools.sage-ibis.workers.dev/.well-known/x402)
[![MCP Streamable HTTP](https://img.shields.io/badge/MCP-Streamable_HTTP-10B981)](https://sage-x402-tools.sage-ibis.workers.dev/mcp)

**29 pay-per-call x402 APIs + Native Streamable-HTTP Remote MCP Server** running globally on Cloudflare Edge.  
Zero API keys. Zero accounts. Zero monthly subscriptions. Instant **Base Mainnet USDC (`eip155:8453`)** micropayments (`$0.001`–`$0.050`) via [PayAI Facilitator](https://facilitator.payai.network).

- **Live Base URL**: `https://sage-x402-tools.sage-ibis.workers.dev`
- **Remote MCP Endpoint**: `https://sage-x402-tools.sage-ibis.workers.dev/mcp`
- **Glama Verified Listing**: [`glama.ai/mcp/connectors/.../sage-x402-tools`](https://glama.ai/mcp/connectors/dev.workers.sage-ibis.sage-x402-tools/sage-x402-tools)
- **Machine Discovery**: [`/.well-known/x402`](https://sage-x402-tools.sage-ibis.workers.dev/.well-known/x402) · [`/.well-known/mcp.json`](https://sage-x402-tools.sage-ibis.workers.dev/.well-known/mcp.json) · [`/openapi.json`](https://sage-x402-tools.sage-ibis.workers.dev/openapi.json) · [`/llms.txt`](https://sage-x402-tools.sage-ibis.workers.dev/llms.txt) · [`/health`](https://sage-x402-tools.sage-ibis.workers.dev/health)

---

## What's New in `v6.0.0` (High-Frequency Bot-Loop Endpoints)

| Endpoint | Price (USDC) | Edge Cache | Description |
| :--- | :---: | :---: | :--- |
| `POST /v1/chat/completions` | **`$0.001`** | Live Edge AI | Drop-in OpenAI-compatible inference (`sage-fast` Llama 3.1 8B, `sage-smart` Llama 3.3 70B, `qwen2.5-coder`) over x402 — zero API key required |
| `POST /v1/crypto/fast-price` | **`$0.001`** | 15s | Sub-50ms multi-venue median USD spot price & cross-exchange spread bps across Coinbase, Kraken, OKX & Hyperliquid (up to 10 tickers/call) |
| `POST /v1/weather/polymarket-consensus` | **`$0.002`** | 120s | Multi-model ECMWF + GFS + ICON + GEM + NOAA NWS consensus + normal-CDF Polymarket daily high-temp bracket probabilities (15 preset cities or `lat/lon`) |
| `POST /v1/markets/prediction-edge` | **`$0.005`** | 45s | Live Polymarket Gamma/CLOB + Kalshi open orderbook spreads, wide-spread MM opportunities & cross-venue keyword probability divergences |

Plus lower loop-friendly pricing across core DeFi & web endpoints (`pre-trade-audit` `$0.008`, `base-dex-arb` `$0.005`, `funding-arb` `$0.005`, `market-pulse` `$0.005`, `token-intel` `$0.002`, `web/extract` `$0.002`, `search/web-live` `$0.010`).

---

## Connect in 10 Seconds

### Claude Desktop / Cursor / Windsurf / Cline / OpenClaw (Streamable-HTTP MCP)

```json
{
  "mcpServers": {
    "sage-x402-tools": {
      "url": "https://sage-x402-tools.sage-ibis.workers.dev/mcp"
    }
  }
}
```

### Zero-Install CLI, Bot Starters & AI Agent Skill (`x402-rug-guard` v2.0)

Try the companion zero-dependency CLI & runnable Polymarket/DeFi bot starters ([`mazhic87/x402-rug-guard`](https://github.com/mazhic87/x402-rug-guard)):

```bash
npx -y github:mazhic87/x402-rug-guard catalog
npx -y github:mazhic87/x402-rug-guard price BTC ETH SOL --sample
npx -y github:mazhic87/x402-rug-guard weather nyc --threshold 60 --sample
npx -y github:mazhic87/x402-rug-guard predict bitcoin --sample
npx -y github:mazhic87/x402-rug-guard audit 0x940181a94a35a4569e4529a3cdfb74e38fd98631 --chain base --sample
npx skills add mazhic87/x402-rug-guard
```

---

## All 29 Live Paid Endpoints (Base Mainnet USDC)

Every endpoint exposes a free static preview at `GET <endpoint>/sample`.

### 1. High-Frequency Bot Loops & Prediction Markets (`v6.0.0`)
| MCP Tool Name | HTTP Endpoint | Price (USDC) | Description |
| :--- | :--- | :---: | :--- |
| `ai_chat_completions` | `POST /v1/chat/completions` | **0.001** | Drop-in OpenAI-compatible Cloudflare Edge AI inference over x402 |
| `crypto_fast_price` | `POST /v1/crypto/fast-price` | **0.001** | Sub-50ms multi-venue median USD spot oracle (Coinbase + Kraken + OKX + Hyperliquid) |
| `weather_polymarket_consensus` | `POST /v1/weather/polymarket-consensus` | **0.002** | 5-model ECMWF/GFS/ICON/GEM/NOAA consensus + Polymarket high-temp bracket probabilities |
| `markets_prediction_edge` | `POST /v1/markets/prediction-edge` | **0.005** | Polymarket + Kalshi live orderbook spreads, MM opportunities & cross-venue divergences |

### 2. Pre-Trade Security & DeFi Alpha
| MCP Tool Name | HTTP Endpoint | Price (USDC) | Description |
| :--- | :--- | :---: | :--- |
| `security_pre_trade_audit` | `POST /v1/security/pre-trade-audit` | **0.008** | 4-source honeypot, buy/sell tax & rug guard (GoPlus + Honeypot.is + RugCheck + DexScreener) |
| `defi_base_dex_arb` | `POST /v1/defi/base-dex-arb` | **0.005** | Cross-DEX price spread (bps) & trending pool arbitrage radar (Aerodrome, Uniswap v3, Raydium) |
| `crypto_token_intel` | `POST /v1/crypto/token-intel` | **0.002** | Fast real-time DEX price, liquidity, 24h volume, FDV & buy/sell order-flow intel |
| `crypto_funding_arb` | `POST /v1/crypto/funding-arb` | **0.005** | Hyperliquid 150+ perpetual funding rates, annualized carry APY & crowding signals |
| `crypto_market_pulse` | `POST /v1/crypto/market-pulse` | **0.005** | Fear & Greed Index (today + 7d avg), perp majors & DeFiLlama Top-12 chain TVL |
| `crypto_wallet_profile` | `POST /v1/crypto/wallet-profile` | **0.020** | Parallel 5-chain EVM wallet balances (native + USDC), nonce counts & contract detection |

### 3. Live Web Search & Semantic Discovery
| MCP Tool Name | HTTP Endpoint | Price (USDC) | Description |
| :--- | :--- | :---: | :--- |
| `search_web_live` | `POST /v1/search/web-live` | **0.010** | Fast Tavily real-time web & breaking news search with direct answer synthesis |
| `search_deep_research` | `POST /v1/search/deep-research` | **0.040** | Tavily Advanced multi-source deep crawl research (up to 10 deep excerpts) |
| `search_exa_neural` | `POST /v1/search/exa-neural` | **0.025** | Exa neural semantic search & full-text extraction (papers, companies, GitHub, news) |
| `search_exa_similar` | `POST /v1/search/exa-similar` | **0.025** | Exa competitor & lookalike website discovery from any seed URL |

### 4. Heavy GPU Compute, Vision & Frontier Reasoning
| MCP Tool Name | HTTP Endpoint | Price (USDC) | Description |
| :--- | :--- | :---: | :--- |
| `ai_nemotron_550b` | `POST /v1/ai/nemotron-550b` | **0.045** | NVIDIA Nemotron-3 Ultra 550B deep reasoning |
| `ai_reasoning_120b` | `POST /v1/ai/reasoning-120b` | **0.050** | OpenAI `gpt-oss-120b` chain-of-thought reasoning with effort control & JSON mode |
| `ai_vision_analyze` | `POST /v1/ai/vision-analyze` | **0.040** | Multimodal Vision OCR, chart/table extraction & UI screenshot analysis |
| `gpu_flux_image` | `POST /v1/gpu/flux-image` | **0.030** | Black Forest Labs `FLUX.1 Schnell` Edge GPU text-to-image |
| `gpu_audio_transcribe` | `POST /v1/gpu/audio-transcribe` | **0.030** | OpenAI `Whisper Large v3 Turbo` Edge GPU speech-to-text transcription |
| `ai_code_security_review` | `POST /v1/ai/code-security-review` | **0.040** | `Qwen2.5-Coder-32B` vulnerability & smart-contract audit with CWE tags |
| `ai_web_research_brief` | `POST /v1/ai/web-research-brief` | **0.030** | Live URL fetch + Llama-3.3-70B grounded JSON executive brief |
| `ai_token_verdict` | `POST /v1/ai/token-verdict` | **0.035** | Live multi-chain DEX orderflow + Llama-3.3-70B structured trading verdict |
| Frontier Models (`claude`, `gpt`, `gemini`) | `POST /v1/frontier/*` | **0.030–0.080** | Frontier Claude / GPT / Gemini text & vision endpoints |

### 5. KYB Underwriting, Web Extraction & Deterministic Dev Utilities
| MCP Tool Name | HTTP Endpoint | Price (USDC) | Description |
| :--- | :--- | :---: | :--- |
| `web_merchant_risk` | `POST /v1/web/merchant-risk` | **0.020** | Automated KYB underwriting score (ICANN RDAP domain age, SPF/DMARC, HTTPS & legal pages) |
| `web_extract` | `POST /v1/web/extract` | **0.002** | Deterministic HTML-to-Markdown + OpenGraph/JSON-LD metadata & link extractor |
| `web_dns_audit` | `POST /v1/web/dns-audit` | **0.003** | Live Cloudflare DoH DNS records, security header score & AI agent-readiness check |
| `dev_deterministic_tools` | `POST /v1/dev/deterministic-tools` | **0.002** | Zero-hallucination UTC Cron solver, RFC-6902 JSON diff, JWT decoder & SemVer sorter |

---

## Privacy & Security

- **Stateless Execution**: Runs on Cloudflare Workers with zero user accounts, zero API keys, and zero persistent storage of request payloads or responses.
- **Pay-After-Success Settlement**: Payment verification runs before execution and on-chain USDC settlement completes only when the handler returns a `2xx` response; invalid inputs return `400` uncharged.
- **Read-Only Surface**: Every exposed MCP tool is strictly read-only (`readOnlyHint: true`, `destructiveHint: false`).

## License

MIT — see [LICENSE](./LICENSE).
