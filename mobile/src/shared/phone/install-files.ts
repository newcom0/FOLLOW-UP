// Gives the website's code the browser's names for files, pictures and the clipboard, over the phone's own:
//   Blob, File, FormData, FileReader, URL.createObjectURL     ./files.ts
//   fetch of blob:, data:, file: and the site's own files     here
//   document.createElement("canvas"), Image, createImageBitmap, document.fonts    ./canvas
//   document.createElement("a" | "video"), window.open        here
//   window.print                                              ./paper.ts
//   navigator.clipboard with pictures, ClipboardItem          ./clipboard-pictures.ts
//   crypto.getRandomValues, crypto.randomUUID                 here
// Called once, at the start of the app (src/app/root.tsx). What draws or plays is loaded only when it is first asked for.
import { uuid } from "expo-modules-core";
import { givePickers } from "@/html";
import { follow } from "./address";
import { installCanvas } from "./canvas/install";
import { clipboard, PictureItem } from "./clipboard-pictures";
import { blobAt, blobOf, createObjectURL, isLocal, multipart, PhoneBlob, PhoneFile, PhoneFileReader, PhoneFormData, revokeObjectURL, servePublic } from "./files";
import { pickFiles } from "./pick-files";
import { publicFile } from "./public";
import { openFile, saveFrom } from "./save";

type Names = Record<string, unknown>;
const put = (on: Names, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, enumerable: true, writable: true, value });

/* ── Random numbers: the phone's own secure ones, which it gives as uuids ── */
const random = {
  getRandomValues<T extends ArrayBufferView | null>(into: T): T {
    if (!into) return into;
    const out = new Uint8Array(into.buffer, into.byteOffset, into.byteLength);
    for (let at = 0; at < out.length; ) {
      const hex = uuid.v4().replace(/-/g, "");
      // Of its 16 bytes two (6 and 8) hold fixed marks: the others are used.
      for (let i = 0; i < 16 && at < out.length; i++) if (i !== 6 && i !== 8) out[at++] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
    }
    return into;
  },
  randomUUID: () => uuid.v4(),
};

/* ── fetch ── */
function withLocal(net: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (isLocal(url)) {
      init?.signal?.throwIfAborted();
      const blob = await blobAt(url);
      init?.signal?.throwIfAborted();
      const answer = new Response(blob, { status: 200, headers: { "Content-Type": blob.type, "Content-Length": String(blob.size) } });
      return Object.defineProperty(answer, "url", { value: url });
    }
    const body = init?.body as unknown;
    if (body instanceof PhoneFormData) {
      const whole = multipart(body), headers = new Headers(init!.headers);
      headers.set("Content-Type", whole.type);
      return net(input, { ...init, headers, body: await whole.arrayBuffer() });
    }
    return net(input, init);
  };
}

/* ── document.createElement, for the things that are never put on the page ── */

/** A link that code makes and presses: with `download` it saves a file, without it it leads somewhere. */
function anchor() {
  const link = {
    href: "",
    download: undefined as string | undefined,
    target: "",
    rel: "",
    style: {},
    setAttribute: (name: string, value: string) => void Object.assign(link, { [name]: value }),
    remove() {},
    click() {
      if (link.download === undefined) return void window.open(link.href, link.target);
      saveFrom(link.href, link.download);
    },
  };
  return link;
}
const makes: Record<string, () => unknown> = {
  a: anchor,
  video: () => (require("./video-element") as typeof import("./video-element")).videoStandIn(),
};

let installed = false;
export function installFiles() {
  if (installed) return;
  installed = true;
  const g = globalThis as unknown as Names, doc = g.document as Names, nav = g.navigator as Names;
  put(g, "Blob", PhoneBlob);
  put(g, "File", PhoneFile);
  put(g, "FormData", PhoneFormData);
  put(g, "FileReader", PhoneFileReader);
  Object.assign(g.URL as object, { createObjectURL, revokeObjectURL });
  g.crypto ??= random;
  put(g, "fetch", withLocal(g.fetch as typeof fetch));

  installCanvas();
  const others = doc.createElement as (tag: string) => unknown;
  put(doc, "createElement", (tag: string) => makes[tag.toLowerCase()]?.() ?? others(tag));

  put(g, "ClipboardItem", PictureItem);
  Object.defineProperty(nav, "clipboard", { configurable: true, value: clipboard });
  /** No page of this app shows a PDF inside itself: shared/ui/pdf-window.tsx opens the phone's own viewer. */
  if (nav.pdfViewerEnabled === undefined) Object.defineProperty(nav, "pdfViewerEnabled", { configurable: true, value: false });

  // "Open in a new tab": a file opens in the phone's app for it, the rest as a link does.
  g.open = (href: string | URL = "") => {
    const url = String(href), blob = blobOf(url);
    if (blob) void openFile(blob);
    else if (url) follow(url);
    return null;
  };
  // `<input type="file">`, and the pictures of the website's public folder.
  givePickers({ files: pickFiles });
  servePublic(publicFile);
  g.print = () => (require("./paper") as typeof import("./paper")).printPage();
}
