import assert from "node:assert/strict";
import {
  renderSafeMarkdown,
  isSafeHref,
  isSafeImageSrc,
  hasArticle,
  articleMarkdown,
  articleSourceOf,
} from "../functions/lib/safe-markdown.js";

assert.equal(isSafeHref("https://example.com/a"), true);
assert.equal(isSafeHref("http://example.com/a"), true);
assert.equal(isSafeHref("javascript:alert(1)"), false);
assert.equal(isSafeHref("data:text/html,hi"), false);
assert.equal(isSafeHref("//evil.example/x"), false);
assert.equal(isSafeImageSrc("https://example.com/a.jpg"), true);
assert.equal(isSafeImageSrc("http://example.com/a.jpg"), false);
assert.equal(isSafeImageSrc("javascript:alert(1)"), false);

const html = renderSafeMarkdown(`## 標題二

### 標題三

一段話，裡面有[連結](https://example.com/ok)和**粗體**。

- 一
- 二

1. 甲
2. 乙

> 引用一行

![圖](https://example.com/pic.jpg)

<script>alert(1)</script>

[壞](javascript:alert(1))

![壞圖](http://example.com/x.jpg)

# 應降成二級
`);

assert.match(html, /<h2>標題二<\/h2>/);
assert.match(html, /<h3>標題三<\/h3>/);
assert.match(html, /<h2>應降成二級<\/h2>/);
assert.doesNotMatch(html, /<h1>/);
assert.match(html, /<a href="https:\/\/example\.com\/ok" target="_blank" rel="noopener noreferrer">連結<\/a>/);
assert.match(html, /<strong>粗體<\/strong>/);
assert.match(html, /<ul><li>一<\/li><li>二<\/li><\/ul>/);
assert.match(html, /<ol><li>甲<\/li><li>乙<\/li><\/ol>/);
assert.match(html, /<blockquote><p>引用一行<\/p><\/blockquote>/);
assert.match(html, /<img src="https:\/\/example\.com\/pic\.jpg" alt="圖" loading="lazy" decoding="async">/);
assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.doesNotMatch(html, /<script>/);
assert.doesNotMatch(html, /javascript:/);
assert.match(html, /<p>壞<\/p>/);
assert.doesNotMatch(html, /http:\/\/example\.com\/x\.jpg/);
assert.doesNotMatch(html, /src="http:/);

const empty = { has_article: true, article_md: "   " };
assert.equal(hasArticle(empty), false);
assert.equal(hasArticle({ has_article: true, article_md: "正文" }), true);
assert.equal(hasArticle({ has_article: false, article_md: "正文" }), false);
assert.equal(hasArticle({ has_article: "true", article_md: "正文" }), true);
assert.equal(hasArticle({ article_md: "正文" }), false);
assert.equal(hasArticle({ has_article: true, article_md: 12 }), false);
assert.equal(articleMarkdown({ article_md: "  正文  " }), "正文");
assert.equal(articleSourceOf({ article_source: " 吐槽王 " }), "吐槽王");
assert.equal(articleSourceOf({ article_source: 1 }), "");

console.log("safe-markdown.test.mjs ok");
