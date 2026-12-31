// A person's priorities (the star) in their account (docs/backend.md section 33.1), and in the browser alone while the
// server has no call for them.
import { beforeEach, describe, expect, it, vi } from "vitest";

let store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

/** The account, as the server has it. */
let account: number[] = [];
let answers: "yes" | "no such call" | "no net" = "yes";
const asked = { get: 0, put: 0 };
const say = <T,>(value: T): Promise<T> => (answers === "yes" ? Promise.resolve(value) : import("@/shared/api/errors").then((m) => Promise.reject(new m.ApiError(answers === "no net" ? 0 : 404, ""))));
vi.doMock("@/features/projects/kept-api", () => ({
  keptApi: {
    priorities: () => (asked.get++, say([...account])),
    savePriorities: (ids: number[]) => (asked.put++, say(undefined).then(() => void (account = ids))),
  },
}));
const as = (id: number) => store.set("p3.session", JSON.stringify({ token: "t", user: { id, role: "ceo" } }));

/** The page opened anew: what it remembered is gone, what the browser stores is not. */
async function open() {
  vi.resetModules();
  const { flipMark, marksNow } = await import("@/shared/lib/marked-projects"), { bringPriorities, sendPriorities } = await import("@/features/projects/kept-sync");
  return { star: flipMark, now: () => [...marksNow()].sort(), bring: () => bringPriorities().catch(() => {}), listen: sendPriorities };
}
const MARKS = "p3.marked-projects.1";

beforeEach(() => {
  vi.useFakeTimers();
  store = new Map();
  as(1);
  account = [];
  answers = "yes";
  asked.get = asked.put = 0;
});

describe("a person's priorities in their account", () => {
  it("the stars of a browser go up once, together with the ones that are there", async () => {
    account = [2];
    store.set(MARKS, "[4,7]");
    const page = await open();
    await page.bring();
    expect(page.now()).toEqual([2, 4, 7]);
    expect([...account].sort()).toEqual([2, 4, 7]);
    // From then on the account counts: one taken away on another device is gone here too.
    account = [4];
    await page.bring();
    expect(page.now()).toEqual([4]);
    expect(asked.put).toBe(1);
  });

  it("a star pressed here goes there a moment later, several at once in one call", async () => {
    const page = await open();
    page.listen();
    await page.bring();
    page.star(1);
    page.star(2);
    page.star(1);
    expect(page.now()).toEqual([2]);
    expect(account).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(account).toEqual([2]);
    expect(asked.put).toBe(1);
  });

  it("without a net it stays here, counts as the newer one, and goes with the next visit", async () => {
    account = [1, 2];
    const page = await open();
    page.listen();
    await page.bring();
    answers = "no net";
    page.star(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(page.now()).toEqual([2]);
    expect(account).toEqual([1, 2]);
    answers = "yes";
    const next = await open();
    await next.bring();
    expect(next.now()).toEqual([2]);
    expect(account).toEqual([2]);
  });

  it("while the server has no such call: the browser keeps them, it is asked once a visit, and they go up when it is there", async () => {
    answers = "no such call";
    store.set(MARKS, "[4]");
    const page = await open();
    page.listen();
    await page.bring();
    page.star(9);
    await vi.advanceTimersByTimeAsync(500);
    await page.bring();
    expect(page.now()).toEqual([4, 9]);
    expect(asked.get).toBe(1);
    answers = "yes";
    account = [3];
    const later = await open();
    await later.bring();
    expect(later.now()).toEqual([3, 4, 9]);
    expect([...account].sort()).toEqual([3, 4, 9]);
  });

  it("a star pressed while the account is asked is not lost to the older answer", async () => {
    const page = await open();
    page.listen();
    await page.bring();
    const coming = page.bring();
    page.star(5);
    await coming;
    expect(page.now()).toEqual([5]);
    await vi.advanceTimersByTimeAsync(500);
    expect(account).toEqual([5]);
  });

  it("each person's own", async () => {
    store.set(MARKS, "[4]");
    const page = await open();
    await page.bring();
    as(2);
    account = [];
    await page.bring();
    expect(page.now()).toEqual([]);
    expect(account).toEqual([]);
  });
});
