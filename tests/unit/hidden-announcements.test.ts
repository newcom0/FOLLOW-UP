// Old announcements put out of sight: which count as old, and the list in the account. How a list and the account find
// each other is tested with the priorities (project-priorities.test.ts) and the requests (hidden-requests.test.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Announcement } from "@/features/announcements";
import { isHidden, isOld, withHidden } from "@/features/announcements/hidden";
import { viewerMay } from "@/shared/lib/access";
import { isOwnBookkeeping } from "@/shared/lib/site";

const now = Date.parse("2027-01-02T09:00:00Z");
const posted = (created_at: string, seen = true) => ({ id: 1, title: "", body: "", important: false, author_id: 1, created_at, seen, seen_count: 1, audience_count: 9 }) satisfies Announcement;

describe("old announcements", () => {
  it("are the ones I read that were posted more than a week ago", () => {
    expect(isOld(posted("2026-12-18T09:00:00Z"), now)).toBe(true);
    expect(isOld(posted("2026-12-29T09:00:00Z"), now)).toBe(false);
    // Exactly a week is not more than a week.
    expect(isOld(posted("2026-12-26T09:00:00Z"), now)).toBe(false);
  });

  it("one that was changed this week is not old, and a hidden one comes back when it is changed", () => {
    const old = { ...posted("2026-12-01T09:00:00Z"), edited_at: null }, changed = { ...old, edited_at: "2026-12-30T09:00:00Z" };
    expect([isOld(old, now), isOld(changed, now)]).toEqual([true, false]);
    const hidden = withHidden({}, [old]);
    expect([isHidden(hidden, old), isHidden(hidden, changed), isHidden(withHidden(hidden, [changed]), changed)]).toEqual([true, false, true]);
  });

  it("never the ones I did not read, however long ago, and however important", () => {
    expect(isOld(posted("2026-11-01T09:00:00Z", false), now)).toBe(false);
  });
});

describe("hidden announcements in the account", () => {
  let store = new Map<string, string>(), account: Record<string, string> = {};
  async function open() {
    vi.resetModules();
    vi.doMock("@/features/announcements/api", () => ({ announcementsApi: { hidden: async () => ({ ...account }), saveHidden: async (h: Record<string, string>) => void (account = h) } }));
    await (await import("@/features/announcements/hidden")).bringHidden();
  }
  beforeEach(() => {
    store = new Map([["p3.session", JSON.stringify({ token: "t", user: { id: 5, role: "employee" } })]]);
    account = {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });

  it("what this browser hid goes up once, and then the account counts", async () => {
    store.set("p3.hidden-announcements.5", JSON.stringify({ 3: "", 4: "" }));
    account = { 7: "" };
    await open();
    expect(account).toEqual({ 3: "", 4: "", 7: "" });
    account = { 7: "" };
    await open();
    expect(JSON.parse(store.get("p3.hidden-announcements.5")!)).toEqual({ 7: "" });
  });

  it("is a person's own bookkeeping: in read-only mode and for the view-only employee too", () => {
    expect([viewerMay("/me/hidden-announcements"), isOwnBookkeeping("/me/hidden-announcements")]).toEqual([true, true]);
  });
});
