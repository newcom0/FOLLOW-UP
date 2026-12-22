import { ArrowRight, LayoutGrid, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { authApi } from "@/features/auth";
import { PROJECT_STATE, projectsApi } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { useDesign } from "@/shared/lib/design";
import { useUser } from "@/shared/lib/session";
import { useQueryParam } from "@/shared/lib/query-param";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { Button, ButtonLink, ErrorBox, LoadingBlock, Pill, Skeleton } from "@/shared/ui";
import { tasksApi } from "../api";
import { useMoveTask } from "../hooks/use-move-task";
import { NO_EPIC } from "../epics";
import { canAddTasks, canManageEpics } from "../rules";
import type { PressSpot, Project, Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import type { Epic, Subtask, Task } from "../types";
import { EpicForm } from "./epic-form";
import { EpicSky } from "./epic-sky";
import { EpicStage } from "./epic-stage";
import type { ListGroup } from "./task-list";
import { inTrack, TrackChips, trackOfChip } from "./track-chips";
import { TaskForm } from "./task-form";
import { TaskOrbit } from "./task-orbit";

/**
 * A project opened from the projects' galaxy (Yasser, 19 December 2026: "when I press on a project, don't open it up,
 * make it like I pressed on a planet, but open this orb and tasks… and a button that takes us to the old task system").
 * Its orbit grows out of the pressed card, on the same page: the orb, the groups, the tasks and the panel, with the same moves, rules and new-task window as the project
 * page. "The full task system" opens the project page on its board (the sprints, the backlog, the timeline, files,
 * chat, settings...).
 */
export function ProjectOrbitStage({ id, from, onClose }: { id: number; from?: PressSpot; onClose: () => void }) {
  const { tr } = useFmt();
  // The tracks and sub-tasks are new (19 December 2026): a server that doesn't keep them yet gives null, and the
  // project then opens on its status groups as before.
  const load = useLoad(
    () =>
      Promise.all([
        projectsApi.project(id),
        tasksApi.tasks(id),
        authApi.users(),
        projectsApi.sprints(id),
        tasksApi.epics(id).catch(() => null),
        tasksApi.projectSubtasks(id).catch(() => null),
      ]),
    [id],
  );

  // It opens at its top, wherever the list was scrolled to. In the planets design the galaxy dives into the pressed
  // small planet while the project is open, and comes back out when it closes (styles: html[data-gx-dive]).
  const planets = useDesign() === "planets";
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
    if (!planets) return;
    const root = document.documentElement;
    root.style.setProperty("--gx-zx", from ? `${Math.round(from.x)}px` : "50%");
    root.style.setProperty("--gx-zy", from ? `${Math.round(from.y)}px` : "40%");
    root.setAttribute("data-gx-dive", "");
    return () => root.removeAttribute("data-gx-dive");
  }, [from, planets]);

  // The galaxy map opened over the project (its planet at the top): the project closes, so the map shows every planet
  // instead of staying dived into this one (Yasser, 19 December 2026: "it takes me nowhere, like it freezes").
  useEffect(() => {
    const root = document.documentElement;
    const watch = new MutationObserver(() => {
      if (root.dataset.galaxyMap === "open") onClose();
    });
    watch.observe(root, { attributes: true, attributeFilter: ["data-galaxy-map"] });
    return () => watch.disconnect();
  }, [onClose]);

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
  const [project, tasks, users, sprints, epics, subtasks] = load.state.data;
  return <Stage project={project} tasks={tasks} users={users} sprints={sprints} epics={epics} subtasks={subtasks} reload={load.reload} back={back} from={from} />;
}

