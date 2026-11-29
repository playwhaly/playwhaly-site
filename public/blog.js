/* Weekly recap list: prefer /api/blog (KV BLOG_POSTS, key posts), else static JSON. */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isHttpsUrl(u) {
    return /^https:\/\//i.test(String(u || ""));
  }

  function isLocalPath(u) {
    return /^\/[^/]/.test(String(u || ""));
  }

  function isSafeAsset(u) {
    return isLocalPath(u) || isHttpsUrl(u);
  }

  function mdSlash(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    return m[2] + "/" + m[3];
  }

  function formatDateZh(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    return m[1] + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
  }

  function dateRangeLine(post) {
    var custom = post && typeof post.date_range === "string" ? post.date_range.trim() : "";
    if (custom) return custom;
    var start = mdSlash(post && post.week_start);
    var end = mdSlash(post && post.week_end);
    if (start && end) return "本週遊戲重點 " + start + "–" + end;
    return "本週遊戲重點";
  }

  function displayTitle(post) {
    var weekTitle = post && typeof post.week_title === "string" ? post.week_title.trim() : "";
    if (weekTitle) return weekTitle;
    return dateRangeLine(post);
  }

  function weekLabelOf(post) {
    var raw = post && typeof post.week_label === "string" ? post.week_label.trim() : "";
    return raw;
  }

  function weekShortLabel(label) {
    var text = String(label || "").trim();
    if (!text) return "";
    var m = text.match(/第\d+週/);
    return m ? m[0] : text;
  }

  function postSlug(post) {
    var raw = post && post.slug ? String(post.slug).trim() : "";
    if (/^recap-\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    var end = String((post && post.week_end) || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(end)) return "recap-" + end;
    return "";
  }

  function heroOf(post) {
    var hero = post && post.hero && typeof post.hero === "object" ? post.hero : {};
    var image = hero.image || (post && post.cover) || "";
    var alt = hero.alt || (post && post.cover_alt) || "";
    return {
      image: isSafeAsset(image) ? String(image) : "",
      alt: String(alt || "")
    };
  }

  function sortPosts(posts) {
    return (Array.isArray(posts) ? posts.slice() : []).sort(function (a, b) {
      var pa = String((a && (a.published || a.week_end)) || "");
      var pb = String((b && (b.published || b.week_end)) || "");
      if (pa !== pb) return pa < pb ? 1 : -1;
      var sa = postSlug(a);
      var sb = postSlug(b);
      if (sa !== sb) return sa < sb ? 1 : -1;
      return 0;
    });
  }

  function cardHtml(post) {
    var slug = postSlug(post);
    if (!slug) return "";
    var title = displayTitle(post);
    var range = dateRangeLine(post);
    var weekTitle = post && typeof post.week_title === "string" ? post.week_title.trim() : "";
    var sub = weekTitle && range && range !== title
      ? "<p class=\"blog-card-sub\">" + esc(range) + "</p>"
      : "";
    var weekShort = weekShortLabel(weekLabelOf(post));
    var weekPill = weekShort
      ? "<p class=\"blog-card-week\">" + esc(weekShort) + "</p>"
      : "";
    var published = String((post && post.published) || (post && post.week_end) || "");
    var publishedZh = formatDateZh(published);
    var dateHtml = publishedZh
      ? "<p class=\"blog-card-date\"><time datetime=\"" + esc(published) + "\">" + esc(publishedZh) + "</time></p>"
      : "";
    var hero = heroOf(post);
    var cover = hero.image
      ? "<span class=\"blog-card-cover\"><img src=\"" + esc(hero.image) + "\" alt=\"" + esc(hero.alt || title) + "\" width=\"640\" height=\"280\"></span>"
      : "<span class=\"blog-card-cover blog-card-cover--empty\"></span>";
    var badge = post && post.list_badge
      ? "<p class=\"blog-card-badge\">" + esc(post.list_badge) + "</p>"
      : "";
    var summary = post && post.summary ? "<p>" + esc(post.summary) + "</p>" : "";
    return (
      "<a class=\"blog-card\" href=\"/blog/" + esc(slug) + "\">" +
        cover +
        "<span class=\"blog-card-body\">" +
          badge +
          dateHtml +
          weekPill +
          "<h2>" + esc(title) + "</h2>" +
          sub +
          summary +
        "</span>" +
      "</a>"
    );
  }

  function setEmpty(show, isError) {
    var el = document.getElementById("blog-empty");
    if (!el) return;
    el.hidden = !show;
    el.classList.toggle("is-error", !!isError);
    if (isError) {
      el.textContent = "每週回顧暫時讀不到，稍後再試試看～";
    } else {
      el.textContent = "第一篇週日回顧還在準備，準備好就會放在這裡。";
    }
  }

  function mount(doc) {
    var list = document.getElementById("blog-list");
    if (!list) return;
    var posts = sortPosts(doc && doc.posts).filter(function (post) {
      return !!postSlug(post);
    });
    if (!posts.length) {
      list.innerHTML = "";
      list.hidden = true;
      setEmpty(true, false);
      return;
    }
    list.innerHTML = posts.map(cardHtml).join("");
    list.hidden = false;
    setEmpty(false, false);
  }

  function load() {
    return fetch("/api/blog")
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .catch(function () {
        return fetch("/data/blog/posts.json").then(function (r) {
          return r.ok ? r.json() : Promise.reject();
        });
      });
  }

  load()
    .then(mount)
    .catch(function () {
      var list = document.getElementById("blog-list");
      if (list) {
        list.innerHTML = "";
        list.hidden = true;
      }
      setEmpty(true, true);
    });
})();
