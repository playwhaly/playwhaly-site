// Server-side pre-render for the hub pages that used to be empty shells until
// their JS ran: /tier /backlog /free /blog /amiao /spin.
//
// Each hub is still the static public/<name>.html. A Pages Function (functions/<name>.js)
// fetches that asset with context.next(), asks the same loaders the /api/* routes use
// for the same data, and swaps the "loading" placeholder for real markup. The markup
// mirrors what public/<name>.js builds, so the client script simply replaces it with
// identical content and filtering, paging and year switching keep working.
// Nothing here is a second data source: if a loader fails, the static file is served as is.
import { onRequest as tierApi } from "../api/tier.js";
import { onRequest as backlogApi } from "../api/backlog.js";
import { onRequest as freeApi } from "../api/free-games.js";
import { onRequest as amiaoApi } from "../api/amiao.js";
import {
  loadBlogDocument, sortPosts, postSlug, displayTitle, dateRangeLine, weekLabelOf,
  weekShortLabel, formatDateZh, heroOf, esc,
} from "./blog.js";
import { renderEntry, newestFirst } from "../../public/amiao-history.js";

// ---- shared helpers (ports of public/games-util.js) -------------------------------------
const ALLOWED_PLATFORMS = ["PC (Windows)", "Sony PlayStation 4", "Sony PlayStation 5", "Nintendo Switch"];
const PLATFORM_ALIASES = {
  "pc (windows)": ["pc", "windows", "pc (windows)", "steam", "gog", "epic", "epic games", "epic games store",
    "amazon", "amazon games", "ubisoft connect", "uplay", "battle.net", "ea app", "origin", "itch.io",
    "microsoft store", "xbox (pc)", "humble", "rockstar games launcher"],
  "sony playstation 4": ["ps4", "playstation 4", "sony playstation 4"],
  "sony playstation 5": ["ps5", "playstation 5", "sony playstation 5"],
  "nintendo switch": ["nintendo switch", "switch"],
};
const GENRE_ZH = {
  "Adventure": "冒險", "Indie": "獨立", "Role-playing (RPG)": "角色扮演", "RPG": "角色扮演", "Strategy": "策略",
  "Simulator": "模擬", "Puzzle": "解謎", "Shooter": "射擊", "Platform": "平台動作", "Arcade": "街機",
  "Hack and slash/Beat 'em up": "動作砍殺", "Turn-based strategy (TBS)": "回合策略", "Tactical": "戰術",
  "Point-and-click": "點選冒險", "Fighting": "格鬥", "Sport": "運動", "Sports": "運動",
  "Real Time Strategy (RTS)": "即時戰略", "Racing": "競速", "Card & Board Game": "卡牌桌遊",
  "Visual Novel": "視覺小說", "Music": "音樂", "Pinball": "彈珠台", "Quiz/Trivia": "問答", "Quiz": "問答",
  "Trivia": "問答", "Hack and slash": "砍殺動作", "Beat 'em up": "清版動作", "MOBA": "多人對戰", "Casual": "休閒",
};
const STATUS_MAP = {
  completed: "已完成", done: "已完成", finished: "已完成", "已完成": "已完成",
  playing: "遊玩中", "in progress": "遊玩中", "in-progress": "遊玩中", "遊玩中": "遊玩中",
  planned: "未玩", backlog: "未玩", todo: "未玩", unplayed: "未玩", "未玩": "未玩",
  played: "遊玩過", "played before": "遊玩過", "遊玩過": "遊玩過",
  dropped: "放棄", abandoned: "放棄", "放棄": "放棄",
};
const fmtInt = (n) => Number(n || 0).toLocaleString("zh-Hant");
const str = (v) => String(v == null ? "" : v);
const norm = (v) => str(v).trim().toLowerCase().replace(/\s+/g, " ");

