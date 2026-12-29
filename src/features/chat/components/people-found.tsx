import { MessagesSquare } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { Avatar, usePaged } from "@/shared/ui";
import { peopleToWrite } from "../rules";
import type { Conversation } from "../types";
import { useStartDirect } from "./use-start-direct";

/**
 * Under the chats a search finds: the people of that name without a private chat yet, so anyone can be written to from
 * here (the CEO, 29 December 2026: "from the chat, the option to chat with them shows"). A press opens the chat.
 */
export function PeopleFound({ q, list, people, me, onOpened }: { q: string; /** All the chats, not only the found ones. */ list: Conversation[]; people: Map<number, User>; me: number; onOpened?: () => void }) {
  const { tr, lang } = useFmt();
  const { start, busy } = useStartDirect(onOpened);
  const found = peopleToWrite(q, list, people, me);
  const { items, pager } = usePaged(found, { label: tr("صفحات الأشخاص", "People pages"), param: null, size: 8 });
  if (!found.length) return null;
  return (
    <section aria-label={tr("ابدأ محادثة", "Start a chat")} className="px-2 pb-2">
      <h3 className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">{tr("ابدأ محادثة", "Start a chat")}</h3>
      <ul className="flex flex-col">
        {items.map((u) => (
          <li key={u.id}>
            <button type="button" disabled={busy !== undefined} onClick={() => void start(u.id)} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-start transition-colors hover:bg-chip disabled:opacity-60">
              <Avatar user={u} presence />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{lang === "en" && u.name_en ? u.name_en : u.name}</span>
                <span className="truncate text-xs text-muted">{u.title || roleName(u, lang)}</span>
              </span>
              <MessagesSquare size={17} aria-hidden="true" className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
      {pager}
    </section>
  );
}
