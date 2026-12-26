"use client";

import { Suspense, useCallback } from "react";
import { OpenChatContext } from "@/features/chat";
import { useFmt } from "@/shared/lib/i18n";
import { LoadingBlock, MapWindow, Skeleton } from "@/shared/ui";
import { useMap } from "./map-context";
import { hereOf } from "./place";
import { withWhole, type Whole } from "./whole";

/** A page of whole.tsx, open. A link in it to another place of the same page stays in this window; any other opens its node. */
export function WholeWindow({ whole, back }: { whole: Whole; /** Where closing it goes. */ back: string }) {
  const { go } = useMap();
  const { tr } = useFmt();
  const mine = useCallback((path: string) => whole.page.test(path), [whole]);
  const open = useCallback((href: string) => go(mine(hereOf(href).path) ? withWhole(href) : href), [go, mine]);
  const onClick = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    // A link to a part of the page ("#comments") is the browser's own.
    if (!a || a.target === "_blank" || a.origin !== location.origin || a.hasAttribute("download") || a.hash || !mine(a.pathname)) return;
    e.preventDefault();
    open(a.pathname + a.search);
  };
  const { Page } = whole;
  return (
    <MapWindow title={tr(whole.ar, whole.en)} size="page" ownTitle bare={whole.bare} onClose={() => go(back)}>
      <OpenChatContext value={open}>
        <div onClickCapture={onClick} className={whole.bare ? "nd-whole" : undefined}>
          <Suspense
            fallback={
              <LoadingBlock className="flex flex-col gap-3 py-2">
                <span className="sr-only">{tr("يُحمَّل…", "Loading…")}</span>
                <Skeleton className="h-8 w-1/2" />
                <Skeleton className="h-40" />
              </LoadingBlock>
            }
          >
            <Page />
          </Suspense>
        </div>
      </OpenChatContext>
    </MapWindow>
  );
}
