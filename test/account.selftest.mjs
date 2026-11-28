import assert from "node:assert/strict";
import worker from "../src/index.mjs";
import { verifySolanaUsdcDeposit, SOLANA_USDC_MINT } from "../src/account.mjs";

function createFullMockD1() {
  const users = new Map();
  const sessions = new Map();
  const apiKeys = new Map();
  const topups = new Map();
  const redeemCodes = new Map();
  const emailVerifs = [];
  const usageLogs = [];
  let logSeq = 1;

  return {
    _users: users,
    _apiKeys: apiKeys,
    _redeemCodes: redeemCodes,
    _emailVerifs: emailVerifs,
    _usageLogs: usageLogs,
    prepare(sql) {
      let binds = [];
      const stmt = {
        bind(...args) { binds = args; return stmt; },
        async run() {
          if (sql.startsWith("INSERT INTO email_verifications")) {
            const [id, email, purpose, code_hash, ip, expires_at, created_at] = binds;
            emailVerifs.push({ id, email, purpose, code_hash, ip, attempts: 0, used: 0, expires_at, created_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE email_verifications SET attempts = attempts + 1")) {
            const row = emailVerifs.find((r) => r.id === binds[0]);
            if (row) row.attempts += 1;
            return { success: true, meta: { changes: row ? 1 : 0 } };
          }
          if (sql.startsWith("UPDATE email_verifications SET used = 1 WHERE id = ? AND used = 0 AND attempts < ?")) {
            const [id, maxAtt] = binds;
            const row = emailVerifs.find((r) => r.id === id);
            if (!row || row.used !== 0 || row.attempts >= maxAtt) return { success: true, meta: { changes: 0 } };
            row.used = 1;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO users")) {
            const [id, username, email, password_hash, created_at, last_login_at] = binds;
            for (const u of users.values()) if (u.username === username || (email && u.email === email)) throw new Error("UNIQUE users.email");
            users.set(id, { id, username, email, email_verified: 1, password_hash, balance_micros: 0, used_micros: 0, created_at, last_login_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE users SET password_hash = ?")) {
            const [pwHash, email, now, id] = binds;
            const u = users.get(id);
            u.password_hash = pwHash; u.email = email; u.email_verified = 1; u.last_login_at = now;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE users SET last_login_at = ?")) {
            users.get(binds[1]).last_login_at = binds[0];
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE users SET balance_micros = balance_micros - ? WHERE id = ? AND balance_micros >= ?")) {
            const [hold, id, minBal] = binds;
            const u = users.get(id);
            if (!u || u.balance_micros < minBal) return { success: true, meta: { changes: 0 } };
            u.balance_micros -= hold;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE users SET balance_micros = balance_micros + ?, used_micros = used_micros + ?")) {
            const [refund, actual, id] = binds;
            const u = users.get(id);
            u.balance_micros += refund;
            u.used_micros += actual;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE users SET balance_micros = balance_micros + ?")) {
            users.get(binds[1]).balance_micros += binds[0];
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE users SET balance_micros = MAX(0, balance_micros - ?)")) {
            const [cost, used, id] = binds;
            const u = users.get(id);
            u.balance_micros = Math.max(0, u.balance_micros - cost);
            u.used_micros += used;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO sessions")) {
            const [token_hash, user_id, expires_at, created_at] = binds;
            sessions.set(token_hash, { token_hash, user_id, expires_at, created_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("DELETE FROM sessions WHERE user_id = ?")) {
            for (const [k, s] of sessions.entries()) if (s.user_id === binds[0]) sessions.delete(k);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("DELETE FROM sessions")) {
            sessions.delete(binds[0]);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO api_keys")) {
            const hasUserId = sql.includes("user_id");
            const [id, name, key_hash, key_prefix, created_at, user_id = null] = hasUserId
              ? [binds[0], binds[1], binds[2], binds[3], binds[4], binds[5]]
              : [binds[0], binds[1], binds[2], binds[3], binds[4], null];
            apiKeys.set(id, { id, name, key_hash, key_prefix, balance_micros: 0, used_micros: 0, prompt_tokens_total: 0, completion_tokens_total: 0, request_count: 0, enabled: 1, created_at, last_used_at: null, user_id });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE api_keys SET user_id = ?, balance_micros = 0 WHERE id = ? AND user_id IS NULL")) {
            const [uid, id] = binds;
            const k = apiKeys.get(id);
            if (!k || k.user_id !== null) return { success: true, meta: { changes: 0 } };
            k.user_id = uid;
            k.balance_micros = 0;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE api_keys SET name = ?, enabled = ?")) {
            const [name, enabled, id] = binds;
            const k = apiKeys.get(id);
            k.name = name; k.enabled = enabled;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("DELETE FROM api_keys")) {
            apiKeys.delete(binds[0]);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE api_keys SET used_micros = used_micros + ?")) {
            const [actual, p, c, now, id] = binds;
            const k = apiKeys.get(id);
            k.used_micros += actual;
            k.prompt_tokens_total += p;
            k.completion_tokens_total += c;
            k.request_count += 1;
            k.last_used_at = now;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO redeem_codes")) {
            const [code_hash, code_prefix, amount_micros, note, created_at] = binds;
            redeemCodes.set(code_hash, { code_hash, code_prefix, amount_micros, note, redeemed_by_key_id: null, redeemed_by_user_id: null, redeemed_at: null, created_at });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE redeem_codes SET redeemed_by_key_id = ?, redeemed_by_user_id = ?, redeemed_at = ? WHERE code_hash = ? AND redeemed_at IS NULL")) {
            const [kid, uid, now, hash] = binds;
            const r = redeemCodes.get(hash);
            if (!r || r.redeemed_at !== null) return { success: true, meta: { changes: 0 } };
            r.redeemed_by_key_id = kid;
            r.redeemed_by_user_id = uid;
            r.redeemed_at = now;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("DELETE FROM redeem_codes WHERE code_prefix = ? AND redeemed_at IS NULL")) {
            let deleted = 0;
            for (const [h, r] of redeemCodes.entries()) {
              if (r.code_prefix === binds[0] && r.redeemed_at === null) { redeemCodes.delete(h); deleted++; }
            }
            return { success: true, meta: { changes: deleted } };
          }
          if (sql.startsWith("INSERT INTO topups")) {
            const [tx_hash, key_id, from_address, amount_micros, created_at, user_id = null] = binds;
            if (topups.has(tx_hash)) throw new Error("UNIQUE topups.tx_hash");
            const method = sql.includes("solana_usdc") ? "solana_usdc" : sql.includes("redeem_code") ? "redeem_code" : "onchain_tx";
            topups.set(tx_hash, { tx_hash, key_id, from_address, amount_micros, method, created_at, user_id });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO usage_logs")) {
            const [key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at] = binds;
            usageLogs.push({ id: logSeq++, key_id, endpoint, model, prompt_tokens, completion_tokens, total_tokens, cost_micros, latency_ms, status, created_at });
            return { success: true, meta: { changes: 1 } };
          }
          throw new Error("Unhandled mock SQL run: " + sql);
        },
        async first() {
          if (sql.includes("FROM email_verifications WHERE email = ? AND purpose = ? AND used = 0")) {
            const matches = emailVerifs.filter((r) => r.email === binds[0] && r.purpose === binds[1] && r.used === 0);
            return matches.length ? { ...matches[matches.length - 1] } : null;
          }
          if (sql.includes("SELECT COUNT(*) AS cnt FROM email_verifications WHERE email = ? AND created_at > ?")) {
            const cnt = emailVerifs.filter((r) => r.email === binds[0] && r.created_at > binds[1]).length;
            return { cnt };
          }
          if (sql.includes("SELECT COUNT(*) AS cnt FROM email_verifications WHERE ip = ? AND created_at > ?")) {
            const cnt = emailVerifs.filter((r) => r.ip === binds[0] && r.created_at > binds[1]).length;
            return { cnt };
          }
          if (sql.includes("SELECT created_at FROM email_verifications WHERE email = ? ORDER BY created_at DESC LIMIT 1")) {
            const matches = emailVerifs.filter((r) => r.email === binds[0]);
            return matches.length ? { created_at: matches[matches.length - 1].created_at } : null;
          }
          if (sql.includes("FROM users WHERE email = ? OR username = ?")) {
            for (const u of users.values()) if (u.email === binds[0] || u.username === binds[1]) return { ...u };
            return null;
          }
          if (sql.includes("FROM users WHERE username = ?")) {
            for (const u of users.values()) if (u.username === binds[0]) return { ...u };
            return null;
          }
          if (sql.includes("FROM users WHERE id = ?")) {
            const u = users.get(binds[0]);
            return u ? { ...u } : null;
          }
          if (sql.includes("FROM sessions WHERE token_hash = ?")) {
            return sessions.get(binds[0]) || null;
          }
          if (sql.includes("FROM api_keys WHERE key_hash = ?")) {
            for (const k of apiKeys.values()) if (k.key_hash === binds[0]) return { ...k };
            return null;
          }
          if (sql.includes("FROM api_keys WHERE id = ? AND user_id = ?")) {
            const k = apiKeys.get(binds[0]);
            return k && k.user_id === binds[1] ? { ...k } : null;
          }
          if (sql.includes("FROM api_keys WHERE id = ?")) {
            const k = apiKeys.get(binds[0]);
            return k ? { ...k } : null;
          }
          if (sql.includes("FROM redeem_codes WHERE code_hash = ?")) {
            return redeemCodes.get(binds[0]) || null;
          }
          if (sql.includes("FROM topups WHERE tx_hash = ?")) {
            return topups.get(binds[0]) || null;
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM topups WHERE user_id = ?")) {
            const ownedIds = new Set([...apiKeys.values()].filter((k) => k.user_id === binds[0]).map((k) => k.id));
            return { results: [...topups.values()].filter((t) => t.user_id === binds[0] || ownedIds.has(t.key_id)) };
          }
          if (sql.includes("FROM usage_logs u INNER JOIN api_keys k")) {
            const ownedIds = new Set([...apiKeys.values()].filter((k) => k.user_id === binds[0]).map((k) => k.id));
            return { results: usageLogs.filter((l) => ownedIds.has(l.key_id)).reverse() };
          }
          if (sql.includes("FROM api_keys WHERE user_id = ?")) {
            return { results: [...apiKeys.values()].filter((k) => k.user_id === binds[0]) };
          }
          if (sql.includes("FROM redeem_codes")) {
            return { results: [...redeemCodes.values()] };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

async function main() {
  const db = createFullMockD1();
  const env = {
    DB: db,
    ADMIN_SECRET: "test-admin-secret-999",
    EMAIL_WEBHOOK_URL: "https://script.google.com/macros/s/test-mock/exec",
    EMAIL_WEBHOOK_SECRET: "test-mail-secret-123",
    TURNSTILE_SECRET: "test-turnstile-secret",
    TURNSTILE_HOSTNAMES: "mazhic87.github.io,sage-x402-tools.sage-ibis.workers.dev",
    PAY_TO_EVM: "0x9552e7d327499a5cfcf3b250bab908da447a2666",
    PAY_TO_SOLANA: "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet",
    HHAPI_KEY_CCMAX: "test-ccmax-secret",
    HHAPI_KEY_GPT_VALUE: "test-gpt-val-secret",
  };
  const base = "https://sage-x402-tools.sage-ibis.workers.dev";

  // Capture emails sent via webhook & mock Cloudflare Turnstile siteverify
  const sentEmails = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://script.google.com/macros/s/test-mock/exec")) {
      const payload = JSON.parse(init.body || "{}");
      assert.equal(payload.secret, env.EMAIL_WEBHOOK_SECRET);
      sentEmails.push(payload);
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
      const params = new URLSearchParams(String(init.body || ""));
      assert.equal(params.get("secret"), env.TURNSTILE_SECRET);
      const tok = params.get("response");
      if (tok === "valid-turnstile-token") {
        return new Response(JSON.stringify({ success: true, action: "signup", hostname: "mazhic87.github.io" }), { status: 200 });
      }
      if (tok === "wrong-host-token") {
        return new Response(JSON.stringify({ success: true, action: "signup", hostname: "evil.example.com" }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: false, "error-codes": ["invalid-input-response"] }), { status: 200 });
    }
    return realFetch(url, init);
  };

  // 1a. Reject SQLi / invalid email, short password (<8), missing code, missing/bad Turnstile
  const sqliR = await worker.fetch(new Request(`${base}/v1/auth/send-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "a' OR '1'='1@evil.com" }),
  }), env);
  assert.equal(sqliR.status, 400);

  const shortPwR = await worker.fetch(new Request(`${base}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", email: "alice@example.com", code: "123456", password: "short" }),
  }), env);
  assert.equal(shortPwR.status, 400);

  // 1b. Send 6-digit email verification code + verify 60s cooldown (429)
  const send1 = await worker.fetch(new Request(`${base}/v1/auth/send-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "cf-connecting-ip": "1.2.3.4" },
    body: JSON.stringify({ email: "Alice@Example.com", purpose: "register", lang: "zh" }),
  }), env);
  assert.equal(send1.status, 200);
  const send1J = await send1.json();
  assert.equal(send1J.provider, "gmail_apps_script");
  assert.equal(sentEmails.length, 1);
  const codeMatch = sentEmails[0].text.match(/\b(\d{6})\b/);
  assert.ok(codeMatch, "email must contain 6-digit OTP");
  const otp1 = codeMatch[1];

  const cooldownR = await worker.fetch(new Request(`${base}/v1/auth/send-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "cf-connecting-ip": "1.2.3.4" },
    body: JSON.stringify({ email: "alice@example.com", purpose: "register" }),
  }), env);
  assert.equal(cooldownR.status, 429);

  // Missing or wrong-host Turnstile rejected 403 WITHOUT consuming OTP!
  const noTsR = await worker.fetch(new Request(`${base}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", email: "alice@example.com", code: otp1, password: "Password123!" }),
  }), env);
  assert.equal(noTsR.status, 403);

  const badHostTsR = await worker.fetch(new Request(`${base}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", email: "alice@example.com", code: otp1, password: "Password123!", "cf-turnstile-response": "wrong-host-token" }),
  }), env);
  assert.equal(badHostTsR.status, 403);

  // Wrong OTP increments attempts
  const badOtpR = await worker.fetch(new Request(`${base}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", email: "alice@example.com", code: otp1 === "000000" ? "111111" : "000000", password: "Password123!", "cf-turnstile-response": "valid-turnstile-token" }),
  }), env);
  assert.equal(badOtpR.status, 400);
  assert.equal(db._emailVerifs[0].attempts, 1);

  // 1c. Register with custom username + valid email OTP + valid Turnstile -> 201!
  const regR = await worker.fetch(new Request(`${base}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "Alice_Dev", email: "alice@example.com", code: otp1, password: "Password123!", "cf-turnstile-response": "valid-turnstile-token" }),
  }), env);
  assert.equal(regR.status, 201);
  const reg = await regR.json();
  assert.ok(reg.session_token.startsWith("sgs_"));
  assert.ok(reg.default_key.api_key.startsWith("sk-sage-"));
  assert.equal(reg.user.username, "alice_dev");
  assert.equal(reg.user.email, "alice@example.com");
  assert.equal(reg.user.email_verified, true);

  // Duplicate username rejected 409
  const dupR = await worker.fetch(new Request(`${base}/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", email: "other@example.com", code: otp1, password: "Password123!", "cf-turnstile-response": "valid-turnstile-token" }),
  }), env);
  assert.equal(dupR.status, 409);

  // Login works with BOTH username AND email!
  const badLog = await worker.fetch(new Request(`${base}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", password: "wrong" }),
  }), env);
  assert.equal(badLog.status, 401);

  const okLogByUser = await worker.fetch(new Request(`${base}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice_dev", password: "Password123!" }),
  }), env);
  assert.equal(okLogByUser.status, 200);

  const okLog = await worker.fetch(new Request(`${base}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "alice@example.com", password: "Password123!" }),
  }), env);
  assert.equal(okLog.status, 200);
  const login = await okLog.json();
  assert.equal(login.keys.length, 1);

  // 1d. Password reset via email OTP (backdate prior verification to bypass cooldown in test)
  db._emailVerifs[0].created_at = new Date(Date.now() - 120_000).toISOString();
  const sendReset = await worker.fetch(new Request(`${base}/v1/auth/send-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "alice@example.com", purpose: "reset", lang: "en" }),
  }), env);
  assert.equal(sendReset.status, 200);
  const resetOtp = sentEmails[1].text.match(/\b(\d{6})\b/)[1];
  const resetR = await worker.fetch(new Request(`${base}/v1/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "alice@example.com", code: resetOtp, new_password: "NewPassword456!" }),
  }), env);
  assert.equal(resetR.status, 200);
  const resetJ = await resetR.json();
  const oldPwLog = await worker.fetch(new Request(`${base}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "alice@example.com", password: "Password123!" }),
  }), env);
  assert.equal(oldPwLog.status, 401);
  login.session_token = resetJ.session_token;
  globalThis.fetch = realFetch;

  // Create a 2nd key under same account (shares account wallet!)
  const k2R = await worker.fetch(new Request(`${base}/v1/auth/keys/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Session-Token": login.session_token },
    body: JSON.stringify({ name: "Claude Code CLI" }),
  }), env);
  assert.equal(k2R.status, 201);
  const k2 = await k2R.json();

  // 2. Admin generate redeem code + unauthorized guard + concurrent double-redeem race test
  const badAdm = await worker.fetch(new Request(`${base}/v1/admin/codes/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Secret": "wrong" },
    body: JSON.stringify({ amount_usd: 5 }),
  }), env);
  assert.equal(badAdm.status, 401);

  const mkCodeR = await worker.fetch(new Request(`${base}/v1/admin/codes/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Secret": env.ADMIN_SECRET },
    body: JSON.stringify({ amount_usd: 5, count: 1, note: "WeChat order #1" }),
  }), env);
  assert.equal(mkCodeR.status, 201);
  const mkCode = await mkCodeR.json();
  const codeStr = mkCode.codes[0].code;
  assert.match(codeStr, /^SAGE-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // Fire 5 concurrent redeem attempts with same code -> strictly 1 succeeds, 4 fail with 409!
  const redeemBurst = await Promise.all(
    Array.from({ length: 5 }, () =>
      worker.fetch(new Request(`${base}/v1/keys/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Session-Token": login.session_token },
        body: JSON.stringify({ code: codeStr }),
      }), env)
    )
  );
  const rStatuses = redeemBurst.map((r) => r.status);
  assert.equal(rStatuses.filter((s) => s === 200).length, 1);
  assert.equal(rStatuses.filter((s) => s === 409).length, 4);
  assert.equal(db._users.get(reg.user.id).balance_micros, 5_000_000);

  // 3. Solana Mainnet USDC deposit parser verification
  const mockSolRpc = async () => ({
    ok: true,
    async json() {
      return {
        result: {
          blockTime: 1795855000,
          meta: {
            err: null,
            preTokenBalances: [
              { accountIndex: 2, mint: SOLANA_USDC_MINT, owner: env.PAY_TO_SOLANA, uiTokenAmount: { amount: "1000000" } },
            ],
            postTokenBalances: [
              { accountIndex: 2, mint: SOLANA_USDC_MINT, owner: env.PAY_TO_SOLANA, uiTokenAmount: { amount: "3500000" } },
            ],
          },
          transaction: { message: { accountKeys: [{ pubkey: "SenderWallet1111111111111111111111111111111" }] } },
        },
      };
    },
  });
  const solDep = await verifySolanaUsdcDeposit({
    signature: "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW",
    payToSolana: env.PAY_TO_SOLANA,
    rpcFetcher: mockSolRpc,
  });
  assert.equal(solDep.amountMicros, 2_500_000); // $2.50 USDC net increase

  // 4. Native Anthropic /v1/messages (JSON + real-time SSE streaming + /v1/v1/ normalization + shared user wallet)
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const body = JSON.parse(init.body || "{}");
    assert.ok(u.endsWith("/v1/messages"), "expected upstream /v1/messages, got " + u);
    assert.equal(body.temperature, undefined, "must strip non-default temperature on CCMAX");
    if (body.stream === true) {
      const ssePayload = [
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","model":"claude-sonnet-5-5","usage":{"input_tokens":100,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"output_tokens":1}}}\n\n',
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello Claude Code!"}}\n\n',
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":40}}\n\n',
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
      ].join("");
      const stream = new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(new TextEncoder().encode(ssePayload));
          ctrl.close();
        },
      });
      return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }
    return new Response(JSON.stringify({
      id: "msg_json",
      type: "message",
      role: "assistant",
      model: body.model,
      content: [{ type: "text", text: "Native Anthropic OK" }],
      usage: { input_tokens: 200, output_tokens: 100 },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    // 4a. Non-streaming JSON via double-prefix /v1/v1/messages + Claude Code alias `claude-sonnet-4-5`!
    const preBal = db._users.get(reg.user.id).balance_micros;
    const msgR = await worker.fetch(new Request(`${base}/v1/v1/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": k2.api_key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "claude-sonnet-4-5", max_tokens: 512, temperature: 0.7, messages: [{ role: "user", content: "hi" }] }),
    }), env);
    assert.equal(msgR.status, 200);
    const msgJ = await msgR.json();
    assert.equal(msgJ.content[0].text, "Native Anthropic OK");
    // 200*$0.85/1M + 100*$4.25/1M = 170 + 425 = 595 micros
    assert.equal(preBal - db._users.get(reg.user.id).balance_micros, 595);

    // 4b. Real-time SSE streaming via /v1/messages (Claude Code default!)
    const preStreamBal = db._users.get(reg.user.id).balance_micros;
    const sseR = await worker.fetch(new Request(`${base}/v1/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.default_key.api_key}` },
      body: JSON.stringify({ model: "claude-sonnet-5-5", stream: true, max_tokens: 512, messages: [{ role: "user", content: "stream" }] }),
    }), env);
    assert.equal(sseR.status, 200);
    const sseTxt = await sseR.text();
    assert.ok(sseTxt.includes("Hello Claude Code!") && sseTxt.includes("message_stop"));
    // 100*$0.85/1M + 40*$4.25/1M = 85 + 170 = 255 micros
    assert.equal(preStreamBal - db._users.get(reg.user.id).balance_micros, 255);

    // 4c. count_tokens + GET /v1 index
    const ctR = await worker.fetch(new Request(`${base}/v1/messages/count_tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": k2.api_key },
      body: JSON.stringify({ model: "claude-sonnet-5-5", messages: [{ role: "user", content: "hello world" }] }),
    }), env);
    assert.equal(ctR.status, 200);
    assert.ok((await ctR.json()).input_tokens > 0);

    const v1Idx = await worker.fetch(new Request(`${base}/v1`), env);
    assert.equal(v1Idx.status, 200);

    // 4d. GET /v1/auth/me reflects unified wallet, both keys, both usage logs, and redeem topup!
    const meR = await worker.fetch(new Request(`${base}/v1/auth/me`, {
      headers: { "X-Session-Token": login.session_token },
    }), env);
    assert.equal(meR.status, 200);
    const me = await meR.json();
    assert.equal(me.keys.length, 2);
    assert.equal(me.usage_logs.length, 2);
    assert.equal(me.topups.length, 1);
    assert.equal(me.user.balance_micros, 5_000_000 - 595 - 255);
  } finally {
    globalThis.fetch = origFetch;
  }

  console.log("ALL_ACCOUNT_SOLANA_REDEEM_AND_ANTHROPIC_TESTS_PASSED");
}

main().catch((err) => {
  console.error("ACCOUNT_SELFTEST_FAILED:", err);
  process.exit(1);
});
