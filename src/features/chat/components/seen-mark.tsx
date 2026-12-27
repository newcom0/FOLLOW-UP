import { Check, CheckCheck, Clock3 } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Dialog, SpecialBadge } from "@/shared/ui";

export type Seen = { seen: number[]; waiting: number[] };

/**
 * Beside the time of my own message, like Telegram: a clock while it is on its way, one tick when the server has it, two
 * when someone has seen it. Only a special member is told who saw it (Yasser, 14 December 2026: "we need to know who saw
 * the message and who didn't; this feature is only for special members"): their ticks are a button that opens both lists.
 */
export function Ticks({ pending, seen, onOpen }: { pending?: boolean; seen?: Seen; onOpen: () => void }) {
  const { tr, num } = useFmt();
  if (pending)
    return (
      <span title={tr("في طريقها", "On its way")}>
        <Clock3 size={12} aria-hidden="true" />
        <span className="sr-only">{tr("في طريقها", "On its way")}</span>
      </span>
    );
  const total = seen ? seen.seen.length + seen.waiting.length : 0;
  if (!seen || !total)
    return (
      <span title={tr("أُرسلت", "Sent")}>
        <Check size={14} aria-hidden="true" />
        <span className="sr-only">{tr("أُرسلت", "Sent")}</span>
      </span>
    );
  const all = seen.waiting.length === 0;
  const none = seen.seen.length === 0;
  const text = all
    ? total === 1
      ? tr("شوهدت", "Seen")
      : tr("رآها الجميع", "Seen by everyone")
    : none
      ? tr("لم يرَها أحد بعد", "Not seen yet")
      : tr(`رآها ${num(seen.seen.length)} من ${num(total)}`, `Seen by ${seen.seen.length} of ${total}`);
  return (
    <button type="button" onClick={onOpen} title={text} aria-label={tr(`${text}: من رأى الرسالة`, `${text}: who has seen the message`)} className={cn("cm-ticks", all && "is-all")}>
      {none ? <Check size={14} aria-hidden="true" /> : <CheckCheck size={15} aria-hidden="true" />}
    </button>
  );
}

/** Who has seen a message and who hasn't yet, each with their picture and job. */
export function SeenDialog({ seen, people, onClose }: { seen: Seen; people: Map<number, User>; onClose: () => void }) {
  const { tr, lang, num } = useFmt();
  const list = (ids: number[]) => (
    <ul className="flex flex-col gap-1">
      {ids.map((id) => {
        const u = people.get(id);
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
    <Dialog open onClose={onClose} title={tr("من رأى الرسالة", "Who has seen it")}>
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
  );
}
