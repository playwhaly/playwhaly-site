import assert from "node:assert/strict";
import { renderGamePage as gameHtml, renderReviewsPage as listHtml } from "../functions/lib/game-html.js";
import { renderSitemap as sitemapFromCatalog, resetGameCache } from "../functions/lib/game-catalog.js";
import {
  parseReview,
  isPublished,
  getReview,
  listPublishedReviews,
  allowedVideoUrl,
  renderReviewBody,
  renderReviewPage,
  renderReviewArticle,
  mergeReviewCards,
  cardHref,
  mediaPathFor,
  youtubeIdFromUrl,
} from "../functions/lib/reviews.js";
import { onRequest as reviewPage } from "../functions/reviews/[slug].js";
import { onRequest as reviewList } from "../functions/reviews/index.js";
import { onRequest as reviewMedia } from "../functions/reviews-media/[slug]/[file].js";

const PAST = "2026-01-01T00:00:00+08:00";
const FUTURE = "2027-01-01T00:00:00+08:00";
const NOW = Date.parse("2026-12-04T19:30:00+08:00");

function sample(overrides) {
  return Object.assign({
    slug: "hades",
    name_zh: "黑帝斯",
    name_en: "Hades",
    tier: "A",
    verdict: "一下手就停不下來。",
    publish_at: PAST,
    platforms: ["PC"],
    video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    body_md: "## 一下手就停不下來\n\n開頭很兇，可是死了還想再來一輪。\n\n[來源不該出現](https://example.com/secret)\n\n後面節奏越來越順。",
    images: [
      { key: "reviews/hades/1.webp", caption: "逃離冥府", credit: "發行商" },
      { key: "2.webp", caption: "又死一次", credit: "Steam" },
    ],
    updated_at: PAST,
    uploadDate: "2019-01-01T00:00:00Z",
  }, overrides || {});
}

