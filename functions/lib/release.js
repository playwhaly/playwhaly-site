// What may be shown for a YouTube video.
// The private upload instant (snippet.publishedAt / RSS <published> / a sheet Date on a
// row that is not public yet) is never copied onto a returned object. Callers only
// receive the public premiere start, or the publish time of a video that is already public.

export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
export const PREMIERE_WINDOW_MS = 3 * 60 * 60 * 1000;
const TAIPEI = "Asia/Taipei";

const BLOCKED = /scheduled|private|unlisted|upcoming|premiere|draft|unavailable|unpublished/i;

export function isBlockedStatus(value) {
  const s = String(value || "").trim().toLowerCase();
  if (!s || s === "public" || s === "none" || s === "ok") return false;
  return BLOCKED.test(s);
}

export function parseIso(value) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : NaN;
}

export function taipeiDay(value) {
  const ms = value instanceof Date ? value.getTime() : typeof value === "number" ? value : parseIso(value);
  if (!Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: TAIPEI }).format(new Date(ms));
}

// Noon in Taipei for a public calendar day, when we know the day but not a safe clock time.
export function taipeiNoonUtc(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 4, 0, 0)).toISOString();
}

function dateTextDay(text) {
  const m = String(text || "").match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!m) return "";
  return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
}

function asObject(data) {
  if (Array.isArray(data)) {
    return data.find((item) => item && (item.playerResponse || item.response)) || data[0] || {};
  }
  return data && typeof data === "object" ? data : {};
}

// Read a YouTube watch/pbj or player payload. uploadDate / publishDate strings stay local
// and are not returned. For a premiere they are the upload instant, not the public start.
export function factsFromWatch(data, videoId, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const root = asObject(data);
  let isUpcoming = false;
  let isPrivate = false;
  let isUnlisted = false;
  let isLiveNow = false;
  let playStatus = "";
  let startRaw = "";
  let dateText = "";
  let title = "";
  let uploadMs = NaN;
  let publishMs = NaN;

  const rank = { OK: 3, LIVE_STREAM: 4, LIVE_STREAM_OFFLINE: 4, UNPLAYABLE: 2, LOGIN_REQUIRED: 1 };
  function noteStatus(status) {
    if (!status || !(status in rank)) return;
    if ((rank[status] || 0) >= (rank[playStatus] || 0)) playStatus = status;
  }

  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node.isUpcoming === true) isUpcoming = true;
    if (node.isPrivate === true) isPrivate = true;
    if (node.isUnlisted === true) isUnlisted = true;
    if (node.isLiveNow === true) isLiveNow = true;
    if (node.playabilityStatus && typeof node.playabilityStatus.status === "string") {
      noteStatus(node.playabilityStatus.status);
    }
    if (node.liveBroadcastDetails && typeof node.liveBroadcastDetails.startTimestamp === "string") {
      startRaw = node.liveBroadcastDetails.startTimestamp;
    }
    if (!startRaw && typeof node.startTimestamp === "string") startRaw = node.startTimestamp;
    if (typeof node.scheduledStartTime === "string" && /^\d{10,13}$/.test(node.scheduledStartTime)) {
      const n = Number(node.scheduledStartTime);
      const ms = node.scheduledStartTime.length >= 13 ? n : n * 1000;
      if (!startRaw && Number.isFinite(ms)) startRaw = new Date(ms).toISOString();
    }
    if (node.videoDetails && typeof node.videoDetails.title === "string" && node.videoDetails.title) {
      title = node.videoDetails.title;
    }
    if (node.dateText && typeof node.dateText.simpleText === "string") dateText = node.dateText.simpleText;
    if (!dateText && node.publishDate && typeof node.publishDate.simpleText === "string") {
      dateText = node.publishDate.simpleText;
    }
    if (typeof node.uploadDate === "string") uploadMs = parseIso(node.uploadDate);
    if (typeof node.publishDate === "string") publishMs = parseIso(node.publishDate);
    for (const value of Object.values(node)) walk(value);
  }
  walk(root);

  const startMs = parseIso(startRaw);
  const scheduledStartTime = Number.isFinite(startMs) ? new Date(startMs).toISOString() : "";
  const upcoming = isUpcoming || playStatus === "LIVE_STREAM_OFFLINE" || (Number.isFinite(startMs) && startMs > now);
  const live = isLiveNow || playStatus === "LIVE_STREAM";
  let privacy = "public";
  if (isPrivate) privacy = "private";
  else if (isUnlisted) privacy = "unlisted";

  const hidden = privacy === "private" || privacy === "unlisted";
  let liveBroadcastContent = "none";
  if (live) liveBroadcastContent = "live";
  else if (upcoming) liveBroadcastContent = "upcoming";

  // Nothing we can trust: a bot wall, or a page with no public date and no premiere.
  const knowSomething = Boolean(title || dateText || scheduledStartTime || isUpcoming || isPrivate || isUnlisted || playStatus === "OK" || playStatus === "LIVE_STREAM" || playStatus === "LIVE_STREAM_OFFLINE");
  if (!knowSomething) return null;

  let publicPublishedAt = "";
  let confirmedPublic = false;
  let day = "";
  if (!hidden && !upcoming && !live) {
    confirmedPublic = playStatus === "OK" || Boolean(dateText) || (Number.isFinite(startMs) && startMs <= now);
    if (Number.isFinite(startMs) && startMs <= now) {
      // Premiere already started. The microformat publish/upload stamps are the
      // earlier private upload, so the public instant is the scheduled start.
      publicPublishedAt = new Date(startMs).toISOString();
    } else if (Number.isFinite(publishMs) && publishMs <= now && !(Number.isFinite(uploadMs) && uploadMs === publishMs && Number.isFinite(startMs))) {
      publicPublishedAt = new Date(publishMs).toISOString();
    } else {
      day = dateTextDay(dateText);
    }
    if (!confirmedPublic && publicPublishedAt) confirmedPublic = true;
  }

  return {
    videoId,
    title: title ? title.replace(/\s+/g, " ").trim().slice(0, 300) : "",
    privacy,
    liveBroadcastContent,
    scheduledStartTime,
    publicPublishedAt,
    confirmedPublic,
    dateTextDay: day,
  };
}

