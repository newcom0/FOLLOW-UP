import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { usePresence } from "@/shared/lib/presence";
import { PresenceLine } from "@/shared/ui";
import type { ChatKind, Conversation } from "../types";

/** The words for each kind of chat, as its header says them. */
export const KIND: Record<ChatKind, [string, string]> = {
  project: ["محادثة المشروع", "Project chat"],
  team: ["محادثة الفريق", "Team chat"],
  direct: ["محادثة خاصة", "Private chat"],
  group: ["مجموعة", "Group chat"],
  channel: ["قناة", "Channel"],
  broadcast: ["قناة بث", "Broadcast channel"],
};

/**
 * The line under a chat's name, like Telegram's. Two people: whether the other is online, and what they do. More: what
 * kind of chat it is, how many are in it, and how many of them are online now (a broadcast channel: its subscribers).
 */
export function ChatStatus({ chat, people, me }: { chat: Conversation; people: Map<number, User>; me: number }) {
  const { tr, num } = useFmt();
  const presence = usePresence();
  const n = chat.member_ids.length;
  if (chat.kind === "direct") {
    const other = people.get(chat.member_ids.find((id) => id !== me) ?? me);
    return (
      <span className="flex min-w-0 items-center gap-x-2">
        {other && <PresenceLine id={other.id} className="shrink-0 text-xs" />}
        <span dir="auto" className="truncate">
          {other?.title ?? tr(...KIND.direct)}
        </span>
      </span>
    );
  }
  const online = presence?.people.filter((p) => p.status !== "offline" && chat.member_ids.includes(p.user_id)).length ?? 0;
  const count = chat.kind === "broadcast" ? tr(arN(n, W.subscriber), enN(n, W.subscriber)) : tr(arN(n, W.member), `${num(n)} members`);
  return (
    <span className="block truncate">
      {/* On a phone the numbers need the room; the sign beside the name says which kind it is. */}
      <span className="@max-[18rem]:hidden">{`${tr(...KIND[chat.kind])} · `}</span>
      {count}
      {online > 0 && chat.kind !== "broadcast" && tr(`، ${arN(online, W.online)}`, `, ${enN(online, W.online)}`)}
    </span>
  );
}
