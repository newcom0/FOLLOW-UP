"use client";

import type { useLoad } from "@/shared/lib/use-load";
import { ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";

/** What a window shows of a load: grey lines while it comes, what went wrong with "try again", or the thing itself. */
export function WindowBody<T>({ load, children }: { load: Pick<ReturnType<typeof useLoad<T>>, "state" | "reload">; children: (data: NonNullable<T>) => React.ReactNode }) {
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  if (load.state.status === "ready" && load.state.data !== null && load.state.data !== undefined) return children(load.state.data);
  return (
    <LoadingBlock className="flex flex-col gap-3">
      <Skeleton className="h-10 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="h-10 rounded-xl" />
    </LoadingBlock>
  );
}
