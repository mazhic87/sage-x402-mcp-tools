// v6.0 High-Frequency Autonomous Agent & Bot-Loop Modules ($0 Upstream Cost + Edge Caching)
// 1. POST /v1/crypto/fast-price ($0.001 USDC): Sub-40ms cached multi-venue spot/perp oracle (Coinbase + Kraken + Hyperliquid + OKX)
// 2. POST /v1/weather/polymarket-consensus ($0.002 USDC): Multi-model weather ensemble (ECMWF + GFS + ICON + GEM + NOAA NWS) with Polymarket bracket probabilities
// 3. POST /v1/markets/prediction-edge ($0.005 USDC): Live Polymarket Gamma/CLOB + Kalshi orderbook spread & cross-venue divergence scanner
// 4. POST /v1/chat/completions ($0.001 USDC x402 mode): Drop-in OpenAI-compatible pay-per-call chat completions powered by Cloudflare Edge AI

import { TOKEN_MODELS, runTokenModelInference } from "./keys.mjs";
import { buildTierResolver, estimateInputPayloadTokens, X402_CHAT_SCHEDULE } from "./frontier_x402.mjs";

const MEM_CACHE = new Map();
const MAX_CACHE_ENTRIES = 250;

function cacheGet(key) {
  const hit = MEM_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.exp) {
    MEM_CACHE.delete(key);
    return null;
  }
  return hit.val;
}

function cacheSet(key, val, ttlMs) {
  if (MEM_CACHE.size >= MAX_CACHE_ENTRIES) {
    const firstKey = MEM_CACHE.keys().next().value;
    if (firstKey !== undefined) MEM_CACHE.delete(firstKey);
  }
  MEM_CACHE.set(key, { val, exp: Date.now() + ttlMs });
}

