// The website's bell. What hangs from it there (the unread chats and the last notifications) is a window from the bottom
// here, as every window of the app: pulled down or Back closes it, and it has room for a finger.
import { cloneElement, useCallback, type ReactElement, type ReactNode, type RefObject } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Dialog } from "@/shared/ui/dialog";
import { NotificationBell as Bell } from "@web/features/notifications/components/notification-bell";

type El<P = object> = ReactElement<P & { children?: ReactNode }>;

export function NotificationBell() {
  const { tr } = useFmt();
  const drawn = Bell() as El<{ ref?: unknown }>, own = drawn.props.ref as RefObject<unknown>;
  const [button, panel] = drawn.props.children as [El<{ onClick: () => void }>, El | false];
  // Its first line (the name and "mark all read"), the list, and the way to the page with all of them.
  const [head, list, all] = panel ? (panel.props.children as [El, El, El]) : [];
  const read = (head?.props.children as [ReactNode, ReactNode] | undefined)?.[1];
  // The website closes it at a press anywhere else. The window does that itself, and a press in it is not "else".
  const box = useCallback(
    (el: { querySelector(q: string): unknown } | null) => {
      own.current = el && { contains: () => true, querySelector: (q: string) => el.querySelector(q) };
    },
    [own],
  );
  return (
    <>
      {cloneElement(drawn, { ref: box }, button)}
      <Dialog open={!!panel} onClose={button.props.onClick} title={tr("الإشعارات", "Notifications")} className="bell-window">
        {read ? <div className="bell-read">{read}</div> : null}
        {list?.props.children}
        {all}
      </Dialog>
    </>
  );
}
