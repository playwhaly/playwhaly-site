// Public per-game pages. One page per game that is still public after the backlog
// 公開 column. Tier ratings and UploadedPublic videos are joined on the same names
// the tier list already uses. Scheduled, private, premiere and future rows never
// become links, and a current PREMIERE KV card is left out too.
import {
  readBacklogCsv,
  fetchAllowed,
  isAllowedCsvUrl,
  normalizeDate,
} from "../api/backlog.js";
import { tierGamesFromCsv, videosFromCsv, attachVideos, looseKey, storeUrlFor, storeLabelFor } from "../api/tier.js";
import { VIDEO_ID_RE, premiereFromKv } from "./release.js";

const CACHE_MS = 600 * 1000;
const SITE = "https://playwhaly.com";
const TIERS = ["S", "A", "B", "C", "D"];
const STATUS_RANK = { 遊玩中: 5, 已完成: 4, 遊玩過: 3, 放棄: 2, 未玩: 1 };

const STATIC_URLS = [
  [SITE + "/", "weekly"],
  [SITE + "/free", "daily"],
  [SITE + "/backlog", "weekly"],
  [SITE + "/tier", "weekly"],
  [SITE + "/reviews", "weekly"],
  [SITE + "/spin", "weekly"],
  [SITE + "/blog", "weekly"],
  [SITE + "/amiao", "weekly"],
  [SITE + "/terms", "yearly"],
  [SITE + "/privacy", "yearly"],
];

let memoryCache = { at: 0, key: "", pages: null, hiddenGames: [] };

function clean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function exactKey(value) {
  return clean(value).toLowerCase();
}

export function statusZh(value) {
  const v = clean(value);
  const map = {
    completed: "已完成",
    done: "已完成",
    finished: "已完成",
    已完成: "已完成",
    playing: "遊玩中",
    "in progress": "遊玩中",
    "in-progress": "遊玩中",
    遊玩中: "遊玩中",
    planned: "未玩",
    backlog: "未玩",
    todo: "未玩",
    unplayed: "未玩",
    未玩: "未玩",
    played: "遊玩過",
    "played before": "遊玩過",
    遊玩過: "遊玩過",
    dropped: "放棄",
    abandoned: "放棄",
    放棄: "放棄",
  };
  return map[v] || map[v.toLowerCase()] || v || "未玩";
}

export function slugify(name) {
  const s = clean(name)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’ʼ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return s;
}

function fnv1a(text) {
  let h = 2166136261;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 6);
}

// Chinese-only names have no readable ASCII slug. Hex of the UTF-8 name is stable
// and safe in a path, without putting the raw title in the URL.
export function encodedSlug(name) {
  const trimmed = clean(name).normalize("NFC");
  if (!trimmed) return "";
  const bytes = new TextEncoder().encode(trimmed);
  let hex = "";
  const take = Math.min(bytes.length, 48);
  for (let i = 0; i < take; i++) hex += bytes[i].toString(16).padStart(2, "0");
  if (bytes.length > 48) hex += "-" + fnv1a(trimmed);
  return hex ? "u-" + hex : "";
}

export function baseSlug(game) {
  const en = slugify(game && game.name_en);
  if (en && /[a-z0-9]/.test(en)) return en;
  const display = slugify(game && game.display_name);
  if (display && /[a-z]/.test(display)) return display;
  return encodedSlug((game && (game.name_zh || game.display_name || game.name_en)) || "");
}

function keysOf(game) {
  const exact = [];
  const loose = [];
  const en = clean(game && game.name_en);
  const zh = clean(game && game.name_zh);
  const display = clean(game && game.display_name);
  const add = (value) => {
    const e = exactKey(value);
    const l = looseKey(value);
    if (e) exact.push(e);
    if (l) loose.push(l);
  };
  add(en);
  add(zh);
  if (zh && en) add(zh + " " + en);
  if (display && display !== zh && display !== en) add(display);
  return { exact, loose };
}

