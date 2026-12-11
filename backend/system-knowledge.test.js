import assert from "node:assert/strict";
import test from "node:test";
import { buildBackendSystemReport } from "./system-knowledge.js";
import { bearer, startBackend } from "./server-fixture.mjs";

const TOKEN = "5".repeat(64);
const SECRETS = {
  GROQ_API_KEY: "gsk_do_not_leak_value",
  SUPABASE_URL: "https://private-project.supabase.co",
  SUPABASE_ANON_KEY: "anon-do-not-leak",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-do-not-leak",
  IBM_QUANTUM_API_KEY: "ibm-do-not-leak",
  APP_ACCESS_TOKENS: TOKEN
};

test("server report names app, creator and configured models", () => {
  const report = buildBackendSystemReport({
    ...SECRETS,
    GROQ_MODEL: "provider/chat-model",
    GROQ_VISION_MODEL: "provider/vision-model",
    GROQ_REASONING_MODEL: "provider/reasoning-model"
  });
  assert.equal(report.app, "QUANTUM AI");
  assert.equal(report.creator, "Bittu Pandit");
  assert.equal(report.provider, "groq");
  assert.equal(report.models.chat, "provider/chat-model");
  assert.equal(report.models.vision, "provider/vision-model");
  assert.equal(report.models.reasoning, "provider/reasoning-model");
  assert.equal(report.models.coding, "provider/chat-model", "unset routes fall back to the chat model");
});

test("server report prefers honest states over optimistic ones", () => {
  const withKeys = buildBackendSystemReport(SECRETS);
  const text = withKeys.capabilities.find(item => item.id === "text_chat");
  assert.equal(text.status, "NOT_TESTED", "a configured key is not proof of a live provider call");
  assert.notEqual(text.status, "ACTIVE");
  const ocr = withKeys.capabilities.find(item => item.id === "pdf_ocr");
  assert.equal(ocr.status, "NOT_CONFIGURED");
  const ibm = withKeys.capabilities.find(item => item.id === "ibm_quantum");
  assert.equal(ibm.status, "NOT_TESTED");

  const withoutKeys = buildBackendSystemReport({});
  assert.equal(
    withoutKeys.capabilities.find(item => item.id === "text_chat").status,
    "NOT_CONFIGURED"
  );
  assert.equal(withoutKeys.limits.general_web_browsing, false);
});

test("server report never includes a secret value", () => {
  const serialized = JSON.stringify(buildBackendSystemReport(SECRETS));
  for (const value of Object.values(SECRETS)) {
    assert.equal(serialized.includes(value), false, "secret value leaked in the report");
  }
  assert.equal(/gsk_|service-role|anon-do-not-leak|ibm-do-not-leak/.test(serialized), false);
});

test("GET /v1/system needs the private token and returns the read-only report", async t => {
  const { base } = await startBackend(t, { ...SECRETS, GROQ_API_KEY: "" });
  assert.equal((await fetch(base + "/v1/system")).status, 401);
  const response = await fetch(base + "/v1/system", { headers: bearer(TOKEN) });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.creator, "Bittu Pandit");
  assert.equal(Array.isArray(body.capabilities), true);
  assert.equal(
    body.capabilities.find(item => item.id === "text_chat").status,
    "NOT_CONFIGURED"
  );
  assert.equal((await fetch(base + "/v1/system", {
    method: "POST",
    headers: { "content-type": "application/json", ...bearer(TOKEN) },
    body: "{}"
  })).status, 405);
});
