const model = () => process.env.GEMINI_MODEL || "gemini-3.8-flash";
const send = (body, status = 200) => Response.json(body, { status });

export default async (req) => {
  const key = process.env.GEMINI_API_KEY;
  if (new URL(req.url).pathname === "/api/health") {
    return send({ ready: !!key, provider: "Gemini", model: model(), message: "Add GEMINI_API_KEY in Netlify, then deploy again." });
  }
  if (req.method !== "POST") return send({ error: "Use POST" }, 405);
  if (!key) return send({ error: "GEMINI_API_KEY is missing in Netlify" }, 500);

  let data;
  try { data = await req.json(); } catch { return send({ error: "Bad request" }, 400); }
  const message = String(data?.message || "").slice(0, 4000);
  if (!message) return send({ error: "Type a message first" }, 400);

  const history = (Array.isArray(data.history) ? data.history : []).slice(-10).map((m) => ({
    role: m?.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m?.content || "").slice(0, 4000) }],
  }));
  const system = "You are SmartMind A.I, a helpful business assistant. Use simple, clear language. Workspace: " + JSON.stringify(data.workspace ?? "").slice(0, 500);

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [...history, { role: "user", parts: [{ text: message }] }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return send({ error: j.error?.message || "Gemini error" }, r.status);
    const reply = (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
    return send({ reply, provider: "Gemini", model: model() });
  } catch {
    return send({ error: "Could not reach Gemini. Try again." }, 502);
  }
};

export const config = {
  path: ["/api/health", "/api/chat"],
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
