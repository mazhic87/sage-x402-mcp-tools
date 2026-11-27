// Pure Web-Standard Utility Implementations (zero Node-only imports; runs on Cloudflare Workers & Node 20+)

const PRIVATE_HOST_RE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|fc00:|fd00:|fe80:|172\.(1[6-9]|2\d|3[0-1])\.)/i;

export function assertPublicHttpUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("Missing or invalid 'url' string");
  }
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error("Malformed URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are allowed");
  }
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".") || PRIVATE_HOST_RE.test(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Private, local, or non-FQDN hosts are blocked");
  }
  return u;
}

function decodeHtmlEntities(s) {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function htmlToCleanMarkdown(html) {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, "\n")
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, "\n");

  for (let i = 1; i <= 6; i++) {
    const hashes = "#".repeat(i);
    const re = new RegExp(`<h${i}[^>]*>([\\s\\S]*?)<\\/h${i}>`, "gi");
    s = s.replace(re, (_, inner) => `\n\n${hashes} ${inner.replace(/<[^>]+>/g, "").trim()}\n\n`);
  }

  s = s
    .replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, c) => `\n\n\`\`\`\n${c.replace(/<[^>]+>/g, "").trim()}\n\`\`\`\n\n`)
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, c) => `\`${c.replace(/<[^>]+>/g, "").trim()}\``)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, c) => `\n- ${c.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}`)
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => {
      const clean = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!clean) return "";
      if (/^(javascript:|mailto:|#)/i.test(href)) return clean;
      return `[${clean}](${href})`;
    })
    .replace(/<(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|tr|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ");

  s = decodeHtmlEntities(s)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return s;
}

// 1. POST /v1/web/extract
export async function runWebExtract(input = {}) {
  const targetUrl = assertPublicHttpUrl(input.url);
  const maxChars = Math.min(Math.max(Number(input.max_chars) || 12000, 500), 40000);
  const includeLinks = input.include_links !== false;

  const t0 = Date.now();
  const res = await fetch(targetUrl.toString(), {
    redirect: "follow",
    headers: {
      "User-Agent": "SageX402Bot/1.0 (+https://payapi.market)",
      "Accept": "text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.8",
    },
    signal: AbortSignal.timeout(10000),
  });
  const contentType = res.headers.get("content-type") || "";
  const rawBody = await res.text();
  const latencyMs = Date.now() - t0;

  if (!contentType.includes("html")) {
    const text = rawBody.slice(0, maxChars);
    return {
      url: targetUrl.toString(),
      final_url: res.url || targetUrl.toString(),
      status_code: res.status,
      content_type: contentType,
      latency_ms: latencyMs,
      metadata: { title: null, description: null, canonical: null, og: {}, json_ld_count: 0 },
      headings: [],
      markdown: text,
      word_count: text.split(/\s+/).filter(Boolean).length,
      truncated: rawBody.length > maxChars,
      links: [],
    };
  }

  const title = decodeHtmlEntities((rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim()) || null;
  const canonical = rawBody.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] || null;
  const og = {};
  let description = null;
  for (const m of rawBody.matchAll(/<meta\s+([^>]+)>/gi)) {
    const attrs = m[1];
    const name = attrs.match(/(?:name|property)=["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = attrs.match(/content=["']([^"']*)["']/i)?.[1];
    if (!name || content == null) continue;
    const val = decodeHtmlEntities(content.trim());
    if (name === "description" && !description) description = val;
    if (name.startsWith("og:") || name.startsWith("twitter:")) og[name] = val;
  }

  const jsonLd = [];
  for (const m of rawBody.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      jsonLd.push(JSON.parse(m[1].trim()));
    } catch {}
  }

  const headings = [];
  for (const m of rawBody.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (text) headings.push({ level: Number(m[1]), text: text.slice(0, 140) });
    if (headings.length >= 40) break;
  }

  const links = [];
  if (includeLinks) {
    const seen = new Set();
    const base = res.url || targetUrl.toString();
    for (const m of rawBody.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const rawHref = m[1].trim();
      if (!rawHref || /^(#|javascript:|mailto:|tel:)/i.test(rawHref)) continue;
      try {
        const resolved = new URL(rawHref, base).toString();
        if (seen.has(resolved)) continue;
        seen.add(resolved);
        const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 100);
        links.push({ url: resolved, text });
        if (links.length >= 50) break;
      } catch {}
    }
  }

  const fullMd = htmlToCleanMarkdown(rawBody);
  const markdown = fullMd.slice(0, maxChars);

  return {
    url: targetUrl.toString(),
    final_url: res.url || targetUrl.toString(),
    status_code: res.status,
    content_type: contentType,
    latency_ms: latencyMs,
    metadata: { title, description, canonical, og, json_ld_count: jsonLd.length, json_ld: jsonLd.slice(0, 3) },
    headings,
    markdown,
    word_count: markdown.split(/\s+/).filter(Boolean).length,
    truncated: fullMd.length > maxChars,
    links,
  };
}

// 2. POST /v1/crypto/token-intel
export async function runTokenIntel(input = {}) {
  const query = String(input.query || input.address || input.symbol || "").trim();
  const chainFilter = input.chain ? String(input.chain).trim().toLowerCase() : null;
  if (!query || query.length > 100) {
    throw new Error("Provide 'query' (token contract address or symbol, 1-100 chars)");
  }

  const isAddr = /^0x[a-fA-F0-9]{40}$/.test(query) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(query);
  const endpoint = isAddr
    ? `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(query)}`
    : `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(query)}`;

  const t0 = Date.now();
  const r = await fetch(endpoint, {
    headers: { "User-Agent": "SageX402Bot/1.0", "Accept": "application/json" },
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(`Upstream DexScreener HTTP ${r.status}`);
  const data = await r.json();
  let pairs = Array.isArray(data.pairs) ? data.pairs : [];
  if (chainFilter) {
    pairs = pairs.filter(p => String(p.chainId || "").toLowerCase() === chainFilter);
  }
  pairs.sort((a, b) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0));

  if (pairs.length === 0) {
    return {
      query,
      chain_filter: chainFilter,
      found: false,
      latency_ms: Date.now() - t0,
      verdict: "NOT_FOUND",
      pairs_analyzed: 0,
    };
  }

  const top = pairs[0];
  const totalLiquidityUsd = pairs.slice(0, 10).reduce((acc, p) => acc + Number(p.liquidity?.usd || 0), 0);
  const totalVol24hUsd = pairs.slice(0, 10).reduce((acc, p) => acc + Number(p.volume?.h24 || 0), 0);
  const topLiq = Number(top.liquidity?.usd || 0);
  const topVol24h = Number(top.volume?.h24 || 0);
  const buys24h = Number(top.txns?.h24?.buys || 0);
  const sells24h = Number(top.txns?.h24?.sells || 0);
  const fdv = Number(top.fdv || 0);
  const ageHours = top.pairCreatedAt ? Math.max(0, (Date.now() - Number(top.pairCreatedAt)) / 3600_000) : null;

  const riskFlags = [];
  let riskScore = 10; // 0 = safest, 100 = highest risk
  if (topLiq < 10_000) { riskFlags.push("CRITICAL_LOW_LIQUIDITY_UNDER_10K"); riskScore += 45; }
  else if (topLiq < 50_000) { riskFlags.push("LOW_LIQUIDITY_UNDER_50K"); riskScore += 22; }
  if (ageHours !== null && ageHours < 24) { riskFlags.push("VERY_NEW_PAIR_UNDER_24H"); riskScore += 20; }
  else if (ageHours !== null && ageHours < 168) { riskFlags.push("YOUNG_PAIR_UNDER_7D"); riskScore += 8; }
  if (topLiq > 0 && topVol24h / topLiq > 25) { riskFlags.push("EXTREME_VOLUME_TO_LIQUIDITY_RATIO"); riskScore += 15; }
  if (buys24h + sells24h >= 20 && sells24h / (buys24h + sells24h) > 0.72) { riskFlags.push("HEAVY_SELL_PRESSURE"); riskScore += 12; }
  if (fdv > 0 && topLiq > 0 && fdv / topLiq > 200) { riskFlags.push("THIN_LIQUIDITY_VS_FDV"); riskScore += 15; }
  if (topVol24h < 500) { riskFlags.push("NEAR_ZERO_24H_VOLUME"); riskScore += 15; }

  riskScore = Math.min(100, riskScore);
  const riskTier = riskScore >= 65 ? "HIGH" : riskScore >= 35 ? "MEDIUM" : "LOW";

  return {
    query,
    found: true,
    latency_ms: Date.now() - t0,
    token: {
      name: top.baseToken?.name || null,
      symbol: top.baseToken?.symbol || null,
      address: top.baseToken?.address || null,
      chain: top.chainId || null,
    },
    market: {
      price_usd: top.priceUsd ? Number(top.priceUsd) : null,
      price_change_pct: {
        m5: top.priceChange?.m5 ?? null,
        h1: top.priceChange?.h1 ?? null,
        h6: top.priceChange?.h6 ?? null,
        h24: top.priceChange?.h24 ?? null,
      },
      fdv_usd: fdv || null,
      market_cap_usd: top.marketCap ?? null,
      top_pair_liquidity_usd: Math.round(topLiq * 100) / 100,
      aggregated_liquidity_usd: Math.round(totalLiquidityUsd * 100) / 100,
      top_pair_volume_24h_usd: Math.round(topVol24h * 100) / 100,
      aggregated_volume_24h_usd: Math.round(totalVol24hUsd * 100) / 100,
      txns_24h: { buys: buys24h, sells: sells24h, buy_ratio: buys24h + sells24h > 0 ? Number((buys24h / (buys24h + sells24h)).toFixed(3)) : null },
      pair_age_hours: ageHours !== null ? Math.round(ageHours * 10) / 10 : null,
      dex: top.dexId || null,
      pair_address: top.pairAddress || null,
      dexscreener_url: top.url || null,
    },
    risk: {
      score: riskScore,
      tier: riskTier,
      flags: riskFlags,
    },
    pairs_analyzed: Math.min(pairs.length, 10),
    top_pairs: pairs.slice(0, 3).map(p => ({
      chain: p.chainId,
      dex: p.dexId,
      quote: p.quoteToken?.symbol,
      liquidity_usd: Number(p.liquidity?.usd || 0),
      volume_24h_usd: Number(p.volume?.h24 || 0),
    })),
  };
}

// 3. POST /v1/web/dns-audit
export async function runDnsAudit(input = {}) {
  let domain = String(input.domain || input.host || "").trim().toLowerCase();
  if (domain.startsWith("http://") || domain.startsWith("https://")) {
    domain = new URL(domain).hostname.toLowerCase();
  }
  domain = domain.replace(/\.$/, "");
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain) || PRIVATE_HOST_RE.test(domain)) {
    throw new Error("Provide a valid public 'domain' (e.g. 'example.com')");
  }

  const t0 = Date.now();
  async function doh(name, type) {
    try {
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, {
        headers: { "Accept": "application/dns-json" },
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) return [];
      const j = await r.json();
      return (j.Answer || []).map(a => a.data);
    } catch {
      return [];
    }
  }

  async function probePath(url) {
    try {
      const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "SageX402Bot/1.0" } });
      return { ok: r.ok, status: r.status, content_type: r.headers.get("content-type") || null };
    } catch (e) {
      return { ok: false, status: null, error: e.message };
    }
  }

  const [aRecs, aaaaRecs, mxRecs, txtRecs, nsRecs, dmarcRecs, rootRes, llmsRes, x402Res, mcpRes, robotsRes] = await Promise.all([
    doh(domain, "A"),
    doh(domain, "AAAA"),
    doh(domain, "MX"),
    doh(domain, "TXT"),
    doh(domain, "NS"),
    doh(`_dmarc.${domain}`, "TXT"),
    fetch(`https://${domain}/`, { redirect: "follow", signal: AbortSignal.timeout(7000), headers: { "User-Agent": "SageX402Bot/1.0" } }).catch(e => ({ _err: e.message })),
    probePath(`https://${domain}/llms.txt`),
    probePath(`https://${domain}/.well-known/x402`),
    probePath(`https://${domain}/.well-known/mcp.json`),
    probePath(`https://${domain}/robots.txt`),
  ]);

  const spf = txtRecs.find(t => /v=spf1/i.test(t)) || null;
  const dmarc = dmarcRecs.find(t => /v=DMARC1/i.test(t)) || null;

  let httpAudit = { reachable: false };
  if (rootRes && !rootRes._err) {
    const h = rootRes.headers;
    const secHeaders = {
      strict_transport_security: h.get("strict-transport-security") || null,
      content_security_policy: h.get("content-security-policy") ? "present" : null,
      x_frame_options: h.get("x-frame-options") || null,
      x_content_type_options: h.get("x-content-type-options") || null,
      referrer_policy: h.get("referrer-policy") || null,
      access_control_allow_origin: h.get("access-control-allow-origin") || null,
    };
    const presentCount = ["strict_transport_security", "content_security_policy", "x_frame_options", "x_content_type_options", "referrer_policy"].filter(k => secHeaders[k]).length;
    httpAudit = {
      reachable: true,
      status_code: rootRes.status,
      final_url: rootRes.url,
      server: h.get("server") || null,
      powered_by: h.get("x-powered-by") || null,
      security_headers: secHeaders,
      security_score: Math.round((presentCount / 5) * 100),
    };
  } else {
    httpAudit = { reachable: false, error: rootRes?._err || "unreachable" };
  }

  return {
    domain,
    latency_ms: Date.now() - t0,
    dns: { a: aRecs, aaaa: aaaaRecs, mx: mxRecs, ns: nsRecs, txt_count: txtRecs.length },
    email_security: { has_spf: Boolean(spf), spf, has_dmarc: Boolean(dmarc), dmarc },
    http: httpAudit,
    agent_readiness: {
      llms_txt: llmsRes.ok,
      well_known_x402: x402Res.ok,
      well_known_mcp: mcpRes.ok,
      robots_txt: robotsRes.ok,
    },
  };
}

