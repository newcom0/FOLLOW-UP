// The demo backend for the chat, with the rules the real server must keep (docs/backend.md, section 11).
// Only the demo build loads it (see ./api.ts).
import { channelPeople, chatMembers, chatPosters } from "@/mock/chat";
import { EDIT_WINDOW_MINUTES, withinEditWindow } from "@/shared/lib/edit-window";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, filesGetThrough, invalid, msg, nowIso, wait } from "@/mock/helpers";
import { notify } from "@/mock/notify";
import { specialOf } from "@/mock/special";
import { requireAction, requireFeature } from "@/mock/site";
import { ApiError, NETWORK_ERROR } from "@/shared/api";
import type { User } from "@/shared/api/types";
import type { ChatApi } from "./api";
import { isImage } from "@/features/attachments";
import { BROADCAST_LIMITS as B, canCreateBroadcast, canManageBroadcast, canUseBroadcasts, keepBroadcastAdmins } from "./rules";
import { canAppointAdmins, isAdminRole, isServerAdmin, canCreateServer, canManageServer, channelName, customReaction, emojiName, permissionsOf, isRoleColor, SERVER_EMOJI, SERVER_LIMITS as S } from "./rules";
import { CHAT_LIMITS as L, isMuted, muteUntil, canCreateGroupChat, canDeleteForEveryone, canManageGroupChat, canPinMessages, chatKey, isOneEmoji, mayJoinGroup, parseKey, canStartDirect, canWriteInDirect, splitLinks } from "./rules";
import { isServerBanner } from "./servers";
import type { Channel, ChatKey, ChatRead, Conversation, Message, RoleColor, Server, ServerAccess, ServerAuditAction, ServerBanner, ServerEmoji, ServerPermission, ServerRole, RolePower, Shared } from "./types";
import { DEMO_GIFS } from "./gifs-demo";
import { viewOnlyError } from "@/shared/api/errors";
import { matches } from "@/shared/lib/utils";

/** The chat's members, if this person is one of them. Not a member answers like a chat that doesn't exist. */
function membersFor(user: User, key: ChatKey) {
  const members = chatMembers(key);
  if (!members || !members.includes(user.id)) return fail(404, "NOT_FOUND", "لم يُعثر على المحادثة.", "Chat not found.");
  return members;
}

/** A stored message with its files joined in. */
const withFiles = (m: Omit<Message, "files">): Message => ({
  ...m,
  files: getDb().attachments.filter((a) => a.owner_type === "message" && a.owner_id === m.id),
});

/** The messages of a chat this person sees: not the ones they deleted for themself. */
function visible(key: ChatKey, userId: number) {
  const db = getDb();
  const hidden = new Set(db.chat_hidden.filter((h) => h.user_id === userId).map((h) => h.message_id));
  return db.messages.filter((m) => m.chat === key && !hidden.has(m.id));
}

/** The messages of a chat that count: not the lines the server adds ("Ahmed pinned a message"). */
const written = (list: Omit<Message, "files">[]) => list.filter((m) => !m.notice);

/** This person may write in this chat: a member of it, who may post there, and not to the CEO before the CEO wrote. */
function mayWrite(user: User, key: ChatKey) {
  requireFeature(user, "chat");
  const members = membersFor(user, key);
  // A broadcast channel: only its owner and admins post (with replies, files and voice notes); the others react.
  requirePoster(user, key);
  // An employee answers the CEO in a private chat only once the CEO has written there (they send requests instead).
  if (key.startsWith("d-")) {
    const other = getDb().users.find((u) => u.id !== user.id && members.includes(u.id));
    const otherHasWritten = !!other && getDb().messages.some((m) => m.chat === key && m.author_id === other.id);
    if (other && !canWriteInDirect(user, other, otherHasWritten)) {
      return fail(403, "FORBIDDEN", "لا تُبدأ محادثة مع المدير التنفيذي: أرسل طلباً من صفحة «طلباتي»، أو انتظر حتى يكتب إليك.", "You can't start a chat with the CEO: send a request from My requests, or wait until the CEO writes to you.");
    }
  }
  return members;
}

/** This person has read everything in the chat up to this message. */
function readUpTo(key: ChatKey, userId: number, lastId: number) {
  const db = getDb();
  db.chat_reads = db.chat_reads.filter((r) => !(r.chat === key && r.user_id === userId));
  db.chat_reads.push({ chat: key, user_id: userId, last_id: lastId });
}

/** A chat's pinned messages this person sees, the last pinned first (section 11g). */
const pinnedIn = (key: ChatKey, userId: number) =>
  visible(key, userId)
    .filter((m) => m.pinned)
    .sort((a, b) => b.pinned!.at.localeCompare(a.pinned!.at) || b.id - a.id);

/** A message this person may pin or unpin. */
function pinnable(user: User, id: number) {
  requireFeature(user, "chat");
  const m = messageFor(user, id);
  if (m.deleted || m.notice) invalid("message", "لا تُثبَّت هذه الرسالة.", "This message can't be pinned.");
  const { kind, id: chatId } = parseKey(m.chat)!;
  const channel = kind === "channel" ? getDb().channels.find((c) => c.id === chatId) : undefined;
  const server = channel && getDb().servers.find((x) => x.id === channel.server_id);
  const broadcast = kind === "broadcast" ? getDb().broadcasts.find((b) => b.id === chatId) : undefined;
  const allowed = server ? permissionsIn(user, server).includes("manage_messages") : canPinMessages(user, { kind, created_by: broadcast?.owner_id, admin_ids: broadcast?.admin_ids });
  if (!allowed) fail(403, "FORBIDDEN", "لا يثبّت الرسائل هنا إلا المشرفون.", "Only admins pin messages here.");
  return m;
}

/** A message of a chat this person is in (404 otherwise, like a chat that doesn't exist). */
function messageFor(user: User, id: number) {
  const m = getDb().messages.find((x) => x.id === id);
  if (!m || !chatMembers(m.chat)?.includes(user.id)) return fail(404, "NOT_FOUND", "لم يُعثر على الرسالة.", "Message not found.");
  return m;
}

function conversation(key: ChatKey, userId: number): Conversation {
  const db = getDb();
  const { kind, id } = parseKey(key)!;
  const members = chatMembers(key)!;
  const messages = visible(key, userId);
  const lastRead = db.chat_reads.find((r) => r.chat === key && r.user_id === userId)?.last_id ?? 0;
  const last = written(messages).at(-1);
  let title = "";
  let title_en: string | undefined;
  let created_by: number | undefined;
  let broadcast: { description?: string; admin_ids: number[] } | undefined;
  if (kind === "project") {
    const p = db.projects.find((x) => x.id === id)!;
    title = p.name;
    title_en = p.name_en;
  } else if (kind === "team") {
    const t = db.teams.find((x) => x.id === id)!;
    title = t.name;
    title_en = t.name_en;
  } else if (kind === "group") {
    const g = db.groups.find((x) => x.id === id)!;
    title = g.name;
    created_by = g.created_by;
  } else if (kind === "channel") {
    const c = db.channels.find((x) => x.id === id)!;
    title = c.name;
    // A channel's messages are deleted for everyone by its server's owner (and the CEO).
    created_by = db.servers.find((x) => x.id === c.server_id)?.owner_id;
  } else if (kind === "broadcast") {
    const b = db.broadcasts.find((x) => x.id === id)!;
    title = b.name;
    created_by = b.owner_id;
    broadcast = { description: b.description, admin_ids: b.admin_ids };
  }
  const mute = db.chat_mutes.find((x) => x.chat === key && x.user_id === userId);
  const muted = mute && isMuted({ muted: { until: mute.until } }) ? { until: mute.until } : undefined;
  return {
    key,
    kind,
    title,
    title_en,
    member_ids: members,
    created_by,
    ...broadcast,
    muted,
    last_message: last && withFiles(last),
    unread: written(messages).filter((m) => m.id > lastRead && m.author_id !== userId).length,
    pins: messages.filter((m) => m.pinned).length,
    can: ["forward", "search"],
  };
}

// ───────────── Servers (docs/backend.md section 11b) ─────────────

type StoredServer = ReturnType<typeof getDb>["servers"][number];

/** A server this person can open: they are in it, or they are the CEO. Otherwise like a server that doesn't exist. */
function serverFor(user: User, id: number) {
  const server = getDb().servers.find((x) => x.id === id);
  if (!server || !(server.member_ids.includes(user.id) || user.role === "ceo")) return fail(404, "NOT_FOUND", "لم يُعثر على الخادم.", "Server not found.");
  return server;
}

/** What this person may do in this server (section 11c): all for its owner and the CEO, else @everyone's and their roles'. */
function permissionsIn(user: User, server: StoredServer) {
  const roles = getDb().server_roles.filter((r) => r.server_id === server.id);
  return permissionsOf(user, { ...server, roles });
}

