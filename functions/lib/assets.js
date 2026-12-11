// Bump ASSET_VERSION whenever a first-party CSS or JS file in public/ changes.
// HTML and function-rendered pages append ?v= so Cloudflare's 4-hour CSS/JS
// cache (max-age=14400) cannot keep serving a previous deploy's files.
export const ASSET_VERSION = "202612112";

export const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Noto+Sans+TC:wght@400;500;700&display=swap";

export const GOOGLE_FONTS_HEAD =
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
  '<link rel="stylesheet" href="' + GOOGLE_FONTS_URL + '">';

export function asset(path) {
  const p = path.startsWith("/") ? path : "/" + path;
  const sep = p.includes("?") ? "&" : "?";
  return p + sep + "v=" + ASSET_VERSION;
}
