// Quick search (Ctrl+K): one call that finds projects, tasks, bugs, announcements, people and teams the person may see.

export type SearchKind = "project" | "task" | "bug" | "announcement" | "person" | "team";

export interface SearchHit {
  kind: SearchKind;
  id: number;
  /** The main line: a name or a title. */
  title: string;
  title_en?: string;
  /** A short code people say ("PRJ-1", "TSK-118", "BUG-3"), when it has one. */
  code?: string;
  /** A second line: the project of a task or bug, a person's job title, a team's leader. */
  context?: string;
  context_en?: string;
  /** For people: their job, so the page can tell whether their name opens their performance. */
  role?: import("@/shared/api/types").Role;
  team_id?: number;
}

export interface SearchResult {
  q: string;
  hits: SearchHit[];
}

export type RowKind = SearchKind | "page" | "chat";

/** Opens a chat: its key, or (a private chat that is not there yet) what makes it and gives the key. */
export type ChatOf = string | (() => Promise<string>);

/** Something the site has a list of already (projects, teams, people, chats): searched here, from the first letter. */
export interface Listed {
  /** "project-3", "person-7": the same as the server's answer of it. */
  key: string;
  kind: "project" | "team" | "person" | "chat";
  id: number;
  title: string;
  title_en?: string;
  code?: string;
  context?: string;
  context_en?: string;
  /** What it is found by besides its names (a person's email). */
  also?: (string | undefined)[];
  href: string;
  /** Its chat, when this person is in it or may start it. */
  chat?: ChatOf;
  /** A chat of a project, a team or a person, which have a row of their own. */
  hasRow?: boolean;
}

export interface Row {
  key: string;
  kind: RowKind;
  title: string;
  /** The title in both languages, for what keeps it (a person's own shortcuts). */
  names: [ar: string, en?: string];
  /** The letters of the title that were matched, from and to. */
  marks: [number, number][];
  code?: string;
  context?: string;
  href: string;
  /** It is a person, by their id. */
  person?: number;
  chat?: ChatOf;
}
