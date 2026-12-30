// The presence feature's front door: who is online, and what each person works on today. Pictures and circles read the
// answer from shared/lib/presence.ts, so no other feature imports this one to draw a status.
export { presenceApi, type PresenceApi } from "./api";
export { LivePresence } from "./components/live-presence";
export { StatusMenu } from "./components/status-menu";
export { TodayProjects } from "./components/today-projects";
export { openToday } from "./today-window";
export { saysToday, type PresenceLine } from "./rules";
