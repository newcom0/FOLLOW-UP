// The data shapes of the internal chat, shared by the real API, the demo backend and the pages.
import type { Attachment } from "@/features/attachments";

/**
 * The kinds of chat: one per project, one per team, private messages between two people (the brief), and group chats
 * that a person makes with a name and the people they pick (the client asked for these for the monitoring officer).
 */
export type ChatKind = "project" | "team" | "direct" | "group";

/**
 * A chat's key, safe in a web address: "p-3" (project 3), "t-1" (team 1), "d-7" (private chat 7), "g-2" (group 2).
 * Project and team chats exist by themselves; a private chat is made the first time someone writes; a group is made
 * by the person who creates it.
 */
export type ChatKey = string;

export interface Conversation {
  key: ChatKey;
  kind: ChatKind;
  /** The project's, team's or group's name; for a private chat, the other person's name (the page writes it). */
  title: string;
  title_en?: string;
  /** Who can read and write here (the brief: only the project's members, the team's members, or the two people). */
  member_ids: number[];
  /** A group only: the person who manages it (the one who made it, or the next member if they left). */
  created_by?: number;
  last_message?: Message;
  /** Messages from others since this person last opened the chat. */
  unread: number;
  /** This person muted the chat: no sound, no alert and no push for its messages until `until` (missing = always). */
  muted?: { until?: string };
}

/** How long to mute a chat for; null takes the mute away. */
export type MuteFor = "8h" | "1w" | "always" | null;

export interface Message {
  id: number;
  chat: ChatKey;
  author_id: number;
  body: string;
  /** The message this one answers (the brief: "الرد على رسالة محددة"). */
  reply_to?: number;
  /** People called by name with @ (they get a notification). */
  mentions: number[];
  created_at: string;
  /** Images and files sent with the message. */
  files: Attachment[];
  /** Emoji people reacted with: one per person (a new one replaces theirs), the first used first. */
  reactions?: Reaction[];
  /** Deleted for everyone by the group's manager: it stays in place as "deleted", with no text, files or reactions. */
  deleted?: boolean;
}

/** A GIF found by the search (GIPHY on the real server): its small moving preview, and its size for the layout. */
export interface GifItem {
  id: string;
  title: string;
  preview_url: string;
  width: number;
  height: number;
}

/** A page of GIFs, and `next` to ask for the following page (missing on the last one). */
export interface GifPage {
  items: GifItem[];
  next?: string;
}

/** One emoji on a message and who reacted with it. */
export interface Reaction {
  emoji: string;
  user_ids: number[];
}

/** A picture or file sent in a chat, with the message it came with (for the chat's "shared" lists). */
export interface SharedFile {
  file: Attachment;
  message_id: number;
  author_id: number;
  created_at: string;
}

/** A web address written in a chat's message. */
export interface SharedLink {
  link: string;
  href: string;
  message_id: number;
  author_id: number;
  created_at: string;
}

/** Everything shared in a chat, newest first: pictures (and GIFs), other files, and links. Voice messages are not in it. */
export interface Shared {
  media: SharedFile[];
  files: SharedFile[];
  links: SharedLink[];
}

export interface MessageInput {
  body: string;
  reply_to?: number;
  mentions?: number[];
}

/** A new group: its name and the other people in it (the creator is always added). */
export interface GroupInput {
  name: string;
  member_ids: number[];
}

/** A change to a group: a new name, and/or the new list of its members (its manager always stays in). */
export interface GroupChange {
  name?: string;
  member_ids?: number[];
}

/** Which messages to load: the newest `limit`, or the `limit` just older than message `before` (docs/backend.md, section 11). */
export interface MessagePage {
  before?: number;
  limit?: number;
}
