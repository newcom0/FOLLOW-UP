// The demo backend for tasks: the same calls as ./api.ts, on the demo data, with the same rules the real server must
// keep (who may change a task, a reason for "blocked", approval for "done", a history that can't be changed).
// It is the living reference for the backend. Only the demo build loads it (see ./api.ts).
import type { Project } from "@/features/projects";
import { EDIT_WINDOW_MINUTES, withinEditWindow } from "@/shared/lib/edit-window";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, nowIso, projectFor, wait } from "@/mock/helpers";
import { aboutProject, aboutTask, notify, notifyWatchers } from "@/mock/notify";
import { codeOf, requireAction } from "@/mock/site";
import type { User } from "@/shared/api/types";
import { canSeeProject, takesWork } from "@/shared/lib/access";
import type { TasksApi } from "./api";
import { canAddTasks, canApprove, canBringIntoProject, canComment, canEditTask, canManageTasks, cleanHelpers, defaultStart, isOnTask, LIMITS, peopleOn, makesLoop, openDependencies, planMove, statusOf, waitingOn } from "./rules";
import type { Task, TaskEvent, TaskPatch } from "./types";

const data = getDb;

/**
 * The person a task is given to joins the project if they are not in it yet: written in the project's history and
 * told ("you were added to a project"), the same as when the project's manager adds a member.
 */
function joinProject(project: Project, userId: number | null | undefined, actorId: number) {
  if (userId === undefined || userId === null || userId === project.pm_id || project.member_ids.includes(userId)) return;
  const db = data();
  const stored = db.projects.find((p) => p.id === project.id)!;
  stored.member_ids = [...stored.member_ids, userId];
  db.project_events.push({ id: ++db.seq.project_event, project_id: project.id, actor_id: actorId, kind: "member_added", to: String(userId), at: nowIso() });
  notify([userId], "project_added", { actor_id: actorId, project_id: project.id, data: aboutProject(project) });
}

function taskFor(user: User, id: number): { task: Task; project: Project } {
  const task = data().tasks.find((t) => t.id === id);
  const project = task && data().projects.find((p) => p.id === task.project_id);
  if (!task || !project || !canSeeProject(user, project)) return fail(404, "NOT_FOUND", "لم يُعثر على المهمة.", "Task not found.");
  return { task, project };
}

function log(e: Omit<TaskEvent, "id" | "at"> & { at?: string }) {
  const db = data();
  // `at`: the same moment as the change it records (a new task's created_at), or now.
  db.events.push({ ...e, id: ++db.seq.event, at: e.at ?? nowIso() });
}

/** Checks a task's fields (new task or a change). Returns the cleaned title/description. */
function checkFields(project: Project, f: Partial<TaskPatch> & { title?: string }) {
  if (f.title !== undefined) {
    const title = f.title.trim();
    if (!title) invalid("title", "اكتب عنوان المهمة.", "Enter the task's title.");
    if (title.length > LIMITS.title) invalid("title", `العنوان أطول من ${LIMITS.title} حرفاً.`, `The title is longer than ${LIMITS.title} letters.`);
    f.title = title;
  }
  if (f.description !== undefined && f.description.length > LIMITS.description) {
    invalid("description", "الوصف أطول من المسموح.", "The description is too long.");
  }
  // Anyone active in the company may be given the task (the client, 21 November 2026), except the system admin (accounts,
  // not project work). Someone outside the project joins it when the task is saved (joinProject).
  if (f.assignee_id !== undefined && f.assignee_id !== null) {
    const person = data().users.find((u) => u.id === f.assignee_id);
    if (!person || !person.active || !takesWork(person)) invalid("assignee_id", "لا يمكن إسناد المهمة إلى هذا الشخص.", "The task can't be given to this person.");
  }
  // The participants: the same people may be chosen as for the main person, at most LIMITS.helpers.
  if (f.helper_ids !== undefined) {
    if (!Array.isArray(f.helper_ids) || f.helper_ids.some((id) => !Number.isInteger(id))) invalid("helper_ids", "قائمة المشاركين غير صحيحة.", "The participants list is not valid.");
    const ids = [...new Set(f.helper_ids)];
    if (ids.length > LIMITS.helpers) invalid("helper_ids", `لا يزيد المشاركون على ${LIMITS.helpers}.`, `At most ${LIMITS.helpers} participants.`);
    for (const id of ids) {
      const person = data().users.find((u) => u.id === id);
      if (!person || !person.active || !takesWork(person)) invalid("helper_ids", "لا يمكن إشراك أحد هؤلاء في المهمة.", "One of these people can't take part in the task.");
    }
  }
  if (f.due && f.start && f.due < f.start) invalid("due", "موعد التسليم قبل تاريخ البدء.", "The due date is before the start date.");
  if (f.sprint_id !== undefined && f.sprint_id !== null) {
    const sprint = data().sprints.find((s) => s.id === f.sprint_id && s.project_id === project.id);
    if (!sprint) invalid("sprint_id", "الدورة ليست من هذا المشروع.", "The sprint is not in this project.");
    if (sprint?.closed_at) invalid("sprint_id", "انتهت هذه الدورة: اختر دورة مفتوحة.", "This sprint has ended: choose an open one.");
  }
  if (f.phase_id !== undefined && f.phase_id !== null && !project.phases.some((ph) => ph.id === f.phase_id)) {
    invalid("phase_id", "المرحلة ليست من هذا المشروع.", "The phase is not in this project.");
  }
}

