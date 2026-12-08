import { createServer } from "node:http";
import { isIP } from "node:net";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const API_PATH = "/v1/generate";
export const MAX_REQUEST_BYTES = 64 * 1024;
export const MAX_UPSTREAM_BYTES = 256 * 1024;
const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const STATIC_FILES = new Map([
  ["/", "index.html"], ["/index.html", "index.html"],
  ["/styles.css", "styles.css"], ["/app.js", "app.js"]
]);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8"
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Content-Length": Buffer.byteLength(body),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    "Cache-Control": "no-store"
  });
  res.end(body);
}
async function readLimitedBody(req, limit) {
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > limit) { req.resume(); return null; }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) { req.resume(); return null; }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function handleGenerate(req, res, apiHandler) {
  if (req.method !== "POST") return send(res, 405, JSON.stringify({ error: "Method not allowed" }));
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
    return send(res, 415, JSON.stringify({ error: "Content-Type must be application/json" }));
  }
  const body = await readLimitedBody(req, MAX_REQUEST_BYTES);
  if (body === null) return send(res, 413, JSON.stringify({ error: "Request too large" }));
  let payload;
  try { payload = JSON.parse(body); } catch { return send(res, 400, JSON.stringify({ error: "Invalid JSON" })); }
  if (!payload || typeof payload.prompt !== "string" || !payload.prompt.trim() || payload.prompt.length > 4000) {
    return send(res, 400, JSON.stringify({ error: "Invalid prompt" }));
  }
  try {
    const rawClientIp = String(req.headers["cf-connecting-ip"] || "").trim();
    const clientIp = isIP(rawClientIp) ? rawClientIp : "";
    const result = await apiHandler(payload, { clientIp });
    return send(res, result.status ?? 200, result.body ?? JSON.stringify({ error: "Empty response" }));
  } catch {
    return send(res, 502, JSON.stringify({ error: "AI service unavailable" }));
  }
}
export function createBackendProxy(baseUrl, { accessToken, fetchImpl = fetch, timeoutMs = 30000 } = {}) {
  if (!baseUrl) throw new Error("BACKEND_URL is required to configure the backend proxy");
  if (typeof accessToken !== "string" || !/^[a-f0-9]{64}$/.test(accessToken)) {
    throw new Error("BACKEND_APP_ACCESS_TOKEN must be the 64-character lowercase hex token configured on the QUANTUM AI backend");
  }
  const upstream = new URL(baseUrl);
  if (upstream.protocol !== "https:" && upstream.hostname !== "127.0.0.1" && upstream.hostname !== "localhost") {
    throw new Error("BACKEND_URL must use HTTPS (except localhost development)");
  }
  if (upstream.username || upstream.password) throw new Error("Credentials must not be embedded in BACKEND_URL");
  return async (payload, { clientIp = "" } = {}) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(new URL(API_PATH, upstream), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json", "Authorization": "Bearer " + accessToken,
          ...(isIP(clientIp) ? { "CF-Connecting-IP": clientIp } : {}) },
        body: JSON.stringify(payload), signal: controller.signal, redirect: "error"
      });
      const reader = response.body?.getReader();
      if (!reader) {
        const text = await response.text();
        if (Buffer.byteLength(text) > MAX_UPSTREAM_BYTES) throw new Error("Upstream response too large");
        return { status: response.status, body: text };
      }
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_UPSTREAM_BYTES) { await reader.cancel(); throw new Error("Upstream response too large"); }
        chunks.push(Buffer.from(value));
      }
      return { status: response.status, body: Buffer.concat(chunks).toString("utf8") };
    } finally { clearTimeout(timeout); }
  };
}
export function createWebServer({ apiHandler = async () => ({
  status: 503, body: JSON.stringify({ error: "Backend not configured" })
}) } = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === API_PATH) return await handleGenerate(req, res, apiHandler);
      if (req.method !== "GET" && req.method !== "HEAD") {
        return send(res, 405, JSON.stringify({ error: "Method not allowed" }));
      }
      const file = STATIC_FILES.get(url.pathname);
      if (!file) return send(res, 404, "Not found", "text/plain; charset=utf-8");
      const path = resolve(ROOT, file);
      if (!path.startsWith(ROOT + sep)) return send(res, 404, "Not found", "text/plain; charset=utf-8");
      const content = await readFile(path);
      return send(res, 200, req.method === "HEAD" ? "" : content, MIME[extname(path)]);
    } catch {
      if (!res.headersSent) send(res, 500, "Internal server error", "text/plain; charset=utf-8");
      else res.destroy();
    }
  });
}
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const handler = createBackendProxy(process.env.BACKEND_URL, { accessToken: process.env.BACKEND_APP_ACCESS_TOKEN });
    const port = Number(process.env.PORT || 8080);
    createWebServer({ apiHandler: handler }).listen(port, "0.0.0.0", () => {
      process.stdout.write("QUANTUM AI website listening on " + port + "\n");
    });
  } catch (error) {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  }
}
