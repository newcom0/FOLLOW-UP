// The colour of the glowing dashboard: a place on the wheel → the theme's three numbers, and what is made from them.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { BOOT_SCRIPT, GLOW_KEY } from "@/shared/lib/boot";
import { GREEN, hexOf, shadesOf, toLch, wheelColour } from "@/shared/lib/glow-colour";
import { placeAt, spotOf } from "@/shared/shell/glow-wheel";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as readonly [number, number, number];
/** How far apart two hues are, the short way round. */
const far = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("the wheel", () => {
  it("has every colour round it and white in its middle", () => {
    expect([0, 60, 120, 180, 240, 300].map((hue) => hexOf(wheelColour({ hue, strength: 1 })))).toEqual(["#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff"]);
    expect(hexOf(wheelColour({ hue: 200, strength: 0 }))).toBe("#ffffff");
  });
  it("a press is where its point then stands; past the edge is the edge", () => {
    for (const [x, y] of [[0, -1], [0.5, 0], [-0.3, 0.4], [0.2, 0.7]]) {
      const spot = spotOf(placeAt(x, y));
      expect([spot.x / 50 - 1, spot.y / 50 - 1].map((v) => +v.toFixed(6))).toEqual([x, y]);
    }
    expect(placeAt(3, 0)).toEqual({ hue: 90, strength: 1 });
  });
});

describe("the theme in a colour", () => {
  it("has the hue that was chosen, and is never lost on the night behind it", () => {
    for (let hue = 0; hue < 360; hue += 5)
      for (const strength of [0.3, 0.6, 1]) {
        const s = shadesOf({ hue, strength }), wanted = toLch(wheelColour({ hue, strength: 1 }))[2];
        expect(far(s.h, wanted)).toBeLessThanOrEqual(1);
        expect(0.758 * s.k).toBeGreaterThan(0.55);
        expect(0.758 * s.k).toBeLessThan(0.85);
      }
  });
  it("stands beside the green it came in when green is chosen, and is grey in the middle", () => {
    const s = shadesOf(GREEN);
    expect(far(s.h, 146)).toBeLessThan(5);
    expect(s.c).toBeGreaterThan(0.85);
    expect(shadesOf({ hue: 200, strength: 0 }).c).toBe(0);
  });
});

describe("what is kept", () => {
  // As much of a browser as this needs: what it keeps, and what is written on <html> itself.
  const kept = new Map<string, string>(), html = new Map<string, string>();
  beforeEach(() => {
    vi.resetModules();
    kept.clear();
    html.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("sessionStorage", { getItem: () => null });
    vi.stubGlobal("location", { pathname: "/login" });
    vi.stubGlobal("document", { documentElement: { dataset: {}, classList: { add() {}, toggle() {} }, setAttribute() {}, style: { setProperty: (k: string, v: string) => void html.set(k, v), removeProperty: (k: string) => void html.delete(k) } } });
  });
  afterEach(() => void vi.unstubAllGlobals());
  const three = () => ["--gh", "--gc", "--gk"].map((name) => html.get(name));

  it("is on the page at once, and before the first drawing the next time", async () => {
    const { setGlowColour } = await import("@/shared/lib/glow-colour");
    setGlowColour({ hue: 0, strength: 0.9 });
    const chosen = three();
    expect(far(Number(chosen[0]), 29)).toBeLessThan(2);
    html.clear();
    new Function(BOOT_SCRIPT)();
    expect(three()).toEqual(chosen);
    setGlowColour(null);
    expect([kept.size, html.size]).toEqual([0, 0]);
  });
  it("is left alone when somebody wrote nonsense there", async () => {
    kept.set(GLOW_KEY, "1;}body{display:none,2,3,4,5");
    new Function(BOOT_SCRIPT)();
    const { glowColour, wearGlowColour } = await import("@/shared/lib/glow-colour");
    wearGlowColour();
    expect([glowColour(), html.size]).toEqual([null, 0]);
  });
  it("a press near the middle is white: grey glass, no pale brown", async () => {
    const { glowColour, setGlowColour, tinted } = await import("@/shared/lib/glow-colour");
    setGlowColour({ hue: 0, strength: 0.05 });
    expect(glowColour()).toEqual({ hue: 0, strength: 0 });
    expect(toLch(tinted(rgb("#5ecb68")))[1]).toBeLessThan(0.002);
  });
  it("turns every green of the theme, and only those", async () => {
    const { setGlowColour, tinted } = await import("@/shared/lib/glow-colour");
    expect(hexOf(tinted(rgb("#5ecb68")))).toBe("#5ecb68");
    setGlowColour({ hue: 0, strength: 1 });
    const [, , h] = toLch(tinted(rgb("#5ecb68")));
    expect(far(h, 29)).toBeLessThan(4);
  });
});

it("no green is written as itself in the theme's styles: it would stay green in another colour", () => {
  for (const file of ["world-glow", "glance"]) {
    const css = readFileSync(`src/app/${file}.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const hex of css.match(/#[0-9a-f]{6}\b/gi) ?? []) {
      const [, c, h] = toLch(rgb(hex.toLowerCase()));
      expect(c > 0.03 && h > 110 && h < 185, `${file}.css: ${hex}`).toBe(false);
    }
  }
});