export function statusLabel(s) {
  const v = str(s).trim();
  return STATUS_MAP[v] || STATUS_MAP[v.toLowerCase()] || v || "未玩";
}
function statusChip(status) {
  const label = statusLabel(status);
  const cls = label === "已完成" ? "status-done" : label === "遊玩中" ? "status-play"
    : label === "遊玩過" ? "status-played" : label === "放棄" ? "status-dropped" : "status-todo";
  return '<span class="status-chip ' + cls + '">' + esc(label) + "</span>";
}
function splitGenres(raw) {
  return str(raw).split(/[,、;/]+/).map((s) => s.trim()).filter(Boolean).slice(0, 4);
}
function genresLabel(raw) {
  const out = [];
  for (const en of splitGenres(raw)) {
    const zh = GENRE_ZH[en] || en;
    if (!out.includes(zh)) out.push(zh);
  }
  return out.join("、") || "—";
}
function hasAllowedPlatform(raw) {
  const mine = str(raw).split(/[·•|,;/]+/).map(norm).filter(Boolean);
  if (!mine.length) return false;
  return ALLOWED_PLATFORMS.some((allowed) => {
    const aliases = PLATFORM_ALIASES[norm(allowed)] || [allowed];
    return mine.some((p) => aliases.includes(p));
  });
}
function fullName(g) {
  const zh = str(g.name_zh).trim(), en = str(g.name_en).trim();
  return zh && en ? zh + " " + en : g.display_name || en || zh || "";
}
function displayName(g) {
  const zh = str(g.name_zh).trim(), en = str(g.name_en).trim();
  if (zh && en) return '<span class="gn"><span class="gz">' + esc(zh) + '</span> <span class="ge">' + esc(en) + "</span></span>";
  return '<span class="gn"><span class="gz">' + esc(g.display_name || en || zh) + "</span></span>";
}
function gameHref(g) {
  const slug = str(g && g.slug).trim();
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 200 ? "/game/" + slug : "";
}
function linkedName(g) {
  const href = gameHref(g);
  return href ? '<a class="game-link" href="' + esc(href) + '">' + displayName(g) + "</a>" : displayName(g);
}
const collator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });
function sortByAdded(list) {
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "");
  return list.slice().sort((a, b) => {
    const da = day(a.added_date), db = day(b.added_date);
    if (da !== db) return !da ? 1 : !db ? -1 : da < db ? 1 : -1;
    return collator.compare(fullName(a), fullName(b));
  });
}

async function apiJson(handler, context, path) {
  const url = new URL(path, context.request.url);
  const res = await handler({
    ...context,
    request: new Request(url.href, { method: "GET", headers: { accept: "application/json" } }),
  });
  if (!res || !res.ok) return null;
  return res.json();
}

// Replace the first match of `pattern`; leave the page untouched if the placeholder moved.
// `replacement` is a string (inserted literally) or a function of the regex groups.
function swap(html, pattern, replacement) {
  if (!pattern.test(html)) return html;
  return html.replace(pattern, typeof replacement === "function" ? (_m, ...g) => replacement(...g) : () => replacement);
}

// ---- /tier -------------------------------------------------------------------------------
const TIERS = ["S", "A", "B", "C", "D"];
const KIND_LABEL = { long: "看影片", live: "看直播", short: "看 Shorts" };

function steamAppId(g) {
  if (g && g.steam_appid) return str(g.steam_appid);
  const src = str(g && (g.sources || g.source)).toLowerCase();
  const id = str(g && g.store_game_id);
  return (src.includes("steam") || !src) && /^\d+$/.test(id) ? id : "";
}
const coverSrc = (g) => g.cover || (steamAppId(g) ? "https://cdn.cloudflare.steamstatic.com/steam/apps/" + steamAppId(g) + "/header.jpg" : "");
const coverFallback = (g) => (steamAppId(g) ? "https://cdn.cloudflare.steamstatic.com/steam/apps/" + steamAppId(g) + "/library_600x900.jpg" : "");

function tierLinks(g) {
  const vids = Array.isArray(g.videos) ? g.videos : [];
  const parts = [];
  if (vids.length) {
    const first = vids[0];
    const kind = KIND_LABEL[first.type] || "看影片";
    parts.push('<a class="tier-link is-video" href="' + esc(first.url) + '" target="_blank" rel="noopener noreferrer" title="' +
      esc(first.title) + '" aria-label="' + esc(kind + "：" + (first.title || "")) + '"><span aria-hidden="true">▶</span> ' + esc(kind) + "</a>");
  }
  if (g.store_status === "delisted") {
    parts.push('<span class="tier-link is-delisted">' + esc(g.store_label || "已下架") + "</span>");
  } else if (g.store_url) {
    parts.push('<a class="tier-link" href="' + esc(g.store_url) + '" target="_blank" rel="noopener">' + esc(g.store_label || "在 Steam 看看") + "</a>");
  }
  let more = "";
  if (vids.length > 1) {
    more = '<details class="tier-more"><summary>還有 ' + (vids.length - 1) + " 部</summary><ul>" +
      vids.slice(1).map((v) => '<li><a href="' + esc(v.url) + '" target="_blank" rel="noopener"><span class="tier-kind">' +
        esc(KIND_LABEL[v.type] || "影片") + "</span>" + esc(v.title) + "</a></li>").join("") + "</ul></details>";
  }
  return !parts.length && !more ? "" : '<div class="tier-links">' + parts.join("") + "</div>" + more;
}

