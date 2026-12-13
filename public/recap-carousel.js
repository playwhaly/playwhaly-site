// Progressive enhancement for .recap-carousel (rendered server-side from post.slides).
// Without JS the track still swipes/scrolls and each card is a plain link to the full image.
(function () {
  "use strict";
  var carousels = document.querySelectorAll("[data-recap-carousel]");
  Array.prototype.forEach.call(carousels, function (root) {
    var track = root.querySelector(".recap-track");
    var prev = root.querySelector(".recap-nav--prev");
    var next = root.querySelector(".recap-nav--next");
    if (!track) return;

    function update() {
      var max = track.scrollWidth - track.clientWidth;
      if (prev) prev.hidden = max <= 1 || track.scrollLeft <= 1;
      if (next) next.hidden = max <= 1 || track.scrollLeft >= max - 1;
    }
    function step(dir) {
      var first = track.querySelector(".recap-slide");
      var w = first ? first.getBoundingClientRect().width + 12 : track.clientWidth * 0.8;
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      track.scrollBy({ left: dir * w, behavior: reduce ? "auto" : "smooth" });
    }
    if (prev) prev.addEventListener("click", function () { step(-1); });
    if (next) next.addEventListener("click", function () { step(1); });
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    track.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { step(-1); e.preventDefault(); }
      if (e.key === "ArrowRight") { step(1); e.preventDefault(); }
    });
    update();

    track.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-slide-open]");
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      openModal(a);
    });
  });

  function openModal(link) {
    var img = link.querySelector("img");
    var opener = document.activeElement;
    var overlay = document.createElement("div");
    overlay.className = "recap-modal";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", img ? img.alt : "圖卡");
    var big = document.createElement("img");
    big.src = link.href;
    big.alt = img ? img.alt : "";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "recap-modal-close";
    close.setAttribute("aria-label", "關閉");
    close.textContent = "\u00d7";
    overlay.appendChild(big);
    overlay.appendChild(close);
    document.body.appendChild(overlay);
    close.focus();
    function done() {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      if (opener && opener.focus) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") done();
      else if (e.key === "Tab") { e.preventDefault(); close.focus(); }
    }
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", function (e) { if (e.target !== big) done(); });
  }
})();
