// /sitemap.xml — the static pages, plus one URL per public game.
// A backlog sheet that cannot be read still returns the static URLs, with no game
// URLs, so a hidden row is never listed just because 公開 could not be checked.
import { loadGamePages, renderSitemap } from "./lib/game-catalog.js";
import { listPublishedReviews } from "./lib/reviews.js";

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
  try {
    const catalog = await loadGamePages(fetchImpl, {
      backlogUrl: env.BACKLOG_CSV_URL || "",
      tierUrl: env.TIER_CSV_URL || "",
      uploadedUrl: env.UPLOADED_CSV_URL || "",
      env,
      // Tests pass their own fetch. A catalogCache is an explicit shared store.
      fresh: context.catalogCache ? context.fresh === true : fetchImpl !== fetch,
      catalogCache: context.catalogCache,
    });
    if (catalog && catalog.ok && Array.isArray(catalog.pages)) pages = catalog.pages;
  } catch {
    pages = [];
  }
  let reviewSlugs = [];
  try {
    const articles = await listPublishedReviews(env, context.nowMs);
    const publicSlugs = new Set(pages.map((page) => page && page.slug).filter(Boolean));
    reviewSlugs = articles
      .map((item) => item && item.slug)
      .filter((slug) => slug && (!pages.length || publicSlugs.has(slug)));
  } catch {
    reviewSlugs = [];
  }
  let body = "";
  try {
    body = renderSitemap(pages, reviewSlugs);
  } catch {
    body = renderSitemap([]);
  }
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=600",
    },
  });
}