function tierCard(g) {
  const zh = str(g.name_zh).trim(), en = str(g.name_en).trim();
  let names = zh ? '<span class="gz">' + esc(zh) + '</span><span class="ge" lang="en">' + esc(en) + "</span>"
    : '<span class="gz" lang="en">' + esc(en) + "</span>";
  const href = gameHref(g);
  if (href) names = '<a class="game-link" href="' + esc(href) + '">' + names + "</a>";
  const hasCover = Boolean(g.steam_appid || g.cover);
  const cover = hasCover
    ? '<span class="tier-cover"><img src="' + esc(coverSrc(g)) + '" data-fb="' + esc(coverFallback(g)) +
      '" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=\'\'}else{this.parentNode.remove()}"' +
      ' width="460" height="215" alt="" loading="lazy" decoding="async"></span>' : "";
  const note = str(g.notes_zh).trim();
  return '<article class="tier-card' + (hasCover ? " has-cover" : "") + '">' + cover +
    '<div class="tier-body"><h3 class="tier-name">' + names + "</h3>" +
    (note ? '<p class="tier-note">' + esc(note) + "</p>" : "") + tierLinks(g) + "</div>" +
    '<span class="tier-badge t-' + g.tier.toLowerCase() + '" aria-label="' + g.tier + ' 級">' + g.tier + "</span></article>";
}

export function renderTier(html, data, search) {
  if (!data || !data.ok || !Array.isArray(data.years) || !data.years.length || !Array.isArray(data.games)) return html;
  const raw = new URLSearchParams(search || "").get("year");
  const asked = raw && /^\d{4}$/.test(raw) ? Number(raw) : 0;
  const year = data.years.includes(asked) ? asked : data.years[0];
  const counts = (data.stats && data.stats.byYear) || {};
  const pills = data.years.map((y) => '<button type="button" class="pill year-pill' + (y === year ? " is-on" : "") +
    '" data-year="' + y + '" aria-pressed="' + (y === year ? "true" : "false") + '">' + y +
    ' <span class="cnt">· ' + fmtInt(counts[y] || 0) + " 款</span></button>").join("");
  const list = data.games.filter((g) => g.year === year);
  const board = list.length ? TIERS.map((t) => {
    const rows = list.filter((g) => g.tier === t);
    if (!rows.length) return "";
    return '<section class="tier-row" aria-label="' + t + ' 級"><h2 class="tier-label t-' + t.toLowerCase() + '"><span>' + t +
      "</span><small>" + rows.length + ' 款</small></h2><div class="tier-cards">' + rows.map(tierCard).join("") + "</div></section>";
  }).join("") : '<div class="now-empty"><strong>還沒有分級</strong>這一年還沒有分級的遊戲。</div>';
  html = swap(html, /(<div class="year-switch" id="year-switch"[^>]*>)<\/div>/, (open) => open + pills + "</div>");
  return swap(html, /<section class="tier-board" id="tier-board" aria-live="polite" aria-busy="true">[\s\S]*?<\/section>\s*(?=<div class="spin-cta">)/,
    '<section class="tier-board" id="tier-board" aria-live="polite">' + board + "</section>\n\n  ");
}

// ---- /backlog and /spin ------------------------------------------------------------------
function backlogGames(data) {
  const src = data && data.ok && Array.isArray(data.games) ? data.games : [];
  return sortByAdded(src.filter((g) => hasAllowedPlatform(g.platform)));
}

