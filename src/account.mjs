// Account Registration & Login (/v1/auth/*), Solana Mainnet USDC Self-Service Top-Up (/v1/keys/topup-solana),
// Redeem Codes (/v1/keys/redeem) + Admin Generator (/v1/admin/codes/*),
// and Native Anthropic Messages API (/v1/messages & /v1/messages/count_tokens) for Claude Code & Anthropic SDK.

import {
  TOPUP_CUTOFF_UNIX,
  MIN_TOPUP_MICROS,
  MAX_TOPUP_MICROS,
  sha256Hex,
  extractBearerKey,
  lookupApiKey,
  resolveTokenModel,
  isModelEnabled,
  computeTokenCostMicros,
  estimateTokensFromText,
  microsToUsdStr,
  reserveKeyBalance,
  refundKeyHold,
  settleReservedKeyAndLog,
} from "./keys.mjs";

export const SOLANA_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOLANA_RPCS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
];
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000; // 30 days
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous charset (no 0/O/1/I)
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds between sends per email
const OTP_MAX_ATTEMPTS = 5;
const OTP_EMAIL_HOURLY_LIMIT = 5;
const OTP_IP_HOURLY_LIMIT = 15;
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const USERNAME_RE = /^[a-z0-9._\u4e00-\u9fa5-]{3,32}$/i;

function normalizeEmail(raw) {
  const e = String(raw || "").trim().toLowerCase();
  if (!e || e.length > 120 || !EMAIL_RE.test(e)) return null;
  return e;
}

function normalizeUsername(raw) {
  const u = String(raw || "").trim().toLowerCase();
  if (!u || !USERNAME_RE.test(u)) return null;
  return u;
}

export async function verifyTurnstileToken(env, request, token, expectedAction = "signup") {
  if (!env?.TURNSTILE_SECRET) return { ok: true, skipped: true };
  const expectedHostnames = new Set(
    String(env.TURNSTILE_HOSTNAMES || "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean)
  );
  if (typeof token !== "string" || token.length === 0 || token.length > 2048 || expectedHostnames.size === 0) {
    return {
      ok: false,
      status: 403,
      code: "turnstile_required",
      message: "Please complete the Cloudflare human verification check.",
    };
  }
  let result;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET,
        response: token,
        remoteip: getClientIp(request),
      }),
    });
    if (!r.ok) throw new Error(`siteverify HTTP ${r.status}`);
    result = await r.json();
  } catch {
    return {
      ok: false,
      status: 403,
      code: "turnstile_failed",
      message: "Human verification failed. Please refresh the Cloudflare check and try again.",
    };
  }
  const host = String(result?.hostname || "").toLowerCase();
  if (!result?.success || result?.action !== expectedAction || !expectedHostnames.has(host)) {
    return {
      ok: false,
      status: 403,
      code: "turnstile_failed",
      message: "Human verification expired or invalid. Please complete the Cloudflare check again.",
    };
  }
  return { ok: true, hostname: host };
}

function getClientIp(request) {
  const raw = request.headers.get("cf-connecting-ip") || (request.headers.get("x-forwarded-for") || "").split(",")[0] || "";
  return String(raw).trim().slice(0, 64);
}

function generateSixDigitCode() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

async function hashOtp(email, purpose, code) {
  return sha256Hex(`otp:${email}:${purpose}:${code}`);
}

export async function sendVerificationEmail(env, { to, code, purpose = "register", lang = "zh" }) {
  const isReset = purpose === "reset";
  const isZh = String(lang || "zh").toLowerCase().startsWith("zh");
  const subject = isReset
    ? (isZh ? `[Sage AI] 密码重置验证码：${code}` : `[Sage AI] Password Reset Code: ${code}`)
    : (isZh ? `[Sage AI] 注册验证码：${code}` : `[Sage AI] Verification Code: ${code}`);
  const actionZh = isReset ? "重置密码" : "注册账号";
  const actionEn = isReset ? "reset your password" : "complete your registration";
  const text = isZh
    ? `你好，\n\n你正在 Sage AI Frontier Gateway ${actionZh}，你的 6 位邮箱验证码为：\n\n${code}\n\n验证码 10 分钟内有效，请勿泄露给他人。如非本人操作，请忽略此邮件。\n\n— Sage AI Gateway`
    : `Hello,\n\nUse this 6-digit verification code to ${actionEn} on Sage AI Frontier Gateway:\n\n${code}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.\n\n— Sage AI Gateway`;
  const html = `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0f172a;color:#e2e8f0;padding:28px;">
<div style="max-width:480px;margin:0 auto;background:#1e293b;border:1px solid #334155;border-radius:14px;padding:28px;">
  <div style="font-size:18px;font-weight:700;color:#38bdf8;margin-bottom:10px;">Sage AI Frontier Gateway</div>
  <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${isZh ? `你正在进行<strong>${actionZh}</strong>操作，请在页面输入以下 6 位验证码：` : `Use the 6-digit code below to <strong>${actionEn}</strong>:`}</p>
  <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;background:#0f172a;color:#34d399;border:1px dashed #38bdf8;border-radius:10px;padding:16px 12px;margin:16px 0;font-family:monospace;">${code}</div>
  <p style="font-size:12.5px;color:#94a3b8;line-height:1.6;margin:16px 0 0;">${isZh ? "验证码 10 分钟内有效，单次使用后即刻失效。切勿将验证码告知任何人。" : "Expires in 10 minutes and can only be used once. Never share this code."}</p>
</div></body></html>`;

  // Priority 1: Google Apps Script Webhook (free Gmail 100/day, zero custom domain needed)
  if (env?.EMAIL_WEBHOOK_URL) {
    try {
      const res = await fetch(env.EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
          "User-Agent": "Mozilla/5.0",
        },
        redirect: "follow",
        body: JSON.stringify({
          secret: env.EMAIL_WEBHOOK_SECRET || "",
          to,
          subject,
          text,
          html,
        }),
      });
      const bodyText = await res.text();
      let parsed = null;
      try { parsed = JSON.parse(bodyText); } catch {}
      if (res.ok && (parsed?.ok === true || parsed?.status === "success")) {
        return { ok: true, provider: "gmail_apps_script" };
      }
      return {
        ok: false,
        error: parsed?.error || `Email webhook returned HTTP ${res.status}: ${bodyText.slice(0, 160)}`,
      };
    } catch (err) {
      return { ok: false, error: `Email webhook network error: ${String(err?.message || err)}` };
    }
  }

  // Priority 2: Brevo Free REST API (300/day, zero custom domain needed)
  if (env?.BREVO_API_KEY && env?.EMAIL_FROM) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "api-key": env.BREVO_API_KEY,
        },
        body: JSON.stringify({
          sender: { name: "Sage AI Gateway", email: env.EMAIL_FROM },
          to: [{ email: to }],
          subject,
          textContent: text,
          htmlContent: html,
        }),
      });
      if (res.ok) return { ok: true, provider: "brevo" };
      const errTxt = await res.text();
      return { ok: false, error: `Brevo HTTP ${res.status}: ${errTxt.slice(0, 160)}` };
    } catch (err) {
      return { ok: false, error: `Brevo error: ${String(err?.message || err)}` };
    }
  }

  // Priority 3: Resend REST API (custom domain)
  if (env?.RESEND_API_KEY && env?.EMAIL_FROM) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [to],
          subject,
          text,
          html,
        }),
      });
      if (res.ok) return { ok: true, provider: "resend" };
      const errTxt = await res.text();
      return { ok: false, error: `Resend HTTP ${res.status}: ${errTxt.slice(0, 160)}` };
    } catch (err) {
      return { ok: false, error: `Resend error: ${String(err?.message || err)}` };
    }
  }

  return {
    ok: false,
    notConfigured: true,
    error: "Email verification sender is not activated yet. Admin must set EMAIL_WEBHOOK_URL (Gmail Apps Script), BREVO_API_KEY, or RESEND_API_KEY.",
  };
}

