// Every page of the site that is not a main circle of the home, in groups under them: the feature that knows the pages gives
// them (features/nodes-map/pages.ts), the home draws them (./home.tsx).
import { createContext } from "react";
import type { MapNode } from "@web/shared/ui/nodes/node-map";

export interface PageGroup {
  key: string;
  label: string;
  nodes: MapNode[];
}
export const AllPagesContext = createContext<PageGroup[]>([]);
