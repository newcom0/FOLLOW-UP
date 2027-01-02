// The demo backend for announcements, with the rules the real server must keep (docs/backend.md, section 9).
// Only the demo build loads it (see ./api.ts).
import { audit } from "@/mock/audit";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, msg, nowIso, wait } from "@/mock/helpers";
import { notify } from "@/mock/notify";
import { requireAction, requireFeature } from "@/mock/site";
import { MOST_HIDDEN } from "@/shared/lib/hidden-list";
import { today } from "@/shared/lib/utils";
import type { AnnouncementsApi } from "./api";
import { cleanPoll, pollProblem, sameBallot } from "./poll";
import { ANNOUNCEMENT_LIMITS as L, canManageAnnouncement, canPostAnnouncements, postsByOwnRight } from "./rules";
import type { Announcement, AnnouncementInput, Poll, PollInput, StoredAnnouncement as Stored, StoredPoll } from "./types";

/** An announcement is for every active person in the company (the brief: "لجميع موظفي الشركة"). */
const audience = () => getDb().users.filter((u) => u.active).map((u) => u.id);

/** The announcement as one person sees it: with "have I seen it" and the counts. */
function view(a: Stored, userId: number): Announcement {
  const people = new Set(audience());
  const reads = getDb().announcement_reads.filter((r) => r.announcement_id === a.id && people.has(r.user_id));
  return { ...a, edited_at: a.edited_at ?? null, poll: a.poll ? pollView(a.id, a.poll, userId, people) : null, seen: reads.some((r) => r.user_id === userId), seen_count: reads.length, audience_count: people.size };
}

/** The poll as one person sees it: how many chose each option (active people only), and what they chose themselves. */
function pollView(id: number, p: StoredPoll, userId: number, people: Set<number>): Poll {
  const votes = votesOf(id).filter((v) => people.has(v.user_id));
  return {
    question: p.question,
    options: p.options.map((o) => ({ ...o, votes: votes.filter((v) => v.options.includes(o.id)).length })),
    multiple: p.multiple,
    ends_on: p.ends_on,
    ended: isOver(p),
    voters: votes.length,
    mine: votes.find((v) => v.user_id === userId)?.options ?? [],
  };
}
const votesOf = (id: number) => (getDb().announcement_votes ?? []).filter((v) => v.announcement_id === id);
/** One can vote until the end of its last day. */
const isOver = (p: StoredPoll) => !!p.ended_at || (!!p.ends_on && p.ends_on < today());

/** The poll that is asked for, checked. Its options get numbers of their own, from 1. */
function makePoll(input: PollInput | null | undefined, old?: StoredPoll | null): StoredPoll | null {
  if (!input) return null;
  const p = cleanPoll(input), wrong = pollProblem(p, msg, old?.ends_on);
  if (wrong) return fail(422, "VALIDATION", wrong.says, wrong.says, { [wrong.field]: wrong.says });
  return { question: p.question, options: p.options.map((text, i) => ({ id: i + 1, text })), multiple: p.multiple, ends_on: p.ends_on };
}
const wordsOf = (p: StoredPoll): PollInput => ({ question: p.question, options: p.options.map((o) => o.text), multiple: p.multiple, ends_on: p.ends_on });

/** What an edit makes of the poll. Once somebody has voted only its last day can change; another last day opens it again. */
function changePoll(a: Stored, input: PollInput | null | undefined): StoredPoll | null {
  const old = a.poll ?? null;
  if (input === undefined) return old;
  const next = makePoll(input, old);
  const ballot = !!old && !!next && sameBallot(wordsOf(old), wordsOf(next));
  if (ballot && old.ends_on === next.ends_on) return old;
  if (old && !ballot && votesOf(a.id).length) return fail(409, "BAD_STATE", "صوّت بعض الأشخاص، فلا يتغيّر التصويت ولا يُزال. يمكنك إنهاؤه أو تغيير آخر يوم.", "People have voted, so the poll can't be changed or taken out. You can end it, or change its last day.");
  return next;
}

function find(id: number) {
  const a = getDb().announcements.find((x) => x.id === id);
  if (!a) return fail(404, "NOT_FOUND", "لم يُعثر على الإعلان.", "Announcement not found.");
  return a;
}

/** What was written, trimmed; refused when it is empty or too long. */
function clean(input: AnnouncementInput) {
  const title = input.title.trim(), body = input.body.trim();
  if (!title) invalid("title", "اكتب عنوان الإعلان.", "Enter the announcement's title.");
  if (title.length > L.title) invalid("title", "العنوان أطول من المسموح.", "The title is too long.");
  if (body.length > L.body) invalid("body", "النص أطول من المسموح.", "The text is too long.");
  return { title, body, important: !!input.important };
}

