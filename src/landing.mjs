// Bilingual (ZH / EN) Dual-Mode Portal: Plain-Language Chat Mode + Developer API Mode + 0-Gas Base USDC Wallet Pay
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
  return ["User-agent: *", "Allow: /", "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
}

export function buildSitemapXml(origin, activeRoutes) {
  const urls = [
    { loc: `${origin}/`, priority: "1.0" },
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
  const safeOriginJson = JSON.stringify(origin).replace(/</g, "\\u003c");

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: serviceName,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web Chat, HTTP x402, Remote MCP",
    softwareVersion: version,
    url: origin,
    image: ICON_URL,
    description: `${count} pay-per-call AI, crypto safety, DEX arbitrage & live web search tools with bilingual Chat Mode and Developer API Mode settled in Base USDC.`,
    offers: { "@type": "AggregateOffer", priceCurrency: "USD", lowPrice: "0.002", highPrice: "0.050", offerCount: count },
  }).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sage AI &amp; x402 Tools — Chat or API · ${count} Pay-Per-Call Tools (Base USDC)</title>
  <meta name="description" content="No signup, no subscription. Chat like a regular user or call via API/MCP: honeypot &amp; rug-pull check ($0.015), DEX arbitrage ($0.010), live web search, 550B AI, image gen &amp; voice transcription." />
  <link rel="canonical" href="${escHtml(origin)}/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Sage AI &amp; x402 Tools — Plain Chat Mode + Developer API (${count} Tools)" />
  <meta property="og:description" content="Check token rugs, scan DEX spreads, search the live web, generate images &amp; ask 550B AI — pay pennies per call with zero accounts." />
  <meta property="og:url" content="${escHtml(origin)}/" />
  <meta property="og:image" content="${ICON_URL}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Sage AI &amp; x402 Tools" />
  <meta name="twitter:image" content="${ICON_URL}" />
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    :root {
      --bg: #060a12;
      --panel: #0d1422;
      --panel-2: #111c30;
      --border: rgba(148, 163, 184, 0.16);
      --border-hi: rgba(56, 189, 248, 0.48);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --cyan: #38bdf8;
      --green: #10b981;
      --amber: #f59e0b;
      --red: #ef4444;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0; font-family: var(--sans); color: var(--text); line-height: 1.58;
      background:
        radial-gradient(920px 480px at 14% -4%, rgba(37, 99, 235, 0.25), transparent 60%),
        radial-gradient(760px 420px at 88% 4%, rgba(16, 185, 129, 0.16), transparent 55%),
        var(--bg);
    }
    a { color: var(--cyan); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .wrap { max-width: 1120px; margin: 0 auto; padding: 0 18px; }
    nav {
      position: sticky; top: 0; z-index: 40; backdrop-filter: blur(14px);
      background: rgba(6, 10, 18, 0.86); border-bottom: 1px solid var(--border);
    }
    .nav-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 0; }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; color: #fff; font-size: 15px; }
    .brand img { width: 32px; height: 32px; border-radius: 8px; object-fit: cover; border: 1px solid var(--border); }
    .nav-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .lang-switch {
      display: inline-flex; background: var(--panel); border: 1px solid var(--border);
      border-radius: 999px; padding: 2px; gap: 2px;
    }
    .lang-btn {
      border: none; background: transparent; color: var(--muted); font-size: 12.5px; font-weight: 700;
      padding: 5px 11px; border-radius: 999px; cursor: pointer;
    }
    .lang-btn.active { background: #2563eb; color: #fff; }
    .wallet-btn {
      display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600;
      padding: 6px 12px; border-radius: 999px; border: 1px solid rgba(16, 185, 129, 0.42);
      background: rgba(16, 185, 129, 0.12); color: #a7f3d0; cursor: pointer;
    }
    .wallet-btn:hover { background: rgba(16, 185, 129, 0.22); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); box-shadow: 0 0 8px var(--green); }
    .hero { padding: 38px 0 20px; text-align: center; }
    .badges { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .badge {
      font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px;
      background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.28); color: #bae6fd;
    }
    .badge.green { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.36); color: #a7f3d0; }
    h1 { font-size: clamp(28px, 4.4vw, 46px); line-height: 1.16; margin: 0 auto 12px; max-width: 24ch; letter-spacing: -0.02em; }
    .grad { background: linear-gradient(95deg, #ffffff 10%, #7dd3fc 56%, #34d399 100%); -webkit-background-clip: text; color: transparent; }
    .lead { font-size: 16px; color: var(--muted); max-width: 64ch; margin: 0 auto 22px; }
    .mode-bar {
      display: inline-flex; padding: 5px; border-radius: 14px;
      background: var(--panel); border: 1px solid var(--border); gap: 6px; margin-bottom: 22px;
    }
    .mode-btn {
      border: none; background: transparent; color: var(--muted); font-size: 14.5px; font-weight: 700;
      padding: 10px 20px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px;
    }
    .mode-btn.active { background: linear-gradient(135deg, #2563eb, #0284c7); color: #fff; box-shadow: 0 4px 18px rgba(37, 99, 235, 0.35); }
    .card { background: rgba(13, 20, 34, 0.94); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
    .hidden { display: none !important; }
    /* Chat Mode */
    .chat-shell { max-width: 920px; margin: 0 auto; text-align: left; }
    .chat-head {
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
      padding: 14px 18px; border-bottom: 1px solid var(--border); background: rgba(17, 28, 48, 0.72);
    }
    .chat-title { font-weight: 700; font-size: 15px; }
    .chat-sub { font-size: 12.5px; color: var(--muted); }
    .chat-log {
      padding: 18px; max-height: 520px; min-height: 300px; overflow-y: auto;
      display: flex; flex-direction: column; gap: 14px;
    }
    .msg { max-width: 92%; padding: 12px 15px; border-radius: 14px; font-size: 14.5px; }
    .msg.user { align-self: flex-end; background: linear-gradient(135deg, #1d4ed8, #0369a1); color: #fff; border-bottom-right-radius: 4px; }
    .msg.bot { align-self: flex-start; background: #101a2d; border: 1px solid var(--border); color: var(--text); border-bottom-left-radius: 4px; width: 100%; }
    .vcard {
      margin-top: 10px; background: #080f1d; border: 1px solid var(--border); border-radius: 12px; padding: 14px;
    }
    .vcard-top { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
    .pill-safe { background: rgba(16, 185, 129, 0.16); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.45); padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 12.5px; }
    .pill-warn { background: rgba(245, 158, 11, 0.16); color: #fcd34d; border: 1px solid rgba(245, 158, 11, 0.45); padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 12.5px; }
    .pill-bad { background: rgba(239, 68, 68, 0.18); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 12.5px; }
    .kv-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px; margin-top: 8px; }
    .kv { background: rgba(17, 28, 48, 0.72); border: 1px solid var(--border); border-radius: 9px; padding: 8px 10px; }
    .kv small { display: block; font-size: 11.5px; color: var(--muted); }
    .kv b { font-size: 14px; color: #fff; }
    .msg-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; align-items: center; }
    .btn {
      display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13.5px;
      padding: 8px 14px; border-radius: 10px; border: 1px solid var(--border);
      background: var(--panel-2); color: #fff; cursor: pointer;
    }
    .btn:hover { border-color: var(--border-hi); text-decoration: none; }
    .btn.primary { background: linear-gradient(135deg, #2563eb, #0284c7); border-color: rgba(125, 211, 252, 0.4); }
    .btn.emerald { background: rgba(16, 185, 129, 0.16); border-color: rgba(16, 185, 129, 0.45); color: #a7f3d0; }
    .btn.sm { font-size: 12.5px; padding: 6px 11px; }
    details.raw-json { margin-top: 10px; }
    details.raw-json summary { cursor: pointer; font-size: 12px; color: var(--muted); }
    details.raw-json pre { margin: 8px 0 0; padding: 10px; background: #050911; border-radius: 8px; font-size: 12px; max-height: 220px; overflow: auto; }
    .chips { display: flex; flex-wrap: wrap; gap: 7px; padding: 12px 18px 0; border-top: 1px solid var(--border); background: rgba(13, 20, 34, 0.96); }
    .chip {
      font-size: 12.5px; padding: 6px 11px; border-radius: 999px; border: 1px solid var(--border);
      background: #101b30; color: #cbd5e1; cursor: pointer;
    }
    .chip:hover { border-color: var(--cyan); color: #fff; }
    .chat-input-row { display: flex; gap: 10px; padding: 12px 18px 16px; background: rgba(13, 20, 34, 0.96); }
    .chat-input-row input {
      flex: 1; background: #060b14; color: #fff; border: 1px solid var(--border);
      border-radius: 12px; padding: 12px 14px; font-size: 14.5px; font-family: var(--sans);
    }
    .chat-input-row input:focus { outline: none; border-color: var(--cyan); }
    /* Simple 3-card explainer */
    .story-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 28px; text-align: left; }
    @media (max-width: 820px) { .story-grid { grid-template-columns: 1fr; } }
    .story-card { padding: 18px; }
    .story-card h3 { margin: 0 0 8px; font-size: 16.5px; }
    .story-card p { margin: 0; font-size: 13.8px; color: var(--muted); }
    /* API Mode */
    .api-grid { display: grid; grid-template-columns: 0.95fr 1.05fr; gap: 0; text-align: left; }
    @media (max-width: 860px) { .api-grid { grid-template-columns: 1fr; } }
    .api-left { padding: 18px; }
    .api-right { border-left: 1px solid var(--border); display: flex; flex-direction: column; }
    @media (max-width: 860px) { .api-right { border-left: none; border-top: 1px solid var(--border); } }
    label { display: block; font-size: 12.5px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px; }
    select, textarea, input[type="search"] {
      width: 100%; background: #070d18; color: #fff; border: 1px solid var(--border);
      border-radius: 10px; padding: 10px 12px; font-family: var(--mono); font-size: 13px;
    }
    textarea { min-height: 118px; resize: vertical; }
    pre { margin: 0; font-family: var(--mono); font-size: 12.5px; line-height: 1.55; color: #dbeafe; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
    .out-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--border); background: rgba(17, 28, 48, 0.72); font-family: var(--mono); font-size: 12.5px; color: var(--muted); }
    #api-out { padding: 16px; max-height: 360px; overflow: auto; }
    .tabs { display: flex; border-bottom: 1px solid var(--border); background: rgba(17, 28, 48, 0.72); }
    .tab { flex: 1; padding: 10px; background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--muted); font-weight: 600; font-size: 13px; cursor: pointer; }
    .tab.active { color: #fff; border-bottom-color: var(--cyan); background: rgba(56, 189, 248, 0.08); }
    .code-wrap { position: relative; padding: 16px; text-align: left; }
    .copy-btn { position: absolute; top: 12px; right: 12px; font-size: 12px; font-weight: 600; padding: 5px 10px; border-radius: 8px; border: 1px solid var(--border); background: #162238; color: #e2e8f0; cursor: pointer; }
    section { padding: 28px 0; }
    h2 { font-size: 22px; margin: 0 0 8px; }
    .sub { color: var(--muted); margin: 0 0 18px; font-size: 14px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 14px; }
    .pills { display: flex; flex-wrap: wrap; gap: 7px; }
    .pill { padding: 6px 12px; border-radius: 999px; font-size: 12.5px; font-weight: 600; border: 1px solid var(--border); background: var(--panel); color: var(--muted); cursor: pointer; }
    .pill.active { background: rgba(56, 189, 248, 0.14); border-color: var(--cyan); color: #fff; }
    .tool-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(305px, 1fr)); gap: 13px; }
    .tool-card { background: rgba(13, 20, 34, 0.92); border: 1px solid var(--border); border-radius: 13px; padding: 15px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
    .tool-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .tool-title { font-weight: 700; font-size: 14.5px; color: #fff; }
    .price-tag { font-family: var(--mono); font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 8px; background: rgba(37, 99, 235, 0.18); border: 1px solid rgba(56, 189, 248, 0.35); color: #bae6fd; white-space: nowrap; }
    .tool-desc { font-size: 13px; color: var(--muted); margin: 0; }
    footer { margin-top: 28px; padding: 26px 0 42px; border-top: 1px solid var(--border); color: var(--muted); font-size: 13px; }
    .foot-links { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; font-family: var(--mono); font-size: 12px; }
  </style>
</head>
<body>
  <nav>
    <div class="wrap nav-inner">
      <a class="brand" href="#top">
        <img src="${ICON_URL}" alt="Sage AI Logo" />
        <span data-i18n="brand">Sage AI 工具箱</span>
      </a>
      <div class="nav-right">
        <div class="lang-switch" role="group" aria-label="Language">
          <button class="lang-btn" id="lang-zh">中文</button>
          <button class="lang-btn" id="lang-en">EN</button>
        </div>
        <button class="wallet-btn" id="btn-wallet"><span class="dot"></span><span id="wallet-label">连接钱包 (0 Gas)</span></button>
      </div>
    </div>
  </nav>

  <main id="top" class="wrap">
    <section class="hero">
      <div class="badges">
        <span class="badge green" data-i18n="badge1">免注册 · 零月费 · 按次只花几分钱</span>
        <span class="badge" data-i18n="badge2">Glama A 级认证 (4.2/5.0)</span>
        <span class="badge" data-i18n="badge3">22 项 AI 与链上安全工具</span>
      </div>
      <h1><span class="grad" data-i18n="heroTitle">像聊天一样防貔貅、找套利、用顶级 AI</span></h1>
      <p class="lead" data-i18n="heroLead">不会写代码也能直接用！支持普通人自然语言聊天与开发者 API / MCP 一键接入；先免费看示例，需要实时数据时按次仅需 $0.002–$0.05 Base USDC（0 Gas 签名，失败不扣费）。</p>

      <div class="mode-bar" role="tablist">
        <button class="mode-btn active" id="mode-chat-btn">💬 <span data-i18n="tabChat">普通人聊天模式</span></button>
        <button class="mode-btn" id="mode-api-btn">⚡ <span data-i18n="tabApi">开发者 API / MCP 模式</span></button>
      </div>

      <!-- MODE 1: ORDINARY PERSON CHAT MODE -->
      <div id="panel-chat" class="card chat-shell">
        <div class="chat-head">
          <div>
            <div class="chat-title" data-i18n="chatTitle">AI 智能助手（直接打字或点下方快捷问题）</div>
            <div class="chat-sub" data-i18n="chatSub">支持中英文对话 · 免费看可视化体检卡片 · 连上 Phantom / MetaMask 可 0 Gas 一键查最新实时结果</div>
          </div>
          <button class="btn sm" id="btn-clear-chat" data-i18n="clearChat">清空对话</button>
        </div>
        <div class="chat-log" id="chat-log"></div>
        <div class="chips" id="chat-chips"></div>
        <form class="chat-input-row" id="chat-form">
          <input id="chat-input" type="text" autocomplete="off" placeholder="输入代币合约地址查防骗，或直接问：查套利 / 搜新闻 / 550B 推理 / 画图..." />
          <button class="btn primary" type="submit" data-i18n="sendBtn">发送</button>
        </form>
      </div>

      <!-- MODE 2: DEVELOPER API / MCP MODE -->
      <div id="panel-api" class="hidden">
        <div class="card api-grid" style="margin-bottom:18px;">
          <div class="api-left">
            <label for="api-route" data-i18n="apiStep1">1. 选择接口（共 22 个付费接口）</label>
            <select id="api-route"></select>
            <div style="margin-top:12px;">
              <label for="api-body" data-i18n="apiStep2">2. JSON 请求参数</label>
              <textarea id="api-body" spellcheck="false"></textarea>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:9px;margin-top:14px;">
              <button class="btn primary" id="api-btn-sample" data-i18n="btnSample">免费看示例 ($0)</button>
              <button class="btn" id="api-btn-quote" data-i18n="btnQuote">查实时 402 报价</button>
              <button class="btn emerald" id="api-btn-pay" data-i18n="btnPayLive">连钱包实测付费调用 (0 Gas)</button>
            </div>
          </div>
          <div class="api-right">
            <div class="out-head">
              <span id="api-meta">Ready</span>
              <span id="api-status">IDLE</span>
            </div>
            <pre id="api-out">// Click a button on the left to inspect free /sample, 402 quote, or pay live with Base USDC.</pre>
          </div>
        </div>

        <div class="card">
          <div class="tabs">
            <button class="tab active" data-snip="mcp">Remote MCP (Claude / Cursor / OpenClaw)</button>
            <button class="tab" data-snip="cli">Zero-Install CLI / Skill</button>
            <button class="tab" data-snip="sdk">Trading Bot SDK (Node)</button>
            <button class="tab" data-snip="curl">cURL</button>
          </div>
          <div class="code-wrap">
            <button class="copy-btn" id="copy-snip">Copy</button>
            <pre id="snip-code"></pre>
          </div>
        </div>
      </div>

      <div class="story-grid">
        <div class="card story-card">
          <h3 data-i18n="s1Title">🛡️ 买币前防貔貅、防高税跑路</h3>
          <p data-i18n="s1Desc">把代币合约地址发到聊天框，4 大安全引擎 0.8 秒内联合体检，直接给出绿灯/黄灯/红灯结论和买卖税率，每次仅需 $0.015。</p>
        </div>
        <div class="card story-card">
          <h3 data-i18n="s2Title">🤖 免办海外卡，按次用顶级 AI</h3>
          <p data-i18n="s2Desc">不用买月卡、不用申请 API Key，按次使用实时联网搜索（Tavily/Exa）、550B 推理模型、OCR 识图、FLUX.1 画图与 Whisper 语音转文字。</p>
        </div>
        <div class="card story-card">
          <h3 data-i18n="s3Title">🔒 成功才扣费，0 Gas 链下签名</h3>
          <p data-i18n="s3Desc">基于开放协议 HTTP x402（Base 链 USDC），钱包无需 ETH 矿工费；参数填错返回 400 绝对不扣钱，仅在返回有效结果后才结算。</p>
        </div>
      </div>
    </section>

    <section id="catalog">
      <h2 data-i18n="catTitle">全部 22 项在线工具价目表</h2>
      <p class="sub" data-i18n="catSub">点击任意卡片即可立即在“聊天模式”或“API 模式”中免费预览示例，或用 Base USDC 实时调用。</p>
      <div class="filter-bar">
        <div class="pills" id="cat-pills">
          <button class="pill active" data-group="all" data-i18n="fAll">全部 (${count})</button>
          <button class="pill" data-group="defi" data-i18n="fDefi">币圈安全与套利</button>
          <button class="pill" data-group="search" data-i18n="fSearch">实时联网搜索</button>
          <button class="pill" data-group="ai" data-i18n="fAi">AI 大模型与绘图</button>
          <button class="pill" data-group="dev" data-i18n="fDev">网站体检与工具</button>
        </div>
        <input type="search" id="tool-search" placeholder="搜索功能 / keyword..." style="max-width:260px;" />
      </div>
      <div class="tool-grid" id="tool-grid"></div>
    </section>

    <footer>
      <div><strong>${escHtml(serviceName)}</strong> (v${escHtml(version)}) · Base USDC Recipient: <code>${escHtml(payTo)}</code></div>
      <div class="foot-links">
        <a href="/mcp">/mcp</a>
        <a href="/.well-known/x402">/.well-known/x402</a>
        <a href="/openapi.json">/openapi.json</a>
        <a href="/llms.txt">/llms.txt</a>
        <a href="/health">/health</a>
        <a href="/?format=json">/?format=json</a>
        <a href="${GLAMA_URL}" target="_blank" rel="noopener">Glama Verified (A)</a>
        <a href="${CLI_REPO}" target="_blank" rel="noopener">CLI &amp; Skill</a>
        <a href="${SERVER_REPO}" target="_blank" rel="noopener">GitHub</a>
      </div>
    </footer>
  </main>

  <script>
    const API_BASE = ${safeOriginJson};
    const ROUTES = ${safeRoutesJson};

    const ZH_ROUTE_META = {
      "/v1/security/pre-trade-audit": ["买币前防貔貅/跑路体检", "4 引擎联合检测蜜罐、高额买卖税、合约权限与池子深度，秒出红绿灯结论"],
      "/v1/defi/base-dex-arb": ["跨所套利差价雷达", "对比 Aerodrome / Uniswap / PancakeSwap / Raydium 实时池子价差与热门池"],
      "/v1/crypto/token-intel": ["代币行情与流动性速查", "秒查任意链代币实时价格、流动性、24h 成交量与买卖单比例"],
      "/v1/crypto/funding-arb": ["合约资金费率套利扫描", "扫描 Hyperliquid 150+ 永续合约年化费率与多空拥挤信号"],
      "/v1/crypto/market-pulse": ["加密大盘恐慌指数与 TVL", "一键汇总今日恐慌贪婪指数、主流币行情与全链 DeFi 锁仓榜"],
      "/v1/crypto/wallet-profile": ["5 链 EVM 钱包资产透视", "并行查询 Base/以太坊/ARB/OP/Polygon 余额、USDC 与链上活跃度"],
      "/v1/search/web-live": ["Tavily 实时联网与新闻搜索", "免 API Key 实时搜索最新网页与突发新闻，附 AI 摘要"],
      "/v1/search/deep-research": ["多源深度网页调研", "Tavily 高级深度抓取最多 10 篇长文摘录，适合写研报"],
      "/v1/search/exa-neural": ["Exa 语义搜索（论文/GitHub）", "按语义精准查找论文、公司官网、GitHub 项目与研究资料"],
      "/v1/search/exa-similar": ["竞品网站智能发现", "输入任意网站 URL，自动找出同类竞品与相似产品"],
      "/v1/ai/nemotron-550b": ["Nemotron 550B 深度推理大模型", "免注册按次调用超大规模 550B 推理模型，支持复杂问答"],
      "/v1/ai/reasoning-120b": ["GPT-OSS 120B 思维链推理", "支持低/中/高思考深度与结构化 JSON 输出"],
      "/v1/ai/vision-analyze": ["AI 看图识字 / OCR / 图表解析", "输入图片链接，自动提取文字、表格、K线图表与界面内容"],
      "/v1/gpu/flux-image": ["FLUX.1 极速 AI 画图", "输入画面描述，边缘 GPU 秒出高清 JPEG 图像"],
      "/v1/gpu/audio-transcribe": ["Whisper 语音转文字/翻译", "输入音频链接，边缘 GPU 自动高精度转写或翻成英文"],
      "/v1/ai/code-security-review": ["代码与智能合约安全审计", "Qwen 32B 扫描漏洞并给出 CWE 编号与精确修复方案"],
      "/v1/ai/web-research-brief": ["网页一键提炼核心简报", "抓取任意网页并用 70B 大模型输出事实清单与重点总结"],
      "/v1/ai/token-verdict": ["AI 代币多维度交易研判", "结合链上实时订单流与大模型输出结构化买卖风险评估"],
      "/v1/web/merchant-risk": ["商户网站可信度背调（KYB）", "查域名年龄、邮箱防伪、HTTPS 安全与隐私条款并打 0-100 分"],
      "/v1/web/extract": ["网页转干净 Markdown", "去广告提取任意网页正文、标题大纲与全部链接"],
      "/v1/web/dns-audit": ["域名 DNS 与安全头体检", "实时查 DNS 解析、安全响应头与 AI 爬虫友好度"],
      "/v1/dev/deterministic-tools": ["零幻觉开发工具箱", "精准算 Cron 下次运行时间、JSON 对比、JWT 解码与版本号排序"]
    };

    const I18N = {
      zh: {
        brand: "Sage AI 工具箱",
        badge1: "免注册 · 零月费 · 按次只花几分钱",
        badge2: "Glama A 级认证 (4.2/5.0)",
        badge3: ROUTES.length + " 项 AI 与链上安全工具",
        heroTitle: "像聊天一样防貔貅、找套利、用顶级 AI",
        heroLead: "不会写代码也能直接用！支持普通人自然语言聊天与开发者 API / MCP 一键接入；先免费看示例，需要实时数据时按次仅需 $0.002–$0.05 Base USDC（0 Gas 签名，失败不扣费）。",
        tabChat: "普通人聊天模式",
        tabApi: "开发者 API / MCP 模式",
        chatTitle: "AI 智能助手（直接打字或点下方快捷问题）",
        chatSub: "支持中英文对话 · 免费看可视化体检卡片 · 连上 Phantom / MetaMask 可 0 Gas 一键查最新实时结果",
        clearChat: "清空对话",
        sendBtn: "发送",
        placeholder: "贴一个代币地址查是不是貔貅盘，或直接问：查套利 / 搜新闻 / 550B 推理 / 画图...",
        apiStep1: "1. 选择接口（共 " + ROUTES.length + " 个付费接口）",
        apiStep2: "2. JSON 请求参数",
        btnSample: "免费看示例 ($0)",
        btnQuote: "查实时 402 报价",
        btnPayLive: "连钱包实测付费调用 (0 Gas)",
        s1Title: "🛡️ 买币前防貔貅、防高税跑路",
        s1Desc: "把代币合约地址发到聊天框，4 大安全引擎 0.8 秒内联合体检，直接给出绿灯/黄灯/红灯结论和买卖税率，每次仅需 $0.015。",
        s2Title: "🤖 免办海外卡，按次用顶级 AI",
        s2Desc: "不用买月卡、不用申请 API Key，按次使用实时联网搜索（Tavily/Exa）、550B 推理模型、OCR 识图、FLUX.1 画图与 Whisper 语音转文字。",
        s3Title: "🔒 成功才扣费，0 Gas 链下签名",
        s3Desc: "基于开放协议 HTTP x402（Base 链 USDC），钱包无需 ETH 矿工费；参数填错返回 400 绝对不扣钱，仅在返回有效结果后才结算。",
        catTitle: "全部 " + ROUTES.length + " 项在线工具价目表",
        catSub: "点击任意卡片即可在聊天模式免费试看效果，或切换到 API 模式接入你的程序 / AI 客户端。",
        fAll: "全部 (" + ROUTES.length + ")",
        fDefi: "币圈安全与套利",
        fSearch: "实时联网搜索",
        fAi: "AI 大模型与绘图",
        fDev: "网站体检与工具",
        walletConnect: "连接钱包 (0 Gas)",
        welcome: "你好！我是 Sage AI 助手 👋 不会写代码完全没关系——直接点下面任意快捷问题，或把你想查的代币合约地址、网页链接、问题发给我，我会先为你免费展示可视化结果；如果想要此刻全网最新实时数据，连接钱包 0 Gas 签个名（只要几分钱 USDC）就能立刻拿到真数据！",
        chips: [
          "🛡️ 查这个币是不是貔貅盘：0x940181a94a35a4569e4529a3cdfb74e38fd98631",
          "📈 看看 Base 链现在有没有跨所套利差价",
          "📊 查今日加密市场恐慌指数与全链 TVL",
          "🌐 帮我实时搜索 Base x402 最新动态",
          "🎨 用 AI 画一张赛博朋克霓虹城市海报",
          "📋 你都能干嘛？22 项功能怎么收费？"
        ],
        tryChatBtn: "聊天试看",
        tryApiBtn: "API 调试",
        payRealBtn: "⚡ 付 ${price} USDC 查此刻实时数据 (0 Gas)",
        viewRaw: "展开开发者原始 JSON",
        sampleBadge: "免费示例预览（$0）",
        liveBadge: "链上实时结果（已结算 Base USDC）",
        noWalletMsg: "当前浏览器未检测到 Phantom / MetaMask / OKX 等 Web3 钱包插件。你可以先免费体验上方全部示例，或安装 Phantom 钱包并准备少量 Base USDC 即可 0 Gas 一键查实时数据；也可以直接复制下方 MCP 链接粘进 Claude / Cursor 使用！"
      },
      en: {
        brand: "Sage AI & x402 Tools",
        badge1: "No Signup · No Subscription · Pennies Per Call",
        badge2: "Glama Verified · Grade A (4.2/5.0)",
        badge3: ROUTES.length + " AI & Crypto Safety Tools",
        heroTitle: "Chat Like a Human — Guard Trades, Search Live & Run Frontier AI",
        heroLead: "Built for everyone, not just coders! Use Plain Chat Mode with visual traffic-light cards, or switch to Developer API / Remote MCP Mode. Preview any tool free, or run live queries for $0.002–$0.05 Base USDC (0-gas signature, pay only on success).",
        tabChat: "Plain Chat Mode",
        tabApi: "Developer API / MCP Mode",
        chatTitle: "AI Assistant (Type naturally or click a starter chip below)",
        chatSub: "English & Chinese · Free visual previews · Connect Phantom / MetaMask for 0-gas live Base USDC answers",
        clearChat: "Clear Chat",
        sendBtn: "Send",
        placeholder: "Paste a token address to check for rugs, or ask: DEX arb / live news / 550B AI / draw image...",
        apiStep1: "1. Select Endpoint (" + ROUTES.length + " Live Paid APIs)",
        apiStep2: "2. JSON Request Payload",
        btnSample: "Run Free Sample ($0)",
        btnQuote: "Inspect Live 402 Quote",
        btnPayLive: "Pay & Run Live (0-Gas Wallet)",
        s1Title: "🛡️ Stop Honeypots & Rugs Before Buying",
        s1Desc: "Paste any Base, EVM, or Solana token address into chat. 4 security engines return a clear green/yellow/red verdict and exact buy/sell taxes in <800ms ($0.015).",
        s2Title: "🤖 Top AI & Search Without Monthly Bills",
        s2Desc: "No credit cards or API keys. Pay per call for Tavily/Exa live search, Nemotron 550B reasoning, Vision OCR, FLUX.1 image generation, and Whisper transcription.",
        s3Title: "🔒 Pay-After-Success · Zero Gas Fees",
        s3Desc: "Powered by HTTP x402 on Base Mainnet USDC. Sign gaslessly from Phantom, MetaMask, or Coinbase Wallet; invalid inputs return 400 and are never charged.",
        catTitle: "All " + ROUTES.length + " Live Pay-Per-Call Tools",
        catSub: "Click any tool to preview in Plain Chat Mode or inspect/integrate in Developer API Mode.",
        fAll: "All (" + ROUTES.length + ")",
        fDefi: "Crypto Safety & DeFi",
        fSearch: "Live Web Search",
        fAi: "AI Models & GPU",
        fDev: "Web & Dev Utilities",
        walletConnect: "Connect Wallet (0 Gas)",
        welcome: "Hi! I'm your Sage AI assistant 👋 Zero coding needed — click any starter chip below or type a token address, URL, or question. I'll show a free visual preview right away, and whenever you want real-time live data you can run it for a few cents of Base USDC with 0 gas!",
        chips: [
          "🛡️ Check if this token is a rug: 0x940181a94a35a4569e4529a3cdfb74e38fd98631",
          "📈 Scan Base cross-DEX arbitrage spreads",
          "📊 Show today's Crypto Fear & Greed + DeFi TVL",
          "🌐 Live web search: Base x402 USDC ecosystem",
          "🎨 Generate a cyberpunk neon skyline image",
          "📋 What can you do? Show all 22 tools & prices"
        ],
        tryChatBtn: "Try in Chat",
        tryApiBtn: "API Test",
        payRealBtn: "⚡ Pay $${price} USDC for Live Result (0 Gas)",
        viewRaw: "Show raw developer JSON",
        sampleBadge: "Free Sample Preview ($0)",
        liveBadge: "Live Real-Time Result (Settled Base USDC)",
        noWalletMsg: "No Web3 wallet extension (Phantom / MetaMask / Coinbase Wallet) detected in this browser. You can keep exploring all free demos above, install Phantom with a few cents of Base USDC for 0-gas live calls, or paste our Remote MCP URL into Claude / Cursor."
      }
    };

    let lang = (localStorage.getItem("sage_lang") || ((navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en"));
    if (lang !== "zh" && lang !== "en") lang = "en";
    let connectedAccount = null;

    function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }
    function getRouteTitle(r) { return lang === "zh" && ZH_ROUTE_META[r.path] ? ZH_ROUTE_META[r.path][0] : r.name; }
    function getRouteDesc(r) { return lang === "zh" && ZH_ROUTE_META[r.path] ? ZH_ROUTE_META[r.path][1] : r.description; }

    function updateWalletUI() {
      const lbl = document.getElementById("wallet-label");
      if (connectedAccount) {
        lbl.textContent = connectedAccount.slice(0, 6) + "..." + connectedAccount.slice(-4) + " (Base)";
      } else {
        lbl.textContent = t("walletConnect");
      }
    }

    async function connectWallet() {
      const eth = window.ethereum;
      if (!eth) {
        alert(t("noWalletMsg"));
        return null;
      }
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      connectedAccount = accounts && accounts[0] ? accounts[0] : null;
      try {
        const cid = await eth.request({ method: "eth_chainId" });
        if (cid !== "0x2105") {
          await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] });
        }
      } catch (e) {
        // User may add/switch Base manually
      }
      updateWalletUI();
      return connectedAccount;
    }
    document.getElementById("btn-wallet").addEventListener("click", () => { connectWallet().catch(e => alert(e.message || String(e))); });

    function randomNonce32() {
      const arr = new Uint8Array(32);
      crypto.getRandomValues(arr);
      return "0x" + Array.from(arr, b => b.toString(16).padStart(2, "0")).join("");
    }
    function b64Json(obj) {
      const bytes = new TextEncoder().encode(JSON.stringify(obj));
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    }

    async function executePaidWithWallet(path, payload) {
      const from = connectedAccount || await connectWallet();
      if (!from) throw new Error(t("noWalletMsg"));
      const eth = window.ethereum;
      const cid = await eth.request({ method: "eth_chainId" });
      if (cid !== "0x2105") {
        await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] });
      }
      const url = API_BASE + path;
      const qRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload || {})
      });
      if (qRes.status !== 402) {
        const j = await qRes.json().catch(() => null);
        return { status: qRes.status, data: j, live: qRes.ok };
      }
      const rawHdr = qRes.headers.get("payment-required");
      if (!rawHdr) throw new Error("Missing PAYMENT-REQUIRED header");
      const v2 = JSON.parse(atob(rawHdr));
      const accept = (v2.accepts || []).find(a => a.network === "eip155:8453") || v2.accepts?.[0];
      if (!accept) throw new Error("No Base USDC payment option found");

      const nowSec = Math.floor(Date.now() / 1000);
      const auth = {
        from,
        to: accept.payTo,
        value: String(accept.amount),
        validAfter: String(nowSec - 600),
        validBefore: String(nowSec + Number(accept.maxTimeoutSeconds || 60)),
        nonce: randomNonce32()
      };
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
          name: accept.extra?.name || "USD Coin",
          version: accept.extra?.version || "2",
          chainId: 8453,
          verifyingContract: accept.asset
        },
        message: auth
      };
      const signature = await eth.request({
        method: "eth_signTypedData_v4",
        params: [from, JSON.stringify(typedData)]
      });
      const paymentPayload = {
        x402Version: 2,
        resource: v2.resource,
        accepted: accept,
        payload: { signature, authorization: auth },
        extensions: v2.extensions
      };
      const paidRes = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "PAYMENT-SIGNATURE": b64Json(paymentPayload)
        },
        body: JSON.stringify(payload || {})
      });
      const paidJson = await paidRes.json().catch(() => null);
      return { status: paidRes.status, data: paidJson, live: paidRes.ok };
    }

    // Natural-language intent matcher for Plain Chat Mode
    function detectIntent(text) {
      const q = (text || "").trim();
      const lower = q.toLowerCase();
      const exact = ROUTES.find(r => q.includes(r.path));
      if (exact) return { type: "route", path: exact.path, payload: exact.example || {} };
      if (/什么功能|都能干嘛|怎么收费|多少钱|价目|目录|catalog|list|price|pricing|what can you do|help/i.test(q)) {
        return { type: "catalog" };
      }
      const evmMatch = q.match(/0x[a-fA-F0-9]{40}/);
      const solMatch = q.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/);
      const urlMatch = q.match(/https?:\/\/[^\s]+/);

      if (/套利|差价|arb|spread|dex/i.test(lower)) {
        return {
          type: "route",
          path: "/v1/defi/base-dex-arb",
          payload: { chain: /sol/i.test(lower) ? "solana" : "base", ...(evmMatch ? { token: evmMatch[0] } : {}) }
        };
      }
      if (/费率|funding|hyperliquid|永续|资金/i.test(lower)) {
        const coin = (q.match(/\b(BTC|ETH|SOL|HYPE|ARB|OP|DOGE|PEPE)\b/i) || [])[1];
        return { type: "route", path: "/v1/crypto/funding-arb", payload: coin ? { coin: coin.toUpperCase() } : {} };
      }
      if (/恐慌|贪婪|大盘|tvl|fear|greed|pulse|macro/i.test(lower)) {
        return { type: "route", path: "/v1/crypto/market-pulse", payload: {} };
      }
      if (/钱包|余额|wallet|balance/i.test(lower)) {
        return { type: "route", path: "/v1/crypto/wallet-profile", payload: { address: evmMatch ? evmMatch[0] : "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" } };
      }
      if (/貔貅|蜜罐|跑路|安全|审计|体检|rug|honeypot|scam|audit|check/i.test(lower) || evmMatch || (solMatch && solMatch[0].length >= 32 && !urlMatch)) {
        const addr = evmMatch ? evmMatch[0] : (solMatch ? solMatch[0] : "0x940181a94a35a4569e4529a3cdfb74e38fd98631");
        const chain = evmMatch ? (/eth/i.test(lower) ? "ethereum" : /bsc/i.test(lower) ? "bsc" : "base") : (solMatch ? "solana" : "base");
        return { type: "route", path: "/v1/security/pre-trade-audit", payload: { address: addr, chain } };
      }
      if (/画|图|海报|海报|flux|draw|image|generate.*image|picture/i.test(lower)) {
        return { type: "route", path: "/v1/gpu/flux-image", payload: { prompt: q } };
      }
      if (/语音|录音|音频|转文字|whisper|transcribe|audio/i.test(lower)) {
        return { type: "route", path: "/v1/gpu/audio-transcribe", payload: { audio_url: urlMatch ? urlMatch[0] : "https://example.com/sample.mp3" } };
      }
      if (/看图|识图|ocr|截图|screenshot|vision/i.test(lower)) {
        return { type: "route", path: "/v1/ai/vision-analyze", payload: { image_url: urlMatch ? urlMatch[0] : "https://raw.githubusercontent.com/mazhic87/sage-x402-mcp-tools/main/icon.jpg", prompt: q } };
      }
      if (/深度调研|研报|deep research/i.test(lower)) {
        return { type: "route", path: "/v1/search/deep-research", payload: { query: q } };
      }
      if (/论文|github|学术|语义|exa|paper/i.test(lower)) {
        return { type: "route", path: "/v1/search/exa-neural", payload: { query: q } };
      }
      if (/搜|新闻|最新|查一下|search|news/i.test(lower)) {
        return { type: "route", path: "/v1/search/web-live", payload: { query: q } };
      }
      if (/550b|推理|总结|分析|写|reason|explain|nemotron/i.test(lower)) {
        return { type: "route", path: "/v1/ai/nemotron-550b", payload: { prompt: q } };
      }
      if (/网站|域名|商户|kyb|dns/i.test(lower)) {
        const dom = urlMatch ? urlMatch[0].replace(/^https?:\/\//, "").split("/")[0] : "stripe.com";
        return { type: "route", path: "/v1/web/merchant-risk", payload: { domain: dom } };
      }
      return { type: "route", path: "/v1/search/web-live", payload: { query: q } };
    }

    function buildVisualCard(route, rawJson, isLive) {
      const d = rawJson?.data || rawJson || {};
      const wrap = document.createElement("div");
      wrap.className = "vcard";

      const badge = '<span class="' + (isLive ? "pill-safe" : "pill-warn") + '">' + (isLive ? t("liveBadge") : t("sampleBadge")) + '</span>';
      let bodyHtml = "";

      if (route.path === "/v1/security/pre-trade-audit") {
        const dec = String(d.decision || "SAFE_TO_TRADE");
        const pillCls = dec === "SAFE_TO_TRADE" ? "pill-safe" : (dec === "CAUTION" ? "pill-warn" : "pill-bad");
        const decText = lang === "zh"
          ? (dec === "SAFE_TO_TRADE" ? "🟢 安全可交易" : dec === "CAUTION" ? "🟡 谨慎观察" : "🔴 危险拦截（疑似貔貅/高危）")
          : dec;
        bodyHtml =
          '<div class="vcard-top"><strong style="font-size:15px;">' + escDom(d.symbol || d.address || "Token") + ' (' + escDom(d.chain || "base") + ')</strong><span class="' + pillCls + '">' + decText + '</span></div>' +
          '<div class="kv-grid">' +
            '<div class="kv"><small>' + (lang === "zh" ? "综合风险分" : "Risk Score") + '</small><b>' + escDom(d.risk_score_0_100 ?? "-") + ' / 100</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "买入 / 卖出税" : "Buy / Sell Tax") + '</small><b>' + escDom(d.taxes?.buy_tax_pct ?? 0) + '% / ' + escDom(d.taxes?.sell_tax_pct ?? 0) + '%</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "蜜罐检测" : "Honeypot") + '</small><b>' + (d.security?.is_honeypot ? (lang === "zh" ? "是（危险）" : "YES") : (lang === "zh" ? "否（通过）" : "No")) + '</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "模拟卖出" : "Swap Sim") + '</small><b>' + (d.security?.swap_simulation_passed ? "✅ OK" : "⚠️") + '</b></div>' +
          '</div>';
      } else if (route.path === "/v1/defi/base-dex-arb") {
        bodyHtml =
          '<div class="vcard-top"><strong>' + escDom(d.token?.symbol || d.chain || "DEX Arb") + '</strong>' + badge + '</div>' +
          '<div class="kv-grid">' +
            '<div class="kv"><small>' + (lang === "zh" ? "套利信号" : "Arb Signal") + '</small><b>' + escDom(d.arb_signal || d.mode || "-") + '</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "毛价差 (bps)" : "Gross Spread") + '</small><b>' + escDom(d.gross_spread_bps ?? "-") + ' bps</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "低价买入池" : "Best Buy DEX") + '</small><b>' + escDom(d.best_buy_pool?.dex || "-") + ' ($' + escDom(d.best_buy_pool?.price_usd ?? "-") + ')</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "高价卖出池" : "Best Sell DEX") + '</small><b>' + escDom(d.best_sell_pool?.dex || "-") + ' ($' + escDom(d.best_sell_pool?.price_usd ?? "-") + ')</b></div>' +
          '</div>';
      } else if (route.path === "/v1/crypto/market-pulse") {
        const fg = d.sentiment?.fear_and_greed_today;
        bodyHtml =
          '<div class="vcard-top"><strong>' + (lang === "zh" ? "加密大盘全景" : "Crypto Market Pulse") + '</strong>' + badge + '</div>' +
          '<div class="kv-grid">' +
            '<div class="kv"><small>' + (lang === "zh" ? "今日恐慌贪婪指数" : "Fear & Greed") + '</small><b>' + escDom(fg?.value ?? "-") + ' (' + escDom(fg?.classification || "-") + ')</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "7日均值" : "7d Avg") + '</small><b>' + escDom(d.sentiment?.fear_and_greed_7d_avg ?? "-") + '</b></div>' +
            '<div class="kv"><small>' + (lang === "zh" ? "全链 DeFi TVL" : "Total DeFi TVL") + '</small><b>$' + Math.round((d.defi_tvl?.total_tvl_usd || 0) / 1e9) + 'B</b></div>' +
          '</div>';
      } else if (d.image_data_url || d.data_url) {
        bodyHtml =
          '<div class="vcard-top"><strong>' + escDom(getRouteTitle(route)) + '</strong>' + badge + '</div>' +
          '<img src="' + escDom(d.image_data_url || d.data_url) + '" alt="Generated" style="max-width:100%;border-radius:10px;margin-top:6px;"/>';
      } else if (d.answer || Array.isArray(d.results)) {
        const links = (d.results || []).slice(0, 4).map(x => '<div style="margin-top:6px;"><a href="' + escDom(x.url || "#") + '" target="_blank" rel="noopener">↗ ' + escDom(x.title || x.url) + '</a><div style="font-size:12.5px;color:var(--muted);">' + escDom(String(x.content || x.text || "").slice(0, 140)) + '</div></div>').join("");
        bodyHtml =
          '<div class="vcard-top"><strong>' + escDom(getRouteTitle(route)) + '</strong>' + badge + '</div>' +
          (d.answer ? '<div style="font-size:14px;margin-bottom:8px;">' + escDom(d.answer) + '</div>' : '') +
          links;
      } else if (d.response || d.content || d.text || d.summary) {
        bodyHtml =
          '<div class="vcard-top"><strong>' + escDom(getRouteTitle(route)) + '</strong>' + badge + '</div>' +
          '<div style="font-size:14px;white-space:pre-wrap;">' + escDom(d.response || d.content || d.text || d.summary) + '</div>';
      } else {
        const previewPairs = Object.entries(d).slice(0, 4).map(([k, v]) => '<div class="kv"><small>' + escDom(k) + '</small><b>' + escDom(typeof v === "object" ? JSON.stringify(v).slice(0, 48) : String(v)) + '</b></div>').join("");
        bodyHtml = '<div class="vcard-top"><strong>' + escDom(getRouteTitle(route)) + '</strong>' + badge + '</div><div class="kv-grid">' + previewPairs + '</div>';
      }

      wrap.innerHTML = bodyHtml;
      return wrap;
    }

    function escDom(s) {
      return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    const chatLog = document.getElementById("chat-log");
    function appendUserMsg(text) {
      const div = document.createElement("div");
      div.className = "msg user";
      div.textContent = text;
      chatLog.appendChild(div);
      chatLog.scrollTop = chatLog.scrollHeight;
    }

    function appendBotHtml(leadText, extraNodes = []) {
      const div = document.createElement("div");
      div.className = "msg bot";
      const p = document.createElement("div");
      p.textContent = leadText;
      div.appendChild(p);
      extraNodes.forEach(n => div.appendChild(n));
      chatLog.appendChild(div);
      chatLog.scrollTop = chatLog.scrollHeight;
      return div;
    }

    async function handleChatPrompt(text) {
      const clean = (text || "").trim();
      if (!clean) return;
      appendUserMsg(clean);

      const intent = detectIntent(clean);
      if (intent.type === "catalog") {
        const box = document.createElement("div");
        box.className = "vcard";
        box.innerHTML = ROUTES.map(r => '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px;"><span><strong>' + escDom(getRouteTitle(r)) + '</strong> <span style="color:var(--muted);">— ' + escDom(getRouteDesc(r)) + '</span></span><span class="price-tag">$' + r.priceUsd + '</span></div>').join("");
        appendBotHtml(lang === "zh" ? "我目前支持以下 " + ROUTES.length + " 项即开即用能力（按次付费，无需办卡和注册）：" : "Here are all " + ROUTES.length + " live pay-per-call capabilities (no signup, no API keys):", [box]);
        return;
      }

      const route = ROUTES.find(r => r.path === intent.path) || ROUTES[0];
      const waitMsg = appendBotHtml(lang === "zh" ? "正在为你匹配「" + getRouteTitle(route) + "」并加载免费示例..." : "Matched " + getRouteTitle(route) + " — loading free preview...");

      try {
        const res = await fetch(API_BASE + route.samplePath);
        const sampleJson = await res.json();
        waitMsg.innerHTML = "";
        const intro = document.createElement("div");
        intro.textContent = lang === "zh"
          ? "已为你匹配「" + getRouteTitle(route) + "」（单次实时调用 $" + route.priceUsd + " USDC）。下面是免费示例效果："
          : "Matched " + getRouteTitle(route) + " ($" + route.priceUsd + " USDC for live data). Here is the free preview:";
        waitMsg.appendChild(intro);

        const cardNode = buildVisualCard(route, sampleJson, false);
        waitMsg.appendChild(cardNode);

        const actions = document.createElement("div");
        actions.className = "msg-actions";

        const payBtn = document.createElement("button");
        payBtn.className = "btn emerald sm";
        payBtn.textContent = (lang === "zh" ? "⚡ 付 $" + route.priceUsd + " USDC 查此刻实时结果 (0 Gas)" : "⚡ Pay $" + route.priceUsd + " USDC for Live Result (0 Gas)");
        payBtn.addEventListener("click", async () => {
          payBtn.disabled = true;
          const oldTxt = payBtn.textContent;
          payBtn.textContent = lang === "zh" ? "等待钱包 0 Gas 签名与实时查询..." : "Waiting for 0-gas wallet signature...";
          try {
            const liveRes = await executePaidWithWallet(route.path, intent.payload);
            if (liveRes.live) {
              const liveCard = buildVisualCard(route, liveRes.data, true);
              const rawLive = document.createElement("details");
              rawLive.className = "raw-json";
              rawLive.innerHTML = "<summary>" + escDom(t("viewRaw")) + "</summary><pre></pre>";
              rawLive.querySelector("pre").textContent = JSON.stringify(liveRes.data, null, 2);
              appendBotHtml(lang === "zh" ? "✅ 链上 Base USDC 结算完成，这是此刻最新实时结果：" : "✅ Base USDC settled! Here is your live real-time result:", [liveCard, rawLive]);
            } else {
              appendBotHtml((lang === "zh" ? "⚠️ 未完成实时扣费（未扣款）：" : "⚠️ Live call not settled (uncharged): ") + JSON.stringify(liveRes.data));
            }
          } catch (err) {
            appendBotHtml("⚠️ " + (err.message || String(err)));
          } finally {
            payBtn.disabled = false;
            payBtn.textContent = oldTxt;
          }
        });

        const apiJumpBtn = document.createElement("button");
        apiJumpBtn.className = "btn sm";
        apiJumpBtn.textContent = lang === "zh" ? "在 API 模式打开" : "Open in API Mode";
        apiJumpBtn.addEventListener("click", () => {
          setMode("api");
          const idx = ROUTES.findIndex(r => r.path === route.path);
          if (idx >= 0) selectApiRoute(idx, intent.payload);
        });

        actions.appendChild(payBtn);
        actions.appendChild(apiJumpBtn);
        waitMsg.appendChild(actions);

        const raw = document.createElement("details");
        raw.className = "raw-json";
        raw.innerHTML = "<summary>" + escDom(t("viewRaw")) + "</summary><pre></pre>";
        raw.querySelector("pre").textContent = JSON.stringify(sampleJson, null, 2);
        waitMsg.appendChild(raw);
        chatLog.scrollTop = chatLog.scrollHeight;
      } catch (err) {
        waitMsg.textContent = "Error: " + (err.message || String(err));
      }
    }

    document.getElementById("chat-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = document.getElementById("chat-input");
      const val = inp.value;
      inp.value = "";
      handleChatPrompt(val);
    });
    document.getElementById("btn-clear-chat").addEventListener("click", () => resetWelcome());

    function resetWelcome() {
      chatLog.innerHTML = "";
      appendBotHtml(t("welcome"));
    }

    function renderChips() {
      const c = document.getElementById("chat-chips");
      c.innerHTML = "";
      (I18N[lang].chips || []).forEach(txt => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "chip";
        b.textContent = txt;
        b.addEventListener("click", () => handleChatPrompt(txt));
        c.appendChild(b);
      });
    }

    // Mode Switching (Chat vs Developer API)
    function setMode(mode) {
      const isChat = mode === "chat";
      document.getElementById("mode-chat-btn").classList.toggle("active", isChat);
      document.getElementById("mode-api-btn").classList.toggle("active", !isChat);
      document.getElementById("panel-chat").classList.toggle("hidden", !isChat);
      document.getElementById("panel-api").classList.toggle("hidden", isChat);
    }
    document.getElementById("mode-chat-btn").addEventListener("click", () => setMode("chat"));
    document.getElementById("mode-api-btn").addEventListener("click", () => setMode("api"));

    // Developer API Mode
    const apiSel = document.getElementById("api-route");
    const apiBody = document.getElementById("api-body");
    const apiMeta = document.getElementById("api-meta");
    const apiStatus = document.getElementById("api-status");
    const apiOut = document.getElementById("api-out");

    function populateApiSelect() {
      const prev = apiSel.value;
      apiSel.innerHTML = "";
      ROUTES.forEach((r, i) => {
        const o = document.createElement("option");
        o.value = String(i);
        o.textContent = "$" + r.priceUsd + " — " + r.path + " (" + getRouteTitle(r) + ")";
        apiSel.appendChild(o);
      });
      apiSel.value = prev || String(Math.max(0, ROUTES.findIndex(r => r.path === "/v1/security/pre-trade-audit")));
    }

    function selectApiRoute(idx, customPayload) {
      apiSel.value = String(idx);
      apiBody.value = JSON.stringify(customPayload || ROUTES[idx].example || {}, null, 2);
      updateSnippets();
    }
    apiSel.addEventListener("change", () => selectApiRoute(Number(apiSel.value)));

    document.getElementById("api-btn-sample").addEventListener("click", async () => {
      const r = ROUTES[Number(apiSel.value)];
      apiMeta.textContent = "GET " + r.samplePath;
      apiStatus.textContent = "LOADING";
      const t0 = performance.now();
      const res = await fetch(API_BASE + r.samplePath);
      const j = await res.json();
      apiMeta.textContent = "GET " + r.samplePath + " · " + Math.round(performance.now() - t0) + "ms";
      apiStatus.textContent = "HTTP " + res.status + " FREE";
      apiOut.textContent = JSON.stringify(j, null, 2);
    });

    document.getElementById("api-btn-quote").addEventListener("click", async () => {
      const r = ROUTES[Number(apiSel.value)];
      apiMeta.textContent = "POST " + r.path;
      apiStatus.textContent = "LOADING";
      const t0 = performance.now();
      const res = await fetch(API_BASE + r.path, { method: "POST", headers: { "Content-Type": "application/json" }, body: apiBody.value || "{}" });
      const rawH = res.headers.get("payment-required");
      const v2 = rawH ? JSON.parse(atob(rawH)) : null;
      apiMeta.textContent = "POST " + r.path + " · " + Math.round(performance.now() - t0) + "ms";
      apiStatus.textContent = "HTTP " + res.status + " x402";
      apiOut.textContent = JSON.stringify(v2 || await res.json().catch(() => null), null, 2);
    });

    document.getElementById("api-btn-pay").addEventListener("click", async () => {
      const r = ROUTES[Number(apiSel.value)];
      apiMeta.textContent = "PAY + POST " + r.path;
      apiStatus.textContent = "SIGNING";
      try {
        const parsed = JSON.parse(apiBody.value || "{}");
        const res = await executePaidWithWallet(r.path, parsed);
        apiStatus.textContent = "HTTP " + res.status + (res.live ? " SETTLED" : "");
        apiOut.textContent = JSON.stringify(res.data, null, 2);
      } catch (e) {
        apiStatus.textContent = "ERROR";
        apiOut.textContent = e.message || String(e);
      }
    });

    let activeSnip = "mcp";
    function updateSnippets() {
      const r = ROUTES[Number(apiSel.value)] || ROUTES[0];
      const map = {
        mcp: JSON.stringify({ mcpServers: { "sage-x402-tools": { url: API_BASE + "/mcp" } } }, null, 2),
        cli: "# List all " + ROUTES.length + " live tools (free)\nnpx -y github:mazhic87/x402-rug-guard catalog\n\n# Free sample preview\nnpx -y github:mazhic87/x402-rug-guard audit 0x940181a94a35a4569e4529a3cdfb74e38fd98631 --chain base --sample\n\n# Install AI Agent SKILL.md\nnpx skills add mazhic87/x402-rug-guard",
        sdk: 'import { wrapFetchWithPayment } from "x402-fetch";\nimport { privateKeyToAccount } from "viem/accounts";\nimport { createSageClient, assertSafeToTrade } from "x402-rug-guard";\n\nconst account = privateKeyToAccount(process.env.BOT_PRIVATE_KEY);\nconst sage = createSageClient({ fetch: wrapFetchWithPayment(fetch, account) });\nconst res = await sage.call("' + r.path + '", ' + JSON.stringify(r.example || {}) + ');\nconsole.log(res.data);',
        curl: 'curl -i -X POST "' + API_BASE + r.path + '" \\\n  -H "Content-Type: application/json" \\\n  -d \'' + JSON.stringify(r.example || {}) + "'"
      };
      document.getElementById("snip-code").textContent = map[activeSnip] || map.mcp;
    }
    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => {
      activeSnip = b.dataset.snip;
      document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === b));
      updateSnippets();
    }));
    document.getElementById("copy-snip").addEventListener("click", async (e) => {
      await navigator.clipboard.writeText(document.getElementById("snip-code").textContent);
      e.target.textContent = "Copied!";
      setTimeout(() => { e.target.textContent = "Copy"; }, 1300);
    });

    // Catalog Grid
    let activeGroup = "all";
    const grid = document.getElementById("tool-grid");
    const searchEl = document.getElementById("tool-search");
    function renderGrid() {
      const q = (searchEl.value || "").trim().toLowerCase();
      grid.innerHTML = "";
      ROUTES.forEach((r, idx) => {
        if (activeGroup !== "all" && r.group !== activeGroup) return;
        const title = getRouteTitle(r);
        const desc = getRouteDesc(r);
        if (q && !(title + " " + desc + " " + r.name + " " + r.path + " " + r.mcpTool).toLowerCase().includes(q)) return;
        const card = document.createElement("div");
        card.className = "tool-card";
        card.innerHTML =
          '<div>' +
            '<div class="tool-top"><div class="tool-title"></div><span class="price-tag"></span></div>' +
            '<div style="font-family:var(--mono);font-size:11.5px;color:var(--cyan);margin:4px 0 8px;"></div>' +
            '<p class="tool-desc"></p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
            '<button class="btn sm primary chat-try"></button>' +
            '<button class="btn sm api-try"></button>' +
          '</div>';
        card.querySelector(".tool-title").textContent = title;
        card.querySelector(".price-tag").textContent = "$" + r.priceUsd + " USDC";
        card.querySelector("div > div:nth-child(2)").textContent = "POST " + r.path;
        card.querySelector(".tool-desc").textContent = desc;
        card.querySelector(".chat-try").textContent = t("tryChatBtn");
        card.querySelector(".api-try").textContent = t("tryApiBtn");
        card.querySelector(".chat-try").addEventListener("click", () => {
          setMode("chat");
          window.scrollTo({ top: 0, behavior: "smooth" });
          handleChatPrompt((lang === "zh" ? "体验 " : "Try ") + title + " (" + r.path + ")");
        });
        card.querySelector(".api-try").addEventListener("click", () => {
          setMode("api");
          selectApiRoute(idx);
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
        grid.appendChild(card);
      });
    }
    document.querySelectorAll("#cat-pills .pill").forEach(p => p.addEventListener("click", () => {
      activeGroup = p.dataset.group;
      document.querySelectorAll("#cat-pills .pill").forEach(x => x.classList.toggle("active", x === p));
      renderGrid();
    }));
    searchEl.addEventListener("input", renderGrid);

    // Language application
    function applyLang(nextLang) {
      lang = nextLang;
      localStorage.setItem("sage_lang", lang);
      document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
      document.getElementById("lang-zh").classList.toggle("active", lang === "zh");
      document.getElementById("lang-en").classList.toggle("active", lang === "en");
      document.querySelectorAll("[data-i18n]").forEach(el => {
        el.textContent = t(el.dataset.i18n);
      });
      document.getElementById("chat-input").placeholder = t("placeholder");
      updateWalletUI();
      renderChips();
      populateApiSelect();
      selectApiRoute(Number(apiSel.value || 0));
      renderGrid();
      if (chatLog.children.length <= 1) resetWelcome();
    }
    document.getElementById("lang-zh").addEventListener("click", () => applyLang("zh"));
    document.getElementById("lang-en").addEventListener("click", () => applyLang("en"));

    applyLang(lang);
  </script>
</body>
</html>`;
}
