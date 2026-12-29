// The website's useLoad (the same file there), for pages that stay where they are under another one
// (shared/shell/screens.tsx): what changes meanwhile is asked for when the page is seen again. A chat under another page
// would else go on taking in its messages, and tell the server that they were read.
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useOnTop } from "@/shared/phone/address";
import type { Load } from "@web/shared/lib/use-load";
import { onDataChange } from "./live";

export type { Load };

export function useLoad<T>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const ref = useRef(fetcher);
  useEffect(() => {
    ref.current = fetcher;
  });
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(deps);
  // What the shown data was loaded for: a refresh of the same data that fails keeps it on the screen.
  const shownFor = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    ref.current().then(
      (data) => {
        if (!alive) return;
        shownFor.current = key;
        startTransition(() => setState({ status: "ready", data }));
      },
      (error) => {
        if (!alive || shownFor.current === key) return;
        setState({ status: "error", error });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  const seen = useOnTop(), missed = useRef(false), now = useRef(seen);
  useEffect(() => {
    now.current = seen;
    if (!seen || !missed.current) return;
    missed.current = false;
    reload();
  }, [seen, reload]);
  useEffect(() => onDataChange(() => (now.current ? reload() : void (missed.current = true))), [reload]);

  return { state, reload, data: state.status === "ready" ? state.data : undefined };
}
