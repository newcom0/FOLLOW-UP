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
    setDesign(71, "planets");
    expect(chosenDesign(71)).toBe("planets");
    expect(chosenDesign(72)).toBeNull();
    setDesign(71, "dashboard");
    expect(chosenDesign(71)).toBe("dashboard");
  });

  it("is on the page before the first paint, for the signed-in person's own choice", () => {
    const start = (id: number) => {
      localStorage.setItem("p3.session", JSON.stringify({ token: "t", user: { id } }));
      new Function(BOOT_SCRIPT)();
    };
    setDesign(73, "planets");
    start(74);
    expect(attrs["data-design"]).toBeUndefined();
    start(73);
    expect(attrs["data-design"]).toBe("planets");
    expect(classes.has("dark")).toBe(true);
  });

  it("Nodes is light from the start, whatever theme they had, and the theme is kept for the others", () => {
    setDesign(75, "nodes");
    expect(chosenDesign(75)).toBe("nodes");
    localStorage.setItem("p3.session", JSON.stringify({ token: "t", user: { id: 75 } }));
    localStorage.setItem("p3.palette", "neon");
    new Function(BOOT_SCRIPT)();
    expect(attrs["data-design"]).toBe("nodes");
    expect(attrs["data-theme"]).toBeUndefined();
    expect(classes.has("dark")).toBe(false);
    setDesign(75, "planets");
    new Function(BOOT_SCRIPT)();
    expect(attrs["data-theme"]).toBe("neon");
    expect(classes.has("dark")).toBe(true);
  });
});
