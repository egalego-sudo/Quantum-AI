import test from "node:test";
import assert from "node:assert/strict";
import { createWebServer, createBackendProxy } from "./serve.js";

async function withServer(options, run) {
  const server = createWebServer(options);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const base = "http://127.0.0.1:" + server.address().port;
  try { await run(base); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const json = { "content-type": "application/json" };

test("serves index, CSS and JavaScript", async () => withServer({}, async base => {
  for (const path of ["/", "/index.html", "/styles.css", "/app.js"]) {
    assert.equal((await fetch(base + path)).status, 200);
  }
}));
test("does not expose arbitrary files", async () => withServer({}, async base => {
  for (const path of ["/package.json", "/serve.js", "/.env", "/server.test.js"]) {
    assert.equal((await fetch(base + path)).status, 404);
  }
}));
test("rejects traversal paths", async () => withServer({}, async base => {
  assert.equal((await fetch(base + "/%2e%2e/package.json")).status, 404);
}));
test("sets security headers", async () => withServer({}, async base => {
  const r = await fetch(base);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'none'/);
}));
test("supports HEAD without a response body", async () => withServer({}, async base => {
  const r = await fetch(base, { method: "HEAD" });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "");
}));
test("returns 404 for unknown routes", async () => withServer({}, async base => {
  assert.equal((await fetch(base + "/unknown")).status, 404);
}));
test("rejects unsupported methods", async () => withServer({}, async base => {
  assert.equal((await fetch(base, { method: "PUT" })).status, 405);
}));
test("accepts a valid JSON generation request", async () => withServer({
  apiHandler: async p => ({ status: 200, body: JSON.stringify({ answer: p.prompt }) })
}, async base => {
  const r = await fetch(base + "/v1/generate", {
    method: "POST", headers: json, body: JSON.stringify({ prompt: "Hello" })
  });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { answer: "Hello" });
}));
test("rejects GET to generation route", async () => withServer({}, async base => {
  assert.equal((await fetch(base + "/v1/generate")).status, 405);
}));
test("rejects non-JSON generation requests", async () => withServer({}, async base => {
  assert.equal((await fetch(base + "/v1/generate", { method: "POST", body: "x" })).status, 415);
}));
test("rejects malformed JSON", async () => withServer({}, async base => {
  const r = await fetch(base + "/v1/generate", { method: "POST", headers: json, body: "{" });
  assert.equal(r.status, 400);
}));
test("rejects empty or oversized prompts", async () => withServer({}, async base => {
  for (const prompt of [" ", "x".repeat(4001)]) {
    const r = await fetch(base + "/v1/generate", {
      method: "POST", headers: json, body: JSON.stringify({ prompt })
    });
    assert.equal(r.status, 400);
  }
}));
test("maps API handler failures to a safe 502", async () => withServer({
  apiHandler: async () => { throw new Error("private detail"); }
}, async base => {
  const r = await fetch(base + "/v1/generate", {
    method: "POST", headers: json, body: JSON.stringify({ prompt: "Hi" })
  });
  assert.equal(r.status, 502);
  assert.doesNotMatch(await r.text(), /private detail/);
}));
test("validates backend URL, credentials and private access token", () => {
  assert.throws(() => createBackendProxy("http://example.com", { accessToken: "a".repeat(64) }), /HTTPS/);
  assert.throws(() => createBackendProxy("https://user:pass@example.com", { accessToken: "a".repeat(64) }), /Credentials/);
  assert.throws(() => createBackendProxy("https://backend.example", { accessToken: "missing" }), /64-character lowercase hex/);
});
test("sends the private backend bearer token only from the server proxy", async () => {
  let captured;
  const token = "a".repeat(64);
  const proxy = createBackendProxy("https://backend.example", {
    accessToken: token,
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response(JSON.stringify({ text: "Verified backend response" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
  });
  const result = await proxy({ prompt: "Hello" }, { clientIp: "203.0.113.7" });
  assert.equal(captured.url, "https://backend.example/v1/generate");
  assert.equal(captured.options.headers.Authorization, "Bearer " + token);
  assert.equal(captured.options.headers["CF-Connecting-IP"], "203.0.113.7");
  assert.deepEqual(JSON.parse(captured.options.body), { prompt: "Hello" });
  assert.deepEqual(JSON.parse(result.body), { text: "Verified backend response" });
});
