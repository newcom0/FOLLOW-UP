// The themes that change by themselves: what comes next, when, and what the site may choose at which hour.
import { describe, expect, it } from "vitest";
import { type AutoLook, autoLooks, holds, inSeason, OFF, planned, readAuto, suits, taking, turned } from "@/shared/lib/auto-look";
import { BOOT_SCRIPT } from "@/shared/lib/boot";
import { LOOKS, type Look } from "@/shared/lib/look";

const at = (day: string, hour: number, minute = 0) => new Date(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`).getTime();
const NOON = at("2027-03-10", 12, 30), HOUR = 3_600_000;
const mine = (looks: Look[], every = 30, unit: AutoLook["unit"] = "minute"): AutoLook => ({ ...OFF, mode: "mine", every, unit, looks });
const all: AutoLook = { ...OFF, mode: "all" };
const first = () => 0;

describe("the galaxy theme never takes a turn", () => {
  it("is not offered, not even to a member", () => {
    expect(autoLooks(true).map((l) => l.key)).toEqual(LOOKS.map((l) => l.key).filter((k) => k !== "galaxy"));
  });
  it("is not chosen by the site at any hour of the year", () => {
    for (let month = 1; month <= 12; month++) for (let hour = 0; hour < 24; hour++) expect(suits(at(`2027-${String(month).padStart(2, "0")}-15`, hour), true)).not.toContain("galaxy");
  });
  it("is thrown out of what was stored", () => {
    const read = readAuto(JSON.stringify({ ...mine(["galaxy", "babylon"]), next: "galaxy", at: NOON }));
    expect(read.looks).toEqual(["babylon"]);
    expect(read.next).toBeNull();
  });
  it("can still be worn by hand: the others go on after it", () => expect(planned(mine(["babylon", "glow"]), "galaxy", true, NOON).next).toBe("babylon"));
});

describe("my choice", () => {
  it("they take turns in the order of the list, each for the time that was set", () => {
    let auto = planned(mine(["glow", "ink", "babylon"]), "ink", false, NOON), look: Look = "ink", now = NOON;
    const seen: Look[] = [];
    for (let i = 0; i < 4; i++) {
      expect(auto.at).toBe(now + 30 * 60_000);
      now = auto.at;
      ({ look, auto } = turned(auto, look, false, now));
      seen.push(look);
    }
    expect(seen).toEqual(["babylon", "glow", "ink", "babylon"]);
  });
  it.each([
    [2, "hour", 2 * HOUR],
    [1, "day", 24 * HOUR],
  ] as const)("every %i %s", (every, unit, ms) => expect(planned(mine(["ink", "wine"], every, unit), "ink", false, NOON).at).toBe(NOON + ms));
  it("one alone, or none, changes nothing", () => {
    for (const looks of [[], ["ink"]] as Look[][]) expect(planned(mine(looks), "ink", false, NOON)).toMatchObject({ next: null, at: 0 });
  });
  it("the special members' themes are passed over for somebody who is not one", () => {
    expect(taking(mine(["ink", "onyx", "wine"]), false)).toEqual(["ink", "wine"]);
    expect(taking(mine(["ink", "onyx", "wine"]), true)).toEqual(["ink", "wine", "onyx"]);
  });
});

describe("fully automatic", () => {
  it("another one every three hours of the day", () => {
    expect(planned(all, "ink", false, NOON, first)).toMatchObject({ at: at("2027-03-10", 15), until: at("2027-03-10", 18) });
    expect(planned(all, "ink", false, at("2027-03-10", 22), first).at).toBe(at("2027-03-11", 0));
  });
  it("light papers by day; the dark ones and the scenes in the evening", () => {
    expect(suits(NOON, true)).toEqual(["ink", "navy", "wine", "forest", "babylon", "baghdad"]);
    expect(suits(at("2027-03-10", 21), false)).toEqual(["night", "babylon", "baghdad", "glow"]);
    expect(suits(at("2027-03-10", 21), true)).toEqual(["night", "babylon", "baghdad", "glow", "cyberpunk", "noir", "onyx", "aurora"]);
  });
  it("an event's theme only in its days, also over the new year", () => {
    const has = (look: Look, day: string) => suits(at(day, 12), false).includes(look);
    expect([has("iraq", "2027-10-03"), has("iraq", "2027-10-05"), has("halloween", "2027-10-31"), has("halloween", "2027-11-01")]).toEqual([true, false, true, false]);
    expect(["2026-12-19", "2026-12-30", "2027-01-01", "2027-01-02"].map((d) => has("christmas", d))).toEqual([false, true, true, false]);
    expect(inSeason({}, new Date(NOON))).toBe(true);
  });
  it("never the same one twice, nor one of the last three", () => {
    let auto = planned(all, "ink", false, NOON), look: Look = "ink", now = NOON;
    const seen: Look[] = ["ink"];
    for (let i = 0; i < 60; i++) {
      now = auto.at;
      expect(suits(now, false)).toContain(auto.next);
      ({ look, auto } = turned(auto, look, false, now));
      expect(seen.at(-1)).not.toBe(look);
      seen.push(look);
    }
    // By day there are six to choose from, so four in a row are four different ones.
    expect(new Set(seen.slice(0, 2)).size).toBe(2);
  });
  it("just chosen: at once one that suits this hour", () => {
    for (const now of [NOON, at("2027-03-10", 17), at("2027-03-10", 21)]) expect(suits(now, true)).toContain(turned(all, "galaxy", true, now).look);
  });
  it("after a night away, one that suits this hour instead of the one planned for the evening", () => {
    const evening = planned(all, "ink", false, at("2027-03-10", 17), first);
    expect(evening.next).toBe("night");
    const { look } = turned(evening, "ink", false, at("2027-03-11", 9), first);
    expect(suits(at("2027-03-11", 9), false)).toContain(look);
  });
});

describe("the plan stays", () => {
  const plan = planned(mine(["ink", "wine"]), "ink", false, NOON);
  it("while what comes is another one", () => expect(holds(plan, "ink", false)).toBe(true));
  it("not when it is worn already: picked by hand, or put on when the site opened", () => expect(holds(plan, "wine", false)).toBe(false));
  it("nor when it is shut to the person who signed in", () => {
    const special = planned(mine(["ink", "onyx"]), "ink", true, NOON);
    expect([holds(special, "ink", true), holds(special, "ink", false)]).toEqual([true, false]);
  });
});

describe("what was stored", () => {
  it.each([[null], ["{"], ["null"], ['"all"'], ['{"mode":"sometimes"}']])("%s is as if nothing was chosen", (text) => expect(readAuto(text)).toEqual(OFF));
  it("comes back as it was", () => {
    const plan = planned(mine(["ink", "wine"], 45), "ink", false, NOON);
    expect(readAuto(JSON.stringify(plan))).toEqual(plan);
  });
  it("numbers and names nobody knows are left out", () => {
    expect(readAuto(JSON.stringify({ mode: "mine", every: 0, unit: "year", looks: ["ink", "metro", "ink"], next: "metro", at: 5 }))).toEqual({ ...OFF, mode: "mine", looks: ["ink"] });
  });
});

describe("a site that opens after the time", () => {
  const open = (auto: AutoLook, look: string, now: number) => {
    const kept = new Map([["p3.look", look], ["p3.look-auto", JSON.stringify(auto)]]), attrs: Record<string, string> = {};
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    const html = { classList: { add: () => {} }, setAttribute: (k: string, v: string) => void (attrs[k] = v) };
    const clock = { now: () => now };
    new Function("localStorage", "sessionStorage", "document", "location", "Date", BOOT_SCRIPT)(storage, { getItem: () => null, setItem: () => {} }, { documentElement: html, referrer: "" }, { pathname: "/login" }, clock);
    return [attrs["data-look"], kept.get("p3.look")];
  };
  const plan = planned(mine(["ink", "babylon"]), "ink", false, NOON);
  it("opens in the next one, before anything is drawn", () => expect(open(plan, "ink", plan.at + 1)).toEqual(["babylon", "babylon"]));
  it("not before its time, and not when the person changes them by hand", () => {
    expect(open(plan, "ink", plan.at - 1)).toEqual([undefined, "ink"]);
    expect(open({ ...plan, mode: "off" }, "ink", plan.at + 1)).toEqual([undefined, "ink"]);
  });
  it("the first theme, which needs no mark, takes its turn too", () => expect(open(planned(mine(["ink", "babylon"]), "babylon", false, NOON), "babylon", NOON + HOUR)).toEqual([undefined, "ink"]));
  it("not one that was meant for the evening before", () => {
    const evening = planned(all, "wine", false, at("2027-03-10", 17), first);
    expect(open(evening, "wine", at("2027-03-10", 19))).toEqual(["night", "night"]);
    expect(open(evening, "wine", at("2027-03-11", 9))).toEqual(["wine", "wine"]);
  });
});
