import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickName, useFmt } from "../lib/i18n";
import { signOut, useUser } from "../lib/session";
import { useTheme } from "../lib/theme";
import { Avatar, Txt } from "../ui";
import { PrefsRow } from "./prefs-row";
import { ROLES } from "@/shared/lib/access";

/** The bar at the top of signed-in screens: the screen's title, the switches, and the person (press = sign out). */
export function TopBar({ title }: { title: string }) {
  const { c } = useTheme();
  const { tr, lang } = useFmt();
  const user = useUser();
  const insets = useSafeAreaInsets();

  const askSignOut = () =>
    Alert.alert(tr("تسجيل الخروج", "Sign out"), tr("هل تريد تسجيل الخروج من هذا الجهاز؟", "Sign out on this phone?"), [
      { text: tr("إلغاء", "Cancel"), style: "cancel" },
      { text: tr("خروج", "Sign out"), style: "destructive", onPress: signOut },
    ]);

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8, backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(`الحساب: ${user.name}. اضغط لتسجيل الخروج`, `Account: ${user.name_en ?? user.name}. Press to sign out`)}
          onPress={askSignOut}
          style={styles.me}
          hitSlop={6}
        >
          <Avatar user={user} size={34} />
          <View style={{ flexShrink: 1 }}>
            <Txt size={14} weight="medium" numberOfLines={1}>
              {pickName(lang, user.name, user.name_en)}
            </Txt>
            <Txt size={12} tone="muted" numberOfLines={1}>
              {lang === "ar" ? user.title : ROLES[user.role].en}
            </Txt>
          </View>
        </Pressable>
        <PrefsRow />
      </View>
      <Txt size={24} weight="semibold" accessibilityRole="header">
        {title}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingBottom: 12, gap: 12, borderBottomWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  me: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
});
