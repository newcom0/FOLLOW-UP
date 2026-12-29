// Serves the plain-files build (out/) the way Cloudflare Pages does, so it can be tried and tested on this computer:
// the rewrite rules of out/_redirects first ("200" rules only), then files as they are, "/x" also as x.html or
// x/index.html, and 404.html for anything else; the headers of out/_headers, and text files compressed (gzip) like Cloudflare does,
// so Lighthouse measures what real visitors get. No packages needed.
// usage: node scripts/serve-static.mjs [port=3100] [folder=out]
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { createGzip } from "node:zlib";
import { readRules, servedAddress } from "./address-rules.mjs";

const port = Number(process.argv[2] ?? 3100);
const root = resolve(process.argv[3] ?? "out");
if (!existsSync(root)) {
  console.error(`No ${root} folder. Run \`npm run build:static\` first.`);
  process.exit(1);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".ttf": "font/ttf", ".woff2": "font/woff2", ".woff": "font/woff", ".webmanifest": "application/manifest+json" };

const rules = existsSync(join(root, "_redirects")) ? readRules(readFileSync(join(root, "_redirects"), "utf8")) : [];
// out/_headers: a "/path" or "/path/*" line, then indented "Name: value" lines for those addresses.
const headerRules = [];
if (existsSync(join(root, "_headers"))) {
  for (const line of readFileSync(join(root, "_headers"), "utf8").split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
      headerRules.push({ re: new RegExp(`^${pattern}$`), set: {} });
    } else if (headerRules.length) {
      const at = line.indexOf(":");
      headerRules.at(-1).set[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
}
const headersFor = (path) => Object.assign({}, ...headerRules.filter((r) => r.re.test(path)).map((r) => r.set));
const TEXT = new Set([".html", ".js", ".css", ".json", ".txt", ".svg", ".webmanifest"]);

/** The file for an address: as it is, then .html, then /index.html. */
function fileFor(path) {
  const base = normalize(join(root, decodeURIComponent(path)));
  if (!base.startsWith(root)) return null;
  for (const f of [base, base + ".html", join(base, "index.html")]) if (existsSync(f) && statSync(f).isFile()) return f;
  return null;
}

createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  let file = fileFor(servedAddress(rules, path));
  const status = file ? 200 : 404;
  file ??= fileFor("/404");
  if (!file) return res.writeHead(404).end("Not found");
  // A missing file is never kept, as on Cloudflare: a browser that asked for a script during a copy of a new build kept
  // the "not found" for a year, and the page stayed on its loading circle.
  const headers = { ...headersFor(path), ...(status === 404 && { "Cache-Control": "no-store" }), "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" };
  if (TEXT.has(extname(file)) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) {
    res.writeHead(status, { ...headers, "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
    return createReadStream(file).pipe(createGzip()).pipe(res);
  }
  res.writeHead(status, headers);
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
