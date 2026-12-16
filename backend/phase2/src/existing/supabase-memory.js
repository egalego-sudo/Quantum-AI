const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function requireUserId(value) {
  if (typeof value !== "string" || !UUID.test(value)) fail("Authenticated user is required.", 401);
  return value;
}
function safeText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}
function terms(value) {
  return [...new Set(String(value ?? "").normalize("NFKC").toLocaleLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])];
}
function fail(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}
export function createSupabaseMemory({ url, serviceRoleKey, fetchImpl = fetch } = {}) {
  const baseUrl = String(url ?? "").replace(/\/+$/, "");
  let secureBase = false;
  try {
    const parsed = new URL(baseUrl);
    secureBase = parsed.protocol === "https:" && !parsed.username && !parsed.password &&
      (parsed.pathname === "" || parsed.pathname === "/") && !parsed.search && !parsed.hash;
  } catch {}
  const configured = Boolean(secureBase && serviceRoleKey);
  async function request(path, { method = "GET", body, prefer } = {}) {
    if (!configured) fail("Cloud memory database is not configured.", 503);
    const headers = {
      apikey: serviceRoleKey,
      authorization: "Bearer " + serviceRoleKey,
      accept: "application/json"
    };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (prefer) headers.prefer = prefer;
    const response = await fetchImpl(baseUrl + path, {
      method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(12_000)
    });
    const payload = response.status === 204 ? null : await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(String(payload?.message || payload?.details || "Cloud memory request failed.").slice(0, 240));
      error.statusCode = response.status === 401 || response.status === 403 ? 503 :
        response.status === 404 ? 404 : response.status === 409 ? 409 :
        response.status === 429 ? 429 :
        response.status === 400 || response.status === 422 ? 400 : 502;
      throw error;
    }
    return payload;
  }
  return Object.freeze({
    get configured() { return configured; },
    async save(userId, { key, value, namespace = "default", tags = [], consent } = {}) {
      if (consent !== true) fail("Explicit memory opt-in is required.", 403);
      const entryKey = safeText(key, 160), entryNamespace = safeText(namespace, 80);
      requireUserId(userId);
      if (!entryKey || !entryNamespace) fail("Memory key and namespace are required.");
      const encoded = JSON.stringify(value);
      if (encoded === undefined || Buffer.byteLength(encoded, "utf8") > 32 * 1024) {
        fail("Memory content must be valid JSON and no larger than 32 KiB.");
      }
      const safeTags = Array.isArray(tags) ?
        [...new Set(tags.slice(0, 20).map(tag => safeText(tag, 50)).filter(Boolean))] : [];
      const rows = await request("/rest/v1/user_memory_entries?on_conflict=user_id%2Cnamespace%2Centry_key&select=id,user_id,namespace,entry_key,content,tags,created_at,updated_at", {
        method: "POST",
        body: { user_id: userId, namespace: entryNamespace, entry_key: entryKey, content: value, tags: safeTags },
        prefer: "resolution=merge-duplicates,return=representation"
      });
      return Array.isArray(rows) ? rows[0] ?? null : null;
    },
    async search(userId, { namespace, query = "", limit = 10 } = {}) {
      requireUserId(userId);
      const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(20, Math.floor(Number(limit)))) : 10;
      const params = new URLSearchParams({
        user_id: "eq." + userId,
        select: "id,namespace,entry_key,content,tags,created_at,updated_at",
        order: "updated_at.desc",
        limit: "100"
      });
      if (namespace) params.set("namespace", "eq." + safeText(namespace, 80));
      const rows = await request("/rest/v1/user_memory_entries?" + params.toString());
      const queryTerms = terms(String(query ?? "").slice(0, 500));
      if (!queryTerms.length) return (Array.isArray(rows) ? rows : []).slice(0, safeLimit);
      return (Array.isArray(rows) ? rows : []).map(row => {
        const key = new Set(terms(row.entry_key));
        const tags = new Set(terms((row.tags || []).join(" ")));
        const content = new Set(terms(JSON.stringify(row.content ?? "")));
        let score = 0, coverage = 0;
        for (const term of queryTerms) {
          const weight = (key.has(term) ? 6 : 0) + (tags.has(term) ? 4 : 0) + (content.has(term) ? 1 : 0);
          if (weight) coverage++;
          score += weight;
        }
        return { row, score: score * (0.5 + coverage / queryTerms.length / 2), coverage };
      }).filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score || b.coverage - a.coverage ||
          String(b.row.updated_at).localeCompare(String(a.row.updated_at)))
        .slice(0, safeLimit).map(item => item.row);
    },
    async remove(userId, id) {
      if (!userId) fail("Authenticated user is required.", 401);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id))) {
        fail("Memory entry ID is invalid.");
      }
      const params = new URLSearchParams({ id: "eq." + id, user_id: "eq." + userId, select: "id" });
      const rows = await request("/rest/v1/user_memory_entries?" + params.toString(), {
        method: "DELETE", prefer: "return=representation"
      });
      return Array.isArray(rows) && rows.length > 0;
    }
  });
}
