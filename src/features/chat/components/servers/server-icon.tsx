import { cn } from "@/shared/lib/utils";
import { serverInitials } from "../../rules";
import type { Server } from "../../types";

/** A server's round picture, or its initials on a node when it has none (its colour is on its card). Decorative: the name is said beside it. */
export function ServerIcon({ server, className }: { server: Pick<Server, "name" | "icon_url">; className?: string }) {
  if (server.icon_url) {
    // eslint-disable-next-line @next/next/no-img-element -- the server's own picture (a data: link in the demo)
    return <img src={server.icon_url} alt="" className={cn("size-12 object-cover", className)} />;
  }
  // The letters are drawn by CSS, not text: the link's name is the server's name, the only words it shows.
  return (
    <span
      aria-hidden="true"
      dir="auto"
      data-initials={serverInitials(server.name)}
      className={cn("flex size-12 items-center justify-center bg-accent text-sm font-semibold text-on-accent before:content-[attr(data-initials)]", className)}
    />
  );
}
