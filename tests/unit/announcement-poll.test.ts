// Polls in announcements (TSK-1655): the rules, and the demo backend as different people (docs/backend.md section 9.3).
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/errors";
import { afterPress, ahead, canHavePolls, draftOf, inputOf, newDraft, pollNote, pollProblem, samePoll, shareOf, waitsForMyVote, withMyVote, withOption } from "@/features/announcements/poll";
import type { Poll, PollInput } from "@/features/announcements";
import { isOld } from "@/features/announcements/hidden";
import { today } from "@/shared/lib/utils";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { announcementsMock: api } = await import("@/features/announcements/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const en = (_: string, e: string) => e;
const asks = (more: Partial<PollInput> = {}): PollInput => ({ question: "Which day?", options: ["Sunday", "Monday", "Tuesday"], multiple: false, ends_on: null, ...more });
const post = (poll?: PollInput | null) => api.create({ title: "رحلة الشركة", body: "", important: false, poll });

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  const poll: Poll = { question: "", options: [{ id: 1, text: "A", votes: 2 }, { id: 2, text: "B", votes: 1 }], multiple: false, ends_on: null, ended: false, voters: 3, mine: [] };

  it("what is wrong with a poll is said on its field", () => {
    expect(pollProblem(asks(), en)).toBeNull();
    expect(pollProblem(asks({ options: ["One"] }), en)?.field).toBe("poll_options");
    expect(pollProblem(asks({ options: Array.from({ length: 11 }, (_, i) => `${i}`) }), en)?.field).toBe("poll_options");
    expect(pollProblem(asks({ options: ["Yes", "yes"] }), en)?.says).toMatch(/the same/);
    expect(pollProblem(asks({ question: "q".repeat(161) }), en)?.field).toBe("poll_question");
    expect(pollProblem(asks({ ends_on: today(-1) }), en)?.field).toBe("poll_ends_on");
    expect(pollProblem(asks({ ends_on: today() }), en)).toBeNull();
    expect(pollProblem(asks({ ends_on: today(-1) }), en, today(-1))).toBeNull(); // the day it had already
  });

  it("with one choice a press moves the vote, with several it adds; pressing mine takes it back", () => {
    expect(afterPress({ mine: [1], multiple: false }, 2)).toEqual([2]);
    expect(afterPress({ mine: [1], multiple: true }, 2)).toEqual([1, 2]);
    expect(afterPress({ mine: [1, 2], multiple: true }, 1)).toEqual([2]);
    expect(afterPress({ mine: [1], multiple: false }, 1)).toEqual([]);
  });

  it("my vote counts at once: a new one, a moved one and one taken back", () => {
    const voted = withMyVote(poll, [2]);
    expect(voted).toMatchObject({ voters: 4, mine: [2] });
    expect(voted.options.map((o) => o.votes)).toEqual([2, 2]);
    expect(withMyVote(voted, [1])).toMatchObject({ voters: 4, options: [{ votes: 3 }, { votes: 1 }] });
    expect(withMyVote(voted, [])).toMatchObject({ voters: 3, options: [{ votes: 2 }, { votes: 1 }] });
  });

  it("the share and who is ahead; nobody is ahead while nobody has voted", () => {
    expect(shareOf(2, 3)).toBeCloseTo(0.667, 2);
    expect(shareOf(0, 0)).toBe(0);
    expect([...ahead(poll)]).toEqual([1]);
    expect(ahead({ ...poll, options: poll.options.map((o) => ({ ...o, votes: 0 })) }).size).toBe(0);
  });

  it("it waits for a vote until one is given or it ends; without a poll nothing is said", () => {
    expect(waitsForMyVote({ poll })).toBe(true);
    expect(pollNote({ poll }, en)).toBe("Waits for your vote");
    expect(pollNote({ poll: { ...poll, mine: [1] } }, en)).toBe("You voted");
    expect(pollNote({ poll: { ...poll, ended: true } }, en)).toBe("Poll ended");
    expect(pollNote({ poll: null }, en)).toBeUndefined();
  });

  it("a server that never heard of polls sends no field, and no poll is offered", () => {
    expect(canHavePolls([{}, {}])).toBe(false);
    expect(canHavePolls([{ poll: null }])).toBe(true);
  });

  it("an announcement where people still vote is not old, however long ago it was posted", () => {
    const a = { id: 1, title: "", body: "", important: false, author_id: 1, created_at: "2020-01-01T00:00:00Z", seen: true, seen_count: 1, audience_count: 9 };
    expect(isOld(a)).toBe(true);
    expect(isOld({ ...a, poll })).toBe(false);
    expect(isOld({ ...a, poll: { ...poll, ended: true } })).toBe(true);
  });

  it("the form: two boxes at first, at most ten, and empty ones are left out", () => {
    let d = newDraft();
    expect(d.options).toHaveLength(2);
    for (let i = 0; i < 20; i++) d = withOption(d);
    expect(d.options).toHaveLength(10);
    expect(new Set(d.options.map((o) => o.key)).size).toBe(10);
    expect(inputOf({ ...newDraft(), question: " Q ", options: [{ key: 1, text: " A " }, { key: 2, text: " " }], has_end: false, ends_on: today() })).toEqual({ question: "Q", options: ["A"], multiple: false, ends_on: null });
    expect(samePoll(inputOf(draftOf(poll)), { question: "", options: ["A", "B"], multiple: false, ends_on: null })).toBe(true);
    expect(samePoll(null, inputOf(draftOf(poll)))).toBe(false);
  });
});

