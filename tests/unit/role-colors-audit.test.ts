// The colour wheel's maths, a role's free colour, and the audit log's filters (14 December 2026).
import { describe, expect, it } from "vitest";
import { auditKind, auditTone, filterAudit, isRoleColor, memberColor, roleColor, ROLE_COLORS } from "@/features/chat/rules";
import type { ServerAuditAction } from "@/features/chat/types";
import { hexToHsv, hsvToHex } from "@/shared/ui/color-picker";

describe("the colour wheel", () => {
  it("turns hue, strength and brightness into #rrggbb and back", () => {
    expect(hsvToHex(0, 1, 1)).toBe("#ff0000");
    expect(hsvToHex(120, 1, 1)).toBe("#00ff00");
    expect(hsvToHex(240, 1, 0.5)).toBe("#000080");
    expect(hsvToHex(0, 0, 1)).toBe("#ffffff");
    const { h, s, v } = hexToHsv("#3b82f6");
    expect(hsvToHex(h, s, v)).toBe("#3b82f6");
  });
});

describe("a role's colour", () => {
  it("is a named colour or any #rrggbb", () => {
    expect(isRoleColor("teal")).toBe(true);
    expect(isRoleColor("#A1B2C3")).toBe(true);
    expect(isRoleColor("#abc")).toBe(false);
    expect(isRoleColor("purple")).toBe(false);
    expect(roleColor("teal")).toBe(ROLE_COLORS.teal);
    expect(roleColor("#A1B2C3")).toBe("#a1b2c3");
    expect(roleColor("nope")).toBe(ROLE_COLORS.gray);
    expect(memberColor([{ id: 1, color: "#123456" }], [1])).toBe("#123456");
  });
});

describe("the audit log's filters", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  const line = (id: number, action: ServerAuditAction, actor_id: number, hoursAgo: number, user_id?: number) => ({ id, action, actor_id, user_id, at: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString() });
  const log = [line(1, "channel_created", 2, 1), line(2, "member_banned", 2, 30, 7), line(3, "role_updated", 4, 2), line(4, "member_joined", 7, 200, 7), line(5, "member_roles_changed", 4, 3, 5)];
  const read = (e: { action: string }) => e.action.replace("_", " ");

  it("puts each action in its kind, and gives it a tone", () => {
    expect(log.map((e) => auditKind(e.action))).toEqual(["channels", "moderation", "roles", "members", "roles"]);
    expect(auditKind("roles_reordered")).toBe("roles");
    expect([auditTone("channel_deleted"), auditTone("member_added"), auditTone("role_updated")]).toEqual(["danger", "success", "neutral"]);
  });
  it("filters by kind, who did it, who it was done to, how far back and words", () => {
    const ids = (f: Parameters<typeof filterAudit>[1]) => filterAudit(log, f, read, now).map((e) => e.id);
    expect(ids({})).toEqual([1, 2, 3, 4, 5]);
    expect(ids({ kind: "roles" })).toEqual([3, 5]);
    expect(ids({ actor: 2 })).toEqual([1, 2]);
    expect(ids({ about: 7 })).toEqual([2, 4]);
    expect(ids({ days: 1 })).toEqual([1, 3, 5]);
    expect(ids({ days: 7 })).toEqual([1, 2, 3, 5]);
    expect(ids({ q: "  BANNED " })).toEqual([2]);
    expect(ids({ kind: "roles", actor: 4, days: 1, q: "roles" })).toEqual([5]);
  });
});