// 4. POST /v1/dev/deterministic-tools
function parseCronField(field, min, max) {
  const set = new Set();
  for (const part of field.split(",")) {
    const [rangePart, stepStr] = part.split("/");
    const step = stepStr ? Number(stepStr) : 1;
    if (!Number.isInteger(step) || step <= 0) throw new Error(`Invalid cron step: ${part}`);
    let start = min, end = max;
    if (rangePart !== "*") {
      if (rangePart.includes("-")) {
        const [a, b] = rangePart.split("-").map(Number);
        start = a; end = b;
      } else {
        start = Number(rangePart); end = start;
      }
    }
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < min || end > max || start > end) {
      throw new Error(`Invalid cron value: ${part}`);
    }
    for (let v = start; v <= end; v += step) set.add(v);
  }
  return set;
}

function nextCronRuns(expr, fromIso, count = 5) {
  const parts = String(expr || "").trim().split(/\s+/);
  if (parts.length !== 5) throw new Error("Cron expression must have exactly 5 fields: min hour dom month dow");
  const mins = parseCronField(parts[0], 0, 59);
  const hrs = parseCronField(parts[1], 0, 23);
  const doms = parseCronField(parts[2], 1, 31);
  const mons = parseCronField(parts[3], 1, 12);
  const dows = parseCronField(parts[4], 0, 6);

  const start = fromIso ? new Date(fromIso) : new Date();
  if (Number.isNaN(start.getTime())) throw new Error("Invalid 'from' ISO timestamp");
  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), start.getUTCHours(), start.getUTCMinutes() + 1, 0, 0));

  const out = [];
  const maxIter = 525600; // 1 year of minutes
  const limit = Math.min(Math.max(Number(count) || 5, 1), 25);
  for (let i = 0; i < maxIter && out.length < limit; i++) {
    if (
      mons.has(cur.getUTCMonth() + 1) &&
      doms.has(cur.getUTCDate()) &&
      dows.has(cur.getUTCDay()) &&
      hrs.has(cur.getUTCHours()) &&
      mins.has(cur.getUTCMinutes())
    ) {
      out.push(cur.toISOString());
    }
    cur.setUTCMinutes(cur.getUTCMinutes() + 1);
  }
  return out;
}

