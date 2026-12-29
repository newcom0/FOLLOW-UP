// Files on the phone, with the browser's own names and rules: Blob, File, FormData, FileReader, and the short-lived
// addresses of URL.createObjectURL. The website's code that attaches, previews, reads and exports files runs here as it is.
// (React Native's own Blob can't be made from bytes, nor read.)
//
// What a file holds is a list of pieces: bytes in memory, or a stretch of a file on the phone's disk. So a 100 MB video
// that somebody picked is never read whole: cutting it, joining it and sending it only pass the pieces on.
import { Directory, File as DiskFile, FileMode, Paths } from "expo-file-system";
import { requireNativeModule } from "expo-modules-core";
import { AssetRegistry, Image as NativeImage } from "react-native";

type Bytes = Uint8Array<ArrayBuffer>;
/** A stretch of a file on the phone. */
interface Stretch {
  uri: string;
  at: number;
  size: number;
}
type Piece = Bytes | Stretch;

const inside = new WeakMap<object, readonly Piece[]>();
const sizeOf = (p: Piece) => (p instanceof Uint8Array ? p.length : p.size);
const total = (pieces: readonly Piece[]) => pieces.reduce((n, p) => n + sizeOf(p), 0);

const utf8 = new TextEncoder();
/** Half an emoji becomes "\ufffd", as in the browser. */
const encode = (s: string) => utf8.encode(s.toWellFormed?.() ?? s) as Bytes;
const refused = (name: string, words: string) => new DOMException(words, name);

/* ── Reading ── */

/** One read of the disk at a time stays small enough for the phone's memory. */
const CHUNK = 1 << 20;

async function readStretch({ uri, at, size }: Stretch): Promise<Bytes> {
  let read: Bytes;
  try {
    const file = new DiskFile(uri);
    if (at === 0 && file.size === size) read = await file.bytes();
    else {
      const handle = file.open(FileMode.ReadOnly);
      try {
        handle.offset = at;
        read = await handle.readBytes(size);
      } finally {
        handle.close();
      }
    }
  } catch {
    throw refused("NotFoundError", "The file is no longer on the phone.");
  }
  if (read.length !== size) throw refused("NotReadableError", "The file has changed since it was chosen.");
  return read;
}

/** Everything, in bytes of its own (whoever gets them may change them). */
async function readAll(pieces: readonly Piece[]): Promise<Bytes> {
  if (pieces.length === 1) return pieces[0] instanceof Uint8Array ? pieces[0].slice() : readStretch(pieces[0]);
  const out = new Uint8Array(total(pieces));
  let at = 0;
  for (const p of pieces) {
    out.set(p instanceof Uint8Array ? p : await readStretch(p), at);
    at += sizeOf(p);
  }
  return out;
}

/** The pieces between two places. Nothing is read or copied. */
function cut(pieces: readonly Piece[], from: number, to: number): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const p of pieces) {
    const size = sizeOf(p), a = Math.max(0, from - at), b = Math.min(size, to - at);
    if (b > a) out.push(p instanceof Uint8Array ? p.subarray(a, b) : { uri: p.uri, at: p.at + a, size: b - a });
    at += size;
  }
  return out;
}

/* ── Blob and File ── */

/** A type outside plain letters counts as none, and it is kept in small letters. */
const cleanType = (type: unknown) => {
  const t = type === undefined ? "" : String(type);
  return /[^\x20-\x7e]/.test(t) ? "" : t.toLowerCase();
};

function pieceOf(part: unknown, native: boolean): readonly Piece[] {
  if (part instanceof ArrayBuffer) return [new Uint8Array(part.slice(0))];
  if (ArrayBuffer.isView(part)) return [new Uint8Array((part.buffer as ArrayBuffer).slice(part.byteOffset, part.byteOffset + part.byteLength))];
  const known = typeof part === "object" && part !== null ? inside.get(part) : undefined;
  if (known) return known;
  if (part instanceof DiskFile) return [{ uri: part.uri, at: 0, size: part.size }];
  const text = String(part);
  return [encode(native ? text.replace(/\r\n?/g, "\n") : text)];
}

