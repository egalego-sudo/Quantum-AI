const MAX_MSGS = 50;
const MAX_BYTES = 100000;
const ROLES = new Set(["system", "user", "assistant"]);
const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);
const FALLBACK = new Set([401, 403, 404, 408, 429, 500, 502, 503, 504]);
const PROVIDER_CREDENTIALS = new WeakMap();

const PROVIDERS = Object.freeze({
  ollama: {
    keyEnv: null,
    modelEnv: "OLLAMA_MODEL",
    defaultModel: "llama3",
    defaultUrl: "http://127.0.0.1:11434/api/chat",
    local: true
  },
  groq: {
    keyEnv: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    defaultModel: "openai/gpt-oss-120b",
    defaultUrl: "https://api.groq.com/openai/v1/chat/completions",
    local: false
  },
  openrouter: {
    keyEnv: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    defaultModel: "openai/gpt-oss-120b",
    defaultUrl: "https://openrouter.ai/api/v1/chat/completions",
    local: false
  }
});

export function redact(value) {
  return String(value ?? "")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:gsk_[A-Za-z0-9_-]{8,}|sk-or-v1-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{8,})\b/g, "[REDACTED]");
}

function redactProviderMessage(value, provider) {
  let safe = redact(value);
  const credential = PROVIDER_CREDENTIALS.get(provider);
  if (credential) safe = safe.split(credential).join("[REDACTED]");
  return safe;
}

function routerError(statusCode, message) {
  const error = new Error(redact(message));
  error.statusCode = statusCode;
  return error;
}

function isLoopbackUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateRequest(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw routerError(400, "Request must be an object.");
  }
  if (!Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > MAX_MSGS) {
    throw routerError(400, "messages must contain between 1 and 50 entries.");
  }
  const messages = input.messages.map((message, index) => {
    if (!message || typeof message !== "object" || Array.isArray(message) || !ROLES.has(message.role)) {
      throw routerError(400, "Invalid message role at index " + index + ".");
    }
    if (typeof message.content !== "string" || !message.content.trim()) {
      throw routerError(400, "Message content must be non-empty text.");
    }
    return { role: message.role, content: message.content };
  });
  let bytes;
  try {
    bytes = Buffer.byteLength(JSON.stringify(messages), "utf8");
  } catch {
    throw routerError(400, "messages must be valid JSON data.");
  }
  if (bytes > MAX_BYTES) throw routerError(413, "Request messages exceed the 100000-byte limit.");

  const temperature = input.temperature === undefined ? 0.7 : Number(input.temperature);
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw routerError(400, "temperature must be between 0 and 2.");
  }
  const rawTokens = input.maxTokens ?? input.max_tokens ?? 1024;
  const maxTokens = Number(rawTokens);
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 8192) {
    throw routerError(400, "maxTokens must be an integer between 1 and 8192.");
  }
  return { messages, temperature, maxTokens };
}

export function resolveChain(env = {}) {
  const orderText = String(env.QUANTUM_PROVIDER_CHAIN ?? env.PROVIDER_CHAIN ?? "ollama,groq,openrouter");
  const requested = orderText.split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  const chain = [];
  const skipped = [];
  const seen = new Set();

  for (const name of requested) {
    if (seen.has(name)) continue;
    seen.add(name);
    const spec = PROVIDERS[name];
    if (!spec) {
      skipped.push({ provider: name, reason: "Unknown provider." });
      continue;
    }
    if (name === "ollama" && env.OLLAMA_ENABLED !== "true" && !env.OLLAMA_URL && !env.OLLAMA_MODEL) {
      skipped.push({ provider: name, reason: "Local provider is not explicitly configured." });
      continue;
    }
    const url = String(name === "ollama" ? (env.OLLAMA_URL || spec.defaultUrl) : spec.defaultUrl);
    if (spec.local && !isLoopbackUrl(url)) {
      skipped.push({ provider: name, reason: "Ollama URL must use a loopback host." });
      continue;
    }
    const key = spec.keyEnv ? String(env[spec.keyEnv] ?? "").trim() : "";
    if (spec.keyEnv && !key) {
      skipped.push({ provider: name, reason: "Required provider credential is not configured." });
      continue;
    }
    const model = String(env[spec.modelEnv] ?? spec.defaultModel).trim();
    if (!model || model.length > 160) {
      skipped.push({ provider: name, reason: "Provider model configuration is invalid." });
      continue;
    }
    const entry = Object.freeze({ provider: name, name, url, model, local: spec.local });
    PROVIDER_CREDENTIALS.set(entry, key);
    chain.push(entry);
  }
  return { chain, skipped };
}

function delay(ms) {
  if (!ms) return Promise.resolve();
  return new Promise(resolve => setTimeout(resolve, ms));
}

