// The data shapes of the internal chat, shared by the real API, the demo backend and the pages.
import type { Attachment } from "@/features/attachments";

/**
 * The kinds of chat: one per project, one per team, private messages between two people (the brief), and group chats
 * that a person makes with a name and the people they pick (the client asked for these for the monitoring officer).
 */
export type ChatKind = "project" | "team" | "direct" | "group" | "channel" | "broadcast";

/**
 * A chat's key, safe in a web address: "p-3" (project 3), "t-1" (team 1), "d-7" (private chat 7), "g-2" (group 2),
 * "c-12" (channel 12 of a server), "b-4" (broadcast channel 4, like Telegram's: its owner and admins post, the
 * others read and react).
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
  /** A group: the person who manages it (the one who made it, or the next member if they left). A broadcast: its owner. */
  created_by?: number;
  /** A broadcast channel only: what it is about. */
  description?: string;
  /** A broadcast channel only: the members its owner picked to post with them (the owner is not listed). */
  admin_ids?: number[];
  last_message?: Message;
  /** Messages from others since this person last opened the chat. */
  unread: number;
  /**
   * How many messages are pinned in it, 0 included (TSK-1241, docs/backend.md section 11g). Missing: this server can't
   * pin yet, and the site then shows nothing about pins.
   */
  pins?: number;
  /**
   * What else this server can do in a chat (docs/backend.md section 11h): forward messages to other chats, search in it.
   * Missing: it can't yet, and the site shows no button for it.
   */
  can?: ("forward" | "search")[];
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
  /** Deleted for everyone (by its writer within the hour, or a group's manager): it stays as "deleted", with no text, files or reactions. */
  deleted?: boolean;
  /** When its writer last changed its text (within the hour after sending it, 14 December 2026). */
  edited_at?: string;
  /** Passed on from another chat: who wrote it first (section 11h). */
  forwarded?: { author_id: number };
  /** Pinned in its chat: who pinned it, and when (section 11g). Missing when it isn't. */
  pinned?: { by: number; at: string };
  /**
   * Not a message someone wrote but a line the server adds: `author_id` pinned message `message_id`. Its body is empty;
   * it is never counted as unread, never the chat's last message, and can't be answered, reacted to, pinned or deleted.
   */
  notice?: { kind: "pin"; message_id: number };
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

// ───────────── Servers (like Discord's, Yasser, 14 December 2026; docs/backend.md section 11b) ─────────────

/** The colour of a server's banner (its card and its settings): one of the site's soft gradients, by name. */
export type PresetServerBanner = "night" | "rose" | "red" | "orange" | "yellow" | "violet" | "sky" | "mint" | "olive";
/** A server's colour: one of the ready ones by name, or any colour as "#rrggbb" (TSK-1105, 15 December 2026). */
export type ServerBanner = PresetServerBanner | `#${string}`;

/**
 * A server: a place of its own with its channels, made by a team leader or anyone above (and the monitoring officer).
 * Its owner adds people, makes categories and channels, and changes or deletes it; the CEO may do all of that too.
 */
export interface Server {
  id: number;
  name: string;
  /** Its picture (a square), or missing: then its initials show. */
  icon_url?: string;
  banner: ServerBanner;
  owner_id: number;
  member_ids: number[];
  created_at: string;
  /** In their order. A channel with no category sits above them all. */
  categories: ServerCategory[];
  /** Only the channels this person may see (a private channel shows to its people, the owner and the CEO), in order. */
  channels: Channel[];
  /** Who may come in: only the people its staff add, people who ask and are accepted, or anyone in the company. */
  access: ServerAccess;
  /** The server's rules, shown to people who ask to join (and in its welcome). */
  rules: string[];
  /** Its roles, top first (the order decides a member's colour). */
  roles: ServerRole[];
  /** What everyone in the server may do (Discord's @everyone). */
  everyone: ServerPermission[];
  /** What this person may do here: everything for the owner and the CEO, else @everyone's and their roles'. */
  my_permissions: ServerPermission[];
  /** Each member's roles, by person: `{ "5": [2] }`. */
  member_roles: Record<number, number[]>;
  /** Waiting join requests, for the people who may accept them (else 0). */
  requests: number;
  /** Its own emoji (at most 50), written ":name:" in its channels' messages and reactions. */
  emoji: ServerEmoji[];
}

/** A server's own emoji, like Discord's: a small square picture with a name. */
export interface ServerEmoji {
  id: number;
  /** Letters, digits and "_", 2 to 32 long: "lgtm", "تم". Unique in the server. */
  name: string;
  /** The picture (a square WebP, or the GIF as it was, so it moves). */
  url: string;
  /** Who uploaded it, and when. */
  by: number;
  at: string;
}

/**
 * What a role may do in a server, like Discord's permissions (a few that matter here). The owner and the CEO may do
 * all of them; deleting the server is only theirs.
 */
export type ServerPermission = "manage_server" | "manage_roles" | "manage_channels" | "manage_emoji" | "invite_members" | "kick_members" | "ban_members" | "manage_messages";

/** The one power a role can carry (Yasser, 14 December 2026): an admin runs the server. Any other role is a label. */
export type RolePower = "administrator";

/** "invite": only people added by its staff; "apply": people ask and are accepted; "open": anyone in the company joins. */
export type ServerAccess = "invite" | "apply" | "open";