async function verifyAndConsumeEmailCode(env, email, purpose, rawCode) {
  const code = String(rawCode || "").trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, code: "invalid_code_format", message: "Enter the 6-digit verification code sent to your email." };
  }
  const row = await env.DB.prepare(
    "SELECT id, code_hash, attempts, used, expires_at FROM email_verifications WHERE email = ? AND purpose = ? AND used = 0 ORDER BY created_at DESC LIMIT 1"
  )
    .bind(email, purpose)
    .first();
  if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 400, code: "invalid_or_expired_code", message: "Verification code is invalid or expired. Please request a new code." };
  }
  const attempts = Number(row.attempts || 0);
  if (attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, status: 429, code: "too_many_attempts", message: "Too many wrong attempts. Please request a new verification code." };
  }
  const expectedHash = await hashOtp(email, purpose, code);
  if (!timingSafeEqualStr(expectedHash, row.code_hash)) {
    await env.DB.prepare("UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?")
      .bind(row.id)
      .run();
    const left = Math.max(0, OTP_MAX_ATTEMPTS - attempts - 1);
    return {
      ok: false,
      status: 400,
      code: "wrong_code",
      message: left > 0
        ? `Incorrect verification code (${left} attempts left).`
        : "Too many wrong attempts. Please request a new verification code.",
    };
  }
  const consumed = await env.DB.prepare(
    "UPDATE email_verifications SET used = 1 WHERE id = ? AND used = 0 AND attempts < ?"
  )
    .bind(row.id, OTP_MAX_ATTEMPTS)
    .run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    return { ok: false, status: 409, code: "code_already_used", message: "Verification code has already been used." };
  }
  return { ok: true };
}

function randomBytes(n) {
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  return arr;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const clean = String(hex || "");
  if (clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function randomHex(byteLen) {
  return bytesToHex(randomBytes(byteLen));
}

function timingSafeEqualStr(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  const maxLen = Math.max(sa.length, sb.length);
  let diff = sa.length ^ sb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0 && sa.length > 0;
}

function jsonRes(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
      ...extraHeaders,
    },
  });
}

function apiErr(message, type = "invalid_request_error", code = null, status = 400) {
  return jsonRes({ error: { message, type, code } }, status);
}

function anthropicErr(message, type = "invalid_request_error", status = 400) {
  return jsonRes({ type: "error", error: { type, message } }, status);
}

