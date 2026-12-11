import assert from "node:assert/strict";
import test from "node:test";
import { createIbmQuantum } from "./ibm-quantum.js";

const CREDENTIALS = {
  IBM_QUANTUM_API_KEY: "test-api-key-value",
  IBM_QUANTUM_SERVICE_CRN: "crn:v1:bluemix:public:quantum-computing:us-east:a/test::"
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function router(routes) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    const route = routes.find(entry => String(url).includes(entry.match));
    if (!route) throw new Error("unexpected fetch: " + url);
    return route.respond(url, options);
  };
  return { fetchImpl, calls };
}

test("missing credentials fail before any network call", async () => {
  let called = 0;
  const ibm = createIbmQuantum({
    env: {},
    fetchImpl: async () => { called++; throw new Error("should not run"); }
  });
  await assert.rejects(() => ibm.listBackends(), /IBM_QUANTUM_API_KEY/);
  assert.equal(called, 0);
});

test("an unapproved base URL is rejected", async () => {
  const ibm = createIbmQuantum({
    env: { ...CREDENTIALS, IBM_QUANTUM_BASE_URL: "https://evil.example" },
    fetchImpl: async () => { throw new Error("should not run"); }
  });
  await assert.rejects(() => ibm.listBackends(), /approved IBM Quantum region/);
});

test("an authentication failure is clear and leaks no key", async () => {
  const { fetchImpl } = router([{ match: "iam.cloud.ibm.com", respond: () => jsonResponse({ error: "bad" }, 401) }]);
  const ibm = createIbmQuantum({ env: CREDENTIALS, fetchImpl });
  await assert.rejects(async () => ibm.listBackends(), error => {
    assert.match(error.message, /authentication failed/);
    assert.equal(error.message.includes(CREDENTIALS.IBM_QUANTUM_API_KEY), false);
    assert.equal(error.message.includes("crn:v1"), false);
    return true;
  });
});

test("backends are listed with the required IBM headers", async () => {
  const { fetchImpl, calls } = router([
    { match: "iam.cloud.ibm.com", respond: () => jsonResponse({ access_token: "token-1", expires_in: 3600 }) },
    { match: "/api/v1/backends", respond: () => jsonResponse({ backends: [{ name: "ibm_brisbane" }] }) }
  ]);
  const ibm = createIbmQuantum({ env: CREDENTIALS, fetchImpl });
  const result = await ibm.listBackends();
  assert.equal(result.provider, "IBM Quantum");
  assert.deepEqual(result.backends, [{ name: "ibm_brisbane" }]);
  const apiCall = calls.find(call => call.url.includes("/api/v1/backends"));
  assert.equal(apiCall.options.headers.authorization, "Bearer token-1");
  assert.equal(apiCall.options.headers["service-crn"], CREDENTIALS.IBM_QUANTUM_SERVICE_CRN);
  assert.equal(apiCall.options.headers["ibm-api-version"], "2026-04-15");
});

test("the IAM token is cached until it nears expiry", async () => {
  let clock = 1_000_000;
  let iamCalls = 0;
  const { fetchImpl } = router([
    {
      match: "iam.cloud.ibm.com",
      respond: () => { iamCalls++; return jsonResponse({ access_token: "token-" + iamCalls, expires_in: 3600 }); }
    },
    { match: "/api/v1/backends", respond: () => jsonResponse({ backends: [] }) }
  ]);
  const ibm = createIbmQuantum({ env: CREDENTIALS, fetchImpl, now: () => clock });
  await ibm.listBackends();
  await ibm.listBackends();
  assert.equal(iamCalls, 1, "a valid token must be reused");
  clock += 3600 * 1000;
  await ibm.listBackends();
  assert.equal(iamCalls, 2, "an expired token must be replaced");
});

test("submission stays disabled without any provider call", async () => {
  let called = 0;
  const ibm = createIbmQuantum({
    env: CREDENTIALS,
    fetchImpl: async () => { called++; throw new Error("should not run"); }
  });
  await assert.rejects(() => ibm.submitDemo({ backend: "ibm_brisbane" }), /disabled by default/);
  assert.equal(called, 0);
});

test("an invalid backend name is rejected before network access", async () => {
  let called = 0;
  const ibm = createIbmQuantum({
    env: { ...CREDENTIALS, IBM_QUANTUM_SUBMISSIONS_ENABLED: "true" },
    fetchImpl: async () => { called++; throw new Error("should not run"); }
  });
  await assert.rejects(() => ibm.submitDemo({ backend: "bad backend name!" }), /backend/);
  assert.equal(called, 0);
});

test("an enabled submission posts the sampler job and returns its id", async () => {
  const { fetchImpl, calls } = router([
    { match: "iam.cloud.ibm.com", respond: () => jsonResponse({ access_token: "token-2", expires_in: 3600 }) },
    { match: "/api/v1/jobs", respond: () => jsonResponse({ id: "job-123", status: "submitted" }) }
  ]);
  const ibm = createIbmQuantum({ env: { ...CREDENTIALS, IBM_QUANTUM_SUBMISSIONS_ENABLED: "true" }, fetchImpl });
  const result = await ibm.submitDemo({ backend: "ibm_brisbane" });
  assert.equal(result.job_id, "job-123");
  assert.equal(result.provider, "IBM Quantum hardware");
  const jobCall = calls.find(call => call.url.endsWith("/api/v1/jobs"));
  const body = JSON.parse(jobCall.options.body);
  assert.equal(body.backend, "ibm_brisbane");
  assert.equal(body.program_id, "sampler");
  assert.match(body.params.pubs[0][0], /OPENQASM 3\.0/);
});

test("job lookup validates the identifier and encodes the path", async () => {
  let called = 0;
  const ibm = createIbmQuantum({
    env: CREDENTIALS,
    fetchImpl: async () => { called++; throw new Error("should not run"); }
  });
  await assert.rejects(() => ibm.getJob("id with space"), /job ID/);
  assert.equal(called, 0);

  const { fetchImpl, calls } = router([
    { match: "iam.cloud.ibm.com", respond: () => jsonResponse({ access_token: "token-3", expires_in: 3600 }) },
    { match: "/api/v1/jobs/", respond: () => jsonResponse({ id: "abc-123", status: "DONE" }) }
  ]);
  const client = createIbmQuantum({ env: CREDENTIALS, fetchImpl });
  const job = await client.getJob("abc-123");
  assert.equal(job.status, "DONE");
  assert.ok(calls.some(call => call.url.endsWith("/api/v1/jobs/abc-123")));
});

test("provider error messages are bounded", async () => {
  const { fetchImpl } = router([
    { match: "iam.cloud.ibm.com", respond: () => jsonResponse({ access_token: "token-4", expires_in: 3600 }) },
    { match: "/api/v1/backends", respond: () => jsonResponse({ message: "x".repeat(1000) }, 500) }
  ]);
  const ibm = createIbmQuantum({ env: CREDENTIALS, fetchImpl });
  await assert.rejects(async () => ibm.listBackends(), error => {
    assert.ok(error.message.length <= 400);
    return true;
  });
});
