import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gamesFromCsv, readBacklogCsv } from "../functions/api/backlog.js";
import { buildGamePages, renderSitemap } from "../functions/lib/game-catalog.js";
import { renderGamePage, renderReviewsPage } from "../functions/lib/game-html.js";
import { onRequest as reviews } from "../functions/reviews/index.js";

const csv = [
  "name_en,name_zh,platforms,公開,評測",
  "Hades,黑帝斯,PC,1,\"好玩\n<script>\"",
  "Plain,普通,PC,1,",
  "Secret,隱藏,PC,0,不該出現",
].join("\n");

const parsed = readBacklogCsv(csv);
assert.equal(parsed.games.length, 2);
assert.equal(parsed.games[0].review, "好玩\n<script>");
assert.equal(parsed.games[1].review, undefined);
assert.equal(parsed.hidden.length, 1);
assert.equal("review" in gamesFromCsv(csv)[0], false, "the backlog API does not carry the review");

const missing = readBacklogCsv("name_en,name_zh,platforms\nFoo,Foo,PC\n");
assert.equal(missing.games[0].review, undefined);
assert.equal(readBacklogCsv("name_en,Review,platforms\nFoo,不錯,PC\n").games[0].review, "不錯");
assert.equal(readBacklogCsv("name_en,評論,platforms\nFoo,也行,PC\n").games[0].review, "也行");
assert.equal(readBacklogCsv("name_en,評測,platforms\nFoo,   ,PC\n").games[0].review, undefined);

const pages = buildGamePages({
  backlogGames: parsed.games,
  hiddenGames: parsed.hidden,
  tierGames: [],
  videos: [],
});
assert.equal(pages.some((page) => page.name_en === "Secret"), false);
const hades = pages.find((page) => page.name_en === "Hades");
const plain = pages.find((page) => page.name_en === "Plain");
assert.equal(hades.review, "好玩\n<script>");
assert.equal(plain.review, undefined);

const html = renderGamePage(hades, "https://playwhaly.com");
assert.match(html, /aria-label="評測"/);
assert.match(html, /class="game-review">好玩\n&lt;script&gt;</);
assert.equal((html.match(/<script/g) || []).length, 4);
assert.match(html, /"@type":"Review"/);
assert.equal(html.includes("uploadDate"), false);
assert.equal(html.includes("不該出現"), false);

const plainHtml = renderGamePage(plain, "https://playwhaly.com");
assert.equal(plainHtml.includes("aria-label=\"評測\""), false);
assert.equal(plainHtml.includes('"@type":"Review"'), false);
assert.equal(plainHtml.includes("uploadDate"), false);

const list = renderReviewsPage(pages, "https://playwhaly.com", false);
assert.match(list, /href="\/game\/hades"/);
assert.match(list, /好玩/);
assert.equal(list.includes("普通"), false);
assert.equal(list.includes("不該出現"), false);
assert.equal(list.includes("<script>"), false);
assert.equal(list.includes("uploadDate"), false);

const empty = renderReviewsPage([{ slug: "plain", name_en: "Plain" }], "https://playwhaly.com", false);
assert.match(empty, /還沒有評測/);

assert.match(renderSitemap([]), /<loc>https:\/\/playwhaly\.com\/reviews<\/loc>/);
const routes = JSON.parse(readFileSync(new URL("../public/_routes.json", import.meta.url), "utf8"));
assert.ok(routes.include.includes("/reviews"));
assert.ok(routes.include.includes("/reviews/*"));
assert.ok(routes.include.includes("/reviews-media/*"));

const res = await reviews({
  request: new Request("https://playwhaly.com/reviews"),
  env: { BACKLOG_CSV_URL: "https://docs.google.com/spreadsheets/d/abc/pub?output=csv" },
  fetch: async () => { throw new Error("no sheet"); },
});
assert.equal(res.status, 200);
const body = await res.text();
assert.match(body, /暫時讀不到評測/);
assert.equal(body.includes("uploadDate"), false);

console.log("reviews tests passed");
