// Made by scripts/make-bridge.mjs from src/features/admin/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { adminApi, type AdminApi } from "@/features/admin/api";
export { canManageTeams, DEFAULT_SETTINGS, SETTING_RANGE } from "@/features/admin/rules";
export type { SessionRecord } from "@/features/admin/security";
export type * from "@/features/admin/types";
