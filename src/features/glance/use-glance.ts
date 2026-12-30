import { announcementsApi } from "@/features/announcements";
import { authApi } from "@/features/auth";
import { monitoringApi } from "@/features/monitoring";
import { canSeeOverview, firstDay, overviewApi } from "@/features/overview";
import { projectsApi } from "@/features/projects";
import { canSeeReports, reportsApi } from "@/features/reports";
import { tasksApi } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { navFor } from "@/shared/lib/access";
import { useLoad } from "@/shared/lib/use-load";

const none = () => null;
/** Whose job has the page "My tasks". */
export const hasTasks = (user: Pick<User, "role">) => navFor(user.role).some((n) => n.key === "my-tasks");

/**
 * Everything the tiles say, each part only for who may see it. The projects and my own tasks have to come; the rest may
 * fail alone, and then only its tile is not there.
 */
export function useGlance(user: User) {
  return useLoad(async () => {
    const [projects, tasks, users, news, numbers, week, notes] = await Promise.all([
      projectsApi.projects(),
      hasTasks(user) ? tasksApi.myTasks() : null,
      authApi.users().catch(none),
      announcementsApi.announcements().catch(none),
      canSeeReports(user) ? reportsApi.overview().catch(none) : null,
      canSeeOverview(user) ? overviewApi.since(firstDay()).catch(none) : null,
      user.role === "ceo" ? monitoringApi.inbox().catch(none) : user.role === "monitor" ? monitoringApi.notes().catch(none) : null,
    ]);
    // A completed project shows nowhere but in its own list (the client, 30 November 2026).
    const open = projects.filter((p) => p.state !== "done");
    return { projects: open, tasks: tasks?.filter((t) => projects.find((p) => p.id === t.project_id)?.state !== "done") ?? null, users: users ?? [], news, numbers, week, notes };
  }, [user.id]);
}
export type GlanceData = NonNullable<ReturnType<typeof useGlance>["data"]>;