function diffJson(a, b, path = "") {
  const ops = [];
  if (a === b) return ops;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    ops.push({ op: "replace", path: path || "/", from: a, to: b });
    return ops;
  }
  if (Array.isArray(a)) {
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      const p = `${path}/${i}`;
      if (i >= a.length) ops.push({ op: "add", path: p, value: b[i] });
      else if (i >= b.length) ops.push({ op: "remove", path: p, from: a[i] });
      else ops.push(...diffJson(a[i], b[i], p));
    }
    return ops;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const p = `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`;
    if (!(k in a)) ops.push({ op: "add", path: p, value: b[k] });
    else if (!(k in b)) ops.push({ op: "remove", path: p, from: a[k] });
    else ops.push(...diffJson(a[k], b[k], p));
  }
  return ops;
}

function decodeBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function parseSemver(v) {
  const m = String(v).trim().replace(/^v/, "").match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!m) throw new Error(`Invalid semver: ${v}`);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] || null, raw: String(v) };
}

function cmpSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.pre === b.pre) return 0;
  if (a.pre === null) return 1;
  if (b.pre === null) return -1;
  return a.pre < b.pre ? -1 : 1;
}

export async function runDeterministicTools(input = {}) {
  const mode = String(input.mode || "").toLowerCase();
  if (mode === "cron") {
    const runs = nextCronRuns(input.expression, input.from, input.count);
    return { mode: "cron", expression: input.expression, timezone: "UTC", next_runs: runs };
  }
  if (mode === "json_diff") {
    if (!("before" in input) || !("after" in input)) throw new Error("json_diff requires 'before' and 'after'");
    const operations = diffJson(input.before, input.after);
    return { mode: "json_diff", identical: operations.length === 0, change_count: operations.length, operations };
  }
  if (mode === "jwt") {
    const token = String(input.token || "").trim();
    const segs = token.split(".");
    if (segs.length < 2) throw new Error("Invalid JWT format");
    const header = JSON.parse(decodeBase64Url(segs[0]));
    const payload = JSON.parse(decodeBase64Url(segs[1]));
    const nowSec = Math.floor(Date.now() / 1000);
    return {
      mode: "jwt",
      header,
      payload,
      has_signature: Boolean(segs[2]),
      expired: typeof payload.exp === "number" ? payload.exp < nowSec : null,
      seconds_until_expiry: typeof payload.exp === "number" ? payload.exp - nowSec : null,
      note: "Decoded header/payload without cryptographic signature verification",
    };
  }
  if (mode === "semver") {
    if (!Array.isArray(input.versions) || input.versions.length === 0) throw new Error("semver requires non-empty 'versions' array");
    const parsed = input.versions.map(parseSemver).sort(cmpSemver);
    return {
      mode: "semver",
      sorted_asc: parsed.map(p => p.raw),
      latest: parsed[parsed.length - 1].raw,
      earliest: parsed[0].raw,
    };
  }
  throw new Error("Unsupported 'mode'. Use one of: 'cron', 'json_diff', 'jwt', 'semver'");
}

