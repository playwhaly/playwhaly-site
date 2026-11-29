// Serves /blog/{slug} from the same store as /api/blog.
// Slug format: recap-YYYY-MM-DD, keyed on week_end. Unknown slugs return the
// site 404 page. Works with the BLOG_POSTS binding absent (static JSON).
import {
  loadBlogDocument,
  findPost,
  renderPostPage,
  HTML_CACHE_SECONDS,
  SLUG_RE,
} from "../lib/blog.js";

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
    },
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const slug = parts.length === 2 && parts[0] === "blog" ? parts[1] : "";
  if (slug === "feed") {
    return Response.redirect(url.origin + "/blog/rss.xml", 301);
  }
  if (!SLUG_RE.test(slug)) {
    return notFound(context);
  }
  const doc = await loadBlogDocument(context);
  if (!doc) {
    return notFound(context);
  }
  const post = findPost(doc, slug);
  if (!post) {
    return notFound(context);
  }
  const html = renderPostPage(post, url.origin);
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=" + HTML_CACHE_SECONDS,
    },
  });
}
