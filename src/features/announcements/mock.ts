// The demo backend for announcements, with the rules the real server must keep (docs/backend.md, section 9).
// Only the demo build loads it (see ./api.ts).
import { audit } from "@/mock/audit";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, filesGetThrough, invalid, msg, nowIso, toDataUrl, wait } from "@/mock/helpers";
import { notify } from "@/mock/notify";
import { requireAction, requireFeature } from "@/mock/site";
import { MOST_HIDDEN } from "@/shared/lib/hidden-list";
import { today } from "@/shared/lib/utils";
import type { AnnouncementsApi } from "./api";
import { isVideo, MEDIA_LIMITS, mediaKind, mediaProblem } from "./media";
import { cleanPoll, pollProblem, sameBallot } from "./poll";
import { ANNOUNCEMENT_LIMITS as L, canManageAnnouncement, canPostAnnouncements, postsByOwnRight } from "./rules";
import type { Announcement, AnnouncementInput, Media, Poll, PollInput, StoredAnnouncement as Stored, StoredMedia, StoredPoll } from "./types";

/** An announcement is for every active person in the company (the brief: "لجميع موظفي الشركة"). */
const audience = () => getDb().users.filter((u) => u.active).map((u) => u.id);

/** The announcement as one person sees it: with "have I seen it" and the counts. */
function view(a: Stored, userId: number): Announcement {
  const people = new Set(audience());
  const reads = getDb().announcement_reads.filter((r) => r.announcement_id === a.id && people.has(r.user_id));
  return { ...a, edited_at: a.edited_at ?? null, media: mediaOf(a.media), poll: a.poll ? pollView(a.id, a.poll, userId, people) : null, seen: reads.some((r) => r.user_id === userId), seen_count: reads.length, audience_count: people.size };
}

/**
 * The browser's storage is small (about 5 MB for the whole demo, and the other files need some of it): a video, and a picture
 * that is large or finds no room, is in this tab's memory only and gone after a reload. The real server keeps them all.
 */
const inTab = new Map<number, string>();
const KEPT = { one: 700 * 1024, all: 1536 * 1024 };
const uploads = () => (getDb().announcement_media ??= []);

/** The pictures and videos with these ids, as they are sent: without what a reload has lost. */
const mediaOf = (ids: number[] = []): Media[] =>
  ids.flatMap((id) => {
    const m = uploads().find((x) => x.id === id), url = m?.url || inTab.get(id);
    return m && url ? [{ id, name: m.name, size: m.size, mime: m.mime, url, width: m.width ?? null, height: m.height ?? null }] : [];
  });

/** Which pictures and videos it will have: one's own that no announcement has yet, and those that are in it already. */
function chooseMedia(ids: number[] | undefined, userId: number, a?: Stored): number[] {
  const had = a?.media ?? [];
  if (ids === undefined) return had;
  if (ids.length > MEDIA_LIMITS.most) invalid("media", `الحد الأعلى ${MEDIA_LIMITS.most} صور ومقاطع.`, `At most ${MEDIA_LIMITS.most} pictures and videos.`);
  const taken = new Set(getDb().announcements.flatMap((x) => x.media ?? []));
  const mine = (id: number) => had.includes(id) || (!taken.has(id) && uploads().some((m) => m.id === id && m.by === userId));
  if (new Set(ids).size !== ids.length || !ids.every(mine)) invalid("media", "لم يُعثر على إحدى الصور أو المقاطع. أضفها من جديد.", "One of the pictures or videos wasn't found. Add it again.");
  return ids;
}

/** The files themselves go too. */
function forget(ids: number[]) {
  for (const id of ids) {
    const url = inTab.get(id);
    if (url) URL.revokeObjectURL(url);
    inTab.delete(id);
  }
  getDb().announcement_media = uploads().filter((m) => !ids.includes(m.id));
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
    const words = clean(input), poll = makePoll(input.poll), media = chooseMedia(input.media, user.id);
    const db = getDb();
    const a: Stored = { id: ++db.seq.announcement, ...words, poll, media, author_id: user.id, created_at: nowIso() };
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
    const words = clean(input), poll = changePoll(a, input.poll), media = chooseMedia(input.media, user.id, a);
    const had = a.media ?? [], sameMedia = had.join() === media.join();
    // Saved as it was: nothing happened, and nobody reads "edited".
    if (words.title === a.title && words.body === a.body && words.important === a.important && poll === (a.poll ?? null) && sameMedia) return wait(view(a, user.id));
    Object.assign(a, words, { poll, media, edited_at: nowIso() });
    forget(had.filter((m) => !media.includes(m)));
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
    forget(a.media ?? []);
    commit();
    return wait(undefined);
  },

  async upload({ file, width, height }, onProgress, stop) {
    await filesGetThrough();
    const user = currentUser();
    const db = getDb();
    // Who may post, and who wrote one and changes it.
    if (!canPostAnnouncements(user) && !db.announcements.some((a) => a.author_id === user.id)) return fail(403, "FORBIDDEN", "لا يحق لك نشر الإعلانات.", "You can't post announcements.");
    const problem = mediaProblem(file);
    if (problem === "type") invalid("file", "أضف صوراً أو مقاطع فيديو فقط.", "Only pictures and videos can be added.");
    if (problem === "empty") invalid("file", "الملف فارغ.", "The file is empty.");
    if (problem === "big") invalid("file", "الملف أكبر من المسموح.", "The file is too big.");
    const mime = mediaKind(file)!, id = ++db.seq.attachment;
    const kept = uploads().reduce((n, m) => n + (m.url ? m.size : 0), 0);
    const keep = !isVideo({ mime }) && file.size <= KEPT.one && kept + file.size <= KEPT.all;
    const m: StoredMedia = { id, name: file.name.slice(0, 200), size: file.size, mime, url: keep ? await toDataUrl(file, mime) : "", width: width ?? null, height: height ?? null, by: user.id, at: nowIso() };
    stop?.throwIfAborted();
    if (!keep) inTab.set(id, URL.createObjectURL(file));
    // What was sent and never posted is thrown away after a day.
    const day = new Date(Date.now() - 864e5).toISOString(), used = new Set(db.announcements.flatMap((a) => a.media ?? []));
    forget(uploads().filter((x) => !used.has(x.id) && x.at < day).map((x) => x.id));
    uploads().push(m);
    commit();
    onProgress?.(1);
    return wait(mediaOf([id])[0]);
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