export function renderBacklog(html, data) {
  const games = backlogGames(data);
  if (!games.length) return html;
  const count = (label) => games.filter((g) => statusLabel(g.status) === label).length;
  const showPlat = games.some((g) => str(g.platform).trim());
  const showGenre = games.some((g) => str(g.genre).trim());
  const rows = games.map((g) => {
    const plat = g.platform || "—", genre = genresLabel(g.genre);
    return '<tr><td class="col-name" title="' + esc(fullName(g)) + '">' + linkedName(g) + "</td>" +
      (showPlat ? '<td class="col-platform" title="' + esc(plat) + '">' + esc(plat) + "</td>" : "") +
      (showGenre ? '<td class="col-genre" title="' + esc(genre) + '">' + esc(genre) + "</td>" : "") +
      '<td class="col-status">' + statusChip(g.status) + "</td></tr>";
  }).join("");
  const cards = games.map((g) => '<article class="game-card" title="' + esc(fullName(g)) + '">' + linkedName(g) +
    '<div class="game-card-meta">' + (showPlat ? "<span>" + esc(g.platform || "—") + "</span>" : "") +
    (showGenre ? "<span>" + esc(genresLabel(g.genre)) + "</span>" : "") + statusChip(g.status) + "</div></article>").join("");
  const li = (g) => '<li><span class="dot-done" aria-hidden="true"></span><div>' + linkedName(g) + '</div><span class="plat">' +
    esc(g.platform || "") + "</span></li>";
  const playing = games.filter((g) => statusLabel(g.status) === "遊玩中");
  const recent = (Array.isArray(data.recentlyCompleted) ? data.recentlyCompleted : []).filter((g) => hasAllowedPlatform(g.platform));
  for (const [id, n] of [["stat-total", games.length], ["stat-done", count("已完成")], ["stat-play", count("遊玩中")], ["stat-todo", count("未玩")]]) {
    html = html.replace(new RegExp('(id="' + id + '">)…(<)'), (_m, a, b) => a + fmtInt(n) + b);
  }
  html = html.replace(' id="backlog-stats" aria-label="遊戲庫統計" aria-busy="true"', () => ' id="backlog-stats" aria-label="遊戲庫統計"');
  html = swap(html, /(<div id="now-playing">)\s*<div class="now-empty"><strong>讀取中<\/strong>[^<]*<\/div>\s*(<\/div>)/,
    (a, b) => a + (playing.length ? '<ul class="done-list">' + playing.map(li).join("") + "</ul>"
      : '<div class="now-empty"><strong>目前沒有正在玩的遊戲</strong>有開始玩的時候會出現在這裡。</div>') + b);
  html = swap(html, /\s*<div class="now-empty" id="recent-done-loading">[\s\S]*?<\/div>/, "");
  html = swap(html, /(<ul class="done-list" id="recent-done">)<\/ul>/, (a) => a + recent.map(li).join("") + "</ul>");
  html = swap(html, /<tr><td colspan="4">正在載入遊戲清單…<\/td><\/tr>/, rows);
  html = swap(html, /(<div class="game-cards" id="game-cards">)<\/div>/, (a) => a + cards + "</div>");
  html = swap(html, /(<p class="list-foot" id="list-foot" aria-live="polite">)<\/p>/,
    (a) => a + "顯示 " + fmtInt(games.length) + "／" + fmtInt(games.length) + " 款。</p>");
  if (!showPlat) html = html.replace(/ data-col="platform"/g, ' data-col="platform" hidden');
  if (!showGenre) html = html.replace(/ data-col="genre"/g, ' data-col="genre" hidden');
  return html;
}

export function renderSpin(html, data) {
  const games = backlogGames(data);
  if (!games.length) return html;
  const todo = games.filter((g) => statusLabel(g.status) === "未玩").length;
  return swap(html, /(<span class="filter-chip is-on" id="pool-count">)未玩 0 款(<\/span>)/, (a, b) => a + "未玩 " + todo + " 款" + b);
}

// ---- /free -------------------------------------------------------------------------------
const WD = "日一二三四五六";
function sgt(iso) {
  const t = Date.parse(iso);
  if (!iso || !isFinite(t)) return null;
  const d = new Date(t + 8 * 3600000);
  return { m: d.getUTCMonth() + 1, day: d.getUTCDate(), w: d.getUTCDay() };
}
const endsText = (iso) => { const p = sgt(iso); return p ? p.m + "月" + p.day + "日（" + WD.charAt(p.w) + "）截止" : ""; };
const startsText = (iso) => { const p = sgt(iso); return p ? p.m + "月" + p.day + "日（" + WD.charAt(p.w) + "）開始" : ""; };
const isDlc = (g) => str(g.kind || "game").toLowerCase() === "dlc";

