import { Pencil } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { AttachmentsPanel } from "@/features/attachments";
import { authApi } from "@/features/auth";
import { GithubPanel } from "@/features/github";
import { canManageProject, lateDays, projectsApi, type Project, type Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { useRouteParam } from "@/shared/lib/route-param";
import { Button, CopyText, ErrorBox, Facts, Field, LoadingBlock, PriorityPill, Select, Skeleton, StatusPill } from "@/shared/ui";
import { tasksApi } from "../api";
import { ApprovalBanner } from "../components/approval-banner";
import { Comments } from "../components/comments";
import { Dependencies } from "../components/dependencies";
import { History } from "../components/history";
import { Subtasks } from "../components/subtasks";
import { useTaskFacts } from "../components/task-facts";
import { TaskForm } from "../components/task-form";
import { TaskWindow } from "../components/task-window";
import { useMoveTask } from "../hooks/use-move-task";
import { canApprove, canComment, canEditTask, canMoveTask, movedBy, statusOf } from "../rules";
import { ReasonNote } from "../components/reason-note";
import type { Epic, Subtask, Task, TaskComment, TaskEvent } from "../types";

interface Loaded {
  task: Task;
  project: Project;
  users: User[];
  sprints: Sprint[];
  comments: TaskComment[];
  history: TaskEvent[];
  /** Every task of the project (for dependencies). */
  projectTasks: Task[];
  /** Its sub-tasks and the project's tracks; null when the server doesn't keep them yet. */
  subtasks: Subtask[] | null;
  epics: Epic[] | null;
}

/** The bugs about the task: from the bugs feature through app/ (bugs build on tasks, so this feature can't import them). */
type BugsSlot = (o: { task: Task; project: Project }) => React.ReactNode;

/** One task: what it is, its status (with the brief's rules), the approval, the details, its bugs, comments and history. */
export function TaskPage({ bugs }: { bugs?: BugsSlot } = {}) {
  return <TaskDetails id={Number(useRouteParam("tasks"))} bugs={bugs} />;
}

/**
 * The same without the page's own path and title (`inWindow`): the window of the task's node on the Nodes map says them.
 * `comments`: opens at the comments, with the box to write one in sight; another number goes there again.
 */
export function TaskDetails({ id, bugs, inWindow, comments }: { id: number; bugs?: BugsSlot; inWindow?: boolean; comments?: number }) {
  const load = useLoad<Loaded>(async () => {
    // The task first: it says which project to load.
    const task = await tasksApi.task(id);
    const [project, users, sprints, comments, history, projectTasks, subtasks, epics] = await Promise.all([
      projectsApi.project(task.project_id),
      authApi.users(),
      projectsApi.sprints(task.project_id),
      tasksApi.comments(id),
      tasksApi.history(id),
      tasksApi.tasks(task.project_id),
      tasksApi.subtasks(id).catch(() => null),
      tasksApi.epics(task.project_id).catch(() => null),
    ]);
    return { task, project, users, sprints, comments, history, projectTasks, subtasks, epics };
  }, [id]);

  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="page-col flex flex-col gap-4">
        <Skeleton className="h-6 w-60" />
        <Skeleton className="h-10 w-full max-w-xl" />
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </LoadingBlock>
    );
  }
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  return <TaskView {...load.state.data} reload={load.reload} bugs={bugs} inWindow={inWindow} toComments={comments} />;
}

/** What the task's window is made of (components/task-window.tsx): the task, and the parts it shares with its page. */
export interface TaskParts extends Omit<Loaded, "projectTasks"> {
  user: User;
  people: Map<number, User>;
  /** How many days late. */
  late: number;
  reload: () => void;
  toComments: number;
  parts: {
    /** What must be read first: it waits for a decision, why it stopped. */
    notices: React.ReactNode;
    /** The choice of its status, for who may move it. */
    status: React.ReactNode;
    /** What it waits for, and its bugs. */
    links: React.ReactNode;
    comments: React.ReactNode;
    log: React.ReactNode;
    /** May write a comment or add a file. */
    mayWrite: boolean;
    onEdit?: () => void;
  };
}

