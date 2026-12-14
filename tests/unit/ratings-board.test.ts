// The ratings page (14 December 2026): more factors, compliments, quick periods, the log and the leaderboard.
import { beforeEach, describe, expect, it } from "vitest";
import type { Rating, RatingInput } from "@/features/ratings";
import type { ApiError } from "@/shared/api/errors";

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

const { ratingsMock: api } = await import("@/features/ratings/mock");
const rules = await import("@/features/ratings/rules");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const r = (id: number, subject_id: number, score: number, days: number, praise?: Rating["praise"]): Rating => ({
  id, subject_type: "person", subject_id, rater_id: 3, score, reason_type: "quality", reason: "سبب", private: false, created_at: daysAgo(days), praise,
});

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the leaderboard", () => {
  const now = new Date();
  const list = [r(1, 5, 5, 2, ["great_work"]), r(2, 5, 4, 20), r(3, 6, 5, 3, ["fast", "great_work"]), r(4, 7, 2, 100), r(5, 6, 5, 200)];

  it("ranks by average, then by how many ratings", () => {
    expect(rules.leaderboard(list, "person", "week", now).map((x) => x.subject_id)).toEqual([6, 5]);
    const month = rules.leaderboard(list, "person", "month", now);
    expect(month.map((x) => x.subject_id)).toEqual([6, 5]);
    expect(month[1]).toMatchObject({ average: 4.5, count: 2 });
    expect(rules.leaderboard(list, "person", "half", now).map((x) => x.subject_id)).toEqual([6, 5, 7]);
    expect(rules.leaderboard(list, "person", "all", now)[0]).toMatchObject({ subject_id: 6, count: 2 });
    expect(rules.leaderboard(list, "team", "all", now)).toEqual([]);
  });

  it("counts compliments, the most given first", () => {
    const all = rules.leaderboard([...list, r(6, 6, 5, 1, ["fast"])], "person", "all", now);
    expect(all[0].praise).toEqual([{ key: "fast", count: 2 }, { key: "great_work", count: 1 }]);
  });

  it("quick periods end today", () => {
    const p = rules.periodFor("week", new Date(2026, 11, 14));
    expect(p).toEqual({ from: "2026-12-07", to: "2026-12-14" });
    expect(rules.periodFor("half", new Date(2026, 11, 14)).from).toBe("2026-06-14");
  });
});

describe("compliments and new factors", () => {
  it("are saved with the rating", async () => {
    as(3);
    const saved = await api.rate({ type: "person", id: 6 }, {
      score: 0, reason_type: "initiative", reason: "اقترح طريقة أسرع للنشر.",
      factors: [{ type: "initiative", score: 5 }, { type: "creativity", score: 4 }],
      praise: ["creative", "beyond"], period: rules.periodFor("month", new Date()),
    });
    expect(saved).toMatchObject({ score: 5, praise: ["creative", "beyond"] });
  });

  it("at most three, each once, from the list", async () => {
    as(3);
    const base: RatingInput = { score: 4, reason_type: "other", reason: "سبب" };
    expect((await fails(api.rate({ type: "person", id: 6 }, { ...base, praise: ["fast", "fast"] })))?.status).toBe(422);
    expect((await fails(api.rate({ type: "person", id: 6 }, { ...base, praise: ["fast", "precise", "mentor", "beyond"] })))?.status).toBe(422);
    expect((await fails(api.rate({ type: "person", id: 6 }, { ...base, praise: ["nice" as never] })))?.status).toBe(422);
  });
});

describe("the ratings log", () => {
  it("the CEO and the monitor read it; private ones only for the CEO and the one who wrote them", async () => {
    as(1);
    const ceo = await api.log();
    expect(ceo.length).toBe(getDb().ratings.length);
    as(3);
    expect((await api.log()).some((x) => x.private)).toBe(true); // Huda wrote the private one
    as(2);
    expect((await fails(api.log()))?.status).toBe(403);
    as(5);
    expect((await fails(api.log()))?.status).toBe(403);
  });
});