// --- Password Hashing (WebCrypto PBKDF2-SHA256, 100k iterations, random 16-byte salt) ---
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const keyMat = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(password)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" },
    keyMat,
    256
  );
  return `pbkdf2_sha256$100000$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Math.min(Math.max(parseInt(parts[1], 10) || 100_000, 10_000), 100_000);
  const salt = hexToBytes(parts[2]);
  const expectedHex = parts[3];
  if (salt.length < 8 || !expectedHex) return false;
  const keyMat = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(password)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMat,
    256
  );
  const actualHex = bytesToHex(new Uint8Array(bits));
  return timingSafeEqualStr(actualHex, expectedHex);
}

// --- Session Extraction & Lookup ---
export function extractSessionToken(request) {
  const xTok = (request.headers.get("x-session-token") || "").trim();
  if (xTok.startsWith("sgs_")) return xTok;
  const auth = request.headers.get("authorization") || "";
  if (/^Bearer\s+/i.test(auth)) {
    const tok = auth.replace(/^Bearer\s+/i, "").trim();
    if (tok.startsWith("sgs_")) return tok;
  }
  return null;
}

export async function lookupSessionUser(env, request) {
  if (!env?.DB) return null;
  const rawTok = extractSessionToken(request);
  if (!rawTok) return null;
  const hash = await sha256Hex(rawTok);
  const sess = await env.DB.prepare("SELECT token_hash, user_id, expires_at FROM sessions WHERE token_hash = ?")
    .bind(hash)
    .first();
  if (!sess) return null;
  if (new Date(sess.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash).run().catch(() => {});
    return null;
  }
  const user = await env.DB.prepare(
    "SELECT id, username, email, email_verified, balance_micros, used_micros, created_at, last_login_at FROM users WHERE id = ?"
  )
    .bind(sess.user_id)
    .first();
  return user ? { user, tokenHash: hash } : null;
}

async function createSession(env, userId) {
  const rawTok = "sgs_" + randomHex(24);
  const hash = await sha256Hex(rawTok);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(hash, userId, expires, now.toISOString())
    .run();
  return { token: rawTok, expires_at: expires };
}

async function createKeyForUser(env, userId, name) {
  const cleanName = String(name || "Default Key").trim().slice(0, 48) || "Default Key";
  const id = "key_" + randomHex(8);
  const rawKey = "sk-sage-" + randomHex(20);
  const keyHash = await sha256Hex(rawKey);
  const keyPrefix = rawKey.slice(0, 12) + "****" + rawKey.slice(-4);
  const now = new Date().toISOString();

  await env.DB.prepare(
    "INSERT INTO api_keys (id, name, key_hash, key_prefix, balance_micros, used_micros, prompt_tokens_total, completion_tokens_total, request_count, enabled, created_at, user_id) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 1, ?, ?)"
  )
    .bind(id, cleanName, keyHash, keyPrefix, now, userId)
    .run();

  return { id, name: cleanName, api_key: rawKey, key_prefix: keyPrefix, enabled: true, created_at: now };
}

function formatUserOut(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email || (EMAIL_RE.test(String(user.username || "")) ? user.username : null),
    email_verified: Boolean(user.email_verified),
    balance_micros: Number(user.balance_micros || 0),
    balance_usd: microsToUsdStr(user.balance_micros),
    used_micros: Number(user.used_micros || 0),
    used_usd: microsToUsdStr(user.used_micros),
    created_at: user.created_at,
    last_login_at: user.last_login_at,
  };
}

// =========================================================================
// 1. Account Registration (Email OTP), Login, Password Reset & Multi-Key (/v1/auth/*)
// =========================================================================
export async function handleAuthRoutes({ request, env, path, origin }) {
  if (!env?.DB) return apiErr("Database unavailable", "server_error", "db_unavailable", 503);

  // POST /v1/auth/send-code { email, purpose?: "register" | "reset", lang?: "zh" | "en" }
  if (path === "/v1/auth/send-code" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const email = normalizeEmail(body?.email);
    if (!email) {
      return apiErr("Please provide a valid email address.", "invalid_request_error", "invalid_email", 400);
    }
    const purpose = body?.purpose === "reset" ? "reset" : "register";
    const lang = String(body?.lang || "zh").slice(0, 10);

    const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ? OR username = ?")
      .bind(email, email)
      .first();
    if (purpose === "register" && existing) {
      return apiErr("This email is already registered. Please sign in instead.", "invalid_request_error", "email_taken", 409);
    }
    if (purpose === "reset" && !existing) {
      return apiErr("No account found for this email address.", "invalid_request_error", "email_not_found", 404);
    }

    const nowMs = Date.now();
    const ip = getClientIp(request);
    const lastRow = await env.DB.prepare(
      "SELECT created_at FROM email_verifications WHERE email = ? ORDER BY created_at DESC LIMIT 1"
    )
      .bind(email)
      .first();
    if (lastRow) {
      const elapsed = nowMs - new Date(lastRow.created_at).getTime();
      if (elapsed >= 0 && elapsed < OTP_COOLDOWN_MS) {
        const retrySec = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000));
        return jsonRes({
          error: {
            message: `Please wait ${retrySec}s before requesting another verification code.`,
            type: "rate_limit_error",
            code: "cooldown_active",
            retry_after_sec: retrySec,
          },
        }, 429);
      }
    }

    const hourAgoIso = new Date(nowMs - 3600 * 1000).toISOString();
    const emailCntRow = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM email_verifications WHERE email = ? AND created_at > ?"
    )
      .bind(email, hourAgoIso)
      .first();
    if (Number(emailCntRow?.cnt || 0) >= OTP_EMAIL_HOURLY_LIMIT) {
      return apiErr("Too many verification emails sent to this address. Try again in 1 hour.", "rate_limit_error", "email_rate_limit", 429);
    }
    if (ip) {
      const ipCntRow = await env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM email_verifications WHERE ip = ? AND created_at > ?"
      )
        .bind(ip, hourAgoIso)
        .first();
      if (Number(ipCntRow?.cnt || 0) >= OTP_IP_HOURLY_LIMIT) {
        return apiErr("Too many verification requests from this IP. Try again later.", "rate_limit_error", "ip_rate_limit", 429);
      }
    }

    const code = generateSixDigitCode();
    const sent = await sendVerificationEmail(env, { to: email, code, purpose, lang });
    if (!sent.ok) {
      return apiErr(
        sent.error || "Failed to send verification email",
        "server_error",
        sent.notConfigured ? "email_provider_not_configured" : "email_send_failed",
        503
      );
    }

    const id = "ev_" + randomHex(8);
    const codeHash = await hashOtp(email, purpose, code);
    const nowIso = new Date(nowMs).toISOString();
    const expiresIso = new Date(nowMs + OTP_TTL_MS).toISOString();
    await env.DB.prepare(
      "INSERT INTO email_verifications (id, email, purpose, code_hash, ip, attempts, used, expires_at, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)"
    )
      .bind(id, email, purpose, codeHash, ip, expiresIso, nowIso)
      .run();

    return jsonRes({
      ok: true,
      email,
      purpose,
      expires_in_sec: Math.floor(OTP_TTL_MS / 1000),
      cooldown_sec: Math.floor(OTP_COOLDOWN_MS / 1000),
      provider: sent.provider,
    });
  }

  // POST /v1/auth/register { username?, email, code, password, cf_turnstile_response }
  if (path === "/v1/auth/register" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const email = normalizeEmail(body?.email || body?.username);
    const rawUser = body?.username ? String(body.username).trim() : "";
    const username = rawUser && rawUser.toLowerCase() !== email
      ? normalizeUsername(rawUser)
      : email;
    const password = String(body?.password || "");
    const code = String(body?.code || "").trim();
    const turnstileToken = String(
      body?.["cf-turnstile-response"] || body?.cf_turnstile_response || body?.turnstile_token || ""
    ).trim();

    if (!email) {
      return apiErr("Please provide a valid email address.", "invalid_request_error", "invalid_email", 400);
    }
    if (!username) {
      return apiErr("Username must be 3-32 chars (letters, numbers, ., _, -, or CJK).", "invalid_request_error", "invalid_username", 400);
    }
    if (password.length < 8 || password.length > 128) {
      return apiErr("Password must be 8-128 characters.", "invalid_request_error", "invalid_password", 400);
    }
    if (!/^\d{6}$/.test(code)) {
      return apiErr("Enter the 6-digit verification code sent to your email.", "invalid_request_error", "invalid_code_format", 400);
    }

    const existingUser = await env.DB.prepare("SELECT id FROM users WHERE username = ?")
      .bind(username)
      .first();
    if (existingUser) {
      return apiErr("Username is already taken. Please choose another one.", "invalid_request_error", "username_taken", 409);
    }
    const existingEmail = await env.DB.prepare("SELECT id FROM users WHERE email = ? OR username = ?")
      .bind(email, email)
      .first();
    if (existingEmail) {
      return apiErr("This email is already registered. Please sign in instead.", "invalid_request_error", "email_taken", 409);
    }

    const tsCheck = await verifyTurnstileToken(env, request, turnstileToken, "signup");
    if (!tsCheck.ok) {
      return apiErr(tsCheck.message, "invalid_request_error", tsCheck.code, tsCheck.status);
    }

    const verified = await verifyAndConsumeEmailCode(env, email, "register", code);
    if (!verified.ok) {
      return apiErr(verified.message, "invalid_request_error", verified.code, verified.status);
    }

    const userId = "usr_" + randomHex(8);
    const pwHash = await hashPassword(password);
    const now = new Date().toISOString();
    try {
      await env.DB.prepare(
        "INSERT INTO users (id, username, email, email_verified, password_hash, balance_micros, used_micros, created_at, last_login_at) VALUES (?, ?, ?, 1, ?, 0, 0, ?, ?)"
      )
        .bind(userId, username, email, pwHash, now, now)
        .run();
    } catch {
      return apiErr("Username or email is already registered.", "invalid_request_error", "account_exists", 409);
    }

    const sess = await createSession(env, userId);
    const defaultKey = await createKeyForUser(env, userId, "Default Key");
    return jsonRes({
      ok: true,
      session_token: sess.token,
      expires_at: sess.expires_at,
      user: formatUserOut({ id: userId, username, email, email_verified: 1, balance_micros: 0, used_micros: 0, created_at: now, last_login_at: now }),
      default_key: { ...defaultKey, base_url: `${origin}/v1`, anthropic_base_url: origin },
    }, 201);
  }

  // POST /v1/auth/reset-password { email, code, new_password }
  if (path === "/v1/auth/reset-password" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const email = normalizeEmail(body?.email);
    const newPassword = String(body?.new_password || body?.password || "");
    const code = String(body?.code || "").trim();
    if (!email) {
      return apiErr("Please provide a valid email address.", "invalid_request_error", "invalid_email", 400);
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return apiErr("New password must be 6-128 characters", "invalid_request_error", "invalid_password", 400);
    }

    const user = await env.DB.prepare(
      "SELECT id, username, email, email_verified, balance_micros, used_micros, created_at, last_login_at FROM users WHERE email = ? OR username = ?"
    )
      .bind(email, email)
      .first();
    if (!user) {
      return apiErr("No account found for this email address.", "invalid_request_error", "email_not_found", 404);
    }

    const verified = await verifyAndConsumeEmailCode(env, email, "reset", code);
    if (!verified.ok) {
      return apiErr(verified.message, "invalid_request_error", verified.code, verified.status);
    }

    const pwHash = await hashPassword(newPassword);
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE users SET password_hash = ?, email = ?, email_verified = 1, last_login_at = ? WHERE id = ?")
      .bind(pwHash, email, now, user.id)
      .run();
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id).run();
    const sess = await createSession(env, user.id);

    return jsonRes({
      ok: true,
      session_token: sess.token,
      expires_at: sess.expires_at,
      user: formatUserOut({ ...user, email, email_verified: 1, last_login_at: now }),
    });
  }

  // POST /v1/auth/login { email, username, password }
  if (path === "/v1/auth/login" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const identifier = String(body?.email || body?.username || "").trim().toLowerCase();
    const password = String(body?.password || "");
    if (!identifier || !password) {
      return apiErr("Provide email and password", "invalid_request_error", "missing_credentials", 400);
    }

    const user = await env.DB.prepare(
      "SELECT id, username, email, email_verified, password_hash, balance_micros, used_micros, created_at, last_login_at FROM users WHERE email = ? OR username = ?"
    )
      .bind(identifier, identifier)
      .first();
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return apiErr("Invalid email or password", "authentication_error", "invalid_credentials", 401);
    }

    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now, user.id).run();
    const sess = await createSession(env, user.id);
    const keysRes = await env.DB.prepare(
      "SELECT id, name, key_prefix, used_micros, prompt_tokens_total, completion_tokens_total, request_count, enabled, created_at, last_used_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC"
    )
      .bind(user.id)
      .all();

    return jsonRes({
      ok: true,
      session_token: sess.token,
      expires_at: sess.expires_at,
      user: formatUserOut({ ...user, last_login_at: now }),
      keys: (keysRes?.results || []).map((k) => ({
        ...k,
        enabled: k.enabled === 1,
        used_usd: microsToUsdStr(k.used_micros),
        total_tokens: Number(k.prompt_tokens_total || 0) + Number(k.completion_tokens_total || 0),
      })),
    });
  }

  // Authenticated session routes
  const authCtx = await lookupSessionUser(env, request);
  if (!authCtx) {
    return apiErr("Missing or expired session token. Please sign in.", "authentication_error", "unauthorized", 401);
  }
  const { user, tokenHash } = authCtx;

  if (path === "/v1/auth/logout" && request.method === "POST") {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return jsonRes({ ok: true });
  }

  if (path === "/v1/auth/me" && request.method === "GET") {
    const keysRes = await env.DB.prepare(
      "SELECT id, name, key_prefix, used_micros, prompt_tokens_total, completion_tokens_total, request_count, enabled, created_at, last_used_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC"
    )
      .bind(user.id)
      .all();
    const userKeys = keysRes?.results || [];
    const logsRes = await env.DB.prepare(
      "SELECT u.id, u.key_id, u.endpoint, u.model, u.prompt_tokens, u.completion_tokens, u.total_tokens, u.cost_micros, u.latency_ms, u.status, u.created_at FROM usage_logs u INNER JOIN api_keys k ON u.key_id = k.id WHERE k.user_id = ? ORDER BY u.id DESC LIMIT 40"
    )
      .bind(user.id)
      .all();
    const topupsRes = await env.DB.prepare(
      "SELECT tx_hash, key_id, from_address, amount_micros, method, created_at FROM topups WHERE user_id = ? OR key_id IN (SELECT id FROM api_keys WHERE user_id = ?) ORDER BY created_at DESC LIMIT 25"
    )
      .bind(user.id, user.id)
      .all();

    return jsonRes({
      ok: true,
      user: formatUserOut(user),
      keys: userKeys.map((k) => ({
        ...k,
        enabled: k.enabled === 1,
        balance_micros: Number(user.balance_micros || 0),
        balance_usd: microsToUsdStr(user.balance_micros),
        used_usd: microsToUsdStr(k.used_micros),
        total_tokens: Number(k.prompt_tokens_total || 0) + Number(k.completion_tokens_total || 0),
      })),
      usage_logs: (logsRes?.results || []).map((l) => ({ ...l, cost_usd: microsToUsdStr(l.cost_micros) })),
      topups: (topupsRes?.results || []).map((t) => ({ ...t, amount_usd: microsToUsdStr(t.amount_micros) })),
    });
  }

  if (path === "/v1/auth/keys/create" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const created = await createKeyForUser(env, user.id, body?.name || "API Key");
    return jsonRes({
      ok: true,
      ...created,
      balance_micros: Number(user.balance_micros || 0),
      balance_usd: microsToUsdStr(user.balance_micros),
      used_usd: "0.000000",
      base_url: `${origin}/v1`,
      anthropic_base_url: origin,
    }, 201);
  }

  if (path === "/v1/auth/keys/update" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const keyId = String(body?.key_id || "").trim();
    if (!keyId) return apiErr("Provide key_id", "invalid_request_error", "missing_key_id", 400);
    const existing = await env.DB.prepare("SELECT id, name, enabled FROM api_keys WHERE id = ? AND user_id = ?")
      .bind(keyId, user.id)
      .first();
    if (!existing) return apiErr("Key not found in your account", "invalid_request_error", "not_found", 404);
    const nextName = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 48) : existing.name;
    const nextEnabled = typeof body.enabled === "boolean" ? (body.enabled ? 1 : 0) : existing.enabled;
    await env.DB.prepare("UPDATE api_keys SET name = ?, enabled = ? WHERE id = ? AND user_id = ?")
      .bind(nextName, nextEnabled, keyId, user.id)
      .run();
    return jsonRes({ ok: true, id: keyId, name: nextName, enabled: nextEnabled === 1 });
  }

  if (path === "/v1/auth/keys/delete" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const keyId = String(body?.key_id || "").trim();
    if (!keyId) return apiErr("Provide key_id", "invalid_request_error", "missing_key_id", 400);
    await env.DB.prepare("DELETE FROM api_keys WHERE id = ? AND user_id = ?").bind(keyId, user.id).run();
    return jsonRes({ ok: true, deleted: keyId });
  }

  if (path === "/v1/auth/keys/claim" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const rawKey = String(body?.api_key || "").trim();
    if (!rawKey.startsWith("sk-sage-")) return apiErr("Provide a valid sk-sage-... key", "invalid_request_error", "invalid_key", 400);
    const hash = await sha256Hex(rawKey);
    const row = await env.DB.prepare("SELECT id, balance_micros, user_id FROM api_keys WHERE key_hash = ?").bind(hash).first();
    if (!row) return apiErr("API key not found", "invalid_request_error", "not_found", 404);
    if (row.user_id && row.user_id !== user.id) {
      return apiErr("This API key already belongs to another account", "invalid_request_error", "already_claimed", 409);
    }
    if (!row.user_id) {
      const migrateBal = Math.max(0, Number(row.balance_micros || 0));
      const claimRes = await env.DB.prepare(
        "UPDATE api_keys SET user_id = ?, balance_micros = 0 WHERE id = ? AND user_id IS NULL"
      )
        .bind(user.id, row.id)
        .run();
      const changes = Number(claimRes?.meta?.changes ?? (claimRes?.success ? 1 : 0));
      if (changes > 0 && migrateBal > 0) {
        await env.DB.prepare("UPDATE users SET balance_micros = balance_micros + ? WHERE id = ?")
          .bind(migrateBal, user.id)
          .run();
      }
      const updatedUser = await env.DB.prepare("SELECT balance_micros FROM users WHERE id = ?").bind(user.id).first();
      return jsonRes({
        ok: true,
        claimed_key_id: row.id,
        merged_balance_usd: microsToUsdStr(migrateBal),
        new_account_balance_usd: microsToUsdStr(updatedUser?.balance_micros ?? Number(user.balance_micros || 0) + migrateBal),
      });
    }
    return jsonRes({ ok: true, claimed_key_id: row.id, merged_balance_usd: "0.000000", new_account_balance_usd: microsToUsdStr(user.balance_micros) });
  }

  return apiErr("Unknown /v1/auth route", "invalid_request_error", "not_found", 404);
}

// --- Shared Credit Target Resolver (Logged-In Session OR Standalone sk-sage-... Key) ---
async function resolveCreditTarget(env, request) {
  const sessCtx = await lookupSessionUser(env, request);
  if (sessCtx) {
    return {
      kind: "user",
      userId: sessCtx.user.id,
      keyId: `user:${sessCtx.user.id}`,
      balanceMicros: Number(sessCtx.user.balance_micros || 0),
    };
  }
  const rawKey = extractBearerKey(request);
  if (rawKey) {
    const keyRow = await lookupApiKey(env, rawKey);
    if (!keyRow) return null;
    return {
      kind: keyRow.user_id ? "user" : "key",
      userId: keyRow.user_id || null,
      keyId: keyRow.id,
      balanceMicros: Number(keyRow.balance_micros || 0),
    };
  }
  return null;
}

async function applyCredit(env, target, amountMicros) {
  if (target.userId) {
    await env.DB.prepare("UPDATE users SET balance_micros = balance_micros + ? WHERE id = ?")
      .bind(amountMicros, target.userId)
      .run();
    const u = await env.DB.prepare("SELECT balance_micros FROM users WHERE id = ?").bind(target.userId).first();
    return Number(u?.balance_micros ?? target.balanceMicros + amountMicros);
  }
  await env.DB.prepare("UPDATE api_keys SET balance_micros = balance_micros + ? WHERE id = ?")
    .bind(amountMicros, target.keyId)
    .run();
  const k = await env.DB.prepare("SELECT balance_micros FROM api_keys WHERE id = ?").bind(target.keyId).first();
  return Number(k?.balance_micros ?? target.balanceMicros + amountMicros);
}

// =========================================================================
// 2. Solana Mainnet USDC Automated Self-Service Top-Up (/v1/keys/topup-solana)
// =========================================================================
export async function verifySolanaUsdcDeposit({ signature, payToSolana, rpcFetcher = fetch }) {
  const cleanSig = String(signature || "").trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,96}$/.test(cleanSig)) {
    throw new Error("Invalid Solana transaction signature (Base58, 64-96 chars)");
  }
  const targetOwner = String(payToSolana || "").trim();
  if (!targetOwner) throw new Error("PAY_TO_SOLANA receiver is not configured");

  let tx = null;
  let lastErr = null;
  for (const rpcUrl of SOLANA_RPCS) {
    try {
      const r = await rpcFetcher(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: [cleanSig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) { lastErr = `HTTP ${r.status}`; continue; }
      const j = await r.json();
      if (j?.result) { tx = j.result; break; }
      lastErr = j?.error?.message || "Transaction not found or not confirmed yet";
    } catch (e) {
      lastErr = e.message;
    }
  }
  if (!tx) throw new Error(`Solana transaction not found yet (${lastErr || "try again in 5s"})`);
  if (!tx.meta || tx.meta.err !== null) {
    throw new Error("Solana transaction failed on-chain");
  }
  const blockTime = Number(tx.blockTime || 0);
  if (blockTime > 0 && blockTime < TOPUP_CUTOFF_UNIX) {
    throw new Error("Transaction predates gateway launch and cannot be credited");
  }

  const preMap = new Map();
  for (const b of tx.meta.preTokenBalances || []) {
    if (b?.mint === SOLANA_USDC_MINT && b?.owner === targetOwner) {
      const amt = BigInt(b?.uiTokenAmount?.amount || "0");
      preMap.set(b.accountIndex, amt);
    }
  }
  let postSum = 0n;
  let preSum = 0n;
  const seenIdx = new Set();
  for (const b of tx.meta.postTokenBalances || []) {
    if (b?.mint === SOLANA_USDC_MINT && b?.owner === targetOwner) {
      const amt = BigInt(b?.uiTokenAmount?.amount || "0");
      postSum += amt;
      preSum += preMap.get(b.accountIndex) || 0n;
      seenIdx.add(b.accountIndex);
    }
  }
  for (const [idx, amt] of preMap.entries()) {
    if (!seenIdx.has(idx)) preSum += amt;
  }

  const netAtomic = postSum - preSum;
  if (netAtomic <= 0n) {
    throw new Error(`No incoming Solana USDC transfer to ${targetOwner} found in this transaction`);
  }
  if (netAtomic < BigInt(MIN_TOPUP_MICROS)) {
    throw new Error("Deposit below minimum $0.10 USDC");
  }
  if (netAtomic > BigInt(MAX_TOPUP_MICROS)) {
    throw new Error("Deposit exceeds single-tx automated cap of $100.00 USDC");
  }

  const accountKeys = tx?.transaction?.message?.accountKeys || [];
  const firstSigner = typeof accountKeys[0] === "string" ? accountKeys[0] : (accountKeys[0]?.pubkey || null);

  return {
    signature: cleanSig,
    fromAddress: firstSigner,
    amountMicros: Number(netAtomic),
    blockTime,
  };
}

export async function handleTopupSolana({ request, env }) {
  if (!env?.DB) return apiErr("Database unavailable", "server_error", "db_unavailable", 503);
  if (request.method !== "POST") return apiErr("Use POST", "invalid_request_error", "method_not_allowed", 405);

  const target = await resolveCreditTarget(env, request);
  if (!target) {
    return apiErr("Sign in or pass Authorization: Bearer sk-sage-... to credit Solana USDC", "authentication_error", "unauthorized", 401);
  }

  let body = {};
  try { body = await request.json(); } catch {}
  const sig = String(body?.signature || body?.tx_signature || body?.tx_hash || "").trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,96}$/.test(sig)) {
    return apiErr("Provide a valid Solana Mainnet transaction signature", "invalid_request_error", "invalid_signature", 400);
  }

  const replayKey = "sol:" + sig;
  const existing = await env.DB.prepare("SELECT tx_hash FROM topups WHERE tx_hash = ?").bind(replayKey).first();
  if (existing) {
    return apiErr("This Solana transaction signature has already been credited", "invalid_request_error", "tx_already_credited", 409);
  }

  let deposit;
  try {
    deposit = await verifySolanaUsdcDeposit({ signature: sig, payToSolana: env.PAY_TO_SOLANA });
  } catch (e) {
    return apiErr(e.message || "Solana deposit verification failed", "invalid_request_error", "deposit_verify_failed", 400);
  }

  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      "INSERT INTO topups (tx_hash, key_id, from_address, amount_micros, method, created_at, user_id) VALUES (?, ?, ?, ?, 'solana_usdc', ?, ?)"
    )
      .bind(replayKey, target.keyId, deposit.fromAddress, deposit.amountMicros, now, target.userId)
      .run();
  } catch {
    return apiErr("This Solana transaction signature has already been credited", "invalid_request_error", "tx_already_credited", 409);
  }

  const newBal = await applyCredit(env, target, deposit.amountMicros);
  return jsonRes({
    ok: true,
    network: "solana:mainnet",
    credited_usd: microsToUsdStr(deposit.amountMicros),
    credited_micros: deposit.amountMicros,
    new_balance_usd: microsToUsdStr(newBal),
    signature: deposit.signature,
    from_address: deposit.fromAddress,
  });
}

// =========================================================================
// 3. Redeem Codes (/v1/keys/redeem) + Admin Generator (/v1/admin/codes/*)
// =========================================================================
function generateReadableCode() {
  const bytes = randomBytes(12);
  let chars = "";
  for (let i = 0; i < 12; i++) {
    chars += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `SAGE-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function isAdminAuthorized(request, env) {
  const expected = String(env?.ADMIN_SECRET || "").trim();
  if (!expected) return false;
  const xAdm = (request.headers.get("x-admin-secret") || "").trim();
  if (xAdm && timingSafeEqualStr(xAdm, expected)) return true;
  const auth = request.headers.get("authorization") || "";
  if (/^Bearer\s+/i.test(auth)) {
    const tok = auth.replace(/^Bearer\s+/i, "").trim();
    if (timingSafeEqualStr(tok, expected)) return true;
  }
  return false;
}

