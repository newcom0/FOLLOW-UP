// Babel for the app: Expo's own setup, plus three rules for the code it shares with the website (see the README).
const fs = require("fs");
const path = require("path");
const { app, web, inside } = require("./scripts/overlay");

const isWeb = (file) => !!file && inside(web, file) !== null;
const isOurs = (file) => isWeb(file) || (!!file && inside(app, file) !== null);

// 1. The website reads its settings as process.env.NEXT_PUBLIC_X (Next.js fills them in); Expo fills in only
//    process.env.EXPO_PUBLIC_X. This renames the first into the second, so the website's own switch
//        process.env.NEXT_PUBLIC_USE_MOCK === "true" ? (the demo backend) : (the real server)
//    reads the app's EXPO_PUBLIC_USE_MOCK, and a real build drops the demo code just as the website's does.
function nextEnvToExpo({ types: t }) {
  return {
    name: "next-public-env-to-expo-public",
    visitor: {
      MemberExpression(p) {
        const { object, property } = p.node;
        const isEnv = t.isMemberExpression(object) && t.isIdentifier(object.object, { name: "process" }) && t.isIdentifier(object.property, { name: "env" });
        if (!isEnv || !t.isIdentifier(property) || !property.name.startsWith("NEXT_PUBLIC_")) return;
        p.replaceWith(t.memberExpression(object, t.identifier(property.name.replace("NEXT_PUBLIC_", "EXPO_PUBLIC_"))));
      },
    },
  };
}

// 2. `import("./page")` is a separate download in the browser. The phone has the whole app already: it becomes
//    `atOnce(() => require("./page"))` (src/shared/phone/at-once.ts): the same answer from the one bundle, ready in the same
//    moment. The file still runs only when it is asked for, so the app starts without the pages nobody has opened yet.
function importToRequire({ types: t }) {
  return {
    name: "dynamic-import-to-require",
    visitor: {
      CallExpression(p, state) {
        if (!t.isImport(p.node.callee) || !isOurs(state.filename)) return;
        const program = p.scope.getProgramParent();
        if (!program.hasOwnBinding("_atOnce")) {
          const [made] = program.path.unshiftContainer("body", t.importDeclaration([t.importSpecifier(t.identifier("_atOnce"), t.identifier("atOnce"))], t.stringLiteral("@/shared/phone/at-once")));
          program.registerDeclaration(made);
        }
        const later = t.arrowFunctionExpression([], t.callExpression(t.identifier("require"), p.node.arguments));
        p.replaceWith(t.callExpression(t.identifier("_atOnce"), [later]));
      },
    },
  };
}

// 3. The icons: `import { Bell } from "lucide-react"` would load all of the 1,700 icons at the start. Each name becomes
//    `const Bell = icon("bell", "M10 21a2…")`: the icon's own lines, joined into one path here (src/html/icon.tsx).
let icons = null;
const iconDir = path.join(__dirname, "node_modules/lucide-react-native/dist/esm");
function iconFiles() {
  if (icons) return icons;
  icons = new Map();
  const list = fs.readFileSync(path.join(iconDir, "lucide-react-native.mjs"), "utf8");
  for (const [, names, file] of list.matchAll(/export \{([^}]+)\} from '(\.\/icons\/[^']+)'/g))
    for (const [, name] of names.matchAll(/default as (\w+)/g)) icons.set(name, path.join(iconDir, file));
  return icons;
}
const drawn = new Map();
/** [name, its lines as one path, its filled parts as another]. */
function iconLines(file) {
  if (drawn.has(file)) return drawn.get(file);
  const code = fs.readFileSync(file, "utf8"), n = Number;
  const nodes = new Function(`return ${/const __iconData = (\{[\s\S]*?\n\});/.exec(code)[1]}`)().node;
  const round = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
  const lines = [], solid = [];
  for (const [tag, a] of nodes) {
    let d = "";
    if (tag === "path") d = a.d;
    else if (tag === "circle") d = round(n(a.cx), n(a.cy), n(a.r), n(a.r));
    else if (tag === "ellipse") d = round(n(a.cx), n(a.cy), n(a.rx), n(a.ry));
    else if (tag === "line") d = `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
    else if (tag === "polyline" || tag === "polygon") d = `M${a.points.trim().split(/[\s,]+/).join(" ")}${tag === "polygon" ? "z" : ""}`;
    else if (tag === "rect") {
      const x = n(a.x ?? 0), y = n(a.y ?? 0), w = n(a.width), h = n(a.height), r = Math.min(n(a.rx ?? a.ry ?? 0), w / 2, h / 2);
      d = r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${w}v${h}h${-w}z`;
    }
    // A path of its own begins anywhere: after another one its first step must say so, and what follows stays a step.
    (a.fill && a.fill !== "none" ? solid : lines).push(d.replace(/^m\s*(-?\d*\.?\d+)[\s,]*(-?\d*\.?\d+)\s*(?=(.?))/, (_, x, y, next) => `M${x} ${y}${/[a-z]/i.test(next) || !next ? "" : "l"}`));
  }
  const out = [path.basename(file).replace(/\.\w+$/, ""), lines.join(""), solid.join("")];
  drawn.set(file, out);
  return out;
}
function iconsAsLines({ types: t }) {
  return {
    name: "icons-as-lines",
    visitor: {
      ImportDeclaration(p, state) {
        if (p.node.source.value !== "lucide-react" || p.node.importKind === "type" || !isOurs(state.filename)) return;
        const made = p.node.specifiers.filter((s) => s.importKind !== "type" && t.isImportSpecifier(s)).flatMap((s) => {
          const file = iconFiles().get(s.imported.name);
          if (!file) return [];
          return t.variableDeclaration("const", [t.variableDeclarator(t.identifier(s.local.name), t.callExpression(t.identifier("_icon"), iconLines(file).filter((x, i) => i < 2 || x).map((x) => t.stringLiteral(x))))]);
        });
        const from = t.importDeclaration([t.importSpecifier(t.identifier("_icon"), t.identifier("icon"))], t.stringLiteral("@/html/icon"));
        p.replaceWithMultiple(made.length ? [from, ...made] : []);
      },
    },
  };
}

module.exports = function (api) {
  api.cache(true);
  // Expo keeps its preset inside its own folder (node_modules/expo/node_modules), so it is found from there.
  const expoPreset = require.resolve("babel-preset-expo", { paths: [require.resolve("expo/package.json")] });
  // 4. `<div className="…">` in the website's files and in ours goes to src/html (which itself draws with React Native).
  const drawsHtml = (file) => isOurs(file) && !file.split(path.sep).join("/").includes("/mobile/src/html/");
  return {
    plugins: [nextEnvToExpo, importToRequire, iconsAsLines],
    overrides: [
      { test: (file) => !drawsHtml(file), presets: [expoPreset] },
      { test: drawsHtml, presets: [[expoPreset, { jsxImportSource: "@/html" }]] },
    ],
  };
};
