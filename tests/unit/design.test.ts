import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOOT_SCRIPT } from "@/shared/lib/boot";
import { chosenDesign, setDesign } from "@/shared/lib/design";

/** The browser's storage and <html>, as small as these tests need (they run without a browser). */
function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
let attrs: Record<string, string>;
let classes: Set<string>;

describe("the design each person chose", () => {
  beforeEach(() => {
    attrs = {};
    classes = new Set();
    vi.stubGlobal("localStorage", store());
    vi.stubGlobal("sessionStorage", store());
    vi.stubGlobal("location", { pathname: "/teams", replace: () => {} });
    vi.stubGlobal("document", { documentElement: { classList: { add: (c: string) => void classes.add(c), remove: (c: string) => void classes.delete(c) }, setAttribute: (k: string, v: string) => void (attrs[k] = v), removeAttribute: (k: string) => void delete attrs[k] } });
  });

  it("is null until they choose, and is kept for that person only", () => {
    expect(chosenDesign(71)).toBeNull();
    setDesign(71, "nodes");
    expect(chosenDesign(71)).toBe("nodes");
    expect(chosenDesign(72)).toBeNull();
    setDesign(71, "dashboard");
    expect(chosenDesign(71)).toBe("dashboard");
  });

  it("is asked for again when it was one of the two that were deleted", () => {
    localStorage.setItem("p3.design.76", "planets");
    expect(chosenDesign(76)).toBeNull();
  });

  it("is on the page before the first paint, for the signed-in person's own choice", () => {
    const start = (id: number) => {
      localStorage.setItem("p3.session", JSON.stringify({ token: "t", user: { id } }));
      new Function(BOOT_SCRIPT)();
    };
    setDesign(73, "dashboard");
    start(74);
    // Not chosen yet: the map, the one we suggest, which the page's HTML already says.
    expect(attrs["data-design"]).toBeUndefined();
    start(73);
    expect(attrs["data-design"]).toBe("dashboard");
    expect(classes.has("dark")).toBe(false);
  });

  it("is never the map in a theme that is only a dashboard, and is the map again after it", () => {
    localStorage.setItem("p3.session", JSON.stringify({ token: "t", user: { id: 77 } }));
    setDesign(77, "nodes");
    localStorage.setItem("p3.look", "glow");
    new Function(BOOT_SCRIPT)();
    expect(attrs["data-design"]).toBe("dashboard");
    expect(attrs["data-look"]).toBe("glow");
    expect(classes.has("dark")).toBe(true);
    // What the person chose is kept as it was.
    expect(chosenDesign(77)).toBe("nodes");
    delete attrs["data-design"];
    localStorage.setItem("p3.look", "babylon");
    new Function(BOOT_SCRIPT)();
    expect(attrs["data-design"]).toBeUndefined();
  });

  it("wears the look they chose from the first paint, dark only when its paper is", () => {
    localStorage.setItem("p3.session", JSON.stringify({ token: "t", user: { id: 75 } }));
    for (const [look, dark] of [["wine", false], ["night", true], ["aurora", true], ["babylon", false], ["cyberpunk", true], ["noir", true], ["galaxy", true]] as const) {
      localStorage.setItem("p3.look", look);
      new Function(BOOT_SCRIPT)();
      expect(attrs["data-look"]).toBe(look);
      expect(classes.has("dark")).toBe(dark);
      // A world is marked too: it has a scene and windows of its own.
      expect("data-world" in attrs).toBe(["babylon", "cyberpunk", "noir", "galaxy"].includes(look));
      // The next page load starts from the HTML as it was sent.
      classes.clear();
      delete attrs["data-look"];
      delete attrs["data-world"];
    }
    // One from before: black on white.
    localStorage.setItem("p3.look", "metro");
    new Function(BOOT_SCRIPT)();
    expect(attrs["data-look"]).toBeUndefined();
    expect(classes.has("dark")).toBe(false);
  });
});
