// The AI link (MCP). Pages call `aiLinkApi`; the .env switch decides if it is the real server or the demo backend
// (./mock.ts). Both follow `AiLinkApi`. The contract is docs/backend.md section 35.
import { http, lazyApi } from "@/shared/api";
import type { AiKey, AiKeyInput, AiSettings, NewAiKey } from "./types";

export interface AiLinkApi {
  /** Is the link on, for which jobs, and its address (everyone signed in). */
  settings(): Promise<AiSettings>;
  /** The CEO and whoever has the system admin's rights. */
  saveSettings(change: Partial<Pick<AiSettings, "enabled" | "roles">>): Promise<AiSettings>;
  /** My own keys, newest first. */
  mine(): Promise<AiKey[]>;
  /** Everyone's keys, newest first (the CEO and the system admin's rights). */
  all(): Promise<AiKey[]>;
  /** Makes a key. Its secret is in this answer only. */
  create(input: AiKeyInput): Promise<NewAiKey>;
  /** Ends a key at once: one's own, or anyone's for the CEO and the system admin's rights. */
  revoke(id: number): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const aiLinkHttp: AiLinkApi = {
  settings: () => data(http.get<AiSettings>("/mcp/settings")),
  saveSettings: (change) => data(http.patch<AiSettings>("/mcp/settings", change)),
  mine: () => data(http.get<AiKey[]>("/mcp/tokens")),
  all: () => data(http.get<AiKey[]>("/mcp/tokens/all")),
  create: (input) => data(http.post<NewAiKey>("/mcp/tokens", input)),
  revoke: (id) => http.delete(`/mcp/tokens/${id}`).then(() => undefined),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const aiLinkApi: AiLinkApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.aiLinkMock)) : aiLinkHttp;