export async function handleAdminRoutes({ request, env, path }) {
  if (!env?.DB) return apiErr("Database unavailable", "server_error", "db_unavailable", 503);
  if (!isAdminAuthorized(request, env)) {
    return apiErr("Unauthorized admin request", "authentication_error", "invalid_admin_secret", 401);
  }

  // POST /v1/admin/codes/create { amount_usd, count?, note? }
  if (path === "/v1/admin/codes/create" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const amountUsd = Number(body?.amount_usd);
    const count = Math.min(Math.max(Math.round(Number(body?.count) || 1), 1), 50);
    const note = String(body?.note || "").trim().slice(0, 80);
    if (!Number.isFinite(amountUsd) || amountUsd < 0.1 || amountUsd > 500) {
      return apiErr("amount_usd must be between 0.10 and 500.00", "invalid_request_error", "invalid_amount", 400);
    }
    const amountMicros = Math.round(amountUsd * 1_000_000);
    const now = new Date().toISOString();
    const created = [];

    for (let i = 0; i < count; i++) {
      const code = generateReadableCode();
      const hash = await sha256Hex(code);
      const prefix = code.slice(0, 10) + "****-" + code.slice(-4);
      await env.DB.prepare(
        "INSERT INTO redeem_codes (code_hash, code_prefix, amount_micros, note, created_at) VALUES (?, ?, ?, ?, ?)"
      )
        .bind(hash, prefix, amountMicros, note || null, now)
        .run();
      created.push({ code, code_prefix: prefix, amount_usd: microsToUsdStr(amountMicros) });
    }

    return jsonRes({
      ok: true,
      count: created.length,
      unit_amount_usd: microsToUsdStr(amountMicros),
      total_amount_usd: microsToUsdStr(amountMicros * created.length),
      note: note || null,
      codes: created,
    }, 201);
  }

  // GET /v1/admin/codes/list
  if (path === "/v1/admin/codes/list" && request.method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT code_prefix, amount_micros, note, redeemed_by_key_id, redeemed_by_user_id, redeemed_at, created_at FROM redeem_codes ORDER BY created_at DESC LIMIT 50"
    ).all();
    return jsonRes({
      ok: true,
      codes: (rows?.results || []).map((r) => ({
        code_prefix: r.code_prefix,
        amount_usd: microsToUsdStr(r.amount_micros),
        note: r.note,
        redeemed: Boolean(r.redeemed_at),
        redeemed_at: r.redeemed_at,
        redeemed_by: r.redeemed_by_user_id || r.redeemed_by_key_id || null,
        created_at: r.created_at,
      })),
    });
  }

  // POST /v1/admin/codes/revoke { code_prefix }
  if (path === "/v1/admin/codes/revoke" && request.method === "POST") {
    let body = {};
    try { body = await request.json(); } catch {}
    const prefix = String(body?.code_prefix || "").trim();
    if (!prefix) return apiErr("Provide code_prefix", "invalid_request_error", "missing_prefix", 400);
    const res = await env.DB.prepare("DELETE FROM redeem_codes WHERE code_prefix = ? AND redeemed_at IS NULL")
      .bind(prefix)
      .run();
    const deleted = Number(res?.meta?.changes ?? (res?.success ? 1 : 0));
    return jsonRes({ ok: true, revoked: deleted > 0, code_prefix: prefix });
  }

  return apiErr("Unknown /v1/admin route", "invalid_request_error", "not_found", 404);
}

