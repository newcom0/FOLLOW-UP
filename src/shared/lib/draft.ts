import { useCallback, useState } from "react";
import { getSessionUser } from "./session";

// What someone wrote and has not sent yet, for as long as the site is open: closing a window by mistake loses nothing.
// Files can be kept too, so it lives in this page's memory and not in the browser's storage. Each person has their own.
const kept = new Map<string, unknown>();

const nothing = (v: unknown) => v === null || v === undefined || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);

/**
 * useState for what is being written, kept under `key` ("comment/12") until it is sent. Setting it to nothing ("" or [])
 * forgets it. Give the component a `key` when the same one goes on to another thing.
 */
export function useDraft<T>(key: string, empty: T): [T, (value: T | ((old: T) => T)) => void] {
  const [name] = useState(() => `${getSessionUser()?.id ?? 0}/${key}`);
  const [value, setValue] = useState<T>(() => (kept.has(name) ? (kept.get(name) as T) : empty));
  const set = useCallback(
    (next: T | ((old: T) => T)) =>
      setValue((old) => {
        const v = typeof next === "function" ? (next as (old: T) => T)(old) : next;
        if (nothing(v)) kept.delete(name);
        else kept.set(name, v);
        return v;
      }),
    [name],
  );
  return [value, set];
}
