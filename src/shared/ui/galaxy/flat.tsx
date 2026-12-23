"use client";

import {
  Bell, BarChart3,
  Bug,
  Building2,
  ClipboardList,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  Radar,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Star,
  TrendingUp,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";
import { LOOK } from "./looks";

/**
 * The galaxy in 2D or 3D (Yasser, 19 December 2026: "a button on the planets page to make it 2D / 3D; 3D is what we
 * have now; 2D circles instead of planets, and each circle shows what it is for, like messages: a circle with a message
 * icon in it"). The choice is kept on this device; the html carries `data-gx-flat` while it is 2D, which the scene
 * (no planets drawn) and the planets' buttons (a circle with an icon) both follow.
 */
const KEY = "galaxy-view";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) === "2d";
  } catch {
    return false;
  }
};

export function useGalaxyFlat(): [boolean, (on: boolean) => void] {
  const flat = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      window.addEventListener("storage", cb);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", cb);
      };
    },
    read,
    () => false,
  );
  const set = useCallback((on: boolean) => {
    try {
      localStorage.setItem(KEY, on ? "2d" : "3d");
    } catch {
      // A private window: the choice lasts until the page is closed.
    }
    document.documentElement.toggleAttribute("data-gx-flat", on);
    listeners.forEach((l) => l());
  }, []);
  return [flat, set];
}

// What each page's circle shows (the keys of the menu, shared/lib/access.ts).
const ICON: Record<string, LucideIcon> = {
  sun: Building2,
  dashboard: LayoutDashboard,
  "my-tasks": ListChecks,
  projects: FolderKanban,
  chat: MessagesSquare,
  bugs: Bug,
  "quick-actions": Zap,
  announcements: Megaphone,
  notifications: Bell,
  performance: TrendingUp,
  teams: Users,
  users: UserCog,
  ratings: Star,
  reports: BarChart3,
  monitoring: Radar,
  inbox: Inbox,
  requests: ClipboardList,
  "request-tracking": Inbox,
  admin: Settings,
  audit: ScrollText,
  advanced: SlidersHorizontal,
};

/** The icon of what a page is for, alone (the Nodes design). */
export function PageIcon({ k }: { k: string }) {
  const Icon = ICON[k];
  return Icon ? <Icon aria-hidden="true" strokeWidth={1.75} /> : null;
}

/** The colour a page's planet wears (the same one in 2D): its look's tone, else its place in the menu. */
export const toneOf = (key: string, index: number) => (LOOK[key]?.tone ?? index) % 6;

/** A circle in 2D: its planet's colour and the icon of what it is for (drawn only while `data-gx-flat`). */
export function FlatDisc({ k }: { k?: string }) {
  const Icon = k ? ICON[k] : undefined;
  return <span className="galaxy-flat">{Icon && <Icon aria-hidden="true" strokeWidth={1.75} />}</span>;
}

/** A page's planet as a small ball with its icon, the same colour as on the map: the side menu's and the phone bar's. */
export function PageDisc({ k }: { k: string }) {
  const Icon = ICON[k];
  return (
    <span aria-hidden="true" className="gx-disc" data-tone={k === "sun" ? undefined : toneOf(k, 0)} data-sun={k === "sun" || undefined}>
      {Icon && <Icon strokeWidth={1.9} />}
    </span>
  );
}
