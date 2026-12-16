// Loads data for a screen: the data, the error, and a reload for pull-to-refresh. Like the website's useLoad, it loads
// again by itself when data changes anywhere (a change saved on another screen, or the server's live news; see the
// website's shared/lib/live.ts), and old data stays on screen while new data loads. A screen that closes before the
// answer comes ignores it.
import { useCallback, useEffect, useRef, useState } from "react";
import { onDataChange } from "@/shared/lib/live";

export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const live = useRef(true);
  // The loader changes only when its inputs (`deps`) do, like useEffect's list.
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
    const stop = onDataChange(() => fetchNow());
    return () => {
      live.current = false;
      stop();
    };
  }, [fetchNow]);

  return { data, error, refreshing, reload: () => fetchNow(true) };
}
