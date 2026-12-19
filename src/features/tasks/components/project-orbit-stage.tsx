import { ArrowRight, LayoutGrid, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { authApi } from "@/features/auth";
import { PROJECT_STATE, projectsApi } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { Button, ButtonLink, ErrorBox, LoadingBlock, Pill, Skeleton, type MoonSpot } from "@/shared/ui";
import { tasksApi } from "../api";
import { useMoveTask } from "../hooks/use-move-task";
import { canAddTasks } from "../rules";
import type { Project, Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import type { Task } from "../types";
import { LIST_GROUPS, type ListGroup } from "./task-list";
import { TaskForm } from "./task-form";
import { TaskOrbit } from "./task-orbit";

/**
 * A project opened from the projects' galaxy (Yasser, 19 December 2026: "when I press on a project, don't open it up,
 * make it like I pressed on a planet, but open this orb and tasks… and a button that takes us to the old task system").
 * The galaxy zooms into the project's moon (styles: html[data-gx-dive]) and its orbit comes out of it, on the same
 * page: the orb, the groups, the tasks and the panel, with the same moves, rules and new-task window as the project
 * page. "The full task system" opens the project page on its board (the sprints, the backlog, the timeline, files,
 * chat, settings...).
 */
export function ProjectOrbitStage({ id, from, onClose }: { id: number; from?: MoonSpot; onClose: () => void }) {
  const { tr } = useFmt();
  const load = useLoad(() => Promise.all([projectsApi.project(id), tasksApi.tasks(id), authApi.users(), projectsApi.sprints(id)]), [id]);

  // The galaxy dives into the pressed moon while the project is open, and comes back out when it closes.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--gx-zx", from ? `${Math.round(from.x)}px` : "50%");
    root.style.setProperty("--gx-zy", from ? `${Math.round(from.y)}px` : "40%");
    root.setAttribute("data-gx-dive", "");
    window.scrollTo({ top: 0 });
    return () => root.removeAttribute("data-gx-dive");
  }, [from]);

  // Escape goes back to the projects, unless a window on top (the new task, a reason) takes it first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[role=dialog][aria-modal=true], dialog[open]")) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const back = (
    <button type="button" onClick={onClose} className="pos-back">
      <ArrowRight size={15} aria-hidden="true" className="ltr:rotate-180" />
      {tr("كل المشاريع", "All projects")}
    </button>
  );

  if (load.state.status === "loading")
    return (
      <section className="pos" aria-busy="true" aria-label={tr("المشروع", "The project")}>
        {back}
        <LoadingBlock className="flex flex-col gap-4">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-[480px] rounded-2xl" />
        </LoadingBlock>
      </section>
    );
  if (load.state.status === "error")
    return (
      <section className="pos" aria-label={tr("المشروع", "The project")}>
        {back}
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      </section>
    );
  const [project, tasks, users, sprints] = load.state.data;
  return <Stage project={project} tasks={tasks} users={users} sprints={sprints} reload={load.reload} back={back} from={from} />;
}

function Stage({
  project,
  tasks,
  users,
  sprints,
  reload,
  back,
  from,
}: {
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  reload: () => void;
  back: React.ReactNode;
  from?: MoonSpot;
}) {
  const { tr, lang } = useFmt();
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project, reload);
  const [group, setGroup] = useState<ListGroup>("status");
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  const state = PROJECT_STATE[project.state];
  const mayAdd = canAddTasks(user, project);
  const add = (title: string) => {
    setNewTitle(title);
    setAdding(true);
  };

  // The orbit grows out of the pressed moon: its scale starts from that point on the screen.
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !from) return;
    const r = el.getBoundingClientRect();
    el.style.transformOrigin = `${Math.round(from.x - r.left)}px ${Math.round(from.y - r.top)}px`;
  }, [from]);
  // The heading takes the focus, so a keyboard or a screen reader starts in the project.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  const GROUP_LABEL: Record<ListGroup, [string, string]> = { status: ["الحالة", "Status"], person: ["الشخص", "Person"], phase: ["المرحلة", "Phase"] };

  return (
    <section ref={box} className="pos" aria-labelledby="pos-title">
      <header className="pos-head">
        <div className="pos-name">
          {back}
          <span className="pos-kicker">
            <span dir="ltr" className="num">
              {project.code}
            </span>
            <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
          </span>
          <h1 id="pos-title" ref={title} tabIndex={-1} dir="auto">
            {name}
          </h1>
        </div>
        <div className="pos-tools">
          <div role="group" aria-label={tr("جمّع المهام حسب", "Group the tasks by")} className="pos-seg">
            {LIST_GROUPS.map((g) => (
              <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={cn(group === g && "is-on")}>
                {tr(...GROUP_LABEL[g])}
              </button>
            ))}
          </div>
          <ButtonLink href={`/projects/${project.id}?view=${project.uses_sprints ? "sprint" : "all"}`} variant="secondary" pill size="sm">
            <LayoutGrid size={14} aria-hidden="true" />
            {tr("نظام المهام الكامل", "Full task system")}
          </ButtonLink>
          {mayAdd && (
            <Button pill size="sm" onClick={() => add("")}>
              <Plus size={15} aria-hidden="true" />
              {tr("مهمة جديدة", "New task")}
            </Button>
          )}
        </div>
      </header>

      <TaskOrbit
        project={project}
        tasks={tasks}
        allTasks={tasks}
        users={users}
        user={user}
        today={todayIso()}
        group={group}
        onMove={move}
        onAdd={mayAdd ? add : undefined}
      />

      {dialog}
      <TaskForm
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          reload();
        }}
        project={project}
        members={users}
        sprints={sprints}
        title={newTitle}
      />
    </section>
  );
}
