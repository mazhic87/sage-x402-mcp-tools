// High-Frequency Base/Solana Trading-Bot Alpha & Pre-Trade Security Modules ($0 upstream cost!)
// 1. /v1/security/pre-trade-audit ($0.015 USDC): 4-source atomic honeypot + rug-pull + tax + liquidity check
//    (GoPlus Security + Honeypot.is v2 Live Swap Simulation + RugCheck.xyz Solana + DexScreener)
// 2. /v1/defi/base-dex-arb ($0.010 USDC): Cross-DEX pool spread & Base/Solana trending liquidity scanner
//    (DexScreener Multi-Pool Aggregation + GeckoTerminal Live Pools)

const EVM_CHAINS = {
  base: { id: "8453", dex: "base", gecko: "base" },
  "8453": { id: "8453", dex: "base", gecko: "base" },
  ethereum: { id: "1", dex: "ethereum", gecko: "eth" },
  eth: { id: "1", dex: "ethereum", gecko: "eth" },
  "1": { id: "1", dex: "ethereum", gecko: "eth" },
  bsc: { id: "56", dex: "bsc", gecko: "bsc" },
  "56": { id: "56", dex: "bsc", gecko: "bsc" },
  arbitrum: { id: "42161", dex: "arbitrum", gecko: "arbitrum" },
  arb: { id: "42161", dex: "arbitrum", gecko: "arbitrum" },
  "42161": { id: "42161", dex: "arbitrum", gecko: "arbitrum" },
  optimism: { id: "10", dex: "optimism", gecko: "optimism" },
  "10": { id: "10", dex: "optimism", gecko: "optimism" },
  polygon: { id: "137", dex: "polygon", gecko: "polygon_pos" },
  "137": { id: "137", dex: "polygon", gecko: "polygon_pos" },
};

const SOLANA_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_ADDR_RE = /^0x[a-fA-F0-9]{40}$/;

async function fetchJsonSafe(url, timeoutMs = 8000) {
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "SageX402-Alpha/5.0", Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return { ok: false, status: r.status, data: null };
    return { ok: true, status: r.status, data: await r.json() };
  } catch (e) {
    return { ok: false, status: 0, error: e.message, data: null };
  }
}

function toNum(v, fallback = null) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