/** What a blob or a file says of itself: not on the object, so that nothing can change it (nor JSON see it). */
const facts = new WeakMap<object, { type: string; name?: string; lastModified?: number }>();
/** A place in a blob, as browsers take it: the nearest whole number, and of two that are as near, the even one. */
const place = (n: unknown) => {
  const at = Number(n), low = Math.floor(at);
  if (Number.isNaN(at)) return 0;
  return at - low === 0.5 ? low + Math.abs(low % 2) : Math.round(at);
};

export class PhoneBlob implements Blob {
  constructor(parts?: Iterable<unknown>, options?: BlobPropertyBag) {
    if (parts !== undefined && (typeof parts !== "object" || parts === null || typeof parts[Symbol.iterator] !== "function"))
      throw new TypeError("Failed to construct 'Blob': The provided value cannot be converted to a sequence.");
    if (options !== undefined && options !== null && typeof options !== "object" && typeof options !== "function")
      throw new TypeError("Failed to construct 'Blob': The options are not an object.");
    const endings = options?.endings ?? "transparent";
    if (endings !== "transparent" && endings !== "native") throw new TypeError(`Failed to construct 'Blob': '${String(endings)}' is not a valid value of 'endings'.`);
    const pieces: Piece[] = [];
    for (const part of parts ?? []) for (const p of pieceOf(part, endings === "native")) if (sizeOf(p)) pieces.push(p);
    inside.set(this, pieces);
    facts.set(this, { type: cleanType(options?.type) });
  }
  get size() {
    return total(inside.get(this)!);
  }
  get type() {
    return facts.get(this)!.type;
  }

  /** From `start` to before `end`; below zero counts from the end. The type is `type`, or none. */
  slice(start?: number, end?: number, type?: string): Blob {
    const { size } = this;
    const from = (n: number | undefined, missing: number) => {
      if (n === undefined) return missing;
      const at = place(n);
      return at < 0 ? Math.max(size + at, 0) : Math.min(at, size);
    };
    return holding(new PhoneBlob([], { type }), cut(inside.get(this)!, from(start, 0), from(end, size)));
  }
  async bytes(): Promise<Bytes> {
    return readAll(inside.get(this)!);
  }
  async arrayBuffer(): Promise<ArrayBuffer> {
    return (await this.bytes()).buffer;
  }
  async text(): Promise<string> {
    return new TextDecoder().decode(await this.bytes());
  }
  stream(): ReadableStream<Bytes> {
    const pieces = inside.get(this)!, size = this.size;
    let at = 0;
    return new ReadableStream<Bytes>({
      async pull(to) {
        if (at >= size) return to.close();
        const next = Math.min(size, at + CHUNK);
        const read = await readAll(cut(pieces, at, next));
        at = next;
        to.enqueue(read);
        if (at >= size) to.close();
      },
    });
  }
  get [Symbol.toStringTag]() {
    return "Blob";
  }
}

/** Puts pieces that are already there in a new blob or file. */
function holding<T extends PhoneBlob>(it: T, pieces: Piece[]): T {
  inside.set(it, pieces);
  return it;
}

export class PhoneFile extends PhoneBlob implements File {
  constructor(parts: Iterable<unknown>, name: string, options?: FilePropertyBag) {
    if (arguments.length < 2) throw new TypeError(`Failed to construct 'File': 2 arguments required, but only ${arguments.length} present.`);
    super(parts, options);
    const at = options?.lastModified;
    Object.assign(facts.get(this)!, { name: String(name), lastModified: at === undefined ? Date.now() : Math.trunc(Number(at)) || 0 });
  }
  get name() {
    return facts.get(this)!.name!;
  }
  get lastModified() {
    return facts.get(this)!.lastModified!;
  }
  get webkitRelativePath() {
    return "";
  }
  get [Symbol.toStringTag]() {
    return "File";
  }
}