const touch = (task: Task) => {
  task.updated_at = nowIso();
};

/** Who approves completions in this project (the PM and its team leaders): they get the approval requests. */
const approversOf = (project: Project) => data().users.filter((u) => u.active && u.role !== "ceo" && canManageTasks(u, project)).map((u) => u.id);

export const tasksMock: TasksApi = {
  async tasks(projectId) {
    projectFor(currentUser(), projectId);
    return wait(data().tasks.filter((t) => t.project_id === projectId));
  },

  async myTasks() {
    const user = currentUser();
    const db = data();
    const visible = new Set(db.projects.filter((p) => canSeeProject(user, p)).map((p) => p.id));
    // Theirs, and the ones they take part in.
    return wait(db.tasks.filter((t) => isOnTask(user.id, t) && visible.has(t.project_id)));
  },

  async task(id) {
    return wait(taskFor(currentUser(), id).task);
  },

  async createTask(projectId, input) {
    const user = currentUser();
    const project = projectFor(user, projectId);
    if (!canAddTasks(user, project)) return fail(403, "FORBIDDEN", "لا يحق لك إضافة مهام في هذا المشروع.", "You can't add tasks to this project.");
    const fields = { ...input };
    checkFields(project, fields);
    // A member who is not a manager gives the task only to people already in the project.
    if (!canBringIntoProject(user, project)) {
      const inProject = (id: number) => id === project.pm_id || project.member_ids.includes(id);
      if (fields.assignee_id != null && !inProject(fields.assignee_id)) invalid("assignee_id", "اختر من أعضاء المشروع.", "Choose someone in the project.");
      if ((fields.helper_ids ?? []).some((id) => !inProject(id))) invalid("helper_ids", "اختر المشاركين من أعضاء المشروع.", "Choose participants who are in the project.");
    }
    joinProject(project, fields.assignee_id, user.id);
    const helpers = cleanHelpers(fields.helper_ids ?? [], fields.assignee_id);
    for (const h of helpers) joinProject(project, h, user.id);
    const status = input.status ?? project.statuses[0].key;
    const target = statusOf(project, status);
    if (!target) return invalid("status", "حالة غير معروفة في هذا المشروع.", "Unknown status for this project.");
    if (target.tone === "blocked" || target.tone === "done" || target.tone === "cancelled") return invalid("status", "ابدأ المهمة بحالة أخرى.", "Start the task in another status.");
    const db = data();
    const id = ++db.seq.task;
    const made = nowIso();
    // Every task has a start day: the one chosen, else the day it is made (the front end sends the maker's own day).
    const start = fields.start || defaultStart(fields.due || undefined);
    const task: Task = {
      id,
      code: codeOf("task", 1000 + id),
      project_id: project.id,
      title: fields.title!,
      description: fields.description?.trim() ?? "",
      assignee_id: fields.assignee_id,
      ...(helpers.length ? { helper_ids: helpers } : {}),
      priority: fields.priority,
      due: fields.due || undefined,
      start,
      sprint_id: project.uses_sprints ? fields.sprint_id : undefined,
      phase_id: fields.phase_id || undefined,
      status,
      subtasks_done: 0,
      subtasks_total: 0,
      created_by: user.id,
      created_at: made,
      moved_at: made,
      moved_by: user.id,
      updated_at: made,
    };
    db.tasks.push(task);
    log({ task_id: id, actor_id: user.id, kind: "created", to: start, at: made });
    notify(peopleOn(task), "task_assigned", { actor_id: user.id, project_id: project.id, task_id: id, data: aboutTask(task, project) });
    notifyWatchers(project, task, "watch_task_created", user.id);
    commit();
    return wait(task);
  },

  async updateTask(id, patch) {
    const user = currentUser();
    const { task, project } = taskFor(user, id);
    if (!canEditTask(user, project, task)) return fail(403, "FORBIDDEN", "لا يحق لك تعديل هذه المهمة.", "You can't edit this task.");
    // Someone who isn't a manager (the person who made it) puts only people already in the project on it, as when adding.
    if (!canBringIntoProject(user, project)) {
      const inProject = (pid: number) => pid === project.pm_id || project.member_ids.includes(pid);
      if (patch.assignee_id != null && !inProject(patch.assignee_id)) invalid("assignee_id", "اختر من أعضاء المشروع.", "Choose someone in the project.");
      if ((patch.helper_ids ?? []).some((pid) => !inProject(pid))) invalid("helper_ids", "اختر المشاركين من أعضاء المشروع.", "Choose participants who are in the project.");
    }
    // A custom role may have giving a task to someone else, or moving its due date, switched off.
    if (patch.assignee_id !== undefined && (patch.assignee_id ?? undefined) !== task.assignee_id) requireAction(user, "reassign_task");
    const helpersBefore = task.helper_ids ?? [];
    const newAssignee = patch.assignee_id === undefined ? task.assignee_id : patch.assignee_id;
    // The new list of participants: the one sent, or the old one; never the main person (who may have just changed).
    const helpersAfter = cleanHelpers(patch.helper_ids ?? helpersBefore, newAssignee);
    const helpersChanged = helpersAfter.length !== helpersBefore.length || helpersAfter.some((id, i) => id !== helpersBefore[i]);
    if (helpersChanged && patch.helper_ids !== undefined) requireAction(user, "reassign_task");
    if (patch.due !== undefined && (patch.due || undefined) !== task.due) requireAction(user, "change_due");
    // A task keeps a start day once it has one: it can move to another day, not be emptied.
    if (patch.start !== undefined && !patch.start && task.start) invalid("start", "اختر تاريخ البدء.", "Choose the start date.");
    const p = { ...patch };
    checkFields(project, { ...p, start: p.start ?? task.start, due: p.due ?? task.due });
    joinProject(project, p.assignee_id, user.id);
    for (const h of helpersAfter) joinProject(project, h, user.id);
    const changes: [keyof TaskPatch & keyof Task, TaskEvent["kind"]][] = [
      ["title", "title"],
      ["description", "description"],
      ["assignee_id", "assignee"],
      ["priority", "priority"],
      ["due", "due"],
      ["start", "start"],
      ["phase_id", "phase"],
    ];
    for (const [field, kind] of changes) {
      if (p[field] === undefined) continue;
      const before = task[field];
      const raw = field === "title" ? String(p.title).trim() : p[field];
      // null (unassigned) and "" (no due day) are stored as "nothing".
      const after = raw === null || raw === "" ? undefined : raw;
      if (before === after) continue;
      log({
        task_id: id,
        actor_id: user.id,
        kind,
        // Long texts are not copied into the history, only that they changed.
        from: kind === "description" ? undefined : before === undefined ? undefined : String(before),
        to: kind === "description" ? undefined : after === undefined ? undefined : String(after),
        note: kind === "due" ? p.due_note?.trim() || undefined : undefined,
      });
      (task as unknown as Record<string, unknown>)[field] = after;
      // The person the task is now on is told; so is the assignee when their due day changes.
      const about = { actor_id: user.id, project_id: project.id, task_id: id };
      if (kind === "assignee" && after !== undefined) notify([Number(after)], "task_assigned", { ...about, data: aboutTask(task, project) });
      if (kind === "due") notify(peopleOn(task), "task_due_changed", { ...about, data: { ...aboutTask(task, project), due: after === undefined ? undefined : String(after), note: p.due_note?.trim() || undefined } });
    }
    if (helpersChanged) {
      // One history line with the whole list before and after (ids, comma-separated); the new ones are told.
      log({ task_id: id, actor_id: user.id, kind: "helpers", from: helpersBefore.join(",") || undefined, to: helpersAfter.join(",") || undefined });
      task.helper_ids = helpersAfter.length ? helpersAfter : undefined;
      notify(helpersAfter.filter((h) => !helpersBefore.includes(h)), "task_assigned", { actor_id: user.id, project_id: project.id, task_id: id, data: aboutTask(task, project) });
    }
    if (p.sprint_id !== undefined && project.uses_sprints && (p.sprint_id ?? undefined) !== task.sprint_id) {
      // In or out of a sprint (the Scrum board's backlog), with a line in the history: the sprints' names.
      const name = (sid?: number) => data().sprints.find((s) => s.id === sid)?.name;
      const sprintOfTask = data().sprints.find((s) => s.id === task.sprint_id);
      if (sprintOfTask?.closed_at) invalid("sprint_id", "المهمة في دورة منتهية ولا تُنقل منها.", "The task is in an ended sprint and stays there.");
      log({ task_id: id, actor_id: user.id, kind: "sprint", from: name(task.sprint_id), to: name(p.sprint_id ?? undefined) });
      task.sprint_id = p.sprint_id ?? undefined;
    }
    touch(task);
    commit();
    return wait(task);
  },

  async moveTask(id, move) {
    const user = currentUser();
    const { task, project } = taskFor(user, id);
    // A cancelled status takes its reason in `cancel_reason`, a blocked one in `blocked_reason`.
    const cancelling = statusOf(project, move.status)?.tone === "cancelled";
    const field = cancelling ? "cancel_reason" : "blocked_reason";
    const reason = (cancelling ? move.cancel_reason : move.blocked_reason)?.trim();
    if (reason && reason.length > LIMITS.reason) return invalid(field, "السبب أطول من المسموح.", "The reason is too long.");
    const plan = planMove(user, project, task, move.status, reason);
    if (plan === "forbidden") return fail(403, "FORBIDDEN", "لا يحق لك تغيير حالة هذه المهمة.", "You can't change this task's status.");
    if (plan === "unknown") return invalid("status", "حالة غير معروفة في هذا المشروع.", "Unknown status for this project.");
    if (plan === "managers_only") return fail(403, "FORBIDDEN", "إلغاء المهمة أو إرجاعها لقائد الفريق ومدير القسم.", "Only a team leader or the department manager cancels a task or brings it back.");
    if (plan === "needs_reason")
      return cancelling
        ? invalid("cancel_reason", "اكتب سبب إلغاء المهمة.", "Write why the task is cancelled.")
        : invalid("blocked_reason", "اكتب سبب توقف المهمة.", "Write why the task is blocked.");
    if (plan === "same") return wait({ task, outcome: "moved" as const });
    if (statusOf(project, move.status)?.tone === "done") mustNotWait(project, task);

    if (plan === "request_approval") {
      task.approval = { state: "pending", from: task.status, to: move.status, requested_by: user.id, requested_at: nowIso() };
      log({ task_id: id, actor_id: user.id, kind: "approval_requested", from: task.status, to: move.status });
      notify(approversOf(project), "approval_requested", { actor_id: user.id, project_id: project.id, task_id: id, data: aboutTask(task, project) });
      touch(task);
      commit();
      return wait({ task, outcome: "approval_requested" as const });
    }

    const from = task.status;
    const target = statusOf(project, move.status)!;
    const leavingBlocked = statusOf(project, from)?.tone === "blocked";
    task.status = move.status;
    if (target.tone === "blocked") {
      task.blocked_reason = reason;
      log({ task_id: id, actor_id: user.id, kind: "blocked", from, to: move.status, note: reason });
    } else {
      task.blocked_reason = undefined;
      // A cancel keeps its reason on the task and in its history line; bringing it back clears it.
      log({ task_id: id, actor_id: user.id, kind: leavingBlocked ? "unblocked" : "status", from, to: move.status, ...(cancelling ? { note: reason } : {}) });
    }
    task.cancel_reason = cancelling ? reason : undefined;
    // Stamped after the history line, so "moved at" is never earlier than the move it records.
    task.moved_at = nowIso();
    task.moved_by = user.id;
    if (target.tone === "done") {
      // Someone who may approve moved it to done: that is the approval (a pending request is answered too).
      task.approval = {
        state: "approved",
        from: task.approval?.state === "pending" ? task.approval.from : from,
        to: move.status,
        requested_by: task.approval?.state === "pending" ? task.approval.requested_by : user.id,
        requested_at: task.approval?.state === "pending" ? task.approval.requested_at : nowIso(),
        decided_by: user.id,
        decided_at: nowIso(),
      };
      log({ task_id: id, actor_id: user.id, kind: "approved", from, to: move.status });
    } else if (task.approval?.state === "pending") {
      // Moved elsewhere while waiting: the request is no longer current.
      task.approval = undefined;
    }
    const about = { actor_id: user.id, project_id: project.id, task_id: id };
    notify([...peopleOn(task), project.pm_id], "task_status", { ...about, data: { ...aboutTask(task, project), status: target.name, status_en: target.name_en, note: reason } });
    if (target.tone === "done") {
      freeWaiting(project, task, user.id);
      notifyWatchers(project, task, "watch_task_done", user.id);
    }
    // Done by someone who may approve, while a request was waiting: the person who asked hears it was approved.
    if (target.tone === "done" && task.approval?.requested_by !== user.id) {
      notify([task.approval?.requested_by], "approval_decided", { ...about, data: { ...aboutTask(task, project), decision: "approved" } });
    }
    touch(task);
    commit();
    return wait({ task, outcome: "moved" as const });
  },

  async setDependencies(id, dependsOn) {
    const user = currentUser();
    const { task, project } = taskFor(user, id);
    if (!canEditTask(user, project, task)) return fail(403, "FORBIDDEN", "يحدد ما تنتظره المهمة مديرُ المشروع وقادة الفرق ومن أنشأها.", "Only the department manager, team leaders and the task's maker set what a task waits for.");
    const all = data().tasks.filter((t) => t.project_id === project.id);
    const next = [...new Set(dependsOn)];
    if (next.length > LIMITS.dependencies) invalid("depends_on", `مهمة واحدة تنتظر ${LIMITS.dependencies} مهام على الأكثر.`, `A task can wait for at most ${LIMITS.dependencies} tasks.`);
    if (next.includes(id)) invalid("depends_on", "لا تنتظر المهمة نفسها.", "A task can't wait for itself.");
    if (next.some((d) => !all.some((t) => t.id === d))) invalid("depends_on", "كل المهام يجب أن تكون من المشروع نفسه.", "Every task must be in the same project.");
    if (makesLoop(id, next, all)) invalid("depends_on", "هذا يصنع حلقة: مهمة تنتظر أخرى تنتظرها.", "This makes a loop: tasks waiting for each other.");
    const before = new Set(task.depends_on ?? []);
    const code = (tid: number) => all.find((t) => t.id === tid)?.code;
    for (const d of next) if (!before.has(d)) log({ task_id: id, actor_id: user.id, kind: "dependency_added", to: code(d) });
    for (const d of before) if (!next.includes(d)) log({ task_id: id, actor_id: user.id, kind: "dependency_removed", from: code(d) });
    task.depends_on = next;
    touch(task);
    commit();
    return wait(task);
  },

  async decideCompletion(id, decision) {
    const user = currentUser();
    const { task, project } = taskFor(user, id);
    if (!canApprove(user, project)) return fail(403, "FORBIDDEN", "لا يحق لك اعتماد إكمال المهام.", "You can't approve tasks.");
    const a = task.approval;
    if (a?.state !== "pending") return fail(409, "BAD_STATE", "لا يوجد طلب اعتماد لهذه المهمة.", "This task has no approval request.");
    const note = decision.note?.trim();
    if (!decision.approve && !note) return invalid("note", "اكتب سبب الإرجاع ليعرف المسؤول ما المطلوب.", "Write why, so the assignee knows what to fix.");
    if (note && note.length > LIMITS.reason) return invalid("note", "الملاحظة أطول من المسموح.", "The note is too long.");
    a.decided_by = user.id;
    a.decided_at = nowIso();
    a.note = note || undefined;
    if (decision.approve) {
      mustNotWait(project, task);
      a.state = "approved";
      log({ task_id: id, actor_id: user.id, kind: "approved", from: task.status, to: a.to, note: a.note });
      task.status = a.to;
      task.moved_at = nowIso();
      task.moved_by = user.id;
      task.blocked_reason = undefined;
    } else {
      // Sent back: the task returns to where it was asked from (the brief: back to review or testing).
      a.state = "rejected";
      log({ task_id: id, actor_id: user.id, kind: "rejected", from: a.to, to: a.from, note });
      task.status = a.from;
      task.moved_at = nowIso();
      task.moved_by = user.id;
    }
    if (decision.approve) {
      freeWaiting(project, task, user.id);
      notifyWatchers(project, task, "watch_task_done", user.id);
    }
    notify([a.requested_by], "approval_decided", {
      actor_id: user.id, project_id: project.id, task_id: id,
      data: { ...aboutTask(task, project), decision: decision.approve ? "approved" : "rejected", note: a.note },
    });
    touch(task);
    commit();
    return wait(task);
  },

  async comments(taskId) {
    taskFor(currentUser(), taskId);
    // Each with its pictures and files, like the real server (19 December 2026).
    const files = data().attachments.filter((x) => x.owner_type === "comment");
    return wait(data().comments.filter((c) => c.task_id === taskId).map((c) => ({ ...c, attachments: files.filter((x) => x.owner_id === c.id) })));
  },

  async addComment(taskId, body, mentions, parentId) {
    const user = currentUser();
    const { task, project } = taskFor(user, taskId);
    if (!canComment(user, project)) return fail(403, "FORBIDDEN", "لا يحق لك التعليق على هذه المهمة.", "You can't comment on this task.");
    const text = body.trim();
    if (!text) return invalid("body", "اكتب التعليق أولاً.", "Write the comment first.");
    if (text.length > LIMITS.comment) return invalid("body", `التعليق أطول من ${LIMITS.comment} حرف.`, `The comment is longer than ${LIMITS.comment} letters.`);
    const db = data();
    // Only people who can see the task can be mentioned (the project's members and its PM), never the writer.
    const team = new Set([project.pm_id, ...project.member_ids]);
    const called = [...new Set(mentions ?? [])].filter((id) => team.has(id) && id !== user.id);
    // A reply answers a comment of the same task that is not itself a reply (one level).
    if (parentId !== undefined) {
      const parent = db.comments.find((c) => c.id === parentId && c.task_id === taskId);
      if (!parent || parent.parent_id !== undefined || parent.deleted) return invalid("parent_id", "لا يمكن الرد على هذا التعليق.", "You can't reply to this comment.");
    }
    const comment = { id: ++db.seq.comment, task_id: taskId, author_id: user.id, body: text, mentions: called.length ? called : undefined, created_at: nowIso(), ...(parentId !== undefined ? { parent_id: parentId } : {}) };
    // Who hears about a new comment (the client, 29 November 2026): the task's creator, its assignee, the project's
    // members and PM, and everyone who already commented. A person called with @ gets "task_mention" instead (once).
    const talking = db.comments.filter((c) => c.task_id === taskId).map((c) => c.author_id);
    db.comments.push(comment);
    log({ task_id: taskId, actor_id: user.id, kind: "comment" });
    const about = { actor_id: user.id, project_id: project.id, task_id: taskId, data: { ...aboutTask(task, project), note: text.slice(0, 120) } };
    notify(called, "task_mention", about);
    const hear = [...new Set([task.created_by, ...peopleOn(task), project.pm_id, ...project.member_ids, ...talking])].filter((id) => id !== undefined && !called.includes(id));
    notify(hear, "task_comment", about);
    touch(task);
    commit();
    return wait(comment);
  },

  async editComment(commentId, body, mentions) {
    const user = currentUser();
    const { comment, project } = ownComment(user, commentId);
    const text = body.trim();
    if (!text) return invalid("body", "اكتب التعليق أولاً.", "Write the comment first.");
    if (text.length > LIMITS.comment) return invalid("body", `التعليق أطول من ${LIMITS.comment} حرف.`, `The comment is longer than ${LIMITS.comment} letters.`);
    const team = new Set([project.pm_id, ...project.member_ids]);
    const called = [...new Set(mentions ?? [])].filter((id) => team.has(id) && id !== user.id);
    Object.assign(comment, { body: text, mentions: called.length ? called : undefined, edited_at: nowIso() });
    commit();
    return wait(comment);
  },

  async deleteComment(commentId) {
    const user = currentUser();
    const { comment } = ownComment(user, commentId);
    const db = data();
    // With replies it stays in place as "deleted"; without, it goes.
    if (db.comments.some((c) => c.parent_id === comment.id)) Object.assign(comment, { body: "", mentions: undefined, deleted: true });
    else db.comments = db.comments.filter((c) => c.id !== comment.id);
    // Its pictures and files go with it, also when it stays as "deleted" for its replies.
    db.attachments = db.attachments.filter((a) => !(a.owner_type === "comment" && a.owner_id === comment.id));
    commit();
    return wait(undefined);
  },

  async history(taskId) {
    taskFor(currentUser(), taskId);
    return wait(data().events.filter((e) => e.task_id === taskId));
  },
};

