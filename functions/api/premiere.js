// GET /api/premiere → the current public premiere, or null.
// Read-only. No write route and no secrets. The private upload instant is never returned.
// KV binding PREMIERE, key "premiere", wins while its startTime is still ahead or
// inside the 3 hour window. Otherwise the YouTube watch metadata is used, and only
// liveStreamingDetails.scheduledStartTime / a future public publish time.
import { fetchPrimaryEntries } from "./latest.js";
import {
  VIDEO_ID_RE,
  isBlockedStatus,
  lookupWatch,
  parseIso,
  premiereFromFacts,
  premiereFromKv,
} from "../lib/release.js";

const CACHE_SECONDS = 60;
const KV_KEY = "premiere";
const HEAD_CHECKS = 6;

function jsonResponse(body, status, cacheSeconds) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=" + cacheSeconds,
    },
  });
}

export async function readPremiereKv(env) {
  const kv = env && (env.PREMIERE || env.PREMIERE_PREVIEW);
  if (!kv || typeof kv.get !== "function") return null;
  try {
    const raw = await kv.get(KV_KEY, { type: "json" });
    return raw && typeof raw === "object" ? raw : null;
  } catch {
    return null;
  }
}

export async function findYouTubePremiere(fetchImpl, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  let entries = [];
  try {
    entries = await fetchPrimaryEntries(fetchImpl, false);
  } catch {
    return null;
  }
  let checks = 0;
  const seen = new Set();
  for (const entry of entries) {
    if (!entry || entry.isShort || !VIDEO_ID_RE.test(entry.videoId)) continue;
    if (seen.has(entry.videoId)) continue;
    seen.add(entry.videoId);
    if (isBlockedStatus(entry.status)) continue;
    checks += 1;
    if (checks > HEAD_CHECKS) break;
    const facts = await lookupWatch(entry.videoId, fetchImpl, now);
    if (!facts) {
      const rssMs = parseIso(entry.published);
      // A future RSS <published> is a public scheduled time. A past one is the upload stamp.
      if (Number.isFinite(rssMs) && rssMs > now) {
        const card = premiereFromFacts({
          videoId: entry.videoId,
          title: entry.title,
          privacy: "public",
          liveBroadcastContent: "upcoming",
          scheduledStartTime: new Date(rssMs).toISOString(),
        }, now);
        if (card) return card;
      }
      continue;
    }
    const card = premiereFromFacts({ ...facts, title: facts.title || entry.title }, now);
    if (card) return card;
    if (facts.confirmedPublic) break;
  }
  return null;
}

export async function resolvePremiere(env, fetchImpl, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const kv = premiereFromKv(await readPremiereKv(env), now);
  // A still-future KV premiere is the one the owner asked to show. Skip YouTube.
  if (kv && parseIso(kv.startTime) > now) return kv;
  let fromYouTube = null;
  try {
    fromYouTube = await findYouTubePremiere(fetchImpl, now);
  } catch {
    fromYouTube = null;
  }
  // KV still wins through the live window, so a reminder set in n8n does not vanish at start.
  if (kv) return kv;
  return fromYouTube;
}

export async function onRequest(context) {
  const method = context.request.method;
  if (method !== "GET" && method !== "HEAD") {
    return jsonResponse({ error: "method not allowed" }, 405, 60);
  }
  try {
    const premiere = await resolvePremiere(context.env || {}, fetch, Date.now());
    return jsonResponse(premiere, 200, CACHE_SECONDS);
  } catch {
    return jsonResponse(null, 200, 30);
  }
}
