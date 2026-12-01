import {
  VIDEO_ID_RE,
  isBlockedStatus,
  lookupWatch,
  parseIso,
  releaseDecision,
} from "../lib/release.js";

const CHANNEL_ID = "UCa7pDF8Jgdpg-7mUeOlundQ";
const FETCH_MS = 8000;
// Edge cache for the parsed feed. YouTube itself refreshes the RSS about every 15 min, so 30 min is plenty.
const CACHE_SECONDS = 1800;
// Hero slideshow uses the newest 3, the grid shows up to 9 more (3 full rows of 3).
const NEED = 10;
const MORE = 9;
const UULF_URL =
  "https://www.youtube.com/feeds/videos.xml?playlist_id=UULF" +
  CHANNEL_ID.slice(2);
const CHANNEL_URL =
  "https://www.youtube.com/feeds/videos.xml?channel_id=" + CHANNEL_ID;
const CACHE_KEY = "https://playwhaly.com/api/latest";
const UA = "playwhaly.com/latest (https://playwhaly.com/)";

export function decodeEntities(text) {
  return String(text)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

export function cleanTitle(raw) {
  const title = decodeEntities(raw)
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return "";
  return title.slice(0, 300);
}

export function videoIdFromHref(href) {
  try {
    const url = new URL(href);
    if (url.hostname === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return VIDEO_ID_RE.test(id) ? id : "";
    }
    if (!/(^|\.)youtube\.com$/.test(url.hostname)) return "";
    if (url.pathname === "/watch") {
      const id = url.searchParams.get("v") || "";
      return VIDEO_ID_RE.test(id) ? id : "";
    }
    const shorts = url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (shorts) return shorts[1];
    return "";
  } catch {
    return "";
  }
}

export function isShortsHref(href) {
  try {
    const url = new URL(href);
    return /\/shorts\//i.test(url.pathname);
  } catch {
    return /\/shorts\//i.test(String(href));
  }
}

export function normalizeWatchUrl(videoId) {
  return "https://www.youtube.com/watch?v=" + videoId;
}

// maxresdefault is 1280x720. A few videos have no maxres (YouTube answers 404), so the page falls back
// to thumbnailFallback (hqdefault) with an onerror handler.
export function normalizeThumbnail(videoId) {
  return "https://i.ytimg.com/vi/" + videoId + "/maxresdefault.jpg";
}

export function normalizeThumbnailFallback(videoId) {
  return "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
}

function tagText(block, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(
    new RegExp("<" + escaped + "\\b[^>]*>([\\s\\S]*?)</" + escaped + ">", "i"),
  );
  return match ? decodeEntities(match[1]).trim() : "";
}

function linkHref(block) {
  const patterns = [
    /<link\b[^>]*\brel=["']alternate["'][^>]*\bhref=["']([^"']+)["']/i,
    /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']alternate["']/i,
    /<link\b[^>]*\bhref=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const match = block.match(re);
    if (match) return decodeEntities(match[1]).trim();
  }
  return "";
}

export function parseFeed(xml) {
  if (typeof xml !== "string" || !xml.includes("<entry")) return [];
  const entries = [];
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let match;
  while ((match = entryRe.exec(xml))) {
    const block = match[1];
    const href = linkHref(block);
    const fromTag = tagText(block, "yt:videoId") || tagText(block, "videoId");
    const videoId = VIDEO_ID_RE.test(fromTag) ? fromTag : videoIdFromHref(href);
    const title = cleanTitle(tagText(block, "title"));
    const published = tagText(block, "published");
    if (!videoId || !title) continue;
    const status = tagText(block, "yt:status") || tagText(block, "status") || tagText(block, "yt:privacy");
    entries.push({
      videoId,
      title,
      published,
      href,
      status,
      isShort: isShortsHref(href),
    });
  }
  return entries;
}

function videoItem(entry, published) {
  return {
    title: entry.title,
    url: normalizeWatchUrl(entry.videoId),
    published,
    thumbnail: normalizeThumbnail(entry.videoId),
    thumbnailFallback: normalizeThumbnailFallback(entry.videoId),
  };
}

function withRss(entry, facts) {
  if (!facts) return null;
  return {
    videoId: entry.videoId,
    title: facts.title || entry.title,
    privacy: facts.privacy || "",
    liveBroadcastContent: facts.liveBroadcastContent || "",
    scheduledStartTime: facts.scheduledStartTime || "",
    publicPublishedAt: facts.publicPublishedAt || "",
    confirmedPublic: facts.confirmedPublic === true,
    dateTextDay: facts.dateTextDay || "",
    statusText: entry.status || "",
    rssPublished: entry.published || "",
  };
}

// Only videos confirmed public, with a publish time that is already in the past.
// A missing lookup does not fall open: RSS <published> on a premiere is the upload instant.
// Once one newer video is confirmed public, older feed rows are already-public uploads.
export function selectPublicVideos(entries, factsById, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const facts = factsById || new Map();
  const out = [];
  const seen = new Set();
  let tailTrusted = false;
  for (const entry of entries || []) {
    if (!entry || entry.isShort) continue;
    if (!VIDEO_ID_RE.test(entry.videoId) || !entry.title) continue;
    if (seen.has(entry.videoId)) continue;
    if (isBlockedStatus(entry.status)) continue;
    seen.add(entry.videoId);
    if (facts.has(entry.videoId)) {
      const decision = releaseDecision(withRss(entry, facts.get(entry.videoId)), now);
      if (!decision.ok) continue;
      out.push(videoItem(entry, decision.published));
      tailTrusted = true;
    } else if (tailTrusted) {
      const rssMs = parseIso(entry.published);
      if (!Number.isFinite(rssMs) || rssMs > now) continue;
      out.push(videoItem(entry, new Date(rssMs).toISOString()));
    }
    if (out.length >= NEED) break;
  }
  return out;
}

export function pickVideos(entries, options) {
  const now = options && Number.isFinite(options.now) ? options.now : Date.now();
  const factsById = options && options.factsById ? options.factsById : new Map();
  return selectPublicVideos(entries, factsById, now);
}

const HEAD_CHECKS = 6;

async function classifyHead(entries, fetchImpl, now) {
  const factsById = new Map();
  let checks = 0;
  const seen = new Set();
  for (const entry of entries || []) {
    if (!entry || entry.isShort || !VIDEO_ID_RE.test(entry.videoId)) continue;
    if (seen.has(entry.videoId)) continue;
    seen.add(entry.videoId);
    if (isBlockedStatus(entry.status)) continue;
    const facts = await lookupWatch(entry.videoId, fetchImpl, now);
    factsById.set(entry.videoId, facts);
    checks += 1;
    if (facts && releaseDecision(withRss(entry, facts), now).ok) break;
    if (checks >= HEAD_CHECKS) break;
  }
  return factsById;
}

export function toPayload(videos) {
  if (!videos.length) return null;
  return { latest: videos[0], more: videos.slice(1, 1 + MORE) };
}

export async function fetchFeed(url, fetchImpl, cfCache) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_MS);
  try {
    const init = {
      method: "GET",
      signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "application/atom+xml, text/xml, application/xml" },
    };
    if (cfCache) init.cf = { cacheTtl: CACHE_SECONDS, cacheEverything: true };
    const res = await fetchImpl(url, init);
    if (!res.ok) throw new Error("upstream " + res.status);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPrimaryEntries(fetchImpl, cfCache) {
  let lastError = null;
  for (const url of [UULF_URL, CHANNEL_URL]) {
    try {
      const xml = await fetchFeed(url, fetchImpl, cfCache);
      const entries = parseFeed(xml);
      if (entries.length) return entries;
    } catch (err) {
      lastError = err;
    }
  }
  const error = new Error("no videos");
  error.cause = lastError;
  throw error;
}

export async function loadVideos(fetchImpl, cfCache, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const entries = await fetchPrimaryEntries(fetchImpl, cfCache);
  const factsById = await classifyHead(entries, fetchImpl, now);
  const videos = selectPublicVideos(entries, factsById, now);
  if (!videos.length) throw new Error("no videos");
  return videos;
}

const WATCH_HOST = /^(www\.)?youtube\.com$/;

export function isVideoItem(item) {
  if (!item || typeof item.title !== "string" || !item.title.trim()) return false;
  if (!Number.isFinite(Date.parse(item.published))) return false;
  try {
    const url = new URL(item.url);
    if (url.protocol !== "https:") return false;
    if (!WATCH_HOST.test(url.hostname)) return false;
    if (url.pathname !== "/watch") return false;
    if (!VIDEO_ID_RE.test(url.searchParams.get("v") || "")) return false;
    for (const key of ["thumbnail", "thumbnailFallback"]) {
      if (key === "thumbnailFallback" && item[key] === undefined) continue;
      const thumb = new URL(item[key]);
      if (thumb.protocol !== "https:") return false;
      if (thumb.hostname !== "i.ytimg.com") return false;
      if (!/^\/vi\/[A-Za-z0-9_-]{11}\//.test(thumb.pathname)) return false;
    }
  } catch {
    return false;
  }
  return true;
}

export function isPayload(data) {
  if (!data || !isVideoItem(data.latest) || !Array.isArray(data.more)) return false;
  return data.more.every(isVideoItem);
}

function staticIsPublic(item, now) {
  if (!isVideoItem(item)) return false;
  if (isBlockedStatus(item.privacy) || isBlockedStatus(item.status)) return false;
  const live = String(item.liveBroadcastContent || "none").toLowerCase();
  if (live === "upcoming" || live === "live") return false;
  const startMs = parseIso(item.scheduledStartTime);
  if (Number.isFinite(startMs) && startMs > now) return false;
  const publishedMs = Number.isFinite(startMs) && startMs <= now ? startMs : parseIso(item.published);
  return Number.isFinite(publishedMs) && publishedMs <= now;
}

export async function loadStaticPayload(fetchImpl, baseUrl, nowMs) {
  if (!fetchImpl || !baseUrl) return null;
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  try {
    const res = await fetchImpl(new URL("/data/latest.json", baseUrl).href, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!isPayload(data)) return null;
    const items = [data.latest, ...data.more].filter((item) => staticIsPublic(item, now)).map((item) => {
      const startMs = parseIso(item.scheduledStartTime);
      if (Number.isFinite(startMs) && startMs <= now) return { ...item, published: new Date(startMs).toISOString() };
      return item;
    });
    return toPayload(items);
  } catch {
    return null;
  }
}

export async function resolveLatest(fetchImpl, options) {
  const cfCache = Boolean(options && options.cfCache);
  const baseUrl = options && options.baseUrl;
  const now = options && Number.isFinite(options.now) ? options.now : Date.now();
  try {
    const videos = await loadVideos(fetchImpl, cfCache, now);
    const payload = toPayload(videos);
    if (payload) return { payload, source: "feed", cacheSeconds: CACHE_SECONDS };
  } catch {
    // Use the committed static list when every live feed fails.
  }
  const fallback = await loadStaticPayload(fetchImpl, baseUrl, now);
  if (fallback) return { payload: fallback, source: "static", cacheSeconds: 300 };
  throw new Error("unavailable");
}

function jsonResponse(body, status, cacheSeconds) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Browsers keep it 5 min, the edge keeps it cacheSeconds.
      "cache-control": "public, max-age=300, s-maxage=" + cacheSeconds,
    },
  });
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return jsonResponse({ error: "method not allowed" }, 405, 60);
  }

  let edgeCache = null;
  try {
    edgeCache = caches.default;
  } catch {
    edgeCache = null;
  }

  if (edgeCache) {
    const hit = await edgeCache.match(CACHE_KEY);
    if (hit) return hit;
  }

  try {
    const resolved = await resolveLatest(fetch, {
      cfCache: true,
      baseUrl: new URL(context.request.url).origin,
    });
    const response = jsonResponse(resolved.payload, 200, resolved.cacheSeconds);
    if (edgeCache) {
      context.waitUntil(edgeCache.put(CACHE_KEY, response.clone()));
    }
    return response;
  } catch {
    return jsonResponse({ error: "feed unavailable" }, 502, 60);
  }
}
