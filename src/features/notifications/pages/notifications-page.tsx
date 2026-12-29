import { authApi } from "@/features/auth";
import { chatApi, type Conversation } from "@/features/chat";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useLoad } from "@/shared/lib/use-load";
import { useUser } from "@/shared/lib/session";
import { ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";
import { notificationsApi } from "../api";
import { CheckinForm } from "../components/checkin-form";
import { DeviceAlerts } from "../components/device-alerts";
import { NotificationsList } from "../components/notifications-list";
import { PrefsForm } from "../components/prefs-form";
import type { Notification, NotificationPrefs } from "../types";

/**
 * All of this person's notifications (all or unread only) under the chats they haven't read, the alerts on this device
 * (sound, system notifications), and their notification preferences.
 */
export function NotificationsPage() {
  const { tr } = useFmt();
  usePageTitle(tr("الإشعارات", "Notifications"));
  const load = useLoad(() =>
    Promise.all([notificationsApi.notifications(), authApi.users(), notificationsApi.prefs(), chatApi.conversations().catch(() => [] as Conversation[])]),
  );

  return (
    <div className="page-col is-read flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{tr("الإشعارات", "Notifications")}</h1>

      {load.state.status === "loading" && (
        <LoadingBlock className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </LoadingBlock>
      )}
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}

      {load.data && <NotificationsView list={load.data[0]} users={load.data[1]} prefs={load.data[2]} convs={load.data[3]} />}
    </div>
  );
}

/** The list (all or unread only), 10 a page, and the preferences, once everything has loaded. */
function NotificationsView({ list, users, prefs, convs }: { list: Notification[]; users: User[]; prefs: NotificationPrefs; convs: Conversation[] }) {
  const { tr } = useFmt();
  const user = useUser();

  return (
    <>
      <NotificationsList list={list} users={users} convs={convs} />

      <section aria-labelledby="device-title" className="flex flex-col gap-3">
        <div>
          <h2 id="device-title" className="text-lg font-semibold">
            {tr("التنبيهات على هذا الجهاز", "Alerts on this device")}
          </h2>
          <p className="text-sm text-muted">{tr("صوت وإشعار على شاشة جهازك عند وصول رسالة أو إشعار جديد.", "A sound and a notification on your screen when a new message or notification arrives.")}</p>
        </div>
        <DeviceAlerts />
      </section>

      {(user.role === "monitor" || user.role === "ceo") && (
        <section aria-labelledby="checkin-title" className="flex flex-col gap-3">
          <div>
            <h2 id="checkin-title" className="text-lg font-semibold">
              {tr("تذكير الصباح", "Morning reminder")}
            </h2>
            <p className="text-sm text-muted">{tr("كل من في مشروع مفتوح يصله تذكير بمراجعة مهامه وإضافة الجديد. لك أن توقفه لنفسك أو تغيّر موعده.", "Everyone in an open project is reminded to check their tasks and add new ones. You may turn yours off or change when it comes.")}</p>
          </div>
          <CheckinForm />
        </section>
      )}

      <section aria-labelledby="prefs-title" className="flex flex-col gap-3">
        <div>
          <h2 id="prefs-title" className="text-lg font-semibold">
            {tr("تفضيلات الإشعارات", "Notification preferences")}
          </h2>
          <p className="text-sm text-muted">{tr("أوقف الإشعارات غير الإلزامية التي لا تحتاجها.", "Turn off the optional notifications you don't need.")}</p>
        </div>
        <PrefsForm key={JSON.stringify(prefs)} saved={prefs} />
      </section>
    </>
  );
}
