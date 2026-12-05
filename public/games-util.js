/* Shared helpers for /backlog and /spin. */
(function (root) {
  "use strict";

  var ALLOWED_PLATFORMS = [
    "PC (Windows)",
    "Sony PlayStation 4",
    "Sony PlayStation 5",
    "Nintendo Switch"
  ];

  // /backlog and /spin show (and filter on) at most this many genres per game.
  var MAX_GENRES = 4;

  var PLATFORM_ALIASES = {
    // The Public tab lists PC games by store (Steam, GOG, Epic, ...), so those all count as PC.
    "pc (windows)": ["pc", "windows", "pc (windows)", "steam", "gog", "epic", "epic games", "epic games store",
      "amazon", "amazon games", "ubisoft connect", "uplay", "battle.net", "ea app", "origin", "itch.io",
      "microsoft store", "xbox (pc)", "humble", "rockstar games launcher"],
    "sony playstation 4": ["ps4", "playstation 4", "sony playstation 4"],
    "sony playstation 5": ["ps5", "playstation 5", "sony playstation 5"],
    "nintendo switch": ["nintendo switch", "switch"]
  };

  var GENRE_ZH = {
    "Adventure": "冒險",
    "Indie": "獨立",
    "Role-playing (RPG)": "角色扮演",
    "RPG": "角色扮演",
    "Strategy": "策略",
    "Simulator": "模擬",
    "Puzzle": "解謎",
    "Shooter": "射擊",
    "Platform": "平台動作",
    "Arcade": "街機",
    "Hack and slash/Beat 'em up": "動作砍殺",
    "Turn-based strategy (TBS)": "回合策略",
    "Tactical": "戰術",
    "Point-and-click": "點選冒險",
    "Fighting": "格鬥",
    "Sport": "運動",
    "Sports": "運動",
    "Real Time Strategy (RTS)": "即時戰略",
    "Racing": "競速",
    "Card & Board Game": "卡牌桌遊",
    "Visual Novel": "視覺小說",
    "Music": "音樂",
    "Pinball": "彈珠台",
    "Quiz/Trivia": "問答",
    "Quiz": "問答",
    "Trivia": "問答",
    "Hack and slash": "砍殺動作",
    "Beat 'em up": "清版動作",
    "MOBA": "多人對戰",
    "Casual": "休閒"
  };

  var SHORT_ZH = {
    "戰神：諸神黃昏": "諸神黃昏",
    "進擊羔羊傳說": "進擊羔羊",
    "黑暗靈魂 3": "黑暗靈魂 III",
    "女神異聞錄 5 皇家版": "女神異聞錄 5",
    "鬼山魔音：擴散": "鬼山魔音",
    "最後生還者 二部曲": "最後生還者 2",
    "地平線：西域禁地 完全版": "西域禁地",
    "尼爾：自動人形": "尼爾：自動人形"
  };

  function splitGenres(raw) {
    return String(raw || "").split(/[,、;/]+/).map(function (s) { return s.trim(); }).filter(Boolean)
      .slice(0, MAX_GENRES);
  }
  function genreZh(en) { return GENRE_ZH[en] || en; }
  function genresLabel(raw) {
    var out = [];
    var seen = {};
    splitGenres(raw).forEach(function (en) {
      var zh = genreZh(en);
      if (!seen[zh]) {
        seen[zh] = true;
        out.push(zh);
      }
    });
    return out.join("、") || "—";
  }
  function platforms(raw) {
    return String(raw || "").split(/[·•|,;/]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function normalizePlatform(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }
  function hasAllowedPlatform(raw) {
    var gamePlatforms = platforms(raw).map(normalizePlatform);
    if (!gamePlatforms.length) return false;
    return ALLOWED_PLATFORMS.some(function (allowed) {
      var aliases = PLATFORM_ALIASES[normalizePlatform(allowed)] || [allowed];
      return gamePlatforms.some(function (gamePlatform) {
        return aliases.indexOf(gamePlatform) !== -1;
      });
    });
  }
  function hasPlatform(raw, selectedPlatform) {
    var gamePlatforms = platforms(raw).map(normalizePlatform);
    var aliases = PLATFORM_ALIASES[normalizePlatform(selectedPlatform)] || [normalizePlatform(selectedPlatform)];
    return gamePlatforms.some(function (gamePlatform) {
      return aliases.indexOf(gamePlatform) !== -1;
    });
  }
  function allowedPlatformLabel(raw) {
    var gamePlatforms = platforms(raw).map(normalizePlatform);
    return ALLOWED_PLATFORMS.find(function (allowed) {
      var aliases = PLATFORM_ALIASES[normalizePlatform(allowed)] || [allowed];
      return gamePlatforms.some(function (gamePlatform) {
        return aliases.indexOf(gamePlatform) !== -1;
      });
    }) || "";
  }
  function formatRelease(s) {
    if (!s) return "—";
    var t = String(s).trim();
    var m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + "年" + Number(m[2]) + "月" + Number(m[1]) + "日";
    m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return m[1] + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
    return t;
  }
  function fullName(g) {
    var zh = (g.name_zh || "").trim();
    var en = (g.name_en || "").trim();
    if (zh && en) return zh + " " + en;
    return g.display_name || en || zh || "";
  }
  function displayName(g) {
    var zh = (g.name_zh || "").trim();
    var en = (g.name_en || "").trim();
    if (zh && en) {
      return '<span class="gn"><span class="gz">' + esc(zh) + '</span> <span class="ge">' + esc(en) + "</span></span>";
    }
    return '<span class="gn"><span class="gz">' + esc(g.display_name || en || zh) + "</span></span>";
  }
  function gameHref(g) {
    var slug = String((g && g.slug) || "").trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 200) return "";
    return "/game/" + slug;
  }
  function linkedName(g) {
    var html = displayName(g);
    var href = gameHref(g);
    if (!href) return html;
    return '<a class="game-link" href="' + esc(href) + '">' + html + "</a>";
  }
  function shortName(g) {
    var zh = (g.name_zh || "").trim();
    var en = (g.name_en || g.display_name || "").trim();
    var s = zh || en;
    if (zh && SHORT_ZH[zh]) return SHORT_ZH[zh];
    s = s.replace(/[：:]\s*(導演剪輯版|導演版|最終剪輯版|皇家版|完全版|重製版|加強版|強化版).*$/, "");
    s = s.replace(/\s*(導演剪輯版|導演版|最終剪輯版|皇家版|完全版)$/, "");
    s = s.replace(/:\s*(Director'?s Cut|The Final Cut|Royal|Complete Edition|Remastered|Enhanced Edition).*$/i, "");
    s = s.replace(/\s+(Director'?s Cut|The Final Cut|Royal|Complete Edition)$/i, "");
    if (s.indexOf("：") !== -1 && s.length > 6) s = s.split("：").pop();
    return s.trim() || en;
  }
  function shortFontSize(label) {
    var n = Array.from(label).length;
    if (n <= 6) return 15;
    if (n <= 8) return 13.5;
    return 12;
  }
  function steamAppId(g) {
    if (g && g.steam_appid) return String(g.steam_appid);
    var src = String((g && (g.sources || g.source)) || "").toLowerCase();
    var id = String((g && g.store_game_id) || "");
    if ((src.indexOf("steam") !== -1 || !src) && /^\d+$/.test(id)) return id;
    return "";
  }
  function coverSrc(g) {
    if (g && g.cover) return g.cover;
    var id = steamAppId(g);
    if (id) return "https://cdn.cloudflare.steamstatic.com/steam/apps/" + id + "/header.jpg";
    return "";
  }
  function coverFallback(g) {
    var id = steamAppId(g);
    if (id) return "https://cdn.cloudflare.steamstatic.com/steam/apps/" + id + "/library_600x900.jpg";
    return "";
  }
  function storeUrl(g) {
    if (g && g.store_url) return g.store_url;
    var id = steamAppId(g);
    if (id) return "https://store.steampowered.com/app/" + id + "/";
    return "";
  }
  // Newest added first (added_date is YYYY-MM-DD), games with no date last, ties by name.
  var nameCollator = (typeof Intl !== "undefined" && Intl.Collator) ? new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" }) : null;
  function sortByAdded(list) {
    return (list || []).slice().sort(function (a, b) {
      var da = /^\d{4}-\d{2}-\d{2}$/.test(a.added_date || "") ? a.added_date : "";
      var db = /^\d{4}-\d{2}-\d{2}$/.test(b.added_date || "") ? b.added_date : "";
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return da < db ? 1 : -1;
      }
      var na = fullName(a), nb = fullName(b);
      return nameCollator ? nameCollator.compare(na, nb) : (na < nb ? -1 : na > nb ? 1 : 0);
    });
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function statusLabel(s) {
    var v = String(s || "").trim();
    var map = {
      completed: "已完成", done: "已完成", finished: "已完成", "已完成": "已完成",
      playing: "遊玩中", "in progress": "遊玩中", "in-progress": "遊玩中", "遊玩中": "遊玩中",
      planned: "未玩", backlog: "未玩", todo: "未玩", unplayed: "未玩", "未玩": "未玩",
      played: "遊玩過", "played before": "遊玩過", "遊玩過": "遊玩過",
      dropped: "放棄", abandoned: "放棄", "放棄": "放棄"
    };
    return map[v] || map[v.toLowerCase()] || v || "未玩";
  }
  function statusChip(status) {
    var label = statusLabel(status);
    var cls = label === "已完成" ? "status-done"
      : label === "遊玩中" ? "status-play"
      : label === "遊玩過" ? "status-played"
      : label === "放棄" ? "status-dropped"
      : "status-todo";
    return '<span class="status-chip ' + cls + '">' + esc(label) + "</span>";
  }
  function uniqueSorted(values) {
    return values.filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) {
      return String(a).localeCompare(String(b), "zh-Hant");
    });
  }
  function fillSelect(sel, values, allLabel) {
    var current = sel.value;
    sel.innerHTML = "";
    var all = document.createElement("option");
    all.value = "";
    all.textContent = allLabel;
    sel.appendChild(all);
    values.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v;
      o.textContent = v;
      sel.appendChild(o);
    });
    if (current) sel.value = current;
  }
  function formatInt(n) {
    return Number(n || 0).toLocaleString("zh-Hant");
  }

  var PAGE_SIZE = 50;
  function pageSlice(rows, page, size) {
    var list = Array.isArray(rows) ? rows : [];
    var pageSize = size || PAGE_SIZE;
    var pages = Math.max(1, Math.ceil(list.length / pageSize) || 1);
    var p = Math.min(pages, Math.max(1, page || 1));
    var start = (p - 1) * pageSize;
    var items = list.slice(start, start + pageSize);
    return {
      items: items,
      page: p,
      pageSize: pageSize,
      total: list.length,
      start: list.length ? start + 1 : 0,
      end: Math.min(start + items.length, list.length),
      pages: pages
    };
  }
  function keyOf(g) { return g.id || g.playnite_id || g.name_en || g.display_name || g.name_zh; }
  function loadBacklog() {
    return fetch("/api/backlog").then(function (r) { return r.json(); });
  }

  root.PWGames = {
    ALLOWED_PLATFORMS: ALLOWED_PLATFORMS,
    MAX_GENRES: MAX_GENRES,
    hasAllowedPlatform: hasAllowedPlatform,
    hasPlatform: hasPlatform,
    allowedPlatformLabel: allowedPlatformLabel,
    splitGenres: splitGenres,
    genreZh: genreZh,
    genresLabel: genresLabel,
    platforms: platforms,
    formatRelease: formatRelease,
    fullName: fullName,
    displayName: displayName,
    gameHref: gameHref,
    linkedName: linkedName,
    shortName: shortName,
    shortFontSize: shortFontSize,
    steamAppId: steamAppId,
    coverSrc: coverSrc,
    coverFallback: coverFallback,
    storeUrl: storeUrl,
    sortByAdded: sortByAdded,
    esc: esc,
    statusLabel: statusLabel,
    statusChip: statusChip,
    uniqueSorted: uniqueSorted,
    fillSelect: fillSelect,
    formatInt: formatInt,
    keyOf: keyOf,
    PAGE_SIZE: PAGE_SIZE,
    pageSlice: pageSlice,
    loadBacklog: loadBacklog
  };
})(window);
