import { cn } from "@/shared/lib/utils";
import { serverInitials } from "../../rules";
import { bannerBg, bannerInk } from "../../servers";
import type { Server } from "../../types";

/** A server's round picture, or its initials on its banner colour when it has none. Decorative: the name is said beside it. */
export function ServerIcon({ server, className }: { server: Pick<Server, "name" | "icon_url" | "banner">; className?: string }) {
  if (server.icon_url) {
    // eslint-disable-next-line @next/next/no-img-element -- the server's own picture (a data: link in the demo)
    return <img src={server.icon_url} alt="" className={cn("size-12 object-cover", className)} />;
  }
  return (
    <span aria-hidden="true" dir="auto" style={{ background: bannerBg(server.banner), color: bannerInk(server.banner) }} className={cn("flex size-12 items-center justify-center text-sm font-semibold", className)}>
      {serverInitials(server.name)}
    </span>
  );
}
