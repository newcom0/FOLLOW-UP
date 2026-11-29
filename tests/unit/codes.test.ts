import { describe, expect, it } from "vitest";
import { splitCodes } from "@/shared/lib/codes";
import { canSeeTeam } from "@/shared/lib/access";

describe("codes in a message", () => {
  it("finds task, bug and project codes, in any case", () => {
    expect(splitCodes("راجع TSK-104 و bug-3 في PRJ-1.")).toEqual([
      "راجع ",
      { code: "TSK-104", kind: "task" },
      " و ",
      { code: "BUG-3", kind: "bug" },
      " في ",
      { code: "PRJ-1", kind: "project" },
      ".",
    ]);
  });

  it("only whole codes: not inside a word, a longer code or a link", () => {
    expect(splitCodes("XTSK-1 TSK-12a TSK- TSK-1-2")).toEqual(["XTSK-1 TSK-12a TSK- TSK-1-2"]);
    expect(splitCodes("بلا رموز")).toEqual(["بلا رموز"]);
  });

  it("next to Arabic punctuation", () => {
    expect(splitCodes("(TSK-9)،")).toEqual(["(", { code: "TSK-9", kind: "task" }, ")،"]);
  });
});

describe("who may open a team (also used by quick search)", () => {
  it("management, monitoring, managers and the admin: every team; others: their own", () => {
    expect(canSeeTeam({ id: 1, role: "ceo" }, { id: 1 })).toBe(true);
    expect(canSeeTeam({ id: 2, role: "pm" }, { id: 7 })).toBe(true);
    expect(canSeeTeam({ id: 5, role: "employee", team_id: 1 }, { id: 1 })).toBe(true);
    expect(canSeeTeam({ id: 5, role: "employee", team_id: 1 }, { id: 2 })).toBe(false);
    expect(canSeeTeam({ id: 6, role: "employee" }, { id: 1 })).toBe(false);
  });
});
