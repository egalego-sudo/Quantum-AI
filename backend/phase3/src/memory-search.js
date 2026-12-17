const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COLUMNS = "id,user_id,namespace,entry_key,content,tags,created_at,updated_at";

function fail(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}

function secureBaseUrl(value) {
  try {
    const url = new URL(String(value ?? "").replace(/\/+$/, ""));
    if (url.protocol !== "https:" || url.username || url.password ||
        (url.pathname !== "" && url.pathname !== "/") || url.search || url.hash) return "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

function terms(value) {
  return [...new Set(String(value ?? "").normalize("NFKC").toLocaleLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) || [])];
}

export async function searchAll(
  { url, serviceRoleKey, fetchImpl = fetch } = {},
  userId,
  { namespace, query = "", limit = 20, pageSize = 100, maxPages = 10 } = {}
) {
  if (typeof userId !== "string" || !UUID.test(userId)) fail(401, "Authenticated user is required.");
  const base = secureBaseUrl(url);
  if (!base || !serviceRoleKey) fail(503, "Memory search is not configured.");
  const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(100, Math.floor(Number(limit)))) : 20;
  const safePageSize = Number.isFinite(Number(pageSize)) ? Math.max(1, Math.min(100, Math.floor(Number(pageSize)))) : 100;
  const safeMaxPages = Number.isFinite(Number(maxPages)) ? Math.max(1, Math.min(10, Math.floor(Number(maxPages)))) : 10;
  const safeNamespace = namespace === undefined ? "" : String(namespace).trim().slice(0, 80);
  const queryTerms = terms(String(query ?? "").slice(0, 500));
  const all = [];

  for (let page = 0; page < safeMaxPages; page++) {
    const params = new URLSearchParams({
      user_id: "eq." + userId,
      select: COLUMNS,
      order: "updated_at.desc",
      limit: String(safePageSize),
      offset: String(page * safePageSize)
    });
    if (safeNamespace) params.set("namespace", "eq." + safeNamespace);
    let response;
    try {
      response = await fetchImpl(base + "/rest/v1/user_memory_entries?" + params.toString(), {
        method: "GET",
        headers: {
          apikey: serviceRoleKey,
          authorization: "Bearer " + serviceRoleKey,
          accept: "application/json"
        },
        redirect: "error",
        signal: AbortSignal.timeout(12000)
      });
    } catch {
      fail(502, "Memory search service unavailable.");
    }
    const rows = await response.json().catch(() => null);
    if (!response.ok) {
      const status = response.status === 401 || response.status === 403 ? 503 :
        response.status === 429 ? 429 :
        response.status === 400 || response.status === 422 ? 400 : 502;
      fail(status, "Memory search service unavailable.");
    }
    if (!Array.isArray(rows)) fail(502, "Memory search returned an invalid response.");
    all.push(...rows);
    if (rows.length < safePageSize) break;
  }

  if (!queryTerms.length) return all.slice(0, safeLimit);
  return all.map(row => {
    const key = new Set(terms(row.entry_key));
    const tags = new Set(terms(Array.isArray(row.tags) ? row.tags.join(" ") : ""));
    const content = new Set(terms(JSON.stringify(row.content ?? "")));
    let score = 0;
    let coverage = 0;
    for (const term of queryTerms) {
      const weight = (key.has(term) ? 6 : 0) + (tags.has(term) ? 4 : 0) + (content.has(term) ? 1 : 0);
      if (weight) coverage++;
      score += weight;
    }
    return { row, score: score * (0.5 + coverage / queryTerms.length / 2), coverage };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || b.coverage - a.coverage ||
      String(b.row.updated_at).localeCompare(String(a.row.updated_at)))
    .slice(0, safeLimit)
    .map(item => item.row);
}
