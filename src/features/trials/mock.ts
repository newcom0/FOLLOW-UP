// The demo backend for trial teams, with the rules the real server must keep (docs/backend.md, section 24). Only the
// demo build loads it. Each trial team belongs to the monitoring officer who made it: nobody else sees it, not even
// another monitoring officer or the CEO (404, so nobody learns which exist).
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, nowIso, wait } from "@/mock/helpers";
import type { User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import { isRealDay } from "@/shared/lib/birthday";
import { today } from "@/shared/lib/utils";
import type { TrialsApi } from "./api";
import { averageOf, canUseTrials, DECISIONS, memberRow, pickableForTrial, sortTrialTasks, TASK_STATUSES, TRIAL_LIMITS as L } from "./rules";
import type { TrialMember, TrialStore, TrialTask, TrialTaskInput, TrialTeam, TrialTeamRow } from "./types";

const store = (): TrialStore => (getDb().trials ??= { teams: [], members: [], entries: [] });
/** The tasks list (a demo saved before trial tasks has none). */
const tasksOf = (s: TrialStore) => (s.tasks ??= []);
const nextId = (list: { id: number }[]) => Math.max(0, ...list.map((x) => x.id)) + 1;
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

function monitor(): User {
  const user = currentUser();
  if (!canUseTrials(user)) return fail(403, "FORBIDDEN", "الفرق التجريبية لمسؤول المتابعة والمدير التنفيذي فقط.", "Trial teams are for the monitoring officer and the CEO only.");
  return user;
}

/** Her own trial team (the CEO: any monitor's); anyone else's answers "not found". */
function teamOf(user: User, id: number): TrialTeam {
  const team = store().teams.find((t) => t.id === id && (t.created_by === user.id || isCeo(user)));
  if (!team) return fail(404, "NOT_FOUND", "لم يُعثر على الفريق التجريبي.", "Trial team not found.");
  return team;
}

function memberOf(user: User, id: number): TrialMember {
  const member = store().members.find((m) => m.id === id);
  if (!member) return fail(404, "NOT_FOUND", "لم يُعثر على العضو.", "Member not found.");
  teamOf(user, member.team_id);
  return member;
}

function checkTeam(input: { name?: string; goal?: string; started_on?: string }) {
  if (input.name !== undefined && (!input.name.trim() || input.name.trim().length > L.name)) invalid("name", "اكتب اسم الفريق.", "Enter the team's name.");
  if (input.goal !== undefined && input.goal.trim().length > L.goal) invalid("goal", `الهدف أطول من ${L.goal} حرف.`, `At most ${L.goal} characters.`);
  if (input.started_on !== undefined && (!isRealDay(input.started_on) || input.started_on > today())) invalid("started_on", "اكتب يوم بدء صحيحاً، ليس في المستقبل.", "Enter a real start day, not in the future.");
}

function checkMember(input: { name?: string; specialty?: string; phone?: string; email?: string; joined_on?: string }) {
  if (input.name !== undefined && (!input.name.trim() || input.name.trim().length > L.member)) invalid("name", "اكتب الاسم.", "Enter the name.");
  if (input.specialty !== undefined && (!input.specialty.trim() || input.specialty.trim().length > L.specialty)) invalid("specialty", "اكتب التخصص أو العمل.", "Enter what they do.");
  if (input.phone && input.phone.trim().length > L.phone) invalid("phone", "رقم الهاتف أطول من المسموح.", "The phone number is too long.");
  if (input.email && !isEmail(input.email.trim())) invalid("email", "اكتب بريداً إلكترونياً صحيحاً.", "Enter a valid email.");
  if (input.joined_on && (!isRealDay(input.joined_on) || input.joined_on > today())) invalid("joined_on", "اكتب يوماً صحيحاً، ليس في المستقبل.", "Enter a real day, not in the future.");
}

const optional = (s?: string) => s?.trim() || undefined;

/** A task's fields: a title, a short note, a person of THIS team (or none: the whole team), a real due day. */
function checkTask(teamId: number, input: Partial<TrialTaskInput>) {
  if (input.title !== undefined && (!input.title.trim() || input.title.trim().length > L.task)) invalid("title", "اكتب عنوان المهمة.", "Enter the task's title.");
  if (input.note && input.note.trim().length > L.taskNote) invalid("note", `الوصف أطول من ${L.taskNote} حرف.`, `At most ${L.taskNote} characters.`);
  if (input.member_id != null && !store().members.some((m) => m.id === input.member_id && m.team_id === teamId)) invalid("member_id", "اختر عضواً من هذا الفريق.", "Choose someone on this team.");
  if (input.due && !isRealDay(input.due)) invalid("due", "اكتب يوماً صحيحاً.", "Enter a real day.");
}

function taskOf(user: User, id: number): TrialTask {
  const task = tasksOf(store()).find((t) => t.id === id);
  if (!task) return fail(404, "NOT_FOUND", "لم يُعثر على المهمة.", "Task not found.");
  teamOf(user, task.team_id);
  return task;
}

export const trialsMock: TrialsApi = {
  async teams() {
    const user = monitor();
    const { teams, members, entries } = store();
    const rows: TrialTeamRow[] = teams
      .filter((t) => t.created_by === user.id || isCeo(user))
      .map((t) => {
        const people = members.filter((m) => m.team_id === t.id);
        const ids = new Set(people.map((m) => m.id));
        const mine = entries.filter((e) => ids.has(e.member_id));
        return {
          ...t,
          members: people.length,
          average: averageOf(mine.flatMap((e) => (e.score ? [e.score] : []))),
          entries: mine.length,
          accepted: people.filter((m) => m.decision === "accepted").length,
          open_tasks: tasksOf(store()).filter((x) => x.team_id === t.id && x.status !== "done").length,
        };
      })
      .sort((a, b) => (a.status === b.status ? b.created_at.localeCompare(a.created_at) : a.status === "running" ? -1 : 1));
    return wait(rows);
  },

  async team(id) {
    const user = monitor();
    const team = teamOf(user, id);
    const { members, entries } = store();
    const people = members.filter((m) => m.team_id === id);
    const ids = new Set(people.map((m) => m.id));
    const mine = entries.filter((e) => ids.has(e.member_id)).sort((a, b) => b.at.localeCompare(a.at));
    const tasks = sortTrialTasks(tasksOf(store()).filter((t) => t.team_id === id));
    return wait({ team, members: people.map((m) => memberRow(m, mine)), entries: mine, tasks });
  },

  async createTeam(input) {
    const user = monitor();
    checkTeam({ ...input, name: input.name ?? "", started_on: input.started_on ?? "" });
    const s = store();
    const team: TrialTeam = {
      id: nextId(s.teams),
      name: input.name.trim(),
      ...(optional(input.goal) ? { goal: optional(input.goal) } : {}),
      started_on: input.started_on,
      status: "running",
      created_by: user.id,
      created_at: nowIso(),
    };
    s.teams.push(team);
    commit();
    return wait(team);
  },

  async updateTeam(id, patch) {
    const user = monitor();
    const team = teamOf(user, id);
    checkTeam(patch);
    if (patch.status !== undefined && !["running", "ended"].includes(patch.status)) invalid("status", "حالة غير معروفة.", "Unknown state.");
    if (patch.name !== undefined) team.name = patch.name.trim();
    if (patch.goal !== undefined) {
      if (optional(patch.goal)) team.goal = optional(patch.goal);
      else delete team.goal;
    }
    if (patch.started_on !== undefined) team.started_on = patch.started_on;
    if (patch.status && patch.status !== team.status) {
      team.status = patch.status;
      if (patch.status === "ended") team.ended_on = today();
      else delete team.ended_on;
    }
    commit();
    return wait(team);
  },

  async removeTeam(id) {
    const user = monitor();
    teamOf(user, id);
    const s = store();
    const people = new Set(s.members.filter((m) => m.team_id === id).map((m) => m.id));
    s.teams = s.teams.filter((t) => t.id !== id);
    s.members = s.members.filter((m) => m.team_id !== id);
    s.entries = s.entries.filter((e) => !people.has(e.member_id));
    s.tasks = tasksOf(s).filter((t) => t.team_id !== id);
    commit();
    return wait(undefined);
  },

  async addMember(teamId, input) {
    const user = monitor();
    teamOf(user, teamId);
    const s = store();
    if (s.members.filter((m) => m.team_id === teamId).length >= L.members) invalid("name", `الفريق التجريبي يتسع لـ ${L.members} عضواً.`, `A trial team holds up to ${L.members} people.`);
    // An existing employee: their details come from the account (whatever the form sent).
    let from: Pick<TrialMember, "name" | "specialty" | "phone" | "email"> & { user_id?: number };
    if (input.user_id !== undefined) {
      const taken = s.members.filter((m) => m.team_id === teamId && m.user_id).map((m) => m.user_id!);
      const account = getDb().users.find((u) => u.id === input.user_id);
      if (account && taken.includes(account.id)) invalid("user_id", `${account.name} في هذا الفريق التجريبي من قبل.`, `${account.name} is already on this trial team.`);
      if (!account || !pickableForTrial([account], user, []).length) invalid("user_id", "اختر موظفاً من القائمة.", "Choose an employee from the list.");
      from = { user_id: account!.id, name: account!.name, specialty: account!.title || "-", phone: account!.phone, email: account!.email };
    } else {
      checkMember({ ...input, name: input.name ?? "", specialty: input.specialty ?? "" });
      from = { name: input.name.trim(), specialty: input.specialty.trim(), phone: optional(input.phone), email: optional(input.email)?.toLowerCase() };
    }
    if (input.joined_on) checkMember({ joined_on: input.joined_on });
    const member: TrialMember = {
      id: nextId(s.members),
      team_id: teamId,
      ...(from.user_id ? { user_id: from.user_id } : {}),
      name: from.name,
      specialty: from.specialty,
      ...(from.phone ? { phone: from.phone } : {}),
      ...(from.email ? { email: from.email } : {}),
      joined_on: input.joined_on || today(),
      decision: "pending",
      created_at: nowIso(),
    };
    s.members.push(member);
    commit();
    return wait(member);
  },

  async updateMember(id, patch) {
    const user = monitor();
    const member = memberOf(user, id);
    checkMember(patch);
    if (patch.decision !== undefined && !DECISIONS.includes(patch.decision)) invalid("decision", "قرار غير معروف.", "Unknown decision.");
    if (patch.name !== undefined) member.name = patch.name.trim();
    if (patch.specialty !== undefined) member.specialty = patch.specialty.trim();
    for (const field of ["phone", "email"] as const) {
      if (patch[field] === undefined) continue;
      const value = optional(patch[field]);
      if (value) member[field] = field === "email" ? value.toLowerCase() : value;
      else delete member[field];
    }
    if (patch.joined_on) member.joined_on = patch.joined_on;
    if (patch.decision) member.decision = patch.decision;
    commit();
    return wait(member);
  },

  async removeMember(id) {
    const user = monitor();
    memberOf(user, id);
    const s = store();
    s.members = s.members.filter((m) => m.id !== id);
    s.entries = s.entries.filter((e) => e.member_id !== id);
    // Their tasks stay, for the whole team.
    for (const t of tasksOf(s)) if (t.member_id === id) delete t.member_id;
    commit();
    return wait(undefined);
  },

  async addEntry(memberId, input) {
    const user = monitor();
    memberOf(user, memberId);
    const text = optional(input.text);
    if (input.score !== undefined && (!Number.isInteger(input.score) || input.score < 1 || input.score > 5)) invalid("score", "اختر درجة من 1 إلى 5.", "Choose a score from 1 to 5.");
    if (!input.score && !text) invalid("text", "اختر درجة أو اكتب ملاحظة.", "Choose a score or write a note.");
    if (text && text.length > L.text) invalid("text", `الملاحظة أطول من ${L.text} حرف.`, `At most ${L.text} characters.`);
    const s = store();
    const entry = { id: nextId(s.entries), member_id: memberId, ...(input.score ? { score: input.score } : {}), ...(text ? { text } : {}), by_id: user.id, at: nowIso() };
    s.entries.push(entry);
    commit();
    return wait(entry);
  },

  async removeEntry(id) {
    const user = monitor();
    const s = store();
    const entry = s.entries.find((e) => e.id === id);
    if (!entry) return fail(404, "NOT_FOUND", "لم يُعثر على التقييم.", "Entry not found.");
    memberOf(user, entry.member_id);
    s.entries = s.entries.filter((e) => e.id !== id);
    commit();
    return wait(undefined);
  },

  async addTask(teamId, input) {
    const user = monitor();
    teamOf(user, teamId);
    checkTask(teamId, { ...input, title: input.title ?? "" });
    const s = store();
    const tasks = tasksOf(s);
    if (tasks.filter((t) => t.team_id === teamId).length >= L.tasks) invalid("title", `الفريق التجريبي يتسع لـ ${L.tasks} مهمة.`, `A trial team holds up to ${L.tasks} tasks.`);
    const task: TrialTask = {
      id: nextId(tasks),
      team_id: teamId,
      title: input.title.trim(),
      ...(optional(input.note) ? { note: optional(input.note) } : {}),
      ...(input.member_id != null ? { member_id: input.member_id } : {}),
      ...(input.due ? { due: input.due } : {}),
      status: "todo",
      created_by: user.id,
      created_at: nowIso(),
    };
    tasks.push(task);
    commit();
    return wait(task);
  },

  async updateTask(id, patch) {
    const user = monitor();
    const task = taskOf(user, id);
    checkTask(task.team_id, patch);
    if (patch.status !== undefined && !TASK_STATUSES.includes(patch.status)) invalid("status", "حالة غير معروفة.", "Unknown state.");
    if (patch.title !== undefined) task.title = patch.title.trim();
    if (patch.note !== undefined) {
      if (optional(patch.note)) task.note = optional(patch.note);
      else delete task.note;
    }
    if (patch.member_id !== undefined) {
      if (patch.member_id === null) delete task.member_id;
      else task.member_id = patch.member_id;
    }
    if (patch.due !== undefined) {
      if (patch.due) task.due = patch.due;
      else delete task.due;
    }
    if (patch.status && patch.status !== task.status) {
      task.status = patch.status;
      if (patch.status === "done") task.done_at = nowIso();
      else delete task.done_at;
    }
    commit();
    return wait(task);
  },

  async removeTask(id) {
    const user = monitor();
    taskOf(user, id);
    const s = store();
    s.tasks = tasksOf(s).filter((t) => t.id !== id);
    commit();
    return wait(undefined);
  },
};
