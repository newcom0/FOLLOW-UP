// The chat's small rules: keys, limits, who may make and manage group chats, and finding @mentions in a message.
// Pure functions, tested in Node.
import type { Role, User } from "@/shared/api/types";
import { canStartDirect, isCeo, isViewer } from "@/shared/lib/access";
import { daysBetween, matches } from "@/shared/lib/utils";
import type { ChatKey, ChatKind, Conversation, Message, MuteFor, PresetRoleColor, RoleColor, Server, ServerAuditAction, ServerPermission } from "./types";

/**
 * `groupName`: the most letters in a group's name. `groupOthers`: the fewest people in a group besides its maker.
 * `asFile`: a text longer than this is sent as a file, message.txt, like Discord (Ali, 7 December 2026).
 * `pins`: the most pinned messages in one chat (Discord's number). `forward`: the most messages passed on at once
 * (Telegram's number).
 */
export const CHAT_LIMITS = { body: 4000, groupName: 60, groupOthers: 2, asFile: 1000, pins: 50, forward: 100 };

/** A text too long for a message (over `asFile` letters), as the file it is sent as. */
export const longTextFile = (text: string) => new File([text], "message.txt", { type: "text/plain" });

/** A text file shown as its first lines in a message (.md, .txt and, since TSK-1229, .csv): the whole opens in the reading window. */
export const isTextFile = (name: string) => /\.(md|txt|csv)$/i.test(name);

/** A message's file: on its way, or it never came. */
export type FileState = "sending" | "lost";
/** A file that isn't there after this long isn't coming (a big one on a slow line may take minutes). */
export const FILE_WAIT_MS = 5 * 60_000;
/**
 * A message with no words and no files: the site writes the message first and puts its files on it after
 * (docs/backend.md section 11), so its file is on its way, or didn't get through. null for every other message.
 */
export function missingFile(m: Pick<Message, "body" | "files" | "deleted"> & Partial<Pick<Message, "created_at" | "notice">>, now = Date.now()): FileState | null {
  if (m.deleted || m.notice || m.body || m.files.length || !m.created_at) return null;
  return now - Date.parse(m.created_at) < FILE_WAIT_MS ? "sending" : "lost";
}

const PREFIX: Record<ChatKind, string> = { project: "p", team: "t", direct: "d", group: "g", channel: "c", broadcast: "b" };

/** "p-3", "t-1", "d-7", "g-2", "c-12", "b-4". */
export const chatKey = (kind: ChatKind, id: number): ChatKey => `${PREFIX[kind]}-${id}`;

/** The jobs that may make group chats: the monitoring officer (the client asked for her), PMs and team leaders. */
const GROUP_MAKERS: Role[] = ["monitor", "pm", "lead"];

export { canStartDirect };

/** Write in a private chat: always, except with the CEO, where you may answer only once the CEO has written. */
export const canWriteInDirect = (user: Pick<User, "role">, other: Pick<User, "role">, otherHasWritten: boolean) => canStartDirect(user, other) || otherHasWritten;

/** Who may make a group chat. */
export function canCreateGroupChat(user: Pick<User, "role">) {
  return isCeo(user) || GROUP_MAKERS.includes(user.role);
}

/**
 * Who may delete a message for everyone: in a group, the person who manages it (the client, 28 November 2026: "the one
 * that made the group chat can delete messages for all; everyone else deletes on their end only"), and the CEO, who may
 * do everything any job can (tests/unit/ceo-rule.test.ts). In a server's channel, its owner (`created_by` is the
 * server's owner there). In a broadcast channel, its owner (`created_by`). Not in project, team or private chats.
 */
export const canDeleteForEveryone = (user: Pick<User, "id" | "role">, chat: { kind: ChatKind; created_by?: number }) =>
  (chat.kind === "group" || chat.kind === "channel" || chat.kind === "broadcast") && (isCeo(user) || chat.created_by === user.id);

/**
 * Who may pin a chat's messages and unpin them (TSK-1241: "pin messages, like Discord"). In a project, team, private or
 * group chat: any of its members, like Discord's private chats and groups. In a broadcast channel: whoever posts there.
 * In a server's channel: its server's owner and admins (`manage_messages`; `created_by` is the owner there).
 */
export const canPinMessages = (user: Pick<User, "id" | "role">, chat: { kind: ChatKind; created_by?: number; admin_ids?: number[] }) => {
  if (chat.kind === "broadcast") return canPostInBroadcast(user, chat);
  return chat.kind !== "channel" || isCeo(user) || chat.created_by === user.id;
};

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

