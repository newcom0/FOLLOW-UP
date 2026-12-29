// The order of the tasks on the project's orbit (features/tasks/rules.ts urgentFirst): late first, then priority,
// then the nearest due day, then code.
import { describe, expect, it } from "vitest";
import { urgentFirst } from "@/features/tasks/rules";

type T = { code: string; priority: "high" | "medium" | "low"; due?: string };
const t = (code: string, priority: T["priority"], due?: string): T => ({ code, priority, due });

describe("urgentFirst", () => {
  it("puts the late tasks first, the longest late at the top", () => {
    const list = [t("TSK-1", "high", "2026-12-30"), t("TSK-2", "low", "2026-12-10"), t("TSK-3", "low", "2026-12-01")];
    expect(urgentFirst(list, "2026-12-19").map((x) => x.code)).toEqual(["TSK-3", "TSK-2", "TSK-1"]);
  });

  it("then high priority first, then the nearest due day, tasks with no day last", () => {
    const list = [t("TSK-1", "low", "2026-12-20"), t("TSK-2", "high"), t("TSK-3", "high", "2026-12-25"), t("TSK-4", "medium", "2026-12-21")];
    expect(urgentFirst(list, "2026-12-19").map((x) => x.code)).toEqual(["TSK-3", "TSK-2", "TSK-4", "TSK-1"]);
  });

  it("puts finished work last, and a finished task is never late", () => {
    const list = [t("TSK-1", "high", "2026-12-01"), t("TSK-2", "low", "2026-12-30")];
    const done = (x: T) => x.code === "TSK-1";
    expect(urgentFirst(list, "2026-12-19", done).map((x) => x.code)).toEqual(["TSK-2", "TSK-1"]);
  });

  it("keeps equal tasks in code order, numbers counted as numbers, and leaves the list as it was", () => {
    const list = [t("TSK-10", "low"), t("TSK-9", "low")];
    expect(urgentFirst(list, "2026-12-19").map((x) => x.code)).toEqual(["TSK-9", "TSK-10"]);
    expect(list[0].code).toBe("TSK-10");
  });
});
