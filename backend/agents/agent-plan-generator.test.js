import test from "node:test";
import assert from "node:assert/strict";
import { buildStructuredAgentPlan } from "./agent-plan-generator.js";

const plan = {
  schemaVersion: 1,
  goal: "Prepare a research summary",
  tasks: [
    {
      id: "discover",
      title: "Discover sources",
      description: "Find scholarly sources.",
      dependsOn: [],
      expectedOutput: "Source list"
    },
    {
      id: "synthesize",
      title: "Synthesize",
      description: "Compare evidence.",
      dependsOn: ["discover"],
      expectedOutput: "Evidence summary"
    }
  ]
};

function queuedFetch(responses, calls = []) {
  let index = 0;
  const fetchImpl = async (url, options) => {
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(options.redirect, "error");
    assert.equal(options.signal instanceof AbortSignal, true);
    const body = JSON.parse(options.body);
    assert.deepEqual(body.response_format, { type: "json_object" });
    calls.push({ body, options });
    const item = responses[Math.min(index++, responses.length - 1)];
    return {
      ok: item.status >= 200 && item.status < 300,
      status: item.status,
      json: async () => {
        if (item.jsonError) throw new Error("invalid provider JSON");
        if (item.onJson) item.onJson();
        return item.payload;
      }
    };
  };
  return fetchImpl;
}

const modelResponse = value => ({
  status: 200,
  payload: { choices: [{ message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] }
});

test("returns locally validated model-generated structured plan", async () => {
  const result = await buildStructuredAgentPlan({
    request: "Prepare a research summary",
    apiKey: "secret",
    fetchImpl: queuedFetch([modelResponse(plan)])
  });
  assert.equal(result.validated, true);
  assert.equal(result.structuredPlan.tasks.length, 2);
  assert.match(result.planText, /Discover sources/);
  assert.equal(result.validationAttempts, 1);
  assert.equal(result.executionStarted, false);
});

test("repairs invalid output with the previous raw JSON as assistant context", async () => {
  const calls = [];
  const invalid = JSON.stringify({ ...plan, tasks: [{ ...plan.tasks[0], dependsOn: ["missing"] }] });
  const result = await buildStructuredAgentPlan({
    request: "Prepare a research summary",
    apiKey: "secret",
    fetchImpl: queuedFetch([modelResponse(invalid), modelResponse(plan)], calls)
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.messages[2].role, "assistant");
  assert.equal(calls[1].body.messages[2].content, invalid);
  assert.equal(calls[1].body.messages[3].role, "user");
  assert.match(calls[1].body.messages[3].content, /failed local schema validation/);
  assert.match(calls[0].body.messages[0].content, /Plan a small event/);
  assert.doesNotMatch(calls[0].body.messages[0].content, /Save a test note/);
  assert.equal(result.validationAttempts, 2);
  assert.equal(result.validated, true);
});

test("does not expose model output or validator details after two invalid attempts", async () => {
  const injected = JSON.stringify({ ...plan, tools: ["model-secret-fragment"] });
  await assert.rejects(
    () => buildStructuredAgentPlan({
      request: "task",
      apiKey: "secret",
      fetchImpl: queuedFetch([modelResponse(injected), modelResponse(injected)])
    }),
    error => error.statusCode === 422 &&
      /after 2 attempts/.test(error.message) &&
      !/model-secret-fragment|unsupported field/.test(error.message)
  );
});

test("returns a generic validation error after two malformed JSON responses", async () => {
  await assert.rejects(
    () => buildStructuredAgentPlan({
      request: "task",
      apiKey: "secret",
      fetchImpl: queuedFetch([modelResponse("{"), modelResponse("{")])
    }),
    error => error.statusCode === 422 && /after 2 attempts/.test(error.message) && !/not valid JSON/.test(error.message)
  );
});

test("maps empty and oversized requests to HTTP 400 before provider call", async () => {
  let called = false;
  const fetchImpl = async () => { called = true; };
  for (const request of ["   ", "x".repeat(501), null]) {
    await assert.rejects(
      () => buildStructuredAgentPlan({ request, apiKey: "secret", fetchImpl }),
      error => error.statusCode === 400
    );
  }
  assert.equal(called, false);
});

test("maps provider 429 to 503 and other provider errors to 502 without parsing bodies", async () => {
  for (const [status, expected] of [[429, 503], [401, 502]]) {
    let parsed = false;
    const fetchImpl = queuedFetch([{
      status,
      payload: { error: "provider private response" },
      onJson: () => { parsed = true; }
    }]);
    await assert.rejects(
      () => buildStructuredAgentPlan({ request: "task", apiKey: "secret", fetchImpl }),
      error => error.statusCode === expected && error.message.includes("HTTP " + status)
    );
    assert.equal(parsed, false);
  }
});

test("maps timeout to 504 and other network failures to 502", async () => {
  for (const [name, expected] of [["TimeoutError", 504], ["AbortError", 504], ["TypeError", 502]]) {
    const fetchImpl = async () => { throw Object.assign(new Error("network detail"), { name }); };
    await assert.rejects(
      () => buildStructuredAgentPlan({ request: "task", apiKey: "secret", fetchImpl }),
      error => error.statusCode === expected && !/network detail/.test(error.message)
    );
  }
});

test("retries oversized model output once and rejects it with a generic 422", async () => {
  const oversized = "x".repeat(16_385);
  const calls = [];
  await assert.rejects(
    () => buildStructuredAgentPlan({
      request: "task",
      apiKey: "secret",
      fetchImpl: queuedFetch([modelResponse(oversized), modelResponse(oversized)], calls)
    }),
    error => error.statusCode === 422 && !error.message.includes("oversized")
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.messages[2].content.length, 16_384);
});

test("does not retry provider errors or missing credentials", async () => {
  const calls = [];
  await assert.rejects(
    () => buildStructuredAgentPlan({
      request: "task",
      apiKey: "secret",
      fetchImpl: queuedFetch([{ status: 429, payload: {} }], calls)
    }),
    error => error.statusCode === 503 && /HTTP 429/.test(error.message)
  );
  assert.equal(calls.length, 1);
  await assert.rejects(
    () => buildStructuredAgentPlan({ request: "task", apiKey: "", fetchImpl: queuedFetch([]) }),
    error => error.statusCode === 503 && /GROQ_API_KEY/.test(error.message)
  );
});