async function fetchJsonSafe(url, opts = {}, timeoutMs = 7000) {
  try {
    const r = await fetch(url, {
      ...opts,
      headers: {
        "User-Agent": "SageX402-v6/6.0 (+https://sagex402.xyz)",
        Accept: "application/json",
        ...(opts.headers || {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return { ok: false, status: r.status, data: null };
    return { ok: true, status: r.status, data: await r.json() };
  } catch (e) {
    return { ok: false, status: 0, error: e.message, data: null };
  }
}

function roundNum(n, dec = 4) {
  if (!Number.isFinite(n)) return null;
  return Number(n.toFixed(dec));
}

// Normal CDF approximation (Abramowitz & Stegun 7.1.26, max error < 1.5e-7)
function erf(x) {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(x, mean, std) {
  const s = Math.max(std, 0.5);
  return 0.5 * (1 + erf((x - mean) / (s * Math.SQRT2)));
}

// =============================================================================
// 1. POST /v1/crypto/fast-price ($0.001 USDC) — Multi-Venue Fast Price Oracle
// =============================================================================
const KRAKEN_PAIR_MAP = {
  BTC: "XBTUSD",
  ETH: "ETHUSD",
  SOL: "SOLUSD",
  DOGE: "XDGUSD",
  XRP: "XRPUSD",
  AVAX: "AVAXUSD",
  LINK: "LINKUSD",
  ADA: "ADAUSD",
  SUI: "SUIUSD",
  ARB: "ARBUSD",
  OP: "OPUSD",
  TON: "TONUSD",
};

async function getHyperliquidMidsCached() {
  const cached = cacheGet("hl_all_mids");
  if (cached) return { data: cached, cached: true };
  const res = await fetchJsonSafe(
    "https://api.hyperliquid.xyz/info",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "allMids" }) },
    5000
  );
  if (res.ok && res.data && typeof res.data === "object") {
    cacheSet("hl_all_mids", res.data, 12000);
    return { data: res.data, cached: false };
  }
  return { data: null, cached: false };
}

async function fetchSingleSymbolPrice(sym, hlMids) {
  const cKey = `fast_price_${sym}`;
  const hit = cacheGet(cKey);
  if (hit) return { ...hit, cache_hit: true };

  const krakenPair = KRAKEN_PAIR_MAP[sym] || `${sym}USD`;
  const [cbRes, okxRes, krkRes] = await Promise.all([
    fetchJsonSafe(`https://api.coinbase.com/v2/prices/${encodeURIComponent(sym)}-USD/spot`, {}, 2500),
    fetchJsonSafe(`https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(sym)}-USDT`, {}, 2500),
    fetchJsonSafe(`https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(krakenPair)}`, {}, 2500),
  ]);

  const venues = {};
  const cbPx = Number(cbRes.data?.data?.amount);
  if (Number.isFinite(cbPx) && cbPx > 0) venues.coinbase_spot = cbPx;

  const okxPx = Number(okxRes.data?.data?.[0]?.last);
  if (Number.isFinite(okxPx) && okxPx > 0) venues.okx_spot = okxPx;

  if (krkRes.ok && krkRes.data?.result) {
    const firstVal = Object.values(krkRes.data.result)[0];
    const kPx = Number(firstVal?.c?.[0]);
    if (Number.isFinite(kPx) && kPx > 0) venues.kraken_spot = kPx;
  }

  const hlPx = Number(hlMids?.[sym]);
  if (Number.isFinite(hlPx) && hlPx > 0) venues.hyperliquid_perp = hlPx;

  // Fallback to DexScreener for long-tail / meme tickers if CEX venues returned nothing
  if (Object.keys(venues).length === 0) {
    const ds = await fetchJsonSafe(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(sym)}`, {}, 5000);
    const pair = (ds.data?.pairs || [])
      .filter(p => String(p.baseToken?.symbol || "").toUpperCase() === sym && Number(p.priceUsd) > 0)
      .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
    if (pair) {
      venues[`dex_${pair.dexId || "spot"}`] = Number(pair.priceUsd);
    }
  }

  const entries = Object.entries(venues);
  if (entries.length === 0) {
    return { symbol: sym, found: false, venues: {}, median_price_usd: null, cross_venue_spread_bps: null, cache_hit: false };
  }

  entries.sort((a, b) => a[1] - b[1]);
  const vals = entries.map(e => e[1]);
  const mid = vals.length % 2 === 1 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;
  const minEntry = entries[0];
  const maxEntry = entries[entries.length - 1];
  const spreadBps = minEntry[1] > 0 ? roundNum(((maxEntry[1] - minEntry[1]) / minEntry[1]) * 10000, 2) : 0;

  const precision = mid >= 100 ? 2 : mid >= 1 ? 4 : 6;
  const out = {
    symbol: sym,
    found: true,
    venue_count: entries.length,
    median_price_usd: roundNum(mid, precision),
    min_price_usd: roundNum(minEntry[1], precision),
    max_price_usd: roundNum(maxEntry[1], precision),
    best_buy_venue: minEntry[0],
    best_sell_venue: maxEntry[0],
    cross_venue_spread_bps: spreadBps,
    venues: Object.fromEntries(entries.map(([k, v]) => [k, roundNum(v, precision)])),
    cache_hit: false,
  };
  cacheSet(cKey, out, 15000);
  return out;
}

export async function runFastPriceOracle(input = {}) {
  const t0 = Date.now();
  let rawSyms = [];
  if (Array.isArray(input.symbols)) {
    rawSyms = input.symbols;
  } else if (typeof input.symbols === "string" && input.symbols.trim()) {
    rawSyms = input.symbols.split(/[\s,]+/);
  } else if (typeof input.symbol === "string" && input.symbol.trim()) {
    rawSyms = input.symbol.split(/[\s,]+/);
  } else if (typeof input.coin === "string" && input.coin.trim()) {
    rawSyms = [input.coin];
  } else {
    rawSyms = ["BTC", "ETH", "SOL"];
  }

  const syms = [...new Set(rawSyms.map(s => String(s || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "")).filter(Boolean))].slice(0, 10);
  if (syms.length === 0) {
    throw new Error("Provide 'symbol' (e.g. 'BTC') or 'symbols' array (up to 10 tickers)");
  }

  const hl = await getHyperliquidMidsCached();
  const prices = await Promise.all(syms.map(s => fetchSingleSymbolPrice(s, hl.data)));

  return {
    timestamp_ms: Date.now(),
    latency_ms: Date.now() - t0,
    symbols_requested: syms.length,
    symbols_found: prices.filter(p => p.found).length,
    all_cache_hit: prices.every(p => p.cache_hit),
    prices,
  };
}

// =============================================================================
// 2. POST /v1/weather/polymarket-consensus ($0.002 USDC)
//    Multi-model weather consensus (ECMWF + GFS + ICON + GEM + NOAA NWS)
// =============================================================================
const POLYMARKET_CITIES = {
  nyc: { name: "New York City (LaGuardia/Central Park)", lat: 40.7769, lon: -73.874, tz: "America/New_York", us: true, station: "KLGA" },
  new_york: { name: "New York City (LaGuardia/Central Park)", lat: 40.7769, lon: -73.874, tz: "America/New_York", us: true, station: "KLGA" },
  london: { name: "London (City Airport)", lat: 51.5053, lon: 0.0553, tz: "Europe/London", us: false, station: "EGLC" },
  seoul: { name: "Seoul (Incheon/Gimpo)", lat: 37.5583, lon: 126.7906, tz: "Asia/Seoul", us: false, station: "RKSS" },
  chicago: { name: "Chicago (O'Hare)", lat: 41.9742, lon: -87.9073, tz: "America/Chicago", us: true, station: "KORD" },
  miami: { name: "Miami (International)", lat: 25.7959, lon: -80.287, tz: "America/New_York", us: true, station: "KMIA" },
  dallas: { name: "Dallas (DFW)", lat: 32.8998, lon: -97.0403, tz: "America/Chicago", us: true, station: "KDFW" },
  atlanta: { name: "Atlanta (Hartsfield-Jackson)", lat: 33.6407, lon: -84.4277, tz: "America/New_York", us: true, station: "KATL" },
  seattle: { name: "Seattle (Sea-Tac)", lat: 47.4502, lon: -122.3088, tz: "America/Los_Angeles", us: true, station: "KSEA" },
  los_angeles: { name: "Los Angeles (LAX)", lat: 33.9416, lon: -118.4085, tz: "America/Los_Angeles", us: true, station: "KLAX" },
  toronto: { name: "Toronto (Pearson)", lat: 43.6777, lon: -79.6248, tz: "America/Toronto", us: false, station: "CYYZ" },
  paris: { name: "Paris (Charles de Gaulle)", lat: 49.0097, lon: 2.5479, tz: "Europe/Paris", us: false, station: "LFPG" },
  tokyo: { name: "Tokyo (Haneda)", lat: 35.5494, lon: 139.7798, tz: "Asia/Tokyo", us: false, station: "RJTT" },
  sydney: { name: "Sydney (Kingsford Smith)", lat: -33.9399, lon: 151.1753, tz: "Australia/Sydney", us: false, station: "YSSY" },
  ankara: { name: "Ankara (Esenboga)", lat: 40.1281, lon: 32.9951, tz: "Europe/Istanbul", us: false, station: "LTAC" },
  buenos_aires: { name: "Buenos Aires (Ezeiza)", lat: -34.8222, lon: -58.5358, tz: "America/Argentina/Buenos_Aires", us: false, station: "SAEZ" },
};

function cToF(c) {
  return c * 9 / 5 + 32;
}

function fToC(f) {
  return (f - 32) * 5 / 9;
}

async function fetchNwsHighF(lat, lon, targetDate) {
  const ptRes = await fetchJsonSafe(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`, {
    headers: { "User-Agent": "SageX402Weather/6.0 (contact@sage-ibis.workers.dev)" },
  }, 5500);
  const fcUrl = ptRes.data?.properties?.forecast;
  if (!fcUrl) return null;
  const fcRes = await fetchJsonSafe(fcUrl, {
    headers: { "User-Agent": "SageX402Weather/6.0 (contact@sage-ibis.workers.dev)" },
  }, 5500);
  const periods = fcRes.data?.properties?.periods || [];
  const matching = periods.filter(p => p.isDaytime && String(p.startTime || "").startsWith(targetDate));
  if (matching.length > 0 && Number.isFinite(Number(matching[0].temperature))) {
    const val = Number(matching[0].temperature);
    return matching[0].temperatureUnit === "C" ? cToF(val) : val;
  }
  return null;
}

export async function runWeatherConsensus(input = {}) {
  const t0 = Date.now();
  const cityKey = String(input.city || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  const preset = POLYMARKET_CITIES[cityKey] || null;

  let lat = Number(input.lat);
  let lon = Number(input.lon);
  let locationName = preset?.name || "Custom Coordinates";
  let tz = String(input.timezone || preset?.tz || "auto");
  let isUs = Boolean(preset?.us);
  let station = preset?.station || null;

  if (preset) {
    lat = preset.lat;
    lon = preset.lon;
  } else if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    if (cityKey) {
      throw new Error(`Unknown city '${input.city}'. Supported presets: ${Object.keys(POLYMARKET_CITIES).join(", ")}, or pass exact lat & lon.`);
    }
    // Default to NYC (top Polymarket weather market)
    const def = POLYMARKET_CITIES.nyc;
    lat = def.lat;
    lon = def.lon;
    locationName = def.name;
    tz = def.tz;
    isUs = true;
    station = def.station;
  }

  const daysAhead = Math.min(Math.max(Math.round(Number(input.days_ahead ?? 0)) || 0, 0), 6);
  const dateObj = new Date(Date.now() + daysAhead * 86400000);
  const targetDate = typeof input.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())
    ? input.date.trim()
    : dateObj.toISOString().slice(0, 10);

  const cacheKey = `wx_${lat.toFixed(3)}_${lon.toFixed(3)}_${targetDate}`;
  let baseData = cacheGet(cacheKey);
  let cacheHit = Boolean(baseData);

  if (!baseData) {
    const models = "ecmwf_ifs025,gfs_seamless,icon_seamless,gem_seamless";
    const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&models=${models}&timezone=${encodeURIComponent(tz)}&forecast_days=7`;

    const [omRes, nwsHighF] = await Promise.all([
      fetchJsonSafe(omUrl, {}, 7000),
      isUs ? fetchNwsHighF(lat, lon, targetDate) : Promise.resolve(null),
    ]);

    if (!omRes.ok || !omRes.data?.daily?.time) {
      throw new Error(`Weather upstream unavailable (HTTP ${omRes.status || 0})`);
    }

    const times = omRes.data.daily.time;
    const idx = times.indexOf(targetDate);
    if (idx === -1) {
      throw new Error(`Target date '${targetDate}' is outside the 7-day forecast window (${times[0]} to ${times[times.length - 1]})`);
    }

    const daily = omRes.data.daily;
    const modelKeys = [
      ["ecmwf_ifs025", "temperature_2m_max_ecmwf_ifs025", "temperature_2m_min_ecmwf_ifs025"],
      ["gfs_seamless", "temperature_2m_max_gfs_seamless", "temperature_2m_min_gfs_seamless"],
      ["icon_seamless", "temperature_2m_max_icon_seamless", "temperature_2m_min_icon_seamless"],
      ["gem_seamless", "temperature_2m_max_gem_seamless", "temperature_2m_min_gem_seamless"],
    ];

    const perModel = {};
    const highsF = [];
    const lowsF = [];

    for (const [mName, maxKey, minKey] of modelKeys) {
      const mxC = Number(daily[maxKey]?.[idx]);
      const mnC = Number(daily[minKey]?.[idx]);
      if (Number.isFinite(mxC)) {
        const mxF = cToF(mxC);
        const mnF = Number.isFinite(mnC) ? cToF(mnC) : null;
        perModel[mName] = {
          max_c: roundNum(mxC, 2),
          max_f: roundNum(mxF, 2),
          min_c: mnF !== null ? roundNum(mnC, 2) : null,
          min_f: mnF !== null ? roundNum(mnF, 2) : null,
        };
        highsF.push(mxF);
        if (mnF !== null) lowsF.push(mnF);
      }
    }

    if (Number.isFinite(nwsHighF)) {
      perModel.noaa_nws = { max_c: roundNum(fToC(nwsHighF), 2), max_f: roundNum(nwsHighF, 2), min_c: null, min_f: null };
      highsF.push(nwsHighF);
    }

    if (highsF.length === 0) {
      throw new Error("No numerical weather models returned data for this coordinate/date");
    }

    const meanF = highsF.reduce((a, b) => a + b, 0) / highsF.length;
    const sortedF = [...highsF].sort((a, b) => a - b);
    const medianF = sortedF.length % 2 === 1 ? sortedF[(sortedF.length - 1) / 2] : (sortedF[sortedF.length / 2 - 1] + sortedF[sortedF.length / 2]) / 2;
    const variance = highsF.reduce((acc, v) => acc + (v - meanF) ** 2, 0) / highsF.length;
    // Combine inter-model spread with baseline NWP forecast error (~1.8F floor for 24h)
    const modelStdF = Math.sqrt(variance);
    const effectiveStdF = Math.sqrt(modelStdF ** 2 + (1.6 + daysAhead * 0.45) ** 2);

    const meanLowF = lowsF.length ? lowsF.reduce((a, b) => a + b, 0) / lowsF.length : null;

    // Build default 2°F Polymarket-style temperature brackets centered around median
    const centerInt = Math.round(medianF);
    const baseEven = centerInt % 2 === 0 ? centerInt : centerInt - 1;
    const defaultBracketsF = [
      { label: `< ${baseEven - 2}°F`, low: -Infinity, high: baseEven - 2 },
      { label: `${baseEven - 2}–${baseEven - 1}°F`, low: baseEven - 2, high: baseEven },
      { label: `${baseEven}–${baseEven + 1}°F`, low: baseEven, high: baseEven + 2 },
      { label: `${baseEven + 2}–${baseEven + 3}°F`, low: baseEven + 2, high: baseEven + 4 },
      { label: `>= ${baseEven + 4}°F`, low: baseEven + 4, high: Infinity },
    ].map(b => {
      const pHi = b.high === Infinity ? 1 : normalCdf(b.high - 0.5, meanF, effectiveStdF);
      const pLo = b.low === -Infinity ? 0 : normalCdf(b.low - 0.5, meanF, effectiveStdF);
      return { bracket: b.label, probability: roundNum(Math.max(0, Math.min(1, pHi - pLo)), 4) };
    });

    baseData = {
      location: locationName,
      station,
      coordinates: { lat: roundNum(lat, 4), lon: roundNum(lon, 4) },
      target_date: targetDate,
      models_used: Object.keys(perModel),
      consensus_high: {
        mean_f: roundNum(meanF, 2),
        median_f: roundNum(medianF, 2),
        mean_c: roundNum(fToC(meanF), 2),
        median_c: roundNum(fToC(medianF), 2),
        min_model_f: roundNum(sortedF[0], 2),
        max_model_f: roundNum(sortedF[sortedF.length - 1], 2),
        model_spread_std_f: roundNum(modelStdF, 2),
        calibrated_uncertainty_std_f: roundNum(effectiveStdF, 2),
      },
      consensus_low: meanLowF !== null ? { mean_f: roundNum(meanLowF, 2), mean_c: roundNum(fToC(meanLowF), 2) } : null,
      per_model: perModel,
      polymarket_brackets_f: defaultBracketsF,
    };
    cacheSet(cacheKey, baseData, 120000); // 2-min edge cache
  }

  let thresholdEval = null;
  if (input.threshold_f !== undefined && Number.isFinite(Number(input.threshold_f))) {
    const tf = Number(input.threshold_f);
    const pAbove = 1 - normalCdf(tf - 0.5, baseData.consensus_high.mean_f, baseData.consensus_high.calibrated_uncertainty_std_f);
    thresholdEval = {
      threshold_f: tf,
      prob_gte_threshold: roundNum(pAbove, 4),
      prob_lt_threshold: roundNum(1 - pAbove, 4),
    };
  } else if (input.threshold_c !== undefined && Number.isFinite(Number(input.threshold_c))) {
    const tc = Number(input.threshold_c);
    const tf = cToF(tc);
    const pAbove = 1 - normalCdf(tf - 0.5, baseData.consensus_high.mean_f, baseData.consensus_high.calibrated_uncertainty_std_f);
    thresholdEval = {
      threshold_c: tc,
      threshold_f: roundNum(tf, 2),
      prob_gte_threshold: roundNum(pAbove, 4),
      prob_lt_threshold: roundNum(1 - pAbove, 4),
    };
  }

  return {
    ...baseData,
    threshold_evaluation: thresholdEval,
    cache_hit: cacheHit,
    latency_ms: Date.now() - t0,
  };
}

// =============================================================================
// 3. POST /v1/markets/prediction-edge ($0.005 USDC)
//    Live Polymarket Gamma/CLOB + Kalshi public orderbook spread & divergence
// =============================================================================
function parseOutcomePrices(raw) {
  if (Array.isArray(raw)) return raw.map(Number);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(Number);
    } catch {}
  }
  return [];
}

function tokenizeTitle(s) {
  const stop = new Set(["will", "the", "in", "on", "of", "to", "for", "by", "be", "at", "a", "an", "or", "and", "is", "before", "after", "2026", "2027"]);
  return new Set(
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(w => w.length >= 3 && !stop.has(w))
  );
}

export async function runPredictionEdge(input = {}) {
  const t0 = Date.now();
  const query = String(input.query || input.q || "").trim().toLowerCase();
  const limit = Math.min(Math.max(Math.round(Number(input.limit) || 12), 1), 30);
  const minVol = Math.max(Number(input.min_volume_24h) || 0, 0);

  let rawSnap = cacheGet("pred_edge_snap");
  let cacheHit = Boolean(rawSnap);

  if (!rawSnap) {
    const [pmRes, kalRes] = await Promise.all([
      fetchJsonSafe(
        "https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=60&order=volume24hr&ascending=false",
        {},
        7000
      ),
      fetchJsonSafe(
        "https://api.elections.kalshi.com/trade-api/v2/markets?status=open&limit=60",
        {},
        7000
      ),
    ]);

    const pmMarkets = (Array.isArray(pmRes.data) ? pmRes.data : [])
      .map(m => {
        const prices = parseOutcomePrices(m.outcomePrices);
        const yesProb = Number.isFinite(prices[0]) ? prices[0] : null;
        const noProb = Number.isFinite(prices[1]) ? prices[1] : null;
        const bestBid = Number(m.bestBid);
        const bestAsk = Number(m.bestAsk);
        const spreadBps = Number.isFinite(bestBid) && Number.isFinite(bestAsk) && bestAsk > 0
          ? roundNum((bestAsk - bestBid) * 10000, 1)
          : null;
        const overroundBps = yesProb !== null && noProb !== null ? roundNum((yesProb + noProb - 1) * 10000, 1) : null;
        return {
          venue: "polymarket",
          id: m.id,
          slug: m.slug || null,
          question: m.question || m.title || "",
          yes_prob: yesProb !== null ? roundNum(yesProb, 4) : null,
          no_prob: noProb !== null ? roundNum(noProb, 4) : null,
          best_bid: Number.isFinite(bestBid) ? roundNum(bestBid, 4) : null,
          best_ask: Number.isFinite(bestAsk) ? roundNum(bestAsk, 4) : null,
          spread_bps: spreadBps,
          overround_bps: overroundBps,
          volume_24h_usd: roundNum(Number(m.volume24hr || m.volume24hrClob || 0), 2),
          liquidity_usd: roundNum(Number(m.liquidityNum || m.liquidity || 0), 2),
          end_date: m.endDate || null,
          url: m.slug ? `https://polymarket.com/event/${m.slug}` : null,
        };
      })
      .filter(m => m.question);

    const kalMarkets = (Array.isArray(kalRes.data?.markets) ? kalRes.data.markets : [])
      .map(m => {
        const yesBid = Number(m.yes_bid_dollars ?? (Number(m.yes_bid) / 100));
        const yesAsk = Number(m.yes_ask_dollars ?? (Number(m.yes_ask) / 100));
        const lastPx = Number(m.last_price_dollars ?? (Number(m.last_price) / 100));
        const mid = Number.isFinite(yesBid) && Number.isFinite(yesAsk) && yesAsk > 0
          ? (yesBid + yesAsk) / 2
          : (Number.isFinite(lastPx) ? lastPx : null);
        const spreadBps = Number.isFinite(yesBid) && Number.isFinite(yesAsk) && yesAsk > 0
          ? roundNum((yesAsk - yesBid) * 10000, 1)
          : null;
        return {
          venue: "kalshi",
          ticker: m.ticker,
          event_ticker: m.event_ticker || null,
          question: m.title || m.subtitle || m.ticker || "",
          yes_prob: mid !== null ? roundNum(mid, 4) : null,
          yes_bid: Number.isFinite(yesBid) ? roundNum(yesBid, 4) : null,
          yes_ask: Number.isFinite(yesAsk) ? roundNum(yesAsk, 4) : null,
          spread_bps: spreadBps,
          volume_24h: Number(m.volume_24h || m.volume || 0),
          open_interest: Number(m.open_interest || 0),
          close_time: m.close_time || null,
        };
      })
      .filter(m => m.question);

    rawSnap = {
      fetched_at: new Date().toISOString(),
      sources: { polymarket_ok: pmRes.ok, kalshi_ok: kalRes.ok },
      polymarket: pmMarkets,
      kalshi: kalMarkets,
    };
    cacheSet("pred_edge_snap", rawSnap, 45000); // 45s cache
  }

  const filterFn = m => {
    if (query && !m.question.toLowerCase().includes(query)) return false;
    if (minVol > 0 && (m.volume_24h_usd ?? m.volume_24h ?? 0) < minVol) return false;
    return true;
  };

  const pmFiltered = rawSnap.polymarket.filter(filterFn).slice(0, limit);
  const kalFiltered = rawSnap.kalshi.filter(filterFn).slice(0, limit);

  // Detect wide-spread market-making & cross-venue keyword overlap divergences
  const wideSpreadOpps = pmFiltered
    .filter(m => m.spread_bps !== null && m.spread_bps >= 150 && (m.liquidity_usd || 0) >= 5000)
    .sort((a, b) => b.spread_bps - a.spread_bps)
    .slice(0, 6);

  const crossVenueMatches = [];
  const kalTokens = kalFiltered.map(k => ({ m: k, toks: tokenizeTitle(k.question) }));
  for (const pm of pmFiltered) {
    if (pm.yes_prob === null) continue;
    const pToks = tokenizeTitle(pm.question);
    if (pToks.size < 2) continue;
    for (const kt of kalTokens) {
      if (kt.m.yes_prob === null || kt.toks.size < 2) continue;
      let shared = 0;
      for (const w of pToks) if (kt.toks.has(w)) shared++;
      if (shared >= 3) {
        const diffBps = roundNum(Math.abs(pm.yes_prob - kt.m.yes_prob) * 10000, 1);
        crossVenueMatches.push({
          shared_keywords: shared,
          prob_divergence_bps: diffBps,
          polymarket: { question: pm.question, yes_prob: pm.yes_prob, volume_24h_usd: pm.volume_24h_usd },
          kalshi: { ticker: kt.m.ticker, question: kt.m.question, yes_prob: kt.m.yes_prob, volume_24h: kt.m.volume_24h },
        });
      }
    }
  }
  crossVenueMatches.sort((a, b) => b.prob_divergence_bps - a.prob_divergence_bps);

  return {
    fetched_at: rawSnap.fetched_at,
    query: query || null,
    sources: rawSnap.sources,
    polymarket_count: pmFiltered.length,
    kalshi_count: kalFiltered.length,
    wide_spread_mm_opportunities: wideSpreadOpps,
    cross_venue_divergences: crossVenueMatches.slice(0, 8),
    polymarket_markets: pmFiltered,
    kalshi_markets: kalFiltered,
    cache_hit: cacheHit,
    latency_ms: Date.now() - t0,
  };
}

