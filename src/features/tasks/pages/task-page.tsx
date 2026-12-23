import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
import { Avatar, Button, ErrorBox, Field, LoadingBlock, PriorityPill, Select, Skeleton, StatusPill, PersonName, CopyText } from "@/shared/ui";
import { tasksApi } from "../api";
import { ApprovalBanner } from "../components/approval-banner";
import { Comments } from "../components/comments";
import { Dependencies } from "../components/dependencies";
import { History } from "../components/history";
import { Subtasks } from "../components/subtasks";
import { TaskForm } from "../components/task-form";
import { hasMoved, movedAt } from "../rules";
import { useMoveTask } from "../hooks/use-move-task";
import { canApprove, canComment, canEditTask, canMoveTask, movedBy, statusOf } from "../rules";
import { ReasonNote } from "../components/reason-note";
import type { Epic, Subtask, Task, TaskComment, TaskEvent } from "../types";
import { boardHref } from "@/shared/lib/board-link";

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

function TaskView({ task, project, users, sprints, comments, history, projectTasks, subtasks, epics, reload, bugs, inWindow, toComments = 0 }: Loaded & { reload: () => void; bugs?: BugsSlot; inWindow?: boolean; toComments?: number }) {
  const fmt = useFmt();
  const { tr, lang, day, due } = fmt;
  const user = useUser();
  const { move, dialog } = useMoveTask(user, project, reload);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  const [gone, setGone] = useState(toComments);
  if (gone !== toComments) {
    setGone(toComments);
    if (toComments) setTab("comments");
  }
  const all = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = all.current;
    if (!toComments || !el) return;
    const show = () => (el.querySelector("#comment-form") ?? el.querySelector("#task-log"))?.scrollIntoView({ block: "nearest" });
    // What stands above them (the files, the bugs) arrives a moment later and would push them away again.
    const grown = new ResizeObserver(show);
    grown.observe(el);
    const settled = setTimeout(() => grown.disconnect(), 1500);
    return () => {
      clearTimeout(settled);
      grown.disconnect();
    };
  }, [toComments]);

  const people = new Map(users.map((u) => [u.id, u]));
  const status = statusOf(project, task.status);
  const assignee = task.assignee_id ? people.get(task.assignee_id) : undefined;
  const helpers = (task.helper_ids ?? []).flatMap((id) => people.get(id) ?? []);
  const creator = task.created_by ? people.get(task.created_by) : undefined;
  const sprint = sprints.find((s) => s.id === task.sprint_id);
  const phase = project.phases.find((ph) => ph.id === task.phase_id);
  const today = todayIso();
  const late = lateDays(project, task, today);
  const projectName = lang === "en" && project.name_en ? project.name_en : project.name;
  usePageTitle(task.title);
  const edit = canEditTask(user, project, task) && (
    <Button variant="secondary" onClick={() => setEditing(true)}>
      <Pencil size={15} aria-hidden="true" />
      {tr("تعديل", "Edit")}
    </Button>
  );
  const mayMove = canMoveTask(user, project, task);
  const mayApprove = canApprove(user, project);
  /** "Last moved" opens the log, in view. */
  const showLog = () => {
    setTab("history");
    requestAnimationFrame(() => document.getElementById("task-log")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div ref={all} className="page-col flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {!inWindow && (
          <>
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
              {edit}
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {inWindow && <CopyText value={task.code} dir="ltr" className="rtl:flex-row-reverse" />}
          {status && <StatusPill status={status} />}
          <PriorityPill priority={task.priority} />
          {late > 0 && <span className="text-[13px] font-medium text-danger">{due(-late)}</span>}
          {inWindow && <span className="ms-auto">{edit}</span>}
        </div>
      </div>

      <ApprovalBanner task={task} people={people} canDecide={mayApprove} onDone={reload} />

      {/* Pressing the reason opens it whole, as its writer (who moved it here) typed it (21 December 2026). */}
      {task.blocked_reason && <ReasonNote kind="blocked" text={task.blocked_reason} code={task.code} by={people.get(movedBy(task) ?? -1)} at={task.moved_at} />}
      {task.cancel_reason && statusOf(project, task.status)?.tone === "cancelled" && <ReasonNote kind="cancelled" text={task.cancel_reason} code={task.code} by={people.get(movedBy(task) ?? -1)} at={task.moved_at} />}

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
              {epics && task.epic_id && epics.some((e) => e.id === task.epic_id) && (
                <p className="mb-3 text-xs text-muted">
                  {tr("المحور: ", "Track: ")}
                  <b className="text-text">{epics.find((e) => e.id === task.epic_id)!.title}</b>
                </p>
              )}
              <Subtasks task={task} project={project} user={user} users={users} list={subtasks} onChanged={reload} />
            </div>
          )}

          {/* Dependencies and bugs: a full-width box when there is something, else only their "add" buttons, side by side
              in one row (TSK-1185); nothing at all when there is nothing and nothing to add. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-5 empty:hidden [&>section]:basis-full">
            <Dependencies task={task} project={project} tasks={projectTasks} canEdit={canEditTask(user, project, task)} onSaved={reload} />
            {bugs?.({ task, project })}
          </div>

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
              {tab === "comments" ? (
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
              ) : (
                <History events={history} project={project} people={people} tasks={projectTasks} sprints={sprints} />
              )}
            </div>
          </section>
        </div>

        {/* On a phone the status and details come first (above the comments); on a computer they sit on the side. */}
        <aside aria-label={tr("تفاصيل المهمة", "Task details")} className="order-first flex flex-col gap-4 rounded-xl border border-line bg-card p-4 lg:order-none">
          {mayMove ? (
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
          ) : null}

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
            {/* Who made the task comes first, with their picture (Yasser, 21 December 2026). */}
            <dt className="text-muted">{tr("أنشأها", "Created by")}</dt>
            <dd className="flex items-center gap-2">
              {creator ? (
                <>
                  <Avatar user={creator} size="sm" /> <PersonName person={creator} projects={[project]} />
                </>
              ) : (
                "-"
              )}
            </dd>
            <dt className="text-muted">{tr("المسؤول", "Assignee")}</dt>
            <dd className="flex items-center gap-2">
              {assignee ? (
                <>
                  <Avatar user={assignee} size="sm" /> <PersonName person={assignee} projects={[project]} />
                </>
              ) : (
                <span className="text-faint">{tr("غير مُسندة", "Unassigned")}</span>
              )}
            </dd>
            {helpers.length > 0 && (
              <>
                <dt className="text-muted">{tr("المشاركون", "Participants")}</dt>
                <dd>
                  <ul aria-label={tr("المشاركون في المهمة", "The task's participants")} className="flex flex-wrap gap-x-4 gap-y-2">
                    {helpers.map((u) => (
                      <li key={u.id} className="flex items-center gap-2">
                        <Avatar user={u} size="sm" /> <PersonName person={u} projects={[project]} />
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
            <dt className="text-muted">{tr("المشروع", "Project")}</dt>
            <dd>
              <Link href={`/projects/${project.id}`} className="text-accent hover:underline">
                {projectName}
              </Link>
            </dd>
            {phase && (
              <>
                <dt className="text-muted">{tr("المرحلة", "Phase")}</dt>
                <dd>
                  <Link href={boardHref(project.id, { phase: phase.id })} className="hover:underline">
                    {phase.name}
                  </Link>
                </dd>
              </>
            )}
            {sprint && (
              <>
                <dt className="text-muted">{tr("الدورة", "Sprint")}</dt>
                <dd>
                  <Link href={boardHref(project.id, { sprint: sprint.id })} className="hover:underline">
                    {sprint.name}
                  </Link>
                </dd>
              </>
            )}
            <dt className="text-muted">{tr("البدء", "Start")}</dt>
            {/* The days open the project's timeline, to see this task among the others. */}
            <dd>
              <Link href={boardHref(project.id, { view: "timeline" })} className="hover:underline" title={tr("على الجدول الزمني", "On the timeline")}>
                {day(task.start)}
              </Link>
            </dd>
            <dt className="text-muted">{tr("التسليم", "Due")}</dt>
            <dd className={late > 0 ? "font-medium text-danger" : undefined}>
              <Link href={boardHref(project.id, { view: "timeline" })} className="hover:underline" title={tr("على الجدول الزمني", "On the timeline")}>
                {day(task.due)}
              </Link>
            </dd>
            {/* When it was made and when it last moved to another column, with the time (the client, 14 December 2026). */}
            <dt className="text-muted">{tr("أُنشئت", "Created")}</dt>
            <dd>
              <time dateTime={task.created_at} className="num">
                {fmt.dateTime(task.created_at)}
              </time>
            </dd>
            <dt className="text-muted">{tr("آخر نقل", "Last moved")}</dt>
            <dd>
              {hasMoved(task) ? (
                <button type="button" onClick={showLog} className="num text-start hover:underline">
                  <time dateTime={movedAt(task)}>{fmt.dateTime(movedAt(task))}</time>
                </button>
              ) : (
                <span className="text-faint">{tr("لم تُنقل بعد", "Not moved yet")}</span>
              )}
            </dd>
            <dt className="text-muted">{tr("آخر تحديث", "Updated")}</dt>
            <dd>{fmt.ago(task.updated_at)}</dd>
          </dl>
        </aside>
      </div>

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
    </div>
  );
}
