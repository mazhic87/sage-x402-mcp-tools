// Minimal, formal English-only API reference (GET /, zero JS) & Prepaid Top-Up console (GET /topup).
// Zero external dependencies, zero third-party fetches, minimal attack surface.

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:#fdfbf4;color:#1c1917;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14.5px;line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:#1c1917;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#d6c7a1}
a:hover{text-decoration-color:#9a6b16}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12.5px}
code{background:#faf6e8;border:1px solid #eae0c8;border-radius:4px;padding:2px 6px;color:#1c1917}
pre{margin:0;background:#fff;border:1px solid #eae0c8;border-radius:8px;padding:16px 18px;overflow-x:auto;line-height:1.55;color:#1c1917;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
header{border-top:3px solid #d4a94e;border-bottom:1px solid #ebe2cc;background:#fff}
.nav{max-width:980px;margin:0 auto;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.brand{font-weight:600;font-size:16px;letter-spacing:-0.015em;text-decoration:none;color:#1c1917}
.links{display:flex;gap:22px;font-size:13.5px;flex-wrap:wrap}
.links a{text-decoration:none;color:#57534e}
.links a:hover,.links a.active{color:#1c1917;font-weight:600}
main{max-width:980px;margin:0 auto;padding:44px 24px 72px}
main.narrow{max-width:760px}
h1{margin:0 0 10px;font-size:28px;font-weight:600;letter-spacing:-0.025em;color:#1c1917}
h2{margin:40px 0 14px;font-size:16px;font-weight:600;color:#1c1917;letter-spacing:-0.01em}
h3{margin:0 0 10px;font-size:14px;font-weight:600;color:#1c1917}
p.lead{margin:0 0 24px;color:#57534e;font-size:15px;max-width:740px}
.meta{display:flex;flex-wrap:wrap;gap:10px 26px;padding:14px 18px;background:#fff;border:1px solid #eae0c8;border-radius:8px;font-size:13px;color:#57534e;margin-bottom:32px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
.meta strong{color:#1c1917;font-weight:600}
table{width:100%;border-collapse:separate;border-spacing:0;background:#fff;border:1px solid #eae0c8;border-radius:8px;overflow:hidden;font-size:13.5px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
th{background:#faf5e4;color:#57534e;font-weight:600;text-align:left;padding:11px 16px;border-bottom:1px solid #eae0c8;font-size:11.5px;text-transform:uppercase;letter-spacing:0.04em}
td{padding:12px 16px;border-bottom:1px solid #f4efe0;vertical-align:top;color:#1c1917}
tr:last-child td{border-bottom:none}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;font-weight:500}
.muted{color:#78716c;font-size:12.5px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px}
.card{border:1px solid #eae0c8;border-radius:8px;padding:22px 24px;background:#fff;margin-bottom:18px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
label{display:block;font-size:12.5px;font-weight:500;color:#44403c;margin-bottom:6px}
input,select{width:100%;padding:9px 12px;border:1px solid #dfd3b5;border-radius:6px;font-size:13.5px;color:#1c1917;background:#fffdf8;font-family:inherit}
input.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
input:focus,select:focus{outline:none;border-color:#b5852a;background:#fff;box-shadow:0 0 0 2px rgba(181,133,42,0.14)}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.row input,.row select{flex:1;min-width:180px}
.presets{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.presets button{padding:6px 13px;font-size:12.5px;background:#fffdf8;color:#1c1917;border-color:#dfd3b5}
.presets button.sel,.presets button:hover{border-color:#b5852a;background:#fbf2d4;color:#1c1917;font-weight:600}
button{padding:9px 16px;border-radius:6px;font-size:13px;font-weight:500;cursor:pointer;border:1px solid #1c1917;background:#1c1917;color:#fffdf7;white-space:nowrap}
button:hover{background:#292524}
button.sec{background:#fff;color:#1c1917;border-color:#dfd3b5}
button.sec:hover{border-color:#b5852a;background:#faf5e4}
button.sm{padding:5px 10px;font-size:12px}
button:disabled{opacity:0.55;cursor:not-allowed}
.notice{margin-top:12px;padding:11px 14px;border-radius:6px;font-size:13px;border:1px solid #eae0c8;background:#faf6e8;color:#1c1917;display:none}
.notice.show{display:block}
.notice.ok{border-color:#bbf7d0;background:#f0fdf4;color:#166534}
.notice.err{border-color:#fecaca;background:#fef2f2;color:#991b1b}
.kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px;margin-top:16px;padding-top:16px;border-top:1px solid #efe7d4}
.kv div span{display:block;font-size:11.5px;color:#78716c;text-transform:uppercase;letter-spacing:0.04em}
.kv div strong{display:block;margin-top:3px;font-size:14.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#1c1917}
details{border:1px solid #eae0c8;border-radius:8px;padding:14px 18px;margin-top:18px;background:#fff}
summary{cursor:pointer;font-size:13px;font-weight:500;color:#57534e}
footer{margin-top:52px;padding-top:22px;border-top:1px solid #eae0c8;font-size:12.5px;color:#78716c;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
`.trim();

export function buildRobotsTxt(origin) {
  return ["User-agent: *", "Allow: /", "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
}

export function buildSitemapXml(origin, activeRoutes) {
  const urls = [
    { loc: `${origin}/`, priority: "1.0" },
    { loc: `${origin}/topup`, priority: "0.9" },
    { loc: `${origin}/llms.txt`, priority: "0.9" },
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

function renderHeader(active) {
  return `<header><nav class="nav">
  <a class="brand" href="/">Sage AI</a>
  <div class="links">
    <a href="/"${active === "home" ? ' class="active"' : ""}>API &amp; Pricing</a>
    <a href="/topup"${active === "topup" ? ' class="active"' : ""}>API Key &amp; Top-Up</a>
    <a href="/llms.txt">llms.txt</a>
    <a href="/openapi.json">OpenAPI</a>
  </div>
</nav></header>`;
}

export async function renderLandingHtml(origin, env, activeRoutes, networks) {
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
  <title>Sage AI — Frontier LLM &amp; x402 API Gateway</title>
  <meta name="description" content="Direct pay-per-call x402 and prepaid API gateway for full-strength Claude 5.5, GPT-6.2, Gemini 4, Solana, and Polymarket data. Settle in Base or Solana USDC." />
  <link rel="canonical" href="${escHtml(origin)}/" />
  <style>${BASE_CSS}</style>
</head>
<body>
${renderHeader("home")}
<main>
  <h1>Frontier LLM &amp; x402 API Gateway</h1>
  <p class="lead">Direct pay-per-call access to full-strength Anthropic Claude 5.5, OpenAI GPT-6.2, and Google Gemini 4 alongside real-time Solana and prediction market endpoints. Settle per request via x402 or use a prepaid API key with Base or Solana USDC.</p>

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

  <h2>Quickstart</h2>
  <div class="grid2">
    <div>
      <h3>1. Claude Code / Cursor / Cline (<a href="https://github.com/mazhic87/x402-llm-proxy">x402-llm-proxy</a>)</h3>
      <pre>${escHtml(proxySnippet)}</pre>
    </div>
    <div>
      <h3>2. Direct x402 or Prepaid Key (<a href="/topup">Top-Up</a>)</h3>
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
    <div><a href="/health">/health</a> &middot; <a href="/?format=json">JSON</a> &middot; <a href="/.well-known/x402">x402</a> &middot; <a href="/.well-known/mcp.json">MCP</a></div>
  </footer>
</main>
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
  <title>API Key &amp; USDC Top-Up — Sage AI</title>
  <meta name="description" content="Generate a prepaid Sage AI API key and fund it via instant 0-gas browser wallet x402 signature or Base/Solana USDC transfer." />
  <link rel="canonical" href="${escHtml(origin)}/topup" />
  <style>${BASE_CSS}</style>
</head>
<body>
${renderHeader("topup")}
<main class="narrow">
  <h1>API Key &amp; USDC Top-Up</h1>
  <p class="lead">Fund a prepaid key for native streaming and zero signature latency. Pay-per-call x402 agents (<a href="https://github.com/mazhic87/x402-llm-proxy"><code>npx x402-llm-proxy</code></a>) do not require pre-funding.</p>

  <section class="card">
    <h3>1. API Key</h3>
    <label for="apiKey">Prepaid Key (<code>sk-sage-...</code>)</label>
    <div class="row">
      <input id="apiKey" class="mono" type="text" placeholder="sk-sage-..." autocomplete="off" spellcheck="false" />
      <button type="button" class="sec" id="btnCheck">Check Balance</button>
      <button type="button" id="btnCreate">Generate New Key</button>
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
    <h3>2. Instant Top-Up &mdash; 0-Gas Browser Wallet (Base USDC)</h3>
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
    <h3>3. Direct Transfer &mdash; Exchange or Solana / Base Wallet (Min. 0.10 USDC)</h3>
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
    <div><a href="/">&larr; Back to API &amp; Pricing</a></div>
  </footer>
</main>
<script>
(function () {
  const $ = (id) => document.getElementById(id);
  const keyInput = $("apiKey");
  const saved = localStorage.getItem("sage_api_key");
  if (saved) keyInput.value = saved;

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
      renderStats(d.key);
      if (!silent) showMsg($("keyMsg"), "Key verified. Current balance: " + d.key.balance_usd + " USDC.", "ok");
    } catch (e) {
      $("keyStats").style.display = "none";
      showMsg($("keyMsg"), e.message, "err");
    } finally {
      $("btnCheck").disabled = false;
    }
  }

  $("btnCreate").addEventListener("click", async () => {
    $("btnCreate").disabled = true;
    try {
      const r = await fetch("/v1/keys/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Prepaid Key" })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error?.message || d.error || "Key creation failed");
      keyInput.value = d.api_key;
      localStorage.setItem("sage_api_key", d.api_key);
      renderStats(d);
      showMsg($("keyMsg"), "New key generated and saved locally. Store it securely: " + d.api_key, "ok");
    } catch (e) {
      showMsg($("keyMsg"), e.message, "err");
    } finally {
      $("btnCreate").disabled = false;
    }
  });

  $("btnCheck").addEventListener("click", () => checkBalance(false));

  document.querySelectorAll("[data-amt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-amt]").forEach((b) => b.classList.remove("sel"));
      btn.classList.add("sel");
      $("wAmt").value = btn.getAttribute("data-amt");
    });
  });

  const discoveredProviders = [];
  window.addEventListener("eip6963:announceProvider", (ev) => {
    if (ev?.detail?.provider) discoveredProviders.push(ev.detail.provider);
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));

  function detectEvmProvider() {
    if (discoveredProviders.length > 0) return discoveredProviders[0];
    if (window.ethereum) {
      if (Array.isArray(window.ethereum.providers) && window.ethereum.providers.length > 0) {
        return window.ethereum.providers[0];
      }
      return window.ethereum;
    }
    if (window.phantom?.ethereum) return window.phantom.ethereum;
    if (window.okxwallet) return window.okxwallet;
    if (window.coinbaseWalletExtension) return window.coinbaseWalletExtension;
    return null;
  }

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

  if (saved) checkBalance(true);
})();
</script>
</body>
</html>`;
}
