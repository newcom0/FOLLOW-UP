import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOOT_SCRIPT } from "@/shared/lib/boot";
import { chosenDesign, setDesign } from "@/shared/lib/design";

/** The browser's storage and <html>, as small as these tests need (they run without a browser). */
function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
let attrs: Record<string, string>;

describe("the design each person chose", () => {
  beforeEach(() => {
    attrs = {};
    vi.stubGlobal("localStorage", store());
    vi.stubGlobal("sessionStorage", store());
    vi.stubGlobal("location", { pathname: "/teams", replace: () => {} });
    vi.stubGlobal("document", { documentElement: { classList: { add: () => {} }, setAttribute: (k: string, v: string) => void (attrs[k] = v) } });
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
  });
});
