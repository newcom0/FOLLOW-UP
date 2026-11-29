// The internal chat. Pages call `chatApi`; the .env switch decides if it is the real server or the demo backend
// (./mock.ts). Both follow `ChatApi`. Files go through the attachments feature (owner type "message").
import { http, lazyApi } from "@/shared/api";
import type { Attachment } from "@/features/attachments";
import type { ChatKey, Conversation, GifPage, GroupChange, GroupInput, Message, MessageInput, MessagePage, MuteFor, Shared } from "./types";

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
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const chatApi: ChatApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.chatMock)) : chatHttp;
