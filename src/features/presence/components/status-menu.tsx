import { Check, ChevronDown, FolderCheck } from "lucide-react";
import { useId, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { setPresence, usePresence, type PresenceChoice } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { cn } from "@/shared/lib/utils";
import { errorText, PRESENCE, PresenceShape, useToast } from "@/shared/ui";
import { presenceApi } from "../api";
import { CHOICES, LASTS, saysToday } from "../rules";
import { openToday } from "../today-window";
import { lastWords } from "../words";

const ROW = "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-sm transition-colors hover:bg-chip/60 focus-visible:bg-chip/60";
/** What a choice looks like: appearing offline has the ring of someone who is. */
const shapeOf = (c: PresenceChoice) => (c === "invisible" ? "offline" : c);

/**
 * My own status, in the account menu under my name, as in Discord: the one in use; a press opens the four, each with
 * what it does; and one chosen by hand may end by itself after a while. Under it, on a phone, what I work on today (on a
 * wider screen that is a button of the top bar). Parts of a menu, so its arrows reach them.
 */
export function StatusMenu({ onLeave }: { /** Closes the menu before a window opens. */ onLeave: () => void }) {
  const { tr, lang } = useFmt();
  const me = useUser();
  const now = usePresence();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!now) return null;
  const { choice, until, minutes, project_ids } = now.me;

  const names: Record<PresenceChoice, { name: string; about?: string }> = {
    online: { name: tr(PRESENCE.online.ar, PRESENCE.online.en) },
    idle: { name: tr(PRESENCE.idle.ar, PRESENCE.idle.en) },
    dnd: { name: tr(PRESENCE.dnd.ar, PRESENCE.dnd.en), about: tr("بلا صوت ولا تنبيهات", "No sounds and no alerts") },
    invisible: { name: tr("غير ظاهر", "Invisible"), about: tr("يراك الآخرون غير متصل", "Others see you as offline") },
  };
  const pick = async (to: PresenceChoice, lasts: number | null) => {
    try {
      setPresence(await presenceApi.choose({ choice: to, minutes: lasts }));
    } catch (e) {
      toast(errorText(e, tr), "danger");
    }
  };
  const clock = until && new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(until));

  return (
    <div className="border-t border-line px-2 py-2">
      <button type="button" role="menuitem" tabIndex={-1} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={ROW}>
        <PresenceShape status={shapeOf(choice)} className="mx-1 text-xl" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">
            <span className="sr-only">{tr("حالتي: ", "My status: ")}</span>
            {names[choice].name}
          </span>
          {clock && <span className="text-xs text-muted">{tr(`حتى ${clock}`, `Until ${clock}`)}</span>}
        </span>
        <ChevronDown size={16} aria-hidden="true" className={cn("text-faint transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div id={id} role="group" aria-label={tr("حالتي", "My status")} className="mt-1 flex flex-col gap-0.5 rounded-xl bg-chip/40 p-1">
          {CHOICES.map((c) => (
            <div key={c}>
              <button type="button" role="menuitemradio" aria-checked={c === choice} tabIndex={-1} onClick={() => void pick(c, null)} className={cn(ROW, "py-1.5")}>
                <PresenceShape status={shapeOf(c)} className="text-lg" />
                <span className="flex min-w-0 flex-1 flex-col">
                  {names[c].name}
                  {names[c].about && <span className="text-xs text-muted">{names[c].about}</span>}
                </span>
                {c === choice && <Check size={16} aria-hidden="true" />}
              </button>
              {c === choice && c !== "online" && (
                <div role="group" aria-label={tr("إلى متى", "For how long")} className="flex flex-wrap gap-1 ps-9 pe-2 pt-0.5 pb-1.5">
                  {LASTS.map((m) => (
                    <button key={m ?? "always"} type="button" role="menuitemradio" aria-checked={m === (minutes ?? null)} tabIndex={-1} onClick={() => void pick(c, m)} className="pm-last">
                      {lastWords(m, tr)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {saysToday(me) && (
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          aria-haspopup="dialog"
          onClick={() => {
            onLeave();
            openToday();
          }}
          className={cn(ROW, "md:hidden")}
        >
          <FolderCheck size={18} aria-hidden="true" className="mx-1 text-muted" />
          <span className="flex-1">{tr("مشاريعي اليوم", "My projects today")}</span>
          {project_ids && <span className="num text-xs text-muted">{project_ids.length}</span>}
        </button>
      )}
    </div>
  );
}
