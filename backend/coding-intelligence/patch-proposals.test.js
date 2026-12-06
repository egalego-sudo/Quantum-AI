import test from "node:test";
import assert from "node:assert/strict";
import { createPatchProposal, publicPatchProposal } from "./patch-proposals.js";

const sha = "a".repeat(40);
const goodDiff = "--- a/backend/sample.js\n+++ b/backend/sample.js\n@@ -1,2 +1,2 @@\n const before = 0;\n-const value = 1;\n+const value = 2;\n";

test("creates a review-only proposal with immutable base, digest and evidence", () => {
  const proposal = createPatchProposal({ diff: goodDiff, summary: "Correct a sample value", expectedHeadSha: sha, evidence: ["backend/sample.test.js:12"] });
  assert.equal(proposal.status, "pending_review");
  assert.equal(proposal.applicationStatus, "not-applied");
  assert.equal(proposal.expectedHeadSha, sha);
  assert.equal(proposal.files[0].path, "backend/sample.js");
  assert.equal(proposal.files[0].additions, 1);
  assert.equal(publicPatchProposal(proposal).diffIncluded, true);
  assert.equal(proposal.diffSha256.length, 64);
});

test("rejects unsafe paths, creations/deletions, binary patches and renames", () => {
  for (const diff of [
    goodDiff.replaceAll("backend/sample.js", "../secrets.txt"),
    goodDiff.replaceAll("backend/sample.js", ".github/workflows/run.yml"),
    "--- /dev/null\n+++ b/backend/new.js\n@@ -0,0 +1 @@\n+x\n",
    "--- a/backend/sample.js\n+++ /dev/null\n@@ -1 +0,0 @@\n-x\n",
    "--- a/backend/a.js\n+++ b/backend/b.js\n@@ -1 +1 @@\n-x\n+y\n",
    "GIT binary patch\n"
  ]) assert.throws(() => createPatchProposal({ diff, summary: "review", expectedHeadSha: sha }));
});

test("rejects invalid metadata, malformed hunks, duplicate paths and oversized patches", () => {
  assert.throws(() => createPatchProposal({ diff: goodDiff, summary: "review", expectedHeadSha: "not-a-sha" }));
  assert.throws(() => createPatchProposal({ diff: goodDiff, summary: "review", expectedHeadSha: sha, evidence: ["x".repeat(301)] }));
  assert.throws(() => createPatchProposal({ diff: "--- a/backend/a.js\n+++ b/backend/a.js\nnot a hunk\n", summary: "review", expectedHeadSha: sha }));
  const duplicate = goodDiff + goodDiff;
  assert.throws(() => createPatchProposal({ diff: duplicate, summary: "review", expectedHeadSha: sha }));
  assert.throws(() => createPatchProposal({ diff: "x".repeat(70_000), summary: "review", expectedHeadSha: sha }));
});

test("rejects hunks whose declared old-line count is too large", () => {
  const malformed = goodDiff.replace("@@ -1,2 +1,2 @@", "@@ -1,3 +1,2 @@");
  assert.throws(() => createPatchProposal({ diff: malformed, summary: "review", expectedHeadSha: sha }), /line counts/);
});

test("rejects hunks whose declared new-line count is too large", () => {
  const malformed = goodDiff.replace("@@ -1,2 +1,2 @@", "@@ -1,2 +1,3 @@");
  assert.throws(() => createPatchProposal({ diff: malformed, summary: "review", expectedHeadSha: sha }), /line counts/);
});

test("rejects hunk bodies with more lines than declared", () => {
  const malformed = goodDiff.replace("@@ -1,2 +1,2 @@", "@@ -1,1 +1,1 @@");
  assert.throws(() => createPatchProposal({ diff: malformed, summary: "review", expectedHeadSha: sha }), /more lines/);
});

test("accepts unified-diff headers with omitted counts and no-newline markers", () => {
  const diff = "--- a/backend/sample.js\n+++ b/backend/sample.js\n@@ -1 +1 @@\n-old\n+new\n\\ No newline at end of file\n";
  const proposal = createPatchProposal({ diff, summary: "replace one line", expectedHeadSha: sha });
  assert.equal(proposal.files[0].additions, 1);
  assert.equal(proposal.files[0].deletions, 1);
});

test("rejects no-newline markers that are misplaced or duplicated", () => {
  const misplaced = [
    "--- a/backend/sample.js\\n+++ b/backend/sample.js\\n@@ -1 +1 @@\\n\\\\ No newline at end of file\\n-old\\n+new\\n",
    "--- a/backend/sample.js\\n+++ b/backend/sample.js\\n@@ -1 +1 @@\\n-old\\n+new\\n\\\\ No newline at end of file\\n\\\\ No newline at end of file\\n",
    "--- a/backend/sample.js\\n+++ b/backend/sample.js\\n@@ -1 +1 @@\\n-old\\n+new\\n\\n\\\\ No newline at end of file\\n"
  ];
  for (const diff of misplaced) {
    assert.throws(() => createPatchProposal({ diff, summary: "review marker placement", expectedHeadSha: sha }), /No-newline marker|outside a unified-diff hunk/);
  }
});

test("accepts separate no-newline markers after both changed lines", () => {
  const diff = "--- a/backend/sample.js\\n+++ b/backend/sample.js\\n@@ -1 +1 @@\\n-old\\n\\\\ No newline at end of file\\n+new\\n\\\\ No newline at end of file\\n";
  const proposal = createPatchProposal({ diff, summary: "replace final line without newline", expectedHeadSha: sha });
  assert.equal(proposal.files[0].additions, 1);
  assert.equal(proposal.files[0].deletions, 1);
});
