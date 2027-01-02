// The data shapes of company announcements, shared by the real API, the demo backend and the pages.

export interface Announcement {
  id: number;
  title: string;
  body: string;
  /** Pinned at the top of the list, and shown on the CEO dashboard (the brief: "important announcements"). */
  important: boolean;
  author_id: number;
  created_at: string;
  /** When it was last changed; null: never. Missing: the server can't change announcements yet (docs/backend.md section 9.2). */
  edited_at?: string | null;
  /** Has the signed-in person seen it? (worked out by the server for each person) */
  seen: boolean;
  /** How many people have seen it, out of how many it is for. */
  seen_count: number;
  audience_count: number;
  /** The poll in it; null: none. Missing: the server has no polls yet (docs/backend.md section 9.3). */
  poll?: Poll | null;
  /** Its pictures and videos, in the order they show. Missing: the server can't keep any yet (docs/backend.md section 9.4). */
  media?: Media[];
}

/** A picture or a video in an announcement (section 9.4). */
export interface Media {
  id: number;
  name: string;
  /** In bytes. */
  size: number;
  /** "image/…" or "video/…". */
  mime: string;
  /** Where it is read from: a signed address, so that a picture or a player can open it. */
  url: string;
  /** In points, as the site measured it, so that its place is kept while it loads; missing or null: not known. */
  width?: number | null;
  height?: number | null;
}

/** A question everyone answers by choosing (section 9.3). */
export interface Poll {
  /** Empty: the announcement's title is the question. */
  question: string;
  options: PollOption[];
  /** More than one option may be chosen. */
  multiple: boolean;
  /** The last day one can vote (YYYY-MM-DD); null: until it is ended by hand. */
  ends_on: string | null;
  /** That day is over, or it was ended. */
  ended: boolean;
  /** How many people have voted. */
  voters: number;
  /** What I chose (the options' ids). */
  mine: number[];
}

export interface PollOption {
  id: number;
  text: string;
  votes: number;
}

export type PollInput = Pick<Poll, "question" | "multiple" | "ends_on"> & { options: string[] };

/** What one person chose, for the author and the management. */
export interface PollVote {
  user_id: number;
  options: number[];
  at: string;
}

/** The poll and the votes as the demo backend keeps them. */
export interface StoredPoll {
  question: string;
  options: Omit<PollOption, "votes">[];
  multiple: boolean;
  ends_on: string | null;
  /** Ended by hand. */
  ended_at?: string | null;
}
export type StoredAnnouncement = Omit<Announcement, "seen" | "seen_count" | "audience_count" | "poll" | "media"> & { poll?: StoredPoll | null; media?: number[] };
/** `url` is empty for one that was too large to keep: this tab alone has it. */
export type StoredMedia = Media & { by: number; at: string };
export type StoredVote = PollVote & { announcement_id: number };

export interface AnnouncementInput {
  title: string;
  body: string;
  important: boolean;
  /** null: no poll (or take it out). Missing: what there is stays (a server without polls never hears of it). */
  poll?: PollInput | null;
  /** The ids of its pictures and videos, in order: what is left out is taken out of it. Missing: they stay as they are. */
  media?: number[];
}

/** Who has seen an announcement and who hasn't yet (the brief), for the people allowed to know. */
export interface AnnouncementReads {
  seen: { user_id: number; at: string }[];
  not_seen: number[];
}
