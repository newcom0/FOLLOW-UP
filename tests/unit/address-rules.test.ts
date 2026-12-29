import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readRules, servedAddress } from "../../scripts/address-rules.mjs";

// public/_redirects on Cloudflare Pages: the rules come before the files (28 December 2026: the rule for one chat also
// caught the small data files of the chat page itself, and every open page asked for them again and again).
const rules = readRules(readFileSync("public/_redirects", "utf8"));
const served = (path: string) => servedAddress(rules, path);
const PAGES = "src/app/(signed-in)";
/** The parts of the site with a page for every id: "/projects/5". */
const withIds = readdirSync(PAGES).filter((name) => existsSync(join(PAGES, name)) && !name.includes(".") && readdirSync(join(PAGES, name)).some((n) => n.startsWith("[")));

describe("the address rules of the plain-files build", () => {
  it("knows every part of the site that has ids", () => {
    expect(withIds).toEqual(expect.arrayContaining(["announcements", "bugs", "chat", "people", "performance", "projects", "tasks", "teams"]));
  });

  it.each(withIds)("/%s: every id opens the one page built for all, with its data files", (name) => {
    expect(served(`/${name}/5`)).toBe(`/${name}/_`);
    expect(served(`/${name}/5.txt`)).toBe(`/${name}/_.txt`);
    expect(served(`/${name}/5/__next._tree.txt`)).toBe(`/${name}/_/__next._tree.txt`);
  });

  it.each(withIds.filter((name) => existsSync(join(PAGES, name, "page.tsx"))))("/%s: the page itself keeps its own files", (name) => {
    for (const path of [`/${name}`, `/${name}.txt`, `/${name}/__next._tree.txt`, `/${name}/__next._full.txt`, `/${name}/__next.!KHNpZ25lZC1pbik.${name}.__PAGE__.txt`]) expect(served(path)).toBe(path);
  });

  it("the criteria page is a page, not a person", () => {
    for (const path of ["/performance/criteria", "/performance/criteria.txt", "/performance/criteria/__next._tree.txt"]) expect(served(path)).toBe(path);
  });

  it("an address without a rule is served as it is", () => expect(served("/my-tasks/__next._tree.txt")).toBe("/my-tasks/__next._tree.txt"));
});
