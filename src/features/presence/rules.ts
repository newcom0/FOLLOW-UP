// The rules of who is online, the same as Discord's: signed in with the site open is online; nothing done for five
// minutes is idle, by itself, and the next move is online again; "idle", "do not disturb" and "appear offline" are chosen
// by hand and stay (for the time chosen) whatever the person does; the site closed everywhere is offline, always.
// Plain functions without a clock of their own (tests/unit/presence.test.ts). The server keeps the same (docs/backend.md §30).
import type { User } from "@/shared/api/types";
import { isCeo, takesWork } from "@/shared/lib/access";
import type { PresenceChoice, PresenceStatus } from "@/shared/lib/presence";

/** Nothing pressed, typed or moved for this long: idle. */
export const IDLE_MS = 5 * 60_000;
/** An open tab says "still here" this often. */
export const BEAT_MS = 25_000;
/** A tab that said nothing for this long is gone (the computer slept, the browser crashed). A tab in the background may speak only once a minute. */
export const GONE_MS = 90_000;

export const CHOICES: readonly PresenceChoice[] = ["online", "idle", "dnd", "invisible"];
/** How long a choice may last, in minutes; null: until the person changes it. */
export const LASTS: readonly (number | null)[] = [15, 60, 480, 1440, null];

/** What the server keeps of one person. Times are in milliseconds. */
export interface PresenceLine {
  /** Their open tabs, on any computer: when each last spoke, and whether nothing was done in it for a while. */
  tabs: Record<string, { at: number; idle: boolean }>;
  choice: PresenceChoice;
  until?: number;
  minutes?: number;
  /** When they came online this time. */
  since?: number;
  /** When they were last seen; it stands still while they appear offline. */
  seen?: number;
}

export const newLine = (): PresenceLine => ({ tabs: {}, choice: "online" });

/** A choice whose time is over is over. */
export const choiceNow = (line: Pick<PresenceLine, "choice" | "until">, now: number): PresenceChoice => (line.until !== undefined && line.until <= now ? "online" : line.choice);

export const openTabs = (line: Pick<PresenceLine, "tabs">, now: number) => Object.values(line.tabs).filter((t) => now - t.at < GONE_MS);

/** What others see. */
export function statusOf(line: PresenceLine, now: number): PresenceStatus {
  const tabs = openTabs(line, now);
  if (!tabs.length) return "offline";
  const choice = choiceNow(line, now);
  if (choice === "invisible") return "offline";
  if (choice !== "online") return choice;
  return tabs.every((t) => t.idle) ? "idle" : "online";
}

/** Since when: online since, or last seen at. */
export function sinceOf(line: PresenceLine, now: number): number | undefined {
  return statusOf(line, now) === "offline" ? line.seen : line.since;
}

/** Back within this time (a page loaded again, a second tab closed): it is the same visit. */
const SAME_VISIT_MS = 60_000;

/** A tab says it is open. Tabs that are gone are cleared away. */
export function beat(line: PresenceLine, tab: string, idle: boolean, now: number): PresenceLine {
  const here = openTabs(line, now).length > 0 || (line.seen !== undefined && now - line.seen < SAME_VISIT_MS);
  const tabs = Object.fromEntries(Object.entries(line.tabs).filter(([, t]) => now - t.at < GONE_MS));
  const choice = choiceNow(line, now);
  return {
    ...line,
    tabs: { ...tabs, [tab]: { at: now, idle } },
    choice,
    until: choice === "online" ? undefined : line.until,
    minutes: choice === "online" ? undefined : line.minutes,
    since: here && line.since !== undefined ? line.since : now,
    seen: choice === "invisible" ? line.seen : now,
  };
}

/** A tab was closed. */
export function leave(line: PresenceLine, tab: string, now: number): PresenceLine {
  if (!(tab in line.tabs)) return line;
  const tabs = { ...line.tabs };
  delete tabs[tab];
  return { ...line, tabs, seen: choiceNow(line, now) === "invisible" ? line.seen : now };
}

/** May they say they work on this project today? An open one that they lead or are in; the monitoring officer: any open one. */
export const mayWorkOn = (me: Pick<User, "id" | "role">, p: { state: string; pm_id: number; member_ids: number[] }) =>
  p.state !== "done" && (me.role === "monitor" || p.pm_id === me.id || p.member_ids.includes(me.id));

/** Who is asked what they work on today: everyone who is given work, except the CEO. */
export const saysToday = (me: Pick<User, "role">) => takesWork(me) && !isCeo(me);

/** The person chose a status, for `minutes` or until they change it. */
export function choose(line: PresenceLine, choice: PresenceChoice, minutes: number | null, now: number): PresenceLine {
  const lasts = choice === "online" || minutes === null ? undefined : minutes;
  return { ...line, choice, minutes: lasts, until: lasts && now + lasts * 60_000 };
}
