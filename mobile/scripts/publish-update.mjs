// Puts the app's newest code beside the built website, where every installed app looks for it (app.config.js):
//   out/app-update/android/<native name>/manifest.json      what the update is made of (Expo's updates protocol, version 1)
//   out/app-update/android/files/…                          its code, pictures and sounds, each under its own fingerprint
//   out/app-update/android/latest.json                      which one is the newest: the small file the apps ask for first
// Runs by itself at the end of the website's `npm run build:static` on Cloudflare Pages, so one push to `main` renews the
// website AND the app. Everywhere else it does nothing, unless it is asked: `node mobile/scripts/publish-update.mjs --here`.
// A mistake here never stops the website: it is written in the build's log, and the apps keep the version they have.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), root = path.dirname(mobile);
const need = createRequire(import.meta.url), option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const site = path.resolve(option("to") ?? path.join(root, "out")), out = path.join(site, "app-update/android");

const TYPES = { js: "application/javascript", png: "image/png", webp: "image/webp", jpg: "image/jpeg", svg: "image/svg+xml", ttf: "font/ttf", otf: "font/otf", wav: "audio/wav", mp3: "audio/mpeg", m4a: "audio/mp4", json: "application/json" };
const hash = (data, how, as) => createHash(how).update(data).digest(as);
const run = (what, args, env, minutes = 1) => {
  const done = spawnSync(what, args, { cwd: mobile, stdio: "inherit", shell: process.platform === "win32" && what === "npm", env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1", NODE_ENV: "production", ...env }, timeout: minutes * 60_000 });
  if (done.status !== 0) throw new Error(`${path.basename(what)} ${args[0]} ended with ${done.status ?? done.signal}`);
};

function publish() {
  if (!existsSync(path.join(site, "index.html"))) throw new Error(`no built website in ${site}`);
  if (!existsSync(path.join(mobile, "node_modules/expo"))) run("npm", ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], {}, 4);
  // The website's styles as they are now.
  run(process.execPath, ["--no-warnings", "scripts/make-styles.mjs"]);

  const made = path.join(os.tmpdir(), "p3-app-update"), e = process.env, real = e.NEXT_PUBLIC_USE_MOCK !== "true";
  rmSync(made, { recursive: true, force: true });
  // The same server as the website that it stands beside.
  run(process.execPath, ["node_modules/expo/bin/cli", "export", "--platform", "android", "--output-dir", made, "--clear"], {
    EXPO_PUBLIC_USE_MOCK: String(!real), EXPO_PUBLIC_API_URL: e.NEXT_PUBLIC_API_URL ?? "", EXPO_PUBLIC_WS_URL: e.NEXT_PUBLIC_WS_URL ?? "", EXPO_PUBLIC_LAB: "0",
  }, 8);
  const { bundle, assets } = JSON.parse(readFileSync(path.join(made, "metadata.json"), "utf8")).fileMetadata.android;
  const code = readFileSync(path.join(made, bundle));
  if (real && code.includes("@demo.test")) throw new Error("demo accounts are in the code of the real app");

  mkdirSync(path.join(out, "files"), { recursive: true });
  /** One file of the update: kept under its fingerprint, so a file that did not change is never downloaded again. */
  const add = (file, ext) => {
    const from = path.join(made, file), data = readFileSync(from), key = hash(data, "md5", "hex"), name = `${key}.${ext}`;
    copyFileSync(from, path.join(out, "files", name));
    return { key, hash: hash(data, "sha256", "base64url"), contentType: TYPES[ext] ?? "application/octet-stream", fileExtension: `.${ext}`, url: `/app-update/android/files/${name}`, size: data.length };
  };
  const main = add(bundle, "js"), others = [...new Map(assets.map((a) => [a.path, add(a.path, a.ext)])).values()];
  const { nativeName } = need("./native.js"), { expo } = JSON.parse(readFileSync(path.join(mobile, "app.json"), "utf8"));
  const commit = (e.CF_PAGES_COMMIT_SHA ?? "").slice(0, 8), runtimeVersion = nativeName(), createdAt = new Date().toISOString();
  // What is in it: two builds of the same code have the same, and the app does not offer that as something new.
  const content = hash([main, ...others].map((f) => f.key).sort().join(), "sha256", "hex");
  const id = hash(content + commit + createdAt, "sha256", "hex").replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, "$1-$2-4$3-8$4-$5");
  const plain = ({ size, ...file }) => file;
  const manifest = { id, createdAt, runtimeVersion, launchAsset: plain(main), assets: others.map(plain), metadata: { content, commit }, extra: { expoClient: { name: expo.name, slug: expo.slug, version: expo.version, scheme: expo.scheme, runtimeVersion } } };
  mkdirSync(path.join(out, runtimeVersion), { recursive: true });
  writeFileSync(path.join(out, runtimeVersion, "manifest.json"), JSON.stringify(manifest));
  writeFileSync(path.join(out, "latest.json"), JSON.stringify({ runtimeVersion, content, versionCode: expo.android.versionCode }));
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  console.log(`app update: ${runtimeVersion}, code ${mb(main.size)}, ${others.length} files (${mb(others.reduce((all, f) => all + f.size, 0))}), biggest ${mb(Math.max(main.size, ...others.map((f) => statSync(path.join(out, "files", f.url.split("/").pop())).size)))}`);
}

if (process.env.CF_PAGES || process.argv.includes("--here"))
  try {
    publish();
  } catch (e) {
    rmSync(out, { recursive: true, force: true });
    console.error(`app update: NOT made (the website is not touched by it; the apps keep what they have): ${e.message}`);
    if (process.argv.includes("--here")) process.exitCode = 1;
  }