// Same game when the names agree. A shared English name with two different Chinese
// names stays two pages (Control / 控制 is not Control / 控制二). Exact keys decide
// first so the common path does not run the unicode loose-key regex.
function sameGame(a, b) {
  const aEn = exactKey(a && a.name_en);
  const bEn = exactKey(b && b.name_en);
  const aZh = exactKey(a && a.name_zh);
  const bZh = exactKey(b && b.name_zh);
  if (aZh && bZh && aZh !== bZh) return false;
  if (aEn && bEn) {
    if (aEn === bEn) return true;
    return looseKey(a.name_en) === looseKey(b.name_en);
  }
  if (aZh && bZh && aZh === bZh) return true;
  if (!aEn && !aZh && !bEn && !bZh) {
    const ad = exactKey(a && a.display_name);
    const bd = exactKey(b && b.display_name);
    return !!(ad && ad === bd);
  }
  return false;
}

function hiddenKeyIndex(hiddenGames) {
  const exact = new Set();
  const loose = new Set();
  for (const hidden of hiddenGames || []) {
    const keys = keysOf(hidden);
    for (const key of keys.exact) exact.add(key);
    for (const key of keys.loose) loose.add(key);
  }
  return { exact, loose };
}

function overlapsIndex(game, index) {
  if (!index || (!index.exact.size && !index.loose.size)) return false;
  const keys = keysOf(game);
  for (const key of keys.exact) if (index.exact.has(key)) return true;
  for (const key of keys.loose) if (index.loose.has(key)) return true;
  return false;
}

export function overlapsHidden(game, hiddenGames) {
  return overlapsIndex(game, hiddenKeyIndex(hiddenGames));
}

function emptyNameIndex() {
  return { exactEn: new Map(), looseEn: new Map(), exactZh: new Map(), exactDisplay: new Map() };
}

function pushIndex(map, key, page) {
  if (!key) return;
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  } else if (list.includes(page)) return;
  list.push(page);
}

function indexPage(index, page) {
  const en = exactKey(page.name_en);
  const zh = exactKey(page.name_zh);
  const display = exactKey(page.display_name);
  if (en) {
    pushIndex(index.exactEn, en, page);
    pushIndex(index.looseEn, looseKey(page.name_en), page);
  }
  if (zh) pushIndex(index.exactZh, zh, page);
  if (display && display !== en && display !== zh) pushIndex(index.exactDisplay, display, page);
}

function findIndexed(game, index) {
  const en = exactKey(game && game.name_en);
  const zh = exactKey(game && game.name_zh);
  const display = exactKey(game && game.display_name);
  const seen = new Set();
  const candidates = [];
  const take = (list) => {
    if (!list) return;
    for (const page of list) {
      if (seen.has(page)) continue;
      seen.add(page);
      candidates.push(page);
    }
  };
  if (en) {
    take(index.exactEn.get(en));
    const loose = looseKey(game.name_en);
    if (loose) take(index.looseEn.get(loose));
  }
  if (zh) take(index.exactZh.get(zh));
  if (!en && !zh && display) take(index.exactDisplay.get(display));
  for (const page of candidates) {
    if (sameGame(page, game)) return page;
  }
  return null;
}

function joinUnique(current, extra) {
  const out = [];
  const seen = new Set();
  for (const part of String(current || "").split(/[·•|,;/]+/).concat(String(extra || "").split(/[·•|,;/]+/))) {
    const bit = clean(part);
    const key = bit.toLowerCase();
    if (!bit || seen.has(key)) continue;
    seen.add(key);
    out.push(bit);
  }
  return out.join(" · ");
}

function betterStatus(current, next) {
  const a = statusZh(current);
  const b = statusZh(next);
  return (STATUS_RANK[b] || 1) > (STATUS_RANK[a] || 1) ? b : a;
}

