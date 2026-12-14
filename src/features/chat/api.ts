// The internal chat. Pages call `chatApi`; the .env switch decides if it is the real server or the demo backend
// (./mock.ts). Both follow `ChatApi`. Files go through the attachments feature (owner type "message").
import { http, lazyApi } from "@/shared/api";
import type { Attachment } from "@/features/attachments";
import type { Channel, ChannelChange, ChannelInput, ChatKey, Conversation, GifPage, GroupChange, GroupInput, Message, MessageInput, MessagePage, MuteFor, Server, ServerCategory, ServerChange, ServerInput, Shared } from "./types";

export interface ChatApi {
  /** This person's chats: their projects, their team, their private chats; the latest message first. */
  conversations(): Promise<Conversation[]>;
  /**
   * A chat's messages, oldest first. With `limit`: only the newest `limit` (the chat opens with those); with `before`
   * too: the `limit` messages just older than that message id (scrolling up loads them). Without both: all of them.
   */
  messages(key: ChatKey, page?: MessagePage): Promise<Message[]>;
  send(key: ChatKey, input: MessageInput): Promise<Message>;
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
  /** The pictures, files and links shared in a chat, newest first (optionally only what one person sent). */
  shared(key: ChatKey, from?: number): Promise<Shared>;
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
  shared: (key, from) => data(http.get<Shared>(`/chats/${key}/shared`, { params: from ? { from } : undefined })),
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
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const chatApi: ChatApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.chatMock)) : chatHttp;
