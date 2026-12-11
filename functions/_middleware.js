// Canonical host: https://www.playwhaly.com/* -> https://playwhaly.com/* (301, path and query kept).
// This only sees paths listed in public/_routes.json. A Cloudflare Redirect Rule on the zone
// (www.playwhaly.com/* -> https://playwhaly.com/$1) is the complete fix for assets too; this is the
// in-repo backstop for every page URL.
export function wwwRedirect(url) {
  if (url.hostname !== "www.playwhaly.com") return null;
  const target = new URL(url.href);
  target.protocol = "https:";
  target.hostname = "playwhaly.com";
  target.port = "";
  return target.href;
}

export async function onRequest(context) {
  const to = wwwRedirect(new URL(context.request.url));
  if (to) return new Response(null, { status: 301, headers: { location: to, "cache-control": "public, max-age=3600" } });
  return context.next();
}
