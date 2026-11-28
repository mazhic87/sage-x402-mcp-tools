// Browser-facing Developer Landing Page, Interactive x402 Playground, and SEO helpers
// Served on GET / when Accept includes text/html (and ?format!=json); bots & JSON clients still get pure JSON.

const ICON_URL = "https://raw.githubusercontent.com/mazhic87/sage-x402-mcp-tools/main/icon.jpg";
const GLAMA_URL = "https://glama.ai/mcp/connectors/dev.workers.sage-ibis.sage-x402-tools/sage-x402-tools";
const SERVER_REPO = "https://github.com/mazhic87/sage-x402-mcp-tools";
const CLI_REPO = "https://github.com/mazhic87/x402-rug-guard";

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function classifyGroup(path) {
  if (path.startsWith("/v1/security/") || path.startsWith("/v1/defi/") || path.startsWith("/v1/crypto/")) return "defi";
  if (path.startsWith("/v1/search/")) return "search";
  if (path.startsWith("/v1/ai/") || path.startsWith("/v1/gpu/")) return "ai";
  return "dev";
}

export function buildRobotsTxt(origin) {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

export function buildSitemapXml(origin, activeRoutes) {
  const staticUrls = [
    { loc: `${origin}/`, priority: "1.0" },
    { loc: `${origin}/llms.txt`, priority: "0.9" },
    { loc: `${origin}/openapi.json`, priority: "0.8" },
    { loc: `${origin}/.well-known/x402`, priority: "0.8" },
    { loc: `${origin}/.well-known/mcp.json`, priority: "0.8" },
  ];
  const sampleUrls = Object.values(activeRoutes).map((r) => ({
    loc: `${origin}${r.samplePath}`,
    priority: "0.6",
  }));
  const items = [...staticUrls, ...sampleUrls]
    .map((u) => `  <url><loc>${escHtml(u.loc)}</loc><priority>${u.priority}</priority></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}

export function renderLandingHtml(origin, env, activeRoutes, networks) {
  const routesList = Object.values(activeRoutes).map((r) => ({
    path: r.path,
    samplePath: r.samplePath,
    name: r.name,
    description: r.description,
    priceUsd: r.priceUsd,
    category: r.category,
    group: classifyGroup(r.path),
    mcpTool: r.path.replace(/^\/v1\//, "").replace(/[^a-zA-Z0-9]+/g, "_"),
    example: r.bazaarInput || {},
  }));

  const count = routesList.length;
  const serviceName = env.SERVICE_NAME || "Sage Agent x402 & Remote MCP Suite";
  const version = env.SERVICE_VERSION || "5.0.0";
  const payTo = networks?.[0]?.payTo || "0x9552e7d327499a5cfcf3b250bab908da447a2666";
  const safeRoutesJson = JSON.stringify(routesList).replace(/</g, "\\u003c");

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: serviceName,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any (HTTP x402 / Remote MCP)",
    softwareVersion: version,
    url: origin,
    image: ICON_URL,
    description: `${count} pay-per-call x402 APIs and Streamable-HTTP Remote MCP tools on Cloudflare Edge: pre-trade honeypot & rug-pull guard, cross-DEX arbitrage radar, Tavily/Exa web search, Nemotron 550B, FLUX.1 & Whisper settled in Base USDC with zero API keys.`,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: "0.002",
      highPrice: "0.050",
      offerCount: count,
    },
  }).replace(/</g, "\\u003c");

  const mcpSnippet = JSON.stringify(
    { mcpServers: { "sage-x402-tools": { url: `${origin}/mcp` } } },
    null,
    2
  );

  const cliSnippet = `# 1. List all ${count} live Base USDC endpoints (free)
npx -y github:mazhic87/x402-rug-guard catalog

# 2. Preview pre-trade honeypot & rug guard (free HTTP 200)
npx -y github:mazhic87/x402-rug-guard audit 0x940181a94a35a4569e4529a3cdfb74e38fd98631 --chain base --sample

# 3. Install AI Agent SKILL.md (OpenClaw / Claude Code / Codex)
npx skills add mazhic87/x402-rug-guard`;

  const botSnippet = `import { wrapFetchWithPayment } from "x402-fetch";
import { privateKeyToAccount } from "viem/accounts";
import { createSageClient, assertSafeToTrade } from "x402-rug-guard";

const account = privateKeyToAccount(process.env.BOT_PRIVATE_KEY);
const sage = createSageClient({ fetch: wrapFetchWithPayment(fetch, account) });

const res = await sage.preTradeAudit({
  address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631",
  chain: "base",
});
// Halts honeypots, high-tax tokens & rugs before swap ($0.015 Base USDC)
const verdict = assertSafeToTrade(res.data, { maxBuyTaxPct: 5, maxSellTaxPct: 5 });`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(serviceName)} — ${count} Pay-Per-Call x402 APIs &amp; Remote MCP (Base USDC)</title>
  <meta name="description" content="Zero API keys. Zero accounts. ${count} pay-per-call x402 APIs &amp; Glama Grade-A Remote MCP tools on Cloudflare Edge: pre-trade honeypot/rug guard, Base &amp; Solana DEX arb, Tavily/Exa search, Nemotron 550B, FLUX.1 &amp; Whisper in Base USDC." />
  <link rel="canonical" href="${escHtml(origin)}/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escHtml(serviceName)} — ${count} Zero-Key x402 &amp; MCP Tools" />
  <meta property="og:description" content="Pre-trade honeypot &amp; rug-pull guard ($0.015), cross-DEX arbitrage ($0.010), live web search &amp; frontier GPU compute settled in Base Mainnet USDC." />
  <meta property="og:url" content="${escHtml(origin)}/" />
  <meta property="og:image" content="${ICON_URL}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(serviceName)}" />
  <meta name="twitter:description" content="${count} zero-API-key x402 Base USDC APIs + Glama Grade-A Remote MCP Server." />
  <meta name="twitter:image" content="${ICON_URL}" />
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    :root {
      --bg: #060a12;
      --panel: #0d1422;
      --panel-2: #111b2e;
      --border: rgba(148, 163, 184, 0.16);
      --border-hi: rgba(56, 189, 248, 0.42);
      --text: #eef2ff;
      --muted: #94a3b8;
      --blue: #2563eb;
      --cyan: #38bdf8;
      --green: #10b981;
      --amber: #f59e0b;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: var(--sans);
      color: var(--text);
      background:
        radial-gradient(900px 460px at 15% -5%, rgba(37, 99, 235, 0.24), transparent 60%),
        radial-gradient(760px 420px at 88% 4%, rgba(16, 185, 129, 0.16), transparent 55%),
        var(--bg);
      line-height: 1.55;
    }
    a { color: var(--cyan); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .wrap { max-width: 1140px; margin: 0 auto; padding: 0 20px; }
    nav {
      position: sticky; top: 0; z-index: 40;
      backdrop-filter: blur(14px);
      background: rgba(6, 10, 18, 0.82);
      border-bottom: 1px solid var(--border);
    }
    .nav-inner {
      display: flex; align-items: center; justify-content: space-between;
      gap: 16px; padding: 12px 0;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; color: var(--text); }
    .brand img { width: 32px; height: 32px; border-radius: 8px; object-fit: cover; border: 1px solid var(--border); }
    .live-pill {
      display: inline-flex; align-items: center; gap: 7px;
      font-size: 12px; font-weight: 600; color: #a7f3d0;
      background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);
      padding: 4px 10px; border-radius: 999px;
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); box-shadow: 0 0 10px var(--green); }
    .nav-links { display: flex; align-items: center; gap: 18px; font-size: 14px; color: var(--muted); }
    .nav-links a { color: var(--muted); font-weight: 500; }
    .nav-links a:hover { color: var(--text); text-decoration: none; }
    .hero { padding: 54px 0 36px; display: grid; grid-template-columns: 1.12fr 0.88fr; gap: 28px; align-items: start; }
    @media (max-width: 920px) { .hero { grid-template-columns: 1fr; } .nav-links { display: none; } }
    .badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .badge {
      font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px;
      background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.28); color: #bae6fd;
    }
    .badge.green { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.36); color: #a7f3d0; }
    h1 { font-size: clamp(30px, 4.4vw, 48px); line-height: 1.12; margin: 0 0 16px; letter-spacing: -0.025em; }
    .grad { background: linear-gradient(95deg, #ffffff 10%, #7dd3fc 58%, #34d399 100%); -webkit-background-clip: text; color: transparent; }
    .lead { font-size: 16.5px; color: var(--muted); margin: 0 0 24px; max-width: 58ch; }
    .cta-row { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 24px; }
    .btn {
      display: inline-flex; align-items: center; gap: 8px;
      font-weight: 600; font-size: 14px; padding: 10px 16px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--panel); color: var(--text); cursor: pointer;
      transition: border-color .15s, transform .12s, background .15s;
    }
    .btn:hover { border-color: var(--border-hi); text-decoration: none; transform: translateY(-1px); }
    .btn.primary { background: linear-gradient(135deg, #2563eb, #0284c7); border-color: rgba(125, 211, 252, 0.4); color: #fff; }
    .btn.emerald { background: rgba(16, 185, 129, 0.16); border-color: rgba(16, 185, 129, 0.45); color: #a7f3d0; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .stat { background: rgba(13, 20, 34, 0.85); border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; }
    .stat b { display: block; font-size: 20px; color: #fff; }
    .stat span { font-size: 12px; color: var(--muted); }
    .card {
      background: rgba(13, 20, 34, 0.92);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow: hidden;
    }
    .tabs { display: flex; border-bottom: 1px solid var(--border); background: rgba(17, 27, 46, 0.7); }
    .tab {
      flex: 1; padding: 11px 12px; font-size: 13px; font-weight: 600; color: var(--muted);
      background: transparent; border: none; cursor: pointer; border-bottom: 2px solid transparent;
    }
    .tab.active { color: #fff; border-bottom-color: var(--cyan); background: rgba(56, 189, 248, 0.08); }
    .code-wrap { position: relative; padding: 16px; }
    pre {
      margin: 0; font-family: var(--mono); font-size: 12.5px; line-height: 1.55;
      color: #dbeafe; overflow-x: auto; white-space: pre;
    }
    .copy-btn {
      position: absolute; top: 12px; right: 12px; font-size: 12px; font-weight: 600;
      padding: 5px 10px; border-radius: 8px; border: 1px solid var(--border);
      background: #162238; color: #e2e8f0; cursor: pointer;
    }
    .copy-btn:hover { border-color: var(--cyan); }
    section { padding: 34px 0; }
    h2 { font-size: 24px; margin: 0 0 8px; letter-spacing: -0.02em; }
    .sub { color: var(--muted); margin: 0 0 20px; font-size: 14.5px; }
    .pg-grid { display: grid; grid-template-columns: 0.95fr 1.05fr; gap: 18px; }
    @media (max-width: 860px) { .pg-grid { grid-template-columns: 1fr; } }
    .pg-box { padding: 18px; }
    label { display: block; font-size: 12.5px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px; }
    select, textarea, input[type="search"] {
      width: 100%; background: #070d18; color: var(--text); border: 1px solid var(--border);
      border-radius: 10px; padding: 10px 12px; font-family: var(--mono); font-size: 13px;
    }
    textarea { min-height: 120px; resize: vertical; }
    .pg-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .out-head {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 16px; border-bottom: 1px solid var(--border); background: rgba(17, 27, 46, 0.7);
      font-size: 12.5px; font-family: var(--mono); color: var(--muted);
    }
    .status-ok { color: #34d399; font-weight: 700; }
    .status-402 { color: #fbbf24; font-weight: 700; }
    #pg-out { padding: 16px; max-height: 360px; overflow: auto; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .pills { display: flex; flex-wrap: wrap; gap: 8px; }
    .pill {
      padding: 7px 12px; border-radius: 999px; font-size: 13px; font-weight: 600;
      border: 1px solid var(--border); background: var(--panel); color: var(--muted); cursor: pointer;
    }
    .pill.active { background: rgba(56, 189, 248, 0.14); border-color: var(--cyan); color: #fff; }
    .tool-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px; }
    .tool-card {
      background: rgba(13, 20, 34, 0.9); border: 1px solid var(--border); border-radius: 13px;
      padding: 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
      transition: border-color .15s;
    }
    .tool-card:hover { border-color: var(--border-hi); }
    .tool-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .tool-title { font-weight: 700; font-size: 15px; color: #fff; margin: 0 0 4px; }
    .price-tag {
      font-family: var(--mono); font-size: 12.5px; font-weight: 700; white-space: nowrap;
      padding: 4px 8px; border-radius: 8px; background: rgba(37, 99, 235, 0.18); border: 1px solid rgba(56, 189, 248, 0.35); color: #bae6fd;
    }
    .endpoint-code { font-family: var(--mono); font-size: 12px; color: var(--cyan); }
    .tool-desc { font-size: 13.5px; color: var(--muted); margin: 0; }
    .tool-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
    .mini-btn {
      font-size: 12px; font-weight: 600; padding: 5px 10px; border-radius: 8px;
      border: 1px solid var(--border); background: #132038; color: #e2e8f0; cursor: pointer;
    }
    .mini-btn:hover { border-color: var(--cyan); }
    .trust-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    @media (max-width: 820px) { .trust-grid { grid-template-columns: 1fr; } }
    footer {
      margin-top: 26px; padding: 28px 0 44px; border-top: 1px solid var(--border);
      color: var(--muted); font-size: 13px;
    }
    .foot-links { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; font-family: var(--mono); font-size: 12px; }
  </style>
</head>
<body>
  <nav>
    <div class="wrap nav-inner">
      <a class="brand" href="#top">
        <img src="${ICON_URL}" alt="Sage x402 Logo" />
        <span>Sage x402 Suite <small style="color:var(--muted);font-weight:500;">v${escHtml(version)}</small></span>
      </a>
      <div class="nav-links">
        <a href="#playground">Live Playground</a>
        <a href="#catalog">${count} Paid Tools</a>
        <a href="#trust">Settlement</a>
        <a href="${GLAMA_URL}" target="_blank" rel="noopener">Glama A</a>
        <a href="${CLI_REPO}" target="_blank" rel="noopener">CLI &amp; Skill</a>
        <a href="${SERVER_REPO}" target="_blank" rel="noopener">GitHub</a>
      </div>
      <span class="live-pill"><span class="dot"></span>${count} Tools · Base USDC</span>
    </div>
  </nav>

  <main id="top" class="wrap">
    <section class="hero">
      <div>
        <div class="badges">
          <span class="badge green">Glama Verified · Grade A (4.2/5.0)</span>
          <span class="badge">Official MCP Registry</span>
          <span class="badge">x402 v2 + Bazaar Ready</span>
        </div>
        <h1><span class="grad">Pre-Trade Rug Guard, DEX Arb &amp; Frontier AI</span> — Zero API Keys.</h1>
        <p class="lead">
          <strong>${count} pay-per-call HTTP x402 APIs + Streamable-HTTP Remote MCP Server</strong> on Cloudflare Edge.
          Instant micropayments in <strong>Base Mainnet USDC (<code>eip155:8453</code>)</strong> from $0.002 to $0.050 per call.
          No signup, no subscriptions, and <strong>pay-after-success</strong> settlement.
        </p>
        <div class="cta-row">
          <a class="btn primary" href="#playground">Try Live Playground ↓</a>
          <a class="btn emerald" href="${CLI_REPO}" target="_blank" rel="noopener">npx CLI &amp; SKILL.md ↗</a>
          <a class="btn" href="${GLAMA_URL}" target="_blank" rel="noopener">Glama Verified ↗</a>
          <a class="btn" href="/?format=json">Raw JSON</a>
        </div>
        <div class="stats">
          <div class="stat"><b>${count}</b><span>Live x402 Endpoints</span></div>
          <div class="stat"><b>$0.002–$0.05</b><span>Pay-Per-Call Base USDC</span></div>
          <div class="stat"><b>&lt;800ms</b><span>4-Source Rug Guard</span></div>
        </div>
      </div>

      <div class="card">
        <div class="tabs" role="tablist">
          <button class="tab active" data-tab="mcp">Remote MCP</button>
          <button class="tab" data-tab="cli">npx CLI / Skill</button>
          <button class="tab" data-tab="bot">Trading Bot SDK</button>
        </div>
        <div class="code-wrap">
          <button class="copy-btn" id="copy-hero">Copy</button>
          <pre id="hero-code"></pre>
        </div>
      </div>
    </section>

    <section id="playground">
      <h2>Live Interactive Sandbox &amp; x402 Quote Inspector</h2>
      <p class="sub">Test any of the ${count} endpoints directly in your browser: run a free HTTP 200 static preview (<code>GET /sample</code>) or inspect the live Base USDC <code>402 PAYMENT-REQUIRED</code> v2 header.</p>
      <div class="card pg-grid">
        <div class="pg-box">
          <label for="pg-route">1. Select Endpoint</label>
          <select id="pg-route"></select>
          <div style="margin-top:12px;">
            <label for="pg-body">2. JSON Request Payload</label>
            <textarea id="pg-body" spellcheck="false"></textarea>
          </div>
          <div class="pg-actions">
            <button class="btn primary" id="btn-sample">Run Free Sample ($0)</button>
            <button class="btn emerald" id="btn-quote">Inspect Live 402 Quote</button>
          </div>
        </div>
        <div style="border-left:1px solid var(--border);display:flex;flex-direction:column;">
          <div class="out-head">
            <span id="pg-meta">Ready — select an endpoint and click Run</span>
            <span id="pg-status">IDLE</span>
          </div>
          <pre id="pg-out">// Output appears here (zero cost for /sample and unpaid 402 quote checks)</pre>
        </div>
      </div>
    </section>

    <section id="catalog">
      <h2>All ${count} Live Paid Endpoints (Base Mainnet USDC)</h2>
      <p class="sub">Every tool is exposed over both HTTP x402 (<code>POST</code>/<code>GET</code>/<code>HEAD</code>) and Streamable-HTTP MCP (<code>${escHtml(origin)}/mcp</code>).</p>
      <div class="filter-bar">
        <div class="pills" id="cat-pills">
          <button class="pill active" data-group="all">All (${count})</button>
          <button class="pill" data-group="defi">Security &amp; DeFi</button>
          <button class="pill" data-group="search">Web Search</button>
          <button class="pill" data-group="ai">GPU &amp; Frontier AI</button>
          <button class="pill" data-group="dev">KYB &amp; Dev</button>
        </div>
        <input type="search" id="tool-search" placeholder="Filter by keyword, path, or tool..." style="max-width:290px;" />
      </div>
      <div class="tool-grid" id="tool-grid"></div>
    </section>

    <section id="trust">
      <h2>Built for Autonomous Agents &amp; Trading Bots</h2>
      <div class="trust-grid">
        <div class="card" style="padding:18px;">
          <h3 style="margin:0 0 8px;font-size:16px;">Pay-After-Success Guarantee</h3>
          <p class="tool-desc">Cryptographic EIP-3009 USDC settlement via PayAI Facilitator completes only after a <code>2xx</code> handler response. Invalid JSON or missing parameters return HTTP <code>400</code> uncharged.</p>
        </div>
        <div class="card" style="padding:18px;">
          <h3 style="margin:0 0 8px;font-size:16px;">Stateless &amp; Read-Only Edge</h3>
          <p class="tool-desc">Executed globally on Cloudflare Workers with zero user accounts, zero API keys, zero database retention of prompts, and strict MCP <code>readOnlyHint: true</code> annotations.</p>
        </div>
        <div class="card" style="padding:18px;">
          <h3 style="margin:0 0 8px;font-size:16px;">Direct Base USDC Settlement</h3>
          <p class="tool-desc">Network: <code>eip155:8453</code> (Base Mainnet USDC)<br/>Recipient: <code style="word-break:break-all;">${escHtml(payTo)}</code><br/>Bazaar v2 + v1 discovery enabled.</p>
        </div>
      </div>
    </section>

    <footer>
      <div><strong>${escHtml(serviceName)}</strong> (v${escHtml(version)}) · MIT Licensed · Powered by Cloudflare Edge &amp; PayAI x402 Facilitator</div>
      <div class="foot-links">
        <a href="/mcp">/mcp</a>
        <a href="/.well-known/x402">/.well-known/x402</a>
        <a href="/.well-known/mcp.json">/.well-known/mcp.json</a>
        <a href="/openapi.json">/openapi.json</a>
        <a href="/llms.txt">/llms.txt</a>
        <a href="/health">/health</a>
        <a href="/?format=json">/?format=json</a>
        <a href="/sitemap.xml">/sitemap.xml</a>
        <a href="${SERVER_REPO}" target="_blank" rel="noopener">sage-x402-mcp-tools</a>
        <a href="${CLI_REPO}" target="_blank" rel="noopener">x402-rug-guard</a>
      </div>
    </footer>
  </main>

  <script>
    const ROUTES = ${safeRoutesJson};
    const SNIPPETS = {
      mcp: ${JSON.stringify(mcpSnippet).replace(/</g, "\\u003c")},
      cli: ${JSON.stringify(cliSnippet).replace(/</g, "\\u003c")},
      bot: ${JSON.stringify(botSnippet).replace(/</g, "\\u003c")}
    };

    const heroCode = document.getElementById("hero-code");
    let currentTab = "mcp";
    function setTab(k) {
      currentTab = k;
      heroCode.textContent = SNIPPETS[k];
      document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === k));
    }
    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
    setTab("mcp");
    document.getElementById("copy-hero").addEventListener("click", async (e) => {
      await navigator.clipboard.writeText(SNIPPETS[currentTab]);
      e.target.textContent = "Copied!";
      setTimeout(() => { e.target.textContent = "Copy"; }, 1400);
    });

    const routeSel = document.getElementById("pg-route");
    const bodyEl = document.getElementById("pg-body");
    const outEl = document.getElementById("pg-out");
    const metaEl = document.getElementById("pg-meta");
    const statusEl = document.getElementById("pg-status");

    ROUTES.forEach((r, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = "$" + r.priceUsd + " — " + r.path + " (" + r.name + ")";
      routeSel.appendChild(opt);
    });

    function selectRoute(idx) {
      routeSel.value = String(idx);
      bodyEl.value = JSON.stringify(ROUTES[idx].example || {}, null, 2);
    }
    routeSel.addEventListener("change", () => selectRoute(Number(routeSel.value)));
    const defaultIdx = Math.max(0, ROUTES.findIndex(r => r.path === "/v1/security/pre-trade-audit"));
    selectRoute(defaultIdx);

    document.getElementById("btn-sample").addEventListener("click", async () => {
      const r = ROUTES[Number(routeSel.value)];
      metaEl.textContent = "GET " + r.samplePath + " ...";
      statusEl.textContent = "LOADING";
      statusEl.className = "";
      const t0 = performance.now();
      try {
        const res = await fetch(r.samplePath);
        const ms = Math.round(performance.now() - t0);
        const data = await res.json();
        metaEl.textContent = "GET " + r.samplePath + " · " + ms + "ms";
        statusEl.textContent = "HTTP " + res.status + " FREE";
        statusEl.className = "status-ok";
        outEl.textContent = JSON.stringify(data, null, 2);
      } catch (err) {
        statusEl.textContent = "ERROR";
        outEl.textContent = String(err);
      }
    });

    document.getElementById("btn-quote").addEventListener("click", async () => {
      const r = ROUTES[Number(routeSel.value)];
      metaEl.textContent = "POST " + r.path + " ...";
      statusEl.textContent = "LOADING";
      statusEl.className = "";
      const t0 = performance.now();
      try {
        const res = await fetch(r.path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: bodyEl.value || "{}"
        });
        const ms = Math.round(performance.now() - t0);
        const rawHdr = res.headers.get("payment-required");
        const decodedV2 = rawHdr ? JSON.parse(atob(rawHdr)) : null;
        const body = await res.json().catch(() => null);
        metaEl.textContent = "POST " + r.path + " · " + ms + "ms";
        statusEl.textContent = "HTTP " + res.status + (res.status === 402 ? " x402 QUOTE" : "");
        statusEl.className = res.status === 402 ? "status-402" : "status-ok";
        outEl.textContent = JSON.stringify({
          x402_v2_header_decoded: decodedV2,
          v1_body_summary: body ? {
            x402Version: body.x402Version,
            payTo: body.accepts?.[0]?.payTo,
            maxAmountRequired: body.accepts?.[0]?.maxAmountRequired,
            discoverable: body.accepts?.[0]?.outputSchema?.input?.discoverable
          } : null
        }, null, 2);
      } catch (err) {
        statusEl.textContent = "ERROR";
        outEl.textContent = String(err);
      }
    });

    let activeGroup = "all";
    const grid = document.getElementById("tool-grid");
    const searchEl = document.getElementById("tool-search");

    function renderGrid() {
      const q = (searchEl.value || "").trim().toLowerCase();
      grid.innerHTML = "";
      ROUTES.forEach((r, idx) => {
        if (activeGroup !== "all" && r.group !== activeGroup) return;
        if (q && !(r.name + " " + r.path + " " + r.description + " " + r.mcpTool).toLowerCase().includes(q)) return;
        const card = document.createElement("div");
        card.className = "tool-card";
        card.innerHTML =
          '<div>' +
            '<div class="tool-top">' +
              '<div><div class="tool-title"></div><div class="endpoint-code"></div></div>' +
              '<span class="price-tag"></span>' +
            '</div>' +
            '<p class="tool-desc" style="margin-top:8px;"></p>' +
          '</div>' +
          '<div class="tool-foot">' +
            '<code style="color:var(--muted);"></code>' +
            '<button class="mini-btn">Try in Playground</button>' +
          '</div>';
        card.querySelector(".tool-title").textContent = r.name;
        card.querySelector(".endpoint-code").textContent = "POST " + r.path;
        card.querySelector(".price-tag").textContent = "$" + r.priceUsd + " USDC";
        card.querySelector(".tool-desc").textContent = r.description;
        card.querySelector(".tool-foot code").textContent = r.mcpTool;
        card.querySelector(".mini-btn").addEventListener("click", () => {
          selectRoute(idx);
          document.getElementById("playground").scrollIntoView({ behavior: "smooth" });
          document.getElementById("btn-sample").click();
        });
        grid.appendChild(card);
      });
    }

    document.querySelectorAll("#cat-pills .pill").forEach(p => {
      p.addEventListener("click", () => {
        activeGroup = p.dataset.group;
        document.querySelectorAll("#cat-pills .pill").forEach(x => x.classList.toggle("active", x === p));
        renderGrid();
      });
    });
    searchEl.addEventListener("input", renderGrid);
    renderGrid();
  </script>
</body>
</html>`;
}