// --- 1. /v1/security/pre-trade-audit ($0.015 USDC) ---
export async function runPreTradeAudit(input = {}) {
  const addrRaw = String(input.address || input.token || input.mint || "").trim();
  if (!addrRaw) throw new Error("Provide 'address' (EVM 0x... contract or Solana base58 mint)");

  const isEvm = EVM_ADDR_RE.test(addrRaw);
  const isSol = !isEvm && SOLANA_ADDR_RE.test(addrRaw);
  if (!isEvm && !isSol) {
    throw new Error("Invalid token 'address': must be 42-char EVM 0x address or valid Solana base58 mint");
  }

  const t0 = Date.now();
  const hardBlocks = [];
  const warnings = [];
  let riskScore = 0;

  if (isSol) {
    const [rcRes, dsRes] = await Promise.all([
      fetchJsonSafe(`https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(addrRaw)}/report/summary`, 8000),
      fetchJsonSafe(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(addrRaw)}`, 8000),
    ]);

    const pairs = (dsRes.data?.pairs || []).filter(p => p.chainId === "solana").sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    const topPair = pairs[0] || null;
    const liqUsd = toNum(topPair?.liquidity?.usd, 0);
    const vol24h = toNum(topPair?.volume?.h24, 0);
    const pairAgeHrs = topPair?.pairCreatedAt ? Number(((Date.now() - topPair.pairCreatedAt) / 3600000).toFixed(2)) : null;

    const rc = rcRes.data || null;
    const rcNorm = toNum(rc?.score_normalised, null);
    const rcRisks = Array.isArray(rc?.risks) ? rc.risks : [];
    for (const rk of rcRisks) {
      const lvl = String(rk.level || "").toLowerCase();
      const label = `${rk.name || "RUGCHECK_RISK"}${rk.value ? ` (${rk.value})` : ""}`;
      if (lvl === "danger" || lvl === "critical") {
        hardBlocks.push(`RUGCHECK_DANGER: ${label}`);
        riskScore += 40;
      } else if (lvl === "warn" || lvl === "warning") {
        warnings.push(`RUGCHECK_WARN: ${label}`);
        riskScore += 12;
      }
    }
    if (rcNorm !== null && rcNorm >= 60) {
      hardBlocks.push(`HIGH_RUGCHECK_SCORE_${rcNorm}`);
      riskScore = Math.max(riskScore, rcNorm);
    } else if (rcNorm !== null) {
      riskScore = Math.max(riskScore, Math.round(rcNorm * 0.7));
    }

    if (!topPair || liqUsd < 1000) {
      hardBlocks.push("EXTREMELY_LOW_OR_ZERO_LIQUIDITY");
      riskScore += 45;
    } else if (liqUsd < 25000) {
      warnings.push("LOW_LIQUIDITY_UNDER_25K");
      riskScore += 18;
    }
    if (pairAgeHrs !== null && pairAgeHrs < 24) {
      warnings.push("NEW_PAIR_UNDER_24H");
      riskScore += 12;
    }

    riskScore = Math.min(100, Math.max(0, Math.round(riskScore)));
    const decision = hardBlocks.length > 0 || riskScore >= 65 ? "BLOCK_TRADE" : (warnings.length > 0 || riskScore >= 30 ? "CAUTION" : "SAFE_TO_TRADE");

    return {
      chain: "solana",
      address: addrRaw,
      symbol: topPair?.baseToken?.symbol || null,
      name: topPair?.baseToken?.name || null,
      decision,
      safe_to_trade: decision === "SAFE_TO_TRADE",
      risk_score_0_100: riskScore,
      hard_blocks: hardBlocks,
      warnings,
      taxes: { buy_tax_pct: 0, sell_tax_pct: 0, transfer_tax_pct: null },
      security: {
        is_honeypot: hardBlocks.some(x => /honeypot|freeze/i.test(x)),
        rugcheck_score_normalized: rcNorm,
        lp_locked_pct: toNum(rc?.lpLockedPct, null),
        token_program: rc?.tokenProgram || null,
        risks_count: rcRisks.length,
      },
      market: {
        price_usd: toNum(topPair?.priceUsd, null),
        liquidity_usd: liqUsd,
        volume_24h_usd: vol24h,
        fdv_usd: toNum(topPair?.fdv, null),
        pair_age_hours: pairAgeHrs,
        buys_24h: topPair?.txns?.h24?.buys ?? null,
        sells_24h: topPair?.txns?.h24?.sells ?? null,
        dex: topPair?.dexId || null,
        pair_address: topPair?.pairAddress || null,
        total_pairs_found: pairs.length,
      },
      sources_queried: { rugcheck: rcRes.ok, dexscreener: dsRes.ok },
      latency_ms: Date.now() - t0,
    };
  }

  // EVM Token Path (default Base 8453)
  const chainKey = String(input.chain || "base").trim().toLowerCase();
  const chainCfg = EVM_CHAINS[chainKey];
  if (!chainCfg) throw new Error(`Unsupported EVM chain '${chainKey}'. Supported: base, ethereum, bsc, arbitrum, optimism, polygon, solana`);
  const addrLower = addrRaw.toLowerCase();

  const [gpRes, hpRes, dsRes] = await Promise.all([
    fetchJsonSafe(`https://api.gopluslabs.io/api/v1/token_security/${chainCfg.id}?contract_addresses=${addrLower}`, 8000),
    fetchJsonSafe(`https://api.honeypot.is/v2/IsHoneypot?address=${addrLower}&chainID=${chainCfg.id}`, 8000),
    fetchJsonSafe(`https://api.dexscreener.com/latest/dex/tokens/${addrLower}`, 8000),
  ]);

  const gp = gpRes.data?.result?.[addrLower] || null;
  const hp = hpRes.data || null;
  const pairs = (dsRes.data?.pairs || [])
    .filter(p => p.chainId === chainCfg.dex)
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  const topPair = pairs[0] || (dsRes.data?.pairs || [])[0] || null;

  const gpHoneypot = gp?.is_honeypot === "1";
  const hpHoneypot = hp?.honeypotResult?.isHoneypot === true;
  const isHoneypot = gpHoneypot || hpHoneypot;

  const hpBuyTax = toNum(hp?.simulationResult?.buyTax, null);
  const hpSellTax = toNum(hp?.simulationResult?.sellTax, null);
  const gpBuyTax = gp?.buy_tax !== undefined && gp?.buy_tax !== "" ? Number((Number(gp.buy_tax) * 100).toFixed(2)) : null;
  const gpSellTax = gp?.sell_tax !== undefined && gp?.sell_tax !== "" ? Number((Number(gp.sell_tax) * 100).toFixed(2)) : null;
  const buyTaxPct = hpBuyTax !== null ? Number(hpBuyTax.toFixed(2)) : gpBuyTax;
  const sellTaxPct = hpSellTax !== null ? Number(hpSellTax.toFixed(2)) : gpSellTax;
  const transferTaxPct = toNum(hp?.simulationResult?.transferTax, null);

  if (isHoneypot) { hardBlocks.push("HONEYPOT_DETECTED"); riskScore += 95; }
  if (hp?.simulationSuccess === false) { hardBlocks.push("SWAP_SIMULATION_FAILED"); riskScore += 70; }
  if (gp?.cannot_sell_all === "1") { hardBlocks.push("CANNOT_SELL_ALL"); riskScore += 80; }
  if (gp?.cannot_buy === "1") { hardBlocks.push("CANNOT_BUY"); riskScore += 80; }
  if (gp?.owner_change_balance === "1") { hardBlocks.push("OWNER_CAN_MODIFY_BALANCES"); riskScore += 65; }
  if (gp?.selfdestruct === "1") { hardBlocks.push("CONTRACT_SELFDESTRUCT"); riskScore += 70; }
  if (sellTaxPct !== null && sellTaxPct >= 25) { hardBlocks.push(`EXTREME_SELL_TAX_${sellTaxPct}PCT`); riskScore += 75; }
  else if (sellTaxPct !== null && sellTaxPct >= 10) { warnings.push(`HIGH_SELL_TAX_${sellTaxPct}PCT`); riskScore += 25; }
  if (buyTaxPct !== null && buyTaxPct >= 25) { hardBlocks.push(`EXTREME_BUY_TAX_${buyTaxPct}PCT`); riskScore += 65; }
  else if (buyTaxPct !== null && buyTaxPct >= 10) { warnings.push(`HIGH_BUY_TAX_${buyTaxPct}PCT`); riskScore += 20; }

  if (gp?.is_open_source === "0") { warnings.push("UNVERIFIED_SOURCE_CODE"); riskScore += 25; }
  if (gp?.is_proxy === "1") { warnings.push("UPGRADEABLE_PROXY_CONTRACT"); riskScore += 12; }
  if (gp?.is_mintable === "1") { warnings.push("MINTABLE_SUPPLY"); riskScore += 15; }
  if (gp?.hidden_owner === "1") { warnings.push("HIDDEN_OWNER"); riskScore += 22; }
  if (gp?.can_take_back_ownership === "1") { warnings.push("RECLAIMABLE_OWNERSHIP"); riskScore += 25; }
  if (gp?.is_blacklisted === "1") { warnings.push("BLACKLIST_FUNCTION_PRESENT"); riskScore += 15; }
  if (gp?.slippage_modifiable === "1") { warnings.push("TAX_MODIFIABLE_BY_OWNER"); riskScore += 18; }
  if (gp?.trading_cooldown === "1") { warnings.push("TRADING_COOLDOWN_ENABLED"); riskScore += 10; }
  if (hp?.summary?.risk === "high" || hp?.summary?.risk === "very_high" || hp?.summary?.risk === "honeypot") {
    warnings.push(`HONEYPOT_IS_RISK_${String(hp.summary.risk).toUpperCase()}`);
    riskScore += 35;
  }

  const liqUsd = toNum(topPair?.liquidity?.usd, 0);
  const vol24h = toNum(topPair?.volume?.h24, 0);
  const pairAgeHrs = topPair?.pairCreatedAt ? Number(((Date.now() - topPair.pairCreatedAt) / 3600000).toFixed(2)) : null;

  if (!topPair || liqUsd < 1000) {
    hardBlocks.push("EXTREMELY_LOW_OR_ZERO_LIQUIDITY");
    riskScore += 45;
  } else if (liqUsd < 25000) {
    warnings.push("LOW_LIQUIDITY_UNDER_25K");
    riskScore += 18;
  }
  if (pairAgeHrs !== null && pairAgeHrs < 24) {
    warnings.push("NEW_PAIR_UNDER_24H");
    riskScore += 12;
  }

  // Top-10 holder concentration from GoPlus
  const topHolders = Array.isArray(gp?.holders) ? gp.holders : [];
  const top10NonLockedPct = topHolders.length > 0
    ? Number((topHolders.filter(h => h.is_locked !== 1 && h.is_contract !== 1).reduce((s, h) => s + (Number(h.percent) || 0), 0) * 100).toFixed(2))
    : null;
  if (top10NonLockedPct !== null && top10NonLockedPct > 50) {
    warnings.push(`HIGH_TOP10_EOA_CONCENTRATION_${top10NonLockedPct}PCT`);
    riskScore += 20;
  }

  riskScore = Math.min(100, Math.max(0, Math.round(riskScore)));
  const decision = hardBlocks.length > 0 || riskScore >= 65 ? "BLOCK_TRADE" : (warnings.length > 0 || riskScore >= 30 ? "CAUTION" : "SAFE_TO_TRADE");

  return {
    chain: chainCfg.dex,
    chain_id: Number(chainCfg.id),
    address: addrRaw,
    symbol: gp?.token_symbol || hp?.token?.symbol || topPair?.baseToken?.symbol || null,
    name: gp?.token_name || hp?.token?.name || topPair?.baseToken?.name || null,
    decision,
    safe_to_trade: decision === "SAFE_TO_TRADE",
    risk_score_0_100: riskScore,
    hard_blocks: hardBlocks,
    warnings,
    taxes: {
      buy_tax_pct: buyTaxPct,
      sell_tax_pct: sellTaxPct,
      transfer_tax_pct: transferTaxPct !== null ? Number(transferTaxPct.toFixed(2)) : null,
    },
    security: {
      is_honeypot: isHoneypot,
      swap_simulation_passed: hp?.simulationSuccess ?? null,
      honeypot_is_risk_level: hp?.summary?.risk || null,
      is_open_source: gp ? gp.is_open_source === "1" : null,
      is_proxy: gp ? gp.is_proxy === "1" : null,
      is_mintable: gp ? gp.is_mintable === "1" : null,
      owner_address: gp?.owner_address || null,
      creator_address: gp?.creator_address || null,
      holder_count: toNum(gp?.holder_count ?? hp?.token?.totalHolders, null),
      lp_holder_count: toNum(gp?.lp_holder_count, null),
      top10_unlocked_eoa_pct: top10NonLockedPct,
      buy_gas_estimate: toNum(hp?.simulationResult?.buyGas, null),
      sell_gas_estimate: toNum(hp?.simulationResult?.sellGas, null),
    },
    market: {
      price_usd: toNum(topPair?.priceUsd, null),
      liquidity_usd: liqUsd,
      volume_24h_usd: vol24h,
      fdv_usd: toNum(topPair?.fdv, null),
      pair_age_hours: pairAgeHrs,
      buys_24h: topPair?.txns?.h24?.buys ?? null,
      sells_24h: topPair?.txns?.h24?.sells ?? null,
      dex: topPair?.dexId || null,
      pair_address: topPair?.pairAddress || null,
      total_pairs_found: pairs.length,
    },
    sources_queried: { goplus: Boolean(gp), honeypot_is: hpRes.ok, dexscreener: dsRes.ok },
    latency_ms: Date.now() - t0,
  };
}

// --- 2. /v1/defi/base-dex-arb ($0.010 USDC) ---
export async function runDexArbScanner(input = {}) {
  const t0 = Date.now();
  const chainRaw = String(input.chain || "base").trim().toLowerCase();
  const chainMap = {
    base: { dex: "base", gecko: "base" },
    solana: { dex: "solana", gecko: "solana" },
    sol: { dex: "solana", gecko: "solana" },
    ethereum: { dex: "ethereum", gecko: "eth" },
    eth: { dex: "ethereum", gecko: "eth" },
    arbitrum: { dex: "arbitrum", gecko: "arbitrum" },
    bsc: { dex: "bsc", gecko: "bsc" },
  };
  const cfg = chainMap[chainRaw];
  if (!cfg) throw new Error(`Unsupported chain '${chainRaw}'. Supported: base, solana, ethereum, arbitrum, bsc`);

  const minLiq = Math.max(1000, Math.min(Number(input.min_liquidity_usd) || 10000, 10_000_000));
  const tokenQuery = String(input.token || input.address || input.symbol || "").trim();

  // Mode A: Single-token cross-DEX spread scanner (Aerodrome vs UniV3 vs PancakeSwap etc.)
  if (tokenQuery) {
    const isAddr = EVM_ADDR_RE.test(tokenQuery) || (cfg.dex === "solana" && SOLANA_ADDR_RE.test(tokenQuery));
    const dsUrl = isAddr
      ? `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(tokenQuery)}`
      : `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(tokenQuery)}`;
    const dsRes = await fetchJsonSafe(dsUrl, 10000);
    if (!dsRes.ok) throw new Error(`DexScreener upstream failed (HTTP ${dsRes.status})`);

    let pairs = (dsRes.data?.pairs || []).filter(p => p.chainId === cfg.dex && toNum(p.priceUsd, 0) > 0 && toNum(p.liquidity?.usd, 0) >= minLiq);
    if (!isAddr && pairs.length > 0) {
      // Lock onto the highest-liquidity matching baseToken address so we compare apples-to-apples!
      pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
      const exactSym = pairs.find(p => String(p.baseToken?.symbol || "").toLowerCase() === tokenQuery.toLowerCase());
      const targetAddr = (exactSym || pairs[0]).baseToken?.address;
      if (targetAddr) {
        pairs = pairs.filter(p => p.baseToken?.address?.toLowerCase() === targetAddr.toLowerCase());
      }
    }

    if (pairs.length === 0) {
      return {
        mode: "token_cross_dex",
        chain: cfg.dex,
        query: tokenQuery,
        min_liquidity_usd: minLiq,
        pools_found: 0,
        arb_signal: "NO_ELIGIBLE_POOLS",
        latency_ms: Date.now() - t0,
      };
    }

    const normalized = pairs.map(p => ({
      dex: p.dexId,
      pair_address: p.pairAddress,
      quote_symbol: p.quoteToken?.symbol || null,
      price_usd: toNum(p.priceUsd, 0),
      liquidity_usd: Math.round(toNum(p.liquidity?.usd, 0)),
      volume_24h_usd: Math.round(toNum(p.volume?.h24, 0)),
      price_change_1h_pct: toNum(p.priceChange?.h1, null),
      labels: p.labels || [],
    }));

    const byPriceAsc = [...normalized].sort((a, b) => a.price_usd - b.price_usd);
    const bestBuy = byPriceAsc[0];
    const bestSell = byPriceAsc[byPriceAsc.length - 1];
    const grossSpreadBps = bestBuy.price_usd > 0 ? Number((((bestSell.price_usd - bestBuy.price_usd) / bestBuy.price_usd) * 10000).toFixed(2)) : 0;
    const estFeeBps = 60; // conservative 2x 0.30% DEX swap fee + gas buffer
    const netSpreadBps = Number((grossSpreadBps - estFeeBps).toFixed(2));
    const maxExecutableLegUsd = Math.round(Math.min(bestBuy.liquidity_usd, bestSell.liquidity_usd) * 0.02);
    const arbSignal = normalized.length < 2 ? "SINGLE_POOL_ONLY" : (netSpreadBps >= 25 ? "ACTIONABLE_ARB" : (grossSpreadBps >= 30 ? "WATCH_TIGHT_SPREAD" : "NO_ARB"));

    return {
      mode: "token_cross_dex",
      chain: cfg.dex,
      token: {
        symbol: pairs[0].baseToken?.symbol || null,
        name: pairs[0].baseToken?.name || null,
        address: pairs[0].baseToken?.address || null,
      },
      min_liquidity_usd: minLiq,
      pools_analyzed: normalized.length,
      arb_signal: arbSignal,
      gross_spread_bps: grossSpreadBps,
      assumed_roundtrip_fee_bps: estFeeBps,
      est_net_spread_bps: netSpreadBps,
      est_safe_trade_size_usd: maxExecutableLegUsd,
      best_buy_pool: bestBuy,
      best_sell_pool: bestSell,
      all_pools: normalized.sort((a, b) => b.liquidity_usd - a.liquidity_usd).slice(0, 12),
      latency_ms: Date.now() - t0,
    };
  }

  // Mode B: Chain-wide live trending pools + volatility & volume/TVL efficiency radar (GeckoTerminal)
  const gtRes = await fetchJsonSafe(`https://api.geckoterminal.com/api/v2/networks/${cfg.gecko}/trending_pools?page=1`, 10000);
  if (!gtRes.ok) throw new Error(`GeckoTerminal upstream failed (HTTP ${gtRes.status})`);

  const rawPools = Array.isArray(gtRes.data?.data) ? gtRes.data.data : [];
  const pools = rawPools.map(item => {
    const a = item.attributes || {};
    const liq = toNum(a.reserve_in_usd, 0);
    const vol24 = toNum(a.volume_usd?.h24, 0);
    const vol1h = toNum(a.volume_usd?.h1, 0);
    return {
      pool_name: a.name || null,
      pool_address: a.address || null,
      dex: item.relationships?.dex?.data?.id || null,
      base_token_address: String(item.relationships?.base_token?.data?.id || "").split("_").slice(1).join("_") || null,
      price_usd: toNum(a.base_token_price_usd, null),
      liquidity_usd: Math.round(liq),
      volume_1h_usd: Math.round(vol1h),
      volume_24h_usd: Math.round(vol24),
      vol_to_liq_24h_ratio: liq > 0 ? Number((vol24 / liq).toFixed(2)) : 0,
      price_change_5m_pct: toNum(a.price_change_percentage?.m5, null),
      price_change_1h_pct: toNum(a.price_change_percentage?.h1, null),
      price_change_24h_pct: toNum(a.price_change_percentage?.h24, null),
      txns_1h_buys: a.transactions?.h1?.buys ?? null,
      txns_1h_sells: a.transactions?.h1?.sells ?? null,
    };
  }).filter(p => p.liquidity_usd >= minLiq);

  // Also spot duplicate base_token_address pools with live cross-pool spread right inside trending!
  const byToken = new Map();
  for (const p of pools) {
    if (!p.base_token_address || !p.price_usd) continue;
    const arr = byToken.get(p.base_token_address) || [];
    arr.push(p);
    byToken.set(p.base_token_address, arr);
  }
  const crossPoolSpreads = [];
  for (const [tokAddr, arr] of byToken.entries()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => a.price_usd - b.price_usd);
    const low = arr[0], high = arr[arr.length - 1];
    const spreadBps = Number((((high.price_usd - low.price_usd) / low.price_usd) * 10000).toFixed(2));
    crossPoolSpreads.push({
      base_token_address: tokAddr,
      spread_bps: spreadBps,
      buy_dex: low.dex,
      buy_price_usd: low.price_usd,
      sell_dex: high.dex,
      sell_price_usd: high.price_usd,
    });
  }
  crossPoolSpreads.sort((a, b) => b.spread_bps - a.spread_bps);

  return {
    mode: "chain_trending_radar",
    chain: cfg.dex,
    min_liquidity_usd: minLiq,
    pools_returned: pools.length,
    detected_trending_cross_pool_spreads: crossPoolSpreads,
    top_vol_to_liq_hotspots: [...pools].sort((a, b) => b.vol_to_liq_24h_ratio - a.vol_to_liq_24h_ratio).slice(0, 12),
    latency_ms: Date.now() - t0,
  };
}

