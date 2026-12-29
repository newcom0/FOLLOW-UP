// The sentence a circle's details say when it has no facts of its own.
import { describe, expect, it } from "vitest";
import { withAbout } from "@/features/nodes-map/about";
import type { MapLevel, MapNode } from "@/shared/ui";

const node = (key: string, more: Partial<MapNode> = {}) => ({ key, label: key, ...more }) as MapNode;
const level = (n: MapNode, nodes: MapNode[]) => ({ node: n, nodes }) as unknown as MapLevel;
const en = { tr: (_: string, text: string) => text }, ar = { tr: (text: string) => text };

describe("what is said about a circle", () => {
  it("at home, by its section, in both languages", () => {
    const home = [level(node("me"), [node("projects"), node("chat")])];
    expect(withAbout(home, en)[0].nodes.map((n) => n.about)).toEqual(["The projects. Each one holds its tracks, and each track its tasks.", expect.stringContaining("Your chats")]);
    expect(withAbout(home, ar)[0].nodes[0].about).toMatch(/المشاريع/);
  });

  it("the same key says something else in another section", () => {
    const inside = (section: string) => withAbout([level(node("me"), []), level(node(section), [node("teams")])], en)[1].nodes[0].about;
    expect(inside("performance")).toBe("How each team did, in place of each person.");
    expect(inside("ratings")).toBe("Choose a team to rate.");
  });

  it("deep in a project a tool is known by its own name, and data stays without a sentence", () => {
    const deep = withAbout([level(node("me"), []), level(node("projects"), []), level(node("p1"), [node("new-task"), node("k7")])], en)[2].nodes;
    expect(deep[0].about).toMatch(/^Add a task/);
    expect(deep[1].about).toBeUndefined();
  });

  it("never in place of what the circle says itself", () => {
    expect(withAbout([level(node("me"), [node("chat", { about: "Mine" })])], en)[0].nodes[0].about).toBe("Mine");
  });
});
