import assert from "node:assert/strict";
import { siteNav } from "../functions/lib/site-nav.js";
import { renderReviewsPage } from "../functions/lib/game-html.js";
import { renderPostPage } from "../functions/lib/blog.js";

const home = siteNav("/");
assert.match(home, /href="\/free">限時免費<\/a>\s*<a class="pill keep" href="\/spin">今天玩什麼<\/a>\s*<a class="pill keep" href="\/reviews">評測<\/a>\s*<a class="pill keep" href="\/backlog">遊戲清單<\/a>/);
assert.match(home, /<summary class="pill keep">更多<\/summary>/);
assert.match(home, /href="\/tier">遊戲分級<\/a>\s*<a class="pill keep" href="\/amiao">阿喵成長史<\/a>\s*<a class="pill keep" href="\/blog">部落格<\/a>/);
assert.doesNotMatch(home, /<div class="nav-more-menu">[\s\S]*href="\/free"/);
assert.doesNotMatch(home, /href="\/">首頁<\/a>/);
assert.doesNotMatch(home, /is-active/);

const free = siteNav("/free");
assert.match(free, /<a class="pill keep is-active" aria-current="page" href="\/free">限時免費<\/a>/);
assert.doesNotMatch(free, /<summary class="pill keep is-active">/);

const reviews = siteNav("/reviews");
assert.match(reviews, /<a class="pill keep is-active" aria-current="page" href="\/reviews">評測<\/a>/);
assert.doesNotMatch(reviews, /<summary class="pill keep is-active">/);

const blogPost = siteNav("/blog/recap-2026-12-07");
assert.match(blogPost, /<summary class="pill keep is-active">更多<\/summary>/);
assert.match(blogPost, /<a class="pill keep is-active" aria-current="page" href="\/blog">部落格<\/a>/);

const page = renderReviewsPage([], "https://playwhaly.com");
assert.match(page, /<a class="pill keep is-active" aria-current="page" href="\/reviews">評測<\/a>/);

const post = renderPostPage({
  week_end: "2026-12-07",
  slug: "recap-2026-12-07",
  title: "測試週報",
  summary: "摘要"
}, "https://playwhaly.com");
assert.match(post, /<summary class="pill keep is-active">更多<\/summary>/);
assert.match(post, /href="\/amiao">阿喵成長史<\/a>/);
assert.match(post, /href="\/reviews">評測<\/a>/);
assert.doesNotMatch(post, /href="\/">首頁<\/a>/);