const PERMISSION_WORDS: Record<ServerPermission, [string, string]> = {
  manage_server: ["إدارة الخادم", "Manage server"],
  manage_roles: ["إدارة الأدوار", "Manage roles"],
  manage_channels: ["إدارة القنوات", "Manage channels"],
  manage_emoji: ["إدارة الرموز التعبيرية", "Manage emoji"],
  invite_members: ["دعوة الأعضاء", "Invite members"],
  kick_members: ["طرد الأعضاء", "Kick members"],
  ban_members: ["حظر الأعضاء", "Ban members"],
  manage_messages: ["إدارة الرسائل", "Manage messages"],
};

/**
 * A server this person may change in this way: with the permission (a role's or @everyone's), or, with none named,
 * only its owner or the CEO (deleting it).
 */
function managedServer(user: User, id: number, permission?: ServerPermission) {
  const server = serverFor(user, id);
  if (permission ? !permissionsIn(user, server).includes(permission) : !canManageServer(user, server)) {
    if (!permission) return fail(403, "FORBIDDEN", "لا يحذف الخادم إلا صاحبه أو المدير التنفيذي.", "Only the server's owner or the CEO deletes it.");
    const [ar, en] = PERMISSION_WORDS[permission];
    return fail(403, "FORBIDDEN", `يحتاج هذا إلى صلاحية «${ar}» في هذا الخادم.`, `This needs the "${en}" permission in this server.`);
  }
  return server;
}

/** A line in the server's audit log. */
function log(server: StoredServer, actor: User, action: ServerAuditAction, more: { target?: string; user_id?: number } = {}) {
  const db = getDb();
  db.server_audit.push({ id: ++db.seq.server_audit, server_id: server.id, actor_id: actor.id, action, ...more, at: nowIso() });
}

const rolesOf = (serverId: number) => getDb().server_roles.filter((r) => r.server_id === serverId).sort((a, b) => a.position - b.position);
const roleView = (r: ReturnType<typeof rolesOf>[number]): ServerRole => ({ id: r.id, name: r.name, color: r.color, permissions: powersOf(r.permissions) });

/** A role's powers as stored: only "administrator" counts (older roles' other keys are dropped). */
const powersOf = (list: readonly string[] | undefined): RolePower[] => (list?.includes("administrator") ? ["administrator"] : []);

/** Making, changing or removing admins is the owner's and the CEO's (403 for an admin, who can't make more admins). */
function mustAppoint(user: User, server: StoredServer) {
  if (!canAppointAdmins(user, server))
    fail(403, "FORBIDDEN", "صاحب الخادم والمدير التنفيذي فقط يعيّنان المشرفين أو يزيلونهم.", "Only the server's owner and the CEO make or remove admins.");
}

/** Is this member an admin of the server (an admin role)? */
const adminHere = (server: StoredServer, userId: number) => isServerAdmin(userId, { roles: rolesOf(server.id), member_roles: server.member_roles });

/** Take a person out of a server: its members, its private channels, their roles. */
function removeFromServer(server: StoredServer, userId: number) {
  server.member_ids = server.member_ids.filter((x) => x !== userId);
  delete server.member_roles[userId];
  delete server.joined[userId];
  getDb().channels.filter((c) => c.server_id === server.id).forEach((c) => (c.member_ids = c.member_ids.filter((x) => x !== userId)));
}

function addToServer(server: StoredServer, userId: number) {
  if (server.member_ids.includes(userId)) return;
  server.member_ids.push(userId);
  server.joined[userId] = nowIso();
  const db = getDb();
  db.server_requests = db.server_requests.filter((r) => !(r.server_id === server.id && r.user_id === userId));
}

const isBanned = (serverId: number, userId: number) => getDb().server_bans.some((b) => b.server_id === serverId && b.user_id === userId);
const ACCESS: ServerAccess[] = ["invite", "apply", "open"];

function channelView(c: ReturnType<typeof getDb>["channels"][number], userId: number): Channel {
  const key = chatKey("channel", c.id);
  const lastRead = getDb().chat_reads.find((r) => r.chat === key && r.user_id === userId)?.last_id ?? 0;
  return {
    id: c.id,
    server_id: c.server_id,
    category_id: c.category_id,
    name: c.name,
    kind: c.kind,
    topic: c.topic,
    private: c.private,
    member_ids: c.private ? c.member_ids : [],
    key,
    unread: written(visible(key, userId)).filter((m) => m.id > lastRead && m.author_id !== userId).length,
    pins: pinnedIn(key, userId).length,
    can: ["forward", "search"],
  };
}

/** The server as this person sees it: its categories in order, and the channels they may read, in order. */
function serverView(server: StoredServer, user: User): Server {
  const db = getDb();
  const mine = permissionsIn(user, server);
  const categories = db.server_categories.filter((c) => c.server_id === server.id).sort((a, b) => a.position - b.position);
  const order = new Map(categories.map((c, i) => [c.id, i]));
  const channels = db.channels
    .filter((c) => c.server_id === server.id && channelPeople(c, server, db.users).includes(user.id))
    .sort((a, b) => (a.category_id === null ? -1 : order.get(a.category_id)!) - (b.category_id === null ? -1 : order.get(b.category_id)!) || a.position - b.position);
  return {
    id: server.id,
    name: server.name,
    icon_url: server.icon_url,
    banner: server.banner,
    owner_id: server.owner_id,
    member_ids: server.member_ids,
    created_at: server.created_at,
    categories: categories.map((c) => ({ id: c.id, name: c.name })),
    channels: channels.map((c) => channelView(c, user.id)),
    access: server.access,
    rules: server.rules,
    roles: rolesOf(server.id).map(roleView),
    everyone: [],
    my_permissions: mine,
    member_roles: server.member_roles,
    requests: mine.includes("invite_members") ? db.server_requests.filter((r) => r.server_id === server.id).length : 0,
    emoji: emojiOf(server.id),
  };
}

// ───── Section 11d: a server's own emoji ─────
const emojiOf = (serverId: number): ServerEmoji[] =>
  getDb()
    .server_emoji.filter((e) => e.server_id === serverId)
    .map((e) => ({ id: e.id, name: e.name, url: e.url, by: e.by, at: e.at }));

/** A usable, free name for an emoji, or a 422 that says why not. */
function checkEmojiName(serverId: number, raw: string, except?: number) {
  const name = emojiName(raw);
  if (!name || name !== raw.trim())
    invalid("name", "الاسم من حرفين إلى 32: حروف وأرقام و _ فقط.", "The name is 2 to 32 letters, digits or _ only.");
  if (getDb().server_emoji.some((e) => e.server_id === serverId && e.id !== except && e.name.toLowerCase() === name.toLowerCase()))
    invalid("name", "في الخادم رمز بهذا الاسم.", "The server already has an emoji with this name.");
  return name;
}

function managedEmoji(user: User, id: number) {
  const emoji = getDb().server_emoji.find((e) => e.id === id);
  if (!emoji) return fail(404, "NOT_FOUND", "لم يُعثر على الرمز.", "Emoji not found.");
  return { emoji, server: managedServer(user, emoji.server_id, "manage_emoji") };
}

function checkServerName(field: string, raw: string, max: number) {
  const name = raw.trim();
  if (!name) invalid(field, "اكتب الاسم.", "Write the name.");
  if (name.length > max) invalid(field, `الاسم أطول من ${max} حرفاً.`, `The name is longer than ${max} characters.`);
  return name;
}

function checkChannelName(raw: string) {
  const name = channelName(raw);
  if (!name) invalid("name", "اكتب اسم القناة بحروف أو أرقام.", "Write the channel's name with letters or digits.");
  return name;
}

/** A channel this person may change: with "manage channels" in its server. */
function managedChannel(user: User, id: number) {
  const channel = getDb().channels.find((c) => c.id === id);
  if (!channel) return fail(404, "NOT_FOUND", "لم يُعثر على القناة.", "Channel not found.");
  const server = managedServer(user, channel.server_id, "manage_channels");
  return { channel, server };
}

/** Only people of the server can be in its private channels. */
const keepServerPeople = (server: StoredServer, ids: number[] | undefined) => [...new Set(ids ?? [])].filter((id) => server.member_ids.includes(id) && id !== server.owner_id);

