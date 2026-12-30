import { useState, useSyncExternalStore } from "react";
import { authApi } from "@/features/auth";
import { countTasks, projectsApi, type Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useBoard } from "@/shared/lib/look";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { BOARD_SHOWS, type BoardShow } from "@/shared/lib/board-link";
import { useQueryParam } from "@/shared/lib/query-param";
import { useRouteParam } from "@/shared/lib/route-param";
import { ErrorBox, LoadingBlock, Select, Skeleton } from "@/shared/ui";
import { SlideMark } from "@/shared/ui/animate";
import { tasksApi } from "../api";
import {
  filterTasks,
  isFiltered,
  isOneStatus,
  matchesSearch,
  type BoardFilter,
} from "../board-filter";
import { BoardCommand, useDensity, useDetails } from "../components/board-command";
import { BoardFacts } from "../components/board-facts";
import { BoardHead } from "../components/board-head";
import { LIST_GROUPS, TaskList, type ListGroup } from "../components/task-list";
import { TaskOrbit } from "../components/task-orbit";
import { ClosingFile } from "../components/closing-file";
import { FilterBar, TeamFilter } from "../components/board-filters";
import { Kanban } from "../components/kanban";
import { TaskForm } from "../components/task-form";
import { ShowSelect, SortTools } from "../components/task-order";
import { inTrack, trackOf, TrackSelect } from "../components/track-select";
import { Timeline } from "../components/timeline";
import { TracksView } from "../components/tracks-view";
import { useMoveTask } from "../hooks/use-move-task";
import { canAddTasks } from "../rules";
import { SORT_KEYS, type SortKey } from "../task-sort";
import type { Epic, Task } from "../types";

