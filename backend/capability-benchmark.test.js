import test from "node:test";
import assert from "node:assert/strict";
import {
  BENCHMARK_LIMITS,
  CAPABILITY_BENCHMARK_CASES,
  CAPABILITY_DIMENSIONS,
  runCapabilityBenchmark
} from "./capability-benchmark.js";

const evaluator = {
  id: "fixture-marker-evaluator-v1",
  evaluate: async ({ response }) => ({
    passed: response.includes("verified"),
    score: response.includes("verified") ? 1 : 0,
    evidence: ["Test evaluator inspected the literal verification marker."]
  })
};

test("registers all twenty requested capability dimensions exactly once", () => {
  assert.equal(CAPABILITY_DIMENSIONS.length, 20);
  assert.equal(new Set(CAPABILITY_DIMENSIONS).size, 20);
  assert.equal(CAPABILITY_BENCHMARK_CASES.length, 20);
  assert.deepEqual(
    new Set(CAPABILITY_BENCHMARK_CASES.map(item => item.capability)),
    new Set(CAPABILITY_DIMENSIONS)
  );
});

test("benchmark records adapter identity, response digest and evaluator evidence", async () => {
  const report = await runCapabilityBenchmark({
    cases: [CAPABILITY_BENCHMARK_CASES[0]],
    invoke: async () => ({ text: "verified result", provider: "test-provider", model: "test-model" }),
    evaluator,
    provider: "test-provider",
    model: "test-model",
    now: () => new Date("2026-12-06T00:00:00.000Z")
  });
  assert.equal(report.summary.totalCases, 1);
  assert.equal(report.summary.evaluatedCases, 1);
  assert.equal(report.summary.overallScore, null);
  assert.equal(report.summary.scoreStatus, "incomplete_dimension_coverage");
  assert.equal(report.summary.dimensions.find(item => item.capability === "complex_reasoning").score, 1);
  assert.match(report.results[0].responseSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(report.results[0].evidence, ["Test evaluator inspected the literal verification marker."]);
  assert.equal("response" in report.results[0], false);
});

test("incomplete evaluation never emits an overall score", async () => {
  const report = await runCapabilityBenchmark({
    cases: CAPABILITY_BENCHMARK_CASES.slice(0, 2),
    invoke: async () => "verified",
    evaluator: { id: "partial-evaluator", evaluate: async () => ({ passed: true, evidence: ["reviewed"] }) },
    provider: "test-provider",
    model: "test-model"
  });
  assert.equal(report.summary.overallScore, null);
  assert.equal(report.summary.scoreStatus, "incomplete_dimension_coverage");
  assert.equal(report.summary.dimensions.find(item => item.capability === "complex_reasoning").score, null);
});

test("records adapter errors as failures instead of hiding missing outputs", async () => {
  const report = await runCapabilityBenchmark({
    cases: [CAPABILITY_BENCHMARK_CASES[0]],
    invoke: async () => { throw new Error("provider unavailable"); },
    evaluator,
    provider: "test-provider",
    model: "test-model"
  });
  assert.equal(report.summary.failedCases, 1);
  assert.equal(report.summary.overallScore, null);
  assert.equal(report.results[0].status, "error");
  assert.match(report.results[0].error, /provider unavailable/);
});

test("rejects unknown dimensions, duplicate IDs and malformed evaluators", async () => {
  const base = CAPABILITY_BENCHMARK_CASES[0];
  await assert.rejects(() => runCapabilityBenchmark({
    cases: [{ ...base, capability: "gpt6_parity" }],
    invoke: async () => "x", evaluator, provider: "p", model: "m"
  }), /Unknown capability/);
  await assert.rejects(() => runCapabilityBenchmark({
    cases: [base, base], invoke: async () => "x", evaluator, provider: "p", model: "m"
  }), /unique/);
  await assert.rejects(() => runCapabilityBenchmark({
    cases: [base], invoke: async () => "x", evaluator: {}, provider: "p", model: "m"
  }), /evaluator adapter/);
});

test("enforces suite, prompt and evaluator score bounds", async () => {
  const base = CAPABILITY_BENCHMARK_CASES[0];
  await assert.rejects(() => runCapabilityBenchmark({
    cases: Array(BENCHMARK_LIMITS.maxCases + 1).fill(base),
    invoke: async () => "x", evaluator, provider: "p", model: "m"
  }), /between 1 and/);
  await assert.rejects(() => runCapabilityBenchmark({
    cases: [{ ...base, prompt: "x".repeat(BENCHMARK_LIMITS.maxPromptBytes + 1) }],
    invoke: async () => "x", evaluator, provider: "p", model: "m"
  }), /byte limit/);
  const invalidScoreReport = await runCapabilityBenchmark({
    cases: [base],
    invoke: async () => "x",
    evaluator: { id: "bad-score", evaluate: async () => ({ passed: true, score: 2 }) },
    provider: "p", model: "m"
  });
  assert.equal(invalidScoreReport.results[0].status, "error");
  assert.match(invalidScoreReport.results[0].error, /between 0 and 1/);
  assert.equal(invalidScoreReport.summary.overallScore, null);
});

test("marks a timed-out model adapter as an error", async () => {
  const report = await runCapabilityBenchmark({
    cases: [CAPABILITY_BENCHMARK_CASES[0]],
    invoke: async () => await new Promise(() => {}),
    evaluator,
    provider: "test-provider",
    model: "test-model",
    timeoutMs: 100
  });
  assert.equal(report.results[0].status, "error");
  assert.equal(report.results[0].errorCode, "BENCHMARK_TIMEOUT");
  assert.equal(report.summary.overallScore, null);
});


test("bounds evaluator execution and records evaluator timeout separately", async () => {
  const report = await runCapabilityBenchmark({
    cases: [CAPABILITY_BENCHMARK_CASES[0]],
    invoke: async () => "response",
    evaluator: { id: "hanging-evaluator", evaluate: async () => await new Promise(() => {}) },
    provider: "test-provider",
    model: "test-model",
    timeoutMs: 100
  });
  assert.equal(report.results[0].status, "error");
  assert.equal(report.results[0].errorCode, "BENCHMARK_EVALUATOR_TIMEOUT");
  assert.equal(report.summary.overallScore, null);
});

test("redacts credential-like strings from adapter errors", async () => {
  const report = await runCapabilityBenchmark({
    cases: [CAPABILITY_BENCHMARK_CASES[0]],
    invoke: async () => { throw new Error("request failed Bearer abc.def token=secret-value"); },
    evaluator,
    provider: "test-provider",
    model: "test-model"
  });
  assert.doesNotMatch(report.results[0].error, /abc\.def|secret-value/);
  assert.match(report.results[0].error, /REDACTED/);
});
