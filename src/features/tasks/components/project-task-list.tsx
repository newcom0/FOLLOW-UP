import { useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";
import { Choices } from "@/shared/ui";
import { useMoveTask } from "../hooks/use-move-task";
import type { Task } from "../types";
import { LIST_GROUPS, TaskList, type ListGroup } from "./task-list";

/** Every save loads the open screens again by itself (shared/lib/use-load.ts). */
const nothing = () => {};

const NAMES: Record<ListGroup, [string, string]> = { status: ["حسب الحالة", "By status"], person: ["حسب الشخص", "By person"], phase: ["حسب المرحلة", "By phase"] };

/** The tasks as a list to change several at once, without the board round it (its node on the Nodes map). `allTasks`: the whole project's, when `tasks` are only one track's. */
export function ProjectTaskList({ project, tasks, allTasks = tasks, users }: { project: Project; tasks: Task[]; allTasks?: Task[]; users: User[] }) {
  const { tr } = useFmt();
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project);
  const [group, setGroup] = useState<ListGroup>("status");
  const groups = LIST_GROUPS.filter((g) => g !== "phase" || project.phases.length > 0);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{tr("حدّد المهام من المربعات، ثم انقلها أو غيّر أولويتها أو أسندها كلها معاً.", "Tick the tasks, then move them, change their priority or give them to someone, all together.")}</p>
      <Choices label={tr("جمّع المهام", "Group the tasks")} items={groups.map((key) => ({ key, label: tr(...NAMES[key]) }))} value={group} onChange={setGroup} />
      <TaskList project={project} tasks={tasks} allTasks={allTasks} users={users} user={user} today={today()} group={group} onMove={move} onChanged={nothing} />
      {dialog}
    </div>
  );
}
