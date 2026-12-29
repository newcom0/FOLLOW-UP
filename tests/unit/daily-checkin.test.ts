// The morning reminder: everyone in an open project at 10, and the monitor and the CEO may change theirs (docs/backend.md 7.2).
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/errors";

// The demo backend reads the session from localStorage: a small in-memory one for Node.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { notificationsMock: api } = await import("@/features/notifications/mock");
const { remindCheckin } = await import("@/mock/notify");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
/** The kinds of the notifications made after the seed, for one person. */
const newFor = (userId: number, after = seedCount) => getDb().notifications.filter((n) => n.user_id === userId && n.id > after).map((n) => n.kind);
let seedCount = 0;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
  seedCount = getDb().seq.notification;
});

const at = (days: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 5, 0, 0);
  return d;
};
const checkins = (userId: number) => newFor(userId).filter((k) => k === "daily_checkin").length;

describe("the morning reminder", () => {
  it("reaches the people of open projects at 10, once a day", () => {
    remindCheckin(5, at(0, 9));
    expect(checkins(5)).toBe(0); // before 10
    remindCheckin(5, at(0, 10));
    remindCheckin(5, at(0, 15));
    expect(checkins(5)).toBe(1);
    remindCheckin(5, at(1, 10));
    expect(checkins(5)).toBe(2);
    expect(getDb().notifications.at(-1)!.data.note).toBe("1"); // Sara is in PRJ-1 only (PRJ-3 starts later: also open)
  });

  it("the monitor and the CEO hear it too; the admin and people with no open project don't", () => {
    remindCheckin(1, at(0, 10));
    remindCheckin(3, at(0, 10));
    remindCheckin(8, at(0, 10));
    expect(checkins(1)).toBe(1);
    expect(checkins(3)).toBe(1);
    expect(checkins(8)).toBe(0);
    for (const p of getDb().projects) p.state = "done";
    remindCheckin(5, at(0, 10));
    expect(checkins(5)).toBe(0);
  });

  it("the monitor may turn hers off, or make it weekly at 8", async () => {
    as(3);
    await api.saveCheckin({ on: false, every_days: 1, hour: 10 });
    remindCheckin(3, at(0, 12));
    expect(checkins(3)).toBe(0);
    await api.saveCheckin({ on: true, every_days: 7, hour: 8 });
    expect(await api.checkin()).toEqual({ on: true, every_days: 7, hour: 8 });
    remindCheckin(3, at(0, 8));
    remindCheckin(3, at(3, 8));
    expect(checkins(3)).toBe(1);
    remindCheckin(3, at(7, 8));
    expect(checkins(3)).toBe(2);
  });

  it("nobody else may change it, and wrong values are refused", async () => {
    as(5);
    expect((await fails(api.saveCheckin({ on: false, every_days: 1, hour: 10 })))?.status).toBe(403);
    expect(await api.checkin()).toEqual({ on: true, every_days: 1, hour: 10 });
    as(1);
    expect((await fails(api.saveCheckin({ on: true, every_days: 5, hour: 10 })))?.status).toBe(422);
    expect((await fails(api.saveCheckin({ on: true, every_days: 1, hour: 30 })))?.status).toBe(422);
  });

  it("it can't be switched off in the ordinary preferences", async () => {
    as(5);
    expect((await fails(api.savePrefs({ daily_checkin: false })))?.status).toBe(422);
  });
});