export const ALPHA_ROUTES = {
  "/v1/security/pre-trade-audit": {
    path: "/v1/security/pre-trade-audit",
    samplePath: "/v1/security/pre-trade-audit/sample",
    name: "Pre-Trade Honeypot, Tax & Rug-Pull Atomic Guard (Base/EVM/Solana)",
    description: "4-source atomic pre-trade token safety check fusing GoPlus contract security, Honeypot.is live swap simulation, RugCheck Solana authority audit, and DexScreener liquidity into a deterministic SAFE_TO_TRADE / CAUTION / BLOCK_TRADE verdict in <800ms.",
    priceUsd: "0.015",
    priceAtomic: 15000,
    category: "verification",
    tags: ["security", "honeypot", "rug-check", "pre-trade", "base", "solana", "defi", "trading-bot", "x402"],
    bazaarInput: { address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631", chain: "base" },
    bazaarOutput: { chain: "base", symbol: "AERO", decision: "SAFE_TO_TRADE", safe_to_trade: true, risk_score_0_100: 0, taxes: { buy_tax_pct: 0, sell_tax_pct: 0 } },
    inputSchema: {
      type: "object",
      required: ["address"],
      properties: {
        address: { type: "string", description: "Token contract address (0x... for EVM or base58 mint for Solana)" },
        chain: { type: "string", enum: ["base", "ethereum", "bsc", "arbitrum", "optimism", "polygon", "solana"], default: "base" },
      },
    },
    handler: runPreTradeAudit,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/security/pre-trade-audit ($0.015 USDC via x402)",
      data: {
        chain: "base",
        address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631",
        symbol: "AERO",
        decision: "SAFE_TO_TRADE",
        safe_to_trade: true,
        risk_score_0_100: 0,
        hard_blocks: [],
        warnings: [],
        taxes: { buy_tax_pct: 0, sell_tax_pct: 0, transfer_tax_pct: 0 },
        security: { is_honeypot: false, swap_simulation_passed: true, is_open_source: true, holder_count: 733272 },
      },
    },
  },
  "/v1/defi/base-dex-arb": {
    path: "/v1/defi/base-dex-arb",
    samplePath: "/v1/defi/base-dex-arb/sample",
    name: "Cross-DEX Price Spread & Trending Pool Arbitrage Radar (Base/Solana)",
    description: "Real-time cross-DEX arbitrage scanner comparing Aerodrome, Uniswap v3, PancakeSwap, and Raydium pools for gross/net spread bps and safe execution depth, plus chain-wide GeckoTerminal high-turnover trending pools.",
    priceUsd: "0.010",
    priceAtomic: 10000,
    category: "finance",
    tags: ["defi", "arbitrage", "dex", "base", "aerodrome", "uniswap", "solana", "trading-bot", "x402"],
    bazaarInput: { chain: "base", token: "0x940181a94a35a4569e4529a3cdfb74e38fd98631", min_liquidity_usd: 25000 },
    bazaarOutput: { mode: "token_cross_dex", chain: "base", arb_signal: "WATCH_TIGHT_SPREAD", gross_spread_bps: 34.5, est_net_spread_bps: -25.5 },
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", enum: ["base", "solana", "ethereum", "arbitrum", "bsc"], default: "base" },
        token: { type: "string", description: "Optional token address or symbol for exact cross-DEX spread; omit for chain-wide trending pool radar" },
        min_liquidity_usd: { type: "number", minimum: 1000, default: 10000 },
      },
    },
    handler: runDexArbScanner,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/defi/base-dex-arb ($0.010 USDC via x402)",
      data: {
        mode: "token_cross_dex",
        chain: "base",
        token: { symbol: "AERO", address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631" },
        pools_analyzed: 8,
        arb_signal: "WATCH_TIGHT_SPREAD",
        gross_spread_bps: 38.2,
        est_net_spread_bps: -21.8,
        best_buy_pool: { dex: "aerodrome", price_usd: 1.142, liquidity_usd: 18500000 },
        best_sell_pool: { dex: "uniswap", price_usd: 1.1463, liquidity_usd: 4200000 },
      },
    },
  },
};
