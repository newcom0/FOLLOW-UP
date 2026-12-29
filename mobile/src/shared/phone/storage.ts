// `localStorage` for the phone: the same calls as the browser's, kept in files of the app (expo-file-system), one file for
// each key. What is asked for is read once and then answered from memory; a change is written a moment later, so a list of
// quick changes is one write, and at once when the app goes to the background.
//
// Each value is written beside its file and then takes its place, so an app that is stopped in the middle keeps a whole one.
// The phone takes the old file away before it moves the new one, so a value gets a name with its key when all of it is
// written: the next start finds it by that when it was stopped between the two. A big value (the demo's whole database is
// one) is written by the phone on the side: the app only hands it over.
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
  /** Where a value is written before it takes its place: under a number, and once it is whole as "key+number". */
  private next = new Directory(Paths.document, "kept-next");
  /** null: known to be missing. */
  private known = new Map<string, string | null>();
  private names: Set<string>;
  private dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The big value that is being written now: the next one of its name waits for it. */
  private writing = new Map<string, Promise<void>>();
  /** Goes on from start to start, so nothing here ever has the name of something that was left. */
  private count = Date.now();

  constructor() {
    for (const d of [this.dir, this.next]) if (!d.exists) d.create({ intermediates: true, idempotent: true });
    const there = new Set(this.dir.list().map((f) => f.name));
    // What a stopped app was still writing, the last one first. A whole value whose old file is gone takes its place now.
    for (const { left, name, n } of this.leftovers().sort((a, b) => b.n - a.n)) {
      try {
        if (n && !there.has(name)) {
          left.moveSync(new File(this.dir, name));
          there.add(name);
        } else left.delete();
      } catch {
        // The next start tries it again.
      }
    }
    this.names = new Set([...there].map((name) => decodeURIComponent(name)));
    AppState.addEventListener("change", (state) => state !== "active" && this.flush(true));
  }
  private file = (key: string) => new File(this.dir, encodeURIComponent(key));
  /** What lies in `next`: for a whole value the name of its file and its number, for one that was not finished 0. */
  private leftovers() {
    return (this.next.list() as File[]).map((left) => {
      const at = left.name.lastIndexOf("+");
      return { left, name: left.name.slice(0, Math.max(0, at)), n: at > 0 ? Number(left.name.slice(at + 1)) : 0 };
    });
  }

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
          // First what may still lie beside it, or the next start would bring the value back.
          for (const { left, name } of this.leftovers()) if (name === encodeURIComponent(key)) left.delete();
          if (file.exists) file.delete();
        } else {
          const next = this.place();
          next.writeSync(value);
          this.settle(next, key);
        }
      } catch {
        // No room left on the phone: it holds until the app is closed.
      }
    }
  };
  private place = () => new File(this.next, String(this.count++));
  /** All of it is written: it says so in its name, and takes its place. */
  private settle(next: File, key: string) {
    next.moveSync(new File(this.next, `${encodeURIComponent(key)}+${this.count++}`));
    next.moveSync(this.file(key), { overwrite: true });
  }
  private async onTheSide(key: string, value: string) {
    const next = this.place();
    try {
      await next.write(value);
      // Changed again meanwhile, and that is on the disk already (the app went to the background) or on its way: this one is old.
      if (this.known.get(key) === value) this.settle(next, key);
      else next.delete();
    } catch {
      // As above.
    }
  }
}

/** These are kept on the disk all the same: what the person wrote and hasn't sent. The phone closes an app in the background
    without asking, where a browser gives a tab its values back. */
const LASTING: readonly string[] = ["p3.chat-drafts"];

/** `sessionStorage`: the rest only while the app is open. */
class ShortStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key = (i: number) => [...this.map.keys()][i] ?? null;
  getItem = (key: string) => (LASTING.includes(key) ? kept.getItem(key) : (this.map.get(key) ?? null));
  setItem = (key: string, value: string) => (LASTING.includes(key) ? kept.setItem(key, value) : void this.map.set(key, String(value)));
  removeItem = (key: string) => (LASTING.includes(key) ? kept.removeItem(key) : void this.map.delete(key));
  clear = () => {
    this.map.clear();
    LASTING.forEach((key) => kept.removeItem(key));
  };
}

export const kept = new KeptStorage();
export const short = new ShortStorage();
