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
  if (href === "/blog" && (current === "/blog" || current.startsWith("/blog/"))) return true;
  return href === "/reviews" && (current === "/reviews" || current.startsWith("/reviews/"));
}

function pill(href, label, current) {
  const active = isCurrent(href, current);
  const cls = "pill keep" + (active ? " is-active" : "");
  const aria = active ? ' aria-current="page"' : "";
  return `<a class="${cls}"${aria} href="${href}">${label}</a>`;
}

export function siteNav(current) {
  const moreActive = MORE.some(([href]) => isCurrent(href, current));
  const btnCls = "pill keep nav-more-btn" + (moreActive ? " is-active" : "");
  const items = PRIMARY.map(([href, label]) => "      " + pill(href, label, current)).join("\n");
  const moreItems = MORE.map(([href, label]) => "        " + pill(href, label, current)).join("\n");
  return `    <nav aria-label="頁面">
${items}
      <div class="nav-more">
        <button type="button" class="${btnCls}" aria-expanded="false" aria-haspopup="true" aria-controls="nav-more-menu">更多</button>
        <div id="nav-more-menu" class="nav-more-menu" hidden>
${moreItems}
        </div>
      </div>
    </nav>`;
}
