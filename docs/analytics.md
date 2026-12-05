# Analytics and UTM tags (playwhaly.com)

## Web Analytics

Cloudflare Web Analytics is free, sets no cookies and collects no personal data. The page loader is `public/analytics.js`. It does nothing until `TOKEN` is set to the site tag Cloudflare gives for `playwhaly.com`. The tag is a public identifier (it shows in page source on every site that uses the beacon), not a secret. The loader only runs on `playwhaly.com`.

Turn it on (pick one way, not both, or visits are counted twice):

1. Snippet way (this repo): Cloudflare dashboard > Analytics & Logs > Web Analytics > Add a site > `playwhaly.com` > choose the manual snippet, copy the `token` from the snippet, paste it into `TOKEN` in `public/analytics.js`, bump `ASSET_VERSION` in `functions/lib/assets.js` and the `?v=` tokens in `public/*.html`, then merge.
2. Automatic way (no code): same screen, choose automatic setup for the proxied `playwhaly.com`. Then leave `TOKEN` empty.

## UTM convention for links we hand out

UTM tags go on links that point **to** playwhaly.com, so Web Analytics can tell where a visit came from (Instagram's in-app browser often hides the referrer). Do not add UTM tags to links that leave the site: YouTube, Instagram, Threads and the official store links ignore them, and the `/free` store buttons must stay clean official links.

Three parameters only, all lowercase, no spaces:

| Parameter | Values | Example |
| --- | --- | --- |
| `utm_source` | `ig`, `threads`, `yt`, `fb`, `x`, `tiktok`, `discord`, `newsletter` | `ig` |
| `utm_medium` | `post`, `reel`, `story`, `bio`, `desc`, `comment` | `bio` |
| `utm_campaign` | the series or date, `yyyy-mm-dd` or a short slug | `free-games-2026-12-05` |

Example: `https://playwhaly.com/free?utm_source=ig&utm_medium=post&utm_campaign=free-games-2026-12-05`

Where to use them: post captions, the bio link, Buffer link fields, the YouTube description. The page content does not change with these parameters, and `/game/*` canonical URLs never include them.
