import { AlarmClock } from "lucide-react";
import { useState } from "react";
import { CHECKIN_EVERY, CHECKIN_HOURS, type CheckinSettings } from "@/shared/api/notification-kinds";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Button, errorText, Select, useToast } from "@/shared/ui";
import { notificationsApi } from "../api";

const EVERY_WORDS: Record<number, [string, string]> = {
  1: ["كل يوم", "Every day"],
  2: ["كل يومين", "Every 2 days"],
  3: ["كل 3 أيام", "Every 3 days"],
  7: ["مرة في الأسبوع", "Once a week"],
};

/**
 * The morning reminder ("check your tasks and add the new ones"), for the monitoring officer and the CEO only: on or
 * off, how often, and at what hour (docs/backend.md section 7.2). Everyone else gets it every day at 10.
 */
export function CheckinForm() {
  const { tr, num } = useFmt();
  const load = useLoad(() => notificationsApi.checkin());
  if (!load.data) return null;
  return <CheckinEditor key={JSON.stringify(load.data)} saved={load.data} onSaved={load.reload} hourText={(h) => `${num(h > 12 ? h - 12 : h)}:00 ${h < 12 ? tr("ص", "AM") : tr("م", "PM")}`} />;
}

function CheckinEditor({ saved, onSaved, hourText }: { saved: CheckinSettings; onSaved: () => void; hourText: (h: number) => string }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(v) !== JSON.stringify(saved);

  const save = async () => {
    setBusy(true);
    try {
      await notificationsApi.saveCheckin(v);
      toast(v.on ? tr("حُفظ تذكير الصباح.", "The morning reminder is saved.") : tr("أوقفت تذكير الصباح.", "The morning reminder is off."), "success");
      onSaved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-card px-4 py-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-chip text-accent-ink">
          <AlarmClock size={18} aria-hidden="true" />
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <span id="checkin-label" className="text-sm font-semibold">
            {tr("تذكير الصباح بالمهام", "The morning task reminder")}
          </span>
          <span className="text-[13px] text-muted">
            {v.on
              ? tr(`${EVERY_WORDS[v.every_days][0]}، الساعة ${hourText(v.hour)}: راجع المهام وأضف الجديد.`, `${EVERY_WORDS[v.every_days][1]}, at ${hourText(v.hour)}: check the tasks and add new ones.`)
              : tr("متوقف لك. يبقى يصل لبقية الفريق كل يوم الساعة 10.", "Off for you. The rest of the team still gets it every day at 10.")}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={v.on}
          aria-labelledby="checkin-label"
          onClick={() => setV({ ...v, on: !v.on })}
          className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", v.on ? "bg-accent" : "bg-line")}
        >
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[inset-inline-start]", v.on ? "start-[1.375rem]" : "start-0.5")} />
        </button>
      </div>

      {v.on && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium">
            {tr("كم مرة", "How often")}
            <Select value={v.every_days} onChange={(e) => setV({ ...v, every_days: Number(e.target.value) })}>
              {CHECKIN_EVERY.map((d) => (
                <option key={d} value={d}>
                  {tr(EVERY_WORDS[d][0], EVERY_WORDS[d][1])}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium">
            {tr("الساعة", "At")}
            <Select value={v.hour} onChange={(e) => setV({ ...v, hour: Number(e.target.value) })}>
              {CHECKIN_HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourText(h)}
                </option>
              ))}
            </Select>
          </label>
        </div>
      )}

      {changed && (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" pill onClick={() => setV(saved)} disabled={busy}>
            {tr("تراجع", "Undo")}
          </Button>
          <Button pill onClick={save} disabled={busy}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
          </Button>
        </div>
      )}
    </div>
  );
}
