import { Eye, EyeOff } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, useToast } from "@/shared/ui";
import type { MonitorNote } from "../types";

/** On a request of mine: put it out of sight, or bring it back. Only my own list changes (../hidden.ts). */
export function HideRequest({ note, away, hide, show, onDone }: { note: MonitorNote; away: MonitorNote[]; hide: (notes: MonitorNote[]) => void; show: (notes: MonitorNote[]) => void; onDone?: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const gone = away.some((n) => n.id === note.id);
  const press = () => {
    (gone ? show : hide)([note]);
    toast(gone ? tr("عاد الطلب إلى قائمتك.", "The request is back on your list.") : tr("أُخفي الطلب. تجده في «المخفية».", "The request is hidden. It is in “Hidden”."));
    onDone?.();
  };
  return (
    <Button variant="ghost" size="sm" onClick={press} className="relative z-10">
      {gone ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
      {gone ? tr("أظهره", "Show it") : tr("أخفِه", "Hide it")}
    </Button>
  );
}
