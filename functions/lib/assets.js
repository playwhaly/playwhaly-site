// Bump ASSET_VERSION whenever a first-party CSS or JS file in public/ changes.
// HTML and function-rendered pages append ?v= so Cloudflare's 4-hour CSS/JS
// cache (max-age=14400) cannot keep serving a previous deploy's files.
export const ASSET_VERSION = "202612051";

export function asset(path) {
  const p = path.startsWith("/") ? path : "/" + path;
  const sep = p.includes("?") ? "&" : "?";
  return p + sep + "v=" + ASSET_VERSION;
}
