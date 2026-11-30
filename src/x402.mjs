// Dual-Version x402 Protocol (v2 Header + v1 JSON Body simultaneously!) via PayAI Free Facilitator
// Matches settlement-verified PayAPI Market / x402scan / Coinbase Bazaar production format.
import { logX402Event } from "./telemetry.mjs";

export const BASE_USDC_ASSET = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const SOLANA_USDC_ASSET = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const BASE_CAIP2 = "eip155:8453";
export const SOLANA_CAIP2 = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
export const DEFAULT_PAYAI_SOLANA_FEE_PAYER = "CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww";

let cachedSolanaFeePayer = null;
let cachedAt = 0;

export function toBase64Json(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function fromBase64Json(b64) {
  const bin = atob(String(b64 || "").trim());
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function getSolanaFeePayer(facilitatorUrl) {
  if (cachedSolanaFeePayer && Date.now() - cachedAt < 600_000) return cachedSolanaFeePayer;
  try {
    const r = await fetch(`${facilitatorUrl}/supported`, { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json();
      const entry = (j.kinds || []).find(
        k => (k.network === SOLANA_CAIP2 || k.network === "solana") && k.scheme === "exact" && k.extra?.feePayer
      );
      if (entry?.extra?.feePayer) {
        cachedSolanaFeePayer = entry.extra.feePayer;
        cachedAt = Date.now();
        return cachedSolanaFeePayer;
      }
    }
  } catch {}
  return DEFAULT_PAYAI_SOLANA_FEE_PAYER;
}

function buildBazaarExtension(route) {
  const bodySchema = route.inputSchema || { type: "object", properties: {} };
  return {
    bazaar: {
      info: {
        input: {
          type: "http",
          method: "POST",
          bodyType: "json",
          body: route.bazaarInput || {},
        },
        output: {
          type: "json",
          example: route.bazaarOutput || { ok: true },
        },
      },
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          input: {
            type: "object",
            properties: {
              type: { type: "string", const: "http" },
              method: { type: "string", enum: ["POST"] },
              bodyType: { type: "string", enum: ["json"] },
              body: bodySchema,
            },
            required: ["type", "method", "bodyType", "body"],
          },
        },
        required: ["input"],
      },
    },
  };
}

function buildV1OutputSchema(route) {
  const props = route.inputSchema?.properties || {};
  const requiredSet = new Set(route.inputSchema?.required || []);
  const bodyFields = {};
  for (const [k, v] of Object.entries(props)) {
    bodyFields[k] = {
      type: v.type || "string",
      required: requiredSet.has(k),
      description: v.description || k,
    };
  }
  return {
    input: {
      type: "http",
      method: "POST",
      bodyType: "json",
      bodyFields,
      discoverable: true,
    },
    output: route.bazaarOutput || { ok: true },
  };
}

export async function buildPaymentRequirements({ env, route, resourceUrl }) {
  const facilitatorUrl = (env.FACILITATOR_URL || "https://facilitator.payai.network").replace(/\/$/, "");
  const payToEvm = (env.PAY_TO_EVM || "").trim();
  const payToSol = (env.PAY_TO_SOLANA || "").trim();
  const acceptsV2 = [];
  const acceptsV1 = [];
  const v1OutputSchema = buildV1OutputSchema(route);

  if (/^0x[a-fA-F0-9]{40}$/.test(payToEvm)) {
    acceptsV2.push({
      scheme: "exact",
      network: BASE_CAIP2,
      amount: String(route.priceAtomic),
      asset: BASE_USDC_ASSET,
      payTo: payToEvm,
      maxTimeoutSeconds: 60,
      extra: { name: "USD Coin", version: "2" },
    });
    acceptsV1.push({
      scheme: "exact",
      network: "base",
      maxAmountRequired: String(route.priceAtomic),
      resource: resourceUrl,
      description: `${route.description} Payment settles only after a 2xx response; invalid inputs are never charged.`,
      mimeType: "application/json",
      payTo: payToEvm,
      maxTimeoutSeconds: 60,
      asset: BASE_USDC_ASSET,
      outputSchema: v1OutputSchema,
      extra: { name: "USD Coin", version: "2" },
    });
  }

  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(payToSol)) {
    const feePayer = await getSolanaFeePayer(facilitatorUrl);
    acceptsV2.push({
      scheme: "exact",
      network: SOLANA_CAIP2,
      amount: String(route.priceAtomic),
      asset: SOLANA_USDC_ASSET,
      payTo: payToSol,
      maxTimeoutSeconds: 60,
      extra: { feePayer },
    });
    acceptsV1.push({
      scheme: "exact",
      network: "solana",
      maxAmountRequired: String(route.priceAtomic),
      resource: resourceUrl,
      description: `${route.description} Payment settles only after a 2xx response; invalid inputs are never charged.`,
      mimeType: "application/json",
      payTo: payToSol,
      maxTimeoutSeconds: 60,
      asset: SOLANA_USDC_ASSET,
      outputSchema: v1OutputSchema,
      extra: { feePayer },
    });
  }

  return { facilitatorUrl, acceptsV2, acceptsV1 };
}

