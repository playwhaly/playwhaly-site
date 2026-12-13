// Shared weekly-recap helpers for /api/blog, /blog/{slug} and /blog/rss.xml.
// KV binding: BLOG_POSTS (key: posts). Falls back to static JSON when the
// binding is absent or unreadable.

import { siteNav } from "./site-nav.js";
import { asset, GOOGLE_FONTS_HEAD } from "./assets.js";
import {
  renderSafeMarkdown,
  hasArticle,
  articleMarkdown,
  articleSourceOf,
} from "./safe-markdown.js";

const CACHE_SECONDS = 300;
export const BLOG_KV_KEY = "posts";
export const BLOG_STATIC_PATH = "/data/blog/posts.json";
export const SLUG_RE = /^recap-\d{4}-\d{2}-\d{2}$/;
export const IG_CTA = {
  line: "追蹤我的 IG，每天的遊戲資訊才不會錯過",
  url: "https://www.instagram.com/playwhaly",
  handle: "@playwhaly",
};

export function jsonResponse(data, status, cacheSeconds) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=" + cacheSeconds,
    },
  });
}

export function esc(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isHttpUrl(u) {
  return /^https?:\/\//i.test(String(u || ""));
}

export function isHttpsUrl(u) {
  return /^https:\/\//i.test(String(u || ""));
}

export function isLocalPath(u) {
  return /^\/[^/]/.test(String(u || ""));
}

export function isSafeAsset(u) {
  return isLocalPath(u) || isHttpsUrl(u);
}

export function mdSlash(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return m[2] + "/" + m[3];
}

export function formatDateZh(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return m[1] + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
}

export function dateRangeLine(post) {
  const custom = post && typeof post.date_range === "string" ? post.date_range.trim() : "";
  if (custom) return custom;
  const start = mdSlash(post && post.week_start);
  const end = mdSlash(post && post.week_end);
  if (start && end) return "本週遊戲重點 " + start + "–" + end;
  return "本週遊戲重點";
}

export function displayTitle(post) {
  const weekTitle = post && typeof post.week_title === "string" ? post.week_title.trim() : "";
  if (weekTitle) return weekTitle;
  return dateRangeLine(post);
}

export function weekLabelOf(post) {
  const raw = post && typeof post.week_label === "string" ? post.week_label.trim() : "";
  return raw;
}

export function weekShortLabel(label) {
  const text = String(label || "").trim();
  if (!text) return "";
  const m = text.match(/第\d+週/);
  return m ? m[0] : text;
}

export function slugFromWeekEnd(weekEnd) {
  const m = String(weekEnd || "").match(/^(\d{4}-\d{2}-\d{2})$/);
  return m ? "recap-" + m[1] : "";
}

export function postSlug(post) {
  const raw = post && post.slug ? String(post.slug).trim() : "";
  if (SLUG_RE.test(raw)) return raw;
  return slugFromWeekEnd(post && post.week_end);
}

export function heroOf(post) {
  const hero = post && post.hero && typeof post.hero === "object" ? post.hero : {};
  const image = hero.image || (post && post.cover) || "";
  const alt = hero.alt || (post && post.cover_alt) || "";
  const itemTitle = hero.item_title || "";
  return {
    image: isSafeAsset(image) ? String(image) : "",
    alt: String(alt || ""),
    itemTitle: String(itemTitle || ""),
  };
}

export function isBlogDoc(data) {
  return !!(data && typeof data === "object" && Array.isArray(data.posts));
}

function kvBinding(env) {
  return env && (env.BLOG_POSTS || env.BLOG_POSTS_PREVIEW);
}

async function fromKv(env) {
  const kv = kvBinding(env);
  if (!kv || typeof kv.get !== "function") return null;
  const raw = await kv.get(BLOG_KV_KEY, { type: "json" });
  return isBlogDoc(raw) ? raw : null;
}

async function fromStatic(origin, fetchImpl) {
  const url = new URL(BLOG_STATIC_PATH, origin);
  const res = await fetchImpl(url.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  const raw = await res.json();
  return isBlogDoc(raw) ? raw : null;
}

export async function loadBlogDocument(context) {
  const { request, env } = context;
  const origin = new URL(request.url).origin;
  const fetchImpl = context.fetch || fetch;
  try {
    const kvDoc = await fromKv(env);
    if (kvDoc) return kvDoc;
  } catch {
    // Binding missing or unreadable: use the static file.
  }
  try {
    const staticDoc = await fromStatic(origin, fetchImpl);
    if (staticDoc) return staticDoc;
  } catch {
    // ignore and report unavailable
  }
  return null;
}

export function sortPosts(posts) {
  const list = Array.isArray(posts) ? posts.slice() : [];
  list.sort(function (a, b) {
    const pa = String((a && (a.published || a.week_end)) || "");
    const pb = String((b && (b.published || b.week_end)) || "");
    if (pa !== pb) return pa < pb ? 1 : -1;
    const sa = postSlug(a);
    const sb = postSlug(b);
    if (sa !== sb) return sa < sb ? 1 : -1;
    return 0;
  });
  return list;
}

export function findPost(doc, slug) {
  if (!SLUG_RE.test(String(slug || ""))) return null;
  const posts = doc && Array.isArray(doc.posts) ? doc.posts : [];
  for (let i = 0; i < posts.length; i++) {
    if (postSlug(posts[i]) === slug) return posts[i];
  }
  return null;
}

function assetUrl(origin, path) {
  if (isHttpsUrl(path)) return String(path);
  if (isLocalPath(path)) return origin + path;
  return origin + "/og-image-1200x630.png";
}

export function buildRss(doc, origin) {
  const posts = sortPosts(doc && doc.posts);
  const items = posts.map(function (post) {
    const slug = postSlug(post);
    if (!slug) return "";
    const link = origin + "/blog/" + slug;
    const published = String((post && post.published) || (post && post.week_end) || "");
    const parts = published.split("-");
    const pub = parts.length === 3
      ? new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0)).toUTCString()
      : "";
    return [
      "<item>",
      "<title>" + esc(displayTitle(post)) + "</title>",
      "<link>" + esc(link) + "</link>",
      "<guid isPermaLink=\"true\">" + esc(link) + "</guid>",
      pub ? "<pubDate>" + pub + "</pubDate>" : "",
      "<description>" + esc((post && post.summary) || "") + "</description>",
      "</item>",
    ].filter(Boolean).join("");
  }).filter(Boolean).join("");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel>' +
    "<title>" + esc("威利 Whaly｜每週回顧") + "</title>" +
    "<link>" + esc(origin + "/blog") + "</link>" +
    "<description>" + esc("每週日整理本週遊戲新聞，還有威利的長影片。") + "</description>" +
    "<language>zh-Hant</language>" +
    items +
    "</channel></rss>"
  );
}

