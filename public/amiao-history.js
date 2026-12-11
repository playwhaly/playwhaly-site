/* 阿喵 version timeline: prefer /api/amiao (KV AMIAO_HISTORY, key versions), else static JSON. */
const STATUS_LABEL = {
  released: "已推出",
  testing: "測試中",
  planned: "計畫中"
};

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isHttpUrl(u) {
  return /^https?:\/\//i.test(String(u || ""));
}

function isLocalPath(u) {
  return /^\/[^/]/.test(String(u || ""));
}

export function collectVideos(entry) {
  var list = [];
  var seen = Object.create(null);

  function add(url, title, published) {
    if (!isHttpUrl(url)) return;
    var key = String(url);
    if (seen[key]) return;
    seen[key] = true;
    list.push({
      url: String(url),
      title: title ? String(title) : "",
      published: published ? String(published) : ""
    });
  }

  var videos = entry && Array.isArray(entry.videos) ? entry.videos : [];
  for (var i = 0; i < videos.length; i++) {
    var item = videos[i];
    if (!item) continue;
    add(item.url, item.title, item.published);
  }
  if (!list.length && entry && isHttpUrl(entry.youtube_url)) {
    add(entry.youtube_url, "", "");
  }

  list.sort(function (a, b) {
    var pa = a.published || "";
    var pb = b.published || "";
    if (!pa && !pb) return 0;
    if (!pa) return 1;
    if (!pb) return -1;
    if (pa !== pb) return pa < pb ? 1 : -1;
    return 0;
  });
  return list;
}

export function videoMetaLabel(count) {
  if (count === 1) return "阿喵登場影片";
  if (count > 1) return "阿喵登場影片（" + count + "）";
  return "";
}

