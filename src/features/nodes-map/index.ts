// The Nodes design's one page: the map (Yasser, 23 December 2026: "no pages or dashboard in this design, all nodes here").
// It puts the other features on it, so nobody imports it but app/. Downloaded only by people who chose Nodes.
import { lazyPart } from "@/shared/lib/lazy-part";
import type { NodesMapProps } from "@/shared/shell";
import { HomeNews, warmBranch } from "./branches";

export const NodesMap = lazyPart<NodesMapProps>(() => import("./nodes-map").then((m) => m.NodesMap));

/** Downloads the map and the part of it that this address is in, before they are drawn. */
export function warmMap(address: string) {
  return Promise.all([NodesMap.warm(), warmBranch(address) ?? HomeNews.warm()]);
}