/* ── FormData ── */

type Entry = [string, string | PhoneFile];
/** A file in a form always has a name: its own, the one given beside it, or "blob". */
function entryOf(how: string, given: unknown[]): Entry {
  const [name, value, fileName] = given;
  if (given.length < 2) throw new TypeError(`Failed to execute '${how}' on 'FormData': 2 arguments required, but only ${given.length} present.`);
  if (!(value instanceof PhoneBlob)) {
    if (given.length > 2 && fileName !== undefined) throw new TypeError(`Failed to execute '${how}' on 'FormData': parameter 2 is not of type 'Blob'.`);
    return [String(name), String(value)];
  }
  if (value instanceof PhoneFile && fileName === undefined) return [String(name), value];
  const called = fileName === undefined ? "blob" : String(fileName);
  return [String(name), new PhoneFile([value], called, { type: value.type, lastModified: value instanceof PhoneFile ? value.lastModified : undefined })];
}

export class PhoneFormData {
  private list: Entry[] = [];
  append(...given: unknown[]) {
    this.list.push(entryOf("append", given));
  }
  /** Takes the place of the first of that name; the others of that name go. */
  set(...given: unknown[]) {
    const entry = entryOf("set", given), first = this.list.findIndex(([n]) => n === entry[0]);
    if (first < 0) this.list.push(entry);
    else this.list = this.list.flatMap((e, i) => (i === first ? [entry] : e[0] === entry[0] ? [] : [e]));
  }
  delete(name: string) {
    this.list = this.list.filter(([n]) => n !== String(name));
  }
  get(name: string) {
    return this.list.find(([n]) => n === String(name))?.[1] ?? null;
  }
  getAll(name: string) {
    return this.list.filter(([n]) => n === String(name)).map(([, v]) => v);
  }
  has(name: string) {
    return this.list.some(([n]) => n === String(name));
  }
  forEach(each: (value: string | PhoneFile, name: string, form: this) => void, on?: unknown) {
    for (const [name, value] of [...this.list]) each.call(on, value, name, this);
  }
  *entries(): IterableIterator<Entry> {
    for (let i = 0; i < this.list.length; i++) yield [...this.list[i]];
  }
  *keys() {
    for (const [name] of this.entries()) yield name;
  }
  *values() {
    for (const [, value] of this.entries()) yield value;
  }
  [Symbol.iterator]() {
    return this.entries();
  }
  get [Symbol.toStringTag]() {
    return "FormData";
  }
}

for (const [made, name] of [[PhoneBlob, "Blob"], [PhoneFile, "File"], [PhoneFormData, "FormData"]] as const) Object.defineProperty(made, "name", { value: name });

/**
 * The form as it is sent, "multipart/form-data" with its border in the type. Names go in their own letters as browsers
 * send them (the phone's own way writes "تقرير.pdf" as "%D8%AA%D9%82…", and that is what the server would keep).
 */
