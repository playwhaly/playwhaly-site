import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../public/analytics.js", import.meta.url), "utf8");

function run(token, hostname) {
  const appended = [];
  const code = src.replace('var TOKEN = "";', 'var TOKEN = ' + JSON.stringify(token) + ";");
  const ctx = {
    location: { hostname },
    document: {
      createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }),
      head: { appendChild: (el) => appended.push(el) },
    },
  };
  vm.runInNewContext(code, ctx);
  return appended;
}

assert.equal(run("", "playwhaly.com").length, 0, "empty token must do nothing");
assert.equal(run("nothex", "playwhaly.com").length, 0, "bad token must do nothing");
const tok = "0123456789abcdef0123456789abcdef";
assert.equal(run(tok, "localhost").length, 0, "must not run off playwhaly.com");
assert.equal(run(tok, "preview.pages.dev").length, 0);
const good = run(tok, "www.playwhaly.com");
assert.equal(good.length, 1);
assert.equal(good[0].src, "https://static.cloudflareinsights.com/beacon.min.js");
assert.deepEqual(JSON.parse(good[0].attrs["data-cf-beacon"]), { token: tok });
assert.match(src, /var TOKEN = "";/, "the committed file must ship with an empty token placeholder");

// Every page loads the loader: static html and function-rendered templates.
const pub = new URL("../public/", import.meta.url);
for (const f of readdirSync(pub).filter((n) => n.endsWith(".html"))) {
  assert.match(readFileSync(new URL(f, pub), "utf8"), /<script src="\/analytics\.js\?v=\d+" defer><\/script>/, f + " is missing analytics.js");
}
for (const f of ["reviews.js", "blog.js", "game-html.js"]) {
  assert.match(readFileSync(new URL("../functions/lib/" + f, import.meta.url), "utf8"), /asset\("\/analytics\.js"\)/, f);
}
// The loader must not leak to store buttons: no UTM in free-games store links.
assert.equal(/utm_/.test(readFileSync(new URL("../public/free.js", import.meta.url), "utf8")), false);
console.log("analytics tests passed");
