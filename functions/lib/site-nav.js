// Shared top nav for static-page copies and server-rendered HTML.
// Primary pills stay visible; the rest sit under 更多 so 390px width stays one row.

const PRIMARY = [
  ["/spin", "今天玩什麼"],
  ["/free", "限時免費"],
  ["/tier", "遊戲分級"],
  ["/reviews", "評測"]
];
const MORE = [
  ["/blog", "部落格"],
  ["/backlog", "遊戲清單"],
  ["/amiao", "阿喵成長史"]
];

function isCurrent(href, current) {
  if (!current) return false;
  if (href === current) return true;
  return href === "/blog" && (current === "/blog" || current.startsWith("/blog/"));
}

function pill(href, label, current) {
  const active = isCurrent(href, current);
  const cls = "pill keep" + (active ? " is-active" : "");
  const aria = active ? ' aria-current="page"' : "";
  return `<a class="${cls}"${aria} href="${href}">${label}</a>`;
}

export function siteNav(current) {
  const moreActive = MORE.some(([href]) => isCurrent(href, current));
  const summaryCls = "pill keep" + (moreActive ? " is-active" : "");
  const items = PRIMARY.map(([href, label]) => "      " + pill(href, label, current)).join("\n");
  const moreItems = MORE.map(([href, label]) => "        " + pill(href, label, current)).join("\n");
  return `    <nav aria-label="頁面">
${items}
      <details class="nav-more">
        <summary class="${summaryCls}">更多</summary>
        <div class="nav-more-menu">
${moreItems}
        </div>
      </details>
    </nav>`;
}
