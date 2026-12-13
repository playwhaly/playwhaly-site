import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { isAllowedCsvUrl } from "../functions/api/backlog.js";
import {
  baseSlug,
  buildGamePages,
  loadGamePages,
  isThinGamePage,
  overlapsHidden,
  renderSitemap,
  resetGameCache,
  statusZh,
} from "../functions/lib/game-catalog.js";
import { onRequest as gamePage } from "../functions/game/[slug].js";
import { onRequest as sitemap } from "../functions/sitemap.xml.js";

const root = new URL("./fixtures/game-pages/", import.meta.url);
const backlogCsv = readFileSync(new URL("backlog.csv", root), "utf8");
const tierCsv = readFileSync(new URL("tier.csv", root), "utf8");
const uploadedCsv = readFileSync(new URL("uploaded.csv", root), "utf8");

const BACKLOG_URL = "http://127.0.0.1:8791/backlog.csv";
const TIER_URL = "http://127.0.0.1:8791/tier.csv";
const UPLOADED_URL = "http://127.0.0.1:8791/uploaded.csv";

function fixtureFetch() {
  return async (url) => {
    const u = String(url);
    const text = u.endsWith("/backlog.csv") ? backlogCsv
      : u.endsWith("/tier.csv") ? tierCsv
      : u.endsWith("/uploaded.csv") ? uploadedCsv
      : "";
    if (!text) {
      return { ok: false, status: 404, text: async () => "", headers: { get: () => null } };
    }
    return { ok: true, status: 200, text: async () => text, headers: { get: () => null } };
  };
}

function env(extra) {
  return {
    BACKLOG_CSV_URL: BACKLOG_URL,
    TIER_CSV_URL: TIER_URL,
    UPLOADED_CSV_URL: UPLOADED_URL,
    PREMIERE: {
      async get(key) {
        assert.equal(key, "premiere");
        return { videoId: "bbbbbbbbbbb", title: "還沒公開的首播", startTime: "2099-01-01T00:00:00.000Z" };
      },
    },
    ...extra,
  };
}

function request(path, method) {
  return new Request("http://127.0.0.1:8788" + path, { method: method || "GET" });
}

assert.equal(isAllowedCsvUrl(BACKLOG_URL), true);
assert.equal(isAllowedCsvUrl("http://localhost:8791/tier.csv"), true);
assert.equal(isAllowedCsvUrl("http://docs.google.com/spreadsheets/d/abc/pub?output=csv"), false);
assert.equal(isAllowedCsvUrl("https://evil.example/backlog.csv"), false);
assert.equal(isAllowedCsvUrl("http://127.0.0.1:8791/backlog.csv"), true);
assert.equal(statusZh(""), "未玩");
assert.equal(statusZh("playing"), "遊玩中");
assert.equal(statusZh("dropped"), "放棄");

resetGameCache();
const catalog = await loadGamePages(fixtureFetch(), {
  backlogUrl: BACKLOG_URL,
  tierUrl: TIER_URL,
  uploadedUrl: UPLOADED_URL,
  env: env(),
  nowMs: Date.parse("2026-12-02T00:00:00.000Z"),
  fresh: true,
});
assert.equal(catalog.ok, true);
const bySlug = Object.fromEntries(catalog.pages.map((page) => [page.slug, page]));
assert.ok(bySlug["stardew-valley"], "english name becomes the slug");
assert.ok(bySlug["the-forest"]);
assert.ok(bySlug["outer-wilds"], "a tier-only public game still has a page");
assert.ok(bySlug["blank-status"], "a blank 公開 cell stays public, blank status is 未玩");
assert.equal(bySlug["blank-status"].status, "未玩");
assert.equal(bySlug["secret-game"], undefined, "公開 0 is not a page");
assert.equal(overlapsHidden({ name_en: "Secret Game", name_zh: "隱藏" }, catalog.hiddenGames), true);
const hades = catalog.pages.find((page) => page.name_zh === "黑帝斯");
assert.ok(hades, "a Chinese-only name still has a page");
assert.equal(hades.slug, baseSlug(hades));
assert.match(hades.slug, /^u-[0-9a-f]+$/);
assert.equal(bySlug["stardew-valley"].tier, "S");
assert.equal(bySlug["stardew-valley"].status, "未玩");
assert.equal(bySlug["stardew-valley"].notes_zh, "種田種到忘了時間");
assert.equal(bySlug["stardew-valley"].notes_en, undefined);
assert.deepEqual(bySlug["stardew-valley"].videos.map((video) => video.id), ["gkBtjBj17FM"]);
assert.equal(bySlug["the-forest"].videos.some((video) => video.id === "bbbbbbbbbbb"), false);
assert.deepEqual(bySlug["the-forest"].videos.map((video) => video.id), [
  "5vFKlq5HtZI",
  "1w_mu_K2VmA",
  "o8PfE9eV5Qg",
]);
assert.equal(bySlug["the-forest"].videos[0].date, "2024-11-20");
assert.equal(bySlug["the-forest"].videos[0].url, "https://www.youtube.com/watch?v=5vFKlq5HtZI");
assert.equal(bySlug["the-forest"].videos[2].url, "https://www.youtube.com/shorts/o8PfE9eV5Qg");

