import assert from "node:assert/strict";
import { createRequire } from "node:module";
const PW = createRequire(import.meta.url)("../public/lib.js");
const cfg = { anchor: "2026-11-06", everyDays: 14, lastUpload: "2026-11-06" };

assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-16" }).text, "下一部長片：11月20日（五）");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-20" }).text, "下一部長片：11月20日（五）", "on the Friday itself");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-21" }).text, "新影片準備中", "Saturday, no upload yet");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-21", lastUpload: "2026-11-20" }).text, "下一部長片：12月4日（五）", "uploaded on time");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-12-04" }).text, "下一部長片：12月4日（五）");
// Bug: on the Friday evening after the upload is out it still said 11月20日
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-20", lastUpload: "2026-11-20" }).text, "下一部長片：12月4日（五）", "Friday, today's upload already out");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-20", lastUpload: PW.sgtDay("2026-11-20T10:45:05.000Z") }).text, "下一部長片：12月4日（五）", "RLLBnHS3gZo at 6:45pm SGT");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-11-25", lastUpload: "2026-11-20" }).text, "下一部長片：12月4日（五）", "mid-cycle after an on-time upload");
assert.equal(PW.nextLongVideo({ ...cfg, today: "2026-12-04", lastUpload: "2026-11-20" }).text, "下一部長片：12月4日（五）", "next Friday before its upload");
assert.equal(PW.sgtDay("2026-11-06T10:45:37.000Z"), "2026-11-06");
assert.equal(PW.sgtDay("2026-11-06T17:00:00.000Z"), "2026-11-07", "UTC evening is next day in SGT");
assert.equal(PW.formatMD("2026-10-23T10:45:19.000Z"), "10月23日");
assert.equal(PW.gameFromTitle("《Core Keeper 核心守護者》從零開始！"), "核心守護者 Core Keeper", "old label maps to the Bahamut name");
assert.equal(PW.gameFromTitle("我們快餓死了 | 饑荒聯機版 Don't Starve Together 搞笑片段精華 EP.8"), "饑荒聯機版 Don't Starve Together", "no 《》: listed name found in the title");
assert.equal(PW.gameFromTitle("沒有遊戲名的標題"), "");
assert.equal(PW.gameFromTitle("《測試遊戲 Test Game》開場測試"), "測試遊戲 Test Game", "new games keep the full 《》 text on card tags");
assert.equal(PW.gameFromTitle("《陰森 The Forest》這根本是恐怖遊戲！"), "陰森 The Forest");
assert.equal(PW.gameFromTitle("《麥塊 Minecraft》舊名"), "當個創世神 Minecraft", "aliases map to the current name");
assert.equal(PW.videoId("https://www.youtube.com/watch?v=gkBtjBj17FM"), "gkBtjBj17FM");
assert.equal(PW.formatPremiereWhen("2026-12-04T10:45:00.000Z"), "12月4日（五）18:45");
assert.equal(PW.premiereDateLabel("2026-12-04T10:45:00.000Z"), "12月4日（五）");
assert.equal(PW.countdownZh("2026-12-04T10:45:00.000Z", Date.parse("2026-12-02T04:00:00.000Z")), "2 天 6 時 45 分");
assert.equal(PW.premierePhase("2026-12-04T10:45:00.000Z", Date.parse("2026-12-02T04:00:00.000Z")), "upcoming");
assert.equal(PW.premierePhase("2026-12-04T10:45:00.000Z", Date.parse("2026-12-04T11:00:00.000Z")), "live");
assert.equal(PW.premierePhase("2026-12-04T10:45:00.000Z", Date.parse("2026-12-04T14:00:00.000Z")), "none", "three hours after start");
assert.equal(PW.nextText(
  { today: "2026-11-28", anchor: "2026-11-06", everyDays: 14, lastUpload: "2026-11-20" },
  { startTime: "2026-12-05T12:00:00.000Z" },
  Date.parse("2026-11-28T04:00:00.000Z"),
), "下一部長片：12月5日（六）", "premiere date replaces a conflicting schedule date");
assert.equal(PW.nextText(
  { today: "2026-11-28", anchor: "2026-11-06", everyDays: 14, lastUpload: "2026-11-20" },
  { startTime: "2026-12-04T10:45:00.000Z" },
  Date.parse("2026-11-28T04:00:00.000Z"),
), "下一部長片：12月4日（五）");
{
  const upload = "2026-11-25T13:17:53.000Z";
  const secret = {
    title: "當個李小龍打殭屍",
    url: "https://www.youtube.com/watch?v=Z7w2Vw14nc8",
    published: upload,
    liveBroadcastContent: "upcoming",
    thumbnail: "https://i.ytimg.com/vi/Z7w2Vw14nc8/maxresdefault.jpg",
  };
  const kept = PW.publicList([
    secret,
    { title: "公開", url: "https://www.youtube.com/watch?v=RLLBnHS3gZo", published: "2026-11-20T10:45:05.000Z", thumbnail: "https://i.ytimg.com/vi/RLLBnHS3gZo/maxresdefault.jpg" },
  ], Date.parse("2026-12-02T00:00:00.000Z"));
  const html = PW.slidesHTML(kept) + PW.cardsHTML(kept) + kept.map((v) => PW.formatMD(v.published)).join(" ");
  assert.equal(html.includes("Z7w2Vw14nc8"), false);
  assert.equal(html.includes("當個李小龍"), false);
  assert.equal(html.includes("2026-11-25"), false);
  assert.equal(html.includes("11月25日"), false);
  assert.equal(kept[0].url.endsWith("RLLBnHS3gZo"), true);
  const ics = PW.premiereIcs({ videoId: "Z7w2Vw14nc8", title: "首播片", startTime: "2026-12-04T10:45:00.000Z" }, Date.parse("2026-12-02T00:00:00.000Z"));
  assert.match(ics, /DTSTART:20261204T104500Z/);
  assert.equal(ics.includes("20261125"), false);
  assert.equal(ics.includes(upload), false);
}

