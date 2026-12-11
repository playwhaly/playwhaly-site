// Server-rendered /game/<slug> HTML. Public fields only. The publish day on a
// video is the sheet's public date (YYYY-MM-DD), never a YouTube upload time.
import { GAME_SITE, isThinGamePage } from "./game-catalog.js";
import { siteNav } from "./site-nav.js";
import { asset, GOOGLE_FONTS_HEAD } from "./assets.js";
import { renderReviewArticle, mergeReviewCards, cardHref, cardExcerpt, reviewThumbHtml } from "./reviews.js";

const PAW_SVG = '<svg fill="#6470C8" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="6.2" ry="5"/><circle cx="4.8" cy="8.6" r="2.15"/><circle cx="9" cy="5.8" r="2.35"/><circle cx="15.2" cy="5.8" r="2.35"/><circle cx="19.2" cy="8.6" r="2.15"/></svg>';

const GENRE_ZH = {
  Adventure: "冒險",
  Indie: "獨立",
  "Role-playing (RPG)": "角色扮演",
  RPG: "角色扮演",
  Strategy: "策略",
  Simulator: "模擬",
  Puzzle: "解謎",
  Shooter: "射擊",
  Platform: "平台動作",
  Arcade: "街機",
  "Hack and slash/Beat 'em up": "動作砍殺",
  "Turn-based strategy (TBS)": "回合策略",
  Tactical: "戰術",
  "Point-and-click": "點選冒險",
  Fighting: "格鬥",
  Sport: "運動",
  Sports: "運動",
  "Real Time Strategy (RTS)": "即時戰略",
  Racing: "競速",
  "Card & Board Game": "卡牌桌遊",
  "Visual Novel": "視覺小說",
  Music: "音樂",
  Pinball: "彈珠台",
  "Quiz/Trivia": "問答",
  Quiz: "問答",
  Trivia: "問答",
  "Hack and slash": "砍殺動作",
  "Beat 'em up": "清版動作",
  MOBA: "多人對戰",
  Casual: "休閒",
};

const KIND_LABEL = { long: "影片", live: "直播", short: "Shorts" };

