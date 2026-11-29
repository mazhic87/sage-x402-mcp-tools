import http from "node:http";
import worker from "./src/index.mjs";

const PORT = Number(process.env.PORT || 8787);
const env = {
  FACILITATOR_URL: process.env.FACILITATOR_URL || "https://facilitator.payai.network",
  PAY_TO_SOLANA: process.env.PAY_TO_SOLANA || "GswD6zmVCTcjLVkgCzCTP9JgehARqhBfMQbTcdzLShet",
  PAY_TO_EVM: process.env.PAY_TO_EVM || "0x9552e7d327499a5cfcf3b250bab908da447a2666",
  AGENTICTRADE_PROVIDER_SECRET: process.env.AGENTICTRADE_PROVIDER_SECRET || "",
  SERVICE_NAME: "Sage Frontier AI & x402 API Gateway",
  SERVICE_VERSION: "6.2.3",
};

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const bodyBuf = Buffer.concat(chunks);
    const host = req.headers.host || `127.0.0.1:${PORT}`;
    const proto = req.headers["x-forwarded-proto"] || "http";
    const fullUrl = `${proto}://${host}${req.url}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) headers.set(k, v.join(", "));
      else if (v !== undefined) headers.set(k, String(v));
    }

    const webReq = new Request(fullUrl, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : bodyBuf,
    });

    const webRes = await worker.fetch(webReq, env);
    res.statusCode = webRes.status;
    webRes.headers.forEach((v, k) => res.setHeader(k, v));
    const out = Buffer.from(await webRes.arrayBuffer());
    res.end(out);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: e.message }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[sage-x402-local] listening on http://127.0.0.1:${PORT}`);
});
