// The chats with messages this person hasn't read, above the notifications (the website's UnreadChats): one row per
// chat, newest first, with the last sender's picture, a short preview and the unread count. Worked out from each chat's
// unread number, so opening the chat removes its row. A row opens the chats page.
import { router } from "expo-router";
import { MessageCircle } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { chatTitle, type Conversation } from "@/features/chat";
import { preview, unreadChats, unreadSentence } from "@/features/notifications/alerts";
import type { User } from "@/shared/api/types";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Avatar, Txt } from "~/shared/ui";

export function UnreadChats({ convs, people, me }: { convs: Conversation[]; people: Map<number, User>; me: number }) {
  const { c } = useTheme();
  const fmt = useFmt();
  const { tr, lang, num } = fmt;
  const list = unreadChats(convs);
  if (!list.length) return null;

  return (
    <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.head}>
        <MessageCircle size={14} color={c.muted} />
        <Txt size={12} weight="semibold" tone="muted" accessibilityRole="header">
          {tr("رسائل لم تقرأها", "Unread messages")}
        </Txt>
      </View>
      {list.map((conv, i) => {
        const last = conv.last_message;
        const sender = last ? people.get(last.author_id) : undefined;
        const title = unreadSentence(conv.unread, chatTitle(conv, people, me, lang), conv.kind === "direct", lang);
        const body = last ? (last.body.trim() ? preview(last.body, 80) : tr("ملف مرفق", "A file")) : "";
        const from = conv.kind !== "direct" && sender ? `${pickName(lang, sender.name, sender.name_en)}: ` : "";
        return (
          <Pressable
            key={conv.key}
            onPress={() => router.push("/chat")}
            accessibilityRole="link"
            accessibilityLabel={`${title}. ${from}${body}`}
            style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }, pressed && { backgroundColor: c.card2 }]}
          >
            {sender ? (
              <Avatar user={sender} size={36} />
            ) : (
              <View style={[styles.icon, { backgroundColor: c.chip }]}>
                <MessageCircle size={16} color={c.accentInk} />
              </View>
            )}
            <View style={styles.text}>
              <Txt size={14} weight="semibold">
                {title}
              </Txt>
              {!!last && (
                <Txt size={13} tone="muted" numberOfLines={1}>
                  {from}
                  {`⁨${body}⁩`}
                </Txt>
              )}
              {!!last && (
                <Txt size={12} tone="faint">
                  {fmt.ago(last.created_at)}
                </Txt>
              )}
            </View>
            <View style={[styles.count, { backgroundColor: c.accent }]}>
              <Txt size={11} weight="semibold" style={{ color: c.onAccent, lineHeight: 15 }}>
                {num(conv.unread)}
              </Txt>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 3 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", marginTop: 2 },
});
