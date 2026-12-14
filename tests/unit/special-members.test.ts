// Special membership (shared/lib/special.ts, docs/backend.md section 21).
import { beforeEach, describe, expect, it } from "vitest";
import { earnedSpecial, earnsSpecial, isSpecial, SPECIAL_BADGES } from "@/shared/lib/special";
import { isSpecialPalette, PALETTES } from "@/shared/lib/theme";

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
  it("an employee earns it with an average of 4.6 stars or more, from 3 ratings at least", () => {
    expect(earnsSpecial([5, 5, 4])).toBe(true); // 4.7
    expect(earnsSpecial([5, 4, 5, 4, 5])).toBe(true); // 4.6
    expect(earnsSpecial([5, 4, 4, 5, 4])).toBe(false); // 4.4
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

  it("two more themes, for members only; eight badges, the gem first", () => {
    expect(PALETTES.filter((p) => p.special).map((p) => p.key)).toEqual(["amethyst", "aurora"]);
    expect(PALETTES).toHaveLength(6);
    expect(isSpecialPalette("olive")).toBe(false);
    expect(isSpecialPalette("aurora")).toBe(true);
    expect(SPECIAL_BADGES[0]).toBe("💎");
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
