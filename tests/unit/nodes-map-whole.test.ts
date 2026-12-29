// The site's pages in the wide window of the Nodes map (features/nodes-map/whole.tsx).
import { describe, expect, it } from "vitest";
import { hereOf } from "@/features/nodes-map/place";
import { wholeOf, withWhole, withWholes } from "@/features/nodes-map/whole";
import type { Role, User } from "@/shared/api/types";
import { navFor } from "@/shared/lib/access";
import { makeFmt } from "@/shared/lib/format";
import type { MapLevel } from "@/shared/ui";

const f = makeFmt("ar");
const person = (role: Role) => ({ id: 3, role, name: "أحمد" }) as User;
const keysOf = (role: Role) => navFor(role).map((n) => n.key);
const find = (href: string, role: Role = "pm") => wholeOf(hereOf(href), person(role), keysOf(role));
const level = (href: string, nodes: MapLevel["nodes"] = [], state: MapLevel["state"] = "ready"): MapLevel => ({ node: { key: href, label: href, href }, nodes, state });
const root = level("/?at=home");
const on = (href: string, role: Role = "pm", nodes: MapLevel["nodes"] = [], state: MapLevel["state"] = "ready") => withWholes([root, level(href, nodes, state)], null, person(role), keysOf(role), f)[1].nodes;

describe("a page in the wide window", () => {
  it("opens only when the address asks for it, over the part of the map it belongs to", () => {
    expect(find("/dashboard")).toBeNull();
    expect(find("/dashboard?full=1")).toMatchObject({ whole: { key: "today" }, here: "/dashboard" });
    // What the page keeps in the address (its tab, its search) does not move the map behind it.
    expect(find("/projects/3?full=1&view=all&track=2")).toMatchObject({ whole: { key: "board" }, here: "/projects/3?open=about" });
    expect(find("/?full=1")).toMatchObject({ whole: { key: "projects" }, here: "/?open=tools" });
    expect(find("/chat/p-3?full=1")).toMatchObject({ whole: { key: "chat-window" }, here: "/chat" });
    expect(find("/admin?full=1", "admin")).toMatchObject({ whole: { key: "overview" }, here: "/?at=manage" });
  });

  it("is only for whoever has it", () => {
    expect(find("/dashboard?full=1", "employee")).toBeNull();
    expect(find("/admin?full=1", "employee")).toBeNull();
    expect(find("/ratings?full=1", "pm")).toBeNull();
    expect(find("/performance?full=1", "pm")).toMatchObject({ whole: { key: "people" } });
    // An employee sees their own numbers there, never the table of everyone.
    expect(find("/performance?full=1", "employee")).toMatchObject({ whole: { key: "my-charts" } });
  });

  it("is a circle of its part, before the ones that make something new", () => {
    const nodes = on("/teams", "pm", [{ key: "t1", label: "فريق" }, { key: "new-team", label: "+", look: "add", keep: true }]);
    expect(nodes.map((n) => n.key)).toEqual(["t1", "whole-teams", "new-team"]);
    expect(nodes[1]).toMatchObject({ href: "/teams?full=1", keep: true });
    // The projects and the project themselves hold only their own things: their pages are among their tools, the board first.
    const track = [{ key: "t1", label: "محور" }];
    expect(on("/projects/3", "pm", track)).toEqual(track);
    expect(on("/", "pm", track)).toEqual(track);
    expect(on("/projects/3?track=2&open=tools", "pm", track)).toEqual(track);
    expect(on("/projects/3?open=about", "pm", [{ key: "files", label: "الملفات" }]).map((n) => [n.key, n.href])).toEqual([["whole-board", "/projects/3?view=all&full=1"], ["files", undefined]]);
    expect(on("/?open=tools").map((n) => n.href)).toEqual(["/?full=1"]);
    expect(on("/?at=manage", "admin").map((n) => n.href)).toEqual(["/admin?full=1"]);
    // The people for a chosen period: the page has a period of its own.
    expect(on("/performance?period=d30").map((n) => n.href)).toEqual(["/performance?full=1"]);
  });

  it("waits for the project: one that this person can't open has no board", () => {
    expect(on("/projects/3?open=about", "pm", [], "loading")).toEqual([]);
    expect(on("/teams/3")).toEqual([]);
    // A calm day still has its numbers.
    expect(on("/dashboard").map((n) => n.key)).toEqual(["whole-today"]);
  });

  it("is the last step of the path while it is open, also before its part has loaded", () => {
    const { whole } = find("/projects/3?full=1")!;
    const levels = withWholes([root, level("/"), level("/projects/3"), level("/projects/3?open=about", [], "loading")], whole, person("pm"), keysOf("pm"), f);
    expect(levels).toHaveLength(5);
    expect(levels[4].node.key).toBe("whole-board");
    expect(levels[3].nodes.map((n) => n.key)).toEqual(["whole-board"]);
  });

  it("stands once on the path, on the first node of its address", () => {
    const levels = withWholes([root, level("/teams"), level("/teams?show=waiting")], null, person("ceo"), keysOf("ceo"), f);
    expect(levels[1].nodes.map((n) => n.key)).toEqual(["whole-teams"]);
    expect(levels[2].nodes).toEqual([]);
  });

  it("keeps what an address already asks for", () => {
    expect(withWhole("/chat/c-1")).toBe("/chat/c-1?full=1");
    expect(withWhole("/projects/3?view=all")).toBe("/projects/3?view=all&full=1");
  });
});