// Bug 1: "Where the forest ends" must not become The Forest
assert.equal(PW.gameFromTitle("《森林盡頭 Where the forest ends》第一集"), "森林盡頭 Where the forest ends");
assert.equal(PW.gameChipFromTitle("《森林盡頭 Where the forest ends》第一集").query, "Where the forest ends");
assert.equal(PW.gameFromTitle("沒有括號 Where the forest ends 好玩"), "森林盡頭 Where the forest ends", "longest listed name wins");
assert.equal(PW.englishGameName("森林盡頭 Where the forest ends"), "Where the forest ends");

// Bug 2: a second 《》 (Project Zomboid) must not swallow the first game
const humanitzOld = "這是關於我的《HumanitZ》殭屍遊戲體驗！一款連《殭屍毀滅工程 Project Zomboid》官方都極力推薦的殭屍遊戲！";
assert.equal(PW.gameChipFromTitle(humanitzOld).label, "人道主義 Z HumanitZ");
assert.equal(PW.gameFromTitle(humanitzOld), "人道主義 Z HumanitZ");
assert.deepEqual(PW.newGamesFromTitles(["《全新殭屍遊戲 New Zed》比《殭屍毀滅工程 Project Zomboid》還難"]), [{ label: "全新殭屍遊戲 New Zed", query: "New Zed" }]);
assert.equal(PW.gameChipFromTitle("《Forewarned》金字塔版《恐鬼症》").label, "預先警告 Forewarned");
assert.equal(PW.gameChipFromTitle("這小鎮不對勁！《怪奇鎮生存指南 I Hate This Place》彷彿闖入《怪奇物語》").label, "怪奇鎮生存指南 I Hate This Place");

