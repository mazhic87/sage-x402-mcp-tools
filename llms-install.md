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

### Optional: Authenticated Prepaid Mode for Standard MCP Clients (Recommended for Cline / Cursor / Claude Desktop / Windsurf / Cherry Studio)

Standard MCP clients do not carry an x402 signing wallet. Generate a prepaid API key (`sk-sage-...`) with Base or Solana USDC at `https://sagex402.xyz/topup` (starting from 0.10 USDC, no credit card, no KYC), then connect using **either** a URL query parameter (works in every MCP client) **or** an HTTP header:

**Method A — Single URL (Easiest, works even in clients without custom header support):**

```json
{
  "mcpServers": {
    "sage-x402-tools": {
      "url": "https://sagex402.xyz/mcp?api_key=sk-sage-YOUR_KEY"
    }
  }
}
```

**Method B — Authorization Header:**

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

> Free discovery tools (`catalog_list_tools` and `get_free_sample`) work immediately with zero API key and zero payment. Autonomous x402 agents can also call all 38 paid tools directly with zero API key via Base or Solana USDC.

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
