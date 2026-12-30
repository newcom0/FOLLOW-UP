import { describe, expect, it } from "vitest";
import { chatMembers } from "@/mock/chat";
import { getDb } from "@/mock/db";
import { inTeamChat } from "@/shared/lib/access";

// A button to a chat that then says "not found" is worse than no button: the rule and the chat must agree.
describe("who gets a way into a team's chat", () => {
  it("says the same as the chat itself, for everyone and every team", () => {
    const { users, teams } = getDb();
    for (const team of teams)
      for (const u of users.filter((x) => x.active)) expect([u.name, team.name, inTeamChat(u, team)]).toEqual([u.name, team.name, chatMembers(`t-${team.id}`)!.includes(u.id)]);
  });

  it("a person of no team is in none, and the admin and a project manager are not in it by their job", () => {
    expect(inTeamChat({ role: "employee" }, { id: 1 })).toBe(false);
    expect(inTeamChat({ role: "pm" }, { id: 1 })).toBe(false);
    expect(inTeamChat({ role: "admin" }, { id: 1 })).toBe(false);
    expect(inTeamChat({ role: "lead", team_id: 1 }, { id: 1 })).toBe(true);
  });
});
