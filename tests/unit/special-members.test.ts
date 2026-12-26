// Special membership (shared/lib/special.ts, docs/backend.md section 21).
import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { earnedSpecial, earnsSpecial, isPictureBadge, isSpecial, SCORPIONS, SPECIAL_BADGES } from "@/shared/lib/special";
import { DARK_LOOKS } from "@/shared/lib/boot";
import { isSpecialLook, LOOKS } from "@/shared/lib/look";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");
const { specialOf, withSpecial } = await import("@/mock/special");
const { authMock } = await import("@/features/auth/mock");

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rule", () => {
  it("an employee earns it with an average of 4 stars or more, from 3 ratings at least", () => {
    expect(earnsSpecial([5, 5, 4])).toBe(true); // 4.7
    expect(earnsSpecial([4, 4, 4])).toBe(true); // 4
    expect(earnsSpecial([5, 4, 3])).toBe(true); // 4
    expect(earnsSpecial([4, 4, 3, 4, 4])).toBe(false); // 3.8
    expect(earnsSpecial([4, 4, 4, 4, 3, 4, 4, 4, 4, 4])).toBe(false); // 3.9
    expect(earnsSpecial([5, 5])).toBe(false); // too few
    expect(earnsSpecial([])).toBe(false);
  });

  it("everyone above an employee has it already; an employee only when the server says so", () => {
    for (const role of ["lead", "pm", "monitor", "ceo", "admin"] as const) expect(isSpecial({ role })).toBe(true);
    expect(isSpecial({ role: "employee" })).toBe(false);
    expect(isSpecial({ role: "employee", special_member: true })).toBe(true);
    // The celebration is for the employees who earned it, not the managers.
    expect(earnedSpecial({ role: "employee", special_member: true })).toBe(true);
    expect(earnedSpecial({ role: "lead", special_member: true })).toBe(false);
  });

  it("two more looks, for members only; sixteen badges, the gem first, with six coloured scorpions", () => {
    expect(LOOKS.filter((l) => l.special).map((l) => l.key)).toEqual(["onyx", "aurora"]);
    // Five for everyone, black on white first, and two for members (26 December 2026).
    expect(LOOKS.filter((l) => !l.special).map((l) => l.key)).toEqual(["ink", "night", "navy", "wine", "forest"]);
    expect(isSpecialLook("wine")).toBe(false);
    expect(isSpecialLook("aurora")).toBe(true);
    // The start-up script and the list agree on which have a dark paper.
    expect(LOOKS.filter((l) => parseInt(l.paper.slice(1, 3), 16) < 128).map((l) => l.key)).toEqual(DARK_LOOKS);
    expect(SPECIAL_BADGES[0]).toBe("💎");
    // The membership box says "picked from sixteen" (ratings/components/membership-button.tsx): change it with the list.
    expect(SPECIAL_BADGES).toHaveLength(16);
    // Each coloured scorpion is a picture of its own, right after the emoji one (17 December 2026).
    const at = SPECIAL_BADGES.indexOf("🦂");
    expect(SPECIAL_BADGES.slice(at + 1, at + 7)).toEqual(Object.keys(SCORPIONS));
    for (const key of Object.keys(SCORPIONS)) {
      expect(isPictureBadge(key)).toBe(true);
      expect(existsSync(`public/badges/${key}.webp`)).toBe(true);
    }
    expect(isPictureBadge("🦂")).toBe(false);
  });
});

describe("the demo backend", () => {
  const person = (id: number) => getDb().users.find((u) => u.id === id)!;

  it("Sara (4, 5 and 5 stars) is one; Zainab and Ali (no ratings) are not; Mustafa (a lead) is", () => {
    expect(specialOf(person(5))).toBe(true);
    expect(specialOf(person(7))).toBe(false);
    expect(specialOf(person(6))).toBe(false);
    expect(specialOf(person(4))).toBe(true);
  });

  it("a private rating doesn't count (only the CEO and its writer see it)", () => {
    const db = getDb();
    for (const r of db.ratings) if (r.subject_type === "person" && r.subject_id === 5 && r.score === 5) r.private = true;
    expect(specialOf(person(5))).toBe(false);
  });

  it("every person is sent with `special_member`; the badge and banner only for a member", async () => {
    person(7).badge = "👑";
    person(5).badge = "🔥";
    expect(withSpecial(person(7))).toMatchObject({ special_member: false });
    expect(withSpecial(person(7)).badge).toBeUndefined();
    expect(withSpecial(person(5))).toMatchObject({ special_member: true, badge: "🔥" });
    store.set("p3.session", JSON.stringify({ token: "demo-5", user: person(5) }));
    const users = await authMock.users();
    expect(users.find((u) => u.id === 5)?.special_member).toBe(true);
    expect(users.find((u) => u.id === 6)?.special_member).toBe(false);
  });
});

describe("a member's badge and banner (PATCH /me/special, PUT and DELETE /me/banner)", () => {
  const signIn = (id: number) => store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user: getDb().users.find((u) => u.id === id) }));
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

  it("Sara picks a badge and a design; an unknown one is refused (422)", async () => {
    const { profileMock } = await import("@/features/profile/mock");
    signIn(5);
    const me = await profileMock.setMySpecial({ badge: "👑", banner: "ocean" });
    expect(me).toMatchObject({ special_member: true, badge: "👑", banner: "ocean" });
    await expect(profileMock.setMySpecial({ badge: "🍕" })).rejects.toMatchObject({ status: 422 });
    await expect(profileMock.setMySpecial({ banner: "https://example.com/x.png" })).rejects.toMatchObject({ status: 422 });
  });

  it("a picture of her own, then back to the first design", async () => {
    const { profileMock } = await import("@/features/profile/mock");
    signIn(5);
    const me = await profileMock.setMyBanner(new Blob([PNG], { type: "image/png" }));
    expect(me.banner).toMatch(/^data:image\/png;base64,/);
    expect((await profileMock.removeMyBanner()).banner).toBeUndefined();
    // Not a picture: refused.
    await expect(profileMock.setMyBanner(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }))).rejects.toMatchObject({ status: 422 });
  });

  it("Zainab is not a member: 403, whatever the page sends", async () => {
    const { profileMock } = await import("@/features/profile/mock");
    signIn(7);
    await expect(profileMock.setMySpecial({ badge: "👑" })).rejects.toMatchObject({ status: 403 });
    await expect(profileMock.setMyBanner(new Blob([PNG], { type: "image/png" }))).rejects.toMatchObject({ status: 403 });
    await expect(profileMock.removeMyBanner()).rejects.toMatchObject({ status: 403 });
  });

  it("the eight designs, the first by default", async () => {
    const { isBannerKey, SPECIAL_BANNERS } = await import("@/shared/lib/special");
    expect(SPECIAL_BANNERS).toHaveLength(8);
    expect(isBannerKey("royal")).toBe(true);
    expect(isBannerKey("data:image/png;base64,AAA")).toBe(false);
    expect(isBannerKey(undefined)).toBe(false);
  });
});
