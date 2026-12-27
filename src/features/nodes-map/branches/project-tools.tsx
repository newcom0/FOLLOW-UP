"use client";

import { CalendarRange, ChartGantt, Copy, Files, Flag, GitBranch, History, Inbox, Info, ListChecks, Milestone, NotebookPen, Pencil, Repeat2, Settings, Split, UserRound, Users } from "lucide-react";
import { useMemo } from "react";
import { AttachmentsPanel } from "@/features/attachments";

import { GithubSettingsTab } from "@/features/github";
import {
  canAddClosingNotes,
  canCloseSprint,
  canManageProject,
  canUseTemplates,
  currentSprint,
  isClosed,
  isFinished,
  MembersDialog,
  ProjectAbout,
  ProjectNotes,
  SaveTemplateDialog,
  SETTINGS_PARTS,
  SettingsPart,
  SprintDialog,
  sprintNumbers,
  type Project,
  type SettingsPartKey,
  type Sprint,
} from "@/features/projects";
import { EndSprintDialog, PlanBacklogDialog, ProjectTaskList, ProjectTimeline, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { canTakePart, personHref } from "@/shared/lib/access";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { FindDialog } from "../find-dialog";
import { useAsked, useLevels, useMap } from "../map-context";
import { backlogHref, backlogOf, mayChangeSeveral, membersOf, projectMemberNode, severalNode, sprintNode, sprintOf, sprintsInOrder, tasksFor, type Tool } from "../project-things";
import { findable, findNode, MANY, projectHref, taskNodes } from "../work";

/** What is being written (or searched) beside its node. */
type Writing = "edit-members" | "new-sprint" | "edit-sprint" | "end-sprint" | "plan-backlog" | "save-template" | "find";

/**
 * What a project has beside its tracks, one node each: what it is, its board, conversation, bugs, files, people,
 * sprints, timeline, closing notes and settings, and in a big one its late, blocked and waiting tasks and a search. Each
 * is nodes again (a person, a sprint) or one small window (the files, one part of the settings).
 * Only the timeline and the list to change several tasks take the wide window: they are tables.
 */
export function ProjectTools({
  depth,
  node,
  tool,
  more,
  found,
  project,
  users,
  sprints,
  tasks,
  keep,
}: {
  depth: number;
  /** The node "Project tools", on the map already. */
  node: MapNode;
  tool: Tool | "found";
  /** Its chat, its bugs (they open in their own part, project-bugs.tsx), its late and blocked tasks. */
  more: MapNode[];
  /** The tasks an address asks for: the late ones, one person's. */
  found?: MapLevel;
  project: Project;
  users: User[];
  sprints: Sprint[];
  tasks: Task[];

  /** The address asks for some of a sprint's tasks only (late, one person's). */
  keep?: (t: Task) => boolean;
}) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const user = useUser();
  const live = useSiteLive();
  const today = todayIso();
  const base = projectHref(project.id);
  const manage = canManageProject(user, project);
  const done = project.state === "done";
  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const [writing, setWriting] = useAsked<Writing>();
  const person = tool === "members" ? people.get(Number(here.query.get("person"))) : undefined;
  const sprint = tool === "sprints" ? sprintOf(here, sprints, today) : undefined;
  const backlog = tool === "sprints" && here.query.get("view") === "backlog";
  const hasGithub = featureOn(live, "github", user.role);
  const part = tool === "settings" && manage ? partOf(here.query.get("part"), hasGithub) : null;
  const mayTemplate = manage && canUseTemplates(user);

  const levels = useMemo<MapLevel[]>(() => {
    const members = membersOf(project, users, tasks);
    const now = currentSprint(sprints, today);
    const things: MapNode[] = [];
    const add = (key: Tool, node: Omit<MapNode, "key">) => things.push({ key, weight: 0.4, ...node });
    add("info", { label: tr("عن المشروع", "About the project"), href: `${base}?open=info`, note: tr("الوصف والمواعيد والأرقام", "Description, dates, numbers"), face: <Info /> });
    const several = severalNode(`${base}?open=tasks`, f);
    // A long list of tasks can be searched.
    const find = findNode(f, () => setWriting("find"));
    const withFind = (nodes: MapNode[]) => (nodes.length > MANY ? [...nodes, find] : nodes);
    if (done) add("notes", { label: tr("ملاحظات الإغلاق", "Closing notes"), href: `${base}?open=notes`, face: <NotebookPen />, weight: 0.6 });
    things.push(...more);
    add("files", { label: tr("الملفات", "Files"), href: `${base}/files`, face: <Files /> });
    add("members", { label: tr("الأعضاء", "Members"), href: `${base}?open=members`, note: tr(arN(members.length, W.member), enN(members.length, W.member)), face: <Users /> });
    if (project.uses_sprints) add("sprints", { label: tr("الدورات", "Sprints"), href: `${base}?open=sprints`, note: now && !isClosed(now) ? now.name : undefined, face: <Repeat2 />, alert: sprints.some((s) => !isClosed(s) && s.end < today) });
    if (tasks.length) add("timeline", { label: tr("الجدول الزمني", "Timeline"), href: `${base}?view=timeline`, note: tr("متى ومن", "When and who"), face: <ChartGantt /> });
    if (mayChangeSeveral(user, project, tasks)) things.push(several);
    if (tasks.length > MANY) things.push({ ...find, label: tr("ابحث في المهام", "Search the tasks"), weight: 0.4 });
    if (manage) add("settings", { label: tr("الإعدادات", "Settings"), href: `${base}/settings`, face: <Settings /> });
    const all: MapLevel[] = [{ node, nodes: things.map((n) => ({ ...n, keep: undefined })), state: "ready" }];
    if (found) return [...all, { ...found, nodes: withFind(found.nodes) }];
    if (tool === "about" || tool === "bugs") return all;
    // An address may ask for something this person has no node for (old closing notes, the settings of others).
    const open = tool === "found" ? undefined : tool === "tasks" ? things.find((n) => n === several) : things.find((n) => n.key === tool);
    if (!open) {
      const names: Partial<Record<Tool, string>> = { notes: tr("ملاحظات الإغلاق", "Closing notes"), settings: tr("الإعدادات", "Settings"), timeline: tr("الجدول الزمني", "Timeline"), sprints: tr("الدورات", "Sprints"), tasks: several.label };
      const why: Partial<Record<Tool, string>> = {
        notes: tr("ملاحظات الإغلاق تُكتب بعد انتهاء المشروع.", "Closing notes are written once the project has ended."),
        settings: tr("الإعدادات لمسؤول المشروع والمدير التنفيذي.", "The settings are for the project's leader and the CEO."),
        timeline: tr("لا مهام في المشروع بعد.", "No tasks in the project yet."),
        sprints: tr("هذا المشروع لا يعمل بالدورات.", "This project doesn't work in sprints."),
        tasks: tr("لا مهام هنا تستطيع أن تغيّرها معاً.", "There are no tasks here that you can change together."),
      };
      return [...all, { node: { key: tool, label: names[tool as Tool] ?? "", weight: 0.4 }, nodes: [], state: "ready", empty: why[tool as Tool] }];
    }
    const put = (level: Omit<MapLevel, "state">) => all.push({ ...level, state: "ready" });

    if (tool === "members") {
      const nodes = members.map((m) => projectMemberNode(project, m, f));
      if (manage && !done) nodes.push({ key: "edit-members", label: tr("أضف أو أزل", "Add or remove"), weight: 0.3, look: "add", keep: true, press: () => setWriting("edit-members") });
      put({ node: open, nodes });
      const who = person && members.find((m) => m.user.id === person.id);
      if (who) {
        const own = withFind(taskNodes(project, tasksFor(project, tasks, who.user.id), people, f, today));
        const file = personHref(user, who.user, [project]);
        if (file) own.push({ key: "person-file", label: tr("ملفه كاملاً", "Full profile"), note: tr("أداؤه وتقييماته", "Work and ratings"), href: file, weight: 0.3, face: <UserRound />, keep: true });
        put({ node: projectMemberNode(project, who, f), nodes: own, empty: tr("لا مهام مفتوحة له في هذا المشروع.", "No open tasks in this project.") });
      }
    } else if (tool === "sprints") {
      const waiting = backlogOf(project, tasks);
      const plus = manage && !done;
      const list = sprintsInOrder(sprints, today).map((s) => sprintNode(project, s, tasks, f, today));
      const rest: MapNode = { key: "backlog", label: tr("قائمة الانتظار", "Backlog"), href: backlogHref(project.id), note: waiting.length ? tr(arN(waiting.length, W.task), enN(waiting.length, W.task)) : tr("فارغة", "Empty"), weight: 0.4, face: <Inbox />, keep: true };
      list.push(rest);
      if (plus) list.push({ key: "new-sprint", label: tr("دورة جديدة", "New sprint"), weight: 0.3, look: "add", keep: true, press: () => setWriting("new-sprint") });
      put({ node: open, nodes: list, empty: tr("لا دورات بعد.", "No sprints yet.") });
      if (backlog) {
        const nodes = withFind(taskNodes(project, waiting, people, f, today));
        if (plus && waiting.length && sprints.some((s) => !isClosed(s))) nodes.push({ key: "plan-backlog", label: tr("وزّعها على الدورات", "Put into sprints"), weight: 0.3, face: <Split />, keep: true, press: () => setWriting("plan-backlog") });
        put({ node: rest, nodes, empty: tr("كل المهام غير المنجزة في دورات.", "Every unfinished task is in a sprint.") });
      } else if (sprint) {
        const inside = tasks.filter((t) => t.sprint_id === sprint.id && (!keep || keep(t)));
        const nodes = withFind(taskNodes(project, inside, people, f, today));
        if (plus && canCloseSprint(sprint, today)) nodes.push({ key: "end-sprint", label: tr("أنهِ الدورة", "End the sprint"), weight: 0.3, face: <Flag />, keep: true, press: () => setWriting("end-sprint") });
        if (plus && !isClosed(sprint)) nodes.push({ key: "edit-sprint", label: tr("تعديل الدورة", "Edit the sprint"), weight: 0.2, face: <Pencil />, keep: true, press: () => setWriting("edit-sprint") });
        put({ node: sprintNode(project, sprint, tasks, f, today), nodes, empty: isClosed(sprint) ? tr("لم تُنجز فيها مهام.", "No task was finished in it.") : tr("لا مهام فيها. أضفها من «قائمة الانتظار».", "No tasks in it. Add them from the backlog.") });
      }
    } else if (tool === "settings") {
      const nodes = settingsNodes({ base, tr, members: members.length, project, github: hasGithub });
      if (mayTemplate) nodes.push({ key: "save-template", label: tr("احفظ كقالب", "Save as template"), weight: 0.2, face: <Copy />, keep: true, press: () => setWriting("save-template") });
      put({ node: open, nodes });
      const shown = part && nodes.find((n) => n.key === `set-${part}`);
      if (shown) put({ node: shown, nodes: [] });
    } else put({ node: open, nodes: [] });
    return all;
  }, [node, tool, more, found, project, users, people, sprints, tasks, keep, f, tr, today, base, manage, done, hasGithub, mayTemplate, user, person, sprint, backlog, part, setWriting]);
  useLevels(depth, levels);

  const top = levels[levels.length - 1];
  const up = levels[levels.length - 2]?.node.href ?? base;
  const close = () => setWriting(null);
  const openTool = levels[1]?.node.href ? tool : null;
  return (
    <>
      {tool === "info" && (
        <MapWindow title={nameOf(project, lang)} onClose={() => go(up)}>
          <ProjectAbout project={project} user={user} users={users} done={tasks.filter((t) => isFinished(project, t)).length} total={tasks.length} />
        </MapWindow>
      )}
      {openTool === "files" && (
        <MapWindow title={tr("ملفات المشروع", "Project files")} onClose={() => go(up)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted">{done ? tr("ملفات المشروع وتقارير إغلاقه.", "The project's files and its closing reports.") : tr("الملفات التي تخص المشروع كله. ملفات كل مهمة في نافذتها.", "Files for the whole project. Each task's files are in its own window.")}</p>
            <AttachmentsPanel owner={{ type: "project", id: project.id }} canAdd={canTakePart(user, project) || canAddClosingNotes(user, project)} canManage={manage || canAddClosingNotes(user, project)} />
          </div>
        </MapWindow>
      )}
      {openTool === "notes" && (
        <MapWindow title={tr("ملاحظات الإغلاق", "Closing notes")} onClose={() => go(up)}>
          <ProjectNotes project={project} user={user} people={people} inWindow />
        </MapWindow>
      )}
      {openTool === "timeline" && (
        <MapWindow title={tr("الجدول الزمني", "Timeline")} size="page" bare onClose={() => go(up)}>
          <ProjectTimeline project={project} tasks={tasks} users={users} sprints={sprints} />
        </MapWindow>
      )}
      {openTool === "tasks" && (
        <MapWindow title={tr("غيّر عدة مهام", "Change several tasks")} size="page" onClose={() => go(up)}>
          <ProjectTaskList project={project} tasks={tasks} users={users} />
        </MapWindow>
      )}
      {part && (
        <MapWindow key={part} title={top.node.label} onClose={() => go(up)}>
          {part === "github" ? <GithubSettingsTab projectId={project.id} canEdit={manage} /> : <SettingsPart part={part} project={project} user={user} users={users} sprints={sprints} />}
        </MapWindow>
      )}

      <NearNode node={writing ?? undefined}>
        {writing === "edit-members" && <MembersDialog project={project} people={users} onClose={close} />}
        {writing === "new-sprint" && <SprintDialog projectId={project.id} onClose={close} />}
        {writing === "edit-sprint" && sprint && <SprintDialog projectId={project.id} sprint={sprint} onClose={close} onRemoved={() => go(`${base}?open=sprints`)} />}
        {writing === "end-sprint" && sprint && <EndSprintDialog sprint={sprint} sprints={sprints} numbers={sprintNumbers(project, sprint, tasks)} onClose={close} onDone={close} />}
        {writing === "plan-backlog" && <PlanBacklogDialog project={project} sprints={sprints} tasks={tasks} users={users} onClose={close} />}
        {writing === "save-template" && <SaveTemplateDialog project={project} open onClose={close} />}
        {writing === "find" && <FindDialog list={findable(levels.length > 1 ? top.nodes : taskNodes(project, tasks, people, f, today))} label={tr("ابحث في المهام", "Search the tasks")} placeholder={tr("اسم المهمة أو رقمها أو صاحبها", "A task's name, number or person")} onClose={close} />}
      </NearNode>
    </>
  );
}

type Part = SettingsPartKey | "github";
const partOf = (asked: string | null, github: boolean): Part | null => (asked === "github" ? (github ? "github" : null) : (SETTINGS_PARTS.find((p) => p === asked) ?? null));

/** The parts of the settings, one node each, named as on the settings page. */
function settingsNodes({ base, tr, members, project, github }: { base: string; tr: (ar: string, en: string) => string; members: number; project: Project; github: boolean }): MapNode[] {
  const part = (key: Part, label: string, face: React.ReactNode, note?: string, weight = 0.35): MapNode => ({ key: `set-${key}`, label, href: `${base}/settings?part=${key}`, face, note, weight });
  return [
    part("details", tr("البيانات", "Details"), <Info />, tr("الاسم والمواعيد", "Name and dates"), 0.6),
    part("members", tr("الأعضاء", "Members"), <Users />, tr(arN(members, W.member), enN(members, W.member))),
    part("statuses", tr("الحالات", "Statuses"), <ListChecks />, tr("مراحل سير المهمة", "The states a task goes through")),
    part("phases", tr("المراحل", "Phases"), <Milestone />, project.phases.length ? String(project.phases.length) : tr("لا مراحل", "None")),
    ...(project.uses_sprints ? [part("sprints", tr("الدورات", "Sprints"), <CalendarRange />)] : []),
    ...(github ? [part("github", "GitHub", <GitBranch />)] : []),
    part("history", tr("سجل المشروع", "History"), <History />, tr("من غيّر ماذا", "Who changed what")),
  ];
}
