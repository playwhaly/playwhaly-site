// Serve weekly recap JSON at /api/blog.
// Prefers the BLOG_POSTS KV binding (key: posts) when present, otherwise
// public/data/blog/posts.json. Safe to deploy before any KV namespace exists.
import { jsonResponse, loadBlogDocument } from "../lib/blog.js";

const CACHE_SECONDS = 300;

export async function onRequest(context) {
  const doc = await loadBlogDocument(context);
  if (!doc) {
    return jsonResponse({ error: "blog unavailable" }, 503, 30);
  }
  return jsonResponse(doc, 200, CACHE_SECONDS);
}
