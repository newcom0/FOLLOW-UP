import { Eye, EyeOff } from "lucide-react";
import { useMemo } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, useToast } from "@/shared/ui";
import { useHiddenAnnouncements } from "../hidden";
import type { Announcement } from "../types";

/** On an open announcement: put it out of my sight, or bring it back. Only my own list changes (../hidden.ts). */
export function HideAnnouncement({ a, small, onDone }: { a: Announcement; small?: boolean; onDone?: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const { away, hide, show } = useHiddenAnnouncements(useMemo(() => [a], [a]));
  const gone = away.length > 0;
  const press = () => {
    (gone ? show : hide)([a]);
    toast(gone ? tr("عاد الإعلان إلى قائمتك.", "The announcement is back on your list.") : tr("أُخفي الإعلان. تجده في «المخفية».", "The announcement is hidden. It is in “Hidden”."));
    onDone?.();
  };
  return (
    <Button variant="secondary" size={small ? "sm" : undefined} onClick={press}>
      {gone ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
      {gone ? tr("أظهره", "Show it") : tr("أخفِه", "Hide it")}
    </Button>
  );
}
