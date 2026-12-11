// Long-form reviews from the REVIEWS KV binding (key: review:<slug>).
// A review is public only after publish_at. The binding may be absent.
// Images are served from the private REVIEWS_R2 bucket via /reviews-media.
// YouTube uploadDate and scheduled or premiere videos are never shown.

import { siteNav } from "./site-nav.js";
import { asset, GOOGLE_FONTS_HEAD } from "./assets.js";
import { VIDEO_ID_RE, premiereFromKv } from "./release.js";

export const REVIEW_KV_PREFIX = "review:";
export const HTML_CACHE_SECONDS = 300;
const PAW_SVG = '<svg fill="#6470C8" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="6.2" ry="5"/><circle cx="4.8" cy="8.6" r="2.15"/><circle cx="9" cy="5.8" r="2.35"/><circle cx="15.2" cy="5.8" r="2.35"/><circle cx="19.2" cy="8.6" r="2.15"/></svg>';
const TIERS = new Set(["S", "A", "B", "C", "D"]);
const PLATFORMS = new Set(["PC", "PS5", "Switch", "Xbox", "Mobile"]);
const ASCII_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ENCODED_SLUG = /^u-[a-f0-9]{2,96}(?:-[a-f0-9]{6})?$/;

export function esc(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isReviewSlug(slug) {
  const s = String(slug || "");
  if (ENCODED_SLUG.test(s)) return true;
  return ASCII_SLUG.test(s) && s.length <= 80;
}

export function reviewsKv(env) {
  return env && (env.REVIEWS || env.REVIEWS_PREVIEW);
}

export function reviewsR2(env) {
  return env && (env.REVIEWS_R2 || env.REVIEWS_R2_PREVIEW);
}

export function reviewKvKey(slug) {
  return REVIEW_KV_PREFIX + slug;
}

export function youtubeIdFromUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  let parsed;
  try { parsed = new URL(raw); } catch { return ""; }
  if (parsed.protocol !== "https:") return "";
  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0] || "";
    return VIDEO_ID_RE.test(id) ? id : "";
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parsed.searchParams.get("v") && VIDEO_ID_RE.test(parsed.searchParams.get("v"))) {
      return parsed.searchParams.get("v");
    }
    if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") && VIDEO_ID_RE.test(parts[1] || "")) {
      return parts[1];
    }
  }
  return "";
}

