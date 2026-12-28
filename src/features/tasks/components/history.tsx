import {
  ArrowLeftRight,
  BadgeCheck,
  Ban,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  Layers,
  Link2,
  MessageSquare,
  Paperclip,
  Pencil,
  Play,
  Plus,
  Send,
  Signal,
  Timer,
  Trash2,
  Type,
  Undo2,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar, LinkedText, PRIORITY, PersonName, StatusPill, TONE_CLASS, usePaged } from "@/shared/ui";
import type { Project, Sprint } from "@/features/projects";
import { boardHref } from "@/shared/lib/board-link";
import type { Priority, StatusTone, User } from "@/shared/api/types";
import { cn } from "@/shared/lib/utils";
import { useFmt, type Fmt } from "@/shared/lib/i18n";
import { statusOf } from "../rules";
import type { Task, TaskEvent, TaskEventKind } from "../types";

/** Each kind of step: its sign on the timeline and its short name (the whole sentence shows when it is opened). */
const STEP: Record<TaskEventKind, { icon: LucideIcon; ar: string; en: string }> = {
  created: { icon: Plus, ar: "أُنشئت المهمة", en: "Task created" },
  status: { icon: ArrowLeftRight, ar: "نُقلت إلى", en: "Moved to" },
  blocked: { icon: Ban, ar: "أُوقفت", en: "Blocked" },
  unblocked: { icon: Play, ar: "استؤنفت إلى", en: "Unblocked to" },
  approval_requested: { icon: Send, ar: "طلب اعتماد", en: "Approval asked" },
  approved: { icon: BadgeCheck, ar: "اعتُمد إكمالها", en: "Approved as done" },
  rejected: { icon: Undo2, ar: "أُعيدت إلى", en: "Sent back to" },
  helpers: { icon: Users, ar: "المشاركون", en: "Participants" },
  assignee: { icon: UserRound, ar: "الإسناد", en: "Assignee" },
  due: { icon: CalendarClock, ar: "موعد التسليم", en: "Due date" },
  start: { icon: CalendarDays, ar: "تاريخ البدء", en: "Start date" },
  priority: { icon: Signal, ar: "الأولوية", en: "Priority" },
  title: { icon: Type, ar: "العنوان", en: "Title" },
  description: { icon: Pencil, ar: "الوصف", en: "Description" },
  dependency_added: { icon: Link2, ar: "تبعية جديدة", en: "New dependency" },
  dependency_removed: {
    icon: Link2,
    ar: "أُزيلت تبعية",
    en: "Dependency removed",
  },
  sprint: { icon: Timer, ar: "الدورة", en: "Sprint" },
  phase: { icon: Layers, ar: "المرحلة", en: "Phase" },
  comment: { icon: MessageSquare, ar: "تعليق", en: "Comment" },
  attachment_added: { icon: Paperclip, ar: "ملف مرفق", en: "File attached" },
  attachment_removed: { icon: Trash2, ar: "ملف محذوف", en: "File removed" },
};

/** The status a step moved the task to, when it did: its colour tints the step's sign. */
const MOVES = new Set<TaskEventKind>(["status", "unblocked", "rejected"]);

/**
 * What a history line points at, as a link at its end: the person it was given to, the task it waits for, its phase or
 * its sprint. The words stay in eventText; this only says where a press goes.
 */
function eventTarget(e: TaskEvent, project: Pick<Project, "id">, people: Map<number, User>, tasks: Pick<Task, "id" | "code">[], sprints: Pick<Sprint, "id" | "name">[]) {
  switch (e.kind) {
    case "assignee": {
      const u = e.to ? people.get(Number(e.to)) : undefined;
      return u ? { person: u } : undefined;
    }
    case "dependency_added":
    case "dependency_removed": {
      const code = e.kind === "dependency_added" ? e.to : e.from;
      const t = tasks.find((x) => x.code === code);
      return t ? { href: `/tasks/${t.id}` } : undefined;
    }
    case "phase":
      return e.to ? { href: boardHref(project.id, { phase: Number(e.to) }) } : undefined;
    case "sprint": {
      const sp = sprints.find((x) => x.name === (e.to ?? e.from));
      return sp ? { href: boardHref(project.id, { sprint: sp.id }) } : undefined;
    }
  }
  return undefined;
}

