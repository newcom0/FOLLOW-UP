// Old requests put out of sight on «طلباتي»: a person's own list, on this device.
import { describe, expect, it } from "vitest";
import type { MonitorNote } from "@/features/monitoring";
import { isHidden, readHidden, withHidden, withoutHidden } from "@/features/monitoring/hidden";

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
