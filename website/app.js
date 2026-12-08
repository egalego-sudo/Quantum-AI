export const API_URL = "/v1/generate";
export const REQUEST_TIMEOUT_MS = 30000;
export const MAX_PROMPT_CHARS = 4000;

export function validatePrompt(value) {
  if (typeof value !== "string") return "Please type a question first.";
  const prompt = value.trim();
  if (!prompt) return "Please type a question first.";
  if (prompt.length > MAX_PROMPT_CHARS) return "Please keep your question under 4000 characters.";
  return null;
}
export function extractAnswer(payload) {
  if (typeof payload === "string") return payload.trim();
  if (!payload || typeof payload !== "object") return "";
  for (const key of ["answer", "response", "output", "text"]) {
    if (typeof payload[key] === "string" && payload[key].trim()) return payload[key].trim();
  }
  return "";
}
export function messageForFailure(error) {
  if (error?.name === "AbortError") return "The request timed out. Please try again.";
  if (error instanceof TypeError) return "Unable to connect. Check your connection and try again.";
  return "QUANTUM AI could not complete that request. Please try again.";
}
export async function requestAnswer(prompt, { fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const validation = validatePrompt(prompt);
  if (validation) throw new Error(validation);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ prompt: prompt.trim() }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const answer = extractAnswer(await response.json());
    if (!answer) throw new Error("Empty answer");
    return answer;
  } finally { clearTimeout(timeout); }
}
function addMessage(container, heading, content, isError = false) {
  const article = document.createElement("article");
  article.className = isError ? "message error" : "message";
  const title = document.createElement("strong");
  title.textContent = heading;
  const body = document.createElement("div");
  body.textContent = content;
  article.append(title, body);
  container.append(article);
}
if (typeof document !== "undefined") {
  const form = document.getElementById("chatForm");
  const question = document.getElementById("question");
  const sendButton = document.getElementById("sendButton");
  const messages = document.getElementById("messages");
  const status = document.getElementById("status");
  let isBusy = false;
  form?.addEventListener("submit", async event => {
    event.preventDefault();
    if (isBusy) return;
    const prompt = question.value;
    const validation = validatePrompt(prompt);
    if (validation) { status.textContent = validation; question.focus(); return; }
    isBusy = true;
    sendButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.textContent = "Thinking…";
    try {
      addMessage(messages, "You", prompt.trim());
      const answer = await requestAnswer(prompt);
      addMessage(messages, "QUANTUM AI", answer);
      question.value = "";
      status.textContent = "Ready";
    } catch (error) {
      const safeMessage = error.message && !/^HTTP |^Empty answer$/.test(error.message)
        ? error.message : messageForFailure(error);
      addMessage(messages, "QUANTUM AI", safeMessage, true);
      status.textContent = "Request failed";
    } finally {
      isBusy = false;
      sendButton.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
}
