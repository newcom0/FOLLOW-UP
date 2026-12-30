// Quick ratings of teams and people: who sees a team, who rates whom, who reads which rating, the checks on a rating and
// the numbers of a set of ratings. Pure functions: the pages show only what a person may do, and the demo backend
// refuses the rest with the SAME functions (the real server must keep them, docs/backend.md section 21).
//
// The client (22 November 2026): "add a rating system for teams, and make sure the monitor can rate for whatever
// reason", then "here [the performance page] it should be able to give a rating as a monitor". Assumptions, written in
// docs/backend.md: the monitoring officer and the CEO rate any team and any person, any time; a project manager rates
// the teams that work in their projects and the people in their projects; team leaders and employees don't rate. A
// team's people read their team's ratings that aren't private, and a person reads the ones about themselves that
// aren't private (read only). The admin sees the team page (its members), not ratings (they are about work).
import type { Role, StatusTone, Team, User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import type { Average, Rating, RatingInput, RatingSummary, ReasonType, RatingFactor, PraiseKey, RankRow, RankWindow, SubjectType } from "./types";

type U = Pick<User, "id" | "role" | "team_id">;
type Member = Pick<User, "id" | "team_id" | "active">;
type Projects = { pm_id: number; member_ids: number[] }[];

export const RATING_LIMITS = { reason: 1000, editHours: 24, trendDays: 90 };

/** The five steps of the scale, lowest first. */
export const SCORES = [1, 2, 3, 4, 5] as const;

export const SCORE_WORDS: Record<number, { ar: string; en: string }> = {
  1: { ar: "ضعيف", en: "Poor" },
  2: { ar: "مقبول", en: "Fair" },
  3: { ar: "جيد", en: "Good" },
  4: { ar: "جيد جداً", en: "Very good" },
  5: { ar: "ممتاز", en: "Excellent" },
};

/** The reason types in the order the form shows them ("other" last, always there), with a colour family each. */
export const REASON_TYPES: ReasonType[] = ["quality", "deadlines", "teamwork", "communication", "initiative", "problem_solving", "ownership", "learning", "helping", "creativity", "attitude", "incident", "other"];

export const REASON_WORDS: Record<ReasonType, { ar: string; en: string; tone: StatusTone }> = {
  quality: { ar: "جودة العمل", en: "Quality of work", tone: "testing" },
  deadlines: { ar: "الالتزام بالمواعيد", en: "Meeting deadlines", tone: "review" },
  teamwork: { ar: "التعاون", en: "Teamwork", tone: "todo" },
  communication: { ar: "التواصل", en: "Communication", tone: "todo" },
  initiative: { ar: "المبادرة", en: "Initiative", tone: "progress" },
  problem_solving: { ar: "حل المشكلات", en: "Problem solving", tone: "testing" },
  ownership: { ar: "تحمّل المسؤولية", en: "Ownership", tone: "review" },
  learning: { ar: "التعلّم والتطوّر", en: "Learning and growth", tone: "done" },
  helping: { ar: "مساعدة الزملاء", en: "Helping colleagues", tone: "done" },
  creativity: { ar: "الإبداع", en: "Creativity", tone: "testing" },
  attitude: { ar: "السلوك والانضباط", en: "Attitude and discipline", tone: "progress" },
  incident: { ar: "موقف أو حادثة", en: "An incident", tone: "blocked" },
  other: { ar: "سبب آخر", en: "Another reason", tone: "new" },
};

/** The words for a reason. A kind this site doesn't know (an older or newer server) reads as "another reason". */
export function reasonWords(type: string) {
  return REASON_WORDS[type as ReasonType] ?? REASON_WORDS.other;
}

// ---------- teams ----------

/** The team's active members (the leader is one: a team's leader joins it). */
export const membersOf = <T extends Member>(team: Pick<Team, "id">, users: T[]) => users.filter((u) => u.active && u.team_id === team.id);

/** Does a member of this team work in a project `pmId` runs? */
export function worksForPm(pmId: number, team: Pick<Team, "id">, users: Member[], projects: Projects) {
  const ids = new Set(membersOf(team, users).map((u) => u.id));
  return projects.some((p) => p.pm_id === pmId && p.member_ids.some((id) => ids.has(id)));
}

/** The team page: the rule lives in shared/lib/access.ts (quick search needs it too, without importing this feature). */
export { canSeeTeam } from "@/shared/lib/access";

/** The jobs that give quick ratings at all (the Teams menu item, the "Rate" buttons): monitoring, PMs and the CEO. */
export const canGiveRatings = (user: Pick<User, "role">) => isCeo(user) || user.role === "monitor" || user.role === "pm";

/** May `user` rate this team? Monitoring and the CEO any team, any time; a PM the teams that work in their projects. */
export function canRateTeam(user: U, team: Pick<Team, "id">, users: Member[], projects: Projects) {
  if (isCeo(user) || user.role === "monitor") return true;
  return user.role === "pm" && worksForPm(user.id, team, users, projects);
}

/** May `user` read this team's ratings? Whoever may rate it, and the team's own people (read only). */
export function canSeeTeamRatings(user: U, team: Pick<Team, "id">, users: Member[], projects: Projects) {
  return isCeo(user) || canRateTeam(user, team, users, projects) || (user.role !== "admin" && !!user.team_id && user.team_id === team.id);
}

// ---------- people ----------

/** The people a quick rating can be about: the working jobs (never the CEO or the system admin). */
const RATED_ROLES: Role[] = ["pm", "monitor", "lead", "employee"];

/** May `user` rate this person? Never themselves. Monitoring and the CEO anyone; a PM the people in their projects. */
export function canRatePerson(user: Pick<User, "id" | "role">, person: Pick<User, "id" | "role">, projects: Projects) {
  if (user.id === person.id || !RATED_ROLES.includes(person.role)) return false;
  if (isCeo(user) || user.role === "monitor") return true;
  return user.role === "pm" && projects.some((p) => p.pm_id === user.id && p.member_ids.includes(person.id));
}

/** May `user` read the ratings about this person? Whoever may rate them, and the person themselves (read only). */
export const canSeePersonRatings = (user: Pick<User, "id" | "role">, person: Pick<User, "id" | "role">, projects: Projects) =>
  isCeo(user) || canRatePerson(user, person, projects) || user.id === person.id;

// ---------- one rating ----------

/** Of the ratings the person may read: a private one only for the CEO and its rater. */
export const canSeeRating = (user: Pick<User, "id" | "role">, rating: Pick<Rating, "private" | "rater_id">) => isCeo(user) || !rating.private || rating.rater_id === user.id;

/** Is a rating still inside its writer's time to change it (24 hours from when it was written)? */
export const inEditWindow = (rating: Pick<Rating, "created_at">, now: Date) => now.getTime() - new Date(rating.created_at).getTime() < RATING_LIMITS.editHours * 3_600_000;

/**
 * May `user` change or remove this rating? Its writer for 24 hours, then it stays as history. The CEO any rating, any
 * time (the CEO rule; the server writes it in the audit log when it isn't her own).
 */
export const canChangeRating = (user: Pick<User, "id" | "role">, rating: Pick<Rating, "rater_id" | "created_at">, now: Date) =>
  isCeo(user) || (rating.rater_id === user.id && inEditWindow(rating, now));

/** The milliseconds left for its writer to change it (0 when the time is over). */
export const editTimeLeft = (rating: Pick<Rating, "created_at">, now: Date) =>
  Math.max(0, new Date(rating.created_at).getTime() + RATING_LIMITS.editHours * 3_600_000 - now.getTime());

const isDay = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** A rating's stars from its factors: their average, rounded to whole stars (1–5). */
export function scoreOf(factors: Pick<RatingFactor, "score">[]) {
  if (!factors.length) return 0;
  return Math.min(5, Math.max(1, Math.round(factors.reduce((n, f) => n + f.score, 0) / factors.length)));
}

/** The factors of a rating to show: its own, or (an older rating) its one kind with its score. */
export const factorsOf = (r: Pick<Rating, "factors" | "reason_type" | "score">): RatingFactor[] => (r.factors?.length ? r.factors : [{ type: r.reason_type, score: r.score }]);

/** The checks of a rating's form, the same on the page and on the server: each field's problem in both languages. */
export function ratingProblems(input: Partial<RatingInput>): Record<string, { ar: string; en: string }> {
  const e: Record<string, { ar: string; en: string }> = {};
  const f = input.factors;
  if (f !== undefined) {
    // Several factors, each with its stars: the score and the kind follow from them.
    if (!Array.isArray(f) || !f.length) e.factors = { ar: "اختر عاملاً واحداً على الأقل.", en: "Choose at least one factor." };
    else if (f.length > REASON_TYPES.length || new Set(f.map((x) => x.type)).size !== f.length || f.some((x) => !REASON_TYPES.includes(x.type)))
      e.factors = { ar: "كل عامل مرة واحدة، من القائمة.", en: "Each factor once, from the list." };
    else if (f.some((x) => !Number.isInteger(x.score) || x.score < 1 || x.score > 5)) e.factors = { ar: "أعطِ كل عامل من نجمة إلى خمس نجوم.", en: "Give each factor 1 to 5 stars." };
  } else {
    if (!Number.isInteger(input.score) || (input.score as number) < 1 || (input.score as number) > 5) e.score = { ar: "اختر درجة من 1 إلى 5.", en: "Choose a score from 1 to 5." };
    if (!input.reason_type || !REASON_TYPES.includes(input.reason_type)) e.reason_type = { ar: "اختر نوع السبب.", en: "Choose the kind of reason." };
  }
  if (input.praise !== undefined) {
    const p = input.praise;
    if (!Array.isArray(p) || p.length > PRAISE_MAX || new Set(p).size !== p.length || p.some((k) => !PRAISES.some((x) => x.key === k)))
      e.praise = { ar: `اختر حتى ${PRAISE_MAX} إطراءات من القائمة.`, en: `Choose up to ${PRAISE_MAX} compliments from the list.` };
  }
  // The words are optional (Yasser, 30 December 2026: "make the reason optional"): the factors and their stars are enough.
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length > RATING_LIMITS.reason) e.reason = { ar: `السبب حتى ${RATING_LIMITS.reason} حرف.`, en: `The reason is up to ${RATING_LIMITS.reason} letters.` };
  const p = input.period;
  if (p) {
    if (!isDay(p.from) || !isDay(p.to)) e.period = { ar: "اختر بداية الفترة ونهايتها، أو اتركهما فارغتين.", en: "Choose the period's start and end, or leave both empty." };
    else if (p.from > p.to) e.period = { ar: "بداية الفترة بعد نهايتها.", en: "The period starts after it ends." };
  }
  if (input.project_id !== undefined && input.project_id !== null && !Number.isInteger(input.project_id)) e.project_id = { ar: "اختر مشروعاً من القائمة.", en: "Choose a project from the list." };
  if (input.private !== undefined && typeof input.private !== "boolean") e.private = { ar: "اختر: خاص أو ظاهر.", en: "Private or visible." };
  return e;
}

