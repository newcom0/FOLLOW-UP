// The chat's small rules: keys, limits, who may make and manage group chats, and finding @mentions in a message.
// Pure functions, tested in Node.
import type { Role, User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import { matches } from "@/shared/lib/utils";
import type { ChatKey, ChatKind, Conversation, MuteFor } from "./types";

/**
 * `groupName`: the most letters in a group's name. `groupOthers`: the fewest people in a group besides its maker.
 * `asFile`: a text longer than this is sent as a file, message.txt, like Discord (Ali, 7 December 2026).
 */
export const CHAT_LIMITS = { body: 4000, groupName: 60, groupOthers: 2, asFile: 1000 };

/** A text too long for a message (over `asFile` letters), as the file it is sent as. */
export const longTextFile = (text: string) => new File([text], "message.txt", { type: "text/plain" });

/** Files whose text the chat shows in the message (the first lines, then all of it): Markdown and plain text. */
export const isTextFile = (name: string) => /\.(md|txt)$/i.test(name);

const PREFIX: Record<ChatKind, string> = { project: "p", team: "t", direct: "d", group: "g", channel: "c" };

/** "p-3", "t-1", "d-7", "g-2", "c-12". */
export const chatKey = (kind: ChatKind, id: number): ChatKey => `${PREFIX[kind]}-${id}`;

/** The jobs that may make group chats: the monitoring officer (the client asked for her), PMs and team leaders. */
const GROUP_MAKERS: Role[] = ["monitor", "pm", "lead"];

/** Who may make a group chat. */
/**
 * Start a private chat with someone. Only the monitoring officer talks to the CEO directly (the client, 22 November 2026:
 * "only the monitor can speak directly with the CEO in the chat"); everyone else sends a request (/requests), which
 * reaches the monitoring officer first. The CEO may start a chat with anyone, and that person may then answer.
 */
export const canStartDirect = (user: Pick<User, "role">, other: Pick<User, "role">) => isCeo(user) || !isCeo(other) || user.role === "monitor";

/** Write in a private chat: always, except with the CEO, where you may answer only once the CEO has written. */
export const canWriteInDirect = (user: Pick<User, "role">, other: Pick<User, "role">, otherHasWritten: boolean) => canStartDirect(user, other) || otherHasWritten;

export function canCreateGroupChat(user: Pick<User, "role">) {
  return isCeo(user) || GROUP_MAKERS.includes(user.role);
}

/**
 * Who may delete a message for everyone: in a group, the person who manages it (the client, 28 November 2026: "the one
 * that made the group chat can delete messages for all; everyone else deletes on their end only"), and the CEO, who may
 * do everything any job can (tests/unit/ceo-rule.test.ts). In a server's channel, its owner (`created_by` is the
 * server's owner there). Not in project, team or private chats.
 */
export const canDeleteForEveryone = (user: Pick<User, "id" | "role">, chat: { kind: ChatKind; created_by?: number }) => (chat.kind === "group" || chat.kind === "channel") && (isCeo(user) || chat.created_by === user.id);

/** The reactions offered first under a message; the smile opens all the emoji. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

/** A reaction is one emoji (with its skin tone or joiners), nothing else. */
export function isOneEmoji(s: string) {
  return typeof s === "string" && s.length <= 16 && onlyEmoji(s) && [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s.trim())].length === 1 && s === s.trim();
}

/** Who may rename a group and change its members: the person who manages it (its maker), and the CEO. */
export function canManageGroupChat(user: Pick<User, "id" | "role">, group: { created_by?: number }) {
  return isCeo(user) || group.created_by === user.id;
}

/** Who can be put in a group: any active person except the system admin (they manage accounts, not the work). */
export const mayJoinGroup =(u: Pick<User, "active" | "role">) => u.active && u.role !== "admin";

/** The kind and id inside a key, or null for a key that isn't one. */
export function parseKey(key: ChatKey): { kind: ChatKind; id: number } | null {
  const m = /^([ptdgc])-(\d+)$/.exec(key);
  if (!m) return null;
  const kind = (Object.keys(PREFIX) as ChatKind[]).find((k) => PREFIX[k] === m[1])!;
  return { kind, id: Number(m[2]) };
}

// The @mention rules are shared with task comments (shared/lib/mentions.ts).
export { mentionQuery, splitMentions } from "@/shared/lib/mentions";

/** A web address in a message: what was written, and where it opens (always http or https). */
export interface MessageLink {
  link: string;
  href: string;
}

// "https://…", "http://…" or "www.…", up to a space, a quote or an angle bracket.
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"'«»]+/gi;

/**
 * Splits text into plain text and web addresses, so the addresses can be pressed: "انظر https://a.com/x." →
 * ["انظر ", {link: "https://a.com/x", href: "https://a.com/x"}, "."]. A full stop, comma or closing bracket at the end
 * belongs to the sentence, not to the address (unless the address opened that bracket); "www.a.com" opens as
 * "https://www.a.com". Only http and https are made into links, so nothing typed can run a script.
 */
export function splitLinks(text: string): (string | MessageLink)[] {
  const parts: (string | MessageLink)[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    let link = m[0];
    while (/[.,;:!?؟،؛)\]}]$/.test(link)) {
      const end = link.at(-1)!;
      const open = { ")": "(", "]": "[", "}": "{" }[end];
      if (open && link.split(open).length >= link.split(end).length) break; // "…/Go_(language)" keeps its bracket
      link = link.slice(0, -1);
    }
    if (!/[a-z0-9]/i.test(link.replace(/^(https?:\/\/|www\.)/i, ""))) continue;
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push({ link, href: /^www\./i.test(link) ? `https://${link}` : link });
    last = m.index! + link.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** A message that is only one to three emoji (no text): it is shown larger, like in other chat apps. */
