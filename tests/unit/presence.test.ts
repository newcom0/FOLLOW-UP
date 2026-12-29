import { beforeEach, describe, expect, it } from "vitest";
import { presenceMock } from "@/features/presence/mock";
import { beat, choose, GONE_MS, leave, mayWorkOn, newLine, saysToday, sinceOf, statusOf, type PresenceLine } from "@/features/presence/rules";
import { resetDb } from "@/mock/db";
import { readPerson, savePerson } from "@/mock/presence";
import { viewerMay } from "@/shared/lib/access";
import { isOwnBookkeeping } from "@/shared/lib/site";

// The demo backend reads the session from the browser's storage: small in-memory ones for Node.
function storage() {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
    clear: () => kept.clear(),
  } as Storage;
}
globalThis.localStorage = storage();

const T = 1_800_000_000_000;
const MIN = 60_000;
const online = (tab = "a", at = T) => beat(newLine(), tab, false, at);

describe("who is online", () => {
  it("is offline until a tab is open, and again when the last one closes", () => {
    expect(statusOf(newLine(), T)).toBe("offline");
    let line = beat(online("a"), "b", false, T);
    expect(statusOf(line, T)).toBe("online");
    line = leave(line, "a", T);
    expect(statusOf(line, T)).toBe("online");
    line = leave(line, "b", T + 5);
    expect(statusOf(line, T + 5)).toBe("offline");
    expect(sinceOf(line, T + 5)).toBe(T + 5);
  });

  it("is offline when the tab stops speaking without a goodbye", () => {
    expect(statusOf(online(), T + GONE_MS - 1)).toBe("online");
    expect(statusOf(online(), T + GONE_MS)).toBe("offline");
    expect(sinceOf(online(), T + GONE_MS)).toBe(T);
  });

  it("is idle only when nothing is done in any tab", () => {
    let line = beat(online("a"), "b", true, T);
    expect(statusOf(line, T)).toBe("online");
    line = beat(line, "a", true, T);
    expect(statusOf(line, T)).toBe("idle");
    expect(statusOf(beat(line, "a", false, T), T)).toBe("online");
  });

  it("keeps a status chosen by hand whatever the person does, until its time is over", () => {
    let line = choose(online(), "dnd", 15, T);
    expect(statusOf(beat(line, "a", true, T), T)).toBe("dnd");
    line = beat(line, "a", false, T + 14 * MIN);
    expect(statusOf(line, T + 14 * MIN)).toBe("dnd");
    line = beat(line, "a", false, T + 15 * MIN);
    expect([statusOf(line, T + 15 * MIN), line.choice, line.until, line.minutes]).toEqual(["online", "online", undefined, undefined]);
    // Idle by hand stays idle while they work.
    expect(statusOf(beat(choose(online(), "idle", null, T), "a", false, T), T)).toBe("idle");
  });

  it("a chosen status never shows someone whose site is closed", () => {
    for (const choice of ["online", "idle", "dnd", "invisible"] as const) expect(statusOf(leave(choose(online(), choice, null, T), "a", T), T)).toBe("offline");
  });

  it("someone who appears offline looks like it, last seen when they hid", () => {
    let line: PresenceLine = choose(online(), "invisible", null, T);
    line = beat(line, "a", false, T + 3 * MIN);
    line = beat(line, "a", false, T + 4 * MIN);
    expect([statusOf(line, T + 4 * MIN), sinceOf(line, T + 4 * MIN)]).toEqual(["offline", T]);
  });

  it("a page loaded again is the same visit; back after a while is a new one", () => {
    const left = leave(online(), "a", T + MIN);
    expect(beat(left, "b", false, T + MIN + 2000).since).toBe(T);
    expect(beat(left, "b", false, T + 10 * MIN).since).toBe(T + 10 * MIN);
  });
});