// 5. POST/GET /v1/crypto/funding-arb ($0.015 USDC)
export async function runFundingArb(input = {}) {
  const coinFilter = input.coin ? String(input.coin).trim().toUpperCase() : null;
  const limit = Math.min(Math.max(Number(input.limit) || 12, 1), 30);
  const t0 = Date.now();

  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "SageX402Bot/2.0" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(`Hyperliquid upstream HTTP ${r.status}`);
  const [meta, ctxs] = await r.json();
  const universe = meta?.universe || [];
  const rows = [];
  for (let i = 0; i < universe.length && i < (ctxs || []).length; i++) {
    const u = universe[i];
    const c = ctxs[i];
    const markPx = Number(c.markPx || 0);
    const oraclePx = Number(c.oraclePx || 0);
    const fundingHr = Number(c.funding || 0);
    const fundingAprPct = Number((fundingHr * 24 * 365 * 100).toFixed(2));
    const oiUsd = Number((Number(c.openInterest || 0) * markPx).toFixed(2));
    const vol24hUsd = Number(Number(c.dayNtlVlm || 0).toFixed(2));
    const basisBps = oraclePx > 0 ? Number((((markPx - oraclePx) / oraclePx) * 10000).toFixed(2)) : 0;
    const prevDayPx = Number(c.prevDayPx || 0);
    const chg24hPct = prevDayPx > 0 ? Number((((markPx - prevDayPx) / prevDayPx) * 100).toFixed(2)) : null;
    rows.push({
      coin: u.name,
      max_leverage: u.maxLeverage,
      mark_price_usd: markPx,
      oracle_price_usd: oraclePx,
      basis_bps: basisBps,
      change_24h_pct: chg24hPct,
      funding_1h_rate: fundingHr,
      funding_annualized_apr_pct: fundingAprPct,
      open_interest_usd: oiUsd,
      volume_24h_usd: vol24hUsd,
      crowding_signal: fundingAprPct > 35 ? "LONG_CROWDED_SHORT_CARRY" : fundingAprPct < -25 ? "SHORT_CROWDED_LONG_CARRY" : "NEUTRAL",
    });
  }

  if (coinFilter) {
    const match = rows.find(x => x.coin === coinFilter);
    if (!match) throw new Error(`Coin '${coinFilter}' not found on Hyperliquid perpetuals`);
    return {
      venue: "hyperliquid",
      mode: "single_coin",
      latency_ms: Date.now() - t0,
      timestamp: new Date().toISOString(),
      asset: match,
    };
  }

  const liquid = rows.filter(x => x.volume_24h_usd >= 500_000);
  const topLongCarry = [...liquid].sort((a, b) => b.funding_annualized_apr_pct - a.funding_annualized_apr_pct).slice(0, limit);
  const topShortCarry = [...liquid].sort((a, b) => a.funding_annualized_apr_pct - b.funding_annualized_apr_pct).slice(0, Math.min(limit, 8));
  const majors = ["BTC", "ETH", "SOL", "HYPE", "ARB", "SUI"].map(c => rows.find(x => x.coin === c)).filter(Boolean);

  return {
    venue: "hyperliquid",
    mode: "market_scan",
    latency_ms: Date.now() - t0,
    timestamp: new Date().toISOString(),
    total_perps_scanned: rows.length,
    liquid_perps_over_500k_vol: liquid.length,
    majors,
    highest_positive_funding_short_carry: topLongCarry,
    most_negative_funding_long_carry: topShortCarry,
  };
}

