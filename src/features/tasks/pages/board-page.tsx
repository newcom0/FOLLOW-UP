import { MessagesSquare, Paperclip, Plus, Settings } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import { canManageProject, countTasks, EndProjectButton, OverwatchButton, currentSprint, isClosed, PROJECT_STATE, projectsApi, RenameProjectButton, ChangeLeaderButton, sprintNumbers, TrialMark, type Project, type Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { BOARD_SHOWS, type BoardShow } from "@/shared/lib/board-link";
import { useQueryParam } from "@/shared/lib/query-param";
import { useRouteParam } from "@/shared/lib/route-param";
import { Button, ButtonLink, ErrorBox, LoadingBlock, Pill, ProgressBar, Select, Skeleton, Stat, CopyText } from "@/shared/ui";
import { tasksApi } from "../api";
import { filterTasks, isFiltered, type BoardFilter } from "../board-filter";
import { Backlog } from "../components/backlog";
import { ClosingFile } from "../components/closing-file";
import { FilterBar, TeamFilter } from "../components/board-filters";
import { Kanban } from "../components/kanban";
import { SprintBoard } from "../components/sprint-board";
import { TaskForm } from "../components/task-form";
import { Timeline } from "../components/timeline";
import { useMoveTask } from "../hooks/use-move-task";
import { canAddTasks } from "../rules";
import type { Task } from "../types";

/**
 * One project: its header, the sprint against the plan, what needs attention, the numbers, and the board.
 * Each project picks its board (the brief): a project that works in sprints gets the Scrum board (the sprint, the
 * backlog, and all its tasks); the others get the Kanban board of all their tasks.
 *
 * `bugs`: the project's Bugs button, next to Files. It comes from the bugs feature through app/ (bugs build on tasks,
 * so this feature can't import them).
 */
export function BoardPage({ bugs }: { bugs?: (project: Project) => React.ReactNode } = {}) {
  const id = Number(useRouteParam("projects"));
  const load = useLoad(
    () => Promise.all([projectsApi.project(id), tasksApi.tasks(id), authApi.users(), projectsApi.sprints(id)]),
    [id],
  );

  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="flex flex-col gap-4">
        <Skeleton className="h-16 w-80" />
        <Skeleton className="h-24" />
        <div className="flex gap-3 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-96 w-[260px] shrink-0 rounded-xl" />
          ))}
        </div>
      </LoadingBlock>
    );
  }
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  const [project, tasks, users, sprints] = load.state.data;
  return <Board project={project} tasks={tasks} users={users} sprints={sprints} reload={load.reload} bugs={bugs} />;
}

type View = "sprint" | "backlog" | "all" | "timeline";
const VIEWS: View[] = ["sprint", "backlog", "all", "timeline"];

