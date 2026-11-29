// Afdian (爱发电) Official OpenAPI + Webhook Auto-Credit Integration
// Enables zero-friction WeChat Pay & Alipay instant top-ups for Sage API keys:
// 1. User clicks ¥8 / ¥36 / ¥72 on /topup -> auto-generates sk-sage-... key if needed -> opens Afdian checkout with custom_order_id=sage_<key_id>
// 2. Afdian fires POST /v1/webhooks/afdian upon payment -> Worker double-verifies order via Afdian official query-order OpenAPI (MD5 signed)
// 3. Atomic D1 credit (tx_hash = 'afdian:' + out_trade_no) -> balance appears on /topup within ~3 seconds with zero code copy-pasting!

import { extractBearerKey } from "./keys.mjs";
import { logX402Event } from "./telemetry.mjs";

const AFDIAN_QUERY_ORDER_URL = "https://ifdian.net/api/open/query-order";
const EXCLUDED_NON_API_PLAN_IDS = new Set([
  "be579718eb5111f199a052540025c377", // Separate resume template storefront item
]);

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  });
}

function microsToUsdStr(micros) {
  return (Number(micros || 0) / 1_000_000).toFixed(6);
}

// Pure JS RFC-1321 MD5 (UTF-8 safe, zero dependencies — works in Cloudflare Workers & Node.js)
function md5Hex(input) {
  const bytes = new TextEncoder().encode(String(input));
  const len = bytes.length;
  const paddedLen = (((len + 8) >>> 6) + 1) << 6;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[len] = 0x80;
  const bitLenLo = (len << 3) >>> 0;
  const bitLenHi = (len >>> 29) >>> 0;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, bitLenLo, true);
  view.setUint32(paddedLen - 4, bitLenHi, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = view.getUint32(offset + j * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; }
      else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      const sum = (A + F + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const rot = (sum << S[i]) | (sum >>> (32 - S[i]));
      B = (B + rot) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return [...out].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function queryAfdianOrders(env, paramsObj) {
  const userId = String(env?.AFDIAN_USER_ID || "").trim();
  const token = String(env?.AFDIAN_API_TOKEN || "").trim();
  if (!userId || !token) throw new Error("Afdian OpenAPI credentials not configured");
  const ts = Math.floor(Date.now() / 1000);
  const params = JSON.stringify(paramsObj);
  const sign = md5Hex(token + "params" + params + "ts" + ts + "user_id" + userId);
  const res = await fetch(AFDIAN_QUERY_ORDER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "SageGateway/6.2" },
    body: JSON.stringify({ user_id: userId, params, ts, sign }),
  });
  if (!res.ok) throw new Error(`Afdian API HTTP ${res.status}`);
  const data = await res.json();
  if (data.ec !== 200) throw new Error(`Afdian API ec=${data.ec}: ${data.em || "error"}`);
  return data.data?.list || [];
}

function rmbToCreditMicros(totalAmountStr) {
  const rmb = Number(totalAmountStr || 0);
  if (!Number.isFinite(rmb) || rmb < 1 || rmb > 5000) return 0;
  // Clean preset tiers (¥8 -> $1, ¥36 -> $5, ¥72 -> $10, ¥144 -> $20)
  if (rmb >= 7.9 && rmb <= 8.1) return 1_000_000;
  if (rmb >= 35.5 && rmb <= 36.5) return 5_000_000;
  if (rmb >= 71.0 && rmb <= 73.0) return 10_000_000;
  if (rmb >= 142.0 && rmb <= 146.0) return 20_000_000;
  // General fallback rate: 7.60 RMB per 1.00 USD (covers FX + Afdian 6% fee cleanly)
  return Math.floor((rmb / 7.6) * 1_000_000);
}

function extractKeyIdFromOrder(order) {
  const fields = [order?.custom_order_id, order?.remark];
  for (const f of fields) {
    const s = String(f || "").trim();
    const m1 = s.match(/sage_(key_[a-f0-9]{8,24})/i);
    if (m1) return m1[1].toLowerCase();
    const m2 = s.match(/\b(key_[a-f0-9]{16})\b/i);
    if (m2) return m2[1].toLowerCase();
  }
  return null;
}