export async function handleRedeemCode({ request, env }) {
  if (!env?.DB) return apiErr("Database unavailable", "server_error", "db_unavailable", 503);
  if (request.method !== "POST") return apiErr("Use POST", "invalid_request_error", "method_not_allowed", 405);

  const target = await resolveCreditTarget(env, request);
  if (!target) {
    return apiErr("Sign in or pass Authorization: Bearer sk-sage-... to redeem a code", "authentication_error", "unauthorized", 401);
  }

  let body = {};
  try { body = await request.json(); } catch {}
  const rawCode = String(body?.code || "").trim().toUpperCase();
  if (!/^SAGE-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(rawCode)) {
    return apiErr("Invalid redeem code format (expected SAGE-XXXX-XXXX-XXXX)", "invalid_request_error", "invalid_code_format", 400);
  }

  const hash = await sha256Hex(rawCode);
  const row = await env.DB.prepare(
    "SELECT code_hash, code_prefix, amount_micros, redeemed_at FROM redeem_codes WHERE code_hash = ?"
  )
    .bind(hash)
    .first();
  if (!row) {
    return apiErr("Redeem code not found", "invalid_request_error", "code_not_found", 404);
  }
  if (row.redeemed_at) {
    return apiErr("This redeem code has already been used", "invalid_request_error", "code_already_redeemed", 409);
  }

  const now = new Date().toISOString();
  // Atomic single-use redemption: prevents concurrent race double-credit!
  const upd = await env.DB.prepare(
    "UPDATE redeem_codes SET redeemed_by_key_id = ?, redeemed_by_user_id = ?, redeemed_at = ? WHERE code_hash = ? AND redeemed_at IS NULL"
  )
    .bind(target.keyId, target.userId, now, hash)
    .run();
  const changes = Number(upd?.meta?.changes ?? (upd?.success ? 1 : 0));
  if (changes !== 1) {
    return apiErr("This redeem code has already been used", "invalid_request_error", "code_already_redeemed", 409);
  }

  const amountMicros = Number(row.amount_micros || 0);
  await env.DB.prepare(
    "INSERT INTO topups (tx_hash, key_id, from_address, amount_micros, method, created_at, user_id) VALUES (?, ?, ?, ?, 'redeem_code', ?, ?)"
  )
    .bind("rc:" + hash.slice(0, 32), target.keyId, row.code_prefix, amountMicros, now, target.userId)
    .run();

  const newBal = await applyCredit(env, target, amountMicros);
  return jsonRes({
    ok: true,
    code_prefix: row.code_prefix,
    credited_usd: microsToUsdStr(amountMicros),
    credited_micros: amountMicros,
    new_balance_usd: microsToUsdStr(newBal),
  });
}

