// Premium & Free-Tier Heavy Compute / Search Modules
// Providers:
//   - Tavily (TAVILY_API_KEY): /v1/search/web-live, /v1/search/deep-research
//   - Exa.ai (EXA_API_KEY): /v1/search/exa-neural, /v1/search/exa-similar
//   - OpenRouter Free Heavyweight (OPENROUTER_API_KEY): /v1/ai/nemotron-550b, /v1/ai/vision-analyze
//   - OpenRouter Paid Frontier (OPENROUTER_API_KEY + OPENROUTER_PAID_ENABLED="1"): /v1/llm/claude-sonnet, /v1/llm/gpt5-pro
//   - Fal.ai (FAL_KEY): /v1/gpu/flux-pro, /v1/gpu/text-to-video
// Every endpoint enforces STRICT input/output caps and activates ONLY when its secret is present.

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

// --- A1. Tavily Live Web Search & Deep Research (free 1,000 credits/mo -> $0.008/credit PAYG) ---
async function callTavily(env, { query, depth, topic, maxResults, days, includeRaw }) {
  const key = (env.TAVILY_API_KEY || "").trim();
  if (!key) throw new Error("TAVILY_API_KEY secret is not configured");
  const q = String(query || "").trim();
  if (!q || q.length < 2) throw new Error("Provide 'query' string (2 to 400 chars)");
  if (q.length > 400) throw new Error("Query exceeds 400 char limit");

  const body = {
    query: q,
    search_depth: depth,
    topic: topic === "news" ? "news" : "general",
    max_results: maxResults,
    include_answer: true,
    include_raw_content: Boolean(includeRaw),
  };
  if (topic === "news" && days) body.days = clampInt(days, 1, 30, 7);

  const t0 = Date.now();
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 200);
    throw new Error(`Tavily upstream HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  return {
    provider: "tavily",
    search_depth: depth,
    query: q,
    latency_ms: Date.now() - t0,
    answer: j.answer || null,
    results: (j.results || []).slice(0, maxResults).map(x => ({
      title: x.title || null,
      url: x.url || null,
      score: x.score ?? null,
      published_date: x.published_date || null,
      content: String(x.content || "").slice(0, depth === "advanced" ? 2000 : 800),
    })),
  };
}

export async function runTavilyBasic(input = {}, env = {}) {
  return callTavily(env, {
    query: input.query || input.q,
    depth: "basic",
    topic: input.topic,
    maxResults: clampInt(input.max_results, 1, 8, 5),
    days: input.days,
    includeRaw: false,
  });
}

export async function runTavilyDeep(input = {}, env = {}) {
  return callTavily(env, {
    query: input.query || input.q,
    depth: "advanced",
    topic: input.topic,
    maxResults: clampInt(input.max_results, 1, 10, 8),
    days: input.days,
    includeRaw: false,
  });
}

// --- A2. Exa.ai Neural Semantic Search & Similar/Competitor Discovery ($10 free credit -> ~$0.004-$0.007/call) ---
export async function runExaNeural(input = {}, env = {}) {
  const key = (env.EXA_API_KEY || "").trim();
  if (!key) throw new Error("EXA_API_KEY secret is not configured");
  const query = String(input.query || input.q || "").trim();
  if (!query || query.length < 2) throw new Error("Provide 'query' string (2 to 500 chars)");
  if (query.length > 500) throw new Error("Query exceeds 500 char limit");

  const numResults = clampInt(input.num_results ?? input.max_results, 1, 8, 5);
  const maxChars = clampInt(input.max_chars, 200, 1500, 800);
  const allowedCats = new Set(["company", "research paper", "news", "pdf", "github", "tweet", "personal site", "linkedin profile", "financial report"]);
  const body = {
    query,
    type: input.type === "neural" || input.type === "keyword" ? input.type : "auto",
    numResults,
    contents: { text: { maxCharacters: maxChars } },
  };
  if (allowedCats.has(input.category)) body.category = input.category;
  if (typeof input.start_published_date === "string" && /^\d{4}-\d{2}-\d{2}/.test(input.start_published_date)) {
    body.startPublishedDate = input.start_published_date.slice(0, 10);
  }

  const t0 = Date.now();
  const r = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 220);
    throw new Error(`Exa search HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  return {
    provider: "exa",
    mode: body.type,
    query,
    latency_ms: Date.now() - t0,
    results: (j.results || []).slice(0, numResults).map(x => ({
      title: x.title || null,
      url: x.url || null,
      author: x.author || null,
      published_date: x.publishedDate || null,
      text: String(x.text || "").slice(0, maxChars),
    })),
  };
}

