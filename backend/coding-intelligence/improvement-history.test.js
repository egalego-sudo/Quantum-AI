import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ImprovementHistory } from "./improvement-history.js";

test("history is process-local without configuration and stores sanitized evidence records", async () => {
  const history = new ImprovementHistory({ filePath: null });
  assert.equal(history.persistent, false);
  await history.append({ taskId: "task-1", status: "discovered", summary: "Review issue", evidence: ["src/example.js:4"] });
  assert.equal(history.list()[0].evidence[0], "src/example.js:4");
  await assert.rejects(() => history.append({ taskId: "x", status: "running-code", summary: "unsafe state" }), /status/);
});

test("history persists on an explicitly configured mounted path and reloads newest records", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "quantum-history-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "history.jsonl");
  const first = new ImprovementHistory({ filePath: file, maxRecords: 10 });
  await first.initialize();
  await Promise.all([
    first.append({ taskId: "a", status: "planned", summary: "One" }),
    first.append({ taskId: "b", status: "blocked", summary: "Two" })
  ]);
  const second = new ImprovementHistory({ filePath: file });
  assert.equal((await second.initialize()).records, 2);
  assert.deepEqual(second.list().map(item => item.taskId), ["b", "a"]);
  assert.ok((await readFile(file, "utf8")).includes('"status":"planned"'));
});