// 6. POST/GET /v1/crypto/market-pulse ($0.015 USDC)
export async function runMarketPulse() {
  const t0 = Date.now();
  const [fngRes, llamaRes, hlRes] = await Promise.all([
    fetch("https://api.alternative.me/fng/?limit=7", { signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => null),
    fetch("https://api.llama.fi/v2/chains", { signal: AbortSignal.timeout(9000) }).then(r => r.json()).catch(() => []),
    fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      signal: AbortSignal.timeout(8000),
    }).then(r => r.json()).catch(() => null),
  ]);

  const fngData = fngRes?.data || [];
  const todayFng = fngData[0] ? { value: Number(fngData[0].value), classification: fngData[0].value_classification } : null;
  const avg7dFng = fngData.length > 0 ? Number((fngData.reduce((s, d) => s + Number(d.value || 0), 0) / fngData.length).toFixed(1)) : null;

  const chains = Array.isArray(llamaRes) ? llamaRes : [];
  const totalDefiTvl = chains.reduce((s, c) => s + Number(c.tvl || 0), 0);
  const topChains = [...chains]
    .filter(c => Number(c.tvl || 0) > 0)
    .sort((a, b) => Number(b.tvl) - Number(a.tvl))
    .slice(0, 12)
    .map(c => ({
      name: c.name,
      symbol: c.tokenSymbol || null,
      tvl_usd: Math.round(Number(c.tvl)),
      tvl_share_pct: totalDefiTvl > 0 ? Number(((Number(c.tvl) / totalDefiTvl) * 100).toFixed(2)) : 0,
    }));

  const majors = {};
  if (Array.isArray(hlRes) && hlRes.length >= 2) {
    const [meta, ctxs] = hlRes;
    for (const sym of ["BTC", "ETH", "SOL", "HYPE"]) {
      const idx = (meta?.universe || []).findIndex(u => u.name === sym);
      if (idx >= 0 && ctxs[idx]) {
        const c = ctxs[idx];
        const px = Number(c.markPx || 0);
        const prev = Number(c.prevDayPx || 0);
        majors[sym] = {
          price_usd: px,
          change_24h_pct: prev > 0 ? Number((((px - prev) / prev) * 100).toFixed(2)) : null,
          funding_apr_pct: Number((Number(c.funding || 0) * 24 * 365 * 100).toFixed(2)),
          open_interest_usd: Math.round(Number(c.openInterest || 0) * px),
        };
      }
    }
  }

  return {
    timestamp: new Date().toISOString(),
    latency_ms: Date.now() - t0,
    sentiment: {
      fear_and_greed_today: todayFng,
      fear_and_greed_7d_avg: avg7dFng,
      regime: todayFng ? (todayFng.value <= 25 ? "EXTREME_FEAR" : todayFng.value <= 45 ? "FEAR" : todayFng.value >= 75 ? "EXTREME_GREED" : todayFng.value >= 55 ? "GREED" : "NEUTRAL") : "UNKNOWN",
    },
    majors_perp_snapshot: majors,
    defi_tvl: {
      total_tvl_usd: Math.round(totalDefiTvl),
      chains_tracked: chains.length,
      top_chains: topChains,
    },
  };
}

