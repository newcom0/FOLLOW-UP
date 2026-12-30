import { describe, expect, it } from "vitest";
import { canBeUsed, clash, comboOf, COMMANDS, commandsFor, keysOf } from "@/shared/keys";
import { back, give, read, takenBy } from "@/shared/keys/store";
import { NAV, navFor } from "@/shared/lib/access";

const press = (code: string, key: string, more: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>> = {}) => comboOf({ code, key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });

describe("a press as words", () => {
  it("goes by the key's place, so an Arabic keyboard has the same shortcuts", () => {
    expect(press("KeyK", "k", { ctrlKey: true })).toBe("Ctrl+K");
    expect(press("KeyK", "ن", { ctrlKey: true })).toBe("Ctrl+K");
    expect(press("KeyC", "ؤ", { ctrlKey: true })).toBe("Ctrl+C");
    expect(press("KeyK", "k", { metaKey: true })).toBe("Ctrl+K");
    expect(press("KeyJ", "ت")).toBe("J");
  });
  it("knows ? and / wherever they are, and leaves the other keys alone", () => {
    expect(press("Slash", "?", { shiftKey: true })).toBe("?");
    expect(press("Slash", "؟", { shiftKey: true })).toBe("?");
    expect(press("Slash", "ظ")).toBe("/");
    expect(press("Digit7", "/", { shiftKey: true })).toBe("/");
    expect(press("Enter", "Enter")).toBeNull();
    expect(press("ControlLeft", "Control", { ctrlKey: true })).toBeNull();
  });
});

describe("the keys there are from the start", () => {
  it("no two commands have the same keys, or the beginning of the other's, and the browser gives them all", () => {
    const all = COMMANDS.flatMap((c) => c.keys.map((k) => ({ c: c.key, k })));
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect([a, b, clash(a.k, b.k)]).toEqual([a, b, false]);
    expect(all.filter((x) => !canBeUsed(x.k))).toEqual([]);
  });
  it("every page of the menu has one, except the ones inside the projects; a person sees only their own", () => {
    expect(NAV.filter((n) => !n.insideProjects && !COMMANDS.some((c) => c.key === `page-${n.key}`))).toEqual([]);
    const sara = commandsFor(navFor("employee")).map((c) => c.key);
    expect(sara).toContain("page-my-tasks");
    expect(sara).toContain("page-notifications");
    expect(sara).not.toContain("page-advanced");
  });
});

describe("keys a person chose", () => {
  it("a command gets new keys; the one that had them is left without", () => {
    const chosen = give({}, "page-chat", "J");
    expect(keysOf(chosen)).toMatchObject({ "page-chat": ["J"], letters: [] });
    expect(takenBy({}, "page-chat", "J").map((c) => c.key)).toEqual(["letters"]);
    // "G" alone would hide everything that begins with it.
    expect(takenBy({}, "search", "G").length).toBeGreaterThan(5);
  });
  it("its first keys come back, from whoever has them", () => {
    const chosen = give({}, "page-chat", "J");
    expect(keysOf(back(chosen, "letters"))).toMatchObject({ letters: ["J"], "page-chat": [] });
    expect(keysOf(back(chosen, "page-chat"))["page-chat"]).toEqual(["G C"]);
  });
  it("something else in the saved place is not believed", () => {
    expect(read("{nonsense")).toEqual({});
    expect(read('{"search":["Ctrl+P"],"gone":["X"],"letters":5}')).toEqual({ search: ["Ctrl+P"] });
  });
});
