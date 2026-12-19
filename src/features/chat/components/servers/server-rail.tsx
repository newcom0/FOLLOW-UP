import { Compass, Megaphone, MessagesSquare, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { serverKey } from "../../rules";
import type { Server } from "../../types";
import { ServerIcon } from "./server-icon";

/** The channel a person last opened in each server, so going back to a server opens it again (like Discord). */
const LAST_KEY = "p3.chat.last-channel";

export function rememberChannel(serverId: number, key: string) {
  try {
    const all = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") as Record<string, string>;
    all[serverId] = key;
    localStorage.setItem(LAST_KEY, JSON.stringify(all));
  } catch {
    // Private mode or full storage: the server simply opens on its first page.
  }
}

/** Where a server's button goes: the channel last opened there (if it is still there), or the server's own page. */
export function serverHref(server: Server) {
  try {
    const last = (JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") as Record<string, string>)[server.id];
    if (last && server.channels.some((c) => c.key === last)) return `/chat/${last}`;
  } catch {
    // As above.
  }
  return `/chat/${serverKey(server.id)}`;
}

/**
 * The column of servers on the side of the chat, like Discord's: "Home" (the private, group, project and team chats) on
 * top, then each server's picture, then "Add a Server" for the people who may make one, and "New broadcast channel"
 * (section 11f) for everyone who may make one. The open one has a long mark
 * on its edge, one with unread messages a short one; pointing at a picture shows its name beside it.
 */
export function ServerRail({
  servers,
  active,
  home,
  onAdd,
  onNewBroadcast,
  onExplore,
}: {
  servers: Server[];
  active?: number;
  home: boolean;
  onAdd?: () => void;
  onNewBroadcast?: () => void;
  onExplore: () => void;
}) {
  const { tr } = useFmt();
  const [tip, setTip] = useState<{ label: string; top: number; side: React.CSSProperties } | null>(null);
  const show = (label: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Beside the picture, on the side of the page (the right of it in English, the left in Arabic).
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    setTip({ label, top: r.top + r.height / 2, side: rtl ? { right: window.innerWidth - r.left + 12 } : { left: r.right + 12 } });
  };
  const hide = () => setTip(null);
  const tipProps = (label: string) => ({ onMouseEnter: show(label), onMouseLeave: hide, onFocus: show(label), onBlur: hide });

  return (
    <nav aria-label={tr("الخوادم", "Servers")} className="server-rail relative flex min-h-0 w-[4.5rem] shrink-0 flex-col items-center gap-2 overflow-y-auto py-3 [scrollbar-width:none]">
      <RailItem active={home} unread={false}>
        <Link
          href="/chat"
          aria-current={home ? "page" : undefined}
          aria-label={tr("الرئيسية: الرسائل الخاصة والمجموعات والمشاريع والفرق", "Home: private messages, groups, projects and teams")}
          {...tipProps(tr("الرسائل", "Messages"))}
          className={cn(
            "flex size-12 items-center justify-center overflow-hidden transition-[border-radius,background-color,color] duration-200",
            home ? "rounded-2xl bg-accent text-on-accent" : "rounded-3xl bg-card text-muted hover:rounded-2xl hover:bg-accent hover:text-on-accent",
          )}
        >
          <MessagesSquare size={22} aria-hidden="true" />
        </Link>
      </RailItem>
      <span aria-hidden="true" className="h-0.5 w-8 shrink-0 rounded-full bg-line-strong/50" />
      <ul className="flex flex-col items-center gap-2">
        {servers.map((s) => {
          const on = s.id === active;
          const unread = s.channels.reduce((n, c) => n + c.unread, 0);
          return (
            <li key={s.id}>
              <RailItem active={on} unread={unread > 0}>
                <Link
                  href={serverHref(s)}
                  aria-current={on ? "page" : undefined}
                  aria-label={unread ? tr(`${s.name}، فيه رسائل غير مقروءة`, `${s.name}, unread messages`) : s.name}
                  {...tipProps(s.name)}
                  className={cn("block overflow-hidden transition-[border-radius] duration-200", on ? "rounded-2xl" : "rounded-3xl hover:rounded-2xl")}
                >
                  <ServerIcon server={s} />
                </Link>
              </RailItem>
            </li>
          );
        })}
      </ul>
      {onAdd && (
        <RailItem active={false} unread={false}>
          <button
            type="button"
            onClick={onAdd}
            aria-label={tr("أضف خادماً", "Add a Server")}
            {...tipProps(tr("أضف خادماً", "Add a Server"))}
            className="flex size-12 items-center justify-center rounded-3xl bg-card text-success transition-[border-radius,background-color,color] duration-200 hover:rounded-2xl hover:bg-success hover:text-white"
          >
            <Plus size={22} aria-hidden="true" />
          </button>
        </RailItem>
      )}
      {onNewBroadcast && (
        <RailItem active={false} unread={false}>
          <button
            type="button"
            onClick={onNewBroadcast}
            aria-label={tr("قناة بث جديدة", "New broadcast channel")}
            {...tipProps(tr("قناة بث جديدة", "New broadcast channel"))}
            className="relative flex size-12 items-center justify-center rounded-3xl bg-card text-success transition-[border-radius,background-color,color] duration-200 hover:rounded-2xl hover:bg-success hover:text-white"
          >
            <Megaphone size={21} aria-hidden="true" />
            <Plus size={11} strokeWidth={3} aria-hidden="true" className="absolute end-2.5 top-2.5" />
          </button>
        </RailItem>
      )}
      <RailItem active={false} unread={false}>
        <button
          type="button"
          onClick={onExplore}
          aria-label={tr("استكشف الخوادم", "Explore servers")}
          {...tipProps(tr("استكشف الخوادم", "Explore servers"))}
          className="flex size-12 items-center justify-center rounded-3xl bg-card text-success transition-[border-radius,background-color,color] duration-200 hover:rounded-2xl hover:bg-success hover:text-white"
        >
          <Compass size={22} aria-hidden="true" />
        </button>
      </RailItem>
      {tip && (
        <span
          aria-hidden="true"
          className="rail-tip pointer-events-none fixed z-50 hidden -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-white shadow-lg md:block"
          style={{ top: tip.top, ...tip.side }}
        >
          <span dir="auto">{tip.label}</span>
        </span>
      )}
    </nav>
  );
}

/** One place in the column, with the mark on its edge: long for the open one, short for unread, taller on hover. */
function RailItem({ active, unread, children }: { active: boolean; unread: boolean; children: React.ReactNode }) {
  return (
    <div className="group/item relative flex w-[4.5rem] justify-center">
      <span
        aria-hidden="true"
        className={cn(
          "absolute start-0 top-1/2 w-1 -translate-y-1/2 rounded-e-full bg-text transition-[height,opacity] duration-200",
          active ? "h-10 opacity-100" : unread ? "h-2 opacity-100 group-hover/item:h-5" : "h-2 opacity-0 group-hover/item:h-5 group-hover/item:opacity-100",
        )}
      />
      {children}
    </div>
  );
}

/**
 * The servers as bright stars along the top of the chat's sky (the chat page on a computer, Yasser, 17 December 2026:
 * "servers also something like that"): Home first, then each server's picture inside its own glow with its name under
 * it (a short pulse when it has unread messages), then the round buttons to add a server, start a broadcast channel
 * and explore. The same links and buttons as the column (ServerRail).
 */
export function ServerSky({
  servers,
  active,
  home,
  onAdd,
  onNewBroadcast,
  onExplore,
}: {
  servers: Server[];
  active?: number;
  home: boolean;
  onAdd?: () => void;
  onNewBroadcast?: () => void;
  onExplore: () => void;
}) {
  const { tr } = useFmt();
  return (
    <nav aria-label={tr("الخوادم", "Servers")} className="server-sky flex shrink-0 items-start gap-1 overflow-x-auto px-2 pt-1 pb-2 [scrollbar-width:none]">
      <Link
        href="/chat"
        aria-current={home ? "page" : undefined}
        aria-label={tr("الرئيسية: الرسائل الخاصة والمجموعات والمشاريع والفرق", "Home: private messages, groups, projects and teams")}
        className="server-star"
        style={{ "--in": "0s" } as React.CSSProperties}
      >
        <span aria-hidden="true" className="server-star-orb is-home">
          <MessagesSquare size={20} />
        </span>
        <span aria-hidden="true" className="server-star-name">
          {tr("الرسائل", "Messages")}
        </span>
      </Link>
      <ul className="flex items-start gap-1">
        {servers.map((s, i) => {
          const unread = s.channels.reduce((n, c) => n + c.unread, 0);
          return (
            <li key={s.id}>
              <Link
                href={serverHref(s)}
                aria-current={s.id === active ? "page" : undefined}
                aria-label={unread ? tr(`${s.name}، فيه رسائل غير مقروءة`, `${s.name}, unread messages`) : s.name}
                data-unread={unread > 0 ? "true" : undefined}
                className="server-star"
                style={{ "--in": `${0.08 * (i + 1)}s` } as React.CSSProperties}
              >
                <span aria-hidden="true" className="server-star-orb">
                  <ServerIcon server={s} className="size-full" />
                </span>
                <span aria-hidden="true" dir="auto" className="server-star-name">
                  {s.name}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {onAdd && (
        <button type="button" onClick={onAdd} aria-label={tr("أضف خادماً", "Add a Server")} title={tr("أضف خادماً", "Add a Server")} className="server-star is-action">
          <span aria-hidden="true" className="server-star-orb">
            <Plus size={20} />
          </span>
        </button>
      )}
      {onNewBroadcast && (
        <button type="button" onClick={onNewBroadcast} aria-label={tr("قناة بث جديدة", "New broadcast channel")} title={tr("قناة بث جديدة", "New broadcast channel")} className="server-star is-action">
          <span aria-hidden="true" className="server-star-orb">
            <Megaphone size={18} />
          </span>
        </button>
      )}
      <button type="button" onClick={onExplore} aria-label={tr("استكشف الخوادم", "Explore servers")} title={tr("استكشف الخوادم", "Explore servers")} className="server-star is-action">
        <span aria-hidden="true" className="server-star-orb">
          <Compass size={20} />
        </span>
      </button>
    </nav>
  );
}