// ---------- numbers ----------

const averageOf = (list: Pick<Rating, "score">[]): Average => ({
  count: list.length,
  average: list.length ? Math.round((list.reduce((s, r) => s + r.score, 0) / list.length) * 10) / 10 : null,
});

/**
 * Ratings in numbers: the average (one decimal), the last 90 days against everything before (the trend), the count of
 * each reason type and score, and the newest. Over the ratings given (the ones the viewer may see).
 */
export function summarize(ratings: Pick<Rating, "score" | "reason_type" | "factors" | "created_at">[], now: Date): RatingSummary {
  const since = now.getTime() - RATING_LIMITS.trendDays * 86_400_000;
  const recent = ratings.filter((r) => new Date(r.created_at).getTime() >= since);
  const before = ratings.filter((r) => new Date(r.created_at).getTime() < since);
  // Each kind counts the ratings that rated it: a rating of several factors counts under each of them.
  const by_type = Object.fromEntries(REASON_TYPES.map((t) => [t, ratings.filter((r) => factorsOf(r).some((f) => f.type === t)).length])) as Record<ReasonType, number>;
  const by_score = SCORES.map((s) => ratings.filter((r) => r.score === s).length) as RatingSummary["by_score"];
  const newest = [...ratings].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return {
    ...averageOf(ratings),
    recent: averageOf(recent),
    before: averageOf(before),
    by_type,
    by_score,
    last: newest ? { score: newest.score, reason_type: newest.reason_type, created_at: newest.created_at } : undefined,
  };
}

