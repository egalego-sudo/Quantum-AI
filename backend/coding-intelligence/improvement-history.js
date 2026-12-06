import { open, readFile, rename, stat } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_RECORDS = 2_000;

/**
 * Append-only, bounded local history adapter. Configure a durable private volume
 * for persistence across service restarts; absent configuration is explicitly
 * non-persistent and never creates a file in an implicit location.
 */
export class ImprovementHistory {
  #file;
  #records = [];
  #maxBytes;
  #maxRecords;
  #queue = Promise.resolve();

  constructor({ filePath = process.env.QUANTUM_IMPROVEMENT_HISTORY_PATH, maxBytes = DEFAULT_MAX_BYTES, maxRecords = DEFAULT_MAX_RECORDS } = {}) {
    this.#file = filePath ? path.resolve(filePath) : null;
    this.#maxBytes = Math.max(1024, Math.min(50 * 1024 * 1024, Math.floor(maxBytes)));
    this.#maxRecords = Math.max(10, Math.min(20_000, Math.floor(maxRecords)));
  }

  get persistent() { return Boolean(this.#file); }

  async initialize() {
    if (!this.#file) return { persistent: false, records: 0 };
    let info;
    try { info = await stat(this.#file); }
    catch (error) { if (error.code === "ENOENT") return { persistent: true, records: 0 }; throw error; }
    if (!info.isFile() || info.size > this.#maxBytes) throw new Error("Improvement history path must be a bounded regular file.");
    const handle = await open(this.#file, "r");
    try {
      const content = await handle.readFile({ encoding: "utf8" });
      const lines = content.split("\n").filter(Boolean).slice(-this.#maxRecords);
      this.#records = lines.map(line => JSON.parse(line)).filter(record => record && typeof record.id === "string");
    } finally { await handle.close(); }
    return { persistent: true, records: this.#records.length };
  }

  async append(record) {
    const clean = sanitizeRecord(record);
    const operation = this.#queue.then(async () => {
      const next = [...this.#records, clean].slice(-this.#maxRecords);
      if (this.#file) {
        const serialized = next.map(item => JSON.stringify(item)).join("\n") + "\n";
        if (Buffer.byteLength(serialized, "utf8") > this.#maxBytes) throw new Error("Improvement history storage limit reached.");
        const temporary = this.#file + "." + randomUUID() + ".tmp";
        const tempHandle = await open(temporary, "wx", 0o600);
        try { await tempHandle.writeFile(serialized, "utf8"); await tempHandle.sync(); }
        finally { await tempHandle.close(); }
        try { await rename(temporary, this.#file); }
        catch (error) { await import("node:fs/promises").then(fs => fs.unlink(temporary).catch(() => {})); throw error; }
      }
      this.#records = next;
      return structuredClone(clean);
    });
    this.#queue = operation.catch(() => {});
    return operation;
  }

  list({ limit = 50 } = {}) {
    const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(100, Math.floor(Number(limit)))) : 50;
    return this.#records.slice(-safeLimit).reverse().map(record => structuredClone(record));
  }
}

function sanitizeRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new TypeError("History record must be an object.");
  const allowedStates = new Set(["discovered", "planned", "proposal-created", "approved", "rejected", "tested", "blocked"]);
  if (!allowedStates.has(record.status)) throw new TypeError("History record status is invalid.");
  const taskId = typeof record.taskId === "string" ? record.taskId.trim() : "";
  const summary = typeof record.summary === "string" ? record.summary.trim() : "";
  if (!taskId || taskId.length > 80 || !summary || summary.length > 500) throw new TypeError("History record task ID and summary are required and bounded.");
  const evidence = Array.isArray(record.evidence) ? record.evidence.slice(0, 30) : [];
  if (evidence.some(value => typeof value !== "string" || !value.trim() || value.length > 300)) throw new TypeError("History evidence must be bounded text references.");
  return { id: randomUUID(), taskId, status: record.status, summary, evidence: evidence.map(value => value.trim()), createdAt: new Date().toISOString() };
}
