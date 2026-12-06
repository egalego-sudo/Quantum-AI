import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_LIMITS = Object.freeze({ maxFiles: 5_000, maxFileBytes: 1_000_000, maxTotalBytes: 20_000_000 });
const EXTENSIONS = new Map([
  [".kt", "kotlin"], [".java", "java"], [".py", "python"], [".js", "javascript"],
  [".mjs", "javascript"], [".cjs", "javascript"], [".ts", "typescript"], [".tsx", "typescript"],
  [".jsx", "javascript"], [".gradle", "gradle"], [".kts", "gradle"], [".yml", "yaml"], [".yaml", "yaml"]
]);
const IGNORED_DIRS = new Set([
  ".git", ".gradle", ".idea", ".next", ".venv", "node_modules", "build", "dist", "target", "vendor"
]);
const TOKEN = /[\p{L}\p{N}_$.-]+/gu;
const DECLARATIONS = [
  /\b(?:class|interface|enum|object|record|struct|trait)\s+([\p{L}_$][\p{L}\p{N}_$]*)/gu,
  /\b(?:fun|function|def)\s+([\p{L}_$][\p{L}\p{N}_$]*)/gu,
  /\b(?:const|let|var)\s+([\p{L}_$][\p{L}\p{N}_$]*)\s*(?::[^=;]+)?\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>/gu
];
const SECRET_PATTERN = /(?:api[_-]?key|access[_-]?token|password|secret)\s*[:=]\s*["'`](?!\s*(?:\$\{|\$|\{|<|your\b|example\b|changeme\b|\*+))[A-Za-z0-9_\-/+=]{12,}/i;
const RISK_PATTERNS = [
  { id: "dynamic-evaluation", pattern: /\beval\s*\(|new\s+Function\s*\(/g, severity: "review", description: "Dynamic code evaluation marker; inspect the caller and input provenance." },
  { id: "process-execution", pattern: /\b(?:exec|execSync|spawn|spawnSync)\s*\(/g, severity: "review", description: "Process execution marker; verify command construction and execution boundary." },
  { id: "embedded-secret-candidate", pattern: SECRET_PATTERN, severity: "high-review", description: "Possible hard-coded credential; verify without exposing the matched value." },
  { id: "unbounded-network-fetch", pattern: /\bfetch\s*\(/g, severity: "review", description: "Network request marker; verify destination, timeout, redirect and response-size controls." }
];

function normalizeRelative(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function tokenize(value) {
  return (String(value ?? "").toLocaleLowerCase().match(TOKEN) || []).filter(term => term.length > 1);
}

function declarationsIn(source) {
  const symbols = [];
  for (const expression of DECLARATIONS) {
    expression.lastIndex = 0;
    for (const match of source.matchAll(expression)) {
      const prefix = source.slice(0, match.index);
      symbols.push({ name: match[1], line: prefix.split("\n").length, kind: /\b(class|interface|enum|object|record|struct|trait)\b/.test(match[0]) ? "type" : "callable-or-value" });
    }
  }
  return symbols.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
}

function importsIn(source, language) {
  const imports = new Set();
  const expressions = {
    javascript: [/\bfrom\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g],
    typescript: [/\bfrom\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g],
    python: [/^\s*from\s+([\w.]+)\s+import\b/gm, /^\s*import\s+([\w., ]+)/gm],
    kotlin: [/^\s*import\s+([\w.*]+)/gm], java: [/^\s*import\s+(?:static\s+)?([\w.*]+)/gm],
    gradle: [/\b(?:implementation|api|runtimeOnly|testImplementation)\s*\(\s*["']([^"']+)["']\s*\)/g],
    yaml: [/^\s*(?:uses|include)\s*:\s*["']?([^\s"']+)/gm]
  }[language] || [];
  for (const expression of expressions) {
    expression.lastIndex = 0;
    for (const match of source.matchAll(expression)) {
      const value = match[1].split(",")[0].trim();
      if (value) imports.add(value);
    }
  }
  return [...imports].slice(0, 250);
}

function resolveLocalImport(sourcePath, specifier, knownPaths) {
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(sourcePath), specifier.replace(/^\//, "")));
  if (base === ".." || base.startsWith("../")) return null;
  const candidates = [base, ...[".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".kt", ".java", ".py", ".kts", ".gradle", ".yml", ".yaml"].map(ext => base + ext), ...["index.js", "index.ts", "__init__.py"].map(name => path.posix.join(base, name))];
  return candidates.find(candidate => knownPaths.has(candidate)) || null;
}

/**
 * Bounded, read-only repository indexing. This extracts syntax-shaped signals
 * from source text; it is not a full compiler, language server, or proof of correctness.
 */
export async function indexRepository(root, { limits = {} } = {}) {
  const absoluteRoot = path.resolve(root);
  const bounds = { ...DEFAULT_LIMITS, ...limits };
  const files = [];
  let totalBytes = 0;
  let truncated = false;
  async function walk(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= bounds.maxFiles || totalBytes >= bounds.maxTotalBytes) { truncated = true; return; }
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith(".")) await walk(fullPath);
      } else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        const info = await readFile(fullPath).then(data => data, () => null);
        if (!info) continue;
        if (info.byteLength > bounds.maxFileBytes || totalBytes + info.byteLength > bounds.maxTotalBytes) { truncated = true; continue; }
        totalBytes += info.byteLength;
        const relativePath = normalizeRelative(absoluteRoot, fullPath);
        const language = EXTENSIONS.get(path.extname(entry.name).toLowerCase());
        const source = info.toString("utf8");
        files.push({ path: relativePath, language, bytes: info.byteLength, symbols: declarationsIn(source), imports: importsIn(source, language), source });
      }
    }
  }
  await walk(absoluteRoot);
  const knownPaths = new Set(files.map(file => file.path));
  const edges = [];
  for (const file of files) for (const specifier of file.imports) {
    const target = resolveLocalImport(file.path, specifier, knownPaths);
    if (target) edges.push({ from: file.path, to: target, specifier });
  }
  return { root: absoluteRoot, files, edges, truncated, totalBytes, maxFiles: bounds.maxFiles };
}

export function buildArchitectureMap(index) {
  const languages = {};
  const components = new Map();
  for (const file of index.files) {
    languages[file.language] = (languages[file.language] || 0) + 1;
    const component = file.path.split("/")[0] || ".";
    const summary = components.get(component) || { name: component, files: 0, symbols: 0, dependencies: new Set() };
    summary.files++;
    summary.symbols += file.symbols.length;
    components.set(component, summary);
  }
  for (const edge of index.edges) {
    const from = edge.from.split("/")[0] || ".";
    const to = edge.to.split("/")[0] || ".";
    if (from !== to) components.get(from)?.dependencies.add(to);
  }
  return {
    fileCount: index.files.length,
    totalBytes: index.totalBytes,
    truncated: index.truncated,
    languages,
    components: [...components.values()].map(item => ({ ...item, dependencies: [...item.dependencies].sort() })).sort((a, b) => a.name.localeCompare(b.name)),
    symbolCount: index.files.reduce((sum, file) => sum + file.symbols.length, 0),
    localDependencyCount: index.edges.length,
    files: index.files.map(({ path: filePath, language, bytes, symbols, imports }) => ({ path: filePath, language, bytes, symbolCount: symbols.length, imports: imports.length }))
  };
}

export function searchRepository(index, query, { limit = 20 } = {}) {
  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length) return [];
  const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(100, Math.floor(Number(limit)))) : 20;
  const totalDocs = Math.max(1, index.files.length);
  return index.files.map(file => {
    const symbolText = file.symbols.map(symbol => symbol.name).join(" ");
    const contentTerms = tokenize(file.source);
    const counts = new Map();
    for (const term of contentTerms) counts.set(term, (counts.get(term) || 0) + 1);
    const pathTerms = new Set(tokenize(file.path));
    const symbolTerms = new Set(tokenize(symbolText));
    let score = 0;
    for (const term of queryTerms) {
      const frequency = counts.get(term) || 0;
      if (!frequency && !pathTerms.has(term) && !symbolTerms.has(term)) continue;
      const documentFrequency = index.files.filter(candidate => tokenize(candidate.source + " " + candidate.path + " " + candidate.symbols.map(item => item.name).join(" ")).includes(term)).length;
      const inverseDocumentFrequency = Math.log(1 + (totalDocs - documentFrequency + 0.5) / (documentFrequency + 0.5));
      score += inverseDocumentFrequency * ((frequency * 2.2) / (frequency + 1.2)) + (pathTerms.has(term) ? 2 : 0) + (symbolTerms.has(term) ? 3 : 0);
    }
    return { path: file.path, language: file.language, score: Number(score.toFixed(4)), matchedTerms: queryTerms.filter(term => counts.has(term) || pathTerms.has(term) || symbolTerms.has(term)), symbols: file.symbols.filter(symbol => queryTerms.some(term => tokenize(symbol.name).includes(term))).slice(0, 20) };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, safeLimit);
}

export function inspectRepositoryRisks(index) {
  const findings = [];
  for (const file of index.files) {
    const lines = file.source.split("\n");
    for (const rule of RISK_PATTERNS) {
      rule.pattern.lastIndex = 0;
      for (const match of file.source.matchAll(rule.pattern)) {
        const line = file.source.slice(0, match.index).split("\n").length;
        findings.push({ rule: rule.id, severity: rule.severity, path: file.path, line, description: rule.description });
        if (findings.length >= 500) return findings;
      }
    }
    // Record no source excerpts or matched values, reducing accidental secret disclosure.
    void lines;
  }
  return findings;
}

export function repositoryHealth(index, findings = inspectRepositoryRisks(index)) {
  const failed = index.truncated || findings.some(item => item.severity === "high-review");
  return {
    status: failed ? "needs-review" : "indexed",
    score: Math.max(0, 100 - findings.reduce((score, item) => score + (item.severity === "high-review" ? 20 : 4), 0)),
    indexedFiles: index.files.length,
    dependencyEdges: index.edges.length,
    findings: findings.length,
    truncated: index.truncated,
    evidenceOnly: true
  };
}

export const REPOSITORY_INDEX_LIMITS = DEFAULT_LIMITS;