export function multipart(form: PhoneFormData): Blob {
  const border = `----followupform${[1, 2, 3].map(() => Math.random().toString(36).slice(2, 10)).join("")}`;
  const lines = (s: string) => s.replace(/\r\n|\r|\n/g, "\r\n");
  const name = (s: string) => s.replace(/\n/g, "%0A").replace(/\r/g, "%0D").replace(/"/g, "%22");
  const parts: unknown[] = [];
  for (const [key, value] of form) {
    const head = `--${border}\r\nContent-Disposition: form-data; name="${name(lines(key))}"`;
    if (typeof value === "string") parts.push(`${head}\r\n\r\n${lines(value)}\r\n`);
    else parts.push(`${head}; filename="${name(value.name)}"\r\nContent-Type: ${value.type || "application/octet-stream"}\r\n\r\n`, value, "\r\n");
  }
  parts.push(`--${border}--\r\n`);
  return new PhoneBlob(parts, { type: `multipart/form-data; boundary=${border}` });
}

/* ── FileReader (the older way to read a file) ── */

type Reads = "onloadstart" | "onprogress" | "onload" | "onabort" | "onerror" | "onloadend";
interface ReadEvent {
  type: string;
  target: PhoneFileReader;
  loaded: number;
  total: number;
  lengthComputable: true;
}
export class PhoneFileReader {
  static readonly EMPTY = 0;
  static readonly LOADING = 1;
  static readonly DONE = 2;
  readyState = 0;
  result: string | ArrayBuffer | null = null;
  error: unknown = null;
  onloadstart: ((e: ReadEvent) => void) | null = null;
  onprogress: ((e: ReadEvent) => void) | null = null;
  onload: ((e: ReadEvent) => void) | null = null;
  onabort: ((e: ReadEvent) => void) | null = null;
  onerror: ((e: ReadEvent) => void) | null = null;
  onloadend: ((e: ReadEvent) => void) | null = null;
  private heard: [string, (e: ReadEvent) => void][] = [];
  private turn = 0;

  addEventListener(type: string, listener: (e: ReadEvent) => void) {
    this.heard.push([type, listener]);
  }
  removeEventListener(type: string, listener: (e: ReadEvent) => void) {
    this.heard = this.heard.filter(([t, l]) => t !== type || l !== listener);
  }
  private say(type: string, size: number) {
    const e: ReadEvent = { type, target: this, loaded: size, total: size, lengthComputable: true };
    this[`on${type}` as Reads]?.(e);
    for (const [t, l] of [...this.heard]) if (t === type) l(e);
  }
  private read(blob: Blob, as: (bytes: Bytes) => string | ArrayBuffer) {
    if (!(blob instanceof PhoneBlob)) throw new TypeError("Failed to read: parameter 1 is not of type 'Blob'.");
    if (this.readyState === 1) throw refused("InvalidStateError", "The object is already busy reading Blobs.");
    const turn = ++this.turn;
    this.readyState = 1;
    this.result = this.error = null;
    blob.bytes().then(
      (bytes) => {
        if (turn !== this.turn) return;
        this.say("loadstart", 0);
        this.say("progress", bytes.length);
        this.readyState = 2;
        this.result = as(bytes);
        this.say("load", bytes.length);
        if (turn === this.turn) this.say("loadend", bytes.length);
      },
      (error) => {
        if (turn !== this.turn) return;
        this.readyState = 2;
        this.error = error;
        this.say("error", 0);
        if (turn === this.turn) this.say("loadend", 0);
      },
    );
  }
  readAsArrayBuffer = (blob: Blob) => this.read(blob, (b) => b.buffer);
  readAsText = (blob: Blob, label?: string) => this.read(blob, (b) => decode(b, label));
  readAsBinaryString = (blob: Blob) => this.read(blob, binary);
  readAsDataURL = (blob: Blob) => this.read(blob, (b) => `data:${blob.type || "application/octet-stream"};base64,${base64Of(b)}`);
  abort() {
    if (this.readyState !== 1) return;
    this.turn++;
    this.readyState = 2;
    this.result = null;
    this.say("abort", 0);
    this.say("loadend", 0);
  }
}
const decode = (bytes: Bytes, label = "utf-8") => {
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
};

/* ── Bytes and letters ── */

function binary(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x2000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x2000) as unknown as number[]);
  return text;
}
export const base64Of = (bytes: Uint8Array) => btoa(binary(bytes));
export function bytesOf(base64: string): Bytes {
  const text = atob(base64), out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

/** The kinds of files the site takes and makes: the ending of each. */
const ENDINGS: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/svg+xml": "svg", "image/bmp": "bmp", "image/avif": "avif",
  "application/pdf": "pdf", "text/plain": "txt", "text/csv": "csv", "text/markdown": "md", "text/html": "html", "application/json": "json", "application/zip": "zip",
  "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/webm": "weba", "audio/wav": "wav", "audio/aac": "aac",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/3gpp": "3gp",
};
const TYPES: Record<string, string> = { ...Object.fromEntries(Object.entries(ENDINGS).map(([type, end]) => [end, type])), jpeg: "image/jpeg", htm: "text/html" };
/** What kind of file a name says it is; "" when its ending says nothing. */
export const typeOfName = (name: string) => TYPES[/\.([a-z\d]+)$/i.exec(name)?.[1].toLowerCase() ?? ""] ?? "";
export const endingOf = (type: string) => ENDINGS[type.split(";")[0].trim()] ?? "";