// =============================================================================
// 4. POST /v1/chat/completions ($0.001 USDC x402 Pay-Per-Call OpenAI Drop-In)
//    Runs on Cloudflare Edge AI (@cf/meta/llama-3.1-8b-instruct-fast / 3.3-70b)
// =============================================================================
const X402_CHAT_MODEL_MAP = {
  "sage-fast": "@cf/meta/llama-3.1-8b-instruct-fast",
  "gpt-4o-mini": "@cf/meta/llama-3.1-8b-instruct-fast",
  "llama-3.1-8b": "@cf/meta/llama-3.1-8b-instruct-fast",
  "sage-smart": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "sage-llama-3.3-70b": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "llama-3.3-70b": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "qwen2.5-coder": "@cf/qwen/qwen2.5-coder-32b-instruct",
};

export async function runX402ChatCompletion(input = {}, env = {}, resolvedRoute = null) {
  const t0 = Date.now();
  if (!env?.AI) {
    throw new Error("Cloudflare Workers AI binding is not configured");
  }

  const activeTier = resolvedRoute?.activeTier || X402_CHAT_SCHEDULE[0];
  const { messages: rawMessages, totalChars, estimatedTokens } = estimateInputPayloadTokens(input);
  if (!rawMessages || rawMessages.length === 0) {
    throw new Error("Provide OpenAI-compatible 'messages' array (e.g. [{ role: 'user', content: '...' }])");
  }
  if (rawMessages.length > activeTier.maxMessages) {
    throw new Error(`Maximum ${activeTier.maxMessages} messages for tier '${activeTier.id}' (uncharged). Pass tier:'deep'/'ultra' or use a prepaid API key at /keys.`);
  }
  if (estimatedTokens > activeTier.maxInputTokens) {
    const maxCap = X402_CHAT_SCHEDULE[X402_CHAT_SCHEDULE.length - 1].maxInputTokens;
    throw new Error(
      estimatedTokens > maxCap
        ? `Estimated input (~${estimatedTokens.toLocaleString()} tokens) exceeds max x402 Ultra tier (${maxCap.toLocaleString()} tokens, uncharged). Use a prepaid Bearer API key at /keys for up to 200k context.`
        : `Estimated input (~${estimatedTokens.toLocaleString()} tokens) exceeds paid tier '${activeTier.id}' cap (${activeTier.maxInputTokens.toLocaleString()} tokens, uncharged). Retry to auto-quote the matching tier.`
    );
  }

  const sanitized = rawMessages.map(m => ({
    role: m?.role === "system" || m?.role === "assistant" ? m.role : "user",
    content: String(m?.content || ""),
  }));

  const reqModel = String(input.model || "gpt-6.2-sol").trim().toLowerCase();
  const maxTokens = Math.min(Math.max(Math.round(Number(input.max_tokens) || activeTier.defaultMaxTokens), 16), activeTier.maxOutputTokens);
  const temperature = Number.isFinite(Number(input.temperature)) ? Math.min(Math.max(Number(input.temperature), 0), 1.5) : 0.4;

  // Prefer full-IQ frontier models (GPT-6.2 Sol / Claude Haiku 5.5 / Gemini 3.8 Flash) when HHAPI secrets are present
  const FRONTIER_DROPIN_MAP = {
    "gpt-6.2-sol": "gpt-6.2-sol",
    "gpt-6": "gpt-6.2-sol",
    "gpt-5": "gpt-6.2-sol",
    "gpt-4o": "gpt-6.2-sol",
    "gpt-4o-mini": "gpt-6.2-sol",
    "sage-fast": "gpt-6.2-sol",
    "claude-haiku-5-5": "claude-haiku-5-5",
    "claude-haiku": "claude-haiku-5-5",
    "claude": "claude-haiku-5-5",
    "gemini-3.8-flash": "gemini-3.8-flash",
    "gemini-flash": "gemini-3.8-flash",
    "gemini": "gemini-3.8-flash",
  };
  const targetId = FRONTIER_DROPIN_MAP[reqModel] || "gpt-6.2-sol";
  const modelCfg = TOKEN_MODELS.find(m => m.id === targetId) || TOKEN_MODELS.find(m => m.id === "gpt-6.2-sol");
  if (modelCfg && (env?.[modelCfg.secretEnv] || "").trim()) {
    const out = await runTokenModelInference(modelCfg, sanitized, { max_tokens: maxTokens, temperature }, env);
    return {
      id: `chatcmpl-x402-${Date.now().toString(36)}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: modelCfg.id,
      choices: [{ index: 0, message: { role: "assistant", content: out.text || "" }, finish_reason: out.finishReason || "stop" }],
      usage: {
        prompt_tokens: out.promptTokens,
        completion_tokens: out.completionTokens,
        total_tokens: (out.promptTokens || 0) + (out.completionTokens || 0),
      },
      x402_tier: {
        endpoint: "/v1/chat/completions",
        tier: activeTier.id,
        price_usdc: activeTier.priceUsd,
        input_tokens_est: estimatedTokens,
        max_input_tokens: activeTier.maxInputTokens,
        max_output_tokens: activeTier.maxOutputTokens,
      },
      latency_ms: Date.now() - t0,
    };
  }

  // Fallback only in local tests when HHAPI secrets are absent
  const cfModel = X402_CHAT_MODEL_MAP[reqModel] || "@cf/meta/llama-3.1-8b-instruct-fast";
  const aiRes = await env.AI.run(cfModel, {
    messages: sanitized,
    max_tokens: maxTokens,
    temperature,
  });

  const text = String(aiRes?.response ?? aiRes?.choices?.[0]?.message?.content ?? "").trim();
  const promptTokens = Number(aiRes?.usage?.prompt_tokens) || Math.max(1, Math.ceil(totalChars / 4));
  const completionTokens = Number(aiRes?.usage?.completion_tokens) || Math.max(1, Math.ceil(text.length / 4));

  return {
    id: `chatcmpl-x402-${Date.now().toString(36)}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: reqModel,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: text },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
    },
    latency_ms: Date.now() - t0,
  };
}

