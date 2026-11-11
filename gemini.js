// One call to the Gemini API (generateContent), with the API key kept on the server.
// GEMINI_MODEL picks the model; GEMINI_BASE_URL is only for local tests against dev/mock-gemini.js.
const BASE = () => (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");
const MODEL = () => process.env.GEMINI_MODEL || "gemini-flash-latest";

class ModelError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

async function generate({ system, contents, tools }) {
  if (!process.env.GEMINI_API_KEY) throw new ModelError("not_configured", "GEMINI_API_KEY is not set");
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    tools: [{ functionDeclarations: tools }],
    toolConfig: { functionCallingConfig: { mode: "AUTO" } },
    generationConfig: { maxOutputTokens: 16384 },
  };
  let res;
  try {
    res = await fetch(`${BASE()}/v1beta/models/${encodeURIComponent(MODEL())}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(150000),
    });
  } catch (e) { throw new ModelError("busy", "Gemini didn't answer: " + e.message); }
  const text = await res.text();
  if (res.status === 429) throw new ModelError("rate_limited", "Gemini's free limit was reached");
  if (res.status === 401 || res.status === 403) throw new ModelError("not_configured", "Gemini refused the API key");
  if (res.status === 400 || res.status === 404) throw new ModelError("bad_request", text.slice(0, 300));
  if (!res.ok) throw new ModelError("busy", `Gemini error ${res.status}`);
  const data = JSON.parse(text);
  const cand = (data.candidates || [])[0];
  if (!cand || !cand.content) {
    const reason = (data.promptFeedback && data.promptFeedback.blockReason) || (cand && cand.finishReason) || "empty";
    throw new ModelError(/SAFETY|BLOCK|PROHIBITED/.test(reason) ? "refused" : "busy", "Gemini returned no answer: " + reason);
  }
  return { content: cand.content, finishReason: cand.finishReason, model: data.modelVersion || MODEL() };
}

module.exports = { generate, ModelError, MODEL };
