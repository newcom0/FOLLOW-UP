// Who is online, and what they work on today. Pages call `presenceApi`; the .env switch decides if it is the real server
// or the demo backend (./mock.ts). Contract: docs/backend.md section 30.
import { http, lazyApi } from "@/shared/api";
import { currentLocale } from "@/shared/lib/boot";
import { API_URL } from "@/shared/lib/config";
import type { PresenceChoice, PresenceNow } from "@/shared/lib/presence";
import { getToken } from "@/shared/lib/session";

export interface PresenceApi {
  /** This tab is open (`idle`: nothing was done in it for a while). Answers with everyone, so one call does both. */
  beat(o: { tab: string; idle: boolean }): Promise<PresenceNow>;
  /** This tab closes: the last thing it says. */
  leave(tab: string): Promise<void>;
  /** My status, for `minutes` (null: until I change it). */
  choose(o: { choice: PresenceChoice; minutes: number | null }): Promise<PresenceNow>;
  /** The projects I work on today ([]: none of them). It is asked anew every day. */
  setToday(project_ids: number[]): Promise<PresenceNow>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const presenceHttp: PresenceApi = {
  beat: (o) => data(http.post<PresenceNow>("/presence/beat", o)),
  // `keepalive`: the browser still sends it while the page goes away (the usual client's calls are cut off then).
  leave: async (tab) => {
    const token = getToken();
    if (!token) return;
    await fetch(`${API_URL}/api/v1/presence/leave`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", "Accept-Language": currentLocale(), Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tab }),
    });
  },
  choose: (o) => data(http.put<PresenceNow>("/presence/me", o)),
  setToday: (project_ids) => data(http.put<PresenceNow>("/presence/today", { project_ids })),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const presenceApi: PresenceApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.presenceMock)) : presenceHttp;
