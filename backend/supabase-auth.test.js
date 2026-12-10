import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseAuth } from "./supabase-auth.js";

const URL = "https://quantum-test.supabase.co";
const ANON = "test-anon-key";
const SERVICE = "test-service-role-key";
const USER_ID = "5a3f4a1c-21b5-4b2f-9f10-0a4e8a2f0001";
const PROFILE = { id: USER_ID, email: "user@example.com", display_name: "Test", role: "user" };

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test("rejects Supabase Auth URLs containing credentials, paths, queries or fragments", () => {
  for (const url of [
    "https://user:pass@quantum-test.supabase.co",
    "https://quantum-test.supabase.co/other",
    "https://quantum-test.supabase.co?redirect=elsewhere",
    "https://quantum-test.supabase.co#fragment"
  ]) {
    assert.throws(() => createSupabaseAuth({ url, anonKey: ANON, serviceRoleKey: SERVICE }), /origin-only HTTPS URL/);
  }
});

test("signup uses Supabase Auth and never returns a session before email verification", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return response(200, { id: USER_ID, email: "user@example.com" });
    }
  });
  const result = await auth.signUp({ email: "USER@Example.com", password: "a-long-test-password", displayName: " Test " });
  assert.deepEqual(result, { needsEmailVerification: true, email: "user@example.com" });
  assert.equal(calls[0].url, URL + "/auth/v1/signup");
  assert.equal(JSON.parse(calls[0].options.body).email, "user@example.com");
  assert.equal(JSON.parse(calls[0].options.body).data.display_name, "Test");
  assert.equal(JSON.parse(calls[0].options.body).password, "a-long-test-password");
});

test("signup provisions profile only after Auth returns a session", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/v1/signup")) return response(200, { access_token: "x".repeat(40), expires_in: 3600, user: { id: USER_ID } });
      return response(200, [PROFILE]);
    }
  });
  const result = await auth.signUp({ email: "user@example.com", password: "a-long-test-password" });
  assert.equal(result.user.role, "user");
  assert.equal(result.accessToken.length, 40);
  assert.ok(calls[1].url.includes("/rest/v1/user_profiles?id=eq."));
  assert.equal(calls[1].options.headers.authorization, "Bearer " + SERVICE);
});

test("login returns a profile and sends credentials only to the Auth endpoint", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes("/auth/v1/token")) return response(200, { access_token: "t".repeat(40), expires_in: 3600, user: { id: USER_ID } });
      return response(200, [PROFILE]);
    }
  });
  const result = await auth.signIn({ email: "USER@example.com", password: "correct-password" });
  assert.equal(result.user.id, USER_ID);
  assert.equal(calls[0].options.headers.apikey, ANON);
  assert.equal(calls[1].options.headers.apikey, SERVICE);
  assert.equal(calls[1].options.headers.authorization, "Bearer " + SERVICE);
});

test("authentication verifies bearer token with Auth and loads role from protected profile", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/v1/user")) return response(200, { id: USER_ID, email: PROFILE.email });
      return response(200, [{ ...PROFILE, role: "admin" }]);
    }
  });
  const identity = await auth.authenticate("z".repeat(40));
  assert.equal(identity.role, "admin");
  assert.equal(calls[0].options.headers.authorization, "Bearer " + "z".repeat(40));
  assert.equal(calls[1].options.headers.authorization, "Bearer " + SERVICE);
});

test("invalid tokens return null without leaking provider errors", async () => {
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async () => response(401, { message: "invalid JWT" })
  });
  assert.equal(await auth.authenticate("i".repeat(40)), null);
});

test("password reset delegates email delivery to Supabase Auth", async () => {
  let request;
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => { request = { url, options }; return response(200, {}); }
  });
  assert.deepEqual(await auth.requestPasswordReset("USER@example.com"), { ok: true });
  assert.equal(request.url, URL + "/auth/v1/recover");
  assert.equal(JSON.parse(request.options.body).email, "user@example.com");
});

