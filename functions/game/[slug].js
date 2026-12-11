// Serves /game/<slug> for each public game. Hidden and unknown slugs are 404.
// If the backlog sheet cannot be read, respond 503 so a private row is never
// published just because the privacy column was unreachable.
import { loadGamePages, findPage } from "../lib/game-catalog.js";
import { pageOrigin, renderGamePage, renderUnavailable } from "../lib/game-html.js";
import { getReview, premiereVideoIds } from "../lib/reviews.js";

const HTML_CACHE = 600;

async function notFound(context) {
  const origin = new URL(context.request.url).origin;
  const fetchImpl = context.fetch || fetch;
  let body = "找不到頁面";
  let type = "text/plain; charset=utf-8";
  try {
    const res = await fetchImpl(origin + "/404.html");
    if (res.ok) {
      body = await res.text();
      type = "text/html; charset=utf-8";
    }
  } catch {
    // keep the plain fallback
  }
  return new Response(body, {
    status: 404,
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=60",
      "x-robots-tag": "noindex",
    },
  });
}

function htmlResponse(body, status, cacheSeconds) {
  const headers = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": status === 200 ? "public, max-age=" + cacheSeconds : "no-store",
  };
  if (status !== 200) headers["x-robots-tag"] = "noindex";
  return new Response(body, { status, headers });
}

export async function onRequest(context) {
  const method = context.request.method;
  if (method !== "GET" && method !== "HEAD") {
    return new Response("method not allowed", {
      status: 405,
      headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" },
    });
  }
  const url = new URL(context.request.url);
  // /game/<slug>/ is the same page as /game/<slug>: one canonical URL, 301 to it.
  if (/^\/game\/[^/]+\/+$/.test(url.pathname)) {
    return new Response(null, {
      status: 301,
      headers: { location: url.pathname.replace(/\/+$/, "") + url.search, "cache-control": "public, max-age=3600" },
    });
  }
  const parts = url.pathname.split("/").filter(Boolean);
  let slug = parts.length === 2 && parts[0] === "game" ? parts[1] : "";
  if (!slug && context.params && context.params.slug) slug = String(context.params.slug);
  try { slug = decodeURIComponent(slug); } catch { /* keep the raw segment */ }
  slug = slug.toLowerCase();

  const env = context.env || {};
  const fetchImpl = context.fetch || fetch;
  const catalog = await loadGamePages(fetchImpl, {
    backlogUrl: env.BACKLOG_CSV_URL || "",
    tierUrl: env.TIER_CSV_URL || "",
    uploadedUrl: env.UPLOADED_CSV_URL || "",
    env,
    fresh: context.catalogCache ? context.fresh === true : fetchImpl !== fetch,
    catalogCache: context.catalogCache,
  });
  if (!catalog.ok) return htmlResponse(renderUnavailable(), 503, 60);
  const page = findPage(catalog.pages, slug);
  if (!page) return notFound(context);
  let article = null;
  try { article = await getReview(env, slug, context.nowMs); } catch { article = null; }
  try {
    page.blockedVideoIds = await premiereVideoIds(env, context.nowMs);
  } catch {
    page.blockedVideoIds = new Set();
  }
  return htmlResponse(renderGamePage(page, pageOrigin(url.href), article), 200, HTML_CACHE);
}
