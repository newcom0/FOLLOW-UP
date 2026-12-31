// A short name for everything in the app that is not JavaScript: React Native, the packages with Android code, our own
// Android parts (modules/) and the settings in app.json. An update over the air only brings JavaScript and pictures, so it
// may go only to an app that was built with the same of these. This name is the app's "runtimeVersion" (app.config.js):
// each app asks for the updates of its own name, and after a change here a new APK is needed (nobody has to remember it).
const { createHash } = require("crypto");
const fs = require("fs");
const path = require("path");
const { CODE } = require("./any-size");
const { RULES } = require("./keeps");

const mobile = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/** Every file of our own Android parts, without what a build leaves there. */
const files = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((f) => (/^(build|\.cxx|\.gradle|ios|node_modules)$/.test(f.name) ? [] : f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));

/** The packages of the app that bring Android code, with their version. */
function packages() {
  const { packages: all } = JSON.parse(read(path.join(mobile, "package-lock.json")));
  return Object.entries(all)
    .filter(([at, { dev }]) => at && !dev && ["android", "ReactAndroid", "expo-module.config.json"].some((f) => fs.existsSync(path.join(mobile, at, f))))
    .map(([at, { version }]) => `${at.replace(/^.*node_modules\//, "")} ${version}`);
}

function nativeName() {
  const { version, ios, ...expo } = JSON.parse(read(path.join(mobile, "app.json"))).expo;
  const { versionCode, ...android } = expo.android;
  const own = files(path.join(mobile, "modules")).map((f) => `${path.relative(mobile, f).split(path.sep).join("/")}\n${read(f)}`);
  const all = [JSON.stringify({ ...expo, android }), RULES, CODE, ...packages().sort(), ...own.sort()];
  return createHash("sha256").update(all.join("\n")).digest("hex").slice(0, 10);
}
/** Where the updates stand: beside the live website (APP_UPDATES_FROM: another place, for trying them). */
const UPDATES = process.env.APP_UPDATES_FROM ?? "https://follow.newcom0.dev/app-update/android";
module.exports = { nativeName, packages, UPDATES };
