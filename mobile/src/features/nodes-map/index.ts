// The Nodes design's one page in the app: the website's, with every page of the site for its home (./pages.tsx).
import { HomeNews, warmBranch } from "@web/features/nodes-map/branches";
import { lazyPart } from "@/shared/lib/lazy-part";
import type { NodesMapProps } from "@/shared/shell";

export const NodesMap = lazyPart<NodesMapProps>(() => import("./pages").then((m) => m.NodesMap));

export function warmMap(address: string) {
  return Promise.all([NodesMap.warm(), warmBranch(address) ?? HomeNews.warm()]);
}
