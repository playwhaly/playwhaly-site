/* Cloudflare Web Analytics beacon (free, no cookies, no personal data).
 * Set TOKEN to the site tag from Cloudflare (dashboard > Analytics & Logs >
 * Web Analytics > playwhaly.com). The tag is a public identifier, it is already
 * visible in page source on any site that uses the beacon, so it is not a secret.
 * Empty TOKEN means this file does nothing. Do not turn on Cloudflare's
 * automatic setup for the same site at the same time, or visits count twice.
 * Bump ASSET_VERSION (functions/lib/assets.js) and the ?v= tokens in public/*.html
 * when TOKEN changes. Only runs on playwhaly.com, never on localhost or previews. */
(function () {
  "use strict";
  var TOKEN = "";
  if (!/^[a-f0-9]{32}$/.test(TOKEN)) return;
  if (!/(^|\.)playwhaly\.com$/.test(location.hostname)) return;
  var s = document.createElement("script");
  s.defer = true;
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.setAttribute("data-cf-beacon", JSON.stringify({ token: TOKEN }));
  document.head.appendChild(s);
})();