function buildResourceMetadata(route, resourceUrl) {
  return {
    url: resourceUrl,
    serviceName: route.name,
    description: `${route.description} Payment settles only after a 2xx response; invalid inputs are never charged.`,
    mimeType: "application/json",
    tags: route.tags || [],
    iconUrl: "https://raw.githubusercontent.com/mazhic87/sage-x402-mcp-tools/main/icon.jpg",
  };
}

export function buildFacilitatorBodies({ version, paymentPayload, matchedReq, route, resourceUrl }) {
  if (version !== 2) {
    const baseBody = { x402Version: version, paymentPayload, paymentRequirements: matchedReq };
    return { verifyBody: baseBody, settleBody: baseBody, outboundPayload: paymentPayload };
  }

  const bazaarExtensions = buildBazaarExtension(route);
  const defaultResource = buildResourceMetadata(route, resourceUrl);
  const existingResource =
    paymentPayload && typeof paymentPayload.resource === "object" && paymentPayload.resource !== null
      ? paymentPayload.resource
      : null;
  const resource = existingResource
    ? { ...defaultResource, ...existingResource }
    : defaultResource;

  const existingExtensions =
    paymentPayload && typeof paymentPayload.extensions === "object" && paymentPayload.extensions !== null
      ? paymentPayload.extensions
      : {};
  const extensions = existingExtensions.bazaar
    ? { ...existingExtensions }
    : { ...existingExtensions, ...bazaarExtensions };

  // Shallow-clone top-level payload so paymentPayload and paymentPayload.payload are NEVER mutated.
  const outboundPayload = {
    ...paymentPayload,
    resource,
    extensions,
  };

  const verifyBody = {
    x402Version: 2,
    paymentPayload: outboundPayload,
    paymentRequirements: matchedReq,
    serverExtensions: bazaarExtensions,
  };
  const settleBody = {
    x402Version: 2,
    paymentPayload: outboundPayload,
    paymentRequirements: matchedReq,
    serverExtensions: bazaarExtensions,
  };
  return { verifyBody, settleBody, outboundPayload };
}

export function make402Response({ route, resourceUrl, acceptsV2, acceptsV1, errorMessage = "PAYMENT-SIGNATURE header is required", headOnly = false }) {
  const extensions = buildBazaarExtension(route);
  // Header carries strict x402 v2 + official PayAI / Coinbase Bazaar discovery spec
  const v2Payload = {
    x402Version: 2,
    error: errorMessage,
    resource: buildResourceMetadata(route, resourceUrl),
    accepts: acceptsV2,
    extensions,
    ...(route.tierQuote ? { tier_quote: route.tierQuote } : {}),
  };

  // JSON body carries backwards-compatible x402 v1 spec + Bazaar extensions
  const v1Body = {
    x402Version: 1,
    error: errorMessage,
    serviceName: route.name,
    priceUsd: route.priceUsd,
    accepts: acceptsV1,
    extensions,
    ...(route.tierQuote ? { tier_quote: route.tierQuote } : {}),
  };

  return new Response(headOnly ? null : JSON.stringify(v1Body, null, 2), {
    status: 402,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "PAYMENT-REQUIRED": toBase64Json(v2Payload),
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    },
  });
}

function findMatchingRequirement(paymentPayload, acceptsV2, acceptsV1, rawHeaderIsV1) {
  const version = Number(paymentPayload?.x402Version || (rawHeaderIsV1 ? 1 : 2));
  const net = paymentPayload?.accepted?.network || paymentPayload?.network || "";
  if (version === 1) {
    return { version: 1, req: acceptsV1.find(a => a.network === net) || acceptsV1[0] || null };
  }
  return { version: 2, req: acceptsV2.find(a => a.network === net) || acceptsV2[0] || null };
}

