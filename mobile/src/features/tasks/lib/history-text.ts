// One line of a task's log in words ("moved it from «To do» to «Done»"), the same wording as the website's log
// (src/features/tasks/components/history.tsx, which is a web screen the app can't load, so its words are kept here).
import type { Project } from "@/features/projects";
import type { Priority, User } from "@/shared/api/types";
import { statusOf } from "@/features/tasks/rules";
import type { TaskEvent } from "@/features/tasks/types";
import { PRIORITY } from "~/shared/ui";
import type { Fmt } from "~/shared/lib/i18n";

export function eventText(e: TaskEvent, fmt: Fmt, project: Pick<Project, "statuses" | "phases">, people: Map<number, User>) {
  const { tr, lang, day } = fmt;
  const status = (key?: string) => {
    const s = key ? statusOf(project, key) : undefined;
    return `«${s ? (lang === "en" ? s.name_en : s.name) : (key ?? "-")}»`;
  };
  const person = (id?: string) => {
    const u = id ? people.get(Number(id)) : undefined;
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const phase = (id?: string) => `«${project.phases.find((ph) => String(ph.id) === id)?.name ?? "-"}»`;
  const priority = (p?: string) => (p && p in PRIORITY ? tr(PRIORITY[p as Priority].ar, PRIORITY[p as Priority].en) : "-");

  switch (e.kind) {
    case "created":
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
