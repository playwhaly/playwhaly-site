// /sitemap.xml — the static pages, plus one URL per public game.
// A backlog sheet that cannot be read still returns the static URLs, with no game
// URLs, so a hidden row is never listed just because 公開 could not be checked.
import { loadGamePages, renderSitemap } from "./lib/game-catalog.js";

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
  const catalog = await loadGamePages(fetchImpl, {
    backlogUrl: env.BACKLOG_CSV_URL || "",
    tierUrl: env.TIER_CSV_URL || "",
    uploadedUrl: env.UPLOADED_CSV_URL || "",
    env,
    fresh: fetchImpl !== fetch,
  });
  const pages = catalog.ok ? catalog.pages : [];
  return new Response(renderSitemap(pages), {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=600",
    },
  });
}
