// What the app still needs a phone version of: it follows every import from the app's first file, with the bundler's
// rule (scripts/overlay.js), and lists the website's files it meets that draw HTML or ask the browser for something the
// phone does not have. None left: the whole site is in the app.
//   npm run missing                      the numbers, part by part
//   npm run missing -- features/chat     the files of one part, with their size and who asks for them
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const { app, web, mobile, inside, find } = require("./overlay.js");

/** In the browser only. (The phone has its own localStorage, address, history and `document` for the rest: shared/phone.) */
const BROWSER = /\b(document\.(createElement|querySelector|querySelectorAll|body|activeElement|fonts|getElementById)|new (IntersectionObserver|ResizeObserver|MutationObserver|Audio|MediaRecorder|AudioContext)|navigator\.(serviceWorker|mediaDevices|locks|permissions)|createPortal|getBoundingClientRect)\b/;
const seen = new Map();
const todo = [[path.join(mobile, "index.ts"), null]];
while (todo.length) {
  const [file, by] = todo.pop();
  const known = seen.get(file);
  if (known) {
    if (by) known.by.add(by);
    continue;
  }
  const text = readFileSync(file, "utf8");
  const from = inside(web, file);
  const info = { file, from, lines: text.split("\n").length, by: new Set(by ? [by] : []), html: false, browser: null };
  seen.set(file, info);
  if (/\.(json|js)$/.test(file)) continue;
  const code = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const names = [];
  const walk = (n) => {
    if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly && !(n.importClause?.namedBindings && ts.isNamedImports(n.importClause.namedBindings) && !n.importClause.name && n.importClause.namedBindings.elements.length && n.importClause.namedBindings.elements.every((e) => e.isTypeOnly))) names.push(n.moduleSpecifier.text);
    else if (ts.isExportDeclaration(n) && n.moduleSpecifier && !n.isTypeOnly && !(n.exportClause && ts.isNamedExports(n.exportClause) && n.exportClause.elements.every((e) => e.isTypeOnly))) names.push(n.moduleSpecifier.text);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(n.arguments[0])) names.push(n.arguments[0].text);
    else if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && /^[a-z]/.test(n.tagName.getText())) info.html = true;
    ts.forEachChild(n, walk);
  };
  walk(code);
  if (from !== null) info.browser = BROWSER.exec(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""))?.[1] ?? null;
  for (const name of names) {
    const next = find(name, file);
    if (next && !/\/(stand-ins)\//.test(next)) todo.push([next, inside(web, file) ?? inside(app, file) ?? "index.ts"]);
  }
}
const left = [...seen.values()].filter((i) => i.from !== null && (i.html || i.browser)).sort((a, b) => a.from.localeCompare(b.from));
const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const partOf = (f) => f.split("/").slice(0, 2).join("/");
if (only.length) {
  for (const i of left.filter((x) => only.some((o) => x.from.startsWith(o)))) console.log(`${i.from}  ${i.lines} lines  ${i.html ? "HTML" : i.browser}  ← ${[...i.by].slice(0, 3).join(", ")}${i.by.size > 3 ? ` and ${i.by.size - 3} more` : ""}`);
} else {
  const parts = new Map();
  for (const i of left) {
    const p = parts.get(partOf(i.from)) ?? { files: 0, lines: 0 };
    parts.set(partOf(i.from), { files: p.files + 1, lines: p.lines + i.lines });
  }
  for (const [name, p] of parts) console.log(`${name.padEnd(28)} ${String(p.files).padStart(4)} files ${String(p.lines).padStart(6)} lines`);
}
const own = [...seen.values()].filter((i) => i.from === null).length;
console.log(`${left.length} left. In the app now: ${own} files of its own and ${seen.size - own - left.length} of the website's as they are.`);