test("rejects invalid email, weak passwords, and non-HTTPS Supabase endpoints", async () => {
  const auth = createSupabaseAuth({ url: URL, anonKey: ANON, serviceRoleKey: SERVICE, fetchImpl: async () => response(200, {}) });
  await assert.rejects(auth.signUp({ email: "not-an-email", password: "a-long-test-password" }), { statusCode: 400 });
  await assert.rejects(auth.signUp({ email: "user@example.com", password: "short" }), { statusCode: 400 });
  assert.throws(() => createSupabaseAuth({ url: "http://localhost:54321", anonKey: ANON, serviceRoleKey: SERVICE }), /HTTPS/);
});

test("fails closed when Supabase configuration is absent", async () => {
  const auth = createSupabaseAuth();
  assert.equal(auth.configured, false);
  await assert.rejects(auth.signIn({ email: "user@example.com", password: "valid-password" }), { statusCode: 503 });
});

test("only an authenticated administrator can change a target account role", async () => {
  let request;
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response(200, [{ ...PROFILE, role: "admin" }]);
    }
  });
  await assert.rejects(auth.setRole({ role: "user" }, USER_ID, "admin"), { statusCode: 403 });
  await assert.rejects(auth.setRole({ role: "admin" }, USER_ID, "owner"), { statusCode: 400 });
  const profile = await auth.setRole({ role: "admin" }, USER_ID, "admin");
  assert.equal(profile.role, "admin");
  assert.equal(request.options.method, "PATCH");
  assert.equal(request.options.headers.authorization, "Bearer " + SERVICE);
  assert.equal(JSON.parse(request.options.body).role, "admin");
  assert.equal(request.options.headers.prefer, "return=representation");
});

test("account deletion requires a valid session and current-password reauthentication", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/auth/v1/user")) return response(200, { id: USER_ID, email: PROFILE.email });
      if (url.includes("/auth/v1/token")) return response(200, { access_token: "r".repeat(40), expires_in: 3600, user: { id: USER_ID } });
      if (url.includes("/rest/v1/user_profiles")) return response(200, [PROFILE]);
      if (url.includes("/auth/v1/admin/users/")) return response(204, null);
      throw new Error("Unexpected test request: " + url);
    }
  });
  assert.deepEqual(await auth.deleteAccount("s".repeat(40), "current-password"), { ok: true });
  const deletion = calls.find(call => call.url.includes("/auth/v1/admin/users/"));
  assert.equal(deletion.options.method, "DELETE");
  assert.equal(deletion.options.headers.authorization, "Bearer " + SERVICE);
  assert.ok(calls.some(call => call.url.includes("/auth/v1/token?grant_type=password")));
});

test("wrong current password prevents account deletion", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push(url);
      if (url.endsWith("/auth/v1/user")) return response(200, { id: USER_ID, email: PROFILE.email });
      if (url.includes("/rest/v1/user_profiles")) return response(200, [PROFILE]);
      if (url.includes("/auth/v1/token")) return response(401, { message: "invalid credentials" });
      throw new Error("Unexpected test request: " + url);
    }
  });
  await assert.rejects(auth.deleteAccount("s".repeat(40), "wrong-password"), { statusCode: 401 });
  assert.equal(calls.some(url => url.includes("/auth/v1/admin/users/")), false);
});

test("refresh-token exchange rotates tokens and reloads the account profile", async () => {
  const calls = [];
  const auth = createSupabaseAuth({
    url: URL, anonKey: ANON, serviceRoleKey: SERVICE,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes("/auth/v1/token?grant_type=refresh_token")) {
        return response(200, { access_token: "a".repeat(40), refresh_token: "b".repeat(40), expires_in: 3600, user: { id: USER_ID } });
      }
      return response(200, [PROFILE]);
    }
  });
  const result = await auth.refreshSession("c".repeat(40));
  assert.equal(result.accessToken, "a".repeat(40));
  assert.equal(result.refreshToken, "b".repeat(40));
  assert.equal(result.user.id, USER_ID);
  assert.equal(JSON.parse(calls[0].options.body).refresh_token, "c".repeat(40));
  await assert.rejects(auth.refreshSession("short"), { statusCode: 401 });
});