export const chatMock: ChatApi = {
  async conversations() {
    const user = currentUser();
    requireFeature(user, "chat");
    const db = getDb();
    const keys = [
      ...db.projects.map((p) => chatKey("project", p.id)),
      ...db.teams.map((t) => chatKey("team", t.id)),
      ...db.directs.map((d) => chatKey("direct", d.id)),
      ...db.groups.map((g) => chatKey("group", g.id)),
      ...db.broadcasts.map((b) => chatKey("broadcast", b.id)),
    ].filter((k) => chatMembers(k)?.includes(user.id));
    const list = keys.map((k) => conversation(k, user.id));
    // The chat with the newest message first; chats with no message yet at the end.
    list.sort((a, b) => (b.last_message?.created_at ?? "").localeCompare(a.last_message?.created_at ?? ""));
    return wait(list);
  },

  async messages(key, page) {
    const user = currentUser();
    membersFor(user, key);
    let list = visible(key, user.id);
    // A page: the messages older than `before`, then the newest `limit` of those (still oldest first).
    if (page?.before) list = list.filter((m) => m.id < page.before!);
    if (page?.limit) list = list.slice(-Math.max(1, Math.min(page.limit, 100)));
    return wait(list.map(withFiles));
  },

  async send(key, input) {
    // "p3.mock.offline": the demo acts like a lost connection, so a test can see what a failed send looks like.
    if (globalThis.localStorage?.getItem("p3.mock.offline")) {
      await wait(null);
      throw new ApiError(NETWORK_ERROR, "", undefined, "NETWORK");
    }
    const user = currentUser();
    const members = mayWrite(user, key);
    const body = input.body.trim();
    if (body.length > L.body) invalid("body", "الرسالة أطول من المسموح.", "The message is too long.");
    // An empty text is allowed only for a message that will carry a file (the page sends the file right after).
    const db = getDb();
    if (input.reply_to !== undefined && !db.messages.some((m) => m.id === input.reply_to && m.chat === key)) {
      invalid("reply_to", "الرسالة التي تردّ عليها ليست في هذه المحادثة.", "The message you answer isn't in this chat.");
    }
    // Only members can be mentioned: nobody outside the chat learns what was said in it.
    const mentions = [...new Set(input.mentions ?? [])].filter((id) => members.includes(id) && id !== user.id && !db.users.find((u) => u.id === id)?.deleted_at);
    const message = { id: ++db.seq.message, chat: key, author_id: user.id, body, reply_to: input.reply_to, mentions, created_at: nowIso() };
    db.messages.push(message);
    // The writer has read their own message.
    readUpTo(key, user.id, message.id);
    // The brief: a person called by name gets a direct notification.
    notify(mentions, "chat_mention", { actor_id: user.id, chat_key: key, data: { note: body.slice(0, 120) } });
    commit({ chat: true });
    return wait(withFiles(message));
  },

  async markRead(key) {
    const user = currentUser();
    membersFor(user, key);
    const db = getDb();
    const lastId = db.messages.filter((m) => m.chat === key).at(-1)?.id ?? 0;
    const read = db.chat_reads.find((r) => r.chat === key && r.user_id === user.id);
    // Save only when something new was read, so opening a chat doesn't refresh every screen each time.
    if (!read || read.last_id < lastId) {
      db.chat_reads = db.chat_reads.filter((r) => r !== read);
      db.chat_reads.push({ chat: key, user_id: user.id, last_id: lastId });
      commit({ own: true });
    }
    return wait(undefined);
  },

  async startDirect(userId) {
    const user = currentUser();
    requireFeature(user, "chat");
    const db = getDb();
    const other = db.users.find((u) => u.id === userId && u.active);
    if (!other || other.id === user.id) return invalid("user_id", "اختر زميلاً آخر.", "Choose another person.");
    if (!canStartDirect(user, other)) return fail(403, "FORBIDDEN", "لا تُبدأ محادثة مع المدير التنفيذي: أرسل طلباً من صفحة «طلباتي»، أو انتظر حتى يكتب إليك.", "You can't start a chat with the CEO: send a request from My requests, or wait until the CEO writes to you.");
    // One private chat per pair of people: open the existing one if there is.
    let direct = db.directs.find((d) => d.member_ids.includes(user.id) && d.member_ids.includes(userId));
    if (!direct) {
      direct = { id: ++db.seq.direct, member_ids: [user.id, userId] };
      db.directs.push(direct);
      commit({ chat: true });
    }
    return wait(conversation(chatKey("direct", direct.id), user.id));
  },

  async createGroup(input) {
    const user = currentUser();
    requireFeature(user, "chat");
    requireFeature(user, "group_chats");
    if (!canCreateGroupChat(user)) fail(403, "FORBIDDEN", "لا يمكنك إنشاء مجموعة محادثة.", "You can't create a group chat.");
    requireAction(user, "create_group_chat");
    const name = checkName(input.name);
    const others = checkPeople(input.member_ids, user.id);
    const db = getDb();
    const group = { id: ++db.seq.group, name, created_by: user.id, member_ids: [user.id, ...others], created_at: nowIso() };
    db.groups.push(group);
    commit({ chat: true });
    return wait(conversation(chatKey("group", group.id), user.id));
  },

  async updateGroup(key, change) {
    const user = currentUser();
    const group = groupFor(user, key);
    if (!canManageGroupChat(user, group)) fail(403, "FORBIDDEN", "لا يغيّر المجموعة إلا من يديرها.", "Only the person who manages the group can change it.");
    const name = change.name === undefined ? group.name : checkName(change.name);
    // The manager always stays in; the others are checked like a new group's.
    const others = change.member_ids === undefined ? undefined : checkPeople(change.member_ids, group.created_by);
    group.name = name;
    if (others) group.member_ids = [group.created_by, ...others];
    commit({ chat: true });
    return wait(conversation(key, user.id));
  },

  async react(messageId, emoji) {
    const user = currentUser();
    requireFeature(user, "chat");
    const m = messageFor(user, messageId);
    if (m.deleted || m.notice) invalid("emoji", "لا يُتفاعل مع رسالة محذوفة.", "You can't react to a deleted message.");
    // A server's own emoji (":name:") only in that server's channels, and only while the server has it.
    const custom = emoji === null ? undefined : customReaction(emoji);
    if (custom !== undefined) {
      const { kind, id } = parseKey(m.chat)!;
      const serverId = kind === "channel" ? getDb().channels.find((c) => c.id === id)?.server_id : undefined;
      if (!getDb().server_emoji.some((e) => e.server_id === serverId && e.name === custom)) invalid("emoji", "هذا الرمز غير موجود في الخادم.", "This server has no such emoji.");
    } else if (emoji !== null && !isOneEmoji(emoji)) invalid("emoji", "اختر رمزاً تعبيرياً واحداً.", "Choose one emoji.");
    // One reaction per person: theirs is taken away first, then the new one (if any) is added.
    const rest = (m.reactions ?? []).map((x) => ({ ...x, user_ids: x.user_ids.filter((id) => id !== user.id) })).filter((x) => x.user_ids.length);
    if (emoji) {
      const same = rest.find((x) => x.emoji === emoji);
      if (same) same.user_ids.push(user.id);
      else rest.push({ emoji, user_ids: [user.id] });
    }
    m.reactions = rest.length ? rest : undefined;
    commit({ chat: true });
    return wait(withFiles(m));
  },

  async hideMessage(messageId) {
    const user = currentUser();
    const m = messageFor(user, messageId);
    const db = getDb();
    if (!db.chat_hidden.some((h) => h.user_id === user.id && h.message_id === m.id)) db.chat_hidden.push({ user_id: user.id, message_id: m.id });
    commit({ own: true });
    return wait(undefined);
  },

  async deleteMessage(messageId) {
    const user = currentUser();
    const m = messageFor(user, messageId);
    const parsed = parseKey(m.chat);
    const group = parsed?.kind === "group" ? getDb().groups.find((g) => g.id === parsed.id) : undefined;
    const channel = parsed?.kind === "channel" ? getDb().channels.find((c) => c.id === parsed.id) : undefined;
    const server = channel && getDb().servers.find((x) => x.id === channel.server_id);
    const broadcast = parsed?.kind === "broadcast" ? getDb().broadcasts.find((b) => b.id === parsed.id) : undefined;
    // In a broadcast channel: its owner and the CEO.
    const mayInBroadcast = !!broadcast && canManageBroadcast(user, { created_by: broadcast.owner_id });
    // In a channel: its server's owner, the CEO, and the roles with "manage messages". Anywhere: its writer, within the
    // hour after sending it (14 December 2026).
    const mayInChannel = !!server && permissionsIn(user, server).includes("manage_messages");
    const ownInHour = m.author_id === user.id && !m.deleted && withinEditWindow(m.created_at);
    if (!ownInHour && !mayInBroadcast && (!(group || channel) || !(mayInChannel || canDeleteForEveryone(user, { kind: "group", created_by: group?.created_by })))) {
      return fail(403, "FORBIDDEN", "لا يحذف الرسالة للجميع إلا مدير المجموعة أو صاحب الخادم أو صاحب قناة البث أو المدير التنفيذي. يمكنك حذفها عندك فقط.", "Only the group's manager, the server's or broadcast channel's owner, or the CEO deletes a message for everyone. You can delete it for yourself.");
    }
    // It stays in place as "deleted": its text, mentions, reactions, files and pin go.
    const db = getDb();
    Object.assign(m, { body: "", mentions: [], reactions: undefined, pinned: undefined, deleted: true });
    db.attachments = db.attachments.filter((a) => !(a.owner_type === "message" && a.owner_id === m.id));
    commit({ chat: true });
    return wait(withFiles(m));
  },

  async editMessage(messageId, body) {
    const user = currentUser();
    const m = messageFor(user, messageId);
    if (m.author_id !== user.id || m.deleted) return fail(403, "FORBIDDEN", "يعدّل الرسالة كاتبها فقط.", "Only its writer edits a message.");
    requirePoster(user, m.chat);
    if (m.forwarded) return fail(403, "FORBIDDEN", "الرسالة المحوّلة لا تُعدَّل.", "A forwarded message can't be edited.");
    if (!withinEditWindow(m.created_at)) return fail(403, "FORBIDDEN", `مضت أكثر من ${EDIT_WINDOW_MINUTES} دقيقة على إرسالها: لم يعد يمكن تعديلها.`, `More than ${EDIT_WINDOW_MINUTES} minutes have passed: it can't be edited any more.`);
    const text = body.trim();
    if (!text) return invalid("body", "اكتب نص الرسالة.", "Write the message.");
    if (text.length > L.body) return invalid("body", "الرسالة أطول من المسموح.", "The message is too long.");
    Object.assign(m, { body: text, edited_at: nowIso() });
    commit({ chat: true });
    return wait(withFiles(m));
  },

  async reads(key) {
    const user = currentUser();
    const members = membersFor(user, key);
    // The server decides who may see it: a special member only (shared/lib/special.ts).
    if (!specialOf(user)) fail(403, "FORBIDDEN", "معرفة من قرأ الرسائل للأعضاء المميّزين فقط.", "Seeing who read the messages is for special members only.");
    const db = getDb();
    // A channel counts the server's own members (the member list): the CEO may read every channel without being one.
    const { kind, id: chatId } = parseKey(key)!;
    const server = kind === "channel" ? db.servers.find((x) => x.id === db.channels.find((c) => c.id === chatId)?.server_id) : undefined;
    const reads: ChatRead[] = members
      .filter((id) => id !== user.id && (!server || server.member_ids.includes(id) || id === server.owner_id))
      .filter((id) => kind === "direct" || !db.users.find((u) => u.id === id)?.deleted_at)
      .map((id) => ({ user_id: id, last_id: db.chat_reads.find((x) => x.chat === key && x.user_id === id)?.last_id ?? 0 }));
    return wait(reads);
  },

  async search(key, q) {
    const user = currentUser();
    membersFor(user, key);
    if (!q.trim()) return wait([]);
    const found = written(visible(key, user.id))
      .filter((m) => !m.deleted)
      .map(withFiles)
      .filter((m) => matches(q, m.body, ...m.files.filter((f) => !f.voice).map((f) => f.name)));
    return wait(found.reverse().slice(0, 100));
  },

  async forward(messageIds, to) {
    const user = currentUser();
    mayWrite(user, to);
    const ids = [...new Set(messageIds)].sort((a, b) => a - b);
    if (!ids.length || ids.length > L.forward) return invalid("message_ids", `اختر من رسالة واحدة إلى ${L.forward}.`, `Choose from 1 to ${L.forward} messages.`);
    const db = getDb();
    // Every one is checked before any is copied: all of them go, or none.
    const list = ids.map((id) => {
      const m = messageFor(user, id);
      if (m.deleted || m.notice) return invalid("message_ids", "لا تُحوَّل هذه الرسالة.", "This message can't be forwarded.");
      return m;
    });
    const made = list.map((m) => {
      const copy = { id: ++db.seq.message, chat: to, author_id: user.id, body: m.body, mentions: [], created_at: nowIso(), forwarded: { author_id: m.forwarded?.author_id ?? m.author_id } };
      db.messages.push(copy);
      for (const f of db.attachments.filter((a) => a.owner_type === "message" && a.owner_id === m.id)) {
        db.attachments.push({ ...f, id: ++db.seq.attachment, owner_id: copy.id, uploaded_by: user.id, at: nowIso() });
      }
      return copy;
    });
    readUpTo(to, user.id, made.at(-1)!.id);
    commit({ chat: true });
    return wait(made.map(withFiles));
  },

  async pins(key) {
    const user = currentUser();
    membersFor(user, key);
    return wait(pinnedIn(key, user.id).map(withFiles));
  },

  async pin(messageId) {
    const user = currentUser();
    const m = pinnable(user, messageId);
    // Pinned already: nothing changes, and no second line in the chat.
    if (m.pinned) return wait(withFiles(m));
    const db = getDb();
    if (db.messages.filter((x) => x.chat === m.chat && x.pinned).length >= L.pins)
      invalid("message", `في المحادثة ${L.pins} رسالة مثبّتة، وهو الحد الأقصى. ألغِ تثبيت واحدة أولاً.`, `This chat already has ${L.pins} pinned messages, the most it can have. Unpin one first.`);
    m.pinned = { by: user.id, at: nowIso() };
    db.messages.push({ id: ++db.seq.message, chat: m.chat, author_id: user.id, body: "", mentions: [], created_at: nowIso(), notice: { kind: "pin", message_id: m.id } });
    commit({ chat: true });
    return wait(withFiles(m));
  },

  async unpin(messageId) {
    const user = currentUser();
    const m = pinnable(user, messageId);
    m.pinned = undefined;
    commit({ chat: true });
    return wait(withFiles(m));
  },

  async shared(key, from) {
    const user = currentUser();
    membersFor(user, key);
    const out: Shared = { media: [], files: [], links: [] };
    for (const m of visible(key, user.id).reverse()) {
      if (m.deleted || (from && m.author_id !== from)) continue;
      const base = { message_id: m.id, author_id: m.author_id, created_at: m.created_at };
      for (const f of withFiles(m).files) {
        if (f.voice) continue;
        (isImage(f.mime) ? out.media : out.files).push({ ...base, file: f });
      }
      for (const part of splitLinks(m.body)) if (typeof part !== "string") out.links.push({ ...base, ...part });
    }
    return wait(out);
  },

  async gifs(q, pos) {
    const user = currentUser();
    requireFeature(user, "chat");
    requireFeature(user, "gifs");
    const found = DEMO_GIFS.filter((g) => matches(q, g.title, g.title_en));
    // Pages of 8, so "more" can be tried in the demo too.
    const from = Number(pos) || 0;
    const items = found.slice(from, from + 8).map((g) => ({ id: g.id, title: g.title, preview_url: g.preview_url, width: g.width, height: g.height }));
    return wait({ items, next: from + 8 < found.length ? String(from + 8) : undefined });
  },

  async sendGif(messageId, gifId) {
    await filesGetThrough();
    const user = currentUser();
    requireFeature(user, "gifs");
    const m = messageFor(user, messageId);
    if (m.author_id !== user.id) fail(403, "FORBIDDEN", "تُرفق الصورة برسالتك أنت فقط.", "You can attach a GIF to your own message only.");
    requirePoster(user, m.chat);
    const gif = DEMO_GIFS.find((g) => g.id === gifId);
    if (!gif) return invalid("gif_id", "لم يُعثر على هذه الصورة.", "That GIF wasn't found.");
    const db = getDb();
    const attachment = { id: ++db.seq.attachment, owner_type: "message" as const, owner_id: m.id, name: `${gif.title}.gif`, size: gif.preview_url.length, mime: "image/gif", url: gif.preview_url, uploaded_by: user.id, at: nowIso() };
    db.attachments.push(attachment);
    commit({ chat: true });
    return wait(attachment);
  },

  async mute(key, length) {
    const user = currentUser();
    membersFor(user, key);
    if (length !== null && !["8h", "1w", "always"].includes(length)) invalid("for", "مدة غير معروفة.", "Unknown length.");
    const db = getDb();
    db.chat_mutes = db.chat_mutes.filter((x) => !(x.chat === key && x.user_id === user.id));
    if (length) db.chat_mutes.push({ chat: key, user_id: user.id, until: muteUntil(length) });
    commit({ own: true });
    return wait(conversation(key, user.id));
  },

  async leaveGroup(key) {
    const user = currentUser();
    const group = groupFor(user, key);
    const db = getDb();
    group.member_ids = group.member_ids.filter((id) => id !== user.id);
    // If the manager leaves, the next member manages the group, so it is never left with nobody to change it.
    if (group.created_by === user.id && group.member_ids.length) group.created_by = group.member_ids[0];
    db.chat_reads = db.chat_reads.filter((r) => !(r.chat === key && r.user_id === user.id));
    commit({ chat: true });
    return wait(undefined);
  },

  async servers() {
    const user = currentUser();
    requireFeature(user, "chat");
    const db = getDb();
    const list = db.servers.filter((x) => x.member_ids.includes(user.id) || user.role === "ceo");
    return wait(list.map((x) => serverView(x, user)));
  },

  async createServer(input) {
    const user = currentUser();
    requireFeature(user, "chat");
    if (!canCreateServer(user)) return fail(403, "FORBIDDEN", "ينشئ الخوادم قادة الفرق ومن فوقهم وموظف المتابعة.", "Team leaders and above, and the monitoring officer, make servers.");
    const name = checkServerName("name", input.name ?? "", S.name);
    const banner: ServerBanner = input.banner && isServerBanner(input.banner) ? (input.banner.toLowerCase() as ServerBanner) : "night";
    const db = getDb();
    const server = { id: ++db.seq.server, name, banner, owner_id: user.id, member_ids: [user.id], created_at: nowIso(), access: "invite" as const, rules: [], everyone: [], member_roles: {}, joined: { [user.id]: nowIso() } };
    db.servers.push(server);
    // Like Discord: a new server starts with a "Text channels" category and its #general channel.
    const category = { id: ++db.seq.category, server_id: server.id, name: msg("القنوات النصية", "Text channels"), position: 0 };
    db.server_categories.push(category);
    db.channels.push({ id: ++db.seq.channel, server_id: server.id, category_id: category.id, name: msg("عام", "general"), kind: "text", private: false, member_ids: [], position: 0, created_at: nowIso() });
    commit({ chat: true });
    return wait(serverView(server, user));
  },

  async updateServer(id, change) {
    const user = currentUser();
    // @everyone's permissions are the roles' business; the rest is the server's.
    const touchesServer = change.name !== undefined || change.banner !== undefined || change.access !== undefined || change.rules !== undefined;
    const server = managedServer(user, id, touchesServer ? "manage_server" : "manage_roles");
    if (change.everyone !== undefined) managedServer(user, id, "manage_roles");
    const before = { name: server.name, banner: server.banner, access: server.access };
    if (change.name !== undefined) server.name = checkServerName("name", change.name, S.name);
    if (change.banner !== undefined) {
      if (!isServerBanner(change.banner)) invalid("banner", "لون غير معروف: اسم لون أو #rrggbb.", "Unknown colour: a colour's name or #rrggbb.");
      server.banner = change.banner.toLowerCase() as ServerBanner;
    }
    if (change.access !== undefined) {
      if (!ACCESS.includes(change.access)) invalid("access", "طريقة دخول غير معروفة.", "Unknown access.");
      server.access = change.access;
      // An invite-only server takes no more requests.
      if (change.access === "invite") getDb().server_requests = getDb().server_requests.filter((r) => r.server_id !== server.id);
    }
    if (change.rules !== undefined) {
      const rules = change.rules.map((r) => r.trim()).filter(Boolean);
      if (rules.length > S.rules) invalid("rules", `القواعد ${S.rules} على الأكثر.`, `At most ${S.rules} rules.`);
      if (rules.some((r) => r.length > S.rule)) invalid("rules", `القاعدة أطول من ${S.rule} حرفاً.`, `A rule is longer than ${S.rule} characters.`);
      server.rules = rules;
    }
    // @everyone gives no powers any more (only admins run a server): an empty list is all it takes.
    if (change.everyone !== undefined) {
      if (change.everyone.length) invalid("everyone", "لا صلاحيات للجميع: اجعل من يدير الخادم مشرفاً.", "@everyone has no permissions: make the people who run the server admins.");
      server.everyone = [];
    }
    if (server.name !== before.name || server.banner !== before.banner || change.rules !== undefined || change.everyone !== undefined) log(server, user, "server_updated");
    if (server.access !== before.access) log(server, user, "access_changed", { target: server.access });
    commit({ chat: true });
    return wait(serverView(server, user));
  },

  async setServerIcon(id, picture) {
    const user = currentUser();
    const server = managedServer(user, id, "manage_server");
    if (!picture) delete server.icon_url;
    else {
      const bytes = new Uint8Array(await picture.arrayBuffer());
      if (!bytes.length) invalid("file", "الملف فارغ.", "The file is empty.");
      if (bytes.length > 512 * 1024) invalid("file", "الصورة أكبر من 512 ك.ب.", "The picture is bigger than 512 KB.");
      let bin = "";
      bytes.forEach((b) => (bin += String.fromCharCode(b)));
      server.icon_url = `data:${picture.type || "image/webp"};base64,${btoa(bin)}`;
    }
    log(server, user, "icon_changed");
    commit({ chat: true });
    return wait(serverView(server, user));
  },

  async deleteServer(id) {
    const user = currentUser();
    const server = managedServer(user, id);
    const db = getDb();
    const keys = new Set(db.channels.filter((c) => c.server_id === server.id).map((c) => chatKey("channel", c.id)));
    const gone = new Set(db.messages.filter((m) => keys.has(m.chat)).map((m) => m.id));
    db.messages = db.messages.filter((m) => !gone.has(m.id));
    db.attachments = db.attachments.filter((a) => !(a.owner_type === "message" && gone.has(a.owner_id)));
    db.chat_reads = db.chat_reads.filter((r) => !keys.has(r.chat));
    db.chat_mutes = db.chat_mutes.filter((r) => !keys.has(r.chat));
    db.channels = db.channels.filter((c) => c.server_id !== server.id);
    db.server_categories = db.server_categories.filter((c) => c.server_id !== server.id);
    db.server_roles = db.server_roles.filter((r) => r.server_id !== server.id);
    db.server_bans = db.server_bans.filter((r) => r.server_id !== server.id);
    db.server_requests = db.server_requests.filter((r) => r.server_id !== server.id);
    db.server_emoji = db.server_emoji.filter((e) => e.server_id !== server.id);
    db.server_audit = db.server_audit.filter((r) => r.server_id !== server.id);
    db.servers = db.servers.filter((x) => x.id !== server.id);
    commit({ chat: true });
    return wait(undefined);
  },

  async addServerMembers(id, userIds) {
    const user = currentUser();
    const server = managedServer(user, id, "invite_members");
    const db = getDb();
    const ok = [...new Set(userIds)].filter((uid) => db.users.some((u) => u.id === uid && mayJoinGroup(u)));
    if (!ok.length) invalid("user_ids", "اختر زميلاً واحداً على الأقل.", "Pick at least one person.");
    if (ok.some((uid) => isBanned(server.id, uid))) invalid("user_ids", "بعض من اخترتهم محظورون من الخادم. ارفع الحظر أولاً.", "Some of them are banned from the server. Lift the ban first.");
    for (const uid of ok.filter((x) => !server.member_ids.includes(x))) {
      addToServer(server, uid);
      log(server, user, "member_added", { user_id: uid });
    }
    commit({ chat: true });
    return wait(serverView(server, user));
  },

  async leaveServer(id) {
    const user = currentUser();
    const server = serverFor(user, id);
    if (server.owner_id === user.id) return fail(422, "VALIDATION", "صاحب الخادم لا يغادره: احذفه من إعداداته.", "The server's owner doesn't leave it: delete it from its settings.");
    if (!server.member_ids.includes(user.id)) return fail(422, "VALIDATION", "لست عضواً في هذا الخادم.", "You aren't a member of this server.");
    removeFromServer(server, user.id);
    log(server, user, "member_left", { user_id: user.id });
    commit({ chat: true });
    return wait(undefined);
  },

  async createCategory(serverId, name) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_channels");
    const db = getDb();
    const position = Math.max(-1, ...db.server_categories.filter((c) => c.server_id === server.id).map((c) => c.position)) + 1;
    const category = { id: ++db.seq.category, server_id: server.id, name: checkServerName("name", name, S.category), position };
    db.server_categories.push(category);
    log(server, user, "category_created", { target: category.name });
    commit({ chat: true });
    return wait({ id: category.id, name: category.name });
  },

  async renameCategory(categoryId, name) {
    const user = currentUser();
    const category = getDb().server_categories.find((c) => c.id === categoryId);
    if (!category) return fail(404, "NOT_FOUND", "لم يُعثر على الفئة.", "Category not found.");
    const server = managedServer(user, category.server_id, "manage_channels");
    category.name = checkServerName("name", name, S.category);
    log(server, user, "category_updated", { target: category.name });
    commit({ chat: true });
    return wait({ id: category.id, name: category.name });
  },

  async deleteCategory(categoryId) {
    const user = currentUser();
    const db = getDb();
    const category = db.server_categories.find((c) => c.id === categoryId);
    if (!category) return fail(404, "NOT_FOUND", "لم يُعثر على الفئة.", "Category not found.");
    log(managedServer(user, category.server_id, "manage_channels"), user, "category_deleted", { target: category.name });
    // Its channels stay, above the categories.
    db.channels.filter((c) => c.category_id === category.id).forEach((c) => (c.category_id = null));
    db.server_categories = db.server_categories.filter((c) => c.id !== category.id);
    commit({ chat: true });
    return wait(undefined);
  },

  async createChannel(serverId, input) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_channels");
    if (input.kind !== "text") invalid("kind", "القنوات الصوتية قريباً.", "Voice channels are coming soon.");
    const db = getDb();
    if (input.category_id !== null && !db.server_categories.some((c) => c.id === input.category_id && c.server_id === server.id)) invalid("category_id", "الفئة ليست في هذا الخادم.", "The category isn't in this server.");
    const position = Math.max(-1, ...db.channels.filter((c) => c.server_id === server.id && c.category_id === input.category_id).map((c) => c.position)) + 1;
    const channel = {
      id: ++db.seq.channel,
      server_id: server.id,
      category_id: input.category_id,
      name: checkChannelName(input.name ?? ""),
      kind: "text" as const,
      private: !!input.private,
      member_ids: input.private ? keepServerPeople(server, input.member_ids) : [],
      position,
      created_at: nowIso(),
    };
    db.channels.push(channel);
    log(server, user, "channel_created", { target: `#${channel.name}` });
    commit({ chat: true });
    return wait(channelView(channel, user.id));
  },

  async updateChannel(channelId, change) {
    const user = currentUser();
    const { channel, server } = managedChannel(user, channelId);
    const db = getDb();
    if (change.name !== undefined) channel.name = checkChannelName(change.name);
    if (change.topic !== undefined) {
      if (change.topic.length > S.topic) invalid("topic", "الوصف أطول من المسموح.", "The topic is too long.");
      channel.topic = change.topic.trim() || undefined;
    }
    if (change.category_id !== undefined) {
      if (change.category_id !== null && !db.server_categories.some((c) => c.id === change.category_id && c.server_id === server.id)) invalid("category_id", "الفئة ليست في هذا الخادم.", "The category isn't in this server.");
      channel.category_id = change.category_id;
    }
    if (change.private !== undefined) channel.private = change.private;
    if (change.member_ids !== undefined || change.private !== undefined) channel.member_ids = channel.private ? keepServerPeople(server, change.member_ids ?? channel.member_ids) : [];
    log(server, user, "channel_updated", { target: `#${channel.name}` });
    commit({ chat: true });
    return wait(channelView(channel, user.id));
  },

  async deleteChannel(channelId) {
    const user = currentUser();
    const { channel, server } = managedChannel(user, channelId);
    const db = getDb();
    const key = chatKey("channel", channel.id);
    log(server, user, "channel_deleted", { target: `#${channel.name}` });
    const gone = new Set(db.messages.filter((m) => m.chat === key).map((m) => m.id));
    db.messages = db.messages.filter((m) => !gone.has(m.id));
    db.attachments = db.attachments.filter((a) => !(a.owner_type === "message" && gone.has(a.owner_id)));
    db.chat_reads = db.chat_reads.filter((r) => r.chat !== key);
    db.channels = db.channels.filter((c) => c.id !== channel.id);
    commit({ chat: true });
    return wait(undefined);
  },

  // ───────────── The server's settings (section 11c) ─────────────

  async addEmoji(serverId, file, rawName) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_emoji");
    const db = getDb();
    if (db.server_emoji.filter((e) => e.server_id === server.id).length >= SERVER_EMOJI.max)
      invalid("file", `امتلأت خانات الرموز (${SERVER_EMOJI.max}). احذف رمزاً أولاً.`, `All ${SERVER_EMOJI.max} emoji slots are used. Delete one first.`);
    if (!(SERVER_EMOJI.types as readonly string[]).includes(file.type)) invalid("file", "الرمز صورة PNG أو JPEG أو WebP أو GIF.", "An emoji is a PNG, JPEG, WebP or GIF picture.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!bytes.length) invalid("file", "الملف فارغ.", "The file is empty.");
    if (bytes.length > SERVER_EMOJI.bytes) invalid("file", "الرمز أكبر من 256 ك.ب.", "The emoji is bigger than 256 KB.");
    const name = checkEmojiName(server.id, rawName);
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    const row = { id: ++db.seq.emoji, server_id: server.id, name, url: `data:${file.type};base64,${btoa(bin)}`, by: user.id, at: nowIso() };
    db.server_emoji.push(row);
    log(server, user, "emoji_created", { target: `:${name}:` });
    commit({ chat: true });
    return wait(emojiOf(server.id).find((e) => e.id === row.id)!);
  },

  async renameEmoji(id, rawName) {
    const user = currentUser();
    const { emoji, server } = managedEmoji(user, id);
    const name = checkEmojiName(server.id, rawName, id);
    if (name !== emoji.name) {
      // Reactions already given with the old name follow it.
      const keys = new Set(getDb().channels.filter((c) => c.server_id === server.id).map((c) => chatKey("channel", c.id)));
      for (const m of getDb().messages) if (keys.has(m.chat)) for (const r of m.reactions ?? []) if (r.emoji === `:${emoji.name}:`) r.emoji = `:${name}:`;
      log(server, user, "emoji_updated", { target: `:${emoji.name}: → :${name}:` });
      emoji.name = name;
      commit({ chat: true });
    }
    return wait(emojiOf(server.id).find((e) => e.id === id)!);
  },

  async deleteEmoji(id) {
    const user = currentUser();
    const { emoji, server } = managedEmoji(user, id);
    const db = getDb();
    db.server_emoji = db.server_emoji.filter((e) => e.id !== id);
    log(server, user, "emoji_deleted", { target: `:${emoji.name}:` });
    commit({ chat: true });
    return wait(undefined);
  },

  async serverMembers(serverId) {
    const user = currentUser();
    const server = serverFor(user, serverId);
    return wait(server.member_ids.map((id) => ({ user_id: id, joined_at: server.joined[id] ?? server.created_at, role_ids: server.member_roles[id] ?? [] })));
  },

  async kickMember(serverId, userId) {
    const user = currentUser();
    const server = managedServer(user, serverId, "kick_members");
    if (!server.member_ids.includes(userId)) return fail(404, "NOT_FOUND", "ليس عضواً في الخادم.", "Not a member of the server.");
    if (userId === server.owner_id || userId === user.id) return fail(422, "VALIDATION", "لا يُطرد صاحب الخادم، ولا تطرد نفسك (غادر الخادم بدلاً من ذلك).", "The owner can't be kicked, and you don't kick yourself (leave the server instead).");
    if (adminHere(server, userId)) mustAppoint(user, server);
    removeFromServer(server, userId);
    log(server, user, "member_kicked", { user_id: userId });
    commit({ chat: true });
    return wait(undefined);
  },

  async setMemberRoles(serverId, userId, roleIds) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_roles");
    if (!server.member_ids.includes(userId)) return fail(404, "NOT_FOUND", "ليس عضواً في الخادم.", "Not a member of the server.");
    // Roles never touch the server's creator: their own roles are theirs (and the CEO's) to change.
    if (userId === server.owner_id) mustAppoint(user, server);
    const own = rolesOf(server.id).map((r) => r.id);
    const ids = own.filter((id) => roleIds.includes(id));
    // Giving or taking an admin role makes or removes an admin.
    const admins = new Set(rolesOf(server.id).filter(isAdminRole).map((r) => r.id));
    const had = (server.member_roles[userId] ?? []).filter((id) => admins.has(id)).sort().join();
    if (had !== ids.filter((id) => admins.has(id)).sort().join()) mustAppoint(user, server);
    if (ids.length) server.member_roles[userId] = ids;
    else delete server.member_roles[userId];
    const names = rolesOf(server.id).filter((r) => ids.includes(r.id)).map((r) => r.name);
    log(server, user, "member_roles_changed", { user_id: userId, target: names.join("، ") || undefined });
    commit({ chat: true });
    return wait({ user_id: userId, joined_at: server.joined[userId] ?? server.created_at, role_ids: ids });
  },

  async createRole(serverId, input) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_roles");
    const db = getDb();
    const name = checkServerName("name", input.name ?? "", S.role);
    if (!isRoleColor(input.color)) invalid("color", "لون غير معروف: اسم لون أو #rrggbb.", "Unknown colour: a colour's name or #rrggbb.");
    const permissions = powersOf(input.permissions);
    if (permissions.length) mustAppoint(user, server);
    const role = { id: ++db.seq.role, server_id: server.id, name, color: input.color.toLowerCase() as RoleColor, permissions, position: Math.max(-1, ...rolesOf(server.id).map((r) => r.position)) + 1 };
    db.server_roles.push(role);
    log(server, user, "role_created", { target: name });
    commit({ chat: true });
    return wait(roleView(role));
  },

  async updateRole(roleId, change) {
    const user = currentUser();
    const role = getDb().server_roles.find((r) => r.id === roleId);
    if (!role) return fail(404, "NOT_FOUND", "لم يُعثر على الدور.", "Role not found.");
    const server = managedServer(user, role.server_id, "manage_roles");
    // An admin role, or making one, is the owner's and the CEO's.
    if (isAdminRole(role) || (change.permissions !== undefined && powersOf(change.permissions).length)) mustAppoint(user, server);
    if (change.name !== undefined) role.name = checkServerName("name", change.name, S.role);
    if (change.color !== undefined) {
      if (!isRoleColor(change.color)) invalid("color", "لون غير معروف: اسم لون أو #rrggbb.", "Unknown colour: a colour's name or #rrggbb.");
      role.color = change.color.toLowerCase() as RoleColor;
    }
    if (change.permissions !== undefined) role.permissions = powersOf(change.permissions);
    log(server, user, "role_updated", { target: role.name });
    commit({ chat: true });
    return wait(roleView(role));
  },

  async deleteRole(roleId) {
    const user = currentUser();
    const db = getDb();
    const role = db.server_roles.find((r) => r.id === roleId);
    if (!role) return fail(404, "NOT_FOUND", "لم يُعثر على الدور.", "Role not found.");
    const server = managedServer(user, role.server_id, "manage_roles");
    if (isAdminRole(role)) mustAppoint(user, server);
    db.server_roles = db.server_roles.filter((r) => r.id !== roleId);
    for (const [uid, ids] of Object.entries(server.member_roles)) {
      const left = ids.filter((id) => id !== roleId);
      if (left.length) server.member_roles[Number(uid)] = left;
      else delete server.member_roles[Number(uid)];
    }
    log(server, user, "role_deleted", { target: role.name });
    commit({ chat: true });
    return wait(undefined);
  },

  async orderRoles(serverId, roleIds) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_roles");
    const roles = rolesOf(server.id);
    // Every role of the server, each once: anything else is refused (a stale list after someone else's change).
    const same = roleIds.length === roles.length && new Set(roleIds).size === roles.length && roles.every((r) => roleIds.includes(r.id));
    if (!same) invalid("role_ids", "قائمة الأدوار تغيّرت. أعد فتح الصفحة.", "The roles have changed. Open the page again.");
    roleIds.forEach((id, i) => (roles.find((r) => r.id === id)!.position = i));
    log(server, user, "roles_reordered", { target: rolesOf(server.id).map((r) => r.name).join(" › ") });
    commit({ chat: true });
    return wait(rolesOf(server.id).map(roleView));
  },

  async bans(serverId) {
    const user = currentUser();
    const server = managedServer(user, serverId, "ban_members");
    return wait(getDb().server_bans.filter((b) => b.server_id === server.id).map((b) => ({ user_id: b.user_id, reason: b.reason, by: b.by, at: b.at })));
  },

  async ban(serverId, userId, reason) {
    const user = currentUser();
    const server = managedServer(user, serverId, "ban_members");
    const db = getDb();
    if (!db.users.some((u) => u.id === userId)) return fail(404, "NOT_FOUND", "لم يُعثر على الشخص.", "Person not found.");
    if (userId === server.owner_id || userId === user.id) return fail(422, "VALIDATION", "لا يُحظر صاحب الخادم، ولا تحظر نفسك.", "The owner can't be banned, and you don't ban yourself.");
    if (adminHere(server, userId)) mustAppoint(user, server);
    if ((reason ?? "").length > S.reason) invalid("reason", "السبب أطول من المسموح.", "The reason is too long.");
    removeFromServer(server, userId);
    db.server_requests = db.server_requests.filter((r) => !(r.server_id === server.id && r.user_id === userId));
    if (!isBanned(server.id, userId)) db.server_bans.push({ server_id: server.id, user_id: userId, reason: reason?.trim() || undefined, by: user.id, at: nowIso() });
    log(server, user, "member_banned", { user_id: userId, target: reason?.trim() || undefined });
    commit({ chat: true });
    return wait(undefined);
  },

  async unban(serverId, userId) {
    const user = currentUser();
    const server = managedServer(user, serverId, "ban_members");
    const db = getDb();
    db.server_bans = db.server_bans.filter((b) => !(b.server_id === server.id && b.user_id === userId));
    log(server, user, "member_unbanned", { user_id: userId });
    commit({ chat: true });
    return wait(undefined);
  },

  async joinRequests(serverId) {
    const user = currentUser();
    const server = managedServer(user, serverId, "invite_members");
    return wait(getDb().server_requests.filter((r) => r.server_id === server.id).sort((a, b) => a.at.localeCompare(b.at)));
  },

  async decideRequest(requestId, accept) {
    const user = currentUser();
    const db = getDb();
    const request = db.server_requests.find((r) => r.id === requestId);
    if (!request) return fail(404, "NOT_FOUND", "لم يُعثر على الطلب: ربما قرّر فيه أحد غيرك.", "Request not found: someone else may have decided it.");
    const server = managedServer(user, request.server_id, "invite_members");
    db.server_requests = db.server_requests.filter((r) => r.id !== requestId);
    if (accept) addToServer(server, request.user_id);
    log(server, user, accept ? "request_approved" : "request_denied", { user_id: request.user_id });
    commit({ chat: true });
    return wait(undefined);
  },

  async serverAudit(serverId) {
    const user = currentUser();
    const server = managedServer(user, serverId, "manage_server");
    return wait(
      getDb()
        .server_audit.filter((a) => a.server_id === server.id)
        .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)
        .slice(0, 200)
        .map((a) => ({ id: a.id, actor_id: a.actor_id, action: a.action, target: a.target, user_id: a.user_id, at: a.at })),
    );
  },

  async discoverServers() {
    const user = currentUser();
    requireFeature(user, "chat");
    const db = getDb();
    return wait(
      db.servers
        .filter((x) => x.access !== "invite" && !x.member_ids.includes(user.id) && !isBanned(x.id, user.id))
        .map((x) => ({
          id: x.id,
          name: x.name,
          icon_url: x.icon_url,
          banner: x.banner,
          access: x.access as "apply" | "open",
          rules: x.rules,
          member_count: x.member_ids.length,
          requested: db.server_requests.some((r) => r.server_id === x.id && r.user_id === user.id),
        })),
    );
  },

  async joinServer(serverId) {
    const user = currentUser();
    requireFeature(user, "chat");
    const db = getDb();
    const server = db.servers.find((x) => x.id === serverId);
    // An invite-only server is like one that doesn't exist for someone outside it.
    if (!server || server.access === "invite") return fail(404, "NOT_FOUND", "لم يُعثر على الخادم.", "Server not found.");
    if (isBanned(server.id, user.id)) return fail(403, "FORBIDDEN", "أنت محظور من هذا الخادم.", "You are banned from this server.");
    if (server.member_ids.includes(user.id)) return wait({ joined: true });
    if (server.access === "open") {
      addToServer(server, user.id);
      log(server, user, "member_joined", { user_id: user.id });
      commit({ chat: true });
      return wait({ joined: true });
    }
    if (!db.server_requests.some((r) => r.server_id === server.id && r.user_id === user.id)) db.server_requests.push({ id: ++db.seq.request, server_id: server.id, user_id: user.id, at: nowIso() });
    commit({ chat: true });
    return wait({ joined: false });
  },

  async cancelJoinRequest(serverId) {
    const user = currentUser();
    const db = getDb();
    db.server_requests = db.server_requests.filter((r) => !(r.server_id === serverId && r.user_id === user.id));
    commit({ chat: true });
    return wait(undefined);
  },

  // ───────────── Broadcast channels (section 11f) ─────────────

  async createBroadcast(input) {
    const user = currentUser();
    requireBroadcasts(user);
    if (!canCreateBroadcast(user)) throw viewOnlyError();
    const name = checkBroadcastName(input.name);
    const db = getDb();
    const channel = { id: ++db.seq.broadcast, name, description: checkDescription(input.description), owner_id: user.id, admin_ids: [], member_ids: [user.id], created_at: nowIso() };
    db.broadcasts.push(channel);
    commit({ chat: true });
    return wait(conversation(chatKey("broadcast", channel.id), user.id));
  },

  async discoverBroadcasts() {
    const user = currentUser();
    requireBroadcasts(user);
    return wait(
      getDb()
        .broadcasts.filter((b) => !b.member_ids.includes(user.id))
        // The busiest first, then the newest.
        .sort((a, b) => b.member_ids.length - a.member_ids.length || b.created_at.localeCompare(a.created_at))
        .map((b) => ({ id: b.id, key: chatKey("broadcast", b.id), name: b.name, description: b.description, owner_id: b.owner_id, member_count: b.member_ids.length })),
    );
  },

  async joinBroadcast(id) {
    const user = currentUser();
    requireBroadcasts(user);
    const db = getDb();
    const channel = db.broadcasts.find((b) => b.id === id);
    if (!channel) return fail(404, "NOT_FOUND", "لم يُعثر على القناة.", "Channel not found.");
    const key = chatKey("broadcast", channel.id);
    if (!channel.member_ids.includes(user.id)) {
      channel.member_ids.push(user.id);
      // A new member starts with what was posted before as read, so their list isn't full of old news.
      const lastId = db.messages.filter((m) => m.chat === key).at(-1)?.id ?? 0;
      db.chat_reads = db.chat_reads.filter((r) => !(r.chat === key && r.user_id === user.id));
      db.chat_reads.push({ chat: key, user_id: user.id, last_id: lastId });
      commit({ chat: true });
    }
    return wait(conversation(key, user.id));
  },

  async leaveBroadcast(id) {
    const user = currentUser();
    const channel = broadcastFor(user, id);
    if (!channel.member_ids.includes(user.id)) return fail(422, "VALIDATION", "لست عضواً في هذه القناة.", "You aren't a member of this channel.");
    if (channel.owner_id === user.id) return fail(422, "VALIDATION", "صاحب القناة لا يغادرها: احذفها من إعداداتها.", "The channel's owner doesn't leave it: delete it from its settings.");
    const db = getDb();
    const key = chatKey("broadcast", channel.id);
    channel.member_ids = channel.member_ids.filter((x) => x !== user.id);
    channel.admin_ids = channel.admin_ids.filter((x) => x !== user.id);
    db.chat_reads = db.chat_reads.filter((r) => !(r.chat === key && r.user_id === user.id));
    db.chat_mutes = db.chat_mutes.filter((r) => !(r.chat === key && r.user_id === user.id));
    commit({ chat: true });
    return wait(undefined);
  },

  async updateBroadcast(id, change) {
    const user = currentUser();
    const channel = managedBroadcast(user, id);
    const name = change.name === undefined ? channel.name : checkBroadcastName(change.name);
    const description = change.description === undefined ? channel.description : checkDescription(change.description);
    // Members (15 December 2026): the owner and the CEO add people or take them out. Only active people, never the
    // system admin (they don't use the chat); the owner always stays.
    let members = channel.member_ids;
    if (change.member_ids !== undefined) {
      const db = getDb();
      const wanted = [...new Set(change.member_ids)].filter((x) => x !== channel.owner_id);
      const bad = wanted.filter((x) => !db.users.some((u) => u.id === x && u.active && u.role !== "admin"));
      if (bad.length) invalid("member_ids", "يُضاف إلى القناة الموظفون الفعّالون فقط.", "Only active staff can be added to the channel.");
      if (wanted.length + 1 > B.members) invalid("member_ids", `${B.members} عضو على الأكثر.`, `At most ${B.members} members.`);
      members = [channel.owner_id, ...wanted];
    }
    let admins = channel.admin_ids.filter((x) => members.includes(x));
    if (change.admin_ids !== undefined) {
      admins = keepBroadcastAdmins(change.admin_ids, members, channel.owner_id);
      const asked = new Set(change.admin_ids.filter((x) => x !== channel.owner_id));
      if (asked.size !== admins.length) invalid("admin_ids", "المشرفون يُختارون من أعضاء القناة فقط.", "Admins are picked from the channel's members only.");
    }
    Object.assign(channel, { name, description, admin_ids: admins, member_ids: members });
    commit({ chat: true });
    return wait(conversation(chatKey("broadcast", channel.id), user.id));
  },

  async deleteBroadcast(id) {
    const user = currentUser();
    const channel = managedBroadcast(user, id);
    const db = getDb();
    const key = chatKey("broadcast", channel.id);
    const gone = new Set(db.messages.filter((m) => m.chat === key).map((m) => m.id));
    db.messages = db.messages.filter((m) => !gone.has(m.id));
    db.attachments = db.attachments.filter((a) => !(a.owner_type === "message" && gone.has(a.owner_id)));
    db.chat_hidden = db.chat_hidden.filter((h) => !gone.has(h.message_id));
    db.chat_reads = db.chat_reads.filter((r) => r.chat !== key);
    db.chat_mutes = db.chat_mutes.filter((r) => r.chat !== key);
    db.broadcasts = db.broadcasts.filter((b) => b.id !== channel.id);
    commit({ chat: true });
    return wait(undefined);
  },
};

