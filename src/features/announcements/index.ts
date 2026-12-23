// The announcements feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { AnnouncementsPage as AnnouncementsPageBoard } from "./pages/announcements-page";
export { announcementsApi, type AnnouncementsApi } from "./api";
export { canPostAnnouncements } from "./rules";
export { AnnouncementPage } from "./pages/announcement-page";
export const AnnouncementsPage = /*#__PURE__*/ byDesign(AnnouncementsPageBoard, () => import("./planets/announcements-page").then((m) => m.AnnouncementsPage));
export type * from "./types";
// For the Nodes map: one announcement in a window, and the form to write one.
export { AnnouncementView } from "./pages/announcement-page";
export { NewAnnouncementDialog } from "./components/new-announcement-dialog";
export { canManageAnnouncement, postsByOwnRight } from "./rules";