export const announcementsMock: AnnouncementsApi = {
  async announcements() {
    const user = currentUser();
    // Important ones first, then the newest.
    const list = [...getDb().announcements].sort((a, b) => Number(b.important) - Number(a.important) || b.created_at.localeCompare(a.created_at));
    return wait(list.map((a) => view(a, user.id)));
  },

  async announcement(id) {
    const user = currentUser();
    return wait(view(find(id), user.id));
  },

  async create(input) {
    const user = currentUser();
    requireFeature(user, "announcements");
    if (!canPostAnnouncements(user)) return fail(403, "FORBIDDEN", "ينشر الإعلانات المدير التنفيذي ومسؤول النظام ومسؤول المتابعة ومن أُعطي هذا الحق.", "Announcements are posted by the CEO, the system admin, the monitoring officer and people given this right.");
    if (!postsByOwnRight(user)) requireAction(user, "post_announcement");
    const words = clean(input), poll = makePoll(input.poll);
    const db = getDb();
    const a: Stored = { id: ++db.seq.announcement, ...words, poll, author_id: user.id, created_at: nowIso() };
    db.announcements.push(a);
    // The author has seen their own announcement.
    db.announcement_reads.push({ announcement_id: a.id, user_id: user.id, at: a.created_at });
    // The brief: everyone is told when a new announcement is posted.
    notify(audience(), "announcement", { actor_id: user.id, announcement_id: a.id, data: { title: a.title } });
    commit();
    return wait(view(a, user.id));
  },

  async update(id, input) {
    const user = currentUser();
    const a = find(id);
    if (!canManageAnnouncement(user, a)) return fail(403, "FORBIDDEN", "لا يحق لك تعديل هذا الإعلان.", "You can't change this announcement.");
    const words = clean(input), poll = changePoll(a, input.poll);
    // Saved as it was: nothing happened, and nobody reads "edited".
    if (words.title === a.title && words.body === a.body && words.important === a.important && poll === (a.poll ?? null)) return wait(view(a, user.id));
    Object.assign(a, words, { poll, edited_at: nowIso() });
    audit(user.id, "announcement_changed", { type: "announcement", id, label: a.title });
    commit();
    return wait(view(a, user.id));
  },

  async remove(id) {
    const user = currentUser();
    const a = find(id);
    if (!canManageAnnouncement(user, a)) return fail(403, "FORBIDDEN", "لا يحق لك حذف هذا الإعلان.", "You can't remove this announcement.");
    const db = getDb();
    db.announcements = db.announcements.filter((x) => x.id !== id);
    audit(user.id, "announcement_deleted", { type: "announcement", id, label: a.title });
    db.announcement_reads = db.announcement_reads.filter((r) => r.announcement_id !== id);
    db.announcement_votes = db.announcement_votes?.filter((v) => v.announcement_id !== id);
    commit();
    return wait(undefined);
  },

  async markSeen(id) {
    const user = currentUser();
    find(id);
    const db = getDb();
    // Seen once is enough: opening it again changes nothing (and saves nothing).
    if (!db.announcement_reads.some((r) => r.announcement_id === id && r.user_id === user.id)) {
      db.announcement_reads.push({ announcement_id: id, user_id: user.id, at: nowIso() });
      commit({ own: true });
    }
    return wait(undefined);
  },

  async reads(id) {
    const user = currentUser();
    const a = find(id);
    if (!canManageAnnouncement(user, a)) return fail(403, "FORBIDDEN", "قائمة المشاهدة لكاتب الإعلان والإدارة فقط.", "Only the author and the management see who read it.");
    const people = audience();
    const seen = getDb()
      .announcement_reads.filter((r) => r.announcement_id === id && people.includes(r.user_id))
      .map(({ user_id, at }) => ({ user_id, at }))
      .sort((x, y) => x.at.localeCompare(y.at));
    return wait({ seen, not_seen: people.filter((p) => !seen.some((s) => s.user_id === p)) });
  },

  // Everyone it is for votes, the view-only employee too, and in read-only mode: a vote is a person's own, like "seen".
  async vote(id, options) {
    const user = currentUser();
    const a = find(id), p = a.poll;
    if (!p) return fail(404, "NOT_FOUND", "لا تصويت في هذا الإعلان.", "There is no poll in this announcement.");
    if (isOver(p)) return fail(409, "BAD_STATE", "انتهى التصويت.", "The poll has ended.");
    const chosen = p.options.map((o) => o.id).filter((o) => options.includes(o));
    if (chosen.length !== new Set(options).size) invalid("options", "خيار غير موجود.", "There is no such option.");
    if (chosen.length > 1 && !p.multiple) invalid("options", "اختر خياراً واحداً.", "Choose one option.");
    const db = getDb();
    db.announcement_votes = (db.announcement_votes ?? []).filter((v) => v.announcement_id !== id || v.user_id !== user.id);
    if (chosen.length) db.announcement_votes.push({ announcement_id: id, user_id: user.id, options: chosen, at: nowIso() });
    commit({ own: true });
    return wait(view(a, user.id));
  },

  async endPoll(id) {
    const user = currentUser();
    const a = find(id);
    if (!a.poll) return fail(404, "NOT_FOUND", "لا تصويت في هذا الإعلان.", "There is no poll in this announcement.");
    if (!canManageAnnouncement(user, a)) return fail(403, "FORBIDDEN", "ينهي التصويت كاتب الإعلان والإدارة.", "Its author and the management end the poll.");
    if (!isOver(a.poll)) {
      a.poll.ended_at = nowIso();
      audit(user.id, "announcement_changed", { type: "announcement", id, label: a.title });
      commit();
    }
    return wait(view(a, user.id));
  },

  async votes(id) {
    const user = currentUser();
    const a = find(id);
    if (!canManageAnnouncement(user, a)) return fail(403, "FORBIDDEN", "من اختار ماذا لكاتب الإعلان والإدارة فقط.", "Only its author and the management see who chose what.");
    const people = audience();
    return wait(votesOf(id).filter((v) => people.includes(v.user_id)).map(({ user_id, options, at }) => ({ user_id, options, at })).sort((x, y) => x.at.localeCompare(y.at)));
  },

  // A person's own bookkeeping: allowed in read-only mode and for the view-only employee.
  async hidden() {
    return wait({ ...getDb().hidden_announcements?.[currentUser().id] });
  },
  async saveHidden(hidden) {
    const user = currentUser();
    if (Object.keys(hidden).length > MOST_HIDDEN) invalid("hidden", `الحد الأعلى ${MOST_HIDDEN} إعلان.`, `At most ${MOST_HIDDEN} announcements.`);
    (getDb().hidden_announcements ??= {})[user.id] = { ...hidden };
    commit({ own: true });
    return wait(undefined);
  },
};
