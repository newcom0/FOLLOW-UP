// A page of the bar that the app does not draw yet: its name and a short note. Each one is replaced by the real
// screen, one feature at a time.
import { usePathname } from "expo-router";
import { StyleSheet, View } from "react-native";
import { NAV } from "@/shared/lib/access";
import { useFmt } from "../lib/i18n";
import { useTheme } from "../lib/theme";
import { Txt } from "../ui";
import { NavIcon } from "./nav-icons";
import { BAR_SPACE } from "./rail-bar";
import { TopBar } from "./top-bar";

export function SoonScreen() {
  const { c } = useTheme();
  const { tr } = useFmt();
  const key = usePathname().split("/")[1] || "projects";
  const item = NAV.find((n) => n.key === key);
  const title = item ? tr(item.ar, item.en) : key;
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={title} />
      <View style={[styles.body, { paddingBottom: BAR_SPACE }]}>
        <View style={[styles.mark, { backgroundColor: c.accentSoft }]}>
          <NavIcon navKey={key} size={28} color={c.accentInk} />
        </View>
        <Txt size={16} weight="medium">
          {tr("هذه الصفحة قيد البناء في التطبيق", "This page is being built in the app")}
        </Txt>
        <Txt size={13} tone="muted" style={{ textAlign: "center" }}>
          {tr("هي متاحة الآن في الموقع، وتصل إلى التطبيق قريباً.", "It works on the website now, and comes to the app soon.")}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 32 },
  mark: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center", marginBottom: 6 },
});
