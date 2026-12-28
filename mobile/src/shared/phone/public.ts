// The website's own pictures (../public) in the app: "/art/x.webp", "/emoji-apple/1f600.webp"… → the file inside the
// package. The packer reads the folders itself, so a new picture there needs no line here. The songs are not among them.
interface Found {
  (name: string): number;
  keys: () => string[];
}
type Packer = { context: (folder: string, deep: boolean, names: RegExp, mode: "sync") => Found };
const pictures = (require as unknown as Packer).context("../../../../public", true, /^\.\/(art|badges|emoji-apple|icons|themes)\/[^/]+\.(webp|png)$/, "sync");

let names: Set<string> | null = null;
/** The picture at this address of the website (`?v=2` and the like are left out), or null: the app has none there. */
export function publicFile(path: string): number | null {
  names ??= new Set(pictures.keys());
  const name = `.${path.split(/[?#]/)[0]}`;
  return names.has(name) ? pictures(name) : null;
}
