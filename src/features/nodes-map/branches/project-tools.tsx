"use client";

import { ChartGantt, Files, GitBranch, History, Info, ListChecks, Milestone, NotebookPen, Settings, TrendingUp, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { AttachmentsPanel } from "@/features/attachments";
import { GithubSettingsTab } from "@/features/github";
import { MemberProfile } from "@/features/profile";
import {
  canAddClosingNotes,
  canChangeMembers,
  canManageProject,
  isFinished,
  MembersDialog,
  ProjectAbout,
  ProjectNotes,
  SETTINGS_PARTS,
  SettingsPart,
  type Project,
  type SettingsPartKey,
} from "@/features/projects";
import { ProjectTaskList, ProjectTimeline, type Task } from "@/features/tasks";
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
import { mayChangeSeveral, membersOf, projectMemberNode, severalNode, tasksFor, type Tool } from "../project-things";
import { findable, findNode, MANY, projectHref, taskNodes } from "../work";

/** What is being written (or searched) beside its node. */
type Writing = "edit-members" | "find";

/**
 * What a project has beside its tracks, one node each: what it is, its board, conversation, bugs, files, people,
 * timeline, closing notes and settings, and in a big one its late, blocked and waiting tasks and a search. Each is
 * nodes again (a person) or one small window (the files, one part of the settings).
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
  tasks,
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
  tasks: Task[];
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
  // The open member whose window was closed: their tasks stay round them, a press on them brings it back.
  const [shut, setShut] = useState<number>();
  const hasGithub = featureOn(live, "github", user.role);
  const part = tool === "settings" && manage ? partOf(here.query.get("part"), hasGithub) : null;

  const levels = useMemo<MapLevel[]>(() => {
    const members = membersOf(project, users, tasks);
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
      const names: Partial<Record<Tool, string>> = { notes: tr("ملاحظات الإغلاق", "Closing notes"), settings: tr("الإعدادات", "Settings"), timeline: tr("الجدول الزمني", "Timeline"), tasks: several.label };
      const why: Partial<Record<Tool, string>> = {
        notes: tr("ملاحظات الإغلاق تُكتب بعد انتهاء المشروع.", "Closing notes are written once the project has ended."),
        settings: tr("الإعدادات لمسؤول المشروع والمدير التنفيذي.", "The settings are for the project's leader and the CEO."),
        timeline: tr("لا مهام في المشروع بعد.", "No tasks in the project yet."),
        tasks: tr("لا مهام هنا تستطيع أن تغيّرها معاً.", "There are no tasks here that you can change together."),
      };
      return [...all, { node: { key: tool, label: names[tool as Tool] ?? "", weight: 0.4 }, nodes: [], state: "ready", empty: why[tool as Tool] }];
    }
    const put = (level: Omit<MapLevel, "state">) => all.push({ ...level, state: "ready" });

    if (tool === "members") {
      const nodes = members.map((m) => projectMemberNode(project, m, f));
      if (canChangeMembers(user, project) && !done) nodes.push({ key: "edit-members", label: tr("أضف أو أزل", "Add or remove"), weight: 0.3, look: "add", keep: true, press: () => setWriting("edit-members") });
      put({ node: open, nodes });
      const who = person && members.find((m) => m.user.id === person.id);
      if (who) {
        const own = withFind(taskNodes(project, tasksFor(project, tasks, who.user.id), people, f, today));
        const file = personHref(user, who.user, [project]);
        if (file) own.push({ key: "person-file", label: tr("أداؤه", "Performance"), note: tr("عمله وتقييماته", "Work and ratings"), href: file, weight: 0.3, face: <TrendingUp />, keep: true });
        put({ node: projectMemberNode(project, who, f), nodes: own, empty: tr("لا مهام مفتوحة له في هذا المشروع.", "No open tasks in this project."), again: () => setShut(undefined) });
      }
    } else if (tool === "settings") {
      const nodes = settingsNodes({ base, tr, members: members.length, project, github: hasGithub });
      put({ node: open, nodes });
      const shown = part && nodes.find((n) => n.key === `set-${part}`);
      if (shown) put({ node: shown, nodes: [] });
    } else put({ node: open, nodes: [] });
    return all;
  }, [node, tool, more, found, project, users, people, tasks, f, tr, today, base, manage, done, hasGithub, user, person, part, setWriting]);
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
      {person && shut !== person.id && !writing && (
        <MapWindow title={nameOf(person, lang)} onClose={() => setShut(person.id)}>
          <MemberProfile key={person.id} id={person.id} />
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
          <ProjectTimeline project={project} tasks={tasks} users={users} />
        </MapWindow>
      )}
      {openTool === "tasks" && (
        <MapWindow title={tr("غيّر عدة مهام", "Change several tasks")} size="page" onClose={() => go(up)}>
          <ProjectTaskList project={project} tasks={tasks} users={users} />
        </MapWindow>
      )}
      {part && (
        <MapWindow key={part} title={top.node.label} onClose={() => go(up)}>
          {part === "github" ? <GithubSettingsTab projectId={project.id} canEdit={manage} /> : <SettingsPart part={part} project={project} user={user} users={users} />}
        </MapWindow>
      )}

      <NearNode node={writing ?? undefined}>
        {writing === "edit-members" && <MembersDialog project={project} people={users} onClose={close} />}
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
    ...(github ? [part("github", "GitHub", <GitBranch />)] : []),
    part("history", tr("سجل المشروع", "History"), <History />, tr("من غيّر ماذا", "Who changed what")),
  ];
}
