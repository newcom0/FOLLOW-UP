// The notification settings (the lower half of the website's notifications page): the morning reminder, for the
// monitoring officer and the CEO only, and which notifications this person wants. Opened from the notifications screen.
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { notificationsApi } from "@/features/notifications";
import { CHECKIN_CHANGERS } from "@/shared/api/notification-kinds";
import { useFmt } from "~/shared/lib/i18n";
import { useUser } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { TopBar } from "~/shared/shell";
import { Failed, Loading, Txt } from "~/shared/ui";
import { CheckinCard } from "../components/checkin-card";
import { PrefsCard } from "../components/prefs-card";

export function NotificationSettingsScreen() {
  const { c } = useTheme();
  const { tr } = useFmt();
  const user = useUser();
  const load = useLoad(() => notificationsApi.prefs(), []);
  const changesReminder = (CHECKIN_CHANGERS as readonly string[]).includes(user.role);

  return (
    <View style={{ flex: 1 }}>
      <TopBar back title={tr("إعدادات الإشعارات", "Notification settings")} />
      {load.data ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={load.refreshing} onRefresh={load.reload} tintColor={c.accent} colors={[c.accent]} />}
        >
          {changesReminder && (
            <View style={styles.section}>
              <Heading
                title={tr("تذكير الصباح", "Morning reminder")}
                body={tr(
                  "كل من في مشروع مفتوح يصله تذكير بمراجعة مهامه وإضافة الجديد. لك أن توقفه لنفسك أو تغيّر موعده.",
                  "Everyone in an open project is reminded to check their tasks and add new ones. You may turn yours off or change when it comes.",
                )}
              />
              <CheckinCard />
            </View>
          )}
          <View style={styles.section}>
            <Heading title={tr("تفضيلات الإشعارات", "Notification preferences")} body={tr("أوقف الإشعارات غير الإلزامية التي لا تحتاجها.", "Turn off the optional notifications you don't need.")} />
            <PrefsCard key={JSON.stringify(load.data)} saved={load.data} onSaved={load.reload} />
          </View>
        </ScrollView>
      ) : load.error ? (
        <Failed error={load.error} onRetry={load.reload} />
      ) : (
        <Loading />
      )}
    </View>
  );
}

function Heading({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ gap: 3 }}>
      <Txt size={17} weight="semibold" accessibilityRole="header">
        {title}
      </Txt>
      <Txt size={13} tone="muted">
        {body}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, gap: 24 },
  section: { gap: 12 },
});