function Stage({
  project,
  tasks,
  users,
  sprints,
  epics,
  subtasks,
  reload,
  back,
  from,
}: {
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  /** null: the server doesn't keep tracks yet. */
  epics: Epic[] | null;
  subtasks: Subtask[] | null;
  reload: () => void;
  back: React.ReactNode;
  from?: PressSpot;
}) {
  const { tr, lang } = useFmt();
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project, reload);
  // What the project shows: its tracks (the first level, when the server keeps them) or its tasks grouped.
  const [group, setGroup] = useState<"epics" | ListGroup>(epics ? "epics" : "status");
  // The track entered, in the address (?track=3; 0 = the tasks in none), so the back arrow comes out of it.
  const trackKeys = ["", String(NO_EPIC), ...(epics ?? []).map((e) => String(e.id))];
  const [track, setTrack] = useQueryParam("track", "", trackKeys);
  const [adding, setAdding] = useState(false);
  // The task opened whole in the edit window from a track (every field: title, people, dates, phase, track…).
  const [editing, setEditing] = useState<Task | null>(null);
  // The status view shows one track's tasks, or all (Yasser, 19 December 2026: "pick a track then it shows the tasks").
  const [only, setOnly] = useState("");
  // The task the Status view opens on, when it comes from a track's task.
  const [statusStart, setStatusStart] = useState<Task | undefined>(undefined);
  const [newTitle, setNewTitle] = useState("");
  const [addEpic, setAddEpic] = useState<number | undefined>(undefined);
  const [epicForm, setEpicForm] = useState<{ epic?: Epic } | null>(null);
  const mayEpics = !!epics && canManageEpics(user, project);
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  const state = PROJECT_STATE[project.state];
  const mayAdd = canAddTasks(user, project);
  const add = (title: string, epicId?: number) => {
    setNewTitle(title);
    setAddEpic(epicId);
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

  const GROUP_LABEL: Record<"epics" | ListGroup, [string, string]> = { epics: ["المحاور", "Tracks"], status: ["الحالة", "Status"], person: ["الشخص", "Person"], phase: ["المرحلة", "Phase"] };
  // Two views here (Yasser, 19 December 2026: person and phase removed): the tracks and the status groups. The full
  // task system still groups by person and phase.
  const views: ("epics" | ListGroup)[] = epics ? ["epics", "status"] : ["status"];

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
            {views.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={group === g}
                onClick={() => {
                  setGroup(g);
                  setStatusStart(undefined);
                  if (track) setTrack("");
                }}
                className={cn(group === g && "is-on")}
              >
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

      {group === "epics" && epics ? (
        track ? (
          <EpicStage
            key={`stage-${track}`}
            epicKey={Number(track)}
            epics={epics}
            project={project}
            tasks={tasks}
            subtasks={subtasks}
            users={users}
            user={user}
            today={todayIso()}
            onBack={() => setTrack("")}
            onEdit={mayEpics ? (epic) => setEpicForm({ epic }) : undefined}
            onAddTask={mayAdd ? (key) => add("", key === NO_EPIC ? undefined : key) : undefined}
            onEditTask={setEditing}
            onMove={move}
            onShowStatus={(t) => {
              setOnly(String(Number(track)));
              setStatusStart(t);
              setTrack("");
              setGroup("status");
            }}
            onChanged={reload}
          />
        ) : (
          <EpicSky project={project} epics={epics} tasks={tasks} users={users} today={todayIso()} onOpen={(key) => setTrack(String(key))} onAdd={mayEpics ? () => setEpicForm({}) : undefined} />
        )
      ) : (
        <>
          {epics && <TrackChips epics={epics} tasks={tasks} value={only} onChange={(v) => { setOnly(v); setStatusStart(undefined); }} />}
          <TaskOrbit
            key={`orbit-${only || "all"}-${statusStart?.id ?? ""}`}
            project={project}
            tasks={inTrack(tasks, epics, only)}
            allTasks={tasks}
            users={users}
            user={user}
            today={todayIso()}
            group={group === "epics" ? "status" : group}
            onMove={move}
            onAdd={mayAdd ? (title) => add(title, trackOfChip(only)) : undefined}
            start={statusStart}
          />
        </>
      )}

      {epicForm && epics && (
        <EpicForm
          key={`form-${epicForm.epic?.id ?? "new"}`}
          open
          onClose={() => setEpicForm(null)}
          onSaved={(saved) => {
            setEpicForm(null);
            if (!saved) setTrack("");
            reload();
          }}
          project={project}
          users={users}
          epic={epicForm.epic}
          count={epics.length}
        />
      )}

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
        epics={epics ?? undefined}
        epicId={addEpic}
      />
      {editing && (
        <TaskForm
          key={`edit-${editing.id}`}
          open
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
          project={project}
          members={users}
          sprints={sprints}
          task={editing}
          epics={epics ?? undefined}
        />
      )}
    </section>
  );
}