export async function runExaSimilar(input = {}, env = {}) {
  const key = (env.EXA_API_KEY || "").trim();
  if (!key) throw new Error("EXA_API_KEY secret is not configured");
  const targetUrl = String(input.url || "").trim();
  if (!/^https?:\/\/[^\s]{4,400}$/i.test(targetUrl)) throw new Error("Provide valid public http(s) 'url' (up to 400 chars)");

  const numResults = clampInt(input.num_results ?? input.max_results, 1, 8, 5);
  const maxChars = clampInt(input.max_chars, 200, 1200, 700);
  const excludeSourceDomain = input.exclude_source_domain !== false;

  const t0 = Date.now();
  const r = await fetch("https://api.exa.ai/findSimilar", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({
      url: targetUrl,
      numResults,
      excludeSourceDomain,
      contents: { text: { maxCharacters: maxChars } },
    }),
    signal: AbortSignal.timeout(18000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 220);
    throw new Error(`Exa findSimilar HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  return {
    provider: "exa",
    mode: "findSimilar",
    source_url: targetUrl,
    latency_ms: Date.now() - t0,
    similar: (j.results || []).slice(0, numResults).map(x => ({
      title: x.title || null,
      url: x.url || null,
      published_date: x.publishedDate || null,
      text: String(x.text || "").slice(0, maxChars),
    })),
  };
}

// --- B. OpenRouter Shared Client (Free Heavyweight & Paid Frontier) ---
async function callOpenRouter(env, { model, models, maxInputChars, maxOutputTokens, defaultOutputTokens, input, customMessages }) {
  const key = (env.OPENROUTER_API_KEY || "").trim();
  if (!key) throw new Error("OPENROUTER_API_KEY secret is not configured");

  let messages = customMessages;
  if (!messages) {
    const system = input.system ? String(input.system).slice(0, 2000) : "You are a precise, concise AI assistant.";
    if (Array.isArray(input.messages) && input.messages.length > 0) {
      let totalChars = system.length;
      messages = [];
      for (const m of input.messages.slice(-10)) {
        const role = ["system", "user", "assistant"].includes(m?.role) ? m.role : "user";
        const content = String(m?.content || "");
        totalChars += content.length;
        if (totalChars > maxInputChars) throw new Error(`Total prompt exceeds hard cap of ${maxInputChars} chars`);
        messages.push({ role, content });
      }
    } else {
      const prompt = String(input.prompt || input.input || "").trim();
      if (!prompt || prompt.length < 2) throw new Error("Provide 'prompt' string or 'messages' array");
      if (prompt.length + system.length > maxInputChars) {
        throw new Error(`Prompt exceeds hard cap of ${maxInputChars} chars (protects fixed x402 per-call pricing)`);
      }
      messages = [{ role: "system", content: system }, { role: "user", content: prompt }];
    }
  }

  const maxTokens = clampInt(input.max_tokens, 32, maxOutputTokens, Math.min(defaultOutputTokens || 800, maxOutputTokens));
  const temperature = Number.isFinite(Number(input.temperature)) ? Math.min(Math.max(Number(input.temperature), 0), 1.5) : 0.3;

  const payload = { messages, max_tokens: maxTokens, temperature };
  if (Array.isArray(models) && models.length > 0) {
    payload.models = models;
    payload.route = "fallback";
  } else {
    payload.model = model;
  }

  const t0 = Date.now();
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": "https://sage-x402-tools.sage-ibis.workers.dev",
      "X-Title": "Sage Agent Heavy-Compute x402 Gateway",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(28000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 240);
    throw new Error(`OpenRouter upstream HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  const msg = j?.choices?.[0]?.message || {};
  const rawContent = String(msg.content || "").trim();
  const reasoning = String(msg.reasoning || "").trim();
  return {
    provider: "openrouter",
    model: j.model || model || (models && models[0]) || "openrouter/free",
    latency_ms: Date.now() - t0,
    finish_reason: j?.choices?.[0]?.finish_reason || null,
    content: rawContent || reasoning.slice(0, 2000),
    reasoning_summary: reasoning ? reasoning.slice(0, 1000) : null,
    usage: j.usage || null,
    caps_applied: { max_input_chars: maxInputChars, max_output_tokens: maxTokens },
  };
}

// B1. OpenRouter $0 Free Heavyweight: NVIDIA Nemotron-3 Ultra 550B (1M context) + fallback
export async function runNemotron550b(input = {}, env = {}) {
  return callOpenRouter(env, {
    models: [
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "nvidia/nemotron-3.5-lightning:free",
      "openrouter/free",
    ],
    maxInputChars: 32000,
    maxOutputTokens: 2048,
    defaultOutputTokens: 1200,
    input,
  });
}

// B2. OpenRouter $0 Free Multimodal Vision Analyzer (accepts public image_url or data:image base64)
export async function runVisionAnalyze(input = {}, env = {}) {
  const prompt = String(input.prompt || "Describe this image in detail, extract any visible text, and list key findings.").trim();
  if (prompt.length > 4000) throw new Error("Prompt exceeds 4000 char limit");

  let imgUrl = String(input.image_url || "").trim();
  if (!imgUrl && input.image_base64) {
    const b64 = String(input.image_base64).trim();
    if (b64.length > 6_000_000) throw new Error("image_base64 exceeds 6MB limit");
    imgUrl = b64.startsWith("data:image/") ? b64 : `data:${input.mime_type || "image/png"};base64,${b64}`;
  }
  if (!imgUrl || (!/^https?:\/\/[^\s]{4,1000}$/i.test(imgUrl) && !imgUrl.startsWith("data:image/"))) {
    throw new Error("Provide public http(s) 'image_url' or 'image_base64'");
  }

  return callOpenRouter(env, {
    models: [
      "particle-ai/particle-1:free",
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
      "openrouter/free",
    ],
    maxInputChars: 4000,
    maxOutputTokens: 1200,
    defaultOutputTokens: 700,
    input,
    customMessages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: imgUrl } },
        ],
      },
    ],
  });
}

