// My account (the website's account menu, as a page): who I am, the look (day / night / like the phone) and the
// language, my profile and performance, the pages the website keeps in this menu (users for the monitor, the
// advanced settings for the CEO), starting the demo again (demo only), and signing out.
import { router } from "expo-router";
import {
  Gauge,
  Languages,
  LogOut,
  MoonStar,
  RotateCcw,
  UserRound,
} from "lucide-react-native";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { resetDemoData } from "@/shared/api/demo";
import { navFor } from "@/shared/lib/access";
import { hiddenNavKeys, roleName, useSiteLive } from "@/shared/lib/site";
import { pickName, setLang, useFmt, type Lang } from "~/shared/lib/i18n";
import { signOut, useUser } from "~/shared/lib/session";
import { setMode, useMode, useTheme, type Mode } from "~/shared/lib/theme";
import { NavIcon, TopBar } from "~/shared/shell";
import { Avatar, Row, Section, Segmented, Txt } from "~/shared/ui";

export function AccountScreen() {
  const { c } = useTheme();
  const { tr, lang } = useFmt();
  const user = useUser();
  const mode = useMode();
  const live = useSiteLive();
  const hidden = hiddenNavKeys(live, user);
  const menuPages = navFor(user.role).filter(
    (n) => n.inAccountMenu && !hidden.includes(n.key),
  );
  const icon = (Icon: typeof Gauge) => (
    <Icon size={20} color={c.accentInk} strokeWidth={1.8} />
  );

  const askSignOut = () =>
    Alert.alert(
      tr("تسجيل الخروج", "Sign out"),
      tr("هل تريد تسجيل الخروج من هذا الجهاز؟", "Sign out on this phone?"),
      [
        { text: tr("إلغاء", "Cancel"), style: "cancel" },
        {
          text: tr("خروج", "Sign out"),
          style: "destructive",
          onPress: signOut,
        },
      ],
    );

  const askReset = () =>
    Alert.alert(
      tr("إعادة ضبط البيانات التجريبية", "Reset demo data"),
      tr(
        "تعود كل البيانات التجريبية كما كانت في البداية، وتُمحى تغييراتك فيها.",
        "All demo data goes back to how it started, and your changes to it are lost.",
      ),
      [
        { text: tr("إلغاء", "Cancel"), style: "cancel" },
        {
          text: tr("إعادة الضبط", "Reset"),
          style: "destructive",
          onPress: () => void resetDemoData(),
        },
      ],
    );

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={tr("حسابي", "My account")} back />
      <ScrollView contentContainerStyle={styles.page}>
        <View
          style={[styles.me, { backgroundColor: c.card, borderColor: c.line }]}
        >
          <Avatar user={user} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={18} weight="semibold">
              {pickName(lang, user.name, user.name_en)}
            </Txt>
            <Txt size={13} tone="muted">
              {roleName(user, lang)}
            </Txt>
            <Txt size={13} tone="faint">
              {user.email}
            </Txt>
          </View>
        </View>

        <Section title={tr("المظهر واللغة", "Look and language")}>
          <Row
            label={tr("المظهر", "Appearance")}
            icon={icon(MoonStar)}
            below={
              <Segmented<Mode>
                value={mode}
                onChange={setMode}
                options={[
                  { value: "light", label: tr("نهاري", "Light") },
                  { value: "dark", label: tr("ليلي", "Dark") },
                  {
                    value: "system",
                    label: tr("مثل الهاتف", "Like the phone"),
                  },
                ]}
              />
            }
          />
          <Row
            label={tr("اللغة", "Language")}
            icon={icon(Languages)}
            below={
              <Segmented<Lang>
                value={lang}
                onChange={setLang}
                options={[
                  { value: "ar", label: "عربي" },
                  { value: "en", label: "English" },
                ]}
              />
            }
          />
        </Section>

        <Section>
          <Row
            label={tr("ملفي الشخصي", "My profile")}
            icon={icon(UserRound)}
            onPress={() => router.push("/profile")}
          />
          {user.role !== "ceo" && user.role !== "admin" && (
            <Row
              label={tr("أدائي", "My performance")}
              icon={icon(Gauge)}
              onPress={() =>
                router.push({
                  pathname: "/performance/[id]",
                  params: { id: String(user.id) },
                })
              }
            />
          )}
          {menuPages.map((n) => (
            <Row
              key={n.key}
              label={tr(n.ar, n.en)}
              icon={<NavIcon navKey={n.key} color={c.accentInk} />}
              onPress={() => router.push(`/${n.key}` as never)}
            />
          ))}
        </Section>

        <Section>
          {process.env.EXPO_PUBLIC_USE_MOCK === "true" && (
            <Row
              label={tr("إعادة ضبط البيانات التجريبية", "Reset demo data")}
              icon={icon(RotateCcw)}
              onPress={askReset}
            />
          )}
          <Row
            label={tr("تسجيل الخروج", "Sign out")}
            tone="danger"
            icon={<LogOut size={20} color={c.danger} />}
            onPress={askSignOut}
          />
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 18, paddingBottom: 40 },
  me: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
});
