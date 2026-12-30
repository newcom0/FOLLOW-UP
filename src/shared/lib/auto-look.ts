// The themes change by themselves (Yasser, 30 December 2026: "make an option for automatic changing themes, with the
// ability to set a timer for change and choosing what to change to, or fully auto; the galaxy theme should not be in the
// auto selection"). Two ways:
// - "mine": the person says how long each one stays and which ones take turns, in the order of the list.
// - "all": the site chooses. Every three hours another one: light papers in the day, the dark ones and the scenes in the
//   evening, and the theme of an event only in its own days.
// Kept in this browser beside the look itself. The next one and its time are decided and written down ahead: the window
// can say what comes, all tabs change to the same one, and a site that opens later opens in it (./boot.ts).
// The rules are plain functions (tests/unit/auto-look.test.ts); who changes it, and when, is shared/shell/auto-look.tsx.
import { useSyncExternalStore } from "react";
import { AUTO_KEY, DARK_LOOKS } from "./boot";
import { isWorld, type Look, type LookInfo, LOOKS } from "./look";
import { looksHere } from "./looks-here";

export type AutoMode = "off" | "mine" | "all";
export type AutoUnit = "minute" | "hour" | "day";

export interface AutoLook {
  mode: AutoMode;
  /** "mine": each stays this long. */
  every: number;
  unit: AutoUnit;
  /** "mine": the ones that take turns. */
  looks: Look[];
  /** What comes next, and from when (ms). `until`: after that it no longer suits the hour ("all"); 0: it always does. */
  next: Look | null;
  at: number;
  until: number;
  /** The last ones the site chose: they don't come back at once. */
  recent: Look[];
}

/** "The galaxy theme should not be in the auto selection of themes": in neither of the two ways. */
const NEVER: readonly Look[] = ["galaxy"];
/** The longest number the timer takes. */
export const MOST = 999;
const MS: Record<AutoUnit, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000 };
/** "all": hours between two themes. */
const PART = 3;
const REMEMBERED = 3;

export const OFF: AutoLook = { mode: "off", every: 1, unit: "hour", looks: [], next: null, at: 0, until: 0, recent: [] };

/** The themes that can take turns, for this person. */
export const autoLooks = (member: boolean): LookInfo[] => looksHere.filter((l) => !NEVER.includes(l.key) && (member || !l.special));

/** Is it one of the event's days? A season can go over the new year. */
export function inSeason({ days }: Pick<LookInfo, "days">, on: Date) {
  if (!days) return true;
  const [from, to] = days, day = `${String(on.getMonth() + 1).padStart(2, "0")}-${String(on.getDate()).padStart(2, "0")}`;
  return from <= to ? day >= from && day <= to : day >= from || day <= to;
}

/** When the part of the day that `at` is in ends. */
function partEnd(at: number) {
  const end = new Date(at);
  end.setHours((Math.floor(end.getHours() / PART) + 1) * PART, 0, 0, 0);
  return end.getTime();
}

/** What the site may choose at that hour. */
export function suits(at: number, member: boolean): Look[] {
  const on = new Date(at), light = on.getHours() >= 6 && on.getHours() < 18;
  return autoLooks(member)
    .filter((l) => inSeason(l, on) && (light ? !DARK_LOOKS.includes(l.key) : DARK_LOOKS.includes(l.key) || isWorld(l.key)))
    .map((l) => l.key);
}

/** One of them: never the one worn now, nor one of the last ones while there are others. */
function pick(at: number, worn: Look, recent: Look[], member: boolean, chance: () => number): Look | null {
  const others = suits(at, member).filter((k) => k !== worn), fresh = others.filter((k) => !recent.includes(k));
  const from = fresh.length ? fresh : others;
  return from[Math.floor(chance() * from.length)] ?? null;
}

/** The chosen ones that this person can still wear, in the order of the list. */
export const taking = (auto: AutoLook, member: boolean): Look[] => autoLooks(member).filter((l) => auto.looks.includes(l.key)).map((l) => l.key);

