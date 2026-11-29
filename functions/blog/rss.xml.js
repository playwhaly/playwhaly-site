// Serves /blog/rss.xml from the same store as /api/blog.
import { loadBlogDocument, rssResponse } from "../lib/blog.js";

export async function onRequest(context) {
  const origin = new URL(context.request.url).origin;
  const doc = await loadBlogDocument(context);
  if (!doc) {
    return new Response("blog rss unavailable", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return rssResponse(doc, origin);
}
