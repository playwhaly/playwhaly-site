// Serves /reviews/<slug> from the REVIEWS KV binding (key: review:<slug>).
// Unpublished, future, hidden, or unknown slugs return the site 404 page.
import { loadGamePages, findPage } from "../lib/game-catalog.js";
import { pageOrigin } from "../lib/game-html.js";
import { getReview, premiereVideoIds, renderReviewPage, HTML_CACHE_SECONDS, isReviewSlug } from "../lib/reviews.js";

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

export async function onRequest(context) {
  const method = context.request.method;
  if (method !== "GET" && method !== "HEAD") {
    return new Response("method not allowed", {
      status: 405,
      headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" },
    });
  }
  const url = new URL(context.request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  let slug = parts.length === 2 && parts[0] === "reviews" ? parts[1] : "";
  if (!slug && context.params && context.params.slug) slug = String(context.params.slug);
  try { slug = decodeURIComponent(slug); } catch { /* keep the raw segment */ }
  slug = slug.toLowerCase();
  if (!isReviewSlug(slug)) return notFound(context);

  const env = context.env || {};
  const fetchImpl = context.fetch || fetch;
  let review;
  try {
    review = await getReview(env, slug, context.nowMs);
  } catch {
    review = null;
  }
  if (!review) return notFound(context);

  let gameExists = false;
  let cover = "";
  let coverAlt = "";
  try {
    const catalog = await loadGamePages(fetchImpl, {
      backlogUrl: env.BACKLOG_CSV_URL || "",
      tierUrl: env.TIER_CSV_URL || "",
      uploadedUrl: env.UPLOADED_CSV_URL || "",
      env,
      fresh: context.catalogCache ? context.fresh === true : fetchImpl !== fetch,
      catalogCache: context.catalogCache,
    });
    // Only hide a published review when the backlog sheet is actually readable
    // and this slug is not a public game. An unset or down sheet must not 404 it.
    if (catalog && catalog.ok && env.BACKLOG_CSV_URL) {
      const page = findPage(catalog.pages, slug);
      if (!page) return notFound(context);
      gameExists = true;
      if (page.cover) {
        cover = page.cover;
        coverAlt = (page.name_zh || page.name_en || "遊戲") + " 封面";
      }
    }
  } catch {
    // Catalog down: still show a published KV review.
  }

  let blockedIds = new Set();
  try { blockedIds = await premiereVideoIds(env, context.nowMs); } catch { /* ignore */ }

  const html = renderReviewPage(review, pageOrigin(url.href), { gameExists, blockedIds, cover, coverAlt });
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=" + HTML_CACHE_SECONDS,
    },
  });
}
