import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { resolveLatest } from "../functions/api/latest.js";
import { onRequest, resolvePremiere } from "../functions/api/premiere.js";
import { factsFromWatch, premiereFromKv } from "../functions/lib/release.js";

const PW = createRequire(import.meta.url)("../public/lib.js");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const SECRET_ID = "Z7w2Vw14nc8";
const PUBLIC_ID = "RLLBnHS3gZo";
const TITLE = "當個李小龍打殭屍，結果我的貓比殭屍還危險｜《殭屍毀滅工程 Project Zomboid》";
const UPLOAD = "2026-11-25T13:17:53.000Z";
const UPLOAD_OFFSET = "2026-11-25T05:17:53-08:00";
const START = "2026-12-04T10:45:00.000Z";
const NOW = Date.parse("2026-12-02T08:00:00.000Z");
const LIVE_NOW = Date.parse("2026-12-04T11:30:00.000Z");
const AFTER = Date.parse("2026-12-04T16:00:00.000Z");

function atom(entry) {
  return `<entry><yt:videoId>${entry.id}</yt:videoId><title>${entry.title}</title><published>${entry.published}</published><link rel="alternate" href="${entry.href}"/></entry>`;
}

const feedXml = `<?xml version="1.0"?><feed>${[
  atom({ id: SECRET_ID, title: TITLE, published: UPLOAD_OFFSET, href: "https://www.youtube.com/watch?v=" + SECRET_ID }),
  atom({
    id: PUBLIC_ID,
    title: "把殭屍生存玩成搞笑片！《鬼山魔音：擴散 Whisper Mountain Outbreak》",
    published: "2026-11-20T10:45:05+00:00",
    href: "https://www.youtube.com/watch?v=" + PUBLIC_ID,
  }),
  atom({
    id: "gkBtjBj17FM",
    title: "《島嶼生存者 The Survivalists》",
    published: "2026-11-06T10:45:37+00:00",
    href: "https://www.youtube.com/watch?v=gkBtjBj17FM",
  }),
].join("")}</feed>`;

function premiereWatch() {
  return {
    playabilityStatus: { status: "LIVE_STREAM_OFFLINE", reason: "將在 2 天後上映" },
    videoDetails: { videoId: SECRET_ID, title: TITLE, isUpcoming: true, isPrivate: false },
    microformat: {
      playerMicroformatRenderer: {
        isUnlisted: false,
        publishDate: UPLOAD_OFFSET,
        uploadDate: UPLOAD_OFFSET,
        liveBroadcastDetails: { isLiveNow: false, startTimestamp: START },
      },
    },
    response: {
      contents: {
        dateText: { simpleText: "2026年11月25日" },
        scheduledStartTime: "1796381100",
      },
    },
  };
}

function publicWatch(id) {
  return {
    playabilityStatus: { status: "OK" },
    videoDetails: { videoId: id, title: "public " + id, isUpcoming: false, isPrivate: false },
    microformat: { playerMicroformatRenderer: { isUnlisted: false } },
    response: { contents: { videoPrimaryInfoRenderer: { dateText: { simpleText: "2026年11月20日" } } } },
  };
}

function releasedPremiereWatch() {
  return {
    playabilityStatus: { status: "OK" },
    videoDetails: { videoId: SECRET_ID, title: TITLE, isUpcoming: false, isPrivate: false },
    microformat: {
      playerMicroformatRenderer: {
        isUnlisted: false,
        publishDate: UPLOAD_OFFSET,
        uploadDate: UPLOAD_OFFSET,
        liveBroadcastDetails: { isLiveNow: false, startTimestamp: START },
      },
    },
  };
}

