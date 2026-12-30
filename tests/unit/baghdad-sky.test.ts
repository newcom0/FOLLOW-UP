// The sky of the Baghdad theme: the sun and the moon at known moments, the colours of the air, and what is made of the
// weather service's answer.
import { describe, expect, it } from "vitest";
import { airFor, skyFrom, sunFrom, type Rgb } from "@/shared/scenes/baghdad-air";
import { moonAt, sunAt } from "@/shared/weather/sun";
import { dustOf, hoursOf, usual, weatherAt } from "@/shared/weather/weather";

const at = (iso: string) => Date.parse(iso);
const toward = (way: number, high: number) => {
  const a = (way * Math.PI) / 180, h = (high * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(h), Math.sin(h), -Math.sin(a) * Math.cos(h)] as const;
};

describe("the sun and the moon over Baghdad", () => {
  it("noon is in the south: high in June, low in December", () => {
    const june = sunAt(at("2026-06-21T09:04:00Z")), december = sunAt(at("2026-12-21T09:01:00Z"));
    expect(june.high).toBeCloseTo(80.1, 0);
    expect(december.high).toBeCloseTo(33.3, 0);
    expect(Math.abs(december.way - 180)).toBeLessThan(1.5);
  });
  it("on 30 December it rises about 7:05 in the south-east and sets about 17:05 in the south-west", () => {
    expect(Math.abs(sunAt(at("2026-12-30T04:06:00Z")).high)).toBeLessThan(2);
    const down = sunAt(at("2026-12-30T14:05:00Z"));
    expect(Math.abs(down.high)).toBeLessThan(2);
    expect(down.way).toBeGreaterThan(235);
    expect(down.way).toBeLessThan(250);
  });
  it("the moon stands before the sun in the eclipse of 12 August 2026, and is full two weeks later", () => {
    expect(moonAt(at("2026-08-12T17:37:00Z")).lit).toBeLessThan(0.01);
    expect(moonAt(at("2026-08-28T04:18:00Z")).lit).toBeGreaterThan(0.99);
    expect(moonAt(at("2026-08-19T12:00:00Z")).grows).toBe(true);
  });
});

describe("the colours of the sky", () => {
  const up = [0, 1, 0] as const, west = toward(270, 4);
  it("blue over us by day, red round a sun that goes down, dark at night", () => {
    const [r, , b] = skyFrom(up, toward(180, 50), 0.004);
    expect(b).toBeGreaterThan(r * 2.5);
    const low = skyFrom(west, toward(270, 1), 0.006);
    expect(low[0]).toBeGreaterThan(low[2] * 1.5);
    const light = (c: Rgb) => c[0] + c[1] + c[2];
    expect(light(skyFrom(up, toward(270, -30), 0.004))).toBeLessThan(light(skyFrom(up, toward(180, 50), 0.004)) / 500);
  });
  it("the low sun is redder and weaker than the high one, and under the horizon there is none", () => {
    const noon = sunFrom(toward(180, 60), 0.004), low = sunFrom(toward(270, 3), 0.004);
    expect(low[0]).toBeLessThan(noon[0]);
    expect(low[0] / low[2]).toBeGreaterThan((noon[0] / noon[2]) * 3);
    expect(sunFrom(toward(270, -5), 0.004)).toEqual([0, 0, 0]);
  });
  it("every number of the table is a number", () => {
    for (const high of [60, 5, 0, -4, -40]) {
      const { warm, cold, sun, over, side } = airFor(toward(250, high), 0.01);
      expect([...warm.data, ...cold.data, ...sun, ...over, ...side].every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
    }
  });
});

const hour = (time: string, details: Record<string, number>, sign = "clearsky_day", falls = 0) => ({ time, data: { instant: { details }, next_1_hours: { summary: { symbol_code: sign }, details: { precipitation_amount: falls } } } });
const answer = (...timeseries: unknown[]) => ({ type: "Feature", properties: { timeseries } });

describe("the weather", () => {
  it("reads the hours, and is between them in between", () => {
    const hours = hoursOf(answer(
      hour("2026-12-30T09:00:00Z", { air_temperature: 14, cloud_area_fraction: 20, relative_humidity: 50, wind_speed: 2, wind_from_direction: 350 }),
      hour("2026-12-30T10:00:00Z", { air_temperature: 16, cloud_area_fraction: 80, relative_humidity: 50, wind_speed: 4, wind_from_direction: 10 }, "lightrainandthunder", 1),
    ));
    const w = weatherAt(hours, at("2026-12-30T09:30:00Z"));
    expect(w?.heat).toBeCloseTo(15);
    expect(w?.clouds).toBeCloseTo(0.5);
    expect(w?.from).toBeCloseTo(0);
    expect(w?.thunder).toBe(true);
    expect(w?.rain).toBeGreaterThan(0.1);
    // Past the last hour nothing is known.
    expect(weatherAt(hours, at("2026-12-30T11:00:00Z"))).toBeNull();
  });
  it("an answer that is not what was expected is no weather", () => {
    for (const odd of [null, "no", {}, { properties: { timeseries: "x" } }, answer({ time: "?" }, null)]) expect(hoursOf(odd)).toEqual([]);
    expect(weatherAt([], 0)).toBeNull();
  });
  it("a strong dry wind raises dust, a weak or a wet one does not", () => {
    expect(dustOf(13, 15, 0)).toBe(1);
    expect(dustOf(4, 15, 0)).toBe(0);
    expect(dustOf(13, 80, 0)).toBe(0);
    expect(dustOf(13, 15, 0.4)).toBe(0);
  });
  it("without an answer it is a usual day of the season", () => {
    expect(usual(at("2026-07-20T09:00:00Z")).heat).toBeGreaterThan(35);
    expect(usual(at("2026-01-15T09:00:00Z")).heat).toBeLessThan(15);
    expect(usual(at("2026-07-20T09:00:00Z")).rain).toBe(0);
  });
});
