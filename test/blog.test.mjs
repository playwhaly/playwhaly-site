import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { onRequest as blogApi } from "../functions/api/blog.js";
import { onRequest as blogRss } from "../functions/blog/rss.xml.js";
import { onRequest as blogSlug } from "../functions/blog/[slug].js";
import {
  displayTitle,
  dateRangeLine,
  postSlug,
  findPost,
  buildRss,
  heroOf,
  renderPostPage,
  isBlogDoc,
  weekLabelOf,
  weekShortLabel,
  hasArticle,
} from "../functions/lib/blog.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const postsJson = JSON.parse(
  await readFile(join(root, "public/data/blog/posts.json"), "utf8"),
);
const notFoundHtml = await readFile(join(root, "public/404.html"), "utf8");

assert.equal(isBlogDoc(postsJson), true);
assert.deepEqual(postsJson.posts, [], "shipped posts.json must be empty");

const sample = {
  slug: "recap-2026-12-06",
  layout: "highlights",
  week_title: "示例標題不要上線",
  week_start: "2026-11-30",
  week_end: "2026-12-06",
  published: "2026-12-06",
  cover: "/assets/og-not-used.jpg",
  cover_alt: "舊封面",
  hero: {
    image: "https://example.com/hero.jpg",
    alt: "封面來自這一則",
    item_title: "示例新聞",
  },
  summary: "這是測試用摘要。",
  intro: ["第一段介紹。", "第二段介紹。"],
  news: [
    {
      theme: "限免",
      title: "測試新聞",
      body: "這是測試正文。",
      source: { label: "來源", url: "https://example.com/news" },
    },
  ],
  highlights: [],
  videos: [],
  cta_question: "這週你最想玩哪一款？",
};

assert.equal(postSlug(sample), "recap-2026-12-06");
assert.equal(postSlug({ week_end: "2026-12-06" }), "recap-2026-12-06");
assert.equal(postSlug({ slug: "2026-11-23", week_end: "2026-11-29" }), "recap-2026-11-29");
assert.equal(displayTitle(sample), "示例標題不要上線");
assert.equal(dateRangeLine(sample), "本週遊戲重點 11/30–12/06");
assert.equal(
  displayTitle({ week_start: "2026-11-23", week_end: "2026-11-29" }),
  "本週遊戲重點 11/23–11/29",
);
assert.equal(heroOf(sample).image, "https://example.com/hero.jpg");
assert.equal(heroOf(sample).itemTitle, "示例新聞");
assert.equal(findPost({ posts: [sample] }, "recap-2026-12-06"), sample);
assert.equal(findPost({ posts: [sample] }, "recap-2099-01-01"), null);
assert.equal(findPost({ posts: [sample] }, "2026-12-06"), null);

const html = renderPostPage(sample, "https://playwhaly.com");
assert.match(html, /示例標題不要上線/);
assert.match(html, /本週遊戲重點 11\/30–12\/06/);
assert.match(html, /https:\/\/example\.com\/hero\.jpg/);
assert.match(html, /追蹤我的 IG，每天的遊戲資訊才不會錯過/);
assert.match(html, /https:\/\/www\.instagram\.com\/playwhaly/);
assert.doesNotMatch(html, /preview-bar|這是預覽|樣本/);
assert.match(html, /<link rel="canonical" href="https:\/\/playwhaly.com\/blog\/recap-2026-12-06">/);
assert.doesNotMatch(html, /blog-week-label/);

const emptyRss = buildRss(postsJson, "https://playwhaly.com");
assert.match(emptyRss, /<language>zh-Hant<\/language>/);
assert.doesNotMatch(emptyRss, /<item>/);
assert.doesNotMatch(emptyRss, /預覽|樣本/);

const fullRss = buildRss({ posts: [sample] }, "https://playwhaly.com");
assert.match(fullRss, /<title>示例標題不要上線<\/title>/);
assert.match(fullRss, /https:\/\/playwhaly.com\/blog\/recap-2026-12-06/);

assert.equal(weekLabelOf(sample), "");
assert.equal(weekLabelOf({ week_label: "  2026年 第49週  " }), "2026年 第49週");
assert.equal(weekLabelOf({ week_label: "   " }), "");
assert.equal(weekLabelOf({ week_label: 49 }), "");
assert.equal(weekShortLabel("2026年 第49週"), "第49週");
assert.equal(weekShortLabel("第1週"), "第1週");
assert.equal(weekShortLabel("第53週特輯"), "第53週");
assert.equal(weekShortLabel("週報"), "週報");
assert.equal(weekShortLabel("  "), "");

