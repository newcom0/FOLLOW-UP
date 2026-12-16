// A small saved value that screens can watch: the session, the language, the theme. It is read once, at start-up, from
// the phone's encrypted store (Android Keystore / iOS Keychain), so the first screen already knows who is signed in and
// in which language, with no flash. Writes go to memory at once and to the store in the background.
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

export interface Saved<T> {
  get(): T;
  set(value: T): void;
  use(): T;
}

export function saved<T>(key: string, fallback: T, parse: (raw: string) => T = JSON.parse): Saved<T> {
  let value = fallback;
  try {
    const raw = SecureStore.getItem(key);
    if (raw !== null) value = parse(raw);
  } catch {}

  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const get = () => value;

  return {
    get,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((l) => l());
      const write =
        next === null || next === undefined ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, JSON.stringify(next));
      write.catch(() => {});
    },
    use: () => useSyncExternalStore(subscribe, get, get),
  };
}
