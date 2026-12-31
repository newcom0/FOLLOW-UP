import { beforeEach, describe, expect, it, vi } from "vitest";
import { notMapFirst, openMapFirst, takeMapFirst } from "@/shared/lib/map-first";

// The sign-in page and the frame share a flag in sessionStorage: a small in-memory one for Node.
const store = new Map<string, string>();
globalThis.sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
} as Storage;

describe("the galaxy map after signing in", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useRealTimers();
  });

  it("opens once after a sign-in, and not on the next page", async () => {
    openMapFirst();
    expect(takeMapFirst()).toBe(true);
    await new Promise((r) => setTimeout(r, 1100));
    expect(takeMapFirst()).toBe(false);
  });

  it("opens again on a second sign-in in the same tab, with no reload between", async () => {
    openMapFirst();
    expect(takeMapFirst()).toBe(true);
    await new Promise((r) => setTimeout(r, 1100));
    openMapFirst();
    expect(takeMapFirst()).toBe(true);
  });

  it("stays closed when a link was asked for before the frame was here", async () => {
    await new Promise((r) => setTimeout(r, 1100));
    openMapFirst();
    notMapFirst();
    expect(takeMapFirst()).toBe(false);
  });

  it("answers the same to a second ask right away (React drawing twice)", () => {
    openMapFirst();
    expect(takeMapFirst()).toBe(true);
    expect(takeMapFirst()).toBe(true);
  });
});
