import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { extname, posix } from "node:path";

const MAX_PATCH_BYTES = 64 * 1024;
const MAX_FILES = 24;
const ALLOWED_EXTENSIONS = new Set([".kt", ".java", ".py", ".js", ".mjs", ".ts", ".tsx", ".jsx", ".gradle", ".kts", ".yml", ".yaml"]);
const MAX_SUMMARY_CHARS = 1000;
const HASH = /^[a-f0-9]{40,64}$/i;

function fail(message) {
  const error = new TypeError(message);
  error.statusCode = 400;
  throw error;
}

function safePath(value) {
  if (typeof value !== "string" || !value || value.length > 300 || value.includes("\\") || value.includes("\0")) fail("Patch path is invalid.");
  const normalized = posix.normalize(value);
  if (posix.isAbsolute(value) || normalized === ".." || normalized.startsWith("../") || normalized !== value || value.split("/").some(part => !part || part === "." || part === "..")) fail("Patch path must be a normalized repository-relative path.");
  if (value.split("/").some(part => part.startsWith(".")) || /(^|\/)(?:node_modules|build|dist|target|\.git)(?:\/|$)/i.test(value)) fail("Patch path targets a restricted or hidden location.");
  if (!ALLOWED_EXTENSIONS.has(extname(value).toLowerCase())) fail("Patch path extension is not supported for review proposals.");
  return value;
}

function finishHunk(file) {
  if (!file?.hunk) return;
  const { expectedOld, expectedNew, actualOld, actualNew } = file.hunk;
  if (actualOld !== expectedOld || actualNew !== expectedNew) {
    fail("Patch hunk line counts do not match the declared unified-diff header.");
  }
  file.hunk = null;
}

function hunkComplete(file) {
  return file?.hunk && file.hunk.actualOld === file.hunk.expectedOld && file.hunk.actualNew === file.hunk.expectedNew;
}

function acceptNoNewlineMarker(file) {
  if (!file?.hunk || !file.hunk.lastBodyLine) {
    fail("No-newline marker must immediately follow a unified-diff body line.");
  }
  file.hunk.lastBodyLine = false;
}

