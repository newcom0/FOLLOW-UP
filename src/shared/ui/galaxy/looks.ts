// What each page's planet looks like (its surface, colour and gear): plain data, kept apart from gear.ts so the 2D
// circles (flat.tsx) can read the colours without loading three.js.

export type GearKind =
  | "blueprint"
  | "chat"
  | "crew"
  | "gauge"
  | "bars"
  | "beacon"
  | "checks"
  | "trail"
  | "stars"
  | "cogs"
  | "scan"
  | "radar"
  | "letter"
  | "sparks"
  | "bugs";

/** A page planet's look: its surface (0 bands, 1 land and seas, 2 ice), its colour (one of the six) and its gear. */
export interface Look {
  kind: number;
  tone: number;
  gear: GearKind;
}

export const LOOK: Record<string, Look> = {
  projects: { kind: 0, tone: 2, gear: "blueprint" },
  chat: { kind: 1, tone: 4, gear: "chat" },
  teams: { kind: 1, tone: 3, gear: "crew" },
  users: { kind: 2, tone: 3, gear: "crew" },
  dashboard: { kind: 2, tone: 1, gear: "gauge" },
  reports: { kind: 0, tone: 0, gear: "bars" },
  announcements: { kind: 0, tone: 1, gear: "beacon" },
  "my-tasks": { kind: 2, tone: 2, gear: "checks" },
  performance: { kind: 1, tone: 5, gear: "trail" },
  ratings: { kind: 0, tone: 1, gear: "stars" },
  admin: { kind: 2, tone: 2, gear: "cogs" },
  advanced: { kind: 2, tone: 0, gear: "cogs" },
  audit: { kind: 1, tone: 0, gear: "scan" },
  monitoring: { kind: 1, tone: 2, gear: "radar" },
  inbox: { kind: 2, tone: 4, gear: "letter" },
  requests: { kind: 2, tone: 4, gear: "letter" },
  "request-tracking": { kind: 0, tone: 3, gear: "letter" },
  "quick-actions": { kind: 0, tone: 1, gear: "sparks" },
  bugs: { kind: 1, tone: 1, gear: "bugs" },
};