// ───────────── Broadcast channels: the checks (section 11f) ─────────────

/** In a broadcast channel only its owner, its admins and the CEO post: 403 for the others (they react). */
function requirePoster(user: User, key: ChatKey) {
  const posters = chatPosters(key);
  if (posters && !posters.includes(user.id)) {
    fail(403, "FORBIDDEN", "في قناة البث ينشر صاحبها ومشرفوها فقط. يمكنك التفاعل مع المنشورات.", "Only the channel's owner and admins post in a broadcast channel. You can react to the posts.");
  }
}

/** Broadcast channels are for everyone signed in, except the system admin. */
function requireBroadcasts(user: User) {
  requireFeature(user, "chat");
  if (!canUseBroadcasts(user)) fail(403, "FORBIDDEN", "قنوات البث لموظفي الشركة، لا لمدير النظام.", "Broadcast channels are for the company's staff, not the system admin.");
}

/** A broadcast channel this person is in (the CEO: any). Otherwise like one that doesn't exist. */
function broadcastFor(user: User, id: number) {
  const channel = getDb().broadcasts.find((b) => b.id === id);
  if (!channel || !(channel.member_ids.includes(user.id) || user.role === "ceo")) return fail(404, "NOT_FOUND", "لم يُعثر على القناة.", "Channel not found.");
  return channel;
}

