// The internal chat. Pages call `chatApi`; the .env switch decides if it is the real server or the demo backend
// (./mock.ts). Both follow `ChatApi`. Files go through the attachments feature (owner type "message").
import { http, lazyApi } from "@/shared/api";
import type { Attachment } from "@/features/attachments";
import type { BroadcastChange, BroadcastInput, DiscoverableBroadcast } from "./types";
import type { Channel, ChannelChange, ChatRead, ChannelInput, ChatKey, Conversation, GifPage, GroupChange, GroupInput, Message, MessageInput, MessagePage, MuteFor, RoleInput, Server, ServerAuditEntry, ServerBan, ServerCategory, ServerChange, ServerInput, ServerEmoji, ServerMember, ServerRole, Shared, DiscoverableServer, JoinRequest } from "./types";

export interface ChatApi {
  /** This person's chats: their projects, their team, their private chats; the latest message first. */
  conversations(): Promise<Conversation[]>;
  /**
   * A chat's messages, oldest first. With `limit`: only the newest `limit` (the chat opens with those); with `before`
   * too: the `limit` messages just older than that message id (scrolling up loads them). Without both: all of them.
   */
  messages(key: ChatKey, page?: MessagePage): Promise<Message[]>;
  send(key: ChatKey, input: MessageInput): Promise<Message>;
  /** The messages of a chat with these words in their text or their files' names, the newest first (at most 100, section 11h). */
  search(key: ChatKey, q: string): Promise<Message[]>;
  /** Copies of these messages, with their files, in another chat this person may write in (section 11h). */
  forward(messageIds: number[], to: ChatKey): Promise<Message[]>;
  /** This person has read everything in the chat so far. */
  markRead(key: ChatKey): Promise<void>;
  /** The private chat with this person: the existing one, or a new one. */
  startDirect(userId: number): Promise<Conversation>;
  /** A new group chat with a name and the people picked; the creator is always in it. */
  createGroup(input: GroupInput): Promise<Conversation>;
  /** Rename a group or change its members (its manager and the CEO only). */
  updateGroup(key: ChatKey, change: GroupChange): Promise<Conversation>;
  /** This person leaves the group (any member). */
  leaveGroup(key: ChatKey): Promise<void>;
  /** Mute the chat for this person (for 8 hours, a week, or always), or null to unmute. The chat as it is now. */
  mute(key: ChatKey, length: MuteFor): Promise<Conversation>;
  /** This person's reaction to a message: an emoji (it replaces theirs), or null to take theirs away. The changed message. */
  react(messageId: number, emoji: string | null): Promise<Message>;
  /** Delete a message for this person only: it stays for everyone else. */
  hideMessage(messageId: number): Promise<void>;
  /** Delete a message for everyone (a group's manager only). The message as it is now ("deleted"). */
  deleteMessage(messageId: number): Promise<Message>;
  /** Change my own message's text within an hour of sending it (`PATCH /messages/:id`). 403 after the hour. */
  editMessage(messageId: number, body: string): Promise<Message>;
  /** The chat's pinned messages, the last pinned first (at most 50, docs/backend.md section 11g). */
  pins(key: ChatKey): Promise<Message[]>;
  /** Pin a message in its chat (canPinMessages); the server adds a line saying who did. The message as it is now. */
  pin(messageId: number): Promise<Message>;
  unpin(messageId: number): Promise<Message>;
  /** The pictures, files and links shared in a chat, newest first (optionally only what one person sent). */
  shared(key: ChatKey, from?: number): Promise<Shared>;
  /**
   * Who has read how far in a chat: every other member with the last message they saw (docs/backend.md section 11e).
   * Only for a special member (403 otherwise): they see who has seen their messages and who hasn't.
   */
  reads(key: ChatKey): Promise<ChatRead[]>;
  /** GIFs: the ones matching `q`, or the popular ones when `q` is empty; `pos` is a page's `next`. */
  gifs(q: string, pos?: string): Promise<GifPage>;
  /** Attach a GIF from the search to a message (the server downloads and keeps it). Only the message's writer. */
  sendGif(messageId: number, gifId: string): Promise<Attachment>;

