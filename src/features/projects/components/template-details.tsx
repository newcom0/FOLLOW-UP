import { FolderPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui";
import { canRemoveTemplate } from "../rules";
import type { ProjectTemplate } from "../types";
import { DeleteTemplateDialog } from "./delete-template-dialog";

/**
 * What one template gives a new project, in a small window (the Nodes map): its statuses, phases and tasks, a button to
 * start a project from it (`onStart`, for who may create one) and, for who may, one to remove it.
 */
export function TemplateDetails({ template: t, user, users, onStart, onDeleted }: { template: ProjectTemplate; user: User; users: User[]; onStart?: () => void; onDeleted: () => void }) {
  const { tr, lang, day, num } = useFmt();
  const [asking, setAsking] = useState(false);
  const maker = users.find((u) => u.id === t.created_by);
  const by = maker ? (lang === "en" && maker.name_en ? maker.name_en : maker.name) : "-";
  const comma = tr("، ", ", ");
  return (
    <div className="flex flex-col gap-4">
      {t.description && (
        <p dir="auto" className="leading-relaxed whitespace-pre-wrap">
          {t.description}
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-3 text-sm">
        <dt className="text-muted">{tr("الحالات", "Statuses")}</dt>
        <dd>{t.statuses.map((s) => (lang === "en" ? s.name_en : s.name)).join(comma)}</dd>
        <dt className="text-muted">{tr("المراحل", "Phases")}</dt>
        <dd dir="auto">{t.phases.join(comma) || tr("بلا مراحل", "None")}</dd>
        <dt className="text-muted">{tr("الدورات", "Sprints")}</dt>
        <dd>{t.uses_sprints ? tr("يعمل بالدورات", "Uses sprints") : tr("بلا دورات", "None")}</dd>
        <dt className="text-muted">{tr("المهام", "Tasks")}</dt>
        <dd>
          {t.tasks.length ? (
            <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto">
              {t.tasks.map((x, i) => (
                <li key={i} dir="auto">
                  {x.title}
                </li>
              ))}
            </ul>
          ) : (
            tr("بلا مهام", "None")
          )}
        </dd>
      </dl>
      <p className="border-t border-line pt-4 text-xs text-muted">
        {tr(`أنشأه ${by} في ${day(t.created_at)}`, `Made by ${by} on ${day(t.created_at)}`)}
        {t.from_project && <span dir="auto">{tr(` من مشروع «${t.from_project}»`, ` from the project "${t.from_project}"`)}</span>}
        {t.tasks.length > 0 && tr(`. تُنسخ مهامه (${num(t.tasks.length)}) بلا مسؤول ولا تواريخ.`, `. Its ${t.tasks.length} tasks are copied with no person and no dates.`)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {onStart && (
          <Button pill onClick={onStart}>
            <FolderPlus size={16} aria-hidden="true" />
            {tr("ابدأ مشروعاً منه", "Start a project from it")}
          </Button>
        )}
        {canRemoveTemplate(user, t) && (
          <Button variant="ghost" pill onClick={() => setAsking(true)}>
            <Trash2 size={15} aria-hidden="true" />
            {tr("احذف القالب", "Remove the template")}
          </Button>
        )}
      </div>
      <DeleteTemplateDialog template={asking ? t : null} onClose={() => setAsking(false)} onDeleted={onDeleted} />
    </div>
  );
}