/** A name that every phone and every other app takes, in its own letters (at most 200 bytes with its ending). */
export function safeName(name: string, type = "") {
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, "-").replace(/^[.\s]+|\s+$/g, "") || "file";
  const dot = clean.lastIndexOf("."), end = dot > 0 && clean.length - dot <= 11 ? clean.slice(dot) : "";
  let start = end ? clean.slice(0, dot) : clean;
  while (encode(start).length > 200 - end.length) start = Array.from(start).slice(0, -1).join("");
  const known = end || !type ? "" : endingOf(type);
  return start + (end || (known && `.${known}`));
}

/* ── On the disk ── */

/** Files that another part of the phone wants as a file (a picture to draw, a sound to play, one to share). */
const made = new Directory(Paths.cache, "made");
let ready = false, number = 0;
/** A place for one file, in a folder of its own, so that it keeps its name. The old ones go when the app starts. */
export function newPlace(name: string): DiskFile {
  if (!ready) {
    ready = true;
    try {
      if (made.exists) made.delete();
    } catch {
      // Somebody still holds one of them: they stay until the next start.
    }
  }
  const folder = new Directory(made, `${Date.now().toString(36)}-${number++}`);
  folder.create({ intermediates: true, idempotent: true });
  // As a whole address: given apart, the name's "[" would be refused.
  return new DiskFile(`${folder.uri.replace(/\/$/, "")}/${encodeURIComponent(name)}`);
}

/** Where a blob already lies on the disk. */
const placed = new WeakMap<object, string>();
const wholeFile = (pieces: readonly Piece[]) => {
  const one = pieces[0];
  return pieces.length === 1 && !(one instanceof Uint8Array) && one.at === 0 && new DiskFile(one.uri).size === one.size ? one.uri : null;
};
const nameFor = (blob: Blob, name?: string) => safeName(name ?? (blob instanceof PhoneFile ? blob.name : "file"), blob.type);

async function writeTo(pieces: readonly Piece[], to: DiskFile) {
  const whole = wholeFile(pieces);
  if (whole) return new DiskFile(whole).copy(to, { overwrite: true });
  to.create({ intermediates: true, overwrite: true });
  const handle = to.open(FileMode.WriteOnly);
  try {
    const size = total(pieces);
    for (let at = 0; at < size; at += CHUNK) await handle.writeBytes(await readAll(cut(pieces, at, Math.min(size, at + CHUNK))));
  } finally {
    handle.close();
  }
}

