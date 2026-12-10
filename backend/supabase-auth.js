const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

function normalizeEmail(value) {
  const email = String(value ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const error = new Error("A valid email address is required.");
    error.statusCode = 400;
    throw error;
  }
  return email;
}

function safeText(value, max = 80) {
  return String(value ?? "").trim().slice(0, max);
}

function validatePassword(value) {
  const password = String(value ?? "");
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    const error = new Error("Password must be between 12 and 128 characters.");
    error.statusCode = 400;
    throw error;
  }
  return password;
}

function responseError(status, payload) {
  const message = payload?.msg || payload?.message || payload?.error_description ||
    payload?.error || "Authentication provider request failed.";
  const error = new Error(String(message).slice(0, 240));
  error.statusCode = status === 400 || status === 422 ? 400 :
    status === 401 || status === 403 ? 401 :
    status === 409 ? 409 : status === 429 ? 429 : status >= 500 ? 503 : 502;
  return error;
}

export function createSupabaseAuth({
  url,
  anonKey,
  serviceRoleKey,
  fetchImpl = fetch
} = {}) {
  const baseUrl = String(url ?? "").replace(/\/+$/, "");
  const configured = Boolean(baseUrl && anonKey && serviceRoleKey);
  if (configured) {
    let parsed;
    try { parsed = new URL(baseUrl); } catch { throw new Error("SUPABASE_URL must be a valid HTTPS URL."); }
    if (parsed.protocol !== "https:") throw new Error("SUPABASE_URL must use HTTPS.");
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") {
      throw new Error("SUPABASE_URL must be an origin-only HTTPS URL without credentials, path, query or fragment.");
    }
  }

  async function call(path, { method = "GET", body, accessToken, service = false, prefer } = {}) {
    if (!configured) {
      const error = new Error("Cloud account service is not configured.");
      error.statusCode = 503;
      throw error;
    }
    const key = service ? serviceRoleKey : anonKey;
    const headers = { apikey: key, accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (prefer) headers.prefer = prefer;
    if (accessToken) headers.authorization = "Bearer " + accessToken;
    else if (service) headers.authorization = "Bearer " + serviceRoleKey;
    const response = await fetchImpl(baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(12_000)
    });
    const payload = response.status === 204 ? null :
      await response.json().catch(() => ({}));
    if (!response.ok) throw responseError(response.status, payload);
    return payload;
  }

  async function profileFor(userId) {
    const rows = await call("/rest/v1/user_profiles?id=eq." + encodeURIComponent(userId) +
      "&select=id,email,display_name,role,created_at,updated_at&limit=1", { service: true });
    if (!Array.isArray(rows) || !rows[0]) {
      const error = new Error("Account profile is not provisioned. Contact the administrator.");
      error.statusCode = 503;
      throw error;
    }
    return rows[0];
  }

  return Object.freeze({
    get configured() { return configured; },

    async signUp({ email, password, displayName } = {}) {
      const normalizedEmail = normalizeEmail(email);
      const safePassword = validatePassword(password);
      const payload = await call("/auth/v1/signup", {
        method: "POST",
        body: {
          email: normalizedEmail,
          password: safePassword,
          data: { display_name: safeText(displayName, 80) }
        }
      });
      const user = payload?.user || payload;
      if (!user?.id) throw new Error("Authentication provider did not return a user ID.");
      if (!payload?.access_token) {
        return { needsEmailVerification: true, email: normalizedEmail };
      }
      const profile = await profileFor(user.id);
      return {
        needsEmailVerification: false,
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token,
        expiresIn: payload.expires_in,
        user: profile
      };
    },

    async refreshSession(refreshToken) {
      const token = String(refreshToken ?? "").trim();
      if (token.length < 20 || token.length > 8192) {
        const error = new Error("Refresh session is invalid or expired.");
        error.statusCode = 401;
        throw error;
      }
      const payload = await call("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: { refresh_token: token }
      });
      if (!payload?.access_token || !payload?.refresh_token || !payload?.user?.id) {
        const error = new Error("Refresh session is invalid or expired.");
        error.statusCode = 401;
        throw error;
      }
      const profile = await profileFor(payload.user.id);
      return { accessToken: payload.access_token, refreshToken: payload.refresh_token, expiresIn: payload.expires_in, user: profile };
    },

    async signIn({ email, password } = {}) {
      const normalizedEmail = normalizeEmail(email);
      const safePassword = String(password ?? "");
      if (!safePassword || safePassword.length > MAX_PASSWORD_LENGTH) {
        const error = new Error("Email or password is incorrect.");
        error.statusCode = 401;
        throw error;
      }
      const payload = await call("/auth/v1/token?grant_type=password", {
        method: "POST",
        body: { email: normalizedEmail, password: safePassword }
      });
      if (!payload?.access_token || !payload?.user?.id) {
        const error = new Error("Email or password is incorrect.");
        error.statusCode = 401;
        throw error;
      }
      const profile = await profileFor(payload.user.id);
      return { accessToken: payload.access_token, refreshToken: payload.refresh_token, expiresIn: payload.expires_in, user: profile };
    },

    async authenticate(accessToken) {
      const token = String(accessToken ?? "").trim();
      if (token.length < 20 || token.length > 8192) return null;
      try {
        const user = await call("/auth/v1/user", { accessToken: token });
        if (!user?.id) return null;
        const profile = await profileFor(user.id);
        return { id: user.id, email: user.email, role: profile.role, profile };
      } catch (error) {
        if (error.statusCode === 401) return null;
        throw error;
      }
    },

    async signOut(accessToken) {
      await call("/auth/v1/logout", { method: "POST", accessToken });
      return { ok: true };
    },

    async deleteAccount(accessToken, currentPassword) {
      const identity = await this.authenticate(accessToken);
      if (!identity) {
        const error = new Error("Authentication session is invalid or expired.");
        error.statusCode = 401;
        throw error;
      }
      const password = String(currentPassword ?? "");
      if (!password || password.length > MAX_PASSWORD_LENGTH) {
        const error = new Error("Current password is required to delete the account.");
        error.statusCode = 400;
        throw error;
      }
      const reauthenticated = await this.signIn({ email: identity.email, password });
      if (reauthenticated.user.id !== identity.id) {
        const error = new Error("Account reauthentication failed.");
        error.statusCode = 401;
        throw error;
      }
      await call("/auth/v1/admin/users/" + encodeURIComponent(identity.id), {
        method: "DELETE",
        service: true
      });
      return { ok: true };
    },

    async requestPasswordReset(email) {
      await call("/auth/v1/recover", {
        method: "POST",
        body: { email: normalizeEmail(email) }
      });
      return { ok: true };
    },

    async updatePassword(accessToken, password) {
      const safePassword = validatePassword(password);
      const identity = await this.authenticate(accessToken);
      if (!identity) {
        const error = new Error("Authentication session is invalid or expired.");
        error.statusCode = 401;
        throw error;
      }
      await call("/auth/v1/user", {
        method: "PUT",
        accessToken,
        body: { password: safePassword }
      });
      return { ok: true };
    },

    async getProfile(accessToken) {
      const identity = await this.authenticate(accessToken);
      return identity?.profile ?? null;
    },

    async setRole(actor, targetUserId, role) {
      if (actor?.role !== "admin") {
        const error = new Error("Administrator role is required.");
        error.statusCode = 403;
        throw error;
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(targetUserId))) {
        const error = new Error("Target account ID is invalid.");
        error.statusCode = 400;
        throw error;
      }
      if (!["user", "admin"].includes(role)) {
        const error = new Error("Role must be user or admin.");
        error.statusCode = 400;
        throw error;
      }
      const rows = await call("/rest/v1/user_profiles?id=eq." + encodeURIComponent(targetUserId) +
        "&select=id,email,display_name,role,created_at,updated_at", {
          method: "PATCH",
          body: { role, updated_at: new Date().toISOString() },
          prefer: "return=representation",
          service: true
        });
      if (!Array.isArray(rows) || !rows[0]) {
        const error = new Error("Target account was not found.");
        error.statusCode = 404;
        throw error;
      }
      return rows[0];
    }
  });
}
