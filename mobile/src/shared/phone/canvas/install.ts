// Gives the website's code the browser's names for drawing: document.createElement("canvas" | "img"), Image, Path2D,
// ImageData, createImageBitmap, document.fonts. Called once after ../install-files.ts (whose small canvas this one takes
// the place of); what draws is loaded only when somebody first draws.
import { servePublic } from "../files";

type Names = Record<string, unknown>;
const elements = () => require("./element") as typeof import("./element");
const words = () => require("./text") as typeof import("./text");

let done = false;
export function installCanvas() {
  if (done) return;
  done = true;
  // A picture's address on the website ("/art/x.webp") is a file of the app: the list is read when one is first asked for.
  servePublic((path) => (require("../public") as typeof import("../public")).publicFile(path));
  const g = globalThis as unknown as Names, doc = g.document as Names;
  const put = (on: Names, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, enumerable: true, writable: true, value });
  /** A class that is not here before it is used: `new Path2D(…)` makes one of the real kind. */
  const later = (name: string, real: () => unknown) => {
    const get = () => {
      const made = real();
      put(g, name, made);
      return made;
    };
    Object.defineProperty(g, name, { configurable: true, enumerable: true, get, set: (v) => put(g, name, v) });
  };
  later("Path2D", () => (require("./path") as typeof import("./path")).PhonePath);
  later("ImageData", () => (require("./context") as typeof import("./context")).PhoneImageData);
  later("Image", () => elements().PhoneImage);
  put(g, "createImageBitmap", (source: unknown) => elements().bitmapOf(source));

  const before = doc.createElement as ((tag: string) => unknown) | undefined;
  put(doc, "createElement", (tag: string) => {
    const name = tag.toLowerCase();
    if (name === "canvas") return new (elements().PhoneCanvas)();
    if (name === "img") return new (elements().PhoneImage)();
    if (before) return before(tag);
    throw new Error(`The phone has no <${tag}> to make outside the page.`);
  });
  put(doc, "fonts", {
    ready: Promise.resolve(),
    /** `document.fonts.load("700 9.5px …")`. */
    load: (font: string) => words().fontsReady([words().fontOf(font)?.weight ?? 400]).then(() => []),
    check: () => true,
  });
}