function freeCard(raw, mode, i) {
  const g = { ...raw, cover: raw.cover || raw.image || "", title_zh: raw.title_zh || raw.title || "", storeLabel: raw.storeLabel || raw.platform || "" };
  const href = g.claimUrl || "";
  const official = Boolean(href) && !/gamerpower/i.test(href);
  const zh = str(g.title_zh).trim(), en = str(g.title_en).trim();
  const title = zh && en && zh !== en ? '<span class="gz">' + esc(zh) + '</span> <span class="ge">' + esc(en) + "</span>"
    : '<span class="gz">' + esc(zh || en) + "</span>";
  let kind = "";
  if (mode === "ended") kind = '<span class="free-kind">' + (isDlc(g) ? "道具" : "遊戲") + "</span>";
  else if (!isDlc(g) && str(g.kind).toLowerCase() === "bundle") kind = '<span class="free-kind">遊戲包</span>';
  const linked = mode === "current" && official;
  const eager = mode === "current" && !isDlc(g) && i < 3;
  const img = g.cover ? '<img src="' + esc(g.cover) + '" alt="" width="1280" height="720" loading="' + (eager ? "eager" : "lazy") + '" decoding="async">'
    : '<div class="free-cover-ph">' + esc(g.title_zh || g.title_en || "") + "</div>";
  const tags = '<span class="free-store">' + esc(g.storeLabel || g.platform || g.store) + "</span>" +
    (g.recommended ? '<span class="free-rec">威利推薦</span>' : "");
  const media = linked ? '<a class="free-media" href="' + esc(href) + '" target="_blank" rel="noopener" tabindex="-1">' + img + tags + "</a>"
    : '<div class="free-media">' + img + tags + "</div>";
  let mid;
  if (mode === "current") {
    mid = '<p class="free-left"' + (g.endsAt ? ' data-ends="' + esc(g.endsAt) + '"' : "") + ">限時免費</p>" +
      '<p class="free-until">' + esc(g.endsAt ? endsText(g.endsAt) : "截止時間未公布") + "</p>" +
      (official ? '<a class="btn btn-primary" href="' + esc(href) + '" target="_blank" rel="noopener">' + (isDlc(g) ? "前往領取" : "領取") + "</a>" : "");
  } else if (mode === "upcoming") {
    mid = '<p class="free-when">' + esc(startsText(g.startsAt)) + "</p>";
  } else {
    mid = '<p class="free-ended"><span class="free-ended-tag">已結束</span> ' + esc(endsText(g.endsAt || g.endedAt)) + "</p>";
  }
  return '<article class="free-card free-offer' + (mode === "current" ? " free-card-lg" : " is-dim") + (isDlc(g) ? " is-loot" : "") +
    '" data-store="' + esc(g.store || "") + '" data-kind="' + (isDlc(g) ? "dlc" : "game") + '">' + media +
    '<h3 class="free-title">' + title + kind + "</h3>" + mid + "</article>";
}

export function renderFree(html, data) {
  if (!data || typeof data !== "object") return html;
  const lists = { "free-now": [data.games, "current"], "free-upcoming": [data.upcoming, "upcoming"],
    "free-loot-now": [data.loot, "current"], "free-ended": [data.ended, "ended"] };
  let any = false;
  for (const [id, [list, mode]] of Object.entries(lists)) {
    if (!Array.isArray(list) || !list.length) continue;
    any = true;
    html = html.replace(new RegExp('(<div class="[^"]*" id="' + id + '">)</div>'),
      (_m, open) => open + list.map((g, i) => freeCard(g, mode, i)).join("") + "</div>");
  }
  if (!any) return html;
  const has = (k) => Array.isArray(data[k]) && data[k].length > 0;
  const unhide = (re) => { html = html.replace(re, (m) => m.replace(" hidden", "")); };
  if (has("upcoming")) unhide(/<div class="free-section" data-free-section="upcoming" hidden>/);
  if (has("loot")) unhide(/<details class="free-group free-loot" id="free-loot-group" hidden>/);
  if (has("ended")) unhide(/<section class="free-section free-ended-block" data-free-section="ended" hidden/);
  if (!has("games") && has("upcoming")) html = html.replace('<div class="free-section" data-free-section="current">', () => '<div class="free-section" data-free-section="current" hidden>');
  const total = has("games") ? data.games.length : 0;
  html = html.replace('<span class="free-group-count" id="free-games-count"></span>', () =>
    '<span class="free-group-count" id="free-games-count">' + (total ? "（" + total + "）" : "") + "</span>");
  return html;
}

