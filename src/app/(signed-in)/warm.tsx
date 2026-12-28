// Downloads what an address will show before it is drawn. At the start of a visit the design's own parts and the
// page come with the first script, all together, instead of each one only when the one before it is drawn. Later, a
// link asks for its page when the pointer or the keyboard reaches it, so the press opens it at once.
import { useEffect } from "react";
import { warmMap } from "@/features/nodes-map";
import { warmDemo } from "@/shared/api";
import { designNow } from "@/shared/lib/design";
import { warmFrame } from "@/shared/shell";
import { warmPage } from "./pages";

function warmAddress(path: string, query: string) {
  return designNow() === "dashboard" ? warmPage(path) : warmMap(path + query);
}

/** Once, when the first script of a signed-in page runs. Done when they are here. */
export function warmStart() {
  const design = typeof window === "undefined" ? null : designNow();
  if (!design) return undefined;
  // The demo's data code too, in a step of its own; then that of the parts that came with the page.
  setTimeout(warmDemo);
  return Promise.all([warmFrame(design), warmAddress(location.pathname, location.search)]).then(() => void setTimeout(warmDemo));
}

export function WarmLinks() {
  useEffect(() => {
    const reach = (e: Event) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (link?.origin === location.origin) void warmAddress(link.pathname, link.search);
    };
    const when = ["pointerover", "pointerdown", "focusin"];
    for (const name of when) document.addEventListener(name, reach, { passive: true });
    return () => {
      for (const name of when) document.removeEventListener(name, reach);
    };
  }, []);
  return null;
}