/** The same choice, with what comes after `worn` and when, counted from now. */
export function planned(auto: AutoLook, worn: Look, member: boolean, now = Date.now(), chance = Math.random): AutoLook {
  if (auto.mode === "all") {
    const at = partEnd(now), next = pick(at, worn, auto.recent, member, chance);
    return { ...auto, next, at, until: partEnd(at) };
  }
  const turns = auto.mode === "mine" ? taking(auto, member) : [], next = turns[(turns.indexOf(worn) + 1) % turns.length];
  return next && next !== worn ? { ...auto, next, at: now + auto.every * MS[auto.unit], until: 0 } : { ...auto, next: null, at: 0, until: 0 };
}

/** Its time has come: the look to wear now, and the plan after it. */
export function turned(auto: AutoLook, worn: Look, member: boolean, now = Date.now(), chance = Math.random): { look: Look; auto: AutoLook } {
  // The site was out of sight for longer than that: one for this hour instead.
  const late = auto.mode === "all" && (!auto.next || now >= auto.until);
  const look = (late ? pick(now, worn, auto.recent, member, chance) : auto.next) ?? worn;
  const recent = auto.mode === "all" ? [worn, ...auto.recent.filter((k) => k !== worn)].slice(0, REMEMBERED) : auto.recent;
  return { look, auto: planned({ ...auto, recent }, look, member, now, chance) };
}

/** Can the plan stay? Not when what comes next is worn already (picked by hand, or put on when the site opened), or is shut to this person. */
export const holds = (auto: AutoLook, worn: Look, member: boolean) => auto.next !== null && auto.next !== worn && autoLooks(member).some((l) => l.key === auto.next);

/* ── The choice, kept in this browser and the same in all its tabs. ── */

const known = (v: unknown): v is Look => LOOKS.some((l) => l.key === v) && !NEVER.includes(v as Look);
const list = (v: unknown): Look[] => (Array.isArray(v) ? [...new Set(v.filter(known))] : []);
const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** What was stored; what can't be read is as if it was never set. */
export function readAuto(text: string | null): AutoLook {
  try {
    const v = JSON.parse(text ?? "") as Partial<Record<keyof AutoLook, unknown>> | null;
    if (v?.mode !== "off" && v?.mode !== "mine" && v?.mode !== "all") return OFF;
    const next = known(v.next) ? v.next : null;
    return {
      mode: v.mode,
      every: typeof v.every === "number" && v.every >= 1 && v.every <= MOST ? Math.round(v.every) : OFF.every,
      unit: typeof v.unit === "string" && v.unit in MS ? (v.unit as AutoUnit) : OFF.unit,
      looks: list(v.looks),
      next,
      at: next ? time(v.at) : 0,
      until: next ? time(v.until) : 0,
      recent: list(v.recent).slice(0, REMEMBERED),
    };
  } catch {
    return OFF;
  }
}

const listeners = new Set<() => void>();
/** What was chosen while the browser refuses to store anything. */
let unsaved: string | null = null;
let last: { text: string | null; auto: AutoLook } = { text: null, auto: OFF };

export function autoNow(): AutoLook {
  let text = unsaved;
  try {
    text = localStorage.getItem(AUTO_KEY);
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  if (text !== last.text) last = { text, auto: readAuto(text) };
  return last.auto;
}

export function saveAuto(auto: AutoLook) {
  unsaved = JSON.stringify(auto);
  try {
    localStorage.setItem(AUTO_KEY, unsaved);
  } catch {
    // As above.
  }
  listeners.forEach((l) => l());
}

/** Tells `l` about every change of the choice, in this tab or another. */
export function onAuto(l: () => void) {
  const other = (e: StorageEvent) => (e.key === AUTO_KEY || e.key === null) && l();
  listeners.add(l);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", other);
  };
}

export const useAuto = (): AutoLook => useSyncExternalStore(onAuto, autoNow, () => OFF);
