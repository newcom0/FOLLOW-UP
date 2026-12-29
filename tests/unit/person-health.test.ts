// A person's page: the period one step back or forward, the five measures against the period before, and the shapes.
import { describe, expect, it } from "vitest";
import { daysIn, healthMetrics, linePoints, scallopPath, stepPeriod } from "@/features/performance/person-health";
import type { PersonPerf } from "@/features/performance";

const perf = (x: Partial<PersonPerf> = {}): PersonPerf => ({ user_id: 5, assigned: 10, done: 5, late: 2, blocked: 1, completion: 0.5, on_time: 0.8, ...x });

describe("stepPeriod", () => {
  const today = "2026-12-22";
  it("goes back by the same number of days, right before", () => {
    const p = { from: "2026-09-24", to: "2026-12-22" };
    const back = stepPeriod(p, -1, today)!;
    expect(back).toEqual({ from: "2026-06-26", to: "2026-09-23" });
    expect(daysIn(back)).toBe(daysIn(p));
  });
  it("comes forward again, and never past today", () => {
    expect(stepPeriod({ from: "2026-06-26", to: "2026-09-23" }, 1, today)).toEqual({ from: "2026-09-24", to: "2026-12-22" });
    expect(stepPeriod({ from: "2026-12-01", to: "2026-12-20" }, 1, today)).toEqual({ from: "2026-12-03", to: "2026-12-22" });
    expect(stepPeriod({ from: "2026-12-01", to: today }, 1, today)).toBeNull();
  });
});

describe("healthMetrics", () => {
  const of = (list: ReturnType<typeof healthMetrics>, key: string) => list.find((m) => m.key === key)!;
  it("counts each measure and compares it with the period before", () => {
    const list = healthMetrics(perf(), perf({ completion: 0.38, on_time: 0.9, late: 4 }));
    expect(of(list, "completion")).toMatchObject({ value: 50, fill: 0.5, delta: 12 });
    expect(of(list, "on_time")).toMatchObject({ value: 80, delta: -10 });
    expect(of(list, "not_late")).toMatchObject({ value: 80, delta: 20 });
    expect(of(list, "blocked")).toMatchObject({ value: 1, unit: "count", delta: null, upIsGood: false });
  });
  it("says nothing where there is nothing to count or to compare with", () => {
    const none = healthMetrics(perf({ assigned: 0, done: 0, late: 0, blocked: 0, completion: 0, on_time: null }), null);
    expect(of(none, "completion")).toMatchObject({ value: null, delta: null });
    expect(of(none, "on_time").value).toBeNull();
    expect(of(healthMetrics(perf(), perf({ assigned: 0 })), "completion").delta).toBeNull();
    expect(of(healthMetrics(perf(), perf({ on_time: null })), "on_time").delta).toBeNull();
  });
  it("shows the rating only to those who may read it", () => {
    expect(healthMetrics(perf(), null).some((m) => m.key === "rating")).toBe(false);
    expect(of(healthMetrics(perf(), null, { average: 4, delta: 0.5 }), "rating")).toMatchObject({ value: 4, fill: 0.8, delta: 0.5 });
  });
});

it("draws the badge closed from its top, and the line inside its box", () => {
  const d = scallopPath(160, 160, 146, 8);
  expect(d.startsWith("M160.00 6.00")).toBe(true);
  expect(d.endsWith("Z")).toBe(true);
  expect(linePoints([0, 5], 5, 100, 50, 10)).toEqual([{ x: 10, y: 40 }, { x: 90, y: 10 }]);
  expect(linePoints([5], 5, 100, 50, 10)).toEqual([{ x: 50, y: 10 }]);
});
