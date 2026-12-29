// `localStorage` for the phone: the same calls as the browser's, kept in files of the app (expo-file-system), one file for
// each key. What is asked for is read once and then answered from memory; a change is written a moment later, so a list of
// quick changes is one write, and at once when the app goes to the background.
//
// Each value is written beside its file and then takes its place, so an app that is stopped in the middle keeps the old one
// whole. A big value (the demo's whole database is one) is written by the phone on the side: the app only hands it over.
//
// The session (its token) is kept in the phone's encrypted store instead (expo-secure-store).
import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { SESSION_KEY } from "@/shared/lib/boot";

const SECRET: readonly string[] = [SESSION_KEY];
const WRITE_AFTER = 350;
/** From this many letters on, a value is written on the side. */
const BIG = 16_000;

class KeptStorage implements Storage {
  private dir = new Directory(Paths.document, "kept");
  /** Where a value is written before it takes its place. */
  private next = new Directory(Paths.document, "kept-next");
  /** null: known to be missing. */
  private known = new Map<string, string | null>();
  private names: Set<string>;
  private dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The big value that is being written now: the next one of its name waits for it. */
  private writing = new Map<string, Promise<void>>();
  private count = 0;

  constructor() {
    for (const d of [this.dir, this.next]) if (!d.exists) d.create({ intermediates: true, idempotent: true });
    // What a stopped app was still writing.
    for (const left of this.next.list()) left.delete();
    this.names = new Set(this.dir.list().map((f) => decodeURIComponent(f.uri.split("/").filter(Boolean).pop()!)));
    AppState.addEventListener("change", (state) => state !== "active" && this.flush(true));
  }
  private file = (key: string) => new File(this.dir, encodeURIComponent(key));

  get length() {
    return this.names.size;
  }
  key(i: number) {
    return [...this.names][i] ?? null;
  }
  getItem(key: string) {
    const known = this.known.get(key);
    if (known !== undefined) return known;
    let value: string | null = null;
    try {
      if (SECRET.includes(key)) value = SecureStore.getItem(key);
      else if (this.names.has(key)) value = this.file(key).textSync();
    } catch {
      // A file that can't be read counts as missing: whoever asks starts from nothing, as in a new browser.
    }
    this.known.set(key, value);
    return value;
  }
  setItem(key: string, value: string) {
    const text = String(value);
    if (this.getItem(key) === text) return;
    this.known.set(key, text);
    this.names.add(key);
    this.later(key);
  }
  removeItem(key: string) {
    if (this.getItem(key) === null) return;
    this.known.set(key, null);
    this.names.delete(key);
    this.later(key);
  }
  clear() {
    for (const key of [...this.names, ...SECRET]) this.removeItem(key);
  }

  private later(key: string) {
    if (SECRET.includes(key)) {
      const value = this.known.get(key);
      (value == null ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, value)).catch(() => {});
      return;
    }
    this.dirty.add(key);
    this.timer ??= setTimeout(this.flush, WRITE_AFTER);
  }
  /** `now`: everything is on the disk when this returns (the app may be stopped at any moment after it). */
  flush = (now?: boolean) => {
    clearTimeout(this.timer);
    this.timer = undefined;
    // One that is still being written on the side may never be finished.
    if (now === true) for (const key of this.writing.keys()) this.dirty.add(key);
    for (const key of this.dirty) {
      const value = this.known.get(key);
      const big = value != null && value.length > BIG && now !== true;
      if (big && this.writing.has(key)) continue; // still dirty: written when the one before it is done
      this.dirty.delete(key);
      if (big) {
        const done = this.onTheSide(key, value).finally(() => {
          this.writing.delete(key);
          if (this.dirty.has(key)) this.timer ??= setTimeout(this.flush, WRITE_AFTER);
        });
        this.writing.set(key, done);
        continue;
      }
      try {
        const file = this.file(key);
        if (value == null) {
          if (file.exists) file.delete();
        } else {
          const next = this.place();
          next.writeSync(value);
          next.moveSync(file, { overwrite: true });
        }
      } catch {
        // No room left on the phone: it holds until the app is closed.
      }
    }
  };
  private place = () => new File(this.next, String(this.count++));
  private async onTheSide(key: string, value: string) {
    const next = this.place();
    try {
      await next.write(value);
      // Changed again meanwhile, and that is on the disk already (the app went to the background) or on its way: this one is old.
      if (this.known.get(key) === value) next.moveSync(this.file(key), { overwrite: true });
      else next.delete();
    } catch {
      // As above.
    }
  }
}

/** `sessionStorage`: only while the app is open. */
class ShortStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key = (i: number) => [...this.map.keys()][i] ?? null;
  getItem = (key: string) => this.map.get(key) ?? null;
  setItem = (key: string, value: string) => void this.map.set(key, String(value));
  removeItem = (key: string) => void this.map.delete(key);
  clear = () => this.map.clear();
}

export const kept = new KeptStorage();
export const short = new ShortStorage();
