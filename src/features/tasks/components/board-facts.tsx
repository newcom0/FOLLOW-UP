import type { ProjectCounts } from "@/features/projects";
import type { BoardShow } from "@/shared/lib/board-link";
import { useFmt } from "@/shared/lib/i18n";
import { Rolling } from "@/shared/ui/animate";

/**
 * What needs you here, as four small nodes on one line: a press shows only those tasks, a second press shows all again.
 * Late and stopped have the red point while there are some.
 */
export function BoardFacts({ counts, show, onShow }: { counts: ProjectCounts; show: BoardShow; onShow: (show: BoardShow) => void }) {
  const { tr, num } = useFmt();
  const facts: { key: Exclude<BoardShow, "">; label: string; n: number; bad?: boolean }[] = [
    { key: "open", label: tr("مهام مفتوحة", "Open tasks"), n: counts.total - counts.done },
    { key: "late", label: tr("متأخرة", "Late"), n: counts.late, bad: counts.late > 0 },
    { key: "blocked", label: tr("متوقفة", "Blocked"), n: counts.blocked, bad: counts.blocked > 0 },
    { key: "review", label: tr("قيد المراجعة", "In review"), n: counts.inReview },
  ];
  return (
    <ul className="bd-facts" aria-label={tr("ما يحتاجك في هذا المشروع", "What needs you in this project")}>
      {facts.map((f, i) => (
        <li key={f.key}>
          <button type="button" aria-label={`${f.label} ${num(f.n)}`} aria-pressed={show === f.key} onClick={() => onShow(show === f.key ? "" : f.key)} className="bd-fact" data-bad={f.bad || undefined}>
            <span className="bd-fact-n num" data-tone={i}>
              <Rolling>{num(f.n)}</Rolling>
            </span>
            <span className="bd-fact-name">{f.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
