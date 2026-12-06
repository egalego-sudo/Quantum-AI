const TASK_TYPES = new Set(["chat", "reasoning", "coding", "research"]);
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,149}$/;

function configuredModel(value, name) {
  const model = String(value ?? "").trim();
  if (!model || !MODEL_ID.test(model) || model.includes("..")) {
    throw new TypeError(`${name} must be a non-empty provider model identifier.`);
  }
  return model;
}

/**
 * Provider-specific model selection for the existing Groq-backed service.
 * This is a deterministic routing policy, not a model adapter or capability
 * guarantee. Specialized routes are opt-in through server environment config.
 */
export function createGroqModelRouter({
  chatModel = "openai/gpt-oss-20b",
  reasoningModel,
  codingModel,
  researchModel,
  visionModel = "qwen/qwen3.8-27b"
} = {}) {
  const primary = configuredModel(chatModel, "chatModel");
  const specialized = {
    reasoning: reasoningModel ? configuredModel(reasoningModel, "reasoningModel") : null,
    coding: codingModel ? configuredModel(codingModel, "codingModel") : null,
    research: researchModel ? configuredModel(researchModel, "researchModel") : null
  };
  const vision = visionModel ? configuredModel(visionModel, "visionModel") : null;

  function route({ taskType = "chat", modality = "text" } = {}) {
    if (!TASK_TYPES.has(taskType)) throw new TypeError("taskType must be chat, reasoning, coding, or research.");
    if (modality !== "text" && modality !== "image") throw new TypeError("modality must be text or image; video and audio routes are not implemented.");
    if (modality === "image") {
      if (!vision) {
        const error = new Error("An image-capable model route is not configured.");
        error.code = "MODEL_ROUTE_UNAVAILABLE";
        throw error;
      }
      return { provider: "groq", model: vision, taskType, modality, fallbackUsed: false };
    }
    const model = taskType === "chat" ? primary : specialized[taskType] || primary;
    return { provider: "groq", model, taskType, modality, fallbackUsed: taskType !== "chat" && !specialized[taskType] };
  }

  function describe() {
    return ["chat", "reasoning", "coding", "research", "vision"].map(taskType => {
      const modality = taskType === "vision" ? "image" : "text";
      const selected = route({ taskType: taskType === "vision" ? "chat" : taskType, modality });
      return { taskType, modality, provider: selected.provider, model: selected.model, fallbackUsed: selected.fallbackUsed };
    });
  }

  return Object.freeze({ route, describe });
}

export function createGroqModelRouterFromEnv(env = process.env) {
  return createGroqModelRouter({
    chatModel: env.GROQ_MODEL || "openai/gpt-oss-20b",
    reasoningModel: env.GROQ_REASONING_MODEL,
    codingModel: env.GROQ_CODING_MODEL,
    researchModel: env.GROQ_RESEARCH_MODEL,
    visionModel: env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b"
  });
}

export const MODEL_ROUTER_TASK_TYPES = Object.freeze([...TASK_TYPES]);