function Board({ project, tasks, users, sprints, reload, bugs }: { project: Project; tasks: Task[]; users: User[]; sprints: Sprint[]; reload: () => void; bugs?: (project: Project) => React.ReactNode }) {
  const { tr, lang, pct, num, day } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const today = todayIso();
  const { move, dialog } = useMoveTask(user, project, reload);
  const [adding, setAdding] = useState(false);
  // What the board shows, kept in the address so any count, face or phase elsewhere can open it already filtered
  // (?show=late, ?assignee=5, ?phase=2, ?sprint=3; shared/lib/board-link.ts builds those links).
  const [show, setShow] = useQueryParam<BoardShow>("show", "", BOARD_SHOWS);
  const [assigneeParam, setAssignee] = useQueryParam<string>("assignee", "");
  const [phase, setPhase] = useQueryParam<string>("phase", "");
  const [sprintParam, setSprintParam] = useQueryParam<string>("sprint", "");
  const filter: BoardFilter = { show, assignee: Number(assigneeParam) || 0, phase };
  const setFilter = (next: Partial<BoardFilter>) => {
    if (next.show !== undefined) setShow(next.show);
    if (next.assignee !== undefined) setAssignee(next.assignee ? String(next.assignee) : "");
    if (next.phase !== undefined) setPhase(next.phase);
  };
  const toggleShow = (x: BoardShow) => setShow(show === x ? "" : x);
  const shown = filterTasks(project, tasks, filter, today);

  const counts = countTasks(project, tasks, today);
  // The open sprint the header follows, if the project works in sprints (an ended one shows on the Scrum board only).
  const current = project.uses_sprints ? currentSprint(sprints, today) : undefined;
  const sprint = current && !isClosed(current) ? current : undefined;
  const sprintCounts = sprint ? sprintNumbers(project, sprint, tasks) : undefined;
  // The view is kept in the address (?view=timeline), so a link can open the timeline directly.
  const [view, setView] = useQueryParam<View>("view", project.uses_sprints ? "sprint" : "all", VIEWS);
  const views: { key: View; ar: string; en: string }[] = project.uses_sprints
    ? [
        { key: "sprint", ar: "لوحة الدورة", en: "Sprint board" },
        { key: "backlog", ar: "قائمة الانتظار", en: "Backlog" },
        { key: "all", ar: "كل المهام", en: "All tasks" },
        { key: "timeline", ar: "الجدول الزمني", en: "Timeline" },
      ]
    : [
        { key: "all", ar: "لوحة المهام", en: "Task board" },
        { key: "timeline", ar: "الجدول الزمني", en: "Timeline" },
      ];
  const tab = views.some((v) => v.key === view) ? view : views[0].key;
  // The open tasks (not in a done status) next to "All tasks" (the client, 14 December 2026). From the same list as the
  // board, so it follows every change the board shows.
  const openCount = counts.total - counts.done;
  // A deleted account is not a member any more (TSK-1240).
  const members = users.filter((u) => !u.deleted_at && project.member_ids.includes(u.id));
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  usePageTitle(name);
  const state = PROJECT_STATE[project.state];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <nav aria-label={tr("مسار الصفحة", "Breadcrumb")} className="text-[13px] text-muted">
            <Link href="/" className="hover:text-text hover:underline">
              {tr("المشاريع", "Projects")}
            </Link>
            <span aria-hidden="true"> / </span>
            <CopyText value={project.code} dir="ltr" />
          </nav>
          <h1 className="flex flex-wrap items-center gap-2.5 text-2xl font-semibold">
            {name}
            <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
            {project.trial && <TrialMark kind="project" />}
          </h1>
        </div>

        {sprint && sprintCounts ? (
          <div className="flex w-full flex-col gap-2 sm:w-[320px]">
            <div className="flex justify-between gap-3 text-[13px]">
              <button
                type="button"
                onClick={() => {
                  setSprintParam(String(sprint.id));
                  setView("sprint");
                }}
                className="text-start text-muted hover:text-text hover:underline"
              >
                {sprint.name} · {tr(`ينتهي ${day(sprint.end)}`, `ends ${day(sprint.end)}`)}
              </button>
              <span>
                <b className="num">{pct(sprintCounts.ratio)}</b>{" "}
                <span className="text-muted">{tr(`مقابل ${pct(sprint.planned_ratio)} مخطَّطاً`, `of ${pct(sprint.planned_ratio)} planned`)}</span>
              </span>
            </div>
            <ProgressBar value={sprintCounts.ratio} planned={sprint.planned_ratio} label={tr(`إنجاز ${sprint.name}`, `${sprint.name} progress`)} />
          </div>
        ) : (
          <div className="flex w-full flex-col gap-2 sm:w-[320px]">
            <div className="flex justify-between gap-3 text-[13px]">
              <span className="text-muted">{project.end ? tr(`ينتهي المشروع ${day(project.end)}`, `Project ends ${day(project.end)}`) : tr("بلا موعد نهائي", "No deadline")}</span>
              <b className="num">{pct(counts.ratio)}</b>
            </div>
            <ProgressBar value={counts.ratio} label={tr(`إنجاز ${name}`, `${name} progress`)} />
          </div>
        )}
      </div>

      {/* A completed project: the green banner and its closing file (PDFs and notes). */}
      {project.state === "done" && <ClosingFile project={project} user={user} users={users} onReopened={reload} />}

      {project.state !== "done" && (counts.late > 0 || counts.blocked > 0) && (
        <p role="status" className="rounded-lg bg-danger-soft px-4 py-2.5 text-[13px] text-danger">
          <b>{tr("تحتاج إلى قرار:", "Needs a decision:")}</b>{" "}
          {/* Each count shows those tasks. */}
          <button type="button" onClick={() => toggleShow("late")} className="underline decoration-danger/40 underline-offset-2 hover:decoration-danger">
            {tr(`مهام متأخرة: ${num(counts.late)}`, `${counts.late} late`)}
          </button>
          {tr("، و", " and ")}
          <button type="button" onClick={() => toggleShow("blocked")} className="underline decoration-danger/40 underline-offset-2 hover:decoration-danger">
            {tr(`مهام متوقفة: ${num(counts.blocked)}`, `${counts.blocked} blocked`)}
          </button>
          {tr(".", " in this project.")}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {/* Each box shows its tasks on the board (press it again for all). */}
        <Stat label={tr("مهام مفتوحة", "Open tasks")} value={num(counts.total - counts.done)} note={tr(`من أصل ${num(counts.total)}`, `of ${counts.total} tasks`)} onClick={() => toggleShow("open")} pressed={show === "open"} />
        <Stat label={tr("متأخرة", "Late")} value={num(counts.late)} danger={counts.late > 0} note={counts.late > 0 ? tr("تحتاج متابعة", "Need follow-up") : tr("لا شيء متأخر", "Nothing late")} onClick={() => toggleShow("late")} pressed={show === "late"} />
        <Stat label={tr("متوقفة", "Blocked")} value={num(counts.blocked)} danger={counts.blocked > 0} note={tr("لكل منها سبب مسجّل", "Each has a reason")} onClick={() => toggleShow("blocked")} pressed={show === "blocked"} />
        <Stat label={tr("قيد المراجعة", "In review")} value={num(counts.inReview)} note={tr(`المنجز ${pct(counts.ratio)}`, `${pct(counts.ratio)} done`)} onClick={() => toggleShow("review")} pressed={show === "review"} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3">
          <div role="tablist" aria-label={tr("طريقة العرض", "View")} className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-chip p-1 [scrollbar-width:none]">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                id={`view-${v.key}`}
                aria-controls="board-panel"
                aria-selected={tab === v.key}
                aria-label={v.key === "all" ? tr(`${v.ar}، ${openCount} مفتوحة`, `${v.en}, ${openCount} open`) : undefined}
                onClick={() => setView(v.key)}
                className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap", tab === v.key ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
              >
                {tr(v.ar, v.en)}
                {v.key === "all" && (
                  <span aria-hidden="true" className={cn("num min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold", tab === v.key ? "bg-accent text-on-accent" : "bg-card text-text")}>
                    {num(openCount)}
                  </span>
                )}
              </button>
            ))}
          </div>
          {project.phases.length > 0 && tab !== "backlog" && (
            <Select aria-label={tr("عرض مرحلة", "Show a phase")} value={phase} onChange={(e) => setPhase(e.target.value)} className="h-9 w-auto">
              <option value="">{tr("كل المراحل", "All phases")}</option>
              {project.phases.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name}
                </option>
              ))}
              <option value="none">{tr("بلا مرحلة", "No phase")}</option>
            </Select>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <TeamFilter
            members={members}
            assignee={filter.assignee}
            onChange={(id) => setFilter({ assignee: id })}
            settingsHref={canManageProject(user, project) ? `/projects/${project.id}/settings` : undefined}
          />
          <OverwatchButton project={project} user={user} onDone={reload} />
          {/* The project's chat: its members, the CEO and M&E are in it (not the system admin). */}
          {user.role !== "admin" && featureOn(live, "chat", user.role) && (
            <ButtonLink href={`/chat/p-${project.id}`} variant="secondary" pill>
              <MessagesSquare size={15} aria-hidden="true" />
              {/* On a phone only the icon shows; screen readers still hear the name. */}
              <span className="sr-only sm:not-sr-only">{tr("المحادثة", "Chat")}</span>
            </ButtonLink>
          )}
          <ButtonLink href={`/projects/${project.id}/files`} variant="secondary" pill>
            <Paperclip size={15} aria-hidden="true" />
            {/* On a phone only the icon shows; screen readers still hear the name. */}
            <span className="sr-only sm:not-sr-only">{tr("الملفات", "Files")}</span>
          </ButtonLink>
          {bugs?.(project)}
          <RenameProjectButton project={project} user={user} onDone={reload} />
          <ChangeLeaderButton project={project} user={user} users={users} onDone={reload} />
          <EndProjectButton project={project} user={user} onDone={reload} />
          {canManageProject(user, project) && (
            <ButtonLink href={`/projects/${project.id}/settings`} variant="secondary" pill>
              <Settings size={15} aria-hidden="true" />
              {/* On a phone only the icon shows; screen readers still hear the name. */}
              <span className="sr-only sm:not-sr-only">{tr("الإعدادات", "Settings")}</span>
            </ButtonLink>
          )}
          {canAddTasks(user, project) && (
            <Button pill onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden="true" />
              {tr("مهمة جديدة", "New task")}
            </Button>
          )}
        </div>
      </div>

      {tab !== "backlog" && <FilterBar filter={filter} project={project} people={users} count={shown.length} total={tasks.length} onChange={setFilter} />}

      <div id="board-panel" role="tabpanel" aria-labelledby={`view-${tab}`}>
        {tab === "sprint" && (
          <SprintBoard
            project={project}
            sprints={sprints}
            tasks={tasks}
            shown={isFiltered(filter) ? shown : undefined}
            chosen={Number(sprintParam) || undefined}
            onChoose={(id) => setSprintParam(String(id))}
            users={users}
            user={user}
            today={today}
            onMove={move}
            reload={reload}
          />
        )}
        {tab === "backlog" && <Backlog project={project} sprints={sprints} tasks={tasks} users={users} user={user} reload={reload} />}
        {tab === "all" && <Kanban project={project} tasks={shown} allTasks={tasks} users={users} user={user} today={today} onMove={move} />}
        {tab === "timeline" && <Timeline project={project} tasks={shown} allTasks={tasks} onMove={move} narrowed={isFiltered(filter)} users={users} sprints={sprints} user={user} today={today} reload={reload} />}
      </div>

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
      />
    </div>
  );
}
