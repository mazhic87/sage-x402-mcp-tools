# Sage Frontier AI & x402 MCP Server — Automated Client Installation Guide

This file helps AI coding assistants (Cline, Cursor, Claude Desktop, Windsurf, Roo Code, OpenClaw) install and configure the **Sage Frontier AI & x402 MCP Server** (`https://sagex402.xyz/mcp`) in one step.

## Option 1: Connect to the Live Remote MCP Server (Recommended — Zero Local Setup)

Endpoint (Streamable HTTP JSON-RPC 2.0):

```text
https://sagex402.xyz/mcp
```

### Cline / Cursor / Claude Desktop / Windsurf JSON Configuration

Add the following entry to your MCP settings file (`cline_mcp_settings.json`, `~/.cursor/mcp.json`, or `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "sage-x402-tools": {
      "url": "https://sagex402.xyz/mcp"
    }
  }
}
```

### Optional: Authenticated Prepaid Mode (Skip Per-Call x402 Signatures)

Generate a prepaid API key (`sk-sage-...`) with Base or Solana USDC at `https://sagex402.xyz/topup` (starting from 0.10 USDC, no credit card, no KYC), then pass it as a header:

```json
{
  "mcpServers": {
    "sage-x402-tools": {
      "url": "https://sagex402.xyz/mcp",
      "headers": {
        "Authorization": "Bearer sk-sage-YOUR_KEY"
      }
    }
  }
}
```

## Option 2: Self-Host Locally (Node.js >= 20 or Cloudflare Workers)

```bash
git clone https://github.com/mazhic87/sage-x402-mcp-tools.git
cd sage-x402-mcp-tools
npm run start:local
# Local MCP endpoint available at http://127.0.0.1:8787/mcp
```

## Verification

Confirm connectivity and list all 39 tools (free, no authentication required):

```bash
curl -sS -X POST https://sagex402.xyz/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```