// ---- /blog -------------------------------------------------------------------------------
function blogCard(post) {
  const slug = postSlug(post);
  if (!slug) return "";
  const title = displayTitle(post), range = dateRangeLine(post);
  const wt = typeof post.week_title === "string" ? post.week_title.trim() : "";
  const sub = wt && range && range !== title ? '<p class="blog-card-sub">' + esc(range) + "</p>" : "";
  const wk = weekShortLabel(weekLabelOf(post));
  const published = str(post.published || post.week_end);
  const zh = formatDateZh(published);
  const hero = heroOf(post);
  return '<a class="blog-card" href="/blog/' + esc(slug) + '">' +
    (hero.image ? '<span class="blog-card-cover"><img src="' + esc(hero.image) + '" alt="' + esc(hero.alt || title) + '" width="640" height="280"></span>'
      : '<span class="blog-card-cover blog-card-cover--empty"></span>') +
    '<span class="blog-card-body">' + (post.list_badge ? '<p class="blog-card-badge">' + esc(post.list_badge) + "</p>" : "") +
    (zh ? '<p class="blog-card-date"><time datetime="' + esc(published) + '">' + esc(zh) + "</time></p>" : "") +
    (wk ? '<p class="blog-card-week">' + esc(wk) + "</p>" : "") + "<h2>" + esc(title) + "</h2>" + sub +
    (post.summary ? "<p>" + esc(post.summary) + "</p>" : "") + "</span></a>";
}

export function renderBlog(html, doc) {
  const posts = sortPosts(doc && doc.posts).filter((p) => postSlug(p));
  if (!posts.length) return html;
  html = swap(html, /<div class="blog-list" id="blog-list" hidden><\/div>/, '<div class="blog-list" id="blog-list">' + posts.map(blogCard).join("") + "</div>");
  return swap(html, /<p class="blog-empty" id="blog-empty">[^<]*<\/p>/, '<p class="blog-empty" id="blog-empty" hidden></p>');
}

// ---- /amiao ------------------------------------------------------------------------------
export function renderAmiao(html, data) {
  const versions = newestFirst(data && Array.isArray(data.versions) ? data.versions : []).filter((e) => e && e.version);
  if (!versions.length) return html;
  html = swap(html, /<p class="amiao-hist-status" id="amiao-hist-status">讀取中<\/p>/, '<p class="amiao-hist-status" id="amiao-hist-status" hidden></p>');
  return swap(html, /<ol class="amiao-timeline" id="amiao-timeline" hidden><\/ol>/,
    '<ol class="amiao-timeline" id="amiao-timeline">' + versions.map(renderEntry).join("") + "</ol>");
}

// ---- wiring ------------------------------------------------------------------------------
const HUBS = {
  tier: (ctx, html, url) => apiJson(tierApi, ctx, "/api/tier").then((d) => renderTier(html, d, url.search)),
  backlog: (ctx, html) => apiJson(backlogApi, ctx, "/api/backlog").then((d) => renderBacklog(html, d)),
  spin: (ctx, html) => apiJson(backlogApi, ctx, "/api/backlog").then((d) => renderSpin(html, d)),
  free: (ctx, html) => apiJson(freeApi, ctx, "/api/free-games").then((d) => renderFree(html, d)),
  blog: (ctx, html) => loadBlogDocument(ctx).then((d) => renderBlog(html, d)),
  amiao: (ctx, html) => apiJson(amiaoApi, ctx, "/api/amiao").then((d) => renderAmiao(html, d)),
};

export async function serveHub(context, name) {
  const method = context.request.method;
  const res = await context.next();
  const type = res.headers.get("content-type") || "";
  if ((method !== "GET" && method !== "HEAD") || res.status !== 200 || !type.includes("text/html")) return res;
  try {
    const html = await res.text();
    const out = await HUBS[name](context, html, new URL(context.request.url));
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    headers.delete("etag");
    return new Response(method === "HEAD" ? null : out, { status: 200, headers });
  } catch {
    // Any failure leaves the plain static page, which still works through its own script.
    return context.next();
  }
}
