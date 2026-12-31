// The website's own pictures (../public) in the app: "/art/x.webp", "/emoji-apple/1f600.webp"… → the file inside the
// package. The packer reads the folders itself, so a new picture there needs no line here. The songs are not among them.
//
// The 3,800 emoji are not pictures of the packer but plain files in the APK (scripts/build-android.mjs), read by their
// name: the phone looks at each of the packer's pictures at every start, and an update would list them all. An emoji that
// is newer than the APK shows as the phone's own (shared/ui/emoji-text.tsx) until the next one.
interface Found {
  (name: string): number;
  keys: () => string[];
}
type Packer = { context: (folder: string, deep: boolean, names: RegExp, mode: "sync") => Found };
const pictures = (require as unknown as Packer).context("../../../../public", true, /^\.\/(art|badges|icons|scenes|themes)\/[^/]+\.(webp|png)$/, "sync");

let names: Set<string> | null = null;
/** The picture at this address of the website (`?v=2` and the like are left out), or null: the app has none there. */
export function publicFile(path: string): number | { uri: string } | null {
  names ??= new Set(pictures.keys());
  const name = `.${path.split(/[?#]/)[0]}`;
  if (/^\.\/emoji-apple\/[\w-]+\.webp$/.test(name)) return { uri: `asset://${name.slice(1)}` };
  return names.has(name) ? pictures(name) : null;
}
