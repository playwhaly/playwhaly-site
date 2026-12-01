// Re-bakes the no-JavaScript fallback (hero slides, video cards, latest badge) in public/index.html
// from public/data/latest.json, using the same renderers the page uses. Run: node scripts/render-static.mjs
// Also writes same-frame 16:9 AVIF/WebP derivatives under public/assets/home/ (no crop).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const PW = createRequire(import.meta.url)("../public/lib.js");
const data = JSON.parse(readFileSync(new URL("../public/data/latest.json", import.meta.url), "utf8"));
const file = new URL("../public/index.html", import.meta.url);
let html = readFileSync(file, "utf8");
const now = Date.now();
const all = PW.publicList([data.latest, ...data.more], now);
if (!all.length) throw new Error("no public videos in latest.json");
const latest = all[0];
const more = all.slice(1);

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("close", (code) => (code === 0 ? resolve(out.trim()) : reject(new Error(cmd + " exited " + code + "\n" + err.slice(-500)))));
  });
}

const homeDir = fileURLToPath(new URL("../public/assets/home/", import.meta.url));

async function buildHomeThumbs(items) {
  mkdirSync(homeDir, { recursive: true });
  const widths = PW.THUMB_WIDTHS;
  const jobs = [];
  for (const item of items) {
    const id = PW.videoId(item.url);
    if (!/^[\w-]{11}$/.test(id)) throw new Error("no video id for " + item.url);
    const src = "/tmp/playwhaly-maxres-" + id + ".webp";
    if (!existsSync(src)) {
      const res = await fetch("https://i.ytimg.com/vi_webp/" + id + "/maxresdefault.webp");
      if (!res.ok) throw new Error("thumbnail " + res.status + " " + id);
      writeFileSync(src, Buffer.from(await res.arrayBuffer()));
    }
    for (const w of widths) {
      const h = (w * 9) / 16;
      if (!Number.isInteger(h)) throw new Error("width is not 16:9: " + w);
      const webp = homeDir + id + "-" + w + ".webp";
      const avif = homeDir + id + "-" + w + ".avif";
      const scale = "scale=" + w + ":" + h + ":flags=lanczos";
      if (!existsSync(webp)) {
        jobs.push(() => run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", src, "-vf", scale, "-pix_fmt", "yuv420p", "-c:v", "libwebp", "-quality", "82", "-compression_level", "6", webp]));
      }
      if (!existsSync(avif)) {
        jobs.push(() => run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", src, "-vf", scale, "-pix_fmt", "yuv420p", "-c:v", "libaom-av1", "-still-picture", "1", "-crf", "28", "-b:v", "0", "-cpu-used", "6", avif]));
      }
    }
  }
  const queue = jobs.slice();
  async function worker() {
    for (;;) {
      const job = queue.shift();
      if (!job) return;
      await job();
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  // Probe after encodes, in case a worker checked a file before it was written.
  for (const item of items) {
    const id = PW.videoId(item.url);
    for (const w of widths) {
      const h = (w * 9) / 16;
      for (const ext of ["webp", "avif"]) {
        const path = homeDir + id + "-" + w + "." + ext;
        const dim = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", path]);
        if (dim !== w + "," + h) throw new Error(path + " is " + dim + ", expected " + w + "x" + h);
      }
    }
  }
}

await buildHomeThumbs(all);

const swap = (name, body) => {
  const re = new RegExp("(<!-- " + name + ":start -->)[\\s\\S]*?(<!-- " + name + ":end -->)");
  if (!re.test(html)) throw new Error("marker missing: " + name);
  html = html.replace(re, (_, a, b) => a + "\n" + body + "\n" + b);
};
const local = { local: true };
swap("hero-slides", PW.slidesHTML(all, local));
swap("video-cards", PW.cardsHTML(more, local));
const game = PW.gameFromTitle(latest.title);
swap("latest-badge", `<span class="badge-text">最新上傳 · ${PW.esc(game)} · ${PW.formatMD(latest.published)}</span>`);
const latestUrl = latest.url;
html = html.replace(
  /(<a class="badge latest" id="latest-badge-link" href=")[^"]+"/,
  "$1" + latestUrl + '"',
);
// Preload the first hero image so the browser starts it before CSS and scripts.
swap("hero-preload", PW.heroPreload(latest, local));
writeFileSync(file, html);

// /backlog shows the 3 newest videos (including the latest). Bake them in so the page does not
// jump when videos.js runs. Images keep width and height, so lazy loading does not shift anything.
const backlogFile = new URL("../public/backlog.html", import.meta.url);
let backlog = readFileSync(backlogFile, "utf8");
const bre = /(<!-- backlog-videos:start -->)[\s\S]*?(<!-- backlog-videos:end -->)/;
if (!bre.test(backlog)) throw new Error("marker missing: backlog-videos");
const backlogCards = PW.cardsHTML(all.slice(0, 3), { local: true }).replace(/class="cell reveal"/g, 'class="cell reveal in"');
backlog = backlog.replace(bre, (_, a, b) => a + "\n" + backlogCards + "\n" + b);
writeFileSync(backlogFile, backlog);
// /free follow pills from site.json, baked so the card has its final height before scripts run.
const freeFile = new URL("../public/free.html", import.meta.url);
const site = JSON.parse(readFileSync(new URL("../public/site.json", import.meta.url), "utf8"));
let freeHtml = readFileSync(freeFile, "utf8");
const fre = /<div class="follow-row" id="follow-row">[\s\S]*?<\/div>\n/;
if (!fre.test(freeHtml)) throw new Error("marker missing: follow-row");
freeHtml = freeHtml.replace(fre, () => '<div class="follow-row" id="follow-row">' + PW.followHTML(site) + "</div>\n");
writeFileSync(freeFile, freeHtml);
console.log("baked", all.length, "videos");