export function releaseDecision(facts, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  if (!facts) return { ok: false, reason: "unconfirmed" };
  const privacy = String(facts.privacy || "").toLowerCase();
  if (privacy === "private" || privacy === "unlisted") return { ok: false, reason: privacy };
  if (isBlockedStatus(facts.statusText)) return { ok: false, reason: "status" };
  const live = String(facts.liveBroadcastContent || "").toLowerCase();
  if (live === "upcoming" || live === "live") return { ok: false, reason: live };
  const startMs = parseIso(facts.scheduledStartTime);
  if (Number.isFinite(startMs) && startMs > now) return { ok: false, reason: "future-start" };

  let publishedMs = NaN;
  if (Number.isFinite(startMs) && startMs <= now) publishedMs = startMs;
  else publishedMs = parseIso(facts.publicPublishedAt);

  if (!Number.isFinite(publishedMs) && facts.confirmedPublic) {
    const rss = parseIso(facts.rssPublished);
    if (facts.dateTextDay && (!Number.isFinite(rss) || taipeiDay(rss) !== facts.dateTextDay)) {
      publishedMs = parseIso(taipeiNoonUtc(facts.dateTextDay));
    } else if (Number.isFinite(rss) && rss <= now) {
      publishedMs = rss;
    }
  }
  if (!Number.isFinite(publishedMs) || publishedMs > now) return { ok: false, reason: "unpublished" };
  return { ok: true, published: new Date(publishedMs).toISOString() };
}

function cleanTitle(value) {
  const title = String(value || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return title ? title.slice(0, 300) : "";
}

function thumbsFor(videoId, raw) {
  const fallback = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
  const maxres = "https://i.ytimg.com/vi/" + videoId + "/maxresdefault.jpg";
  if (typeof raw === "string") {
    try {
      const url = new URL(raw);
      if (url.protocol === "https:" && url.hostname === "i.ytimg.com" && url.pathname.startsWith("/vi/" + videoId + "/")) {
        return { thumbnail: url.origin + url.pathname, thumbnailFallback: fallback };
      }
    } catch {
      /* ignore anything that is not this video's YouTube thumbnail */
    }
  }
  return { thumbnail: maxres, thumbnailFallback: fallback };
}

// Public card only. startTime is the premiere start, never an upload stamp.
export function premiereFromFacts(facts, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  if (!facts || !VIDEO_ID_RE.test(facts.videoId || "")) return null;
  const privacy = String(facts.privacy || "public").toLowerCase();
  if (privacy === "private" || privacy === "unlisted") return null;
  const title = cleanTitle(facts.title);
  const startMs = parseIso(facts.scheduledStartTime);
  if (!title || !Number.isFinite(startMs)) return null;
  if (now >= startMs + PREMIERE_WINDOW_MS) return null;
  const sourceLive = facts.liveBroadcastContent === "live";
  const phase = sourceLive || now >= startMs ? "live" : "upcoming";
  return {
    videoId: facts.videoId,
    title,
    startTime: new Date(startMs).toISOString(),
    ...thumbsFor(facts.videoId, facts.thumbnail),
    url: "https://www.youtube.com/watch?v=" + facts.videoId,
    phase,
  };
}

// KV wins when its start is still in the future or inside the 3 hour window.
// Unknown fields (publishedAt, uploadDate, …) are dropped on purpose.
export function premiereFromKv(raw, nowMs) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return premiereFromFacts({
    videoId: raw.videoId,
    title: raw.title,
    privacy: "public",
    liveBroadcastContent: "none",
    scheduledStartTime: raw.startTime,
    thumbnail: raw.thumbnail,
  }, nowMs);
}

const WATCH_MS = 8000;
const WATCH_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function lookupWatch(videoId, fetchImpl, nowMs) {
  if (!VIDEO_ID_RE.test(videoId || "")) return null;
  const url = "https://www.youtube.com/watch?v=" + videoId + "&pbj=1&hl=zh-TW";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), WATCH_MS);
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      signal: ctrl.signal,
      headers: {
        "User-Agent": WATCH_UA,
        Accept: "application/json",
        "Accept-Language": "zh-TW,zh;q=0.9",
        "X-YouTube-Client-Name": "1",
        "X-YouTube-Client-Version": "2.20241201.00.00",
      },
    });
    if (!res.ok) return null;
    return factsFromWatch(await res.json(), videoId, nowMs);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
