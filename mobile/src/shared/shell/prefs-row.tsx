import { Pressable, StyleSheet, View } from "react-native";
import { setLang, useFmt } from "../lib/i18n";
import { setMode, useTheme } from "../lib/theme";
import { Txt } from "../ui";

/** The language (عربي / English) and day/night switches on the sign-in screen (signed in, they are on the account page). */
export function PrefsRow() {
  const { c, dark } = useTheme();
  const { tr, lang } = useFmt();
  const chip = (label: string, hint: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { borderColor: c.line, backgroundColor: pressed ? c.chip : c.card }]}
    >
      <Txt size={13} weight="medium">
        {label}
      </Txt>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {chip(lang === "ar" ? "English" : "عربي", tr("تغيير اللغة إلى الإنجليزية", "Change the language to Arabic"), () =>
        setLang(lang === "ar" ? "en" : "ar"),
      )}
      {chip(dark ? tr("نهاري", "Light") : tr("ليلي", "Dark"), tr("تبديل الوضع الليلي", "Switch night mode"), () => setMode(dark ? "light" : "dark"))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, justifyContent: "flex-end" },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, height: 34, justifyContent: "center" },
});
