// The number on the bell in the top bar, like the website's: unread notifications plus chats with unread messages. It
// loads again when data changes (useLoad listens), when the app comes back to the front, and every minute while it is
// open. The frame shows the number (shared/lib/badges.ts); this feature, which knows it, sets it. Draws nothing.
import { useEffect } from "react";
import { AppState } from "react-native";
import { chatApi, type Conversation } from "@/features/chat";
import { notificationsApi } from "@/features/notifications";
import { unreadChats } from "@/features/notifications/alerts";
import { setUnread } from "~/shared/lib/badges";
import { useLoad } from "~/shared/lib/use-load";

const EVERY = 60_000;

export function BellCount() {
  const load = useLoad(() => Promise.all([notificationsApi.notifications(), chatApi.conversations().catch(() => [] as Conversation[])]), []);
  const { reload } = load;

  useEffect(() => {
    if (!load.data) return;
    const [list, convs] = load.data;
    setUnread(list.filter((n) => !n.read).length + unreadChats(convs).length);
  }, [load.data]);

  useEffect(() => {
    let timer = setInterval(reload, EVERY);
    const sub = AppState.addEventListener("change", (s) => {
      clearInterval(timer);
      if (s === "active") {
        reload();
        timer = setInterval(reload, EVERY);
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
      setUnread(0);
    };
  }, [reload]);

  return null;
}