function dayOrBlank(value) {
  const day = normalizeDate(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
}

function blankPage() {
  return {
    name_zh: "",
    name_en: "",
    display_name: "",
    platform: "",
    status: "",
    genre: "",
    release_day: "",
    completed_day: "",
    tier: "",
    year: 0,
    notes_zh: "",
    store_url: "",
    store_label: "",
    store_status: "",
    cover: "",
    videos: [],
    slug: "",
  };
}

function applyStore(page, game) {
  if (page.store_status === "delisted") return;
  if (game && game.store_status === "delisted") {
    page.store_url = "";
    page.store_label = "已下架";
    page.store_status = "delisted";
    return;
  }
  const official = storeUrlFor(game && game.store_url);
  if (!official || page.store_url) return;
  page.store_url = official;
  page.store_label = storeLabelFor(official) || clean(game.store_label) || "在商店看看";
}

function applyCover(page, game) {
  if (page.cover || !game) return;
  if (game.cover && /^https:\/\//.test(game.cover)) page.cover = game.cover;
}

function shellFromBacklog(game) {
  const page = blankPage();
  page.name_zh = clean(game.name_zh).slice(0, 200);
  page.name_en = clean(game.name_en).slice(0, 200);
  page.display_name = clean(game.display_name).slice(0, 200);
  page.platform = clean(game.platform).slice(0, 120);
  page.status = statusZh(game.status);
  page.genre = clean(game.genre).slice(0, 200);
  page.release_day = dayOrBlank(game.release_date);
  page.completed_day = dayOrBlank(game.completed_date);
  applyStore(page, game);
  if (game.review) page.review = game.review;
  if (!page.cover && game.steam_appid && /^\d{1,9}$/.test(String(game.steam_appid))) {
    page.cover = "https://cdn.cloudflare.steamstatic.com/steam/apps/" + game.steam_appid + "/header.jpg";
  }
  return page;
}

function mergeBacklog(page, game) {
  if (!page.name_zh && game.name_zh) page.name_zh = clean(game.name_zh).slice(0, 200);
  if (!page.name_en && game.name_en) page.name_en = clean(game.name_en).slice(0, 200);
  if (!page.display_name && game.display_name) page.display_name = clean(game.display_name).slice(0, 200);
  page.platform = joinUnique(page.platform, game.platform);
  page.genre = joinUnique(page.genre, game.genre);
  page.status = betterStatus(page.status, game.status);
  if (!page.release_day) page.release_day = dayOrBlank(game.release_date);
  const done = dayOrBlank(game.completed_date);
  if (done && done > (page.completed_day || "")) page.completed_day = done;
  applyStore(page, game);
  if (!page.review && game.review) page.review = game.review;
  if (!page.cover && game.steam_appid && /^\d{1,9}$/.test(String(game.steam_appid))) {
    page.cover = "https://cdn.cloudflare.steamstatic.com/steam/apps/" + game.steam_appid + "/header.jpg";
  }
}

function mergeTier(page, game) {
  if (!page.name_zh && game.name_zh) page.name_zh = clean(game.name_zh).slice(0, 200);
  if (!page.name_en && game.name_en) page.name_en = clean(game.name_en).slice(0, 200);
  const year = Number(game.year) || 0;
  const tier = TIERS.includes(game.tier) ? game.tier : "";
  const replace = !page.tier || year > (page.year || 0) || (year === (page.year || 0) && tier && TIERS.indexOf(tier) < TIERS.indexOf(page.tier));
  if (replace && tier) {
    page.tier = tier;
    page.year = year;
    page.notes_zh = clean(game.notes_zh).slice(0, 2000);
  }
  applyStore(page, game);
  applyCover(page, game);
  if (!page.cover && game.steam_appid && /^\d{1,9}$/.test(String(game.steam_appid))) {
    page.cover = "https://cdn.cloudflare.steamstatic.com/steam/apps/" + game.steam_appid + "/header.jpg";
  }
}

export function youtubeId(url) {
  let u;
  try { u = new URL(String(url || "")); } catch { return ""; }
  if (u.protocol !== "https:") return "";
  const host = u.hostname.toLowerCase();
  let id = "";
  if (host === "youtu.be") id = (u.pathname.split("/").filter(Boolean)[0] || "");
  else if (host === "youtube.com" || host.endsWith(".youtube.com")) {
    id = u.searchParams.get("v") || "";
    if (!id) {
      const m = u.pathname.match(/\/(?:shorts|live|embed|v)\/([^/?#]+)/);
      if (m) id = m[1];
    }
  }
  id = id.split(/[?&#]/)[0];
  return VIDEO_ID_RE.test(id) ? id : "";
}

function publicVideoUrl(id, type) {
  if (type === "short") return "https://www.youtube.com/shorts/" + id;
  return "https://www.youtube.com/watch?v=" + id;
}

function publicVideos(raw) {
  const out = [];
  for (const video of raw || []) {
    const id = youtubeId(video && video.url);
    if (!id) continue;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(video.date || "") ? video.date : "";
    const type = video.type === "live" || video.type === "short" ? video.type : "long";
    out.push({
      id,
      title: clean(video.title).slice(0, 300),
      url: publicVideoUrl(id, type),
      type,
      date,
    });
  }
  return out;
}

function comparePages(a, b) {
  const ya = a.year || 9999;
  const yb = b.year || 9999;
  if (ya !== yb) return ya - yb;
  const zh = String(a.name_zh || "").localeCompare(String(b.name_zh || ""), "zh-Hant");
  if (zh) return zh;
  const en = String(a.name_en || "").localeCompare(String(b.name_en || ""), "en");
  if (en) return en;
  return String(a.platform || "").localeCompare(String(b.platform || ""), "en");
}

function identityText(page) {
  return [page.name_en, page.name_zh, page.display_name, page.platform, page.year || "", page.status || "", page.tier || ""].join("\u001f");
}

export function assignSlugs(pages) {
  const groups = new Map();
  for (const page of pages) {
    const base = baseSlug(page);
    if (!base || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(base)) continue;
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push(page);
  }
  const used = new Set();
  const claim = (wanted) => {
    let slug = wanted && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(wanted) ? wanted : "game";
    if (!used.has(slug)) {
      used.add(slug);
      return slug;
    }
    let n = 2;
    while (used.has(slug + "-" + n)) n += 1;
    const next = slug + "-" + n;
    used.add(next);
    return next;
  };
  const bases = [...groups.keys()].sort();
  for (const base of bases) {
    const group = groups.get(base).slice().sort(comparePages);
    group[0].slug = claim(base);
    for (let i = 1; i < group.length; i++) {
      group[i].slug = claim(base + "-" + fnv1a(identityText(group[i])));
    }
  }
  return pages.filter((page) => page.slug);
}

export function buildGamePages({ backlogGames, hiddenGames, tierGames, videos }) {
  const pages = [];
  const index = emptyNameIndex();
  const hiddenIdx = hiddenKeyIndex(hiddenGames);

  for (const game of backlogGames || []) {
    if (overlapsIndex(game, hiddenIdx)) continue;
    const hit = findIndexed(game, index);
    if (hit) {
      mergeBacklog(hit, game);
      indexPage(index, hit);
      continue;
    }
    const page = shellFromBacklog(game);
    if (!page.name_zh && !page.name_en && !page.display_name) continue;
    pages.push(page);
    indexPage(index, page);
  }

  for (const game of tierGames || []) {
    if (overlapsIndex(game, hiddenIdx)) continue;
    const hit = findIndexed(game, index);
    if (hit) {
      mergeTier(hit, game);
      indexPage(index, hit);
      continue;
    }
    const page = blankPage();
    page.name_zh = clean(game.name_zh).slice(0, 200);
    page.name_en = clean(game.name_en).slice(0, 200);
    page.display_name = page.name_zh || page.name_en;
    if (!page.display_name) continue;
    mergeTier(page, game);
    pages.push(page);
    indexPage(index, page);
  }

  attachVideos(pages, videos || []);
  for (const page of pages) {
    page.videos = publicVideos(page.videos);
    delete page.notes_en;
  }
  return assignSlugs(pages);
}

export function attachSlugs(rows, pages) {
  const index = emptyNameIndex();
  for (const page of pages || []) indexPage(index, page);
  for (const row of rows || []) {
    const hit = findIndexed(row, index);
    if (hit && hit.slug) row.slug = hit.slug;
    else delete row.slug;
  }
  return rows;
}

export function findPage(pages, slug) {
  const wanted = clean(slug).toLowerCase();
  if (!wanted || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(wanted)) return null;
  return (pages || []).find((page) => page.slug === wanted) || null;
}

async function activePremiereId(env, nowMs) {
  const kv = env && (env.PREMIERE || env.PREMIERE_PREVIEW);
  if (!kv || typeof kv.get !== "function") return "";
  let raw = null;
  try {
    raw = await kv.get("premiere", { type: "json" });
  } catch {
    return "";
  }
  const card = premiereFromKv(raw, nowMs);
  return card && card.videoId ? card.videoId : "";
}

function withoutPremiere(pages, premiereId) {
  if (!premiereId) return pages;
  let changed = false;
  const next = pages.map((page) => {
    const videos = (page.videos || []).filter((video) => video.id !== premiereId);
    if (videos.length === (page.videos || []).length) return page;
    changed = true;
    return { ...page, videos };
  });
  return changed ? next : pages;
}

async function readOptionalCsv(url, fetchImpl) {
  if (!url || !isAllowedCsvUrl(url)) return { state: "unset", text: "" };
  try {
    return { state: "ok", text: await fetchAllowed(url, fetchImpl) };
  } catch {
    return { state: "down", text: "" };
  }
}

function catalogCacheKey(raw) {
  return "https://playwhaly.com/internal/game-catalog/" + raw;
}

async function digestKey(raw) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(raw || "")));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function rememberCatalog(key, pages, hiddenGames) {
  memoryCache = { at: Date.now(), key, pages, hiddenGames };
}

async function readSharedCatalog(key, catalogCache) {
  if (catalogCache && typeof catalogCache.get === "function") {
    try {
      const hit = await catalogCache.get(key);
      if (hit && Array.isArray(hit.pages)) return hit;
    } catch {
      return null;
    }
    return null;
  }
  try {
    if (typeof caches === "undefined" || !caches.default) return null;
    const hashed = await digestKey(key);
    const hit = await caches.default.match(catalogCacheKey(hashed));
    if (!hit) return null;
    const data = await hit.json();
    if (!data || !Array.isArray(data.pages)) return null;
    return { pages: data.pages, hiddenGames: Array.isArray(data.hiddenGames) ? data.hiddenGames : [] };
  } catch {
    return null;
  }
}

async function writeSharedCatalog(key, pages, hiddenGames, catalogCache) {
  const payload = { pages, hiddenGames: hiddenGames || [] };
  if (catalogCache && typeof catalogCache.set === "function") {
    try { await catalogCache.set(key, payload); } catch { /* cache is optional */ }
    return;
  }
  try {
    if (typeof caches === "undefined" || !caches.default) return;
    const hashed = await digestKey(key);
    await caches.default.put(catalogCacheKey(hashed), new Response(JSON.stringify(payload), {
      headers: {
        "content-type": "application/json",
        "cache-control": "public, max-age=" + Math.round(CACHE_MS / 1000),
      },
    }));
  } catch {
    // A cache write must not fail the page.
  }
}

export async function loadGamePages(fetchImpl, options) {
  const opts = options || {};
  const backlogUrl = opts.backlogUrl || "";
  const tierUrl = opts.tierUrl || "";
  const uploadedUrl = opts.uploadedUrl || "";
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const key = backlogUrl + "\n" + tierUrl + "\n" + uploadedUrl;
  const fetchFn = fetchImpl || fetch;
  let pages = null;
  let hiddenGames = [];
  if (!opts.fresh && memoryCache.pages && memoryCache.key === key && Date.now() - memoryCache.at < CACHE_MS) {
    pages = memoryCache.pages;
    hiddenGames = memoryCache.hiddenGames || [];
  } else if (!opts.fresh) {
    const cached = await readSharedCatalog(key, opts.catalogCache);
    if (cached) {
      pages = cached.pages;
      hiddenGames = cached.hiddenGames || [];
      rememberCatalog(key, pages, hiddenGames);
    }
  }
  if (!pages) {
    const backlog = await readOptionalCsv(backlogUrl, fetchFn);
    // A set backlog URL that we cannot read also means we cannot see which rows are private.
    if (backlog.state === "down") return { ok: false, reason: "unreachable", pages: [] };
    let backlogGames = [];
    if (backlog.state === "ok") {
      const parsed = readBacklogCsv(backlog.text);
      backlogGames = parsed.games;
      hiddenGames = parsed.hidden;
    }
    const tier = await readOptionalCsv(tierUrl, fetchFn);
    const tierGames = tier.state === "ok" ? tierGamesFromCsv(tier.text) : [];
    const uploaded = await readOptionalCsv(uploadedUrl, fetchFn);
    const videos = uploaded.state === "ok" ? videosFromCsv(uploaded.text, nowMs) : [];
    pages = buildGamePages({ backlogGames, hiddenGames, tierGames, videos });
    if (!opts.fresh) {
      rememberCatalog(key, pages, hiddenGames);
      await writeSharedCatalog(key, pages, hiddenGames, opts.catalogCache);
    }
  }
  const premiereId = await activePremiereId(opts.env, nowMs);
  return { ok: true, reason: "ok", pages: withoutPremiere(pages, premiereId), hiddenGames };
}

export function resetGameCache() {
  memoryCache = { at: 0, key: "", pages: null, hiddenGames: [] };
}

function xml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// A /game page is thin when it adds nothing beyond the backlog row: no public
// video, no tier, no short note, no review text and no published review article.
// Thin pages get noindex,follow and are left out of the sitemap. A page leaves
// this state on its own the moment any of those exists, at the next render.
export function isThinGamePage(page, hasArticle) {
  if (!page) return false;
  if (hasArticle) return false;
  if (Array.isArray(page.videos) && page.videos.length) return false;
  if (page.tier) return false;
  if (String(page.notes_zh || "").trim()) return false;
  if (String(page.review || "").trim()) return false;
  return true;
}

export function renderSitemap(pages, reviewSlugs) {
  const blocks = STATIC_URLS.map(([loc, freq]) =>
    "  <url>\n    <loc>" + xml(loc) + "</loc>\n    <changefreq>" + freq + "</changefreq>\n  </url>");
  const reviewed = new Set((reviewSlugs || []).map((slug) => String(slug || "")).filter(Boolean));
  const games = (pages || []).slice().sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
  for (const page of games) {
    if (!page.slug) continue;
    if (isThinGamePage(page, reviewed.has(page.slug))) continue;
    let lastmod = "";
    for (const video of page.videos || []) {
      if (video.date && video.date > lastmod) lastmod = video.date;
    }
    blocks.push(
      "  <url>\n    <loc>" + xml(SITE + "/game/" + page.slug) + "</loc>\n" +
      (lastmod ? "    <lastmod>" + lastmod + "</lastmod>\n" : "") +
      "    <changefreq>weekly</changefreq>\n  </url>"
    );
  }
  const reviews = (reviewSlugs || []).map((slug) => String(slug || "")).filter(Boolean);
  reviews.sort();
  const seen = new Set();
  for (const slug of reviews) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    blocks.push(
      "  <url>\n    <loc>" + xml(SITE + "/reviews/" + slug) + "</loc>\n    <changefreq>weekly</changefreq>\n  </url>"
    );
  }
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
    "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" +
    blocks.join("\n") + "\n</urlset>\n";
}

export const GAME_SITE = SITE;