  // Servers (docs/backend.md section 11b). A channel's messages go through the calls above, with its key "c-12".
  /** The servers this person is in (the CEO: all of them), each with its categories and the channels they may see. */
  servers(): Promise<Server[]>;
  /** A new server (team leaders and above, and the monitoring officer). Its maker owns it; it starts with a "Text
   *  channels" category and a #general channel. */
  createServer(input: ServerInput): Promise<Server>;
  /** Rename it or change its banner (its owner and the CEO). */
  updateServer(id: number, change: ServerChange): Promise<Server>;
  /** Its picture: a square the browser made (WebP or JPEG), or null to remove it. */
  setServerIcon(id: number, picture: Blob | null): Promise<Server>;
  deleteServer(id: number): Promise<void>;
  /** Put people in the server (its owner and the CEO). */
  addServerMembers(id: number, userIds: number[]): Promise<Server>;
  /** This person leaves the server (not its owner: they delete it, or give it away later). */
  leaveServer(id: number): Promise<void>;
  createCategory(serverId: number, name: string): Promise<ServerCategory>;
  renameCategory(categoryId: number, name: string): Promise<ServerCategory>;
  /** Its channels move above the categories, they are not deleted. */
  deleteCategory(categoryId: number): Promise<void>;
  createChannel(serverId: number, input: ChannelInput): Promise<Channel>;
  updateChannel(channelId: number, change: ChannelChange): Promise<Channel>;
  /** The channel and all its messages. */
  deleteChannel(channelId: number): Promise<void>;
  /** Uploads one of the server's emoji (multipart: `file`, `name`). Needs `manage_emoji`. */
  addEmoji(serverId: number, file: Blob, name: string): Promise<ServerEmoji>;
  renameEmoji(emojiId: number, name: string): Promise<ServerEmoji>;
  deleteEmoji(emojiId: number): Promise<void>;
  // The server's settings (docs/backend.md section 11c): members, roles, bans, join requests, the audit log.
  /** Its members, with since when and their roles (any member may read it). */
  serverMembers(serverId: number): Promise<ServerMember[]>;
  /** Removes a member (they may come back). Needs `kick_members`. */
  kickMember(serverId: number, userId: number): Promise<void>;
  setMemberRoles(serverId: number, userId: number, roleIds: number[]): Promise<ServerMember>;
  createRole(serverId: number, input: RoleInput): Promise<ServerRole>;
  updateRole(roleId: number, change: Partial<RoleInput>): Promise<ServerRole>;
  deleteRole(roleId: number): Promise<void>;
  /** The roles' order, top first: a member's top role gives their name's colour and their group in the member list. */
  orderRoles(serverId: number, roleIds: number[]): Promise<ServerRole[]>;
  bans(serverId: number): Promise<ServerBan[]>;
  ban(serverId: number, userId: number, reason?: string): Promise<void>;
  unban(serverId: number, userId: number): Promise<void>;
  joinRequests(serverId: number): Promise<JoinRequest[]>;
  /** Accept (the person is in at once) or deny a request. */
  decideRequest(requestId: number, accept: boolean): Promise<void>;
  serverAudit(serverId: number): Promise<ServerAuditEntry[]>;
  /** "Explore": the servers open to everyone or taking requests that this person isn't in. */
  discoverServers(): Promise<DiscoverableServer[]>;
  /** Joins an open server, or asks to join one that takes requests (`requested: true`). */
  joinServer(serverId: number): Promise<{ joined: boolean }>;
  /** Takes back one's own waiting request. */
  cancelJoinRequest(serverId: number): Promise<void>;

