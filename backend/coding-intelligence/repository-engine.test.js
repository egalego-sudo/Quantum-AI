import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildArchitectureMap, indexRepository, inspectRepositoryRisks, repositoryHealth, searchRepository } from "./repository-engine.js";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "quantum-index-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "src"));
  await writeFile(path.join(root, "src", "engine.js"), 'import { helper } from "./helper.js";\nexport class CodingEngine {}\nexport function inspectRepository() { return helper(); }\n');
  await writeFile(path.join(root, "src", "helper.js"), "export function helper() { return true; }\n");
  await writeFile(path.join(root, "README.md"), "ignored markdown");
  await mkdir(path.join(root, "node_modules", "dep"), { recursive: true });
  await writeFile(path.join(root, "node_modules", "dep", "bad.js"), "eval(input)");
  await symlink(path.join(root, "src"), path.join(root, "linked"));
  return root;
}

test("indexes supported files and resolves local imports without returning source text", async t => {
  const root = await fixture(t);
  const index = await indexRepository(root);
  assert.deepEqual(index.files.map(file => file.path), ["src/engine.js", "src/helper.js"]);
  assert.deepEqual(index.edges.map(edge => [edge.from, edge.to]), [["src/engine.js", "src/helper.js"]]);
  assert.equal(index.truncated, false);
  assert.equal("source" in index.files[0], false);
});

test("builds architecture summary and ranks symbol and path matches", async t => {
  const root = await fixture(t);
  const index = await indexRepository(root);
  const map = buildArchitectureMap(index);
  assert.equal(map.fileCount, 2);
  assert.equal(map.symbolCount, 3);
  assert.equal(map.localDependencyCount, 1);
  const results = searchRepository(index, "CodingEngine repository inspection");
  assert.equal(results[0].path, "src/engine.js");
  assert.ok(results[0].symbols.some(symbol => symbol.name === "CodingEngine"));
  assert.deepEqual(searchRepository(index, "   "), []);
});

test("static review emits evidence locations without leaking matched secret text", async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, "src", "risk.py"), 'API_KEY = "sk_live_really_sensitive_123456"\neval(user_input)\n');
  const index = await indexRepository(root);
  const findings = inspectRepositoryRisks(index);
  assert.ok(findings.some(item => item.rule === "embedded-secret-candidate" && item.path === "src/risk.py" && item.line === 1));
  assert.ok(findings.some(item => item.rule === "dynamic-evaluation" && item.line === 2));
  assert.equal(JSON.stringify(findings).includes("sk_live_really_sensitive_123456"), false);
  assert.equal(repositoryHealth(index, findings).status, "needs-review");
});

test("enforces bounded file/depth limits and rejects malformed repository roots and limits", async t => {
  const root = await fixture(t);
  const limited = await indexRepository(root, { limits: { maxFiles: 1 } });
  assert.equal(limited.files.length, 1);
  assert.equal(limited.truncated, true);
  assert.equal(repositoryHealth(limited).status, "needs-review");
  await assert.rejects(() => indexRepository(""), /root directory/);
  await assert.rejects(() => indexRepository(root, { limits: { maxDepth: 0 } }), /maxDepth/);
});

test("hidden configuration directories remain indexable while symlinks remain excluded", async t => {
  const root = await fixture(t);
  await mkdir(path.join(root, ".github", "workflows"), { recursive: true });
  await writeFile(path.join(root, ".github", "workflows", "ci.yml"), "name: CI\n");
  const index = await indexRepository(root);
  assert.ok(index.files.some(file => file.path === ".github/workflows/ci.yml"));
  assert.ok(!index.files.some(file => file.path.startsWith("linked/")));
});
