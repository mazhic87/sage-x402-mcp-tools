// Sage AI — Warm Pale-Yellow & Crisp White Editorial Frontend
// GET /         : Full-viewport centered hero landing page (editorial warm grid, EN/ZH toggle)
// GET /models   : Per-token frontier discount table, Solana/Polymarket x402 endpoints & quickstart
// GET /keys     : Dedicated multi-key manager with backup export & live connectivity test
// GET /topup    : Dedicated checkout & billing console (Alipay/WeChat ¥1+, PayPal, Google Pay, Base/Solana USDC)

import { TOKEN_MODELS, MODEL_GROUPS, isModelEnabled } from "./keys.mjs";

const SUPPORT_EMAIL = "xujingyi20430@gmail.com";
const GITHUB_URL = "https://github.com/mazhic87/sage-x402-mcp-tools";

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
code.copy-id{cursor:pointer;transition:border-color .15s,background .15s}
code.copy-id:hover{border-color:#b5852a;background:#fbf2d4}
pre{margin:0;background:#fff;border:1px solid #eae0c8;border-radius:10px;padding:16px 18px;overflow-x:auto;line-height:1.55;color:#1c1917;box-shadow:0 1px 3px rgba(45,36,18,0.03)}
header{border-bottom:1px solid rgba(224,210,175,0.75);background:rgba(255,255,255,0.88);backdrop-filter:blur(10px);position:sticky;top:0;z-index:10}
.nav{max-width:1080px;margin:0 auto;padding:14px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:10px;font-weight:600;font-size:16px;letter-spacing:-0.02em;text-decoration:none;color:#1c1917}
.logo-mark{width:28px;height:28px;border-radius:8px;background:#faf2d6;border:1px solid #e4d19c;display:inline-flex;align-items:center;justify-content:center}
.links{display:flex;align-items:center;gap:20px;font-size:13.5px;flex-wrap:wrap}
.links a{text-decoration:none;color:#57534e;font-weight:450}
.links a:hover,.links a.active{color:#1c1917;font-weight:600}
.nav-cta{padding:7px 16px;border-radius:999px;background:#1c1917;color:#fffdf7!important;font-weight:500!important;font-size:13px;text-decoration:none;transition:background .15s}
.nav-cta:hover{background:#292524}
.lang-btn{padding:5px 11px;border-radius:999px;border:1px solid #dfd2b0;background:#fff;color:#57534e;font-size:12px;font-weight:500;cursor:pointer;line-height:1.3}
.lang-btn:hover{border-color:#b5852a;background:#faf5e4;color:#1c1917}
.hero{min-height:calc(100vh - 64px);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:56px 24px 64px;position:relative}
.eyebrow{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:#fff;border:1px solid #e7dab6;font-size:12.5px;color:#57534e;margin-bottom:26px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
.dot{width:7px;height:7px;border-radius:50%;background:#ca9a36;display:inline-block}
.hero h1{margin:0 0 16px;font-size:clamp(34px,5.2vw,58px);font-weight:700;letter-spacing:-0.035em;line-height:1.12;color:#1c1917;max-width:860px}
.hero p.sub{margin:0 0 34px;font-size:clamp(15.5px,1.8vw,19px);color:#57534e;max-width:650px;line-height:1.6}
.hero-actions{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;margin-bottom:44px}
.btn-pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:13px 28px;border-radius:999px;font-size:15px;font-weight:500;text-decoration:none;transition:all .15s;border:1px solid #1c1917;background:#1c1917;color:#fffdf7}
.btn-pill:hover{background:#292524;transform:translateY(-1px)}
.btn-pill.sec{background:#fff;color:#1c1917;border-color:#dfd2b0;box-shadow:0 1px 2px rgba(45,36,18,0.04)}
.btn-pill.sec:hover{border-color:#b5852a;background:#faf5e4}
.hero-strip{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 24px;font-size:13px;color:#78716c;max-width:820px}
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
p.lead{margin:0 0 24px;color:#57534e;font-size:15px;max-width:760px}
.meta{display:flex;flex-wrap:wrap;gap:10px 26px;padding:14px 18px;background:#fff;border:1px solid #eae0c8;border-radius:10px;font-size:13px;color:#57534e;margin-bottom:28px;box-shadow:0 1px 2px rgba(45,36,18,0.03)}
.meta strong{color:#1c1917;font-weight:600}
.badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:600;letter-spacing:0.03em;margin-left:6px;background:#faf2d6;color:#9a6b16;border:1px solid #e7dab6;vertical-align:middle}
.badge.off-tag{background:#ecfdf5;color:#065f46;border-color:#a7f3d0}
.strike{display:block;font-size:11px;color:#a8a29e;text-decoration:line-through;font-weight:400;margin-top:2px}
.tip-banner{margin:10px 0 14px;padding:12px 16px;border-radius:10px;background:#faf6e8;border:1px solid #e7dab6;font-size:13px;color:#44403c;line-height:1.6}
.tip-banner strong{color:#1c1917}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 16px}
.tab-btn{padding:6px 13px;border-radius:999px;border:1px solid #dfd3b5;background:#fff;color:#57534e;font-size:12.5px;font-weight:500;cursor:pointer}
.tab-btn.active,.tab-btn:hover{background:#1c1917;color:#fffdf7;border-color:#1c1917}
.trust-bar{margin-top:20px;padding:16px 20px;border-radius:10px;background:#faf6e8;border:1px solid #e7dab6;font-size:13px;color:#44403c;line-height:1.65}
.trust-bar strong{color:#1c1917}
.test-out{margin-top:10px;padding:12px 14px;border-radius:8px;background:#fdfbf4;border:1px solid #eae0c8;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;white-space:pre-wrap;word-break:break-word;display:none}
.test-out.show{display:block}
.test-out.ok{border-color:#bbf7d0;background:#f0fdf4;color:#166534}
.test-out.err{border-color:#fecaca;background:#fef2f2;color:#991b1b}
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
main footer{max-width:none;margin-top:44px;padding:22px 0 0}
`.trim();

const I18N_SCRIPT = `<script>
(function(){
  const KEY = "sage_lang";
  function detect() {
    try {
      const p = new URLSearchParams(location.search).get("lang");
      if (p === "zh" || p === "en") { localStorage.setItem(KEY, p); return p; }
      const saved = localStorage.getItem(KEY);
      if (saved === "zh" || saved === "en") return saved;
    } catch {}
    return String(navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
  }
  function apply(lang) {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-zh]").forEach((el) => {
      if (!el.hasAttribute("data-en")) el.setAttribute("data-en", el.textContent);
      el.textContent = lang === "zh" ? el.getAttribute("data-zh") : el.getAttribute("data-en");
    });
    document.querySelectorAll("[data-zh-html]").forEach((el) => {
      if (!el.hasAttribute("data-en-html")) el.setAttribute("data-en-html", el.innerHTML);
      el.innerHTML = lang === "zh" ? el.getAttribute("data-zh-html") : el.getAttribute("data-en-html");
    });
    document.querySelectorAll("[data-zh-ph]").forEach((el) => {
      if (!el.hasAttribute("data-en-ph")) el.setAttribute("data-en-ph", el.getAttribute("placeholder") || "");
      el.setAttribute("placeholder", lang === "zh" ? el.getAttribute("data-zh-ph") : el.getAttribute("data-en-ph"));
    });
    const btn = document.getElementById("btnLangToggle");
    if (btn) btn.textContent = lang === "zh" ? "EN" : "中文";
    window.__sageLang = lang;
    window.dispatchEvent(new CustomEvent("sage:lang", { detail: lang }));
  }
  const initial = detect();
  window.__sageLang = initial;
  window.__setSageLang = function(next) {
    try { localStorage.setItem(KEY, next); } catch {}
    apply(next);
  };
  const btn = document.getElementById("btnLangToggle");
  if (btn) {
    btn.addEventListener("click", () => window.__setSageLang(window.__sageLang === "zh" ? "en" : "zh"));
  }
  apply(initial);
})();
</script>`;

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
    <a href="/models"${active === "models" ? ' class="active"' : ""} data-zh="模型与价格">Models &amp; Pricing</a>
    <a href="/keys"${active === "keys" ? ' class="active"' : ""} data-zh="密钥管理">API Keys</a>
    <a href="/openapi.json" data-zh="接口文档">Docs</a>
    <a class="nav-cta" href="/topup" data-zh="立即充值">Top-Up</a>
    <button type="button" class="lang-btn" id="btnLangToggle" aria-label="Switch language">中文</button>
  </div>
</nav></header>`;
}

export async function renderLandingHtml(origin, env, activeRoutes, networks) {
  const count = Object.keys(activeRoutes || {}).length;
  const version = env?.SERVICE_VERSION || "6.2.9";
  const tokenModelsCount = TOKEN_MODELS.filter((m) => isModelEnabled(m, env)).length || TOKEN_MODELS.length;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Sage AI — One Gateway, Every Frontier Model</title>
  <meta name="description" content="Direct access to full-strength Claude 5.5, GPT-6.2, and Gemini 4 at up to 80% off retail, plus 38 Solana & Polymarket endpoints. Pay from ¥1 via Alipay, WeChat Pay, PayPal, or Base/Solana USDC." />
  <link rel="canonical" href="${escHtml(origin)}/" />
  ${FAVICON_TAGS}
  <style>${BASE_CSS}</style>
</head>
<body class="home-grid">
${renderHeader("home")}
<section class="hero">
  <div class="eyebrow"><span class="dot"></span><span data-zh="上线早鸟特惠 · 支付宝/微信 1元起 · Base/Solana USDC · x402 v2 · v${escHtml(version)}">Early-Bird Launch Pricing &middot; Alipay &amp; WeChat (&yen;1+) &middot; Base &amp; Solana USDC &middot; v${escHtml(version)}</span></div>
  <h1 data-zh-html="一个网关，<br />直连全系前沿大模型。">One Gateway.<br />Every Frontier Model.</h1>
  <p class="sub" data-zh="上线早鸟特惠价：满血直连 Claude 5.5、GPT-6.2 与 Gemini 4，低至官价 0.5–2.1 折，附带 ${count} 个实时 Solana 与预测市场工具。无需注册，支持支付宝、微信支付 1 元起充，或 Base / Solana USDC 结算。">Early-bird launch pricing on full-strength Claude 5.5, GPT-6.2 &amp; Gemini 4 (78%–95% off retail), plus ${count} live Solana &amp; Polymarket endpoints. Zero signup &mdash; fund from &yen;1 via Alipay, WeChat Pay, PayPal, or Base / Solana USDC.</p>
  <div class="hero-actions">
    <a class="btn-pill" href="/keys#trialCard" data-zh="免费验货 / 创建密钥 &rarr;">Free Live Check &amp; Keys &rarr;</a>
    <a class="btn-pill sec" href="/topup" data-zh="立即充值（1元起）">Top-Up (from &yen;1)</a>
    <a class="btn-pill sec" href="/models" data-zh="模型与早鸟价目">Models &amp; Pricing</a>
  </div>
  <div class="hero-strip">
    <span data-zh="Claude Sonnet 5.5 · $0.65/$3.25 百万Token（早鸟2.1折）">Claude Sonnet 5.5 &middot; $0.65/$3.25 per 1M (~78% off)</span>
    <span data-zh="GPT-6.2 Sol · $0.03/$0.15 百万Token">GPT-6.2 Sol &middot; $0.03/$0.15 per 1M</span>
    <span data-zh="支付宝 / 微信 1元起自定义充值">Alipay / WeChat from &yen;1</span>
    <span data-zh="${tokenModelsCount} 个模型 · ${count} 个实时工具 · 远程 MCP">${tokenModelsCount} Models &middot; ${count} Tools &middot; Remote MCP</span>
  </div>
</section>

<div class="pillars-wrap">
  <div class="pillars">
    <div class="pillar">
      <div class="tag" data-zh="01 · 极速充值">01 &middot; Instant Top-Up</div>
      <h3 data-zh="支持支付宝、微信、PayPal 与 USDC">Alipay, WeChat, PayPal &amp; USDC</h3>
      <p data-zh="免注册 1 秒创建多个独立 API Key；支持支付宝、微信支付、PayPal、Google Pay 满 1 元自定义充值，或 0-Gas Base / Solana USDC 秒级到账。">Create multiple named API keys in one click with zero signup. Fund any custom amount from &yen;1 via Alipay, WeChat Pay, PayPal, or Google Pay, or settle via 0-gas Base / Solana USDC.</p>
    </div>
    <div class="pillar">
      <div class="tag" data-zh="02 · 满血折扣">02 &middot; Frontier Pricing</div>
      <h3 data-zh="Claude Code、Cursor、Cline 与 MCP 即插即用">Claude Code, Cursor, Cline &amp; MCP</h3>
      <p data-zh-html="兼容 OpenAI（<code>/v1</code>）、Anthropic 原生协议与远程 MCP，按真实 Token 计费，满血 Claude 5.5 / GPT-6.2 / Gemini 4 低至官价 2 折起。">Drop-in OpenAI (<code>/v1</code>), Anthropic, and Remote MCP endpoints billed per token &mdash; full-IQ Claude 5.5, GPT-6.2, and Gemini 4 up to 80% off retail.</p>
    </div>
    <div class="pillar">
      <div class="tag" data-zh="03 · Agent 原生结算">03 &middot; Pay Per Call</div>
      <h3 data-zh="HTTP x402 v2 无密钥自动付费">Native HTTP x402 Settlement</h3>
      <p data-zh-html="AI Agent 可通过 <code>npx x402-llm-proxy</code> 或 Base / Solana USDC 按次自动结算每次调用，无需预充值，无效请求不扣费。">Autonomous agents settle every call directly in Base or Solana USDC via <code>npx x402-llm-proxy</code> with hard spend caps and zero monthly fees.</p>
    </div>
  </div>
</div>

<footer>
  <div>Sage AI Gateway &middot; <code>${escHtml(origin)}</code> &middot; <span data-zh="售后支持：">Support: </span><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></div>
  <div><a href="/models" data-zh="模型与价格">Models</a> &middot; <a href="/keys" data-zh="密钥管理">API Keys</a> &middot; <a href="/topup" data-zh="立即充值">Top-Up</a> &middot; <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a> &middot; <a href="/mcp">MCP</a> &middot; <a href="/health" data-zh="服务状态">Status</a></div>
</footer>
${I18N_SCRIPT}
</body>
</html>`;
}

export function renderModelsHtml(origin, env, activeRoutes, networks) {
  const routes = Object.values(activeRoutes || {});
  const version = env?.SERVICE_VERSION || "6.2.9";
  const baseAddr =
    networks?.find((n) => n.network === "eip155:8453")?.payTo ||
    env?.PAY_TO_EVM ||
    "0x9552e7d327499a5cfcf3b250bab908da447a2666";
  const solAddr =
    networks?.find((n) => String(n.network || "").startsWith("solana:"))?.payTo ||
    env?.PAY_TO_SOLANA ||
    "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet";

  const activeTokenModels = TOKEN_MODELS.filter((m) => isModelEnabled(m, env));
  const rawTokenModels = activeTokenModels.length > 0 ? activeTokenModels : TOKEN_MODELS;
  const POPULAR_ORDER = [
    "gpt-6.2-sol",
    "claude-haiku-5-5",
    "gemini-3.8-flash",
    "gpt-6.2-astra",
    "gemini-4-argon",
    "claude-sonnet-5-5",
    "claude-opus-5-5",
    "gpt-6-astra",
    "gpt-6.1-sol",
    "gpt-6-sol",
    "gpt-6.1-terra",
    "claude-sonnet-5",
    "gemini-4-carbon",
    "sage-qwen-coder-32b",
    "sage-llama-3.3-70b",
  ];
  const rankOf = (id) => {
    const idx = POPULAR_ORDER.indexOf(id);
    if (idx >= 0) return idx;
    if (id.startsWith("claude-fable")) return 500;
    return 100;
  };
  const tokenModels = [...rawTokenModels].sort((a, b) => rankOf(a.id) - rankOf(b.id));
  const RETAIL_REF = {
    "claude-sonnet-5-5": { in: "3.00", out: "15.00", zhOff: "早鸟2.1折", enOff: "~78% off" },
    "claude-sonnet-5": { in: "3.00", out: "15.00", zhOff: "早鸟2.1折", enOff: "~78% off" },
    "claude-haiku-5-5": { in: "0.80", out: "4.00", zhOff: "早鸟0.4折", enOff: "~95% off" },
    "claude-opus-5-5": { in: "15.00", out: "75.00", zhOff: "早鸟0.85折", enOff: "~91% off" },
    "claude-opus-5": { in: "15.00", out: "75.00", zhOff: "早鸟1.1折", enOff: "~89% off" },
    "claude-fable-5-2": { in: "15.00", out: "75.00", zhOff: "早鸟1.7折", enOff: "~83% off" },
    "claude-fable-5-1": { in: "15.00", out: "75.00", zhOff: "早鸟2.1折", enOff: "~79% off" },
    "claude-fable-5": { in: "15.00", out: "75.00", zhOff: "早鸟2.1折", enOff: "~79% off" },
    "gpt-6.2-astra": { in: "2.50", out: "10.00", zhOff: "早鸟0.5折", enOff: "~95% off" },
    "gpt-6-astra": { in: "2.50", out: "10.00", zhOff: "早鸟0.6折", enOff: "~94% off" },
    "gpt-6.2-sol": { in: "0.40", out: "1.60", zhOff: "早鸟0.8折", enOff: "~92% off" },
    "gpt-6.1-sol": { in: "0.40", out: "1.60", zhOff: "早鸟0.8折", enOff: "~92% off" },
    "gpt-pro/gpt-6.2-astra": { in: "2.50", out: "10.00", zhOff: "早鸟0.9折", enOff: "~91% off" },
    "gpt-pro/gpt-6-astra": { in: "2.50", out: "10.00", zhOff: "早鸟1.1折", enOff: "~89% off" },
    "gpt-official/gpt-6.2-astra": { in: "2.50", out: "10.00", zhOff: "早鸟1.6折", enOff: "~84% off" },
    "gpt-official/gpt-6-astra": { in: "2.50", out: "10.00", zhOff: "早鸟2折", enOff: "~80% off" },
    "gemini-4-argon": { in: "1.25", out: "5.00", zhOff: "早鸟1.6折", enOff: "~84% off" },
    "gemini-4-carbon": { in: "1.25", out: "5.00", zhOff: "早鸟1.6折", enOff: "~84% off" },
    "gemini-3.8-flash": { in: "0.30", out: "2.50", zhOff: "早鸟1.5折", enOff: "~85% off" },
  };
  const groupIdsPresent = new Set(tokenModels.map((m) => m.group));
  const visibleGroups = MODEL_GROUPS.filter((g) => groupIdsPresent.has(g.id));

  const tokenRows = tokenModels
    .map((m) => {
      const badgeHtml = m.badge ? `<span class="badge">${escHtml(m.badge)}</span>` : "";
      const ref = RETAIL_REF[m.id];
      const offBadge = ref ? `<span class="badge off-tag" data-zh="${escHtml(ref.zhOff)}">${escHtml(ref.enOff)}</span>` : "";
      const inStrike = ref ? `<span class="strike">$${escHtml(ref.in)}</span>` : "";
      const outStrike = ref ? `<span class="strike">$${escHtml(ref.out)}</span>` : "";
      const ctxLabel = m.contextWindow ? `${Math.round(m.contextWindow / 1000)}k ctx` : "";
      const enTitle = escHtml(m.name);
      const zhTitle = escHtml(m.zhName || m.name);
      const enSub = escHtml((m.enDesc || "") + (ctxLabel ? ` · ${ctxLabel}` : ""));
      const zhSub = escHtml((m.zhDesc || m.enDesc || "") + (ctxLabel ? ` · ${ctxLabel}` : ""));
      return `<tr data-grp="${escHtml(m.group)}">
        <td><code class="copy-id" data-copy-id="${escHtml(m.id)}" title="Click to copy model ID">${escHtml(m.id)}</code>${badgeHtml}${offBadge}<div class="muted" style="margin-top:4px" data-zh="${escHtml(m.groupZh || m.groupEn)}">${escHtml(m.groupEn || m.provider)}</div></td>
        <td><strong data-zh="${zhTitle}">${enTitle}</strong><div class="muted" data-zh="${zhSub}">${enSub}</div></td>
        <td class="num"><strong>$${escHtml(m.inputUsdPer1M)}</strong>${inStrike}</td>
        <td class="num"><strong>$${escHtml(m.outputUsdPer1M)}</strong>${outStrike}</td>
      </tr>`;
    })
    .join("\n");

  const filterTabs = [
    `<button type="button" class="tab-btn active" data-filter="all" data-zh="全部模型 (${tokenModels.length})">All Models (${tokenModels.length})</button>`,
    ...visibleGroups.map(
      (g) =>
        `<button type="button" class="tab-btn" data-filter="${escHtml(g.id)}" data-zh="${escHtml(g.zhLabel)}">${escHtml(g.enLabel)}</button>`
    ),
  ].join("\n    ");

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

  const prepaidSnippet = `# 1. Create a key at ${origin}/keys and fund from ¥1 at ${origin}/topup
# 2. OpenAI SDK / Cursor / Cherry Studio / Cline:
OPENAI_BASE_URL=${origin}/v1
OPENAI_API_KEY=sk-sage-...

# 3. Claude Code / Anthropic SDK:
ANTHROPIC_BASE_URL=${origin}
ANTHROPIC_API_KEY=sk-sage-...

# 4. Remote MCP (40 tools):
${origin}/mcp?api_key=sk-sage-...`;

  const proxySnippet = `# Autonomous Agent (Zero API Key — Base or Solana USDC x402):
BASE_PRIVATE_KEY=0x... npx x402-llm-proxy

# Connect Claude Code, Cursor, or OpenAI SDK to local proxy:
ANTHROPIC_BASE_URL=http://127.0.0.1:4020 ANTHROPIC_API_KEY=x402 claude`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Models &amp; Pricing — Sage AI</title>
  <meta name="description" content="Per-token discount pricing for full-strength Claude 5.5, GPT-6.2, Gemini 4, plus 38 pay-per-call Solana, Polymarket, and live data x402 APIs." />
  <link rel="canonical" href="${escHtml(origin)}/models" />
  ${FAVICON_TAGS}
  <style>${BASE_CSS}</style>
</head>
<body>
${renderHeader("models")}
<main>
  <h1 data-zh="模型目录与透明报价">Models &amp; Transparent Pricing</h1>
  <p class="lead" data-zh-html="满血前沿大模型按真实 Token 计费（低至官价 2 折起），支持支付宝 / 微信 1 元起充值或 Base / Solana USDC 结算；同时提供 ${routes.length} 个按次付费 HTTP x402 接口。<a href='/keys'>创建密钥 &rarr;</a> &middot; <a href='/topup'>立即充值 &rarr;</a>">Full-strength frontier models billed per exact token (up to 80% off retail) via prepaid keys (Alipay / WeChat from &yen;1 or Base / Solana USDC), plus ${routes.length} pay-per-call HTTP x402 endpoints. <a href="/keys">Create API Key &rarr;</a> &middot; <a href="/topup">Top Up &rarr;</a></p>

  <div class="meta">
    <div><strong data-zh="版本：">Version:</strong> v${escHtml(version)}</div>
    <div><strong data-zh="兼容协议：">Protocols:</strong> OpenAI / Anthropic / MCP / x402 v2</div>
    <div><strong data-zh="支付方式：">Payment:</strong> <span data-zh="支付宝 · 微信 1元起 · PayPal · Base/Solana USDC">Alipay &middot; WeChat (&yen;1+) &middot; PayPal &middot; Base/Solana USDC</span></div>
    <div><strong data-zh="在线模型：">Models:</strong> ${tokenModels.length} <span data-zh="按Token模型">Per-Token</span> &middot; ${routes.length} <span data-zh="x402工具">x402 Tools</span></div>
  </div>

  <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap">
    <h2 style="margin-bottom:4px" data-zh="一、按百万 Token 折扣价目表（推荐：OpenAI / Anthropic / MCP 预付密钥）">1. Per-Token Frontier &amp; Economy Models (USD / 1M Tokens)</h2>
    <span class="muted" data-zh="点击任意模型 ID 即可复制">Click any model ID to copy</span>
  </div>
  <div class="tip-banner" data-zh-html="<strong>上线早鸟特惠价 · 百万 Token 计费换算：</strong>当前处于新站早鸟让利期（流量扩大后将逐步恢复标准价）。下表为<strong>每 100 万 Token（1M，约 60 万汉字 &asymp; 一整套《三体》全集字数）</strong>的单价，不是单次聊天费用！充 <strong>&yen;1 人民币</strong>可聊约 <strong>55 次满血 Claude Sonnet</strong>，或 <strong>1,500+ 次 GPT-6.2 Sol / Claude Haiku</strong>（灰色划线为官方原价参照）。">
    <strong>Early-Bird Launch Pricing &middot; How 1M Token Pricing Works:</strong> Special introductory rates (standard pricing will resume as volume grows). Prices below are per <strong>1,000,000 tokens (~750,000 words &mdash; roughly 10 full novels)</strong>, not per message! <strong>$0.13 (&yen;1)</strong> runs ~55 full-IQ Claude Sonnet calls or 1,500+ GPT-6.2 Sol / Claude Haiku calls (struck-through prices show official retail benchmarks).
  </div>
  <div class="tabs" id="modelTabs">
    ${filterTabs}
  </div>
  <div style="overflow-x:auto">
    <table id="tokenModelTable">
      <thead>
        <tr>
          <th style="width:28%" data-zh="模型 ID / 折扣">Model ID &amp; Discount</th>
          <th data-zh="模型名称与说明">Model &amp; Specification</th>
          <th class="num" style="width:14%" data-zh="输入 / 百万Token">Input / 1M</th>
          <th class="num" style="width:14%" data-zh="输出 / 百万Token">Output / 1M</th>
        </tr>
      </thead>
      <tbody>
${tokenRows}
      </tbody>
    </table>
  </div>
  <p class="muted" style="margin-top:10px" data-zh="说明：账户余额以 USDC 美元计价（1 元人民币约合 0.13 USDC，¥8 = $1.00，¥36 = $5.00，¥72 = $10.00），无月费、无最低消费、余额长期有效。">Note: Key balances are denominated in USD/USDC (&yen;8 = $1.00, &yen;36 = $5.00, &yen;72 = $10.00; any custom integer from &yen;1). No monthly subscription, credits never expire.</p>

  <h2 id="quickstart" data-zh="二、30 秒快速接入">2. 30-Second Quickstart</h2>
  <div class="grid2">
    <div>
      <h3 data-zh-html="预付密钥直连（<a href='/keys'>获取密钥</a> · <a href='/topup'>1元起充值</a>）">Prepaid API Key (<a href="/keys">Create Key</a> &middot; <a href="/topup">Top Up from &yen;1</a>)</h3>
      <pre>${escHtml(prepaidSnippet)}</pre>
    </div>
    <div>
      <h3 data-zh-html="Agent 无密钥自动付费（<a href='https://github.com/mazhic87/x402-llm-proxy' target='_blank' rel='noopener'>x402-llm-proxy</a>）">Keyless x402 Agent Proxy (<a href="https://github.com/mazhic87/x402-llm-proxy" target="_blank" rel="noopener">x402-llm-proxy</a>)</h3>
      <pre>${escHtml(proxySnippet)}</pre>
    </div>
  </div>

  <h2 data-zh="三、HTTP x402 四档动态上下文阶梯报价（无密钥按次自动匹配，最高 180k Token）">3. Auto-Tiered HTTP x402 LLM Pricing (Keyless Pay-Per-Call · Up to 180k Tokens)</h2>
  <p class="muted" style="margin:0 0 12px" data-zh="x402 按次调用不再局限于 12k 上下文：网关会根据每次请求的输入 Token 数与 max_tokens 自动匹配最低适用阶梯并返回精准 HTTP 402 报价，支持最高 180k 输入 Token 与 16,384 输出 Token（也可传 tier 参数手动指定档位）。">No longer capped at 12k tokens: every x402 LLM call automatically selects the lowest matching tier based on prompt tokens &amp; requested <code>max_tokens</code> (up to 180k input &amp; 16,384 output tokens) and returns an exact HTTP 402 quote.</p>
  <div style="overflow-x:auto">
    <table>
      <thead>
        <tr>
          <th style="width:24%" data-zh="x402 端点">Endpoint</th>
          <th class="num" data-zh="T1 标准 (&le;12k)">Standard (&le;12k)</th>
          <th class="num" data-zh="T2 长文 (&le;36k)">Extended (&le;36k)</th>
          <th class="num" data-zh="T3 深度 (&le;96k)">Deep (&le;96k)</th>
          <th class="num" data-zh="T4 超长 (&le;180k)">Ultra (&le;180k)</th>
        </tr>
      </thead>
      <tbody>
${llmRoutes
  .filter((r) => Array.isArray(r.tierSchedule) && r.tierSchedule.length === 4)
  .map(
    (r) =>
      `<tr><td><code>${escHtml(r.path)}</code><div class="muted">${escHtml(r.name)}</div></td>` +
      r.tierSchedule.map((t) => `<td class="num">${escHtml(t.price_usdc)} USDC<div class="muted">&le;${t.max_output_tokens} out</div></td>`).join("") +
      `</tr>`
  )
  .join("\n")}
      </tbody>
    </table>
  </div>

  <h2 data-zh="四、Solana、预测市场与实时数据工具（按次计费 / MCP）">4. Solana, Prediction Markets &amp; Live Data Tools (Per-Call / MCP)</h2>
  <div style="overflow-x:auto">
    <table>
      <thead><tr><th style="width:28%" data-zh="接口路径">Endpoint</th><th data-zh="服务说明">Service</th><th class="num" style="width:15%" data-zh="单次价格">Price</th></tr></thead>
      <tbody>
${renderRows(dataRoutes)}
      </tbody>
    </table>
  </div>

  <details>
    <summary data-zh="展开查看全部按次计费 LLM 端点详情（${llmRoutes.length} 个）">Show All Per-Call HTTP x402 LLM Route Descriptions (${llmRoutes.length})</summary>
    <div style="margin-top:12px;overflow-x:auto">
      <table>
        <thead><tr><th style="width:28%">Endpoint</th><th>Model &amp; Specification</th><th class="num" style="width:15%">From</th></tr></thead>
        <tbody>
${renderRows(llmRoutes)}
        </tbody>
      </table>
    </div>
  </details>
  <p class="muted" style="margin-top:10px" data-zh-html="完整 ${routes.length} 个接口规范见 <a href='/openapi.json'>/openapi.json</a> 与 <a href='/llms.txt'>/llms.txt</a>。">All ${routes.length} endpoints are specified in <a href="/openapi.json">/openapi.json</a> and <a href="/llms.txt">/llms.txt</a>.</p>

  <footer>
    <div>Base: <code>${escHtml(baseAddr)}</code> &middot; Solana: <code>${escHtml(solAddr)}</code> &middot; <span data-zh="售后支持：">Support: </span><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></div>
    <div><a href="/" data-zh="&larr; 首页">&larr; Home</a> &middot; <a href="/keys" data-zh="密钥管理">API Keys</a> &middot; <a href="/topup" data-zh="立即充值">Top-Up</a> &middot; <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a> &middot; <a href="/health" data-zh="状态">Status</a></div>
  </footer>
</main>
<script>
(function(){
  const tabs = document.querySelectorAll("#modelTabs .tab-btn");
  const rows = document.querySelectorAll("#tokenModelTable tbody tr");
  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabs.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const f = btn.getAttribute("data-filter");
      rows.forEach((tr) => {
        tr.style.display = (f === "all" || tr.getAttribute("data-grp") === f) ? "" : "none";
      });
    });
  });
  document.querySelectorAll("code.copy-id").forEach((el) => {
    el.addEventListener("click", async () => {
      const id = el.getAttribute("data-copy-id");
      try {
        await navigator.clipboard.writeText(id);
        const old = el.textContent;
        el.textContent = window.__sageLang === "zh" ? "已复制: " + id : "Copied: " + id;
        setTimeout(() => { el.textContent = old; }, 1100);
      } catch {}
    });
  });
})();
</script>
${I18N_SCRIPT}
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
  <meta name="description" content="Create and manage multiple Sage AI API keys, export local backups, run live connectivity tests, inspect balances and logs, and connect Claude Code, Cursor, Cline, or Remote MCP." />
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
  <h1 data-zh="API 密钥管理">API Keys</h1>
  <p class="lead" data-zh-html="免注册即可按用途创建任意多个独立密钥（如 Claude Code、Cursor、Cline、MCP 或交易脚本），各自独立统计余额、消耗与调用日志。需要充值？<a href='/topup'>前往充值页（1元起）&rarr;</a>">Create and manage multiple named keys for Claude Code, Cursor, Cline, MCP, or trading bots. Each key tracks its own balance, spend, and request history. Need funds? <a href="/topup">Go to Top-Up (from &yen;1) &rarr;</a></p>

  <section class="card" id="trialCard" style="border-color:#b7dfc4;background:linear-gradient(135deg,#f6fcf8 0%,#ffffff 100%)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
      <h3 style="margin:0;color:#145a32" data-zh="免费在线验货（免注册、免充值，每 IP 每日 2 次）">Free Live Model Check (Zero Balance Needed &middot; 2/day)</h3>
      <span style="font-size:12px;color:#1b6e3c;font-weight:600" id="trialQuotaLabel" data-zh="实连真实上游满血模型 · 0 元验真伪">Direct live upstream &middot; $0 to verify</span>
    </div>
    <p class="muted" style="margin:0 0 12px;font-size:13px" data-zh="担心是不是满血模型或延迟高？不用先花钱，直接发一句实测真实 Claude Sonnet 5.5 / GPT-6.2 / Gemini 4，满意再 1 元起充或兑换体验码。">Want to verify real model quality and latency before spending a cent? Send a live test prompt directly to upstream Claude Sonnet 5.5, GPT-6.2, or Gemini 4 right now.</p>
    <div class="row" style="margin-bottom:10px">
      <select id="trialModel" style="max-width:290px">
        <option value="claude-sonnet-5-5">claude-sonnet-5-5 ($0.65/$3.25 · Flagship)</option>
        <option value="gpt-6.2-sol">gpt-6.2-sol ($0.03/$0.15 · Ultra Cheap)</option>
        <option value="claude-haiku-5-5">claude-haiku-5-5 ($0.035/$0.18 · Fast)</option>
        <option value="gemini-3.8-flash">gemini-3.8-flash ($0.06/$0.30 · Fast)</option>
      </select>
      <input id="trialPrompt" type="text" maxlength="240" value="Reply in one concise sentence confirming you are online, plus a 1-line Python quicksort." data-zh-ph="输入任意测试问题（如：用一句话证明你是满血模型并写1行Python快排）" autocomplete="off" />
      <button type="button" id="btnRunTrial" style="background:#167942" data-zh="免费验货">Run Free Check</button>
    </div>
    <div id="trialOut" class="test-out"></div>
    <div id="trialCta" style="display:none;margin-top:10px;gap:8px;flex-wrap:wrap;align-items:center">
      <a class="btn-pill" href="/topup" style="padding:6px 14px;font-size:12.5px" data-zh="满意？支付宝/微信 1元起充 &rarr;">Looks good? Top-Up from &yen;1 &rarr;</a>
      <a class="btn-pill sec" href="/topup#redeemBox" style="padding:6px 14px;font-size:12.5px" data-zh="使用体验兑换码 &rarr;">Redeem Voucher Code &rarr;</a>
    </div>
  </section>

  <section class="card">
    <h3 data-zh="创建新 API 密钥">Create New API Key</h3>
    <label for="newKeyName" data-zh="密钥备注名称（例如：Claude Code、Cursor、主力开发）">Key Label (e.g. Claude Code, Cursor, Trading Bot)</label>
    <div class="row">
      <input id="newKeyName" type="text" maxlength="48" placeholder="e.g. Claude Code" data-zh-ph="例如：Cursor 开发、主力脚本" autocomplete="off" />
      <button type="button" id="btnCreateKey" data-zh="创建密钥">Create Key</button>
    </div>
    <div id="createMsg" class="notice"></div>
    <details style="margin-top:12px">
      <summary data-zh="导入已有密钥（从其他电脑、浏览器或备份文件恢复）">Import an Existing Key (from another browser or device)</summary>
      <div class="row" style="margin-top:10px">
        <input id="importKeyInput" class="mono" type="text" placeholder="sk-sage-..." data-zh-ph="粘贴完整的 sk-sage-... 密钥" autocomplete="off" spellcheck="false" />
        <button type="button" class="sec" id="btnImportKey" data-zh="导入到列表">Add to List</button>
      </div>
    </details>
  </section>

  <section class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
      <h3 style="margin:0"><span data-zh="我的 API 密钥">Your API Keys</span> (<span id="keyCount">0</span>)</h3>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span class="muted" id="totalBalLabel" style="font-size:13px"></span>
        <button type="button" class="sec sm" id="btnExportKeys" data-zh="导出备份">Export Backup</button>
        <button type="button" class="sec sm" id="btnRefreshAll" data-zh="刷新余额">Refresh Balances</button>
      </div>
    </div>
    <div id="keysEmpty" class="muted" style="padding:14px 0" data-zh="当前浏览器还没有保存任何密钥，请先在上方创建一个。">No keys saved in this browser yet. Create your first key above.</div>
    <div id="keysTableWrap" style="display:none;overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th data-zh="名称与密钥">Name &amp; Key</th>
            <th class="num" data-zh="实时余额">Balance</th>
            <th class="num" data-zh="已耗 / 次数">Spent / Calls</th>
            <th class="num" data-zh="操作">Actions</th>
          </tr>
        </thead>
        <tbody id="keysTbody"></tbody>
      </table>
    </div>
    <div id="listMsg" class="notice"></div>
    <p class="muted" style="margin:12px 0 0;font-size:12.5px" data-zh="免注册模式：密钥仅保存在当前浏览器本地。建议点击「导出备份」保存副本，换电脑或清理缓存后可随时粘贴导入恢复，余额永久保存在云端不会丢失。">Zero-signup mode: keys are saved locally in this browser. Click <strong>Export Backup</strong> to store a copy safely before switching devices or clearing browser cache &mdash; your balances remain safely on our servers.</p>
  </section>

  <section class="card" id="detailCard" style="display:none">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      <h3 style="margin:0"><span data-zh="快速接入与在线测通">Quick Connect &amp; Live Test</span> &mdash; <span id="selName">-</span></h3>
      <a class="btn-pill" id="selTopupLink" href="/topup" style="padding:6px 14px;font-size:12.5px" data-zh="为该密钥充值 &rarr;">Top Up This Key &rarr;</a>
    </div>
    <div class="kv" style="margin-bottom:14px">
      <div><span data-zh="当前余额">Balance</span><strong id="detBal">-</strong></div>
      <div><span data-zh="累计消耗">Spent</span><strong id="detUsed">-</strong></div>
      <div><span data-zh="调用次数">Requests</span><strong id="detReqs">-</strong></div>
      <div><span data-zh="状态">Status</span><strong id="detStatus">-</strong></div>
    </div>
    <label data-zh="远程 MCP 一键连接地址（Cline / Cursor / Claude Desktop / Cherry Studio）">Remote MCP URL (Cline / Cursor / Claude Desktop / Cherry Studio)</label>
    <div class="row" style="margin-bottom:12px">
      <input id="mcpUrlBox" class="mono" type="text" readonly />
      <button type="button" class="sec sm" id="btnCopyMcp" data-zh="复制">Copy</button>
    </div>
    <div class="muted" style="font-size:12.5px;margin-bottom:14px">
      OpenAI Base URL: <code>${escHtml(origin)}/v1</code> &middot; Anthropic Base URL: <code>${escHtml(origin)}</code>
    </div>

    <div style="padding-top:14px;border-top:1px solid #efe7d4;margin-bottom:12px">
      <label for="testModel" data-zh="一键在线测通（验证密钥状态、网关延迟或实发一句话对话）">1-Click Live Connectivity Test (Verify Auth, Latency, or Real Model Reply)</label>
      <div class="row">
        <select id="testModel">
          <option value="gpt-6.2-sol">gpt-6.2-sol ($0.03/$0.15 / 1M &middot; Ultra Cheap)</option>
          <option value="claude-haiku-5-5">claude-haiku-5-5 ($0.035/$0.18 / 1M &middot; Fast)</option>
          <option value="claude-sonnet-5-5">claude-sonnet-5-5 ($0.65/$3.25 / 1M &middot; Flagship)</option>
          <option value="gemini-3.8-flash">gemini-3.8-flash ($0.06/$0.30 / 1M &middot; Fast)</option>
          <option value="sage-qwen-coder-32b">sage-qwen-coder-32b ($0.12/$0.36 / 1M &middot; Coding)</option>
        </select>
        <button type="button" class="sm" id="btnTestChat" data-zh="发送测试对话">Send Test Message</button>
        <button type="button" class="sec sm" id="btnTestPing" data-zh="免费测网关鉴权">Free Gateway Check</button>
      </div>
      <div id="testOut" class="test-out"></div>
    </div>

    <details>
      <summary data-zh="最近调用明细与充值记录">Recent Usage &amp; Top-Up History</summary>
      <div id="historyBox" style="margin-top:10px;font-size:12.5px" class="muted">Loading...</div>
    </details>
  </section>

  <footer>
    <div><span data-zh="售后与技术支持：">Support: </span><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> &middot; <a href="${GITHUB_URL}" target="_blank" rel="noopener">GitHub</a> &middot; <a href="/health" data-zh="实时状态">Status</a></div>
    <div><a href="/" data-zh="&larr; 首页">&larr; Home</a> &middot; <a href="/models" data-zh="模型与价格">Models &amp; Pricing</a> &middot; <a href="/topup" data-zh="前往充值 &rarr;">Top-Up &rarr;</a></div>
  </footer>
</main>
${I18N_SCRIPT}
<script>
(function () {
  const $ = (id) => document.getElementById(id);
  const ORIGIN = ${JSON.stringify(origin)};
  let selectedKey = null;
  const isZh = () => window.__sageLang === "zh";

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
    $("detStatus").textContent = k.enabled ? (isZh() ? "启用中" : "Active") : (isZh() ? "已停用" : "Disabled");
    $("mcpUrlBox").value = ORIGIN + "/mcp?api_key=" + rawKey;
    $("selTopupLink").href = "/topup";
    const logs = (info.usage_logs || []).slice(0, 10);
    const tops = (info.topups || []).slice(0, 10);
    let html = "";
    if (tops.length) {
      html += "<strong>" + (isZh() ? "充值记录" : "Top-Ups") + "</strong><ul>" + tops.map((t) => "<li>+" + esc(t.amount_usd) + " USDC (" + esc(t.method) + ") &middot; " + esc(String(t.created_at || "").slice(0, 19).replace("T", " ")) + "</li>").join("") + "</ul>";
    }
    if (logs.length) {
      html += "<strong>" + (isZh() ? "最近调用" : "Recent Calls") + "</strong><ul>" + logs.map((l) => "<li><code>" + esc(l.endpoint) + "</code> &middot; -" + esc(l.cost_usd) + " USDC &middot; HTTP " + esc(l.status) + " &middot; " + esc(String(l.created_at || "").slice(0, 19).replace("T", " ")) + "</li>").join("") + "</ul>";
    }
    $("historyBox").innerHTML = html || (isZh() ? "该密钥暂无充值或调用记录。" : "No top-ups or API calls recorded for this key yet.");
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
    const zh = isZh();
    ring.forEach((item) => {
      const info = liveCache.get(item.key);
      const k = info?.ok ? info.key : null;
      if (k) totalMicros += Number(k.balance_micros || 0);
      const tr = document.createElement("tr");
      const name = k?.name || item.name || "API Key";
      const prefix = k?.key_prefix || item.prefix || (item.key.slice(0, 12) + "****" + item.key.slice(-4));
      const statusBadge = k
        ? (k.enabled ? '<span class="pill on">' + (zh ? '启用中' : 'Active') + '</span>' : '<span class="pill off">' + (zh ? '已停用' : 'Disabled') + '</span>')
        : (info && !info.ok ? '<span class="pill off">' + (zh ? '无效' : 'Invalid') + '</span>' : '<span class="muted">' + (zh ? '查询中...' : 'Checking...') + '</span>');
      const balTxt = k ? (Number(k.balance_usd).toFixed(4) + " USDC") : "-";
      const spentTxt = k ? (Number(k.used_usd).toFixed(4) + " / " + (k.request_count ?? 0)) : "-";
      tr.innerHTML =
        '<td><div><strong>' + esc(name) + '</strong> ' + statusBadge + '</div><div class="muted" style="font-size:12px"><code>' + esc(prefix) + '</code></div></td>' +
        '<td class="num"><strong>' + esc(balTxt) + '</strong></td>' +
        '<td class="num muted">' + esc(spentTxt) + '</td>' +
        '<td class="num"><div class="act">' +
          '<button type="button" class="sec sm" data-act="select">' + (zh ? '详情/测通' : 'Inspect') + '</button>' +
          '<button type="button" class="sec sm" data-act="copy">' + (zh ? '复制' : 'Copy') + '</button>' +
          '<button type="button" class="sm" data-act="topup">' + (zh ? '充值' : 'Top Up') + '</button>' +
          (k ? '<button type="button" class="sec sm" data-act="toggle">' + (k.enabled ? (zh ? '停用' : 'Disable') : (zh ? '启用' : 'Enable')) + '</button>' : '') +
          '<button type="button" class="sm btn-danger" data-act="delete">' + (zh ? '删除' : 'Delete') + '</button>' +
        '</div></td>';

      tr.querySelector('[data-act="select"]').addEventListener("click", () => {
        $("testOut").className = "test-out";
        renderDetail(item.key);
      });
      tr.querySelector('[data-act="copy"]').addEventListener("click", async (ev) => {
        try {
          await navigator.clipboard.writeText(item.key);
          const old = ev.target.textContent;
          ev.target.textContent = isZh() ? "已复制" : "Copied";
          setTimeout(() => { ev.target.textContent = old; }, 1200);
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
        const msg = isZh()
          ? (hasBal ? "该密钥仍有 " + k.balance_usd + " USDC 余额！确认从云端和本地永久删除？" : "确认永久删除密钥「" + name + "」？")
          : (hasBal ? "This key still has " + k.balance_usd + " USDC! Delete permanently from server and browser?" : "Delete key '" + name + "' permanently?");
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
          showMsg($("listMsg"), isZh() ? "密钥已删除。" : "Key deleted.", "ok");
        } catch (e) {
          showMsg($("listMsg"), e.message || "Delete failed", "err");
        }
      });
      tbody.appendChild(tr);
    });
    $("totalBalLabel").textContent = (zh ? "总余额: " : "Total: ") + (totalMicros / 1_000_000).toFixed(4) + " USDC";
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

  $("btnExportKeys").addEventListener("click", () => {
    const ring = loadRing();
    if (!ring.length) {
      return showMsg($("listMsg"), isZh() ? "当前没有可导出的密钥。" : "No keys saved to export yet.", "err");
    }
    const day = new Date().toISOString().slice(0, 10);
    const lines = [
      "# Sage AI API Keys Backup (" + new Date().toISOString() + ")",
      "# Keep this file private — anyone with a key can use its balance.",
      "OpenAI Base URL: " + ORIGIN + "/v1",
      "Anthropic Base URL: " + ORIGIN,
      "Support: ${SUPPORT_EMAIL}",
      "",
    ];
    ring.forEach((item, i) => {
      const info = liveCache.get(item.key);
      const bal = info?.ok ? (info.key.balance_usd + " USDC") : "unknown";
      lines.push((i + 1) + ". " + (item.name || "API Key") + " (balance at export: " + bal + ")");
      lines.push("   Key: " + item.key);
      lines.push("   MCP: " + ORIGIN + "/mcp?api_key=" + item.key);
      lines.push("");
    });
    lines.push("JSON_BACKUP=" + JSON.stringify(ring));
    const blob = new Blob([lines.join("\\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sage-api-keys-backup-" + day + ".txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showMsg($("listMsg"), isZh() ? "已导出 " + ring.length + " 条密钥备份文件，请妥善保管。" : "Exported " + ring.length + " key(s) to a local backup file.", "ok");
  });

  $("btnTestPing").addEventListener("click", async () => {
    if (!selectedKey) return;
    const out = $("testOut");
    out.className = "test-out show";
    out.textContent = isZh() ? "正在检测网关延迟与密钥鉴权（免费）..." : "Checking gateway latency and key authentication (free)...";
    $("btnTestPing").disabled = true;
    const t0 = performance.now();
    try {
      const [rMe, rModels] = await Promise.all([
        fetch("/v1/keys/me", { headers: { Authorization: "Bearer " + selectedKey } }),
        fetch("/v1/models", { headers: { Authorization: "Bearer " + selectedKey } })
      ]);
      const ms = Math.round(performance.now() - t0);
      const dMe = await rMe.json().catch(() => ({}));
      const dMod = await rModels.json().catch(() => ({}));
      if (!rMe.ok || !dMe.ok) throw new Error(dMe.error?.message || ("HTTP " + rMe.status));
      const mCount = Array.isArray(dMod?.data) ? dMod.data.length : 0;
      const k = dMe.key;
      out.className = "test-out show ok";
      out.textContent = isZh()
        ? ("网关与鉴权正常 (HTTP 200 · " + ms + "ms)\\n密钥状态: " + (k.enabled ? "启用中" : "已停用") + " · 当前余额: " + k.balance_usd + " USDC\\n可用按 Token 模型数: " + mCount + " 个（免费检测，消耗 0 USDC）")
        : ("Gateway & Auth OK (HTTP 200 · " + ms + "ms)\\nKey Status: " + (k.enabled ? "Active" : "Disabled") + " · Balance: " + k.balance_usd + " USDC\\nLive Per-Token Models: " + mCount + " (Free check, 0 USDC spent)");
    } catch (e) {
      out.className = "test-out show err";
      out.textContent = (isZh() ? "检测失败: " : "Check failed: ") + (e.message || String(e));
    } finally {
      $("btnTestPing").disabled = false;
    }
  });

  $("btnTestChat").addEventListener("click", async () => {
    if (!selectedKey) return;
    const model = $("testModel").value;
    const out = $("testOut");
    out.className = "test-out show";
    out.textContent = isZh() ? ("正在向 " + model + " 发送测试对话...") : ("Sending live test prompt to " + model + "...");
    $("btnTestChat").disabled = true;
    const t0 = performance.now();
    try {
      const r = await fetch("/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + selectedKey },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply with exactly: Sage AI OK" }],
          max_tokens: 32
        })
      });
      const ms = Math.round(performance.now() - t0);
      const d = await r.json().catch(() => ({}));
      if (r.status === 402) {
        out.className = "test-out show";
        out.textContent = isZh()
          ? ("密钥鉴权有效，但当前余额不足以发起付费对话（HTTP 402 · " + ms + "ms）。\\n可点击右侧「免费测网关鉴权」零成本测通，或前往 /topup 最低 1 元充值后再试。")
          : ("Key authenticated, but balance is insufficient for a paid chat call (HTTP 402 · " + ms + "ms).\\nRun Free Gateway Check above, or fund from ¥1 on /topup to test live LLM replies.");
        return;
      }
      if (!r.ok) throw new Error(d.error?.message || ("HTTP " + r.status));
      const reply = d.choices?.[0]?.message?.content || JSON.stringify(d).slice(0, 160);
      const u = d.usage || {};
      out.className = "test-out show ok";
      out.textContent = isZh()
        ? ("实测通过 (HTTP 200 · " + ms + "ms · 模型: " + (d.model || model) + ")\\n模型回复: " + String(reply).trim() + "\\nToken 用量: prompt=" + (u.prompt_tokens ?? "-") + ", completion=" + (u.completion_tokens ?? "-"))
        : ("Live Test Passed (HTTP 200 · " + ms + "ms · Model: " + (d.model || model) + ")\\nReply: " + String(reply).trim() + "\\nTokens: prompt=" + (u.prompt_tokens ?? "-") + ", completion=" + (u.completion_tokens ?? "-"));
      liveCache.set(selectedKey, await fetchKeyInfo(selectedKey));
      renderTable();
      renderDetail(selectedKey);
    } catch (e) {
      out.className = "test-out show err";
      out.textContent = (isZh() ? "测试调用失败: " : "Live test failed: ") + (e.message || String(e));
    } finally {
      $("btnTestChat").disabled = false;
    }
  });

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
      showMsg($("createMsg"), isZh()
        ? ("已创建密钥「" + d.name + "」: " + d.api_key + "（已保存到当前浏览器，建议顺手点击「导出备份」留存）。")
        : ("Created key '" + d.name + "': " + d.api_key + " (saved locally — copy or export backup to keep it safe)."), "ok");
    } catch (e) {
      showMsg($("createMsg"), e.message, "err");
    } finally {
      $("btnCreateKey").disabled = false;
    }
  });

  $("btnImportKey").addEventListener("click", async () => {
    const raw = $("importKeyInput").value.trim();
    if (!raw.startsWith("sk-sage-")) return showMsg($("createMsg"), isZh() ? "请输入有效的 sk-sage-... 密钥。" : "Enter a valid sk-sage-... key.", "err");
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
      showMsg($("createMsg"), isZh()
        ? ("已导入密钥「" + info.key.name + "」（当前余额：" + info.key.balance_usd + " USDC）。")
        : ("Imported key '" + info.key.name + "' (balance: " + info.key.balance_usd + " USDC)."), "ok");
    } catch (e) {
      showMsg($("createMsg"), e.message, "err");
    } finally {
      $("btnImportKey").disabled = false;
    }
  });

  $("btnCopyMcp").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("mcpUrlBox").value);
      const old = $("btnCopyMcp").textContent;
      $("btnCopyMcp").textContent = isZh() ? "已复制" : "Copied";
      setTimeout(() => { $("btnCopyMcp").textContent = old; }, 1200);
    } catch {}
  });

  function syncTrialPromptDefault() {
    const inp = $("trialPrompt");
    if (!inp) return;
    const enDef = "Reply in one concise sentence confirming you are online, plus a 1-line Python quicksort.";
    const zhDef = "用一句话确认你已在线，并写出 1 行 Python 快速排序核心代码。";
    if (isZh() && inp.value === enDef) inp.value = zhDef;
    else if (!isZh() && inp.value === zhDef) inp.value = enDef;
  }

  $("btnRunTrial").addEventListener("click", async () => {
    const model = $("trialModel").value;
    const prompt = ($("trialPrompt").value || "").trim();
    const out = $("trialOut");
    out.className = "test-out show";
    out.textContent = isZh()
      ? ("正在直连真实上游 " + model + " 验货（完全免费）...")
      : ("Calling live upstream " + model + " (free verification)...");
    $("btnRunTrial").disabled = true;
    try {
      const r = await fetch("/v1/trial/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, prompt })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 429) {
        out.className = "test-out show";
        out.textContent = isZh()
          ? "今日当前 IP 免费验货次数已用完（每日 2 次）。可前往 /topup 最低 1 元充值或使用早鸟体验兑换码继续使用！"
          : (d.error?.message || "Daily free check limit reached (2/day per IP). Top up from ¥1 at /topup or redeem a voucher code.");
        $("trialCta").style.display = "flex";
        return;
      }
      if (!r.ok || !d.ok) throw new Error(d.error?.message || ("HTTP " + r.status));
      out.className = "test-out show ok";
      out.textContent = isZh()
        ? ("验货通过 (HTTP 200 · " + d.latency_ms + "ms · 模型: " + d.model + ")\\n模型回复:\\n" + String(d.reply || "").trim() + "\\n\\nToken: prompt=" + (d.prompt_tokens ?? "-") + ", completion=" + (d.completion_tokens ?? "-") + " · 今日免费验货剩余 " + d.remaining_today + "/" + d.daily_limit + " 次")
        : ("Verified Live (HTTP 200 · " + d.latency_ms + "ms · Model: " + d.model + ")\\nReply:\\n" + String(d.reply || "").trim() + "\\n\\nTokens: prompt=" + (d.prompt_tokens ?? "-") + ", completion=" + (d.completion_tokens ?? "-") + " · Free checks left today: " + d.remaining_today + "/" + d.daily_limit);
      $("trialCta").style.display = "flex";
    } catch (e) {
      out.className = "test-out show err";
      out.textContent = (isZh() ? "验货请求失败: " : "Live check failed: ") + (e.message || String(e));
    } finally {
      $("btnRunTrial").disabled = false;
    }
  });

  $("btnRefreshAll").addEventListener("click", refreshAll);
  window.addEventListener("sage:lang", () => {
    syncTrialPromptDefault();
    renderTable();
    if (selectedKey) renderDetail(selectedKey);
  });
  syncTrialPromptDefault();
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
  <h1 data-zh="API 密钥即时充值">API Key &amp; Instant Top-Up</h1>
  <p class="lead" data-zh-html="支持 <strong>支付宝、微信支付、PayPal、Google Pay</strong> 满 1 元自定义充值，或 <strong>Base / Solana USDC</strong> 链上秒充。按次调用的 x402 Agent（<a href='https://github.com/mazhic87/x402-llm-proxy' target='_blank' rel='noopener'><code>npx x402-llm-proxy</code></a>）无需预充值。">Fund a prepaid key with <strong>Alipay, WeChat Pay, PayPal, Google Pay</strong>, or <strong>Base / Solana USDC</strong>. Pay-per-call x402 agents (<a href="https://github.com/mazhic87/x402-llm-proxy" target="_blank" rel="noopener"><code>npx x402-llm-proxy</code></a>) do not require pre-funding.</p>

  <section class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
      <h3 style="margin:0" data-zh="1. 选择或输入充值密钥">1. Target API Key</h3>
      <a href="/keys" style="font-size:13px" data-zh="创建或管理多个密钥 &rarr;">Create or Manage Multiple Keys &rarr;</a>
    </div>
    <div id="pickerWrap" style="display:none;margin-bottom:10px">
      <label for="keyPicker" data-zh="从已保存密钥中切换">Choose Saved Key</label>
      <select id="keyPicker"></select>
    </div>
    <label for="apiKey" data-zh-html="API 密钥（<code>sk-sage-...</code> — 留空直接下单将自动为您生成新密钥）">API Key (<code>sk-sage-...</code> &mdash; or leave blank to auto-create on checkout)</label>
    <div class="row">
      <input id="apiKey" class="mono" type="text" placeholder="sk-sage-..." data-zh-ph="sk-sage-...（留空则自动新建）" autocomplete="off" spellcheck="false" />
      <button type="button" class="sec" id="btnCheck" data-zh="查询余额">Check Balance</button>
    </div>
    <div id="keyMsg" class="notice"></div>
    <div id="keyStats" class="kv" style="display:none">
      <div><span data-zh="密钥前缀">Key Prefix</span><strong id="stPrefix">-</strong></div>
      <div><span data-zh="实时余额">Balance</span><strong id="stBal">-</strong></div>
      <div><span data-zh="已消耗">Spent</span><strong id="stUsed">-</strong></div>
      <div><span data-zh="调用次数">Requests</span><strong id="stReqs">-</strong></div>
    </div>
  </section>

  <section class="card">
    <h3 data-zh="2. 快捷充值 — 支付宝 · 微信支付 · PayPal · Google Pay">2. Quick Checkout &mdash; Alipay &middot; WeChat Pay &middot; PayPal &middot; Google Pay</h3>
    <p class="muted" style="margin:0 0 12px" data-zh-html="无需加密钱包，无需海外银行卡。输入任意整数金额（最低 <strong>&yen;1</strong> 起充）或选择常用档位，付款后系统数秒内自动到账（若上方未填密钥将自动创建）。">No crypto wallet required. Enter any custom amount from <strong>&yen;1</strong> (or pick a preset) and pay via Alipay, WeChat Pay, PayPal, or Google Pay &mdash; your API key is auto-generated if empty and credited automatically within seconds.</p>
    <div class="presets">
      <button type="button" class="sec" data-rmb="1">&yen;1 (~$0.13)</button>
      <button type="button" class="sec" data-rmb="8">&yen;8 ($1.00)</button>
      <button type="button" class="sec sel" data-rmb="36">&yen;36 ($5.00)</button>
      <button type="button" class="sec" data-rmb="72">&yen;72 ($10.00)</button>
    </div>
    <div class="row">
      <input id="fiatRmb" class="mono" type="number" min="1" max="2000" step="1" value="36" placeholder="Custom CNY (min 1)" data-zh-ph="自定义人民币金额（最低 1 元）" />
      <button type="button" id="btnFiatPay">Pay &yen;36 Now (Alipay / WeChat / PayPal)</button>
      <button type="button" class="sec" id="btnFiatSync" data-zh="同步已付订单">Sync Paid Order</button>
    </div>
    <div id="fiatPreview" class="muted" style="margin-top:8px;font-size:13px">Estimated credit: <strong>$5.000000 USDC</strong> (Min &yen;1, any integer CNY)</div>
    <p class="muted" style="margin:6px 0 0;font-size:12.5px" data-zh="温馨提示：为保障您的订单安全及后续回执查询，合作收银台在您首次下单时会进行一次简短的一次性验证；同一浏览器后续充值无需重复验证，可直接完成支付，敬请谅解。">Note: For order protection and receipt lookup, our checkout partner requires a quick one-time verification on your first checkout. Subsequent top-ups in the same browser skip verification and complete directly.</p>
    <div id="fiatMsg" class="notice"></div>
    <details style="margin-top:12px">
      <summary data-zh="已在爱发电付款？凭订单号立即自助核验入账">Already paid on Afdian? Claim by Order Number</summary>
      <div class="row" style="margin-top:10px">
        <input id="afdianOrderNo" class="mono" type="text" placeholder="Afdian order number (e.g. 20261129...)" data-zh-ph="输入爱发电订单号（例如 20261129...）" autocomplete="off" spellcheck="false" />
        <button type="button" class="sec" id="btnFiatClaim" data-zh="核验入账">Claim Order</button>
      </div>
    </details>
  </section>

  <section class="card">
    <h3 data-zh="3. 0-Gas 浏览器钱包秒充（Base USDC）">3. Instant Top-Up &mdash; 0-Gas Browser Wallet (Base USDC)</h3>
    <p class="muted" style="margin:0 0 12px" data-zh="在 MetaMask、Coinbase Wallet、Rabby、Phantom 或 OKX 钱包签署一次免 Gas 的 EIP-3009 授权，约 2 秒自动到账，无需持有 ETH 矿工费。">Sign one gasless EIP-3009 authorization in MetaMask, Coinbase Wallet, Rabby, Phantom, or OKX Wallet. Credits settle automatically in ~2 seconds with 0 ETH gas.</p>
    <div class="presets">
      <button type="button" class="sec" data-amt="1">1 USDC</button>
      <button type="button" class="sec sel" data-amt="5">5 USDC</button>
      <button type="button" class="sec" data-amt="10">10 USDC</button>
      <button type="button" class="sec" data-amt="25">25 USDC</button>
    </div>
    <div class="row">
      <input id="wAmt" class="mono" type="number" min="0.10" max="100" step="0.10" value="5" placeholder="Amount (0.10 - 100.00 USDC)" data-zh-ph="输入 USDC 金额（0.10 - 100）" />
      <button type="button" id="btnWalletPay" data-zh="钱包签名秒充（0-Gas Base USDC）">Pay with Wallet (0-Gas Base USDC)</button>
    </div>
    <div id="wMsg" class="notice"></div>
  </section>

  <section class="card">
    <h3 data-zh="4. 交易所 / 钱包直接转账核验（Base / Solana USDC，最低 0.10）">4. Direct Transfer &mdash; Exchange or Solana / Base Wallet (Min. 0.10 USDC)</h3>
    <p class="muted" style="margin:0 0 12px" data-zh="从币安、OKX、Coinbase 或 Phantom 直接向以下地址转入原生 USDC，粘贴交易哈希即可立即自动验链到账。">Sending from Coinbase, Binance, OKX, or Phantom Solana? Transfer native USDC to the settlement address below, then submit the transaction hash to credit instantly.</p>
    <table style="margin-bottom:14px">
      <thead><tr><th style="width:28%" data-zh="网络">Network</th><th data-zh="收款地址">Settlement Address</th><th style="width:80px"></th></tr></thead>
      <tbody>
        <tr>
          <td><strong>Base Mainnet</strong><div class="muted">ERC-20 USDC</div></td>
          <td><code id="addrBase">${escHtml(baseAddr)}</code></td>
          <td class="num"><button type="button" class="sec sm" data-copy="addrBase" data-zh="复制">Copy</button></td>
        </tr>
        <tr>
          <td><strong>Solana Mainnet</strong><div class="muted">SPL USDC</div></td>
          <td><code id="addrSol">${escHtml(solAddr)}</code></td>
          <td class="num"><button type="button" class="sec sm" data-copy="addrSol" data-zh="复制">Copy</button></td>
        </tr>
      </tbody>
    </table>
    <div class="row" style="margin-bottom:10px">
      <div style="flex:0 0 210px">
        <label for="net" data-zh="转账网络">Network</label>
        <select id="net">
          <option value="base">Base Mainnet (USDC)</option>
          <option value="solana">Solana Mainnet (USDC)</option>
        </select>
      </div>
      <div style="flex:1;min-width:240px">
        <label for="txHash" data-zh="交易哈希 / 签名">Transaction Hash / Signature</label>
        <input id="txHash" class="mono" type="text" placeholder="0x... (Base) or base58 signature (Solana)" data-zh-ph="粘贴 0x...（Base）或 base58 交易签名（Solana）" autocomplete="off" spellcheck="false" />
      </div>
    </div>
    <button type="button" class="sec" id="btnVerify" data-zh="验链并入账">Verify &amp; Credit</button>
    <div id="txMsg" class="notice"></div>
  </section>

  <details open id="redeemBox">
    <summary data-zh="使用早鸟体验码 / 预付兑换码（Voucher Code）">Redeem Early-Bird / Prepaid Voucher Code</summary>
    <div style="margin-top:12px">
      <label for="voucher" data-zh="兑换码">Voucher Code</label>
      <div class="row">
        <input id="voucher" class="mono" type="text" placeholder="SAGE-XXXX-XXXX-XXXX" autocomplete="off" />
        <button type="button" class="sec" id="btnRedeem" data-zh="立即兑换">Redeem</button>
      </div>
      <div id="rdMsg" class="notice"></div>
    </div>
  </details>

  <div class="trust-bar" data-zh-html="<strong>到账保障与售后支持：</strong>每笔订单均直连爱发电官方接口或链上交易回执自动核验，防重复且余额长期有效。若付款超过 60 秒未自动入账，可点击上方「同步已付订单」或凭订单号自助补单；如需人工协助，请发送订单号与密钥前缀至 <a href='mailto:${SUPPORT_EMAIL}'>${SUPPORT_EMAIL}</a> 或提交 <a href='${GITHUB_URL}/issues' target='_blank' rel='noopener'>GitHub Issue</a>，第一时间为您处理。">
    <strong>Order Guarantee &amp; Support:</strong> Every top-up is verified directly against Afdian or on-chain receipts (replay-proof, credits never expire). Paid and balance not updated after 60s? Click <strong>Sync Paid Order</strong> or claim by order number above; for direct help, email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with your order number &amp; key prefix, or open a <a href="${GITHUB_URL}/issues" target="_blank" rel="noopener">GitHub Issue</a>.
  </div>

  <footer>
    <div>OpenAI: <code>${escHtml(origin)}/v1</code> &middot; Anthropic: <code>${escHtml(origin)}</code> &middot; <span data-zh="售后支持：">Support: </span><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></div>
    <div><a href="/" data-zh="&larr; 首页">&larr; Home</a> &middot; <a href="/keys" data-zh="密钥管理">API Keys</a> &middot; <a href="/models" data-zh="模型与价格">Models &amp; Pricing</a> &middot; <a href="/health" data-zh="状态">Status</a></div>
  </footer>
</main>
${I18N_SCRIPT}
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
    const zh = window.__sageLang === "zh";
    const raw = Math.floor(Number($("fiatRmb").value));
    if (!Number.isFinite(raw) || raw < 1 || raw > 2000) {
      $("fiatPreview").innerHTML = zh
        ? "请输入 <strong>&yen;1</strong> 到 <strong>&yen;2000</strong> 之间的整数金额。"
        : "Enter an integer amount between <strong>&yen;1</strong> and <strong>&yen;2000</strong>.";
      $("btnFiatPay").textContent = zh
        ? "立即支付（支付宝 / 微信 / PayPal）"
        : "Pay Now (Alipay / WeChat / PayPal)";
      return;
    }
    const usd = calcFiatUsd(raw);
    $("fiatPreview").innerHTML = zh
      ? ("预计到账：<strong>$" + usd + " USDC</strong>（最低 &yen;1，支持任意整数人民币）")
      : ("Estimated credit: <strong>$" + usd + " USDC</strong> (Min &yen;1, any integer CNY)");
    $("btnFiatPay").textContent = zh
      ? ("立即支付 ¥" + raw + "（支付宝 / 微信 / PayPal）")
      : ("Pay ¥" + raw + " Now (Alipay / WeChat / PayPal)");
  }
  window.addEventListener("sage:lang", updateFiatPreview);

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
  updateFiatPreview();
})();
</script>
</body>
</html>`;
}
