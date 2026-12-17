import { describe, expect, it } from "vitest";
import { matchesSearch } from "@/features/tasks/board-filter";

const task = { title: "إعداد بيئة الاختبار", code: "TSK-115" };

describe("matchesSearch", () => {
  it("keeps every task for an empty search", () => {
    expect(matchesSearch(task, "")).toBe(true);
    expect(matchesSearch(task, "   ")).toBe(true);
  });
  it("finds a task by its code, in any case", () => {
    expect(matchesSearch(task, "tsk-115")).toBe(true);
    expect(matchesSearch(task, "TSK-116")).toBe(false);
  });
  it("finds a task by words of its title, in any order", () => {
    expect(matchesSearch(task, "الاختبار بيئة")).toBe(true);
    expect(matchesSearch(task, "بيئة التصميم")).toBe(false);
  });
  it("treats the Arabic letters people type either way as the same", () => {
    expect(matchesSearch(task, "اعداد")).toBe(true);
    expect(matchesSearch({ title: "صفحة الشركة", code: "X" }, "صفحه")).toBe(true);
  });
});
