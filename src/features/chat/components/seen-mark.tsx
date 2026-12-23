import { Check, CheckCheck } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Dialog, SpecialBadge } from "@/shared/ui";

/**
 * Under a special member's own message: who has seen it (Yasser, 14 December 2026: "we need to know who saw the message
 * and who didn't; this feature is only for special members"). Two ticks in the accent colour when everyone has seen it,
 * grey ones and a count while some haven't. Pressing it shows both lists, with each person's picture and job.
 */
export function SeenMark({ seen, people }: { seen: { seen: number[]; waiting: number[] }; people: Map<number, User> }) {
  const { tr, lang, num } = useFmt();
  const [open, setOpen] = useState(false);
  const total = seen.seen.length + seen.waiting.length;
  if (total === 0) return null;
  const all = seen.waiting.length === 0;
  const none = seen.seen.length === 0;
  const text = all
    ? total === 1
      ? tr("شوهدت", "Seen")
      : tr("رآها الجميع", "Seen by everyone")
    : none
      ? tr("لم يرَها أحد بعد", "Not seen yet")
      : tr(`رآها ${num(seen.seen.length)} من ${num(total)}`, `Seen by ${seen.seen.length} of ${total}`);
  const person = (id: number) => people.get(id);
  const list = (ids: number[]) => (
    <ul className="flex flex-col gap-1">
      {ids.map((id) => {
        const u = person(id);
        if (!u) return null;
        return (
          <li key={id} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1">
            <Avatar user={u} size="md" />
            <span className="flex min-w-0 flex-col">
              <span className="inline-flex items-center gap-1 text-sm font-medium">
                <span className="truncate">{lang === "en" && u.name_en ? u.name_en : u.name}</span>
                <SpecialBadge person={u} />
              </span>
              {u.title && (
                <span dir="auto" className="truncate text-xs text-muted">
                  {u.title}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tr(`${text}: من رأى الرسالة`, `${text}: who has seen the message`)}
        className={cn("relative inline-flex items-center gap-1 self-start rounded-md px-1 py-0.5 text-[11px] font-medium transition-colors hover:bg-chip pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:top-0 pointer-coarse:before:-bottom-3.5", all ? "text-accent" : "text-faint hover:text-muted")}
      >
        {none ? <Check size={14} aria-hidden="true" /> : <CheckCheck size={14} aria-hidden="true" />}
        {text}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={tr("من رأى الرسالة", "Who has seen it")}>
        <div className="flex flex-col gap-4">
          <section aria-label={tr("رآها", "Seen")}>
            <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-muted">
              <CheckCheck size={14} aria-hidden="true" className="text-accent" />
              {tr(`رآها (${num(seen.seen.length)})`, `Seen (${seen.seen.length})`)}
            </h3>
            {seen.seen.length ? list(seen.seen) : <p className="text-sm text-muted">{tr("لا أحد بعد.", "Nobody yet.")}</p>}
          </section>
          <section aria-label={tr("لم يرَها بعد", "Not seen yet")}>
            <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-muted">
              <Check size={14} aria-hidden="true" />
              {tr(`لم يرَها بعد (${num(seen.waiting.length)})`, `Not seen yet (${seen.waiting.length})`)}
            </h3>
            {seen.waiting.length ? list(seen.waiting) : <p className="text-sm text-muted">{tr("رآها الجميع.", "Everyone has seen it.")}</p>}
          </section>
          <p className="text-xs text-faint">{tr("هذه الميزة للأعضاء المميّزين فقط.", "This is for special members only.")}</p>
        </div>
      </Dialog>
    </>
  );
}
