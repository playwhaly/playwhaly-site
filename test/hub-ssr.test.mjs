// Pre-rendered hubs: the RAW HTML (no JavaScript) must carry the content and the /game links.
// Run: node test/hub-ssr.test.mjs   (set HUB_DUMP=/some/dir to also write each rendered page there)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { serveHub, renderTier, renderBacklog, renderFree, renderBlog, renderAmiao, renderSpin } from "../functions/lib/hub-ssr.js";
import { onRequest as gamePage } from "../functions/game/[slug].js";
import { onRequest as middleware, wwwRedirect } from "../functions/_middleware.js";
import { resetGameCache } from "../functions/lib/game-catalog.js";

const fx = new URL("./fixtures/game-pages/", import.meta.url);
const csv = {
  "/backlog.csv": readFileSync(new URL("backlog.csv", fx), "utf8"),
  "/tier.csv": readFileSync(new URL("tier.csv", fx), "utf8"),
  "/uploaded.csv": readFileSync(new URL("uploaded.csv", fx), "utf8"),
};
globalThis.fetch = async (url) => {
  const key = Object.keys(csv).find((k) => String(url).endsWith(k));
  return key
    ? { ok: true, status: 200, text: async () => csv[key], headers: { get: () => null } }
    : { ok: false, status: 404, text: async () => "", headers: { get: () => null } };
};
const env = {
  BACKLOG_CSV_URL: "http://127.0.0.1:8791/backlog.csv",
  TIER_CSV_URL: "http://127.0.0.1:8791/tier.csv",
  UPLOADED_CSV_URL: "http://127.0.0.1:8791/uploaded.csv",
};
const page = (name) => readFileSync(new URL("../public/" + name + ".html", import.meta.url), "utf8");
const dump = (name, html) => {
  if (!process.env.HUB_DUMP) return;
  mkdirSync(process.env.HUB_DUMP, { recursive: true });
  writeFileSync(process.env.HUB_DUMP + "/" + name + ".html", html);
};
async function serve(name, path) {
  resetGameCache();
  const html = page(name);
  const res = await serveHub({
    request: new Request("https://playwhaly.com" + path),
    env,
    next: async () => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }),
  }, name);
  assert.equal(res.status, 200);
  return res.text();
}
const links = (html) => [...html.matchAll(/<a [^>]*href="(\/game\/[^"]+)"/g)].map((m) => m[1]);

// /backlog: every public game links to its page; hidden rows never appear.
const backlog = await serve("backlog", "/backlog");
dump("backlog", backlog);
for (const slug of ["stardew-valley", "the-forest"]) assert.ok(links(backlog).includes("/game/" + slug), "backlog links /game/" + slug);
assert.equal(backlog.includes("Secret Game"), false, "hidden game must not be pre-rendered");
assert.equal(backlog.includes("正在載入遊戲清單"), false, "loading placeholder replaced");
assert.match(backlog, /id="stat-total">\d/);
assert.match(backlog, /<link rel="canonical" href="https:\/\/playwhaly.com\/backlog">/);

