// Notifications: the signed-in person's list, marking them read, and their preferences. Pages call
// `notificationsApi`; the .env switch decides if it is the real server or the demo backend (./mock.ts).
import { http, lazyApi } from "@/shared/api";
import type { PushSubscriptionInput } from "@/shared/pwa";
import type { CheckinSettings } from "@/shared/api/notification-kinds";
import type { Notification, NotificationPrefs } from "./types";

export interface NotificationsApi {
  /** The signed-in person's notifications, newest first (the latest 100). */
  notifications(): Promise<Notification[]>;
  markRead(id: number): Promise<void>;
  markAllRead(): Promise<void>;
  prefs(): Promise<NotificationPrefs>;
  savePrefs(prefs: NotificationPrefs): Promise<NotificationPrefs>;
  /** My morning reminder (`GET /notifications/checkin`). */
  checkin(): Promise<CheckinSettings>;
  /** Change it (`PUT`): the monitoring officers and the CEO only, 403 for anyone else; 422 on a bad value. */
  saveCheckin(s: CheckinSettings): Promise<CheckinSettings>;
  /** This device may get push notifications while the app is closed (docs/backend.md, "Push notifications"). */
  addPushSubscription(sub: PushSubscriptionInput): Promise<void>;
  /** This device stops getting them (its push address). */
  removePushSubscription(endpoint: string): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

const NEWER_KINDS = ["rating_given"];

export const notificationsHttp: NotificationsApi = {
  notifications: () => data(http.get<Notification[]>("/notifications")),
  markRead: (id) => data(http.post<void>(`/notifications/${id}/read`)),
  markAllRead: () => data(http.post<void>("/notifications/read-all")),
  prefs: () => data(http.get<NotificationPrefs>("/notifications/preferences")),
  // A kind newer than the server (here "rating_given", 30 November 2026) is sent only when switched off: a server that
  // doesn't know it yet refuses unknown kinds, and "on" is what it does anyway when the kind is missing.
  savePrefs: (prefs) => {
    const sent = Object.fromEntries(Object.entries(prefs).filter(([k, v]) => !(NEWER_KINDS.includes(k) && v !== false)));
    return data(http.put<NotificationPrefs>("/notifications/preferences", sent));
  },
  checkin: () => data(http.get<CheckinSettings>("/notifications/checkin")),
  saveCheckin: (s) => data(http.put<CheckinSettings>("/notifications/checkin", s)),
  addPushSubscription: (sub) => data(http.post<void>("/me/push-subscriptions", sub)),
  removePushSubscription: (endpoint) => data(http.delete<void>("/me/push-subscriptions", { data: { endpoint } })),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const notificationsApi: NotificationsApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.notificationsMock)) : notificationsHttp;