export function rssResponse(doc, origin) {
  return new Response(buildRss(doc, origin), {
    status: 200,
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, max-age=" + CACHE_SECONDS,
    },
  });
}

function newsItems(items) {
  const list = Array.isArray(items) ? items : [];
  return list.map(function (item) {
    if (!item || !item.title || !item.body) return "";
    const src = item.source && isHttpsUrl(item.source.url) ? item.source : null;
    const img = isSafeAsset(item.image) ? item.image : "";
    const alt = item.image_alt || item.title;
    const theme = item.theme ? "<p class=\"news-theme\">" + esc(item.theme) + "</p>" : "";
    const thumb = img
      ? "<span class=\"news-thumb\"><img src=\"" + esc(img) + "\" alt=\"" + esc(alt) + "\" width=\"320\" height=\"180\"></span>"
      : "";
    const source = src
      ? "<a class=\"news-source\" href=\"" + esc(src.url) + "\" target=\"_blank\" rel=\"noopener\">來源：" + esc(src.label || "來源") + "</a>"
      : "";
    return (
      "<article class=\"news-item\">" +
        thumb +
        "<div>" +
          theme +
          "<h3>" + esc(item.title) + "</h3>" +
          "<p>" + esc(item.body) + "</p>" +
          source +
        "</div>" +
      "</article>"
    );
  }).filter(Boolean).join("");
}