const labelled = { ...sample, week_label: "2026年 第49週" };
const labelledHtml = renderPostPage(labelled, "https://playwhaly.com");
assert.match(labelledHtml, /<p class="blog-week-label">2026年 第49週<\/p>/);
assert.match(labelledHtml, /<h1>示例標題不要上線<\/h1>/);
assert.match(labelledHtml, /本週遊戲重點 11\/30–12\/06/);
assert.equal(displayTitle(labelled), "示例標題不要上線");
const labelledRss = buildRss({ posts: [labelled] }, "https://playwhaly.com");
assert.match(labelledRss, /<title>示例標題不要上線<\/title>/);
assert.doesNotMatch(labelledRss, /2026年 第49週/);

const noLabelHtml = renderPostPage({ ...sample, week_label: "   " }, "https://playwhaly.com");
assert.doesNotMatch(noLabelHtml, /blog-week-label/);
assert.equal(displayTitle({ ...sample, week_label: "" }), "示例標題不要上線");
assert.equal(
  displayTitle({ week_start: "2026-11-23", week_end: "2026-11-29", week_label: "2026年 第48週" }),
  "本週遊戲重點 11/23–11/29",
);

const escaped = { ...sample, week_label: "<img src=x onerror=alert(1)>第49週" };
const escapedHtml = renderPostPage(escaped, "https://playwhaly.com");
assert.match(escapedHtml, /<p class="blog-week-label">&lt;img src=x onerror=alert\(1\)&gt;第49週<\/p>/);
assert.doesNotMatch(escapedHtml, /<img src=x/);
assert.equal(weekShortLabel(escaped.week_label), "第49週");
const escapedWhole = renderPostPage({ ...sample, week_label: "<b>bad</b>" }, "https://playwhaly.com");
assert.match(escapedWhole, /<p class="blog-week-label">&lt;b&gt;bad&lt;\/b&gt;<\/p>/);
assert.doesNotMatch(escapedWhole, /<b>bad<\/b>/);
assert.equal(weekShortLabel("<b>bad</b>"), "<b>bad</b>");

const blogClient = await readFile(join(root, "public/blog.js"), "utf8");
const cardStart = blogClient.indexOf("function esc(");
const cardEnd = blogClient.indexOf("function setEmpty(");
assert.notEqual(cardStart, -1);
assert.notEqual(cardEnd, -1);
const cardFn = new Function(
  "post",
  blogClient.slice(cardStart, cardEnd) + "\nreturn cardHtml(post);\n",
);
const labelledCard = cardFn(labelled);
assert.match(labelledCard, /<p class="blog-card-week">第49週<\/p>/);
assert.match(labelledCard, /<h2>示例標題不要上線<\/h2>/);
assert.doesNotMatch(labelledCard, /2026年 第49週/);
const missingCard = cardFn(sample);
assert.doesNotMatch(missingCard, /blog-card-week/);
const escapedCard = cardFn({ ...sample, week_label: "<b>bad</b>" });
assert.match(escapedCard, /<p class="blog-card-week">&lt;b&gt;bad&lt;\/b&gt;<\/p>/);
assert.doesNotMatch(escapedCard, /<b>bad<\/b>/);

const files = {
  "https://playwhaly.com/data/blog/posts.json": JSON.stringify(postsJson),
  "https://playwhaly.com/404.html": notFoundHtml,
};

function mockFetch(url) {
  const href = typeof url === "string" ? url : url.url || String(url);
  if (files[href]) {
    const type = href.endsWith(".json")
      ? "application/json; charset=utf-8"
      : "text/html; charset=utf-8";
    return Promise.resolve(new Response(files[href], {
      status: 200,
      headers: { "content-type": type },
    }));
  }
  return Promise.resolve(new Response("not found", { status: 404 }));
}

function ctx(path, env) {
  return {
    request: new Request("https://playwhaly.com" + path),
    env: env || {},
    fetch: mockFetch,
  };
}

const apiRes = await blogApi(ctx("/api/blog"));
assert.equal(apiRes.status, 200);
const apiDoc = await apiRes.json();
assert.deepEqual(apiDoc.posts, []);

const rssRes = await blogRss(ctx("/blog/rss.xml"));
assert.equal(rssRes.status, 200);
assert.match(rssRes.headers.get("content-type"), /rss\+xml/);
const rssBody = await rssRes.text();
assert.doesNotMatch(rssBody, /<item>|預覽|樣本/);

