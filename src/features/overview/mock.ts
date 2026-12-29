// The demo backend for the overview: read out of the histories that the tasks, the projects and the bugs keep. Only the
// demo build loads it (see ./api.ts).
import { countTasks, keysOfTone } from "@/features/projects";
import { getDb } from "@/mock/db";
import { currentUser, fail, wait } from "@/mock/helpers";
import { today } from "@/shared/lib/utils";
import type { OverviewApi } from "./api";
import { canSeeOverview } from "./rules";
import type { Happening } from "./types";

export const overviewMock: OverviewApi = {
  async since(day) {
    if (!canSeeOverview(currentUser())) return fail(403, "FORBIDDEN", "النظرة العامة للمدير التنفيذي والمتابعة ومسؤول النظام.", "The overview is for the CEO, monitoring and the system admin.");
    const db = getDb();
    // The demo's work of today has fixed hours: early in the morning some of it has not happened yet.
    const now = new Date().toISOString();
    const later = (e: { at: string }) => today(0, new Date(e.at)) >= day && e.at <= now;
    const projects = new Map(db.projects.map((p) => [p.id, p]));
    const tasks = new Map(db.tasks.map((t) => [t.id, t]));
    const bugs = new Map(db.bugs.map((b) => [b.id, b]));
    // A history can outlive what it is about (a deleted task): then there is nothing to open, so it is left out.
    const happenings: Happening[] = [
      ...db.events.filter(later).flatMap((event): Happening[] => {
        const t = tasks.get(event.task_id);
        return t ? [{ on: "task", event, at: event.at, actor_id: event.actor_id, project_id: t.project_id, item: { id: t.id, code: t.code, title: t.title } }] : [];
      }),
      ...db.project_events.filter(later).flatMap((event): Happening[] => {
        const p = projects.get(event.project_id);
        return p ? [{ on: "project", event, at: event.at, actor_id: event.actor_id, project_id: p.id, item: { id: p.id, title: p.name, title_en: p.name_en } }] : [];
      }),
      ...db.bug_events.filter(later).flatMap((event): Happening[] => {
        const b = bugs.get(event.bug_id);
        return b ? [{ on: "bug", event, at: event.at, actor_id: event.actor_id, project_id: b.project_id, item: { id: b.id, code: b.code, title: b.title } }] : [];
      }),
    ].sort((a, b) => b.at.localeCompare(a.at));
    return wait({
      happenings,
      projects: db.projects.map((p) => {
        const c = countTasks(p, db.tasks.filter((t) => t.project_id === p.id), today());
        return { id: p.id, name: p.name, name_en: p.name_en, state: p.state, statuses: p.statuses, phases: p.phases, done: c.done, total: c.total, late: c.late };
      }),
      doing: db.tasks
        .filter((t) => {
          const p = projects.get(t.project_id);
          return p && p.state !== "done" && keysOfTone(p, "progress").has(t.status);
        })
        .map(({ id, code, title, project_id, assignee_id, helper_ids, status, due }) => ({ id, code, title, project_id, assignee_id, helper_ids, status, due })),
    });
  },
};
