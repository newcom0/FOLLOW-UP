// A server's colour (TSK-1105): a ready one, or any colour as "#rrggbb", like Discord.
import { beforeEach, describe, expect, it } from "vitest";
import { bannerBg, bannerInk, isCustomBanner, isServerBanner } from "@/features/chat/servers";
import { ApiError } from "@/shared/api/errors";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { chatMock: api } = await import("@/features/chat/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the server's colour", () => {
  it("is a ready colour's name or any #rrggbb, nothing else", () => {
    for (const ok of ["night", "olive", "#FFFFFF", "#00aa33"]) expect(isServerBanner(ok)).toBe(true);
    for (const bad of ["white", "#fff", "#12345g", "ffffff", "", 3, undefined]) expect(isServerBanner(bad)).toBe(false);
    expect(isCustomBanner("#ffffff")).toBe(true);
    expect(isCustomBanner("rose")).toBe(false);
  });

  it("paints a picked colour as it is, and a ready one as its gradient", () => {
    expect(bannerBg("#FF0000")).toBe("#ff0000");
    expect(bannerBg("sky")).toMatch(/^linear-gradient/);
  });

  it("writes the initials dark on a light colour and white on a dark one", () => {
    expect(bannerInk("#ffffff")).toBe("#111214");
    expect(bannerInk("#f6e58f")).toBe("#111214");
    expect(bannerInk("#000000")).toBe("#ffffff");
    expect(bannerInk("#1e3a8a")).toBe("#ffffff");
    expect(bannerInk("night")).toBe("#ffffff");
  });

  it("the owner saves any colour; a wrong one is refused with the field's name", async () => {
    as(2);
    expect((await api.updateServer(1, { banner: "#FFFFFF" })).banner).toBe("#ffffff");
    expect((await api.updateServer(1, { banner: "mint" })).banner).toBe("mint");
    const bad = await fails(api.updateServer(1, { banner: "#fff" as never }));
    expect(bad?.status).toBe(422);
    expect(bad?.errors?.banner).toBeTruthy();
  });

  it("a new server can start with a picked colour", async () => {
    as(4);
    expect((await api.createServer({ name: "فريق التصميم", banner: "#7C3AED" })).banner).toBe("#7c3aed");
  });

  it("someone who doesn't manage the server can't change its colour", async () => {
    as(5);
    expect((await fails(api.updateServer(1, { banner: "#000000" })))?.status).toBe(403);
  });
});
