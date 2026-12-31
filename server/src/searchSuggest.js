/** Extra search completions from a local Ollama model. MiniSearch hints stay on the client. */

const OLLAMA_URL = () => String(process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_MODEL = () => process.env.OLLAMA_MODEL || "llama3.2:latest";
const MODEL_TIMEOUT_MS = 2500;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

function unique(values) {
  const seen = new Set();
  const next = [];
  for (const value of values) {
    const text = String(value || "").trim();
    const key = text.toLowerCase();
    if (!text || text.length > 120 || seen.has(key)) continue;
    seen.add(key);
    next.push(text);
  }
  return next;
}

function parseSuggestions(raw) {
  const text = String(raw || "").trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return unique(parsed);
    if (Array.isArray(parsed?.suggestions)) return unique(parsed.suggestions);
  } catch {
    const quoted = [...text.matchAll(/"([^"]{2,80})"/g)].map((match) => match[1]).filter((item) => item !== "suggestions");
    if (quoted.length) return unique(quoted);
  }
  return unique(text.split(/\r?\n/).map((line) => line.replace(/^\s*[-*\d.)]+\s*/, "")));
}

export async function warmSearchModel(fetchImpl = fetch) {
  try {
    await fetchImpl(`${OLLAMA_URL()}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL(),
        prompt: " ",
        stream: false,
        keep_alive: "30m",
        options: { num_predict: 1 },
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    // The search box still works from MiniSearch when Ollama is offline.
  }
}

export async function suggestSearchQueries({ query, hints = [], user, fetchImpl = fetch }) {
  const text = String(query || "").trim();
  if (text.length < 2) return { suggestions: [] };
  if (text.length > 200) throw httpError(400, "Keep that search under 200 characters.");

  const local = unique(hints).slice(0, 6);
  try {
    const response = await fetchImpl(`${OLLAMA_URL()}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL(),
        stream: false,
        format: "json",
        keep_alive: "30m",
        options: { temperature: 0, num_predict: 48 },
        messages: [
          {
            role: "system",
            content: `You complete a project search box. Return JSON only: {"suggestions":["..."]}. Give at most 4 short search queries. Continue what the user typed. Prefer the local hints. You may add one useful variant, such as late tasks or tasks for ${`${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "the current user"}. Do not invent facilities or people. Local hints: ${local.join("; ") || "none"}.`,
          },
          { role: "user", content: text },
        ],
      }),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    if (!response.ok) return { suggestions: [] };
    const payload = await response.json();
    const suggestions = parseSuggestions(payload?.message?.content).filter((item) => item.toLowerCase() !== text.toLowerCase());
    return { suggestions: suggestions.slice(0, 4) };
  } catch {
    return { suggestions: [] };
  }
}
