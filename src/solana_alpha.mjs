// Sage x402 v6.1.0 — Solana High-Frequency Trading Bot Trio (zero-upstream-cost, edge-cached)
// 1) POST /v1/solana/jupiter-quote    ($0.001, 10s cache) — Jupiter v1 multi-hop quote, price impact & MEV slippage risk
// 2) POST /v1/solana/token-guard      ($0.003, 30s cache) — GoPlus Solana + RPC mint/freeze + Top-10 holder % + DexScreener
// 3) POST /v1/solana/wallet-portfolio ($0.003, 20s cache) — Solana RPC SPL + Token-2022 balances valued via Jupiter Price v3

const SOLANA_RPCS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
];

const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const SPL_TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export const SOLANA_MINT_ALIASES = {
  SOL: { mint: "So11111111111111111111111111111111111111112", decimals: 9 },
  WSOL: { mint: "So11111111111111111111111111111111111111112", decimals: 9 },
  USDC: { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 },
  USDT: { mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6 },
  JUP: { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", decimals: 6 },
  BONK: { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", decimals: 5 },
  WIF: { mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", decimals: 6 },
  RAY: { mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", decimals: 6 },
  JTO: { mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", decimals: 9 },
  PYTH: { mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", decimals: 6 },
  POPCAT: { mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", decimals: 9 },
  FARTCOIN: { mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", decimals: 6 },
  TRUMP: { mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", decimals: 6 },
  PENGU: { mint: "2zMMhcVQEXDtdECLnfKX7yY55V15xK6sY4u8N8v8pump", decimals: 6 },
  JITOSOL: { mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", decimals: 9 },
  MSOL: { mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", decimals: 9 },
};

const MINT_TO_SYMBOL = Object.fromEntries(
  Object.entries(SOLANA_MINT_ALIASES).map(([sym, v]) => [v.mint, sym])
);

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const edgeCache = new Map();

function getCached(key, ttlMs) {
  const hit = edgeCache.get(key);
  if (hit && Date.now() - hit.ts < ttlMs) return hit.val;
  return null;
}

function setCached(key, val) {
  edgeCache.set(key, { ts: Date.now(), val });
  if (edgeCache.size > 240) {
    const oldest = edgeCache.keys().next().value;
    if (oldest) edgeCache.delete(oldest);
  }
}

function resolveMint(raw, fieldName = "mint") {
  const s = String(raw || "").trim();
  if (!s) throw new Error(`${fieldName} is required (Solana Base58 mint or symbol like SOL, USDC, JUP, BONK)`);
  const upper = s.toUpperCase();
  if (SOLANA_MINT_ALIASES[upper]) return { ...SOLANA_MINT_ALIASES[upper], symbol: upper };
  if (BASE58_RE.test(s)) return { mint: s, decimals: null, symbol: MINT_TO_SYMBOL[s] || null };
  throw new Error(`Invalid Solana ${fieldName}: "${s}". Provide a valid Base58 address or known symbol (SOL, USDC, JUP, BONK, WIF, RAY).`);
}

async function fetchJson(url, opts = {}, timeoutMs = 4500) {
  const r = await fetch(url, {
    ...opts,
    headers: { Accept: "application/json", "User-Agent": "sage-x402-tools/6.1", ...(opts.headers || {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.json();
}

async function solanaRpc(method, params, timeoutMs = 4500) {
  let lastErr = null;
  for (const endpoint of SOLANA_RPCS) {
    try {
      const j = await fetchJson(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        },
        timeoutMs
      );
      if (j && !j.error && j.result !== undefined) return j.result;
      lastErr = new Error(j?.error?.message || "RPC error");
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error(`Solana RPC ${method} failed`);
}

async function fetchJupiterPrices(mints) {
  const uniq = [...new Set(mints.filter(Boolean))].slice(0, 50);
  if (uniq.length === 0) return {};
  try {
    return await fetchJson(`https://lite-api.jup.ag/price/v3?ids=${encodeURIComponent(uniq.join(","))}`, {}, 4000);
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// 1. POST /v1/solana/jupiter-quote ($0.001, 10s cache)
// ---------------------------------------------------------------------------
export async function runSolanaJupiterQuote(input = {}) {
  const inInfo = resolveMint(input.input_mint || input.from || input.inputMint || "SOL", "input_mint");
  const outInfo = resolveMint(input.output_mint || input.to || input.outputMint || "USDC", "output_mint");
  if (inInfo.mint === outInfo.mint) throw new Error("input_mint and output_mint must be different");

  const slippageBps = Math.max(1, Math.min(5000, Math.round(Number(input.slippage_bps ?? input.slippageBps ?? 50) || 50)));
  const rawUiAmount = input.ui_amount ?? input.amount_ui ?? null;
  const rawAtomic = input.amount ?? null;

  const cacheKey = `jupq:${inInfo.mint}:${outInfo.mint}:${rawAtomic ?? ""}:${rawUiAmount ?? ""}:${slippageBps}`;
  const cached = getCached(cacheKey, 10_000);
  if (cached) return { ...cached, cache_hit: true };

  // Fetch Jupiter prices in parallel if we need decimals or USD value
  const pricesPromise = fetchJupiterPrices([inInfo.mint, outInfo.mint]);

  let inDecimals = inInfo.decimals;
  let outDecimals = outInfo.decimals;
  const prices = await pricesPromise;
  if (inDecimals === null) inDecimals = prices?.[inInfo.mint]?.decimals ?? null;
  if (outDecimals === null) outDecimals = prices?.[outInfo.mint]?.decimals ?? null;

  // Fallback to Solana RPC if input decimals still unknown and ui_amount provided
  if (inDecimals === null && rawUiAmount !== null) {
    const info = await solanaRpc("getAccountInfo", [inInfo.mint, { encoding: "jsonParsed" }]).catch(() => null);
    inDecimals = info?.value?.data?.parsed?.info?.decimals ?? 6;
  }
  if (inDecimals === null) inDecimals = 9;
  if (outDecimals === null) outDecimals = 6;

  let atomicAmount;
  if (rawUiAmount !== null && Number(rawUiAmount) > 0) {
    atomicAmount = String(Math.max(1, Math.round(Number(rawUiAmount) * 10 ** inDecimals)));
  } else if (rawAtomic !== null && /^\d+$/.test(String(rawAtomic).trim())) {
    atomicAmount = String(rawAtomic).trim();
  } else {
    // Default: 1 unit of input token
    atomicAmount = String(10 ** inDecimals);
  }

  const qs = `inputMint=${encodeURIComponent(inInfo.mint)}&outputMint=${encodeURIComponent(outInfo.mint)}&amount=${encodeURIComponent(atomicAmount)}&slippageBps=${slippageBps}`;
  let quote = null;
  for (const host of ["https://lite-api.jup.ag", "https://api.jup.ag"]) {
    try {
      quote = await fetchJson(`${host}/swap/v1/quote?${qs}`, {}, 4500);
      if (quote && quote.outAmount) break;
    } catch {}
  }
  if (!quote || !quote.outAmount) {
    throw new Error("No Jupiter swap route available for this Solana token pair");
  }

  const inUi = Number(quote.inAmount) / 10 ** inDecimals;
  const outUi = Number(quote.outAmount) / 10 ** outDecimals;
  const minOutUi = Number(quote.otherAmountThreshold || quote.outAmount) / 10 ** outDecimals;
  const impactPct = Number(quote.priceImpactPct || 0) * 100;
  const hops = Array.isArray(quote.routePlan) ? quote.routePlan : [];
  const routeDexes = hops.map(h => h?.swapInfo?.label).filter(Boolean);

  const inUsdPrice = Number(prices?.[inInfo.mint]?.usdPrice || 0) || null;
  const outUsdPrice = Number(prices?.[outInfo.mint]?.usdPrice || 0) || null;
  const mevRisk = Math.abs(impactPct) >= 2.0 ? "HIGH" : Math.abs(impactPct) >= 0.4 ? "MEDIUM" : "LOW";

  const result = {
    source: "jupiter_v1_swap_quote",
    network: "solana-mainnet",
    input: {
      mint: inInfo.mint,
      symbol: inInfo.symbol,
      decimals: inDecimals,
      amount_atomic: String(quote.inAmount),
      amount_ui: Number(inUi.toFixed(6)),
      usd_estimate: inUsdPrice ? Number((inUi * inUsdPrice).toFixed(4)) : null,
    },
    output: {
      mint: outInfo.mint,
      symbol: outInfo.symbol,
      decimals: outDecimals,
      amount_atomic: String(quote.outAmount),
      amount_ui: Number(outUi.toFixed(6)),
      min_out_ui: Number(minOutUi.toFixed(6)),
      usd_estimate: outUsdPrice ? Number((outUi * outUsdPrice).toFixed(4)) : null,
    },
    effective_price: inUi > 0 ? Number((outUi / inUi).toFixed(8)) : null,
    slippage_bps: Number(quote.slippageBps ?? slippageBps),
    price_impact_pct: Number(impactPct.toFixed(4)),
    mev_slippage_risk: mevRisk,
    hop_count: hops.length,
    route_dexes: routeDexes,
    context_slot: quote.contextSlot ?? null,
    time_taken_ms: quote.timeTaken ? Math.round(Number(quote.timeTaken) * 1000) : null,
    cache_hit: false,
    fetched_at: new Date().toISOString(),
  };

  setCached(cacheKey, result);
  return result;
}



// ---------------------------------------------------------------------------
// 2. POST /v1/solana/token-guard ($0.003, 30s cache)
// ---------------------------------------------------------------------------
export async function runSolanaTokenGuard(input = {}) {
  const tok = resolveMint(input.mint || input.address || input.token, "mint");
  const mint = tok.mint;

  const cacheKey = `solguard:${mint}`;
  const cached = getCached(cacheKey, 30_000);
  if (cached) return { ...cached, cache_hit: true };

  const [gpRes, rpcRes, dsRes, jupPrices] = await Promise.all([
    fetchJson(`https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${encodeURIComponent(mint)}`, {}, 5000).catch(() => null),
    solanaRpc("getAccountInfo", [mint, { encoding: "jsonParsed" }], 4500).catch(() => null),
    fetchJson(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(mint)}`, {}, 4500).catch(() => null),
    fetchJupiterPrices([mint]),
  ]);

  const gp = gpRes?.result?.[mint] || gpRes?.result?.[mint.toLowerCase()] || null;
  const acct = rpcRes?.value || null;
  const parsedMint = acct?.data?.parsed?.info || null;
  const tokenProgram = acct?.owner || null;
  const isToken2022 = tokenProgram === SPL_TOKEN_2022_PROGRAM;

  if (!gp && !parsedMint && !(dsRes?.pairs?.length)) {
    throw new Error(`Solana mint not found on RPC, GoPlus, or DexScreener: ${mint}`);
  }

  // Authorities (prefer ground-truth RPC, fallback to GoPlus)
  const mintAuthority = parsedMint ? parsedMint.mintAuthority : (gp?.mintable?.status === "1" ? gp?.mintable?.authority?.[0] || "active" : null);
  const freezeAuthority = parsedMint ? parsedMint.freezeAuthority : (gp?.freezable?.status === "1" ? gp?.freezable?.authority?.[0] || "active" : null);
  const mintActive = Boolean(mintAuthority);
  const freezeActive = Boolean(freezeAuthority);
  const metadataMutable = gp?.metadata_mutable?.status === "1";
  const closable = gp?.closable?.status === "1";
  const nonTransferable = gp?.non_transferable?.status === "1";
  const balanceMutable = gp?.balance_mutable_authority?.status === "1";

  // Holder concentration from GoPlus
  const holders = Array.isArray(gp?.holders) ? gp.holders : [];
  const pcts = holders.map(h => Number(h.percent || 0) * 100).filter(n => Number.isFinite(n));
  const top1Pct = pcts.length ? Number(pcts[0].toFixed(2)) : null;
  const top5Pct = pcts.length ? Number(pcts.slice(0, 5).reduce((a, b) => a + b, 0).toFixed(2)) : null;
  const top10Pct = pcts.length ? Number(pcts.slice(0, 10).reduce((a, b) => a + b, 0).toFixed(2)) : null;

  const lpHolders = Array.isArray(gp?.lp_holders) ? gp.lp_holders : [];
  const lpLockedPct = lpHolders.length
    ? Number((lpHolders.filter(h => h.is_locked === 1 || h.tag?.toLowerCase?.().includes("burn")).reduce((a, h) => a + Number(h.percent || 0), 0) * 100).toFixed(2))
    : null;

  // Market liquidity & orderflow from DexScreener + Jupiter
  const solPairs = (Array.isArray(dsRes?.pairs) ? dsRes.pairs : [])
    .filter(p => p.chainId === "solana")
    .sort((a, b) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0));
  const topPair = solPairs[0] || null;
  const totalLiqUsd = solPairs.slice(0, 8).reduce((a, p) => a + Number(p.liquidity?.usd || 0), 0);
  const jupInfo = jupPrices?.[mint] || null;
  const effectiveLiqUsd = Math.max(totalLiqUsd, Number(jupInfo?.liquidity || 0));
  const pairAgeHours = topPair?.pairCreatedAt ? Number(((Date.now() - Number(topPair.pairCreatedAt)) / 3_600_000).toFixed(1)) : null;

  // Deterministic risk scoring
  const hardBlocks = [];
  const warnings = [];
  let score = 0;

  if (nonTransferable) { hardBlocks.push("NON_TRANSFERABLE_TOKEN"); score += 90; }
  if (balanceMutable) { hardBlocks.push("BALANCE_MUTABLE_AUTHORITY"); score += 80; }
  if (closable) { hardBlocks.push("CLOSABLE_MINT_AUTHORITY"); score += 55; }
  if (freezeActive) { hardBlocks.push("FREEZE_AUTHORITY_ACTIVE"); score += 45; }
  if (mintActive) { warnings.push("MINT_AUTHORITY_ACTIVE"); score += 25; }
  if (metadataMutable) { warnings.push("METADATA_MUTABLE"); score += 8; }
  if (top10Pct !== null && top10Pct >= 75) { hardBlocks.push(`EXTREME_TOP10_CONCENTRATION_${top10Pct}PCT`); score += 35; }
  else if (top10Pct !== null && top10Pct >= 45) { warnings.push(`HIGH_TOP10_CONCENTRATION_${top10Pct}PCT`); score += 18; }
  if (effectiveLiqUsd > 0 && effectiveLiqUsd < 10_000) { hardBlocks.push("LOW_LIQUIDITY_UNDER_10K"); score += 35; }
  else if (effectiveLiqUsd > 0 && effectiveLiqUsd < 50_000) { warnings.push("THIN_LIQUIDITY_UNDER_50K"); score += 12; }
  if (effectiveLiqUsd === 0) { warnings.push("NO_ACTIVE_DEX_LIQUIDITY"); score += 30; }

  score = Math.min(100, Math.round(score));
  const decision = hardBlocks.length > 0 || score >= 65 ? "BLOCK_RUG" : score >= 30 ? "CAUTION" : "SAFE_TO_SNIPE";

  const result = {
    mint,
    symbol: gp?.metadata?.symbol || topPair?.baseToken?.symbol || tok.symbol || null,
    name: gp?.metadata?.name || topPair?.baseToken?.name || null,
    decision,
    risk_score_0_100: score,
    hard_blocks: hardBlocks,
    warnings,
    sources_consulted: {
      goplus_solana: Boolean(gp),
      solana_rpc: Boolean(parsedMint),
      dexscreener: Boolean(topPair),
      jupiter_price_v3: Boolean(jupInfo),
    },
    authorities: {
      token_program: isToken2022 ? "token-2022" : "spl-token",
      mint_authority_active: mintActive,
      freeze_authority_active: freezeActive,
      metadata_mutable: metadataMutable,
      closable_mint: closable,
      balance_mutable: balanceMutable,
      non_transferable: nonTransferable,
      decimals: parsedMint?.decimals ?? jupInfo?.decimals ?? null,
    },
    holder_concentration: {
      holder_count: gp?.holder_count ? Number(gp.holder_count) : null,
      top1_pct: top1Pct,
      top5_pct: top5Pct,
      top10_pct: top10Pct,
      lp_locked_pct: lpLockedPct,
      top_holders_preview: holders.slice(0, 5).map(h => ({
        account: h.account,
        pct: Number((Number(h.percent || 0) * 100).toFixed(2)),
        locked: Boolean(h.is_locked),
        tag: h.tag || null,
      })),
    },
    market: {
      price_usd: jupInfo?.usdPrice ?? (topPair?.priceUsd ? Number(topPair.priceUsd) : null),
      liquidity_usd: Number(effectiveLiqUsd.toFixed(2)),
      volume_24h_usd: topPair?.volume?.h24 ? Number(topPair.volume.h24) : null,
      buys_24h: topPair?.txns?.h24?.buys ?? null,
      sells_24h: topPair?.txns?.h24?.sells ?? null,
      price_change_24h_pct: jupInfo?.priceChange24h ?? topPair?.priceChange?.h24 ?? null,
      top_dex: topPair?.dexId || null,
      pool_count: solPairs.length,
      pair_age_hours: pairAgeHours,
    },
    cache_hit: false,
    fetched_at: new Date().toISOString(),
  };

  setCached(cacheKey, result);
  return result;
}



// ---------------------------------------------------------------------------
// 3. POST /v1/solana/wallet-portfolio ($0.003, 20s cache)
// ---------------------------------------------------------------------------
export async function runSolanaWalletPortfolio(input = {}) {
  const address = String(input.address || input.wallet || "").trim();
  if (!BASE58_RE.test(address)) {
    throw new Error("address must be a valid Solana Base58 wallet address");
  }
  const limit = Math.max(1, Math.min(50, Math.round(Number(input.limit || 25) || 25)));

  const cacheKey = `solport:${address}:${limit}`;
  const cached = getCached(cacheKey, 20_000);
  if (cached) return { ...cached, cache_hit: true };

  const [balRes, splRes, t22Res] = await Promise.all([
    solanaRpc("getBalance", [address], 4500),
    solanaRpc("getTokenAccountsByOwner", [address, { programId: SPL_TOKEN_PROGRAM }, { encoding: "jsonParsed" }], 5000).catch(() => ({ value: [] })),
    solanaRpc("getTokenAccountsByOwner", [address, { programId: SPL_TOKEN_2022_PROGRAM }, { encoding: "jsonParsed" }], 5000).catch(() => ({ value: [] })),
  ]);

  const solBalance = Number(((balRes?.value || 0) / 1e9).toFixed(6));
  const rawAccounts = [
    ...(Array.isArray(splRes?.value) ? splRes.value.map(v => ({ ...v, program: "spl-token" })) : []),
    ...(Array.isArray(t22Res?.value) ? t22Res.value.map(v => ({ ...v, program: "token-2022" })) : []),
  ];

  // Aggregate by mint (some wallets have multiple token accounts per mint)
  const byMint = new Map();
  let usdcBalance = 0;
  let usdcAta = null;
  for (const a of rawAccounts) {
    const info = a?.account?.data?.parsed?.info;
    if (!info?.mint) continue;
    const uiAmt = Number(info.tokenAmount?.uiAmount || 0);
    if (info.mint === SOLANA_MINT_ALIASES.USDC.mint) {
      usdcAta = a.pubkey;
      usdcBalance += uiAmt;
    }
    if (uiAmt <= 0) continue;
    const prev = byMint.get(info.mint) || { mint: info.mint, symbol: MINT_TO_SYMBOL[info.mint] || null, amount: 0, decimals: info.tokenAmount?.decimals ?? 0, program: a.program };
    prev.amount += uiAmt;
    byMint.set(info.mint, prev);
  }

  const mintsToPrice = [SOLANA_MINT_ALIASES.SOL.mint, ...byMint.keys()].slice(0, 50);
  const prices = await fetchJupiterPrices(mintsToPrice);

  const solPrice = Number(prices?.[SOLANA_MINT_ALIASES.SOL.mint]?.usdPrice || 0) || null;
  const solUsd = solPrice ? Number((solBalance * solPrice).toFixed(4)) : null;

  const holdings = [...byMint.values()].map(h => {
    const p = Number(prices?.[h.mint]?.usdPrice || 0) || null;
    const val = p ? Number((h.amount * p).toFixed(4)) : null;
    return {
      mint: h.mint,
      symbol: h.symbol,
      amount: Number(h.amount.toFixed(6)),
      decimals: h.decimals,
      program: h.program,
      price_usd: p,
      value_usd: val,
    };
  });

  holdings.sort((a, b) => (b.value_usd ?? -1) - (a.value_usd ?? -1) || b.amount - a.amount);
  const splTotalUsd = holdings.reduce((s, h) => s + (h.value_usd || 0), 0);
  const totalUsd = Number(((solUsd || 0) + splTotalUsd).toFixed(4));

  const result = {
    address,
    network: "solana-mainnet",
    sol_balance: solBalance,
    sol_price_usd: solPrice,
    sol_value_usd: solUsd,
    usdc_balance: Number(usdcBalance.toFixed(6)),
    usdc_ata_initialized: Boolean(usdcAta),
    usdc_ata: usdcAta,
    non_zero_token_count: holdings.length,
    total_token_accounts: rawAccounts.length,
    total_portfolio_usd: totalUsd,
    holdings: holdings.slice(0, limit).map(h => ({
      ...h,
      portfolio_pct: totalUsd > 0 && h.value_usd !== null ? Number(((h.value_usd / totalUsd) * 100).toFixed(2)) : null,
    })),
    cache_hit: false,
    fetched_at: new Date().toISOString(),
  };

  setCached(cacheKey, result);
  return result;
}

export const SOLANA_ALPHA_ROUTES = {
  "/v1/solana/jupiter-quote": {
    path: "/v1/solana/jupiter-quote",
    samplePath: "/v1/solana/jupiter-quote/sample",
    name: "Solana Jupiter Multi-Hop Quote & Slippage Oracle",
    description:
      "Real-time Solana Jupiter v1 swap quote with multi-DEX route plan (Raydium/Orca/Meteora/PumpSwap), exact out_amount, price_impact_pct, and MEV slippage risk. Accepts symbols (SOL, USDC, JUP, BONK, WIF) or Base58 mints.",
    priceUsd: "0.001",
    priceAtomic: 1000,
    category: "finance",
    tags: ["solana", "jupiter", "dex", "quote", "slippage", "mev", "trading-bot", "defi"],
    bazaarInput: { input_mint: "SOL", output_mint: "USDC", ui_amount: 1, slippage_bps: 50 },
    bazaarOutput: {
      source: "jupiter_v1_swap_quote",
      network: "solana-mainnet",
      effective_price: 70.47,
      price_impact_pct: 0.0012,
      mev_slippage_risk: "LOW",
      route_dexes: ["HumidiFi", "Raydium CLMM"],
    },
    inputSchema: {
      type: "object",
      properties: {
        input_mint: { type: "string", default: "SOL", description: "Solana input mint or symbol (SOL, USDC, JUP, BONK, WIF, RAY)" },
        output_mint: { type: "string", default: "USDC", description: "Solana output mint or symbol" },
        ui_amount: { type: "number", description: "Human-readable input token quantity (e.g. 1.5)" },
        amount: { type: "string", description: "Optional raw atomic integer input amount" },
        slippage_bps: { type: "integer", default: 50, minimum: 1, maximum: 5000 },
      },
    },
    handler: runSolanaJupiterQuote,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/solana/jupiter-quote ($0.001 Base or Solana USDC via x402)",
      data: {
        source: "jupiter_v1_swap_quote",
        network: "solana-mainnet",
        input: { mint: "So11111111111111111111111111111111111111112", symbol: "SOL", decimals: 9, amount_ui: 1 },
        output: { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6, amount_ui: 70.47312, min_out_ui: 70.120755 },
        effective_price: 70.47312,
        slippage_bps: 50,
        price_impact_pct: 0.001,
        mev_slippage_risk: "LOW",
        hop_count: 1,
        route_dexes: ["Raydium CLMM"],
      },
    },
  },
  "/v1/solana/token-guard": {
    path: "/v1/solana/token-guard",
    samplePath: "/v1/solana/token-guard/sample",
    name: "Solana Token Sniper Guard & Top-10 Concentration Audit",
    description:
      "Pre-snipe Solana SPL / Token-2022 security audit fusing GoPlus Solana, Mainnet RPC mint/freeze authorities, Top-10 holder concentration %, LP lock %, Jupiter Price v3, and DexScreener liquidity into SAFE_TO_SNIPE / CAUTION / BLOCK_RUG.",
    priceUsd: "0.003",
    priceAtomic: 3000,
    category: "security",
    tags: ["solana", "rug-check", "token-guard", "pumpfun", "raydium", "sniper-bot", "goplus", "security"],
    bazaarInput: { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
    bazaarOutput: {
      mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
      symbol: "Bonk",
      decision: "SAFE_TO_SNIPE",
      risk_score_0_100: 0,
      authorities: { mint_authority_active: false, freeze_authority_active: false },
    },
    inputSchema: {
      type: "object",
      required: ["mint"],
      properties: {
        mint: { type: "string", description: "Solana Base58 token mint address (or symbol like JUP, BONK, WIF)" },
      },
    },
    handler: runSolanaTokenGuard,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/solana/token-guard ($0.003 Base or Solana USDC via x402)",
      data: {
        mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
        symbol: "Bonk",
        decision: "SAFE_TO_SNIPE",
        risk_score_0_100: 0,
        hard_blocks: [],
        warnings: [],
        authorities: { token_program: "spl-token", mint_authority_active: false, freeze_authority_active: false, metadata_mutable: false },
        holder_concentration: { holder_count: 850000, top1_pct: 6.2, top5_pct: 18.4, top10_pct: 27.1 },
        market: { price_usd: 0.000018, liquidity_usd: 4200000, top_dex: "raydium" },
      },
    },
  },
  "/v1/solana/wallet-portfolio": {
    path: "/v1/solana/wallet-portfolio",
    samplePath: "/v1/solana/wallet-portfolio/sample",
    name: "Solana Wallet & Smart-Money Portfolio Snapshot",
    description:
      "Real-time Solana wallet snapshot combining Mainnet RPC native SOL, SPL Token + Token-2022 balances, USDC ATA status, and Jupiter Price v3 USD portfolio valuation sorted by position weight.",
    priceUsd: "0.003",
    priceAtomic: 3000,
    category: "finance",
    tags: ["solana", "wallet", "portfolio", "smart-money", "whale", "spl-token", "analytics"],
    bazaarInput: { address: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet", limit: 20 },
    bazaarOutput: {
      address: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet",
      sol_balance: 0,
      usdc_balance: 0.646686,
      usdc_ata_initialized: true,
      total_portfolio_usd: 0.6467,
    },
    inputSchema: {
      type: "object",
      required: ["address"],
      properties: {
        address: { type: "string", description: "Solana Base58 wallet public key" },
        limit: { type: "integer", default: 25, minimum: 1, maximum: 50 },
      },
    },
    handler: runSolanaWalletPortfolio,
    sample: {
      ok: true,
      sample: true,
      note: "Static preview of /v1/solana/wallet-portfolio ($0.003 Base or Solana USDC via x402)",
      data: {
        address: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet",
        network: "solana-mainnet",
        sol_balance: 1.25,
        sol_price_usd: 70.5,
        sol_value_usd: 88.125,
        usdc_balance: 250.5,
        usdc_ata_initialized: true,
        non_zero_token_count: 2,
        total_portfolio_usd: 338.625,
        holdings: [{ symbol: "USDC", amount: 250.5, value_usd: 250.5, portfolio_pct: 73.98 }],
      },
    },
  },
};

