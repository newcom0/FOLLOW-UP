"use client";

import { AlarmClock, Bell, BellRing, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { chatApi, type Conversation } from "@/features/chat";
import { CheckinForm, DeviceAlerts, NotificationsList, notificationsApi, PrefsForm } from "@/features/notifications";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { ErrorBox, LoadingBlock, MapWindow, Skeleton, type MapLevel, type MapNode } from "@/shared/ui";
import { useLevels, useMap, type BranchProps } from "../map-context";

const HREF = "/notifications";

/**
 * A person's notifications: the list in one window beside their node, a press on one opens what it is about on the map.
 * What reaches them, and how, are nodes of it, each a window: this device's alerts, the morning reminder, the kinds.
 */
export function NotificationsBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const { tr } = useFmt();
  const user = useUser();
  const open = here.query.get("open");
  // The list closed: its node stays with the others round it, and brings it back. Somewhere else and here again: open.
  const [shut, setShut] = useState(false);
  if (shut && open) setShut(false);
  const reminds = user.role === "monitor" || user.role === "ceo";

  const parts = useMemo(() => {
    const part = (key: string, label: string, title: string, about: string, face: React.ReactNode) => ({ node: { key, label, href: `${HREF}?open=${key}`, weight: 0.35, face } satisfies MapNode, title, about });
    return [
      part("device", tr("تنبيهات هذا الجهاز", "This device's alerts"), tr("التنبيهات على هذا الجهاز", "Alerts on this device"), tr("صوت وإشعار على شاشة جهازك عند وصول رسالة أو إشعار جديد.", "A sound and a notification on your screen when a new message or notification arrives."), <BellRing key="device" />),
      ...(reminds
        ? [
            part(
              "checkin",
              tr("تذكير الصباح", "Morning reminder"),
              tr("تذكير الصباح", "Morning reminder"),
              tr("كل من في مشروع مفتوح يصله تذكير بمراجعة مهامه وإضافة الجديد. لك أن توقفه لنفسك أو تغيّر موعده.", "Everyone in an open project is reminded to check their tasks and add new ones. You may turn yours off or change when it comes."),
              <AlarmClock key="checkin" />,
            ),
          ]
        : []),
      part("prefs", tr("ما يصلني", "What I get"), tr("تفضيلات الإشعارات", "Notification preferences"), tr("أوقف الإشعارات غير الإلزامية التي لا تحتاجها.", "Turn off the optional notifications you don't need."), <SlidersHorizontal key="prefs" />),
    ];
  }, [tr, reminds]);
  const part = parts.find((p) => p.node.key === open);

  const levels = useMemo<MapLevel[]>(() => {
    const first: MapLevel = {
      node: { ...node, label: tr("الإشعارات", "Notifications"), href: HREF, face: <Bell /> },
      nodes: parts.map((p) => p.node),
      state: "ready",
      again: () => setShut(false),
    };
    return part ? [first, { node: part.node, nodes: [], state: "ready" }] : [first];
  }, [node, parts, part, tr]);
  useLevels(1, levels);

  if (part)
    return (
      <MapWindow key={part.node.key} title={part.title} onClose={() => go(HREF)}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">{part.about}</p>
          {open === "device" ? <DeviceAlerts /> : open === "checkin" ? <CheckinForm /> : <Preferences />}
        </div>
      </MapWindow>
    );
  return shut ? null : (
    <MapWindow key="list" title={tr("الإشعارات", "Notifications")} onClose={() => setShut(true)}>
      <List go={go} />
    </MapWindow>
  );
}

function List({ go }: { go: (href: string) => void }) {
  // Without the chats (switched off for this person), the notifications still show.
  const load = useLoad(() => Promise.all([notificationsApi.notifications(), authApi.users(), chatApi.conversations().catch(() => [] as Conversation[])]));
  if (!load.data) return <Waiting load={load} />;
  const [list, users, convs] = load.data;
  return <NotificationsList list={list} users={users} convs={convs} go={go} />;
}

function Preferences() {
  const load = useLoad(() => notificationsApi.prefs());
  return load.data ? <PrefsForm key={JSON.stringify(load.data)} saved={load.data} /> : <Waiting load={load} />;
}

function Waiting({ load }: { load: Pick<ReturnType<typeof useLoad>, "state" | "reload"> }) {
  return load.state.status === "error" ? (
    <ErrorBox error={load.state.error} onRetry={load.reload} />
  ) : (
    <LoadingBlock className="flex flex-col gap-2">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-16 rounded-xl" />
      ))}
    </LoadingBlock>
  );
}
