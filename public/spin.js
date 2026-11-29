(function () {
  "use strict";
  var U = window.PWGames;
  var COLORS = ["#E4E7F8", "#F8EBDD", "#EDE4F6", "#F4F0E2", "#E3EEF6", "#F6E6E6", "#E7E3F7", "#EEF3EA", "#F8E8F0", "#E8F4F0", "#F7F0D8", "#E6EEF8"];
  var allTodo = [];
  var skipped = {};
  var visible = [];
  var current = null;
  var spinning = false;
  var rotation = 0;
  var fxOn = false;
  var payload = null;
  var coverFailed = {};
  var spinChosen = null;
  var wheel = document.getElementById("wheel");
  var btn = document.getElementById("spin-btn");
  var platform = document.getElementById("platform");
  var genre = document.getElementById("genre");
  var countEl = document.getElementById("pool-count");
  var resultEl = document.getElementById("result");
  var burst = document.getElementById("paw-burst");

  function matchesSpinnerPlatform(rawPlatforms, selectedValue) {
    if (!selectedValue) return U.hasAllowedPlatform(rawPlatforms);
    var indexByValue = { pc: 0, ps4: 1, ps5: 2, switch: 3 };
    var index = indexByValue[selectedValue];
    if (index == null) return false;
    return U.hasPlatform(rawPlatforms, U.ALLOWED_PLATFORMS[index]);
  }

  function fillSpinnerPlatforms() {
    if (!platform) return;
    platform.innerHTML = "";
    var all = document.createElement("option");
    all.value = "";
    all.textContent = "全部平台";
    platform.appendChild(all);
    U.ALLOWED_PLATFORMS.forEach(function (label, index) {
      var option = document.createElement("option");
      option.value = ["pc", "ps4", "ps5", "switch"][index];
      option.textContent = label;
      platform.appendChild(option);
    });
  }

  function pool() {
    return allTodo.filter(function (g) {
      if (skipped[U.keyOf(g)]) return false;
      if (!matchesSpinnerPlatform(g.platform, platform.value)) return false;
      if (genre.value && U.splitGenres(g.genre).map(U.genreZh).indexOf(genre.value) === -1) return false;
      return true;
    });
  }

  function hasWheelCover(g) {
    return !!(g && wheelCoverChain(g).length && !coverFailed[U.keyOf(g)]);
  }

  function wheelPool() {
    return pool().filter(hasWheelCover);
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy;
  }

  function pickWheelGames(list, prefer) {
    var eligible = (list || []).filter(hasWheelCover);
    if (!eligible.length) return [];
    var nMax = Math.min(12, eligible.length);
    var nMin = Math.min(8, eligible.length);
    var n = nMin + Math.floor(Math.random() * (nMax - nMin + 1));
    var copy = shuffle(eligible);
    if (prefer && hasWheelCover(prefer)) {
      copy = copy.filter(function (g) { return U.keyOf(g) !== U.keyOf(prefer); });
      copy.unshift(prefer);
    }
    return copy.slice(0, n);
  }

  var PAW_MARK = '<ellipse cx="12" cy="15.5" rx="6.2" ry="5"/>' +
    '<circle cx="4.8" cy="8.6" r="2.15"/>' +
    '<circle cx="9" cy="5.8" r="2.35"/>' +
    '<circle cx="15.2" cy="5.8" r="2.35"/>' +
    '<circle cx="19.2" cy="8.6" r="2.15"/>';

  function slicePath(i, slice) {
    var a0 = (-90 - slice / 2 + slice * i) * Math.PI / 180;
    var a1 = (-90 - slice / 2 + slice * (i + 1)) * Math.PI / 180;
    var x0 = 200 + 200 * Math.cos(a0);
    var y0 = 200 + 200 * Math.sin(a0);
    var x1 = 200 + 200 * Math.cos(a1);
    var y1 = 200 + 200 * Math.sin(a1);
    return "M200,200 L" + x0.toFixed(2) + "," + y0.toFixed(2) +
      " A200,200 0 0 1 " + x1.toFixed(2) + "," + y1.toFixed(2) + " Z";
  }

  function pawMark(clipId, cx, cy) {
    var scale = 2.4;
    return '<g class="wheel-paw" clip-path="url(#' + clipId + ')">' +
      '<g transform="translate(' + (cx - 12 * scale).toFixed(2) + "," + (cy - 12 * scale).toFixed(2) +
      ") scale(" + scale + ')" fill="#6470C8" opacity=".9">' + PAW_MARK + "</g></g>";
  }

  function steamCoverUrl(id, file) {
    return "https://cdn.cloudflare.steamstatic.com/steam/apps/" + id + "/" + file;
  }

  // Wheel cover chain: g.cover, then Steam library (portrait), then header, then the
  // same helpers the result card uses. /api/cover is only for /free GamerPower images,
  // so it is not used here. The result card still calls U.coverSrc / U.coverFallback.
  function wheelCoverChain(g) {
    var out = [];
    var seen = Object.create(null);
    function add(u) {
      u = String(u || "");
      if (!u || seen[u]) return;
      seen[u] = true;
      out.push(u);
    }
    add(g && g.cover);
    var id = U.steamAppId(g);
    if (id) {
      add(steamCoverUrl(id, "library_600x900.jpg"));
      add(steamCoverUrl(id, "header.jpg"));
    }
    add(U.coverSrc(g));
    add(U.coverFallback(g));
    return out;
  }

  function setImageHref(img, href) {
    img.setAttribute("href", href);
    img.setAttributeNS("http://www.w3.org/1999/xlink", "href", href);
  }

  function unusedCoverGames() {
    var used = Object.create(null);
    visible.forEach(function (g) { used[U.keyOf(g)] = true; });
    return wheelPool().filter(function (g) { return !used[U.keyOf(g)]; });
  }

  function showPawForImage(img) {
    var clipId = img.getAttribute("data-clip");
    var cx = Number(img.getAttribute("data-cx"));
    var cy = Number(img.getAttribute("data-cy"));
    var group = img.parentNode;
    if (group && group.getAttribute("clip-path")) {
      group.insertAdjacentHTML("afterend", pawMark(clipId, cx, cy));
      group.remove();
    } else {
      img.insertAdjacentHTML("afterend", pawMark(clipId, cx, cy));
      img.remove();
    }
  }

  function bindCoverErrors() {
    var images = wheel.querySelectorAll("image.wheel-cover");
    for (var i = 0; i < images.length; i++) {
      (function (img) {
        img.addEventListener("error", function onCoverErr() {
          var idx = Number(img.getAttribute("data-i") || "0");
          if (img.getAttribute("data-failed") === String(idx)) return;
          img.setAttribute("data-failed", String(idx));
          var chain = (img.getAttribute("data-chain") || "").split("|").filter(Boolean);
          var next = idx + 1;
          if (next < chain.length) {
            img.setAttribute("data-i", String(next));
            setImageHref(img, chain[next]);
            return;
          }
          var failedKey = img.getAttribute("data-key") || "";
          if (failedKey) coverFailed[failedKey] = true;
          var si = -1;
          var clipId = img.getAttribute("data-clip") || "";
          var clipMatch = clipId.match(/wheel-clip-(\d+)/);
          if (clipMatch) si = Number(clipMatch[1]);
          var oldGame = si >= 0 ? visible[si] : null;
          // After a result is already showing, do not swap the winning slice.
          if (!spinning && current && oldGame && U.keyOf(oldGame) === U.keyOf(current)) {
            showPawForImage(img);
            return;
          }
          var candidates = unusedCoverGames();
          if (!candidates.length) {
            showPawForImage(img);
            return;
          }
          var nextGame = candidates[Math.floor(Math.random() * candidates.length)];
          var nextChain = wheelCoverChain(nextGame);
          if (si >= 0) visible[si] = nextGame;
          if (spinChosen && oldGame && U.keyOf(oldGame) === U.keyOf(spinChosen)) {
            spinChosen = nextGame;
          }
          img.setAttribute("data-key", U.keyOf(nextGame));
          img.setAttribute("data-chain", nextChain.join("|"));
          img.setAttribute("data-i", "0");
          img.removeAttribute("data-failed");
          setImageHref(img, nextChain[0]);
        });
      })(images[i]);
    }
  }

  function paint(list) {
    visible = list;
    if (!list.length) {
      wheel.innerHTML = "";
      wheel.style.background = "#EEF0FB";
      return;
    }
    var n = list.length;
    var slice = 360 / n;
    var R = 200;
    var pad = 8;
    var half = (slice / 2) * Math.PI / 180;
    var imgW = 2 * R * Math.sin(half) + 2 * pad;
    var imgH = R + 2 * pad;
    var imgX = 200 - imgW / 2;
    var imgY = 200 - R - pad;
    var defs = [];
    var fills = [];
    var covers = [];
    var strokes = [];
    list.forEach(function (g, i) {
      var d = slicePath(i, slice);
      var fill = COLORS[i % COLORS.length];
      var clipId = "wheel-clip-" + i;
      var mid = (-90 + slice * i) * Math.PI / 180;
      var deg = slice * i;
      var cx = 200 + 128 * Math.cos(mid);
      var cy = 200 + 128 * Math.sin(mid);
      var chain = wheelCoverChain(g);
      var href = chain[0] || "";
      defs.push('<clipPath id="' + clipId + '"><path d="' + d + '"/></clipPath>');
      fills.push('<path d="' + d + '" fill="' + fill + '"/>');
      strokes.push('<path d="' + d + '" fill="none" stroke="#fff" stroke-width="2.5"/>');
      if (!href) {
        covers.push(pawMark(clipId, cx, cy));
        return;
      }
      covers.push('<g clip-path="url(#' + clipId + ')">' +
        '<image class="wheel-cover" href="' + U.esc(href) + '"' +
        ' data-key="' + U.esc(U.keyOf(g)) + '"' +
        ' data-chain="' + U.esc(chain.join("|")) + '" data-i="0"' +
        ' data-clip="' + clipId + '" data-cx="' + cx.toFixed(2) + '" data-cy="' + cy.toFixed(2) + '"' +
        ' x="' + imgX.toFixed(2) + '" y="' + imgY.toFixed(2) + '" width="' + imgW.toFixed(2) + '" height="' + imgH.toFixed(2) + '"' +
        ' preserveAspectRatio="xMidYMid slice"' +
        ' transform="rotate(' + deg.toFixed(2) + ' 200 200)"/>' +
        "</g>");
    });
    wheel.innerHTML = '<svg viewBox="0 0 400 400" width="100%" height="100%" aria-hidden="true"><defs>' +
      defs.join("") + "</defs>" + fills.join("") + covers.join("") + strokes.join("") + "</svg>";
    wheel.style.background = "transparent";
    bindCoverErrors();
  }

  function emptyMessage() {
    if (!payload) return "暫時讀不到遊戲清單，請稍後再試～";
    if (payload.ok === false && payload.reason === "unset") {
      return payload.message || "遊戲清單還沒接上公開資料，稍後再來看看～";
    }
    if (payload.ok === false) {
      return payload.message || "暫時讀不到遊戲清單，請稍後再試～";
    }
    if (pool().length && !wheelPool().length) {
      return "這個篩選條件下，還沒玩的遊戲都沒有封面可放上轉盤。";
    }
    return "這個篩選條件下，沒有還沒玩的遊戲。";
  }

  function showResult(g) {
    current = g;
    var cover = U.coverSrc(g);
    var fb = U.coverFallback(g);
    var media;
    if (cover || fb) {
      media = '<img class="result-cover" src="' + U.esc(cover || fb) + '" alt="" width="460" height="215"' +
        (fb ? ' data-fb="' + U.esc(fb) + '"' : "") + ">";
    } else {
      media = '<div class="result-cover is-placeholder">封面</div>';
    }
    var href = U.storeUrl(g);
    var store = href
      ? '<a class="btn btn-primary" href="' + U.esc(href) + '" target="_blank" rel="noopener">' +
        U.esc(g.store_label || "在官方商店看看") + "</a>"
      : "";
    resultEl.innerHTML =
      '<div class="result-body">' +
        media +
        "<div>" + U.displayName(g) +
          '<p class="meta">' + U.esc(g.platform || "") + " · " + U.esc(U.genresLabel(g.genre)) + "</p>" +
          U.statusChip(g.status) +
          (store ? '<div class="result-store">' + store + "</div>" : "") +
        "</div>" +
      "</div>" +
      '<div class="result-actions">' +
        '<button type="button" class="btn btn-primary" id="again-btn">換一個</button>' +
        '<button type="button" class="btn btn-ghost" id="skip-btn">不要這款</button>' +
      "</div>";
    var coverImg = resultEl.querySelector("img.result-cover");
    if (coverImg) {
      coverImg.addEventListener("error", function onCoverErr() {
        var next = coverImg.getAttribute("data-fb");
        if (next && coverImg.getAttribute("src") !== next) { coverImg.src = next; return; }
        var ph = document.createElement("div");
        ph.className = "result-cover is-placeholder";
        ph.textContent = "封面";
        coverImg.replaceWith(ph);
      });
    }
    var again = document.getElementById("again-btn");
    var skip = document.getElementById("skip-btn");
    if (again) again.addEventListener("click", function () { respin(); });
    if (skip) skip.addEventListener("click", function () { skipCurrent(); });
    if (window.PWAmiao) {
      window.PWAmiao.setContext({ game: U.shortName(g) }, { preferTemplates: true });
    }
  }

  function playMeowPlaceholder() {
    try {
      var ctx = playMeowPlaceholder.ctx || (playMeowPlaceholder.ctx = new (window.AudioContext || window.webkitAudioContext)());
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(620, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(840, ctx.currentTime + 0.08);
      o.frequency.exponentialRampToValueAtTime(480, ctx.currentTime + 0.18);
      g.gain.setValueAtTime(0.04, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.24);
    } catch (e) { /* ignore */ }
  }

  function pawBurst() {
    if (!burst) return;
    burst.hidden = false;
    burst.innerHTML = "";
    for (var i = 0; i < 6; i++) {
      var p = document.createElement("span");
      p.className = "paw-pop";
      p.style.setProperty("--a", (i * 60) + "deg");
      p.style.animationDelay = (i * 0.03) + "s";
      p.innerHTML = '<svg fill="#8E98E6" viewBox="0 0 24 24"><ellipse cx="12" cy="15.5" rx="6.2" ry="5"/><circle cx="4.8" cy="8.6" r="2.15"/><circle cx="9" cy="5.8" r="2.35"/><circle cx="15.2" cy="5.8" r="2.35"/><circle cx="19.2" cy="8.6" r="2.15"/></svg>';
      burst.appendChild(p);
    }
    window.setTimeout(function () { burst.hidden = true; burst.innerHTML = ""; }, 700);
  }

  function celebrate() {
    if (!fxOn) return;
    pawBurst();
    playMeowPlaceholder();
  }

  function spinTo(chosen) {
    if (!chosen || !hasWheelCover(chosen)) return;
    spinChosen = chosen;
    var idx = -1;
    visible.forEach(function (g, i) { if (U.keyOf(g) === U.keyOf(chosen)) idx = i; });
    if (idx < 0) {
      paint(pickWheelGames(wheelPool(), chosen));
      idx = 0;
    }
    var n = visible.length;
    var slice = 360 / n;
    var target = 360 * 5 - idx * slice;
    spinning = true;
    btn.disabled = true;
    wheel.style.transition = "transform 4s cubic-bezier(.12,.7,.12,1)";
    rotation = (rotation % 360) + target;
    wheel.style.transform = "rotate(" + rotation + "deg)";
    window.setTimeout(function () {
      spinning = false;
      btn.disabled = false;
      wheel.style.transition = "none";
      rotation = 0;
      wheel.style.transform = "rotate(0deg)";
      var landed = spinChosen || chosen;
      spinChosen = null;
      var rest = visible.filter(function (g) { return U.keyOf(g) !== U.keyOf(landed); });
      paint([landed].concat(rest));
      showResult(landed);
      celebrate();
    }, 4100);
  }

  function respin() {
    if (spinning) return;
    var list = wheelPool();
    if (!list.length) {
      resultEl.innerHTML = '<p class="result-placeholder">' + U.esc(emptyMessage()) + "</p>";
      paint([]);
      return;
    }
    var nextSet = pickWheelGames(list);
    paint(nextSet);
    var chosen = nextSet[Math.floor(Math.random() * nextSet.length)];
    spinTo(chosen);
  }

  function skipCurrent() {
    if (spinning || !current) return;
    skipped[U.keyOf(current)] = true;
    updateCount();
    respin();
  }

  function updateCount() {
    if (countEl) countEl.textContent = "未玩 " + pool().length + " 款";
  }

  function onFilterChange() {
    if (spinning) return;
    var list = wheelPool();
    updateCount();
    btn.disabled = list.length === 0;
    if (!list.length) {
      paint([]);
      resultEl.innerHTML = '<p class="result-placeholder">' + U.esc(emptyMessage()) + "</p>";
      current = null;
      return;
    }
    var prefer = current && list.some(function (g) { return U.keyOf(g) === U.keyOf(current); }) ? current : null;
    paint(pickWheelGames(list, prefer || null));
    if (prefer) showResult(prefer);
  }

  if (platform) platform.addEventListener("change", onFilterChange);
  if (genre) genre.addEventListener("change", onFilterChange);
  if (btn) btn.addEventListener("click", function () { respin(); });
  var fxBtn = document.getElementById("fx-toggle");
  if (fxBtn) {
    fxBtn.addEventListener("click", function () {
      fxOn = !fxOn;
      fxBtn.setAttribute("aria-pressed", fxOn ? "true" : "false");
      fxBtn.textContent = fxOn ? "特效：開" : "特效：關";
    });
  }

  U.loadBacklog().then(function (data) {
    payload = data;
    allTodo = (data && data.ok && Array.isArray(data.games))
      ? data.games.filter(function (g) { return U.statusLabel(g.status) === "未玩"; })
      : [];
    var gens = [];
    allTodo.forEach(function (g) {
      U.splitGenres(g.genre).forEach(function (en) { gens.push(U.genreZh(en)); });
    });
    fillSpinnerPlatforms();
    if (genre) U.fillSelect(genre, U.uniqueSorted(gens), "全部類型");
    updateCount();
    if (!wheelPool().length) {
      paint([]);
      resultEl.innerHTML = '<p class="result-placeholder">' + U.esc(emptyMessage()) + "</p>";
      btn.disabled = true;
      return;
    }
    paint(pickWheelGames(wheelPool()));
    resultEl.innerHTML = '<p class="result-placeholder">按「轉！」從還沒玩的遊戲裡抽一個。</p>';
    btn.disabled = false;
  }).catch(function () {
    payload = { ok: false, reason: "unreachable" };
    resultEl.innerHTML = '<p class="result-placeholder">' + U.esc(emptyMessage()) + "</p>";
    if (btn) btn.disabled = true;
  });
  window.PWSpin = { matchesSpinnerPlatform: matchesSpinnerPlatform };
})();