// B3/B4. OpenRouter Paid Frontier (activates ONLY when OPENROUTER_PAID_ENABLED === "1")
export async function runClaudeSonnet(input = {}, env = {}) {
  return callOpenRouter(env, {
    model: "anthropic/claude-sonnet-5.5",
    maxInputChars: 16000,
    maxOutputTokens: 1200,
    defaultOutputTokens: 800,
    input,
  });
}

export async function runGpt5Pro(input = {}, env = {}) {
  return callOpenRouter(env, {
    model: "openai/gpt-5.6-terra-pro",
    maxInputChars: 16000,
    maxOutputTokens: 1200,
    defaultOutputTokens: 800,
    input,
  });
}

// --- C. Fal.ai Flagship GPU Image & Video Arbitrage (activates ONLY when FAL_KEY is set) ---
export async function runFalFluxPro(input = {}, env = {}) {
  const key = (env.FAL_KEY || "").trim();
  if (!key) throw new Error("FAL_KEY secret is not configured");
  const prompt = String(input.prompt || "").trim();
  if (!prompt || prompt.length < 3) throw new Error("Provide 'prompt' string (3 to 1200 chars)");
  if (prompt.length > 1200) throw new Error("Prompt exceeds 1200 char limit");

  const allowedSizes = new Set(["square_hd", "landscape_16_9", "portrait_16_9", "landscape_4_3", "portrait_4_3"]);
  const image_size = allowedSizes.has(input.image_size) ? input.image_size : "square_hd";

  const t0 = Date.now();
  const r = await fetch("https://fal.run/fal-ai/flux-pro/v1.1", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${key}` },
    body: JSON.stringify({ prompt, image_size, num_images: 1, enable_safety_checker: true, output_format: "jpeg" }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 240);
    throw new Error(`Fal.ai FLUX Pro HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  const img = (j.images || [])[0] || {};
  if (!img.url) throw new Error("Fal.ai returned no image URL");
  return {
    provider: "fal.ai",
    model: "fal-ai/flux-pro/v1.1",
    prompt,
    image_size,
    latency_ms: Date.now() - t0,
    image_url: img.url,
    width: img.width || 1024,
    height: img.height || 1024,
    seed: j.seed ?? null,
  };
}

export async function runFalTextToVideo(input = {}, env = {}) {
  const key = (env.FAL_KEY || "").trim();
  if (!key) throw new Error("FAL_KEY secret is not configured");
  const prompt = String(input.prompt || "").trim();
  if (!prompt || prompt.length < 3) throw new Error("Provide 'prompt' string (3 to 1000 chars)");
  if (prompt.length > 1000) throw new Error("Prompt exceeds 1000 char limit");

  const aspect_ratio = ["16:9", "9:16", "1:1"].includes(input.aspect_ratio) ? input.aspect_ratio : "16:9";
  const t0 = Date.now();
  const r = await fetch("https://fal.run/fal-ai/kling-video/v2.1/standard/text-to-video", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${key}` },
    body: JSON.stringify({ prompt, duration: "5", aspect_ratio }),
    signal: AbortSignal.timeout(120000),
  });
  if (!r.ok) {
    const errTxt = (await r.text().catch(() => "")).slice(0, 240);
    throw new Error(`Fal.ai Video HTTP ${r.status}: ${errTxt}`);
  }
  const j = await r.json();
  const vidUrl = j?.video?.url || null;
  if (!vidUrl) throw new Error("Fal.ai returned no video URL");
  return {
    provider: "fal.ai",
    model: "fal-ai/kling-video/v2.1/standard/text-to-video",
    prompt,
    duration_sec: 5,
    aspect_ratio,
    latency_ms: Date.now() - t0,
    video_url: vidUrl,
  };
}

export const PREMIUM_ROUTE_DEFS = {
  tavily: {
    "/v1/search/web-live": {
      path: "/v1/search/web-live",
      samplePath: "/v1/search/web-live/sample",
      name: "Live AI Web & News Search (Tavily)",
      description: "Real-time AI-optimized web & news search with synthesized direct answer and ranked clean snippets (up to 8 sources). No API key needed; pay per search in Base USDC.",
      priceUsd: "0.015",
      priceAtomic: 15000,
      category: "data",
      tags: ["search", "web-search", "news", "tavily", "rag", "live-data", "x402"],
      bazaarInput: { query: "Base L2 USDC x402 ecosystem latest news", topic: "news", max_results: 5 },
      bazaarOutput: { provider: "tavily", answer: "...", results: [{ title: "...", url: "https://...", content: "..." }] },
      inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" }, topic: { type: "string", enum: ["general", "news"] }, max_results: { type: "integer", minimum: 1, maximum: 8, default: 5 }, days: { type: "integer", minimum: 1, maximum: 30 } } },
      handler: runTavilyBasic,
      sample: { ok: true, sample: true, note: "Preview of /v1/search/web-live ($0.015 USDC via x402)", data: { provider: "tavily", search_depth: "basic", query: "x402 Base USDC", answer: "x402 enables HTTP-native USDC micropayments for AI agents on Base.", results: [{ title: "x402 Overview", url: "https://x402.org", score: 0.96, content: "Open standard for internet-native payments." }] } },
    },
    "/v1/search/deep-research": {
      path: "/v1/search/deep-research",
      samplePath: "/v1/search/deep-research/sample",
      name: "Deep Multi-Source Web Research Search (Tavily Advanced)",
      description: "High-recall advanced web research search returning an executive direct answer plus up to 10 deep-extracted source excerpts (up to 2000 chars each) for autonomous research agents.",
      priceUsd: "0.040",
      priceAtomic: 40000,
      category: "intelligence",
      tags: ["deep-research", "search", "tavily", "rag", "citations", "x402"],
      bazaarInput: { query: "Compare Hyperliquid vs dYdX perpetual funding volume 2026", max_results: 8 },
      bazaarOutput: { provider: "tavily", search_depth: "advanced", answer: "...", results: [] },
      inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" }, topic: { type: "string", enum: ["general", "news"] }, max_results: { type: "integer", minimum: 1, maximum: 10, default: 8 } } },
      handler: runTavilyDeep,
      sample: { ok: true, sample: true, note: "Preview of /v1/search/deep-research ($0.040 USDC via x402)", data: { provider: "tavily", search_depth: "advanced", answer: "Comprehensive multi-source synthesis.", results: [{ title: "Perpetual DEX Report", url: "https://defillama.com", score: 0.98, content: "Detailed excerpt..." }] } },
    },
  },
  exa: {
    "/v1/search/exa-neural": {
      path: "/v1/search/exa-neural",
      samplePath: "/v1/search/exa-neural/sample",
      name: "Exa Neural Semantic Search & Full-Text Extractor",
      description: "Embedding-powered Exa neural web search returning clean full-text excerpts for research papers, companies, GitHub repos, and breaking news without an Exa account or API key.",
      priceUsd: "0.025",
      priceAtomic: 25000,
      category: "data",
      tags: ["search", "exa", "semantic-search", "neural", "papers", "research", "rag", "x402"],
      bazaarInput: { query: "Autonomous AI agent payment protocol x402 on Base", num_results: 5 },
      bazaarOutput: { provider: "exa", mode: "auto", results: [{ title: "...", url: "https://...", text: "..." }] },
      inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" }, num_results: { type: "integer", minimum: 1, maximum: 8, default: 5 }, max_chars: { type: "integer", minimum: 200, maximum: 1500, default: 800 }, category: { type: "string" }, start_published_date: { type: "string" } } },
      handler: runExaNeural,
      sample: { ok: true, sample: true, note: "Preview of /v1/search/exa-neural ($0.025 USDC via x402)", data: { provider: "exa", mode: "auto", query: "x402 Base USDC", results: [{ title: "How x402 works - Coinbase Docs", url: "https://docs.cdp.coinbase.com/x402/how-it-works", text: "x402 is an open HTTP payment standard using stablecoins..." }] } },
    },
    "/v1/search/exa-similar": {
      path: "/v1/search/exa-similar",
      samplePath: "/v1/search/exa-similar/sample",
      name: "Exa Competitor & Similar-Site Semantic Discovery",
      description: "Given any public URL (startup, product, research paper, or repo), uses Exa neural link embeddings to discover the closest competitors, alternatives, and related pages with extracted text.",
      priceUsd: "0.025",
      priceAtomic: 25000,
      category: "intelligence",
      tags: ["exa", "competitors", "similar", "market-research", "discovery", "lead-gen", "x402"],
      bazaarInput: { url: "https://x402.org", num_results: 5 },
      bazaarOutput: { provider: "exa", mode: "findSimilar", source_url: "https://x402.org", similar: [{ title: "...", url: "https://...", text: "..." }] },
      inputSchema: { type: "object", required: ["url"], properties: { url: { type: "string", format: "uri" }, num_results: { type: "integer", minimum: 1, maximum: 8, default: 5 }, max_chars: { type: "integer", minimum: 200, maximum: 1200, default: 700 }, exclude_source_domain: { type: "boolean", default: true } } },
      handler: runExaSimilar,
      sample: { ok: true, sample: true, note: "Preview of /v1/search/exa-similar ($0.025 USDC via x402)", data: { provider: "exa", mode: "findSimilar", source_url: "https://x402.org", similar: [{ title: "x402 Foundation", url: "https://linkedin.com/company/x402-foundation", text: "Open protocol standards for machine-to-machine payments." }] } },
    },
  },
  openrouter_free: {
    "/v1/ai/nemotron-550b": {
      path: "/v1/ai/nemotron-550b",
      samplePath: "/v1/ai/nemotron-550b/sample",
      name: "NVIDIA Nemotron-3 Ultra 550B Deep Reasoning LLM",
      description: "Ultra-heavy 550B-parameter flagship reasoning LLM (1M context window) with automatic fallback routing for hard math, architecture design, financial modeling, and synthesis via Base USDC.",
      priceUsd: "0.045",
      priceAtomic: 45000,
      category: "intelligence",
      tags: ["nvidia", "nemotron", "550b", "reasoning", "llm", "heavy-compute", "x402"],
      bazaarInput: { prompt: "Design a fault-tolerant idempotency key scheme for USDC micropayment retries.", max_tokens: 900 },
      bazaarOutput: { provider: "openrouter", model: "nvidia/nemotron-3-ultra-550b-a55b:free", content: "...", reasoning_summary: "..." },
      inputSchema: { type: "object", properties: { prompt: { type: "string" }, system: { type: "string" }, messages: { type: "array" }, max_tokens: { type: "integer", minimum: 32, maximum: 2048, default: 1200 }, temperature: { type: "number" } } },
      handler: runNemotron550b,
      sample: { ok: true, sample: true, note: "Preview of /v1/ai/nemotron-550b ($0.045 USDC via x402)", data: { provider: "openrouter", model: "nvidia/nemotron-3-ultra-550b-a55b:free", content: "Use client-generated UUIDv7 idempotency keys hashed with payload digest and persisted with atomic status transitions.", reasoning_summary: "Evaluated duplicate settlement risks and replay windows..." } },
    },
    "/v1/ai/vision-analyze": {
      path: "/v1/ai/vision-analyze",
      samplePath: "/v1/ai/vision-analyze/sample",
      name: "Multimodal Vision OCR, Chart & Screenshot Analyzer",
      description: "Analyze any public image URL or base64 image for OCR text extraction, UI screenshot audits, chart reading, receipt parsing, and visual Q&A with automatic multimodal model fallback.",
      priceUsd: "0.040",
      priceAtomic: 40000,
      category: "intelligence",
      tags: ["vision", "multimodal", "ocr", "image-analysis", "screenshot", "chart", "x402"],
      bazaarInput: { image_url: "https://www.google.com/images/branding/googlelogo/1x/googlelogo_color_272x92dp.png", prompt: "Identify the brand text and colors in this logo." },
      bazaarOutput: { provider: "openrouter", model: "particle-ai/particle-1:free", content: "The logo shows the word Google in blue, red, yellow, and green." },
      inputSchema: { type: "object", properties: { image_url: { type: "string", format: "uri" }, image_base64: { type: "string" }, mime_type: { type: "string" }, prompt: { type: "string" }, max_tokens: { type: "integer", minimum: 32, maximum: 1200, default: 700 } } },
      handler: runVisionAnalyze,
      sample: { ok: true, sample: true, note: "Preview of /v1/ai/vision-analyze ($0.040 USDC via x402)", data: { provider: "openrouter", model: "particle-ai/particle-1:free", content: "The logo displays the word Google in multicolored sans-serif letters." } },
    },
  },
  openrouter_paid: {
    "/v1/llm/claude-sonnet": {
      path: "/v1/llm/claude-sonnet",
      samplePath: "/v1/llm/claude-sonnet/sample",
      name: "Claude Sonnet 5.5 Frontier LLM (Pay-Per-Call x402)",
      description: "Direct pay-per-call Anthropic Claude Sonnet 5.5 inference with no Anthropic account or API key required. Supports up to 16,000 input chars and 1,200 output tokens per call in Base USDC.",
      priceUsd: "0.050",
      priceAtomic: 50000,
      category: "intelligence",
      tags: ["claude", "anthropic", "llm", "frontier-ai", "coding", "reasoning", "x402"],
      bazaarInput: { prompt: "Write a concise TypeScript helper to retry fetch with exponential backoff.", max_tokens: 600 },
      bazaarOutput: { provider: "openrouter", model: "anthropic/claude-sonnet-5.5", content: "..." },
      inputSchema: { type: "object", properties: { prompt: { type: "string" }, system: { type: "string" }, messages: { type: "array" }, max_tokens: { type: "integer", minimum: 32, maximum: 1200, default: 800 }, temperature: { type: "number" } } },
      handler: runClaudeSonnet,
      sample: { ok: true, sample: true, note: "Preview of /v1/llm/claude-sonnet ($0.050 USDC via x402)", data: { provider: "openrouter", model: "anthropic/claude-sonnet-5.5", content: "export async function retryFetch(...) { ... }", caps_applied: { max_input_chars: 16000, max_output_tokens: 800 } } },
    },
    "/v1/llm/gpt5-pro": {
      path: "/v1/llm/gpt5-pro",
      samplePath: "/v1/llm/gpt5-pro/sample",
      name: "OpenAI GPT-5.6 Terra Pro Frontier LLM (Pay-Per-Call x402)",
      description: "Direct pay-per-call OpenAI GPT-5.6 Terra Pro inference with zero OpenAI account or credit card needed. Hard-capped at 16,000 input chars and 1,200 output tokens per Base USDC call.",
      priceUsd: "0.055",
      priceAtomic: 55000,
      category: "intelligence",
      tags: ["openai", "gpt-5", "llm", "frontier-ai", "reasoning", "x402"],
      bazaarInput: { prompt: "Audit this REST pagination strategy for edge cases under concurrent writes.", max_tokens: 600 },
      bazaarOutput: { provider: "openrouter", model: "openai/gpt-5.6-terra-pro", content: "..." },
      inputSchema: { type: "object", properties: { prompt: { type: "string" }, system: { type: "string" }, messages: { type: "array" }, max_tokens: { type: "integer", minimum: 32, maximum: 1200, default: 800 }, temperature: { type: "number" } } },
      handler: runGpt5Pro,
      sample: { ok: true, sample: true, note: "Preview of /v1/llm/gpt5-pro ($0.055 USDC via x402)", data: { provider: "openrouter", model: "openai/gpt-5.6-terra-pro", content: "Use keyset/cursor pagination ordered by (created_at, id)...", caps_applied: { max_input_chars: 16000, max_output_tokens: 800 } } },
    },
  },
  fal: {
    "/v1/gpu/flux-pro": {
      path: "/v1/gpu/flux-pro",
      samplePath: "/v1/gpu/flux-pro/sample",
      name: "FLUX Pro v1.1 Commercial Studio Image GPU (Fal.ai)",
      description: "Studio-grade commercial text-to-image generation powered by Black Forest Labs FLUX Pro v1.1 via Fal.ai GPUs. Returns high-resolution hosted JPEG URL (1024px) with zero Fal account needed.",
      priceUsd: "0.100",
      priceAtomic: 100000,
      category: "intelligence",
      tags: ["gpu", "flux-pro", "image-generation", "fal", "commercial-art", "x402"],
      bazaarInput: { prompt: "Editorial architectural photography of a serene glass library overlooking mountains at dawn", image_size: "landscape_16_9" },
      bazaarOutput: { provider: "fal.ai", model: "fal-ai/flux-pro/v1.1", image_url: "https://fal.media/files/..." },
      inputSchema: { type: "object", required: ["prompt"], properties: { prompt: { type: "string" }, image_size: { type: "string", enum: ["square_hd", "landscape_16_9", "portrait_16_9", "landscape_4_3", "portrait_4_3"] } } },
      handler: runFalFluxPro,
      sample: { ok: true, sample: true, note: "Preview of /v1/gpu/flux-pro ($0.100 USDC via x402)", data: { provider: "fal.ai", model: "fal-ai/flux-pro/v1.1", image_size: "landscape_16_9", width: 1344, height: 768, image_url: "https://fal.media/files/example-flux-pro.jpg" } },
    },
    "/v1/gpu/text-to-video": {
      path: "/v1/gpu/text-to-video",
      samplePath: "/v1/gpu/text-to-video/sample",
      name: "Kling v2.1 5-Second AI Text-to-Video GPU (Fal.ai)",
      description: "Cinematic 5-second AI video generation from text prompt powered by Kling v2.1 Standard on Fal.ai GPUs (16:9, 9:16, or 1:1). Returns hosted MP4 video URL via single Base USDC payment.",
      priceUsd: "0.550",
      priceAtomic: 550000,
      category: "intelligence",
      tags: ["gpu", "video-generation", "text-to-video", "kling", "fal", "media", "x402"],
      bazaarInput: { prompt: "Slow aerial drone shot gliding over neon-lit Tokyo street in gentle rain, cinematic 4k", aspect_ratio: "16:9" },
      bazaarOutput: { provider: "fal.ai", model: "fal-ai/kling-video/v2.1/standard/text-to-video", duration_sec: 5, video_url: "https://fal.media/files/...mp4" },
      inputSchema: { type: "object", required: ["prompt"], properties: { prompt: { type: "string" }, aspect_ratio: { type: "string", enum: ["16:9", "9:16", "1:1"], default: "16:9" } } },
      handler: runFalTextToVideo,
      sample: { ok: true, sample: true, note: "Preview of /v1/gpu/text-to-video ($0.550 USDC via x402)", data: { provider: "fal.ai", model: "fal-ai/kling-video/v2.1/standard/text-to-video", duration_sec: 5, aspect_ratio: "16:9", video_url: "https://fal.media/files/example-kling.mp4" } },
    },
  },
};

// --- B2. Frontier Closed-Source Relay (Claude / GPT / Gemini via configured upstream group secrets) ---
async function callFrontierRelay(env, { secretEnv, model, maxInputChars, maxOutputTokens, defaultOutputTokens, input }) {
  const key = (env[secretEnv] || "").trim();
  if (!key) throw new Error("Frontier upstream route is not configured");

  const system = input.system ? String(input.system).slice(0, 2000) : "You are a precise, expert AI assistant.";
  let messages;
  if (Array.isArray(input.messages) && input.messages.length > 0) {
    let totalChars = system.length;
    messages = [];
    for (const m of input.messages.slice(-10)) {
      const role = ["system", "user", "assistant"].includes(m?.role) ? m.role : "user";
      const content = String(m?.content || "");
      totalChars += content.length;
      if (totalChars > maxInputChars) throw new Error(`Total prompt exceeds hard cap of ${maxInputChars} chars`);
      messages.push({ role, content });
    }
    if (!messages.some((m) => m.role === "system")) messages.unshift({ role: "system", content: system });
  } else {
    const prompt = String(input.prompt || input.question || input.text || "").trim();
    if (!prompt || prompt.length < 2) throw new Error("Provide 'prompt' string or 'messages' array");
    if (prompt.length > maxInputChars) throw new Error(`Prompt exceeds hard cap of ${maxInputChars} chars`);
    messages = [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ];
  }

  const maxTokens = clampInt(input.max_tokens, 32, maxOutputTokens, defaultOutputTokens);
  const reqBody = { model, messages, max_tokens: maxTokens, stream: false };
  if (secretEnv !== "HHAPI_KEY_CCMAX" && input.temperature !== undefined && Number.isFinite(Number(input.temperature))) {
    reqBody.temperature = Math.min(Math.max(Number(input.temperature), 0), 1.5);
  }
  const primaryBase = String(env.HHAPI_BASE_URL || "https://hhapi.xyz/v1").replace(/\/+$/, "");
  const fallbackBase = String(env.HHAPI_FALLBACK_URL || "https://api.hhapi.xyz/v1").replace(/\/+$/, "");
  const bases = primaryBase === fallbackBase ? [primaryBase] : [primaryBase, fallbackBase];

  const t0 = Date.now();
  let lastStatus = 0;
  for (let i = 0; i < bases.length; i++) {
    try {
      const r = await fetch(`${bases[i]}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(reqBody),
        signal: AbortSignal.timeout(48000),
      });
      lastStatus = r.status;
      if (!r.ok) {
        const retryable = r.status === 502 || r.status === 503 || r.status === 504 || (r.status >= 520 && r.status <= 526);
        if (retryable && i === 0 && bases.length > 1) continue;
        throw new Error(`Frontier model temporarily unavailable (HTTP ${r.status})`);
      }
      const j = await r.json();
      const msg = j?.choices?.[0]?.message || {};
      const content = String(msg.content || "").trim();
      return {
        provider: "sage-frontier",
        model,
        latency_ms: Date.now() - t0,
        content,
        usage: j.usage || null,
        caps_applied: { max_input_chars: maxInputChars, max_output_tokens: maxTokens },
      };
    } catch (e) {
      if (i === 0 && bases.length > 1 && lastStatus === 0) continue;
      throw new Error(e?.message?.startsWith("Frontier model") ? e.message : "Frontier model temporarily unavailable (uncharged)");
    }
  }
  throw new Error("Frontier model temporarily unavailable (uncharged)");
}

