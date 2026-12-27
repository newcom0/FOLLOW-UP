import { FolderPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Facts, WindowFoot, WindowPart } from "@/shared/ui";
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
    <div className="win-stack">
      {t.description && (
        <p dir="auto" className="leading-relaxed whitespace-pre-wrap">
          {t.description}
        </p>
      )}
      <Facts
        items={[
          { label: tr("الحالات", "Statuses"), value: t.statuses.map((s) => (lang === "en" ? s.name_en : s.name)).join(comma), wide: true },
          { label: tr("المراحل", "Phases"), value: <span dir="auto">{t.phases.join(comma) || tr("بلا مراحل", "None")}</span>, wide: true },
          { label: tr("الدورات", "Sprints"), value: t.uses_sprints ? tr("يعمل بالدورات", "Uses sprints") : tr("بلا دورات", "None") },
          { label: tr("أنشأه", "Made by"), value: by },
        ]}
      />
      <WindowPart title={tr("المهام", "Tasks")} action={<span className="num text-[13px] text-muted">{num(t.tasks.length)}</span>}>
        {t.tasks.length ? (
          <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto text-sm">
            {t.tasks.map((x, i) => (
              <li key={i} dir="auto">
                {x.title}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{tr("بلا مهام", "None")}</p>
        )}
      </WindowPart>
      <p className="text-xs leading-relaxed text-muted">
        {tr(`أُنشئ في ${day(t.created_at)}`, `Made on ${day(t.created_at)}`)}
        {t.from_project && <span dir="auto">{tr(` من مشروع «${t.from_project}»`, ` from the project "${t.from_project}"`)}</span>}
        {t.tasks.length > 0 && tr(`. تُنسخ مهامه (${num(t.tasks.length)}) بلا مسؤول ولا تواريخ.`, `. Its ${t.tasks.length} tasks are copied with no person and no dates.`)}
      </p>
      <WindowFoot>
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
      </WindowFoot>
      <DeleteTemplateDialog template={asking ? t : null} onClose={() => setAsking(false)} onDeleted={onDeleted} />
    </div>
  );
}