// English search names: no stray leading numbers or Chinese
assert.equal(PW.englishGameName("殭屍毀滅工程 Project Zomboid"), "Project Zomboid");
assert.equal(PW.englishGameName("刺客任務 3 Hitman 3"), "Hitman 3");
assert.equal(PW.englishGameName("新作 7 Some Game 7"), "Some Game 7");
assert.equal(PW.englishGameName("Windrose 風啟之旅"), "Windrose");
assert.equal(PW.englishGameName("Neo Game 新遊戲"), "Neo Game");
assert.equal(PW.englishGameName("測試遊戲 Test Game"), "Test Game");
assert.equal(PW.englishGameName("純中文遊戲"), "純中文遊戲");
assert.equal(PW.englishGameName("Last Pirates: Die Together"), "Last Pirates");

// Listed games (chip or not) are never auto-added; unknown ones are, newest first, no duplicates
const liveTitles = [
  "靠猴子自動化生存！《島嶼生存者 The Survivalists》開荒到通關全紀錄！",
  "《Core Keeper 核心守護者》玩到最後才發現…這遊戲根本停不下來！",
  "我們的《RAFT 筏上求生》六十二天極限生存記！",
  "《合力攻頂 PEAK》玩到絕交！",
];
assert.deepEqual(PW.newGamesFromTitles(liveTitles), []);
assert.deepEqual(
  PW.newGamesFromTitles(["《測試遊戲 Test Game》開場", "《另一款遊戲 Other Game》也很新", "《測試遊戲 Test Game》再一集"].concat(liveTitles)),
  [{ label: "測試遊戲 Test Game", query: "Test Game" }, { label: "另一款遊戲 Other Game", query: "Other Game" }],
);
assert.deepEqual(PW.newGamesFromTitles(["《測試遊戲 Test Game》"], ["Test Game"]), [], "existing page keys are exact-matched");
assert.equal(PW.gameChipFromTitle("沒有括號的 Don't Starve Together 標題"), null, "no 《》 means no new chip");

// Every long-form title on the channel (Nov 2026 retitle) maps to a listed game, with its exact 《》 name
const fx = createRequire(import.meta.url)("./fixtures/long-titles-2026-11.json");
for (const v of fx) {
  const b = (v.title.match(/《([^》]+)》/) || [])[1];
  if (!b) continue;
  const g = PW.findGame(b);
  assert.ok(g, "games.js is missing: " + b);
  assert.ok(g.name === b.trim() || (g.aliases || []).includes(b.trim()), "exact name or listed old name: " + b);
  assert.equal(PW.gameFromTitle(v.title), g.name, "tag for " + v.id);
}
assert.deepEqual(PW.newGamesFromTitles(fx.map((v) => v.title)), [], "no surprise auto chips from the back catalogue");
const names = PW.GAMES.map((g) => g.name);
assert.equal(new Set(names).size, names.length, "no duplicate names in games.js");
assert.equal(PW.chipGames()[0].name, "殭屍毀滅工程 Project Zomboid");
assert.equal(PW.gameFromTitle("《Breaking Gates 破門而出》舊標題"), "破門 Breaking Gates", "old label still maps after the rename");
assert.equal(PW.gameFromTitle("《破門 Breaking Gates》新標題"), "破門 Breaking Gates");

const xssTitle = '《<script>alert(1)</script> Evil Game》危險標題';
assert.equal(PW.gameFromTitle(xssTitle), '<script>alert(1)</script> Evil Game');
assert.equal(PW.gameChipFromTitle(xssTitle).query, "Evil Game");
assert.equal(
  PW.esc(PW.gameFromTitle(xssTitle)),
  "&lt;script&gt;alert(1)&lt;/script&gt; Evil Game",
  "card tags escape raw 《》 text",
);

