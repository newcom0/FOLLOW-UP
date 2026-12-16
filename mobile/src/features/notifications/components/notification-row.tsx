// One notification, like the website's NotificationItem: who did it (or a bell), the sentence, a second line (the
// task's title, a reason), and how long ago. The whole row is one press target; pressing marks it read and opens what
// it is about. An unread one has a soft background, bold text and a dot; screen readers hear "unread" too.
import { router } from "expo-router";
import { Bell } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { notificationsApi, type Notification } from "@/features/notifications";
import { notificationDetail, notificationLink, notificationText } from "@/features/notifications/words";
import type { User } from "@/shared/api/types";
import { useFmt } from "~/shared/lib/i18n";
import { useUser } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { Avatar, Txt } from "~/shared/ui";
import { appHref } from "../lib/app-href";

export const NotificationRow = memo(function NotificationRow({ n, people }: { n: Notification; people: Map<number, User> }) {
  const { c } = useTheme();
  const fmt = useFmt();
  const viewer = useUser();
  // The person who did it; a birthday reminder shows whose birthday it is.
  const actor = n.actor_id ? people.get(n.actor_id) : n.data.person_id ? people.get(n.data.person_id) : undefined;
  const text = notificationText(n, fmt, people);
  const detail = notificationDetail(n);
  const when = fmt.ago(n.at);

  const open = () => {
    if (!n.read) notificationsApi.markRead(n.id).catch(() => undefined);
    router.push(appHref(notificationLink(n, viewer, people)) as never);
  };

  return (
    <Pressable
      onPress={open}
      accessibilityRole="link"
      accessibilityLabel={`${n.read ? "" : fmt.tr("غير مقروء: ", "Unread: ")}${text}${detail ? `، ${detail}` : ""}، ${when}`}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.card2 : n.read ? c.card : c.accentSoft + "80" }]}
    >
      {actor ? (
        <Avatar user={actor} size={36} />
      ) : (
        <View style={[styles.bell, { backgroundColor: c.chip }]}>
          <Bell size={16} color={c.accentInk} strokeWidth={1.8} />
        </View>
      )}
      <View style={styles.text}>
        <Txt size={14} weight={n.read ? "regular" : "semibold"}>
          {text}
        </Txt>
        {!!detail && (
          <Txt size={13} tone="muted" numberOfLines={1}>
            {`⁨${detail}⁩`}
          </Txt>
        )}
        <Txt size={12} tone="faint">
          {when}
        </Txt>
      </View>
      {!n.read && <View style={[styles.dot, { backgroundColor: c.accent }]} />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  bell: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 3 },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 6 },
});
