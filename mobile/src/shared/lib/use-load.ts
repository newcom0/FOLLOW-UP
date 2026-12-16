// Loads data for a screen: the data, the error, and a reload for pull-to-refresh. A screen that closes before the
// answer comes ignores it (no update after leaving).
import { useCallback, useEffect, useRef, useState } from "react";

export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const live = useRef(true);
  // The loader changes only when its inputs (`deps`) do, like useEffect's list.
  const run = useCallback(load, deps);

  const fetchNow = useCallback(
    async (pull = false) => {
      if (pull) setRefreshing(true);
      try {
        const value = await run();
        if (live.current) {
          setData(value);
          setError(null);
        }
      } catch (e) {
        if (live.current) setError(e);
      } finally {
        if (live.current) setRefreshing(false);
      }
    },
    [run],
  );

  useEffect(() => {
    live.current = true;
    fetchNow();
    return () => {
      live.current = false;
    };
  }, [fetchNow]);

  return { data, error, refreshing, reload: () => fetchNow(true) };
}
