// Serves private R2 review images at /reviews-media/<slug>/<n>.webp.
// Keys in the bucket are reviews/<slug>/<n>.webp. Missing binding or object is 404.
import { isReviewSlug, reviewsR2 } from "../../lib/reviews.js";

const FILE_RE = /^\d{1,3}\.webp$/;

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
  let slug = context.params && context.params.slug ? String(context.params.slug) : "";
  let file = context.params && context.params.file ? String(context.params.file) : "";
  if ((!slug || !file) && parts[0] === "reviews-media" && parts.length === 3) {
    slug = parts[1];
    file = parts[2];
  }
  try { slug = decodeURIComponent(slug); } catch { /* keep raw */ }
  try { file = decodeURIComponent(file); } catch { /* keep raw */ }
  slug = slug.toLowerCase();
  if (!isReviewSlug(slug) || !FILE_RE.test(file)) {
    return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=60", "x-robots-tag": "noindex" } });
  }
  const r2 = reviewsR2(context.env || {});
  if (!r2 || typeof r2.get !== "function") {
    return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=60", "x-robots-tag": "noindex" } });
  }
  let obj;
  try {
    obj = await r2.get("reviews/" + slug + "/" + file);
  } catch {
    obj = null;
  }
  if (!obj) {
    return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=60", "x-robots-tag": "noindex" } });
  }
  const headers = {
    "content-type": "image/webp",
    "cache-control": "public, max-age=86400",
    "x-content-type-options": "nosniff",
  };
  if (method === "HEAD") return new Response(null, { status: 200, headers });
  return new Response(obj.body, { status: 200, headers });
}
