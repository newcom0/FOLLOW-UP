// A job the server knows before the site does (21 December 2026: "viewer" reached the live site before PR #211) must
// not crash the people lists: its key is shown instead.
import { describe, expect, it } from "vitest";
import type { Role } from "@/shared/api/types";
import { roleName } from "@/shared/lib/site";

describe("the name of a job", () => {
  it("a known job: its words; an unknown one: its key", () => {
    expect(roleName({ id: 1, name: "أ", role: "pm" }, "ar", [])).toBe("مدير القسم");
    expect(roleName({ id: 2, name: "ب", role: "brand-new" as Role }, "ar", [])).toBe("brand-new");
  });
});
