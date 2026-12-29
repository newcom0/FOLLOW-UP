import { useSyncExternalStore } from "react";

/** Is this true of the screen now (a CSS media query)? It follows the window as it changes; `true` before the browser. */
export const useMedia = (query: string) =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => true,
  );
