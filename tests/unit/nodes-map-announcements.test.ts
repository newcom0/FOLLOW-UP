// The Nodes design's announcements: which come first, and what each node says.
import { describe, expect, it } from "vitest";
import type { Announcement, Poll } from "@/features/announcements";
import { announcementNode, announcementOrder } from "@/features/nodes-map/announcements";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const people = new Map([[5, { id: 5, name: "مريم", name_en: "Maryam" }]] as unknown as [number, User][]);
const reader = { id: 2, role: "employee" } as Pick<User, "id" | "role">;
const author = { id: 5, role: "monitor" } as Pick<User, "id" | "role">;
const news = (id: number, more: Partial<Announcement> = {}): Announcement => ({ id, title: `News ${id}`, body: "", important: false, author_id: 5, created_at: `2026-12-0${id}T09:00:00Z`, seen: false, seen_count: 3, audience_count: 9, ...more });

it("the unread come first, the important before the others, then the newest", () => {
  const list = [news(1), news(2, { seen: true, important: true }), news(3), news(4, { seen: true }), news(1, { id: 5, important: true })];
  expect(announcementOrder(list).map((a) => a.id)).toEqual([5, 3, 1, 2, 4]);
  expect(list[0].id).toBe(1); // the list itself is left as it was
});

const poll = (more: Partial<Poll> = {}): Poll => ({ question: "", options: [{ id: 1, text: "A", votes: 2 }, { id: 2, text: "B", votes: 0 }], multiple: false, ends_on: null, ended: false, voters: 2, mine: [], ...more });

it("one that was read and still waits for a vote comes before the others that were read", () => {
  const list = [news(4, { seen: true }), news(3, { seen: true, poll: poll() }), news(2, { seen: true, poll: poll({ mine: [1] }) }), news(1)];
  expect(announcementOrder(list).map((a) => a.id)).toEqual([1, 3, 4, 2]);
});

describe("an announcement's node", () => {
  it("says what its poll waits for, and is grey only once one has voted", () => {
    const asks = announcementNode(news(1, { seen: true, poll: poll() }), people, reader, en);
    expect(asks.look).toBeUndefined();
    expect(asks.note).toMatch(/, Waits for your vote$/);
    expect(asks.more).toContainEqual({ label: "Voted", value: "2/9" });
    const voted = announcementNode(news(1, { seen: true, poll: poll({ mine: [1] }) }), people, reader, en);
    expect(voted.look).toBe("done");
    expect(voted.note).toMatch(/, You voted$/);
    expect(announcementNode(news(1, { seen: true, poll: poll({ ended: true }) }), people, reader, en)).toMatchObject({ look: "done", note: expect.stringMatching(/, Poll ended$/) });
  });

  it("a new one is black and says so, one already read is grey", () => {
    expect(announcementNode(news(1), people, reader, en)).toMatchObject({ key: "a1", label: "News 1", href: "/announcements/1", look: undefined, alert: false });
    expect(announcementNode(news(1), people, reader, en).note).toMatch(/^New, /);
    const read = announcementNode(news(1, { seen: true }), people, reader, en);
    expect(read.look).toBe("done");
    expect(read.note).not.toMatch(/^New/);
  });

  it("an important one has the red point and is bigger", () => {
    const big = announcementNode(news(1, { important: true }), people, reader, en);
    expect(big.alert).toBe(true);
    expect(big.hint).toBe("Important, Maryam");
    expect(announcementNode(news(1, { important: true, seen: true }), people, reader, en).alert).toBe(false); // read: no longer red
    expect(big.weight).toBeGreaterThan(announcementNode(news(1), people, reader, en).weight!);
  });

  it("only who runs it sees how many have read it", () => {
    expect(announcementNode(news(1), people, reader, en).ring).toBeUndefined();
    expect(announcementNode(news(1), people, reader, en).more).toEqual([{ label: "By", value: "Maryam" }]);
    const mine = announcementNode(news(1), people, author, en);
    expect(mine.ring).toBeCloseTo(3 / 9);
    expect(mine.more).toContainEqual({ label: "Seen by", value: "3/9" });
  });
});