function videoItem(video) {
  var text = video.title ? video.title : "阿喵登場影片";
  return "<li><a href=\"" + esc(video.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(text) + "</a></li>";
}

export function videosBlock(entry) {
  var videos = collectVideos(entry);
  if (!videos.length) return { meta: "", list: "" };
  var meta = "<span class=\"amiao-ver-watch\">" + esc(videoMetaLabel(videos.length)) + "</span>";
  var visible = videos.length > 3 ? videos.slice(0, 3) : videos;
  var hidden = videos.length > 3 ? videos.slice(3) : [];
  var html = "<div class=\"amiao-ver-videos\"><ul class=\"amiao-ver-video-list\">" +
    visible.map(videoItem).join("") + "</ul>";
  if (hidden.length) {
    html += "<details class=\"amiao-ver-more\"><summary>更多影片</summary><ul class=\"amiao-ver-video-list\">" +
      hidden.map(videoItem).join("") + "</ul></details>";
  }
  html += "</div>";
  return { meta: meta, list: html };
}

function verKey(v) {
  return String(v || "").split(".").map(function (n) {
    var num = parseInt(n, 10);
    return String(Number.isFinite(num) ? num : 0).padStart(6, "0");
  }).join(".");
}

export function newestFirst(list) {
  var rank = { planned: 3, testing: 2, released: 1 };
  return list.slice().sort(function (a, b) {
    var ra = rank[(a && a.status) || ""] || 0;
    var rb = rank[(b && b.status) || ""] || 0;
    if (ra !== rb) return rb - ra;
    var ka = verKey(a && a.version);
    var kb = verKey(b && b.version);
    if (ka === kb) return 0;
    return ka < kb ? 1 : -1;
  });
}

function formatDate(iso) {
  if (!iso) return "";
  var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return m[1] + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
}

function changesList(entry) {
  var items = Array.isArray(entry.changes_zh) ? entry.changes_zh : [];
  if (!items.length) return "";
  return "<ul class=\"amiao-ver-changes\">" + items.map(function (line) {
    return "<li>" + esc(line) + "</li>";
  }).join("") + "</ul>";
}

function benchmarkBlock(entry) {
  var b = entry && entry.benchmark;
  if (!b || !b.notes) return "";
  return "<div class=\"amiao-ver-bench\"><p class=\"amiao-ver-bench-lab\">錄影時回話速度</p><p class=\"amiao-ver-bench-text\">" +
    esc(b.notes) + "</p></div>";
}

function originalNote(entry) {
  var ov = entry && entry.original_version;
  if (!ov) return "";
  return "<span class=\"amiao-ver-orig\">原本 " + esc(ov) + "</span>";
}

function avatarBlock(entry) {
  var img = entry && entry.avatar && entry.avatar.image;
  if (!isLocalPath(img) && !isHttpUrl(img)) return "";
  var alt = (entry.avatar && entry.avatar.alt) || "阿喵";
  return "<p class=\"amiao-ver-avatar\"><img src=\"" + esc(img) + "\" alt=\"" + esc(alt) + "\" width=\"120\" height=\"120\"></p>";
}

function creditBlock(entry) {
  var c = entry && entry.avatar_credit;
  if (!c || !c.text) return "";
  var note = c.note_zh ? esc(c.note_zh) + " " : "";
  if (isHttpUrl(c.url)) {
    return "<p class=\"amiao-ver-credit\">" + note +
      "<a href=\"" + esc(c.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(c.text) + "</a></p>";
  }
  return "<p class=\"amiao-ver-credit\">" + note + esc(c.text) + "</p>";
}

export function renderEntry(entry) {
  var status = (entry && entry.status) || "";
  var statusLabel = STATUS_LABEL[status] || status;
  var dateText = formatDate(entry && entry.date);
  var title = (entry && entry.title_zh) || "";
  var version = (entry && entry.version) || "";
  var vids = videosBlock(entry);
  var meta = [];
  if (dateText) meta.push("<time datetime=\"" + esc(entry.date) + "\">" + esc(dateText) + "</time>");
  else if (status === "planned") meta.push("<span>日期還沒定</span>");
  var orig = originalNote(entry);
  if (orig) meta.push(orig);
  else if (!dateText && status !== "planned") meta.push("<span>日期待補</span>");
  if (vids.meta) meta.push(vids.meta);

  return "<li class=\"amiao-ver amiao-ver--" + esc(status) + "\">" +
    "<div class=\"amiao-ver-top\">" +
      "<p class=\"amiao-ver-id\">" + esc(version) + "</p>" +
      (statusLabel ? "<span class=\"amiao-ver-status\">" + esc(statusLabel) + "</span>" : "") +
    "</div>" +
    (meta.length ? "<p class=\"amiao-ver-date\">" + meta.join(" ") + "</p>" : "") +
    (title ? "<h2 class=\"amiao-ver-title\">" + esc(title) + "</h2>" : "") +
    avatarBlock(entry) +
    changesList(entry) +
    creditBlock(entry) +
    benchmarkBlock(entry) +
    vids.list +
  "</li>";
}

function setStatus(text, isError) {
  var el = document.getElementById("amiao-hist-status");
  if (!el) return;
  if (!text) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = text;
  el.classList.toggle("is-error", !!isError);
}

function mount(data) {
  var list = document.getElementById("amiao-timeline");
  var raw = data && Array.isArray(data.versions) ? data.versions : [];
  var versions = newestFirst(raw).filter(function (entry) {
    return entry && entry.version;
  });
  if (!list) return;
  if (!versions.length) {
    setStatus("目前還沒有版本紀錄。", false);
    list.hidden = true;
    list.innerHTML = "";
    return;
  }
  list.innerHTML = versions.map(renderEntry).join("");
  list.hidden = false;
  setStatus("");
}

function load() {
  return fetch("/api/amiao")
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .catch(function () {
      return fetch("/data/amiao-versions.json").then(function (r) {
        return r.ok ? r.json() : Promise.reject();
      });
    });
}

if (typeof document !== "undefined" && document.getElementById("amiao-timeline")) {
  load()
    .then(mount)
    .catch(function () {
      setStatus("版本紀錄暫時讀不到，稍後再試試看～", true);
    });
}
