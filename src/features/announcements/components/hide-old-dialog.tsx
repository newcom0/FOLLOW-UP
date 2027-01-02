import { EyeOff } from "lucide-react";
import { arN, enN, G } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, usePaged, useToast } from "@/shared/ui";
import type { Announcement } from "../types";

/** Asks before the old ones are put out of sight: which they are, and that nobody else loses them. */
export function HideOldDialog({ open, onClose, old, hide }: { open: boolean; onClose: () => void; old: Announcement[]; hide: (list: Announcement[]) => void }) {
  const { tr, ago } = useFmt();
  const toast = useToast();
  const { items, pager, top } = usePaged(old, { size: 5, param: null, label: tr("صفحات الإعلانات القديمة", "Old announcement pages") });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("إخفاء الإعلانات القديمة", "Hide the old announcements")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button
            onClick={() => {
              hide(old);
              onClose();
              toast(tr("أُخفيت. تجدها في «المخفية».", "Hidden. They are in “Hidden”."));
            }}
          >
            <EyeOff size={16} aria-hidden="true" />
            {old.length === 1 ? tr("أخفِ الإعلان", "Hide the announcement") : tr(`أخفِ ${arN(old.length, G.announcement)}`, `Hide ${enN(old.length, G.announcement)}`)}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed">
          {tr("تختفي من قائمتك أنت فقط، ولا تُحذف عند أحد. تجدها في «المخفية» وترجعها متى شئت.", "They leave only your own list, and nobody else loses them. They wait in “Hidden”, and you can bring them back at any time.")}
        </p>
        <section aria-label={tr("الإعلانات القديمة", "The old announcements")} className="flex flex-col gap-1">
          <p className="text-[13px] text-muted">{tr("قرأتها، ومضى على نشرها أكثر من أسبوع:", "You have read them, and they were posted more than a week ago:")}</p>
          <ul ref={top} className="divide-y divide-line">
            {items.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span dir="auto" className="min-w-0 truncate font-medium">
                  {a.title}
                </span>
                <time dateTime={a.created_at} className="shrink-0 text-xs text-muted">
                  {ago(a.created_at)}
                </time>
              </li>
            ))}
          </ul>
          {pager}
        </section>
      </div>
    </Dialog>
  );
}