/**
 * One project: its header in one line, then the ways to see its tasks (by track, in circles, on the board, in a list, on
 * the timeline) beside what needs attention, then one row that narrows them. The tasks have the rest of the screen.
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
  const [project, tasks, users, epics] = load.state.data;
  return (
    <Board
      project={project}
      tasks={tasks}
      users={users}
      epics={epics}
      reload={load.reload}
      bugs={bugs}
    />
  );
}

const VIEWS = [
  { key: "tracks", ar: "المحاور", en: "Tracks" },
  { key: "orbit", ar: "الدوائر", en: "Circles" },
  { key: "all", ar: "لوحة المهام", en: "Task board" },
  { key: "list", ar: "قائمة", en: "List" },
  { key: "timeline", ar: "الجدول الزمني", en: "Timeline" },
] as const;
type View = (typeof VIEWS)[number]["key"];
const VIEW_KEYS = VIEWS.map((v) => v.key);

/** The view a person last picked, on this device: a project opens on it next time (its tracks until they pick another). */
const LAST_VIEW = "p3.project-view";
const viewListeners = new Set<() => void>();
function readLastView(): View {
  try {
    const v = localStorage.getItem(LAST_VIEW);
    // The board was kept as "board" before.
    return v === "board" ? "all" : (VIEW_KEYS.find((k) => k === v) ?? "tracks");
  } catch {
    return "tracks";
  }
}
function useLastView(): [View, (v: View) => void] {
  const last = useSyncExternalStore(
    (cb) => {
      viewListeners.add(cb);
      return () => viewListeners.delete(cb);
    },
    readLastView,
    () => "tracks" as const,
  );
  const remember = (v: View) => {
    try {
      localStorage.setItem(LAST_VIEW, v);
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
  epics,
  reload,
  bugs,
}: {
  project: Project;
  tasks: Task[];
  users: User[];
  epics: Epic[] | null;
  reload: () => void;
  bugs?: (project: Project) => React.ReactNode;
}) {
  const { tr, lang, num } = useFmt();
  const user = useUser();
  const today = todayIso();
  const { move, dialog } = useMoveTask(user, project, reload);
  const [adding, setAdding] = useState(false);
  // The quick add's title: the task window opens with it written.
  const [newTitle, setNewTitle] = useState("");
  const [density, setDensity] = useDensity();
  const [details, setDetails] = useDetails();
  // The search and the list's grouping live in the address too, so a search can be shared or come back on Back.
  const [q, setQ] = useQueryParam<string>("q", "");
  const [group, setGroup] = useQueryParam<ListGroup>(
    "group",
    "status",
    LIST_GROUPS,
  );
  // What the board shows, kept in the address so any count, face or phase elsewhere can open it already filtered
  // (?show=late, ?assignee=5, ?phase=2; shared/lib/board-link.ts builds those links).
  const [show, setShow] = useQueryParam<BoardShow>("show", "", BOARD_SHOWS);
  const [assigneeParam, setAssignee] = useQueryParam<string>("assignee", "");
  const [phase, setPhase] = useQueryParam<string>("phase", "");
  // One track's tasks (?track=2; 0 = the tasks in no track), from the chips above the board.
  const [track, setTrack] = useQueryParam<string>("track", "");
  // The date that orders the tasks inside each column, group or circle (?sort=created-desc).
  const [sort, setSort] = useQueryParam<SortKey>("sort", "", SORT_KEYS);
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
  const shown = filterTasks(project, inTrack(tasks, epics, track), filter, today).filter((t) =>
    matchesSearch(t, q),
  );
  const narrowed = isFiltered(filter) || !!q.trim() || track !== "";

  const counts = countTasks(project, tasks, today);
  // The view is kept in the address (?view=timeline), so a link can open the timeline directly.
  // A project opens on its tracks (Yasser, 19 December 2026: "when I press a project I see the epics… if you enter the
  // epic you will see the task and sub tasks"), or on the view this person last picked.
  const [lastView, rememberView] = useLastView();
  // In a theme that is only a dashboard it doesn't open on circles by itself (shared/lib/look.ts): on its board instead.
  const flat = useBoard();
  const opensOn = flat && (lastView === "tracks" || lastView === "orbit") ? "all" : lastView;
  const [view, setView] = useQueryParam<View>("view", opensOn, VIEW_KEYS);
  // A server that doesn't keep tracks yet has no such view.
  const views = epics ? VIEWS : VIEWS.filter((v) => v.key !== "tracks");
  const tab = views.some((v) => v.key === view) ? view : views[0].key;
  // The task the circles open on, when it comes from its track.
  const [start, setStart] = useState<Task>();
  // The new-task window, with what was already said about the task.
  const [inEpic, setInEpic] = useState<number>();
  const add = (title = "", epicId = trackOf(track)) => {
    setNewTitle(title);
    setInEpic(epicId);
    setAdding(true);
  };
  // What narrows the tasks (search, people, phases, tracks) is for the views that list all of them.
  const narrows = tab !== "tracks";
  // The open tasks (not in a done status) next to "Task board" (the client, 14 December 2026). From the same list as the
  // board, so it follows every change the board shows.
  const openCount = counts.total - counts.done;
  // A deleted account is not a member any more (TSK-1240).
  const members = users.filter((u) => !u.deleted_at && project.member_ids.includes(u.id));
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  usePageTitle(name);
  const adds = canAddTasks(user, project);

  return (
    <div className="flex flex-col gap-4">
      <BoardHead project={project} user={user} users={users} ratio={counts.ratio} bugs={bugs?.(project)} onAdd={adds ? () => add() : undefined} reload={reload} />

      {/* A completed project: the green banner and its closing file (PDFs and notes). */}
      {project.state === "done" && (
        <ClosingFile
          project={project}
          user={user}
          users={users}
          onReopened={reload}
        />
      )}

      <div className="bd-bar">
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
            <SlideMark at={tab} />
          </div>
        <BoardFacts counts={counts} show={show} onShow={setShow} />
      </div>

      {narrows && (
        <BoardCommand
          q={q}
          onQ={setQ}
          mine={filter.assignee === user.id}
          onMine={(on) => setFilter({ assignee: on ? user.id : 0 })}
          group={tab === "list" || tab === "orbit" ? group : undefined}
          onGroup={setGroup}
          density={tab === "all" ? undefined : density}
          onDensity={setDensity}
          details={tab === "all" ? details : undefined}
          onDetails={setDetails}
          onNew={adds ? () => add() : undefined}
          shown={shown.length}
          total={tasks.length}
        >
          <TeamFilter members={members} assignee={filter.assignee} onChange={(id) => setFilter({ assignee: id })} />
          <ShowSelect project={project} tasks={tasks} today={today} value={show} onChange={setShow} />
          {/* The timeline is in time order already. */}
          {tab !== "timeline" && <SortTools value={sort} onChange={setSort} />}
          {epics && <TrackSelect epics={epics} tasks={tasks} value={track} onChange={setTrack} />}
          {project.phases.length > 0 && (
            <Select aria-label={tr("عرض مرحلة", "Show a phase")} value={phase} onChange={(e) => setPhase(e.target.value)} className="h-10 w-auto max-w-52">
              <option value="">{tr("كل المراحل", "All phases")}</option>
              {project.phases.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name}
                </option>
              ))}
              <option value="none">{tr("بلا مرحلة", "No phase")}</option>
            </Select>
          )}
        </BoardCommand>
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
        data-density={tab === "all" ? undefined : density}
      >
        {tab === "tracks" && epics && (
          <TracksView
            project={project}
            tasks={tasks}
            users={users}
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
            sort={sort}
            oneStatus={isOneStatus(show)}
            onMove={move}
            onAdd={
              adds ? (title) => add(title) : undefined
            }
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
            details={details}
            sort={sort}
            onAdd={adds ? (title) => add(title) : undefined}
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
            sort={sort}
            oneStatus={isOneStatus(show)}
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
        title={newTitle}
        epics={epics ?? undefined}
        epicId={inEpic}
      />
    </div>
  );
}
