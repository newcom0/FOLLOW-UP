import { useFmt } from "@/shared/lib/i18n";
import { Select } from "@/shared/ui";
import { NO_EPIC, tasksOf } from "../epics";
import type { Epic, Task } from "../types";

/**
 * Pick a track, see its tasks (Yasser, 19 December 2026): all of them first, then each track with its count, then the
 * tasks in none. `value` is "" for all, a track's id, or NO_EPIC as text.
 */
export function TrackSelect({ epics, tasks, value, onChange }: { epics: Epic[]; tasks: Pick<Task, "epic_id">[]; value: string; onChange: (value: string) => void }) {
  const { tr, num } = useFmt();
  if (!epics.length) return null;
  const loose = tasksOf(NO_EPIC, tasks, epics).length;
  return (
    <Select aria-label={tr("اعرض مهام محور", "Show a track's tasks")} value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-auto max-w-52">
      <option value="">{tr("كل المحاور", "All tracks")}</option>
      {epics.map((e) => (
        <option key={e.id} value={e.id}>
          {`${e.title} (${num(tasksOf(e.id, tasks, epics).length)})`}
        </option>
      ))}
      {(loose > 0 || value === String(NO_EPIC)) && <option value={NO_EPIC}>{`${tr("بلا محور", "No track")} (${num(loose)})`}</option>}
    </Select>
  );
}

/** The tasks a choice shows: all for "", else that track's (or the ones in none). */
export function inTrack<T extends Pick<Task, "epic_id">>(tasks: T[], epics: Epic[] | null, value: string): T[] {
  return epics && value !== "" ? tasksOf(Number(value), tasks, epics) : tasks;
}

/** The track a new task starts in when one is chosen (none for "all" and "no track"). */
export const trackOf = (value: string) => (value && Number(value) !== NO_EPIC ? Number(value) : undefined);
