// A press on one of the app's notifications opens its page, also when the press started the app; and a page that was
// reached in another way takes its own notifications away.
import { useLastNotificationResponse } from "expo-notifications";
import { useEffect } from "react";
import { getSessionUser } from "@/shared/lib/session";
import { follow, hrefOf, restart, usePlace } from "@/shared/phone/address";
import { NewVersion } from "./new-version";
import { seenAt } from "./system-notify";

/** Signed out, the page waits behind the sign-in page. */
export const followOrSignIn = (path: string) => (getSessionUser() ? follow(path) : restart(`/login?next=${encodeURIComponent(path)}`));

const seen = new Set<string>();
export function PwaSupport() {
  const pressed = useLastNotificationResponse(), at = hrefOf(usePlace());
  useEffect(() => {
    const request = pressed?.notification.request, url = request?.content.data?.url;
    if (!request || seen.has(request.identifier + pressed.notification.date)) return;
    seen.add(request.identifier + pressed.notification.date);
    if (typeof url === "string" && url.startsWith("/")) followOrSignIn(url);
  }, [pressed]);
  useEffect(() => {
    const look = () => void (document.hidden || seenAt(at));
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [at]);
  return <NewVersion />;
}
