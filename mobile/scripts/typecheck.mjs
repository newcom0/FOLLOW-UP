// The type check, with the bundler's own rule for which file an import means (scripts/overlay.js). Plain `tsc` can't do
// that for the imports inside the website's files.
//   npm run typecheck                       everything
//   npm run typecheck -- features/chat      only what is wrong in these folders (the whole app is still read)
// At most two run at the same time on this computer: each needs more than 1 GB of memory.
import { mkdirSync, rmdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const { mobile, app, web, PACKAGES, inside, find } = require("./overlay.js");

const locks = [1, 2].map((n) => path.join(os.tmpdir(), `p3-typecheck-${n}`));
const mine = await (async () => {
  for (;;) {
    for (const dir of locks) {
      try {
        mkdirSync(dir);
        return dir;
      } catch {
        // Left behind by a check that was stopped.
        try {
          if (Date.now() - statSync(dir).mtimeMs > 240_000) rmdirSync(dir);
        } catch {}
      }
    }
    await new Promise((ok) => setTimeout(ok, 700));
  }
})();
const free = () => {
  try {
    rmdirSync(mine);
  } catch {}
};
process.on("exit", free);
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(1));

const { config } = ts.readConfigFile(path.join(mobile, "tsconfig.json"), ts.sys.readFile);
const { options, fileNames } = ts.parseJsonConfigFileContent(config, ts.sys, mobile);
const host = ts.createCompilerHost(options);
const cache = ts.createModuleResolutionCache(mobile, (f) => f, options);
const packageFrom = path.join(app, "index.ts");
const EXT = { ".ts": ts.Extension.Ts, ".tsx": ts.Extension.Tsx, ".js": ts.Extension.Js, ".json": ts.Extension.Json };
host.resolveModuleNameLiterals = (names, from, redirect, opts) =>
  names.map((literal) => {
    const name = literal.text;
    const ours = inside(app, from) !== null || inside(web, from) !== null;
    const file = ours ? find(name, from) : null;
    // Plain code from the website's own packages (clsx): its types are beside it.
    if (file && !EXT[path.extname(file)]) return ts.resolveModuleName(name, path.join(web, "index.ts"), opts, host, cache, redirect);
    if (file) return { resolvedModule: { resolvedFileName: file, extension: EXT[path.extname(file)], isExternalLibraryImport: false } };
    // React's own types, one copy for both.
    const react = /^react(\/.*)?$/.exec(name);
    if (react) return ts.resolveModuleName(name, packageFrom, opts, host, cache, redirect);
    return ts.resolveModuleName(PACKAGES[name] ?? name, ours && !name.startsWith(".") ? packageFrom : from, opts, host, cache, redirect);
  });

const program = ts.createProgram({ rootNames: fileNames, options, host });
const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const all = ts.getPreEmitDiagnostics(program);
/** Unused names in the website's files are the website's business. */
const seen = all.filter((d) => {
  const file = d.file && path.resolve(d.file.fileName);
  if (!file) return true;
  const own = inside(app, file), theirs = inside(web, file);
  if (theirs !== null && (d.code === 6133 || d.code === 6196)) return false;
  const p = own ?? theirs ?? file;
  return !only.length || only.some((o) => p.startsWith(o));
});
console.log(ts.formatDiagnostics(seen, { getCanonicalFileName: (f) => f, getCurrentDirectory: () => mobile, getNewLine: () => "\n" }));
console.log(`${seen.length} wrong${only.length ? ` in ${only.join(", ")} (${all.length} everywhere)` : ""}; ${program.getSourceFiles().filter((f) => !f.fileName.includes("node_modules")).length} files read`);
free();
process.exit(seen.length ? 1 : 0);
