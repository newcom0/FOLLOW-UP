// On the website this is the installable app and the browser's notifications. Here the app is installed already, so what
// offers that draws nothing, and the notifications are the phone's own (./system-notify.ts).
export const InstallMenuItem = (_: { onPick: () => void }) => null;
export const InstallHint = () => null;
export const InstallButton = (_: { className?: string }) => null;
export type InstallWay = "prompt" | "ios" | null;
export const useInstallWay = (): InstallWay => null;
export const installApp = async () => false;
export const isStandalone = () => true;

export { followOrSignIn, PwaSupport } from "./opened";
export { playChime, type ChimeKind } from "./sound";
export { askNotificationPermission, notificationPermission, showSystemNotification, useNotificationPermission, type Permission, type SystemNotice } from "./system-notify";
export { claimAlerts } from "./claim";

/* Messages that come while the app is closed need the server to send them: not there yet, as on the website. */
export type { PushProblem, PushSubscriptionInput } from "@web/shared/pwa/push";
export const pushAvailable = () => false;
export const subscribePush = async () => ({ problem: "unsupported" as const, detail: undefined as string | undefined });
export const unsubscribePush = async (): Promise<string | null> => null;
