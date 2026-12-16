// The notifications on the phone (the website's notifications page): all or unread only, the chats with unread
// messages on top, then every notification, newest first, 10 a page like the website. A row opens what it is about. In the top bar: "mark all
// read" (the double tick, while something is unread) and the settings (the sliders: the preferences and the morning
// reminder, on their own screen). One FlashList draws the list.
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { router } from "expo-router";
import { CheckCheck, SlidersHorizontal } from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { authApi } from "@/features/auth";
import { chatApi, type Conversation } from "@/features/chat";
import { notificationsApi, type Notification } from "@/features/notifications";
import type { User } from "@/shared/api/types";
import { clampPage, pageCount, pageItems } from "@/shared/lib/paging";
import { errorText } from "~/shared/api/error-text";
import { useFmt } from "~/shared/lib/i18n";
import { useUser } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { TopBar } from "~/shared/shell";
import { Chips, Empty, Failed, Loading, Pager, toast } from "~/shared/ui";
import { NotificationRow } from "../components/notification-row";
import { UnreadChats } from "../components/unread-chats";

type Data = [Notification[], User[], Conversation[]];

/** Notifications a page, the same as the website. The server sends the latest 100; this pages them. */
const PAGE_SIZE = 10;

export function NotificationsScreen() {
  const { c } = useTheme();
  const { tr } = useFmt();
  const load = useLoad<Data>(() => Promise.all([notificationsApi.notifications(), authApi.users(), chatApi.conversations().catch(() => [] as Conversation[])]), []);
  const unread = load.data?.[0].filter((n) => !n.read).length ?? 0;
  const [busy, setBusy] = useState(false);

  const markAll = async () => {
    setBusy(true);
    try {
      await notificationsApi.markAllRead();
      load.reload();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <TopBar
        back
        title={tr("الإشعارات", "Notifications")}
        sub={unread ? tr(`${unread} غير مقروءة`, `${unread} unread`) : undefined}
        actions={
          <>
            {unread > 0 && (
              <Pressable
                onPress={markAll}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={tr("علّم الكل مقروءاً", "Mark all read")}
                hitSlop={8}
                style={[styles.round, { backgroundColor: c.card2, borderColor: c.line, opacity: busy ? 0.5 : 1 }]}
              >
                <CheckCheck size={18} color={c.accentInk} strokeWidth={1.8} />
              </Pressable>
            )}
            <Pressable
              onPress={() => router.push("/notification-settings")}
              accessibilityRole="button"
              accessibilityLabel={tr("إعدادات الإشعارات", "Notification settings")}
              hitSlop={8}
              style={[styles.round, { backgroundColor: c.card2, borderColor: c.line }]}
            >
              <SlidersHorizontal size={18} color={c.text} strokeWidth={1.8} />
            </Pressable>
          </>
        }
      />
      {load.data ? (
        <List data={load.data} reload={load.reload} refreshing={load.refreshing} />
      ) : load.error ? (
        <Failed error={load.error} onRetry={load.reload} />
      ) : (
        <Loading />
      )}
    </View>
  );
}

function List({ data: [list, users, convs], reload, refreshing }: { data: Data; reload: () => void; refreshing: boolean }) {
  const { c } = useTheme();
  const { tr } = useFmt();
  const me = useUser().id;
  const [only, setOnly] = useState<"all" | "unread">("all");
  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const unread = list.filter((n) => !n.read).length;
  const shown = only === "unread" ? list.filter((n) => !n.read) : list;
  // The page stays a number from 1 to the last page, also when marking read or a refresh makes the list shorter.
  const [pageWanted, setPage] = useState(1);
  const page = clampPage(pageWanted, pageCount(shown.length, PAGE_SIZE));
  const items = pageItems(shown, page, PAGE_SIZE);
  const listRef = useRef<FlashListRef<Notification>>(null);
  const goTo = useCallback((p: number) => {
    setPage(p);
    // Back to the top, so the new page starts where the eye is.
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);
  const pick = (k: "all" | "unread") => {
    setOnly(k);
    setPage(1);
  };

  const renderItem = useCallback(
    ({ item, index }: { item: Notification; index: number }) => (
      <View style={[styles.cell, { borderColor: c.line, backgroundColor: c.card }, index === 0 && styles.first, index === items.length - 1 && styles.last]}>
        {index > 0 && <View style={[styles.rule, { backgroundColor: c.line }]} />}
        <NotificationRow n={item} people={people} />
      </View>
    ),
    [c, people, items.length],
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.edge}>
        <Chips
          label={tr("عرض", "Show")}
          value={only}
          onChange={pick}
          items={[
            { key: "all", label: tr("الكل", "All"), count: list.length },
            { key: "unread", label: tr("غير المقروءة", "Unread"), count: unread },
          ]}
        />
      </View>
      <UnreadChats convs={convs} people={people} me={me} />
    </View>
  );

  return (
    <FlashList
      ref={listRef}
      data={items}
      renderItem={renderItem}
      keyExtractor={(n) => String(n.id)}
      extraData={items.length}
      ListHeaderComponent={header}
      ListFooterComponent={<Pager page={page} total={shown.length} size={PAGE_SIZE} onPage={goTo} label={tr("صفحات الإشعارات", "Notification pages")} />}
      ListEmptyComponent={
        <Empty
          title={only === "unread" ? tr("لا توجد إشعارات غير مقروءة", "Nothing unread") : tr("لا توجد إشعارات بعد", "No notifications yet")}
          body={tr("تصلك هنا أخبار مهامك ومشاريعك.", "News about your tasks and projects comes here.")}
        />
      }
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
    />
  );
}

const styles = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 40 },
  header: { gap: 12, paddingBottom: 12 },
  // The chips scroll to the screen's edges.
  edge: { marginHorizontal: -16 },
  // The rows sit in one card: the first and last cells round its corners.
  cell: { borderStartWidth: 1, borderEndWidth: 1, overflow: "hidden" },
  first: { borderTopWidth: 1, borderTopStartRadius: 16, borderTopEndRadius: 16 },
  last: { borderBottomWidth: 1, borderBottomStartRadius: 16, borderBottomEndRadius: 16 },
  rule: { height: StyleSheet.hairlineWidth, marginStart: 62 },
});
