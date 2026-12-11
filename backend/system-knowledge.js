/**
 * Read-only system knowledge report for QUANTUM AI.
 *
 * The report describes the server configuration that actually exists in this
 * process. It never includes an API key, password, token, connection string or
 * other secret value. A configured credential is not proof that a provider
 * call succeeds, so those entries are reported as NOT_TESTED or CODE_ONLY.
 */
import { createGroqModelRouterFromEnv } from "./model-routing.js";

const APP_NAME = "QUANTUM AI";
const CREATOR = "Bittu Pandit";

function hasValue(env, name) {
  return String(env?.[name] ?? "").trim().length > 0;
}

function capability(id, status, note) {
  return { id, status, note };
}

export function buildBackendSystemReport(env = process.env) {
  const router = createGroqModelRouterFromEnv(env);
  const routes = router.describe();
  const modelFor = (taskType, modality = "text") =>
    routes.find(route => route.taskType === taskType && route.modality === modality)?.model ?? null;

  const providerKeyConfigured = hasValue(env, "GROQ_API_KEY");
  const accountConfigured =
    hasValue(env, "SUPABASE_URL") &&
    (hasValue(env, "SUPABASE_ANON_KEY") || hasValue(env, "SUPABASE_SERVICE_ROLE_KEY"));
  const cloudMemoryConfigured =
    hasValue(env, "SUPABASE_URL") && hasValue(env, "SUPABASE_SERVICE_ROLE_KEY");
  const ibmConfigured =
    hasValue(env, "IBM_QUANTUM_API_KEY") || hasValue(env, "IBM_QUANTUM_TOKEN");
  const configuredProviderStatus = providerKeyConfigured ? "NOT_TESTED" : "NOT_CONFIGURED";
  const providerNote = providerKeyConfigured
    ? "Provider credential is configured on the server. This report did not call the provider."
    : "Provider credential is not configured on the server.";

  return {
    ok: true,
    app: APP_NAME,
    creator: CREATOR,
    provider: "groq",
    report_type: "server_configuration",
    // Model identifiers are configuration, not QUANTUM AI-owned trained weights.
    models: {
      chat: modelFor("chat"),
      reasoning: modelFor("reasoning"),
      coding: modelFor("coding"),
      research: modelFor("research"),
      vision: routes.find(route => route.modality === "image")?.model ?? null
    },
    capabilities: [
      capability("text_chat", configuredProviderStatus, providerNote),
      capability("vision_image_analysis", configuredProviderStatus, providerNote + " Remote image analysis only."),
      capability("deep_research", configuredProviderStatus, providerNote + " Uses bounded public scholarly indexes."),
      capability("pdf_text_extraction", providerKeyConfigured ? "CODE_ONLY" : "NOT_CONFIGURED", "Text PDFs only; no OCR for scanned pages."),
      capability("pdf_ocr", "NOT_CONFIGURED", "Scanned-PDF OCR is not implemented on the server."),
      capability("agent_plans", configuredProviderStatus, providerNote + " Confirmation stays in the Android app."),
      capability("cloud_accounts", accountConfigured ? "NOT_TESTED" : "NOT_CONFIGURED", accountConfigured ? "Account credentials are configured; no live sign-in was attempted." : "Account credentials are not configured."),
      capability("cloud_memory", cloudMemoryConfigured ? "NOT_TESTED" : "NOT_CONFIGURED", cloudMemoryConfigured ? "Cloud memory credentials are configured; no live read or write was attempted." : "Cloud memory credentials are not configured."),
      capability("ibm_quantum", ibmConfigured ? "NOT_TESTED" : "NOT_CONFIGURED", ibmConfigured ? "IBM Quantum credential is configured; no live backend call was attempted." : "IBM Quantum credential is not configured.")
    ],
    limits: {
      max_input_bytes: Number(env?.GROQ_MAX_INPUT_BYTES || 7000),
      max_requests_per_minute: Number(env?.API_MAX_REQUESTS_PER_MINUTE || 20),
      general_web_browsing: false,
      offline_inference_on_server: false
    }
  };
}
