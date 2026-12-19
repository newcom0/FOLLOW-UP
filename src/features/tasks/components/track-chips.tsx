import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { epicColor, NO_EPIC, tasksOf } from "../epics";
import type { Epic, Task } from "../types";

/**
 * Pick a track, see its tasks (Yasser, 19 December 2026): one row of chips, all tracks first, then each track with its
 * colour and count, then the tasks in none. `value` is "" for all, a track's id, or NO_EPIC as text. Used above the
 * project's status orbit and the full task system's board.
 */
export function TrackChips({ epics, tasks, value, onChange }: { epics: Epic[]; tasks: Pick<Task, "epic_id">[]; value: string; onChange: (value: string) => void }) {
  const { tr, num } = useFmt();
  if (!epics.length) return null;
  const chips = [
    { key: "", label: tr("كل المحاور", "All tracks"), color: undefined, n: tasks.length },
    ...epics.map((e) => ({ key: String(e.id), label: e.title, color: epicColor(e.tone), n: tasksOf(e.id, tasks, epics).length })),
    { key: String(NO_EPIC), label: tr("بلا محور", "No track"), color: "var(--color-faint)", n: tasksOf(NO_EPIC, tasks, epics).length },
  ];
  return (
    <div role="group" aria-label={tr("اعرض مهام محور", "Show a track's tasks")} className="pos-tracks">
      {chips.map((c) => (
        <button
          key={c.key || "all"}
          type="button"
          aria-pressed={value === c.key}
          className={cn("pos-track", value === c.key && "is-on")}
          style={c.color ? ({ "--ep": c.color } as React.CSSProperties) : undefined}
          onClick={() => onChange(c.key)}
        >
          {c.color && <i aria-hidden="true" />}
          <span dir="auto">{c.label}</span>
          <b className="num">{num(c.n)}</b>
        </button>
      ))}
    </div>
  );
}

/** The tasks a chip shows: all for "", else that track's (or the ones in none). */
export function inTrack<T extends Pick<Task, "epic_id">>(tasks: T[], epics: Epic[] | null, value: string): T[] {
  return epics && value !== "" ? tasksOf(Number(value), tasks, epics) : tasks;
}

/** The track a new task starts in when a chip is chosen (none for "all" and "no track"). */
export const trackOfChip = (value: string) => (value && Number(value) !== NO_EPIC ? Number(value) : undefined);