// /tier: default year, ?year= variant, and canonical stays /tier for every variant.
const tier = await serve("tier", "/tier");
dump("tier", tier);
assert.match(tier, /class="tier-card/);
assert.ok(links(tier).length >= 1, "tier links to /game pages");
assert.equal(tier.includes("正在載入分級清單"), false);
assert.equal(tier.includes("不該出現的短評"), false, "hidden game's note must not leak");
assert.match(tier, /data-year="2025"|data-year="2024"/);
const tier2023 = await serve("tier", "/tier?year=2023");
dump("tier-2023", tier2023);
assert.match(tier2023, /種田種到忘了時間/);
assert.match(tier2023, /<link rel="canonical" href="https:\/\/playwhaly.com\/tier">/, "?year= variants canonicalise to /tier");
assert.match(tier2023, /<button type="button" class="pill year-pill is-on" data-year="2023"/);

// /spin: real pool count in the raw HTML.
const spin = await serve("spin", "/spin");
dump("spin", spin);
assert.match(spin, /id="pool-count">未玩 [1-9]\d* 款</);

// /free, /blog, /amiao: render from the same payload shapes the APIs return.
const free = renderFree(page("free"), {
  games: [{ title_zh: "測試遊戲", title_en: "Test Game", store: "epic", storeLabel: "Epic", claimUrl: "https://store.epicgames.com/x", endsAt: "2026-12-20T15:00:00Z", cover: "https://example.com/c.jpg" }],
  upcoming: [{ title: "下一款", store: "steam", startsAt: "2026-12-25T00:00:00Z" }],
  loot: [{ title: "道具", kind: "dlc", store: "steam", claimUrl: "https://store.steampowered.com/y", endsAt: "2026-12-21T00:00:00Z" }],
  ended: [{ title: "舊的", store: "gog", endsAt: "2026-12-01T00:00:00Z" }],
});
dump("free", free);
assert.match(free, /id="free-now"><article class="free-card free-offer free-card-lg"/);
assert.match(free, /測試遊戲/);
assert.match(free, /data-free-section="upcoming">/, "upcoming section shown when it has items");
assert.match(free, /id="free-loot-group">/, "loot group shown when it has items");
assert.match(free, /data-free-section="ended" aria-labelledby/, "ended block shown when it has items");
assert.equal(renderFree(page("free"), { games: [], upcoming: [], loot: [], ended: [] }), page("free"), "empty payload leaves the static page alone");

const blog = renderBlog(page("blog"), { posts: [JSON.parse(readFileSync(new URL("./fixtures/blog-article-recap-2026-12-06.json", import.meta.url), "utf8"))] });
dump("blog", blog);
assert.match(blog, /<a class="blog-card" href="\/blog\/recap-2026-12-06">/);
assert.match(blog, /id="blog-list">/);
assert.match(blog, /id="blog-empty" hidden>/);
assert.equal(renderBlog(page("blog"), { posts: [] }), page("blog"), "no posts keeps the empty-state copy");

const amiao = renderAmiao(page("amiao"), JSON.parse(readFileSync(new URL("../public/data/amiao-versions.json", import.meta.url), "utf8")));
dump("amiao", amiao);
assert.match(amiao, /<ol class="amiao-timeline" id="amiao-timeline"><li class="amiao-ver/);
assert.equal(amiao.includes("讀取中"), false);

// A loader failure serves the untouched static page.
assert.equal(renderTier(page("tier"), { ok: false, reason: "unreachable" }, ""), page("tier"));
assert.equal(renderTier(page("tier"), null, ""), page("tier"));
assert.equal(renderBacklog(page("backlog"), { ok: false }), page("backlog"));
assert.equal(renderSpin(page("spin"), null), page("spin"));

// 301s: www -> apex, and /game/<slug>/ -> /game/<slug>.
assert.equal(wwwRedirect(new URL("https://www.playwhaly.com/tier?year=2024")), "https://playwhaly.com/tier?year=2024");
assert.equal(wwwRedirect(new URL("http://www.playwhaly.com/game/a/")), "https://playwhaly.com/game/a/");
assert.equal(wwwRedirect(new URL("https://playwhaly.com/")), null);
const wres = await middleware({ request: new Request("https://www.playwhaly.com/blog"), next: async () => new Response("no") });
assert.equal(wres.status, 301);
assert.equal(wres.headers.get("location"), "https://playwhaly.com/blog");
const apex = await middleware({ request: new Request("https://playwhaly.com/blog"), next: async () => new Response("ok") });
assert.equal(await apex.text(), "ok");
const slash = await gamePage({ request: new Request("https://playwhaly.com/game/stardew-valley/?x=1"), env: {}, params: { slug: "stardew-valley" } });
assert.equal(slash.status, 301);
assert.equal(slash.headers.get("location"), "/game/stardew-valley?x=1");

console.log("hub-ssr ok");
