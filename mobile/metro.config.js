// Metro (the app's bundler): Expo's setup, plus how the app reuses the website's code (../src). See the README,
// "Sharing code with the website".
//
// 1. "@/x" means the website's src/x (the app's own code is "~/x").
// 2. A package the website's files import (react, ...) is found in the app's own node_modules, so there is one React
//    and the website's node_modules don't have to be installed.
// 3. A few website files are browser-only. When any website file imports one of them, it gets the phone's version
//    from src/shared/web-bridge instead (the list below).
// 4. In a real build (EXPO_PUBLIC_USE_MOCK is not "true"), the website's demo backend is left out entirely.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const webSrc = path.resolve(__dirname, "../src");
const bridge = path.resolve(__dirname, "src/shared/web-bridge");
const useMock = process.env.EXPO_PUBLIC_USE_MOCK === "true";

/** Website file (path inside ../src) → the phone's version of it. */
const REPLACE = {
  "shared/api/axios.ts": "http.ts",
  "shared/pwa/index.ts": "pwa.ts",
};
// Each feature's front door also lists web screens: the phone gets it without them (made by scripts/make-bridge.mjs).
for (const file of require("fs").readdirSync(path.join(bridge, "features"))) {
  REPLACE[`features/${path.basename(file, ".ts")}/index.ts`] = `features/${file}`;
}
/** Packages only the website's CSS helper uses. */
const STUB_PACKAGES = { clsx: "no-css.js", "tailwind-merge": "no-css.js" };

const inside = (dir, file) => !path.relative(dir, file).startsWith("..") && !path.isAbsolute(path.relative(dir, file));
const webPath = (file) => path.relative(webSrc, file).split(path.sep).join("/");

config.watchFolders = [...(config.watchFolders ?? []), webSrc];

const resolveNext = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const resolve = resolveNext ?? context.resolveRequest;
  const fromWeb = inside(webSrc, context.originModulePath);
  const fromBridge = inside(bridge, context.originModulePath);
  let target = name.startsWith("@/") ? path.join(webSrc, name.slice(2)) : name;
  let ctx = context;

  if (fromWeb) {
    if (STUB_PACKAGES[name]) return { type: "sourceFile", filePath: path.join(bridge, STUB_PACKAGES[name]) };
    // A package (not a path): look for it from the app's folder.
    if (!target.startsWith(".") && !path.isAbsolute(target)) ctx = { ...context, originModulePath: path.join(__dirname, "package.json") };
  }

  const result = resolve(ctx, target, platform);
  if (result.type !== "sourceFile" || !inside(webSrc, result.filePath)) return result;

  const file = webPath(result.filePath);
  if (!fromBridge && REPLACE[file]) return { type: "sourceFile", filePath: path.join(bridge, REPLACE[file]) };
  if (!useMock && (file.startsWith("mock/") || /(^|\/)mock\.ts$/.test(file))) return { type: "empty" };
  return result;
};

module.exports = config;
