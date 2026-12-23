// The Nodes design's notes and requests: the monitoring officer's, the CEO's and each person's own.
import { describe, expect, it } from "vitest";
import type { MonitorNote } from "@/features/monitoring";
import { asksMonitor, inboxNode, inboxOrder, isOfKind, isUnread, myRequestNode, myRequestOrder, noteHref, ownNoteNode, ownOrder, receivedNode, receivedOrder, requestNode, requestOrder } from "@/features/nodes-map/notes";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const people = new Map([[9, { id: 9, name: "سارة", name_en: "Sara" }]] as unknown as [number, User][]);
const note = (id: number, more: Partial<MonitorNote> = {}) => ({ id, kind: "report", title: `Note ${id}`, body: "", author_id: 5, about: { type: "general" }, created_at: `2026-12-0${id}T08:00:00Z`, ...more }) as unknown as MonitorNote;
const request = (id: number, more: Partial<MonitorNote> = {}) => note(id, { kind: "request", author_id: 9, triage: "pending", ...more } as Partial<MonitorNote>);

it("a note's address keeps what is already in it", () => {
  expect(noteHref("/inbox", 3)).toBe("/inbox?note=3");
  expect(noteHref("/monitoring?show=all", 3)).toBe("/monitoring?show=all&note=3");
});

describe("the employees' requests, for monitoring", () => {
  const answered = request(1, { triage: "answered", monitor_reply: "Yes" } as Partial<MonitorNote>);
  const waiting = request(2);

  it("the ones that wait for her come first, with the person's picture", () => {
    expect([answered, waiting].filter(asksMonitor)).toEqual([waiting]);
    expect(requestOrder([answered, waiting]).map((n) => n.id)).toEqual([2, 1]);
    const node = requestNode(waiting, people, "/x", en);
    expect(node).toMatchObject({ photo: true, look: undefined, more: expect.arrayContaining([{ label: "From", value: "Sara" }]) });
    expect(requestNode(answered, people, "/x", en).look).toBe("done");
  });
});

describe("what the monitoring officer wrote", () => {
  it("a note not sent yet comes first and says so; a request is never among them", () => {
    const sent = note(3, { sent_at: "2026-12-03T08:00:00Z", ceo_state: "new" });
    expect(ownOrder([sent, note(1)]).map((n) => n.id)).toEqual([1, 3]);
    expect(ownNoteNode(note(1), "/x", en).note).toBe("Not sent yet");
    expect(ownNoteNode(sent, "/x", en).note).toBe("Not opened yet");
    expect(isOfKind(request(1), "all")).toBe(false);
    expect([isOfKind(note(1), "unsent"), isOfKind(sent, "unsent"), isOfKind(sent, "report"), isOfKind(sent, "problem")]).toEqual([true, false, true, false]);
  });
});

describe("the CEO's notes", () => {
  it("not opened first and a problem before the others, the finished last and grey", () => {
    const list = [note(1, { ceo_state: "done" }), note(2, { ceo_state: "seen" }), note(3, { ceo_state: "new" }), note(4, { ceo_state: "new", kind: "problem" })];
    expect(inboxOrder(list).map((n) => n.id)).toEqual([4, 3, 2, 1]);
    expect(inboxNode(list[3], people, "/x", en)).toMatchObject({ alert: true, note: "Not opened yet" });
    expect(inboxNode(list[0], people, "/x", en)).toMatchObject({ alert: false, look: "done" });
    expect(inboxNode(note(5, { ceo_state: "seen", kind: "problem" }), people, "/x", en).alert).toBe(false); // read: nothing urgent any more
  });
});

describe("my requests, and what monitoring sent me", () => {
  const now = new Date("2026-12-09T08:00:00Z");

  it("the ones still waiting come first; a new answer is black, an old one grey", () => {
    const fresh = request(1, { monitor_reply: "Yes", triaged_at: "2026-12-08T08:00:00Z" } as Partial<MonitorNote>);
    const old = request(2, { monitor_reply: "Yes", triaged_at: "2026-11-01T08:00:00Z" } as Partial<MonitorNote>);
    expect(myRequestOrder([old, fresh, request(3)]).map((n) => n.id)).toEqual([3, 1, 2]);
    expect(myRequestNode(fresh, "/x", now, en)).toMatchObject({ note: "Answered", look: undefined });
    expect(myRequestNode(old, "/x", now, en).look).toBe("done");
    expect(myRequestNode(request(3), "/x", now, en).note).toBe("With monitoring");
  });

  it("the requester never sees a word the monitoring officer and the CEO said to each other", () => {
    const inside = request(1, { forward_note: "SECRET", comments: [{ id: 1, body: "SECRET" }], triage: "forwarded" } as unknown as Partial<MonitorNote>);
    expect(JSON.stringify({ ...myRequestNode(inside, "/x", now, en), face: null })).not.toContain("SECRET");
  });

  it("a note sent to me is unread until I open it", () => {
    const unread = note(1, { shared_with: [{ id: 2 }] } as unknown as Partial<MonitorNote>);
    const read = note(2, { shared_with: [{ id: 2, seen_at: "2026-12-03T08:00:00Z" }] } as unknown as Partial<MonitorNote>);
    expect([isUnread(unread, 2), isUnread(read, 2)]).toEqual([true, false]);
    expect(receivedOrder([read, unread], 2).map((n) => n.id)).toEqual([1, 2]);
    expect(receivedNode(unread, 2, "/x", en)).toMatchObject({ note: "Not read yet", look: undefined });
  });
});