/** One history line in words: "نقلها من «قيد التنفيذ» إلى «قيد المراجعة»". */
function eventText(e: TaskEvent, fmt: Fmt, project: Pick<Project, "statuses" | "phases">, people: Map<number, User>) {
  const { tr, lang, day } = fmt;
  const status = (key?: string) => {
    const s = key ? statusOf(project, key) : undefined;
    return `«${s ? (lang === "en" ? s.name_en : s.name) : key ?? "-"}»`;
  };
  const person = (id?: string) => {
    const u = id ? people.get(Number(id)) : undefined;
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const phase = (id?: string) => `«${project.phases.find((ph) => String(ph.id) === id)?.name ?? "-"}»`;
  const priority = (p?: string) => (p && p in PRIORITY ? tr(PRIORITY[p as Priority].ar, PRIORITY[p as Priority].en) : "-");

  switch (e.kind) {
    case "created":
      // `to`: the start day it was made with (older lines have none).
      return e.to ? tr(`أنشأ المهمة، وتبدأ في ${day(e.to)}`, `created the task, starting ${day(e.to)}`) : tr("أنشأ المهمة", "created the task");
    case "status":
      return tr(`نقلها من ${status(e.from)} إلى ${status(e.to)}`, `moved it from ${status(e.from)} to ${status(e.to)}`);
    case "blocked":
      return tr("أوقفها", "blocked it");
    case "unblocked":
      return tr(`أعادها من التوقف إلى ${status(e.to)}`, `unblocked it to ${status(e.to)}`);
    case "approval_requested":
      return tr("طلب اعتماد إكمالها", "asked to approve it as done");
    case "approved":
      return tr("اعتمد إكمالها", "approved it as done");
    case "rejected":
      return tr(`لم يعتمد إكمالها، وأعادها إلى ${status(e.to)}`, `sent it back to ${status(e.to)}`);
    case "helpers": {
      // from / to: the whole list before and after, as ids separated by commas.
      const ids = (v?: string) => (v ? v.split(",") : []);
      const added = ids(e.to).filter((x) => !ids(e.from).includes(x));
      const removed = ids(e.from).filter((x) => !ids(e.to).includes(x));
      const names = (list: string[]) => list.map(person).join(tr("، ", ", "));
      return [
        added.length ? tr(`أشرك ${names(added)} في المهمة`, `added ${names(added)} to the task`) : "",
        removed.length ? tr(`أخرج ${names(removed)} من المشاركين`, `took ${names(removed)} off the task`) : "",
      ]
        .filter(Boolean)
        .join(tr("، و", "; "));
    }
    case "assignee":
      return e.to ? tr(`أسندها إلى ${person(e.to)}`, `assigned it to ${person(e.to)}`) : tr("ألغى إسنادها", "unassigned it");
    case "due":
      return tr(`غيّر موعد التسليم من ${e.from ? day(e.from) : "-"} إلى ${e.to ? day(e.to) : "-"}`, `changed the due date from ${e.from ? day(e.from) : "-"} to ${e.to ? day(e.to) : "-"}`);
    case "start":
      return tr(`غيّر تاريخ البدء من ${e.from ? day(e.from) : "-"} إلى ${e.to ? day(e.to) : "-"}`, `changed the start date from ${e.from ? day(e.from) : "-"} to ${e.to ? day(e.to) : "-"}`);
    case "priority":
      return tr(`غيّر الأولوية إلى «${priority(e.to)}»`, `set the priority to "${priority(e.to)}"`);
    case "title":
      return tr("غيّر العنوان", "changed the title");
    case "description":
      return tr("عدّل الوصف", "edited the description");
    case "dependency_added":
      return tr(`جعلها تنتظر ${e.to ?? "-"}`, `made it wait for ${e.to ?? "-"}`);
    case "dependency_removed":
      return tr(`لم تعد تنتظر ${e.from ?? "-"}`, `it no longer waits for ${e.from ?? "-"}`);
    case "sprint":
      // from / to are the sprints' names; none = the backlog (no sprint).
      return e.to
        ? tr(`نقلها إلى الدورة «${e.to}»`, `moved it to the sprint "${e.to}"`)
        : tr(`أعادها من «${e.from ?? "-"}» إلى قائمة الانتظار`, `moved it from "${e.from ?? "-"}" back to the backlog`);
    case "phase":
      return e.to ? tr(`نقلها إلى مرحلة ${phase(e.to)}`, `moved it to the ${phase(e.to)} phase`) : tr("أخرجها من مرحلتها", "took it out of its phase");
    case "comment":
      return tr("أضاف تعليقاً", "commented");
    case "attachment_added":
      return tr(`أرفق الملف «${e.to ?? "-"}»`, `attached "${e.to ?? "-"}"`);
    case "attachment_removed":
      return tr(`حذف الملف «${e.from ?? "-"}»`, `removed the file "${e.from ?? "-"}"`);
  }
}

/** Less than a week ago: "how long ago" still says more than the date itself. */
const withinWeek = (iso: string, now = Date.now()) => now - new Date(iso).getTime() < 7 * 86_400_000;

/**
 * The task's log as a timeline, newest first (TSK-1151, 19 December 2026: "change the history into a timeline, like a
 * workflow; the details take space: show only the step, and the details when it is pressed"). Each step is one line on
 * a rail: its sign (tinted with the status a move went to), its short name, who did it and how long ago. Pressing it
 * opens the whole sentence (with its links), the note and the exact date and time. Read-only: nobody can edit or hide
 * a step (the brief).
 */
export function History({
  events,
  project,
  people,
  tasks = [],
  sprints = [],
}: {
  events: TaskEvent[];
  project: Project;
  people: Map<number, User>;
  /** The project's tasks and sprints, so "waits for TSK-…" and a sprint's name open them. */
  tasks?: Pick<Task, "id" | "code">[];
  sprints?: Pick<Sprint, "id" | "name">[];
}) {
  const fmt = useFmt();
  const { tr } = fmt;
  // "Show all" is a mode (it also opens steps that arrive later); `flipped` are the steps pressed against it.
  const [all, setAll] = useState(false);
  const [flipped, setFlipped] = useState<Set<number>>(() => new Set());
  const isOpen = (id: number) => all !== flipped.has(id);
  const list = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const toggle = (id: number) =>
    setFlipped((o) => {
      const next = new Set(o);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const allOpen = list.length > 0 && list.every((e) => isOpen(e.id));
  // 20 steps a page, the newest first (19 December 2026: every list in pages).
  const { items, pager, top } = usePaged(list, { label: tr("صفحات السجل", "History pages"), param: "history-page" });

  return (
    <div className="flex flex-col">
      {list.length > 0 && (
        <button
          type="button"
          aria-pressed={allOpen}
          onClick={() => {
            setAll(!allOpen);
            setFlipped(new Set());
          }}
          className="mt-2 self-end rounded-full px-3 py-1 text-xs font-medium text-accent-ink hover:bg-chip"
        >
          {allOpen ? tr("أخفِ التفاصيل", "Hide details") : tr("اعرض التفاصيل كلها", "Show all details")}
        </button>
      )}
      <ol ref={top} className="flex scroll-mt-24 flex-col py-1">
        {items.map((e, i) => {
          const actor = people.get(e.actor_id);
          const name = actor ? (fmt.lang === "en" && actor.name_en ? actor.name_en : actor.name) : "-";
          const step = STEP[e.kind] ?? {
            icon: Pencil,
            ar: "تغيير",
            en: "Change",
          };
          const Icon = step.icon;
          const to = MOVES.has(e.kind) && e.to ? statusOf(project, e.to) : undefined;
          const tone: StatusTone | undefined = to?.tone ?? (e.kind === "approved" ? "done" : e.kind === "blocked" ? "blocked" : undefined);
          const shown = isOpen(e.id);
          const detailsId = `step-${e.id}`;
          return (
            <li key={e.id} className="flex gap-3">
              {/* The rail: a line through every step's sign (none above the newest, none below the oldest). */}
              <div aria-hidden="true" className="relative flex w-8 shrink-0 justify-center">
                <span className={cn("absolute w-px bg-line", i === 0 ? "top-4" : "top-0", i === items.length - 1 ? "h-4" : "bottom-0")} />
                <span
                  className={cn(
                    "relative mt-1.5 flex size-8 items-center justify-center rounded-full border border-line",
                    tone ? TONE_CLASS[tone].pill : "bg-card text-muted",
                  )}
                >
                  <Icon size={14} />
                </span>
              </div>
              <div className="min-w-0 flex-1 border-b border-line pb-1 last:border-0">
                <button
                  type="button"
                  aria-expanded={shown}
                  aria-controls={detailsId}
                  onClick={() => toggle(e.id)}
                  className="flex w-full items-center gap-2 rounded-lg py-2.5 text-start text-sm hover:bg-chip/60"
                >
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium">{tr(step.ar, step.en)}</span>
                    {to && <StatusPill status={to} />}
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                      {actor && (
                      <span aria-hidden="true">
                        <Avatar user={actor} size="sm" className="size-5 text-[9px]" />
                      </span>
                    )}
                      <span className="truncate">{name}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-faint">{withinWeek(e.at) ? fmt.ago(e.at) : fmt.day(e.at)}</span>
                  <ChevronDown size={15} aria-hidden="true" className={cn("shrink-0 text-faint transition-transform", shown && "rotate-180")} />
                </button>
                {shown && (
                  <div id={detailsId} className="flex flex-col gap-1 pb-3 text-sm">
                    <p>
                      <b className="font-semibold">{actor ? <PersonName person={actor} projects={[project]} /> : name}</b>{" "}
                      <EventLine e={e} text={eventText(e, fmt, project, people)} target={eventTarget(e, project, people, tasks, sprints)} project={project} />
                    </p>
                    {e.note && <p className="text-[13px] text-muted">«<LinkedText text={e.note} />»</p>}
                    <p className="text-xs text-faint">
                      <time dateTime={e.at} className="num">
                        {fmt.dateTime(e.at)}
                      </time>
                      {withinWeek(e.at) && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{fmt.ago(e.at)}</span>
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {pager}
    </div>
  );
}

/**
 * The line's words, with the part it points at as a link: the person's name, or the last «…» / task code in the
 * sentence. When nothing can be linked, the words as they are.
 */
function EventLine({ e, text, target, project }: { e: TaskEvent; text: string; target?: { person?: User; href?: string }; project: Project }) {
  if (!target) return <>{text}</>;
  if (target.person) {
    const { name, name_en } = target.person;
    const at =
      [name_en, name]
        .filter(Boolean)
        .map((n) => text.lastIndexOf(n!))
        .find((i) => i >= 0) ?? -1;
    if (at < 0) return <>{text}</>;
    const shown = text.startsWith(name, at) ? name : name_en!;
    return (
      <>
        {text.slice(0, at)}
        <PersonName person={target.person} projects={[project]} className="font-medium">
          {shown}
        </PersonName>
        {text.slice(at + shown.length)}
      </>
    );
  }
  // The linked part: a task code ("TSK-109"), else the last quoted name («…» or "…").
  const code = e.kind === "dependency_added" ? e.to : e.kind === "dependency_removed" ? e.from : undefined;
  const m =
    code && text.includes(code)
      ? { index: text.lastIndexOf(code), part: code }
      : (() => {
          const q = [...text.matchAll(/«[^»]+»|"[^"]+"/g)].at(-1);
          return q ? { index: q.index!, part: q[0] } : undefined;
        })();
  if (!m) return <>{text}</>;
  return (
    <>
      {text.slice(0, m.index)}
      <Link href={target.href!} className="font-medium text-accent-ink hover:underline" dir={code ? "ltr" : undefined}>
        {m.part}
      </Link>
      {text.slice(m.index + m.part.length)}
    </>
  );
}