const html = PW.cardsHTML([{
  title: "《測試遊戲 Test Game》開場測試",
  url: "https://www.youtube.com/watch?v=AAAAAAAAAAA",
  published: "2026-11-16T10:00:00.000Z",
  thumbnail: "https://i.ytimg.com/vi/AAAAAAAAAAA/maxresdefault.jpg",
  thumbnailFallback: "https://i.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg",
}]);
assert.equal(html.includes('<span class="game" title="測試遊戲 Test Game">測試遊戲 Test Game</span>'), true, "card HTML uses the full 《》 label and a title for hover");
assert.equal(html.includes("<script>"), false);
assert.equal(html.includes('width="1280"'), true);
assert.equal(html.includes('height="720"'), true);
assert.equal(html.includes('decoding="async"'), true);
assert.equal(html.includes('loading="lazy"'), true);
assert.equal(html.includes("mqdefault.webp 320w"), true, "live cards use the 16:9 YouTube frame");
assert.equal(html.includes("maxresdefault.webp 1280w"), true);
const localCard = PW.cardsHTML([{
  title: "《測試遊戲 Test Game》開場測試",
  url: "https://www.youtube.com/watch?v=AAAAAAAAAAA",
  published: "2026-11-16T10:00:00.000Z",
  thumbnail: "https://i.ytimg.com/vi/AAAAAAAAAAA/maxresdefault.jpg",
  thumbnailFallback: "https://i.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg",
}], { local: true });
assert.equal(localCard.includes('type="image/avif"'), true);
assert.equal(localCard.includes("/assets/home/AAAAAAAAAAA-640.avif 640w"), true);
assert.equal(localCard.includes("/assets/home/AAAAAAAAAAA-768.webp 768w"), true);
assert.equal(localCard.includes("/assets/home/AAAAAAAAAAA-1024.webp 1024w"), true);
assert.equal(localCard.includes("/assets/home/AAAAAAAAAAA-1280.webp 1280w"), true);
assert.equal(localCard.includes('width="1280" height="720"'), true, "intrinsic ratio stays 16:9");
const slides = PW.slidesHTML([
  {
    title: "第一部",
    url: "https://www.youtube.com/watch?v=AAAAAAAAAAA",
    published: "2026-11-16T10:00:00.000Z",
    thumbnail: "https://i.ytimg.com/vi/AAAAAAAAAAA/maxresdefault.jpg",
  },
  {
    title: "第二部",
    url: "https://www.youtube.com/watch?v=BBBBBBBBBBB",
    published: "2026-11-01T10:00:00.000Z",
    thumbnail: "https://i.ytimg.com/vi/BBBBBBBBBBB/maxresdefault.jpg",
  },
]);
assert.equal(slides.includes('fetchpriority="high"'), true);
assert.equal((slides.match(/loading="lazy"/g) || []).length, 1, "only the hidden slide is lazy");
assert.equal(slides.includes("data-src="), true);
assert.equal(slides.includes('sizes="(min-width: 901px) 640px'), true);

console.log("all lib tests passed");

// Whisper Mountain Outbreak is listed (not auto-added); Bahamut colon form maps too
assert.equal(PW.gameFromTitle("把殭屍生存玩成搞笑片！損友尖叫聲比怪物還恐怖？《鬼山魔音擴散 Whisper Mountain Outbreak》"), "鬼山魔音：擴散 Whisper Mountain Outbreak", "old title maps to the Bahamut name");
assert.equal(PW.gameFromTitle("把殭屍生存玩成搞笑片！損友尖叫聲比怪物還恐怖？《鬼山魔音：擴散 Whisper Mountain Outbreak》"), "鬼山魔音：擴散 Whisper Mountain Outbreak");
assert.deepEqual(PW.newGamesFromTitles(["《鬼山魔音：擴散 Whisper Mountain Outbreak》"]), []);
assert.deepEqual(PW.newGamesFromTitles(["把殭屍生存玩成搞笑片！損友尖叫聲比怪物還恐怖？《鬼山魔音擴散 Whisper Mountain Outbreak》"]), []);
// old English-only labels still map to the Chinese-first names
for (const [oldT, want] of [["《SUNKENLAND 沉沒之地》", "沉沒之地 Sunkenland"], ["《Species: Unknown》", "物種：未知 Species: Unknown"], ["《The Walking Trade》", "喪屍交易所 The Walking Trade"], ["《Fargone》", "遙遠之地 Fargone"], ["《Dreadway》", "恐懼之路 Dreadway"], ["《沉沒之地 Sunkenland》", "沉沒之地 Sunkenland"]]) {
  assert.equal(PW.gameFromTitle(oldT + "測試"), want, oldT);
}
console.log("all lib tests passed (names)");

