// The announcements feature's front door: other parts of the app import only from here.
export { announcementsApi, type AnnouncementsApi } from "./api";
export { canPostAnnouncements } from "./rules";
export { AnnouncementPage } from "./pages/announcement-page";
export { AnnouncementsPage } from "./pages/announcements-page";
export type * from "./types";
// For the Nodes map: one announcement in a window, and the form to write one.
export { AnnouncementView } from "./pages/announcement-page";
export { AnnouncementDialog } from "./components/announcement-dialog";
export { canManageAnnouncement, postsByOwnRight } from "./rules";
// The poll in an announcement: its state in two words, and whether it waits for this person.
export { canHavePolls, pollNote, waitsForMyVote } from "./poll";
// Its pictures and videos: how many, in words, and the one for a circle of the map.
export { canHaveMedia, mediaNote, pictureOf } from "./media";
// The ones a person put out of their own sight: the map and the dashboards leave them out.
export { useHiddenAnnouncements } from "./hidden";
export { HideOldDialog } from "./components/hide-old-dialog";