function mockFetch(extra) {
  return async (url) => {
    const href = typeof url === "string" ? url : String(url);
    if (extra) {
      const hit = extra(href);
      if (hit) return hit;
    }
    if (href.includes("playlist_id=UULF") || href.includes("channel_id=")) {
      return new Response(feedXml, { status: 200, headers: { "content-type": "application/atom+xml" } });
    }
    if (href.includes("pbj=1")) {
      const id = new URL(href).searchParams.get("v");
      const body = id === SECRET_ID ? premiereWatch() : publicWatch(id);
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (href.includes("/data/latest.json")) {
      return new Response("missing", { status: 404 });
    }
    return new Response("not found", { status: 404 });
  };
}

function assertNoUpload(text, label) {
  assert.equal(text.includes(UPLOAD), false, label + " upload iso");
  assert.equal(text.includes(UPLOAD_OFFSET), false, label + " upload offset");
  assert.equal(text.includes("2026-11-25"), false, label + " upload day");
  assert.equal(text.includes("13:17:53"), false, label + " upload clock");
  assert.equal(text.includes("11月25日"), false, label + " upload pill");
}

const facts = factsFromWatch(premiereWatch(), SECRET_ID, NOW);
assert.equal(facts.liveBroadcastContent, "upcoming");
assert.equal(facts.scheduledStartTime, START);
assert.equal(facts.confirmedPublic, false);
assert.equal(facts.publicPublishedAt, "");
assertNoUpload(JSON.stringify(facts), "facts");

const renderedFacts = factsFromWatch(releasedPremiereWatch(), SECRET_ID, AFTER);
assert.equal(renderedFacts.confirmedPublic, true);
assert.equal(renderedFacts.publicPublishedAt, START);
assertNoUpload(JSON.stringify(renderedFacts), "released facts");
assert.equal(PW.formatMD(renderedFacts.publicPublishedAt), "12月4日");

const latest = await resolveLatest(mockFetch(), { baseUrl: "https://playwhaly.com", now: NOW });
assert.equal(latest.source, "feed");
assert.equal(latest.payload.latest.url.endsWith(PUBLIC_ID), true);
const latestBody = JSON.stringify(latest.payload);
assert.equal(latestBody.includes(SECRET_ID), false);
assert.equal(latestBody.includes(TITLE), false);
assert.equal(latestBody.includes("當個李小龍"), false);
assertNoUpload(latestBody, "latest payload");
assert.equal(PW.formatMD(latest.payload.latest.published), "11月20日");

const hero = PW.publicList([latest.payload.latest, ...latest.payload.more], NOW);
const heroHtml = PW.slidesHTML(hero) + PW.cardsHTML(hero) + "最新上傳 · " + PW.formatMD(hero[0].published);
assert.equal(heroHtml.includes(SECRET_ID), false);
assert.equal(heroHtml.includes("當個李小龍"), false);
assertNoUpload(heroHtml, "hero html");

const card = await resolvePremiere({}, mockFetch(), NOW);
assert.equal(card.videoId, SECRET_ID);
assert.equal(card.title, TITLE);
assert.equal(card.startTime, START);
assert.equal(card.phase, "upcoming");
assert.equal(card.url, "https://www.youtube.com/watch?v=" + SECRET_ID);
assertNoUpload(JSON.stringify(card), "premiere card");
assert.deepEqual(Object.keys(card).sort(), ["phase", "startTime", "thumbnail", "thumbnailFallback", "title", "url", "videoId"]);

const liveCard = await resolvePremiere({}, mockFetch((href) => {
  if (!href.includes("pbj=1")) return null;
  const id = new URL(href).searchParams.get("v");
  if (id !== SECRET_ID) return null;
  const body = premiereWatch();
  body.playabilityStatus.status = "LIVE_STREAM";
  body.videoDetails.isUpcoming = false;
  body.microformat.playerMicroformatRenderer.liveBroadcastDetails.isLiveNow = true;
  return new Response(JSON.stringify(body), { status: 200 });
}), LIVE_NOW);
assert.equal(liveCard.phase, "live");
assert.equal(liveCard.startTime, START);
assertNoUpload(JSON.stringify(liveCard), "live card");

const after = await resolvePremiere({}, mockFetch((href) => {
  if (!href.includes("pbj=1")) return null;
  const id = new URL(href).searchParams.get("v");
  const body = id === SECRET_ID ? releasedPremiereWatch() : publicWatch(id);
  return new Response(JSON.stringify(body), { status: 200 });
}), AFTER);
assert.equal(after, null);
const afterLatest = await resolveLatest(mockFetch((href) => {
  if (!href.includes("pbj=1")) return null;
  const id = new URL(href).searchParams.get("v");
  const body = id === SECRET_ID ? releasedPremiereWatch() : publicWatch(id);
  return new Response(JSON.stringify(body), { status: 200 });
}), { now: AFTER });
assert.equal(afterLatest.payload.latest.url.endsWith(SECRET_ID), true);
assert.equal(afterLatest.payload.latest.published, START);
assertNoUpload(JSON.stringify(afterLatest.payload), "after premiere latest");

const kvFuture = {
  videoId: "abcdefghijk",
  title: "KV 首播",
  startTime: "2026-12-06T12:00:00.000Z",
  thumbnail: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
  publishedAt: UPLOAD,
  uploadDate: UPLOAD_OFFSET,
};
const kvCard = premiereFromKv(kvFuture, NOW);
assert.equal(kvCard.videoId, "abcdefghijk");
assert.equal(kvCard.startTime, "2026-12-06T12:00:00.000Z");
assertNoUpload(JSON.stringify(kvCard), "kv card");
assert.equal(JSON.stringify(kvCard).includes("publishedAt"), false);

const kvWins = await resolvePremiere({
  PREMIERE: { get: async () => kvFuture },
}, mockFetch(), NOW);
assert.equal(kvWins.videoId, "abcdefghijk");
assert.equal(kvWins.phase, "upcoming");

const staleKv = await resolvePremiere({
  PREMIERE: { get: async () => ({ videoId: SECRET_ID, title: TITLE, startTime: UPLOAD, publishedAt: UPLOAD }) },
}, mockFetch(), NOW);
assert.equal(staleKv.videoId, SECRET_ID, "expired KV upload stamp is ignored; YouTube start is used");
assert.equal(staleKv.startTime, START);
assertNoUpload(JSON.stringify(staleKv), "stale kv response");

const http = await onRequest({
  request: new Request("https://playwhaly.com/api/premiere"),
  env: { PREMIERE: { get: async () => kvFuture } },
});
assert.equal(http.status, 200);
const httpBody = await http.text();
assert.equal(JSON.parse(httpBody).videoId, "abcdefghijk");
assertNoUpload(httpBody, "http premiere");
const denied = await onRequest({ request: new Request("https://playwhaly.com/api/premiere", { method: "PUT" }), env: {} });
assert.equal(denied.status, 405);

const none = await resolvePremiere({}, async () => new Response("nope", { status: 404 }), NOW);
assert.equal(none, null);

// Committed static output must not already contain this unpublished upload.
const baked = await Promise.all([
  "public/index.html",
  "public/backlog.html",
  "public/data/latest.json",
  "public/data/blog/posts.json",
  "public/data/amiao-versions.json",
].map((rel) => readFile(join(root, rel), "utf8")));
const bakedBlob = baked.join("\n");
assert.equal(bakedBlob.includes(SECRET_ID), false, "unpublished id in static files");
assert.equal(bakedBlob.includes("當個李小龍"), false, "unpublished title in static files");
assert.equal(bakedBlob.includes(UPLOAD), false, "upload iso in static files");
assert.equal(bakedBlob.includes("13:17:53"), false, "upload clock in static files");

console.log("all premiere tests passed");
