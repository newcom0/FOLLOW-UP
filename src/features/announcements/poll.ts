// A poll in an announcement (Yasser, 2 January 2027: "the one creating it can create a poll, and people vote"). Plain
// functions: what may be asked, what a vote changes, and what is said about it. The server keeps the same rules
// (docs/backend.md section 9.3).
import type { Tr } from "@/shared/lib/format";
import { today } from "@/shared/lib/utils";
import type { Announcement, Poll, PollInput } from "./types";

export const POLL_LIMITS = { question: 160, option: 100, least: 2, most: 10 };

/** What was written, trimmed, without the boxes left empty. */
export const cleanPoll = (p: PollInput): PollInput => ({ question: p.question.trim(), options: p.options.map((o) => o.trim()).filter(Boolean), multiple: !!p.multiple, ends_on: p.ends_on || null });

/** What is wrong with a (trimmed) poll, by field; null: nothing. `lastDay`: the day it ended on before, which may stay. */
export function pollProblem(p: PollInput, tr: Tr, lastDay?: string | null): { field: "poll_question" | "poll_options" | "poll_ends_on"; says: string } | null {
  const L = POLL_LIMITS;
  if (p.question.length > L.question) return { field: "poll_question", says: tr("السؤال أطول من المسموح.", "The question is too long.") };
  if (p.options.length < L.least) return { field: "poll_options", says: tr("اكتب خيارين على الأقل.", "Write at least two options.") };
  if (p.options.length > L.most) return { field: "poll_options", says: tr(`الحد الأعلى ${L.most} خيارات.`, `At most ${L.most} options.`) };
  if (p.options.some((o) => o.length > L.option)) return { field: "poll_options", says: tr("أحد الخيارات أطول من المسموح.", "One of the options is too long.") };
  if (new Set(p.options.map((o) => o.toLowerCase())).size < p.options.length) return { field: "poll_options", says: tr("خياران متشابهان: غيّر أحدهما.", "Two options are the same: change one of them.") };
  if (p.ends_on && p.ends_on !== lastDay && p.ends_on < today()) return { field: "poll_ends_on", says: tr("اختر اليوم أو يوماً بعده.", "Choose today or a later day.") };
  return null;
}

/** A poll as it is written in the form. */
export const pollWords = (p: Poll): PollInput => ({ question: p.question, options: p.options.map((o) => o.text), multiple: p.multiple, ends_on: p.ends_on });

/** The same question, options and way of choosing: what can't change once somebody has voted. */
export const sameBallot = (a: PollInput, b: PollInput) => a.question === b.question && a.multiple === b.multiple && a.options.length === b.options.length && a.options.every((o, i) => o === b.options[i]);

/** What I have chosen after pressing this option: with one choice the other goes; pressing mine again takes it back. */
export function afterPress(p: Pick<Poll, "mine" | "multiple">, option: number): number[] {
  if (p.mine.includes(option)) return p.mine.filter((id) => id !== option);
  return p.multiple ? [...p.mine, option] : [option];
}

/** The poll as it is once my vote is `mine`: shown at once, before the server has answered. */
export function withMyVote(p: Poll, mine: number[]): Poll {
  const was = new Set(p.mine), is = new Set(mine);
  return {
    ...p,
    mine,
    voters: p.voters + Number(is.size > 0) - Number(was.size > 0),
    options: p.options.map((o) => ({ ...o, votes: o.votes + Number(is.has(o.id)) - Number(was.has(o.id)) })),
  };
}

/** How much of the people who voted chose it (with several choices the parts together are more than the whole). */
export const shareOf = (votes: number, voters: number) => (voters > 0 ? votes / voters : 0);

/** The option or options with the most votes; none while nobody has voted. */
export function ahead(p: Poll): Set<number> {
  const most = Math.max(0, ...p.options.map((o) => o.votes));
  return new Set(most ? p.options.filter((o) => o.votes === most).map((o) => o.id) : []);
}

/** It is open and I have not voted yet. */
export const waitsForMyVote = (a: Pick<Announcement, "poll">) => !!a.poll && !a.poll.ended && a.poll.mine.length === 0;

/** Its state in two words, for a list, a circle on the map or a line on a dashboard; undefined: no poll. */
export const pollNote = (a: Pick<Announcement, "poll">, tr: Tr) =>
  !a.poll ? undefined : a.poll.ended ? tr("انتهى التصويت", "Poll ended") : a.poll.mine.length ? tr("صوّتَّ", "You voted") : tr("ينتظر صوتك", "Waits for your vote");

/** Can the server keep polls? It then sends `poll` in every announcement, null where there is none. */
export const canHavePolls = (list: Pick<Announcement, "poll">[]) => list.some((a) => a.poll !== undefined);

/** A poll while it is being written. Each option has a key of its own, so taking one out leaves the others as they are. */
export interface PollDraft {
  question: string;
  options: { key: number; text: string }[];
  multiple: boolean;
  has_end: boolean;
  ends_on: string;
}
export const newDraft = (): PollDraft => ({ question: "", options: [1, 2].map((key) => ({ key, text: "" })), multiple: false, has_end: false, ends_on: "" });
export const draftOf = (p: Poll): PollDraft => ({ question: p.question, options: p.options.map((o) => ({ key: o.id, text: o.text })), multiple: p.multiple, has_end: !!p.ends_on, ends_on: p.ends_on ?? "" });
export const inputOf = (d: PollDraft): PollInput => cleanPoll({ question: d.question, options: d.options.map((o) => o.text), multiple: d.multiple, ends_on: d.has_end ? d.ends_on : null });
/** One more box for an option, when there is room. */
export const withOption = (d: PollDraft): PollDraft => (d.options.length >= POLL_LIMITS.most ? d : { ...d, options: [...d.options, { key: Math.max(0, ...d.options.map((o) => o.key)) + 1, text: "" }] });
/** Nothing differs between the two. */
export const samePoll = (a: PollInput | null, b: PollInput | null) => (!a || !b ? a === b : sameBallot(a, b) && a.ends_on === b.ends_on);
