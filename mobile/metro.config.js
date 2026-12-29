// Metro (the app's bundler): Expo's setup, plus the rule that joins the website's code and the app's
// (scripts/overlay.js, explained there and in the README).
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { app, web, PACKAGES, inside, find, isDemo } = require("./scripts/overlay");

const config = getDefaultConfig(__dirname);
const useMock = process.env.EXPO_PUBLIC_USE_MOCK === "true";
// "About" on the system's health page.
process.env.EXPO_PUBLIC_APP_VERSION = require("./app.json").expo.version;
// For the bar that says there is a new version (src/shared/pwa/new-version.tsx).
process.env.EXPO_PUBLIC_APP_CODE = String(require("./app.json").expo.android.versionCode);
process.env.EXPO_PUBLIC_UPDATES = require("./scripts/native").UPDATES;

// The website's code, and its pictures and music.
config.watchFolders = [...(config.watchFolders ?? []), web, ...["../public", "../node_modules/clsx", "../node_modules/tailwind-merge"].map((p) => path.resolve(__dirname, p))];

const next = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const resolve = next ?? context.resolveRequest;
  const from = context.originModulePath;
  const ours = inside(app, from) !== null || inside(web, from) !== null;
  // The website's pictures: what the packer writes round each one asks for a part of React Native, from the app's.
  if (!ours && inside(__dirname, from) === null && !name.startsWith(".") && !path.isAbsolute(name)) return resolve({ ...context, originModulePath: path.join(__dirname, "package.json") }, name, platform);
  if (!ours) return resolve(context, name, platform);

  const file = find(name, from);
  if (file) return !useMock && isDemo(file) ? { type: "empty" } : { type: "sourceFile", filePath: file };
  // A package: from the app's own node_modules, also for the website's files, so that there is one React.
  if (!name.startsWith(".") && !path.isAbsolute(name)) return resolve({ ...context, originModulePath: path.join(__dirname, "package.json") }, PACKAGES[name] ?? name, platform);
  return resolve(context, name, platform);
};

// Metro reads what it kept of every file at the same moment, and there are more files than Windows lets a program open at
// once (8192): they go through in turns.
const AT_ONCE = 400;
let busy = 0;
const waiting = [];
const inTurn = (run) =>
  async (...args) => {
    if (busy >= AT_ONCE) await new Promise((go) => waiting.push(go));
    else busy++;
    try {
      return await run(...args);
    } finally {
      // Whoever waits takes this place.
      if (waiting.length) waiting.shift()();
      else busy--;
    }
  };
for (const store of Array.isArray(config.cacheStores) ? config.cacheStores : []) for (const what of ["get", "set"]) store[what] = inTurn(store[what].bind(store));

module.exports = config;
