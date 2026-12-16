// The website's browser-app helpers (src/shared/pwa: install button, web push, sounds) for the phone. A web push
// subscription belongs to a browser; the phone app gets its own notifications later (Expo push), so here the
// website's data code is simply told "web push is not available on this device".
export type { PushProblem, PushSubscriptionInput } from "@/shared/pwa/push";
import type { PushProblem, PushSubscriptionInput } from "@/shared/pwa/push";

export const pushAvailable = () => false;
export const subscribePush = async (): Promise<PushSubscriptionInput | { problem: PushProblem; detail?: string }> => ({ problem: "unsupported" });
export const unsubscribePush = async (): Promise<string | null> => null;
export const playChime = () => false;
export const isStandalone = () => true;
export const claimAlerts = async (keys: string[]) => keys;
export const showSystemNotification = async () => false;
export const notificationPermission = () => "unsupported" as const;
