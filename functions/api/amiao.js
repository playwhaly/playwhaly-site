// Serve 阿喵成長史 JSON at /api/amiao.
// Prefers the AMIAO_HISTORY KV binding (key: versions) when present, otherwise
// public/data/amiao-versions.json. Safe to deploy before any KV namespace exists.
const CACHE_SECONDS = 300;
const STATIC_PATH = "/data/amiao-versions.json";
const KV_KEY = "versions";

function jsonResponse(data, status, cacheSeconds) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=" + cacheSeconds,
    },
  });
}

function isAmiaoDoc(data) {
  return !!(data && typeof data === "object" && Array.isArray(data.versions));
}

async function fromKv(env) {
  const kv = env && (env.AMIAO_HISTORY || env.AMIAO_HISTORY_PREVIEW);
  if (!kv || typeof kv.get !== "function") return null;
  const raw = await kv.get(KV_KEY, { type: "json" });
  return isAmiaoDoc(raw) ? raw : null;
}

async function fromStatic(origin, fetchImpl) {
  const url = new URL(STATIC_PATH, origin);
  const res = await fetchImpl(url.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  const raw = await res.json();
  return isAmiaoDoc(raw) ? raw : null;
}

export async function onRequest(context) {
  const { request, env } = context;
  const origin = new URL(request.url).origin;
  let data = null;
  try {
    data = await fromKv(env);
  } catch {
    data = null;
  }
  if (!data) {
    try {
      data = await fromStatic(origin, context.fetch || fetch);
    } catch {
      data = null;
    }
  }
  if (!data) {
    return jsonResponse({ error: "amiao history unavailable" }, 503, 30);
  }
  return jsonResponse(data, 200, CACHE_SECONDS);
}