export interface ServerRole {
  id: number;
  name: string;
  /** A colour of the site's role palette by name, or any colour as "#rrggbb" (members' names show in it). */
  color: RoleColor;
  /** `["administrator"]` for an admin role, `[]` for a label (a name and a colour only). */
  permissions: RolePower[];
}

/** The named role colours (quick picks under the colour wheel). */
export type PresetRoleColor = "gray" | "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "violet" | "pink";
/** A role's colour: a named one, or any colour from the wheel as "#rrggbb" (14 December 2026). */
export type RoleColor = PresetRoleColor | `#${string}`;

/** One person in a server, for its settings: since when, and their roles. */
export interface ServerMember {
  user_id: number;
  joined_at: string;
  role_ids: number[];
}

export interface ServerBan {
  user_id: number;
  reason?: string;
  by: number;
  at: string;
}

export interface JoinRequest {
  id: number;
  server_id: number;
  user_id: number;
  at: string;
}

export type ServerAuditAction =
  | "server_updated"
  | "icon_changed"
  | "access_changed"
  | "category_created"
  | "category_updated"
  | "category_deleted"
  | "channel_created"
  | "channel_updated"
  | "channel_deleted"
  | "role_created"
  | "role_updated"
  | "role_deleted"
  | "roles_reordered"
  | "emoji_created"
  | "emoji_updated"
  | "emoji_deleted"
  | "member_roles_changed"
  | "member_added"
  | "member_joined"
  | "member_left"
  | "member_kicked"
  | "member_banned"
  | "member_unbanned"
  | "request_approved"
  | "request_denied";

/** One line of a server's audit log: who did what, to what (a name), when. */
export interface ServerAuditEntry {
  id: number;
  actor_id: number;
  action: ServerAuditAction;
  /** What it was done to, as it was named then: "#عام", "المصممون", a person's id as text for people. */
  target?: string;
  /** For people: who it was done to. */
  user_id?: number;
  at: string;
}

/** A server someone can find in "Explore": open to everyone, or taking requests. */
export interface DiscoverableServer {
  id: number;
  name: string;
  icon_url?: string;
  banner: ServerBanner;
  access: Exclude<ServerAccess, "invite">;
  rules: string[];
  member_count: number;
  /** This person asked already and waits. */
  requested: boolean;
}

export interface ServerCategory {
  id: number;
  name: string;
}

/** Text channels now; voice channels later (they need the server to carry the calls). */
export type ChannelKind = "text" | "voice";

export interface Channel {
  id: number;
  server_id: number;
  /** Its category, or null: above the categories. */
  category_id: number | null;
  /** Like Discord: small letters, dashes for spaces ("general", "عام", "خطة-الإطلاق"). */
  name: string;
  kind: ChannelKind;
  /** What the channel is for, under its name. */
  topic?: string;
  /** Only its people (and the server's owner and the CEO) see it. */
  private: boolean;
  /** A private channel's people. */
  member_ids: number[];
  /** Messages from others since this person last read it, as in the other chats. */
  unread: number;
  /** How many messages are pinned in it, as in the other chats (missing: the server can't pin yet). */
  pins?: number;
  /** What else the server can do in it, as in the other chats (section 11h). */
  can?: Conversation["can"];
  /** The chat key of its messages: "c-12". */
  key: ChatKey;
}

/** A new server: its name (its picture is set after, with `setServerIcon`). */
export interface ServerInput {
  name: string;
  banner?: ServerBanner;
}

export interface ServerChange {
  name?: string;
  banner?: ServerBanner;
  access?: ServerAccess;
  rules?: string[];
  everyone?: ServerPermission[];
}

export interface RoleInput {
  name: string;
  color: RoleColor;
  permissions: RolePower[];
}

/** A new channel: its name and kind, its category, and for a private one its people. */
export interface ChannelInput {
  name: string;
  kind: ChannelKind;
  category_id: number | null;
  private?: boolean;
  member_ids?: number[];
}

export interface ChannelChange {
  name?: string;
  topic?: string;
  category_id?: number | null;
  private?: boolean;
  member_ids?: number[];
}

/** How far a member of a chat has read: the id of the last message they saw (0: they never opened it). Section 11e. */
export interface ChatRead {
  user_id: number;
  last_id: number;
}

// ───────────── Broadcast channels (like Telegram's, Yasser, 14 December 2026; docs/backend.md section 11f) ─────────────

/** A new broadcast channel: its name and, if wanted, what it is about. Its maker owns it. */
export interface BroadcastInput {
  name: string;
  description?: string;
}

/** A change to a broadcast channel (its owner): a new name or description, and/or the full list of its admins. */
export interface BroadcastChange {
  name?: string;
  description?: string;
  /** Members only; the owner is never listed (they always post). */
  admin_ids?: number[];
  /**
   * The full list of its members besides the owner (15 December 2026, Yasser: "make that we can add people to broadcast
   * channels"): new ones are added, missing ones taken out (an admin taken out stops being an admin).
   */
  member_ids?: number[];
}

/** A broadcast channel someone can find in "Explore" and join (one they are not in yet). */
export interface DiscoverableBroadcast {
  id: number;
  /** Its chat key: "b-4". */
  key: ChatKey;
  name: string;
  description?: string;
  owner_id: number;
  member_count: number;
}