export async function verifyAndSettleX402({ request, env, ctx = null, route, resourceUrl, executeHandler }) {
  const t0 = Date.now();
  const ua = request.headers.get("user-agent") || "";
  const emit = (event, extra = {}) =>
    logX402Event(env, ctx, {
      path: route?.path || "",
      method: request.method,
      event,
      priceAtomic: route?.priceAtomic,
      latencyMs: Date.now() - t0,
      ua,
      ...extra,
    });

  const atSecret = (env.AGENTICTRADE_PROVIDER_SECRET || "").trim();
  const providedAtKey = request.headers.get("x-agentictrade-key") || request.headers.get("x-provider-key") || "";
  if (atSecret && providedAtKey && providedAtKey === atSecret) {
    const data = await executeHandler();
    emit("provider_proxy", { network: "agentictrade" });
    return new Response(JSON.stringify({ ok: true, settlement: "provider_proxy", data }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  const { facilitatorUrl, acceptsV2, acceptsV1 } = await buildPaymentRequirements({ env, route, resourceUrl });
  if (acceptsV2.length === 0) {
    return new Response(JSON.stringify({ error: "Server payout wallet is not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const sigV2 = request.headers.get("payment-signature");
  const sigV1 = request.headers.get("x-payment");
  const rawHeader = sigV2 || sigV1;
  if (!rawHeader || request.method === "HEAD") {
    emit("402_quote");
    return make402Response({ route, resourceUrl, acceptsV2, acceptsV1, headOnly: request.method === "HEAD" });
  }

  let paymentPayload;
  try {
    paymentPayload = fromBase64Json(rawHeader);
  } catch {
    emit("verify_failed", { reason: "malformed_base64" });
    return make402Response({ route, resourceUrl, acceptsV2, acceptsV1, errorMessage: "Malformed base64 payment header" });
  }

  const { version, req: matchedReq } = findMatchingRequirement(paymentPayload, acceptsV2, acceptsV1, !sigV2 && Boolean(sigV1));
  if (!matchedReq) {
    emit("verify_failed", { reason: "unsupported_network" });
    return make402Response({ route, resourceUrl, acceptsV2, acceptsV1, errorMessage: "Unsupported payment network or scheme" });
  }

  const { verifyBody, settleBody } = buildFacilitatorBodies({
    version,
    paymentPayload,
    matchedReq,
    route,
    resourceUrl,
  });

  // Step 1: Verify authorization via PayAI facilitator
  let verifyJson;
  try {
    const vr = await fetch(`${facilitatorUrl}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(verifyBody),
      signal: AbortSignal.timeout(12000),
    });
    verifyJson = await vr.json().catch(() => ({ isValid: false, invalidReason: `HTTP ${vr.status}` }));
  } catch (e) {
    emit("502_facilitator", { network: matchedReq.network, reason: `verify_err:${e.message}` });
    return new Response(JSON.stringify({ error: "Facilitator verification unavailable", detail: e.message }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  if (!verifyJson?.isValid) {
    const reason = verifyJson?.invalidReason || verifyJson?.invalidMessage || "invalid";
    emit("verify_failed", { network: matchedReq.network, reason });
    return make402Response({
      route,
      resourceUrl,
      acceptsV2,
      acceptsV1,
      errorMessage: `Payment verification failed: ${reason}`,
    });
  }

  // Step 2: Execute paid handler BEFORE settling (bad inputs never get charged!)
  let data;
  try {
    data = await executeHandler();
  } catch (e) {
    emit("400_bad_input", { network: matchedReq.network, reason: e.message || "execution_failed" });
    return new Response(JSON.stringify({ ok: false, error: e.message || "Execution failed", charged: false }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  // Step 3: Settle verified USDC payment on-chain (with PayAI Bazaar discovery metadata)
  let settleJson;
  try {
    const sr = await fetch(`${facilitatorUrl}/settle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settleBody),
      signal: AbortSignal.timeout(25000),
    });
    settleJson = await sr.json().catch(() => ({ success: false, errorReason: `HTTP ${sr.status}` }));
  } catch (e) {
    emit("502_facilitator", { network: matchedReq.network, reason: `settle_err:${e.message}` });
    return new Response(JSON.stringify({ error: "Facilitator settlement failed", detail: e.message }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  if (!settleJson?.success) {
    const reason = settleJson?.errorReason || settleJson?.error || "settlement_failed";
    emit("settle_failed", { network: matchedReq.network, reason });
    return make402Response({
      route,
      resourceUrl,
      acceptsV2,
      acceptsV1,
      errorMessage: `Payment settlement failed: ${reason}`,
    });
  }

  emit("paid_200", { network: matchedReq.network, reason: settleJson.transaction || settleJson.txHash || "ok" });
  const receiptHeader = toBase64Json(settleJson);
  return new Response(
    JSON.stringify({ ok: true, data, payment: { network: matchedReq.network, transaction: settleJson.transaction || settleJson.txHash || null } }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "PAYMENT-RESPONSE": receiptHeader,
        "X-PAYMENT-RESPONSE": receiptHeader,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
      },
    }
  );
}
