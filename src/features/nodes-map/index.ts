// The Nodes design's one page: the map (Yasser, 23 December 2026: "no pages or dashboard in this design, all nodes here").
// It puts the other features on it, so nobody imports it but app/. Downloaded only by people who chose Nodes.
import { lazy } from "react";
export const NodesMap = lazy(() => import("./nodes-map").then((m) => ({ default: m.NodesMap })));
