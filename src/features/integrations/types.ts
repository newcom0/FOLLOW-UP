// The data shapes of the AI link (MCP): the keys a person makes for their AI assistants, and its switch.
import type { Role } from "@/shared/api/types";

/** What a key may do. Never more than its owner may do on the site: the server checks both. */
export type AiScope = "projects:read" | "tasks:read" | "tasks:write" | "bugs:write";

/** One key. Its secret is never in it: the server keeps only a hash, and shows the secret once (NewAiKey). */
export interface AiKey {
  id: number;
  user_id: number;
  name: string;
  /** The end of the secret, to tell two keys apart ("a91c"). */
  hint: string;
  scopes: AiScope[];
  created_at: string;
  /** The last call made with it; none = never used. */
  last_used_at?: string;
  /** None = it does not end by itself. */
  expires_at?: string;
}

export interface AiKeyInput {
  name: string;
  scopes: AiScope[];
  /** null = it does not end by itself. */
  expires_in_days: number | null;
}

/** The answer to making a key: the only time its secret is ever sent. */
export interface NewAiKey {
  key: AiKey;
  secret: string;
}

export interface AiSettings {
  /** Off: no key works, for anyone. */
  enabled: boolean;
  /** The jobs that may make and use keys. */
  roles: Role[];
  /** The address an assistant connects to. */
  url: string;
}