const missing = await blogSlug(ctx("/blog/recap-2099-01-01"));
assert.equal(missing.status, 404);
const missingBody = await missing.text();
assert.match(missingBody, /找不到頁面/);

const badSlug = await blogSlug(ctx("/blog/not-a-recap"));
assert.equal(badSlug.status, 404);

const kv = {
  async get(key, opts) {
    assert.equal(key, "posts");
    assert.equal(opts && opts.type, "json");
    return { schema_version: 1, posts: [sample] };
  },
};
const kvApi = await blogApi(ctx("/api/blog", { BLOG_POSTS: kv }));
assert.equal(kvApi.status, 200);
const kvDoc = await kvApi.json();
assert.equal(kvDoc.posts.length, 1);
assert.equal(kvDoc.posts[0].slug, "recap-2026-12-06");

const kvPage = await blogSlug(ctx("/blog/recap-2026-12-06", { BLOG_POSTS: kv }));
assert.equal(kvPage.status, 200);
const kvHtml = await kvPage.text();
assert.match(kvHtml, /示例標題不要上線/);
assert.match(kvHtml, /追蹤我的 IG，每天的遊戲資訊才不會錯過/);

const brokenKv = {
  async get() {
    throw new Error("no namespace");
  },
};
const fallback = await blogApi(ctx("/api/blog", { BLOG_POSTS: brokenKv }));
assert.equal(fallback.status, 200);
assert.deepEqual((await fallback.json()).posts, []);

const publicRoot = join(root, "public");
async function walk(dir, acc = []) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) await walk(p, acc);
    else acc.push(p);
  }
  return acc;
}
const publicFiles = await walk(publicRoot);
const textFiles = publicFiles.filter((p) => /\.(html|js|css|json|txt|xml|md)$/.test(p));
for (const file of textFiles) {
  const blob = await readFile(file, "utf8");
  assert.equal(
    /synthetic-brand-x|synthetic-host-y|synthetic-person-z|主人/i.test(blob),
    false,
    "no career, private host or 主人 text in " + file,
  );
}


const articleFixture = JSON.parse(
  await readFile(join(root, "test/fixtures/blog-article-recap-2026-12-06.json"), "utf8"),
);
assert.equal(hasArticle(articleFixture), true);
assert.equal(hasArticle(sample), false);