function section(lab, inner) {
  if (!inner) return "";
  return (
    "<p class=\"section-lab\">" + esc(lab) + "</p>" +
    "<section class=\"panel\">" + inner + "</section>"
  );
}

function videosBlock(post) {
  const vids = Array.isArray(post && post.videos) ? post.videos : [];
  const blocks = vids.map(function (v) {
    if (!v || !v.youtube_id || !/^[A-Za-z0-9_-]{11}$/.test(v.youtube_id)) return "";
    const id = v.youtube_id;
    const title = v.title || "本週影片";
    const take = v.take ? "<p class=\"yt-take\">" + esc(v.take) + "</p>" : "";
    const thumb = "https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg";
    return (
      "<div class=\"yt-block\">" +
        "<div class=\"yt-wrap\">" +
          "<iframe src=\"https://www.youtube-nocookie.com/embed/" + esc(id) + "\" title=\"" + esc(title) + "\" allow=\"accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture;web-share\" allowfullscreen loading=\"lazy\"></iframe>" +
          "<a class=\"yt-fallback\" href=\"https://www.youtube.com/watch?v=" + esc(id) + "\" target=\"_blank\" rel=\"noopener\">" +
            "<img src=\"" + esc(thumb) + "\" alt=\"" + esc(title) + "\" width=\"1280\" height=\"720\">" +
            "<span class=\"play\" aria-hidden=\"true\"></span>" +
          "</a>" +
        "</div>" +
        "<h3 class=\"yt-title\">" + esc(title) + "</h3>" +
        take +
      "</div>"
    );
  }).filter(Boolean).join("");
  const recap = post && post.amiao_recap;
  const lines = recap && Array.isArray(recap.lines) ? recap.lines.filter(Boolean) : [];
  let recapHtml = "";
  if (lines.length) {
    const label = recap.label || "阿喵 今天學到的事";
    const note = recap.note ? "<p class=\"note\">" + esc(recap.note) + "</p>" : "";
    recapHtml = (
      "<aside class=\"amiao-recap\">" +
        "<span class=\"who\">阿喵</span>" +
        "<h3>" + esc(label) + "</h3>" +
        note +
        "<ol>" + lines.map(function (line) { return "<li>" + esc(line) + "</li>"; }).join("") + "</ol>" +
      "</aside>"
    );
  }
  const inner = blocks + recapHtml;
  return inner ? section("本週影片", inner) : "";
}