const leaked = JSON.stringify(catalog.pages);
for (const secret of ["Z7w2Vw14nc8", "aaaaaaaaaaa", "ccccccccccc", "ddddddddddd", "eeeeeeeeeee", "bbbbbbbbbbb", "10:45:05", "13:17:53", "9:87:65", "secret english note", "不該出現的短評", "synthetic-brand-x"]) {
  assert.equal(leaked.includes(secret), false, "catalog leaked " + secret);
}

const forestRes = await gamePage({
  request: request("/game/the-forest"),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(forestRes.status, 200);
const html = await forestRes.text();
assert.match(html, /<title>陰森 The Forest｜威利 Whaly<\/title>/);
assert.match(html, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:8788\/game\/the-forest">/);
assert.match(html, /property="og:title"/);
assert.match(html, /property="og:image" content="https:\/\/i\.ytimg\.com\/vi\/5vFKlq5HtZI\/maxresdefault\.jpg"/);
assert.match(html, /name="twitter:card" content="summary_large_image"/);
assert.match(html, /name="description" content="[^"]*已完成[^"]*A 級[^"]*3 部公開影片/);
assert.match(html, /class="status-chip status-done">已完成</);
assert.match(html, /class="game-tier t-a" href="\/tier\?year=2024">A 級</);
assert.match(html, /洞裡真的很黑/);
assert.match(html, /公開於 2024年11月20日/);
assert.match(html, /href="\/backlog"/);
assert.match(html, /application\/ld\+json/);
assert.equal(html.includes("too dark to quote"), false);
assert.equal(html.includes("secret english note"), false);
assert.equal(html.includes("10:45:05"), false);
assert.equal(html.includes("13:17:53"), false);
assert.equal(html.includes("9:87:65"), false);
assert.equal(html.includes("synthetic-brand-x"), false);
assert.equal(html.includes("uploadDate"), false, "rendered game page contained uploadDate");
for (const id of ["Z7w2Vw14nc8", "aaaaaaaaaaa", "ccccccccccc", "ddddddddddd", "eeeeeeeeeee", "bbbbbbbbbbb"]) {
  assert.equal(html.includes(id), false, "page showed " + id);
}
const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
const types = ld["@graph"].map((node) => node["@type"]);
assert.equal(types[0], "VideoGame");
assert.deepEqual(types.slice(1), ["VideoObject", "VideoObject", "VideoObject"]);
assert.equal(ld["@graph"][0].name, "陰森");
assert.equal(ld["@graph"][0].alternateName, "The Forest");
assert.equal(ld["@graph"][1].datePublished, "2024-11-20");
assert.equal(ld["@graph"][1].uploadDate, undefined);
assert.equal(JSON.stringify(ld).includes("uploadDate"), false);
assert.equal(JSON.stringify(ld).includes("10:45:05"), false);

const hadesRes = await gamePage({
  request: request("/game/" + hades.slug),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(hadesRes.status, 200);
const hadesHtml = await hadesRes.text();
assert.match(hadesHtml, /遊玩中/);
assert.match(hadesHtml, /property="og:image" content="http:\/\/127\.0\.0\.1:8788\/og-image-1200x630\.png"/);
assert.equal(hadesHtml.includes("VideoObject"), false, "no video object without a published video");
assert.match(hadesHtml, /<meta name="robots" content="noindex,follow">/, "thin page must be noindex,follow");
// Pages with a video, tier or note stay indexable.
assert.equal(html.includes('name="robots"'), false, "page with videos must stay indexable");
assert.equal(hadesHtml.includes("uploadDate"), false, "rendered game page contained uploadDate");

// Thin rule: noindex only with no video, tier, note, review text or article.
assert.equal(isThinGamePage({ videos: [], tier: "", notes_zh: "", review: "" }, false), true);
assert.equal(isThinGamePage({ videos: [{ id: "x" }] }, false), false);
assert.equal(isThinGamePage({ videos: [], tier: "S" }, false), false);
assert.equal(isThinGamePage({ videos: [], notes_zh: "短評" }, false), false);
assert.equal(isThinGamePage({ videos: [], review: "評測" }, false), false);
assert.equal(isThinGamePage({ videos: [] }, true), false);
{
  const thinMap = renderSitemap([
    { slug: "thin", videos: [] },
    { slug: "has-video", videos: [{ id: "a", date: "2024-01-01" }] },
    { slug: "has-article", videos: [] },
  ], ["has-article"]);
  assert.equal(thinMap.includes("/game/thin<"), false);
  assert.match(thinMap, /\/game\/has-video</);
  assert.match(thinMap, /\/game\/has-article</);
}
// Pages that gain a video, tier or article drop the robots tag on the next render.
{
  const outer = await gamePage({ request: request("/game/outer-wilds"), env: env(), fetch: fixtureFetch() });
  assert.equal((await outer.text()).includes('name="robots"'), false);
  const stardew = await gamePage({ request: request("/game/stardew-valley"), env: env(), fetch: fixtureFetch() });
  assert.equal((await stardew.text()).includes('name="robots"'), false);
}

const hidden = await gamePage({
  request: request("/game/secret-game"),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(hidden.status, 404);
const hiddenBody = await hidden.text();
assert.equal(hiddenBody.includes("不該出現"), false);
assert.equal(hiddenBody.includes("Secret Game"), false);

const missing = await gamePage({
  request: request("/game/not-a-game"),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(missing.status, 404);

const upper = await gamePage({
  request: request("/game/The-Forest"),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(upper.status, 200);
assert.equal((await upper.text()).includes("uploadDate"), false, "rendered game page contained uploadDate");

const denied = await gamePage({
  request: request("/game/the-forest", "POST"),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(denied.status, 405);

const down = await gamePage({
  request: request("/game/the-forest"),
  env: env(),
  fetch: async () => { throw new Error("down"); },
});
assert.equal(down.status, 503);
assert.equal((await down.text()).includes("uploadDate"), false, "rendered game page contained uploadDate");

const mapRes = await sitemap({
  request: request("/sitemap.xml"),
  env: env(),
  fetch: fixtureFetch(),
});
assert.equal(mapRes.status, 200);
assert.match(mapRes.headers.get("content-type"), /application\/xml/);
const xml = await mapRes.text();
assert.match(xml, /<loc>https:\/\/playwhaly\.com\/tier<\/loc>/);
assert.match(xml, /<loc>https:\/\/playwhaly\.com\/game\/the-forest<\/loc>/);
assert.match(xml, /<loc>https:\/\/playwhaly\.com\/game\/stardew-valley<\/loc>/);
assert.match(xml, /<loc>https:\/\/playwhaly\.com\/game\/outer-wilds<\/loc>/);
// Hades has no public video, tier, note or review: thin, so it is not in the sitemap.
assert.equal(xml.includes("/game/" + hades.slug), false, "thin page listed in sitemap");
assert.match(xml, /<lastmod>2024-11-20<\/lastmod>/);
assert.equal(xml.includes("secret-game"), false);
assert.equal(xml.includes("bbbbbbbbbbb"), false);
assert.equal(xml.includes("10:45:05"), false);

const mapDown = await sitemap({
  request: request("/sitemap.xml"),
  env: env(),
  fetch: async () => { throw new Error("down"); },
});
const xmlDown = await mapDown.text();
assert.equal(mapDown.status, 200);
assert.match(xmlDown, /<loc>https:\/\/playwhaly\.com\/backlog<\/loc>/);
assert.equal(xmlDown.includes("/game/"), false);

// Two games can share an English name when the Chinese names differ.
{
  const pages = buildGamePages({
    backlogGames: [
      { name_en: "Control", name_zh: "控制", display_name: "控制", platform: "Steam", status: "已完成" },
      { name_en: "Control", name_zh: "控制二", display_name: "控制二", platform: "PS5", status: "未玩" },
    ],
    hiddenGames: [],
    tierGames: [
      { year: 2019, name_zh: "控制", name_en: "Control", tier: "A", notes_zh: "舊", notes_en: "old english" },
      { year: 2024, name_zh: "控制二", name_en: "Control", tier: "B", notes_zh: "新", notes_en: "newer english" },
    ],
    videos: [],
  });
  assert.equal(pages.length, 2);
  const bare = pages.find((page) => page.slug === "control");
  const other = pages.find((page) => page.slug !== "control");
  assert.equal(bare.name_zh, "控制");
  assert.equal(bare.tier, "A");
  assert.match(other.slug, /^control-[0-9a-f]{6}$/);
  assert.equal(other.name_zh, "控制二");
  assert.equal(JSON.stringify(pages).includes("old english"), false);
  const again = buildGamePages({
    backlogGames: [
      { name_en: "Control", name_zh: "控制", display_name: "控制", platform: "Steam", status: "已完成" },
      { name_en: "Control", name_zh: "控制二", display_name: "控制二", platform: "PS5", status: "未玩" },
    ],
    hiddenGames: [],
    tierGames: [
      { year: 2019, name_zh: "控制", name_en: "Control", tier: "A", notes_zh: "舊", notes_en: "old english" },
      { year: 2024, name_zh: "控制二", name_en: "Control", tier: "B", notes_zh: "新", notes_en: "newer english" },
    ],
    videos: [],
  });
  assert.deepEqual(again.map((page) => page.slug).sort(), pages.map((page) => page.slug).sort());
}

// Names are escaped. A private row with the same English name still 404s the tier entry.
{
  const pages = buildGamePages({
    backlogGames: [
      { name_en: "Safe", name_zh: "<script>", display_name: "<script>", platform: "Steam", status: "未玩" },
    ],
    hiddenGames: [{ name_en: "Hidden Tale", name_zh: "隱藏物語", display_name: "隱藏物語" }],
    tierGames: [
      { year: 2020, name_en: "Hidden Tale", name_zh: "隱藏物語", tier: "S", notes_zh: "不行", notes_en: "nope" },
    ],
    videos: [],
  });
  assert.equal(pages.length, 1);
  assert.equal(pages[0].slug, "safe");
  const { renderGamePage } = await import("../functions/lib/game-html.js");
  const body = renderGamePage(pages[0], "https://playwhaly.com");
  assert.match(body, /<h1><span class="gz">&lt;script&gt;<\/span>/);
  assert.equal((body.match(/<script/g) || []).length, 4);
  assert.match(body, /<link rel="canonical" href="https:\/\/playwhaly\.com\/game\/safe">/);
  assert.equal(body.includes("uploadDate"), false, "rendered game page contained uploadDate");
}

const routes = JSON.parse(readFileSync(new URL("../public/_routes.json", import.meta.url), "utf8"));
assert.ok(routes.include.includes("/game/*"));
assert.ok(routes.include.includes("/sitemap.xml"));
assert.equal(routes.exclude.includes("/sitemap.xml"), false);

const ctx = { window: {} };
ctx.window = ctx;
vm.runInNewContext(readFileSync(new URL("../public/games-util.js", import.meta.url), "utf8"), ctx);
assert.equal(ctx.PWGames.gameHref({ slug: "the-forest" }), "/game/the-forest");
assert.equal(ctx.PWGames.gameHref({ slug: hades.slug }), "/game/" + hades.slug);
assert.equal(ctx.PWGames.gameHref({ slug: "../secret" }), "");
assert.equal(ctx.PWGames.gameHref({ slug: "Secret Game" }), "");
assert.match(ctx.PWGames.linkedName({ name_zh: "陰森", name_en: "The Forest", slug: "the-forest" }), /href="\/game\/the-forest"/);
assert.match(readFileSync(new URL("../public/backlog.js", import.meta.url), "utf8"), /linkedName/);
assert.match(readFileSync(new URL("../public/tier.js", import.meta.url), "utf8"), /gameHref/);

const blob = [
  "functions/lib/game-catalog.js",
  "functions/lib/game-html.js",
  "functions/game/[slug].js",
  "functions/sitemap.xml.js",
  "public/backlog.js",
  "public/tier.js",
].map((file) => readFileSync(new URL("../" + file, import.meta.url), "utf8")).join("\n");
assert.equal(/synthetic-brand-x|synthetic-host-y/i.test(blob), false);

// A few thousand names must stay a single pass over maps. The old pages.find(sameGame)
// walk was quadratic and blew the Worker CPU/memory limit (error 1102).
{
  const n = 1000;
  const backlogGames = [];
  for (let i = 0; i < n; i++) {
    backlogGames.push({
      name_en: "Game " + i,
      name_zh: "遊戲" + i,
      display_name: "遊戲" + i,
      platform: "Steam",
      status: "已完成",
    });
  }
  backlogGames.push(
    { name_en: "Control", name_zh: "控制", display_name: "控制", platform: "Steam", status: "已完成" },
    { name_en: "Control", name_zh: "控制二", display_name: "控制二", platform: "PS5", status: "未玩" },
    { name_en: "R.E.P.O.", name_zh: "", display_name: "R.E.P.O.", platform: "Steam", status: "未玩" },
  );
  const hiddenGames = [{ name_en: "Game 3", name_zh: "遊戲3", display_name: "遊戲3" }];
  const tierGames = [
    { year: 2019, name_en: "Game 1", name_zh: "遊戲1", tier: "S", notes_zh: "好", notes_en: "secret note" },
    { year: 2024, name_en: "REPO", name_zh: "", tier: "A", notes_zh: "好笑", notes_en: "english only" },
  ];
  const started = Date.now();
  const built = buildGamePages({ backlogGames, hiddenGames, tierGames, videos: [] });
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 3000, "catalog build took " + elapsed + "ms");
  assert.equal(built.some((page) => page.name_en === "Game 3"), false);
  assert.equal(built.find((page) => page.name_en === "Game 1").tier, "S");
  assert.equal(built.find((page) => page.name_en === "Game 1").notes_en, undefined);
  const controls = built.filter((page) => page.name_en === "Control");
  assert.equal(controls.length, 2);
  assert.equal(controls.filter((page) => page.slug === "control").length, 1);
  assert.equal(built.filter((page) => page.slug === "repo" || page.slug === "r-e-p-o").length, 1, "R.E.P.O. and REPO are one page");
}

// A warm catalog cache answers without fetching the sheets again.
{
  resetGameCache();
  let fetches = 0;
  const countingFetch = async (url) => {
    fetches += 1;
    return fixtureFetch()(url);
  };
  const store = new Map();
  const catalogCache = {
    async get(key) { return store.has(key) ? store.get(key) : null; },
    async set(key, value) { store.set(key, value); },
  };
  const opts = {
    backlogUrl: BACKLOG_URL,
    tierUrl: TIER_URL,
    uploadedUrl: UPLOADED_URL,
    env: env(),
    nowMs: Date.parse("2026-12-02T00:00:00.000Z"),
    fresh: false,
    catalogCache,
  };
  const first = await loadGamePages(countingFetch, opts);
  assert.equal(first.ok, true);
  assert.ok(fetches > 0);
  const after = fetches;
  resetGameCache();
  const second = await loadGamePages(async () => { throw new Error("cache miss"); }, opts);
  assert.equal(second.ok, true);
  assert.equal(fetches, after, "warm catalog cache must not refetch");
  assert.equal(second.pages.length, first.pages.length);
  const warmMap = await sitemap({
    request: request("/sitemap.xml"),
    env: env(),
    fetch: async () => { throw new Error("cache miss"); },
    catalogCache,
  });
  assert.equal(warmMap.status, 200);
  assert.match(await warmMap.text(), /<loc>https:\/\/playwhaly\.com\/game\/the-forest<\/loc>/);
}

{
  resetGameCache();
  const broken = await sitemap({
    request: request("/sitemap.xml"),
    env: env(),
    fetch: async () => { throw new Error("down"); },
    catalogCache: {
      async get() { throw new Error("cache down"); },
      async set() { throw new Error("cache down"); },
    },
  });
  assert.equal(broken.status, 200);
  const brokenXml = await broken.text();
  assert.match(brokenXml, /<loc>https:\/\/playwhaly\.com\/backlog<\/loc>/);
  assert.equal(brokenXml.includes("/game/"), false);
}

console.log("all game page tests passed");
console.log("fixture urls:");
for (const page of catalog.pages) console.log("  /game/" + page.slug + "  " + (page.name_zh || page.name_en));