function TaskView({ task, project, users, sprints, comments, history, projectTasks, subtasks, epics, reload, bugs, inWindow, toComments = 0 }: Loaded & { reload: () => void; bugs?: BugsSlot; inWindow?: boolean; toComments?: number }) {
  const { tr, lang, due } = useFmt();
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project, reload);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"comments" | "history">("comments");

  const people = new Map(users.map((u) => [u.id, u]));
  const status = statusOf(project, task.status);
  const late = lateDays(project, task, todayIso());
  const projectName = lang === "en" && project.name_en ? project.name_en : project.name;
  usePageTitle(task.title);
  const mayEdit = canEditTask(user, project, task);
  const mayApprove = canApprove(user, project);
  /** "Last moved" opens the log, in view. */
  const showLog = () => {
    setTab("history");
    requestAnimationFrame(() => document.getElementById("task-log")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const facts = useTaskFacts({ task, project, people, sprints, epics, late: late > 0, onLog: showLog });

  const notices = (
    <>
      <ApprovalBanner task={task} people={people} canDecide={mayApprove} onDone={reload} />
      {/* Pressing the reason opens it whole, as its writer (who moved it here) typed it (21 December 2026). */}
      {task.blocked_reason && <ReasonNote kind="blocked" text={task.blocked_reason} code={task.code} by={people.get(movedBy(task) ?? -1)} at={task.moved_at} />}
      {task.cancel_reason && status?.tone === "cancelled" && <ReasonNote kind="cancelled" text={task.cancel_reason} code={task.code} by={people.get(movedBy(task) ?? -1)} at={task.moved_at} />}
    </>
  );
  const statusField = canMoveTask(user, project, task) && (
    <Field
      label={tr("الحالة", "Status")}
      htmlFor="task-status"
      hint={
        // The person it is given to finishes it straight away (15 December 2026); a participant still asks.
        !mayApprove && task.assignee_id !== user.id && project.statuses.some((s) => s.tone === "done")
          ? tr("اختيار حالة الإكمال يرسل طلب اعتماد إلى مدير القسم.", "Choosing a done status sends it for approval.")
          : undefined
      }
    >
      <Select id="task-status" value={task.status} onChange={(e) => move(task, e.target.value)}>
        {project.statuses.map((s) => (
          <option key={s.key} value={s.key}>
            {lang === "en" ? s.name_en : s.name}
          </option>
        ))}
      </Select>
    </Field>
  );
  // Dependencies and bugs: a full-width box when there is something, else only their "add" buttons, side by side in one
  // row (TSK-1185); nothing at all when there is nothing and nothing to add.
  const links = (
    <>
      <Dependencies task={task} project={project} tasks={projectTasks} canEdit={mayEdit} onSaved={reload} />
      {bugs?.({ task, project })}
    </>
  );
  const commentsPart = (
    <Comments
      key={task.id}
      taskId={task.id}
      comments={comments}
      people={people}
      me={user.id}
      mentionable={[project.pm_id, ...project.member_ids].flatMap((id) => people.get(id) ?? []).filter((u, i, all) => u.active && all.findIndex((x) => x.id === u.id) === i)}
      canWrite={canComment(user, project)}
      onAdded={reload}
    />
  );
  const log = <History events={history} project={project} people={people} tasks={projectTasks} sprints={sprints} />;
  const windows = (
    <>
      {dialog}
      <TaskForm
        open={editing}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          reload();
        }}
        project={project}
        members={users}
        sprints={sprints}
        task={task}
        epics={epics ?? undefined}
      />
    </>
  );

  if (inWindow)
    return (
      <>
        <TaskWindow
          {...{ task, project, user, users, people, sprints, comments, history, subtasks, epics, late, reload, toComments }}
          parts={{ notices, status: statusField, links, comments: commentsPart, log, mayWrite: canComment(user, project), onEdit: mayEdit ? () => setEditing(true) : undefined }}
        />
        {windows}
      </>
    );

  return (
    <div className="page-col flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <nav aria-label={tr("مسار الصفحة", "Breadcrumb")} className="text-[13px] text-muted">
          <Link href="/" className="hover:text-text hover:underline">
            {tr("المشاريع", "Projects")}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={`/projects/${project.id}`} className="hover:text-text hover:underline">
            {projectName}
          </Link>
          <span aria-hidden="true"> / </span>
          <CopyText value={task.code} dir="ltr" />
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="max-w-3xl text-2xl leading-snug font-semibold">{task.title}</h1>
          {mayEdit && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil size={15} aria-hidden="true" />
              {tr("تعديل", "Edit")}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status && <StatusPill status={status} />}
          <PriorityPill priority={task.priority} />
          {late > 0 && <span className="text-[13px] font-medium text-danger">{due(-late)}</span>}
        </div>
      </div>

      {notices}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="desc-title" className="rounded-xl border border-line bg-card p-4">
            <h2 id="desc-title" className="mb-2 text-sm font-semibold text-muted">
              {tr("الوصف والمطلوب", "Description")}
            </h2>
            {task.description ? (
              <p dir="auto" className="leading-relaxed whitespace-pre-wrap select-text">{task.description}</p>
            ) : (
              <p className="text-sm text-faint">{tr("لا يوجد وصف.", "No description.")}</p>
            )}
          </section>

          {subtasks && (
            <div className="rounded-xl border border-line bg-card p-4">
              <Subtasks task={task} project={project} user={user} users={users} list={subtasks} onChanged={reload} />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-5 empty:hidden [&>section]:basis-full">{links}</div>

          <GithubPanel owner={{ type: "task", id: task.id }} />

          <section aria-labelledby="files-title" className="rounded-xl border border-line bg-card p-4">
            <h2 id="files-title" className="mb-3 text-sm font-semibold text-muted">
              {tr("المرفقات", "Attachments")}
            </h2>
            <AttachmentsPanel owner={{ type: "task", id: task.id }} canAdd={canComment(user, project)} canManage={canManageProject(user, project)} />
          </section>

          <section id="task-log" className="scroll-mt-24 rounded-xl border border-line bg-card">
            <div role="tablist" aria-label={tr("التعليقات والسجل", "Comments and log")} className="flex gap-6 border-b border-line px-4">
              {(["comments", "history"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`tab-${key}`}
                  aria-controls={`panel-${key}`}
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={cn("-mb-px border-b-2 py-3 text-sm", tab === key ? "border-accent font-semibold text-text" : "border-transparent text-muted hover:text-text")}
                >
                  {key === "comments" ? tr(`التعليقات (${comments.length})`, `Comments (${comments.length})`) : tr(`السجل (${history.length})`, `Log (${history.length})`)}
                </button>
              ))}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="p-4">
              {tab === "comments" ? commentsPart : log}
            </div>
          </section>
        </div>

        {/* On a phone the status and details come first (above the comments); on a computer they sit on the side. */}
        <aside aria-label={tr("تفاصيل المهمة", "Task details")} className="order-first flex flex-col gap-4 rounded-xl border border-line bg-card p-4 lg:order-none">
          {statusField}
          <Facts items={[...facts.who, ...facts.days, ...facts.place, ...facts.past]} />
        </aside>
      </div>

      {windows}
    </div>
  );
}
