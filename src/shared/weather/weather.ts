// The weather over Baghdad, for the theme that shows the city as it is now (shared/scenes/baghdad.ts). It comes from the
// Norwegian Meteorological Institute (MET Norway, api.met.no: free for any use, CC BY 4.0, with its name shown), asked by
// the browser itself, only while somebody wears the theme, and not again for three hours, as they ask for places outside
// the north. One answer holds every hour of the next days, so it stays right in between and for a while without a net.
// Nothing about the person is sent: only the place of the city.
import { useSyncExternalStore } from "react";
import { PLACE } from "./sun";
import { WHO } from "./who";

export interface Weather {
  /** In the shade, in degrees. */
  heat: number;
  /** How much of the sky they cover, 0 to 1. */
  clouds: number;
  /** 0 to 1: from a few drops to a downpour. */
  rain: number;
  fog: number;
  /** Dust in the air, 0 to 1. The service has no word for it: a strong dry wind raises it here (`dustOf`). */
  dust: number;
  thunder: boolean;
  /** In metres a second, and where it blows from (0 the north, 90 the east). */
  wind: number;
  from: number;
}
/** One hour of the answer, at a moment in milliseconds. */
export interface Hour extends Weather {
  at: number;
}

const FROM = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${PLACE.lat}&lon=${PLACE.lon}`;
const KEY = "p3.baghdad-sky";
const HOUR = 3_600_000;
/** So long an answer is not asked for again, and so long it still tells something. */
export const FRESH = 3 * HOUR, KEPT = 48 * HOUR;

/** A clear day of the season, for a computer that has never had an answer. */
export function usual(at: number): Weather {
  const year = Math.cos(((new Date(at).getUTCMonth() + 0.5 - 6.7) / 12) * 2 * Math.PI);
  return { heat: 25 + 12 * year, clouds: 0.22 - 0.16 * year, rain: 0, fog: 0, dust: 0.06 + 0.08 * Math.max(0, year), thunder: false, wind: 3, from: 315 };
}
const part = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
/** A wind that is strong enough lifts the dry ground of the plain: the drier the air, the more. */
export const dustOf = (wind: number, damp: number, rain: number) => (rain > 0 ? 0 : part(wind, 6, 13) * part(damp, 55, 25));

type Numbers = Record<string, unknown> | undefined;
const num = (from: Numbers, key: string, or: number) => (typeof from?.[key] === "number" && Number.isFinite(from[key]) ? (from[key] as number) : or);
const inside = (from: unknown, ...keys: string[]): Numbers => keys.reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), from) as Numbers;

/** The hours of an answer; none when it is not what was expected. */
export function hoursOf(answer: unknown): Hour[] {
  const list = inside(answer, "properties", "timeseries");
  if (!Array.isArray(list)) return [];
  return list.flatMap((one: unknown): Hour[] => {
    const at = Date.parse(String(inside(one, "time") ?? "")), now = inside(one, "data", "instant", "details");
    if (!Number.isFinite(at) || !now) return [];
    // The near hours have one of their own, the far ones six together.
    const next = inside(one, "data", "next_1_hours") ?? inside(one, "data", "next_6_hours"), long = inside(one, "data", "next_1_hours") ? 1 : 6;
    const sign = String(inside(next, "summary", "symbol_code") ?? ""), falls = num(inside(next, "details"), "precipitation_amount", 0) / long;
    const wet = /rain|sleet|snow/.test(sign) || falls > 0.05, wind = num(now, "wind_speed", 3), damp = num(now, "relative_humidity", 40);
    const rain = wet ? Math.min(1, 0.22 + falls / 4) : 0;
    return [{
      at, rain, wind, heat: num(now, "air_temperature", 25), clouds: Math.min(1, Math.max(0, num(now, "cloud_area_fraction", 10) / 100)),
      fog: /fog/.test(sign) ? 0.85 : 0.35 * part(damp, 93, 100) * part(wind, 3, 1), dust: dustOf(wind, damp, rain), thunder: /thunder/.test(sign), from: num(now, "wind_from_direction", 315),
    }];
  });
}
/** The weather at a moment, between the hours before and after it. */
export function weatherAt(hours: readonly Hour[], at: number): Weather | null {
  const after = hours.findIndex((h) => h.at > at);
  if (after < 0 || !hours.length) return null;
  const b = hours[after], a = hours[Math.max(0, after - 1)], u = b.at === a.at ? 0 : Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at)));
  const mix = (key: "heat" | "clouds" | "rain" | "fog" | "dust" | "wind") => a[key] + (b[key] - a[key]) * u;
  // The shorter way round from one direction to the other.
  const round = ((b.from - a.from + 540) % 360) - 180;
  return { heat: mix("heat"), clouds: mix("clouds"), rain: mix("rain"), fog: mix("fog"), dust: mix("dust"), wind: mix("wind"), from: (a.from + round * u + 360) % 360, thunder: u < 0.5 ? a.thunder : b.thunder };
}

interface Kept {
  /** When it was asked for. */
  asked: number;
  hours: Hour[];
}
let kept: Kept | null | undefined;
let asking = false;
const listeners = new Set<() => void>();

function saved(): Kept | null {
  if (kept !== undefined) return kept;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    kept = v && Array.isArray(v.hours) && typeof v.asked === "number" ? v : null;
  } catch {
    kept = null;
  }
  return kept;
}
/** Asks again when what is here is old. A no, or no net: what is here stays, and the next hour tries again. */
export async function ask(now = Date.now()) {
  const have = saved();
  if (asking || (have && now - have.asked < FRESH)) return;
  asking = true;
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 12_000);
  try {
    const answer = await fetch(FROM, { headers: WHO, credentials: "omit", referrerPolicy: "origin", signal: stop.signal });
    const hours = answer.ok ? hoursOf(await answer.json()) : [];
    if (hours.length) kept = { asked: now, hours: hours.filter((h) => h.at < now + KEPT) };
    // Not reached: not again before half an hour has gone by.
    else kept = { asked: now - FRESH + HOUR / 2, hours: have?.hours ?? [] };
  } catch {
    kept = { asked: now - FRESH + HOUR / 2, hours: have?.hours ?? [] };
  } finally {
    clearTimeout(late);
    asking = false;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {}
  listeners.forEach((l) => l());
}
/** The weather now, and whether it is the real one (or only a usual day of the season). */
export function now(at = Date.now()): { weather: Weather; real: boolean } {
  const weather = weatherAt(saved()?.hours ?? [], at);
  return weather ? { weather, real: true } : { weather: usual(at), real: false };
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
/** For a word about it on a page: the answer that is here, new when a new one comes. */
export const useBaghdadSky = () => useSyncExternalStore(subscribe, saved, () => null);
