// Babel for the app: Expo's own setup, plus two rules for the website's files the app reuses (see README, "Sharing
// code with the website").
const path = require("path");

const webSrc = path.resolve(__dirname, "../src");
const isWebFile = (file) => !!file && !path.relative(webSrc, file).startsWith("..");

// 1. The website reads its settings as process.env.NEXT_PUBLIC_X (Next.js fills them in); Expo fills in only
//    process.env.EXPO_PUBLIC_X. This rule renames the first into the second, so the website's own switch
//        process.env.NEXT_PUBLIC_USE_MOCK === "true" ? (the demo backend) : (the real server)
//    reads the app's EXPO_PUBLIC_USE_MOCK, and a real build drops the demo code just as the website's does.
function nextEnvToExpo({ types: t }) {
  return {
    name: "next-public-env-to-expo-public",
    visitor: {
      MemberExpression(p) {
        const { object, property } = p.node;
        const isProcessEnv =
          t.isMemberExpression(object) && t.isIdentifier(object.object, { name: "process" }) && t.isIdentifier(object.property, { name: "env" });
        if (!isProcessEnv || !t.isIdentifier(property) || !property.name.startsWith("NEXT_PUBLIC_")) return;
        p.replaceWith(t.memberExpression(object, t.identifier(property.name.replace("NEXT_PUBLIC_", "EXPO_PUBLIC_"))));
      },
    },
  };
}

// 2. The website loads its demo backend with import("./mock"), a separate download in the browser. In development
//    Expo Go fetches such a file on its own and builds its address wrongly for files outside this folder, so in the
//    website's files `import(x)` becomes `Promise.resolve().then(() => require(x))`: the same promise, from the one
//    bundle. (A real build has no demo backend at all: metro.config.js leaves it out.)
function webImportToRequire({ types: t }) {
  return {
    name: "web-dynamic-import-to-require",
    visitor: {
      CallExpression(p, state) {
        if (!t.isImport(p.node.callee) || !isWebFile(state.filename)) return;
        const later = t.arrowFunctionExpression([], t.callExpression(t.identifier("require"), p.node.arguments));
        const resolved = t.callExpression(t.memberExpression(t.identifier("Promise"), t.identifier("resolve")), []);
        p.replaceWith(t.callExpression(t.memberExpression(resolved, t.identifier("then")), [later]));
      },
    },
  };
}

module.exports = function (api) {
  api.cache(true);
  // Expo keeps its preset inside its own folder (node_modules/expo/node_modules), so it is found from there.
  const expoPreset = require.resolve("babel-preset-expo", { paths: [require.resolve("expo/package.json")] });
  return { presets: [expoPreset], plugins: [nextEnvToExpo, webImportToRequire] };
};
