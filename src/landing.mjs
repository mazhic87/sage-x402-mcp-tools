// Sage AI — Warm Pale-Yellow & Crisp White Editorial Frontend
// GET /         : Full-viewport centered hero landing page (0 JS, architectural warm grid)
// GET /models   : Frontier models, Solana/Polymarket endpoints & quickstart (0 JS)
// GET /topup    : Minimalist API Key & Base/Solana USDC Top-Up console (also /console, /billing)

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;min-height:100%}
body{background:#fdfbf4;color:#1c1917;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14.5px;line-height:1.6;-webkit-font-smoothing:antialiased}
body.home-grid{background-color:#fdfbf4;background-image:linear-gradient(to right,rgba(196,174,122,0.13) 1px,transparent 1px),linear-gradient(to bottom,rgba(196,174,122,0.13) 1px,transparent 1px);background-size:48px 48px}
a{color:#1c1917;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#d6c7a1}
a:hover{text-decoration-color:#9a6b16}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12.5px}
code{background:#faf6e8;border:1px solid #eae0c8;border-radius:4px;padding:2px 6px;color:#1c1917}
pre{margin:0;background:#fff;border:1px solid #eae0c8;border-radius:10px;padding:16px 18px;overflow-x:auto;line-height:1.55;color:#1c1917;box-shadow:0 1px 3px rgba(45,36,18,0.03)}
header{border-bottom:1px solid rgba(224,210,175,0.75);background:rgba(255,255,255,0.88);backdrop-filter:blur(10px);position:sticky;top:0;z-index:10}
.nav{max-width:1080px;margin:0 auto;padding:14px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:10px;font-weight:600;font-size:16px;letter-spacing:-0.02em;text-decoration:none;color:#1c1917}
.logo-mark{width:28px;height:28px;border-radius:8px;background:#faf2d6;border:1px solid #e4d19c;display:inline-flex;align-items:center;justify-content:center}
.links{display:flex;align-items:center;gap:24px;font-size:13.5px;flex-wrap:wrap}
.links a{text-decoration:none;color:#57534e;font-weight:450}
.links a:hover,.links a.active{color:#1c1917;font-weight:600}
.nav-cta{padding:7px 16px;border-radius:999px;background:#1c1917;color:#fffdf7!important;font-weight:500!important;font-size:13px;text-decoration:none;transition:background .15s}
.nav-cta:hover{background:#292524}
.hero{min-height:calc(100vh - 64px);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:56px 24px 64px;position:relative}
.eyebrow{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:#fff;border:1px solid #e7dab6;font-size:12.5px;color:#57534e;margin-bottom:26px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
.dot{width:7px;height:7px;border-radius:50%;background:#ca9a36;display:inline-block}
.hero h1{margin:0 0 16px;font-size:clamp(34px,5.2vw,58px);font-weight:700;letter-spacing:-0.035em;line-height:1.12;color:#1c1917;max-width:860px}
.hero p.sub{margin:0 0 34px;font-size:clamp(15.5px,1.8vw,19px);color:#57534e;max-width:600px;line-height:1.6}
.hero-actions{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;margin-bottom:44px}
.btn-pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:13px 28px;border-radius:999px;font-size:15px;font-weight:500;text-decoration:none;transition:all .15s;border:1px solid #1c1917;background:#1c1917;color:#fffdf7}
.btn-pill:hover{background:#292524;transform:translateY(-1px)}
.btn-pill.sec{background:#fff;color:#1c1917;border-color:#dfd2b0;box-shadow:0 1px 2px rgba(45,36,18,0.04)}
.btn-pill.sec:hover{border-color:#b5852a;background:#faf5e4}
.hero-strip{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 24px;font-size:13px;color:#78716c;max-width:760px}
.pillars-wrap{background:#fff;border-top:1px solid #ece3cb;border-bottom:1px solid #ece3cb}
.pillars{max-width:1040px;margin:0 auto;padding:56px 24px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px}
.pillar{padding:24px;border-radius:12px;background:#fdfbf4;border:1px solid #ece3cb}
.pillar .tag{font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#9a6b16;margin-bottom:8px}
.pillar h3{margin:0 0 8px;font-size:16px;font-weight:600;color:#1c1917}
.pillar p{margin:0;font-size:13.5px;color:#57534e;line-height:1.6}
main{max-width:980px;margin:0 auto;padding:44px 24px 72px}
main.narrow{max-width:760px}
main h1{margin:0 0 10px;font-size:28px;font-weight:600;letter-spacing:-0.025em;color:#1c1917}
h2{margin:40px 0 14px;font-size:16px;font-weight:600;color:#1c1917;letter-spacing:-0.01em}
h3{margin:0 0 10px;font-size:14px;font-weight:600;color:#1c1917}
p.lead{margin:0 0 24px;color:#57534e;font-size:15px;max-width:740px}
.meta{display:flex;flex-wrap:wrap;gap:10px 26px;padding:14px 18px;background:#fff;border:1px solid #eae0c8;border-radius:10px;font-size:13px;color:#57534e;margin-bottom:32px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
.meta strong{color:#1c1917;font-weight:600}
table{width:100%;border-collapse:separate;border-spacing:0;background:#fff;border:1px solid #eae0c8;border-radius:10px;overflow:hidden;font-size:13.5px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
th{background:#faf5e4;color:#57534e;font-weight:600;text-align:left;padding:11px 16px;border-bottom:1px solid #eae0c8;font-size:11.5px;text-transform:uppercase;letter-spacing:0.04em}
td{padding:12px 16px;border-bottom:1px solid #f4efe0;vertical-align:top;color:#1c1917}
tr:last-child td{border-bottom:none}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;font-weight:500}
.muted{color:#78716c;font-size:12.5px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px}
.card{border:1px solid #eae0c8;border-radius:10px;padding:22px 24px;background:#fff;margin-bottom:18px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
label{display:block;font-size:12.5px;font-weight:500;color:#44403c;margin-bottom:6px}
input,select{width:100%;padding:9px 12px;border:1px solid #dfd3b5;border-radius:8px;font-size:13.5px;color:#1c1917;background:#fffdf8;font-family:inherit}
input.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
input:focus,select:focus{outline:none;border-color:#b5852a;background:#fff;box-shadow:0 0 0 2px rgba(181,133,42,0.14)}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.row input,.row select{flex:1;min-width:180px}
.presets{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.presets button{padding:6px 14px;font-size:12.5px;background:#fffdf8;color:#1c1917;border-color:#dfd3b5;border-radius:999px}
.presets button.sel,.presets button:hover{border-color:#b5852a;background:#fbf2d4;color:#1c1917;font-weight:600}
button{padding:9px 18px;border-radius:8px;font-size:13px;font-weight:500;cursor:pointer;border:1px solid #1c1917;background:#1c1917;color:#fffdf7;white-space:nowrap}
button:hover{background:#292524}
button.sec{background:#fff;color:#1c1917;border-color:#dfd3b5}
button.sec:hover{border-color:#b5852a;background:#faf5e4}
button.sm{padding:5px 10px;font-size:12px}
button:disabled{opacity:0.55;cursor:not-allowed}
.notice{margin-top:12px;padding:11px 14px;border-radius:8px;font-size:13px;border:1px solid #eae0c8;background:#faf6e8;color:#1c1917;display:none}
.notice.show{display:block}
.notice.ok{border-color:#bbf7d0;background:#f0fdf4;color:#166534}
.notice.err{border-color:#fecaca;background:#fef2f2;color:#991b1b}
.kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px;margin-top:16px;padding-top:16px;border-top:1px solid #efe7d4}
.kv div span{display:block;font-size:11.5px;color:#78716c;text-transform:uppercase;letter-spacing:0.04em}
.kv div strong{display:block;margin-top:3px;font-size:14.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#1c1917}
details{border:1px solid #eae0c8;border-radius:10px;padding:14px 18px;margin-top:18px;background:#fff}
summary{cursor:pointer;font-size:13px;font-weight:500;color:#57534e}
footer{max-width:1040px;margin:0 auto;padding:24px;border-top:1px solid #eae0c8;font-size:12.5px;color:#78716c;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
main footer{max-width:none;margin-top:52px;padding:22px 0 0}
`.trim();

export function buildRobotsTxt(origin) {
  return ["User-agent: *", "Allow: /", "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
}

export function buildSitemapXml(origin, activeRoutes) {
  const urls = [
    { loc: `${origin}/`, priority: "1.0" },
    { loc: `${origin}/models`, priority: "0.9" },
    { loc: `${origin}/keys`, priority: "0.9" },
    { loc: `${origin}/topup`, priority: "0.9" },
    { loc: `${origin}/llms.txt`, priority: "0.8" },
    { loc: `${origin}/openapi.json`, priority: "0.8" },
    { loc: `${origin}/.well-known/x402`, priority: "0.8" },
    { loc: `${origin}/.well-known/mcp.json`, priority: "0.8" },
    ...Object.values(activeRoutes).map((r) => ({ loc: `${origin}${r.samplePath}`, priority: "0.6" })),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${escHtml(u.loc)}</loc><priority>${u.priority}</priority></url>`).join("\n") +
    "\n</urlset>\n"
  );
}

export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <rect x="1" y="1" width="30" height="30" rx="8" fill="#FAF2D6" stroke="#D4A94E" stroke-width="2"/>
  <path d="M16 6.5L24.5 16L16 25.5L7.5 16L16 6.5Z" fill="#1C1917"/>
  <path d="M16 11.2L20.8 16L16 20.8L11.2 16L16 11.2Z" fill="#FAF2D6"/>
  <circle cx="16" cy="16" r="2.3" fill="#C48B22"/>
</svg>`;

const FAVICON_DATA_URI =
  "data:image/svg+xml," +
  encodeURIComponent(FAVICON_SVG.replace(/\s+/g, " ").trim());

const FAVICON_TAGS = `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />\n  <link rel="shortcut icon" type="image/svg+xml" href="${FAVICON_DATA_URI}" />`;

const LOGO_SVG = `<svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 5L26 16L16 27L6 16L16 5Z" fill="#1c1917"/><path d="M16 10.5L21.5 16L16 21.5L10.5 16L16 10.5Z" fill="#faf2d6"/><circle cx="16" cy="16" r="2.6" fill="#c48b22"/></svg>`;

function renderHeader(active) {
  return `<header><nav class="nav">
  <a class="brand" href="/"><span class="logo-mark">${LOGO_SVG}</span><span>Sage AI</span></a>
  <div class="links">
    <a href="/models"${active === "models" ? ' class="active"' : ""}>Models &amp; Pricing</a>
    <a href="/keys"${active === "keys" ? ' class="active"' : ""}>API Keys</a>
    <a href="/openapi.json">Docs</a>
    <a class="nav-cta" href="/topup">Top-Up</a>
  </div>
</nav></header>`;
}

export async function renderLandingHtml(origin, env, activeRoutes, networks) {
  const count = Object.keys(activeRoutes || {}).length;
  const version = env?.SERVICE_VERSION || "6.2.3";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Sage AI — One Gateway, Every Frontier Model</title>
  <meta name="description" content="Direct pay-per-call HTTP x402 and prepaid USDC gateway for full-strength Claude 5.5, GPT-6.2, Gemini 4, Solana, and Polymarket data. Zero credit card required." />
  <link rel="canonical" href="${escHtml(origin)}/" />
  ${FAVICON_TAGS}
  <style>${BASE_CSS}</style>
</head>
<body class="home-grid">
${renderHeader("home")}
<section class="hero">
  <div class="eyebrow"><span class="dot"></span><span>HTTP x402 v2 &middot; Base &amp; Solana USDC &middot; v${escHtml(version)}</span></div>
  <h1>One Gateway.<br />Every Frontier Model.</h1>
  <p class="sub">Direct access to full-strength Claude 5.5, GPT-6.2, and Gemini 4 alongside real-time Solana &amp; Polymarket endpoints. Pay per call or pre-fund with USDC &mdash; zero credit card.</p>
  <div class="hero-actions">
    <a class="btn-pill" href="/keys">API Keys &rarr;</a>
    <a class="btn-pill sec" href="/topup">Top-Up</a>
    <a class="btn-pill sec" href="/models">Models &amp; Pricing</a>
  </div>
  <div class="hero-strip">
    <span>Claude Sonnet 5.5 &middot; 0.015 USDC</span>
    <span>GPT-6.2 Astra &middot; 0.005 USDC</span>
    <span>Gemini 4 Argon &middot; 0.006 USDC</span>
    <span>${count} Live Endpoints &middot; Remote MCP</span>
  </div>
</section>

<div class="pillars-wrap">
  <div class="pillars">
    <div class="pillar">
      <div class="tag">01 &middot; Pay Per Call</div>
      <h3>Native HTTP x402 Settlement</h3>
      <p>Settle every request directly in Base or Solana USDC with zero signup and zero monthly fees. Invalid inputs are never charged.</p>
    </div>
    <div class="pillar">
      <div class="tag">02 &middot; Drop-In Proxy</div>
      <h3>Claude Code, Cursor &amp; Cline</h3>
      <p>Run <code>npx x402-llm-proxy</code> locally to bridge any OpenAI or Anthropic client to full-strength models with hard spend caps.</p>
    </div>
    <div class="pillar">
      <div class="tag">03 &middot; Prepaid Console</div>
      <h3>0-Gas Wallet or Direct USDC</h3>
      <p>Generate an API key in one click and fund via 0-gas browser wallet signature or direct Base / Solana USDC transfer.</p>
    </div>
  </div>
</div>

<footer>
  <div>Sage AI Gateway &middot; <code>${escHtml(origin)}</code></div>
  <div><a href="/models">Models</a> &middot; <a href="/topup">Console</a> &middot; <a href="/llms.txt">llms.txt</a> &middot; <a href="/openapi.json">OpenAPI</a> &middot; <a href="/mcp">MCP</a> &middot; <a href="/health">Status</a></div>
</footer>
</body>
</html>`;
}

export function renderModelsHtml(origin, env, activeRoutes, networks) {
  const routes = Object.values(activeRoutes || {});
  const version = env?.SERVICE_VERSION || "6.2.3";
  const baseAddr =
    networks?.find((n) => n.network === "eip155:8453")?.payTo ||
    env?.PAY_TO_EVM ||
    "0x9552e7d327499a5cfcf3b250bab908da447a2666";
  const solAddr =
    networks?.find((n) => String(n.network || "").startsWith("solana:"))?.payTo ||
    env?.PAY_TO_SOLANA ||
    "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet";

  const llmRoutes = routes.filter(
    (r) => r.path.startsWith("/v1/llm/") || r.path === "/v1/chat/completions"
  );
  const coreDataPaths = new Set([
    "/v1/solana/jupiter-quote",
    "/v1/solana/token-guard",
    "/v1/solana/wallet-portfolio",
    "/v1/crypto/fast-price",
    "/v1/weather/polymarket-consensus",
    "/v1/markets/prediction-edge",
    "/v1/security/pre-trade-audit",
    "/v1/defi/base-dex-arb",
    "/v1/crypto/funding-arb",
    "/v1/search/web-live",
  ]);
  const dataRoutes = routes.filter((r) => coreDataPaths.has(r.path));

  const renderRows = (list) =>
    list
      .map(
        (r) =>
          `<tr><td><code>${escHtml(r.path)}</code></td><td>${escHtml(r.name)}<div class="muted">${escHtml(
            (r.description || "").slice(0, 130)
          )}</div></td><td class="num">${escHtml(r.priceUsd)} USDC</td></tr>`
      )
      .join("\n");

  const proxySnippet = `# 1. Start local OpenAI + Anthropic proxy (zero credit card):
BASE_PRIVATE_KEY=0x... npx x402-llm-proxy

# 2. Connect Claude Code, Cursor, Cline, or OpenAI SDK:
ANTHROPIC_BASE_URL=http://127.0.0.1:4020 ANTHROPIC_API_KEY=x402 claude`;

  const directSnippet = `# Direct HTTP x402 call (Base or Solana USDC):
curl -X POST ${origin}/v1/llm/claude-sonnet \\
  -H "Content-Type: application/json" \\
  -d '{"prompt":"Explain x402 settlement","max_tokens":128}'
# Or pass Authorization: Bearer sk-sage-... (fund at ${origin}/topup)`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Models &amp; Pricing — Sage AI</title>
  <meta name="description" content="Complete endpoint catalog and USDC pricing for full-strength Claude 5.5, GPT-6.2, Gemini 4, Solana, and Polymarket APIs." />
  <link rel="canonical" href="${escHtml(origin)}/models" />
  ${FAVICON_TAGS}
  <style>${BASE_CSS}</style>
</head>
<body>
${renderHeader("models")}
<main>
  <h1>Models &amp; API Pricing</h1>
  <p class="lead">Transparent per-call pricing settled in Base or Solana USDC via HTTP x402, or per-token billing via a prepaid API key.</p>

  <div class="meta">
    <div><strong>Version:</strong> ${escHtml(version)}</div>
    <div><strong>Protocols:</strong> x402 v2 / OpenAI / Anthropic / MCP</div>
    <div><strong>Settlement:</strong> Base &amp; Solana USDC</div>
    <div><strong>Endpoints:</strong> ${routes.length}</div>
    <div><strong>MCP:</strong> <code>${escHtml(origin)}/mcp</code></div>
  </div>

  <h2>Frontier Models</h2>
  <table>
    <thead><tr><th style="width:28%">Endpoint</th><th>Model &amp; Specification</th><th class="num" style="width:15%">Price</th></tr></thead>
    <tbody>
${renderRows(llmRoutes)}
    </tbody>
  </table>

  <h2 id="quickstart">Agent Setup &amp; Quickstart</h2>
  <div class="grid2">
    <div>
      <h3>1. Claude Code / Cursor / Cline (<a href="https://github.com/mazhic87/x402-llm-proxy">x402-llm-proxy</a>)</h3>
      <pre>${escHtml(proxySnippet)}</pre>
    </div>
    <div>
      <h3>2. Direct x402 or Prepaid Key (<a href="/topup">Open Console</a>)</h3>
      <pre>${escHtml(directSnippet)}</pre>
    </div>
  </div>

  <h2>Solana, Prediction Markets &amp; Live Data</h2>
  <table>
    <thead><tr><th style="width:28%">Endpoint</th><th>Service</th><th class="num" style="width:15%">Price</th></tr></thead>
    <tbody>
${renderRows(dataRoutes)}
    </tbody>
  </table>
  <p class="muted" style="margin-top:10px">Showing ${llmRoutes.length + dataRoutes.length} primary endpoints. All ${routes.length} endpoints are specified in <a href="/openapi.json">/openapi.json</a> and <a href="/llms.txt">/llms.txt</a>.</p>

  <footer>
    <div>Base USDC: <code>${escHtml(baseAddr)}</code> &middot; Solana USDC: <code>${escHtml(solAddr)}</code></div>
    <div><a href="/">&larr; Home</a> &middot; <a href="/topup">Console</a> &middot; <a href="/?format=json">JSON</a> &middot; <a href="/.well-known/x402">x402</a></div>
  </footer>
</main>
</body>
</html>`;
}

export function renderKeysHtml(origin, env) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>API Keys — Sage AI</title>
  <meta name="description" content="Create and manage multiple Sage AI API keys, inspect live balances and usage logs, and connect Claude Code, Cursor, Cline, or Remote MCP." />
  <link rel="canonical" href="${escHtml(origin)}/keys" />
  ${FAVICON_TAGS}
  <style>${BASE_CSS}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600}
  .pill.on{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}
  .pill.off{background:#fef2f2;color:#991b1b;border:1px solid #fecaca}
  .act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .btn-danger{background:#fff;color:#991b1b;border:1px solid #fecaca}
  .btn-danger:hover{background:#fef2f2}
  </style>
</head>
<body>
${renderHeader("keys")}
<main class="narrow">
  <h1>API Keys</h1>
  <p class="lead">Create and manage multiple named keys for Claude Code, Cursor, Cline, MCP, or trading bots. Each key tracks its own balance, spend, and request history. Need funds? <a href="/topup">Go to Top-Up &rarr;</a></p>

  <section class="card">
    <h3>Create New API Key</h3>
    <label for="newKeyName">Key Label (e.g. Claude Code, Cursor, Trading Bot)</label>
    <div class="row">
      <input id="newKeyName" type="text" maxlength="48" placeholder="e.g. Claude Code" autocomplete="off" />
      <button type="button" id="btnCreateKey">Create Key</button>
    </div>
    <div id="createMsg" class="notice"></div>
    <details style="margin-top:12px">
      <summary>Import an Existing Key (from another browser or device)</summary>
      <div class="row" style="margin-top:10px">
        <input id="importKeyInput" class="mono" type="text" placeholder="sk-sage-..." autocomplete="off" spellcheck="false" />
        <button type="button" class="sec" id="btnImportKey">Add to List</button>
      </div>
    </details>
  </section>

  <section class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
      <h3 style="margin:0">Your API Keys (<span id="keyCount">0</span>)</h3>
      <div style="display:flex;gap:8px;align-items:center">
        <span class="muted" id="totalBalLabel" style="font-size:13px"></span>
        <button type="button" class="sec sm" id="btnRefreshAll">Refresh Balances</button>
      </div>
    </div>
    <div id="keysEmpty" class="muted" style="padding:14px 0">No keys saved in this browser yet. Create your first key above.</div>
    <div id="keysTableWrap" style="display:none;overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>Name &amp; Key</th>
            <th class="num">Balance</th>
            <th class="num">Spent / Calls</th>
            <th class="num">Actions</th>
          </tr>
        </thead>
        <tbody id="keysTbody"></tbody>
      </table>
    </div>
    <div id="listMsg" class="notice"></div>
  </section>

  <section class="card" id="detailCard" style="display:none">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      <h3 style="margin:0">Quick Connect &amp; Activity &mdash; <span id="selName">-</span></h3>
      <a class="btn-pill" id="selTopupLink" href="/topup" style="padding:6px 14px;font-size:12.5px">Top Up This Key &rarr;</a>
    </div>
    <div class="kv" style="margin-bottom:14px">
      <div><span>Balance</span><strong id="detBal">-</strong></div>
      <div><span>Spent</span><strong id="detUsed">-</strong></div>
      <div><span>Requests</span><strong id="detReqs">-</strong></div>
      <div><span>Status</span><strong id="detStatus">-</strong></div>
    </div>
    <label>Remote MCP URL (Cline / Cursor / Claude Desktop / Cherry Studio)</label>
    <div class="row" style="margin-bottom:12px">
      <input id="mcpUrlBox" class="mono" type="text" readonly />
      <button type="button" class="sec sm" id="btnCopyMcp">Copy</button>
    </div>
    <div class="muted" style="font-size:12.5px;margin-bottom:12px">
      OpenAI Base URL: <code>${escHtml(origin)}/v1</code> &middot; Anthropic Base URL: <code>${escHtml(origin)}</code>
    </div>
    <details>
      <summary>Recent Usage &amp; Top-Up History</summary>
      <div id="historyBox" style="margin-top:10px;font-size:12.5px" class="muted">Loading...</div>
    </details>
  </section>

  <footer>
    <div>Keys are stored locally in your browser. Save full <code>sk-sage-...</code> strings safely.</div>
    <div><a href="/">&larr; Home</a> &middot; <a href="/models">Models &amp; Pricing</a> &middot; <a href="/topup">Top-Up &rarr;</a></div>
  </footer>
</main>
<script>
(function () {
  const $ = (id) => document.getElementById(id);
  const ORIGIN = ${JSON.stringify(origin)};
  let selectedKey = null;

  function loadRing() {
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem("sage_api_keys") || "[]"); } catch {}
    if (!Array.isArray(arr)) arr = [];
    const legacy = (localStorage.getItem("sage_api_key") || "").trim();
    if (legacy && legacy.startsWith("sk-sage-") && !arr.some((x) => x.key === legacy)) {
      arr.unshift({ key: legacy, name: "Prepaid Key", prefix: legacy.slice(0, 12) + "****" + legacy.slice(-4) });
    }
    return arr.filter((x) => x && typeof x.key === "string" && x.key.startsWith("sk-sage-"));
  }

  function saveRing(arr) {
    localStorage.setItem("sage_api_keys", JSON.stringify(arr));
    if (arr.length > 0 && !arr.some((x) => x.key === localStorage.getItem("sage_api_key"))) {
      localStorage.setItem("sage_api_key", arr[0].key);
    } else if (arr.length === 0) {
      localStorage.removeItem("sage_api_key");
    }
  }

  function showMsg(el, text, kind) {
    el.textContent = text;
    el.className = "notice show" + (kind ? " " + kind : "");
  }

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  async function fetchKeyInfo(rawKey) {
    // Also auto-sync any pending Afdian order silently when checking
    try {
      await fetch("/v1/keys/topup-afdian", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + rawKey },
        body: "{}"
      });
    } catch {}
    const r = await fetch("/v1/keys/me", { headers: { Authorization: "Bearer " + rawKey } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) return { ok: false, status: r.status, error: d.error?.message || "Invalid key" };
    return d;
  }

  const liveCache = new Map();

  function renderDetail(rawKey) {
    const info = liveCache.get(rawKey);
    if (!info || !info.ok) {
      $("detailCard").style.display = "none";
      return;
    }
    selectedKey = rawKey;
    localStorage.setItem("sage_api_key", rawKey);
    const k = info.key;
    $("selName").textContent = k.name || "API Key";
    $("detBal").textContent = (k.balance_usd || "0.000000") + " USDC";
    $("detUsed").textContent = (k.used_usd || "0.000000") + " USDC";
    $("detReqs").textContent = String(k.request_count ?? 0);
    $("detStatus").textContent = k.enabled ? "Active" : "Disabled";
    $("mcpUrlBox").value = ORIGIN + "/mcp?api_key=" + rawKey;
    $("selTopupLink").href = "/topup";
    const logs = (info.usage_logs || []).slice(0, 10);
    const tops = (info.topups || []).slice(0, 10);
    let html = "";
    if (tops.length) {
      html += "<strong>Top-Ups</strong><ul>" + tops.map((t) => "<li>+" + esc(t.amount_usd) + " USDC (" + esc(t.method) + ") &middot; " + esc(String(t.created_at || "").slice(0, 19).replace("T", " ")) + "</li>").join("") + "</ul>";
    }
    if (logs.length) {
      html += "<strong>Recent Calls</strong><ul>" + logs.map((l) => "<li><code>" + esc(l.endpoint) + "</code> &middot; -" + esc(l.cost_usd) + " USDC &middot; HTTP " + esc(l.status) + " &middot; " + esc(String(l.created_at || "").slice(0, 19).replace("T", " ")) + "</li>").join("") + "</ul>";
    }
    $("historyBox").innerHTML = html || "No top-ups or API calls recorded for this key yet.";
    $("detailCard").style.display = "block";
  }

  function renderTable() {
    const ring = loadRing();
    $("keyCount").textContent = String(ring.length);
    if (!ring.length) {
      $("keysEmpty").style.display = "block";
      $("keysTableWrap").style.display = "none";
      $("detailCard").style.display = "none";
      $("totalBalLabel").textContent = "";
      return;
    }
    $("keysEmpty").style.display = "none";
    $("keysTableWrap").style.display = "block";

    let totalMicros = 0;
    const tbody = $("keysTbody");
    tbody.innerHTML = "";
    ring.forEach((item) => {
      const info = liveCache.get(item.key);
      const k = info?.ok ? info.key : null;
      if (k) totalMicros += Number(k.balance_micros || 0);
      const tr = document.createElement("tr");
      const name = k?.name || item.name || "API Key";
      const prefix = k?.key_prefix || item.prefix || (item.key.slice(0, 12) + "****" + item.key.slice(-4));
      const statusBadge = k ? (k.enabled ? '<span class="pill on">Active</span>' : '<span class="pill off">Disabled</span>') : (info && !info.ok ? '<span class="pill off">Invalid</span>' : '<span class="muted">Checking...</span>');
      const balTxt = k ? (Number(k.balance_usd).toFixed(4) + " USDC") : "-";
      const spentTxt = k ? (Number(k.used_usd).toFixed(4) + " / " + (k.request_count ?? 0)) : "-";
      tr.innerHTML =
        '<td><div><strong>' + esc(name) + '</strong> ' + statusBadge + '</div><div class="muted" style="font-size:12px"><code>' + esc(prefix) + '</code></div></td>' +
        '<td class="num"><strong>' + esc(balTxt) + '</strong></td>' +
        '<td class="num muted">' + esc(spentTxt) + '</td>' +
        '<td class="num"><div class="act">' +
          '<button type="button" class="sec sm" data-act="select">Inspect</button>' +
          '<button type="button" class="sec sm" data-act="copy">Copy</button>' +
          '<button type="button" class="sm" data-act="topup">Top Up</button>' +
          (k ? '<button type="button" class="sec sm" data-act="toggle">' + (k.enabled ? 'Disable' : 'Enable') + '</button>' : '') +
          '<button type="button" class="sm btn-danger" data-act="delete">Delete</button>' +
        '</div></td>';

      tr.querySelector('[data-act="select"]').addEventListener("click", () => renderDetail(item.key));
      tr.querySelector('[data-act="copy"]').addEventListener("click", async (ev) => {
        try {
          await navigator.clipboard.writeText(item.key);
          ev.target.textContent = "Copied";
          setTimeout(() => { ev.target.textContent = "Copy"; }, 1200);
        } catch {}
      });
      tr.querySelector('[data-act="topup"]').addEventListener("click", () => {
        localStorage.setItem("sage_api_key", item.key);
        window.location.href = "/topup";
      });
      const toggleBtn = tr.querySelector('[data-act="toggle"]');
      if (toggleBtn && k) {
        toggleBtn.addEventListener("click", async () => {
          toggleBtn.disabled = true;
          try {
            const r = await fetch("/v1/keys/update", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + item.key },
              body: JSON.stringify({ enabled: !k.enabled })
            });
            const d = await r.json();
            if (!r.ok || !d.ok) throw new Error(d.error?.message || "Update failed");
            liveCache.set(item.key, await fetchKeyInfo(item.key));
            renderTable();
            if (selectedKey === item.key) renderDetail(item.key);
          } catch (e) {
            showMsg($("listMsg"), e.message, "err");
          }
        });
      }
      tr.querySelector('[data-act="delete"]').addEventListener("click", async () => {
        const hasBal = k && Number(k.balance_micros || 0) > 0;
        const msg = hasBal
          ? "This key still has " + k.balance_usd + " USDC! Delete permanently from server and browser?"
          : "Delete key '" + name + "' permanently?";
        if (!window.confirm(msg)) return;
        try {
          if (k) {
            await fetch("/v1/keys/delete", { method: "POST", headers: { Authorization: "Bearer " + item.key } });
          }
          const next = loadRing().filter((x) => x.key !== item.key);
          saveRing(next);
          liveCache.delete(item.key);
          if (selectedKey === item.key) selectedKey = next[0]?.key || null;
          renderTable();
          if (selectedKey) renderDetail(selectedKey);
          showMsg($("listMsg"), "Key deleted.", "ok");
        } catch (e) {
          showMsg($("listMsg"), e.message || "Delete failed", "err");
        }
      });
      tbody.appendChild(tr);
    });
    $("totalBalLabel").textContent = "Total: " + (totalMicros / 1_000_000).toFixed(4) + " USDC";
  }

  async function refreshAll() {
    const ring = loadRing();
    renderTable();
    if (!ring.length) return;
    $("btnRefreshAll").disabled = true;
    await Promise.all(ring.map(async (item) => {
      const info = await fetchKeyInfo(item.key);
      liveCache.set(item.key, info);
      if (info?.ok && info.key) {
        item.name = info.key.name;
        item.id = info.key.id;
        item.prefix = info.key.key_prefix;
      }
    }));
    saveRing(ring);
    renderTable();
    const active = localStorage.getItem("sage_api_key");
    const toShow = (active && liveCache.get(active)?.ok) ? active : ring[0]?.key;
    if (toShow) renderDetail(toShow);
    $("btnRefreshAll").disabled = false;
  }

  $("btnCreateKey").addEventListener("click", async () => {
    const label = $("newKeyName").value.trim() || ("Key #" + (loadRing().length + 1));
    $("btnCreateKey").disabled = true;
    try {
      const r = await fetch("/v1/keys/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error?.message || d.error || "Creation failed");
      const ring = loadRing();
      ring.unshift({ key: d.api_key, name: d.name, id: d.id, prefix: d.key_prefix });
      saveRing(ring);
      localStorage.setItem("sage_api_key", d.api_key);
      $("newKeyName").value = "";
      liveCache.set(d.api_key, { ok: true, key: { id: d.id, name: d.name, key_prefix: d.key_prefix, enabled: true, balance_micros: 0, balance_usd: "0.000000", used_usd: "0.000000", request_count: 0 }, usage_logs: [], topups: [] });
      renderTable();
      renderDetail(d.api_key);
      showMsg($("createMsg"), "Created key '" + d.name + "': " + d.api_key + " (saved locally — copy and store it safely).", "ok");
    } catch (e) {
      showMsg($("createMsg"), e.message, "err");
    } finally {
      $("btnCreateKey").disabled = false;
    }
  });

  $("btnImportKey").addEventListener("click", async () => {
    const raw = $("importKeyInput").value.trim();
    if (!raw.startsWith("sk-sage-")) return showMsg($("createMsg"), "Enter a valid sk-sage-... key.", "err");
    $("btnImportKey").disabled = true;
    try {
      const info = await fetchKeyInfo(raw);
      if (!info.ok) throw new Error(info.error || "Key not found");
      const ring = loadRing();
      if (!ring.some((x) => x.key === raw)) {
        ring.unshift({ key: raw, name: info.key.name, id: info.key.id, prefix: info.key.key_prefix });
        saveRing(ring);
      }
      localStorage.setItem("sage_api_key", raw);
      liveCache.set(raw, info);
      $("importKeyInput").value = "";
      renderTable();
      renderDetail(raw);
      showMsg($("createMsg"), "Imported key '" + info.key.name + "' (balance: " + info.key.balance_usd + " USDC).", "ok");
    } catch (e) {
      showMsg($("createMsg"), e.message, "err");
    } finally {
      $("btnImportKey").disabled = false;
    }
  });

  $("btnCopyMcp").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("mcpUrlBox").value);
      $("btnCopyMcp").textContent = "Copied";
      setTimeout(() => { $("btnCopyMcp").textContent = "Copy"; }, 1200);
    } catch {}
  });

  $("btnRefreshAll").addEventListener("click", refreshAll);
  refreshAll();
})();
</script>
</body>
</html>`;
}

export function renderTopupHtml(origin, env, networks) {
  const baseAddr =
    networks?.find((n) => n.network === "eip155:8453")?.payTo ||
    env?.PAY_TO_EVM ||
    "0x9552e7d327499a5cfcf3b250bab908da447a2666";
  const solAddr =
    networks?.find((n) => String(n.network || "").startsWith("solana:"))?.payTo ||
    env?.PAY_TO_SOLANA ||
    "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Console &amp; Top-Up — Sage AI</title>
  <meta name="description" content="Generate a prepaid Sage AI API key and fund it via Alipay, WeChat Pay, PayPal, Google Pay, 0-gas browser wallet, or Base/Solana USDC transfer." />
  <link rel="canonical" href="${escHtml(origin)}/topup" />
  ${FAVICON_TAGS}
  <style>${BASE_CSS}</style>
</head>
<body>
${renderHeader("topup")}
<main class="narrow">
  <h1>API Key &amp; Instant Top-Up</h1>
  <p class="lead">Fund a prepaid key with <strong>Alipay, WeChat Pay, PayPal, Google Pay</strong>, or <strong>Base / Solana USDC</strong>. Pay-per-call x402 agents (<a href="https://github.com/mazhic87/x402-llm-proxy"><code>npx x402-llm-proxy</code></a>) do not require pre-funding.</p>

  <section class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
      <h3 style="margin:0">1. Target API Key</h3>
      <a href="/keys" style="font-size:13px">Create or Manage Multiple Keys &rarr;</a>
    </div>
    <div id="pickerWrap" style="display:none;margin-bottom:10px">
      <label for="keyPicker">Choose Saved Key</label>
      <select id="keyPicker"></select>
    </div>
    <label for="apiKey">API Key (<code>sk-sage-...</code> &mdash; or leave blank to auto-create on checkout)</label>
    <div class="row">
      <input id="apiKey" class="mono" type="text" placeholder="sk-sage-..." autocomplete="off" spellcheck="false" />
      <button type="button" class="sec" id="btnCheck">Check Balance</button>
    </div>
    <div id="keyMsg" class="notice"></div>
    <div id="keyStats" class="kv" style="display:none">
      <div><span>Key Prefix</span><strong id="stPrefix">-</strong></div>
      <div><span>Balance</span><strong id="stBal">-</strong></div>
      <div><span>Spent</span><strong id="stUsed">-</strong></div>
      <div><span>Requests</span><strong id="stReqs">-</strong></div>
    </div>
  </section>

  <section class="card">
    <h3>2. Quick Checkout &mdash; Alipay &middot; WeChat Pay &middot; PayPal &middot; Google Pay</h3>
    <p class="muted" style="margin:0 0 12px">No crypto wallet required. Enter any custom amount from <strong>&yen;1</strong> (or pick a preset) and pay via Alipay, WeChat Pay, PayPal, or Google Pay &mdash; your API key is auto-generated if empty and credited automatically within seconds.</p>
    <div class="presets">
      <button type="button" class="sec" data-rmb="1">&yen;1 (~$0.13)</button>
      <button type="button" class="sec" data-rmb="8">&yen;8 ($1.00)</button>
      <button type="button" class="sec sel" data-rmb="36">&yen;36 ($5.00)</button>
      <button type="button" class="sec" data-rmb="72">&yen;72 ($10.00)</button>
    </div>
    <div class="row">
      <input id="fiatRmb" class="mono" type="number" min="1" max="2000" step="1" value="36" placeholder="Custom CNY (min 1)" />
      <button type="button" id="btnFiatPay">Pay &yen;36 Now (Alipay / WeChat / PayPal)</button>
      <button type="button" class="sec" id="btnFiatSync">Sync Paid Order</button>
    </div>
    <div id="fiatPreview" class="muted" style="margin-top:8px;font-size:13px">Estimated credit: <strong>$5.000000 USDC</strong> (Min &yen;1, any integer CNY)</div>
    <p class="muted" style="margin:6px 0 0;font-size:12.5px">Note: For order protection and receipt lookup, our checkout partner requires a quick one-time verification on your first checkout. Subsequent top-ups in the same browser skip verification and complete directly.</p>
    <div id="fiatMsg" class="notice"></div>
    <details style="margin-top:12px">
      <summary>Already paid on Afdian? Claim by Order Number</summary>
      <div class="row" style="margin-top:10px">
        <input id="afdianOrderNo" class="mono" type="text" placeholder="Afdian order number (e.g. 20261129...)" autocomplete="off" spellcheck="false" />
        <button type="button" class="sec" id="btnFiatClaim">Claim Order</button>
      </div>
    </details>
  </section>

  <section class="card">
    <h3>3. Instant Top-Up &mdash; 0-Gas Browser Wallet (Base USDC)</h3>
    <p class="muted" style="margin:0 0 12px">Sign one gasless EIP-3009 authorization in MetaMask, Coinbase Wallet, Rabby, Phantom, or OKX Wallet. Credits settle automatically in ~2 seconds with 0 ETH gas.</p>
    <div class="presets">
      <button type="button" class="sec" data-amt="1">1 USDC</button>
      <button type="button" class="sec sel" data-amt="5">5 USDC</button>
      <button type="button" class="sec" data-amt="10">10 USDC</button>
      <button type="button" class="sec" data-amt="25">25 USDC</button>
    </div>
    <div class="row">
      <input id="wAmt" class="mono" type="number" min="0.10" max="100" step="0.10" value="5" placeholder="Amount (0.10 - 100.00 USDC)" />
      <button type="button" id="btnWalletPay">Pay with Wallet (0-Gas Base USDC)</button>
    </div>
    <div id="wMsg" class="notice"></div>
  </section>

  <section class="card">
    <h3>4. Direct Transfer &mdash; Exchange or Solana / Base Wallet (Min. 0.10 USDC)</h3>
    <p class="muted" style="margin:0 0 12px">Sending from Coinbase, Binance, OKX, or Phantom Solana? Transfer native USDC to the settlement address below, then submit the transaction hash to credit instantly.</p>
    <table style="margin-bottom:14px">
      <thead><tr><th style="width:28%">Network</th><th>Settlement Address</th><th style="width:80px"></th></tr></thead>
      <tbody>
        <tr>
          <td><strong>Base Mainnet</strong><div class="muted">ERC-20 USDC</div></td>
          <td><code id="addrBase">${escHtml(baseAddr)}</code></td>
          <td class="num"><button type="button" class="sec sm" data-copy="addrBase">Copy</button></td>
        </tr>
        <tr>
          <td><strong>Solana Mainnet</strong><div class="muted">SPL USDC</div></td>
          <td><code id="addrSol">${escHtml(solAddr)}</code></td>
          <td class="num"><button type="button" class="sec sm" data-copy="addrSol">Copy</button></td>
        </tr>
      </tbody>
    </table>
    <div class="row" style="margin-bottom:10px">
      <div style="flex:0 0 210px">
        <label for="net">Network</label>
        <select id="net">
          <option value="base">Base Mainnet (USDC)</option>
          <option value="solana">Solana Mainnet (USDC)</option>
        </select>
      </div>
      <div style="flex:1;min-width:240px">
        <label for="txHash">Transaction Hash / Signature</label>
        <input id="txHash" class="mono" type="text" placeholder="0x... (Base) or base58 signature (Solana)" autocomplete="off" spellcheck="false" />
      </div>
    </div>
    <button type="button" class="sec" id="btnVerify">Verify &amp; Credit</button>
    <div id="txMsg" class="notice"></div>
  </section>

  <details>
    <summary>Redeem Prepaid Voucher Code</summary>
    <div style="margin-top:12px">
      <label for="voucher">Voucher Code</label>
      <div class="row">
        <input id="voucher" class="mono" type="text" placeholder="SAGE-XXXX-XXXX-XXXX" autocomplete="off" />
        <button type="button" class="sec" id="btnRedeem">Redeem</button>
      </div>
      <div id="rdMsg" class="notice"></div>
    </div>
  </details>

  <footer>
    <div>OpenAI Base URL: <code>${escHtml(origin)}/v1</code> &middot; Anthropic Base URL: <code>${escHtml(origin)}</code></div>
    <div><a href="/">&larr; Home</a> &middot; <a href="/keys">API Keys</a> &middot; <a href="/models">Models &amp; Pricing</a></div>
  </footer>
</main>
<script>
(function () {
  const $ = (id) => document.getElementById(id);
  const keyInput = $("apiKey");
  let currentKeyId = null;
  let fiatPollTimer = null;

  function loadKeyRing() {
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem("sage_api_keys") || "[]"); } catch {}
    if (!Array.isArray(arr)) arr = [];
    const legacy = (localStorage.getItem("sage_api_key") || "").trim();
    if (legacy && legacy.startsWith("sk-sage-") && !arr.some((x) => x.key === legacy)) {
      arr.unshift({ key: legacy, name: "Prepaid Key", prefix: legacy.slice(0, 12) + "****" + legacy.slice(-4) });
    }
    return arr.filter((x) => x && typeof x.key === "string" && x.key.startsWith("sk-sage-"));
  }
  function saveKeyToRing(rawKey, name, id, prefix) {
    const arr = loadKeyRing();
    const idx = arr.findIndex((x) => x.key === rawKey);
    const entry = { key: rawKey, name: name || "Prepaid Key", id: id || null, prefix: prefix || (rawKey.slice(0, 12) + "****" + rawKey.slice(-4)) };
    if (idx >= 0) arr[idx] = { ...arr[idx], ...entry };
    else arr.unshift(entry);
    localStorage.setItem("sage_api_keys", JSON.stringify(arr));
    localStorage.setItem("sage_api_key", rawKey);
    renderKeyPicker();
  }
  function renderKeyPicker() {
    const arr = loadKeyRing();
    const wrap = $("pickerWrap");
    const sel = $("keyPicker");
    if (!arr.length) { wrap.style.display = "none"; return; }
    wrap.style.display = "block";
    sel.innerHTML = "";
    arr.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.key;
      opt.textContent = (item.name || "API Key") + " (" + (item.prefix || item.key.slice(0, 12) + "...") + ")";
      sel.appendChild(opt);
    });
    const cur = keyInput.value.trim();
    if (arr.some((x) => x.key === cur)) sel.value = cur;
  }
  $("keyPicker").addEventListener("change", () => {
    keyInput.value = $("keyPicker").value;
    currentKeyId = null;
    localStorage.setItem("sage_api_key", keyInput.value);
    checkBalance(true).then(() => syncAfdianOrders(true));
  });

  const saved = localStorage.getItem("sage_api_key") || (loadKeyRing()[0]?.key || "");
  if (saved) keyInput.value = saved;
  renderKeyPicker();

  const AFDIAN_UNIT_PLAN = "7782b2eeec0c11f1bdf052540025c377";
  const AFDIAN_UNIT_SKU = "77866fd8ec0c11f1aa9552540025c377";
  function calcFiatUsd(rmb) {
    if (rmb === 8) return "1.000000";
    if (rmb === 36) return "5.000000";
    if (rmb === 72) return "10.000000";
    if (rmb === 144) return "20.000000";
    return (Math.floor((rmb / 7.6) * 1000000) / 1000000).toFixed(6);
  }
  function updateFiatPreview() {
    const raw = Math.floor(Number($("fiatRmb").value));
    if (!Number.isFinite(raw) || raw < 1 || raw > 2000) {
      $("fiatPreview").innerHTML = "Enter an integer amount between <strong>&yen;1</strong> and <strong>&yen;2000</strong>.";
      $("btnFiatPay").textContent = "Pay Now (Alipay / WeChat / PayPal)";
      return;
    }
    const usd = calcFiatUsd(raw);
    $("fiatPreview").innerHTML = "Estimated credit: <strong>$" + usd + " USDC</strong> (Min &yen;1, any integer CNY)";
    $("btnFiatPay").textContent = "Pay ¥" + raw + " Now (Alipay / WeChat / PayPal)";
  }

  const discoveredProviders = [];
  window.addEventListener("eip6963:announceProvider", (ev) => {
    if (ev?.detail?.provider) discoveredProviders.push(ev.detail.provider);
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));

  function detectEvmProvider() {
    if (discoveredProviders.length > 0) return discoveredProviders[0];
    if (window.ethereum) {
      if (Array.isArray(window.ethereum.providers) && window.ethereum.providers.length > 0) return window.ethereum.providers[0];
      return window.ethereum;
    }
    return window.phantom?.ethereum || window.okxwallet || window.coinbaseWalletExtension || null;
  }

  function showMsg(el, text, kind) {
    el.textContent = text;
    el.className = "notice show" + (kind ? " " + kind : "");
  }

  function renderStats(k) {
    $("stPrefix").textContent = k.key_prefix || "-";
    $("stBal").textContent = (k.balance_usd || "0.000000") + " USDC";
    $("stUsed").textContent = (k.used_usd || "0.000000") + " USDC";
    $("stReqs").textContent = String(k.request_count ?? 0);
    $("keyStats").style.display = "grid";
  }

  function b64EncodeJson(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64DecodeJson(b64) {
    const bin = atob(String(b64 || "").trim());
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  async function checkBalance(silent) {
    const k = keyInput.value.trim();
    if (!k) { if (!silent) showMsg($("keyMsg"), "Enter an API key or generate a new one.", "err"); return; }
    localStorage.setItem("sage_api_key", k);
    $("btnCheck").disabled = true;
    try {
      const r = await fetch("/v1/keys/me", { headers: { Authorization: "Bearer " + k } });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error?.message || d.error || "Key lookup failed");
      if (d.key?.id) currentKeyId = d.key.id;
      saveKeyToRing(k, d.key?.name, d.key?.id, d.key?.key_prefix);
      renderStats(d.key);
      if (!silent) showMsg($("keyMsg"), "Key verified. Current balance: " + d.key.balance_usd + " USDC.", "ok");
      return d.key;
    } catch (e) {
      $("keyStats").style.display = "none";
      showMsg($("keyMsg"), e.message, "err");
    } finally {
      $("btnCheck").disabled = false;
    }
  }

  $("btnCheck").addEventListener("click", async () => {
    await syncAfdianOrders(true);
    await checkBalance(false);
  });

  document.querySelectorAll("[data-amt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-amt]").forEach((b) => b.classList.remove("sel"));
      btn.classList.add("sel");
      $("wAmt").value = btn.getAttribute("data-amt");
    });
  });

  $("btnWalletPay").addEventListener("click", async () => {
    const k = keyInput.value.trim();
    const amt = Number($("wAmt").value);
    if (!k) return showMsg($("wMsg"), "Provide or generate an API key in Step 1 first.", "err");
    if (!Number.isFinite(amt) || amt < 0.1 || amt > 100) return showMsg($("wMsg"), "Amount must be between 0.10 and 100.00 USDC.", "err");
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const eth = detectEvmProvider();
    if (!eth) return showMsg($("wMsg"), "No EVM browser wallet detected in this browser. Install Phantom/MetaMask/Rabby extension, open /topup inside your mobile wallet browser, or use Step 3 direct transfer.", "err");

    $("btnWalletPay").disabled = true;
    showMsg($("wMsg"), "Requesting Base Mainnet wallet authorization...", "");
    try {
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      const from = accounts && accounts[0];
      if (!from) throw new Error("No wallet account selected");
      try {
        await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] });
      } catch (swErr) {
        if (swErr && swErr.code === 4902) {
          await eth.request({
            method: "wallet_addEthereumChain",
            params: [{ chainId: "0x2105", chainName: "Base", rpcUrls: ["https://mainnet.base.org"], nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, blockExplorerUrls: ["https://basescan.org"] }]
          });
        } else {
          throw swErr;
        }
      }

      const quoteRes = await fetch("/v1/keys/topup-x402", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + k },
        body: JSON.stringify({ amount_usd: amt })
      });
      if (quoteRes.status !== 402) {
        const errD = await quoteRes.json().catch(() => ({}));
        throw new Error(errD.error?.message || errD.error || "Unexpected server response: HTTP " + quoteRes.status);
      }
      const hdr = quoteRes.headers.get("payment-required");
      if (!hdr) throw new Error("Missing PAYMENT-REQUIRED header from server");
      const pr = b64DecodeJson(hdr);
      const req = (pr.accepts || []).find((a) => a.network === "eip155:8453" && a.scheme === "exact");
      if (!req) throw new Error("Base USDC x402 option not available");

      const nowSec = Math.floor(Date.now() / 1000);
      const validAfter = String(Math.max(0, nowSec - 600));
      const validBefore = String(nowSec + Number(req.maxTimeoutSeconds || 60));
      const rnd = new Uint8Array(32);
      crypto.getRandomValues(rnd);
      const nonce = "0x" + Array.from(rnd, (b) => b.toString(16).padStart(2, "0")).join("");

      const typedData = {
        types: {
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" }
          ],
          TransferWithAuthorization: [
            { name: "from", type: "address" },
            { name: "to", type: "address" },
            { name: "value", type: "uint256" },
            { name: "validAfter", type: "uint256" },
            { name: "validBefore", type: "uint256" },
            { name: "nonce", type: "bytes32" }
          ]
        },
        primaryType: "TransferWithAuthorization",
        domain: {
          name: req.extra?.name || "USD Coin",
          version: req.extra?.version || "2",
          chainId: 8453,
          verifyingContract: req.asset
        },
        message: { from, to: req.payTo, value: String(req.amount), validAfter, validBefore, nonce }
      };

      showMsg($("wMsg"), "Confirm the gasless USDC signature in your wallet...", "");
      const signature = await eth.request({ method: "eth_signTypedData_v4", params: [from, JSON.stringify(typedData)] });

      const paymentPayload = {
        x402Version: 2,
        resource: pr.resource,
        accepted: req,
        payload: {
          signature,
          authorization: { from, to: req.payTo, value: String(req.amount), validAfter, validBefore, nonce }
        }
      };

      showMsg($("wMsg"), "Settling on Base Mainnet...", "");
      const settleRes = await fetch("/v1/keys/topup-x402", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + k,
          "PAYMENT-SIGNATURE": b64EncodeJson(paymentPayload)
        },
        body: JSON.stringify({ amount_usd: amt })
      });
      const d = await settleRes.json().catch(() => ({}));
      if (!settleRes.ok || !d.ok) throw new Error(d.error?.message || d.error || "Settlement failed");
      showMsg($("wMsg"), "Credited " + d.credited_usd + " USDC (0 gas). New balance: " + d.new_balance_usd + " USDC.", "ok");
      await checkBalance(true);
    } catch (e) {
      showMsg($("wMsg"), e.message || "Wallet payment cancelled or failed", "err");
    } finally {
      $("btnWalletPay").disabled = false;
    }
  });

  $("btnVerify").addEventListener("click", async () => {
    const k = keyInput.value.trim();
    const tx = $("txHash").value.trim();
    const net = $("net").value;
    if (!k) return showMsg($("txMsg"), "Provide or generate an API key in Step 1 first.", "err");
    if (!tx) return showMsg($("txMsg"), "Enter the on-chain transaction hash or signature.", "err");
    $("btnVerify").disabled = true;
    showMsg($("txMsg"), "Verifying transaction on-chain...", "");
    try {
      const endpoint = net === "solana" ? "/v1/keys/topup-solana" : "/v1/keys/topup-tx";
      const payload = net === "solana" ? { signature: tx } : { tx_hash: tx };
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + k },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error?.message || d.error || "Verification failed");
      $("txHash").value = "";
      showMsg($("txMsg"), "Credited " + d.credited_usd + " USDC. New balance: " + d.new_balance_usd + " USDC.", "ok");
      await checkBalance(true);
    } catch (e) {
      showMsg($("txMsg"), e.message, "err");
    } finally {
      $("btnVerify").disabled = false;
    }
  });

  $("btnRedeem").addEventListener("click", async () => {
    const k = keyInput.value.trim();
    const code = $("voucher").value.trim();
    if (!k) return showMsg($("rdMsg"), "Provide or generate an API key in Step 1 first.", "err");
    if (!code) return showMsg($("rdMsg"), "Enter a voucher code.", "err");
    $("btnRedeem").disabled = true;
    try {
      const r = await fetch("/v1/keys/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + k },
        body: JSON.stringify({ code })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error?.message || d.error || "Redemption failed");
      $("voucher").value = "";
      showMsg($("rdMsg"), "Redeemed " + (d.credited_usd || d.amount_usd || "") + " USDC. New balance: " + (d.new_balance_usd || "") + " USDC.", "ok");
      await checkBalance(true);
    } catch (e) {
      showMsg($("rdMsg"), e.message, "err");
    } finally {
      $("btnRedeem").disabled = false;
    }
  });

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = $(btn.getAttribute("data-copy"));
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        const old = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => { btn.textContent = old; }, 1200);
      } catch {}
    });
  });

  document.querySelectorAll("[data-rmb]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-rmb]").forEach((b) => b.classList.remove("sel"));
      btn.classList.add("sel");
      $("fiatRmb").value = btn.getAttribute("data-rmb") || "36";
      updateFiatPreview();
    });
  });
  $("fiatRmb").addEventListener("input", () => {
    const v = String(Math.floor(Number($("fiatRmb").value)));
    document.querySelectorAll("[data-rmb]").forEach((b) => b.classList.toggle("sel", b.getAttribute("data-rmb") === v));
    updateFiatPreview();
  });
  updateFiatPreview();

  async function ensureKeyAndId() {
    let k = keyInput.value.trim();
    if (!k) {
      const r = await fetch("/v1/keys/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Prepaid Key" })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error?.message || d.error || "Key creation failed");
      k = d.api_key;
      currentKeyId = d.id;
      keyInput.value = k;
      saveKeyToRing(k, d.name, d.id, d.key_prefix);
      renderStats(d);
      showMsg($("keyMsg"), "New key generated and saved locally. Store it securely: " + k, "ok");
      return { apiKey: k, keyId: d.id };
    }
    if (!currentKeyId) {
      const info = await checkBalance(true);
      if (!info || !info.id) throw new Error("Unable to verify API key. Please check Step 1.");
      currentKeyId = info.id;
    }
    return { apiKey: k, keyId: currentKeyId };
  }

  async function syncAfdianOrders(silent) {
    const k = keyInput.value.trim();
    if (!k) { if (!silent) showMsg($("fiatMsg"), "Generate or enter an API key in Step 1 first.", "err"); return false; }
    try {
      const r = await fetch("/v1/keys/topup-afdian", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + k },
        body: JSON.stringify({})
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        if (!silent) showMsg($("fiatMsg"), d.error?.message || "Sync failed", "err");
        return false;
      }
      if (Number(d.synced_orders || 0) > 0) {
        showMsg($("fiatMsg"), "Payment confirmed! Credited " + d.credited_usd + " USDC. New balance: " + d.new_balance_usd + " USDC.", "ok");
        await checkBalance(true);
        return true;
      }
      if (!silent) showMsg($("fiatMsg"), "No new paid order detected yet. If you just paid, wait 3 seconds and click Sync again.", "");
      return false;
    } catch (e) {
      if (!silent) showMsg($("fiatMsg"), e.message || "Sync error", "err");
      return false;
    }
  }

  $("btnFiatPay").addEventListener("click", async () => {
    const rmb = Math.floor(Number($("fiatRmb").value));
    if (!Number.isFinite(rmb) || rmb < 1 || rmb > 2000) {
      return showMsg($("fiatMsg"), "Enter a whole CNY amount between ¥1 and ¥2000.", "err");
    }
    $("fiatRmb").value = String(rmb);
    const label = "¥" + rmb + " (~$" + Number(calcFiatUsd(rmb)).toFixed(2) + ")";
    $("btnFiatPay").disabled = true;
    // Open tab synchronously to avoid browser popup blockers
    const popup = window.open("about:blank", "_blank");
    showMsg($("fiatMsg"), "Preparing checkout for " + label + "...", "");
    try {
      const { keyId } = await ensureKeyAndId();
      const skuParam = encodeURIComponent(JSON.stringify([{ sku_id: AFDIAN_UNIT_SKU, count: rmb }]));
      const checkoutUrl =
        "https://ifdian.net/order/create?product_type=1&plan_id=" +
        encodeURIComponent(AFDIAN_UNIT_PLAN) +
        "&sku=" + skuParam +
        "&custom_order_id=" + encodeURIComponent("sage_" + keyId);

      if (popup) {
        popup.location.href = checkoutUrl;
        showMsg($("fiatMsg"), "Checkout opened in a new tab (" + label + "). Scan with Alipay / WeChat Pay / PayPal — balance will auto-credit here within ~5 seconds after payment.", "");
      } else {
        const msgEl = $("fiatMsg");
        msgEl.textContent = "";
        msgEl.className = "notice show";
        msgEl.appendChild(document.createTextNode("Checkout ready (" + label + "): "));
        const a = document.createElement("a");
        a.href = checkoutUrl;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Click here to open Alipay / WeChat / PayPal checkout →";
        msgEl.appendChild(a);
      }

      if (fiatPollTimer) clearInterval(fiatPollTimer);
      let tries = 0;
      fiatPollTimer = setInterval(async () => {
        tries++;
        const done = await syncAfdianOrders(true);
        if (done || tries >= 45) {
          clearInterval(fiatPollTimer);
          fiatPollTimer = null;
        }
      }, 4000);
    } catch (e) {
      if (popup) try { popup.close(); } catch {}
      showMsg($("fiatMsg"), e.message || "Unable to open checkout", "err");
    } finally {
      $("btnFiatPay").disabled = false;
    }
  });

  $("btnFiatSync").addEventListener("click", async () => {
    $("btnFiatSync").disabled = true;
    showMsg($("fiatMsg"), "Checking Afdian for your paid order...", "");
    await syncAfdianOrders(false);
    $("btnFiatSync").disabled = false;
  });

  $("btnFiatClaim").addEventListener("click", async () => {
    const orderNo = $("afdianOrderNo").value.trim();
    if (!orderNo) return showMsg($("fiatMsg"), "Enter your Afdian order number.", "err");
    $("btnFiatClaim").disabled = true;
    showMsg($("fiatMsg"), "Verifying Afdian order...", "");
    try {
      const { apiKey } = await ensureKeyAndId();
      const r = await fetch("/v1/keys/topup-afdian", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
        body: JSON.stringify({ out_trade_no: orderNo })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error?.message || "Order verification failed");
      $("afdianOrderNo").value = "";
      if (d.already_credited) {
        showMsg($("fiatMsg"), "Order already credited. Current balance: " + d.new_balance_usd + " USDC.", "ok");
      } else {
        showMsg($("fiatMsg"), "Credited " + d.credited_usd + " USDC. New balance: " + d.new_balance_usd + " USDC.", "ok");
      }
      await checkBalance(true);
    } catch (e) {
      showMsg($("fiatMsg"), e.message || "Claim failed", "err");
    } finally {
      $("btnFiatClaim").disabled = false;
    }
  });

  keyInput.addEventListener("input", () => { currentKeyId = null; });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && keyInput.value.trim()) {
      syncAfdianOrders(true);
    }
  });

  if (saved) {
    checkBalance(true).then(() => syncAfdianOrders(true));
  }
})();
</script>
</body>
</html>`;
}