/** The trend: the last 90 days' average minus the one before them (null when either has no rating). */
export const trendOf = (s: Pick<RatingSummary, "recent" | "before">) =>
  s.recent.average === null || s.before.average === null ? null : Math.round((s.recent.average - s.before.average) * 10) / 10;

/** The step a (possibly decimal) average sits on: 4.4 → 4 «Very good». */
export const scoreStep = (average: number) => Math.min(5, Math.max(1, Math.round(average)));

/** The compliments, in the order the form shows them, each with its emoji and words (14 December 2026). */
export const PRAISES: { key: PraiseKey; emoji: string; ar: string; en: string }[] = [
  { key: "great_work", emoji: "🌟", ar: "عمل رائع", en: "Great work" },
  { key: "lifesaver", emoji: "🛟", ar: "أنقذ الموقف", en: "Saved the day" },
  { key: "team_spirit", emoji: "🤝", ar: "روح الفريق", en: "Team spirit" },
  { key: "fast", emoji: "⚡", ar: "إنجاز سريع", en: "Quick delivery" },
  { key: "precise", emoji: "🎯", ar: "دقة عالية", en: "Spot on" },
  { key: "creative", emoji: "💡", ar: "فكرة مبدعة", en: "Bright idea" },
  { key: "mentor", emoji: "🎓", ar: "يعلّم غيره", en: "Helps others learn" },
  { key: "beyond", emoji: "🚀", ar: "تجاوز المطلوب", en: "Went beyond" },
];
export const PRAISE_MAX = 3;
export const praiseOf = (key: string) => PRAISES.find((p) => p.key === key);

