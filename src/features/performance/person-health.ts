// What the big badge on a person's page shows (components/person-health.tsx), counted from the system's own numbers for
// the chosen period and for the one just before it. Pure functions, tested in tests/unit/person-health.test.ts.
import { metricScore } from "./metrics";
import type { Period, PersonPerf } from "./types";

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** How many days a period has, both ends included. */
export const daysIn = (p: Period) => Math.round((at(p.to) - at(p.from)) / DAY) + 1;

/**
 * The period one step back (-1) or forward (1): the same number of days, right before or right after. Forward stops at
 * today (the period then ends today), and there is nothing after a period that already ends today: null.
 */
export function stepPeriod(p: Period, dir: -1 | 1, today: string): Period | null {
  const n = daysIn(p);
  if (dir === -1) return { from: iso(at(p.from) - n * DAY), to: iso(at(p.from) - DAY) };
  if (p.to >= today) return null;
  const to = Math.min(at(p.to) + n * DAY, at(today));
  return { from: iso(to - (n - 1) * DAY), to: iso(to) };
}

export type HealthKey = "completion" | "on_time" | "not_late" | "blocked" | "rating";

export interface HealthMetric {
  key: HealthKey;
  /** The number to show, already in its unit (a percent, a count, stars out of 5); null: nothing to count yet. */
  value: number | null;
  unit: "percent" | "count" | "stars";
  /** How far round the badge the line goes, 0–1. */
  fill: number;
  /** Against the period before: up or down by this much (in the same unit); null: nothing to compare with. */
  delta: number | null;
  /** Whether going up is good news (blocked tasks: it is not). */
  upIsGood: boolean;
}

/** The person's five measures for a period, each against the period before. `rating` is left out when it can't be read. */
export function healthMetrics(perf: PersonPerf, before: PersonPerf | null, rating?: { average: number | null; delta: number | null }): HealthMetric[] {
  const had = before && before.assigned > 0 ? before : null;
  const pct = (x: number) => Math.round(x * 100);
  const list: HealthMetric[] = [
    {
      key: "completion",
      value: perf.assigned ? pct(perf.completion) : null,
      unit: "percent",
      fill: perf.completion,
      delta: perf.assigned && had ? pct(perf.completion) - pct(had.completion) : null,
      upIsGood: true,
    },
    {
      key: "on_time",
      value: perf.on_time === null ? null : pct(perf.on_time),
      unit: "percent",
      fill: perf.on_time ?? 0,
      delta: perf.on_time !== null && had && had.on_time !== null ? pct(perf.on_time) - pct(had.on_time) : null,
      upIsGood: true,
    },
    {
      key: "not_late",
      value: perf.assigned ? metricScore("not_late", perf) : null,
      unit: "percent",
      fill: perf.assigned ? metricScore("not_late", perf) / 100 : 0,
      delta: perf.assigned && had ? metricScore("not_late", perf) - metricScore("not_late", had) : null,
      upIsGood: true,
    },
    // Blocked is what is stopped now, whatever the period: there is no "before" to compare with.
    { key: "blocked", value: perf.blocked, unit: "count", fill: perf.assigned ? perf.blocked / perf.assigned : 0, delta: null, upIsGood: false },
  ];
  if (rating) list.push({ key: "rating", value: rating.average, unit: "stars", fill: (rating.average ?? 0) / 5, delta: rating.delta, upIsGood: true });
  return list;
}

/** A soft round flower: a circle whose edge swells `petals` times, as an SVG path from its top, clockwise. */
export function scallopPath(cx: number, cy: number, r: number, swell: number, petals = 12): string {
  const steps = petals * 16;
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const q = r + swell * Math.cos(petals * a);
    d += `${i ? "L" : "M"}${(cx + q * Math.sin(a)).toFixed(2)} ${(cy - q * Math.cos(a)).toFixed(2)}`;
  }
  return `${d}Z`;
}

/** Points of a line chart: `values` between 0 and `max`, spread over a box w × h with room at the edges. */
export function linePoints(values: number[], max: number, w: number, h: number, pad: number): { x: number; y: number }[] {
  const step = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;
  return values.map((v, i) => ({ x: values.length > 1 ? pad + i * step : w / 2, y: h - pad - (Math.max(0, Math.min(max, v)) / max) * (h - pad * 2) }));
}
