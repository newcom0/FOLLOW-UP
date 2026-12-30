import { afterEach, describe, expect, it, vi } from "vitest";
import { changeTiles, MOST, moved, readTiles, renamed, standsAt, tileName, tilesNow, withoutTile, withTile, type Tile } from "@/features/shortcuts/tiles";

const tile = (href: string, title = href): Tile => ({ href, kind: "page", title });
const three = [tile("/a"), tile("/b"), tile("/c")];
const order = (tiles: Tile[]) => tiles.map((t) => t.href).join("");

describe("a person's own shortcuts", () => {
  it("one of each, at the end, and not more than there is room for", () => {
    expect(order(withTile(three, tile("/d")))).toBe("/a/b/c/d");
    expect(withTile(three, tile("/b", "again"))).toBe(three);
    const full = Array.from({ length: MOST }, (_, i) => tile(`/${i}`));
    expect(withTile(full, tile("/x"))).toHaveLength(MOST);
    expect(order(withoutTile(three, "/b"))).toBe("/a/c");
  });
  it("one goes to another place, and the rest keep their order", () => {
    expect(order(moved(three, "/c", 0))).toBe("/c/a/b");
    expect(order(moved(three, "/a", 1))).toBe("/b/a/c");
    expect(order(moved(three, "/a", 9))).toBe("/b/c/a");
    expect(moved(three, "/x", 0)).toBe(three);
  });
  it("a name of one's own, and its first name back when it is left empty", () => {
    const team: Tile = { href: "/chat/t-1", kind: "chat", title: "فريق التطوير", title_en: "Development" };
    expect(tileName(team, "ar")).toBe("فريق التطوير");
    expect(tileName(team, "en")).toBe("Development");
    const [mine] = renamed([team], team.href, "  الشباب ");
    expect(tileName(mine, "en")).toBe("الشباب");
    expect(tileName(renamed([mine], team.href, " ")[0], "en")).toBe("Development");
  });
  it("knows whether the person is there: at the place itself, further inside it, or somewhere else", () => {
    const at = (t: Tile, address: string) => {
      const [path, query] = address.split("?");
      return standsAt(t, path, new URLSearchParams(query));
    };
    const overview = tile("/overview"), projects = tile("/"), track: Tile = { href: "/projects/3?track=5", kind: "project", title: "x" };
    expect(at(overview, "/overview")).toBe("at");
    expect(at(overview, "/overview?see=online")).toBe("at");
    expect(at(overview, "/chat")).toBeNull();
    // One project of the projects, another track of the same project.
    expect(at(projects, "/projects/3")).toBe("in");
    expect(at(track, "/projects/3?track=5&full=1")).toBe("at");
    expect(at(track, "/projects/3?track=6")).toBe("in");
    // The map's home and its parts have the projects' address too.
    expect(at(projects, "/")).toBe("at");
    expect(at(projects, "/?at=home")).toBeNull();
    expect(at(projects, "/?at=manage")).toBeNull();
    // A chat that is on the panel, and another one.
    expect(at({ ...tile("/chat/t-1"), kind: "chat" }, "/chat/t-2")).toBeNull();
    expect(at(tile("/chat"), "/chat/t-2")).toBe("in");
  });
  it("only addresses of this site are read back", () => {
    const kept = JSON.stringify([tile("/chat"), tile("https://elsewhere.test"), tile("//elsewhere.test"), tile("javascript:alert(1)"), { href: "/x" }, { ...tile("/y"), kind: "door" }, null]);
    expect(order(readTiles(kept))).toBe("/chat");
    expect(readTiles("{broken")).toEqual([]);
    expect(readTiles('{"a":1}')).toEqual([]);
  });
});

describe("what is on the panel at this moment", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("a chat that the server gives a moment later does not take away what was added meanwhile", async () => {
    const kept = new Map<string, string>();
    const localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage }));
    vi.stubGlobal("localStorage", localStorage);
    const chat = Promise.resolve("d-2").then((key) => changeTiles((now) => withTile(now, tile(`/chat/${key}`))));
    changeTiles((now) => withTile(now, tile("/announcements")));
    await chat;
    expect(order(tilesNow())).toBe("/announcements/chat/d-2");
    changeTiles(() => []);
    expect(kept.size).toBe(0);
  });
});