// 7. POST/GET /v1/crypto/wallet-profile ($0.020 USDC)
const EVM_CHAINS = [
  { key: "base", chainId: 8453, rpc: "https://base-rpc.publicnode.com", native: "ETH", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
  { key: "ethereum", chainId: 1, rpc: "https://ethereum-rpc.publicnode.com", native: "ETH", usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" },
  { key: "arbitrum", chainId: 42161, rpc: "https://arbitrum-one-rpc.publicnode.com", native: "ETH", usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" },
  { key: "optimism", chainId: 10, rpc: "https://optimism-rpc.publicnode.com", native: "ETH", usdc: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85" },
  { key: "polygon", chainId: 137, rpc: "https://polygon-bor-rpc.publicnode.com", native: "POL", usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359" },
];

async function rpcBatch(rpcUrl, calls) {
  const r = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(calls),
    signal: AbortSignal.timeout(7000),
  });
  if (!r.ok) throw new Error(`RPC HTTP ${r.status}`);
  return await r.json();
}

export async function runWalletProfile(input = {}) {
  const addr = String(input.address || input.wallet || "").trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    throw new Error("Provide a valid 42-char EVM 'address' (0x...)");
  }
  const t0 = Date.now();
  const padded = "0x70a08231000000000000000000000000" + addr.slice(2).toLowerCase();

  const perChain = await Promise.all(
    EVM_CHAINS.map(async ch => {
      try {
        const res = await rpcBatch(ch.rpc, [
          { jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [addr, "latest"] },
          { jsonrpc: "2.0", id: 2, method: "eth_getTransactionCount", params: [addr, "latest"] },
          { jsonrpc: "2.0", id: 3, method: "eth_getCode", params: [addr, "latest"] },
          { jsonrpc: "2.0", id: 4, method: "eth_call", params: [{ to: ch.usdc, data: padded }, "latest"] },
        ]);
        const byId = Object.fromEntries((Array.isArray(res) ? res : []).map(x => [x.id, x.result]));
        const nativeWei = byId[1] ? BigInt(byId[1]) : 0n;
        const nonce = byId[2] ? Number(BigInt(byId[2])) : 0;
        const code = String(byId[3] || "0x");
        const usdcRaw = byId[4] && /^0x[0-9a-fA-F]+$/.test(byId[4]) ? BigInt(byId[4]) : 0n;
        return {
          chain: ch.key,
          chain_id: ch.chainId,
          ok: true,
          account_type: code.length > 2 ? "SMART_CONTRACT" : "EOA",
          native_symbol: ch.native,
          native_balance: Number((Number(nativeWei) / 1e18).toFixed(6)),
          usdc_balance: Number((Number(usdcRaw) / 1e6).toFixed(4)),
          tx_count_nonce: nonce,
        };
      } catch (e) {
        return { chain: ch.key, chain_id: ch.chainId, ok: false, error: e.message };
      }
    })
  );

  const okChains = perChain.filter(c => c.ok);
  const totalUsdc = Number(okChains.reduce((s, c) => s + c.usdc_balance, 0).toFixed(4));
  const totalTx = okChains.reduce((s, c) => s + c.tx_count_nonce, 0);
  const activeChains = okChains.filter(c => c.tx_count_nonce > 0 || c.native_balance > 0 || c.usdc_balance > 0).map(c => c.chain);
  const isContractAnywhere = okChains.some(c => c.account_type === "SMART_CONTRACT");
  const activityTier = totalTx >= 500 ? "POWER_USER" : totalTx >= 50 ? "ACTIVE" : totalTx >= 5 ? "CASUAL" : totalTx >= 1 ? "NEW" : "DORMANT";

  return {
    address: addr,
    timestamp: new Date().toISOString(),
    latency_ms: Date.now() - t0,
    summary: {
      chains_queried: EVM_CHAINS.length,
      chains_succeeded: okChains.length,
      active_chains: activeChains,
      total_usdc_across_5_chains: totalUsdc,
      total_outbound_txs: totalTx,
      is_contract_on_any_chain: isContractAnywhere,
      activity_tier: activityTier,
    },
    chains: perChain,
  };
}

// 8. POST/GET /v1/web/merchant-risk ($0.020 USDC)
export async function runMerchantRisk(input = {}) {
  let domain = String(input.domain || input.url || "").trim().toLowerCase();
  if (domain.startsWith("http://") || domain.startsWith("https://")) {
    domain = new URL(domain).hostname.toLowerCase();
  }
  domain = domain.replace(/\.$/, "");
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain) || PRIVATE_HOST_RE.test(domain)) {
    throw new Error("Provide a valid public 'domain' (e.g. 'stripe.com')");
  }

  const t0 = Date.now();
  async function checkPage(path) {
    try {
      const r = await fetch(`https://${domain}${path}`, { redirect: "follow", signal: AbortSignal.timeout(5000), headers: { "User-Agent": "SageX402Bot/2.0" } });
      return r.ok;
    } catch { return false; }
  }

  async function fetchRdap(dom) {
    const urls = [`https://rdap.org/domain/${encodeURIComponent(dom)}`];
    if (dom.endsWith(".com")) urls.push(`https://rdap.verisign.com/com/v1/domain/${encodeURIComponent(dom)}`);
    else if (dom.endsWith(".net")) urls.push(`https://rdap.verisign.com/net/v1/domain/${encodeURIComponent(dom)}`);
    else if (dom.endsWith(".org")) urls.push(`https://rdap.publicinterestregistry.org/rdap/domain/${encodeURIComponent(dom)}`);
    for (const u of urls) {
      try {
        const r = await fetch(u, {
          redirect: "follow",
          headers: { Accept: "application/rdap+json, application/json", "User-Agent": "Mozilla/5.0 (compatible; SageX402Bot/2.0)" },
          signal: AbortSignal.timeout(8000),
        });
        if (r.ok) return await r.json();
      } catch {}
    }
    return null;
  }

  const [dnsAudit, rdapRes, hasPrivacy, hasTerms] = await Promise.all([
    runDnsAudit({ domain }),
    fetchRdap(domain),
    checkPage("/privacy").then(ok => ok || checkPage("/privacy-policy")),
    checkPage("/terms").then(ok => ok || checkPage("/terms-of-service")),
  ]);

  let registeredAt = null;
  let expiresAt = null;
  let registrar = null;
  let ageDays = null;
  if (rdapRes) {
    const events = rdapRes.events || [];
    registeredAt = events.find(e => e.eventAction === "registration")?.eventDate || null;
    expiresAt = events.find(e => e.eventAction === "expiration")?.eventDate || null;
    if (registeredAt) {
      const ms = Date.now() - new Date(registeredAt).getTime();
      if (Number.isFinite(ms) && ms >= 0) ageDays = Math.floor(ms / 86400_000);
    }
    const regEnt = (rdapRes.entities || []).find(e => (e.roles || []).includes("registrar"));
    const fn = regEnt?.vcardArray?.[1]?.find(v => v[0] === "fn");
    registrar = fn?.[3] || null;
  }

  let score = 20;
  const signals = [];
  if (dnsAudit.http?.reachable) { score += 15; signals.push("HTTPS_REACHABLE"); }
  else { signals.push("HTTPS_UNREACHABLE_RISK"); }
  if (ageDays !== null) {
    if (ageDays >= 365 * 3) { score += 25; signals.push("MATURE_DOMAIN_3Y_PLUS"); }
    else if (ageDays >= 365) { score += 18; signals.push("ESTABLISHED_DOMAIN_1Y_PLUS"); }
    else if (ageDays >= 90) { score += 8; signals.push("YOUNG_DOMAIN_UNDER_1Y"); }
    else { score -= 10; signals.push("VERY_NEW_DOMAIN_UNDER_90D_RISK"); }
  }
  if (dnsAudit.email_security?.has_spf) { score += 10; signals.push("HAS_SPF"); }
  if (dnsAudit.email_security?.has_dmarc) { score += 10; signals.push("HAS_DMARC"); }
  if ((dnsAudit.http?.security_score || 0) >= 60) { score += 10; signals.push("STRONG_SECURITY_HEADERS"); }
  if (hasPrivacy) { score += 5; signals.push("HAS_PRIVACY_PAGE"); }
  if (hasTerms) { score += 5; signals.push("HAS_TERMS_PAGE"); }

  score = Math.max(0, Math.min(100, score));
  const riskLevel = score >= 75 ? "LOW_RISK" : score >= 45 ? "MEDIUM_RISK" : "HIGH_RISK";

  return {
    domain,
    timestamp: new Date().toISOString(),
    latency_ms: Date.now() - t0,
    underwriting: {
      legitimacy_score: score,
      risk_level: riskLevel,
      signals,
    },
    registration: {
      rdap_found: Boolean(rdapRes),
      registered_at: registeredAt,
      expires_at: expiresAt,
      domain_age_days: ageDays,
      domain_age_years: ageDays !== null ? Number((ageDays / 365.25).toFixed(2)) : null,
      registrar,
    },
    compliance_pages: { privacy_policy: hasPrivacy, terms_of_service: hasTerms },
    email_security: dnsAudit.email_security,
    http: dnsAudit.http,
  };
}

