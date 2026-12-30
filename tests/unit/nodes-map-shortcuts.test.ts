import { describe, expect, it } from "vitest";
import { AT_HOME, SHORTCUTS_HREF, shortcutNodes } from "@/features/nodes-map/my-shortcuts";
import { hereOf, sectionOf } from "@/features/nodes-map/place";
import type { Tile } from "@/features/shortcuts";
import { makeFmt } from "@/shared/lib/format";

const f = makeFmt("ar");
const tile = (href: string): Tile => ({ href, kind: "page", title: href });
const many = (n: number) => Array.from({ length: n }, (_, i) => tile(`/projects/${i}`));

describe("the person's own shortcuts on the map", () => {
  it("each opens its place, and the last circle changes them", () => {
    const nodes = shortcutNodes([tile("/chat/t-1"), tile("/overview")], f, AT_HOME);
    expect(nodes.map((n) => n.href)).toEqual(["/chat/t-1", "/overview", undefined]);
    expect(nodes[2]).toMatchObject({ key: "edit", look: "add" });
    expect(nodes[2].press).toBeTypeOf("function");
    // The map writes a circle's place with "/" between the keys.
    expect(nodes.some((n) => n.key.includes("/"))).toBe(false);
  });
  it("at home as many as there is room for, the others one press further", () => {
    expect(shortcutNodes(many(AT_HOME), f, AT_HOME).map((n) => n.key)).not.toContain("rest");
    const nodes = shortcutNodes(many(AT_HOME + 3), f, AT_HOME);
    expect(nodes).toHaveLength(AT_HOME + 1);
    expect(nodes[AT_HOME - 1]).toMatchObject({ key: "rest", face: "+4", href: SHORTCUTS_HREF });
    expect(shortcutNodes(many(20), f)).toHaveLength(21);
  });
  it("has a place of its own on the map", () => {
    expect(sectionOf(hereOf(SHORTCUTS_HREF))).toBe("shortcuts");
  });
});
