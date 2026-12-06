import { readdir, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

const DEFAULT_LIMITS = Object.freeze({ maxFiles: 5_000, maxFileBytes: 1_000_000, maxTotalBytes: 20_000_000, maxDepth: 32 });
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

function safeLimits(limits) {
  const result = { ...DEFAULT_LIMITS };
  for (const key of Object.keys(DEFAULT_LIMITS)) {
    if (limits[key] === undefined) continue;
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1) throw new TypeError(`${key} must be a positive safe integer.`);
    result[key] = Math.min(limits[key], DEFAULT_LIMITS[key]);
  }
  return result;
}

function tokenize(value) {
  return (String(value ?? "").toLocaleLowerCase().match(TOKEN) || []).filter(term => term.length > 1);
}

function declarationsIn(source) {
  const symbols = [];
  for (const expression of DECLARATIONS) {
    expression.lastIndex = 0;
    for (const match of source.matchAll(expression)) {
      const line = source.slice(0, match.index).split("\n").length;
      symbols.push({ name: match[1], line, kind: /\b(class|interface|enum|object|record|struct|trait)\b/.test(match[0]) ? "type" : "callable-or-value" });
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
  if (base === ".." || base.startsWith("../") || path.posix.isAbsolute(base)) return null;
  const candidates = [base, ...[".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".kt", ".java", ".py", ".kts", ".gradle", ".yml", ".yaml"].map(ext => base + ext), ...["index.js", "index.ts", "__init__.py"].map(name => path.posix.join(base, name))];
  return candidates.find(candidate => knownPaths.has(candidate)) || null;
}

function findingsIn(pathname, source, maxFindings) {
  const findings = [];
  for (const rule of RISK_PATTERNS) {
    rule.pattern.lastIndex = 0;
    const globalPattern = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`);
    for (const match of source.matchAll(globalPattern)) {
      findings.push({ rule: rule.id, severity: rule.severity, path: pathname, line: source.slice(0, match.index).split("\n").length, description: rule.description });
      if (findings.length >= maxFindings) return findings;
    }
  }
  return findings;
}

/**
 * Bounded, read-only repository indexing. Source contents are scanned and then
 * discarded; the returned index retains only terms, symbols, and import metadata.
 */
export async function indexRepository(root, { limits = {} } = {}) {
  if (typeof root !== "string" || !root.trim()) throw new TypeError("A repository root directory is required.");
  const bounds = safeLimits(limits);
  const absoluteRoot = await realpath(path.resolve(root));
  const rootInfo = await stat(absoluteRoot);
  if (!rootInfo.isDirectory()) throw new TypeError("Repository root must be a directory.");
  const files = [];
  const findings = [];
  let totalBytes = 0;
  let truncated = false;
  async function walk(directory, depth) {
    if (depth > bounds.maxDepth) { truncated = true; return; }
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= bounds.maxFiles || totalBytes >= bounds.maxTotalBytes) { truncated = true; return; }
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) await walk(fullPath, depth + 1);
      } else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        const relativePath = path.relative(absoluteRoot, fullPath).split(path.sep).join("/");
        if (!relativePath || relativePath.startsWith("../") || path.posix.isAbsolute(relativePath)) continue;
        let metadata;
        try { metadata = await stat(fullPath); } catch { continue; }
        if (!metadata.isFile() || metadata.size > bounds.maxFileBytes || totalBytes + metadata.size > bounds.maxTotalBytes) { truncated = true; continue; }
        let buffer;
        try { buffer = await readFile(fullPath); } catch { continue; }
        if (buffer.byteLength > bounds.maxFileBytes || totalBytes + buffer.byteLength > bounds.maxTotalBytes) { truncated = true; continue; }
        totalBytes += buffer.byteLength;
        const source = buffer.toString("utf8");
        const language = EXTENSIONS.get(path.extname(entry.name).toLowerCase());
        const symbols = declarationsIn(source);
        const imports = importsIn(source, language);
        const termFrequencies = new Map();
        for (const term of tokenize(source)) termFrequencies.set(term, (termFrequencies.get(term) || 0) + 1);
        const pathTerms = new Set(tokenize(relativePath));
        const symbolTerms = new Set(tokenize(symbols.map(symbol => symbol.name).join(" ")));
        files.push({ path: relativePath, language, bytes: buffer.byteLength, symbols, imports, termFrequencies, pathTerms, symbolTerms });
        if (findings.length < 500) findings.push(...findingsIn(relativePath, source, 500 - findings.length));
      }
    }
  }
  await walk(absoluteRoot, 0);
  const knownPaths = new Set(files.map(file => file.path));
  const edges = [];
  for (const file of files) for (const specifier of file.imports) {
    const target = resolveLocalImport(file.path, specifier, knownPaths);
    if (target) edges.push({ from: file.path, to: target, specifier });
  }
  const documentFrequency = new Map();
  for (const file of files) {
    const terms = new Set([...file.termFrequencies.keys(), ...file.pathTerms, ...file.symbolTerms]);
    for (const term of terms) documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
  }
  return { root: absoluteRoot, files, edges, findings, documentFrequency, truncated, totalBytes, maxFiles: bounds.maxFiles };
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
    fileCount: index.files.length, totalBytes: index.totalBytes, truncated: index.truncated, languages,
    components: [...components.values()].map(item => ({ ...item, dependencies: [...item.dependencies].sort() })).sort((a, b) => a.name.localeCompare(b.name)),
    symbolCount: index.files.reduce((sum, file) => sum + file.symbols.length, 0), localDependencyCount: index.edges.length,
    files: index.files.map(({ path: filePath, language, bytes, symbols, imports }) => ({ path: filePath, language, bytes, symbolCount: symbols.length, imports: imports.length }))
  };
}

export function searchRepository(index, query, { limit = 20 } = {}) {
  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length) return [];
  const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(100, Math.floor(Number(limit)))) : 20;
  const totalDocs = Math.max(1, index.files.length);
  return index.files.map(file => {
    let score = 0;
    for (const term of queryTerms) {
      const frequency = file.termFrequencies.get(term) || 0;
      const inPath = file.pathTerms.has(term);
      const inSymbol = file.symbolTerms.has(term);
      if (!frequency && !inPath && !inSymbol) continue;
      const documentFrequency = index.documentFrequency.get(term) || 0;
      const idf = Math.log(1 + (totalDocs - documentFrequency + 0.5) / (documentFrequency + 0.5));
      score += idf * ((frequency * 2.2) / (frequency + 1.2)) + (inPath ? 2 : 0) + (inSymbol ? 3 : 0);
    }
    return { path: file.path, language: file.language, score: Number(score.toFixed(4)), matchedTerms: queryTerms.filter(term => file.termFrequencies.has(term) || file.pathTerms.has(term) || file.symbolTerms.has(term)), symbols: file.symbols.filter(symbol => queryTerms.some(term => tokenize(symbol.name).includes(term))).slice(0, 20) };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, safeLimit);
}

export function inspectRepositoryRisks(index) {
  return (index.findings || []).slice(0, 500).map(item => ({ ...item }));
}

export function repositoryHealth(index, findings = inspectRepositoryRisks(index)) {
  const failed = index.truncated || findings.some(item => item.severity === "high-review");
  return {
    status: failed ? "needs-review" : "indexed",
    score: Math.max(0, 100 - findings.reduce((score, item) => score + (item.severity === "high-review" ? 20 : 4), 0)),
    indexedFiles: index.files.length, dependencyEdges: index.edges.length, findings: findings.length, truncated: index.truncated, evidenceOnly: true
  };
}

export const REPOSITORY_INDEX_LIMITS = DEFAULT_LIMITS;
