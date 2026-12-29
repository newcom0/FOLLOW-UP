// What was changed and not saved yet, a twin of the website's bar: there it stays along the bottom of the window while the
// page goes by under it. Here a window has a foot of its own that is always in sight, so it stands in that.
import { WindowFoot } from "@/shared/ui/window-parts";
import type { DraftBar as WebBar } from "@web/features/advanced/components/draft-bar";
import type { ComponentProps } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui";

export function DraftBar({ count, errors, busy, onUndo, onSave }: ComponentProps<typeof WebBar>) {
  const { tr } = useFmt();
  return (
    <WindowFoot>
      <p className="me-auto flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
        {errors && <AlertTriangle size={16} aria-hidden="true" className="shrink-0 text-danger" />}
        <span className="min-w-0">{errors || tr(`لم تُحفظ بعد (${count})`, `Not saved yet (${count})`)}</span>
      </p>
      <Button size="sm" variant="secondary" disabled={busy} onClick={onUndo}>
        {tr("تراجع", "Undo")}
      </Button>
      <Button size="sm" onClick={onSave} disabled={busy || !!errors}>
        <Save size={14} aria-hidden="true" />
        {tr("احفظ", "Save")}
      </Button>
    </WindowFoot>
  );
}
