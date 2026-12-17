import type { User } from "@/shared/api/types";
import type { GalaxyMoon } from "@/shared/ui";
import { chatTitle, isMuted } from "../rules";
import type { Conversation, ChatKind } from "../types";
import { messageSummary } from "../voice";

/** Each kind of chat its own colour of moon. */
const TONE: Record<ChatKind, number> = { direct: 0, group: 1, project: 2, team: 3, broadcast: 4, channel: 5 };
/** The kind of chat, for the card's small line. */
const KIND: Record<ChatKind, [string, string]> = {
  direct: ["محادثة خاصة", "Private chat"],
  group: ["مجموعة", "Group"],
  project: ["محادثة مشروع", "Project chat"],
  team: ["محادثة فريق", "Team chat"],
  broadcast: ["قناة بث", "Broadcast channel"],
  channel: ["قناة", "Channel"],
};

/**
 * The person's chats as small planets round the Chat planet (the chat page on a computer, Yasser, 17 December 2026:
 * "not random, not small stars: smaller planets connected to the main one"). Each chat a moon with its name under
 * it, its colour by its kind, the count of new messages beside the name, a ring round the open one; for screen
 * readers its kind, whether it is muted, and its last message. They are the chat list's links on a computer.
 */
export function chatMoons(
  list: Conversation[],
  people: Map<number, User>,
  me: number,
  active: string | undefined,
  tr: (ar: string, en: string) => string,
  lang: "ar" | "en",
): GalaxyMoon[] {
  return list.map((c) => {
    const last = c.last_message;
    const preview = last ? messageSummary(last, tr) : tr("لا رسائل بعد", "No messages yet");
    const muted = isMuted(c);
    return {
      key: c.key,
      label: chatTitle(c, people, me, lang),
      href: `/chat/${c.key}`,
      tone: TONE[c.kind] ?? 0,
      badge: c.unread > 0 && !muted ? c.unread : undefined,
      active: c.key === active,
      card: {
        kicker: tr(KIND[c.kind][0], KIND[c.kind][1]),
        chips: [
          ...(c.unread > 0 ? [{ text: tr(`${c.unread} جديدة`, `${c.unread} new`), tone: "info" as const }] : []),
          ...(muted ? [{ text: tr("مكتومة", "Muted"), tone: "warn" as const }] : []),
          ...(c.key === active ? [{ text: tr("مفتوحة الآن", "Open now"), tone: "ok" as const }] : []),
        ],
        rows: c.kind !== "direct" ? [{ label: tr("الأعضاء", "Members"), value: String(c.member_ids.length) }] : [],
        text: preview,
      },
      hint: `${c.unread > 0 ? tr(` ${c.unread} رسائل جديدة`, ` ${c.unread} new messages`) : ""}${c.kind === "broadcast" ? tr(" (قناة بث)", " (broadcast channel)") : ""}${muted ? tr(" مكتومة", " Muted") : ""} — ${preview}`,
    };
  });
}
