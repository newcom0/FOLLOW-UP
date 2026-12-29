import { AlertTriangle, Save } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui";

/**
 * What was changed and not saved yet, along the bottom of a window (the Nodes map; the pages have a bar across the
 * screen). `errors`: how to fix what keeps it from being saved.
 */
export function DraftBar({ count, errors, busy, onUndo, onSave }: { count: number; errors?: React.ReactNode; busy: boolean; onUndo: () => void; onSave: () => void }) {
  const { tr } = useFmt();
  return (
    <div role="region" aria-label={tr("حفظ التغييرات", "Save the changes")} className="sticky -bottom-[1.15rem] z-20 -mx-[1.15rem] mt-4 -mb-[1.15rem] flex flex-wrap items-center gap-2 border-t border-line bg-card px-[1.15rem] py-3">
      <p className="me-auto flex min-w-0 items-center gap-2 text-sm font-medium">
        {errors && <AlertTriangle size={16} aria-hidden="true" className="shrink-0 text-danger" />}
        <span>{errors || tr(`لم تُحفظ بعد (${count})`, `Not saved yet (${count})`)}</span>
      </p>
      <Button size="sm" variant="secondary" disabled={busy} onClick={onUndo}>
        {tr("تراجع", "Undo")}
      </Button>
      <Button size="sm" onClick={onSave} disabled={busy || !!errors}>
        <Save size={14} aria-hidden="true" />
        {tr("احفظ", "Save")}
      </Button>
    </div>
  );
}