// =========================================================================
// 4. Native Anthropic Messages API (/v1/messages & /v1/messages/count_tokens)
//    Compatible with Claude Code (ANTHROPIC_BASE_URL) & Anthropic SDKs!
// =========================================================================
const ANTHROPIC_MODEL_ALIASES = {
  "claude-sonnet-4-5": "claude-sonnet-5-5",
  "claude-sonnet-4-5-20250929": "claude-sonnet-5-5",
  "claude-sonnet-4-20250514": "claude-sonnet-5-5",
  "claude-3-7-sonnet-20250219": "claude-sonnet-5-5",
  "claude-3-7-sonnet-latest": "claude-sonnet-5-5",
  "claude-3-5-sonnet-20241022": "claude-sonnet-5-5",
  "claude-3-5-sonnet-latest": "claude-sonnet-5-5",
  "claude-opus-4-5": "claude-opus-5-5",
  "claude-opus-4-1": "claude-opus-5-5",
  "claude-opus-4-20250514": "claude-opus-5-5",
  "claude-haiku-4-5": "claude-haiku-5-5",
  "claude-haiku-4-5-20251001": "claude-haiku-5-5",
  "claude-3-5-haiku-20241022": "claude-haiku-5-5",
  "claude-3-5-haiku-latest": "claude-haiku-5-5",
};

