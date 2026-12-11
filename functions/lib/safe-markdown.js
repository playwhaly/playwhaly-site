// Small, no-dependency markdown subset for untrusted KV article_md.
// Escapes all text. No raw HTML or script. Links are http(s) only, with
// rel="noopener noreferrer". Images are https only.

function esc(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || /[\s<>\\]/.test(s)) return null;
  try {
    const u = new URL(s);
    if (u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

export function isSafeHref(raw) {
  const u = parseUrl(raw);
  return !!(u && (u.protocol === "https:" || u.protocol === "http:"));
}

export function isSafeImageSrc(raw) {
  const u = parseUrl(raw);
  return !!(u && u.protocol === "https:");
}

function matchMdTarget(s, start) {
  // Parse [text](url) or ![alt](url), allowing one level of parentheses in the URL.
  const bang = s[start] === "!" && s[start + 1] === "[";
  const open = bang ? start + 1 : start;
  if (s[open] !== "[") return null;
  const mid = s.indexOf("](", open + 1);
  if (mid < 0) return null;
  const text = s.slice(open + 1, mid);
  if (!text && !bang) return null;
  if (text.includes("\n")) return null;
  let depth = 1;
  let url = "";
  let j = mid + 2;
  while (j < s.length) {
    const c = s[j];
    if (c === "\n") return null;
    if (c === "(") {
      depth += 1;
      url += c;
    } else if (c === ")") {
      depth -= 1;
      if (depth === 0) {
        return { image: bang, text, url: url.trim(), length: j + 1 - start };
      }
      url += c;
    } else {
      url += c;
    }
    j += 1;
  }
  return null;
}

function renderInline(raw) {
  const s = String(raw || "");
  let out = "";
  let i = 0;
  while (i < s.length) {
    if ((s[i] === "!" && s[i + 1] === "[") || s[i] === "[") {
      const m = matchMdTarget(s, i);
      if (m) {
        if (m.image) {
          if (isSafeImageSrc(m.url)) {
            out += '<img src="' + esc(m.url) + '" alt="' + esc(m.text) + '" loading="lazy" decoding="async">';
          } else if (m.text) {
            out += esc(m.text);
          }
        } else if (isSafeHref(m.url)) {
          out += '<a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' +
            esc(m.text) + "</a>";
        } else {
          out += esc(m.text);
        }
        i += m.length;
        continue;
      }
    }
    if (s[i] === "`") {
      const end = s.indexOf("`", i + 1);
      if (end > i) {
        out += "<code>" + esc(s.slice(i + 1, end)) + "</code>";
        i = end + 1;
        continue;
      }
    }
    if (s[i] === "*" && s[i + 1] === "*") {
      const end = s.indexOf("**", i + 2);
      if (end > i + 2) {
        out += "<strong>" + renderInline(s.slice(i + 2, end)) + "</strong>";
        i = end + 2;
        continue;
      }
    }
    if (s[i] === "*" && s[i + 1] !== "*") {
      const end = s.indexOf("*", i + 1);
      if (end > i + 1 && s[end + 1] !== "*") {
        out += "<em>" + renderInline(s.slice(i + 1, end)) + "</em>";
        i = end + 1;
        continue;
      }
    }
    out += esc(s[i]);
    i += 1;
  }
  return out;
}

function isHeading(line) {
  return /^(#{1,3})\s+\S/.test(line);
}

function isQuote(line) {
  return /^>\s?/.test(line);
}

function isUl(line) {
  return /^[-*+]\s+\S/.test(line);
}

function isOl(line) {
  return /^\d+\.\s+\S/.test(line);
}

function isBlockStart(line) {
  return isHeading(line) || isQuote(line) || isUl(line) || isOl(line);
}

export function renderSafeMarkdown(md) {
  const lines = String(md == null ? "" : md).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      let level = heading[1].length;
      if (level < 2) level = 2;
      html.push("<h" + level + ">" + renderInline(heading[2].trim()) + "</h" + level + ">");
      i += 1;
      continue;
    }

    if (isQuote(line)) {
      const parts = [];
      while (i < lines.length && (isQuote(lines[i]) || (lines[i] === "" && i + 1 < lines.length && isQuote(lines[i + 1])))) {
        if (lines[i] === "") {
          parts.push("");
        } else {
          parts.push(lines[i].replace(/^>\s?/, ""));
        }
        i += 1;
      }
      const chunks = [];
      let buf = [];
      for (const part of parts) {
        if (!part.trim()) {
          if (buf.length) {
            chunks.push("<p>" + buf.join("<br>") + "</p>");
            buf = [];
          }
        } else {
          buf.push(renderInline(part));
        }
      }
      if (buf.length) chunks.push("<p>" + buf.join("<br>") + "</p>");
      if (chunks.length) html.push("<blockquote>" + chunks.join("") + "</blockquote>");
      continue;
    }

    if (isUl(line) || isOl(line)) {
      const ordered = isOl(line);
      const re = ordered ? /^(\d+)\.\s+(.+)$/ : /^[-*+]\s+(.+)$/;
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(re);
        if (!m) break;
        items.push("<li>" + renderInline(ordered ? m[2] : m[1]) + "</li>");
        i += 1;
      }
      const tag = ordered ? "ol" : "ul";
      html.push("<" + tag + ">" + items.join("") + "</" + tag + ">");
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(renderInline(lines[i]));
      i += 1;
    }
    if (para.length) html.push("<p>" + para.join("<br>") + "</p>");
  }
  return html.join("");
}

export function articleMarkdown(post) {
  return post && typeof post.article_md === "string" ? post.article_md.trim() : "";
}

export function hasArticle(post) {
  if (!post) return false;
  const flag = post.has_article;
  const on = flag === true || flag === "true" || flag === 1 || flag === "1";
  return on && articleMarkdown(post).length > 0;
}

// Internal Notion pickup markers (e.g. "focus-child") are never shown as a public credit.
const INTERNAL_ARTICLE_SOURCES = new Set(["focus-child", "theme-child", "focus", "theme", "focus-section", "theme-section"]);

export function articleSourceOf(post) {
  const s = post && typeof post.article_source === "string" ? post.article_source.trim() : "";
  if (INTERNAL_ARTICLE_SOURCES.has(s.toLowerCase())) return "";
  return s;
}
