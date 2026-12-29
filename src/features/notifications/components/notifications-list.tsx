import { useRef, useState } from "react";
import type { Conversation } from "@/features/chat";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { clampPage, pageCount, pageItems } from "@/shared/lib/paging";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { cn } from "@/shared/lib/utils";
import { Button, Empty, Pager } from "@/shared/ui";
import { notificationsApi } from "../api";
import { useHiddenNotifications } from "../hidden";
import type { Notification } from "../types";
import { NotificationItem } from "./notification-item";
import { UnreadChats } from "./unread-chats";

/** Notifications a page (Yasser, 16 December 2026: "pagination"). The server sends the latest 100; this pages them. */
const PAGE_SIZE = 10;

/**
 * A person's notifications under the chats they haven't read: all or unread only, 10 a page, each to be hidden or all
 * marked read. `go`: what opens a pressed one, where a press shows at once (the Nodes map); else its link does.
 */
export function NotificationsList({ list: all, users, convs, go }: { list: Notification[]; users: User[]; convs: Conversation[]; go?: (href: string) => void }) {
  const { tr } = useFmt();
  const user = useUser();
  const me = user.id;
  // Swiped away (TSK-1148): out of the list on this device; a button brings them back.
  const { hidden, hide, showAll } = useHiddenNotifications(me);
  const list = all.filter((n) => !hidden.has(n.id));
  const hiddenHere = all.length - list.length;
  const [only, setOnly] = useState<"all" | "unread">("all");
  const people = new Map(users.map((u) => [u.id, u]));
  const unread = list.filter((n) => !n.read).length;
  const shown = only === "unread" ? list.filter((n) => !n.read) : list;
  // The page is kept in the address (?page=2), so the back arrow and a shared link return to it. Listing the pages that
  // exist makes every page a history step (like a tab), and a page that doesn't exist (?page=99) reads as page 1.
  const pages = Array.from({ length: pageCount(shown.length, PAGE_SIZE) }, (_, i) => String(i + 1));
  const [pageParam, setPageParam] = useQueryParam("page", "1", pages);
  const page = clampPage(Number(pageParam), pages.length);
  const listTop = useRef<HTMLElement>(null);
  const goTo = (p: number) => {
    setPageParam(String(p));
    // Back to the top of the list, so the new page starts where the eye is.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    listTop.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  };
  const open = (n: Notification) => {
    if (!n.read) notificationsApi.markRead(n.id);
  };
  const hideOne = (n: Notification) => {
    hide(n.id);
    if (!n.read) notificationsApi.markRead(n.id);
  };

  return (
    <section ref={listTop} aria-labelledby="list-title" className="flex scroll-mt-4 flex-col gap-3">
      <h2 id="list-title" className="sr-only">
        {tr("القائمة", "The list")}
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={tr("عرض", "Show")} className="flex gap-1 rounded-full bg-chip p-1">
          {(["all", "unread"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={only === k}
              onClick={() => {
                setOnly(k);
                setPageParam("1");
              }}
              className={cn("rounded-full px-3.5 py-1.5 text-sm pointer-coarse:min-h-10", only === k ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
            >
              {k === "all" ? tr(`الكل (${list.length})`, `All (${list.length})`) : tr(`غير المقروءة (${unread})`, `Unread (${unread})`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {hiddenHere > 0 && (
            <Button variant="ghost" size="sm" onClick={showAll} className="pointer-coarse:h-10">
              {tr(`أظهر المخفية (${hiddenHere})`, `Show hidden (${hiddenHere})`)}
            </Button>
          )}
          {unread > 0 && (
            <Button variant="secondary" size="sm" onClick={() => notificationsApi.markAllRead()} className="pointer-coarse:h-10">
              {tr("علّم الكل مقروءاً", "Mark all read")}
            </Button>
          )}
        </div>
      </div>
      {convs.some((c) => c.unread > 0) && (
        <div className="rounded-xl border border-line bg-card p-1.5">
          <UnreadChats convs={convs} people={people} me={me} headingId="unread-chats-title" go={go} />
        </div>
      )}
      {shown.length === 0 ? (
        <Empty
          title={only === "unread" ? tr("لا توجد إشعارات غير مقروءة", "Nothing unread") : tr("لا توجد إشعارات بعد", "No notifications yet")}
          body={tr("تصلك هنا أخبار مهامك ومشاريعك.", "News about your tasks and projects comes here.")}
        />
      ) : (
        <>
          <ul aria-label={tr("قائمة الإشعارات", "Notification list")} className="flex flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5">
            {pageItems(shown, page, PAGE_SIZE).map((n) => (
              <li key={n.id}>
                <NotificationItem n={n} people={people} onOpen={open} onHide={hideOne} go={go} />
              </li>
            ))}
          </ul>
          <Pager page={page} total={shown.length} size={PAGE_SIZE} onPage={goTo} label={tr("صفحات الإشعارات", "Notification pages")} />
        </>
      )}
    </section>
  );
}
