// Preloaded with `node --import` so a child server process talks to a fake
// Groq instead of the network. Never used by production code.
import { appendFileSync } from "node:fs";

const MODE = process.env.FAKE_GROQ_MODE || "ok";
const LOG = process.env.FAKE_GROQ_LOG || "";
const realFetch = globalThis.fetch;

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function text(body, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/plain" } });
}

function record(entry) {
  if (!LOG) return;
  appendFileSync(LOG, JSON.stringify(entry) + "\n");
}

function responsesPayload(answer) {
  return {
    id: "resp_test",
    object: "response",
    status: "completed",
    model: "openai/gpt-oss-20b",
    output: [
      {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: answer, annotations: [] }]
      }
    ],
    output_text: answer
  };
}

globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  if (!target.startsWith("https://api.groq.com/")) return realFetch(url, options);

  let body = null;
  try { body = options.body ? JSON.parse(String(options.body)) : null; } catch { body = null; }
  record({ url: target, authorization: options.headers?.authorization || null, body });

  if (MODE === "unauthorized") {
    return json({ error: { message: "Invalid API Key provided: gsk_test_placeholder" } }, 401);
  }
  if (MODE === "malformed") return text("this is not json", 200);
  if (MODE === "oversize") return json({ error: { message: "request too large" } }, 413);
  if (MODE === "network") throw new Error("simulated network failure");

  if (MODE === "chat-only") {
    if (target.endsWith("/responses")) return json({ error: { message: "responses endpoint unavailable" } }, 503);
    return json({ choices: [{ message: { content: "यह fallback उत्तर है।" } }] });
  }

  if (target.endsWith("/chat/completions")) {
    return json({ choices: [{ message: { content: "chat fallback उत्तर" } }] });
  }
  return json(responsesPayload("नमस्ते, यह एक परीक्षण उत्तर है।"));
};