describe("the demo backend", () => {
  it("the poll is posted with the announcement, and everyone sees it", async () => {
    as(1);
    const a = await post(asks({ options: [" Sunday ", "Monday", " "] }));
    expect(a.poll).toEqual({ question: "Which day?", options: [{ id: 1, text: "Sunday", votes: 0 }, { id: 2, text: "Monday", votes: 0 }], multiple: false, ends_on: null, ended: false, voters: 0, mine: [] });
    as(5);
    expect((await api.announcements()).find((x) => x.id === a.id)?.poll?.options).toHaveLength(2);
    as(1);
    expect((await post()).poll).toBeNull();
    expect((await fails(post(asks({ options: ["One"] }))))?.errors).toHaveProperty("poll_options");
  });

  it("people vote, change their vote and take it back; the announcement is not 'edited' by it", async () => {
    as(1);
    const { id } = await post(asks());
    as(5);
    expect((await api.vote(id, [1])).poll).toMatchObject({ voters: 1, mine: [1] });
    as(6);
    await api.vote(id, [1]);
    const moved = await api.vote(id, [2]);
    expect(moved.poll).toMatchObject({ voters: 2, mine: [2] });
    expect(moved.poll?.options.map((o) => o.votes)).toEqual([1, 1, 0]);
    expect(moved.edited_at).toBeNull();
    expect((await api.vote(id, [])).poll).toMatchObject({ voters: 1, mine: [] });
  });

  it("two options only when that is allowed; an unknown one never", async () => {
    as(1);
    const one = await post(asks()), many = await post(asks({ multiple: true }));
    as(5);
    expect((await fails(api.vote(one.id, [1, 2])))?.status).toBe(422);
    expect((await fails(api.vote(one.id, [9])))?.status).toBe(422);
    expect((await api.vote(many.id, [3, 1])).poll?.mine).toEqual([1, 3]);
    expect((await fails(api.vote(2, [1])))?.status).toBe(404); // no poll in it
  });

  it("the view-only employee votes too, also in read-only mode", async () => {
    as(1);
    const { id } = await post(asks());
    getDb().users.find((u) => u.id === 7)!.role = "viewer";
    const { commit } = await import("@/mock/db");
    commit();
    as(7);
    expect((await api.vote(id, [1])).poll?.voters).toBe(1);
  });

  it("it ends after its last day, or when its author or the management ends it; then nobody votes", async () => {
    as(1);
    const { id } = await post(asks({ ends_on: today() }));
    as(5);
    await api.vote(id, [1]);
    expect((await fails(api.endPoll(id)))?.status).toBe(403);
    as(3);
    expect((await api.endPoll(id)).poll?.ended).toBe(true);
    as(5);
    expect((await fails(api.vote(id, [2])))?.status).toBe(409);
    as(1);
    const late = await post(asks({ ends_on: today() }));
    getDb().announcements.find((a) => a.id === late.id)!.poll!.ends_on = today(-1);
    expect((await api.announcement(late.id)).poll?.ended).toBe(true);
    expect((await fails(api.vote(late.id, [1])))?.status).toBe(409);
  });

  it("who chose what: for its author and the management only, in the order they voted", async () => {
    as(1);
    const { id } = await post(asks());
    for (const person of [6, 5]) {
      as(person);
      await api.vote(id, [person - 4]);
    }
    expect((await fails(api.votes(id)))?.status).toBe(403);
    as(8);
    expect((await api.votes(id)).map((v) => [v.user_id, v.options])).toEqual([[6, [2]], [5, [1]]]);
  });

  it("before the first vote everything can change; after it only the last day, and a new day opens it again", async () => {
    as(1);
    const words = { title: "رحلة الشركة", body: "", important: false };
    const { id } = await post();
    expect((await api.update(id, { ...words, poll: asks() })).poll?.options).toHaveLength(3);
    expect((await api.update(id, { ...words, poll: asks({ options: ["Yes", "No"] }) })).poll?.options).toHaveLength(2);
    as(5);
    await api.vote(id, [1]);
    as(1);
    expect((await fails(api.update(id, { ...words, poll: asks() })))?.status).toBe(409);
    expect((await fails(api.update(id, { ...words, poll: null })))?.status).toBe(409);
    // The words alone: the poll is not mentioned, and stays.
    expect((await api.update(id, { ...words, title: "رحلة" })).poll?.voters).toBe(1);
    await api.endPoll(id);
    const open = await api.update(id, { ...words, poll: asks({ options: ["Yes", "No"], ends_on: today(3) }) });
    expect(open.poll).toMatchObject({ ended: false, ends_on: today(3), voters: 1, mine: [] });
  });

  it("removing the announcement removes its votes", async () => {
    as(1);
    await api.remove(1);
    expect(getDb().announcement_votes?.filter((v) => v.announcement_id === 1)).toEqual([]);
  });
});
