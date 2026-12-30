import { describe, expect, it } from "vitest";
import { askedFor, askOf, asksServer, inPieces, KINDS, rowsFor } from "@/features/search/rules";
import type { Listed } from "@/features/search/types";

const listed = (kind: Listed["kind"], id: number, title: string, more: Partial<Listed> = {}): Listed => ({ key: `${kind}-${id}`, kind, id, title, href: `/${kind}/${id}`, ...more });
const lists: Listed[] = [
  listed("project", 3, "FOLLOW_UP", { code: "PRJ-3", chat: "p-3" }),
  listed("project", 4, "Warehouse"),
  listed("team", 1, "AI", { chat: "t-1" }),
  listed("team", 2, "Backend"),
  listed("person", 7, "علي حميد عبدالحكيم", { title_en: "Ali Hameed Abdulhakeem", context: "المدير", context_en: "Manager", also: ["ali@demo.test"] }),
  listed("chat", 1, "AI", { hasRow: true }),
  listed("chat", 9, "Lunch group"),
];
const pages = [
  { key: "projects", href: "/", names: [["المشاريع", "Projects"]] as [string, string][] },
  { key: "dashboard", href: "/dashboard", names: [["اليوم", "Today"], ["لوحة التحكم", "Dashboard"]] as [string, string][] },
];
const find = (typed: string, hits: Parameters<typeof rowsFor>[1]["hits"] = [], lang: "ar" | "en" = "en") => rowsFor(askedFor(typed), { pages, lists, hits, lang }).rows;
const keys = (typed: string) => find(typed).map((r) => r.key);

describe("the kind before the colon", () => {
  it("the CEO's own examples", () => {
    expect(keys("tm:ai")).toEqual(["team-1"]);
    expect(keys("pro:fu")).toEqual(["project-3"]);
    expect(keys("aha")).toEqual(["person-7"]);
  });
  it("in Arabic, in full, and by its beginning", () => {
    for (const typed of ["فريق:ai", "فر: ai", "team:ai", "TM : ai", "الفرق"]) expect(askedFor(typed)).toEqual(typed === "الفرق" ? { kind: null, text: "الفرق" } : { kind: "team", text: "ai" });
    expect(askedFor("مهمة:دخول")).toEqual({ kind: "task", text: "دخول" });
    expect(askedFor("خطا:زر").kind).toBe("bug");
  });
  it("each kind's short word leads to it, and a word that is none stays a word", () => {
    for (const k of KINDS) expect(askedFor(`${k.short}:x`)).toEqual({ kind: k.key, text: "x" });
    expect(askedFor("note: call them")).toEqual({ kind: null, text: "note: call them" });
    expect(askedFor("https://x")).toEqual({ kind: null, text: "https://x" });
  });
  it("another kind keeps the words", () => {
    expect(askOf("project", "tm:ai")).toBe("pro:ai");
    expect(askOf(null, "tm:ai")).toBe("ai");
  });
  it("nothing after it: all of that kind", () => {
    expect(keys("tm:")).toEqual(["team-1", "team-2"]);
    expect(keys("ch:")).toEqual(["chat-1", "chat-9"]);
    expect(keys("")).toEqual(["page-projects", "page-dashboard"]);
  });
});

describe("what is shown", () => {
  it("one letter is enough for what is here; the server is asked from the second", () => {
    expect(keys("w")).toEqual(["project-4"]);
    expect(asksServer(askedFor("w"))).toBe(false);
    expect(asksServer(askedFor("ts:lo"))).toBe(true);
    expect(asksServer(askedFor("ch:lo"))).toBe(false);
  });
  it("the kind with the best answer is on top, and the pages when they are as good", () => {
    expect(keys("ai")[0]).toBe("team-1");
    expect(keys("pro")[0]).toBe("page-projects");
    expect(keys("dash")).toEqual(["page-dashboard"]);
  });
  it("a chat of a team is a button on the team's row, and a row only among the chats", () => {
    expect(find("ai").find((r) => r.key === "team-1")?.chat).toBe("t-1");
    expect(keys("ai")).not.toContain("chat-1");
    expect(keys("lunch")).toEqual(["chat-9"]);
    expect(keys("ch:ai")).toEqual(["chat-1"]);
  });
  it("the server's answers join, once each; one that matched something unseen stays, after the others", () => {
    const hits = [
      { kind: "project" as const, id: 3, title: "FOLLOW_UP", code: "PRJ-3" },
      { kind: "task" as const, id: 1, title: "Fix the upload", code: "TSK-1", context: "FOLLOW_UP" },
      { kind: "announcement" as const, id: 5, title: "Thursday" },
    ];
    expect(find("follow", hits).map((r) => r.key)).toEqual(["project-3", "task-1", "announcement-5"]);
    expect(find("ts:follow", hits).map((r) => r.key)).toEqual(["task-1"]);
  });
  it("names in the language of the page; the matched letters are of the name that is shown", () => {
    expect(find("aha")[0]).toMatchObject({ title: "Ali Hameed Abdulhakeem", context: "Manager", marks: [[0, 1], [4, 5], [11, 12]] });
    expect(find("aha", [], "ar")[0]).toMatchObject({ title: "علي حميد عبدالحكيم", context: "المدير", marks: [] });
    expect(find("ali@")[0]).toMatchObject({ key: "person-7", marks: [] });
  });
  it("says how many did not fit", () => {
    const many = Array.from({ length: 40 }, (_, i) => listed("person", i + 100, `Sara ${i}`));
    const show = (typed: string) => rowsFor(askedFor(typed), { pages, lists: many, hits: [], lang: "en" });
    expect(show("sara")).toMatchObject({ more: 32 });
    expect(show("us:sara").rows).toHaveLength(30);
  });
  it("the matched letters apart", () => {
    expect(inPieces("Ali Hameed", [[0, 1], [4, 5]])).toEqual([{ text: "A", on: true }, { text: "li ", on: false }, { text: "H", on: true }, { text: "ameed", on: false }]);
    expect(inPieces("Ali", [])).toEqual([{ text: "Ali", on: false }]);
  });
});