export function isSafeVideoUrl(url) {
  if (youtubeIdFromUrl(url)) return true;
  try {
    const parsed = new URL(String(url || "").trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    return host === "twitch.tv" || host === "m.twitch.tv";
  } catch {
    return false;
  }
}

export function isPublished(review, nowMs) {
  if (!review || !review.publish_at) return false;
  const t = Date.parse(review.publish_at);
  if (!Number.isFinite(t)) return false;
  return t <= (Number.isFinite(nowMs) ? nowMs : Date.now());
}

function cleanText(value, max) {
  const text = String(value == null ? "" : value).replace(/\r\n/g, "\n").trim();
  return text.slice(0, max);
}

function r2ObjectKey(slug, image) {
  const raw = String(image && (image.key || image.path || "") || "").replace(/^\/+/, "");
  const n = String(image && image.n != null ? image.n : "");
  let file = "";
  if (/^\d{1,3}\.webp$/.test(raw)) file = raw;
  else if (raw === "reviews/" + slug + "/" || raw.startsWith("reviews/" + slug + "/")) {
    const name = raw.slice(("reviews/" + slug + "/").length);
    if (/^\d{1,3}\.webp$/.test(name)) file = name;
  } else if (/^\d{1,3}$/.test(raw) || /^\d{1,3}$/.test(n)) {
    file = (raw && /^\d{1,3}$/.test(raw) ? raw : n) + ".webp";
  }
  if (!file || !isReviewSlug(slug)) return "";
  return "reviews/" + slug + "/" + file;
}

export function mediaPathFor(slug, image) {
  const key = r2ObjectKey(slug, image);
  if (!key) return "";
  return "/reviews-media/" + key.slice("reviews/".length);
}

export function parseReview(raw, expectedSlug) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const slug = String(raw.slug || expectedSlug || "").trim().toLowerCase();
  if (!isReviewSlug(slug)) return null;
  if (expectedSlug && slug !== String(expectedSlug).toLowerCase()) return null;
  const name_zh = cleanText(raw.name_zh, 200);
  const name_en = cleanText(raw.name_en, 200);
  if (!name_zh && !name_en) return null;
  const tier = TIERS.has(String(raw.tier || "").toUpperCase()) ? String(raw.tier).toUpperCase() : "";
  const verdict = cleanText(raw.verdict, 300);
  const publish_at = String(raw.publish_at || "").trim();
  if (!publish_at || !Number.isFinite(Date.parse(publish_at))) return null;
  const platforms = [];
  const seen = new Set();
  for (const item of Array.isArray(raw.platforms) ? raw.platforms : []) {
    const name = String(item || "").trim();
    if (!PLATFORMS.has(name) || seen.has(name)) continue;
    seen.add(name);
    platforms.push(name);
  }
  const video_url = isSafeVideoUrl(raw.video_url) ? String(raw.video_url).trim() : "";
  const body_md = cleanText(raw.body_md, 20000);
  const images = [];
  for (const item of Array.isArray(raw.images) ? raw.images.slice(0, 6) : []) {
    if (!item || typeof item !== "object") continue;
    const key = r2ObjectKey(slug, item);
    if (!key) continue;
    images.push({
      key,
      caption: cleanText(item.caption, 200),
      credit: cleanText(item.credit, 80) || "發行商",
    });
  }
  const cover = coverFromItem(raw);
  const steam_appid = steamAppIdFromItem(raw);
  return {
    slug,
    name_zh,
    name_en,
    cover,
    steam_appid,
    tier,
    verdict,
    publish_at,
    platforms,
    video_url,
    body_md,
    images,
    updated_at: Number.isFinite(Date.parse(raw.updated_at)) ? String(raw.updated_at).trim() : "",
  };
}

export async function getReview(env, slug, nowMs) {
  const kv = reviewsKv(env);
  if (!kv || typeof kv.get !== "function" || !isReviewSlug(slug)) return null;
  const raw = await kv.get(reviewKvKey(slug), { type: "json" });
  const review = parseReview(raw, slug);
  if (!review || !isPublished(review, nowMs)) return null;
  return review;
}

export async function listPublishedReviews(env, nowMs) {
  const kv = reviewsKv(env);
  if (!kv || typeof kv.list !== "function" || typeof kv.get !== "function") return [];
  const out = [];
  let cursor;
  do {
    const page = await kv.list({ prefix: REVIEW_KV_PREFIX, cursor, limit: 100 });
    for (const entry of page.keys || []) {
      const name = String(entry && entry.name || "");
      if (!name.startsWith(REVIEW_KV_PREFIX)) continue;
      const slug = name.slice(REVIEW_KV_PREFIX.length);
      let raw;
      try { raw = await kv.get(name, { type: "json" }); } catch { continue; }
      const review = parseReview(raw, slug);
      if (review && isPublished(review, nowMs)) out.push(review);
    }
    cursor = page.list_complete === false ? page.cursor : undefined;
  } while (cursor);
  return out;
}

export async function premiereVideoIds(env, nowMs) {
  const ids = new Set();
  const kv = env && (env.PREMIERE || env.PREMIERE_PREVIEW);
  if (!kv || typeof kv.get !== "function") return ids;
  try {
    const raw = await kv.get("premiere", { type: "json" });
    const card = premiereFromKv(raw, nowMs);
    if (card && card.videoId) ids.add(card.videoId);
  } catch {
    // ignore a missing or unreadable premiere binding
  }
  return ids;
}

export function allowedVideoUrl(url, blockedIds) {
  if (!isSafeVideoUrl(url)) return "";
  const id = youtubeIdFromUrl(url);
  if (id && blockedIds && blockedIds.has(id)) return "";
  return String(url).trim();
}

function stripMdLinks(raw) {
  return String(raw || "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1");
}

function inlineHtml(raw) {
  let s = esc(stripMdLinks(raw));
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return s;
}