/** The blob as a file on the phone ("file://…"), written once. `name`: the name others will see (sharing, saving). */
export async function uriOf(source: Blob | string, name?: string): Promise<string> {
  const blob = typeof source === "string" ? await blobAt(source) : source;
  const pieces = inside.get(blob);
  if (!pieces) throw new TypeError("Not a file of this app.");
  const known = placed.get(blob) ?? wholeFile(pieces);
  if (known && (!name || decodeURIComponent(known.split("/").pop()!) === nameFor(blob, name))) return known;
  const to = newPlace(nameFor(blob, name));
  await writeTo(pieces, to);
  if (!known) placed.set(blob, to.uri);
  return to.uri;
}
/** Takes away the copy that `uriOf` wrote (a form that was sent). The person's own file is never touched. */
export function dropCopy(blob: Blob) {
  const uri = placed.get(blob);
  placed.delete(blob);
  try {
    if (uri) new DiskFile(uri).parentDirectory.delete();
  } catch {
    // It goes at the next start.
  }
}
/** The same at once, for drawing: only what is in memory (or is a whole file already) can be. */
function uriNow(blob: Blob): string | null {
  const pieces = inside.get(blob)!, known = placed.get(blob) ?? wholeFile(pieces);
  if (known) return known;
  if (pieces.some((p) => !(p instanceof Uint8Array))) return null;
  const to = newPlace(nameFor(blob)), all = new Uint8Array(total(pieces));
  let at = 0;
  for (const p of pieces) {
    all.set(p as Bytes, at);
    at += sizeOf(p);
  }
  to.writeSync(all);
  placed.set(blob, to.uri);
  return to.uri;
}

