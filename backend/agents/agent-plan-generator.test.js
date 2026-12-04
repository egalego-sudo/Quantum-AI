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
    const body = JSON.parse(options.body);
    assert.deepEqual(body.response_format, { type: "json_object" });
    calls.push({ body, options });
    const item = responses[Math.min(index++, responses.length - 1)];
    return {
      ok: item.status >= 200 && item.status < 300,
      status: item.status,
      json: async () => item.payload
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

test("repairs one invalid model response using the local validation reason", async () => {
  const calls = [];
  const invalid = { ...plan, tasks: [{ ...plan.tasks[0], dependsOn: ["missing"] }] };
  const result = await buildStructuredAgentPlan({
    request: "Prepare a research summary",
    apiKey: "secret",
    fetchImpl: queuedFetch([modelResponse(invalid), modelResponse(plan)], calls)
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1].body.messages[2].content, /Unknown task dependency/);
  assert.match(calls[0].body.messages[0].content, /Example:/);
  assert.equal(result.validationAttempts, 2);
  assert.equal(result.validated, true);
});

test("rejects executable fields even after the bounded correction attempt", async () => {
  const injected = { ...plan, tools: ["shell"] };
  await assert.rejects(
    () => buildStructuredAgentPlan({
      request: "task",
      apiKey: "secret",
      fetchImpl: queuedFetch([modelResponse(injected), modelResponse(injected)])
    }),
    error => error.statusCode === 422 &&
      /after 2 attempts/.test(error.message) &&
      /unsupported field/.test(error.message)
  );
});

test("returns a useful validation reason after two malformed responses", async () => {
  await assert.rejects(
    () => buildStructuredAgentPlan({
      request: "task",
      apiKey: "secret",
      fetchImpl: queuedFetch([modelResponse("{"), modelResponse("{")])
    }),
    error => error.statusCode === 422 && /not valid JSON/.test(error.message)
  );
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
    /GROQ_API_KEY/
  );
});

test("rejects oversized request before provider call", async () => {
  await assert.rejects(
    () => buildStructuredAgentPlan({ request: "x".repeat(501), apiKey: "secret" }),
    /too long/
  );
});
