// Toggle the top-nav 更多 panel. Hidden until opened; closes on outside click or Esc.
(function () {
  const root = document.querySelector(".nav-more");
  if (!root) return;
  const btn = root.querySelector(".nav-more-btn");
  const menu = root.querySelector(".nav-more-menu");
  if (!btn || !menu) return;

  function close() {
    root.classList.remove("is-open");
    btn.setAttribute("aria-expanded", "false");
    menu.hidden = true;
  }

  function open() {
    root.classList.add("is-open");
    btn.setAttribute("aria-expanded", "true");
    menu.hidden = false;
  }

  function toggle() {
    if (btn.getAttribute("aria-expanded") === "true") close();
    else open();
  }

  btn.addEventListener("click", function (event) {
    event.stopPropagation();
    toggle();
  });
  document.addEventListener("click", function (event) {
    if (!root.contains(event.target)) close();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && btn.getAttribute("aria-expanded") === "true") {
      close();
      btn.focus();
    }
  });
})();
