import test from "node:test";
import assert from "node:assert/strict";
import { validatePrompt, extractAnswer, messageForFailure, requestAnswer } from "./app.js";

test("rejects empty and whitespace prompts", () => {
  assert.equal(validatePrompt(""), "Please type a question first.");
  assert.equal(validatePrompt("  \n "), "Please type a question first.");
});
test("accepts a trimmed prompt", () => { assert.equal(validatePrompt(" Hello "), null); });
test("enforces prompt size limit", () => { assert.match(validatePrompt("x".repeat(4001)), /4000/); });
test("extracts supported answer fields", () => {
  assert.equal(extractAnswer({ answer: "Done" }), "Done");
  assert.equal(extractAnswer({ response: " Result " }), "Result");
  assert.equal(extractAnswer({ output: "Output" }), "Output");
  assert.equal(extractAnswer({ text: "Text" }), "Text");
});
test("returns empty for invalid answer payloads", () => {
  assert.equal(extractAnswer(null), "");
  assert.equal(extractAnswer({ answer: " " }), "");
});
test("maps timeout and connection failures safely", () => {
  assert.match(messageForFailure({ name: "AbortError" }), /timed out/);
  assert.match(messageForFailure(new TypeError("network")), /connection/);
  assert.match(messageForFailure(new Error("secret")), /could not complete/);
});
test("posts JSON and returns the answer", async () => {
  let captured;
  const answer = await requestAnswer(" Hello ", {
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ answer: "Done" }) };
    }
  });
  assert.equal(answer, "Done");
  assert.equal(captured.url, "/v1/generate");
  assert.deepEqual(JSON.parse(captured.options.body), { prompt: "Hello" });
});