/** A file of the phone as the website's File. `type`: what the phone said it is; else its name's ending decides. */
export async function fileFromUri(uri: string, name?: string, type?: string | null): Promise<File> {
  const called = name || decodeURIComponent(uri.split(/[?#]/)[0].split("/").pop() || "file");
  const kind = type || typeOfName(called);
  if (/^(data|blob|https?):/i.test(uri)) {
    const blob = await blobAt(uri);
    return new PhoneFile([blob], called, { type: type || blob.type || kind }) as unknown as File;
  }
  let file = new DiskFile(uri);
  // Another app's file can be taken back at any time, and its size may be a guess: a copy of our own.
  if (/^content:/i.test(uri)) {
    const own = newPlace(safeName(called, kind));
    await file.copy(own);
    file = own;
  }
  if (!file.exists) throw refused("NotFoundError", "The file is no longer on the phone.");
  return holding(new PhoneFile([], called, { type: kind || file.type || "", lastModified: file.lastModified ?? undefined }), file.size ? [{ uri: file.uri, at: 0, size: file.size }] : []) as unknown as File;
}

/* ── Addresses: blob:, data:, file:, and the website's own files ("/badges/x.webp") ── */

const ORIGIN = "https://app.local";
const open = new Map<string, Blob>();
/** A picture that is already on the screen stays there after its address is given back. */
const drawn = new Map<string, string>();

export function createObjectURL(blob: Blob): string {
  if (!(blob instanceof PhoneBlob)) throw new TypeError("Failed to execute 'createObjectURL' on 'URL': Overload resolution failed.");
  const url = `blob:${ORIGIN}/${crypto.randomUUID()}`;
  open.set(url, blob);
  return url;
}
export const revokeObjectURL = (url: string) => void open.delete(url.split("#")[0]);
/** What an address of createObjectURL stands for, while it is still good. */
export const blobOf = (url: string) => open.get(url.split("#")[0]) ?? null;

/** What finds a file of the website's public folder: its place in the app. (./public.ts has the list.) */
type FindPublic = (path: string) => { uri: string } | number | null | undefined;
let findPublic: FindPublic = () => null;
export const servePublic = (find: FindPublic) => void (findPublic = find);
const publicPath = (src: string) => (src.startsWith(`${ORIGIN}/`) ? src.slice(ORIGIN.length) : src.startsWith("/") && !src.startsWith("//") ? src : null);

/** Whether an address leads to something inside the phone, and not to a server. */
export const isLocal = (url: string) => /^(blob|data|file|content):/i.test(url) || publicPath(url) !== null;

function fromData(url: string): Blob {
  const comma = url.indexOf(",");
  if (comma < 0) throw new TypeError("Failed to fetch");
  const about = url.slice(5, comma), coded = /;\s*base64\s*$/i.test(about);
  const said = about.replace(/;\s*base64\s*$/i, "").trim();
  const type = !said || said.startsWith(";") ? `text/plain${said || ";charset=US-ASCII"}` : said;
  const body = url.slice(comma + 1).split("#")[0];
  if (coded) return new PhoneBlob([bytesOf((body.includes("%") ? decodeURIComponent(body) : body).replace(/\s+/g, ""))], { type });
  // "%41" is one byte, whatever letters it would make.
  const text = encode(body), out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const hex = text[i] === 0x25 ? String.fromCharCode(text[i + 1], text[i + 2]) : "";
    if (/^[\da-f]{2}$/i.test(hex)) {
      out.push(parseInt(hex, 16));
      i += 2;
    } else out.push(text[i]);
  }
  return new PhoneBlob([Uint8Array.from(out)], { type });
}

/** What is at an address, wherever it is. */
export async function blobAt(url: string): Promise<Blob> {
  if (/^blob:/i.test(url)) {
    const blob = blobOf(url);
    if (!blob) throw new TypeError("Failed to fetch");
    return blob;
  }
  if (/^data:/i.test(url)) return fromData(url);
  if (/^(file|content):/i.test(url)) return fileFromUri(url);
  const path = publicPath(url);
  if (path) {
    const found = findPublic(path.split(/[?#]/)[0]);
    if (!found) throw new TypeError(`Failed to fetch: the app has no ${path}`);
    const { uri, name, type } = await assetFile(found);
    return fileFromUri(uri, name, type);
  }
  const answer = await fetch(url);
  if (!answer.ok) throw new TypeError(`The file answered ${answer.status}`);
  return answer.blob();
}
/** A file that came with the app (`require("….webp")`), copied out of the app the first time it is read. */
export async function assetFile(found: { uri: string } | number): Promise<{ uri: string; name?: string; type?: string }> {
  if (typeof found !== "number") return found;
  const about = AssetRegistry.getAssetByID(found);
  if (!about) throw new TypeError("Failed to fetch: no such file in the app.");
  // The packer's own copier: in the installed app such a file has no path, only a name inside the package.
  const copier = requireNativeModule<{ downloadAsync(from: string, hash: string | null, end: string): Promise<string> }>("ExpoAsset");
  const uri = await copier.downloadAsync(NativeImage.resolveAssetSource(found)!.uri, about.hash, about.type);
  const name = `${about.name}.${about.type}`;
  return { uri, name, type: typeOfName(name) };
}

/** A long "data:" picture is written to the disk once: the phone's picture view takes long addresses badly. */
const LONG = 24_000;
const written = new Map<string, string>();
/** Two different pictures never agree on so many letters from all over them. */
function marks(url: string) {
  let out = `${url.length}`;
  for (let i = 0; i < 48; i++) out += `/${url.substr(Math.floor((i * (url.length - 48)) / 47), 48)}`;
  return out;
}

/** What React Native's Image takes for an <img src>; null when there is nothing to draw. */
export function imageSource(src: string | null | undefined): { uri: string } | number | null {
  if (!src) return null;
  if (/^blob:/i.test(src)) {
    const blob = blobOf(src);
    const uri = blob ? uriNow(blob) : drawn.get(src);
    if (!uri) return null;
    drawn.set(src, uri);
    return { uri };
  }
  if (/^data:/i.test(src)) {
    if (src.length < LONG || !/^data:[^,]*;base64,/i.test(src)) return { uri: src };
    const key = marks(src);
    let uri = written.get(key);
    if (!uri) {
      const comma = src.indexOf(","), to = newPlace(safeName("picture", src.slice(5, comma).split(";")[0]));
      to.writeSync(src.slice(comma + 1), { encoding: "base64" });
      written.set(key, (uri = to.uri));
    }
    return { uri };
  }
  const path = publicPath(src);
  if (path) return findPublic(path.split(/[?#]/)[0]) ?? null;
  return { uri: src };
}
