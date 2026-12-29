import { MessageSquarePlus, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AttachmentsPanel } from "@/features/attachments";
import { GithubPanel } from "@/features/github";
import { canManageProject } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { Button, CopyText, Facts, LinkedText, PriorityPill, StatusPill, tabPanel, WindowFoot, WindowLead, WindowPart, WindowTabs } from "@/shared/ui";
import type { TaskParts } from "../pages/task-page";
import { statusOf } from "../rules";
import { Subtasks } from "./subtasks";
import { useTaskFacts } from "./task-facts";

type Tab = "details" | "steps" | "comments" | "files" | "log";

/**
 * A task in the window of its node (the Nodes map): its code and where it stands under the title, what it is, its
 * sub-tasks, its comments, its files and its log each in a tab, and what can be done with it at the foot.
 * `toComments`: opens at the comments; another number goes there again.
 */
export function TaskWindow({ task, project, user, users, people, subtasks, epics, comments, history, late, reload, parts, toComments }: TaskParts) {
  const { tr, num, due } = useFmt();
  const [tab, setTab] = useState<Tab>(toComments ? "comments" : "details");
  const [gone, setGone] = useState(toComments);
  if (gone !== toComments) {
    setGone(toComments);
    if (toComments) setTab("comments");
  }
  const all = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Asked for the comments (and not only looking): the box to write one is in sight.
    if (toComments) all.current?.querySelector("#comment-form")?.scrollIntoView({ block: "nearest" });
  }, [toComments]);
  const facts = useTaskFacts({ task, project, people, epics, late: late > 0, onLog: () => setTab("log") });
  const status = statusOf(project, task.status);
  const id = `task-${task.id}`;
  const write = () => {
    setTab("comments");
    requestAnimationFrame(() => {
      const box = all.current?.querySelector<HTMLElement>("#comment-form textarea");
      box?.scrollIntoView({ block: "nearest" });
      box?.focus({ preventScroll: true });
    });
  };

  return (
    <>
      <WindowLead>
        <CopyText value={task.code} dir="ltr" className="rtl:flex-row-reverse" />
        {status && <StatusPill status={status} />}
        <PriorityPill priority={task.priority} />
        {late > 0 && <span className="font-medium text-danger">{due(-late)}</span>}
      </WindowLead>
      <WindowTabs
        id={id}
        label={tr("أجزاء المهمة", "The task's parts")}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "details", label: tr("التفاصيل", "Details") },
          ...(subtasks ? [{ key: "steps" as const, label: tr("الفرعية", "Sub-tasks"), count: subtasks.length ? `${num(subtasks.filter((s) => s.done).length)}/${num(subtasks.length)}` : undefined }] : []),
          { key: "comments", label: tr("التعليقات", "Comments"), count: comments.length ? num(comments.length) : undefined },
          { key: "files", label: tr("الملفات", "Files") },
          { key: "log", label: tr("السجل", "Log") },
        ]}
      />
      <div ref={all} {...tabPanel(id, tab)} className="win-stack">
        {tab === "details" && (
          <>
            {parts.notices}
            {parts.status}
            <WindowPart title={tr("الوصف والمطلوب", "Description")}>
              {task.description ? (
                <p dir="auto" className="leading-relaxed whitespace-pre-wrap select-text">
                  <LinkedText text={task.description} />
                </p>
              ) : (
                <p className="text-sm text-faint">{tr("لا يوجد وصف.", "No description.")}</p>
              )}
            </WindowPart>
            <WindowPart title={tr("المعلومات", "Information")}>
              <Facts items={[...facts.who, ...facts.days, ...facts.place, ...facts.past]} />
            </WindowPart>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-5 empty:hidden [&>section]:basis-full">{parts.links}</div>
          </>
        )}
        {tab === "steps" && subtasks && <Subtasks task={task} project={project} user={user} users={users} list={subtasks} onChanged={reload} />}
        {tab === "comments" && parts.comments}
        {tab === "files" && (
          <>
            <AttachmentsPanel owner={{ type: "task", id: task.id }} canAdd={parts.mayWrite} canManage={canManageProject(user, project)} />
            <GithubPanel owner={{ type: "task", id: task.id }} />
          </>
        )}
        {tab === "log" && (history.length ? parts.log : <p className="text-sm text-muted">{tr("لا شيء في السجل بعد.", "Nothing in the log yet.")}</p>)}
      </div>
      {tab !== "comments" && (parts.onEdit || parts.mayWrite) && (
        <WindowFoot>
          {parts.onEdit && (
            <Button onClick={parts.onEdit}>
              <Pencil size={15} aria-hidden="true" />
              {tr("تعديل", "Edit")}
            </Button>
          )}
          {parts.mayWrite && (
            <Button variant={parts.onEdit ? "secondary" : "primary"} onClick={write}>
              <MessageSquarePlus size={15} aria-hidden="true" />
              {tr("اكتب تعليقاً", "Write a comment")}
            </Button>
          )}
        </WindowFoot>
      )}
    </>
  );
}
