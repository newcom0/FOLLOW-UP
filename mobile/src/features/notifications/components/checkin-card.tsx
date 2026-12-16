// The morning reminder ("check your tasks and add the new ones"), for the monitoring officer and the CEO only, like the
// website's CheckinForm: on or off, how often, and at what hour. Everyone else gets it every day at 10.
import { AlarmClock } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { notificationsApi } from "@/features/notifications";
import { CHECKIN_EVERY, CHECKIN_HOURS, type CheckinSettings } from "@/shared/api/notification-kinds";
import { errorText } from "~/shared/api/error-text";
import { useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { Button, Chips, toast, Toggle, Txt } from "~/shared/ui";

const EVERY_WORDS: Record<number, [string, string]> = {
  1: ["كل يوم", "Every day"],
  2: ["كل يومين", "Every 2 days"],
  3: ["كل 3 أيام", "Every 3 days"],
  7: ["مرة في الأسبوع", "Once a week"],
};

export function CheckinCard() {
  const load = useLoad(() => notificationsApi.checkin(), []);
  if (!load.data) return null;
  return <Editor key={JSON.stringify(load.data)} saved={load.data} onSaved={load.reload} />;
}

function Editor({ saved, onSaved }: { saved: CheckinSettings; onSaved: () => void }) {
  const { c } = useTheme();
  const { tr, num } = useFmt();
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(v) !== JSON.stringify(saved);
  const hourText = (h: number) => `${num(h > 12 ? h - 12 : h)}:00 ${h < 12 ? tr("ص", "AM") : tr("م", "PM")}`;

  const save = async () => {
    setBusy(true);
    try {
      await notificationsApi.saveCheckin(v);
      toast(v.on ? tr("حُفظ تذكير الصباح.", "The morning reminder is saved.") : tr("أوقفت تذكير الصباح.", "The morning reminder is off."));
      onSaved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: c.chip }]}>
          <AlarmClock size={18} color={c.accentInk} />
        </View>
        <View style={styles.text}>
          <Txt size={15} weight="semibold">
            {tr("تذكير الصباح بالمهام", "The morning task reminder")}
          </Txt>
          <Txt size={13} tone="muted">
            {v.on
              ? tr(`${EVERY_WORDS[v.every_days][0]}، الساعة ${hourText(v.hour)}: راجع المهام وأضف الجديد.`, `${EVERY_WORDS[v.every_days][1]}, at ${hourText(v.hour)}: check the tasks and add new ones.`)
              : tr("متوقف لك. يبقى يصل لبقية الفريق كل يوم الساعة 10.", "Off for you. The rest of the team still gets it every day at 10.")}
          </Txt>
        </View>
        <Toggle value={v.on} onChange={(on) => setV({ ...v, on })} label={tr("تذكير الصباح بالمهام", "The morning task reminder")} />
      </View>

      {v.on && (
        <View style={styles.choices}>
          <Txt size={13} weight="medium" tone="muted">
            {tr("كم مرة", "How often")}
          </Txt>
          <View style={styles.edge}>
            <Chips
              label={tr("كم مرة", "How often")}
              value={v.every_days}
              onChange={(every_days) => setV({ ...v, every_days })}
              items={CHECKIN_EVERY.map((d) => ({ key: d as number, label: tr(EVERY_WORDS[d][0], EVERY_WORDS[d][1]) }))}
            />
          </View>
          <Txt size={13} weight="medium" tone="muted">
            {tr("الساعة", "At")}
          </Txt>
          <View style={styles.edge}>
            <Chips label={tr("الساعة", "At")} value={v.hour} onChange={(hour) => setV({ ...v, hour })} items={CHECKIN_HOURS.map((h) => ({ key: h as number, label: hourText(h) }))} />
          </View>
        </View>
      )}

      {changed && (
        <View style={styles.actions}>
          <Button kind="quiet" label={tr("تراجع", "Undo")} onPress={() => setV(saved)} disabled={busy} />
          <Button label={tr("احفظ", "Save")} onPress={save} busy={busy} disabled={busy} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 3 },
  choices: { gap: 8 },
  // The chips scroll to the card's edges.
  edge: { marginHorizontal: -14 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