function resolveAnthropicModel(requested) {
  const clean = String(requested || "").trim().toLowerCase();
  if (!clean) return resolveTokenModel("claude-sonnet-5-5");
  const direct = resolveTokenModel(clean);
  if (direct && direct.group === "claude-ccmax") return direct;
  const mapped = ANTHROPIC_MODEL_ALIASES[clean];
  if (mapped) return resolveTokenModel(mapped);
  // Fuzzy match claude-* variants (e.g. dated suffixes)
  if (clean.includes("fable-5-2")) return resolveTokenModel("claude-fable-5-2");
  if (clean.includes("fable-5-1")) return resolveTokenModel("claude-fable-5-1");
  if (clean.includes("fable")) return resolveTokenModel("claude-fable-5");
  if (clean.includes("opus")) return resolveTokenModel("claude-opus-5-5");
  if (clean.includes("haiku")) return resolveTokenModel("claude-haiku-5-5");
  if (clean.includes("sonnet")) return resolveTokenModel("claude-sonnet-5-5");
  return null;
}

function flattenAnthropicContent(val) {
  if (typeof val === "string") return val;
  if (Array.isArray(val)) {
    return val
      .map((b) => {
        if (typeof b === "string") return b;
        if (b?.type === "text") return b.text || "";
        if (b?.type === "tool_result") return flattenAnthropicContent(b.content);
        if (b?.type === "tool_use") return JSON.stringify(b.input || {});
        if (b?.type === "image") return "[image]";
        return "";
      })
      .join("\n");
  }
  return "";
}

function estimateAnthropicInputTokens(body) {
  let chars = flattenAnthropicContent(body?.system || "").length;
  let images = 0;
  for (const m of Array.isArray(body?.messages) ? body.messages : []) {
    chars += flattenAnthropicContent(m?.content).length;
    if (Array.isArray(m?.content)) {
      for (const b of m.content) if (b?.type === "image") images++;
    }
  }
  if (Array.isArray(body?.tools)) chars += JSON.stringify(body.tools).length;
  return Math.ceil(estimateTokensFromText("a".repeat(Math.min(chars, 400_000))) * 1.25) + images * 1500 + 128;
}

function computeAnthropicUsageMicros(modelCfg, usage) {
  const baseIn = Number(usage?.input_tokens || 0);
  const cacheWrite = Number(usage?.cache_creation_input_tokens || 0);
  const cacheRead = Number(usage?.cache_read_input_tokens || 0);
  const out = Number(usage?.output_tokens || 0);
  // Charge standard input + 1.25x cache write + 0.15x cache read to protect upstream margin
  const effectivePrompt = Math.max(1, Math.round(baseIn + cacheWrite * 1.25 + cacheRead * 0.15));
  const effectiveOut = Math.max(1, Math.round(out));
  return {
    promptTokens: baseIn + cacheWrite + cacheRead,
    completionTokens: effectiveOut,
    costMicros: computeTokenCostMicros(modelCfg, effectivePrompt, effectiveOut),
  };
}

export async function handleAnthropicCountTokens({ request, env }) {
  if (!env?.DB) return anthropicErr("Database unavailable", "api_error", 503);
  const rawKey = extractBearerKey(request);
  if (!rawKey) return anthropicErr("Missing x-api-key or Authorization: Bearer sk-sage-...", "authentication_error", 401);
  const keyRow = await lookupApiKey(env, rawKey);
  if (!keyRow || keyRow.enabled !== 1) return anthropicErr("Invalid or disabled API key", "authentication_error", 401);
  let body = {};
  try { body = await request.json(); } catch {}
  return jsonRes({ input_tokens: estimateAnthropicInputTokens(body) });
}

