import { Bell, EyeOff, Reply } from "lucide-react";
import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { cn } from "@/shared/lib/utils";
import { Avatar, SwipeAway } from "@/shared/ui";
import type { Notification } from "../types";
import { goInstead } from "./go-instead";
import { notificationAction, notificationDetail, notificationLink, notificationText } from "../words";

/**
 * One notification. The whole row is one link (click anywhere) to its task or project; `onOpen` runs first, to mark
 * it read. An unread one has a dot and a soft background; screen readers hear "unread" too.
 *
 * With `onHide` (TSK-1148), a finger swipes it away to either side, and a small button does the same for a mouse and a
 * keyboard (shown on hover and focus, always on a touch screen): it is marked read and leaves the list.
 */
export function NotificationItem({ n, people, onOpen, onHide, go }: { n: Notification; people: Map<number, User>; onOpen: (n: Notification) => void; onHide?: (n: Notification) => void; /** What opens it instead of its link (the Nodes map). */ go?: (href: string) => void }) {
  const fmt = useFmt();
  const { tr } = fmt;
  const viewer = useUser();
  // The person who did it; a birthday reminder shows whose birthday it is.
  const actor = n.actor_id ? people.get(n.actor_id) : n.data.person_id ? people.get(n.data.person_id) : undefined;
  const detail = notificationDetail(n);
  const action = notificationAction(n);
  const href = notificationLink(n, viewer, people);

  const link = (
    <Link
      href={href}
      onClick={(e) => {
        onOpen(n);
        goInstead(e, href, go);
      }}
      className={cn("flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-chip", !n.read && "bg-accent-soft/50")}
    >
      {actor ? (
        <Avatar user={actor} size="sm" />
      ) : (
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-chip text-muted">
          <Bell size={14} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("text-sm", !n.read && "font-semibold")}>
          {!n.read && <span className="sr-only">{tr("غير مقروء: ", "Unread: ")}</span>}
          {notificationText(n, fmt, people)}
        </span>
        {detail && (
          <span className="truncate text-[13px] text-muted">
            <bdi>{detail}</bdi>
          </span>
        )}
        <time dateTime={n.at} className="text-xs text-faint">
          {fmt.ago(n.at)}
        </time>
      </span>
      {!n.read && <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />}
    </Link>
  );
  // Its own button (a link beside the row's link, never inside it), lined up with the text.
  const button = action && (
    <Link
      href={action.href}
      onClick={(e) => {
        onOpen(n);
        goInstead(e, action.href, go);
      }}
      className="ms-13 mb-1.5 inline-flex h-8 pointer-coarse:h-10 items-center gap-1.5 self-start rounded-full bg-accent px-3 text-xs font-medium text-on-accent hover:bg-accent-hover"
    >
      <Reply size={13} aria-hidden="true" className="rtl:-scale-x-100" />
      {tr(action.ar, action.en)}
    </Link>
  );
  if (!onHide) return button ? <div className="flex flex-col">{link}{button}</div> : link;
  return (
    <div className="group relative flex flex-col">
      <SwipeAway onSwipe={() => onHide(n)} label={tr("إخفاء", "Hide")}>
        {link}
      </SwipeAway>
      {button}
      <button
        type="button"
        onClick={() => onHide(n)}
        aria-label={tr("أخفِ هذا الإشعار", "Hide this notification")}
        title={tr("أخفِ (ويُعلَّم مقروءاً)", "Hide (and mark read)")}
        className="absolute end-1.5 bottom-1.5 flex size-7 items-center justify-center rounded-full text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:bg-card hover:text-text focus-visible:opacity-100 pointer-coarse:opacity-70 pointer-coarse:before:absolute pointer-coarse:before:-inset-1.5"
      >
        <EyeOff size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
