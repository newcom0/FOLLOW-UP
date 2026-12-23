"use client";

import { useFmt } from "@/shared/lib/i18n";
import { LoadingBlock, MapWindow, Skeleton } from "@/shared/ui";
import { useMap } from "./map-context";

/** The site's page at this address in the wide window of the open node: for the tools that need the room (a table, a form of many parts). */
export function PageWindow({ title, back, size = "page" }: { title: string; /** Where closing it goes. */ back: string; size?: "side" | "page" }) {
  const { page, go } = useMap();
  const { tr } = useFmt();
  return (
    <MapWindow title={title} size={size} ownTitle onClose={() => go(back)}>
      {page ?? (
        <LoadingBlock className="flex flex-col gap-3 py-2">
          <span className="sr-only">{tr("يُحمَّل…", "Loading…")}</span>
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-40" />
        </LoadingBlock>
      )}
    </MapWindow>
  );
}