export function esc(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function pageOrigin(requestUrl) {
  try {
    const url = new URL(requestUrl);
    const host = url.hostname.toLowerCase();
    if (host === "playwhaly.com" || host === "www.playwhaly.com") return GAME_SITE;
    return url.origin;
  } catch {
    return GAME_SITE;
  }
}

function formatDayZh(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  return Number(m[1]) + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
}

function genreLabel(raw) {
  const out = [];
  const seen = new Set();
  for (const part of String(raw || "").split(/[,、;/]+/)) {
    const bit = part.trim();
    if (!bit) continue;
    const zh = GENRE_ZH[bit] || bit;
    if (seen.has(zh)) continue;
    seen.add(zh);
    out.push(zh);
    if (out.length >= 4) break;
  }
  return out.join("、");
}

function gameName(page) {
  return (page.name_zh || page.name_en || page.display_name || "這款遊戲").trim();
}

export function documentTitle(page) {
  const zh = (page.name_zh || "").trim();
  const en = (page.name_en || "").trim();
  let main = zh && en && zh !== en ? zh + " " + en : (zh || en || page.display_name || "遊戲");
  if ((main + "｜威利 Whaly").length > 70 && zh) main = zh;
  return main + "｜威利 Whaly";
}

function summary(page) {
  const quoted = "《" + gameName(page) + "》";
  const bits = [];
  if (page.status) bits.push("目前是" + page.status);
  if (page.tier) bits.push("威利給它 " + page.tier + " 級");
  const count = Array.isArray(page.videos) ? page.videos.length : 0;
  if (count) bits.push("有 " + count + " 部公開影片");
  if (!page.status && page.tier) {
    let text = quoted + "是威利玩過、有留下分級的遊戲，" + page.tier + " 級。";
    if (count) text += "這裡有 " + count + " 部公開影片。";
    return text;
  }
  let text = quoted + "在威利的遊戲清單裡";
  text += bits.length ? "，" + bits.join("，") + "。" : "。";
  return text;
}

export function metaDescription(page) {
  let text = summary(page);
  const note = String(page.notes_zh || "").replace(/\s+/g, " ").trim();
  if (note && text.length < 120) text += note.slice(0, 80);
  return text.slice(0, 180);
}

function statusChip(status) {
  if (!status) return "";
  const cls = status === "已完成" ? "status-done"
    : status === "遊玩中" ? "status-play"
    : status === "遊玩過" ? "status-played"
    : status === "放棄" ? "status-dropped"
    : "status-todo";
  return '<span class="status-chip ' + cls + '">' + esc(status) + "</span>";
}

function headingHtml(page) {
  const zh = (page.name_zh || "").trim();
  const en = (page.name_en || "").trim();
  if (zh && en && zh !== en) {
    return '<span class="gz">' + esc(zh) + '</span> <span class="ge" lang="en">' + esc(en) + "</span>";
  }
  const only = zh || en || page.display_name || "遊戲";
  const lang = zh ? "" : ' lang="en"';
  return '<span class="gz"' + lang + ">" + esc(only) + "</span>";
}

function ogImage(page, origin) {
  const video = (page.videos || []).find((item) => item.id);
  if (video) {
    return {
      url: "https://i.ytimg.com/vi/" + video.id + "/maxresdefault.jpg",
      width: "1280",
      height: "720",
      alt: video.title || gameName(page),
    };
  }
  return {
    url: origin + "/og-image-1200x630.png",
    width: "1200",
    height: "630",
    alt: "威利 Whaly",
  };
}

function jsonText(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function jsonLd(page, canonical, origin) {
  const name = gameName(page);
  const description = metaDescription(page);
  const game = {
    "@type": "VideoGame",
    "@id": canonical,
    name,
    url: canonical,
    description,
    inLanguage: "zh-Hant",
  };
  if (page.name_en && page.name_en !== name) game.alternateName = page.name_en;
  if (page.platform) game.gamePlatform = page.platform;
  const genre = genreLabel(page.genre);
  if (genre) game.genre = genre;
  const image = ogImage(page, origin);
  if (image.url.includes("i.ytimg.com") || page.cover) game.image = page.cover || image.url;
  const graph = [game];
  for (const video of page.videos || []) {
    if (!video.id || !video.url) continue;
    const node = {
      "@type": "VideoObject",
      name: video.title || name,
      description: video.title || description,
      url: video.url,
      embedUrl: "https://www.youtube.com/embed/" + video.id,
      thumbnailUrl: "https://i.ytimg.com/vi/" + video.id + "/hqdefault.jpg",
      about: { "@id": canonical },
      publisher: { "@type": "Organization", name: "威利 Whaly", url: GAME_SITE + "/" },
    };
    if (video.date) node.datePublished = video.date;
    graph.push(node);
  }
  const article = page.article;
  const review = article && article.verdict
    ? article.verdict
    : String((article && article.body_md) || page.review || "").trim();
  if (review) {
    graph.push({
      "@type": "Review",
      author: { "@type": "Person", name: "威利 Whaly" },
      inLanguage: "zh-Hant",
      reviewBody: review,
      itemReviewed: { "@id": canonical },
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

function videosHtml(page) {
  const videos = page.videos || [];
  if (!videos.length) {
    return '<section class="game-videos-block" aria-labelledby="game-videos-title">' +
      '<h2 id="game-videos-title">公開影片</h2>' +
      '<div class="now-empty"><strong>還沒有公開影片</strong>這款目前還沒有公開影片，之後有了會出現在這裡。</div>' +
      "</section>";
  }
  const cards = videos.map((video) => {
    const kind = KIND_LABEL[video.type] || "影片";
    const when = formatDayZh(video.date);
    const time = when ? '<time datetime="' + esc(video.date) + '">公開於 ' + esc(when) + "</time>" : "";
    const thumb = "https://i.ytimg.com/vi/" + video.id + "/hqdefault.jpg";
    const alt = video.title || gameName(page);
    return '<a class="game-video" href="' + esc(video.url) + '" target="_blank" rel="noopener noreferrer">' +
      '<img src="' + esc(thumb) + '" alt="' + esc(alt) + '" width="480" height="270" loading="lazy" decoding="async">' +
      '<span class="game-video-body"><span class="game-kind">' + esc(kind) + "</span>" +
      "<h3>" + esc(video.title || kind) + "</h3>" + time + "</span></a>";
  }).join("");
  return '<section class="game-videos-block" aria-labelledby="game-videos-title">' +
    '<h2 id="game-videos-title">公開影片</h2>' +
    '<div class="game-videos">' + cards + "</div></section>";
}

export function renderGamePage(page, origin, article) {
  if (article) page = Object.assign({}, page, { article });
  const title = documentTitle(page);
  const description = metaDescription(page);
  const canonical = origin + "/game/" + page.slug;
  const image = ogImage(page, origin);
  // Thin pages stay reachable (and follow-able) but are kept out of the index.
  const robots = isThinGamePage(page, Boolean(article || page.article))
    ? '\n<meta name="robots" content="noindex,follow">' : "";
  const facts = [];
  const chip = statusChip(page.status);
  if (chip) facts.push(chip);
  if (page.tier && /^[SABCD]$/.test(page.tier)) {
    const year = page.year ? "?year=" + page.year : "";
    facts.push('<a class="game-tier t-' + page.tier.toLowerCase() + '" href="/tier' + year + '">' + esc(page.tier) + " 級</a>");
  }
  if (page.platform) facts.push('<span class="game-meta">' + esc(page.platform) + "</span>");
  const genre = genreLabel(page.genre);
  if (genre) facts.push('<span class="game-meta">' + esc(genre) + "</span>");
  const released = formatDayZh(page.release_day);
  if (released) facts.push('<span class="game-meta">' + esc(released) + "發行</span>");
  const done = formatDayZh(page.completed_day);
  if (done && page.status === "已完成") facts.push('<span class="game-meta">' + esc(done) + "完成</span>");

  const full = article || page.article || null;
  const cover = (!full && page.cover)
    ? '<img class="game-cover" src="' + esc(page.cover) + '" alt="' + esc(gameName(page)) + ' 封面" width="460" height="215" loading="lazy" decoding="async">'
    : "";
  const note = page.notes_zh
    ? '<section class="game-note" aria-label="短評"><p class="eyebrow">短評</p><p>' + esc(page.notes_zh) + "</p></section>"
    : "";
  const reviewText = String(page.review || "").trim();
  let review = "";
  if (full) {
    review = '<section class="game-review-full" aria-label="評測">' +
      '<p class="eyebrow">評測</p>' +
      renderReviewArticle(full, {
        blockedIds: page.blockedVideoIds,
        cover: page.cover,
        coverAlt: gameName(page) + " 封面",
        asideLink: { href: "/reviews/" + full.slug, label: "看完整評測頁" },
      }) +
      "</section>";
  } else if (reviewText) {
    review = '<section class="game-note" aria-label="評測"><p class="eyebrow">評測</p><p class="game-review">' + esc(reviewText) + "</p></section>";
  }
  let store = "";
  if (page.store_status === "delisted") {
    store = '<p class="game-store"><span class="tier-link is-delisted">已下架</span></p>';
  } else if (page.store_url) {
    store = '<p class="game-store"><a class="btn btn-primary" href="' + esc(page.store_url) + '" target="_blank" rel="noopener noreferrer">' +
      esc(page.store_label || "在商店看看") + "</a></p>";
  }

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="theme-color" content="#FFF7EE">
<meta name="description" content="${esc(description)}">${robots}
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="威利 Whaly">
<meta property="og:locale" content="zh_TW">
<meta property="og:image" content="${esc(image.url)}">
<meta property="og:image:width" content="${image.width}">
<meta property="og:image:height" content="${image.height}">
<meta property="og:image:alt" content="${esc(image.alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image.url)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${GOOGLE_FONTS_HEAD}
<link rel="stylesheet" href="${asset("/style.css")}">
<link rel="stylesheet" href="${asset("/pages.css")}">
<script type="application/ld+json">${jsonText(jsonLd(page, canonical, origin))}</script>
</head>
<body data-page="game">
<div class="wrap">
  <header>
    <div class="brand"><a href="/"><span class="dot">${PAW_SVG}</span>威利 Whaly</a></div>
    ${siteNav()}
  </header>

  <p class="blog-back"><a href="/backlog">← 回到遊戲清單</a></p>
  <div class="page-kicker game-kicker">
    <p class="eyebrow">遊戲</p>
    <h1>${headingHtml(page)}</h1>
    <p class="lede">${esc(summary(page))}</p>
    <div class="game-facts">${facts.join("")}</div>
  </div>
  ${cover}
  ${note}
  ${review}
  ${store}
  ${videosHtml(page)}

  <div class="spin-cta">
    <p>想看整份清單？玩過、在玩、還沒玩的都在這裡。</p>
    <a class="btn btn-primary" href="/backlog">回到遊戲清單 →</a>
  </div>

  <footer>
    <div>© 2026 威利 Whaly</div>
    <div class="foot-links">
      <a href="/reviews">評測</a>
      <a href="/blog">部落格</a>
      <a href="/amiao">阿喵成長史</a>
      <a href="/terms">服務條款 Terms</a>
      <a href="/privacy">隱私權政策 Privacy</a>
      <a href="mailto:hi@playwhaly.com">hi@playwhaly.com</a>
    </div>
  </footer>
</div>
<aside id="amiao-corner" hidden></aside>
<script src="${asset("/nav-more.js")}" defer></script>
<script src="${asset("/analytics.js")}" defer></script>
<script src="${asset("/amiao.js")}" defer></script>
</body>
</html>
`;
}

export function renderUnavailable() {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>暫時讀不到這款遊戲｜威利 Whaly</title>
<meta name="theme-color" content="#FFF7EE">
<meta name="description" content="暫時讀不到遊戲清單，請稍後再試。">
<meta name="robots" content="noindex">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="${asset("/style.css")}">
<link rel="stylesheet" href="${asset("/pages.css")}">
</head>
<body data-page="game">
<div class="wrap">
  <header>
    <div class="brand"><a href="/"><span class="dot">${PAW_SVG}</span>威利 Whaly</a></div>
  </header>
  <div class="page-kicker">
    <p class="eyebrow">遊戲</p>
    <h1>暫時讀不到</h1>
    <p class="lede">暫時讀不到遊戲清單，請稍後再試～</p>
  </div>
  <p class="blog-back"><a href="/backlog">← 回到遊戲清單</a></p>
</div>
</body>
</html>
`;
}

function reviewExcerpt(text) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (flat.length <= 80) return flat;
  return flat.slice(0, 80) + "…";
}

export function renderReviewsPage(pages, origin, unavailable, articles) {
  const rows = unavailable ? mergeReviewCards([], articles) : mergeReviewCards(pages, articles);
  const canonical = origin + "/reviews";
  const description = "威利寫過的遊戲評測。";
  let body;
  if (unavailable && !rows.length) {
    body = '<div class="now-empty"><strong>暫時讀不到</strong>暫時讀不到評測，請稍後再試～</div>';
  } else if (!rows.length) {
    body = '<div class="now-empty"><strong>還沒有評測</strong>有寫下來的時候會出現在這裡。</div>';
  } else {
    body = '<div class="review-list">' + rows.map((page) => {
      const zh = (page.name_zh || "").trim();
      const en = (page.name_en || "").trim();
      const title = zh && en && zh !== en
        ? esc(zh) + ' <span class="ge" lang="en">' + esc(en) + "</span>"
        : esc(zh || en || page.display_name || "遊戲");
      const tier = page.tier && /^[SABCD]$/.test(page.tier)
        ? '<span class="review-card-tier t-' + page.tier.toLowerCase() + '">' + esc(page.tier) + " 級</span>"
        : "";
      return '<a class="review-card" href="' + esc(cardHref(page)) + '">' + reviewThumbHtml(page) +
        '<span class="review-card-body"><h2>' + title + "</h2>" +
        tier + "<p>" + esc(cardExcerpt(page)) + "</p></span></a>";
    }).join("") + "</div>";
  }
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>評測｜威利 Whaly</title>
<meta name="theme-color" content="#FFF7EE">
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="評測｜威利 Whaly">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="威利 Whaly">
<meta property="og:image" content="${esc(origin + "/og-image-1200x630.png")}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="評測｜威利 Whaly">
<meta name="twitter:description" content="${esc(description)}">
<link rel="icon" href="/favicon.ico" sizes="any">
${GOOGLE_FONTS_HEAD}
<link rel="stylesheet" href="${asset("/style.css")}">
<link rel="stylesheet" href="${asset("/pages.css")}">
</head>
<body data-page="reviews">
<div class="wrap">
  <header>
    <div class="brand"><a href="/"><span class="dot">${PAW_SVG}</span>威利 Whaly</a></div>
    ${siteNav("/reviews")}
  </header>
  <div class="page-kicker">
    <p class="eyebrow">遊戲</p>
    <h1>評測</h1>
    <p class="lede">威利寫過的幾款，點進去看完整的。</p>
  </div>
  ${body}
  <footer>
    <div>© 2026 威利 Whaly</div>
    <div class="foot-links">
      <a href="/reviews">評測</a>
      <a href="/blog">部落格</a>
      <a href="/backlog">遊戲清單</a>
      <a href="mailto:hi@playwhaly.com">hi@playwhaly.com</a>
    </div>
  </footer>
</div>
<script src="${asset("/nav-more.js")}" defer></script>
<script src="${asset("/analytics.js")}" defer></script>
</body>
</html>
`;
}
