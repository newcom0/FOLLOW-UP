// The task's log, newest first: who did what and when (the date and time, then how long ago). Read-only, like the
// website: nobody can edit or hide a line.
import { StyleSheet, View } from "react-native";
import type { Project } from "@/features/projects";
import type { TaskEvent } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Avatar, Txt } from "~/shared/ui";
import { eventText } from "../lib/history-text";

export function HistoryList({ events, project, people }: { events: TaskEvent[]; project: Project; people: Map<number, User> }) {
  const { c } = useTheme();
  const fmt = useFmt();
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  if (!sorted.length)
    return (
      <Txt size={14} tone="faint">
        {fmt.tr("لا شيء في السجل بعد.", "Nothing in the log yet.")}
      </Txt>
    );
  return (
    <View style={{ gap: 14 }}>
      {sorted.map((e) => {
        const actor = people.get(e.actor_id);
        return (
          <View key={e.id} style={styles.line}>
            {actor ? <Avatar user={actor} size={28} /> : <View style={{ width: 28 }} />}
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={14}>
                <Txt size={14} weight="semibold">
                  {actor ? pickName(fmt.lang, actor.name, actor.name_en) : "-"}
                </Txt>{" "}
                {eventText(e, fmt, project, people)}
              </Txt>
              {!!e.note && (
                <Txt size={13} tone="muted" style={[styles.note, { borderColor: c.line }]}>
                  «{e.note}»
                </Txt>
              )}
              <Txt size={12} tone="faint">
                {fmt.dateTime(e.at)} · {fmt.ago(e.at)}
              </Txt>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", gap: 10 },
  note: { borderStartWidth: 2, paddingStart: 8 },
});
