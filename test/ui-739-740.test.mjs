// RQ-739 review list thumbnails and RQ-740 creamy article panel.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ASSET_VERSION } from "../functions/lib/assets.js";
import { renderGamePage, renderReviewsPage } from "../functions/lib/game-html.js";
import { renderPostPage } from "../functions/lib/blog.js";
import {
  parseReview, renderReviewPage, resolveReviewCover, steamAppIdFromItem, steamHeaderUrl,
} from "../functions/lib/reviews.js";

const ORIGIN = "https://playwhaly.com";
const STEAM = (id) => "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/" + id + "/header.jpg";
const cards = (pages, articles) => renderReviewsPage(pages, ORIGIN, false, articles || []);
const page = (extra) => Object.assign({ slug: "g", name_en: "G", review: "好玩" }, extra);

// 1. explicit cover wins over a Steam id, for every accepted field name
for (const field of ["cover", "coverUrl", "cover_url", "thumbnail", "image"]) {
  const html = cards([page({ [field]: "https://img.example.com/a.jpg", steamAppId: "620" })]);
  assert.match(html, /<img src="https:\/\/img\.example\.com\/a\.jpg"/, field);
  assert.equal(html.includes("steamstatic"), false, field + " beats steam");
}
assert.match(cards([page({ cover: "https://img.example.com/a.jpg" })]), /loading="lazy"/);
assert.match(cards([page({ cover: "https://img.example.com/a.jpg" })]), /onerror="/);
// unsafe cover is ignored
assert.equal(resolveReviewCover({ cover: "javascript:alert(1)" }), "");
assert.equal(cards([page({ cover: "http://insecure.example/a.jpg" })]).includes("insecure.example"), false);
// cover on a KV article is used too
assert.match(cards([page()], [{ slug: "g", name_en: "G", verdict: "v", cover_url: "https://img.example.com/k.jpg" }]), /img\.example\.com\/k\.jpg/);

// 2. Steam fallback: id fields and URL fields
for (const extra of [
  { steamAppId: 620 }, { steam_appid: "620" },
  { steamUrl: "https://store.steampowered.com/app/620/Portal_2/" },
  { steam_url: "https://store.steampowered.com/app/620" },
]) {
  const html = cards([page(extra)]);
  assert.ok(html.includes('<img src="' + STEAM(620) + '"'), JSON.stringify(extra));
  assert.match(html, /loading="lazy"/);
}
assert.equal(steamAppIdFromItem({ steamUrl: "https://store.steampowered.com/app/abc/" }), "");
assert.equal(steamAppIdFromItem({ steamAppId: "12x" }), "");
assert.equal(steamAppIdFromItem({ steamUrl: "https://evil.example/app/620" }), "");
assert.equal(steamHeaderUrl("10"), STEAM(10));
// KV article parse keeps cover fields
const parsed = parseReview({ slug: "g", name_en: "G", publish_at: "2026-01-01T00:00:00Z", steam_url: "https://store.steampowered.com/app/730/", cover: "https://img.example.com/p.jpg" }, "g");
assert.equal(parsed.steam_appid, "730");
assert.equal(parsed.cover, "https://img.example.com/p.jpg");

// 3. neither: styled placeholder, no <img>, no broken image
const none = cards([page()]);
assert.match(none, /class="review-card-thumb is-empty"/);
assert.equal(/<img/.test(none), false);

// 4. panel markup
const post = JSON.parse(await readFile(new URL("./fixtures/blog-article-recap-2026-12-06.json", import.meta.url), "utf8"));
assert.match(renderPostPage(post, ORIGIN), /class="blog-post blog-post--article article-panel"/);
const listRecap = Object.assign({}, post, { has_article: false, article_md: "" });
assert.match(renderPostPage(listRecap, ORIGIN), /class="blog-post article-panel"/);
const review = parseReview({ slug: "g", name_en: "G", publish_at: "2026-01-01T00:00:00Z", body_md: "第一段\n\n第二段" }, "g");
assert.match(renderReviewPage(review, ORIGIN, {}), /class="review-body article-panel"/);

// 5. CSS: cream panel, readable width, mobile padding
const css = await readFile(new URL("../public/pages.css", import.meta.url), "utf8");
assert.match(css, /\.article-panel\{[^}]*rgba\(255,253,247,\.97\)/);
assert.match(css, /\.blog-post\.article-panel\{max-width:780px/);
assert.match(css, /@media \(max-width:640px\)\{\s*\.article-panel\{padding:1\.15rem 1rem/);

// 6. Typography: Google Fonts link (preconnect + display=swap), font stack, .article-panel h2 accent, ASSET_VERSION
assert.equal(ASSET_VERSION, "202612112");
const fontPreconnectApi = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">/;
const fontPreconnectStatic = /<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>/;
const fontStylesheet = /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Plus\+Jakarta\+Sans:wght@400;500;600;700;800&family=Noto\+Sans\+TC:wght@400;500;700&display=swap">/;

const gameHtml = renderGamePage({ slug: "g", name_en: "G", status: "遊玩過", videos: [] }, ORIGIN, review);
const blogHtml = renderPostPage(post, ORIGIN);
const reviewHtml = renderReviewPage(review, ORIGIN, {});
for (const [label, html] of [
  ["blog", blogHtml],
  ["review", reviewHtml],
  ["game", gameHtml],
  ["reviews-index", none],
]) {
  assert.match(html, fontPreconnectApi, label + " preconnect googleapis");
  assert.match(html, fontPreconnectStatic, label + " preconnect gstatic");
  assert.match(html, fontStylesheet, label + " Google Fonts stylesheet");
  assert.match(html, /\/pages\.css\?v=202612112/, label + " bumped asset version");
}

assert.match(css, /body\{[^}]*font-family:"Plus Jakarta Sans","Noto Sans TC"/);
assert.match(css, /\.article-panel\{[^}]*font-family:"Plus Jakarta Sans","Noto Sans TC"/);
assert.match(css, /\.article-panel\{[^}]*line-height:1\.8;/);
assert.match(css, /\.article-panel\{[^}]*letter-spacing:\.01em;/);
assert.match(css, /\.article-panel h2\{[^}]*border-left:4px solid var\(--accent\);[^}]*padding-left:\.75rem;/);

console.log("ui-739-740 tests passed");
