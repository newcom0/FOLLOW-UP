import { FolderKanban, Hash, Megaphone, Users, UsersRound } from "lucide-react";
import type { User } from "@/shared/api/types";
import { cn } from "@/shared/lib/utils";
import { Avatar } from "@/shared/ui";
import type { ChatKind, Conversation } from "../types";

const SIGN: Record<Exclude<ChatKind, "direct">, typeof Users> = { project: FolderKanban, team: Users, group: UsersRound, channel: Hash, broadcast: Megaphone };

/**
 * A chat's picture, only for the eye (its name is always beside it): the other person's, with whether they are online,
 * or the sign of its kind. A broadcast channel's is a rounded square, so it doesn't look like a person or a group.
 */
export function ChatFace({ chat, people, me, className = "size-12" }: { chat: Pick<Conversation, "kind" | "member_ids">; people: Map<number, User>; me: number; className?: string }) {
  if (chat.kind === "direct") {
    const other = people.get(chat.member_ids.find((id) => id !== me) ?? me);
    return (
      <span aria-hidden="true" className="flex shrink-0">
        {other ? <Avatar user={other} size="lg" presence className={className} /> : <span className={cn("rounded-full bg-chip", className)} />}
      </span>
    );
  }
  const Sign = SIGN[chat.kind];
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center bg-accent-soft text-accent-ink", chat.kind === "broadcast" ? "rounded-xl" : "rounded-full", className)}>
      <Sign size={20} className={chat.kind === "broadcast" ? "rtl:-scale-x-100" : undefined} />
    </span>
  );
}
