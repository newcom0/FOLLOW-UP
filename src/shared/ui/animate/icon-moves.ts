// How the icon of each page moves (the keys of the menu, ../page-icon.tsx). Adapted from Animate UI's icons (MIT + Commons
// Clause, ./LICENSE-animate-ui.md); the pages it has no icon for (projects, chat, overview, monitoring, inbox, bugs) have
// movements of our own in its manner. A part is the icon's own line, counted from 0 in the order lucide draws them, or
// "all" for the whole icon. Every movement ends where it began. tests/unit/icon-moves.test.ts checks the counting, so a
// new version of lucide can't move the wrong line without anyone noticing.
export interface IconMove {
  part: number | "all";
  /** The way it goes: each value from its start to its end. */
  way: Record<string, (string | number)[]>;
  seconds: number;
  delay?: number;
  /** The point it turns or grows round. */
  origin?: string;
  /** When each value is reached, 0 to 1. */
  times?: number[];
}

const whole = (way: IconMove["way"], seconds: number, origin?: string): IconMove[] => [{ part: "all", way, seconds, origin }];
/** A line that is drawn again, from its first point. A fifth of it is there at once, so no circle is ever empty. */
const drawn = (part: number, delay = 0, seconds = 0.4): IconMove => ({ part, way: { pathLength: [0.2, 1] }, seconds, delay });
const inbox = whole({ y: [0, 2.5, -1.5, 0] }, 0.6);

export const ICON_MOVES: Record<string, IconMove[]> = {
  dashboard: [
    { part: 0, way: { height: [9, 5, 9] }, seconds: 0.6 },
    { part: 1, way: { height: [5, 9, 5] }, seconds: 0.6 },
    { part: 2, way: { height: [9, 5, 9], y: [0, 4, 0] }, seconds: 0.6 },
    { part: 3, way: { height: [5, 9, 5], y: [0, -4, 0] }, seconds: 0.6 },
  ],
  "my-tasks": [drawn(4, 0, 0.3), drawn(0, 0.1), drawn(1, 0.2), drawn(3, 0.3, 0.3), drawn(2, 0.4)],
  projects: [
    { part: 1, way: { d: ["M8 10v4", "M8 10v2", "M8 10v6", "M8 10v4"] }, seconds: 0.7 },
    { part: 2, way: { d: ["M12 10v2", "M12 10v6", "M12 10v4", "M12 10v2"] }, seconds: 0.7 },
    { part: 3, way: { d: ["M16 10v6", "M16 10v4", "M16 10v2", "M16 10v6"] }, seconds: 0.7 },
  ],
  chat: [
    { part: 0, way: { rotate: [0, 8, -8, 2, 0] }, seconds: 0.8, origin: "0% 100%", times: [0, 0.4, 0.6, 0.8, 1] },
    { part: 1, way: { rotate: [0, -6, 6, -2, 0] }, seconds: 0.8, delay: 0.1, origin: "100% 100%", times: [0, 0.4, 0.6, 0.8, 1] },
  ],
  "quick-actions": whole({ scale: [1, 0.9, 1.15, 1] }, 0.6),
  announcements: whole({ scale: [1, 1.12, 1, 1.12, 1], rotate: [0, -7, 0, -7, 0] }, 0.7, "0% 50%"),
  notifications: [
    { part: "all", way: { rotate: [0, 20, -10, 10, -5, 3, 0] }, seconds: 0.9, origin: "50% 0%" },
    { part: 0, way: { x: [0, -6, 5, -5, 4, -3, 2, 0] }, seconds: 1.1 },
  ],
  overview: whole({ rotate: [0, -12, 7, 0] }, 0.9),
  performance: [
    // Lucide draws this line from its high end: the offset makes it grow from the low one.
    { part: 1, way: { pathLength: [0.25, 1], pathOffset: [0.75, 0] }, seconds: 0.5 },
    { part: 0, way: { opacity: [0, 0, 1], scale: [0.3, 0.3, 1] }, seconds: 0.6, origin: "100% 0%", times: [0, 0.6, 1] },
  ],
  teams: [
    { part: 0, way: { y: [0, 2, -2, 0] }, seconds: 0.6, delay: 0.1 },
    { part: 3, way: { y: [0, 4, -2, 0] }, seconds: 0.6, delay: 0.1 },
    { part: 1, way: { y: [0, 4, -2, 0] }, seconds: 0.6 },
    { part: 2, way: { y: [0, 2, -2, 0] }, seconds: 0.6 },
  ],
  users: [
    { part: 0, way: { y: [0, 2, -2, 0] }, seconds: 0.6 },
    { part: 10, way: { y: [0, 4, -2, 0] }, seconds: 0.6 },
  ],
  ratings: whole({ scale: [1, 0.9, 1.2, 1] }, 0.6),
  reports: [drawn(3, 0), drawn(2, 0.12), drawn(1, 0.24)],
  monitoring: whole({ rotate: [0, 360] }, 1.1),
  inbox,
  "request-tracking": inbox,
  requests: [drawn(4, 0, 0.2), drawn(2, 0.1), drawn(5, 0.3, 0.2), drawn(3, 0.4)],
  admin: whole({ rotate: [0, 90, 180] }, 1.1),
  audit: [drawn(1), drawn(0, 0.25)],
  advanced: [
    { part: 2, way: { x: [0, -6, 0] }, seconds: 0.8 },
    { part: 0, way: { d: ["M10 5H3", "M4 5H3", "M10 5H3"] }, seconds: 0.8 },
    { part: 6, way: { d: ["M21 5h-7", "M21 5h-13", "M21 5h-7"] }, seconds: 0.8 },
    { part: 7, way: { x: [0, 8, 0] }, seconds: 0.8 },
    { part: 8, way: { d: ["M8 12H3", "M16 12H3", "M8 12H3"] }, seconds: 0.8 },
    { part: 4, way: { d: ["M21 12h-9", "M21 12h-1", "M21 12h-9"] }, seconds: 0.8 },
    { part: 3, way: { x: [0, -5, 0] }, seconds: 0.8 },
    { part: 1, way: { d: ["M12 19H3", "M7 19H3", "M12 19H3"] }, seconds: 0.8 },
    { part: 5, way: { d: ["M21 19h-5", "M21 19h-10", "M21 19h-5"] }, seconds: 0.8 },
  ],
  bugs: whole({ rotate: [0, -9, 8, -4, 0] }, 0.6),
};
