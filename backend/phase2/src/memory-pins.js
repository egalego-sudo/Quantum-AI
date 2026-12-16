const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COLS = "id,namespace,entry_key,content,tags,pinned,pinned_at,created_at,updated_at";
export const MAX_PINNED = 20;
const MSG = {
  400: "Invalid request.", 401: "Authentication required.", 403: "Not permitted.",
  404: "Memory entry not found.", 409: "Conflict.", 429: "Pinned limit reached.",
  502: "Memory service unavailable.", 503: "Memory service unavailable."
};
function fail(status, message) {
  const error = new Error(message ?? MSG[status] ?? "Request failed.");
  error.statusCode = status;
  throw error;
}
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
export function sanitizeValue(value, depth = 0) {
  if (depth > 8) return null;
  if (typeof value === "string") return esc(value);
  if (Array.isArray(value)) return value.slice(0, 200).map(item => sanitizeValue(item, depth + 1));
  if (value && typeof value === "object") {
    const output = {};
    for (const [key, item] of Object.entries(value).slice(0, 200)) {
      if (key === "__proto__" || key === "constructor") continue;
      output[esc(key)] = sanitizeValue(item, depth + 1);
    }
    return output;
  }
  return value;
}
export function sanitizeRow(row) {
  if (!row) return null;
  return {
    id: row.id, namespace: esc(String(row.namespace ?? "")),
    entry_key: esc(String(row.entry_key ?? "")), content: sanitizeValue(row.content),
    tags: (Array.isArray(row.tags) ? row.tags : []).map(tag => esc(String(tag))),
    pinned: row.pinned === true, pinned_at: row.pinned_at ?? null,
    created_at: row.created_at, updated_at: row.updated_at
  };
}
export function createMemoryPins({
  url, serviceRoleKey, fetchImpl = fetch, retries = 2, backoffMs = 100, maxPinned = MAX_PINNED
} = {}) {
  const base = String(url ?? "").replace(/\/+$/, "");
  let secureBase = false;
  try {
    const parsed = new URL(base);
    secureBase = parsed.protocol === "https:" && !parsed.username && !parsed.password &&
      (parsed.pathname === "" || parsed.pathname === "/") && !parsed.search && !parsed.hash;
  } catch {}
  const configured = Boolean(secureBase && serviceRoleKey);
  async function once(path, { method = "GET", body, prefer } = {}) {
    const headers = {
      apikey: serviceRoleKey, authorization: "Bearer " + serviceRoleKey,
      accept: "application/json"
    };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (prefer) headers.prefer = prefer;
    const response = await fetchImpl(base + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error", signal: AbortSignal.timeout(12_000)
    });
    const payload = response.status === 204 ? null : await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error("upstream");
      error.upstream = response.status;
      // Preserve PostgreSQL's SQLSTATE so the database-enforced pin cap
      // can be translated into the same public 429 response as the pre-check.
      error.upstreamCode = String(payload?.code ?? "");
      throw error;
    }
    return payload;
  }
  async function request(path, options = {}) {
    if (!configured) fail(503);
    const method = options.method ?? "GET";
    const retryable = method === "GET" || method === "PATCH";
    for (let attempt = 0; ; attempt++) {
      try { return await once(path, options); }
      catch (error) {
        const transient = error.upstream === undefined || [500, 502, 503, 504].includes(error.upstream);
        if (transient && retryable && attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, backoffMs * 2 ** attempt));
          continue;
        }
        if (error.upstreamCode === "54000") fail(429);
        if (error.upstream === 400 || error.upstream === 422) fail(400);
        if (error.upstream === 401 || error.upstream === 403) fail(503);
        if (error.upstream === 404) fail(404);
        if (error.upstream === 409) fail(409);
        fail(502);
      }
    }
  }
  const need = (userId, id) => {
    if (!userId || typeof userId !== "string" || !UUID.test(userId)) fail(401);
    if (id !== undefined && !UUID.test(String(id))) fail(400, "Memory entry ID is invalid.");
  };
  const query = values => new URLSearchParams(values).toString();
  async function setPin(userId, id, pinned) {
    need(userId, id);
    const filter = { id: "eq." + id, user_id: "eq." + userId };
    const current = await request("/rest/v1/user_memory_entries?" + query({ ...filter, select: "id,pinned" }));
    if (!Array.isArray(current) || !current.length) fail(404);
    if (pinned && current[0].pinned === true) {
      const rows = await request("/rest/v1/user_memory_entries?" + query({ ...filter, select: COLS }));
      return sanitizeRow(rows?.[0]);
    }
    if (pinned) {
      const rows = await request("/rest/v1/user_memory_entries?" + query({
        user_id: "eq." + userId, pinned: "eq.true", select: "id"
      }));
      if (!Array.isArray(rows)) fail(502);
      if (rows.length >= maxPinned) fail(429);
    }
    const updated = await request("/rest/v1/user_memory_entries?" + query({ ...filter, select: COLS }), {
      method: "PATCH",
      body: { pinned, pinned_at: pinned ? new Date().toISOString() : null },
      prefer: "return=representation"
    });
    if (!Array.isArray(updated) || !updated.length) fail(404);
    return sanitizeRow(updated[0]);
  }
  return Object.freeze({
    async pin(userId, id) { return setPin(userId, id, true); },
    async unpin(userId, id) { return setPin(userId, id, false); },
    async listPinned(userId, { limit = 20 } = {}) {
      need(userId);
      const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(100, Math.floor(Number(limit)))) : 20;
      const rows = await request("/rest/v1/user_memory_entries?" + query({
        user_id: "eq." + userId, pinned: "eq.true", select: COLS,
        order: "pinned_at.desc", limit: String(safeLimit)
      }));
      return (Array.isArray(rows) ? rows : []).map(sanitizeRow);
    },
    async get(userId, id) {
      need(userId, id);
      const rows = await request("/rest/v1/user_memory_entries?" + query({
        user_id: "eq." + userId, id: "eq." + id, select: COLS, limit: "1"
      }));
      return Array.isArray(rows) && rows.length ? sanitizeRow(rows[0]) : null;
    }
  });
}
