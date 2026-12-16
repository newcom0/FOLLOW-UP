// The bar at the top of signed-in screens, like the website's top bar: the person (press = the account page, where the
// language, the theme and signing out are), the bell with the unread number, and the screen's title. `back` shows a
// back arrow instead of the person, for screens opened from another one.
import { router } from "expo-router";
import { ArrowLeft, ArrowRight, Bell } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { roleName } from "@/shared/lib/site";
import { useUnread } from "../lib/badges";
import { pickName, useFmt } from "../lib/i18n";
import { useUser } from "../lib/session";
import { useTheme } from "../lib/theme";
import { Avatar, Txt } from "../ui";

interface Props {
  title: string;
  /** A short line under the title (a count, a project's name). */
  sub?: string;
  /** Show a back arrow (a screen opened from another). */
  back?: boolean;
  /** Buttons at the end of the title row (add, filter…). */
  actions?: ReactNode;
}

export function TopBar({ title, sub, back, actions }: Props) {
  const { c } = useTheme();
  const { tr, lang, rtl } = useFmt();
  const user = useUser();
  const unread = useUnread();
  const insets = useSafeAreaInsets();
  const Back = rtl ? ArrowRight : ArrowLeft;

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8, backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.row}>
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr("رجوع", "Back")}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            hitSlop={10}
            style={[styles.round, { backgroundColor: c.card2, borderColor: c.line }]}
          >
            <Back size={20} color={c.text} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(`حسابي: ${user.name}`, `My account: ${user.name_en ?? user.name}`)}
            onPress={() => router.push("/account")}
            style={styles.me}
            hitSlop={6}
          >
            <Avatar user={user} size={36} />
            <View style={{ flexShrink: 1 }}>
              <Txt size={14} weight="medium" numberOfLines={1}>
                {pickName(lang, user.name, user.name_en)}
              </Txt>
              <Txt size={12} tone="muted" numberOfLines={1}>
                {roleName(user, lang)}
              </Txt>
            </View>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread ? tr(`الإشعارات، ${unread} غير مقروءة`, `Notifications, ${unread} unread`) : tr("الإشعارات", "Notifications")}
          onPress={() => router.push("/notifications")}
          hitSlop={8}
          style={[styles.round, { backgroundColor: c.card2, borderColor: c.line }]}
        >
          <Bell size={20} color={c.text} strokeWidth={1.8} />
          {unread > 0 && (
            <View style={[styles.badge, { backgroundColor: c.accent, borderColor: c.card }]}>
              <Txt size={10} weight="semibold" style={{ color: c.onAccent, lineHeight: 14 }}>
                {unread > 99 ? "99+" : String(unread)}
              </Txt>
            </View>
          )}
        </Pressable>
      </View>
      <View style={styles.row}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Txt size={24} weight="semibold" accessibilityRole="header" numberOfLines={2}>
            {title}
          </Txt>
          {!!sub && (
            <Txt size={13} tone="muted" numberOfLines={1}>
              {sub}
            </Txt>
          )}
        </View>
        {actions && <View style={styles.actions}>{actions}</View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingBottom: 12, gap: 12, borderBottomWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  me: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -4,
    end: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
});
