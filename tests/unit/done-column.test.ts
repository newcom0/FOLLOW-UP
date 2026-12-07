import { describe, expect, it } from "vitest";
import { DONE_SHOWN, latestFirst } from "@/features/tasks/rules";
import { seed } from "@/mock/seed";

describe("the done column on the board", () => {
  it("shows 5 at first", () => {
    expect(DONE_SHOWN).toBe(5);
  });

  it("puts the most recently finished first, without changing the list it was given", () => {
    const list = [
      { id: 1, updated_at: "2026-12-01T10:00:00Z" },
      { id: 2, updated_at: "2026-12-05T09:00:00Z" },
      { id: 3, updated_at: "2026-12-03T12:00:00Z" },
    ];
    expect(latestFirst(list).map((t) => t.id)).toEqual([2, 3, 1]);
    expect(list.map((t) => t.id)).toEqual([1, 2, 3]);
  });

  it("the demo project's finished tasks fit under the limit", () => {
    const db = seed(new Date(2026, 10, 16));
    const done = db.tasks.filter((t) => t.project_id === 1 && t.status === "completed");
    expect(done.map((t) => t.code).sort()).toEqual(["TSK-085", "TSK-088"]);
    expect(latestFirst(done).slice(0, DONE_SHOWN)).toHaveLength(2);
  });
});