/**
 * A chat without the people whose accounts were deleted (TSK-1240): they are not members any more, so they are not in
 * its lists, its count, or the names offered after "@". Their old messages keep their name. A private chat keeps both
 * people: it is named after the other one.
 */
export function withoutDeleted(c: Conversation, deleted: ReadonlySet<number>): Conversation {
  if (c.kind === "direct" || !deleted.size) return c;
  const here = (id: number) => !deleted.has(id);
  return { ...c, member_ids: c.member_ids.filter(here), ...(c.admin_ids && { admin_ids: c.admin_ids.filter(here) }) };
}

/** The same for a server: its members, and the people of its private channels. */
export function serverWithoutDeleted(s: Server, deleted: ReadonlySet<number>): Server {
  if (!deleted.size) return s;
  const here = (id: number) => !deleted.has(id);
  return { ...s, member_ids: s.member_ids.filter(here), channels: s.channels.map((c) => ({ ...c, member_ids: c.member_ids.filter(here) })) };
}

/** The kind and id inside a key, or null for a key that isn't one. */
export function parseKey(key: ChatKey): { kind: ChatKind; id: number } | null {
  const m = /^([ptdgcb])-(\d+)$/.exec(key);
  if (!m) return null;
  const kind = (Object.keys(PREFIX) as ChatKind[]).find((k) => PREFIX[k] === m[1])!;
  return { kind, id: Number(m[2]) };
}

// The @mention rules are shared with task comments (shared/lib/mentions.ts).
export { mentionQuery, splitMentions } from "@/shared/lib/mentions";

/** A web address in a message: what was written, and where it opens (always http or https). */
// Web addresses in text: shared with the announcements (15 December 2026), so the helper lives in shared/lib.
export { splitLinks, type TextLink as MessageLink } from "@/shared/lib/links";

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