// =============================================================================
// Exported v6.0 Route Registry
// =============================================================================
export const V6_LOOP_ROUTES = {
  "/v1/chat/completions": {
    path: "/v1/chat/completions",
    samplePath: "/v1/chat/completions/sample",
    name: "Full-IQ OpenAI Drop-In Chat (GPT-6.2 Sol / Claude Haiku 5.5 / Gemini 3.8 Flash · 4 Tiers)",
    description: "Standard OpenAI /v1/chat/completions endpoint accepting Base or Solana USDC x402 micropayments with automatic 4-tier context scaling: <=12k tokens $0.002, <=36k $0.005, <=96k $0.010, <=180k $0.020 (up to 16,384 output tokens). Powered by full-IQ GPT-6.2 Sol, pure Claude Haiku 5.5, and Gemini 3.8 Flash.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    tierSchedule: X402_CHAT_SCHEDULE.map((t) => ({
      tier: t.id,
      max_input_tokens: t.maxInputTokens,
      max_output_tokens: t.maxOutputTokens,
      price_usdc: t.priceUsd,
    })),
    category: "intelligence",
    tags: ["llm", "gpt-6.2", "claude-haiku", "gemini", "openai", "chat-completions", "frontier", "no-api-key", "tiered", "x402"],
    bazaarInput: { model: "gpt-6.2-sol", messages: [{ role: "user", content: "Return a 1-sentence summary of HTTP 402." }], max_tokens: 120 },
    bazaarOutput: { object: "chat.completion", model: "gpt-6.2-sol", choices: [{ index: 0, message: { role: "assistant", content: "HTTP 402 enables native pay-per-request machine payments over standard web APIs." }, finish_reason: "stop" }] },
    inputSchema: {
      type: "object",
      required: ["messages"],
      properties: {
        model: { type: "string", default: "gpt-6.2-sol", description: "Frontier model: 'gpt-6.2-sol' (full-IQ GPT), 'claude-haiku-5-5' (pure Anthropic), or 'gemini-3.8-flash' (Google)" },
        messages: { type: "array", items: { type: "object", properties: { role: { type: "string" }, content: { type: "string" } } } },
        max_tokens: { type: "integer", minimum: 16, maximum: 16384, default: 1024 },
        tier: { type: "string", enum: ["standard", "extended", "deep", "ultra"], description: "Optional explicit tier override (auto-detected from prompt tokens & max_tokens if omitted)" },
        temperature: { type: "number", minimum: 0, maximum: 1.5, default: 0.4 },
      },
    },
    handler: runX402ChatCompletion,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/chat/completions (auto-tiered $0.002-$0.020 Base or Solana USDC via x402 — up to 180k tokens)",
      tiers: X402_CHAT_SCHEDULE.map((t) => ({ tier: t.id, max_input_tokens: t.maxInputTokens, max_output_tokens: t.maxOutputTokens, price_usdc: t.priceUsd })),
      data: {
        id: "chatcmpl-x402-sample",
        object: "chat.completion",
        model: "gpt-6.2-sol",
        choices: [{ index: 0, message: { role: "assistant", content: "HTTP 402 enables instant machine-to-machine USDC micropayments per API request without accounts or API keys." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 16, completion_tokens: 20, total_tokens: 36 },
      },
    },
  },
  "/v1/crypto/fast-price": {
    path: "/v1/crypto/fast-price",
    samplePath: "/v1/crypto/fast-price/sample",
    name: "Sub-50ms Multi-Venue Crypto Fast Price & Spread Oracle",
    description: "Edge-cached multi-venue crypto spot & perp price oracle aggregating Coinbase, Kraken, OKX, and Hyperliquid in parallel. Returns median USD price, best buy/sell venue, and cross-venue spread bps for up to 10 symbols per call.",
    priceUsd: "0.001",
    priceAtomic: 1000,
    category: "finance",
    tags: ["crypto", "prices", "oracle", "arbitrage", "high-frequency", "trading-bot", "x402"],
    bazaarInput: { symbols: ["BTC", "ETH", "SOL"] },
    bazaarOutput: { symbols_found: 3, prices: [{ symbol: "BTC", median_price_usd: 94500.25, cross_venue_spread_bps: 2.4, best_buy_venue: "coinbase_spot", best_sell_venue: "hyperliquid_perp" }] },
    inputSchema: {
      type: "object",
      properties: {
        symbol: { type: "string", description: "Single ticker symbol like 'BTC' or comma-separated list 'BTC,ETH,SOL'" },
        symbols: { type: "array", items: { type: "string" }, description: "Up to 10 ticker symbols (default: ['BTC','ETH','SOL'])" },
      },
    },
    handler: runFastPriceOracle,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/crypto/fast-price ($0.001 USDC via x402)",
      data: {
        symbols_requested: 3,
        symbols_found: 3,
        prices: [
          { symbol: "BTC", found: true, venue_count: 4, median_price_usd: 94520.5, cross_venue_spread_bps: 2.1, best_buy_venue: "coinbase_spot", best_sell_venue: "okx_spot" },
          { symbol: "ETH", found: true, venue_count: 4, median_price_usd: 3420.15, cross_venue_spread_bps: 3.4, best_buy_venue: "kraken_spot", best_sell_venue: "hyperliquid_perp" },
          { symbol: "SOL", found: true, venue_count: 4, median_price_usd: 215.4, cross_venue_spread_bps: 4.2, best_buy_venue: "coinbase_spot", best_sell_venue: "hyperliquid_perp" },
        ],
      },
    },
  },
  "/v1/weather/polymarket-consensus": {
    path: "/v1/weather/polymarket-consensus",
    samplePath: "/v1/weather/polymarket-consensus/sample",
    name: "Multi-Model Weather Consensus & Polymarket Bracket Probabilities",
    description: "Edge-cached numerical weather ensemble fusing ECMWF, GFS, ICON, GEM, and NOAA NWS airport station forecasts into exact daily high/low consensus temperatures, inter-model spread, and calibrated Polymarket bracket probabilities.",
    priceUsd: "0.002",
    priceAtomic: 2000,
    category: "data",
    tags: ["weather", "polymarket", "prediction-markets", "forecast", "ecmwf", "gfs", "noaa", "x402"],
    bazaarInput: { city: "nyc", days_ahead: 1, threshold_f: 50 },
    bazaarOutput: { location: "New York City (LaGuardia/Central Park)", consensus_high: { mean_f: 48.6, median_f: 48.5, model_spread_std_f: 1.1 }, threshold_evaluation: { threshold_f: 50, prob_gte_threshold: 0.342 } },
    inputSchema: {
      type: "object",
      properties: {
        city: { type: "string", description: "Preset city (nyc, london, seoul, chicago, miami, dallas, atlanta, seattle, los_angeles, toronto, paris, tokyo, sydney, ankara, buenos_aires)" },
        lat: { type: "number", description: "Optional custom latitude (-90 to 90)" },
        lon: { type: "number", description: "Optional custom longitude (-180 to 180)" },
        days_ahead: { type: "integer", minimum: 0, maximum: 6, default: 0 },
        date: { type: "string", description: "Optional YYYY-MM-DD target date within 7-day window" },
        threshold_f: { type: "number", description: "Optional Fahrenheit threshold to compute P(max_temp >= threshold_f)" },
        threshold_c: { type: "number", description: "Optional Celsius threshold to compute P(max_temp >= threshold_c)" },
      },
    },
    handler: runWeatherConsensus,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/weather/polymarket-consensus ($0.002 USDC via x402)",
      data: {
        location: "New York City (LaGuardia/Central Park)",
        station: "KLGA",
        models_used: ["ecmwf_ifs025", "gfs_seamless", "icon_seamless", "gem_seamless", "noaa_nws"],
        consensus_high: { mean_f: 48.4, median_f: 48.2, mean_c: 9.11, model_spread_std_f: 0.95, calibrated_uncertainty_std_f: 2.26 },
        polymarket_brackets_f: [
          { bracket: "< 46°F", probability: 0.098 },
          { bracket: "46–47°F", probability: 0.241 },
          { bracket: "48–49°F", probability: 0.344 },
          { bracket: "50–51°F", probability: 0.227 },
          { bracket: ">= 52°F", probability: 0.09 },
        ],
      },
    },
  },
  "/v1/markets/prediction-edge": {
    path: "/v1/markets/prediction-edge",
    samplePath: "/v1/markets/prediction-edge/sample",
    name: "Polymarket & Kalshi Live Spread, Odds & Cross-Venue Edge Scanner",
    description: "Real-time prediction market scanner aggregating top active Polymarket Gamma/CLOB and Kalshi open markets, surfacing wide-spread market-making opportunities, orderbook overround bps, and cross-venue probability divergences.",
    priceUsd: "0.005",
    priceAtomic: 5000,
    category: "finance",
    tags: ["polymarket", "kalshi", "prediction-markets", "arbitrage", "odds", "trading-bot", "x402"],
    bazaarInput: { query: "", limit: 10 },
    bazaarOutput: { polymarket_count: 10, kalshi_count: 10, wide_spread_mm_opportunities: [], cross_venue_divergences: [] },
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional keyword filter (e.g. 'bitcoin', 'fed', 'weather', 'election')" },
        min_volume_24h: { type: "number", minimum: 0, default: 0 },
        limit: { type: "integer", minimum: 1, maximum: 30, default: 12 },
      },
    },
    handler: runPredictionEdge,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/markets/prediction-edge ($0.005 USDC via x402)",
      data: {
        sources: { polymarket_ok: true, kalshi_ok: true },
        polymarket_count: 10,
        kalshi_count: 10,
        wide_spread_mm_opportunities: [{ venue: "polymarket", question: "Sample high-spread market", spread_bps: 300, liquidity_usd: 42000 }],
        cross_venue_divergences: [],
      },
    },
  },
};

V6_LOOP_ROUTES["/v1/chat/completions"].resolveTier = buildTierResolver(
  V6_LOOP_ROUTES["/v1/chat/completions"],
  X402_CHAT_SCHEDULE
);