/** A broadcast channel this person may change and delete: its owner and the CEO (403 for its other members). */
function managedBroadcast(user: User, id: number) {
  const channel = broadcastFor(user, id);
  if (!canManageBroadcast(user, { created_by: channel.owner_id })) return fail(403, "FORBIDDEN", "لا يغيّر قناة البث إلا صاحبها أو المدير التنفيذي.", "Only the channel's owner or the CEO changes a broadcast channel.");
  return channel;
}

/** A broadcast channel's name: required, and no longer than a group's. */
function checkBroadcastName(raw: string) {
  const name = (raw ?? "").trim();
  if (!name) invalid("name", "اكتب اسم القناة.", "Enter the channel's name.");
  if (name.length > B.name) invalid("name", `الاسم أطول من ${B.name} حرفاً.`, `The name is longer than ${B.name} letters.`);
  return name;
}

/** What a broadcast channel is about: optional (empty = none), at most 300 letters. */
function checkDescription(raw: string | undefined) {
  const text = (raw ?? "").trim();
  if (text.length > B.description) invalid("description", `الوصف أطول من ${B.description} حرفاً.`, `The description is longer than ${B.description} letters.`);
  return text || undefined;
}

/** A group this person is in. Another kind of chat, or a group they aren't in, answers like one that doesn't exist. */
function groupFor(user: User, key: ChatKey) {
  const parsed = parseKey(key);
  membersFor(user, key);
  const group = parsed?.kind === "group" ? getDb().groups.find((g) => g.id === parsed.id) : undefined;
  if (!group) return fail(404, "NOT_FOUND", "لم يُعثر على المجموعة.", "Group not found.");
  return group;
}

/** A group's name: required and short. */
function checkName(raw: string) {
  const name = (raw ?? "").trim();
  if (!name) invalid("name", "اكتب اسم المجموعة.", "Enter the group's name.");
  if (name.length > L.groupName) invalid("name", `الاسم أطول من ${L.groupName} حرفاً.`, `The name is longer than ${L.groupName} letters.`);
  return name;
}

/** The people picked for a group besides `owner`: active, not the system admin, and at least two of them. */
function checkPeople(ids: number[], owner: number) {
  const db = getDb();
  const others = [...new Set(ids ?? [])].filter((id) => id !== owner);
  if (others.some((id) => !db.users.some((u) => u.id === id && mayJoinGroup(u)))) {
    invalid("member_ids", "بعض من اخترتهم لا يمكن إضافتهم إلى مجموعة.", "Some of the people you picked can't be added to a group.");
  }
  if (others.length < L.groupOthers) invalid("member_ids", "اختر شخصين آخرين على الأقل.", "Pick at least two other people.");
  return others;
}
