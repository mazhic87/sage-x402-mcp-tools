// Bilingual (ZH/EN) Edge-Cached Dual-Mode Portal (Plain Chat Mode + Developer API Mode + 0-Gas Base USDC Pay)
// Serves canonical HTML from GitHub Pages with Cloudflare Edge caching (5m TTL) + built-in resilient fallback.

const UPSTREAM_PORTAL_URL = "https://mazhic87.github.io/x402-rug-guard/";
const ICON_URL = "https://raw.githubusercontent.com/mazhic87/sage-x402-mcp-tools/main/icon.jpg";

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

function renderFallbackHtml(origin, env, activeRoutes, networks) {
  const count = Object.keys(activeRoutes).length;
  const serviceName = env.SERVICE_NAME || "Sage Agent x402 & Remote MCP Suite";
  const payTo = networks?.[0]?.payTo || "0x9552e7d327499a5cfcf3b250bab908da447a2666";
  const rows = Object.values(activeRoutes)
    .map(
      (r) =>
        `<tr><td><code>${escHtml(r.path)}</code></td><td>$${escHtml(r.priceUsd)} USDC</td><td>${escHtml(r.name)}</td></tr>`
    )
    .join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escHtml(serviceName)} — ${count} x402 &amp; MCP Tools</title>
<link rel="canonical" href="${escHtml(origin)}/"/>
<meta property="og:image" content="${ICON_URL}"/>
<style>body{font-family:system-ui,sans-serif;background:#060a12;color:#f1f5f9;max-width:960px;margin:0 auto;padding:28px 18px}a{color:#38bdf8}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #1e293b;padding:8px;text-align:left}</style>
</head><body>
<h1>${escHtml(serviceName)}</h1>
<p>${count} pay-per-call x402 APIs &amp; Glama Grade-A Remote MCP tools on Base Mainnet USDC (<code>${escHtml(payTo)}</code>).</p>
<p><a href="${UPSTREAM_PORTAL_URL}">Interactive Chat &amp; API Portal ↗</a> · <a href="/?format=json">Raw JSON</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/mcp">/mcp</a></p>
<table><thead><tr><th>Endpoint</th><th>Price</th><th>Name</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`;
}

export async function renderLandingHtml(origin, env, activeRoutes, networks) {
  try {
    const res = await fetch(UPSTREAM_PORTAL_URL, {
      headers: { Accept: "text/html", "User-Agent": "SageEdgePortal/5.0" },
      cf: { cacheTtl: 300, cacheEverything: true },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      let html = await res.text();
      if (html.includes("普通人聊天模式") && html.includes("Plain Chat Mode")) {
        const canonicalTag = `<link rel="canonical" href="${escHtml(origin)}/" />\n  <meta property="og:url" content="${escHtml(origin)}/" />`;
        html = html.replace(
          /<meta name="viewport"[^>]*>/i,
          (m) => `${m}\n  ${canonicalTag}`
        );
        return html;
      }
    }
  } catch {
    // Fall back gracefully below
  }
  return renderFallbackHtml(origin, env, activeRoutes, networks);
}
