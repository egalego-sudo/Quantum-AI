import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bearer, startBackend } from "./server-fixture.mjs";

const TOKEN = "6".repeat(64);
const API_KEY = "gsk_test_placeholder_value";
const PRELOAD = fileURLToPath(new URL("./testing/fake-groq.mjs", import.meta.url));

async function startFakeGroq(t, mode) {
  const dir = await mkdtemp(join(tmpdir(), "quantum-groq-"));
  const log = join(dir, "calls.jsonl");
  const backend = await startBackend(t, {
    APP_ACCESS_TOKENS: TOKEN,
    GROQ_API_KEY: API_KEY,
    FAKE_GROQ_MODE: mode,
    FAKE_GROQ_LOG: log,
    NODE_OPTIONS: "--import " + PRELOAD
  });
  const calls = async () => {
    try {
      const raw = await readFile(log, "utf8");
      return raw.split("\n").filter(Boolean).map(line => JSON.parse(line));
    } catch {
      return [];
    }
  };
  return { ...backend, calls };
}

function generate(base, payload) {
  return fetch(base + "/v1/generate", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: JSON.stringify(payload)
  });
}

test("a successful generation returns the answer without the provider key", async t => {
  const { base, calls } = await startFakeGroq(t, "ok");
  const response = await generate(base, { prompt: "नमस्ते" });
  assert.equal(response.status, 200);
  const raw = await response.text();
  assert.match(raw, /परीक्षण उत्तर/);
  assert.equal(raw.includes(API_KEY), false, "the key must never reach the client");

  const sent = await calls();
  assert.ok(sent.length >= 1);
  assert.equal(sent[0].url, "https://api.groq.com/openai/v1/responses");
  assert.equal(sent[0].authorization, "Bearer " + API_KEY);
  assert.equal(sent[0].body.model, "openai/gpt-oss-20b");
});

test("an image request uses the vision model and sends image data", async t => {
  const { base, calls } = await startFakeGroq(t, "ok");
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5f60000000049454e44ae426082",
    "hex"
  ).toString("base64");
  const response = await generate(base, {
    prompt: "इस चित्र में क्या है?",
    base64: "data:image/png;base64," + png,
    mimeType: "image/png"
  });
  assert.equal(response.status, 200);
  const sent = await calls();
  const vision = sent[0].body;
  assert.equal(vision.model, "qwen/qwen3.8-27b");
  const parts = JSON.stringify(vision.input);
  assert.match(parts, /input_image/);
  assert.match(parts, /data:image\/png;base64/);
});

test("a provider authentication error stays clean", async t => {
  const { base } = await startFakeGroq(t, "unauthorized");
  const response = await generate(base, { prompt: "hello" });
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.match(body.error, /Invalid API Key provided/);
  assert.equal(JSON.stringify(body).includes(API_KEY), false, "the configured key must not be echoed");
});

test("a failing Responses endpoint falls back to Chat Completions", async t => {
  const { base, calls } = await startFakeGroq(t, "chat-only");
  const response = await generate(base, { prompt: "fallback test" });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(JSON.stringify(body), /fallback उत्तर/);
  const urls = (await calls()).map(call => call.url);
  assert.ok(urls.some(url => url.endsWith("/responses")));
  assert.ok(urls.some(url => url.endsWith("/chat/completions")));
});

test("an oversized prompt fails with a clear 413 and is not resent unchanged", async t => {
  const { base, calls } = await startFakeGroq(t, "oversize");
  const response = await generate(base, { prompt: "बड़ा प्रश्न ".repeat(400) });
  assert.equal(response.status, 413);
  const body = await response.json();
  assert.match(body.error, /413/);
  assert.equal((await calls()).length, 2, "one compaction retry is allowed, no more");
});

test("a malformed provider body does not crash the server", async t => {
  const { base } = await startFakeGroq(t, "malformed");
  const response = await generate(base, { prompt: "hello" });
  assert.ok(response.status >= 400 && response.status < 600);
  const body = await response.json();
  assert.ok(typeof body.error === "string" && body.error.length > 0);
});

test("a network failure returns an error and no key", async t => {
  const { base } = await startFakeGroq(t, "network");
  const response = await generate(base, { prompt: "hello" });
  assert.ok(response.status >= 500);
  const raw = await response.text();
  assert.equal(raw.includes(API_KEY), false);
  assert.match(raw, /Groq network request failed/);
});
