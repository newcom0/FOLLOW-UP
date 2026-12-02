// The first-week welcome (the client, 2 December 2026): which day of the week it is, and when the week started.
import { describe, expect, it } from "vitest";
import { welcomeDay, welcomeStart } from "@/features/celebrations/rules";

describe("which day of the first week", () => {
  it("day 1 on the day the account was made, day 7 a week later, then nothing", () => {
    expect(welcomeDay("2026-12-02T08:00:00.000Z", "2026-12-02")).toBe(1);
    expect(welcomeDay("2026-12-02", "2026-12-08")).toBe(7);
    expect(welcomeDay("2026-12-02", "2026-12-09")).toBeUndefined();
    expect(welcomeDay("2026-12-02", "2026-12-01")).toBeUndefined();
    expect(welcomeDay(undefined, "2026-12-02")).toBeUndefined();
  });
});

describe("when the first week started", () => {
  const now = new Date("2026-12-02T12:00:00Z");

  it("the account's own date, when the server sends it", () => {
    expect(welcomeStart({ created_at: "2026-11-30T09:00:00Z" }, undefined, [], now, "2026-12-02")).toEqual({ start: "2026-11-30" });
  });

  it("without it: the first day this browser sees a person with no older trace, remembered", () => {
    expect(welcomeStart({}, undefined, ["2026-12-02T09:00:00Z"], now, "2026-12-02")).toEqual({ start: "2026-12-02", remember: "2026-12-02" });
    expect(welcomeStart({}, "2026-11-29", [], now, "2026-12-02")).toEqual({ start: "2026-11-29" });
  });

  it("someone with older notifications was already here: never welcomed", () => {
    expect(welcomeStart({}, undefined, ["2026-11-20T09:00:00Z", "2026-12-02T09:00:00Z"], now, "2026-12-02")).toEqual({ remember: "no" });
    expect(welcomeStart({}, "no", [], now, "2026-12-02")).toEqual({ start: undefined });
  });
});
