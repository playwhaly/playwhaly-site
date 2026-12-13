import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { onRequest as amiaoApi } from "../functions/api/amiao.js";
import {
  collectVideos,
  videoMetaLabel,
  videosBlock,
  renderEntry,
} from "../public/amiao-history.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const doc = JSON.parse(
  await readFile(join(root, "public/data/amiao-versions.json"), "utf8"),
);

const versions = doc.versions.map((v) => v.version);
assert.deepEqual(versions, ["下一步", "0.2.3", "0.2.2", "0.2.1", "0.1", "起點"]);
for (const entry of doc.versions) {
  assert.equal(entry.youtube_url, undefined);
  assert.equal(entry.videos, undefined);
  const blob = JSON.stringify(entry);
  assert.equal(/主人|synthetic-brand-x|synthetic-host-y/i.test(blob), false, entry.version);
}

assert.deepEqual(collectVideos({}), []);
assert.deepEqual(collectVideos({ youtube_url: "not-a-url" }), []);
assert.deepEqual(
  collectVideos({ youtube_url: "https://www.youtube.com/watch?v=abcdefghijk" }),
  [{ url: "https://www.youtube.com/watch?v=abcdefghijk", title: "", published: "" }],
);
assert.equal(
  collectVideos({
    videos: [{ url: "https://www.youtube.com/watch?v=AAAAAAAAAAA", title: "新的", published: "2026-11-28" }],
    youtube_url: "https://www.youtube.com/watch?v=BBBBBBBBBBB",
  }).length,
  1,
  "youtube_url is only a fallback when videos is empty",
);
assert.deepEqual(
  collectVideos({
    videos: [
      { url: "ftp://example.com/a", title: "no" },
      { url: "https://www.youtube.com/watch?v=CCCCCCC1111", title: "較早", published: "2026-11-01" },
      { url: "http://example.com/older", title: "http 也可", published: "2026-10-01" },
      { url: "https://www.youtube.com/watch?v=DDDDDDD2222", title: "最新", published: "2026-11-20" },
    ],
  }).map((v) => v.title),
  ["最新", "較早", "http 也可"],
);

assert.equal(videoMetaLabel(0), "");
assert.equal(videoMetaLabel(1), "阿喵登場影片");
assert.equal(videoMetaLabel(4), "阿喵登場影片（4）");

const one = videosBlock({
  youtube_url: "https://www.youtube.com/watch?v=abcdefghijk",
});
assert.match(one.meta, /阿喵登場影片/);
assert.doesNotMatch(one.meta, /（/);
assert.match(one.list, /阿喵登場影片/);
assert.doesNotMatch(one.list, /更多影片/);
assert.match(one.list, /target="_blank"/);

const many = videosBlock({
  videos: [1, 2, 3, 4].map((n) => ({
    url: "https://www.youtube.com/watch?v=XXXXXXX000" + n,
    title: "影片 " + n,
    published: "2026-11-0" + n,
  })),
});
assert.match(many.meta, /阿喵登場影片（4）/);
assert.match(many.list, /影片 4/);
assert.match(many.list, /影片 2/);
assert.doesNotMatch(many.list.split("更多影片")[0], /影片 1/);
assert.match(many.list, /更多影片/);
assert.match(many.list.split("更多影片")[1], /影片 1/);

const none = videosBlock({ version: "0.1" });
assert.equal(none.meta, "");
assert.equal(none.list, "");

const html = renderEntry({
  version: "0.2.3",
  status: "released",
  date: "2026-11-29",
  title_zh: "測試卡",
  changes_zh: ["只是測試"],
  videos: [
    { url: "https://www.youtube.com/watch?v=EEEEEEE3333", title: "第一支", published: "2026-11-29" },
  ],
});
assert.match(html, /阿喵登場影片/);
assert.match(html, /第一支/);
assert.doesNotMatch(html, /主人/);

function mockFetch(url) {
  const href = typeof url === "string" ? url : url.url || String(url);
  if (href.endsWith("/data/amiao-versions.json")) {
    return Promise.resolve(new Response(JSON.stringify(doc), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
  }
  return Promise.resolve(new Response("no", { status: 404 }));
}

const res = await amiaoApi({
  request: new Request("https://playwhaly.com/api/amiao"),
  env: {},
  fetch: mockFetch,
});
assert.equal(res.status, 200);
const payload = await res.json();
assert.equal(payload.versions.length, 6);

const kv = {
  async get(key, opts) {
    assert.equal(key, "versions");
    return { versions: [{ version: "0.9", status: "planned", title_zh: "KV 測試", changes_zh: ["從 KV 來"] }] };
  },
};
const kvRes = await amiaoApi({
  request: new Request("https://playwhaly.com/api/amiao"),
  env: { AMIAO_HISTORY: kv },
  fetch: mockFetch,
});
assert.equal(kvRes.status, 200);
assert.equal((await kvRes.json()).versions[0].version, "0.9");

const broken = {
  async get() { throw new Error("missing"); },
};
const fb = await amiaoApi({
  request: new Request("https://playwhaly.com/api/amiao"),
  env: { AMIAO_HISTORY: broken },
  fetch: mockFetch,
});
assert.equal(fb.status, 200);
assert.equal((await fb.json()).versions.length, 6);

console.log("amiao-history.test.mjs ok");
