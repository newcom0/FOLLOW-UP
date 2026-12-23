import type { User } from "@/shared/api/types";
import { useLoad } from "@/shared/lib/use-load";
import { ErrorBox, Skeleton } from "@/shared/ui";
import { projectsApi } from "../api";
import type { Project, Sprint } from "../types";
import { DetailsTab } from "./settings/details-tab";
import { MembersTab } from "./settings/members-tab";
import { PhasesTab } from "./settings/phases-tab";
import { ProjectHistory } from "./settings/project-history";
import { SprintsTab } from "./settings/sprints-tab";
import { StatusesTab } from "./settings/statuses-tab";

/** The parts of a project's settings that are this feature's own (GitHub's is in the github feature). */
export const SETTINGS_PARTS = ["details", "members", "statuses", "phases", "sprints", "history"] as const;
export type SettingsPartKey = (typeof SETTINGS_PARTS)[number];

/** One part of the project's settings by itself (a node of the Nodes map), the same form as its tab on the settings page. */
export function SettingsPart({ part, project, user, users, sprints }: { part: SettingsPartKey; project: Project; user: User; users: User[]; sprints: Sprint[] }) {
  // Each form starts again from the saved data when that data changes.
  const keyOf = (of: unknown) => JSON.stringify(of);
  if (part === "details") return <DetailsTab key={keyOf(project)} project={project} user={user} people={users} />;
  if (part === "members") return <MembersTab key={keyOf(project.member_ids)} project={project} people={users} />;
  if (part === "statuses") return <StatusesTab key={keyOf(project.statuses)} project={project} />;
  if (part === "phases") return <PhasesTab key={keyOf(project.phases)} project={project} />;
  if (part === "sprints") return <SprintsTab project={project} sprints={sprints} />;
  return <History id={project.id} users={users} />;
}

function History({ id, users }: { id: number; users: User[] }) {
  const load = useLoad(() => projectsApi.history(id), [id]);
  if (load.state.status === "loading") return <Skeleton className="h-40" />;
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  return <ProjectHistory events={load.state.data} people={new Map(users.map((u) => [u.id, u]))} />;
}
