// Who may use trial teams, the limits, and the numbers. Pure functions used by the screens and by the demo backend; the
// real server keeps the same (docs/backend.md section 24).
import type { User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import type { TrialDecision, TrialEntry, TrialMember, TrialMemberRow, TrialTask, TrialTaskStatus } from "./types";

/**
 * Trial teams are the monitoring officer's working space (the client, 24 November 2026), and the CEO's too since
 * 8 December 2026 ("let the CEO see the trial teams"): the CEO sees every monitor's trial teams and may do there what
 * the monitor does (the CEO rule). Nobody else sees them.
 */
export const canUseTrials = (user: Pick<User, "role">) => user.role === "monitor" || isCeo(user);

export const TRIAL_LIMITS = { name: 80, goal: 500, member: 120, specialty: 80, phone: 30, text: 1000, members: 50, task: 200, taskNote: 1000, tasks: 200 };

export const TASK_STATUSES: TrialTaskStatus[] = ["todo", "doing", "done"];

export const TASK_STATUS_WORDS: Record<TrialTaskStatus, { ar: string; en: string; tone: "todo" | "progress" | "done" }> = {
  todo: { ar: "لم تبدأ", en: "Not started", tone: "todo" },
  doing: { ar: "قيد العمل", en: "In progress", tone: "progress" },
  done: { ar: "تمت", en: "Done", tone: "done" },
};

/** One tap on a task's circle moves it on: not started → in progress → done → not started. */
export const nextTaskStatus = (s: TrialTaskStatus): TrialTaskStatus => TASK_STATUSES[(TASK_STATUSES.indexOf(s) + 1) % TASK_STATUSES.length];

/** Late: not done and its due day has passed. */
export const isTaskLate = (task: Pick<TrialTask, "status" | "due">, day: string) => task.status !== "done" && !!task.due && task.due < day;

/** The order of the list: not done first (in progress, then not started), then by due day (none last), then newest. */
export function sortTrialTasks<T extends Pick<TrialTask, "status" | "due" | "created_at">>(tasks: T[]): T[] {
  const rank: Record<TrialTaskStatus, number> = { doing: 0, todo: 1, done: 2 };
  return tasks.slice().sort((a, b) => rank[a.status] - rank[b.status] || (a.due ?? "9999").localeCompare(b.due ?? "9999") || b.created_at.localeCompare(a.created_at));
}

/** A monitoring note's longest text (the CEO's inbox; monitoring NOTE_LIMITS.body): the report is cut to it. */
export const NOTE_BODY_MAX = 5000;

export const DECISIONS: TrialDecision[] = ["pending", "accepted", "rejected"];

export const DECISION_WORDS: Record<TrialDecision, { ar: string; en: string; tone: "review" | "done" | "blocked" }> = {
  pending: { ar: "قيد التقييم", en: "Being assessed", tone: "review" },
  accepted: { ar: "مقبول", en: "Kept", tone: "done" },
  rejected: { ar: "غير مقبول", en: "Not kept", tone: "blocked" },
};

/** The words of each score (the stars' names). */
export const SCORE_NAMES: Record<number, { ar: string; en: string }> = {
  1: { ar: "ضعيف", en: "Weak" },
  2: { ar: "مقبول", en: "Fair" },
  3: { ar: "جيد", en: "Good" },
  4: { ar: "جيد جداً", en: "Very good" },
  5: { ar: "ممتاز", en: "Excellent" },
};

/** A score or an average as people read it: one decimal when there is one ("4.5", "4"). */
export const scoreText = (n: number) => (Math.round(n * 10) / 10).toFixed(1).replace(/.0$/, "");

/** The average of the scores, to one decimal; undefined when there is none. */
export function averageOf(scores: number[]) {
  if (!scores.length) return undefined;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
}

/** A member with their numbers, from all the entries. */
export function memberRow(member: TrialMember, entries: TrialEntry[]): TrialMemberRow {
  const mine = entries.filter((e) => e.member_id === member.id);
  const scores = mine.flatMap((e) => (e.score ? [e.score] : []));
  return {
    ...member,
    average: averageOf(scores),
    scores: scores.length,
    notes: mine.filter((e) => e.text).length,
    last_at: mine.reduce<string | undefined>((last, e) => (!last || e.at > last ? e.at : last), undefined),
  };
}

/**
 * The employees the monitoring officer may put on a trial team: active accounts, not the CEO or the system admin, not
 * herself, and not someone already on this team.
 */
export const pickableForTrial = <U extends Pick<User, "id" | "role" | "active">>(users: U[], me: Pick<User, "id">, taken: number[]) =>
  users.filter((u) => u.active && u.role !== "ceo" && u.role !== "admin" && u.id !== me.id && !taken.includes(u.id));
