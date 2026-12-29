import { useMemo, useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";
import { Choices } from "@/shared/ui";
import type { BoardShow } from "@/shared/lib/board-link";
import { fitsShow, isOneStatus } from "../board-filter";
import { useMoveTask } from "../hooks/use-move-task";
import type { SortKey } from "../task-sort";
import type { Task } from "../types";
import { LIST_GROUPS, TaskList, type ListGroup } from "./task-list";
import { ShowSelect, SortTools } from "./task-order";

/** Every save loads the open screens again by itself (shared/lib/use-load.ts). */
const nothing = () => {};

const NAMES: Record<ListGroup, [string, string]> = { status: ["حسب الحالة", "By status"], person: ["حسب الشخص", "By person"], phase: ["حسب المرحلة", "By phase"] };

/** The tasks as a list to change several at once, without the board round it (its node on the Nodes map). `allTasks`: the whole project's, when `tasks` are only one track's. */
export function ProjectTaskList({ project, tasks, allTasks = tasks, users }: { project: Project; tasks: Task[]; allTasks?: Task[]; users: User[] }) {
  const { tr } = useFmt();
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project);
  const [group, setGroup] = useState<ListGroup>("status");
  const [show, setShow] = useState<BoardShow>("");
  const [sort, setSort] = useState<SortKey>("");
  const day = today();
  const shown = useMemo(() => tasks.filter((t) => fitsShow(project, t, show, day)), [project, tasks, show, day]);
  const groups = LIST_GROUPS.filter((g) => g !== "phase" || project.phases.length > 0);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{tr("حدّد المهام من المربعات، ثم انقلها أو غيّر أولويتها أو أسندها كلها معاً.", "Tick the tasks, then move them, change their priority or give them to someone, all together.")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Choices label={tr("جمّع المهام", "Group the tasks")} items={groups.map((key) => ({ key, label: tr(...NAMES[key]) }))} value={group} onChange={setGroup} />
        <ShowSelect project={project} tasks={tasks} today={day} value={show} onChange={setShow} />
        <SortTools value={sort} onChange={setSort} />
      </div>
      <TaskList project={project} tasks={shown} allTasks={allTasks} users={users} user={user} today={day} group={group} sort={sort} oneStatus={isOneStatus(show)} onMove={move} onChanged={nothing} />
      {dialog}
    </div>
  );
}
