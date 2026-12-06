import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runRepositoryEngineeringReview } from "./engineering-orchestrator.js";

test("orchestrates evidence-producing repository roles through the existing task engine", async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), "quantum-orchestrator-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "module.ts"), "export class CodingService {}\n");
  await writeFile(path.join(root, "module.test.ts"), "test('contract', () => true);\n");
  const events = [];
  const result = await runRepositoryEngineeringReview({ root, query: "CodingService", onEvent: event => events.push(event) });
  assert.deepEqual(result.summary, { total: 5, completed: 5, failed: 0, blocked: 0, cancelled: 0, steps: 5 });
  const tasks = Object.fromEntries(result.tasks.map(task => [task.id, task]));
  assert.equal(tasks.architecture.status, "completed");
  assert.equal(tasks.tests.result.executionStatus, "not-run");
  assert.deepEqual(tasks.tests.result.existingTestFiles, ["module.test.ts"]);
  assert.equal(tasks.verification.result.status, "indexed");
  assert.equal(events.filter(event => event.type === "task_completed").length, 5);
});
