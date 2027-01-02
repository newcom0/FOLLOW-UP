// Company announcements. Pages call `announcementsApi`; the .env switch decides if it is the real server or the
// demo backend (./mock.ts). Both follow `AnnouncementsApi`.
import { http, lazyApi } from "@/shared/api";
import type { Hidden } from "@/shared/lib/hidden-list";
import type { Announcement, AnnouncementInput, AnnouncementReads } from "./types";

export interface AnnouncementsApi {
  /** Every announcement, important ones first, then newest first. */
  announcements(): Promise<Announcement[]>;
  announcement(id: number): Promise<Announcement>;
  create(input: AnnouncementInput): Promise<Announcement>;
  /** Changes what it says, for everyone, and whether it is important. Who has seen it stays as it is. */
  update(id: number, input: AnnouncementInput): Promise<Announcement>;
  remove(id: number): Promise<void>;
  /** The signed-in person has opened it. */
  markSeen(id: number): Promise<void>;
  reads(id: number): Promise<AnnouncementReads>;

  /** The ones I put out of my sight. The real server answers 404 until it has this call (docs/backend.md section 9.1). */
  hidden(): Promise<Hidden>;
  saveHidden(hidden: Hidden): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const announcementsHttp: AnnouncementsApi = {
  announcements: () => data(http.get<Announcement[]>("/announcements")),
  announcement: (id) => data(http.get<Announcement>(`/announcements/${id}`)),
  create: (input) => data(http.post<Announcement>("/announcements", input)),
  update: (id, input) => data(http.patch<Announcement>(`/announcements/${id}`, input)),
  remove: (id) => data(http.delete<void>(`/announcements/${id}`)),
  markSeen: (id) => data(http.post<void>(`/announcements/${id}/seen`)),
  reads: (id) => data(http.get<AnnouncementReads>(`/announcements/${id}/reads`)),
  hidden: () => data(http.get<{ hidden: Hidden }>("/me/hidden-announcements")).then((r) => r.hidden),
  saveHidden: (hidden) => data(http.put<void>("/me/hidden-announcements", { hidden })),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const announcementsApi: AnnouncementsApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.announcementsMock)) : announcementsHttp;
