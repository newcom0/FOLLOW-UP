// The bundler's settings: Expo's defaults, plus the web app's src/ folder, so the phone app uses the web's own files
// for the shared data shapes and rules. "@/x" means the web's src/x (the same as inside the web app, so a shared web
// file's own "@/..." imports work too); "~/x" is this app's src/x (tsconfig.json says the same for the type check).
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const webSrc = path.resolve(__dirname, "../src");

config.watchFolders = [...(config.watchFolders ?? []), webSrc];

const resolveNext = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const target = name.startsWith("@/") ? path.join(webSrc, name.slice(2)) : name;
  return (resolveNext ?? context.resolveRequest)(context, target, platform);
};

module.exports = config;