function bodyBlocks(bodyMd) {
  const chunks = String(bodyMd || "").replace(/\r\n/g, "\n").split(/\n{2,}/);
  const blocks = [];
  for (const chunk of chunks) {
    const text = chunk.trim();
    if (!text) continue;
    const heading = text.match(/^(#{1,3})\s+(.+)$/s);
    if (heading && !text.includes("\n")) {
      const level = heading[1].length;
      blocks.push({ type: "heading", level, html: inlineHtml(heading[2]) });
    } else {
      const paras = text.split(/\n/).map((line) => inlineHtml(line)).filter(Boolean);
      blocks.push({ type: "paragraph", html: paras.join("<br>") });
    }
  }
  return blocks;
}

function figureHtml(review, image) {
  const src = mediaPathFor(review.slug, image);
  if (!src) return "";
  const alt = image.caption || (review.name_zh || review.name_en || "評測圖片");
  const cap = image.caption ? '<span class="review-caption">' + esc(image.caption) + "</span>" : "";
  const credit = '<span class="review-credit">圖片來源：' + esc(image.credit || "發行商") + "</span>";
  return '<figure class="review-figure">' +
    '<img src="' + esc(src) + '" alt="' + esc(alt) + '" width="1200" height="675" loading="lazy" decoding="async">' +
    "<figcaption>" + cap + credit + "</figcaption></figure>";
}

export function renderReviewBody(review) {
  const blocks = bodyBlocks(review && review.body_md);
  const images = (review && review.images) || [];
  let imageAt = 0;
  let html = "";
  let paraCount = 0;
  for (const block of blocks) {
    if (block.type === "heading") {
      const tag = "h" + (block.level + 1);
      html += "<" + tag + ">" + block.html + "</" + tag + ">";
      continue;
    }
    html += "<p>" + block.html + "</p>";
    paraCount += 1;
    if (imageAt < images.length) {
      html += figureHtml(review, images[imageAt]);
      imageAt += 1;
    }
  }
  while (imageAt < images.length) {
    html += figureHtml(review, images[imageAt]);
    imageAt += 1;
  }
  return html;
}

export function reviewTitle(review) {
  const zh = (review && review.name_zh || "").trim();
  const en = (review && review.name_en || "").trim();
  if (zh && en && zh !== en) return zh + " " + en;
  return zh || en || "評測";
}

function headingHtml(review) {
  const zh = (review.name_zh || "").trim();
  const en = (review.name_en || "").trim();
  if (zh && en && zh !== en) {
    return '<span class="gz">' + esc(zh) + '</span> <span class="ge" lang="en">' + esc(en) + "</span>";
  }
  const only = zh || en || "評測";
  const lang = zh ? "" : ' lang="en"';
  return '<span class="gz"' + lang + ">" + esc(only) + "</span>";
}


export function isSafeCover(url) {
  const raw = String(url || "").trim();
  if (/^https:\/\//i.test(raw)) return true;
  return /^\/[^/]/.test(raw);
}

// Thumbnail resolution for /reviews list cards (RQ-739).
// 1. explicit cover field, 2. Steam header by numeric app id, 3. placeholder.
export const COVER_FIELDS = ["cover", "coverUrl", "cover_url", "thumbnail", "image"];
export const STEAM_ID_FIELDS = ["steamAppId", "steam_appid"];
export const STEAM_URL_FIELDS = ["steamUrl", "steam_url"];
const STEAM_APP_URL_RE = /^https?:\/\/(?:[a-z0-9-]+\.)*steampowered\.com\/app\/(\d{1,9})(?:[/?#]|$)/i;

export function steamHeaderUrl(appId) {
  return "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/" + appId + "/header.jpg";
}

export function coverFromItem(item) {
  if (!item || typeof item !== "object") return "";
  for (const key of COVER_FIELDS) {
    const value = typeof item[key] === "string" ? item[key].trim() : "";
    if (value && isSafeCover(value)) return value;
  }
  return "";
}

export function steamAppIdFromItem(item) {
  if (!item || typeof item !== "object") return "";
  for (const key of STEAM_ID_FIELDS) {
    const value = String(item[key] == null ? "" : item[key]).trim();
    if (/^\d{1,9}$/.test(value) && Number(value) > 0) return value;
  }
  for (const key of STEAM_URL_FIELDS) {
    const m = STEAM_APP_URL_RE.exec(String(item[key] == null ? "" : item[key]).trim());
    if (m && Number(m[1]) > 0) return m[1];
  }
  return "";
}

// card: merged card; its article (KV review) wins over the sheet-derived page.
export function resolveReviewCover(card) {
  const sources = [card && card.article, card];
  for (const src of sources) {
    const url = coverFromItem(src);
    if (url) return url;
  }
  for (const src of sources) {
    const id = steamAppIdFromItem(src);
    if (id) return steamHeaderUrl(id);
  }
  return "";
}

const THUMB_ONERROR = "this.onerror=null;this.parentNode.classList.add('is-empty');this.remove()";

export function reviewThumbHtml(card) {
  const url = resolveReviewCover(card);
  if (!url) {
    return '<span class="review-card-thumb is-empty" aria-hidden="true">' + PAW_SVG + "</span>";
  }
  return '<span class="review-card-thumb" aria-hidden="true">' +
    '<img src="' + esc(url) + '" alt="" width="460" height="215" loading="lazy" decoding="async" onerror="' +
    THUMB_ONERROR + '"></span>';
}

export function renderReviewArticle(review, opts) {
  if (!review) return "";
  const options = opts || {};
  const video = allowedVideoUrl(review.video_url, options.blockedIds);
  const tier = review.tier
    ? '<a class="game-tier t-' + review.tier.toLowerCase() + '" href="/tier">' + esc(review.tier) + " 級</a>"
    : "";
  const verdict = review.verdict
    ? '<p class="review-verdict-text">' + esc(review.verdict) + "</p>"
    : "";
  const box = (tier || verdict)
    ? '<section class="review-verdict" aria-label="總評"><p class="eyebrow">總評</p>' +
      (tier ? '<p class="review-verdict-tier">' + tier + "</p>" : "") +
      verdict + "</section>"
    : "";
  const platforms = review.platforms && review.platforms.length
    ? '<p class="review-platforms">玩過的平台：' + esc(review.platforms.join("、")) + "</p>"
    : "";
  const watch = video
    ? '<p class="review-video"><a class="btn btn-primary" href="' + esc(video) +
      '" target="_blank" rel="noopener noreferrer">來看威利的影片</a></p>'
    : "";
  const cover = isSafeCover(options.cover)
    ? '<img class="review-aside-cover" src="' + esc(options.cover) + '" alt="' +
      esc(options.coverAlt || (reviewTitle(review) + " 封面")) +
      '" width="460" height="215" loading="lazy" decoding="async">'
    : "";
  const link = options.asideLink && options.asideLink.href
    ? '<p class="review-more"><a href="' + esc(options.asideLink.href) + '">' +
      esc(options.asideLink.label || "看更多") + "</a></p>"
    : "";
  const asideInner = cover + box + platforms + watch + link;
  const aside = asideInner
    ? '<aside class="review-aside"><div class="review-aside-card">' + asideInner + "</div></aside>"
    : "";
  const body = renderReviewBody(review);
  const article = body ? '<div class="review-body article-panel">' + body + "</div>" : "";
  return '<div class="review-layout">' + aside + article + "</div>";
}

export function renderReviewPage(review, origin, opts) {
  const options = opts || {};
  const title = reviewTitle(review) + "｜評測｜威利 Whaly";
  const description = (review.verdict || "威利寫的《" + reviewTitle(review) + "》評測。").slice(0, 180);
  const canonical = origin + "/reviews/" + review.slug;
  const articleOpts = Object.assign({}, options);
  if (options.gameExists) {
    articleOpts.asideLink = { href: "/game/" + review.slug, label: "看遊戲頁" };
  }
  const article = renderReviewArticle(review, articleOpts);
  const firstImage = review.images && review.images[0] ? origin + mediaPathFor(review.slug, review.images[0]) : origin + "/og-image-1200x630.png";
  const ld = {
    "@context": "https://schema.org",
    "@type": "Review",
    author: { "@type": "Person", name: "威利 Whaly" },
    inLanguage: "zh-Hant",
    name: reviewTitle(review),
    reviewBody: review.verdict || review.body_md.slice(0, 400),
    itemReviewed: {
      "@type": "VideoGame",
      name: reviewTitle(review),
      url: options.gameExists ? origin + "/game/" + review.slug : canonical,
    },
  };
  if (review.tier) ld.reviewRating = { "@type": "Rating", ratingValue: review.tier, bestRating: "S", worstRating: "D" };
  const ldText = JSON.stringify(ld).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="theme-color" content="#FFF7EE">
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="威利 Whaly">
<meta property="og:locale" content="zh_TW">
<meta property="og:image" content="${esc(firstImage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(firstImage)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${GOOGLE_FONTS_HEAD}
<link rel="stylesheet" href="${asset("/style.css")}">
<link rel="stylesheet" href="${asset("/pages.css")}">
<script type="application/ld+json">${ldText}</script>
</head>
<body data-page="review">
<div class="wrap">
  <header>
    <div class="brand"><a href="/"><span class="dot">${PAW_SVG}</span>威利 Whaly</a></div>
    ${siteNav("/reviews/" + review.slug)}
  </header>
  <p class="blog-back"><a href="/reviews">← 回到評測</a></p>
  <div class="page-kicker review-kicker">
    <p class="eyebrow">評測</p>
    <h1>${headingHtml(review)}</h1>
  </div>
  ${article}
  <footer>
    <div>© 2026 威利 Whaly</div>
    <div class="foot-links">
      <a href="/reviews">評測</a>
      <a href="/blog">部落格</a>
      <a href="/backlog">遊戲清單</a>
      <a href="mailto:hi@playwhaly.com">hi@playwhaly.com</a>
    </div>
  </footer>
</div>
<aside id="amiao-corner" hidden></aside>
<script src="${asset("/nav-more.js")}" defer></script>
<script src="${asset("/analytics.js")}" defer></script>
<script src="${asset("/amiao.js")}" defer></script>
</body>
</html>
`;
}

export function reviewExcerpt(text, limit) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  const cap = limit || 80;
  if (flat.length <= cap) return flat;
  return flat.slice(0, cap) + "…";
}

export function mergeReviewCards(pages, articles) {
  const bySlug = new Map();
  for (const page of pages || []) {
    const slug = page && page.slug ? String(page.slug) : "";
    if (!slug) continue;
    const sheet = String(page.review || "").trim();
    bySlug.set(slug, {
      slug,
      name_zh: page.name_zh || "",
      name_en: page.name_en || "",
      display_name: page.display_name || "",
      tier: page.tier || "",
      review: sheet,
      cover: coverFromItem(page),
      steam_appid: steamAppIdFromItem(page),
      article: null,
    });
  }
  for (const article of articles || []) {
    if (!article || !article.slug) continue;
    const current = bySlug.get(article.slug) || {
      slug: article.slug,
      name_zh: "",
      name_en: "",
      display_name: "",
      tier: "",
      review: "",
      cover: "",
      steam_appid: "",
      article: null,
    };
    current.article = article;
    if (!current.name_zh && article.name_zh) current.name_zh = article.name_zh;
    if (!current.name_en && article.name_en) current.name_en = article.name_en;
    if (article.tier) current.tier = article.tier;
    bySlug.set(article.slug, current);
  }
  const rows = [];
  for (const card of bySlug.values()) {
    if (!card.article && !card.review) continue;
    rows.push(card);
  }
  rows.sort((a, b) => String(a.name_zh || a.name_en || "").localeCompare(String(b.name_zh || b.name_en || ""), "zh-Hant"));
  return rows;
}

export function cardHref(card) {
  if (card && card.article && card.article.slug) return "/reviews/" + card.article.slug;
  return "/game/" + card.slug;
}

export function cardExcerpt(card) {
  if (card && card.article && card.article.verdict) return card.article.verdict;
  return reviewExcerpt(card && card.review);
}