function mockKv(map) {
  return {
    async get(key, opts) {
      if (!(key in map)) return null;
      const value = map[key];
      if (opts && opts.type === "json") return typeof value === "string" ? JSON.parse(value) : structuredClone(value);
      return value;
    },
    async list({ prefix }) {
      const keys = Object.keys(map).filter((name) => name.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

const parsed = parseReview(sample(), "hades");
assert.equal(parsed.slug, "hades");
assert.equal(parsed.tier, "A");
assert.equal("uploadDate" in parsed, false);
assert.equal(isPublished(parsed, NOW), true);
assert.equal(isPublished(parseReview(sample({ publish_at: FUTURE }), "hades"), NOW), false);
assert.equal(parseReview(sample({ slug: "other" }), "hades"), null);
assert.equal(parseReview({ slug: "hades", name_zh: "黑帝斯" }, "hades"), null, "missing publish_at");
assert.equal(mediaPathFor("hades", { key: "reviews/hades/1.webp" }), "/reviews-media/hades/1.webp");
assert.equal(mediaPathFor("hades", { key: "../secret.webp" }), "");
assert.equal(youtubeIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
assert.equal(allowedVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ", new Set(["dQw4w9WgXcQ"])), "");
assert.equal(allowedVideoUrl("https://example.com/watch", new Set()), "");

const body = renderReviewBody(parsed);
assert.match(body, /<h3>一下手就停不下來<\/h3>/);
assert.match(body, /src="\/reviews-media\/hades\/1\.webp"/);
assert.match(body, /圖片來源：發行商/);
assert.match(body, /圖片來源：Steam/);
assert.match(body, /alt="逃離冥府"/);
assert.equal(body.includes("example.com/secret"), false);
assert.equal(body.includes("uploadDate"), false);

const page = renderReviewPage(parsed, "https://playwhaly.com", { gameExists: true, blockedIds: new Set(["dQw4w9WgXcQ"]) });
assert.match(page, /<title>黑帝斯 Hades｜評測｜威利 Whaly<\/title>/);
assert.match(page, /一下手就停不下來。/);
assert.match(page, /class="review-layout"/);
assert.match(page, /class="review-aside"/);
assert.match(page, /玩過的平台：PC/);
assert.match(page, /href="\/game\/hades">看遊戲頁/);
assert.equal((page.match(/看遊戲頁/g) || []).length, 1);
assert.match(page, /review-aside[\s\S]*看遊戲頁/);
assert.match(page, /href="\/reviews">← 回到評測/);
assert.match(page, /aria-current="page" href="\/reviews">評測/);
assert.equal(page.includes("來看威利的影片"), false, "premiere or blocked video must stay hidden");
assert.equal(page.includes("uploadDate"), false);
assert.equal(page.includes("synthetic-brand-x"), false);
assert.match(page, /"@type":"Review"/);

const shownVideo = renderReviewArticle(parsed, { blockedIds: new Set() });
assert.match(shownVideo, /來看威利的影片/);
assert.match(shownVideo, /href="https:\/\/www\.youtube.com\/watch\?v=dQw4w9WgXcQ"/);

const kv = mockKv({
  "review:hades": sample(),
  "review:secret": sample({ slug: "secret", name_zh: "隱藏", name_en: "Secret", publish_at: FUTURE }),
});
assert.equal((await getReview({ REVIEWS: kv }, "hades", NOW)).slug, "hades");
assert.equal(await getReview({ REVIEWS: kv }, "secret", NOW), null);
const listed = await listPublishedReviews({ REVIEWS: kv }, NOW);
assert.equal(listed.length, 1);
assert.equal(listed[0].slug, "hades");

const cards = mergeReviewCards(
  [{ slug: "plain", name_zh: "普通", name_en: "Plain", review: "短評而已" }],
  listed,
);
assert.equal(cardHref(cards.find((row) => row.slug === "hades")), "/reviews/hades");
assert.equal(cardHref(cards.find((row) => row.slug === "plain")), "/game/plain");
const list = listHtml(
  [{ slug: "plain", name_zh: "普通", name_en: "Plain", review: "短評而已" }, { slug: "hades", name_zh: "黑帝斯", name_en: "Hades", review: "好玩" }],
  "https://playwhaly.com",
  false,
  listed,
);
assert.match(list, /href="\/reviews\/hades"/);
assert.match(list, /一下手就停不下來。/);
assert.match(list, /href="\/game\/plain"/);
assert.equal(list.includes("uploadDate"), false);

const game = gameHtml({ slug: "hades", name_zh: "黑帝斯", name_en: "Hades", review: "短評不該當正文" }, "https://playwhaly.com", parsed);
assert.match(game, /看完整評測頁/);
assert.match(game, /class="review-layout"/);
assert.match(game, /href="\/reviews\/hades"/);
assert.equal((game.match(/看完整評測頁/g) || []).length, 1);
assert.match(game, /review-aside[\s\S]*看完整評測頁/);
assert.equal(game.includes("短評不該當正文"), false);
assert.equal(game.includes("uploadDate"), false);

const gameCover = gameHtml({
  slug: "hades",
  name_zh: "黑帝斯",
  name_en: "Hades",
  cover: "https://cdn.cloudflare.steamstatic.com/steam/apps/1145360/header.jpg",
  review: "短評不該當正文",
}, "https://playwhaly.com", parsed);
assert.match(gameCover, /class="review-aside-cover"/);
assert.equal(gameCover.includes('class="game-cover"'), false);
assert.equal((gameCover.match(/看完整評測頁/g) || []).length, 1);

assert.match(sitemapFromCatalog([], ["hades"]), /https:\/\/playwhaly\.com\/reviews\/hades/);

const res = await reviewPage({
  request: new Request("https://playwhaly.com/reviews/hades"),
  env: { REVIEWS: kv },
  nowMs: NOW,
  fetch: async () => { throw new Error("no catalog"); },
});
assert.equal(res.status, 200);
const html = await res.text();
assert.match(html, /黑帝斯/);
assert.equal(html.includes("uploadDate"), false);

const future = await reviewPage({
  request: new Request("https://playwhaly.com/reviews/secret"),
  env: { REVIEWS: kv },
  nowMs: NOW,
  fetch: async () => new Response("not found", { status: 404 }),
});
assert.equal(future.status, 404);

resetGameCache();
const hidden = await reviewPage({
  request: new Request("https://playwhaly.com/reviews/hades"),
  env: {
    REVIEWS: kv,
    BACKLOG_CSV_URL: "https://docs.google.com/spreadsheets/d/abc/pub?output=csv",
  },
  nowMs: NOW,
  catalogCache: { at: Date.now(), key: "x", pages: [], hiddenGames: [] },
  fetch: async () => new Response("name_en,公開\nHades,0\n", { status: 200 }),
});
assert.equal(hidden.status, 404, "a hidden game must not get a public review page when the catalog is readable");

const listRes = await reviewList({
  request: new Request("https://playwhaly.com/reviews"),
  env: { REVIEWS: kv },
  nowMs: NOW,
  fetch: async () => { throw new Error("no sheet"); },
});
assert.equal(listRes.status, 200);
const listBody = await listRes.text();
assert.match(listBody, /href="\/reviews\/hades"/);
assert.equal(listBody.includes("/reviews/secret"), false);
assert.equal(listBody.includes("uploadDate"), false);

const missingMedia = await reviewMedia({
  request: new Request("https://playwhaly.com/reviews-media/hades/1.webp"),
  params: { slug: "hades", file: "1.webp" },
  env: {},
});
assert.equal(missingMedia.status, 404);

const badMedia = await reviewMedia({
  request: new Request("https://playwhaly.com/reviews-media/hades/../1.webp"),
  params: { slug: "hades", file: "../1.webp" },
  env: { REVIEWS_R2: { get: async () => ({ body: "nope" }) } },
});
assert.equal(badMedia.status, 404);

const okMedia = await reviewMedia({
  request: new Request("https://playwhaly.com/reviews-media/hades/1.webp"),
  params: { slug: "hades", file: "1.webp" },
  env: { REVIEWS_R2: { get: async (key) => key === "reviews/hades/1.webp" ? { body: "img" } : null } },
});
assert.equal(okMedia.status, 200);
assert.equal(okMedia.headers.get("content-type"), "image/webp");

console.log("reviews-kv tests passed");