export async function handleAnthropicMessages({ request, env, ctx = null }) {
  if (!env?.DB) return anthropicErr("Database unavailable", "api_error", 503);
  if (request.method !== "POST") return anthropicErr("Use POST /v1/messages", "invalid_request_error", 405);

  const rawKey = extractBearerKey(request);
  if (!rawKey) {
    return anthropicErr("Missing API key. Pass x-api-key: sk-sage-... or Authorization: Bearer sk-sage-...", "authentication_error", 401);
  }
  const keyRow = await lookupApiKey(env, rawKey);
  if (!keyRow) return anthropicErr("Invalid API key", "authentication_error", 401);
  if (keyRow.enabled !== 1) return anthropicErr("This API key is currently disabled", "authentication_error", 403);

  let body;
  try {
    body = await request.json();
  } catch {
    return anthropicErr("Request body must be valid JSON", "invalid_request_error", 400);
  }

  const modelCfg = resolveAnthropicModel(body?.model);
  if (!modelCfg || !isModelEnabled(modelCfg, env)) {
    return anthropicErr(
      `Unsupported or unavailable Anthropic model '${body?.model}'. Supported: claude-sonnet-5-5, claude-opus-5-5, claude-haiku-5-5, claude-fable-5-1, etc.`,
      "invalid_request_error",
      400
    );
  }

  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    return anthropicErr("Provide non-empty 'messages' array", "invalid_request_error", 400);
  }

  const upstreamKey = (env[modelCfg.secretEnv] || "").trim();
  if (!upstreamKey) return anthropicErr("Claude route temporarily unavailable", "api_error", 503);

  const worstInputTokens = estimateAnthropicInputTokens(body);
  const requestedMax = Math.min(Math.max(Math.round(Number(body?.max_tokens) || 2048), 16), 16384);
  const inputHoldMicros = Math.ceil((worstInputTokens * modelCfg.inputMicrosPer1M) / 1_000_000);
  const remainingForOutput = keyRow.balance_micros - inputHoldMicros;
  const minRequired = computeTokenCostMicros(modelCfg, worstInputTokens, 64);

  if (remainingForOutput <= 0 || keyRow.balance_micros < minRequired) {
    return anthropicErr(
      `Insufficient balance ($${microsToUsdStr(keyRow.balance_micros)}) for ${modelCfg.id}. Need at least $${microsToUsdStr(minRequired)}. Top up Base/Solana USDC or redeem a code.`,
      "rate_limit_error",
      402
    );
  }

  const affordableOut = Math.floor((remainingForOutput * 1_000_000) / Math.max(1, modelCfg.outputMicrosPer1M));
  if (affordableOut < 64) {
    return anthropicErr(`Insufficient balance ($${microsToUsdStr(keyRow.balance_micros)}) for output reserve.`, "rate_limit_error", 402);
  }
  const effectiveMaxTokens = Math.min(requestedMax, affordableOut);
  const holdMicros = Math.min(
    keyRow.balance_micros,
    computeTokenCostMicros(modelCfg, worstInputTokens, effectiveMaxTokens)
  );

  const reserved = await reserveKeyBalance(env, keyRow, holdMicros);
  if (!reserved) {
    return anthropicErr("Insufficient available balance (concurrent request hold active).", "rate_limit_error", 402);
  }

  // Strip non-default temperature/top_p that CCMAX rejects
  const upstreamBody = { ...body, model: modelCfg.upstreamModel, max_tokens: effectiveMaxTokens };
  delete upstreamBody.temperature;
  delete upstreamBody.top_p;

  const primaryRoot = String(env.HHAPI_BASE_URL || "https://hhapi.xyz/v1").replace(/\/v1\/?$/, "").replace(/\/+$/, "");
  const fallbackRoot = String(env.HHAPI_FALLBACK_URL || "https://api.hhapi.xyz/v1").replace(/\/v1\/?$/, "").replace(/\/+$/, "");
  const roots = primaryRoot === fallbackRoot ? [primaryRoot] : [primaryRoot, fallbackRoot];
  const anthropicVer = request.headers.get("anthropic-version") || "2023-06-01";
  const anthropicBeta = request.headers.get("anthropic-beta") || "";

  const t0 = Date.now();
  let upstreamRes = null;
  let lastStatus = 0;

  for (let i = 0; i < roots.length; i++) {
    try {
      const hdrs = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${upstreamKey}`,
        "x-api-key": upstreamKey,
        "anthropic-version": anthropicVer,
      };
      if (anthropicBeta) hdrs["anthropic-beta"] = anthropicBeta;
      const r = await fetch(`${roots[i]}/v1/messages`, {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify(upstreamBody),
        signal: AbortSignal.timeout(55000),
      });
      lastStatus = r.status;
      if (!r.ok) {
        const retryable = r.status === 502 || r.status === 503 || r.status === 504 || (r.status >= 520 && r.status <= 526);
        if (retryable && i === 0 && roots.length > 1) continue;
        await refundKeyHold(env, keyRow, holdMicros).catch(() => {});
        return anthropicErr(`Upstream Claude model unavailable (HTTP ${r.status}, uncharged)`, "api_error", 502);
      }
      upstreamRes = r;
      break;
    } catch {
      if (i === 0 && roots.length > 1 && lastStatus === 0) continue;
      await refundKeyHold(env, keyRow, holdMicros).catch(() => {});
      return anthropicErr("Upstream Claude model temporarily unavailable (uncharged)", "api_error", 502);
    }
  }

  if (!upstreamRes) {
    await refundKeyHold(env, keyRow, holdMicros).catch(() => {});
    return anthropicErr("Upstream Claude model temporarily unavailable (uncharged)", "api_error", 502);
  }

  // Real-time SSE Streaming Passthrough (used by Claude Code & streaming Anthropic SDKs)
  if (upstreamBody.stream === true && upstreamRes.body) {
    const decoder = new TextDecoder();
    let sseBuf = "";
    let inTok = 0;
    let cacheWriteTok = 0;
    let cacheReadTok = 0;
    let outTok = 0;
    let outChars = 0;
    let settled = false;

    const finalizeStreamBilling = async () => {
      if (settled) return;
      settled = true;
      const usageObj = {
        input_tokens: inTok || Math.round(worstInputTokens * 0.7),
        cache_creation_input_tokens: cacheWriteTok,
        cache_read_input_tokens: cacheReadTok,
        output_tokens: outTok || Math.max(1, Math.ceil(outChars / 3.5)),
      };
      const calc = computeAnthropicUsageMicros(modelCfg, usageObj);
      await settleReservedKeyAndLog(env, {
        keyId: keyRow.id,
        userId: keyRow.user_id || null,
        endpoint: "/v1/messages",
        model: modelCfg.id,
        holdMicros,
        actualMicros: calc.costMicros,
        promptTokens: calc.promptTokens,
        completionTokens: calc.completionTokens,
        latencyMs: Date.now() - t0,
        status: 200,
      }).catch(() => {});
    };

    const parseSseLine = (line) => {
      if (!line.startsWith("data:")) return;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") return;
      try {
        const evt = JSON.parse(raw);
        if (evt?.type === "message_start" && evt?.message?.usage) {
          const u = evt.message.usage;
          inTok = Math.max(inTok, Number(u.input_tokens || 0));
          cacheWriteTok = Math.max(cacheWriteTok, Number(u.cache_creation_input_tokens || 0));
          cacheReadTok = Math.max(cacheReadTok, Number(u.cache_read_input_tokens || 0));
          outTok = Math.max(outTok, Number(u.output_tokens || 0));
        } else if (evt?.type === "message_delta" && evt?.usage) {
          outTok = Math.max(outTok, Number(evt.usage.output_tokens || 0));
        } else if (evt?.type === "content_block_delta" && typeof evt?.delta?.text === "string") {
          outChars += evt.delta.text.length;
        }
      } catch {}
    };

    const ts = new TransformStream({
      transform(chunk, controller) {
        controller.enqueue(chunk);
        sseBuf += decoder.decode(chunk, { stream: true });
        const lines = sseBuf.split("\n");
        sseBuf = lines.pop() || "";
        for (const l of lines) parseSseLine(l.trim());
      },
      async flush() {
        if (sseBuf.trim()) parseSseLine(sseBuf.trim());
        const p = finalizeStreamBilling();
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(p);
        }
        await p;
      },
    });

    const readable = upstreamRes.body.pipeThrough(ts);
    return new Response(readable, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  // Non-streaming JSON response
  const data = await upstreamRes.json();
  const calc = computeAnthropicUsageMicros(modelCfg, data?.usage || {
    input_tokens: Math.round(worstInputTokens * 0.7),
    output_tokens: estimateTokensFromText(flattenAnthropicContent(data?.content || "")),
  });
  const updated = await settleReservedKeyAndLog(env, {
    keyId: keyRow.id,
    userId: keyRow.user_id || null,
    endpoint: "/v1/messages",
    model: modelCfg.id,
    holdMicros,
    actualMicros: calc.costMicros,
    promptTokens: calc.promptTokens,
    completionTokens: calc.completionTokens,
    latencyMs: Date.now() - t0,
    status: 200,
  });

  return jsonRes(data, 200, {
    "X-Sage-Cost-USD": microsToUsdStr(calc.costMicros),
    "X-Sage-Balance-USD": microsToUsdStr(updated.balance_micros),
  });
}
