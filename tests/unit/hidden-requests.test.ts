// Old requests put out of sight on «طلباتي»: a person's own list, on this device.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MonitorNote } from "@/features/monitoring";
import { isHidden, withHidden, withoutHidden } from "@/features/monitoring/hidden";
import { readHidden } from "@/shared/lib/hidden-list";

const request = (id: number, more: Partial<MonitorNote> = {}) => ({ id, kind: "request", title: `R${id}`, body: "", author_id: 5, about: { type: "general" }, created_at: "2026-12-01T08:00:00Z", triage: "pending", ...more }) as MonitorNote;
const answered = request(1, { triage: "answered", monitor_reply: "Yes", triaged_at: "2026-12-02T08:00:00Z" });

describe("hidden requests", () => {
  it("hides the ones asked for and nothing else, and brings them back", () => {
    const hidden = withHidden({}, [answered]);
    expect([isHidden(hidden, answered), isHidden(hidden, request(2))]).toEqual([true, false]);
    expect(withoutHidden(withHidden(hidden, [request(2)]), [answered])).toEqual({ 2: "" });
  });

  it("one that waits comes back by itself when it is answered, and when the answer changes", () => {
    const hidden = withHidden({}, [request(3), answered]);
    expect(isHidden(hidden, request(3))).toBe(true);
    // The CEO opened it: no answer yet, so nothing to come back for.
    expect(isHidden(hidden, request(3, { triage: "forwarded", ceo_state: "seen" }))).toBe(true);
    expect(isHidden(hidden, request(3, { triage: "forwarded", ceo_reply: "Yes", returned_at: "2026-12-05T08:00:00Z" }))).toBe(false);
    expect(isHidden(hidden, { ...answered, triaged_at: "2026-12-09T08:00:00Z" })).toBe(false);
  });

  it("whatever else is saved there is not believed", () => {
    for (const raw of [null, "", "{", "[]", "7", "null"]) expect(readHidden(raw)).toEqual({});
    expect(readHidden('{"4":"2026-12-02","x":"","5":9}')).toEqual({ 4: "2026-12-02" });
  });
});

// The same list on every device (docs/backend.md section 18.3). How a list and the account find each other is tested with
// the priorities (project-priorities.test.ts); here only what is these requests' own.
describe("hidden requests in the account", () => {
  let store = new Map<string, string>(), account: Record<string, string> = {};
  const MINE = "p3.hidden-requests.5";
  const mine = () => JSON.parse(store.get(MINE) ?? "{}") as Record<string, string>;
  /** One device, opened: its page asks the account. */
  async function open() {
    vi.resetModules();
    vi.doMock("@/features/monitoring/api", () => ({ monitoringApi: { hidden: async () => ({ ...account }), saveHidden: async (h: Record<string, string>) => void (account = h) } }));
    const { bringHidden } = await import("@/features/monitoring/hidden");
    await bringHidden();
  }
  beforeEach(() => {
    store = new Map([["p3.session", JSON.stringify({ token: "t", user: { id: 5, role: "employee" } })]]);
    account = {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });

  it("the first time both lists come together, and the later answer of a request counts", async () => {
    store.set(MINE, JSON.stringify({ 1: "2026-12-02T08:00:00Z", 2: "2026-12-05T08:00:00Z", 3: "" }));
    account = { 1: "2026-12-04T08:00:00Z", 2: "2026-12-03T08:00:00Z", 4: "" };
    await open();
    const both = { 1: "2026-12-04T08:00:00Z", 2: "2026-12-05T08:00:00Z", 3: "", 4: "" };
    expect(mine()).toEqual(both);
    expect(account).toEqual(both);
  });

  it("then the account counts: one brought back on another device is back here", async () => {
    store.set(MINE, JSON.stringify({ 1: "", 2: "" }));
    await open();
    account = { 2: "" };
    await open();
    expect(mine()).toEqual({ 2: "" });
  });

  it("never sends more than the server keeps: the oldest requests are left out", async () => {
    store.set(MINE, JSON.stringify(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [i + 1, ""]))));
    account = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [i + 301, ""]));
    await open();
    expect(Object.keys(account)).toHaveLength(500);
    expect(account["100"]).toBeUndefined();
    expect(account["600"]).toBe("");
  });
});
