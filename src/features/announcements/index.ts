// The announcements feature's front door: other parts of the app import only from here.
export { announcementsApi, type AnnouncementsApi } from "./api";
export { canPostAnnouncements } from "./rules";
export { AnnouncementPage } from "./pages/announcement-page";
export { AnnouncementsPage } from "./pages/announcements-page";
export type * from "./types";
// For the Nodes map: one announcement in a window, and the form to write one.
export { AnnouncementView } from "./pages/announcement-page";
export { NewAnnouncementDialog } from "./components/new-announcement-dialog";
export { canManageAnnouncement, postsByOwnRight } from "./rules";
// The ones a person put out of their own sight: the map and the dashboards leave them out.
export { useHiddenAnnouncements } from "./hidden";
export { HideOldDialog } from "./components/hide-old-dialog";