/**
 * A comment its writer may still change: theirs, on a task they can see, not deleted, and within the hour after it
 * was written (shared/lib/edit-window.ts). 404 for one they can't see; 403 for someone else's or after the hour.
 */
function ownComment(user: User, commentId: number) {
  const comment = data().comments.find((c) => c.id === commentId);
  if (!comment || comment.deleted) return fail(404, "NOT_FOUND", "لم يُعثر على التعليق.", "Comment not found.");
  const { project } = taskFor(user, comment.task_id);
  if (comment.author_id !== user.id) return fail(403, "FORBIDDEN", "يعدّل التعليق أو يحذفه كاتبه فقط.", "Only its writer edits or deletes a comment.");
  if (!withinEditWindow(comment.created_at)) return fail(403, "FORBIDDEN", `مضت أكثر من ${EDIT_WINDOW_MINUTES} دقيقة على كتابته: لم يعد يمكن تعديله أو حذفه.`, `More than ${EDIT_WINDOW_MINUTES} minutes have passed: it can't be changed or deleted any more.`);
  return { comment, project };
}

/** A task that still waits for unfinished tasks can't be done (409, naming them). */
function mustNotWait(project: Project, task: Task) {
  const open = openDependencies(project, task, data().tasks);
  if (open.length) {
    const codes = open.map((t) => t.code).join("، ");
    fail(409, "BAD_STATE", `المهمة تنتظر: ${codes}. أنجزها أولاً.`, `The task is waiting for: ${open.map((t) => t.code).join(", ")}. Finish them first.`);
  }
}

/** `done` was just finished: the people whose tasks waited only for it (now) hear they can go on. */
function freeWaiting(project: Project, done: Task, actorId: number) {
  for (const t of waitingOn(done, data().tasks)) {
    if (openDependencies(project, t, data().tasks).length) continue;
    notify(peopleOn(t), "dependency_done", { actor_id: actorId, project_id: project.id, task_id: t.id, data: { ...aboutTask(t, project), note: done.code } });
  }
}
