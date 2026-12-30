// src/assistant/proxy.ts
var MAX_BODY_BYTES = 64e3;
var RATE_LIMIT = 20;
var RATE_WINDOW_MS = 6e4;
var hits = /* @__PURE__ */ new Map();
function allowRequest(ip, now = Date.now()) {
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}
async function verifySupabaseJwt(authorization, env, fetchImpl = fetch) {
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  if (!token || !url || !key) return false;
  const response = await fetchImpl(`${url}/auth/v1/user`, {
    headers: { authorization: `Bearer ${token}`, apikey: key }
  });
  return response.ok;
}
async function handleChatProxy(input) {
  if (input.requireSession) {
    const token = input.authorization?.replace(/^Bearer\s+/i, "").trim() ?? "";
    const verify = input.verifySession;
    const ok = token && verify ? await verify(token) : false;
    if (!ok) {
      return {
        status: 401,
        body: JSON.stringify({ error: "Sign in to use the hosted assistant." }),
        contentType: "application/json"
      };
    }
  }
  if (!allowRequest(input.ip)) {
    return { status: 429, body: JSON.stringify({ error: "Too many assistant requests. Try again in a minute." }), contentType: "application/json" };
  }
  if (input.bodyText.length > MAX_BODY_BYTES) {
    return { status: 413, body: JSON.stringify({ error: "The assistant request is too large." }), contentType: "application/json" };
  }
  let parsed;
  try {
    parsed = JSON.parse(input.bodyText);
  } catch {
    return { status: 400, body: JSON.stringify({ error: "The assistant request could not be read." }), contentType: "application/json" };
  }
  const endpoint = (parsed.endpoint ?? "").replace(/\/$/, "");
  if (!endpoint.startsWith("https://") && !endpoint.startsWith("http://127.0.0.1") && !endpoint.startsWith("http://localhost")) {
    return { status: 400, body: JSON.stringify({ error: "The model endpoint is not allowed." }), contentType: "application/json" };
  }
  const payload = parsed.payload ?? {};
  if (!payload.model) {
    payload.model = globalThis.process?.env?.OPENROUTER_MODEL || "z-ai/glm-5.3:free";
    parsed.payload = payload;
  }
  const key = parsed.apiKey || input.serverKey;
  if (!key && !endpoint.includes("127.0.0.1") && !endpoint.includes("localhost")) {
    return {
      status: 503,
      body: JSON.stringify({ error: "No model key is configured. The rest of the plan still works." }),
      contentType: "application/json"
    };
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const response = await fetchImpl(`${endpoint}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...key ? { authorization: `Bearer ${key}` } : {}
    },
    body: JSON.stringify(parsed.payload ?? {})
  });
  const body = await response.text();
  return { status: response.status, body, contentType: response.headers.get("content-type") ?? "application/json" };
}
function serverKeyFromEnv(env = globalThis.process?.env ?? {}) {
  return env.OPENROUTER_API_KEY || env.GROQ_API_KEY || env.GEMINI_API_KEY;
}

// server/chat.ts
async function handler(request, response) {
  if (request.method !== "POST") {
    response.status(405).send(JSON.stringify({ error: "Use POST." }));
    return;
  }
  const forwarded = request.headers["x-forwarded-for"];
  const ip = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0] || request.socket?.remoteAddress || "unknown";
  const authorization = Array.isArray(request.headers.authorization) ? request.headers.authorization[0] : request.headers.authorization;
  const bodyText = typeof request.body === "string" ? request.body : JSON.stringify(request.body ?? {});
  const supabaseConfigured = Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  const result = await handleChatProxy({
    ip,
    bodyText,
    serverKey: serverKeyFromEnv(),
    requireSession: supabaseConfigured,
    authorization,
    verifySession: (token) => verifySupabaseJwt(`Bearer ${token}`, process.env)
  });
  response.setHeader("content-type", result.contentType);
  response.status(result.status).send(result.body);
}
export {
  handler as default
};
