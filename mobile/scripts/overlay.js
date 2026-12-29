// Which file an import means: the one rule that joins the website's code and the app's. The bundler (metro.config.js),
// the type check (typecheck.mjs) and the list of what is left (missing.mjs) all ask here, so they always agree.
//
// The website's folder ../src and the app's folder ./src are read as ONE folder, the app's on top: for "@/shared/ui" (and
// for "./button" inside either of them) the app's file is taken when it has one with that name, else the website's. So
// the rules, the data, the words and the demo backend are the website's own files, and a screen that draws HTML there
// has a twin here, in the same place with the same name and props, that draws the phone's parts.
//
// "@web/x" is always the website's file, for a twin that wants something from its original.
const fs = require("fs");
const path = require("path");

const mobile = path.resolve(__dirname, "..");
const app = path.join(mobile, "src");
const web = path.resolve(mobile, "../src");
const ENDS = [".ts", ".tsx", ".js", ".json", "/index.ts", "/index.tsx"];

/** Packages of the website that the phone does not have, and what stands in for them. */
const PACKAGES = {
  "next/link": path.join(app, "stand-ins/next-link.tsx"),
  "next/navigation": path.join(app, "stand-ins/next-navigation.ts"),
  "@dnd-kit/core": path.join(app, "stand-ins/dnd-kit-core.tsx"),
  "react-dom": path.join(app, "stand-ins/react-dom.ts"),
  // Plain code that the website has already: taken from its own node_modules.
  clsx: path.resolve(mobile, "../node_modules/clsx/dist/clsx.mjs"),
  "tailwind-merge": path.resolve(mobile, "../node_modules/tailwind-merge/dist/bundle-mjs.mjs"),
};

/** The path inside a folder, or null when it is not in it. */
function inside(dir, file) {
  const rel = path.relative(dir, file);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)) ? rel.split(path.sep).join("/") : null;
}
const isFile = (f) => {
  try {
    return fs.statSync(f).isFile();
  } catch {
    return false;
  }
};
/** The file for a path without its ending. */
function fileAt(base) {
  if (path.extname(base) && isFile(base)) return base;
  const end = ENDS.find((e) => isFile(base + e));
  return end ? path.normalize(base + end) : null;
}

/** The file that `name` means in the file `from`; null when it is a package (or is not found). */
function find(name, from) {
  if (PACKAGES[name] && path.isAbsolute(PACKAGES[name])) return PACKAGES[name];
  if (name.startsWith("@web/")) return fileAt(path.join(web, name.slice(5)));
  let place = null;
  if (name.startsWith("@/")) place = name.slice(2);
  else if (name.startsWith(".")) {
    const full = path.resolve(path.dirname(from), name);
    place = inside(app, full) ?? inside(web, full);
  }
  if (place === null) return null;
  return fileAt(path.join(app, place)) ?? fileAt(path.join(web, place));
}

/** The website's demo backend: left out of a real build. */
const isDemo = (file) => {
  const p = inside(web, file) ?? inside(app, file);
  return p !== null && (p.startsWith("mock/") || /(^|\/)mock\.ts$/.test(p));
};

module.exports = { mobile, app, web, PACKAGES, inside, find, isDemo };
