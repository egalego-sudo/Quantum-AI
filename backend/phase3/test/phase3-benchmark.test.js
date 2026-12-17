import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CASES, gradeNumeric, gradeChoice, runBenchmark, saveRun, listRuns } from "../src/benchmark.js";

test("benchmark inventory covers 18 cases across six categories", () => {
  assert.equal(CASES.length, 18);
  assert.equal(new Set(CASES.map(item => item.category)).size, 6);
});

test("numeric grader accepts exact numbers and fractions but rejects wrong answers", () => {
  assert.equal(gradeNumeric("The result is 14.", 14).passed, true);
  assert.equal(gradeNumeric("The answer is 1/2.", 0.5).passed, true);
  assert.equal(gradeNumeric("The answer is 15.", 14).passed, false);
});

test("choice grader normalizes punctuation and Unicode without accepting negated answers", () => {
  assert.equal(gradeChoice("उत्तर: सुप्रभात।", "सुप्रभात").passed, true);
  assert.equal(gradeChoice("The answer is a child.", "children").passed, false);
  assert.equal(gradeChoice("Not true; the answer is false.", "true").passed, false);
  assert.equal(gradeChoice("The answer is not true.", "true").passed, false);
  assert.equal(gradeChoice("The answer is true.", "true").passed, true);
});

test("benchmark stores hashes rather than raw provider responses", async () => {
  const fakeRouter = async input => {
    const prompt = input.messages[0].content;
    if (prompt.includes("2 + 3 * 4")) return { content: "14", provider: "fake" };
    return { content: "unknown", provider: "fake" };
  };
  const run = await runBenchmark(fakeRouter, { cases: [CASES[0], CASES[1]] });
  assert.equal(run.summary.total, 2);
  assert.equal(run.summary.scored, 2);
  assert.equal(run.results[0].passed, true);
  assert.equal(run.results[1].passed, false);
  assert.equal("response" in run.results[0], false);
  assert.match(run.results[0].responseHash, /^[a-f0-9]{64}$/);
});

test("provider failures produce errors and never manufacture benchmark scores", async () => {
  const fakeRouter = async () => { const error = new Error("Bearer secret-provider-token"); error.statusCode = 503; throw error; };
  const run = await runBenchmark(fakeRouter, { cases: [CASES[0], CASES[1]] });
  assert.equal(run.summary.errors, 2);
  assert.equal(run.summary.scored, 0);
  assert.equal(run.summary.score, null);
  assert.equal(run.results[0].score, null);
  assert.equal(run.results[0].error, "PROVIDER_ERROR");
  assert.equal(JSON.stringify(run).includes("secret-provider-token"), false);
});

test("historical benchmark runs are preserved and duplicate IDs cannot overwrite", async t => {
  const directory = await mkdtemp(join(tmpdir(), "quantum-benchmark-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const run = {
    id: "0123456789abcdef",
    createdAt: "2026-12-16T00:00:00.000Z",
    results: [{ id: "case-1", responseHash: "a".repeat(64), score: 1, response: "private raw model output", apiKey: "secret-token" }],
    summary: { total: 1, scored: 1, passed: 1, failed: 0, errors: 0, score: 1 },
    privatePrompt: "must not persist"
  };
  const file = await saveRun(run, directory);
  const saved = await readFile(file, "utf8");
  assert.match(saved, /responseHash/);
  assert.equal(saved.includes("private raw model output"), false);
  assert.equal(saved.includes("secret-token"), false);
  assert.equal(saved.includes("must not persist"), false);
  await assert.rejects(saveRun(run, directory), error => error.code === "EEXIST");
  const listed = await listRuns(directory);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, run.id);
  assert.equal("response" in listed[0].results[0], false);
});

test("listing legacy benchmark files redacts arbitrary historical response fields", async t => {
  const directory = await mkdtemp(join(tmpdir(), "quantum-benchmark-legacy-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const id = "fedcba9876543210";
  await writeFile(join(directory, id + ".json"), JSON.stringify({
    id,
    createdAt: "2026-12-16T00:00:00.000Z",
    results: [{ id: "legacy-1", status: "error", response: "private legacy response", error: "Bearer secret-token" }],
    summary: { total: 1, scored: 0, passed: 0, failed: 0, errors: 1, score: null },
    rawPrompt: "private prompt"
  }));
  const listed = await listRuns(directory);
  assert.equal(listed.length, 1);
  const serialized = JSON.stringify(listed[0]);
  assert.equal(serialized.includes("private legacy response"), false);
  assert.equal(serialized.includes("secret-token"), false);
  assert.equal(serialized.includes("private prompt"), false);
  assert.equal(listed[0].results[0].error, "PROVIDER_ERROR");
});