describe("what I work on today", () => {
  it("is asked of those who are given work, about their open projects", () => {
    expect((["ceo", "monitor", "pm", "lead", "employee", "admin", "viewer"] as const).filter((role) => saysToday({ role }))).toEqual(["monitor", "pm", "lead", "employee"]);
    const p = { state: "active", pm_id: 2, member_ids: [5] };
    expect(mayWorkOn({ id: 2, role: "pm" }, p)).toBe(true);
    expect(mayWorkOn({ id: 5, role: "employee" }, p)).toBe(true);
    expect(mayWorkOn({ id: 6, role: "employee" }, p)).toBe(false);
    expect(mayWorkOn({ id: 5, role: "employee" }, { ...p, state: "done" })).toBe(false);
  });
});

describe("the demo server", () => {
  const as = (id: number) => localStorage.setItem("p3.session", JSON.stringify({ token: `demo-${id}` }));
  const of = (now: Awaited<ReturnType<typeof presenceMock.beat>>, id: number) => now.people.find((p) => p.user_id === id)!;
  beforeEach(() => {
    localStorage.clear();
    resetDb();
  });

  it("shows a person to the others while their tab is open, and not after it closes", async () => {
    as(6);
    await presenceMock.beat({ tab: "ali", idle: false });
    as(5);
    expect(of(await presenceMock.beat({ tab: "sara", idle: false }), 6).status).toBe("online");
    // Closing needs no sign-in: the person may have signed out a moment before.
    localStorage.removeItem("p3.session");
    await presenceMock.leave("ali");
    as(5);
    expect(of(await presenceMock.beat({ tab: "sara", idle: false }), 6).status).toBe("offline");
  });

  it("forgets a tab that went silent", async () => {
    as(6);
    await presenceMock.beat({ tab: "ali", idle: false });
    const person = readPerson(6)!;
    person.line.tabs.ali.at -= GONE_MS;
    savePerson(6, person);
    as(5);
    expect(of(await presenceMock.beat({ tab: "sara", idle: false }), 6).status).toBe("offline");
  });

  it("says what I chose only to me: the others see me offline", async () => {
    as(6);
    await presenceMock.beat({ tab: "ali", idle: false });
    const mine = await presenceMock.choose({ choice: "invisible", minutes: 60 });
    expect([mine.me.choice, mine.me.minutes, of(mine, 6).status]).toEqual(["invisible", 60, "offline"]);
    as(5);
    const theirs = await presenceMock.beat({ tab: "sara", idle: false });
    expect(JSON.stringify(theirs)).not.toContain("invisible");
  });

  it("keeps today's projects, only my open ones, and shows others only what they may see", async () => {
    as(6);
    expect((await presenceMock.setToday([1, 2])).me.project_ids).toEqual([1, 2]);
    await expect(presenceMock.setToday([4])).rejects.toMatchObject({ status: 422 });
    // Sara is in project 1 only.
    as(5);
    expect(of(await presenceMock.beat({ tab: "sara", idle: false }), 6).projects.map((p) => p.id)).toEqual([1]);
    as(1);
    expect(of(await presenceMock.beat({ tab: "maryam", idle: false }), 6).projects.map((p) => p.id)).toEqual([1, 2]);
    // Yesterday's answer is not today's.
    const person = readPerson(6)!;
    person.today!.day = "2020-01-01";
    savePerson(6, person);
    as(6);
    expect((await presenceMock.beat({ tab: "ali", idle: false })).me.project_ids).toBeNull();
  });

  it("the CEO, the admin and the view-only employee are not asked", async () => {
    for (const id of [1, 8, 9]) {
      as(id);
      await expect(presenceMock.setToday([1])).rejects.toMatchObject({ status: 403 });
    }
  });

  it("saying I am here is allowed to everyone, also in read-only mode", () => {
    for (const url of ["/presence/beat", "/presence/leave", "/presence/me"]) expect([viewerMay(url), isOwnBookkeeping(url)]).toEqual([true, true]);
  });
});
