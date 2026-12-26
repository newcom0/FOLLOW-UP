import {
  CircleDot,
  Clock3,
  Eye,
  MessagesSquare,
  OctagonPause,
  Paperclip,
  Plus,
  Settings,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import {
  canManageProject,
  countTasks,
  EndProjectButton,
  OverwatchButton,
  ProjectVideoButton,
  currentSprint,
  isClosed,
  PROJECT_STATE,
  projectsApi,
  RenameProjectButton,
  ChangeLeaderButton,
  sprintNumbers,
  TrialMark,
  type Project,
  type Sprint,
} from "@/features/projects";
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
import {
  Button,
  ButtonLink,
  ErrorBox,
  LoadingBlock,
  OrbitProgress,
  Pill,
  Select,
  Skeleton,
  CopyText,
} from "@/shared/ui";
import { tasksApi } from "../api";
import {
  filterTasks,
  isFiltered,
  matchesSearch,
  type BoardFilter,
} from "../board-filter";
import { BoardCommand, useDensity } from "../components/board-command";
import { LIST_GROUPS, TaskList, type ListGroup } from "../components/task-list";
import { TaskOrbit } from "../components/task-orbit";
import { Backlog } from "../components/backlog";
import { ClosingFile } from "../components/closing-file";
import { FilterBar, TeamFilter } from "../components/board-filters";
import { Kanban } from "../components/kanban";
import { SprintBoard } from "../components/sprint-board";
import { TaskForm } from "../components/task-form";
import { inTrack, TrackChips, trackOfChip } from "../components/track-chips";
import { Timeline } from "../components/timeline";
import { TracksView } from "../components/tracks-view";
import { useMoveTask } from "../hooks/use-move-task";
import { canAddTasks } from "../rules";
import type { Epic, Task } from "../types";

/**
 * One project: its header, the sprint against the plan, what needs attention, the numbers, and the board.
 * Each project picks its board (the brief): a project that works in sprints gets the Scrum board (the sprint, the
 * backlog, and all its tasks); the others get the Kanban board of all their tasks.
 *
 * `bugs`: the project's Bugs button, next to Files. It comes from the bugs feature through app/ (bugs build on tasks,
 * so this feature can't import them).
 */
export function BoardPage({
  bugs,
}: { bugs?: (project: Project) => React.ReactNode } = {}) {
  const id = Number(useRouteParam("projects"));
  const load = useLoad(
    () =>
      Promise.all([
        projectsApi.project(id),
        tasksApi.tasks(id),
        authApi.users(),
        projectsApi.sprints(id),
        // The project's tracks; null when the server doesn't keep them yet (no chips then).
        tasksApi.epics(id).catch(() => null),
      ]),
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
  if (load.state.status === "error")
    return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  const [project, tasks, users, sprints, epics] = load.state.data;
  return (
    <Board
      project={project}
      tasks={tasks}
      users={users}
      sprints={sprints}
      epics={epics}
      reload={load.reload}
      bugs={bugs}
    />
  );
}

type View = "tracks" | "orbit" | "sprint" | "backlog" | "all" | "list" | "timeline";
const VIEWS: View[] = ["tracks", "orbit", "sprint", "backlog", "all", "list", "timeline"];

/**
 * The view a person last picked, on this device: a project opens on it next time (its tracks until they pick another).
 * "board" is the project's own board (the sprint board in a project with sprints, else all the tasks).
 */
const LAST_VIEW = "p3.project-view";
type LastView = "tracks" | "orbit" | "board" | "list" | "timeline";
const viewListeners = new Set<() => void>();
function readLastView(): LastView {
  try {
    const v = localStorage.getItem(LAST_VIEW);
    return v === "orbit" || v === "board" || v === "list" || v === "timeline" ? v : "tracks";
  } catch {
    return "tracks";
  }
}
function useLastView(): [LastView, (v: View) => void] {
  const last = useSyncExternalStore(
    (cb) => {
      viewListeners.add(cb);
      return () => viewListeners.delete(cb);
    },
    readLastView,
    () => "tracks" as const,
  );
  const remember = (v: View) => {
    const keep: LastView = v === "tracks" || v === "orbit" || v === "list" || v === "timeline" ? v : "board";
    try {
      localStorage.setItem(LAST_VIEW, keep);
    } catch {
      // A private window: the choice lasts for this visit only.
    }
    viewListeners.forEach((l) => l());
  };
  return [last, remember];
}

function Board({
  project,
  tasks,
  users,
  sprints,
  epics,
  reload,
  bugs,
}: {
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  epics: Epic[] | null;
  reload: () => void;
  bugs?: (project: Project) => React.ReactNode;
}) {
  const { tr, lang, pct, num, day } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const today = todayIso();
  const { move, dialog } = useMoveTask(user, project, reload);
  const [adding, setAdding] = useState(false);
  // The quick add's title: the task window opens with it written.
  const [newTitle, setNewTitle] = useState("");
  const [density, setDensity] = useDensity();
  // The search and the list's grouping live in the address too, so a search can be shared or come back on Back.
  const [q, setQ] = useQueryParam<string>("q", "");
  const [group, setGroup] = useQueryParam<ListGroup>(
    "group",
    "status",
    LIST_GROUPS,
  );
  // What the board shows, kept in the address so any count, face or phase elsewhere can open it already filtered
  // (?show=late, ?assignee=5, ?phase=2, ?sprint=3; shared/lib/board-link.ts builds those links).
  const [show, setShow] = useQueryParam<BoardShow>("show", "", BOARD_SHOWS);
  const [assigneeParam, setAssignee] = useQueryParam<string>("assignee", "");
  const [phase, setPhase] = useQueryParam<string>("phase", "");
  const [sprintParam, setSprintParam] = useQueryParam<string>("sprint", "");
  // One track's tasks (?track=2; 0 = the tasks in no track), from the chips above the board.
  const [track, setTrack] = useQueryParam<string>("track", "");
  const filter: BoardFilter = {
    show,
    assignee: Number(assigneeParam) || 0,
    phase,
  };
  const setFilter = (next: Partial<BoardFilter>) => {
    if (next.show !== undefined) setShow(next.show);
    if (next.assignee !== undefined)
      setAssignee(next.assignee ? String(next.assignee) : "");
    if (next.phase !== undefined) setPhase(next.phase);
  };
  const toggleShow = (x: BoardShow) => setShow(show === x ? "" : x);
  const shown = filterTasks(project, inTrack(tasks, epics, track), filter, today).filter((t) =>
    matchesSearch(t, q),
  );
  const narrowed = isFiltered(filter) || !!q.trim() || track !== "";

  const counts = countTasks(project, tasks, today);
  // The open sprint the header follows, if the project works in sprints (an ended one shows on the Scrum board only).
  const current = project.uses_sprints
    ? currentSprint(sprints, today)
    : undefined;
  const sprint = current && !isClosed(current) ? current : undefined;
  const sprintCounts = sprint
    ? sprintNumbers(project, sprint, tasks)
    : undefined;
  // The view is kept in the address (?view=timeline), so a link can open the timeline directly.
  // A project opens on its tracks (Yasser, 19 December 2026: "when I press a project I see the epics… if you enter the
  // epic you will see the task and sub tasks"), or on the view this person last picked.
  const [lastView, rememberView] = useLastView();
  const [view, setView] = useQueryParam<View>(
    "view",
    lastView === "board" ? (project.uses_sprints ? "sprint" : "all") : lastView,
    VIEWS,
  );
  const all: { key: View; ar: string; en: string }[] = project.uses_sprints
    ? [
        { key: "tracks", ar: "المحاور", en: "Tracks" },
        { key: "orbit", ar: "الدوائر", en: "Circles" },
        { key: "sprint", ar: "لوحة الدورة", en: "Sprint board" },
        { key: "backlog", ar: "قائمة الانتظار", en: "Backlog" },
        { key: "all", ar: "كل المهام", en: "All tasks" },
        { key: "list", ar: "قائمة", en: "List" },
        { key: "timeline", ar: "الجدول الزمني", en: "Timeline" },
      ]
    : [
        { key: "tracks", ar: "المحاور", en: "Tracks" },
        { key: "orbit", ar: "الدوائر", en: "Circles" },
        { key: "all", ar: "لوحة المهام", en: "Task board" },
        { key: "list", ar: "قائمة", en: "List" },
        { key: "timeline", ar: "الجدول الزمني", en: "Timeline" },
      ];
  // A server that doesn't keep tracks yet has no such view.
  const views = epics ? all : all.filter((v) => v.key !== "tracks");
  const tab = views.some((v) => v.key === view) ? view : views[0].key;
  // The task the circles open on, when it comes from its track.
  const [start, setStart] = useState<Task>();
  // The new-task window, with what was already said about the task.
  const [inEpic, setInEpic] = useState<number>();
  const add = (title = "", epicId = trackOfChip(track)) => {
    setNewTitle(title);
    setInEpic(epicId);
    setAdding(true);
  };
  // What narrows the tasks (search, people, phases, tracks) is for the views that list all of them.
  const narrows = tab !== "tracks" && tab !== "backlog";
  // The open tasks (not in a done status) next to "All tasks" (the client, 14 December 2026). From the same list as the
  // board, so it follows every change the board shows.
  const openCount = counts.total - counts.done;
  // A deleted account is not a member any more (TSK-1240).
  const members = users.filter((u) => !u.deleted_at && project.member_ids.includes(u.id));
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  usePageTitle(name);
  const state = PROJECT_STATE[project.state];

  return (
    <div className="flex flex-col gap-5">
      {/* The project's header: its name large on the night, and its progress as an orbit beside it. */}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-col gap-2">
          <nav
            aria-label={tr("مسار الصفحة", "Breadcrumb")}
            className="gx-kicker"
          >
            <Link href="/" className="hover:text-text hover:underline">
              {tr("المشاريع", "Projects")}
            </Link>
            <span aria-hidden="true"> / </span>
            <CopyText value={project.code} dir="ltr" />
          </nav>
          <h1 className="gx-title flex flex-wrap items-center gap-3">
            {name}
            <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
            {project.trial && <TrialMark kind="project" />}
          </h1>
          {/* Where to start today, in one plain line (the reference's "How can I help you today?"). */}
          {project.state !== "done" && (
            <p className="text-[15px] text-muted">
              {counts.late > 0
                ? tr(
                    `ابدأ بالمتأخرة: ${num(counts.late)} ${counts.late === 1 ? "مهمة فاتها" : "مهام فاتها"} موعدها.`,
                    `Start with the late ones: ${counts.late} task${counts.late === 1 ? "" : "s"} past due.`,
                  )
                : counts.blocked > 0
                  ? tr(
                      `${num(counts.blocked)} ${counts.blocked === 1 ? "مهمة متوقفة تنتظر" : "مهام متوقفة تنتظر"} قراراً.`,
                      `${counts.blocked} blocked task${counts.blocked === 1 ? "" : "s"} waiting for a decision.`,
                    )
                  : counts.total - counts.done > 0
                    ? tr(
                        "لا شيء متأخر. كل شيء يسير حسب الخطة.",
                        "Nothing late. Everything is on plan.",
                      )
                    : tr(
                        "لا مهام مفتوحة. أضف المهمة التالية.",
                        "No open tasks. Add the next one.",
                      )}
            </p>
          )}
        </div>

        {sprint && sprintCounts ? (
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end gap-1 text-end text-[13px]">
              <button
                type="button"
                onClick={() => {
                  setSprintParam(String(sprint.id));
                  setView("sprint");
                }}
                className="font-semibold hover:underline"
              >
                {sprint.name}
              </button>
              <span className="text-muted">
                {tr(`ينتهي ${day(sprint.end)}`, `ends ${day(sprint.end)}`)}
              </span>
              <span className="text-muted">
                {tr(
                  `المخطط ${pct(sprint.planned_ratio)}`,
                  `${pct(sprint.planned_ratio)} planned`,
                )}
              </span>
            </div>
            <OrbitProgress
              value={sprintCounts.ratio}
              planned={sprint.planned_ratio}
              label={tr(`إنجاز ${sprint.name}`, `${sprint.name} progress`)}
            >
              <b className="num text-2xl font-light">
                {pct(sprintCounts.ratio)}
              </b>
              <span className="mt-1 text-[11px] text-muted">
                {tr("منجز", "done")}
              </span>
            </OrbitProgress>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end gap-1 text-end text-[13px]">
              <span className="font-semibold">
                {tr("إنجاز المشروع", "Project progress")}
              </span>
              <span className="text-muted">
                {project.end
                  ? tr(`ينتهي ${day(project.end)}`, `ends ${day(project.end)}`)
                  : tr("بلا موعد نهائي", "No deadline")}
              </span>
            </div>
            <OrbitProgress
              value={counts.ratio}
              label={tr(`إنجاز ${name}`, `${name} progress`)}
            >
              <b className="num text-2xl font-light">{pct(counts.ratio)}</b>
              <span className="mt-1 text-[11px] text-muted">
                {tr("منجز", "done")}
              </span>
            </OrbitProgress>
          </div>
        )}
      </div>

      {/* A completed project: the green banner and its closing file (PDFs and notes). */}
      {project.state === "done" && (
        <ClosingFile
          project={project}
          user={user}
          users={users}
          onReopened={reload}
        />
      )}

      {/* What needs you here (the reference's suggested cards): four lit cards, each shows its tasks on the board
          below (press again for all). Late and blocked glow red when there are some. */}
      <ul
        className="bd-cards"
        aria-label={tr(
          "ما يحتاجك في هذا المشروع",
          "What needs you in this project",
        )}
      >
        {[
          {
            key: "open" as const,
            icon: CircleDot,
            label: tr("مهام مفتوحة", "Open tasks"),
            value: counts.total - counts.done,
            note: tr(`من أصل ${num(counts.total)}`, `of ${counts.total} tasks`),
            bad: false,
          },
          {
            key: "late" as const,
            icon: Clock3,
            label: tr("متأخرة", "Late"),
            value: counts.late,
            note:
              counts.late > 0
                ? tr("تحتاج متابعة اليوم", "Need follow-up today")
                : tr("لا شيء متأخر", "Nothing late"),
            bad: counts.late > 0,
          },
          {
            key: "blocked" as const,
            icon: OctagonPause,
            label: tr("متوقفة", "Blocked"),
            value: counts.blocked,
            note:
              counts.blocked > 0
                ? tr("لكل منها سبب مسجّل", "Each has a reason")
                : tr("لا شيء متوقف", "Nothing blocked"),
            bad: counts.blocked > 0,
          },
          {
            key: "review" as const,
            icon: Eye,
            label: tr("قيد المراجعة", "In review"),
            value: counts.inReview,
            note: tr(
              `المنجز ${pct(counts.ratio)}`,
              `${pct(counts.ratio)} done`,
            ),
            bad: false,
          },
        ].map((c) => (
          <li key={c.key}>
            <button
              type="button"
              aria-pressed={show === c.key}
              onClick={() => toggleShow(c.key)}
              className={cn("bd-card", c.bad && "is-bad")}
            >
              <span className="bd-card-kicker">
                <c.icon size={14} aria-hidden="true" />
                {c.label}
              </span>
              <span className="bd-card-value num">{num(c.value)}</span>
              <span className="bd-card-note">{c.note}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex max-w-full min-w-0 flex-wrap items-end gap-3">
          <div
            role="tablist"
            aria-label={tr("طريقة العرض", "View")}
            className="gx-tabs"
          >
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                id={`view-${v.key}`}
                aria-controls="board-panel"
                aria-selected={tab === v.key}
                aria-label={
                  v.key === "all"
                    ? tr(
                        `${v.ar}، ${openCount} مفتوحة`,
                        `${v.en}, ${openCount} open`,
                      )
                    : undefined
                }
                onClick={() => {
                  setStart(undefined);
                  setView(v.key);
                  rememberView(v.key);
                }}
                className="gx-tab"
              >
                {tr(v.ar, v.en)}
                {v.key === "all" && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "num min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold",
                      tab === v.key
                        ? "bg-accent text-on-accent"
                        : "bg-chip text-text",
                    )}
                  >
                    {num(openCount)}
                  </span>
                )}
              </button>
            ))}
          </div>
          {project.phases.length > 0 && narrows && (
            <Select
              aria-label={tr("عرض مرحلة", "Show a phase")}
              value={phase}
              onChange={(e) => setPhase(e.target.value)}
              className="h-9 w-auto"
            >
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
        <div className="gx-tools">
          <TeamFilter
            members={members}
            assignee={filter.assignee}
            onChange={(id) => setFilter({ assignee: id })}
            settingsHref={
              canManageProject(user, project)
                ? `/projects/${project.id}/settings`
                : undefined
            }
          />
          <ProjectVideoButton key={project.video?.url ?? ""} project={project} />
          <OverwatchButton project={project} user={user} onDone={reload} />
          {/* The project's chat: its members, the CEO and M&E are in it (not the system admin). */}
          {user.role !== "admin" && featureOn(live, "chat", user.role) && (
            <ButtonLink href={`/chat/p-${project.id}`} variant="secondary" pill>
              <MessagesSquare size={15} aria-hidden="true" />
              {/* On a phone only the icon shows; screen readers still hear the name. */}
              <span className="sr-only sm:not-sr-only">
                {tr("المحادثة", "Chat")}
              </span>
            </ButtonLink>
          )}
          <ButtonLink
            href={`/projects/${project.id}/files`}
            variant="secondary"
            pill
          >
            <Paperclip size={15} aria-hidden="true" />
            {/* On a phone only the icon shows; screen readers still hear the name. */}
            <span className="sr-only sm:not-sr-only">
              {tr("الملفات", "Files")}
            </span>
          </ButtonLink>
          {bugs?.(project)}
          <RenameProjectButton project={project} user={user} onDone={reload} />
          <ChangeLeaderButton
            project={project}
            user={user}
            users={users}
            onDone={reload}
          />
          <EndProjectButton project={project} user={user} onDone={reload} />
          {canManageProject(user, project) && (
            <ButtonLink
              href={`/projects/${project.id}/settings`}
              variant="secondary"
              pill
            >
              <Settings size={15} aria-hidden="true" />
              {/* On a phone only the icon shows; screen readers still hear the name. */}
              <span className="sr-only sm:not-sr-only">
                {tr("الإعدادات", "Settings")}
              </span>
            </ButtonLink>
          )}
          {canAddTasks(user, project) && (
            <Button
              pill
              onClick={() => add()}
            >
              <Plus size={16} aria-hidden="true" />
              {tr("مهمة جديدة", "New task")}
            </Button>
          )}
        </div>
      </div>

      {narrows && epics && <TrackChips epics={epics} tasks={tasks} value={track} onChange={setTrack} />}
      {narrows && (
        <BoardCommand
          q={q}
          onQ={setQ}
          mine={filter.assignee === user.id}
          onMine={(on) => setFilter({ assignee: on ? user.id : 0 })}
          group={tab === "list" || tab === "orbit" ? group : undefined}
          onGroup={setGroup}
          density={density}
          onDensity={setDensity}
          onAdd={
            canAddTasks(user, project) ? (title) => add(title) : undefined
          }
          shown={shown.length}
          total={tasks.length}
        />
      )}

      {narrows && (
        <FilterBar
          filter={filter}
          project={project}
          people={users}
          count={shown.length}
          total={tasks.length}
          onChange={setFilter}
        />
      )}

      <div
        id="board-panel"
        role="tabpanel"
        aria-labelledby={`view-${tab}`}
        data-density={density}
      >
        {tab === "tracks" && epics && (
          <TracksView
            project={project}
            tasks={tasks}
            users={users}
            sprints={sprints}
            epics={epics}
            user={user}
            today={today}
            track={track}
            onTrack={setTrack}
            onAdd={(epicId) => add("", epicId)}
            onMove={move}
            onShowStatus={(t) => {
              setStart(t);
              setView("orbit");
            }}
            reload={reload}
          />
        )}
        {tab === "orbit" && (
          <TaskOrbit
            key={start?.id ?? 0}
            start={start}
            project={project}
            tasks={shown}
            allTasks={tasks}
            users={users}
            user={user}
            today={today}
            group={group}
            onMove={move}
            onAdd={
              canAddTasks(user, project) ? (title) => add(title) : undefined
            }
          />
        )}
        {tab === "sprint" && (
          <SprintBoard
            project={project}
            sprints={sprints}
            tasks={tasks}
            shown={narrowed ? shown : undefined}
            chosen={Number(sprintParam) || undefined}
            onChoose={(id) => setSprintParam(String(id))}
            users={users}
            user={user}
            today={today}
            onMove={move}
            reload={reload}
          />
        )}
        {tab === "backlog" && (
          <Backlog
            project={project}
            sprints={sprints}
            tasks={tasks}
            users={users}
            user={user}
            reload={reload}
          />
        )}
        {tab === "all" && (
          <Kanban
            project={project}
            tasks={shown}
            allTasks={tasks}
            users={users}
            user={user}
            today={today}
            onMove={move}
          />
        )}
        {tab === "list" && (
          <TaskList
            project={project}
            tasks={shown}
            allTasks={tasks}
            users={users}
            user={user}
            today={today}
            group={group}
            onMove={move}
            onChanged={reload}
          />
        )}
        {tab === "timeline" && (
          <Timeline
            project={project}
            tasks={shown}
            allTasks={tasks}
            onMove={move}
            narrowed={narrowed}
            users={users}
            sprints={sprints}
            user={user}
            today={today}
            reload={reload}
          />
        )}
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
        title={newTitle}
        epics={epics ?? undefined}
        epicId={inEpic}
      />
    </div>
  );
}