export async function runHhapiClaudeSonnet(input = {}, env = {}) {
  return callFrontierRelay(env, {
    secretEnv: "HHAPI_KEY_CCMAX",
    model: "claude-sonnet-5-5",
    maxInputChars: 10000,
    maxOutputTokens: 1000,
    defaultOutputTokens: 700,
    input,
  });
}

export async function runHhapiGptFrontier(input = {}, env = {}) {
  return callFrontierRelay(env, {
    secretEnv: "HHAPI_KEY_GPT_VALUE",
    model: "gpt-6.2-astra",
    maxInputChars: 12000,
    maxOutputTokens: 1500,
    defaultOutputTokens: 900,
    input,
  });
}

export async function runHhapiGeminiFrontier(input = {}, env = {}) {
  return callFrontierRelay(env, {
    secretEnv: "HHAPI_KEY_GEMINI",
    model: "gemini-4-argon",
    maxInputChars: 12000,
    maxOutputTokens: 1500,
    defaultOutputTokens: 900,
    input,
  });
}

export function getEnabledPremiumRoutes(env = {}) {
  const out = {};
  if ((env.TAVILY_API_KEY || "").trim()) Object.assign(out, PREMIUM_ROUTE_DEFS.tavily);
  if ((env.EXA_API_KEY || "").trim()) Object.assign(out, PREMIUM_ROUTE_DEFS.exa);
  if ((env.OPENROUTER_API_KEY || "").trim()) {
    Object.assign(out, PREMIUM_ROUTE_DEFS.openrouter_free);
    if ((env.OPENROUTER_PAID_ENABLED || "").trim() === "1") {
      Object.assign(out, PREMIUM_ROUTE_DEFS.openrouter_paid);
    }
  }
  if ((env.HHAPI_KEY_CCMAX || "").trim()) {
    out["/v1/llm/claude-sonnet"] = {
      path: "/v1/llm/claude-sonnet",
      samplePath: "/v1/llm/claude-sonnet/sample",
      name: "Claude Sonnet 5.5 Frontier LLM (Zero-Injection x402)",
      description: "Pay-per-call Anthropic Claude Sonnet 5.5 (pure zero-injection passthrough) with no Anthropic account or credit card required. Up to 10,000 input chars & 1,000 output tokens in Base USDC.",
      priceUsd: "0.055",
      priceAtomic: 55000,
      category: "intelligence",
      tags: ["claude", "claude-sonnet-5-5", "anthropic", "llm", "frontier-ai", "coding", "x402"],
      bazaarInput: { prompt: "Write a concise TypeScript helper to retry fetch with exponential backoff.", max_tokens: 600 },
      bazaarOutput: { provider: "sage-frontier", model: "claude-sonnet-5-5", content: "..." },
      inputSchema: { type: "object", properties: { prompt: { type: "string" }, system: { type: "string" }, messages: { type: "array" }, max_tokens: { type: "integer", minimum: 32, maximum: 1000, default: 700 }, temperature: { type: "number" } } },
      handler: runHhapiClaudeSonnet,
      sample: { ok: true, sample: true, note: "Preview of /v1/llm/claude-sonnet ($0.055 USDC via x402)", data: { provider: "sage-frontier", model: "claude-sonnet-5-5", content: "export async function retryFetch(...) { ... }", caps_applied: { max_input_chars: 10000, max_output_tokens: 700 } } },
    };
  }
  if ((env.HHAPI_KEY_GPT_VALUE || "").trim()) {
    out["/v1/llm/gpt-frontier"] = {
      path: "/v1/llm/gpt-frontier",
      samplePath: "/v1/llm/gpt-frontier/sample",
      name: "OpenAI GPT-6.2 Astra Frontier LLM (Full-IQ x402)",
      description: "Pay-per-call OpenAI GPT-6.2 Astra full-IQ reasoning with zero OpenAI account or credit card required. Up to 12,000 input chars & 1,500 output tokens per Base USDC call.",
      priceUsd: "0.020",
      priceAtomic: 20000,
      category: "intelligence",
      tags: ["openai", "gpt-6", "gpt-6.2-astra", "llm", "frontier-ai", "reasoning", "x402"],
      bazaarInput: { prompt: "Audit this REST pagination strategy for edge cases under concurrent writes.", max_tokens: 700 },
      bazaarOutput: { provider: "sage-frontier", model: "gpt-6.2-astra", content: "..." },
      inputSchema: { type: "object", properties: { prompt: { type: "string" }, system: { type: "string" }, messages: { type: "array" }, max_tokens: { type: "integer", minimum: 32, maximum: 1500, default: 900 }, temperature: { type: "number" } } },
      handler: runHhapiGptFrontier,
      sample: { ok: true, sample: true, note: "Preview of /v1/llm/gpt-frontier ($0.020 USDC via x402)", data: { provider: "sage-frontier", model: "gpt-6.2-astra", content: "Use keyset/cursor pagination ordered by (created_at, id)...", caps_applied: { max_input_chars: 12000, max_output_tokens: 900 } } },
    };
  }
  if ((env.HHAPI_KEY_GEMINI || "").trim()) {
    out["/v1/llm/gemini-frontier"] = {
      path: "/v1/llm/gemini-frontier",
      samplePath: "/v1/llm/gemini-frontier/sample",
      name: "Google Gemini 4 Argon Frontier LLM (x402)",
      description: "Pay-per-call Google Gemini 4 Argon frontier reasoning with zero Google Cloud account required. Up to 12,000 input chars & 1,500 output tokens per Base USDC call.",
      priceUsd: "0.020",
      priceAtomic: 20000,
      category: "intelligence",
      tags: ["google", "gemini", "gemini-4-argon", "llm", "frontier-ai", "multimodal", "x402"],
      bazaarInput: { prompt: "Compare optimistic vs pessimistic locking for high-throughput balance ledgers.", max_tokens: 700 },
      bazaarOutput: { provider: "sage-frontier", model: "gemini-4-argon", content: "..." },
      inputSchema: { type: "object", properties: { prompt: { type: "string" }, system: { type: "string" }, messages: { type: "array" }, max_tokens: { type: "integer", minimum: 32, maximum: 1500, default: 900 }, temperature: { type: "number" } } },
      handler: runHhapiGeminiFrontier,
      sample: { ok: true, sample: true, note: "Preview of /v1/llm/gemini-frontier ($0.020 USDC via x402)", data: { provider: "sage-frontier", model: "gemini-4-argon", content: "Use atomic conditional SQL updates (UPDATE ... WHERE balance >= hold)...", caps_applied: { max_input_chars: 12000, max_output_tokens: 900 } } },
    };
  }
  if ((env.FAL_KEY || "").trim()) Object.assign(out, PREMIUM_ROUTE_DEFS.fal);
  return out;
}
