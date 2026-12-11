import { readLimitedResponseJson } from "./response-limits.js";

const API_VERSION = "2026-04-15";
const APPROVED_HOSTS = ["quantum.cloud.ibm.com", "eu-de.quantum.cloud.ibm.com"];
const BACKEND_PATTERN = /^[A-Za-z0-9_-]{2,80}$/;
const JOB_PATTERN = /^[A-Za-z0-9_-]{4,120}$/;

export function createIbmQuantum({
  env = process.env,
  fetchImpl = fetch,
  now = Date.now
} = {}) {
  const apiKey = String(env.IBM_QUANTUM_API_KEY || "");
  const serviceCrn = String(env.IBM_QUANTUM_SERVICE_CRN || "");
  const baseUrl = env.IBM_QUANTUM_BASE_URL || "https://quantum.cloud.ibm.com";
  const submissionsEnabled = env.IBM_QUANTUM_SUBMISSIONS_ENABLED === "true";
  let accessToken = "";
  let tokenExpiresAt = 0;

  function requireCredentials() {
    if (!apiKey || !serviceCrn) {
      throw new Error("वास्तविक Quantum Hardware के लिए Render Environment में IBM_QUANTUM_API_KEY और IBM_QUANTUM_SERVICE_CRN सेट करना बाकी है।");
    }
  }

  function approvedBase() {
    const base = new URL(baseUrl);
    if (base.protocol !== "https:" || !APPROVED_HOSTS.includes(base.hostname)) {
      throw new Error("IBM Quantum base URL must use an approved IBM Quantum region.");
    }
    return base;
  }

  async function getAccessToken() {
    requireCredentials();
    if (accessToken && now() < tokenExpiresAt) return accessToken;
    const form = new URLSearchParams({
      grant_type: "urn:ibm:params:oauth:grant-type:apikey",
      apikey: apiKey
    });
    const response = await fetchImpl("https://iam.cloud.ibm.com/identity/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(15000)
    });
    const data = await readLimitedResponseJson(response, 2 * 1024 * 1024).catch(() => ({}));
    if (!response.ok || !data.access_token) {
      throw new Error("IBM Quantum authentication failed. Check the server-side IBM API key.");
    }
    accessToken = data.access_token;
    tokenExpiresAt = now() + Math.max(60, Number(data.expires_in || 3600) - 90) * 1000;
    return accessToken;
  }

  async function request(path, options = {}) {
    const base = approvedBase();
    const token = await getAccessToken();
    const response = await fetchImpl(new URL("/api/v1" + path, base), {
      ...options,
      headers: {
        accept: "application/json",
        authorization: "Bearer " + token,
        "service-crn": serviceCrn,
        "ibm-api-version": API_VERSION,
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.headers || {})
      },
      redirect: "error",
      signal: AbortSignal.timeout(30000)
    });
    const data = await readLimitedResponseJson(response, 2 * 1024 * 1024).catch(() => ({}));
    if (!response.ok) {
      const message = data?.errors?.[0]?.message || data?.message || "IBM Quantum request failed with HTTP " + response.status;
      throw new Error(String(message).slice(0, 400));
    }
    return data;
  }

  return {
    apiVersion: API_VERSION,
    async listBackends() {
      const data = await request("/backends");
      return { provider: "IBM Quantum", apiVersion: API_VERSION, backends: data.backends || data };
    },
    async submitDemo(input) {
      if (!submissionsEnabled) {
        throw new Error("IBM Quantum job submission is disabled by default. Enable IBM_QUANTUM_SUBMISSIONS_ENABLED=true on the server only after reviewing provider quota and costs.");
      }
      const backend = String(input?.backend || "").trim();
      if (!BACKEND_PATTERN.test(backend)) throw new Error("मान्य IBM backend नाम लिखें।");
      const qasm = 'OPENQASM 3.0; include "stdgates.inc"; bit[1] c; x $0; c[0] = measure $0;';
      const data = await request("/jobs", {
        method: "POST",
        body: JSON.stringify({
          program_id: "sampler",
          backend,
          params: { pubs: [[qasm]], options: {}, version: 2 }
        })
      });
      return {
        provider: "IBM Quantum hardware",
        backend,
        job_id: data.id || data.job_id || "",
        status: data.status || "submitted",
        note: "यह job IBM के वास्तविक QPU/runtime पर भेजी गई है; परिणाम job status/result endpoint से जाँचे जाएँ।"
      };
    },
    async getJob(jobId) {
      if (!JOB_PATTERN.test(String(jobId || ""))) throw new Error("Quantum job ID मान्य नहीं है।");
      return await request("/jobs/" + encodeURIComponent(jobId));
    }
  };
}
