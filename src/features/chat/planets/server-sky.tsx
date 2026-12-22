import { Compass, Megaphone, MessagesSquare, Plus } from "lucide-react";
import Link from "next/link";
import { useFmt } from "@/shared/lib/i18n";
import { ServerIcon } from "../components/servers/server-icon";
import { serverHref } from "../components/servers/server-rail";
import type { Server } from "../types";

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