// --- Cloudflare Workers AI Helpers & Heavy Compute Endpoints (only run AFTER x402 payment verified!) ---
function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function extractAiText(aiRes) {
  if (!aiRes) return "";
  if (Array.isArray(aiRes.output)) {
    const msg = aiRes.output.find(o => o.type === "message") || aiRes.output[aiRes.output.length - 1];
    const txt = (msg?.content || []).map(c => c.text || "").join("").trim();
    if (txt) return txt;
  }
  const choiceContent = aiRes?.choices?.[0]?.message?.content;
  if (typeof choiceContent === "string" && choiceContent.trim()) return choiceContent.trim();
  if (typeof aiRes.response === "string") return aiRes.response.trim();
  if (aiRes.response && typeof aiRes.response === "object") return JSON.stringify(aiRes.response);
  return JSON.stringify(aiRes);
}

function extractReasoningText(aiRes) {
  if (!Array.isArray(aiRes?.output)) return null;
  const r = aiRes.output.find(o => o.type === "reasoning");
  const txt = (r?.content || []).map(c => c.text || "").join("\n").trim();
  return txt || null;
}

function parseJsonFromLlm(raw) {
  const cleaned = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first >= 0 && last > first) {
    try { return JSON.parse(cleaned.slice(first, last + 1)); } catch {}
  }
  return { raw_summary: cleaned.slice(0, 1800) };
}

async function runGpt120b(env, instructions, userPrompt, effort = "low") {
  if (!env?.AI || typeof env.AI.run !== "function") {
    throw new Error("Cloudflare Workers AI binding (env.AI) is not available");
  }
  const res = await env.AI.run("@cf/openai/gpt-oss-120b", {
    instructions,
    input: userPrompt,
    reasoning: { effort },
  });
  return {
    model: "@cf/openai/gpt-oss-120b",
    text: extractAiText(res),
    reasoning: extractReasoningText(res),
    usage: res?.usage || null,
  };
}

async function runWorkersAiJson(env, model, systemPrompt, userPrompt, maxTokens = 550) {
  if (!env?.AI || typeof env.AI.run !== "function") {
    throw new Error("Cloudflare Workers AI binding (env.AI) is not available in this runtime");
  }
  if (model === "@cf/openai/gpt-oss-120b") {
    const r = await runGpt120b(env, systemPrompt, userPrompt, "low");
    return { model: r.model, parsed: parseJsonFromLlm(r.text), usage: r.usage };
  }
  const aiRes = await env.AI.run(model, {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    max_tokens: maxTokens,
    temperature: 0.2,
  });
  return {
    model,
    parsed: parseJsonFromLlm(extractAiText(aiRes)),
    usage: aiRes?.usage || null,
  };
}

// 9. POST/GET /v1/ai/web-research-brief ($0.030 USDC — upgraded to gpt-oss-120b!)
export async function runAiWebResearchBrief(input = {}, env = {}) {
  const t0 = Date.now();
  const focus = input.question || input.focus ? String(input.question || input.focus).slice(0, 240) : "Provide a concise, factual executive research brief.";
  const extracted = await runWebExtract({ url: input.url, max_chars: 7000, include_links: false });
  const ai = await runWorkersAiJson(
    env,
    "@cf/openai/gpt-oss-120b",
    "You are an objective research analyst. Output ONLY valid JSON matching: {\"executive_summary\":string,\"key_facts\":string[],\"entities\":string[],\"sentiment\":\"positive\"|\"neutral\"|\"negative\"|\"mixed\",\"actionable_takeaways\":string[]}. Never invent facts not in the source.",
    `Focus: ${focus}\nURL: ${extracted.final_url}\nTitle: ${extracted.metadata?.title || "unknown"}\n\nSource Markdown:\n${extracted.markdown.slice(0, 5800)}`,
    520
  );
  return {
    url: extracted.final_url,
    title: extracted.metadata?.title || null,
    status_code: extracted.status_code,
    model: ai.model,
    latency_ms: Date.now() - t0,
    brief: ai.parsed,
    source_word_count: extracted.word_count,
  };
}

// 10. POST/GET /v1/ai/token-verdict ($0.035 USDC — upgraded to gpt-oss-120b!)
export async function runAiTokenVerdict(input = {}, env = {}) {
  const t0 = Date.now();
  const intel = await runTokenIntel(input);
  if (!intel.found) return { ...intel, verdict_analysis: null };
  const ai = await runWorkersAiJson(
    env,
    "@cf/openai/gpt-oss-120b",
    "You are a quantitative DeFi risk analyst. Base every claim strictly on the live DEX JSON provided. Output ONLY valid JSON: {\"verdict\":\"STRONG_LIQUIDITY\"|\"WATCH\"|\"CAUTION\"|\"HIGH_RISK_AVOID\",\"confidence_0_100\":number,\"summary\":string,\"bull_signals\":string[],\"risk_warnings\":string[],\"liquidity_grade\":\"A\"|\"B\"|\"C\"|\"D\"|\"F\"}.",
    `Live Multi-Chain Token Snapshot:\n${JSON.stringify({ token: intel.token, market: intel.market, risk: intel.risk })}`,
    480
  );
  return {
    token: intel.token,
    market: intel.market,
    deterministic_risk: intel.risk,
    model: ai.model,
    latency_ms: Date.now() - t0,
    ai_verdict: ai.parsed,
  };
}

