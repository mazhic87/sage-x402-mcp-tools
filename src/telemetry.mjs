// Zero-latency non-blocking D1 telemetry for x402 funnel observability.
// Tracks every quote, bad input, verify/settle error, and settled payment across Base & Solana.

let telemetryTableReady = false;

async function ensureTelemetryTable(db) {
  if (telemetryTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS x402_telemetry (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        path TEXT NOT NULL,
        method TEXT NOT NULL,
        event TEXT NOT NULL,
        network TEXT,
        price_atomic INTEGER,
        latency_ms INTEGER,
        reason TEXT,
        ua_prefix TEXT
      )`
    )
    .run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_x402_tel_created ON x402_telemetry(created_at)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_x402_tel_path ON x402_telemetry(path, event)`).run();
  telemetryTableReady = true;
}

/**
 * Fire-and-forget D1 funnel log (never throws, never delays HTTP response).
 */
export function logX402Event(env, ctx, payload) {
  const db = env?.DB;
  if (!db) return;
  const work = (async () => {
    try {
      await ensureTelemetryTable(db);
      await db
        .prepare(
          `INSERT INTO x402_telemetry (created_at, path, method, event, network, price_atomic, latency_ms, reason, ua_prefix)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          new Date().toISOString(),
          String(payload.path || "").slice(0, 80),
          String(payload.method || "POST").slice(0, 10),
          String(payload.event || "unknown").slice(0, 32),
          payload.network ? String(payload.network).slice(0, 48) : null,
          Number.isFinite(Number(payload.priceAtomic)) ? Math.round(Number(payload.priceAtomic)) : null,
          Number.isFinite(Number(payload.latencyMs)) ? Math.round(Number(payload.latencyMs)) : null,
          payload.reason ? String(payload.reason).slice(0, 160) : null,
          payload.ua ? String(payload.ua).slice(0, 64) : null
        )
        .run();
    } catch {
      // Telemetry must never break live requests
    }
  })();

  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(work);
  }
}

/**
 * Admin-protected GET /v1/admin/x402-telemetry?hours=24
 */
export async function handleX402TelemetryReport({ request, env }) {
  const adminSecret = (env?.ADMIN_SECRET || "").trim();
  const provided =
    request.headers.get("x-admin-secret") ||
    (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

  if (!adminSecret || provided !== adminSecret) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  const db = env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ ok: false, error: "D1 DB binding unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    });
  }

  const url = new URL(request.url);
  const hours = Math.max(1, Math.min(720, Math.round(Number(url.searchParams.get("hours") || 24) || 24)));
  const sinceIso = new Date(Date.now() - hours * 3_600_000).toISOString();

  await ensureTelemetryTable(db);

  const [byEvent, byEndpoint, byNetwork, recent] = await Promise.all([
    db
      .prepare(
        `SELECT event, COUNT(*) AS count, COALESCE(SUM(CASE WHEN event='paid_200' THEN price_atomic ELSE 0 END), 0) AS revenue_atomic
         FROM x402_telemetry WHERE created_at >= ? GROUP BY event ORDER BY count DESC`
      )
      .bind(sinceIso)
      .all(),
    db
      .prepare(
        `SELECT path,
                COUNT(*) AS total,
                SUM(CASE WHEN event='402_quote' THEN 1 ELSE 0 END) AS quotes,
                SUM(CASE WHEN event='paid_200' THEN 1 ELSE 0 END) AS paid,
                SUM(CASE WHEN event IN ('400_bad_input','verify_failed','settle_failed','502_facilitator') THEN 1 ELSE 0 END) AS errors,
                ROUND(AVG(latency_ms), 1) AS avg_ms,
                COALESCE(SUM(CASE WHEN event='paid_200' THEN price_atomic ELSE 0 END), 0) AS revenue_atomic
         FROM x402_telemetry WHERE created_at >= ? GROUP BY path ORDER BY total DESC LIMIT 40`
      )
      .bind(sinceIso)
      .all(),
    db
      .prepare(
        `SELECT COALESCE(network, 'none') AS network,
                COUNT(*) AS total,
                SUM(CASE WHEN event='paid_200' THEN 1 ELSE 0 END) AS paid,
                COALESCE(SUM(CASE WHEN event='paid_200' THEN price_atomic ELSE 0 END), 0) AS revenue_atomic
         FROM x402_telemetry WHERE created_at >= ? GROUP BY network ORDER BY total DESC`
      )
      .bind(sinceIso)
      .all(),
    db
      .prepare(
        `SELECT created_at, path, method, event, network, price_atomic, latency_ms, reason, ua_prefix
         FROM x402_telemetry WHERE created_at >= ? ORDER BY id DESC LIMIT 30`
      )
      .bind(sinceIso)
      .all(),
  ]);

  const paidRow = (byEvent.results || []).find(r => r.event === "paid_200");
  const totalRevenueUsdc = Number(((paidRow?.revenue_atomic || 0) / 1_000_000).toFixed(6));

  return new Response(
    JSON.stringify(
      {
        ok: true,
        window_hours: hours,
        since: sinceIso,
        summary: {
          paid_calls: paidRow?.count || 0,
          revenue_usdc: totalRevenueUsdc,
          by_event: byEvent.results || [],
          by_network: byNetwork.results || [],
        },
        by_endpoint: (byEndpoint.results || []).map(r => ({
          ...r,
          revenue_usdc: Number(((r.revenue_atomic || 0) / 1_000_000).toFixed(6)),
        })),
        recent_events: recent.results || [],
      },
      null,
      2
    ),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
    }
  );
}
