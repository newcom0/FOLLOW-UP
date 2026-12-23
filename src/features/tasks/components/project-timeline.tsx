import type { Project, Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";
import { useMoveTask } from "../hooks/use-move-task";
import type { Task } from "../types";
import { Timeline } from "./timeline";

/** Every save loads the open screens again by itself (shared/lib/use-load.ts). */
const nothing = () => {};

/** The project's timeline by itself, without the board round it (its node on the Nodes map): it fills its window, and only the calendar scrolls. */
export function ProjectTimeline({ project, tasks, users, sprints }: { project: Project; tasks: Task[]; users: User[]; sprints: Sprint[] }) {
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project);
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pt-1 pb-4">
      <Timeline project={project} tasks={tasks} users={users} sprints={sprints} user={user} today={today()} reload={nothing} onMove={move} fill />
      {dialog}
    </div>
  );
}