const articleHtml = renderPostPage(articleFixture, "https://playwhaly.com");
assert.match(articleHtml, /data-layout="article"/);
assert.match(articleHtml, /class="blog-post blog-post--article article-panel"/);
assert.match(articleHtml, /<p class="blog-week-label">2026年 第49週<\/p>/);
assert.match(articleHtml, /<h1>示例長文標題不要上線<\/h1>/);
assert.match(articleHtml, /class="blog-cover"/);
assert.match(articleHtml, /class="blog-article"/);
assert.match(articleHtml, /<h2>新聞重點<\/h2>/);
assert.match(articleHtml, /<h3>免費擴充來了<\/h3>/);
assert.match(articleHtml, /<h2>這行應變成二級標題<\/h2>/);
assert.match(articleHtml, /追蹤我的 IG，每天的遊戲資訊才不會錯過/);
assert.doesNotMatch(articleHtml, /留言聊聊|chat-box|這週你最想玩哪一款？/);
assert.match(articleHtml, /長文下方的精選/);
assert.match(articleHtml, /示例影片不要上線/);
assert.match(articleHtml, /<p class="blog-article-source">吐槽王<\/p>/);
assert.match(articleHtml, /\[圖：slide-01\]/);
assert.doesNotMatch(articleHtml, /這段介紹不應出現在長文頁/);
assert.doesNotMatch(articleHtml, /列表新聞標題不應出現/);
assert.doesNotMatch(articleHtml, /本週新聞/);
assert.doesNotMatch(articleHtml, /class="blog-intro"/);
assert.match(articleHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.doesNotMatch(articleHtml, /<script>alert/);
assert.doesNotMatch(articleHtml, /javascript:alert/);
assert.doesNotMatch(articleHtml, /src="http:\/\/example\.com\/x\.jpg"/);
assert.match(articleHtml, /<a href="https:\/\/example\.com\/news" target="_blank" rel="noopener noreferrer">官方消息<\/a>/);
assert.match(articleHtml, /<img src="https:\/\/example\.com\/hero\.jpg" alt="示例封面" loading="lazy"/);

const listStill = renderPostPage(sample, "https://playwhaly.com");
assert.doesNotMatch(listStill, /data-layout="article"/);
assert.match(listStill, /class="blog-post article-panel"/);
assert.doesNotMatch(listStill, /blog-post--article/);
assert.doesNotMatch(listStill, /class="blog-article"/);
assert.match(listStill, /第一段介紹。/);
assert.match(listStill, /測試新聞/);
assert.match(listStill, /class="blog-intro"/);

const flagOff = renderPostPage({ ...articleFixture, has_article: false }, "https://playwhaly.com");
assert.doesNotMatch(flagOff, /data-layout="article"/);
assert.match(flagOff, /這段介紹不應出現在長文頁/);
assert.match(flagOff, /列表新聞標題不應出現/);

const emptyMd = renderPostPage({ ...articleFixture, article_md: "   " }, "https://playwhaly.com");
assert.doesNotMatch(emptyMd, /data-layout="article"/);
assert.match(emptyMd, /class="blog-intro"/);

const xssSource = renderPostPage(
  { ...articleFixture, article_source: "<img src=x onerror=alert(1)>" },
  "https://playwhaly.com",
);
assert.match(xssSource, /<p class="blog-article-source">&lt;img src=x onerror=alert\(1\)&gt;<\/p>/);
assert.doesNotMatch(xssSource, /<img src=x/);

const articleKv = {
  async get(key, opts) {
    assert.equal(key, "posts");
    assert.equal(opts && opts.type, "json");
    return { schema_version: 1, posts: [articleFixture] };
  },
};
const articlePage = await blogSlug(ctx("/blog/recap-2026-12-06", { BLOG_POSTS: articleKv }));
assert.equal(articlePage.status, 200);
const articlePageHtml = await articlePage.text();
assert.match(articlePageHtml, /data-layout="article"/);
assert.match(articlePageHtml, /class="blog-article"/);
assert.doesNotMatch(articlePageHtml, /列表新聞標題不應出現/);


// Recap article layout v2 (from 13 Dec, or article_layout: recap-v2)
const v2 = {
  ...articleFixture,
  week_end: "2026-12-13",
  published: "2026-12-13",
  article_layout: "recap-v2",
  article_md: "開頭。\n\n## 我們的影片：殭屍末日多了隻會講話的貓\n\n影片說明。\n\n### 《D.U.B.B.I.O》：壓力指數很高\n\n正文。\n\n### 《沒有圖的遊戲》\n\n沒有卡片。\n\n## 下週見\n\n追蹤 playwhaly 就找得到。",
  news: [
    {
      title: "D.U.B.B.I.O",
      image: "https://example.com/covers/playwhaly-dubbio.jpg",
      image_alt: "D.U.B.B.I.O",
      source: { label: "Steam", url: "https://store.steampowered.com/app/5555790" },
    },
  ],
  videos: [{ youtube_id: "Z7w2Vw14nc8", title: "當個李小龍" }],
  highlights: [{ title: "不應出現在文末的精選", body: "不要", source: { label: "x", url: "https://example.com/x" } }],
};
const v2html = renderPostPage(v2, "https://playwhaly.com");
assert.match(v2html, /class="blog-cover blog-cover--recap"/);
assert.match(v2html, /width="1080"/);
assert.match(v2html, /height="1350"/);
assert.match(v2html, /<h2>我們的影片：殭屍末日多了隻會講話的貓<\/h2>/);
assert.match(v2html, /youtube-nocookie.com\/embed\/Z7w2Vw14nc8/);
assert.match(v2html, /class="blog-article-yt yt-wrap"/);
assert.match(v2html, /<h3>《D\.U\.B\.B\.I\.O》：壓力指數很高<\/h3><figure class="blog-article-card">/);
assert.match(v2html, /https:\/\/example.com\/covers\/playwhaly-dubbio.jpg/);
assert.match(v2html, /store\.steampowered.com\/app\/5555790/);
assert.doesNotMatch(v2html, /沒有圖的遊戲[\s\S]*blog-article-card/);
assert.doesNotMatch(v2html, /不應出現在文末的精選/);
assert.doesNotMatch(v2html, /<p class="section-lab">本週影片<\/p>/);
assert.match(v2html, /追蹤我的 IG，每天的遊戲資訊才不會錯過/);
// Cover still appears once, at the top, not after 下週見
const coverCount = (v2html.match(/class="blog-cover/g) || []).length;
assert.equal(coverCount, 1);
assert.match(v2html, /blog-cover blog-cover--recap[\s\S]*class="blog-article"/);
assert.doesNotMatch(v2html, /下週見[\s\S]*blog-cover/);

// Date gate: week_end 13 Dec without the flag still uses v2
const byDate = renderPostPage({ ...v2, article_layout: undefined }, "https://playwhaly.com");
assert.match(byDate, /blog-cover--recap/);
assert.match(byDate, /youtube-nocookie.com\/embed\/Z7w2Vw14nc8/);

// Existing 6 Dec article fixture is unchanged (no recap cover class, keeps bottom video/highlights)
assert.doesNotMatch(articleHtml, /blog-cover--recap/);
assert.match(articleHtml, /長文下方的精選/);
assert.match(articleHtml, /示例影片不要上線/);

// Internal source label "focus-child" is hidden; a real credit still shows
const fc = renderPostPage({ ...articleFixture, article_source: "focus-child" }, "https://playwhaly.com");
assert.doesNotMatch(fc, /blog-article-source/);
assert.doesNotMatch(fc, /focus-child/);
const tc = renderPostPage({ ...v2, article_source: "theme-child" }, "https://playwhaly.com");
assert.doesNotMatch(tc, /blog-article-source/);

// --- slides carousel ---
import { slidesOf } from "../functions/lib/blog.js";
{
  const base = { ...v2, hero: { image: "https://example.com/cover.jpg", alt: "cover" } };
  const none = renderPostPage(base, "https://playwhaly.com");
  assert.doesNotMatch(none, /recap-carousel/);
  assert.doesNotMatch(none, /recap-carousel\.js/);
  assert.doesNotMatch(renderPostPage({ ...base, slides: [] }, "https://playwhaly.com"), /recap-carousel/);
  assert.doesNotMatch(renderPostPage({ ...base, slides: "nope" }, "https://playwhaly.com"), /recap-carousel/);

  const html = renderPostPage({
    ...base,
    slides: [
      "https://example.com/cover.jpg",
      "https://example.com/s1.jpg",
      { url: "https://example.com/s2.jpg", alt: "第二張 <b>" },
      "http://example.com/insecure.jpg",
      "javascript:alert(1)",
      { url: "data:image/png;base64,AAAA" },
      { url: "https://example.com/s1.jpg" },
      { alt: "no url" },
      null,
      42,
    ],
  }, "https://playwhaly.com");
  assert.match(html, /<h2 id="recap-carousel-title">本週重點圖卡<\/h2>/);
  assert.match(html, /data-recap-carousel/);
  assert.match(html, /overflow-x|recap-track/);
  assert.equal((html.match(/class="recap-slide"/g) || []).length, 2);
  assert.match(html, /src="https:\/\/example\.com\/s1\.jpg"/);
  assert.match(html, /alt="第二張 &lt;b&gt;"/);
  assert.match(html, /target="_blank" rel="noopener"/);
  assert.doesNotMatch(html, /insecure\.jpg|javascript:|data:image/);
  assert.doesNotMatch(html, /recap-slide[^>]*>\s*<a href="https:\/\/example\.com\/cover\.jpg/);
  assert.match(html, /recap-carousel\.js\?v=/);
  // cover stays first and unchanged; carousel sits right after it
  assert.match(html, /class="blog-cover blog-cover--recap"[^>]*width="1080" height="1350">\s*<section class="recap-carousel-wrap"/);
  assert.equal((html.match(/class="blog-cover/g) || []).length, 1);

  assert.deepEqual(slidesOf({ slides: ["http://x.com/a.png"] }), []);
  assert.equal(slidesOf({ slides: ["https://x.com/a.png"] })[0].alt, "本週重點圖卡 1");

  // CSS contract
  const css = await readFile(join(root, "public/pages.css"), "utf8");
  assert.match(css, /scroll-snap-type:x mandatory/);
  assert.match(css, /\.recap-slide img\{[^}]*object-fit:contain/);
  assert.match(css, /\.blog-card-cover img\{[^}]*object-fit:contain/);
  assert.match(css, /\.blog-card-cover\{[^}]*height:220px[^}]*align-self:center/);
  assert.match(css, /@media \(max-width:700px\)\{[^@]*\.blog-card-cover\{[^}]*height:180px/);
  const schema = JSON.parse(await readFile(join(root, "public/data/blog/schema.json"), "utf8"));
  assert.ok(schema.properties.slides);
}

console.log("blog.test.mjs ok");

