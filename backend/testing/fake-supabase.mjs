// Local stand-in for the Supabase RPC used by the shared rate limiter.
// It implements the same contract as migrations/002_api_rate_limits.sql:
// an atomic per-(key, window) counter returned as a JSON integer.
//
// It exists so the Supabase wire format and the multi-instance limit can be
// tested offline. It is not a Supabase project and proves nothing about a live
// deployment.
import { createServer } from "node:http";

export function startFakeSupabase({ serviceRoleKey = "local-service-role-key", now = Date.now } = {}) {
  const counters = new Map();
  const calls = [];
  const server = createServer((request, response) => {
    const send = (status, body) => {
      const text = JSON.stringify(body);
      response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
      response.end(text);
    };
    if (request.method !== "POST" || request.url !== "/rest/v1/rpc/quantum_rate_limit_hit") {
      send(404, { message: "not found" });
      return;
    }
    if (request.headers.apikey !== serviceRoleKey || request.headers.authorization !== "Bearer " + serviceRoleKey) {
      send(401, { message: "invalid service role key" });
      return;
    }
    let raw = "";
    request.setEncoding("utf8");
    request.on("data", chunk => { raw += chunk; if (raw.length > 4096) request.destroy(); });
    request.on("end", () => {
      let body;
      try { body = JSON.parse(raw); } catch { send(400, { message: "invalid json" }); return; }
      const key = body.p_key;
      const windowStart = body.p_window_start;
      const windowMs = body.p_window_ms;
      if (typeof key !== "string" || key.length === 0 || key.length > 200) {
        send(400, { message: "invalid rate-limit key" });
        return;
      }
      if (typeof windowMs !== "number" || windowMs < 1000 || windowMs > 3_600_000) {
        send(400, { message: "invalid rate-limit window" });
        return;
      }
      if (typeof windowStart !== "string" || Number.isNaN(Date.parse(windowStart))) {
        send(400, { message: "invalid window start" });
        return;
      }
      const bucket = key + "|" + windowStart;
      const hits = (counters.get(bucket) || 0) + 1;
      counters.set(bucket, hits);
      calls.push({ key, windowStart, windowMs, at: now() });
      send(200, hits);
    });
  });

  return new Promise(resolve => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: "http://127.0.0.1:" + port,
        serviceRoleKey,
        calls: () => calls.slice(),
        counter: (key, windowStart) => counters.get(key + "|" + windowStart) || 0,
        close: () => new Promise(done => server.close(() => done()))
      });
    });
  });
}