export function onlyEmoji(body: string) {
  const t = body.replace(/\s/g, "");
  // Emoji parts only (skin tones and joiners included), with at least one picture: "12" or "#" alone are not emoji.
  if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u{FE0F}|\u{200D})+$/u.test(t) || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(t)) return false;
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)].length <= 3;
}

/**
 * Whether a chat matches what is typed in the chat list's search box: its name in Arabic or English (a private chat's
 * name is the other person's), and for a group, the names of its members too. Arabic letter forms count as the same
 * ("احمد" finds "أحمد"), like the other searches of the site.
 */
export function chatMatches(c: Conversation, q: string, people: Map<number, User>, me: number) {
  if (!q.trim()) return true;
  const names = (ids: number[]) => ids.flatMap((id) => [people.get(id)?.name, people.get(id)?.name_en]);
  if (c.kind === "direct") return matches(q, ...names(c.member_ids.filter((id) => id !== me)));
  return matches(q, c.title, c.title_en, ...(c.kind === "group" ? names(c.member_ids) : []));
}

/** Whether a chat is muted now (a mute with an end in the past is over). */
export function isMuted(c: { muted?: { until?: string } }, now = new Date()) {
  if (!c.muted) return false;
  return !c.muted.until || new Date(c.muted.until).getTime() > now.getTime();
}

/** When a mute for this long ends: in 8 hours, in a week, or never (undefined). */
export function muteUntil(length: Exclude<MuteFor, null>, now = new Date()): string | undefined {
  if (length === "always") return undefined;
  const ms = length === "8h" ? 8 * 3600_000 : 7 * 24 * 3600_000;
  return new Date(now.getTime() + ms).toISOString();
}

/** The name of a chat in the chosen language. A private chat is named after the other person. */
export function chatTitle(c: Conversation, people: Map<number, User>, me: number, lang: "ar" | "en") {
  if (c.kind === "direct") {
    const other = people.get(c.member_ids.find((id) => id !== me) ?? me);
    return other ? (lang === "en" && other.name_en ? other.name_en : other.name) : "-";
  }
  return lang === "en" && c.title_en ? c.title_en : c.title;
}

/** Five minutes: a person's messages closer than this read as one run (one picture and name for all of them). */
const RUN_MS = 5 * 60 * 1000;

/** Does `m` carry on the run of the message just before it (same person, a short while later)? */
export function sameRun(before: { author_id: number; created_at: string } | undefined, m: { author_id: number; created_at: string }) {
  if (!before || before.author_id !== m.author_id) return false;
  const gap = new Date(m.created_at).getTime() - new Date(before.created_at).getTime();
  return gap >= 0 && gap < RUN_MS;
}

// ───────────── Servers (docs/backend.md section 11b) ─────────────

/** Who may make a server: a team leader and every job above (PM, CEO), and the monitoring officer (Yasser, 14 December 2026). */
const SERVER_MAKERS: Role[] = ["lead", "pm", "monitor", "ceo"];
export const canCreateServer = (user: Pick<User, "role">) => SERVER_MAKERS.includes(user.role);

/** Who may change a server (its name, picture, people, categories and channels) and delete it: its owner, and the CEO. */
export const canManageServer = (user: Pick<User, "id" | "role">, server: { owner_id: number }) => isCeo(user) || server.owner_id === user.id;

/** Server and channel name lengths (the server refuses longer ones too). */
export const SERVER_LIMITS = { name: 100, channel: 100, category: 100, topic: 1024 } as const;

/**
 * A channel's name the way Discord writes them: small letters, no spaces (a dash instead), nothing but letters, digits,
 * dashes and underscores, no dash at either end. Arabic letters stay as they are. "Launch Plan!" → "launch-plan".
 */
export function channelName(raw: string) {
  return raw
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}\p{M}_-]/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SERVER_LIMITS.channel);
}

/**
 * A server's initials for its picture when it has none, like Discord's ("Booking Studio" → "BS"): the first letter of
 * up to three words. Arabic skips "ال" ("استوديو منصة الحجز" → "ا م ح"), and its letters are kept apart by a
 * hair space, or they would look like one word.
 */
export function serverInitials(name: string) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => [...(/^ال./u.test(w) ? w.slice(2) : w)][0]);
  return letters.join(letters.some((l) => /\p{Script=Arabic}/u.test(l)) ? "\u200a" : "");
}

/** "s-3": a server's own address in the chat (its welcome page). Channels use their chat key, "c-12". */
export const serverKey = (id: number) => `s-${id}`;
export const parseServerKey = (key: string | undefined) => {
  const m = key ? /^s-(\d+)$/.exec(key) : null;
  return m ? Number(m[1]) : null;
};

/** The server a chat key belongs to: the server's own key, or one of its channels. */
export function serverOf<S extends { id: number; channels: { key: string }[] }>(servers: S[], key: string | undefined): S | undefined {
  if (!key) return undefined;
  const id = parseServerKey(key);
  if (id !== null) return servers.find((s) => s.id === id);
  return servers.find((s) => s.channels.some((c) => c.key === key));
}
