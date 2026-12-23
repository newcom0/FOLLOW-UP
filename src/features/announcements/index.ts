// The announcements feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { AnnouncementsPage as AnnouncementsPageBoard } from "./pages/announcements-page";
export { announcementsApi, type AnnouncementsApi } from "./api";
export { canPostAnnouncements } from "./rules";
export { AnnouncementPage } from "./pages/announcement-page";
export const AnnouncementsPage = /*#__PURE__*/ byDesign(AnnouncementsPageBoard, () => import("./planets/announcements-page").then((m) => m.AnnouncementsPage), { nodes: "planets" });
export type * from "./types";
