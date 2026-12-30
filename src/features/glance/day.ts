// What the tiles count and where the wheel's points are. Pure (no React, no network): tests/unit/glance.test.ts.
import { daysBetween, today } from "@/shared/lib/utils";

/** How far the month is, 0–1: the line at the foot of the day's tile. */
export function monthGone(now: Date) {
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return now.getDate() / days;
}

export interface DayCount {
  date: string;
  count: number;
}
/** Seven days from `from`, and how many of these dates fall on each. */
export function week(dates: readonly (string | undefined)[], from: string): DayCount[] {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: today(i, new Date(`${from}T00:00:00`)), count: 0 }));
  for (const date of dates) {
    const at = date ? daysBetween(from, date) : -1;
    if (at >= 0 && at < 7) days[at].count++;
  }
  return days;
}

/** The last `weeks` weeks as columns of seven days (Sunday first), and how many of these dates fall on each; null: still to come. */
export function weeksOf(dates: readonly string[], day: string, weeks: number): (DayCount | null)[][] {
  const now = new Date(`${day}T00:00:00`);
  const first = -now.getDay() - (weeks - 1) * 7;
  const on = new Map<string, number>();
  for (const date of dates) on.set(date, (on.get(date) ?? 0) + 1);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = today(first + w * 7 + d, now);
      return date > day ? null : { date, count: on.get(date) ?? 0 };
    }),
  );
}

/** How strong a day's square is, 0–4, against the busiest day. */
export const strength = (count: number, most: number) => (count ? Math.max(1, Math.ceil((count / most) * 4)) : 0);

/** Where a value (0–1) stands on arm `i` of `n`, from the middle: the first arm points up, and they go round clockwise. */
export function onWheel(i: number, n: number, value: number) {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(a) * value, y: Math.sin(a) * value };
}
