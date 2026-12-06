import test from "node:test";
import assert from "node:assert/strict";
import { createGroqModelRouter, createGroqModelRouterFromEnv } from "./model-routing.js";

const defaults = { chatModel: "provider/chat-model", visionModel: "provider/vision-model" };

test("routes text tasks to explicitly configured models and falls back transparently", () => {
  const router = createGroqModelRouter(defaults);
  assert.deepEqual(router.route({ taskType: "chat" }), {
    provider: "groq", model: "provider/chat-model", taskType: "chat", modality: "text", fallbackUsed: false
  });
  const coding = router.route({ taskType: "coding" });
  assert.equal(coding.model, "provider/chat-model");
  assert.equal(coding.fallbackUsed, true);
  const specialized = createGroqModelRouter({ ...defaults, codingModel: "provider/code-model" });
  assert.deepEqual(specialized.route({ taskType: "coding" }), {
    provider: "groq", model: "provider/code-model", taskType: "coding", modality: "text", fallbackUsed: false
  });
});

test("images never silently fall back to a text-only route", () => {
  assert.equal(createGroqModelRouter(defaults).route({ modality: "image" }).model, defaults.visionModel);
  const noVision = createGroqModelRouter({ ...defaults, visionModel: "" });
  assert.throws(() => noVision.route({ modality: "image" }), error => error.code === "MODEL_ROUTE_UNAVAILABLE" && error.statusCode === 503);
});

test("only known task and modality identifiers are accepted as client errors", () => {
  const router = createGroqModelRouter(defaults);
  assert.throws(() => router.route({ taskType: "shell" }), error => /taskType/.test(error.message) && error.statusCode === 400);
  assert.throws(() => router.route({ modality: "video" }), error => /modality/.test(error.message) && error.statusCode === 400);
  assert.throws(() => router.route({ taskType: 1 }), error => error.statusCode === 400);
  assert.throws(() => router.route({ modality: null }), error => error.statusCode === 400);
});

test("model identifiers are validated and environment routing is deterministic", () => {
  assert.throws(() => createGroqModelRouter({ chatModel: "../private" }), /chatModel/);
  const router = createGroqModelRouterFromEnv({
    GROQ_MODEL: "vendor/default",
    GROQ_CODING_MODEL: "vendor/coder",
    GROQ_VISION_MODEL: "vendor/vision"
  });
  assert.equal(router.route({ taskType: "coding" }).model, "vendor/coder");
  assert.equal(router.route({ taskType: "research" }).model, "vendor/default");
  assert.equal(router.describe().length, 5);
});
