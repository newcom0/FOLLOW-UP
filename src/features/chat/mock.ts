// The demo backend for the chat, with the rules the real server must keep (docs/backend.md, section 11).
// Only the demo build loads it (see ./api.ts).
import { chatMembers } from "@/mock/chat";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, nowIso, wait } from "@/mock/helpers";
import { notify } from "@/mock/notify";
import { requireAction, requireFeature } from "@/mock/site";
import { ApiError, NETWORK_ERROR } from "@/shared/api";
import type { User } from "@/shared/api/types";
import type { ChatApi } from "./api";
import { isImage } from "@/features/attachments";
import { CHAT_LIMITS as L, isMuted, muteUntil, canCreateGroupChat, canDeleteForEveryone, canManageGroupChat, chatKey, isOneEmoji, mayJoinGroup, parseKey, canStartDirect, canWriteInDirect, splitLinks } from "./rules";
import type { ChatKey, Conversation, Message, Shared } from "./types";
import { DEMO_GIFS } from "./gifs-demo";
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
  const last = messages.at(-1);
  let title = "";
  let title_en: string | undefined;
  let created_by: number | undefined;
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
    muted,
    last_message: last && withFiles(last),
    unread: messages.filter((m) => m.id > lastRead && m.author_id !== userId).length,
  };
}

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
    requireFeature(user, "chat");
    const members = membersFor(user, key);
    // An employee answers the CEO in a private chat only once the CEO has written there (they send requests instead).
    if (key.startsWith("d-")) {
      const other = getDb().users.find((u) => u.id !== user.id && members.includes(u.id));
      const otherHasWritten = !!other && getDb().messages.some((m) => m.chat === key && m.author_id === other.id);
      if (other && !canWriteInDirect(user, other, otherHasWritten)) {
        return fail(403, "FORBIDDEN", "لا تُبدأ محادثة مع المدير التنفيذي: أرسل طلباً من صفحة «طلباتي»، أو انتظر حتى يكتب إليك.", "You can't start a chat with the CEO: send a request from My requests, or wait until the CEO writes to you.");
      }
    }
    const body = input.body.trim();
    if (body.length > L.body) invalid("body", "الرسالة أطول من المسموح.", "The message is too long.");
    // An empty text is allowed only for a message that will carry a file (the page sends the file right after).
    const db = getDb();
    if (input.reply_to !== undefined && !db.messages.some((m) => m.id === input.reply_to && m.chat === key)) {
      invalid("reply_to", "الرسالة التي تردّ عليها ليست في هذه المحادثة.", "The message you answer isn't in this chat.");
    }
    // Only members can be mentioned: nobody outside the chat learns what was said in it.
    const mentions = [...new Set(input.mentions ?? [])].filter((id) => members.includes(id) && id !== user.id);
    const message = { id: ++db.seq.message, chat: key, author_id: user.id, body, reply_to: input.reply_to, mentions, created_at: nowIso() };
    db.messages.push(message);
    // The writer has read their own message.
    db.chat_reads = db.chat_reads.filter((r) => !(r.chat === key && r.user_id === user.id));
    db.chat_reads.push({ chat: key, user_id: user.id, last_id: message.id });
    // The brief: a person called by name gets a direct notification.
    notify(mentions, "chat_mention", { actor_id: user.id, chat_key: key, data: { note: body.slice(0, 120) } });
    commit();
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
      commit();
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
    commit();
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
    commit();
    return wait(conversation(key, user.id));
  },

  async react(messageId, emoji) {
    const user = currentUser();
    requireFeature(user, "chat");
    const m = messageFor(user, messageId);
    if (m.deleted) invalid("emoji", "لا يُتفاعل مع رسالة محذوفة.", "You can't react to a deleted message.");
    if (emoji !== null && !isOneEmoji(emoji)) invalid("emoji", "اختر رمزاً تعبيرياً واحداً.", "Choose one emoji.");
    // One reaction per person: theirs is taken away first, then the new one (if any) is added.
    const rest = (m.reactions ?? []).map((x) => ({ ...x, user_ids: x.user_ids.filter((id) => id !== user.id) })).filter((x) => x.user_ids.length);
    if (emoji) {
      const same = rest.find((x) => x.emoji === emoji);
      if (same) same.user_ids.push(user.id);
      else rest.push({ emoji, user_ids: [user.id] });
    }
    m.reactions = rest.length ? rest : undefined;
    commit();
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
    if (!group || !canDeleteForEveryone(user, { kind: "group", created_by: group.created_by })) {
      return fail(403, "FORBIDDEN", "لا يحذف الرسالة للجميع إلا مدير المجموعة أو المدير التنفيذي. يمكنك حذفها عندك فقط.", "Only the group's manager or the CEO deletes a message for everyone. You can delete it for yourself.");
    }
    // It stays in place as "deleted": its text, mentions, reactions and files go.
    const db = getDb();
    Object.assign(m, { body: "", mentions: [], reactions: undefined, deleted: true });
    db.attachments = db.attachments.filter((a) => !(a.owner_type === "message" && a.owner_id === m.id));
    commit();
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
    const user = currentUser();
    requireFeature(user, "gifs");
    const m = messageFor(user, messageId);
    if (m.author_id !== user.id) fail(403, "FORBIDDEN", "تُرفق الصورة برسالتك أنت فقط.", "You can attach a GIF to your own message only.");
    const gif = DEMO_GIFS.find((g) => g.id === gifId);
    if (!gif) return invalid("gif_id", "لم يُعثر على هذه الصورة.", "That GIF wasn't found.");
    const db = getDb();
    const attachment = { id: ++db.seq.attachment, owner_type: "message" as const, owner_id: m.id, name: `${gif.title}.gif`, size: gif.preview_url.length, mime: "image/gif", url: gif.preview_url, uploaded_by: user.id, at: nowIso() };
    db.attachments.push(attachment);
    commit();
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
    commit();
    return wait(undefined);
  },
};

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
