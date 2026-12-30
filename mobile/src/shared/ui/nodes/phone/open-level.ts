// What the parts of a phone's page know of each other: what the frame gives to its head (shared/shell/nodes-frame.tsx), and
// what a window has to know of the level it is open on (../map-window.tsx).
import { createContext, type ReactNode } from "react";
import type { MapLevel, MapNode } from "@web/shared/ui/nodes/node-map";

export interface PhoneBits {
  /** The search, the bell, the account. */
  controls: ReactNode;
  /** What the site has to say to everyone. */
  notices: ReactNode;
  /** What it asks this person once (its notices on this phone, a rating): on the home. */
  invites?: ReactNode;
}
export const PhoneBitsContext = createContext<PhoneBits | null>(null);

export interface OpenLevel {
  level: MapLevel;
  /** The name of the circle it hangs from. */
  over?: string;
  /** The page of the bar at the bottom itself: no way back, and the bar stays in sight. */
  tab: MapNode | null;
  /** One circle back. */
  up: () => void;
  open: (href: string) => void;
}
export const OpenLevelContext = createContext<OpenLevel | null>(null);
