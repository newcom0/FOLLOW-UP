// The few browser things the website's code expects, made for the phone. The app reuses the website's data code (its
// API calls, rules and demo backend), and that code saves small values in `localStorage`, listens to `window` events,
// and copies objects with `structuredClone`. This file is imported first of all (src/app/_layout.tsx), so they exist
// before any website file runs.
//
// Storage: kept in memory, and every key except the demo database is also saved in the phone's encrypted store
// (expo-secure-store), so the sign-in, the language and the theme survive closing the app. The demo database
// ("p3.mock.*", large) stays in memory: the demo starts fresh each time the app opens.
import * as SecureStore from "expo-secure-store";

const INDEX_KEY = "p3.keys";
const kept = (key: string) => !key.startsWith("p3.mock.") && /^[\w.-]+$/.test(key);

function readJson<T>(raw: string | null, fallback: T): T {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** A `Storage` like the browser's. `persist` = also write to the phone's encrypted store. */
class PhoneStorage implements Storage {
  private map = new Map<string, string>();
  constructor(private persist: boolean) {
    if (!persist) return;
    for (const key of readJson<string[]>(SecureStore.getItem(INDEX_KEY), [])) {
      const value = SecureStore.getItem(key);
      if (value !== null) this.map.set(key, value);
    }
  }
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    const text = String(value);
    if (this.map.get(key) === text) return;
    this.map.set(key, text);
    if (this.persist && kept(key)) {
      SecureStore.setItemAsync(key, text).catch(() => {});
      this.saveIndex();
    }
  }
  removeItem(key: string) {
    if (!this.map.delete(key)) return;
    if (this.persist && kept(key)) {
      SecureStore.deleteItemAsync(key).catch(() => {});
      this.saveIndex();
    }
  }
  clear() {
    for (const key of [...this.map.keys()]) this.removeItem(key);
  }
  private saveIndex() {
    const keys = [...this.map.keys()].filter(kept);
    SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(keys)).catch(() => {});
  }
}

const g = globalThis as Record<string, unknown>;

if (!g.localStorage) g.localStorage = new PhoneStorage(true);
// One "tab" on a phone: its own copy is the same as the saved one, only not kept.
if (!g.sessionStorage) g.sessionStorage = new PhoneStorage(false);

// The website listens for other tabs ("storage") and the window's size. A phone has neither: listening does nothing.
const win = (g.window ?? g) as Record<string, unknown>;
win.addEventListener ??= () => {};
win.removeEventListener ??= () => {};

// The language switch sets <html lang dir>; on the phone the app's root view sets the direction instead.
g.document ??= { documentElement: { lang: "ar", dir: "rtl", classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {} } };

// The demo backend copies its answers like a real network would. Its data is plain JSON, so JSON is enough here.
g.structuredClone ??= <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));
