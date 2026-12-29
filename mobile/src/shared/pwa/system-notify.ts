// The phone's own notifications, with the website's names for them (shared/pwa/system-notify.ts there).
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { useSyncExternalStore } from "react";
import { uriOf } from "@/shared/phone/files";
import type { Permission, SystemNotice } from "@web/shared/pwa/system-notify";

export type { Permission, SystemNotice };

let now: Permission = "default";
const listeners = new Set<() => void>();
const hear = ({ granted, canAskAgain, status }: Notifications.NotificationPermissionsStatus) => {
  const next: Permission = granted ? "granted" : status === "undetermined" || canAskAgain ? "default" : "denied";
  if (next === now) return;
  now = next;
  listeners.forEach((l) => l());
};
const look = () => void Notifications.getPermissionsAsync().then(hear, () => {});
look();
// It may have been changed in the phone's settings meanwhile.
AppState.addEventListener("change", (state) => state === "active" && look());

// Shown also while the app is open: who decides whether one is needed is the website's code (features/notifications).
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

/** Android's channels: the phone's settings list them by name, and the person can change or stop each one there. It is the
    channel that has a sound or has none. A silent one still shows itself: the app has rung already, or the person turned
    its sound off, as on the website. */
const CHANNELS = { chat: "chat", notices: "notices", quiet: "quiet" };
let made = "";
/** Made again in the other language when that changes: only the names do. */
async function channels(lang: "ar" | "en") {
  if (Platform.OS !== "android" || made === lang) return;
  const importance = Notifications.AndroidImportance.HIGH, ar = lang === "ar";
  await Promise.all([
    Notifications.setNotificationChannelAsync(CHANNELS.chat, { name: ar ? "رسائل المحادثات" : "Chat messages", importance }),
    Notifications.setNotificationChannelAsync(CHANNELS.notices, { name: ar ? "الإشعارات" : "Notifications", importance }),
    Notifications.setNotificationChannelAsync(CHANNELS.quiet, { name: ar ? "إشعارات بلا صوت" : "Without sound", importance, sound: null, enableVibrate: false }),
  ]);
  made = lang;
}
/** The sender's picture as a file: the phone draws the notification itself, and knows no other address. */
const pictureOf = (icon: string | undefined) => (icon ? uriOf(icon).catch(() => undefined) : undefined);
/** How many messages it stands for: the website writes "(3)" after the sender's name. The phone adds them up on the icon. */
const countOf = ({ title }: SystemNotice) => Number(/\((\d+)\)$/.exec(title)?.[1] ?? 1);

export const notificationPermission = () => now;
export const useNotificationPermission = (): Permission =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    notificationPermission,
  );
export async function askNotificationPermission(): Promise<Permission> {
  try {
    await channels(document.documentElement.lang === "en" ? "en" : "ar");
    hear(await Notifications.requestPermissionsAsync());
  } catch {}
  return now;
}

export async function showSystemNotification(n: SystemNotice): Promise<boolean> {
  if (now !== "granted") return false;
  try {
    const [image] = await Promise.all([pictureOf(n.icon), channels(n.lang)]);
    // One for each subject: a new one with the same name takes the place of the old one.
    await Notifications.scheduleNotificationAsync({
      identifier: n.tag,
      content: { title: n.title, body: n.body, image, badge: countOf(n), data: { url: n.url }, sound: !n.silent },
      trigger: Platform.OS === "android" ? { channelId: n.silent ? CHANNELS.quiet : n.tag.startsWith("chat-") ? CHANNELS.chat : CHANNELS.notices } : null,
    });
    return true;
  } catch {
    return false;
  }
}

/** The person is at this address now: what was told about it has been seen. */
export async function seenAt(url: string) {
  try {
    for (const { request } of await Notifications.getPresentedNotificationsAsync()) if (request.content.data?.url === url) await Notifications.dismissNotificationAsync(request.identifier);
  } catch {
    // They stay until the person wipes them away.
  }
}
