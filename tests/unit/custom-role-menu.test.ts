// BUG-2 (Ali, 20 December 2026): "when I change someone's permissions, the menus and buttons of that permission don't
// show, like «System administration» for Miss Asawer", who keeps the monitor's job with a custom role on top.
import { describe, expect, it } from "vitest";
import { canAdminister } from "@/features/admin/rules";
import { navFor } from "@/shared/lib/access";
import { ALL_FEATURES_ON, hiddenNavKeys, type CustomRole } from "@/shared/lib/site";

const her = { id: 3, role: "monitor" as const, custom_role: "monitor-admin" };
const role = (pages: string[]): CustomRole => ({ key: "monitor-admin", name: "متابعة وإدارة", name_en: "Monitor admin", color: "todo", base: "monitor", actions: [], pages });
const menu = (roles: CustomRole[]) => {
  const hidden = hiddenNavKeys({ features: ALL_FEATURES_ON, roles }, her);
  return navFor("monitor").map((n) => n.key).filter((k) => !hidden.includes(k));
};

describe("the menu follows the pages of a custom role", () => {
  it("a page switched on in her role shows in her menu, and she may use it", () => {
    expect(menu([role(["projects", "monitoring"])])).not.toContain("admin");
    expect(menu([role(["projects", "monitoring", "admin", "audit"])])).toEqual(expect.arrayContaining(["projects", "monitoring", "admin", "audit"]));
    expect(canAdminister(her)).toBe(true);
  });

  it("a role key the site has no record of hides nothing: she sees her whole job's menu", () => {
    expect(menu([])).toEqual(navFor("monitor").map((n) => n.key));
    expect(menu([])).toContain("admin");
  });
});