// 11. POST/GET /v1/ai/code-security-review ($0.040 USDC)
export async function runAiCodeSecurityReview(input = {}, env = {}) {
  const code = String(input.code || "").trim();
  const language = String(input.language || "auto").slice(0, 40);
  if (!code || code.length < 10) throw new Error("Provide 'code' string (10 to 12000 chars)");
  if (code.length > 12000) throw new Error("Code exceeds 12000 char limit");
  const t0 = Date.now();
  const ai = await runWorkersAiJson(
    env,
    "@cf/qwen/qwen2.5-coder-32b-instruct",
    "You are a senior application & smart-contract security auditor. Output ONLY valid JSON: {\"overall_score_0_100\":number,\"risk_level\":\"LOW\"|\"MEDIUM\"|\"HIGH\"|\"CRITICAL\",\"summary\":string,\"vulnerabilities\":[{\"title\":string,\"severity\":\"LOW\"|\"MEDIUM\"|\"HIGH\"|\"CRITICAL\",\"category\":string,\"impact\":string,\"fix\":string}],\"logic_bugs\":string[]}. Be precise and concise.",
    `Language: ${language}\n\nCode to audit:\n${code}`,
    620
  );
  return {
    language,
    chars_analyzed: code.length,
    model: ai.model,
    latency_ms: Date.now() - t0,
    audit: ai.parsed,
  };
}

// 12. POST/GET /v1/gpu/flux-image ($0.030 USDC — FLUX.1 Schnell GPU Text-to-Image)
export async function runGpuFluxImage(input = {}, env = {}) {
  if (!env?.AI || typeof env.AI.run !== "function") throw new Error("Workers AI GPU binding unavailable");
  const prompt = String(input.prompt || "").trim();
  if (!prompt || prompt.length < 3) throw new Error("Provide 'prompt' string (3 to 1000 chars)");
  if (prompt.length > 1000) throw new Error("Prompt exceeds 1000 char limit");
  const steps = Math.min(Math.max(Math.round(Number(input.steps) || 4), 1), 8);
  const t0 = Date.now();
  const res = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt, steps });
  const imgB64 = typeof res?.image === "string" ? res.image : "";
  if (!imgB64) throw new Error("FLUX GPU model returned empty image");
  return {
    model: "@cf/black-forest-labs/flux-1-schnell",
    prompt,
    steps,
    mime_type: "image/jpeg",
    bytes_approx: Math.floor((imgB64.length * 3) / 4),
    latency_ms: Date.now() - t0,
    image_base64: imgB64,
    data_url: `data:image/jpeg;base64,${imgB64}`,
  };
}

// 13. POST/GET /v1/gpu/audio-transcribe ($0.030 USDC — Whisper Large v3 Turbo GPU ASR)
export async function runGpuAudioTranscribe(input = {}, env = {}) {
  if (!env?.AI || typeof env.AI.run !== "function") throw new Error("Workers AI GPU binding unavailable");
  const t0 = Date.now();
  let audioB64 = String(input.audio_base64 || "").trim();
  let sourceUrl = null;
  if (!audioB64) {
    const u = assertPublicHttpUrl(input.audio_url || input.url);
    sourceUrl = u.toString();
    const r = await fetch(sourceUrl, { redirect: "follow", headers: { "User-Agent": "SageX402Bot/4.0" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Failed to fetch audio_url (HTTP ${r.status})`);
    const ab = await r.arrayBuffer();
    if (ab.byteLength === 0) throw new Error("Audio file is empty");
    if (ab.byteLength > 12 * 1024 * 1024) throw new Error("Audio exceeds 12MB limit");
    audioB64 = bytesToBase64(new Uint8Array(ab));
  }
  const task = input.task === "translate" ? "translate" : "transcribe";
  const payload = { audio: audioB64, task, vad_filter: true };
  if (input.language) payload.language = String(input.language).slice(0, 12);
  const res = await env.AI.run("@cf/openai/whisper-large-v3-turbo", payload);
  const text = String(res?.text || "").trim();
  return {
    model: "@cf/openai/whisper-large-v3-turbo",
    source_url: sourceUrl,
    task,
    language_detected: res?.transcription_info?.language || input.language || null,
    duration_sec: res?.transcription_info?.duration ?? null,
    latency_ms: Date.now() - t0,
    word_count: text ? text.split(/\s+/).length : 0,
    text,
    segments: Array.isArray(res?.segments) ? res.segments.slice(0, 60) : [],
  };
}

// 14. POST/GET /v1/ai/reasoning-120b ($0.050 USDC — OpenAI gpt-oss-120b Deep Multi-Step Reasoning)
export async function runAiReasoning120b(input = {}, env = {}) {
  const prompt = String(input.prompt || input.input || input.question || "").trim();
  if (!prompt || prompt.length < 3) throw new Error("Provide 'prompt' string (3 to 16000 chars)");
  if (prompt.length > 16000) throw new Error("Prompt exceeds 16000 char limit");
  const effort = ["low", "medium", "high"].includes(String(input.effort || "").toLowerCase()) ? String(input.effort).toLowerCase() : "medium";
  const instructions = input.instructions
    ? String(input.instructions).slice(0, 2000)
    : input.json_mode
      ? "Solve the user's request thoroughly and return ONLY valid compact JSON."
      : "Solve the user's request with rigorous, concise, step-verified accuracy.";
  const t0 = Date.now();
  const r = await runGpt120b(env, instructions, prompt, effort);
  return {
    model: r.model,
    effort,
    latency_ms: Date.now() - t0,
    answer: input.json_mode ? parseJsonFromLlm(r.text) : r.text,
    reasoning_summary: r.reasoning ? r.reasoning.slice(0, 2000) : null,
    usage: r.usage,
  };
}