/** The first day a window counts from (null = everything): 7 days, a month, or 6 months back. */
export function windowStart(w: RankWindow, now: Date): Date | null {
  if (w === "all") return null;
  const d = new Date(now);
  if (w === "week") d.setDate(d.getDate() - 7);
  else if (w === "month") d.setMonth(d.getMonth() - 1);
  else d.setMonth(d.getMonth() - 6);
  return d;
}

/** The period a rating is about, from a quick choice: the last week, month or 6 months up to today. */
export function periodFor(w: Exclude<RankWindow, "all">, now: Date) {
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: day(windowStart(w, now)!), to: day(now) };
}

/**
 * The leaderboard (14 December 2026: "a leaderboard based on that rate"): the teams or the people rated in the window,
 * by their average stars, then by how many ratings (more is surer), then by compliments. Only the ratings the viewer
 * may read count. Pure: the page draws it from the ratings log.
 */
export function leaderboard(ratings: Rating[], type: SubjectType, w: RankWindow, now: Date): RankRow[] {
  const from = windowStart(w, now)?.getTime() ?? -Infinity;
  const by = new Map<number, Rating[]>();
  for (const r of ratings) {
    if (r.subject_type !== type || new Date(r.created_at).getTime() < from) continue;
    by.set(r.subject_id, [...(by.get(r.subject_id) ?? []), r]);
  }
  return [...by.entries()]
    .map(([subject_id, list]) => {
      const counts = new Map<PraiseKey, number>();
      for (const r of list) for (const p of r.praise ?? []) counts.set(p, (counts.get(p) ?? 0) + 1);
      const praise = [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || PRAISES.findIndex((p) => p.key === a.key) - PRAISES.findIndex((p) => p.key === b.key));
      return { subject_id, average: list.reduce((n, r) => n + r.score, 0) / list.length, count: list.length, praise };
    })
    .sort((a, b) => b.average - a.average || b.count - a.count || b.praise.reduce((n, p) => n + p.count, 0) - a.praise.reduce((n, p) => n + p.count, 0) || a.subject_id - b.subject_id);
}

/** Who reads the whole ratings log and the leaderboard: the CEO and the monitoring officer. */
export const canSeeRatingsLog = (user: Pick<User, "role">) => isCeo(user) || user.role === "monitor";