/** Whoever of this name can be written to and has no private chat with me yet. Nobody while nothing is typed. */
export function peopleToWrite(q: string, list: Conversation[], people: Map<number, User>, me: number): User[] {
  const self = people.get(me);
  if (!q.trim() || !self) return [];
  const have = new Set(list.filter((c) => c.kind === "direct").flatMap((c) => c.member_ids));
  return [...people.values()].filter((u) => u.active && !u.deleted_at && u.id !== me && !have.has(u.id) && canStartDirect(self, u) && matches(q, u.name, u.name_en));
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

/** The day a message was sent on, in this person's time zone: "2026-12-15". */
export function localDay(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A broadcast channel's posts, like Telegram: a date pill above the first post of each day. */
export function startsDay(before: { created_at: string } | undefined, m: { created_at: string }) {
  return !before || localDay(before.created_at) !== localDay(m.created_at);
}

/** Whole days between the day this was sent and today: 0 today, 1 yesterday. */
export const daysAgo = (iso: string, now = new Date()) => daysBetween(localDay(iso), localDay(now.toISOString()));

/**
 * The first of the new messages when a chat is opened, like Telegram: a line above it says so. `unread` counts the
 * others' messages; when more of them wait than are loaded, the first isn't here, and the chat opens at its end.
 */
export function firstUnread(messages: Pick<Message, "id" | "author_id" | "notice">[], unread: number, me: number): number | undefined {
  if (unread <= 0) return undefined;
  const theirs = messages.filter((m) => !m.notice && m.author_id !== me && m.id > 0);
  return theirs.at(-unread)?.id;
}

/** The chats this person put on top come first, in the order they were put there; the rest keep their order. */
export function onTop<T extends { key: string }>(list: T[], top: readonly string[]): T[] {
  if (!top.length) return list;
  const first = top.flatMap((k) => list.find((c) => c.key === k) ?? []);
  return [...first, ...list.filter((c) => !top.includes(c.key))];
}

/**
 * The private chat I already have with this person and may write in (docs/backend.md section 16): for the CEO, whom only
 * the monitor writes to first. A message in it means the CEO wrote.
 */
export const oursWith = (chats: readonly Conversation[], personId: number) => chats.find((c) => c.kind === "direct" && !!c.last_message && c.member_ids.includes(personId));

/** Whether this person may pass a message on to this chat: one they may write in. */
export function canForwardTo(me: Pick<User, "id" | "role">, c: Conversation, people: Map<number, User>) {
  if (c.kind === "broadcast") return canPostInBroadcast(me, c);
  if (c.kind !== "direct") return true;
  const other = people.get(c.member_ids.find((id) => id !== me.id) ?? me.id);
  // Nobody writes to the CEO before the CEO does, so any message in it means they did.
  return !!other && !other.deleted_at && canWriteInDirect(me, other, !!c.last_message);
}

// ───────────── Servers (docs/backend.md section 11b) ─────────────

/** Who may make a server: a team leader and every job above (PM, CEO), and the monitoring officer (Yasser, 14 December 2026). */
const SERVER_MAKERS: Role[] = ["lead", "pm", "monitor", "ceo"];
export const canCreateServer = (user: Pick<User, "role">) => SERVER_MAKERS.includes(user.role);

/** Who owns a server fully (every permission, and deleting it): its owner, and the CEO. */
export const canManageServer = (user: Pick<User, "id" | "role">, server: { owner_id: number }) => isCeo(user) || server.owner_id === user.id;

/**
 * The permissions of a server, in the order its settings show them, with what each allows (like Discord's, the few
 * that matter here). `manage_server` covers the profile, the access and the audit log.
 */
export const PERMISSIONS: { key: ServerPermission; ar: string; en: string; body_ar: string; body_en: string }[] = [
  { key: "manage_server", ar: "إدارة الخادم", en: "Manage server", body_ar: "تغيير اسم الخادم وصورته وغلافه، ومن يدخله وقواعده، وقراءة سجل التدقيق.", body_en: "Change the server's name, icon and banner, who may join and its rules, and read the audit log." },
  { key: "manage_roles", ar: "إدارة الأدوار", en: "Manage roles", body_ar: "إنشاء الأدوار وتعديلها وحذفها، ومنحها للأعضاء، وتغيير صلاحيات الجميع.", body_en: "Create, edit and delete roles, give them to members, and change @everyone's permissions." },
  { key: "manage_channels", ar: "إدارة القنوات", en: "Manage channels", body_ar: "إنشاء القنوات والفئات وتعديلها وحذفها.", body_en: "Create, edit and delete channels and categories." },
  { key: "manage_emoji", ar: "إدارة الرموز التعبيرية", en: "Manage emoji", body_ar: "رفع رموز الخادم وتسميتها وحذفها.", body_en: "Upload, rename and delete the server's emoji." },
  { key: "invite_members", ar: "دعوة الأعضاء", en: "Invite members", body_ar: "إضافة زملاء إلى الخادم، وقبول طلبات الانضمام أو رفضها.", body_en: "Add colleagues to the server, and accept or deny join requests." },
  { key: "kick_members", ar: "طرد الأعضاء", en: "Kick members", body_ar: "إخراج عضو من الخادم. يمكنه العودة إن دُعي أو طلب ذلك.", body_en: "Remove a member from the server. They can come back if invited or accepted." },
  { key: "ban_members", ar: "حظر الأعضاء", en: "Ban members", body_ar: "إخراج عضو ومنعه من العودة، ورفع الحظر.", body_en: "Remove a member and stop them coming back, and lift bans." },
  { key: "manage_messages", ar: "إدارة الرسائل", en: "Manage messages", body_ar: "حذف رسائل الآخرين للجميع وتثبيت الرسائل في قنوات الخادم.", body_en: "Delete other people's messages for everyone, and pin messages, in the server's channels." },
];
export const ALL_PERMISSIONS = PERMISSIONS.map((p) => p.key);

/** Is this role an admin role? (Its `permissions` hold "administrator"; older roles may still list other keys.) */
export const isAdminRole = (role: { permissions: readonly string[] }) => role.permissions.includes("administrator");

/**
 * Is this person one of the server's admins: a member holding an admin role? (The owner and the CEO are above them.)
 */
export function isServerAdmin(userId: number, server: { roles: { id: number; permissions: readonly string[] }[]; member_roles: Record<number, number[]> }) {
  const mine = server.member_roles[userId] ?? [];
  return server.roles.some((r) => mine.includes(r.id) && isAdminRole(r));
}

/**
 * What a person may do in a server (Yasser, 14 December 2026: "if not admin, can't remove or add people or change
 * things about the server"): everything for its owner, the CEO and its admins; nothing for anyone else. Roles that
 * are not admin roles are labels (a name, a colour, a group in the member list), and @everyone gives nothing.
 */
export function permissionsOf(
  user: Pick<User, "id" | "role">,
  server: { owner_id: number; roles: { id: number; permissions: readonly string[] }[]; member_roles: Record<number, number[]> },
): ServerPermission[] {
  if (canManageServer(user, server) || isServerAdmin(user.id, server)) return [...ALL_PERMISSIONS];
  return [];
}

/**
 * Who makes and removes admins: only the owner and the CEO. That covers turning a role into an admin role (or back),
 * changing or deleting an admin role, giving or taking one, and kicking or banning an admin.
 */
export const canAppointAdmins = canManageServer;

/** May this person do this here? (The server tells each person their permissions: `my_permissions`.) */
export const serverCan = (server: { my_permissions: ServerPermission[] }, permission: ServerPermission) => server.my_permissions.includes(permission);

/** Any of the settings beyond the profile: the settings open for these people too. */
export const canOpenServerSettings = (server: { my_permissions: ServerPermission[] }) => server.my_permissions.some((p) => p !== "manage_messages" && p !== "manage_channels");

/** The role colours (fixed: a role's colour is its own, in both themes), by name. */
export const ROLE_COLORS: Record<PresetRoleColor, string> = {
  gray: "#8a8f98",
  red: "#e0453a",
  orange: "#e67e22",
  yellow: "#d4a106",
  green: "#2e9e5b",
  teal: "#13a3a0",
  blue: "#3b82f6",
  violet: "#8b5cf6",
  pink: "#e0457d",
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Whether a value is a role colour the server accepts: a named one, or "#rrggbb". */
export const isRoleColor = (c: unknown): c is RoleColor => typeof c === "string" && (c in ROLE_COLORS || HEX.test(c));

/** The colour to draw for a role's colour: a named one's, the "#rrggbb" itself, or gray for anything else. */
export function roleColor(c: string): string {
  if (c in ROLE_COLORS) return ROLE_COLORS[c as PresetRoleColor];
  return HEX.test(c) ? c.toLowerCase() : ROLE_COLORS.gray;
}

/** A member's colour: their top role's (the first in the server's order they have), or none. */
export function memberColor(roles: { id: number; color: RoleColor }[], roleIds: number[] | undefined) {
  const top = roles.find((r) => roleIds?.includes(r.id));
  return top ? roleColor(top.color) : undefined;
}

// ───────────── A server's own emoji (docs/backend.md section 11d) ─────────────

/** How many emoji a server may have, and how big each file may be (Discord's numbers). */
export const SERVER_EMOJI = { max: 50, bytes: 256 * 1024, types: ["image/png", "image/jpeg", "image/webp", "image/gif"] } as const;

/** ":name:" in a message: a server emoji's name between colons. */
const CUSTOM = /:([\p{L}\p{N}_]{2,32}):/gu;

/**
 * An emoji's name from what is typed or from its file's name, the way Discord makes them: no extension, spaces and
 * dashes become "_", only letters (any language), digits and "_", 2 to 32 long ("Thumbs up.png" → "Thumbs_up").
 * Empty when nothing usable is left.
 */
export function emojiName(raw: string) {
  const name = raw
    .trim()
    .replace(/\.(png|jpe?g|webp|gif)$/i, "")
    .replace(/[\s-]+/g, "_")
    .replace(/[^\p{L}\p{N}_]/gu, "")
    .slice(0, 32);
  return name.length >= 2 ? name : "";
}

/** Text cut into plain parts and the server's emoji (":lgtm:" only when the server has "lgtm"). */
export function splitCustomEmoji(text: string, names: { has: (name: string) => boolean }): { text?: string; name?: string }[] {
  const out: { text?: string; name?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(CUSTOM)) {
    if (!names.has(m[1])) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push({ name: m[1] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Like onlyEmoji, counting the server's emoji too: one to three of them (any mix), nothing else. */
export function onlyEmojiWith(body: string, names: { has: (name: string) => boolean }) {
  let custom = 0;
  const rest = body.replace(CUSTOM, (all, name: string) => (names.has(name) ? (custom++, "") : all));
  if (!custom) return onlyEmoji(body);
  const t = rest.replace(/\s/g, "");
  const others = t ? (onlyEmoji(t) ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)].length : Infinity) : 0;
  return custom + others <= 3;
}

/** What is typed after ":" right before the cursor ("thumbs" in "ok :thumbs"), for the suggestions; null when none. */
export function emojiQuery(text: string, cursor: number | null) {
  const m = /(?:^|\s):([\p{L}\p{N}_]{1,32})$/u.exec(text.slice(0, cursor ?? text.length));
  return m ? m[1] : null;
}

/** The server's emoji whose names have what is typed, the ones starting with it first; at most 8. */
export function emojiChoices<E extends { name: string }>(list: E[], query: string | null) {
  if (query === null) return [];
  const q = query.toLowerCase();
  return list
    .filter((e) => e.name.toLowerCase().includes(q))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)))
    .slice(0, 8);
}

/** A reaction with a server emoji is written ":name:". */
export const customReaction = (s: string) => /^:([\p{L}\p{N}_]{2,32}):$/u.exec(s)?.[1];

/** Server and channel name lengths (the server refuses longer ones too). */
export const SERVER_LIMITS = { name: 100, channel: 100, category: 100, topic: 1024, role: 100, rule: 300, rules: 10, reason: 512 } as const;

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

/**
 * Who has seen a message and who hasn't yet (a special member's own messages, section 11e): a member has seen it when
 * the last message they read is this one or a newer one. Members who joined later are counted too, like WhatsApp groups.
 */
export function seenBy(reads: { user_id: number; last_id: number }[], messageId: number) {
  const seen: number[] = [];
  const waiting: number[] = [];
  for (const r of reads) (r.last_id >= messageId ? seen : waiting).push(r.user_id);
  return { seen, waiting };
}

// ───────────── Broadcast channels (docs/backend.md section 11f) ─────────────

/**
 * A broadcast channel (Yasser, 14 December 2026: "a channel, not just a server"), like Telegram's: its owner, and the
 * admins the owner picks, post; everyone who joins reads and reacts only (no writing, replies or files). Its name is as
 * long as a group's at most; its description at most `description` letters.
 */
export const BROADCAST_LIMITS = { name: CHAT_LIMITS.groupName, description: 300, members: 500 } as const;

/** Who may find and join broadcast channels: anyone signed in except the system admin (they manage accounts). */
export const canUseBroadcasts = (user: Pick<User, "role">) => user.role !== "admin";

/** Who may make one: whoever uses them, except the view-only employee (the server refuses it, 22 December 2026). */
export const canCreateBroadcast = (user: Pick<User, "role">) => canUseBroadcasts(user) && !isViewer(user);

/**
 * Who posts in a broadcast channel: its owner (`created_by`), the admins the owner picked, and the CEO, who may do
 * everything any job can (tests/unit/ceo-rule.test.ts). Everyone else there reads and reacts.
 */
export const canPostInBroadcast = (user: Pick<User, "id" | "role">, channel: { created_by?: number; admin_ids?: number[] }) =>
  isCeo(user) || channel.created_by === user.id || (channel.admin_ids ?? []).includes(user.id);

/** Who renames a broadcast channel, changes its description and admins, and deletes it: its owner, and the CEO. */
export const canManageBroadcast = (user: Pick<User, "id" | "role">, channel: { created_by?: number }) => isCeo(user) || channel.created_by === user.id;

/** A broadcast channel's admins as they may be saved: members only, each once, never its owner (who always posts). */
export const keepBroadcastAdmins = (ids: number[] | undefined, members: number[], owner: number) => [...new Set(ids ?? [])].filter((id) => id !== owner && members.includes(id));

/** The audit log's kinds of change (its filter chips), in the order they show. */
export const AUDIT_KINDS = ["server", "channels", "roles", "emoji", "members", "moderation"] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number];

/** Which kind a line of the audit log is. */
export function auditKind(action: ServerAuditAction): AuditKind {
  if (action === "server_updated" || action === "icon_changed" || action === "access_changed") return "server";
  if (action.startsWith("category_") || action.startsWith("channel_")) return "channels";
  if (action.startsWith("role_") || action === "roles_reordered" || action === "member_roles_changed") return "roles";
  if (action.startsWith("emoji_")) return "emoji";
  if (action === "member_kicked" || action === "member_banned" || action === "member_unbanned") return "moderation";
  return "members";
}

/** How a line reads at a glance: something taken away, something added, or a change. */
export function auditTone(action: ServerAuditAction): "danger" | "success" | "neutral" {
  if (/_deleted$|_kicked$|_banned$|_denied$|_left$/.test(action)) return "danger";
  if (/_created$|_added$|_joined$|_approved$|_unbanned$/.test(action)) return "success";
  return "neutral";
}

export interface AuditFilter {
  kind?: AuditKind;
  /** Who did it. */
  actor?: number;
  /** Who it was done to. */
  about?: number;
  /** Only lines from this many days back (1 = the last 24 hours). */
  days?: number;
  /** Words to find in the line as it reads (in the shown language). */
  q?: string;
}

/** The lines that pass the filter, newest first as they came. `read` gives a line's words, for the search. */
export function filterAudit<E extends { action: ServerAuditAction; actor_id: number; user_id?: number; at: string }>(entries: E[], f: AuditFilter, read: (e: E) => string, now = new Date()) {
  const since = f.days ? now.getTime() - f.days * 86_400_000 : -Infinity;
  const q = f.q?.trim().toLowerCase();
  return entries.filter(
    (e) =>
      (!f.kind || auditKind(e.action) === f.kind) &&
      (f.actor === undefined || e.actor_id === f.actor) &&
      (f.about === undefined || e.user_id === f.about) &&
      new Date(e.at).getTime() >= since &&
      (!q || read(e).toLowerCase().includes(q)),
  );
}