function extractReply(provider, payload) {
  if (provider === "ollama") {
    const content = payload?.message?.content;
    if (typeof content !== "string") return null;
    if (payload.prompt_eval_count !== undefined || payload.eval_count !== undefined) {
      return {
        content,
        usage: {
          prompt_tokens: payload.prompt_eval_count ?? 0,
          completion_tokens: payload.eval_count ?? 0,
          total_tokens: Number(payload.prompt_eval_count ?? 0) + Number(payload.eval_count ?? 0)
        }
      };
    }
    return { content };
  }
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string") return null;
  return payload.usage && typeof payload.usage === "object"
    ? { content, usage: payload.usage }
    : { content };
}

export function createProviderRouter({
  env = process.env,
  fetchImpl = fetch,
  retries = 2,
  timeoutMs = 20000,
  backoffMs = 300
} = {}) {
  const resolved = resolveChain(env);
  const safeRetries = Number.isInteger(retries) ? Math.max(0, Math.min(5, retries)) : 2;
  const safeTimeout = Number.isFinite(timeoutMs) ? Math.max(100, Math.min(120000, timeoutMs)) : 20000;
  const safeBackoff = Number.isFinite(backoffMs) ? Math.max(0, Math.min(5000, backoffMs)) : 300;

  async function route(input) {
    const request = validateRequest(input);
    const attempts = [];
    if (!resolved.chain.length) {
      const error = routerError(503, "No configured provider is available.");
      error.attempts = attempts;
      error.skipped = resolved.skipped;
      throw error;
    }

    let lastError = null;
    for (const provider of resolved.chain) {
      let moveToNextProvider = false;
      for (let attempt = 0; attempt <= safeRetries; attempt++) {
        const headers = { "content-type": "application/json", accept: "application/json" };
        const credential = PROVIDER_CREDENTIALS.get(provider);
        if (credential) headers.authorization = "Bearer " + credential;
        const body = provider.local
          ? {
              model: provider.model,
              messages: request.messages,
              stream: false,
              options: { temperature: request.temperature, num_predict: request.maxTokens }
            }
          : {
              model: provider.model,
              messages: request.messages,
              temperature: request.temperature,
              max_tokens: request.maxTokens
            };
        try {
          const response = await fetchImpl(provider.url, {
            method: "POST",
            headers,
            body: JSON.stringify(body),
            redirect: "error",
            signal: AbortSignal.timeout(safeTimeout)
          });
          const payload = await response.json().catch(() => null);
          if (!response.ok) {
            const status = Number(response.status) || 502;
            const message = redactProviderMessage(payload?.error?.message || payload?.message || ("Provider returned HTTP " + status + "."), provider);
            attempts.push({ provider: provider.provider, attempt: attempt + 1, status, error: message });
            lastError = routerError(status, message);
            if (RETRYABLE.has(status) && attempt < safeRetries) {
              await delay(safeBackoff * (2 ** attempt));
              continue;
            }
            if (FALLBACK.has(status)) {
              moveToNextProvider = true;
              break;
            }
            throw lastError;
          }

          const reply = extractReply(provider.provider, payload);
          if (!reply || typeof reply.content !== "string") {
            attempts.push({ provider: provider.provider, attempt: attempt + 1, status: 502, error: "Malformed provider response." });
            lastError = routerError(502, "Provider returned a malformed response.");
            if (attempt < safeRetries) {
              await delay(safeBackoff * (2 ** attempt));
              continue;
            }
            moveToNextProvider = true;
            break;
          }
          attempts.push({ provider: provider.provider, attempt: attempt + 1, status: 200 });
          return {
            provider: provider.provider,
            model: provider.model,
            content: reply.content,
            ...(reply.usage ? { usage: reply.usage } : {}),
            attempts,
            skipped: resolved.skipped
          };
        } catch (error) {
          if (error === lastError && error.statusCode && !FALLBACK.has(error.statusCode)) throw error;
          if (error.statusCode && !FALLBACK.has(error.statusCode)) throw error;
          const message = redactProviderMessage(error?.message || "Provider request failed.", provider);
          lastError = error.statusCode ? error : routerError(503, message);
          if (!attempts.some(item => item.provider === provider.provider && item.attempt === attempt + 1)) {
            attempts.push({ provider: provider.provider, attempt: attempt + 1, error: message });
          }
          if (attempt < safeRetries) {
            await delay(safeBackoff * (2 ** attempt));
            continue;
          }
          moveToNextProvider = true;
          break;
        }
      }
      if (!moveToNextProvider && lastError) moveToNextProvider = true;
    }

    const finalError = routerError(lastError?.statusCode || 503, lastError?.message || "All configured providers failed.");
    finalError.attempts = attempts;
    finalError.skipped = resolved.skipped;
    throw finalError;
  }

  return Object.freeze({
    route,
    chat: route,
    complete: route,
    run: route,
    resolveChain: () => resolved
  });
}