// Normalise post.slides: https URL strings or { url, alt } objects. Unsafe or
// malformed entries are skipped; any slide equal to the cover is dropped.
export function slidesOf(post) {
  const raw = post && Array.isArray(post.slides) ? post.slides : [];
  const cover = String(heroOf(post).image || "");
  const seen = new Set();
  const out = [];
  raw.forEach(function (entry, i) {
    const url = typeof entry === "string" ? entry : entry && typeof entry === "object" ? entry.url : "";
    if (typeof url !== "string") return;
    const clean = url.trim();
    if (!isHttpsUrl(clean) || /[\s<>"]/.test(clean)) return;
    if (clean === cover || seen.has(clean)) return;
    seen.add(clean);
    const alt = entry && typeof entry === "object" && typeof entry.alt === "string" ? entry.alt.trim() : "";
    out.push({ url: clean, alt: alt });
  });
  return out.map(function (s, i) {
    return { url: s.url, alt: s.alt || "本週重點圖卡 " + (i + 1) };
  });
}

function slidesBlock(post) {
  const slides = slidesOf(post);
  if (!slides.length) return "";
  const cards = slides.map(function (s, i) {
    return (
      "<li class=\"recap-slide\">" +
        "<a href=\"" + esc(s.url) + "\" target=\"_blank\" rel=\"noopener\" data-slide-open aria-label=\"" + esc("放大第 " + (i + 1) + " 張：" + s.alt) + "\">" +
          "<img src=\"" + esc(s.url) + "\" alt=\"" + esc(s.alt) + "\" loading=\"lazy\" decoding=\"async\" width=\"240\" height=\"300\">" +
        "</a>" +
      "</li>"
    );
  }).join("");
  return (
    "<section class=\"recap-carousel-wrap\" aria-labelledby=\"recap-carousel-title\">" +
      "<h2 id=\"recap-carousel-title\">本週重點圖卡</h2>" +
      "<div class=\"recap-carousel\" data-recap-carousel>" +
        "<button type=\"button\" class=\"recap-nav recap-nav--prev\" data-dir=\"-1\" aria-label=\"上一張\" hidden>‹</button>" +
        "<ul class=\"recap-track\" tabindex=\"0\" aria-label=\"左右滑動瀏覽圖卡\">" + cards + "</ul>" +
        "<button type=\"button\" class=\"recap-nav recap-nav--next\" data-dir=\"1\" aria-label=\"下一張\" hidden>›</button>" +
      "</div>" +
    "</section>"
  );
}

function igCta() {
  return (
    "<aside class=\"ig-cta\">" +
      "<a href=\"" + esc(IG_CTA.url) + "\">" +
        "<strong>" + esc(IG_CTA.line) + "</strong>" +
        "<span>" + esc(IG_CTA.handle) + "</span>" +
      "</a>" +
    "</aside>"
  );
}

const PAW_SVG = '<svg fill="#6470C8" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="6.2" ry="5"/><circle cx="4.8" cy="8.6" r="2.15"/><circle cx="9" cy="5.8" r="2.35"/><circle cx="15.2" cy="5.8" r="2.35"/><circle cx="19.2" cy="8.6" r="2.15"/></svg>';


export function isArticleLayoutV2(post) {
  if (post && post.article_layout === "recap-v2") return true;
  const end = String((post && (post.week_end || post.published)) || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(end) && end >= "2026-12-13";
}

function normHeading(s) {
  return String(s || "").toLowerCase().replace(/[《》【】\[\]（）()\s:：\-_.]/g, "");
}

// Same game under two names (article heading vs news title). Add pairs here when a week's card is missing.
const GAME_ALIASES = [
  ["gta6", "gta vi", "grandtheftautovi", "grandtheftauto6", "俠盜獵車手6"],
];

function aliasKey(n) {
  for (const group of GAME_ALIASES) {
    if (group.some(function (a) { const k = normHeading(a); return k && (n === k || n.indexOf(k) === 0); })) return normHeading(group[0]);
  }
  return n;
}

function headingMatches(heading, title) {
  const h = normHeading(heading);
  const t = normHeading(title);
  if (!h || !t) return false;
  if (h.indexOf(t) !== -1 || t.indexOf(h) !== -1) return true;
  // Article headings look like 《PUBG》：常駐…; compare the 《game》 part with the news title.
  const m = String(heading || "").match(/《([^》]+)》/);
  const g = m ? aliasKey(normHeading(m[1])) : "";
  const ta = aliasKey(t);
  if (g && (ta.indexOf(g) === 0 || g.indexOf(ta) === 0)) return true;
  if (g && aliasKey(h) !== h && ta === aliasKey(h)) return true;
  return false;
}

function steamLinkOf(item) {
  const src = item && item.source && typeof item.source === "object" ? item.source : {};
  const url = src.url || item.steam_url || "";
  if (isHttpsUrl(url) && /store\.steampowered\.com|steamcommunity\.com/i.test(url)) {
    return { url: String(url), label: src.label && /steam/i.test(src.label) ? src.label : "Steam" };
  }
  if (isHttpsUrl(item && item.steam_url) && /store\.steampowered\.com|steamcommunity\.com/i.test(item.steam_url)) {
    return { url: String(item.steam_url), label: "Steam" };
  }
  // Fallback: Steam CDN library art carries the app id, e.g. .../steam/apps/1030300/library_600x900_2x.jpg
  const m = String((item && item.image) || "").match(/^https:\/\/(?:shared\.|cdn\.)?[a-z.]*steamstatic\.com\/store_item_assets\/steam\/apps\/(\d+)\//i);
  if (m) return { url: "https://store.steampowered.com/app/" + m[1] + "/", label: "Steam" };
  return null;
}

function topYoutube(post) {
  const vids = Array.isArray(post && post.videos) ? post.videos : [];
  return vids.find(function (v) { return v && /^[A-Za-z0-9_-]{11}$/.test(v.youtube_id); }) || null;
}

function youtubeEmbed(id, title) {
  const tid = esc(id);
  const t = esc(title || "本週影片");
  return (
    "<div class=\"blog-article-yt yt-wrap\">" +
      "<iframe src=\"https://www.youtube-nocookie.com/embed/" + tid + "\" title=\"" + t + "\" allow=\"accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture;web-share\" allowfullscreen loading=\"lazy\"></iframe>" +
    "</div>"
  );
}

function newsCardHtml(item) {
  if (!item || !isSafeAsset(item.image)) return "";
  const alt = esc(item.image_alt || item.title || "本週貼文");
  const steam = steamLinkOf(item);
  const cap = steam
    ? "<figcaption><a class=\"blog-article-steam\" href=\"" + esc(steam.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(steam.label) + "</a></figcaption>"
    : "";
  return "<figure class=\"blog-article-card\"><img src=\"" + esc(item.image) + "\" alt=\"" + alt + "\" loading=\"lazy\" decoding=\"async\">" + cap + "</figure>";
}

export function enhanceArticleHtml(html, post) {
  if (!isArticleLayoutV2(post) || !html) return html;
  let out = String(html);
  const yt = topYoutube(post);
  if (yt) {
    out = out.replace(/<h2>(我們的影片[^<]*)<\/h2>/, function (m, title) {
      return m + youtubeEmbed(yt.youtube_id, yt.title || title);
    });
  }
  const news = Array.isArray(post && post.news) ? post.news : [];
  out = out.replace(/<h3>([^<]+)<\/h3>/g, function (m, title) {
    const item = news.find(function (n) { return headingMatches(title, n && n.title); });
    const card = newsCardHtml(item);
    return card ? m + card : m;
  });
  return out;
}

export function renderPostPage(post, origin) {
  const slug = postSlug(post);
  const title = displayTitle(post);
  const range = dateRangeLine(post);
  const weekTitle = post && typeof post.week_title === "string" ? post.week_title.trim() : "";
  const sub = weekTitle && range && range !== title
    ? "<p class=\"blog-week-sub\">" + esc(range) + "</p>"
    : "";
  const weekLabel = weekLabelOf(post);
  const weekPill = weekLabel
    ? "<p class=\"blog-week-label\">" + esc(weekLabel) + "</p>"
    : "";
  const published = String((post && post.published) || (post && post.week_end) || "");
  const publishedZh = formatDateZh(published);
  const lede = publishedZh
    ? "<p class=\"lede\"><time datetime=\"" + esc(published) + "\">" + esc(publishedZh) + "</time></p>"
    : "";
  const hero = heroOf(post);
  const summary = (post && post.summary) || title;
  const pageTitle = title + "｜威利 Whaly";
  const canonical = origin + "/blog/" + slug;
  const ogImage = assetUrl(origin, hero.image);
  const layoutV2 = isArticleLayoutV2(post);
  const cover = hero.image
    ? "<img class=\"blog-cover" + (layoutV2 ? " blog-cover--recap" : "") + "\" src=\"" + esc(hero.image) + "\" alt=\"" + esc(hero.alt || title) + "\" width=\"" + (layoutV2 ? "1080" : "1280") + "\" height=\"" + (layoutV2 ? "1350" : "560") + "\">"
    : "";
  const slidesHtml = slidesBlock(post);
  const articleMode = hasArticle(post);
  const source = articleSourceOf(post);
  const article = articleMode
    ? "<div class=\"blog-article\">" +
      enhanceArticleHtml(renderSafeMarkdown(articleMarkdown(post)), post) +
      (source ? "<p class=\"blog-article-source\">" + esc(source) + "</p>" : "") +
      "</div>"
    : "";
  const introLines = Array.isArray(post && post.intro) ? post.intro.filter(Boolean) : [];
  const intro = !articleMode && introLines.length
    ? "<div class=\"blog-intro\">" + introLines.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div>"
    : "";
  const news = articleMode ? "" : section("本週新聞", (function () {
    const inner = newsItems(post && post.news);
    return inner ? "<div class=\"news-list\">" + inner + "</div>" : "";
  })());
  const highlights = (articleMode && layoutV2) ? "" : section("本週精選", (function () {
    const inner = newsItems(post && post.highlights);
    return inner ? "<div class=\"highlight-list\">" + inner + "</div>" : "";
  })());
  const videos = (articleMode && layoutV2) ? "" : videosBlock(post);
  const question = post && post.cta_question
    ? "<div class=\"chat-box\"><p class=\"section-lab\">留言聊聊</p><p class=\"chat-q\">" + esc(post.cta_question) + "</p></div>"
    : "";
  const layoutAttr = articleMode ? ' data-layout="article"' : "";

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pageTitle)}</title>
<meta name="theme-color" content="#FFF7EE">
<meta name="description" content="${esc(summary)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(summary)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="威利 Whaly">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(pageTitle)}">
<meta name="twitter:description" content="${esc(summary)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${GOOGLE_FONTS_HEAD}
<link rel="stylesheet" href="${asset("/style.css")}">
<link rel="stylesheet" href="${asset("/pages.css")}">
</head>
<body data-page="blog"${layoutAttr}>
<div class="wrap">
  <header>
    <div class="brand"><a href="/"><span class="dot">${PAW_SVG}</span>威利 Whaly</a></div>
    ${siteNav("/blog")}
  </header>

  <div class="blog-post${articleMode ? " blog-post--article" : ""} article-panel">
  <p class="blog-back"><a href="/blog">回到部落格</a></p>
  <div class="page-kicker blog-post-kicker">
    <p class="eyebrow">每週日更新</p>
    ${weekPill}
    <h1>${esc(title)}</h1>
    ${sub}
    ${lede}
  </div>
  ${cover}
  ${slidesHtml}
  ${article}
  ${intro}
  ${news}
  ${highlights}
  ${videos}
  ${igCta()}
  ${question}
  </div>

  <footer>
    <div>© 2026 威利 Whaly</div>
    <div class="foot-links">
      <a href="/blog">部落格</a>
      <a href="/amiao">阿喵成長史</a>
      <a href="/terms">服務條款 Terms</a>
      <a href="/privacy">隱私權政策 Privacy</a>
      <a href="mailto:hi@playwhaly.com">hi@playwhaly.com</a>
    </div>
  </footer>
</div>
<aside id="amiao-corner" hidden></aside>
<script src="${asset("/nav-more.js")}" defer></script>
${slidesHtml ? `<script src="${asset("/recap-carousel.js")}" defer></script>\n` : ""}<script src="${asset("/analytics.js")}" defer></script>
<script src="${asset("/amiao.js")}" defer></script>
</body>
</html>
`;
}

export const HTML_CACHE_SECONDS = CACHE_SECONDS;

export { hasArticle, articleMarkdown, articleSourceOf, renderSafeMarkdown };
