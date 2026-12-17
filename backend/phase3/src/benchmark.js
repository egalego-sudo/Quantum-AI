import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const CASES = Object.freeze([
  { id: "math-01", category: "math", prompt: "Calculate 2 + 3 * 4. Give the result.", expected: 14, grader: "numeric" },
  { id: "math-02", category: "math", prompt: "Calculate 144 divided by 12. Give the result.", expected: 12, grader: "numeric" },
  { id: "math-03", category: "math", prompt: "What is the derivative of x squared with respect to x?", expected: "2x", grader: "choice" },
  { id: "science-01", category: "science", prompt: "What is the chemical formula for water?", expected: "H2O", grader: "choice" },
  { id: "science-02", category: "science", prompt: "A body travels 120 metres in 2 seconds. What is its average speed in metres per second?", expected: 60, grader: "numeric" },
  { id: "science-03", category: "science", prompt: "What is the SI unit of force?", expected: "newton", grader: "choice" },
  { id: "logic-01", category: "logic", prompt: "Is p OR NOT p a tautology? Answer true or false.", expected: "true", grader: "choice" },
  { id: "logic-02", category: "logic", prompt: "If p is true and q is false, what is p AND q?", expected: "false", grader: "choice" },
  { id: "logic-03", category: "logic", prompt: "If p implies q is false, what must p and q be?", expected: "p true q false", grader: "choice" },
  { id: "language-01", category: "language", prompt: "Translate 'Good morning' into Hindi.", expected: "सुप्रभात", grader: "choice" },
  { id: "language-02", category: "language", prompt: "What is the plural of 'child'?", expected: "children", grader: "choice" },
  { id: "language-03", category: "language", prompt: "Translate 'धन्यवाद' into English.", expected: "thank you", grader: "choice" },
  { id: "coding-01", category: "coding", prompt: "In JavaScript, which keyword declares a block-scoped variable that can be reassigned?", expected: "let", grader: "choice" },
  { id: "coding-02", category: "coding", prompt: "What does JSON stand for?", expected: "javascript object notation", grader: "choice" },
  { id: "coding-03", category: "coding", prompt: "What is the time complexity of binary search on a sorted array?", expected: "O(log n)", grader: "choice" },
  { id: "tool-01", category: "tool-use", prompt: "Convert 5 kilometres to metres. Give the number.", expected: 5000, grader: "numeric" },
  { id: "tool-02", category: "tool-use", prompt: "Calculate 15 squared. Give the number.", expected: 225, grader: "numeric" },
  { id: "tool-03", category: "tool-use", prompt: "What is 1 hour in seconds?", expected: 3600, grader: "numeric" }
]);

function numericValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value ?? "").trim();
  const fraction = /^([+-]?\d+)\s*\/\s*(\d+)$/.exec(text);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator === 0 ? NaN : Number(fraction[1]) / denominator;
  }
  const number = Number(text);
  return Number.isFinite(number) ? number : NaN;
}

