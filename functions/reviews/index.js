// /reviews lists public games with a backlog 評測 cell or a published KV review.
// Uses the same cached catalog as /game. No extra sheet fetch.
import { loadGamePages } from "../lib/game-catalog.js";
import { pageOrigin, renderReviewsPage } from "../lib/game-html.js";
import { listPublishedReviews } from "../lib/reviews.js";

export async function onRequest(context) {
  const method = context.request.method;
  if (method !== "GET" && method !== "HEAD") {
    return new Response("method not allowed", {
      status: 405,
      headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" },
    });
  }
  const env = context.env || {};
  const fetchImpl = context.fetch || fetch;
  let pages = [];
  let unavailable = false;
  try {
    const catalog = await loadGamePages(fetchImpl, {
      backlogUrl: env.BACKLOG_CSV_URL || "",
      tierUrl: env.TIER_CSV_URL || "",
      uploadedUrl: env.UPLOADED_CSV_URL || "",
      env,
      fresh: context.catalogCache ? context.fresh === true : fetchImpl !== fetch,
      catalogCache: context.catalogCache,
    });
    if (!catalog || !catalog.ok) unavailable = true;
    else pages = catalog.pages || [];
  } catch {
    unavailable = true;
  }
  let articles = [];
  try {
    articles = await listPublishedReviews(env, context.nowMs);
  } catch {
    articles = [];
  }
  if (unavailable && pages.length === 0 && articles.length) {
    // Sheet is down, but published KV reviews can still be listed.
    unavailable = false;
    pages = [];
  }
  if (!unavailable && pages.length) {
    const publicSlugs = new Set(pages.map((page) => page && page.slug).filter(Boolean));
    articles = articles.filter((item) => publicSlugs.has(item.slug));
  }
  const origin = pageOrigin(context.request.url);
  return new Response(renderReviewsPage(pages, origin, unavailable, articles), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": unavailable ? "no-store" : "public, max-age=600",
    },
  });
}