function parseUnifiedDiff(diffText) {
  if (typeof diffText !== "string" || !diffText.trim() || Buffer.byteLength(diffText, "utf8") > MAX_PATCH_BYTES) fail("Patch diff must be non-empty and within the size limit.");
  if (/^(?:diff --git|GIT binary patch|Binary files |index [0-9a-f]{6,})/m.test(diffText)) fail("Patch must be a text-only unified diff without git metadata or binary content.");

  const lines = diffText.replace(/\r\n/g, "\n").split("\n");
  const files = [];
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // A completed hunk may still be followed by its no-newline marker.
    // Only structural headers may end it; any further body line is an overrun.
    if (hunkComplete(current)) {
      if (line === "\\ No newline at end of file") {
        acceptNoNewlineMarker(current);
        continue;
      }
      if (!line) {
        finishHunk(current);
        continue;
      }
      const nextIsFileHeader = line.startsWith("--- ") && lines[i + 1]?.startsWith("+++ ");
      if (!line.startsWith("@@ ") && !nextIsFileHeader) {
        fail("Patch hunk contains more lines than declared in its header.");
      }
      finishHunk(current);
    }

    // While a hunk is incomplete, --- is parsed as a deletion line, not a file header.
    if (!current?.hunk && line.startsWith("--- ")) {
      if (current) files.push(current);
      const oldPath = line.slice(4).split("\t")[0];
      const next = lines[i + 1];
      if (!next?.startsWith("+++ ")) fail("Each patch file must contain paired --- and +++ headers.");
      const newPath = next.slice(4).split("\t")[0];
      i++;
      if (oldPath === "/dev/null" || newPath === "/dev/null") fail("File creation and deletion proposals are not accepted; review existing files only.");
      const oldSafe = safePath(oldPath.replace(/^a\//, ""));
      const newSafe = safePath(newPath.replace(/^b\//, ""));
      if (oldSafe !== newSafe) fail("Renames and path changes are not accepted.");
      current = { path: newSafe, hunks: 0, additions: 0, deletions: 0, hunk: null };
      continue;
    }

    const hunk = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?:.*)$/);
    if (hunk) {
      if (!current) fail("Patch hunk is missing a file header.");
      if (current.hunk) finishHunk(current);
      current.hunks++;
      current.hunk = {
        expectedOld: hunk[2] === undefined ? 1 : Number(hunk[2]),
        expectedNew: hunk[4] === undefined ? 1 : Number(hunk[4]),
        actualOld: 0,
        actualNew: 0,
        lastBodyLine: false
      };
      continue;
    }

    if (!current) {
      if (!line) continue;
      fail("Patch contains content before its first file header.");
    }
    if (!current.hunk) {
      if (!line) continue;
      fail("Patch contains content outside a unified-diff hunk.");
    }

    // Empty separators are not body lines; a no-newline marker must directly
    // follow an actual context/addition/deletion line and cannot be duplicated.
    if (!line) {
      current.hunk.lastBodyLine = false;
      continue;
    }
    if (line === "\\ No newline at end of file") {
      acceptNoNewlineMarker(current);
      continue;
    }
    if (line.startsWith(" ")) {
      current.hunk.actualOld++;
      current.hunk.actualNew++;
    } else if (line.startsWith("+")) {
      current.hunk.actualNew++;
      current.additions++;
    } else if (line.startsWith("-")) {
      current.hunk.actualOld++;
      current.deletions++;
    } else {
      fail("Patch contains malformed unified-diff content.");
    }

    current.hunk.lastBodyLine = true;

    if (current.hunk.actualOld > current.hunk.expectedOld || current.hunk.actualNew > current.hunk.expectedNew) {
      fail("Patch hunk contains more lines than declared in its header.");
    }
  }

  if (current?.hunk) finishHunk(current);
  if (current) files.push(current);
  if (!files.length || files.length > MAX_FILES) fail("Patch must modify between one and the configured maximum number of existing files.");
  if (files.some(file => file.hunks < 1 || (file.additions + file.deletions) < 1)) fail("Each patch file must contain at least one valid hunk and a textual change.");
  if (new Set(files.map(file => file.path)).size !== files.length) fail("Patch contains duplicate file headers.");
  return files;
}

/** Validate a data-only patch proposal. It deliberately does not write or apply files. */
export function createPatchProposal({ diff, summary, expectedHeadSha, evidence = [] } = {}) {
  const cleanSummary = typeof summary === "string" ? summary.trim() : "";
  if (!cleanSummary || cleanSummary.length > MAX_SUMMARY_CHARS || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(cleanSummary)) fail("Patch summary is empty, too long, or contains control characters.");
  if (typeof expectedHeadSha !== "string" || !HASH.test(expectedHeadSha)) fail("A valid base commit SHA is required for review.");
  if (!Array.isArray(evidence) || evidence.length > 50 || evidence.some(item => typeof item !== "string" || !item.trim() || item.length > 300)) fail("Evidence must be a bounded list of non-empty references.");
  const fileSummaries = parseUnifiedDiff(diff);
  const canonicalDiff = diff.replace(/\r\n/g, "\n");
  return {
    proposalId: randomUUID(), status: "pending_review", summary: cleanSummary,
    expectedHeadSha: expectedHeadSha.toLowerCase(), diffSha256: createHash("sha256").update(canonicalDiff).digest("hex"),
    files: fileSummaries.map(({ hunk, ...file }) => file), evidence: evidence.map(item => item.trim()),
    diff: canonicalDiff, createdAt: new Date().toISOString(), approvalRequired: true,
    applicationStatus: "not-applied"
  };
}

export function publicPatchProposal(proposal) {
  if (!proposal || typeof proposal !== "object") fail("Proposal is invalid.");
  const { diff, ...metadata } = proposal;
  return { ...metadata, diffIncluded: Boolean(diff) };
}

export const PATCH_PROPOSAL_LIMITS = Object.freeze({ maxPatchBytes: MAX_PATCH_BYTES, maxFiles: MAX_FILES });