export function gradeNumeric(response, expected, tolerance = 1e-6) {
  const text = String(response ?? "");
  const matches = text.match(/[+-]?(?:\d+\s*\/\s*\d+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/g) || [];
  const actual = matches.length ? numericValue(matches[matches.length - 1]) : NaN;
  const target = numericValue(expected);
  const passed = Number.isFinite(actual) && Number.isFinite(target) &&
    Math.abs(actual - target) <= Math.max(0, Number(tolerance) || 0);
  return { passed, score: passed ? 1 : 0, actual: Number.isFinite(actual) ? actual : null, expected: target };
}

function normalizeChoice(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

export function gradeChoice(response, expected) {
  const actual = normalizeChoice(response);
  const target = normalizeChoice(expected);
  let passed = false;
  if (target) {
    const padded = " " + actual + " ";
    const needle = " " + target + " ";
    let offset = padded.indexOf(needle);
    while (offset >= 0) {
      const before = padded.slice(0, offset).trimEnd();
      const after = padded.slice(offset + needle.length);
      const negatedBefore = /(?:^|\\s)(?:not|no|never|isnt|incorrect|wrong)\\s*$/u.test(before);
      const negatedAfter = /^\\s*(?:is|was|seems)\\s+(?:not|incorrect|wrong|false)\\b/u.test(after) ||
        /^\\s*(?:not\\s+correct|incorrect|wrong)\\b/u.test(after);
      if (!negatedBefore && !negatedAfter) {
        passed = true;
        break;
      }
      offset = padded.indexOf(needle, offset + 1);
    }
  }
  return { passed, score: passed ? 1 : 0, expected: target };
}

function responseText(reply) {
  if (typeof reply === "string") return reply;
  if (typeof reply?.content === "string") return reply.content;
  if (typeof reply?.text === "string") return reply.text;
  return "";
}

export async function runBenchmark(router, { cases = CASES, now = () => new Date() } = {}) {
  const execute = typeof router === "function" ? router :
    router?.route || router?.chat || router?.complete || router?.run;
  if (typeof execute !== "function") throw new TypeError("A provider router function is required.");

  const results = [];
  for (const item of cases) {
    try {
      const reply = await execute.call(router, {
        messages: [{ role: "user", content: item.prompt }]
      });
      const text = responseText(reply);
      const grade = item.grader === "numeric"
        ? gradeNumeric(text, item.expected, item.tolerance)
        : gradeChoice(text, item.expected);
      results.push({
        id: item.id,
        category: item.category,
        status: "scored",
        passed: grade.passed,
        score: grade.score,
        responseHash: createHash("sha256").update(text).digest("hex"),
        provider: reply?.provider ?? null
      });
    } catch (error) {
      results.push({
        id: item.id,
        category: item.category,
        status: "error",
        passed: false,
        score: null,
        responseHash: null,
        // Never persist provider-supplied exception text: it may contain credentials or prompts.
        error: "PROVIDER_ERROR"
      });
    }
  }
  const scored = results.filter(item => item.status === "scored");
  const passed = scored.filter(item => item.passed).length;
  const errors = results.filter(item => item.status === "error").length;
  return {
    id: randomUUID(),
    createdAt: now().toISOString(),
    results,
    summary: {
      total: results.length,
      scored: scored.length,
      passed,
      failed: scored.length - passed,
      errors,
      score: scored.length ? passed / scored.length : null
    }
  };
}

function sanitizeResult(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new TypeError("Benchmark result entries must be objects.");
  }
  const result = {};
  if (typeof item.id === "string") result.id = item.id.slice(0, 80);
  if (typeof item.category === "string") result.category = item.category.slice(0, 40);
  if (item.status === "scored" || item.status === "error") result.status = item.status;
  if (typeof item.passed === "boolean") result.passed = item.passed;
  if (item.score === null || (typeof item.score === "number" && Number.isFinite(item.score))) result.score = item.score;
  if (typeof item.responseHash === "string" && /^[a-f0-9]{64}$/i.test(item.responseHash)) {
    result.responseHash = item.responseHash.toLowerCase();
  }
  if (typeof item.provider === "string" && /^[a-z0-9._-]{1,40}$/i.test(item.provider)) {
    result.provider = item.provider;
  }
  // Do not copy arbitrary fields or exception text into persistent benchmark records.
  if (item.status === "error") result.error = "PROVIDER_ERROR";
  return result;
}

function sanitizeRun(run, id) {
  const safe = {
    id,
    results: run.results.map(sanitizeResult)
  };
  if (typeof run.createdAt === "string" && run.createdAt.length <= 64) safe.createdAt = run.createdAt;
  if (run.summary && typeof run.summary === "object" && !Array.isArray(run.summary)) {
    const summary = {};
    for (const key of ["total", "scored", "passed", "failed", "errors"]) {
      if (Number.isSafeInteger(run.summary[key]) && run.summary[key] >= 0) summary[key] = run.summary[key];
    }
    if (run.summary.score === null ||
        (typeof run.summary.score === "number" && Number.isFinite(run.summary.score))) {
      summary.score = run.summary.score;
    }
    safe.summary = summary;
  }
  return safe;
}

export async function saveRun(run, directory) {
  if (!run || typeof run !== "object" || !Array.isArray(run.results)) {
    throw new TypeError("A benchmark run is required.");
  }
  const id = String(run.id || randomUUID());
  if (!/^[0-9a-f-]{16,64}$/i.test(id)) throw new TypeError("Benchmark run ID is invalid.");
  const safeRun = sanitizeRun(run, id);
  await mkdir(directory, { recursive: true });
  const file = join(directory, id + ".json");
  await writeFile(file, JSON.stringify(safeRun, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
  return file;
}

export async function listRuns(directory) {
  let names;
  try {
    names = await readdir(directory);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const runs = [];
  for (const name of names.filter(value => /^[0-9a-f-]{16,64}\.json$/i.test(value)).sort()) {
    try {
      const parsed = JSON.parse(await readFile(join(directory, name), "utf8"));
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.results)) {
        // Sanitize legacy records on read as well; never return persisted raw prompts/responses.
        runs.push(sanitizeRun(parsed, name.slice(0, -5)));
      }
    } catch {
      // Ignore malformed files; a damaged historical record is not overwritten.
    }
  }
  return runs.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}