assert.equal(PW.formatEndsSGT("2026-11-26T16:00:00.000Z"), "11月27日（五）截止");
var left = PW.remainingFree("2026-11-26T16:00:00.000Z", "2026-11-22T01:25:00+08:00");
assert.equal(left.text, "剩 5 天");
assert.equal(left.until, "11月27日（五）截止");
assert.equal(PW.remainingFree("2026-11-22T10:00:00.000Z", "2026-11-22T01:00:00.000Z").text, "剩 9 小時");
assert.equal(PW.remainingFree("2026-11-21T00:00:00.000Z", "2026-11-22T00:00:00.000Z"), null);
console.log("all lib tests passed (free dates)");

assert.equal(PW.FREE_PAGE_SIZE, 3);
assert.equal(PW.needsFreePager(0), false);
assert.equal(PW.needsFreePager(3), false, "pager hidden at 3");
assert.equal(PW.needsFreePager(4), true, "pager shown at 4+");
assert.equal(PW.needsFreePager(8), true);

var eight = [];
for (var n = 1; n <= 8; n++) eight.push({ title: "Game " + n });
var p1 = PW.sliceFreeGames(eight, 1);
assert.equal(p1.showPager, true);
assert.equal(p1.pages, 3);
assert.equal(p1.page, 1);
assert.deepEqual(p1.items.map(function (g) { return g.title; }), ["Game 1", "Game 2", "Game 3"]);
var p2 = PW.sliceFreeGames(eight, 2);
assert.deepEqual(p2.items.map(function (g) { return g.title; }), ["Game 4", "Game 5", "Game 6"]);
var p3 = PW.sliceFreeGames(eight, 3);
assert.deepEqual(p3.items.map(function (g) { return g.title; }), ["Game 7", "Game 8"]);
assert.equal(PW.sliceFreeGames(eight, 0).page, 1, "page numbers clamp at the start");
assert.equal(PW.sliceFreeGames(eight, 99).page, 3, "page numbers clamp at the end");
assert.deepEqual(PW.sliceFreeGames(eight, 99).items.map(function (g) { return g.title; }), ["Game 7", "Game 8"]);

var three = PW.sliceFreeGames(eight.slice(0, 3), 1);
assert.equal(three.showPager, false, "pager hidden at 3");
assert.equal(three.pages, 1);
assert.equal(three.items.length, 3);

assert.deepEqual(PW.freePagerPages(1, 3), [1, 2, 3]);
assert.deepEqual(PW.freePagerPages(1, 10)[0], 1);
assert.equal(PW.freePagerPages(6, 10).includes("…"), true);
console.log("all lib tests passed (free pager)");

// sameLinks: keep baked HTML when the same videos are already on the page.
const fakeBox = (hrefs) => ({ querySelectorAll: () => hrefs.map((h) => ({ getAttribute: () => h })) });
assert.equal(PW.sameLinks(fakeBox(["a", "b"]), "a", [{ url: "a" }, { url: "b" }]), true);
assert.equal(PW.sameLinks(fakeBox(["a", "b"]), "a", [{ url: "b" }, { url: "a" }]), false);
assert.equal(PW.sameLinks(fakeBox(["a"]), "a", [{ url: "a" }, { url: "b" }]), false);
assert.equal(PW.sameLinks(null, "a", [{ url: "a" }]), false);
console.log("sameLinks tests passed");

// /free follow pills: real site.json gives 4 pills (a tidy 2x2 grid), including X.
{
  const { readFileSync } = await import("node:fs");
  const realSite = JSON.parse(readFileSync(new URL("../public/site.json", import.meta.url), "utf8"));
  const html = PW.followHTML(realSite);
  assert.equal((html.match(/class="follow-pill /g) || []).length, 4, "four follow pills");
  assert.match(html, /<a class="follow-pill follow-pill--x" href="https:\/\/x\.com\/playwhaly"/, "X pill links to the X profile");
  console.log("follow pill tests passed");
}