async function creditAfdianOrderAtomic(env, order, targetKeyId) {
  const outTradeNo = String(order?.out_trade_no || "").trim();
  if (!outTradeNo) return { credited: false, reason: "missing_out_trade_no" };
  if (Number(order?.status) !== 2) return { credited: false, reason: "order_not_paid" };

  const planId = String(order?.plan_id || "").trim();
  const customTag = String(order?.custom_order_id || "").trim();
  if (EXCLUDED_NON_API_PLAN_IDS.has(planId) && !/^sage_key_/i.test(customTag)) {
    return { credited: false, reason: "non_api_product" };
  }

  const amountMicros = rmbToCreditMicros(order?.total_amount);
  if (amountMicros <= 0) return { credited: false, reason: "invalid_amount" };

  const keyRow = await env.DB.prepare(
    "SELECT id, user_id, balance_micros, enabled FROM api_keys WHERE id = ?"
  )
    .bind(targetKeyId)
    .first();
  if (!keyRow) return { credited: false, reason: "key_not_found" };

  const txHash = "afdian:" + outTradeNo;
  const now = new Date().toISOString();
  const ins = await env.DB.prepare(
    "INSERT OR IGNORE INTO topups (tx_hash, key_id, from_address, amount_micros, method, created_at, user_id) VALUES (?, ?, ?, ?, 'afdian_cny', ?, ?)"
  )
    .bind(txHash, keyRow.id, `afdian:${order.user_id || "buyer"}:CNY${order.total_amount}`, amountMicros, now, keyRow.user_id || null)
    .run();

  const changes = Number(ins?.meta?.changes ?? 0);
  if (changes !== 1) {
    return { credited: false, alreadyCredited: true, reason: "already_credited" };
  }

  if (keyRow.user_id) {
    await env.DB.prepare("UPDATE users SET balance_micros = balance_micros + ? WHERE id = ?")
      .bind(amountMicros, keyRow.user_id)
      .run();
  }
  await env.DB.prepare("UPDATE api_keys SET balance_micros = balance_micros + ? WHERE id = ?")
    .bind(amountMicros, keyRow.id)
    .run();

  const refreshed = await env.DB.prepare("SELECT balance_micros FROM api_keys WHERE id = ?")
    .bind(keyRow.id)
    .first();
  const newBal = Number(refreshed?.balance_micros ?? (Number(keyRow.balance_micros || 0) + amountMicros));

  return {
    credited: true,
    out_trade_no: outTradeNo,
    amount_micros: amountMicros,
    credited_usd: microsToUsdStr(amountMicros),
    new_balance_usd: microsToUsdStr(newBal),
    rmb_paid: String(order.total_amount || ""),
  };
}

// POST /v1/webhooks/afdian — Afdian official asynchronous order notification endpoint
export async function handleAfdianWebhook({ request, env, ctx }) {
  if (request.method === "GET") {
    return jsonRes({ ok: true, service: "sage-afdian-webhook", ec: 200, em: "" });
  }
  if (request.method !== "POST") {
    return jsonRes({ ec: 405, em: "method not allowed" }, 405);
  }

  let body = {};
  try { body = await request.json(); } catch {}
  const incomingOrder = body?.data?.order;
  const outTradeNo = String(incomingOrder?.out_trade_no || "").trim();

  // Afdian dashboard "发送测试" sends a synthetic sample order (e.g. 202106232138371083454010626)
  // Always return { ec: 200, em: "" } so Afdian accepts and saves the webhook URL cleanly!
  if (!outTradeNo || !env?.DB || !env?.AFDIAN_USER_ID || !env?.AFDIAN_API_TOKEN) {
    return jsonRes({ ec: 200, em: "" });
  }

  try {
    // CRITICAL SECURITY: Never trust raw webhook body alone — re-verify order directly against Afdian OpenAPI!
    const orders = await queryAfdianOrders(env, { out_trade_no: outTradeNo });
    const verified = orders.find(o => String(o.out_trade_no) === outTradeNo);
    if (!verified || Number(verified.status) !== 2) {
      if (ctx) {
        logX402Event(env, ctx, {
          path: "/v1/webhooks/afdian",
          method: "POST",
          event: "afdian_webhook_unverified_or_test",
          network: "afdian_cny",
          priceAtomic: 0,
          latencyMs: 0,
          reason: outTradeNo.slice(0, 32),
          ua: request.headers.get("user-agent") || "",
        });
      }
      return jsonRes({ ec: 200, em: "" });
    }

    const keyId = extractKeyIdFromOrder(verified);
    if (!keyId) {
      return jsonRes({ ec: 200, em: "" });
    }

    const res = await creditAfdianOrderAtomic(env, verified, keyId);
    if (ctx) {
      logX402Event(env, ctx, {
        path: "/v1/webhooks/afdian",
        method: "POST",
        event: res.credited ? "afdian_topup_200" : `afdian_webhook_${res.reason || "skip"}`,
        network: "afdian_cny",
        priceAtomic: res.amount_micros || 0,
        latencyMs: 0,
        reason: outTradeNo.slice(0, 32),
        ua: request.headers.get("user-agent") || "",
      });
    }
  } catch (e) {
    if (ctx) {
      logX402Event(env, ctx, {
        path: "/v1/webhooks/afdian",
        method: "POST",
        event: "afdian_webhook_error",
        network: "afdian_cny",
        priceAtomic: 0,
        latencyMs: 0,
        reason: String(e?.message || "err").slice(0, 120),
        ua: request.headers.get("user-agent") || "",
      });
    }
  }

  return jsonRes({ ec: 200, em: "" });
}

