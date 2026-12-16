// Made by scripts/make-bridge.mjs from src/features/announcements/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { announcementsApi, type AnnouncementsApi } from "@/features/announcements/api";
export { canPostAnnouncements } from "@/features/announcements/rules";
export type * from "@/features/announcements/types";