  // Broadcast channels (docs/backend.md section 11f). Their messages go through the chat calls above, with the key "b-4";
  // only the owner and the admins send there (403 for the others), and every member reacts.
  /** A new broadcast channel (anyone but the system admin). Its maker owns it and is its first member. */
  createBroadcast(input: BroadcastInput): Promise<Conversation>;
  /** "Explore": the broadcast channels this person isn't in yet. */
  discoverBroadcasts(): Promise<DiscoverableBroadcast[]>;
  /** Joins a broadcast channel (to read it and react). The channel as this person sees it now. */
  joinBroadcast(id: number): Promise<Conversation>;
  /** Leaves it (not its owner: they delete it instead, 422). */
  leaveBroadcast(id: number): Promise<void>;
  /** Renames it, changes its description, or sets its admins (members only). Its owner and the CEO. */
  updateBroadcast(id: number, change: BroadcastChange): Promise<Conversation>;
  /** Deletes it with all its messages and files. Its owner and the CEO. */
  deleteBroadcast(id: number): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const chatHttp: ChatApi = {
  conversations: () => data(http.get<Conversation[]>("/chats")),
  messages: (key, page) => data(http.get<Message[]>(`/chats/${key}/messages`, { params: page })),
  send: (key, input) => data(http.post<Message>(`/chats/${key}/messages`, input)),
  markRead: (key) => data(http.post<void>(`/chats/${key}/read`)),
  startDirect: (userId) => data(http.post<Conversation>("/chats/direct", { user_id: userId })),
  createGroup: (input) => data(http.post<Conversation>("/chats/groups", input)),
  updateGroup: (key, change) => data(http.patch<Conversation>(`/chats/${key}`, change)),
  leaveGroup: (key) => data(http.post<void>(`/chats/${key}/leave`)),
  mute: (key, length) => data(http.put<Conversation>(`/chats/${key}/mute`, { for: length })),
  react: (id, emoji) => data(http.put<Message>(`/messages/${id}/reaction`, { emoji })),
  hideMessage: (id) => data(http.post<void>(`/messages/${id}/hide`)),
  deleteMessage: (id) => data(http.delete<Message>(`/messages/${id}`)),
  editMessage: (id, body) => data(http.patch<Message>(`/messages/${id}`, { body })),
  search: (key, q) => data(http.get<Message[]>(`/chats/${key}/search`, { params: { q } })),
  forward: (message_ids, to) => data(http.post<Message[]>(`/chats/${to}/forward`, { message_ids })),
  pins: (key) => data(http.get<Message[]>(`/chats/${key}/pins`)),
  pin: (id) => data(http.put<Message>(`/messages/${id}/pin`)),
  unpin: (id) => data(http.delete<Message>(`/messages/${id}/pin`)),
  shared: (key, from) => data(http.get<Shared>(`/chats/${key}/shared`, { params: from ? { from } : undefined })),
  reads: (key) => data(http.get<ChatRead[]>(`/chats/${key}/reads`)),
  gifs: (q, pos) => data(http.get<GifPage>(q.trim() ? "/gifs/search" : "/gifs/trending", { params: { q: q.trim() || undefined, limit: 24, pos } })),
  sendGif: (id, gifId) => data(http.post<Attachment>(`/messages/${id}/gif`, { gif_id: gifId })),
  servers: () => data(http.get<Server[]>("/servers")),
  createServer: (input) => data(http.post<Server>("/servers", input)),
  updateServer: (id, change) => data(http.patch<Server>(`/servers/${id}`, change)),
  setServerIcon: (id, picture) => {
    if (!picture) return data(http.delete<Server>(`/servers/${id}/icon`));
    // Like the profile picture: "multipart/form-data" with one field, `file`.
    const form = new FormData();
    form.append("file", picture, picture.type === "image/webp" ? "icon.webp" : "icon.jpg");
    return data(http.put<Server>(`/servers/${id}/icon`, form));
  },
  deleteServer: (id) => data(http.delete<void>(`/servers/${id}`)),
  addServerMembers: (id, userIds) => data(http.post<Server>(`/servers/${id}/members`, { user_ids: userIds })),
  leaveServer: (id) => data(http.post<void>(`/servers/${id}/leave`)),
  createCategory: (serverId, name) => data(http.post<ServerCategory>(`/servers/${serverId}/categories`, { name })),
  renameCategory: (id, name) => data(http.patch<ServerCategory>(`/categories/${id}`, { name })),
  deleteCategory: (id) => data(http.delete<void>(`/categories/${id}`)),
  createChannel: (serverId, input) => data(http.post<Channel>(`/servers/${serverId}/channels`, input)),
  updateChannel: (id, change) => data(http.patch<Channel>(`/channels/${id}`, change)),
  deleteChannel: (id) => data(http.delete<void>(`/channels/${id}`)),
  addEmoji: (id, file, name) => {
    const form = new FormData();
    form.append("file", file);
    form.append("name", name);
    return data(http.post<ServerEmoji>(`/servers/${id}/emoji`, form));
  },
  renameEmoji: (id, name) => data(http.patch<ServerEmoji>(`/emoji/${id}`, { name })),
  deleteEmoji: (id) => data(http.delete<void>(`/emoji/${id}`)),
  serverMembers: (id) => data(http.get<ServerMember[]>(`/servers/${id}/members`)),
  kickMember: (id, userId) => data(http.delete<void>(`/servers/${id}/members/${userId}`)),
  setMemberRoles: (id, userId, roleIds) => data(http.put<ServerMember>(`/servers/${id}/members/${userId}/roles`, { role_ids: roleIds })),
  createRole: (id, input) => data(http.post<ServerRole>(`/servers/${id}/roles`, input)),
  updateRole: (id, change) => data(http.patch<ServerRole>(`/roles/${id}`, change)),
  deleteRole: (id) => data(http.delete<void>(`/roles/${id}`)),
  orderRoles: (serverId, roleIds) => data(http.put<ServerRole[]>(`/servers/${serverId}/roles/order`, { role_ids: roleIds })),
  bans: (id) => data(http.get<ServerBan[]>(`/servers/${id}/bans`)),
  ban: (id, userId, reason) => data(http.post<void>(`/servers/${id}/bans`, { user_id: userId, reason })),
  unban: (id, userId) => data(http.delete<void>(`/servers/${id}/bans/${userId}`)),
  joinRequests: (id) => data(http.get<JoinRequest[]>(`/servers/${id}/requests`)),
  decideRequest: (id, accept) => data(http.post<void>(`/requests/${id}/${accept ? "accept" : "deny"}`)),
  serverAudit: (id) => data(http.get<ServerAuditEntry[]>(`/servers/${id}/audit`)),
  discoverServers: () => data(http.get<DiscoverableServer[]>("/servers/discover")),
  joinServer: (id) => data(http.post<{ joined: boolean }>(`/servers/${id}/join`)),
  cancelJoinRequest: (id) => data(http.delete<void>(`/servers/${id}/join`)),
  createBroadcast: (input) => data(http.post<Conversation>("/broadcasts", input)),
  discoverBroadcasts: () => data(http.get<DiscoverableBroadcast[]>("/broadcasts/discover")),
  joinBroadcast: (id) => data(http.post<Conversation>(`/broadcasts/${id}/join`)),
  leaveBroadcast: (id) => data(http.post<void>(`/broadcasts/${id}/leave`)),
  updateBroadcast: (id, change) => data(http.patch<Conversation>(`/broadcasts/${id}`, change)),
  deleteBroadcast: (id) => data(http.delete<void>(`/broadcasts/${id}`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const chatApi: ChatApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.chatMock)) : chatHttp;
