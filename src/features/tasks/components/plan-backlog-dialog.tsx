import type { Project, Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Dialog } from "@/shared/ui";
import type { Task } from "../types";
import { Backlog } from "./backlog";

/** The tasks in no sprint, each with the choice of the sprint it goes into: the backlog's list in a small window. */
export function PlanBacklogDialog({ project, sprints, tasks, users, onClose }: { project: Project; sprints: Sprint[]; tasks: Task[]; users: User[]; onClose: () => void }) {
  const { tr } = useFmt();
  const user = useUser();
  return (
    <Dialog open onClose={onClose} title={tr("توزيع المهام على الدورات", "Put the tasks into sprints")} className="max-w-md">
      {/* What is saved loads the open screens again by itself. */}
      <Backlog project={project} sprints={sprints} tasks={tasks} users={users} user={user} reload={() => {}} compact />
    </Dialog>
  );
}
