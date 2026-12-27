// Chats, servers and channels as nodes of the map. Plain functions (tests/unit/nodes-map-chat.test.ts).
import { FolderKanban, Hash, Lock, Megaphone, Users, UsersRound } from "lucide-react";
import { chatTitle, isMuted, messageSummary, serverInitials, serverKey, type Channel, type ChatKind, type Conversation, type Server } from "@/features/chat";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import { firstName } from "@/shared/shell/greeting";
import type { MapNode } from "@/shared/ui";
import { nameOf, personFace } from "./faces";
import type { Here } from "./place";
import { unreadMessages } from "./words";

export const chatHref = (key: string) => `/chat/${key}`;

/** What a chat address opens: one chat or server (`key`), and a part of it (`open`: a server's settings, "new" things). */
export function chatPlace({ path, query }: Here): { key: string | null; open: string | null } {
  const key = /^\/chat\/([^/]+)/.exec(path)?.[1];
  return { key: key ? decodeURIComponent(key) : null, open: query.get("open") };
}

const SIGN: Partial<Record<ChatKind, React.ReactNode>> = { project: <FolderKanban />, team: <Users />, group: <UsersRound />, broadcast: <Megaphone /> };

const short = (s: string, most: number) => {
  const all = [...s.replace(/\s+/g, " ").trim()];
  return all.length > most ? `${all.slice(0, most - 1).join("").trimEnd()}…` : all.join("");
};

/** New messages that ask to be read: a muted chat keeps quiet here too. */
const waiting = (c: Conversation) => (isMuted(c) ? 0 : c.unread);

export function chatNode(c: Conversation, people: Map<number, User>, me: number, f: Fmt): MapNode {
  const { tr } = f;
  const other = c.kind === "direct" ? people.get(c.member_ids.find((id) => id !== me) ?? me) : undefined;
  const muted = isMuted(c);
  const unread = waiting(c);
  const last = c.last_message;
  const writer = last && people.get(last.author_id);
  const said = last ? messageSummary(last, tr) : "";
  const by = !last ? "" : last.author_id === me ? tr("أنت:", "You:") : writer ? `${firstName(nameOf(writer, f.lang))}:` : "";
  return {
    key: c.key,
    label: chatTitle(c, people, me, f.lang),
    href: chatHref(c.key),
    note: muted ? tr("مكتومة", "Muted") : last ? f.ago(last.created_at) : tr("لا رسائل بعد", "No messages yet"),
    weight: unread ? 0.85 : muted ? 0.25 : last ? 0.5 : 0.3,
    face: other ? personFace(other, f.lang) : SIGN[c.kind],
    photo: !!other,
    person: other?.id,
    badge: unread || undefined,
    // One line under the name: a second would push the name of the highest node out of sight.
    more: said ? [{ label: by, value: short(said, Math.max(10, 17 - by.length)) }] : undefined,
    hint: [c.unread ? unreadMessages(c.unread, f) : "", said].filter(Boolean).join(". ") || undefined,
  };
}

export function serverNode(s: Server, f: Fmt): MapNode {
  const unread = s.channels.reduce((n, c) => n + c.unread, 0);
  const members = f.tr(arN(s.member_ids.length, W.member), enN(s.member_ids.length, W.member));
  return {
    key: serverKey(s.id),
    label: s.name,
    href: chatHref(serverKey(s.id)),
    note: f.tr(`خادم، ${members}`, `Server, ${members}`),
    weight: unread ? 0.85 : 0.65,
    // eslint-disable-next-line @next/next/no-img-element
    face: s.icon_url ? <img src={s.icon_url} alt="" draggable={false} className="size-full rounded-full object-cover" /> : serverInitials(s.name),
    photo: !!s.icon_url,
    badge: unread || undefined,
    hint: unread ? unreadMessages(unread, f) : undefined,
  };
}

export function channelNode(c: Channel, s: Server, f: Fmt): MapNode {
  const group = s.categories.find((x) => x.id === c.category_id)?.name;
  return {
    key: c.key,
    label: c.name,
    href: chatHref(c.key),
    // What it is for when that is short enough to read, else where it is.
    note: c.topic && [...c.topic].length <= 24 ? c.topic : c.private ? f.tr("خاصة", "Private") : group && short(group, 24),
    weight: c.unread ? 0.85 : 0.55,
    face: c.private ? <Lock /> : <Hash />,
    badge: c.unread || undefined,
    hint: [f.tr("قناة", "Channel"), c.private ? f.tr("خاصة", "Private") : "", group ?? "", c.unread ? unreadMessages(c.unread, f) : ""].filter(Boolean).join(". "),
  };
}

/** Everything a person talks in: what waits to be read first, then the servers, then the other chats (the newest first). */
export function talkNodes(chats: Conversation[], servers: Server[], people: Map<number, User>, me: number, f: Fmt): MapNode[] {
  const unread = chats.filter((c) => waiting(c) > 0);
  const rest = chats.filter((c) => waiting(c) === 0);
  const rooms = servers.map((s) => serverNode(s, f)).sort((a, b) => Number(!!b.badge) - Number(!!a.badge));
  return [...unread.map((c) => chatNode(c, people, me, f)), ...rooms, ...rest.map((c) => chatNode(c, people, me, f))];
}

/** A server's channels in its own order, the ones with new messages first. */
export const channelNodes = (s: Server, f: Fmt): MapNode[] => [...s.channels].sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0)).map((c) => channelNode(c, s, f));