// POST /v1/keys/topup-afdian — Instant 1-click order sync / fallback claim by out_trade_no
export async function handleTopupAfdian({ request, env, ctx }) {
  if (!env?.DB) return jsonRes({ ok: false, error: { message: "Database unavailable" } }, 503);
  if (request.method !== "POST") return jsonRes({ ok: false, error: { message: "Use POST" } }, 405);

  const rawKey = extractBearerKey(request);
  if (!rawKey) return jsonRes({ ok: false, error: { message: "Missing Authorization: Bearer sk-sage-... header" } }, 401);
  const keyHash = await sha256Hex(rawKey);
  const keyRow = await env.DB.prepare("SELECT id, user_id, balance_micros, enabled FROM api_keys WHERE key_hash = ?")
    .bind(keyHash)
    .first();
  if (!keyRow) return jsonRes({ ok: false, error: { message: "Invalid API key" } }, 401);
  if (keyRow.enabled !== 1) return jsonRes({ ok: false, error: { message: "API key is disabled" } }, 403);

  let body = {};
  try { body = await request.json(); } catch {}
  const manualOrderNo = String(body?.out_trade_no || "").trim();

  try {
    if (manualOrderNo) {
      if (!/^[0-9A-Za-z_-]{12,48}$/.test(manualOrderNo)) {
        return jsonRes({ ok: false, error: { message: "Invalid Afdian order number format" } }, 400);
      }
      const orders = await queryAfdianOrders(env, { out_trade_no: manualOrderNo });
      const verified = orders.find(o => String(o.out_trade_no) === manualOrderNo);
      if (!verified) {
        return jsonRes({ ok: false, error: { message: "Order not found on Afdian yet. Wait a few seconds after paying and retry." } }, 404);
      }
      if (Number(verified.status) !== 2) {
        return jsonRes({ ok: false, error: { message: "Order is not marked paid yet." } }, 402);
      }
      const boundKeyId = extractKeyIdFromOrder(verified);
      if (boundKeyId && boundKeyId !== keyRow.id) {
        return jsonRes({ ok: false, error: { message: "This order is bound to a different API key." } }, 403);
      }
      const res = await creditAfdianOrderAtomic(env, verified, keyRow.id);
      if (res.alreadyCredited) {
        const cur = await env.DB.prepare("SELECT balance_micros FROM api_keys WHERE id = ?").bind(keyRow.id).first();
        return jsonRes({
          ok: true,
          already_credited: true,
          credited_usd: "0.000000",
          new_balance_usd: microsToUsdStr(cur?.balance_micros ?? keyRow.balance_micros),
          message: "Order was already credited to your balance.",
        });
      }
      if (!res.credited) {
        return jsonRes({ ok: false, error: { message: `Unable to credit order (${res.reason})` } }, 400);
      }
      if (ctx) {
        logX402Event(env, ctx, {
          path: "/v1/keys/topup-afdian",
          method: "POST",
          event: "afdian_topup_200",
          network: "afdian_cny",
          priceAtomic: res.amount_micros,
          latencyMs: 0,
          reason: manualOrderNo.slice(0, 32),
          ua: request.headers.get("user-agent") || "",
        });
      }
      return jsonRes({ ok: true, ...res });
    }

    // No order number provided -> auto-sync recent paid orders bound to this key_id!
    const recent = await queryAfdianOrders(env, { page: 1, per_page: 30 });
    let totalCreditedMicros = 0;
    let newlyCreditedCount = 0;
    for (const order of recent) {
      if (Number(order.status) !== 2) continue;
      if (extractKeyIdFromOrder(order) !== keyRow.id) continue;
      const res = await creditAfdianOrderAtomic(env, order, keyRow.id);
      if (res.credited) {
        totalCreditedMicros += res.amount_micros;
        newlyCreditedCount++;
      }
    }
    const cur = await env.DB.prepare("SELECT balance_micros FROM api_keys WHERE id = ?").bind(keyRow.id).first();
    return jsonRes({
      ok: true,
      synced_orders: newlyCreditedCount,
      credited_usd: microsToUsdStr(totalCreditedMicros),
      new_balance_usd: microsToUsdStr(cur?.balance_micros ?? keyRow.balance_micros),
    });
  } catch (e) {
    return jsonRes({ ok: false, error: { message: e.message || "Afdian sync failed" } }, 502);
  }
}
