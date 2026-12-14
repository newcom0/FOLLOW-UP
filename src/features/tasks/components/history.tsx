import Link from "next/link";
import { Avatar, PRIORITY, PersonName } from "@/shared/ui";
import type { Project, Sprint } from "@/features/projects";
import { boardHref } from "@/shared/lib/board-link";
import type { Priority, User } from "@/shared/api/types";
import { useFmt, type Fmt } from "@/shared/lib/i18n";
import { statusOf } from "../rules";
import type { Task, TaskEvent } from "../types";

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
 * The task's log, newest first: who did what, and when (the date and the time, then how long ago). Read-only: nobody
 * can edit or hide a line (the brief).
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
  const list = [...events].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <ol className="flex flex-col">
      {list.map((e) => {
        const actor = people.get(e.actor_id);
        const name = actor ? (fmt.lang === "en" && actor.name_en ? actor.name_en : actor.name) : "-";
        return (
          <li key={e.id} className="flex gap-3 border-b border-line py-3 last:border-0">
            {actor && <Avatar user={actor} size="sm" className="mt-0.5" />}
            <div className="flex min-w-0 flex-col gap-0.5 text-sm">
              <p>
                <b className="font-semibold">{actor ? <PersonName person={actor} projects={[project]} /> : name}</b> <EventLine e={e} text={eventText(e, fmt, project, people)} target={eventTarget(e, project, people, tasks, sprints)} project={project} />
              </p>
              {e.note && <p className="text-[13px] text-muted">«{e.note}»</p>}
              <p className="text-xs text-faint">
                <time dateTime={e.at} className="num">
                  {fmt.dateTime(e.at)}
                </time>
                {/* "How long ago" only while it says more than the date (a week; after that it is the date again). */}
                {withinWeek(e.at) && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{fmt.ago(e.at)}</span>
                  </>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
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
    const at = [name_en, name].filter(Boolean).map((n) => text.lastIndexOf(n!)).find((i) => i >= 0) ?? -1;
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
  const m = code && text.includes(code) ? { index: text.lastIndexOf(code), part: code } : (() => {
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
